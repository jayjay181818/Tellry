// An export at a service's limit (src/export-waits.js): what it waits out, for how long, and what it
// never sends again. The rest of the way, in the audio page and the browser: scripts/smoke-export-ui.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPORT_WAITS, waitOutLimits } from '../src/export-waits.js';
import { synthesize, turnedAway } from '../src/engines.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';

const limited = (more) => Object.assign(new Error('Slow down'), { status: 429, retryable: true, ...more });
const CLOUD = { apiKey: 'k', locale: 'en-US', model: 'neural2', voice: 'en-US-Neural2-C' };
const tick = () => new Promise((resolve) => setImmediate(resolve));

// Runs `ask` on a mocked clock: the seconds at which it was called, and what came of it.
async function run(t, ask, options = {}) {
  const asked = [];
  let waits = 0;
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let settled = false;
  const done = waitOutLimits(() => { asked.push(Date.now() / 1000); return ask(asked.length); }, { onWait: () => { waits++; }, ...options })
    .then((clip) => ({ clip }), (error) => ({ error })).finally(() => { settled = true; });
  try {
    for (let i = 0; i < 400 && !settled; i++) {
      for (let turns = 0; turns < 10; turns++) await tick();
      if (!settled) t.mock.timers.tick(1000);
    }
    assert.ok(settled, 'it ends');
    return { ...(await done), asked, waits };
  } finally {
    t.mock.timers.reset();
  }
}

test('an export waits out a limit and asks again, spreading its tries over more than two minutes', async (t) => {
  const once = await run(t, (n) => { if (n === 1) throw limited(); return 'clip'; });
  assert.deepEqual([once.clip, once.asked, once.waits], ['clip', [0, 5], 1]);
  const lasting = await run(t, () => { throw limited(); });
  assert.deepEqual(lasting.asked, [0, 5, 20, 50, 110, 170], 'then it stops');
  assert.equal(lasting.error.status, 429);
  assert.equal(lasting.asked.length, EXPORT_WAITS.length + 1);
});

test('a service that asks for a longer wait gets it', async (t) => {
  const { asked } = await run(t, (n) => { if (n < 3) throw limited({ retryAfter: 35_000 }); return 'clip'; });
  assert.deepEqual(asked, [0, 35, 70]);
});

test('anything that may have been made or billed, or that a wait cannot help, is never sent again', async (t) => {
  for (const error of [
    limited({ status: 503 }), limited({ status: undefined, code: 'network' }), limited({ retryable: false }),
    limited({ retryable: false, code: 'quota' }), limited({ retryable: false, code: 'daily-limit' }), limited({ responseStarted: true }),
    limited({ billedMs: 400 }), limited({ billedMs: 0 }), limited({ cancelled: true }), Object.assign(new Error('Refused'), { code: 'budget-reached' }),
  ]) {
    assert.equal(turnedAway(error), false);
    const result = await run(t, () => { throw error; });
    assert.equal(result.error, error);
    assert.deepEqual([result.asked.length, result.waits], [1, 0]);
  }
});

test('leave refused after a wait stops the export, with nothing sent', async (t) => {
  const refused = Object.assign(new Error('Limit reached'), { code: 'budget-reached' });
  const { error, asked } = await run(t, (n) => { throw n === 1 ? limited() : refused; });
  assert.equal(error, refused);
  assert.equal(asked.length, 2);
});

test('Cancel ends a wait at once', async () => {
  const controller = new AbortController();
  let calls = 0;
  const waiting = waitOutLimits(async () => { calls++; throw limited(); }, { signal: controller.signal, onWait: () => setImmediate(() => controller.abort()) });
  await assert.rejects(waiting, { cancelled: true });
  assert.equal(calls, 1);
});

test("each service's own answer at a limit is one an export can wait out; its other refusals aren't", async (t) => {
  let answer;
  t.mock.method(globalThis, 'fetch', async () => answer());
  const errorFrom = (engine, fields) => synthesize({ engine, [engine]: { ...DEFAULT_SETTINGS[engine], ...fields } }, 'Hello.', { singleAttempt: true })
    .then(() => assert.fail('it should fail'), (error) => error);
  const services = [
    ['openai', { apiKey: 'k', model: 'gpt-4o-mini-tts' }], ['openai', { apiKey: 'k', model: 'gpt-realtime-2.1-mini' }], ['elevenlabs', { apiKey: 'k' }],
    ['gemini', { apiKey: 'k' }], ['googlecloud', CLOUD], ['openrouter', { apiKey: 'k', model: 'm', voice: 'v' }], ['localServer', { baseUrl: 'http://127.0.0.1:9/v1', model: 'm', voice: 'v' }],
  ];
  for (const [engine, fields] of services) {
    answer = () => Response.json({ error: { message: 'Too many requests' } }, { status: 429 });
    assert.equal(turnedAway(await errorFrom(engine, fields)), true, `${engine} ${fields.model}: a limit`);
    answer = () => Response.json({ error: { message: 'You exceeded your current quota.', code: 'insufficient_quota' } }, { status: 429 });
    assert.equal(turnedAway(await errorFrom(engine, fields)), false, `${engine} ${fields.model}: out of credit`);
    answer = () => new Response('Unavailable', { status: 503 });
    assert.equal(turnedAway(await errorFrom(engine, fields)), false, `${engine} ${fields.model}: a server error`);
  }
  // Google Cloud words a limit per minute as a quota.
  answer = () => Response.json({ error: {
    code: 429, status: 'RESOURCE_EXHAUSTED',
    message: "Quota exceeded for quota metric 'Chirp3 requests' and limit 'Chirp3 requests per minute' of service 'texttospeech.googleapis.com' for consumer 'project_number:1'.",
    details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'RATE_LIMIT_EXCEEDED', domain: 'googleapis.com',
      metadata: { service: 'texttospeech.googleapis.com', quota_limit: 'Chirp3RequestsPerMinutePerProject', quota_limit_value: '200', quota_unit: '1/min/{project}' } }],
  } }, { status: 429 });
  assert.equal(turnedAway(await errorFrom('googlecloud', CLOUD)), true, 'Google Cloud: a limit per minute');
});
