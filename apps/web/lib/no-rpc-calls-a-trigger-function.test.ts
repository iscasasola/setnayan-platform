/**
 * 🛡 NO .rpc() CALLS A TRIGGER FUNCTION — and the ban-and-wipe refresh reads { error } (5 Dec 2026).
 *
 * The admin ban-and-wipe action refreshed its stats with `admin.rpc('refresh_vendor_review_stats')` and
 * `admin.rpc('refresh_vendor_completed_events_stats')`. Both are `RETURNS trigger` functions: PostgREST cannot call
 * them, so the call failed every time — and the failure was never seen, because `.rpc()` RETURNS `{ error }` rather
 * than throwing, and the code only had a try/catch. A banned shop's stats stayed stale with nothing in Sentry.
 *
 * 1. Every `RETURNS trigger` function is read from supabase/migrations (the LAST definition of each name wins). No
 *    source file under app/ or lib/ that calls `.rpc(` may name one in a string literal.
 * 2. The fraud action and the fraud-detection runner read `{ error }` from every refresh call.
 * 3. (6 Dec 2026, migration 20271378739449) The wipe refreshes the raw review stats through the callable
 *    `refresh_vendor_review_stats_now()`, and that name is a callable (non-trigger) function in the migrations.
 *
 * SABOTAGE: put 'refresh_vendor_review_stats' back in the wipe list → red · change
 * `const { error: refreshErr } = await admin.rpc(rpc)` back to `await admin.rpc(rpc)` → red · drop
 * 'refresh_vendor_review_stats_now' from the wipe list → red · revert a runner call to a bare `await admin.rpc(` → red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const WEB = join(import.meta.dirname, '..');
const MIGRATIONS = join(WEB, '..', '..', 'supabase', 'migrations');

/** Name → whether its LAST definition (in filename order) returns trigger. SQL comments are stripped first. */
export function triggerFunctionNames(sqlFiles: string[]): Set<string> {
  const last = new Map<string, boolean>();
  const def = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?(\w+)"?\s*\([^)]*\)\s*RETURNS\s+(\w+)/gi;
  for (const sql of sqlFiles) {
    const clean = sql.replace(/--[^\n]*/g, '');
    for (const m of clean.matchAll(def)) last.set(m[1]!.toLowerCase(), m[2]!.toLowerCase() === 'trigger');
  }
  return new Set([...last].filter(([, isTrigger]) => isTrigger).map(([name]) => name));
}

/** Trigger-function names quoted in a source file that calls .rpc( (comments stripped). */
export function rpcTriggerHits(source: string, triggers: Set<string>): string[] {
  const code = stripComments(source);
  if (!/\.rpc\(/.test(code)) return [];
  const hits: string[] = [];
  for (const m of code.matchAll(/['"`](\w+)['"`]/g)) if (triggers.has(m[1]!.toLowerCase())) hits.push(m[1]!);
  return hits;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const sqlFiles = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS, f), 'utf8'));
const TRIGGERS = triggerFunctionNames(sqlFiles);

test('the migration reader finds the trigger functions this guard exists for', () => {
  assert.ok(TRIGGERS.has('refresh_vendor_review_stats'), 'refresh_vendor_review_stats is no longer read as a trigger function');
  assert.ok(TRIGGERS.has('refresh_vendor_completed_events_stats'));
  assert.ok(!TRIGGERS.has('refresh_vendor_completed_events_stats_now'), 'the callable refresh was read as a trigger');
  assert.ok(!TRIGGERS.has('refresh_vendor_review_stats_now'), 'the callable review refresh was read as a trigger');
  assert.ok(!TRIGGERS.has('refresh_vendor_fraud_scores'));
  assert.ok(!TRIGGERS.has('booking_fee_top_up_refresh_stars'));
});

test('negative fixture: a trigger function named next to .rpc( is caught; a callable one is not', () => {
  const bad = `for (const rpc of ['refresh_vendor_review_stats', 'refresh_vendor_fraud_scores']) await admin.rpc(rpc);`;
  assert.deepEqual(rpcTriggerHits(bad, TRIGGERS), ['refresh_vendor_review_stats']);
  const commented = `// was: admin.rpc('refresh_vendor_review_stats')\nawait admin.rpc('refresh_vendor_fraud_scores');`;
  assert.deepEqual(rpcTriggerHits(commented, TRIGGERS), []);
  const later = triggerFunctionNames([
    `CREATE OR REPLACE FUNCTION public.f() RETURNS trigger AS $$ $$;`,
    `-- CREATE FUNCTION public.g() RETURNS trigger\nCREATE FUNCTION public.g() RETURNS void AS $$ $$;`,
  ]);
  assert.deepEqual([...later], ['f']);
});

test('no file under app/ or lib/ calls a RETURNS trigger function through .rpc()', () => {
  const offenders: string[] = [];
  for (const file of [...walk(join(WEB, 'app')), ...walk(join(WEB, 'lib'))]) {
    const hits = rpcTriggerHits(readFileSync(file, 'utf8'), TRIGGERS);
    if (hits.length) offenders.push(`${relative(WEB, file)}: ${hits.join(', ')}`);
  }
  assert.deepEqual(offenders, [], 'a trigger function cannot be called through PostgREST — call a callable *_now() twin');
});

test('the fraud action reads { error } from every refresh, never a bare await', () => {
  const code = ['actions.ts', 'apply-wipe-ban.server.ts'].map((f) => stripComments(readFileSync(join(WEB, 'app', 'admin', 'fraud', f), 'utf8'))).join('\n');
  const calls = [...code.matchAll(/^.*\badmin\.rpc\(.*$/gm)].map((m) => m[0]);
  assert.ok(calls.length >= 2, `expected the dismiss + wipe refresh calls, found ${calls.length}`);
  for (const line of calls) assert.match(line, /const \{ error: \w+ \} = await admin\.rpc\(/, `ignores { error }: ${line.trim()}`);
});

test('the fraud-detection runner reads { error } from every refresh, never a bare await', () => {
  const code = stripComments(readFileSync(join(WEB, 'lib', 'fraud-detection-runner.ts'), 'utf8'));
  const calls = [...code.matchAll(/^.*\badmin\.rpc\(.*$/gm)].map((m) => m[0]);
  assert.ok(calls.length >= 2, `expected the per-vendor + full-pass refresh calls, found ${calls.length}`);
  for (const line of calls) assert.match(line, /const \{ error: \w+ \} = await admin\.rpc\(/, `ignores { error }: ${line.trim()}`);
});

test('the wipe refreshes the raw review stats through the callable refresh_vendor_review_stats_now()', () => {
  const callable = sqlFiles.some((sql) =>
    /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.refresh_vendor_review_stats_now\(\)\s*RETURNS\s+VOID/i.test(sql.replace(/--[^\n]*/g, '')),
  );
  assert.ok(callable, 'refresh_vendor_review_stats_now() is not defined as a callable (RETURNS void) function');
  const code = ['actions.ts', 'apply-wipe-ban.server.ts'].map((f) => stripComments(readFileSync(join(WEB, 'app', 'admin', 'fraud', f), 'utf8'))).join('\n');
  assert.match(code, /['"]refresh_vendor_review_stats_now['"]/, 'the wipe no longer refreshes vendor_review_stats');
});
