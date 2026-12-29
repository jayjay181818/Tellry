// Real Chrome: removing Tellry opens the page that asks why (src/uninstall-page.js), with Tellry's
// version after the "#" and nothing else in the address. The website can't be reached from here, so
// this checks the address. test/uninstall.test.js checks the page.
// node scripts/smoke-uninstall.mjs [dist]
import assert from 'node:assert/strict';
import { launchWithExtension, openSettings } from './smoke-kit.mjs';
import { uninstallPage } from '../src/uninstall-page.js';

const { browser, id, close } = await launchWithExtension(process.argv[2] || 'dist');
try {
  const page = await openSettings(browser, id);
  const version = await page.evaluate(() => chrome.runtime.getManifest().version);
  const opened = browser.waitForTarget((target) => target.url().startsWith(uninstallPage('').slice(0, -1)), { timeout: 15000 });
  // As Chrome's own Remove button does, without its question. The settings page closes with Tellry.
  page.evaluate(() => chrome.management.uninstallSelf({ showConfirmDialog: false })).catch(() => {});
  assert.equal((await opened).url(), uninstallPage(version));
  console.log(`PASS: removing Tellry ${version} opens the page that asks why, with only the version in its address.`);
} finally {
  await close();
}
