// Opens the guide's sample files (make-samples.mjs) in the built extension, checks that Tellry reads
// them, and makes the two sample recordings with Phonon, one of its free voices:
//
//   npm run build
//   CHROME_FOR_TESTING=/path/to/chrome node scripts/make-sample-audio.mjs [--read-only] [profile folder] [folder for pictures]
//
// The voice's files (about 40 MB) come from Hugging Face the first time; name a profile folder to keep
// them. --read-only checks that the files read properly, without making the recordings.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { openZip } from '../src/zip-reader.js';
import { copyExtension, launchWithExtension, openSettings, removeFolder, until, wait } from './smoke-kit.mjs';

const samples = resolve('site/guide/samples');
const folders = process.argv.slice(2).filter((word) => !word.startsWith('--')), readOnly = process.argv.includes('--read-only');
const [userDataDir, pictures] = folders.map((folder) => resolve(folder));
if (pictures) mkdirSync(pictures, { recursive: true });
const downloads = mkdtempSync(join(tmpdir(), 'tellry-samples-'));
const extension = copyExtension('dist');
const app = await launchWithExtension('dist', { extension, userDataDir, args: ['--host-resolver-rules=MAP nothing.invalid 127.0.0.1'] });
const IMOGEN = 'gDT1nz7Ie36ZhL-C';
try {
  await (await app.browser.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  const settings = await openSettings(app.browser, app.id, { engine: 'phonon', phonon: { voice: IMOGEN, device: 'auto' }, rate: 1, rememberReading: false });
  await settings.evaluateOnNewDocument(() => { delete window.showDirectoryPicker; }); // so that files come as downloads
  await settings.goto(`chrome-extension://${app.id}/options.html#export`);
  await settings.reload({ waitUntil: 'load' });

  const read = async (name) => {
    const page = await app.browser.newPage();
    await page.setViewport({ width: 1120, height: 900 });
    await page.goto(`chrome-extension://${app.id}/reader.html?open`, { waitUntil: 'load' });
    await page.bringToFront();
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('.pdf-file-button')]);
    await chooser.accept([join(samples, name)]);
    return page;
  };
  const words = (page) => page.$eval('#reader-article', (el) => el.innerText);
  const inText = async (page, some, timeout = 90000) => {
    await page.waitForFunction((some) => document.querySelector('#reader-article')?.textContent.includes(some), { timeout }, some)
      .catch(async () => { throw new Error(`"${some}" isn't in: ${await words(page)}`); });
    if (pictures) await page.screenshot({ path: join(pictures, `${(await page.title()).replace(/\W+/g, '-')}.png`), fullPage: true });
  };
  const make = async (page, name, title, book) => {
    const tabId = await page.evaluate(async () => (await chrome.tabs.getCurrent()).id);
    await settings.bringToFront();
    await settings.evaluate((request) => chrome.storage.session.set({ exportRequest: request }), { tabId, title });
    await settings.waitForSelector('#export-start:not([hidden])', { visible: true });
    if (book) {
      await settings.$eval('#book-m4b', (el) => el.click());
      await settings.waitForSelector('#book-details', { visible: true });
      for (const [field, value] of [['#book-title', title], ['#book-author', book.author]]) {
        await settings.$eval(field, (el, value) => { el.value = value; for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); }, value);
      }
      await (await settings.$('#book-art')).uploadFile(book.cover);
    }
    await wait(1500);
    if (await settings.$eval('#export-agree-row', (el) => el.checkVisibility())) await settings.$eval('#export-agree', (el) => el.click());
    await settings.waitForSelector('#export-start:enabled');
    console.log(await settings.$eval('#export-facts', (el) => el.innerText.replace(/\s+/g, ' ')));
    if (pictures) await settings.screenshot({ path: join(pictures, `making ${name}.png`), fullPage: true });
    await settings.$eval('#export-start', (el) => el.click());
    const save = await settings.waitForFunction((list) => [...document.querySelectorAll(`${list} :is(button, a)`)]
      .find((el) => el.checkVisibility() && /^(Save|Download)/.test(el.textContent.trim())), { timeout: 240000, polling: 300 }, book ? '#book-files' : '#export-files');
    if (pictures) await settings.screenshot({ path: join(pictures, `made ${name}.png`), fullPage: true });
    await save.click();
    const file = await until(() => readdirSync(downloads).find((file) => extname(file) === extname(name)), `${name} to be saved`);
    copyFileSync(join(downloads, file), join(samples, name));
    console.log(`${name}  ${Math.round(statSync(join(samples, name)).size / 1024)} KB  (saved as ${file})`);
  };

  const scan = await read('tellry-sample-scan.pdf');
  await scan.waitForSelector('#pdf-run-ocr', { visible: true });
  await scan.click('#pdf-run-ocr');
  await inText(scan, 'garden fork');
  console.log(`--- the scan, as recognised\n${await words(scan)}\n---`);
  for (const some of ['forty minutes slow', 'Mr Odum said he', 'Keith was asleep', 'twenty to eight by any other']) assert.ok((await words(scan)).replace(/\s+/g, ' ').includes(some), some);

  const paper = await read('tellry-sample.pdf');
  await inText(paper, 'He has eaten one of them.');
  console.log(`--- the PDF, as read\n${await words(paper)}\n---`);
  assert.ok(!/Every Thursday, roughly|A sample to try|Page \d/.test(await words(paper)), 'headers, footers and page numbers are left out');
  if (!readOnly) await make(paper, 'tellry-sample.mp3', 'Town clock found');

  const book = await read('tellry-sample-book.epub');
  await inText(book, 'it is forty minutes slow.');
  if (!readOnly) {
    const cover = join(downloads, 'cover.jpg');
    writeFileSync(cover, await (await openZip(readFileSync(join(samples, 'tellry-sample-book.epub')))).readBytes('book/cover.jpg'));
    await make(book, 'tellry-sample-book.m4b', 'The Clock That Went for a Walk', { author: 'The Kettleby Courier', cover });
  }
} finally {
  await app.close();
  for (const folder of [extension, downloads]) removeFolder(folder);
}
