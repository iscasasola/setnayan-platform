/**
 * 👆 A tapped page always appears. Next's copy of React lost the "your data is here" that arrives while it is drawing, so
 * on a fast connection a tap on a page with a loading screen often did nothing (5 of 6 on Payments to confirm, 24 Dec
 * 2026). `lib/react-keeps-a-ping.loader.cjs` moves one condition; next.config.ts runs it on the browser build.
 *
 * If the first test is red after a Next upgrade: React's line changed. Read `pingSuspendedRoot` in the new file. If a ping
 * during a render is recorded there, delete the loader, its rule and this test; if not, teach the loader the new line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { keepThePing } = require('./react-keeps-a-ping.loader.cjs') as { keepThePing: (s: string) => string };
const reactFile = (dir: string, kind: string) =>
  readFileSync(join(process.cwd(), 'node_modules/next/dist/compiled', dir, 'cjs', `react-dom-client.${kind}.js`), 'utf8');
const pingFn = (s: string) => {
  const at = s.search(/function pingSuspendedRoot\(/);
  assert.ok(at > 0, 'React has no pingSuspendedRoot');
  return s.slice(at, s.indexOf('ensureRootIsScheduled(root)', at));
};

for (const dir of ['react-dom', 'react-dom-experimental']) {
  for (const kind of ['production', 'development']) {
    test(`${dir} ${kind}: the loader finds the line, changes only it, and the file still parses`, () => {
      const before = reactFile(dir, kind);
      const after = keepThePing(before);
      assert.notEqual(pingFn(after), pingFn(before), 'the line is not there any more — see the note at the top');
      assert.ok(Math.abs(after.length - before.length) < 200);
      assert.equal(after.replace(pingFn(after), pingFn(before)), before, 'something outside pingSuspendedRoot changed');
      assert.doesNotThrow(() => new Function(after));
    });
  }
}

/** The shipped function, run alone: which of "restart" and "note" does a ping take? */
function ping(src: string, exitStatus: number, drawing: boolean) {
  const out = { restarted: false, noted: 0 };
  const run = new Function(
    'out',
    `var root = { pingCache: null, suspendedLanes: 0, pingedLanes: 0, warmLanes: 0 };
     var workInProgressRoot = root, workInProgressRootRenderLanes = 64, workInProgressRootExitStatus = ${exitStatus};
     var executionContext = ${drawing ? 2 : 0}, workInProgressRootPingedLanes = 0, workInProgressSuspendedRetryLanes = 0;
     var globalMostRecentFallbackTime = 0; function now() { return 1e6; }
     function prepareFreshStack() { out.restarted = true; }
     function ensureRootIsScheduled() {}
     ${pingFn(src)} } pingSuspendedRoot(root, {}, 64); out.noted = workInProgressRootPingedLanes;`,
  );
  run(out);
  return out;
}

test('a ping during a draw is noted, not lost; outside a draw it still restarts', () => {
  const before = reactFile('react-dom', 'production');
  const after = keepThePing(before);
  assert.deepEqual(ping(before, 4, true), { restarted: false, noted: 0 }, 'the fault this repairs');
  assert.deepEqual(ping(after, 4, true), { restarted: false, noted: 64 });
  assert.deepEqual(ping(after, 4, false), ping(before, 4, false));
  assert.deepEqual(ping(after, 4, false), { restarted: true, noted: 0 });
  // A page not yet known to be waiting: unchanged.
  for (const drawing of [true, false]) assert.deepEqual(ping(after, 0, drawing), ping(before, 0, drawing));
});

test('the browser build runs the loader', () => {
  const cfg = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');
  assert.match(cfg, /if \(!isServer\) \{\s*config\.module\.rules\.push\(\{\s*test: [^\n]*react-dom-client[\s\S]{0,120}react-keeps-a-ping\.loader\.cjs/);
});
