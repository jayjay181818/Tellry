import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODELS, openPage, browserProfile, wait, until } from './page-fixture.js';
import { failureReason, planFallback } from '../src/fallback.js';
import { synthesize } from '../src/engines.js';
import { catalogFor } from '../src/voice-catalog.js';
import { cloudLanguages, cloudLocale, cloudModels, cloudVoices, chooseCloud } from '../src/google-catalog.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { opusResponse } from './google-fixture.js';
import { previewText, PREVIEW_TEXT, PREVIEW_TEXTS, previewEstimate, previewTier } from '../src/previews.js';
import { pricing, withinBudget } from '../src/spending.js';
import { synthesizeCounted } from '../src/usage.js';
import { quoteExport } from '../src/export-quote.js';
import { applyChoice, languageChoices } from '../src/voice-lists.js';

test('Google Cloud settings UI: choose and persist separate provider, scoped permission, secret isolation, reload, existing fallback controls, denied access', async () => {
  const profile = await browserProfile({ settings: { engine: 'kokoro' }, granted: [], grant: true });
  const page = await openPage('options.html', { profile });
  const card = page.$('#engine-cards [data-engine=googlecloud]');
  assert.match(card.textContent, /Google Cloud TTS/);
  assert.ok(page.$('#engine-cards [data-engine=gemini]'));
  assert.ok(page.$('#engine-cards [data-engine=localServer]'));
  card.click();
  const saved = () => profile.local.data.get('settings');
  await until(() => saved()?.engine === 'googlecloud');
  assert.deepEqual(profile.access.requests.flat(), ['https://texttospeech.googleapis.com/*']);
  await until(() => page.$('#googlecloud-key').closest('.engine').classList.contains('active'));
  page.input(page.$('#googlecloud-key'), 'fake-tts');
  await wait(550);
  assert.equal(page.$('#gc-language').options.length, 2);
  assert.equal(page.$('#gc-language').value, 'en-US');
  assert.equal(page.$('#googlecloud-voices').value, DEFAULT_SETTINGS.googlecloud.voice);
  assert.ok(!page.$('#gc-test, #gc-token, #gc-use, #gc-backup, #gc-sample'));
  assert.equal(saved().fallbacks.length, 0);
  assert.equal(JSON.stringify(saved()).includes('fake-tts'), false);
  const reopened = await openPage('options.html', { profile });
  await until(() => reopened.$('#googlecloud-key').value === 'fake-tts');
  assert.equal(reopened.$('#engine-cards [data-engine=googlecloud]').getAttribute('aria-checked'), 'true');
  assert.equal(reopened.$('#googlecloud-voices').options.length, 2);
  const denied = await browserProfile({ settings: { engine: 'kokoro' }, granted: [], grant: false });
  const d = await openPage('options.html', { profile: denied });
  d.$('#engine-cards [data-engine=googlecloud]').click();
  await wait(500);
  assert.equal(denied.local.data.get('settings').engine, 'kokoro');
});
test('native synthesis and fallback, all bundled voices, key-only authentication and HTTP errors', async (t) => {
  let calls = 0,
    status = 200;
  const key = 'fake-test';
  // A token left over from an earlier development build must never change the billing account.
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  globalThis.chrome = { storage: { session: { get: async () => ({ googleCloudOAuth: { token: 'unused' } }) } } };
  const s = {
    ...structuredClone(DEFAULT_SETTINGS),
    engine: 'googlecloud',
    googlecloud: { ...DEFAULT_SETTINGS.googlecloud, apiKey: key },
    fallbacks: [{ engine: 'kokoro', options: { voice: 'af_heart', device: 'auto' } }],
  };
  assert.equal(catalogFor(s, { engines: ['googlecloud'] }).length, 2);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls++;
    assert.equal(url, 'https://texttospeech.googleapis.com/v1/text:synthesize');
    assert.equal(init.redirect, 'error');
    const data = JSON.parse(init.body);
    assert.equal(data.voice.name, s.googlecloud.voice);
    assert.equal(data.audioConfig.audioEncoding, 'OGG_OPUS');
    assert.equal(data.voice.languageCode, cloudLocale(s.googlecloud));
    assert.deepEqual(init.headers, { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key });
    return status === 200 ? opusResponse() : Response.json({ error: { message: 'rejected' } }, { status });
  });
  const speak = () => synthesize(s, 'sample');
  s.googlecloud.apiKey = '';
  await assert.rejects(speak(), /API key/);
  s.googlecloud.apiKey = key;
  await assert.rejects(synthesize(s, 'अ'.repeat(1667)), /5000/);
  assert.equal(calls, 0);
  const names = new Set();
  for (const { value: locale } of cloudLanguages()) {
    for (const model of cloudModels(locale)) {
      chooseCloud(s.googlecloud, locale, model);
      for (const { value } of cloudVoices(s.googlecloud)) {
        names.add(value);
        s.googlecloud.voice = value;
        assert.equal((await speak()).type, 'audio/ogg; codecs=opus');
      }
    }
  }
  assert.equal(names.size, 10);
  assert.equal(calls, 10);
  status = 400;
  const rejected = await speak().catch((e) => e);
  assert.equal(rejected.status, 400);
  assert.equal(failureReason(rejected, { engine: s.engine }), null);
  for (status of [401, 403, 500]) {
    const err = await speak().catch((e) => e);
    assert.equal(err.status, status);
    const reason = failureReason(err, { engine: s.engine });
    const plan = await planFallback({
      tabId: 1,
      readerTab: 1,
      event: { seq: 1, reason },
      speaking: { tabId: 1, seq: 1 },
      settings: s,
      canUse: async () => ({ ok: true }),
    });
    assert.equal(plan.state.target.engine, 'kokoro');
    assert.equal(plan.state.target.options.voice, 'af_heart');
  }
  assert.equal(calls, 14);
});

const cloudList = (...names) => async () => Response.json({
  voices: names.map((name) => ({ name, languageCodes: [name.slice(0, 5)] })),
});

test('Google Cloud keeps English in the popup until the user changes language in Settings', async () => {
  const profile = await browserProfile({
    settings: { engine: 'googlecloud', googlecloud: DEFAULT_SETTINGS.googlecloud },
    keys: { googlecloud: 'fake-key' },
  });
  const fetch = cloudList('en-US-Chirp3-HD-Kore', 'hi-IN-Chirp3-HD-Kore', 'hi-IN-Chirp3-HD-Puck');
  const settings = await openPage('options.html', { profile, fetch });
  const select = settings.$('#gc-language');
  await until(() => select.querySelector('option[value="hi-IN"]'));
  assert.equal(select.value, 'en-US');
  assert.equal(select.options[0].value, 'en-US');
  const page = await openPage('popup.html', { profile, fetch, tab: { id: 43, url: 'https://example.org/' } });
  page.$('#voice').click();
  const row = (name) => page.$$('#voice-dialog .vp-list input[type=radio]')
    .find((r) => JSON.parse(r.value).options.voice === name);
  await until(() => row('en-US-Chirp3-HD-Kore')?.checked);
  assert.equal(page.$('#voice-dialog .dialog-language').hidden, true);
  assert.ok(!row('hi-IN-Chirp3-HD-Kore'));
  const saved = () => profile.local.data.get('settings');
  assert.equal(saved().googlecloud.voice, 'en-US-Chirp3-HD-Kore');
  settings.input(select, 'hi-IN');
  await until(() => saved().googlecloud.voice === 'hi-IN-Chirp3-HD-Kore');
  await until(() => row('hi-IN-Chirp3-HD-Puck'));
  assert.equal(page.$('#voice-dialog .dialog-language').hidden, true);
  row('hi-IN-Chirp3-HD-Puck').click();
  await until(() => saved().googlecloud.voice === 'hi-IN-Chirp3-HD-Puck');
  assert.equal(saved().engine, 'googlecloud');
  page.$('#voice-dialog .dialog-done').click();
  await wait(100);
  page.$('#read').click();
  await until(() => page.record.messages.some((m) => m.type === 'start-reading' && m.tabId === 43));
  settings.input(select, 'en-US');
  await until(() => saved().googlecloud.voice === 'en-US-Chirp3-HD-Kore');
});

test('Google Cloud cannot switch locale through a popup edit or a stale site choice', () => {
  const s = { ...structuredClone(DEFAULT_SETTINGS), engine: 'googlecloud' };
  assert.equal(languageChoices('googlecloud', s), null);
  applyChoice(s, { language: 'hi-IN', voice: 'hi-IN-Chirp3-HD-Kore' });
  assert.deepEqual(s.googlecloud, DEFAULT_SETTINGS.googlecloud);
  applyChoice(s, { voice: 'en-US-Chirp3-HD-Puck' });
  assert.equal(s.googlecloud.voice, 'en-US-Chirp3-HD-Puck');
});

test('Google Cloud language changes keep the price down and need approval to switch models', async () => {
  const googlecloud = { model: 'wavenet', voice: 'en-US-Wavenet-C' };
  const profile = await browserProfile({ settings: { engine: 'googlecloud', googlecloud }, keys: { googlecloud: 'fake' } });
  let allow = false;
  const page = await openPage('options.html', {
    profile, confirm: () => allow,
    fetch: cloudList('en-US-Wavenet-C', 'bg-BG-Chirp3-HD-Kore', 'bg-BG-Standard-A', 'fr-FR-Chirp3-HD-Kore'),
  });
  const select = page.$('#gc-language');
  await until(() => select.querySelector('option[value="bg-BG"]'));
  page.input(select, 'fr-FR');
  assert.match(page.record.confirms.at(-1), /Chirp 3 HD.*\n.*0\.03/);
  assert.equal(select.value, 'en-US');
  assert.equal((await page.stored()).googlecloud.voice, googlecloud.voice);
  allow = true;
  page.input(select, 'bg-BG');
  assert.match(page.record.confirms.at(-1), /Standard.*\n.*0\.004/);
  await until(() => profile.local.data.get('settings').googlecloud.voice === 'bg-BG-Standard-A');
  assert.equal(page.$('#googlecloud-models').value, 'standard');
});

test('Google Cloud paid previews use the configured locale and the normal spending controls', async () => {
  const s = { ...structuredClone(DEFAULT_SETTINGS), engine: 'googlecloud' };
  assert.equal(previewText(s), PREVIEW_TEXT);
  assert.equal(previewTier(s), 'paid');
  assert.equal(s.previews.autoPaid, false);
  s.googlecloud.voice = 'hi-IN-Chirp3-HD-Kore';
  assert.equal(previewText(s), PREVIEW_TEXTS.hi);
  assert.equal(previewEstimate(s, MODELS.cost), Array.from(PREVIEW_TEXTS.hi).length / 1000 * 0.03);
  let calls = 0;
  await assert.rejects(withinBudget(s, () => calls++, { check: async () => ({ allow: false }) }), { code: 'budget-reached' });
  assert.equal(calls, 0);
  const quote = quoteExport(s, ['a'.repeat(1000)], MODELS.cost);
  assert.equal(quote.usd.likely, 0.03);
  assert.equal(quote.billing, 'per-character');
});

test('Google Cloud retries temporary limits only, honors single attempts and classifies invalid keys', async (t) => {
  const s = { engine: 'googlecloud', googlecloud: { ...DEFAULT_SETTINGS.googlecloud, apiKey: 'fake-key' } };
  const errors = [
    [429, { status: 'RESOURCE_EXHAUSTED', message: 'Requests per minute' }],
    [200],
    [429, { status: 'RESOURCE_EXHAUSTED', message: 'Requests per day' }],
    [429, { status: 'RESOURCE_EXHAUSTED', message: 'Requests per minute' }],
    [400, { details: [{ reason: 'API_KEY_INVALID' }] }],
    [503, { message: 'Unavailable' }],
  ];
  const request = t.mock.method(globalThis, 'fetch', async () => {
    const [status, error] = errors.shift();
    return status === 200 ? opusResponse() : Response.json({ error }, { status });
  });
  const speak = (options) => synthesize(s, 'English sample.', options);
  let retries = 0;
  assert.equal((await speak({ beforeRetry: () => retries++ })).type, 'audio/ogg; codecs=opus');
  assert.equal(retries, 1);
  await assert.rejects(speak(), { code: 'daily-limit' });
  await assert.rejects(speak({ singleAttempt: true }), { status: 429 });
  await assert.rejects(speak(), (error) => {
    assert.equal(error.code, 'key-rejected');
    assert.equal(failureReason(error, { engine: s.engine }), 'auth');
    return true;
  });
  await assert.rejects(speak(), { status: 503, mayHaveBeenBilled: true });
  assert.equal(request.mock.callCount(), 6);
});

test('Google Cloud counts the text once when a successful response has unusable audio', async (t) => {
  const s = { engine: 'googlecloud', googlecloud: { ...DEFAULT_SETTINGS.googlecloud, apiKey: 'fake-key' } };
  const responses = [new Response('{'), Response.json({ audioContent: 'SUQzAAAA' })];
  const request = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  const records = [];
  for (let i = 0; i < 2; i++) {
    await assert.rejects(synthesizeCounted(synthesize, s, 'Sample', { report: (row) => records.push(row) }),
      { code: 'bad-response', mayHaveBeenBilled: true });
    assert.equal(records[i].attempts, 1);
    assert.equal(records[i].lostChars, 6);
    const bucket = { micros: 0 };
    pricing(MODELS.cost)(bucket, records[i]);
    assert.equal(bucket.micros, 180);
  }
  assert.equal(request.mock.callCount(), 2);
});

test('offscreen reading checks permission before transmission, rejects malformed audio and stops when cancelled', async () => {
  const previous = Object.fromEntries(['chrome', 'location', 'fetch'].map((k) => [k, globalThis[k]]));
  let allowed = false,
    calls = 0;
  try {
    globalThis.location = { protocol: 'chrome-extension:' };
    globalThis.chrome = {
      runtime: {
        sendMessage: async (msg) => {
          assert.equal(msg.target, 'background');
          assert.equal(msg.type, 'remote-speech-allowed');
          return { allowed };
        },
      },
    };
    globalThis.fetch = async () => {
      calls++;
      return Response.json({ audioContent: 'bm90LW1wMw==' });
    };
    const s = { engine: 'googlecloud', googlecloud: { ...DEFAULT_SETTINGS.googlecloud, apiKey: 'fake-key' } };
    await assert.rejects(synthesize(s, 'Blocked'), /On-device only/);
    assert.equal(calls, 0);
    allowed = true;
    await assert.rejects(synthesize(s, 'Bad audio'), /no valid Ogg Opus/);
    assert.equal(calls, 1);
    await assert.rejects(synthesize(s, 'Stopped', { signal: AbortSignal.abort() }), { cancelled: true });
    assert.equal(calls, 1);
  } finally {
    for (const [key, value] of Object.entries(previous))
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
  }
});
