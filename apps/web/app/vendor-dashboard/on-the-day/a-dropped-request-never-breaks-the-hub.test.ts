/**
 * QA walk follow-up, 15 Dec 2026 (build-sessions/2026-12-15-qa-supplier/REPORT.md "Seen, not changed") — two faults a
 * supplier would meet on the event day, at a venue with a weak signal.
 *
 *   1 · A DROPPED REQUEST NEVER BREAKS THE HUB. Several day-of presses awaited a server action inside a transition
 *       with no catch. A request that never arrives rejects; React hands an uncaught transition rejection to the
 *       page's error boundary — the whole Hub swapped for the error page over one switch. Every such press now
 *       catches it and says `NOT_THROUGH` (or its own refusal line) where its refusal goes, its busy state released, so
 *       pressing again is the retry. Pinned generically: every `await <server action>(…)` in a day-of client component
 *       (the supplier's Hub and the host's day-of surfaces) is caught.
 *   2 · THE PAPIC SHUTTER HOLDS ITS PRESS. With a mouse, letting go outside the shutter never reached it, so a clip kept
 *       recording to its 10 s cap. The shutter captures the pointer on the press; a cancelled or lost press stops a
 *       clip; an early stop keeps the 3 s minimum (`clipStopWait`, "Finishing…").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { NOT_THROUGH, notThrough } from '@/lib/not-through';
import { scanTransitionAwaits } from '@/lib/transition-await-scan';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

const DAY_OF_DIRS = [
  'app/vendor-dashboard/on-the-day',
  'app/dashboard/[eventId]/live',
  'app/dashboard/[eventId]/_components/day-of-mode',
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...walk(rel));
    else if (rel.endsWith('.tsx') && !rel.endsWith('.test.tsx')) out.push(rel);
  }
  return out;
}

function resolveModule(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(ROOT, spec.slice(2)) : spec.startsWith('.') ? resolve(ROOT, dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (existsSync(c)) return c;
  return null;
}

/** The names a file imports from a `'use server'` module — its server actions. */
function serverActionImports(file: string, src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    const mod = resolveModule(file, m[2]!);
    if (!mod || !/^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*['"]use server['"]/.test(readFileSync(mod, 'utf8'))) continue;
    for (const part of m[1]!.split(',')) {
      const t = part.trim().replace(/^type\s+/, '');
      if (!t || part.trim().startsWith('type ')) continue;
      names.push((t.split(/\s+as\s+/)[1] ?? t).trim());
    }
  }
  return names;
}

/** [start, end) of every `try { … }` body (brace-matched). */
function tryRanges(src: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const m of src.matchAll(/\btry\s*\{/g)) {
    let depth = 0;
    for (let i = m.index! + m[0].length - 1; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}' && --depth === 0) {
        out.push([m.index!, i]);
        break;
      }
    }
  }
  return out;
}

/** The end of the call that opens at `open` (the index of its `(`). */
function callEnd(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return i + 1;
  }
  return src.length;
}

/** Caught one level up — said here so the scan stays strict everywhere else. */
const CAUGHT_BY_ITS_CALLER: Record<string, string> = {
  // `add()`'s row write runs inside `commit`, whose `rowWrite().catch(…)` turns a rejection into "Couldn’t reach Setnayan."
  'app/vendor-dashboard/on-the-day/_components/shot-list.tsx addShot': 'commit → rowWrite().catch',
};

function uncaughtActionAwaits(): string[] {
  const bad: string[] = [];
  for (const dir of DAY_OF_DIRS) {
    for (const file of walk(dir)) {
      const src = read(file);
      if (!/^\s*['"]use client['"]/.test(src)) continue;
      const actions = serverActionImports(join(ROOT, file), src);
      if (actions.length === 0) continue;
      const tries = tryRanges(src);
      const re = new RegExp(`await\\s+(${actions.join('|')})\\s*\\(`, 'g');
      for (const m of src.matchAll(re)) {
        const at = m.index!;
        if (tries.some(([a, b]) => at > a && at < b)) continue;
        const end = callEnd(src, at + m[0].length - 1);
        if (/^\s*\.catch\(/.test(src.slice(end))) continue;
        if (CAUGHT_BY_ITS_CALLER[`${file} ${m[1]}`]) continue;
        const line = src.slice(0, at).split('\n').length;
        bad.push(`${relative(ROOT, join(ROOT, file))}:${line} ${m[1]}`);
      }
    }
  }
  return bad;
}

test('1 · every awaited server action on a day-of surface catches a request that never arrived', () => {
  const bad = uncaughtActionAwaits();
  assert.deepEqual(bad, [], `uncaught — a dropped request throws to the page's error boundary:\n${bad.join('\n')}`);
});

/** Awaits the shared transition scan cannot prove safe, but which never reject — each checked below. */
const NEVER_REJECTS: Record<string, string> = {
  'app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx refresh()': 'refresh = try { getDayRequestsView } catch {} finally',
  'app/vendor-dashboard/on-the-day/_components/vendor-status-updates.tsx load()': 'load = try { getDayRequestsView } catch {…}',
};

test('1 · every await inside a transition on the supplier’s Hub is caught (the shared scan, lib/transition-await-scan.ts)', () => {
  const bad: string[] = [];
  for (const file of walk('app/vendor-dashboard/on-the-day')) {
    for (const a of scanTransitionAwaits(file, read(file))) {
      if (a.guard || NEVER_REJECTS[`${file} ${a.awaited}`]) continue;
      bad.push(`${file}:${a.line} ${a.starter}(…) awaits ${a.awaited}`);
    }
  }
  assert.deepEqual(bad, [], `an unanswered request here replaces the Hub with the error page:\n${bad.join('\n')}`);
  for (const [key, why] of Object.entries(NEVER_REJECTS)) {
    const [file, call] = key.split(' ');
    const name = call!.replace('()', '');
    const src = read(file!);
    const body = src.slice(src.indexOf(`const ${name} = useCallback(async () => {`));
    assert.ok(body.length < src.length, `${key}: its helper moved (${why})`);
    assert.match(body.slice(0, 600), /try \{[\s\S]*?\} catch \{/, `${key}: its helper no longer catches (${why})`);
  }
});

test('1 · the one press caught by its caller still is', () => {
  const shots = read('app/vendor-dashboard/on-the-day/_components/shot-list.tsx');
  assert.match(shots, /await rowWrite\(\)\.catch\(/);
});

test('1 · the scan found the presses it is meant to guard (the scan itself is not blind)', () => {
  const access = read('app/vendor-dashboard/on-the-day/_components/access-grants.tsx');
  assert.ok(serverActionImports(join(ROOT, 'app/vendor-dashboard/on-the-day/_components/access-grants.tsx'), access).includes('setEventAccessGrant'));
  const inbox = 'app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx';
  const found = serverActionImports(join(ROOT, inbox), read(inbox));
  for (const n of ['submitDayRequest', 'setDayRequestStatus']) assert.ok(found.includes(n), `${n} not seen as a server action`);
});

test('1 · the crew panel (a browser-side write, not a server action) catches too — decide and run', () => {
  const panel = read('app/vendor-dashboard/on-the-day/_components/crew-panel.tsx');
  const decide = panel.slice(panel.indexOf('const decide ='), panel.indexOf('const run ='));
  assert.match(decide, /\}\)\.catch\(notThrough\);/, '`decide` lets a dropped write reach the error page');
  assert.match(decide, /setRows\(before\)/, 'a refused decide no longer puts the row back');
  const run = panel.slice(panel.indexOf('const run ='), panel.indexOf('const share ='));
  assert.match(run, /await fn\(\)\.catch\(notThrough\)/, '`run` lets a dropped write reach the error page');
});

test('1 · the set list (its actions come through a context, not an import) catches in its one `run`', () => {
  const sets = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/song-desk/sets-panel.tsx');
  const run = sets.slice(sets.indexOf('function run('), sets.indexOf('function run(') + 300);
  assert.match(run, /await fn\(\)\.catch\(notThrough\)/, 'Add set · Save · Move up/down let a dropped request reach the error page');
});

test('1 · a Hub tool switch that did not save goes back, so pressing it again is the retry', () => {
  const tools = read('app/vendor-dashboard/on-the-day/_components/module-configurator.tsx');
  const send = tools.slice(tools.indexOf('async function send('), tools.indexOf('function toggle('));
  assert.match(send, /\.catch\(notThrough\)/);
  assert.match(send, /\} else \{[\s\S]*setState\(held\.current\);/, 'a failed save leaves the switch showing what was not saved');
  assert.match(send, /if \(sending\.current\) return;/, 'two saves at once can overtake each other');
  assert.match(send, /held\.current = next;/, 'the switches would go back to a list older than the saved one');
});

test('1 · the crew asks release their busy press when the request never arrived', () => {
  const asks = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/crew-asks.tsx');
  const answer = asks.slice(asks.indexOf('const answer ='), asks.indexOf('return ('));
  assert.ok(answer.indexOf('.catch(notThrough)') > 0 && answer.indexOf('.catch(notThrough)') < answer.indexOf('setBusy(null)'));
});

test('1 · the caught line is a refusal, never a ✓', async () => {
  const r = notThrough();
  assert.equal(r.ok, false);
  assert.equal(r.error, NOT_THROUGH);
  assert.match(NOT_THROUGH, /try again/i);
  // `.catch(notThrough)` turns the rejection into the refusal shape every press already reads.
  const caught = await Promise.reject(new TypeError('Failed to fetch')).catch(notThrough);
  assert.deepEqual(caught, { ok: false, error: NOT_THROUGH });
});

test('2 · the Papic shutter captures its press, and a lost or cancelled press stops a clip', () => {
  const cam = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/papic-capture-controller.tsx');
  const down = cam.slice(cam.indexOf('const onShutterDown'), cam.indexOf('const onShutterUp'));
  assert.match(down, /e\.currentTarget\.setPointerCapture\(e\.pointerId\)/, 'the press is not captured — a release outside is lost');
  assert.match(cam, /onPointerCancel=\{onShutterLost\}/);
  assert.match(cam, /onLostPointerCapture=\{onShutterLost\}/, 'a lost capture leaves a clip recording');
  const lost = cam.slice(cam.indexOf('const onShutterLost'));
  assert.match(lost.slice(0, 400), /if \(recorderRef\.current\) stopClip\(\)/);
  assert.doesNotMatch(lost.slice(0, 400), /takePhoto/, 'a lost press must never take a photo');
});

test('2 · an early stop keeps the 3 s minimum and says "Finishing…"', () => {
  const cam = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/papic-capture-controller.tsx');
  assert.match(cam, /import \{ clipStopWait \} from '@\/lib\/papic-snippet-take'/);
  const stop = cam.slice(cam.indexOf('const stopClip'), cam.indexOf('const startClip'));
  assert.match(stop, /clipStopWait\(clipStartRef\.current, Date\.now\(\)\)/);
  assert.match(stop, /setFinishing\(true\)/);
  assert.match(cam, /REC\{finishing \? ' · Finishing…' : null\}/);
});
