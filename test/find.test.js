// The website's search (site/find.js): what people type finds the right part of the guide, and the right
// thing on the home page's list. Add a search here when someone couldn't find something.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { buildSite } from '../scripts/build-site.mjs';
import { homeTasks } from '../scripts/build-guide.mjs';
import { pattern, searcher, stem, words } from '../site/find.js';

const out = mkdtempSync(join(tmpdir(), 'tellry-find-'));
buildSite(out);
const sections = JSON.parse(readFileSync(join(out, 'guide/search.json'), 'utf8'));
rmSync(out, { recursive: true, force: true });
const html = readFileSync('site/index.html', 'utf8');
const { document } = new JSDOM(html).window;
// As home/tasks.js makes them.
const tasks = [...document.querySelectorAll('.tasks .group')].flatMap((group) => [...group.querySelectorAll('details')].map((task) => ({
  id: task.dataset.task, title: task.querySelector('summary').textContent, page: group.querySelector('h3').textContent, text: task.querySelector('ol').textContent, also: task.dataset.also,
})));
const guide = searcher(sections), home = searcher(tasks);

/** Typed: where the guide's search leads first, then what the home page's search picks ('' for nothing). */
const SEARCHES = {
  'PDF': ['documents.html#open-a-file-or-paste-text', 'pdf'],
  'read a PDF aloud': ['documents.html#open-a-file-or-paste-text', 'pdf'],
  'PDF reader': ['documents.html#open-a-file-or-paste-text', 'pdf'],
  'how do I read a PDF': ['documents.html#open-a-file-or-paste-text', 'pdf'],
  'scanned PDF': ['documents.html#read-a-scan-or-a-picture', 'scan'],
  'OCR': ['documents.html#read-a-scan-or-a-picture', 'scan'],
  'EPUB': ['documents.html#open-a-file-or-paste-text', 'file'],
  'read an EPUB aloud': ['documents.html#open-a-file-or-paste-text', 'file'],
  'dyslexia': ['documents.html#make-it-comfortable-to-read', 'easier'],
  'MP3': ['save-audio.html#make-an-mp3', 'mp3'],
  'PDF to MP3': ['save-audio.html#make-an-mp3', 'mp3'],
  'text to MP3': ['save-audio.html#make-an-mp3', 'mp3'],
  'convert PDF to audio': ['save-audio.html#make-an-mp3', 'mp3'],
  'save as audio': ['save-audio.html', 'mp3'],
  'make an audiobook': ['audiobooks.html', 'book'],
  'EPUB to M4B': ['audiobooks.html', 'book'],
  'EPUB audiobook': ['audiobooks.html', 'book'],
  'could not open the folder': ['audiobooks.html#if-you-cant-choose-a-folder', ''],
  'choose a writable folder': ['audiobooks.html#if-you-cant-choose-a-folder', ''],
  'listen offline': ['offline.html', 'offline'],
  'read aloud offline': ['offline.html', 'offline'],
  'offline TTS': ['offline.html', 'offline'],
  'offline voices': ['offline.html#download-a-voice', 'offline'],
  'download voice': ['offline.html#download-a-voice'],
  'privacy': ['offline.html#keep-everything-on-your-computer', 'private'],
  'read aloud': ['reading.html', 'page'],
  'text to speech': ['reading.html', 'page'],
  'tts': ['reading.html', 'page'],
  'read this page': ['reading.html', 'page'],
  'read selected text': ['reading.html#read-only-a-selection', 'selection'],
  'sleep timer': ['reading.html#set-a-sleep-timer', 'sleep'],
  'no sound': ['problems.html#theres-no-sound', 'nothing'],
  'I have no sound': ['problems.html#theres-no-sound', 'nothing'],
  'can’t hear anything': ['problems.html#theres-no-sound', 'nothing'],
  'not reading': ['problems.html#nothing-happens-when-i-press-read', 'nothing'],
  'nothing happens': ['problems.html#nothing-happens-when-i-press-read', 'nothing'],
  'read Google Docs': ['docs-and-kindle.html#google-docs', 'docs'],
  'read a Kindle book': ['docs-and-kindle.html#kindle', 'kindle'],
  'change voice': ['voices.html#pick-a-voice', 'voice'],
  'Phonon': ['voices.html#pick-an-engine'],
  'Reuben': ['voices.html#use-a-voice-you-heard-on-our-website', ''],
  'how much does it cost': ['keys-and-costs.html', 'spent'],
  'keyboard shortcuts': ['shortcuts.html', 'keys'],
  'install': ['install.html', ''],
  'add to Chrome': ['install.html', ''],
  'Brave': ['install.html#from-a-download', ''],
  'translate': ['sound.html#read-more-than-one-language', 'languages'],
  'highlighting': ['display.html#highlight-the-text', 'highlight'],
  'dark mode': ['display.html#use-dark-mode', 'dark'],
  // Misspelt.
  'pronounciation': ['sound.html#fix-a-pronunciation', 'say'],
  'audibook': ['audiobooks.html', 'book'],
  'kidnle': ['docs-and-kindle.html#kindle', 'kindle'],
};

test('What people type finds the right place first', () => {
  const wrong = [];
  for (const [typed, [section, task]] of Object.entries(SEARCHES)) {
    const inGuide = guide(typed).found[0]?.href, onList = home(typed).found[0]?.id ?? '';
    if (inGuide !== section) wrong.push(`the guide, for “${typed}”: ${inGuide}, not ${section}`);
    if (task !== undefined && onList !== task) wrong.push(`the home page, for “${typed}”: ${onList || 'nothing'}, not ${task || 'nothing'}`);
  }
  assert.deepEqual(wrong, []);
});

test('Everything on the home page’s list leads to its instructions, and the guide’s search knows it by that name', () => {
  const listed = homeTasks(html);
  assert.equal(listed.length, tasks.length);
  assert.ok(listed.length > 40);
  for (const { name, href } of listed) {
    assert.equal(guide(name).found[0]?.href, href || './', name);
    assert.equal(home(name).found[0]?.title, name);
  }
});

test('A task whose name has tags in it, or that leads nowhere, isn’t built', () => {
  const task = (name, href = 'guide/reading.html') => `<details name="task" data-task="page"><summary>${name}</summary><p><a href="${href}">More</a></p></details>`;
  assert.deepEqual(homeTasks(task('Shortcuts &amp; help')), [{ name: 'Shortcuts & help', also: '', href: 'reading.html' }]);
  for (const broken of [task('Hear <b>a page</b>'), task('<script>x</script>'), task(''), task('Hear a page', 'https://example.com/')]) assert.throws(() => homeTasks(broken), /each task needs a <summary> of plain text/);
});

test('When nothing has all of what’s typed, the closest is shown and said to be', () => {
  const { found, close } = guide('kindle dinosaurs');
  assert.ok(close);
  assert.equal(found[0].href, 'docs-and-kindle.html#kindle');
  assert.deepEqual(guide('zxqv'), { found: [], close: false });
  assert.deepEqual(guide('  …  '), { found: [], close: false });
});

test('A word is found in its other forms, and as it’s being typed', () => {
  assert.equal(stem('stopped'), stem('stop'));
  assert.equal(stem('voices'), stem('voice'));
  assert.equal(stem('reading'), stem('read'));
  assert.deepEqual(words('Can’t find café'), ['cant', 'find', 'cafe']);
  assert.equal(guide('pronunc').found[0].href, 'sound.html#fix-a-pronunciation');
  assert.deepEqual('Reading pages it has read'.match(pattern('read')), ['Reading', 'read']);
  assert.equal(pattern('   '), null);
});
