// Makes the pictures shown when someone shares a link to a page of the guide (site/guide/previews):
// the page's title in contents.json, on the website's sheet and desk, with a picture from the page.
// titles.json keeps the title each was made with, so that test/guide.test.js can tell when one is out
// of date. Run it after adding a page or changing its title, its description or its first picture:
//
//   node scripts/capture-previews.mjs [page…]
//
// CHROME_FOR_TESTING names the browser; otherwise Puppeteer's cache is searched.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { escapeHtml } from './guide-markdown.mjs';
import { chromePath, startServer } from './smoke-kit.mjs';

// For pages with no picture of their own.
const INSTEAD = { install: 'player', chats: 'side-panel', 'docs-and-kindle': 'reader-view', servers: 'voice-engines', problems: 'popup' };

const folder = 'site/guide/previews';
mkdirSync(folder, { recursive: true });
const shown = JSON.parse(readFileSync('site/guide/contents.json', 'utf8')).flatMap(({ pages }) => pages);
const wanted = process.argv.slice(2);
const titles = existsSync(`${folder}/titles.json`) ? JSON.parse(readFileSync(`${folder}/titles.json`, 'utf8')) : {};

const draw = ({ page, title, about }) => {
  const picture = /^!\[.*\]\((images\/[\w-]+\.webp)/m.exec(readFileSync(`site/guide/${page}.md`, 'utf8'))?.[1] ?? `images/${INSTEAD[page]}.webp`;
  return `<!doctype html><html lang="en" class="light"><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><style>
    body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: var(--desk); }
    .sheet { position: absolute; left: 48px; top: 48px; width: 690px; height: 534px; padding: 44px 48px; border-radius: 14px; background: #fff; }
    .name { display: flex; align-items: center; gap: 14px; font: 700 30px/1 var(--page); }
    .name img { width: 48px; }
    h1 { margin: 42px 0 26px; font-size: 54px; line-height: 1.32; text-wrap: balance; }
    h1 span { padding: 0 6px; margin-left: -6px; background: var(--mark); -webkit-box-decoration-break: clone; box-decoration-break: clone; border-radius: 4px; }
    p { margin: 0; font-size: 27px; line-height: 1.42; color: var(--muted); text-wrap: pretty; }
    .picture { position: absolute; left: 778px; top: 84px; width: 620px; border-radius: 12px; box-shadow: 0 14px 40px rgb(0 0 0 / 0.28); }
    .picture.tall { width: 374px; }
  </style><div class="sheet"><div class="name"><img src="/tellry.svg" alt="">Tellry guide</div>
    <h1><span>${escapeHtml(title.replace(/ · Tellry$/, ''))}</span></h1><p>${escapeHtml(about.split(/(?<=\.) /)[0])}</p></div>
    <img class="picture" src="/${picture}" alt="">`;
};

const files = { '/style.css': { body: readFileSync('site/style.css'), type: 'text/css' }, '/tellry.svg': { body: readFileSync('icons/tellry.svg'), type: 'image/svg+xml' } };
for (const name of readdirSync('site/fonts')) files[`/fonts/${name}`] = { body: readFileSync(`site/fonts/${name}`), type: 'font/woff2' };
for (const name of readdirSync('site/guide/images')) files[`/images/${name}`] = { body: readFileSync(`site/guide/images/${name}`), type: 'image/webp' };
for (const about of shown) files[`/${about.page}`] = { body: draw(about), type: 'text/html; charset=utf-8' };
const server = await startServer(files);
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  for (const about of shown.filter(({ page: name }) => !wanted.length || wanted.includes(name))) await take(page, about);
} finally {
  await browser.close();
  await server.close();
}
for (const name of Object.keys(titles)) if (!shown.some(({ page }) => page === name)) { delete titles[name]; rmSync(`${folder}/${name}.jpg`, { force: true }); }
writeFileSync(`${folder}/titles.json`, `${JSON.stringify(titles, null, 2)}\n`);

async function take(page, about) {
  await page.goto(`${server.origin}/${about.page}`);
  const over = await page.evaluate(async () => {
    await document.fonts.ready;
    const picture = document.querySelector('.picture'), sheet = document.querySelector('.sheet');
    picture.classList.toggle('tall', picture.naturalHeight > picture.naturalWidth * 1.3);
    return sheet.scrollHeight - sheet.clientHeight;
  });
  if (over > 0) throw new Error(`${about.page}: its title and description don’t fit, by ${over} pixels.`);
  const path = `${folder}/${about.page}.jpg`;
  await page.screenshot({ path, type: 'jpeg', quality: 88 });
  titles[about.page] = about.title;
  console.log(`${about.page}.jpg  ${Math.round(statSync(path).size / 1024)} KB`);
}
