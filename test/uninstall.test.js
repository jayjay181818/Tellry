// What happens once Tellry is removed: the page Chrome is given to open (src/uninstall-page.js), and
// that page (site/goodbye.html), which promises to ask no other site for anything and to fill in only
// the forms people open. guide.test.js checks its links to the rest of the website.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { followUninstall, uninstallPage } from '../src/uninstall-page.js';
import { fakeChrome } from './helpers/fake-chrome.js';
import { fakeIndexedDB } from './fake-chrome.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const PAGE = 'https://jayjay181818.github.io/Tellry/goodbye.html';
const GITHUB = 'https://github.com/jayjay181818/Tellry/issues/new';
const ANONYMOUS = 'https://docs.google.com/forms/d/e/1FAIpQLSfFI6Y2GWKKEAHH32T9bLyINQT9LNgZ2hp5iKdxYkSMCrG0CA/viewform';

/** The page as it's opened at `address`, once its script has run. */
function goodbye(address = PAGE) {
  const { window } = new JSDOM(read('site/goodbye.html'), { url: address, runScripts: 'outside-only' });
  window.eval(read('site/goodbye.js'));
  return window.document;
}
const formsAt = (site, part) => [...part.querySelectorAll('a')].filter((link) => link.href.startsWith(site));
const says = (reason) => reason.querySelector('summary').textContent.trim();

test('Chrome is given the page as Tellry is installed and updated, with only the version in it', async () => {
  const { runtime } = fakeChrome().chrome;
  followUninstall(runtime);
  assert.deepEqual(runtime.uninstallPages, []);
  for (const reason of ['install', 'update']) for (const listener of runtime.onInstalled.listeners) await listener({ reason });
  assert.deepEqual(runtime.uninstallPages, [`${PAGE}#1.2.3`, `${PAGE}#1.2.3`]);
  // A browser keeps the part after the "#" to itself, so there must be nothing after a "?".
  const { search, hash } = new URL(uninstallPage('4.11.0'));
  assert.deepEqual([search, hash], ['', '#4.11.0']);
});

test('the service worker sees to it', async () => {
  const fake = fakeChrome();
  Object.assign(globalThis, {
    chrome: fake.chrome, location: fake.location, indexedDB: fakeIndexedDB(), fetch: async () => new Response(read('src/models.json')),
  });
  await import('../src/background.js?uninstall');
  for (const listener of fake.chrome.runtime.onInstalled.listeners) await listener({ reason: 'install' });
  assert.deepEqual(fake.chrome.runtime.uninstallPages, [uninstallPage('1.2.3')]);
});

test('a browser that won’t take the page doesn’t stop Tellry', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { runtime } = fakeChrome().chrome;
  runtime.setUninstallURL = () => { throw new Error('not here'); };
  followUninstall(runtime);
  for (const listener of runtime.onInstalled.listeners) await listener({ reason: 'install' });
  assert.equal(warn.mock.callCount(), 1);
});

test('the page can load only what’s on its own website', () => {
  const { head, body } = goodbye();
  for (const loaded of [...head.querySelectorAll('link, script'), ...body.querySelectorAll('[src]')]) {
    assert.ok((loaded.href || loaded.src).startsWith(PAGE.replace('goodbye.html', '')), loaded.outerHTML);
  }
  const policy = head.querySelector('meta[http-equiv="Content-Security-Policy"]');
  const rules = policy.content.split('; ').map((rule) => rule.split(' '));
  assert.deepEqual(rules[0], ['default-src', "'none'"]);
  for (const [name, ...sources] of rules) assert.ok(sources.length === 1 && ["'self'", "'none'"].includes(sources[0]), name);
  // It covers only what comes after it.
  const first = head.querySelector('link, script, style');
  assert.ok(policy.compareDocumentPosition(first) & 4, 'the policy comes before anything the page loads');
  for (const [, address] of `${read('site/goodbye.css')}${read('site/style.css')}`.matchAll(/url\(['"]?([^'")]+)/g)) assert.doesNotMatch(address, /^(https?:)?\/\//);
});

test('each reason can be sent anonymously, with that reason and the version filled in', () => {
  const reasons = [...goodbye(`${PAGE}#4.11.0`).querySelectorAll('details')];
  assert.equal(reasons.length, 9);
  for (const reason of reasons) {
    const links = formsAt(ANONYMOUS, reason);
    assert.equal(links.length, 1, says(reason));
    // The numbers are Google's names for its questions. docs/uninstall-feedback.md says how to check them.
    assert.deepEqual(Object.fromEntries(new URL(links[0].href).searchParams),
      { usp: 'pp_url', 'entry.899312487': says(reason), 'entry.1395688203': '4.11.0' });
  }
});

test('each GitHub link has a form that exists, about that reason', () => {
  const linked = [...goodbye(`${PAGE}#4.11.0`).querySelectorAll('details')].filter((reason) => {
    const links = formsAt(GITHUB, reason);
    if (!links.length) return false;
    assert.equal(links.length, 1, says(reason));
    const { template, title, ...fields } = Object.fromEntries(new URL(links[0].href).searchParams);
    const path = `.github/ISSUE_TEMPLATE/${template}`;
    assert.ok(existsSync(path), `${says(reason)}: there's no form ${template}`);
    const form = read(path);
    // GitHub fills in a field by its id, and answers 404 to a label the person may not add.
    const ids = [...form.matchAll(/^ +id: (\S+)$/gm)].map(([, id]) => id);
    for (const field of Object.keys(fields)) assert.ok(ids.includes(field), `${says(reason)}: ${template} has no field ${field}`);
    if (title) assert.equal(title, `${/^title: "(.*)"$/m.exec(form)[1]}${says(reason)}`);
    else assert.equal(template, 'feature_request.yml', says(reason));
    return true;
  });
  // Nobody has to say in public that they no longer need it.
  assert.equal(linked.length, 8);
});

test('the version goes in the forms that ask for it, and only a version does', () => {
  const versions = (address) => [...goodbye(address).querySelectorAll('.reasons .button')].map((link) => new URL(link.href).searchParams.get(link.dataset.version));
  const asked = goodbye().querySelectorAll('a[data-version]').length;
  assert.equal(versions(`${PAGE}#4.11.0`).filter((version) => version === '4.11.0').length, asked);
  assert.ok(asked > 0);
  for (const hash of ['', '#', '#main', '#4', '#4.11.0-beta', '#4.11.0&title=x', '#%34.11.0', '#javascript:alert(1)', '# 4.11.0']) {
    assert.ok(versions(PAGE + hash).every((version) => version === null), hash);
  }
});
