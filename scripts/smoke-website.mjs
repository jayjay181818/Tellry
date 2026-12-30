// Real Chrome: the website's home page reads itself aloud, in light and dark, and asks for nothing
// but its own files. test/website.test.js checks its words, recordings and links.
//   node scripts/smoke-website.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { buildSite } from './build-site.mjs';
import { chromePath, removeFolder, startServer } from './smoke-kit.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const folder = mkdtempSync(join(tmpdir(), 'tellry-site-'));
buildSite(folder);
const pages = {};
for (const name of readdirSync(folder, { recursive: true })) {
  const path = join(folder, name), address = `/Tellry/${name.replaceAll('\\', '/')}`;
  if (!statSync(path).isFile()) continue;
  pages[address] = { body: readFileSync(path), type: TYPES[extname(name)] ?? 'application/octet-stream' };
  if (address.endsWith('/index.html')) pages[address.slice(0, -10)] = pages[address];
}
const server = await startServer(pages);
const home = `${server.origin}/Tellry/`;
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const problems = [];

async function open(address, { width = 1280, scheme = 'light' } = {}) {
  const page = await browser.newPage();
  page.on('pageerror', (error) => problems.push(`${address}: ${error.stack || error}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`${address}: ${message.text()}`); });
  page.on('request', (request) => { if (!request.url().startsWith(home) && !/^(data|blob):/.test(request.url())) problems.push(`${address} asked for ${request.url()}`); });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  await page.setViewport({ width, height: 800 });
  await page.goto(home + address);
  return page;
}
const until = (page, check, ...values) => page.waitForFunction(check, { timeout: 15000, polling: 50 }, ...values);
const isDark = (page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme.includes('dark') && document.documentElement.classList.contains('dark'));
/** The words marked as being read. */
const reading = () => [...CSS.highlights.get('t-sentence')].map(String).join(' ');

try {
  console.log(await browser.version());
  const page = await open('');
  await page.bringToFront();
  // Observe the actual decoded clicks in muted Chrome. The two recordings differ in length.
  await page.evaluate(() => {
    window.clicks = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      window.clicks.push(this.buffer.duration);
    };
  });
  await page.click('#read');
  await until(page, reading);
  const first = await page.evaluate(reading);
  assert.equal(first, 'Tellry reads web pages aloud.');
  await until(page, (before) => { const now = [...CSS.highlights.get('t-sentence')].map(String).join(' '); return now && now !== before; }, first);
  assert.equal(await page.evaluate(reading), 'Here, let it read you this one.');
  assert.equal(await page.$eval('#player', (player) => player.hidden), false);
  console.log('PASS: Read this page reads the headline, then goes on to the next sentence.');

  await page.click('[data-from="n0"]');
  await until(page, () => [...CSS.highlights.get('t-sentence')].map(String).join(' ') === 'Teach it a name');
  await page.click('.voice[data-voice="imogen"]');
  await until(page, () => performance.getEntriesByName(new URL('home/voices/imogen.ogg', location.href).href).length);
  await page.click('#player .play');
  console.log('PASS: it can start from any part of the page, and in another voice.');

  assert.equal(await isDark(page), false);
  await page.focus('.cord button');
  await page.keyboard.press('Enter');
  await until(page, () => document.documentElement.classList.contains('dark') && window.clicks.length);
  for (const address of ['', 'guide/', 'privacy.html', 'goodbye.html']) {
    const other = await open(address);
    assert.equal(await isDark(other), true, `${address || 'home'} stays dark`);
    await other.close();
  }
  console.log('PASS: dark is kept from page to page.');

  await page.bringToFront();
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.focus('.cord button');
  await page.keyboard.press('Space');
  await until(page, () => !document.documentElement.classList.contains('dark') && window.clicks.length >= 2);
  const clicks = await page.evaluate(() => window.clicks);
  assert.equal(clicks.length, 2);
  assert.ok(Math.abs(clicks[0] - 0.142) < 0.002 && Math.abs(clicks[1] - 0.118) < 0.002);
  console.log('PASS: the cord plays one dark click and one light click, including with reduced motion.');

  for (const address of ['', 'guide/', 'guide/voices.html', 'privacy.html', 'goodbye.html']) {
    const other = await open(address, { width: 320, scheme: 'dark' });
    assert.ok(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${address || 'home'} fits a narrow screen`);
    await other.close();
  }
  console.log('PASS: every kind of page fits a screen 320 pixels wide.');
  assert.deepEqual(problems, []);
  console.log('PASS: no errors, and nothing asked of another site.');
} finally {
  await browser.close();
  await server.close();
  removeFolder(folder);
}
