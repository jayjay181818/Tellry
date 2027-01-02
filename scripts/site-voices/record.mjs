// Records the home page's sentences with Phonon, one of Tellry's own free voices, on this computer.
// The first of three steps; docs/website.md has them all.
//
//   node scripts/site-voices/record.mjs <model folder> <work folder> [--seed=7] [sentence ...]
//
// With no sentences named it records them all. It needs Chrome for Testing and ffmpeg. The model
// folder holds Phonon's config.json, tokenizer.json, model.q8.gguf and voices/, which are checked
// against src/model-pins.json. Nothing is downloaded and nothing is sent anywhere.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chromePath } from '../smoke-kit.mjs';

const options = process.argv.slice(2).filter((word) => word.startsWith('--'));
const [model, work, ...only] = process.argv.slice(2).filter((word) => !word.startsWith('--'));
if (!model || !work) throw new Error('node scripts/site-voices/record.mjs <model folder> <work folder> [--seed=7] [sentence ...]');
const seed = Number(options.find((option) => option.startsWith('--seed='))?.slice(7) ?? 7);

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { voices, lines } = json('lines.json');
const unknown = only.filter((id) => !lines[id]);
if (unknown.length) throw new Error(`Not in lines.json: ${unknown.join(', ')}`);

// What to say, in which voice, and what the recogniser should listen for. A sentence that's always
// in one voice goes with the others like it, under "cast".
const jobs = [];
for (const [id, { shown, say = shown, heard = say, by }] of Object.entries(lines)) {
  if (only.length && !only.includes(id)) continue;
  const plain = (words) => words.replaceAll('’', "'");
  for (const voice of by ? [by] : Object.keys(voices)) jobs.push({ name: `${by ? 'cast' : voice}.${id}`, voice: voices[voice], say: plain(say).replaceAll('_', ' '), heard: plain(heard) });
}

const { repos } = json('../../src/model-pins.json');
const pinned = { ...repos['gradium/phonon-31m-en'].files, ...repos['gradium/phonon-voices'].files };
for (const file of ['config.json', 'tokenizer.json', 'model.q8.gguf', ...new Set(jobs.map((job) => `voices/${job.voice}.safetensors`))]) {
  const path = join(model, file), repo = file.startsWith('voices/') ? 'gradium/phonon-voices' : 'gradium/phonon-31m-en';
  const from = `https://huggingface.co/${repo}/resolve/${repos[repo].revision}/${file}`;
  if (!existsSync(path)) throw new Error(`${path} is missing. It comes from ${from}`);
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== pinned[file].sha256) throw new Error(`${path} isn't the file Tellry uses, which is ${from}`);
}

const types = { '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const isolated = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin' };
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname === '/') return response.writeHead(200, { ...isolated, 'content-type': 'text/html' }).end('<!doctype html><title>Recording</title><link rel="icon" href="data:,">');
  const path = pathname.startsWith('/phonon-tts/') ? join('node_modules', pathname) : join(model, pathname);
  if (!existsSync(path)) return response.writeHead(404, isolated).end();
  response.writeHead(200, { ...isolated, 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });

const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ['--enable-unsafe-webgpu'] });
try {
  const [page] = await browser.pages();
  page.on('console', (message) => { if (message.type() === 'error') console.log('page:', message.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const { PhononTTS } = await import('/phonon-tts/index.js');
    window.tts = await PhononTTS.load({ lang: 'en', model: { weights: { q8: '/model.q8.gguf' }, tokenizer: '/tokenizer.json', config: '/config.json' }, device: 'auto', cache: false });
    window.added = new Set();
  });
  for (const folder of ['wav', 'wav16']) mkdirSync(join(work, folder), { recursive: true });
  for (const { name, voice, say } of jobs) {
    const sound = await page.evaluate(async (voice, say, seed) => {
      if (!window.added.has(voice)) {
        await window.tts.addVoice(voice, await (await fetch(`/voices/${voice}.safetensors`)).arrayBuffer());
        window.added.add(voice);
      }
      const bytes = new Uint8Array(await (await window.tts.synthWav(say, { voice, seed })).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(text);
    }, voice, say, seed);
    writeFileSync(join(work, 'wav', `${name}.wav`), Buffer.from(sound, 'base64'));
    // Windows' recogniser, the next step, wants 16 kHz.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(work, 'wav', `${name}.wav`), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', join(work, 'wav16', `${name}.wav`)]);
  }
  writeFileSync(join(work, 'heard.json'), `${JSON.stringify(Object.fromEntries(jobs.map(({ name, heard }) => [name, heard])), null, 1)}\n`);
  console.log(`${jobs.length} recordings in ${work}`);
} finally {
  await browser.close();
  server.close();
}
