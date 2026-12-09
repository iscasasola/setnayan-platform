/**
 * the-app-records-no-session-replay.test.ts — 🧊 NO SCREEN RECORDER IN THE BROWSER (9 Dec 2026).
 *
 * The owner, 9 Dec: "there are parts when the app just stops responding … it just froze while browsing events
 * dashboard." The cause, measured on the live event Guests page with the shipped build: Sentry Session Replay ran on
 * every signed-in screen in BUFFER mode (`replaysSessionSampleRate: 0`, `replaysOnErrorSampleRate: 1.0`). Buffer mode
 * records every DOM change all the time AND re-serialises the whole page (every node, every stylesheet) every 60 s
 * (`BUFFER_CHECKOUT_TIME = 6e4` in `@sentry/replay`), synchronously, inside the next change it sees: the person's
 * next tap.
 *
 *   SAME PAGE, SAME TAB (Mac; a phone is ~4–5× slower)        recorder ON   recorder OFF
 *     one node added, no snapshot due                          0.1–0.5 ms    0.1–0.8 ms
 *     one node added, a minute later (5 guests)                825 ms        7.5 ms
 *     one node added, a minute later (305 guest rows)          924 ms        1.4 ms
 *     300 guest rows drawn                                     110 ms        0.7–2 ms
 *     300 guest rows drawn, the minute snapshot due            741 ms        —
 *
 * Real users said the same: on the Guests page the slowest tap took 1–4.3 s (INP) on 14 desktop loads in 3 days, and
 * phones logged 0.7–0.9 s main-thread tasks opening an event (`app_load_timings`).
 *
 * Error reporting stays (`app/_components/deferred-observability.tsx`). This file fails if any shipped source brings a
 * recorder back: a replay integration, replay sampling, or a Sentry import that names one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '../strip-comments';

const WEB = join(__dirname, '..', '..');

/** What turns a recorder on. Matched on code with its comments stripped, so prose about the recorder is fine. */
const RECORDER = [
  /\breplayIntegration\b/,
  /\breplayCanvasIntegration\b/,
  /\bReplay\s*\(/, // the old class form: `new Sentry.Replay(...)`
  /\breplaysSessionSampleRate\b/,
  /\breplaysOnErrorSampleRate\b/,
  /['"]@sentry\/replay['"]/,
  /['"]@sentry-internal\/replay['"]/,
  /['"]rrweb['"]/,
];

/** The recorder lines in one file's source. */
function recorderLines(source: string): string[] {
  const code = stripComments(source);
  return code
    .split('\n')
    .filter((line) => RECORDER.some((re) => re.test(line)))
    .map((line) => line.trim());
}

function sourceFiles(): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|mjs)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p);
    }
  };
  for (const r of ['app', 'components', 'lib']) walk(join(WEB, r));
  // The Sentry entry points at the app's root (server, edge, instrumentation, next.config).
  for (const name of readdirSync(WEB)) {
    if (/^(sentry\..*|instrumentation.*|next\.config)\.(ts|js|mjs)$/.test(name)) files.push(join(WEB, name));
  }
  return files;
}

test('0 · the scan sees the old shape (a probe: the 9 Dec recorder is flagged)', () => {
  const old = `
    void import('@/lib/telemetry/sentry-replay').then(({ replayIntegration }) => {
      Sentry.addIntegration(replayIntegration({ maskAllText: true, blockAllMedia: true }));
    });
    Sentry.init({ dsn, replaysSessionSampleRate: 0, replaysOnErrorSampleRate: 1.0 });
  `;
  assert.equal(recorderLines(old).length, 3, 'the scan no longer recognises the recorder it was written for');
  assert.deepEqual(recorderLines('// replayIntegration was removed 9 Dec\n/* replaysOnErrorSampleRate */ const x = 1;'), [], 'prose is not code');
});

test('1 · no shipped source turns a session recorder on', () => {
  const files = sourceFiles();
  assert.ok(files.length > 1000, `the scan found ${files.length} files — it is blind`);
  assert.ok(
    files.some((f) => f.endsWith(join('app', '_components', 'deferred-observability.tsx'))),
    'the scan no longer reaches the file that loads Sentry in the browser',
  );
  const hits: string[] = [];
  for (const f of files) for (const line of recorderLines(readFileSync(f, 'utf8'))) hits.push(`${relative(WEB, f)}: ${line}`);
  assert.deepEqual(
    hits,
    [],
    'a session recorder is back. In buffer mode it re-serialises the whole page every 60 s inside the next tap ' +
      '(825 ms on a Mac, seconds on a phone): the 9 Dec "app stops responding". Keep error reporting; record no screen.',
  );
});

test('2 · every browser Sentry import names its exports, so no chunk carries the recorder', () => {
  const sites: string[] = [];
  for (const f of sourceFiles()) {
    const raw = readFileSync(f, 'utf8');
    for (const m of raw.matchAll(/import\(\s*(\/\*[\s\S]*?\*\/\s*)?['"]@sentry\/nextjs['"]\s*\)/g)) {
      // A TYPE (`typeof import('@sentry/nextjs')`) loads nothing — only a runtime import() makes a chunk.
      if (/typeof\s*$/.test(raw.slice(Math.max(0, (m.index ?? 0) - 12), m.index))) continue;
      // Prose about an import (a comment line) loads nothing either.
      const lineStart = raw.lastIndexOf('\n', m.index ?? 0) + 1;
      if (/^\s*(\*|\/\/|\/\*)/.test(raw.slice(lineStart, m.index))) continue;
      const rel = relative(WEB, f);
      sites.push(rel);
      assert.match(m[1] ?? '', /webpackExports:\s*\[/, `${rel}: import('@sentry/nextjs') names no exports — the recorder rides its chunk`);
    }
  }
  assert.ok(sites.length >= 4, `found ${sites.length} Sentry import sites — the scan is blind`);
});
