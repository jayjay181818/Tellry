// Builds the website (site/) into site-dist/, copying in the logo, icons and demo so they live in
// one place in the repository, and the guide (site/guide/) from its Markdown. sitemap.xml lists the
// pages for search engines: all but the one shown after Tellry is removed, which isn't for them.
// Published to GitHub Pages by .github/workflows/pages.yml, which installs no packages first.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE, buildGuide, homeTasks } from './build-guide.mjs';

const COPIED = [
  ['icons/tellry.svg', 'tellry.svg'],
  ['icons/icon-32.png', 'icon-32.png'],
  ['icons/icon-128.png', 'icon-128.png'],
  ['docs/social-preview.png', 'social-preview.png'],
  // The README's demo opens here.
  ['docs/demo.mp4', 'demo.mp4'],
];

/** Builds the whole website into `out`, replacing what's there. Returns how many pages the guide has. */
export function buildSite(out) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync('site', out, { recursive: true, filter: (from) => basename(from) !== 'guide' });
  for (const [from, to] of COPIED) cpSync(from, `${out}/${to}`);
  const guide = buildGuide('site/guide', out, { tasks: homeTasks(readFileSync('site/index.html', 'utf8')) });
  const pages = ['', ...guide.map((page) => (page === 'index' ? 'guide/' : `guide/${page}.html`)), 'privacy.html'];
  writeFileSync(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${SITE}${page}</loc></url>`).join('\n')}\n</urlset>\n`);
  return guide.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const pages = buildSite('site-dist');
  console.log(`Built the landing page and a guide of ${pages} pages into site-dist/`);
}
