import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SMOKES, parseShard, runAll, shardOf } from '../scripts/browser-smokes.mjs';

const names = Object.keys(SMOKES).sort();

test('every browser smoke is in exactly one shard, whatever the number of shards', () => {
  for (const name of names) assert.ok(existsSync(`scripts/smoke-${name}.mjs`), name);
  for (let total = 1; total <= names.length + 1; total++) {
    const shards = Array.from({ length: total }, (_, i) => shardOf(SMOKES, { index: i + 1, total }));
    assert.deepEqual(shards.flat().sort(), names, `${total} shards`);
  }
});

test('CI runs every shard of the browser smokes', () => {
  const workflow = readFileSync('.github/workflows/test.yml', 'utf8').replaceAll('\r\n', '\n');
  const browser = workflow.split('\n  browser:\n')[1];
  const shards = JSON.parse(/\n        shard: (\[[\d, ]+\])\n/.exec(browser)[1]);
  assert.deepEqual(shards, shards.map((_, i) => i + 1));
  assert.match(browser, /--shard \$\{\{ matrix\.shard \}\}\/\$\{\{ strategy\.job-total \}\}/);
});

test('a shard must be one of the total', () => {
  assert.deepEqual(parseShard('2/3'), { index: 2, total: 3 });
  for (const wrong of [undefined, '', '0/2', '3/2', '1', '1/0', 'a/b', '1/2/3']) assert.throws(() => parseShard(wrong), /Expected a shard/, String(wrong));
});

test('smokes run at most `jobs` at once, all of them, with results in order', async () => {
  let running = 0;
  let most = 0;
  const results = await runAll(['a', 'b', 'c', 'd', 'e'], 2, async (name) => {
    most = Math.max(most, ++running);
    await new Promise((done) => setImmediate(done));
    running--;
    return name.toUpperCase();
  });
  assert.deepEqual(results, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(most, 2);
});
