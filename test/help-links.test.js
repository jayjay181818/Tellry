// The links from Tellry's own pages into the guide on its website: each leads somewhere, looks right,
// and says nothing about what someone typed or was reading.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { openPage, wait } from './page-fixture.js';
import { GUIDE, SECTION_HELP } from '../src/help-links.js';
import { renderMarkdown } from '../scripts/guide-markdown.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const list = (folder, ending) => readdirSync(new URL(`../${folder}`, import.meta.url)).filter((name) => name.endsWith(ending));
const pages = new Map(list('site/guide', '.md').map((name) => [name.slice(0, -3), renderMarkdown(read(`site/guide/${name}`), { link: (href) => href, image: () => '' })]));
/** What the guide calls a place, or undefined if it isn't there: 'voices.html#pick-a-voice'. */
function titleOf(where) {
  const [, page = 'index', id = ''] = where.match(/^(?:([\w-]+)\.html)?(?:#([\w-]+))?$/) ?? [];
  return pages.get(page)?.sections.find((section) => section.id === id)?.title;
}

test('every link to the guide leads to a page and a section that are there', () => {
  let links = 0;
  for (const name of list('src', '.html')) {
    for (const link of new JSDOM(read(`src/${name}`)).window.document.querySelectorAll(`a[href^="${GUIDE}"]`)) {
      assert.ok(titleOf(link.getAttribute('href').slice(GUIDE.length)), `${name}: ${link.href}`);
      assert.equal(link.target, '_blank', link.outerHTML);
      assert.equal(link.rel, 'noopener', link.outerHTML);
      links += 1;
    }
  }
  assert.ok(links >= 7);
  for (const [section, [where, title]] of Object.entries(SECTION_HELP)) assert.equal(titleOf(where)?.replaceAll("'", '’'), title, section);
  // Scripts take the address from help-links.js, so that this test sees every one.
  for (const name of list('src', '.js')) if (name !== 'help-links.js') assert.ok(!read(`src/${name}`).includes(GUIDE), name);
});

test('each section of the settings page links to its part of the guide, once', async () => {
  const page = await openPage('options.html');
  await wait();
  const tabs = page.$$('[role=tab]');
  assert.deepEqual(tabs.map((tab) => tab.dataset.section).sort(), Object.keys(SECTION_HELP).sort());
  for (const tab of [...tabs, ...tabs]) tab.click();
  await wait();
  for (const tab of tabs) {
    const { section } = tab.dataset, links = page.$$(`#section-${section} .panel-head .guide-link`);
    assert.deepEqual(links.map((link) => link.getAttribute('href')), [GUIDE + SECTION_HELP[section][0]], section);
    assert.equal(links[0].rel, 'noopener');
  }
});

test('a search of the settings that finds nothing offers the guide, without passing on what was typed', async () => {
  const page = await openPage('options.html');
  await wait();
  const dialog = page.$('#settings-search'), input = dialog.querySelector('input'), offer = page.$('#search-guide');
  dialog.showModal ??= () => {};
  page.$('#find-setting').click();
  assert.equal(offer.hidden, true);
  const type = (text) => { input.value = text; input.dispatchEvent(new page.window.Event('input', { bubbles: true })); };
  type('my secret diary');
  assert.equal(offer.hidden, false);
  assert.equal(offer.querySelector('a').getAttribute('href'), GUIDE);
  type('speed');
  assert.equal(offer.hidden, true);
});
