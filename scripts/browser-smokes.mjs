// The browser smokes (scripts/smoke-<name>.mjs) that `npm run test:browser` runs, and how they are
// shared out between CI's machines and run several at a time (scripts/test-browser.mjs).

// Roughly how many seconds each takes on GitHub's Windows machine. They only even out the shards
// and start the longest first: a wrong number costs time, never a test.
export const SMOKES = {
  isolation: 12, 'local-playback': 3, 'chat-highlighting': 16, 'google-docs': 4, 'reader-pdf': 30,
  'reading-tools': 9, lesson: 6, comments: 26, 'export-drafts': 12, 'draft-book': 15,
  'book-download': 20, 'engine-access': 3, offline: 10, listening: 17, library: 11, 'reading-privacy': 12, uninstall: 4,
  website: 11,
};

/** "2/3" as { index: 2, total: 3 }. */
export function parseShard(value) {
  const [, index, total] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(value ?? '')?.map(Number) ?? [];
  if (!index || index > total) throw new Error(`Expected a shard such as 1/2, not ${value}`);
  return { index, total };
}

/** The names shard `index` of `total` runs, longest first. Every name is in exactly one shard. */
export function shardOf(smokes, { index, total }) {
  const shards = Array.from({ length: total }, () => ({ seconds: 0, names: [] }));
  for (const [name, seconds] of Object.entries(smokes).sort((a, b) => b[1] - a[1])) {
    const lightest = shards.reduce((least, shard) => (shard.seconds < least.seconds ? shard : least));
    lightest.seconds += seconds;
    lightest.names.push(name);
  }
  return shards[index - 1].names;
}

/** Runs `run(name)` for every name, at most `jobs` at once, and resolves to the results in that order. */
export async function runAll(names, jobs, run) {
  const results = [];
  const waiting = [...names.entries()];
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) results[next[0]] = await run(next[1]);
  }));
  return results;
}
