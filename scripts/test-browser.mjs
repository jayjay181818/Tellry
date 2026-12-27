// Exercise the packaged extension, in disposable Chrome profiles. Synthetic pages,
// intercepted downloads and loopback speech only. No store access or credentials.
//   node scripts/test-browser.mjs [--install] [--jobs <n>] [--shard <i>/<n>]
// --jobs runs several smokes at once (each has its own Chrome, profile, copy of the extension and
// loopback ports); --shard runs one machine's share of them. Without either, all run one by one.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';
import { Browser, install } from '@puppeteer/browsers';
import { PUPPETEER_REVISIONS } from 'puppeteer-core';
import { SMOKES, parseShard, runAll, shardOf } from './browser-smokes.mjs';
import { chromePath } from './smoke-kit.mjs';

const { values: options } = parseArgs({ options: {
  install: { type: 'boolean', default: false },
  jobs: { type: 'string', default: '1' },
  shard: { type: 'string', default: '1/1' },
} });
const jobs = Number(options.jobs);
if (!Number.isInteger(jobs) || jobs < 1) throw new Error(`Expected a number of jobs, not ${options.jobs}`);
const names = shardOf(SMOKES, parseShard(options.shard));

const executable = options.install
  ? (await install({ browser: Browser.CHROME, buildId: PUPPETEER_REVISIONS.chrome,
      cacheDir: join(tmpdir(), 'tellry-chrome') })).executablePath
  : chromePath();

// A smoke's output is printed in one piece when it ends, so those running together don't mix.
function smoke(name) {
  return new Promise((done) => {
    const started = performance.now();
    const output = [];
    const child = spawn(process.execPath, [`scripts/smoke-${name}.mjs`, 'dist', ...(name === 'reading-privacy' ? ['--incognito'] : [])], {
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000, env: { ...process.env, CHROME_FOR_TESTING: executable },
    });
    const end = (problem) => {
      console.log(`\nTesting ${name} (${((performance.now() - started) / 1000).toFixed(1)} s)`);
      process.stdout.write(Buffer.concat(output));
      if (problem) console.log(`FAILED: ${name}, ${problem}`);
      done({ name, problem });
    };
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.once('error', (error) => end(error.message));
    child.once('close', (code, signal) => end(code === 0 ? null : signal ? `stopped by ${signal} (the limit is 180 s)` : `exit code ${code}`));
  });
}

const failed = (await runAll(names, jobs, smoke)).filter(({ problem }) => problem);
if (failed.length) throw new Error(`Browser tests failed: ${failed.map(({ name }) => name).join(', ')}`);
console.log(`\n${names.length} of ${Object.keys(SMOKES).length} browser smokes passed.`);
