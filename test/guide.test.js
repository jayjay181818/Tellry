// The website's guide: its Markdown converter, and the built site's links, pictures and search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { JSDOM } from 'jsdom';
import { renderMarkdown, slug } from '../scripts/guide-markdown.mjs';
import { buildSite } from '../scripts/build-site.mjs';
import { SITE, buildGuide, homeTasks, storeLink, webpSize } from '../scripts/build-guide.mjs';

const page = (body, options) => renderMarkdown(`# Title\n\nWhat it covers.\n\n${body}`, options);
const html = (body, options) => page(body, options).html.replace('<p>What it covers.</p>\n', '').replace('<p>What it covers.</p>', '');
const refuses = (body, message, line) => assert.throws(() => page(body, { file: 'x.md' }), (error) => {
  assert.match(error.message, message);
  assert.ok(error.message.startsWith(`x.md:${line}:`), error.message);
  return true;
});

test('A page has a title, a summary, and sections for the search', () => {
  const made = renderMarkdown('# Read a page\n\nPress **Read** & go.\n\n## First part\n\nSome `code` here.\n\n### Smaller\n\n- One\n- Two\n');
  assert.equal(made.title, 'Read a page');
  assert.equal(made.summary, 'Press Read & go.');
  assert.deepEqual(made.sections.map(({ id, title, level }) => [id, title, level]), [['', 'Read a page', 1], ['first-part', 'First part', 2], ['smaller', 'Smaller', 3]]);
  assert.deepEqual(made.sections.map((s) => s.text), ['Press Read & go.', 'Some code here.', 'One Two']);
});

test('Text is escaped, and marks inside code stay as typed', () => {
  assert.equal(html('Less < than, 5 > 4 & `a **b** <i>`, **bold** and *soft*.'), '<p>Less &lt; than, 5 &gt; 4 &amp; <code>a **b** &lt;i&gt;</code>, <strong>bold</strong> and <em>soft</em>.</p>');
  assert.equal(html('Press <kbd>Alt</kbd> *New in 4.9*'), '<p>Press <kbd>Alt</kbd> <span class="new">New in 4.9</span></p>');
  assert.equal(html('**A [link](b.md) in bold**'), '<p><strong>A <a href="b.md">link</a> in bold</strong></p>');
});

test('Lists nest, hold paragraphs and end where they should', () => {
  assert.equal(html('1. One\n2. Two\n   - In\n   - Side\n3. Three\n\nAfter.'), '<ol><li>One</li><li>Two\n<ul><li>In</li><li>Side</li></ul></li><li>Three</li></ol>\n<p>After.</p>');
  assert.equal(html('- One\n\n  More.\n- Two'), '<ul><li><p>One</p>\n<p>More.</p></li><li><p>Two</p></li></ul>');
  assert.equal(html('- One\n  goes on\n- Two'), '<ul><li>One goes on</li><li>Two</li></ul>');
});

test('Tables, code and call-outs', () => {
  assert.equal(html('| A | B |\n|---|---|\n| **x** | y |'), '<div class="table" tabindex="0"><table><thead><tr><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody><tr><th scope="row"><strong>x</strong></th><td>y</td></tr></tbody></table></div>');
  assert.equal(html('```sh\nnpm ci\n\n# <not a heading>\n```'), '<pre><code>npm ci\n\n# &lt;not a heading&gt;</code></pre>');
  assert.equal(html('> [!WARNING]\n> Mind **this**.'), '<aside class="callout warning"><p class="callout-title">Careful</p><p>Mind <strong>this</strong>.</p></aside>');
});

test('Windows line endings make the same page', () => {
  const text = '# T\n\nA summary\nover two lines.\n\n## Part\n\n- One\n- Two\n\n```\na\nb\n```\n';
  assert.deepEqual(renderMarkdown(text.replaceAll('\n', '\r\n')), renderMarkdown(text));
});

test('Section ids match the ones GitHub makes', () => {
  assert.equal(slug('Choose what’s read, in an article?'), 'choose-whats-read-in-an-article');
  assert.equal(slug("If you can't choose a folder"), 'if-you-cant-choose-a-folder');
  assert.equal(slug('Keys & costs'), 'keys--costs');
});

test('Mistakes are refused, with the file and the line', () => {
  refuses('Fine.\n\nAn <b>old</b> tag.', /HTML/, 7);
  refuses('![](images/a.webp)', /Describe the picture/, 5);
  refuses('Look ![a](images/a.webp)', /paragraph of its own/, 5);
  refuses('Half **bold.', /no partner/, 5);
  refuses('Half `code.', /no partner/, 5);
  refuses('#### Deep', /### only/, 5);
  refuses('### Too soon', /needs a ## heading/, 5);
  refuses('## Same\n\nA.\n\n## Same', /Two headings/, 9);
  refuses('```\nnever closed', /isn’t closed/, 5);
  refuses('| A | B |\n|---|---|\n| only one |', /1 cells/, 7);
  refuses('> A plain quote', /starts with \[!NOTE\]/, 5);
  refuses('* Stars', /Use - for lists/, 5);
  refuses('- One\n - Two', /Indent this line/, 6);
  refuses('[words][reference]', /isn’t in the form/, 5);
  assert.throws(() => renderMarkdown('No title'), /starts with its title/);
  assert.throws(() => renderMarkdown('# Only a title'), /needs a sentence/);
});

// The site as it's published: under /Tellry/, on a server where upper and lower case differ.
const out = mkdtempSync(join(tmpdir(), 'tellry-site-'));
test.after(() => rmSync(out, { recursive: true, force: true }));
const count = buildSite(out);
const listing = new Map();
const inFolder = (folder) => { if (!listing.has(folder)) listing.set(folder, existsSync(join(out, folder)) ? readdirSync(join(out, folder)) : []); return listing.get(folder); };
const published = (path) => path.split('/').every((name, i, all) => inFolder(all.slice(0, i).join('/')).includes(name));
/** A .jpg picture's width and height, from its header. */
function jpegSize(bytes) {
  for (let at = 2; at < bytes.length; at += 2 + bytes.readUInt16BE(at + 2)) if (bytes[at + 1] >= 0xc0 && bytes[at + 1] <= 0xc2) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
  return null;
}
const pages = ['index.html', 'privacy.html', 'goodbye.html', ...inFolder('guide').filter((f) => f.endsWith('.html')).map((f) => `guide/${f}`)];
const documents = new Map(pages.map((path) => [path, new JSDOM(readFileSync(join(out, path), 'utf8')).window.document]));

test('A guide with a broken link, picture or list of pages isn’t built', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tellry-guide-'));
  const build = (change) => {
    rmSync(folder, { recursive: true, force: true });
    cpSync('site/guide', join(folder, 'guide'), { recursive: true });
    change((name, edit) => { const path = join(folder, 'guide', name); writeFileSync(path, edit(existsSync(path) ? readFileSync(path, 'utf8') : '')); });
    return buildGuide(join(folder, 'guide'), join(folder, 'out'), { tasks }).length;
  };
  const add = (text) => (page) => `${page}\n${text}\n`;
  const swap = (from, to) => (page) => { assert.ok(page.includes(from), from); return page.replace(from, to); };
  let tasks = homeTasks(readFileSync('site/index.html', 'utf8'));
  try {
    assert.equal(build(() => {}), count);
    assert.throws(() => build((file) => file('voices.md', add('[Gone](nowhere.md)'))), /voices\.md:\d+: There’s no page nowhere\.md/);
    assert.throws(() => build((file) => file('voices.md', add('[Gone](offline.md#nowhere)'))), /voices\.md:\d+: offline\.md has no section #nowhere/);
    assert.throws(() => build((file) => file('voices.md', add('[Old style](offline.html)'))), /Link to a page as name\.md/);
    assert.throws(() => build((file) => file('voices.md', add('![A picture that is not there](images/nothing.webp)'))), /no picture images\/nothing\.webp/);
    assert.throws(() => build((file) => file('voices.md', add('![The popup, spelled differently](images/Popup.webp)'))), /no picture images\/Popup\.webp/);
    assert.throws(() => build((file) => file('images/spare.webp', () => 'x')), /no page shows spare\.webp/);
    assert.throws(() => build((file) => file('extra.md', () => '# Extra\n\nA page.')), /extra\.md isn’t in contents\.json/);
    assert.throws(() => build((file) => file('contents.json', swap('"page": "voices", "title"', '"page": "voices", "titel"'))), /doesn’t give voices a title/);
    assert.throws(() => build((file) => file('contents.json', swap('"download-a-voice":', '"download-a-vioce":'))), /offline has no section #download-a-vioce/);
    assert.throws(() => build((file) => file('voices.md', add('[Gone](samples/nothing.pdf)'))), /There’s no sample nothing\.pdf/);
    assert.throws(() => build((file) => file('samples/spare.pdf', () => 'x')), /no page links to spare\.pdf/);
    assert.throws(() => build(() => rmSync(join(folder, 'guide/previews/voices.jpg'))), /no picture for a shared link to voices/);
    tasks = [{ name: 'Fly', also: '', href: 'wings.html' }];
    assert.throws(() => build(() => {}), /“Fly” leads to guide\/wings\.html, which isn’t there/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

// Words in bold are the names of things on screen, so a button that's renamed in Tellry shows up here.
const NOT_IN_TELLRY = ['Add to Chrome', 'Customize Chrome', 'Appearance', 'Developer mode', 'Load unpacked', 'Pre-release', 'A scanned PDF', 'A picture on a page', 'Anything on screen', 'In a file', 'Through Chrome sync',
  "A PDF that's open in Chrome", 'A link to a PDF', 'A web page', 'Unmute site'];
const even = (text) => text.replace(/\\?['’]/g, "'").replace(/\s+/g, ' ');
let screens = null;
/** Everything Tellry says on screen, and its code with it. */
const onScreen = () => (screens ??= readdirSync('src').filter((name) => /\.(js|html)$/.test(name)).map((name) => {
    const text = readFileSync(join('src', name), 'utf8');
    return even(name.endsWith('.html') ? new JSDOM(text).window.document.body.textContent : text);
  }).join(' '));
test('Every button and setting the guide names is in Tellry', () => {
  for (const name of readdirSync('site/guide').filter((file) => file.endsWith('.md'))) {
    for (const [, bold] of readFileSync(join('site/guide', name), 'utf8').matchAll(/\*\*([^*]+)\*\*/g)) {
      for (const part of bold.split(' → ')) {
        const label = even(part).replace(/[.:]$/, '');
        assert.ok(NOT_IN_TELLRY.includes(label) || onScreen().includes(label), `${name} has “${label}” in bold, but Tellry doesn't say that. If it isn't a name on screen, take the bold off or add it to NOT_IN_TELLRY.`);
      }
    }
  }
});

test('The practice windows follow a numbered list, and name buttons that are in Tellry', () => {
  const scripts = readdirSync('site/guide/try').filter((name) => name.endsWith('.js'));
  assert.ok(scripts.length > 4);
  for (const name of scripts) {
    const source = readFileSync(join('site/guide/try', name), 'utf8');
    const says = [...source.matchAll(/say: (['`])(.*?)\1/g)].map((match) => match[2]).join(' ');
    const names = [...says.matchAll(/<b>([^<$]+)<\/b>/g), ...source.matchAll(/\b(?:button|tool|popup|field)\('([^']+)'/g)].map((match) => match[1]);
    for (const part of names.flatMap((label) => label.split(' → '))) {
      const label = even(part).replace(/[.:]$/, '');
      // “Next step” is the practice window's own, and Tellry puts the folder's name after “Folder · ”.
      assert.ok(['Next step', 'Folder · The Clock'].includes(label) || onScreen().includes(label), `${name} has “${label}”, but Tellry doesn't say that.`);
    }
    if (name === 'walk.js') continue;
    const document = documents.get(`guide/${name.replace('.js', '.html')}`), walks = source.split(/^walk\(/m).slice(1);
    assert.ok(document && walks.length, name);
    for (const walk of walks) {
      let list = document.getElementById(/after: '([^']+)'/.exec(walk)[1]);
      while (list && list.tagName !== 'OL') list = list.nextElementSibling;
      const steps = [...walk.matchAll(/\bstep: (\d+)/g)].map((match) => Number(match[1]));
      assert.ok(steps.every((step, i) => step >= (steps[i - 1] ?? 1)), `${name}: its steps are in order`);
      assert.equal(steps.at(-1), list?.children.length, `${name}: it ends at the last step of the list`);
    }
  }
});

test('The site has every page of the guide, and none of its source', () => {
  assert.equal(inFolder('guide').filter((f) => f.endsWith('.html')).length, count);
  assert.deepEqual([...inFolder('guide'), ...inFolder('guide/previews')].filter((f) => /\.md$|contents|titles/.test(f)), []);
  assert.ok(published('guide/index.html') && published('guide/search.json') && published('guide/guide.js') && published('guide/guide.css'));
});

test('Every link and picture on the site leads somewhere', () => {
  for (const [path, document] of documents) {
    for (const el of document.querySelectorAll('[href], [src], [poster]')) {
      const to = el.getAttribute('href') ?? el.getAttribute('src') ?? el.getAttribute('poster');
      if (/^(https?:|mailto:|data:)/.test(to)) continue;
      assert.ok(!to.startsWith('/'), `${path}: ${to} would miss the /Tellry/ folder`);
      const [file, id] = to.split('#');
      let target = file ? posix.normalize(posix.join(posix.dirname(path), file)) : path;
      if (target === './' || target === '.') target = 'index.html';
      else if (target.endsWith('/')) target += 'index.html';
      assert.ok(published(target), `${path}: there's no ${to}`);
      if (id) assert.ok(documents.get(target)?.getElementById(id), `${path}: ${to} has no such section`);
    }
  }
});

test('Each page of the guide has one title, a description, and pictures with words and sizes', () => {
  const titles = new Set();
  for (const [path, document] of documents) {
    if (!path.startsWith('guide/')) continue;
    assert.equal(document.querySelectorAll('h1').length, 1, path);
    assert.ok(document.querySelector('meta[name="description"]').content.length > 40, path);
    titles.add(document.title);
    assert.equal(document.querySelectorAll('.contents [aria-current="page"]').length, 1, path);
    for (const img of document.querySelectorAll('article img')) {
      assert.ok(img.alt.length > 20, `${path}: ${img.src} needs a description`);
      assert.ok(Number(img.getAttribute('width')) > 100 && Number(img.getAttribute('height')) > 50, `${path}: ${img.src} has no size`);
    }
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    assert.equal(new Set(ids).size, ids.length, `${path} repeats an id`);
  }
  assert.equal(titles.size, count);
});

test('Search engines and shared links get each page’s own title, words and picture', () => {
  const contents = JSON.parse(readFileSync('site/guide/contents.json', 'utf8')).flatMap((group) => group.pages);
  const made = JSON.parse(readFileSync('site/guide/previews/titles.json', 'utf8'));
  const sheet = readFileSync('docs/store-links.csv', 'utf8');
  const meta = (document, name) => document.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.content;
  for (const { page, title, about, campaign } of contents) {
    const document = documents.get(`guide/${page}.html`), here = `${SITE}guide/${page === 'index' ? '' : `${page}.html`}`;
    assert.equal(document.title, title);
    assert.ok(title.length <= 65, `${page}: a longer title is cut short in search results`);
    assert.equal(meta(document, 'description'), about);
    assert.ok(about.length >= 90 && about.length <= 170, `${page}: its description is ${about.length} letters long`);
    assert.equal(document.querySelector('link[rel=canonical]').href, here);
    assert.equal(meta(document, 'og:url'), here);
    assert.equal(meta(document, 'og:image'), `${SITE}guide/previews/${page}.jpg`);
    assert.equal(made[page], title, `The picture for a shared link to ${page} shows an old title. Run node scripts/capture-previews.mjs ${page}`);
    assert.deepEqual(jpegSize(readFileSync(join(out, `guide/previews/${page}.jpg`))), [1200, 630]);
    const trail = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).itemListElement;
    assert.equal(trail.at(-1).item, here);
    for (const link of document.querySelectorAll('.get, .new-here .primary')) assert.equal(link.href, storeLink(campaign));
    assert.ok(sheet.includes(storeLink(campaign)), `docs/store-links.csv doesn’t have ${campaign} from the guide`);
    assert.equal(Boolean(document.querySelector('.new-here')), page !== 'install');
  }
  assert.deepEqual(Object.keys(made).sort(), contents.map(({ page }) => page).sort());
});

test('The sitemap lists every page that’s for reading', () => {
  const listed = [...readFileSync(join(out, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const wanted = pages.filter((path) => path !== 'goodbye.html').map((path) => SITE + path.replace(/(^|\/)index\.html$/, '$1'));
  assert.deepEqual(listed.sort(), wanted.sort());
  for (const path of pages) if (path !== 'goodbye.html') assert.ok(listed.includes(documents.get(path).querySelector('link[rel=canonical]').href), path);
});

test('The samples are small, and offered as downloads', () => {
  for (const name of inFolder('guide/samples')) assert.ok(statSync(join(out, 'guide/samples', name)).size < 1_000_000, name);
  const links = [...documents.values()].flatMap((document) => [...document.querySelectorAll('article a[href^="samples/"]')]);
  assert.ok(links.length >= 4);
  for (const link of links) assert.equal(link.hasAttribute('download'), /\.(pdf|epub|m4b)$/.test(link.getAttribute('href')), link.outerHTML);
});

test('“Edit this page” opens the page’s own source', () => {
  for (const [path, document] of documents) {
    if (!path.startsWith('guide/')) continue;
    const source = document.querySelector('.edit a').href.replace('https://github.com/jayjay181818/Tellry/edit/master/', '');
    assert.equal(source, `site/${path.replace('.html', '.md')}`);
    assert.ok(statSync(source).isFile());
  }
});

test('The search covers every section and finds the usual questions', () => {
  const sections = JSON.parse(readFileSync(join(out, 'guide/search.json'), 'utf8'));
  for (const { href, title, page: name } of sections) {
    assert.ok(title && name);
    const [file, id] = href.split('#');
    const document = documents.get(`guide/${file === './' ? 'index.html' : file}`);
    assert.ok(document && (!id || document.getElementById(id)), href);
  }
  const text = (s) => `${s.title} ${s.page} ${s.text}`.toLowerCase();
  for (const asked of ['spending limit', 'brave folder', 'kindle', 'offline', 'pronunciation', 'passphrase', 'webgpu', 'sleep timer', 'epub', 'discord', 'm4b']) {
    assert.ok(sections.some((s) => asked.split(' ').every((word) => text(s).includes(word))), `nothing about ${asked}`);
  }
});

test('Pictures are WebP, sized for the page, and small enough to load quickly', () => {
  const folder = join(out, 'guide/images');
  for (const name of readdirSync(folder)) {
    const bytes = readFileSync(join(folder, name));
    assert.ok(webpSize(bytes)?.width >= 600, `${name} is captured at twice its size`);
    assert.ok(bytes.length < 250_000, `${name} is ${Math.round(bytes.length / 1024)} KB`);
  }
});

test('The website is published when the guide, or what builds it, changes', () => {
  const workflow = readFileSync('.github/workflows/pages.yml', 'utf8');
  for (const path of ['site/**', 'scripts/build-site.mjs', 'scripts/build-guide.mjs', 'scripts/guide-markdown.mjs']) assert.ok(workflow.includes(`'${path}'`), path);
  for (const script of ['build-site', 'build-guide', 'guide-markdown']) {
    for (const [, from] of readFileSync(`scripts/${script}.mjs`, 'utf8').matchAll(/^import .* from '([^']+)'/gm)) assert.match(from, /^(node:|\.\/)/, 'the workflow installs no packages');
  }
});
