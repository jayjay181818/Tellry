// Give the worker its own clock from startup, isolated from the other background tests.
import { after, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeIndexedDB } from './fake-chrome.js';
import { fakeChrome } from './helpers/fake-chrome.js';
import { fakeArea } from './helpers/fake-storage.js';
import { withLock } from '../src/locks.js';
import { SYNC_LOCK } from '../src/pref-sync.js';

const local = fakeArea({}, { name: 'local' });
// chrome.storage.sync, counting every call: with preference sync off, there must be none.
const sync = fakeArea({}, { name: 'sync' });
let syncCalls = 0;
for (const method of ['get', 'set', 'remove']) {
  const real = sync[method];
  sync[method] = (...args) => {
    syncCalls++;
    return real(...args);
  };
}
const fake = fakeChrome({ local, sync });

before(async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  Object.assign(globalThis, { chrome: fake.chrome, location: fake.location, indexedDB: fakeIndexedDB() });
  globalThis.fetch = async () => { throw new Error('unexpected fetch'); };
  await import('../src/background.js');
});
after(() => mock.timers.reset());

// Fire the one-second debounce, then queue behind the actual reconcile. Fake storage
// yields with setImmediate, so ticking the timer alone doesn't finish the writes.
async function afterSync() {
  mock.timers.tick(1000);
  await withLock(SYNC_LOCK, () => {});
}

test('Sync: while off, the worker never touches chrome.storage.sync, on start or after a change', async () => {
  await afterSync(); // worker startup
  assert.equal(syncCalls, 0);
  const settings = (await local.get('settings')).settings ?? {};
  await local.set({ settings: { ...settings, rate: 1.2 } });
  await afterSync();
  assert.equal(syncCalls, 0);
});

test('Sync: once on, a change to the settings reaches the synced copy, without keys', async () => {
  await local.set({ prefSync: { enabled: true } });
  const settings = (await local.get('settings')).settings ?? {};
  await local.set({ settings: { ...settings, rate: 1.7, openai: { ...settings.openai, apiKey: 'CANARY-KEY' } } });
  assert.equal(syncCalls, 0, 'the change is debounced');
  await afterSync();
  const item = sync.peek('narroPrefs');
  assert.equal(item?.prefs.rate, 1.7);
  assert.ok(!JSON.stringify(item).includes('CANARY-KEY'));
  await local.set({ prefSync: { enabled: false } });
});

test('Sync: a reconcile that fails is tried again by an alarm, later after each failure; in step, the alarm goes', async () => {
  const { alarms } = fake.chrome;
  await local.set({ prefSync: { enabled: true } });
  // Start in step even when this test runs alone.
  await local.set({ settings: { ...local.peek('settings'), rate: 1.7 } });
  await afterSync();
  assert.equal(sync.peek('narroPrefs')?.prefs.rate, 1.7);
  const set = sync.set;
  sync.set = async () => { throw new Error('Chrome sync is unavailable'); };
  const settings = (await local.get('settings')).settings ?? {};
  await local.set({ settings: { ...settings, rate: 1.4 } });
  await afterSync();
  assert.equal(local.peek('prefSync').error, 'unavailable');
  assert.deepEqual(alarms.scheduled.get('narro-sync-retry'), { delayInMinutes: 1 });

  // The alarm fires with Chrome sync still refusing: tried again later.
  for (const listener of alarms.onAlarm.listeners) listener({ name: 'narro-sync-retry' });
  await afterSync();
  assert.deepEqual(alarms.scheduled.get('narro-sync-retry'), { delayInMinutes: 2 });

  // It fires once Chrome sync works again: the change made here is sent, nothing else changed.
  sync.set = set;
  for (const listener of alarms.onAlarm.listeners) listener({ name: 'narro-sync-retry' });
  await afterSync();
  assert.equal(sync.peek('narroPrefs')?.prefs.rate, 1.4);
  assert.equal(local.peek('prefSync').error, null);
  assert.equal(alarms.scheduled.has('narro-sync-retry'), false, 'nothing left to try again');
  await local.set({ prefSync: { enabled: false } });
});
