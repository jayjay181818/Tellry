// The website's home page (site/index.html): its words match their recordings, what it says matches
// the extension, and nothing on the website comes from another site. docs/website.md explains how it
// works, and scripts/smoke-website.mjs tries it in Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { JSDOM } from 'jsdom';
import { buildSite } from '../scripts/build-site.mjs';
import { ACCENTS } from '../src/accent-colours.js';
import { isCommentSection } from '../src/comments.js';
import { extractHtmlBlocks } from '../src/html-blocks.js';
import { SENTENCE_STYLES } from '../src/reading-display.js';
import { PHONON_VOICES } from '../src/settings.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const { document, window } = new JSDOM(read('site/index.html')).window.document.defaultView;
const all = (query, within = document) => [...within.querySelectorAll(query)];
const text = (element) => element.textContent.replace(/\s+/g, ' ').trim();
const { voices, lines } = JSON.parse(read('scripts/site-voices/lines.json'));
const sentences = all('.s');

// The page's own scripts, against that page.
Object.assign(globalThis, {
  document, window, NodeFilter: window.NodeFilter, innerHeight: 800, scrollY: 0,
  matchMedia: () => ({ matches: false, addEventListener() {} }), ResizeObserver: class { observe() {} },
});
const { at, words, COLOURS } = await import('../site/home/text.js');

test('every sentence on the page is the one that was recorded', () => {
  assert.deepEqual(sentences.map((el) => el.dataset.id).sort(), Object.keys(lines).sort());
  for (const el of sentences) {
    const { shown, by } = lines[el.dataset.id];
    assert.equal(text(el), shown, `${el.dataset.id} has changed, so it has to be recorded again (docs/website.md)`);
    assert.equal(el.dataset.by, by, el.dataset.id);
  }
});

for (const voice of [...Object.keys(voices), 'cast']) {
  test(`${voice}'s recordings are all there, with a time for each word`, () => {
    const recordings = JSON.parse(read(`site/home/voices/${voice}.json`));
    const sound = readFileSync(new URL(`../site/home/voices/${voice}.ogg`, import.meta.url));
    assert.deepEqual(Object.keys(recordings).sort(), Object.keys(lines).filter((id) => Boolean(lines[id].by) === (voice === 'cast')).sort());
    let end = 0;
    for (const [id, { from, size, seconds, words: times, levels }] of Object.entries(recordings)) {
      assert.equal(from, end, `${id} starts where the one before it ends`);
      assert.equal(sound.toString('latin1', from, from + 4), 'OggS', `${id} is a sound of its own`);
      assert.equal(times.length, words(at[id]).length * 2, `${id}: a start and an end for each word`);
      for (let i = 2; i < times.length; i += 2) assert.ok(times[i] >= times[i - 2], `${id}: word ${i / 2} starts before the one in front of it`);
      assert.ok(times.at(-1) <= seconds * 100 + 1, `${id}: the last word ends in time`);
      assert.match(levels, /^[A-Za-z0-9+/]+$/);
      assert.ok(Math.abs(levels.length / 5 / 12 - seconds) < 0.2, `${id}: levels all the way through`);
      end = from + size;
    }
    assert.equal(end, sound.length);
    assert.ok(sound.length < 320_000, `${sound.length} bytes is a lot to wait for`);
  });
}

test('buttons lead somewhere, and everything has a name', () => {
  const ids = all('[id]').map((el) => el.id);
  assert.deepEqual(ids.filter((id, n) => ids.indexOf(id) !== n), [], 'each id is used once');
  for (const el of all('[data-to]')) assert.ok(ids.includes(el.dataset.to), el.dataset.to);
  for (const el of all('[data-from]')) assert.ok(at[el.dataset.from], el.dataset.from);
  for (const el of all('a[href^="#"]')) assert.ok(ids.includes(el.hash.slice(1)), el.hash);
  for (const el of all('use')) assert.ok(ids.includes(el.getAttribute('href').slice(1)), el.getAttribute('href'));
  for (const el of all('button, a, input')) assert.ok(text(el) || el.getAttribute('aria-label') || el.title || el.labels?.length, el.outerHTML.slice(0, 120));
  // The store, the README and older links point at these.
  for (const id of ['features', 'voices', 'kindle', 'privacy', 'install']) assert.ok(ids.includes(id), id);
});

test('what the page says about Tellry is true of the extension', () => {
  const page = text(document.body), names = Object.values(PHONON_VOICES);
  assert.equal(names.length, 42);
  assert.match(page, /one of 42 English voices in this set/);
  assert.match(page, /Phonon has 42,/);
  assert.equal(names.filter((name) => name.endsWith('(character)')).length, 12);
  assert.match(page, /Twelve of us come from storybooks/);
  for (const row of all('.voice')) {
    const name = PHONON_VOICES[voices[row.dataset.voice]];
    assert.ok(name?.startsWith(`${text(row.querySelector('b'))} (`), `${row.dataset.voice} is ${name}`);
    assert.equal(row.dataset.tellry, name, 'what to pick in Tellry to use it');
    assert.ok(read('site/guide/voices.md').includes(`| ${text(row.querySelector('b'))} | ${name} |`), `${name} is in the guide`);
  }
  assert.equal(all('.voice').length, 6);
  const engines = new Set([...read('src/options.html').matchAll(/class="engine" data-engine="(\w+)"/g)].map((match) => match[1]));
  assert.equal(engines.size, 12);
  assert.match(page, /Tellry has eleven more engines/);
  const newEnough = `Chrome ${JSON.parse(read('manifest.json')).minimum_chrome_version} or newer`;
  assert.ok(page.includes(`Needs ${newEnough}`));
  assert.ok(read('scripts/build-guide.mjs').includes(`Needs ${newEnough}`));
  const described = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
  assert.ok(described.operatingSystem.startsWith(newEnough));
  assert.equal(described.offers.price, '0');
  assert.deepEqual(COLOURS, SENTENCE_STYLES);
  assert.ok(read('site/style.css').includes(`--accent: ${ACCENTS.green.base};`));
});

test('Tellry leaves out of this page what the page says it leaves out', () => {
  const sample = document.querySelector('.sample');
  const { blocks } = extractHtmlBlocks(sample);
  const kept = blocks.map((block) => block.text).join('\n');
  assert.match(kept, /Town clock found/);
  assert.match(kept, /It is forty minutes slow/);
  assert.doesNotMatch(kept, /Puzzles|Subscribe/);
  assert.ok(isCommentSection(sample.querySelector('.comments')));
});

test('Google can tell whose website it is', () => {
  // Search Console asks for this file for as long as the website is in it. It says nothing about visitors.
  const name = 'googlec7f7903c44cfe7d5.html';
  assert.equal(read(`site/${name}`), `google-site-verification: ${name}`);
});

test('nothing on the website comes from another site', () => {
  const out = mkdtempSync(join(tmpdir(), 'tellry-site-'));
  try {
    buildSite(out);
    const files = readdirSync(out, { recursive: true }).map((name) => join(out, name)).filter((path) => statSync(path).isFile());
    const pages = files.filter((path) => extname(path) === '.html');
    assert.ok(pages.length > 15);
    for (const path of pages) {
      const { document: page } = new JSDOM(readFileSync(path, 'utf8')).window;
      const fetched = [...all('[src], [srcset], [poster]', page), ...all('link[rel]:not([rel=canonical], [rel=prev], [rel=next])', page), ...all('object, embed, iframe', page)];
      for (const el of fetched) for (const name of ['src', 'srcset', 'poster', 'href', 'data']) assert.doesNotMatch(el.getAttribute(name) ?? '', /^\s*(\w+:)?\/\//, `${path}: ${el.outerHTML.slice(0, 160)}`);
      for (const el of all('style, [style]', page)) assert.doesNotMatch(el.getAttribute('style') ?? el.textContent, /url\(\s*['"]?(\w+:)?\/\//, path);
    }
    for (const path of files.filter((file) => extname(file) === '.css')) assert.doesNotMatch(readFileSync(path, 'utf8'), /(url\(|@import)\s*['"]?(\w+:)?\/\//, path);
    for (const path of files.filter((file) => extname(file) === '.js')) assert.doesNotMatch(readFileSync(path, 'utf8'), /(from|import|import\(|fetch\(|sendBeacon\(|\.src\s*=)\s*['"`](\w+:)?\/\//, path);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
