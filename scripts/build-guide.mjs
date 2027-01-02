// Builds the website's guide: site/guide/*.md into <out>/guide/*.html, plus what its search looks
// through (search.json). contents.json gives the order, and how each page appears in a search engine
// and in a shared link: its title there, what it's about, and the campaign its store links name
// (docs/store-links.md). Its "also" has other words to find a section by, under the section's id, or
// under "" for the top of the page. Called by build-site.mjs. docs/website.md explains the rest.
//
// Everything a reader could trip over stops the build: a link to a page or section that isn't there,
// a picture or a sample file that's missing or that nothing uses, a page left out of contents.json.
// File names are compared exactly, as the published site does, whatever the computer building it does.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escapeHtml, renderMarkdown } from './guide-markdown.mjs';

export const SITE = 'https://jayjay181818.github.io/Tellry/';
const REPOSITORY = 'https://github.com/jayjay181818/Tellry';
const STORE = 'https://chromewebstore.google.com/detail/tellry/oldghehkhfmajhkcldgidjecopckgjdl';
/** The store's page for Tellry, saying which part of the guide someone came from (docs/store-links.md). */
export const storeLink = (campaign = 'tellry_install') => `${STORE}?utm_source=docs&utm_medium=referral&utm_campaign=${campaign}`;

/** A .webp picture's size in pixels, from its header. */
export function webpSize(bytes) {
  const kind = bytes.toString('latin1', 12, 16);
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null;
  if (kind === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') { const bits = bytes.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
  return null;
}

const address = (page) => (page === 'index' ? './' : `${page}.html`);

/**
 * The home page's list of things to do, each with the part of the guide it leads to: [{ name, also, href }, …].
 * A name has to be plain text, as nothing here takes tags out.
 */
export function homeTasks(html) {
  const text = (part) => part.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
  return [...html.matchAll(/<details name="task"([^>]*)>([\s\S]*?)<\/details>/g)].map(([, about, inside]) => {
    const name = /<summary>([^<]+)<\/summary>/.exec(inside)?.[1], href = /href="guide\/([^"]*)"/.exec(inside)?.[1];
    if (!name || href === undefined) throw new Error(`site/index.html: each task needs a <summary> of plain text and a link into the guide, unlike <details name="task"${about}>.`);
    return { name: text(name), also: text(/data-also="([^"]*)"/.exec(about)?.[1] ?? ''), href };
  });
}

export function buildGuide(source, out, { tasks = [] } = {}) {
  const files = readdirSync(source);
  const inFolder = (name) => (files.includes(name) ? readdirSync(join(source, name)) : []);
  const pictures = inFolder('images'), samples = inFolder('samples'), previews = inFolder('previews').filter((name) => name.endsWith('.jpg')), walkthroughs = inFolder('try');
  const contents = JSON.parse(readFileSync(join(source, 'contents.json'), 'utf8'));
  const shown = new Map(contents.flatMap((group) => group.pages.map((about) => [about.page, about])));
  const order = contents.flatMap((group) => group.pages.map(({ page }) => page));
  const problems = [];
  for (const file of files.filter((name) => name.endsWith('.md'))) if (!order.includes(file.slice(0, -3))) problems.push(`${file} isn’t in contents.json.`);
  for (const page of order) if (!files.includes(`${page}.md`)) problems.push(`contents.json lists ${page}, but there’s no ${page}.md.`);
  if (new Set(order).size !== order.length) problems.push('contents.json lists a page twice.');
  for (const { page, title, about } of shown.values()) if (!title || !about) problems.push(`contents.json doesn’t give ${page} a title and what it’s about.`);
  for (const page of order) if (!previews.includes(`${page}.jpg`)) problems.push(`There’s no picture for a shared link to ${page}. Run node scripts/capture-previews.mjs.`);
  if (problems.length) throw new Error(`site/guide: ${problems.join(' ')}`);

  const links = [];
  const used = new Set();
  const pages = new Map(order.map((page) => {
    const file = `${page}.md`;
    let shown = 0;
    const link = (href, fail) => {
      if (href.startsWith(SITE)) return `../${href.slice(SITE.length)}`;
      if (/^https:\/\//.test(href)) return href;
      const sample = /^samples\/([\w.-]+)$/.exec(href)?.[1];
      if (sample) {
        if (!samples.includes(sample)) fail(`There’s no sample ${sample}.`);
        used.add(sample);
        return href;
      }
      const local = href && /^(?:([\w-]+)\.md)?(?:#([^#]+))?$/.exec(href);
      if (!local) fail(`Link to a page as name.md, a section as name.md#section, or a full https:// address, not “${href}”.`);
      const to = local[1] || page;
      links.push({ to, id: local[2], fail });
      return (local[1] ? address(to) : '') + (local[2] ? `#${local[2]}` : '');
    };
    const image = ({ src, alt }, fail) => {
      const name = /^images\/([\w-]+\.webp)$/.exec(src)?.[1];
      if (!name) fail(`Pictures are .webp files in site/guide/images, written images/name.webp, not “${src}”.`);
      if (!pictures.includes(name)) fail(`There’s no picture images/${name}.`);
      const size = webpSize(readFileSync(join(source, 'images', name)));
      if (!size) fail(`images/${name} isn’t a .webp picture.`);
      used.add(name);
      // Captured at twice their size, so they stay sharp.
      return `<a href="${src}"><img src="${src}" alt="${escapeHtml(alt)}" width="${Math.round(size.width / 2)}" height="${Math.round(size.height / 2)}"${shown++ ? ' loading="lazy"' : ''}></a>`; // the first is often in view at once
    };
    return [page, renderMarkdown(readFileSync(join(source, file), 'utf8'), { file: `site/guide/${file}`, link, image })];
  }));
  for (const { to, id, fail } of links) {
    if (!pages.has(to)) fail(`There’s no page ${to}.md.`);
    if (id && !pages.get(to).sections.some((section) => section.id === id)) fail(`${to}.md has no section #${id}.`);
  }
  const unused = pictures.filter((name) => !used.has(name));
  if (unused.length) throw new Error(`site/guide/images: no page shows ${unused.join(', ')}.`);
  const spare = samples.filter((name) => !used.has(name));
  if (spare.length) throw new Error(`site/guide/samples: no page links to ${spare.join(', ')}.`);

  const name = (page) => (page === 'index' ? 'Start here' : pages.get(page).title);
  const menu = (current) => contents.map(({ title, pages: group }) => `<section><h2>${escapeHtml(title)}</h2><ul>${group.map(({ page }) => {
    if (page !== current) return `<li><a href="${address(page)}">${escapeHtml(name(page))}</a></li>`;
    const inside = pages.get(page).sections.filter((section) => section.level === 2);
    return `<li><a href="${address(page)}" aria-current="page">${escapeHtml(name(page))}</a>${inside.length ? `<ul>${inside.map((s) => `<li><a href="#${s.id}">${escapeHtml(s.title)}</a></li>`).join('')}</ul>` : ''}</li>`;
  }).join('')}</ul></section>`).join('\n');

  const target = join(out, 'guide');
  mkdirSync(target, { recursive: true });
  for (const file of ['guide.css', 'guide.js']) cpSync(join(source, file), join(target, file));
  for (const [folder, inside] of Object.entries({ images: pictures, samples, previews, try: walkthroughs })) for (const file of inside) cpSync(join(source, folder, file), join(target, folder, file));
  order.forEach((page, i) => {
    const step = (to, words, rel) => (to ? `<a rel="${rel}" href="${address(to)}"><span>${words}</span>${escapeHtml(name(to))}</a>` : '<span></span>');
    writeFileSync(join(target, `${page}.html`), layout({
      ...pages.get(page), html: pages.get(page).html.replace(/<a (?=href="samples\/[^"]+\.(?:pdf|epub|m4b)")/g, '<a download '), page, shown: shown.get(page), walkthrough: walkthroughs.includes(`${page}.js`), menu: menu(page), previous: step(order[i - 1], 'Previous', 'prev'), next: step(order[i + 1], 'Next', 'next'),
    }));
  });
  // A section can also be found by what the home page calls the same thing.
  const search = order.flatMap((page) => pages.get(page).sections.map((section) => ({
    page: name(page), title: section.id ? section.title : name(page), href: address(page) + (section.id && `#${section.id}`), text: section.text,
  })));
  const add = (href, words, missing) => {
    const section = search.find((one) => one.href === href);
    if (!section) throw new Error(missing);
    section.also = [section.also, words].filter(Boolean).join(', ');
    return section;
  };
  for (const { name, href, also } of tasks) (add(href || './', also, `site/index.html: “${name}” leads to guide/${href}, which isn’t there.`).asked ??= []).push(name);
  for (const { page, also = {} } of shown.values()) {
    for (const [id, words] of Object.entries(also)) add(address(page) + (id && `#${id}`), words, `contents.json: ${page} has no section #${id}.`);
  }
  writeFileSync(join(target, 'search.json'), JSON.stringify(search));
  return order;
}

const layout = ({ title, html, page, shown, walkthrough, menu, previous, next }) => {
  const here = `${SITE}guide/${page === 'index' ? '' : `${page}.html`}`, about = escapeHtml(shown.about), store = escapeHtml(storeLink(shown.campaign));
  const trail = [['Tellry', SITE], ['Guide', `${SITE}guide/`], ...(page === 'index' ? [] : [[title, here]])];
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(shown.title)}</title>
  <meta name="description" content="${about}">
  <meta name="theme-color" content="#4fb56e">
  <link rel="canonical" href="${here}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Tellry">
  <meta property="og:title" content="${escapeHtml(shown.title.replace(/ · Tellry$/, ''))}">
  <meta property="og:description" content="${about}">
  <meta property="og:url" content="${here}">
  <meta property="og:image" content="${SITE}guide/previews/${page}.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeHtml(title)}, from the Tellry guide.">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../tellry.svg" type="image/svg+xml">
  <link rel="preload" href="../fonts/atkinson-hyperlegible-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="../fonts/atkinson-hyperlegible-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="../style.css">
  <link rel="stylesheet" href="guide.css">${walkthrough ? `
  <link rel="stylesheet" href="../windows.css">
  <link rel="stylesheet" href="try/try.css">` : ''}
  <script src="../light.js"></script>
  <script type="module" src="guide.js"></script>${walkthrough ? `
  <script type="module" src="try/${page}.js"></script>` : ''}
  <script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
  }).replace(/</g, '\\u003c')}</script>
</head>
<body class="guide-page">
  <a class="skip" href="#main">Skip to content</a>
  <header class="top">
    <a class="brand" href="../" aria-label="Tellry home"><img src="../tellry.svg" width="28" height="28" alt=""><span>Tellry</span></a>
    <nav aria-label="Site"><a href="../">Home</a><a class="keep" href="./" aria-current="true">Guide</a><a href="../privacy.html">Privacy</a><a href="${REPOSITORY}">Source code</a><a class="get" href="${store}">Add to Chrome</a></nav>
  </header>
  <div class="guide">
    <div class="side">
      <form class="search" role="search" hidden>
        <label for="search">Search the guide</label>
        <input id="search" type="search" autocomplete="off" spellcheck="false" placeholder="Pronunciation, PDF, cost…" aria-controls="results">
        <div class="results" id="results" hidden><p class="found" role="status"></p><ul></ul></div>
      </form>
      <details class="contents" open>
        <summary>All pages</summary>
        <nav aria-label="Guide">${menu}</nav>
      </details>
      <script>if (matchMedia('(max-width: 860px)').matches) document.querySelector('.contents').open = false;</script>
    </div>
    <main id="main" class="paper">
      <article>
        <h1>${escapeHtml(title)}</h1>
${html}
      </article>
${page === 'install' ? '' : `      <aside class="new-here" aria-labelledby="new-here">
        <h2 id="new-here">New to Tellry?</h2>
        <p>It’s a free extension that reads web pages and documents aloud. You can hear it read its own website before you add it.</p>
        <p class="actions"><a class="button" href="../">Hear it read a page</a><a class="button primary" href="${store}">Add to Chrome</a></p>
        <p class="fine">Needs Chrome 147 or newer, on a computer. The store link says you came from this guide, and nothing about you. <a href="../privacy.html#store">How store links work</a></p>
      </aside>
`}      <nav class="turn" aria-label="Previous and next page">${previous}${next}</nav>
      <p class="edit">Something wrong or missing? <a href="${REPOSITORY}/edit/master/site/guide/${page}.md">Edit this page on GitHub</a> or <a href="${REPOSITORY}/issues/new/choose">tell us</a>.</p>
    </main>
  </div>
  <footer class="bottom">
    <a class="brand small" href="../"><img src="../tellry.svg" width="20" height="20" alt=""><span>Tellry</span></a>
    <nav aria-label="Project links"><a href="${REPOSITORY}/releases">Releases</a><a href="${REPOSITORY}">Source code</a><a href="${REPOSITORY}/issues">Report an issue</a><a href="../privacy.html">Privacy policy</a></nav>
  </footer>
</body>
</html>
`;
};
