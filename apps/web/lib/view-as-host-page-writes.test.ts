/**
 * View as host, step 3: OPENING a host page while viewing changes nothing.
 *
 * Two holes the save block (middleware, step 2) cannot see:
 *  1. a server page or layout that writes on its own after it renders — an `after(...)` sweep, a "seen" mark, a
 *     queued send. It would run AS THE HOST. Each one asks `viewingAsHost()` first and skips.
 *  2. a browser component that writes straight to Supabase (`.rpc`, presence `track`). It would run as the ADMIN,
 *     and the middleware never sees it. Each one asks `viewingAsHostInBrowser()` first and stands down.
 *
 * 🛡 The walks below fail when a new write of either kind lands unguarded, and fail if they find too few sites to be
 * trusted (a blind walk passes everything).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { VIEW_AS_HOST_MARK_COOKIE, viewAsHostMarked, viewingAsHostInBrowser } from './view-as-host';

const WEB = join(__dirname, '..');
const DASHBOARD = join(WEB, 'app', 'dashboard');
const EVENT_DIR = join(DASHBOARD, '[eventId]');

function walk(dir: string, keep: (file: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, keep, out);
    else if (keep(full)) out.push(full);
  }
  return out;
}
const rel = (file: string) => relative(WEB, file);
/** Code lines only: a comment that MENTIONS after() or .rpc( is not a call. */
const codeLines = (src: string) =>
  src.split('\n').map((line) => (/^\s*(\/\/|\*|\/\*)/.test(line) ? '' : line));

test('the marker is read exactly, and never on the server', () => {
  assert.equal(viewAsHostMarked(`a=1; ${VIEW_AS_HOST_MARK_COOKIE}=abc; b=2`), true);
  assert.equal(viewAsHostMarked(`${VIEW_AS_HOST_MARK_COOKIE}=`), false, 'an emptied marker is no marker');
  assert.equal(viewAsHostMarked(`x${VIEW_AS_HOST_MARK_COOKIE}=abc`), false, 'a longer name is not the marker');
  assert.equal(viewAsHostMarked(''), false);
  assert.equal(viewAsHostMarked(null), false);
  assert.equal(viewingAsHostInBrowser(), false, 'no document on the server');
});

test('every after(...) a host page or layout schedules asks viewingAsHost() first', () => {
  // (account) pages are outside every grant (the grant applies only under /dashboard/<eventId>), so they are left out.
  const files = walk(DASHBOARD, (f) => /[\\/](page|layout)\.tsx$/.test(f) && !f.includes(`${join(DASHBOARD, '(account)')}`));
  const unguarded: string[] = [];
  let sites = 0;
  for (const file of files) {
    const lines = codeLines(readFileSync(file, 'utf8'));
    lines.forEach((line, i) => {
      if (!/\bafter\(\s*(async\s*)?\(/.test(line)) return;
      sites += 1;
      // The guard is on the same line or in the condition that opens the block (up to 6 lines above).
      const window = lines.slice(Math.max(0, i - 6), i + 1).join('\n');
      if (!window.includes('viewingAsHost()')) unguarded.push(`${rel(file)}:${i + 1}`);
    });
  }
  assert.ok(sites >= 8, `found only ${sites} after(...) sites — the walk has gone blind`);
  assert.deepEqual(unguarded, [], 'a page-open write would run AS THE HOST while an admin views; guard it with viewingAsHost()');
});

/**
 * Browser components on a host page that use the browser Supabase client and only READ. Anything here must contain
 * no write call, and its `.rpc(...)` names must be reads.
 */
const BROWSER_READ_ONLY: Record<string, string> = {
  'app/dashboard/[eventId]/studio/papic/_components/challenge-add-sheet.tsx': 'reads the challenge picker rows',
  'app/dashboard/[eventId]/_components/home-cards/home-whos-here-card.tsx': 'reads who is on the hub (event_hub_viewers)',
  'app/dashboard/[eventId]/seating/_components/use-seating-live-refresh.ts': 'listens for plan changes, sends nothing',
};
const READ_RPCS = new Set(['event_hub_viewers']);

test('every browser component on a host page that reaches Supabase either stands down or only reads', () => {
  const files = walk(
    EVENT_DIR,
    (f) => /\.(tsx?|ts)$/.test(f) && !/\.test\.tsx?$/.test(f) && readFileSync(f, 'utf8').includes("'@/lib/supabase/client'"),
  );
  assert.ok(files.length >= 9, `found only ${files.length} browser-client files — the walk has gone blind`);
  const problems: string[] = [];
  for (const file of files) {
    const r = rel(file);
    const src = codeLines(readFileSync(file, 'utf8')).join('\n');
    if (src.includes('viewingAsHostInBrowser()')) continue;
    if (!(r in BROWSER_READ_ONLY)) {
      problems.push(`${r}: reaches Supabase from the browser and never asks viewingAsHostInBrowser()`);
      continue;
    }
    if (/\.(insert|update|upsert|delete)\(|\.track\(|\.send\(/.test(src)) problems.push(`${r}: listed read-only but writes`);
    for (const m of src.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)) {
      if (!READ_RPCS.has(m[1] ?? '')) problems.push(`${r}: listed read-only but calls ${m[1]}`);
    }
  }
  for (const r of Object.keys(BROWSER_READ_ONLY)) {
    if (!files.some((f) => rel(f) === r)) problems.push(`${r}: listed read-only but no longer uses the browser client — drop it`);
  }
  assert.deepEqual(problems, []);
});

test('the server answer comes from the SAME decision that swaps the client', () => {
  const src = readFileSync(join(WEB, 'lib', 'supabase', 'server.ts'), 'utf8');
  assert.match(src, /export const createClient = cache\(async \(\) => \(await resolveRequestClient\(\)\)\.client\);/);
  assert.match(src, /export const viewingAsHost = cache\(async \(\): Promise<boolean> => \(await resolveRequestClient\(\)\)\.viewingAsHost\);/);
  assert.equal((src.match(/viewingAsHost: true/g) ?? []).length, 1, 'exactly one place says "viewing": where the host client is returned');
});
