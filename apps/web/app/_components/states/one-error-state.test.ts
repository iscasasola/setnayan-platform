/**
 * one-error-state.test.ts — ONE ErrorState and ONE Try again for every error boundary of the host, the event dashboard
 * and the supplier console (consolidation Phase 5, 8 Dec 2026; specs
 * `prototypes/house_templates_2026-12-06/piece-states.html`: "Three beats: what broke, what survived, what to do. Lead
 * with what survived. One Try again." · "What it removes: hand-made error cards in five error.tsx files").
 *
 * The rule `reads-are-honest` / `guests-read-is-honest` hold one layer down, held here for a page that THREW: a failure
 * never renders like emptiness or success. An error boundary says what broke and what survived, and offers the one
 * Try again, which re-runs the read IN PLACE (`router.refresh()`) and redraws the segment (`reset`).
 *
 * Out of scope, said plainly: admin (`app/admin/error.tsx`) and public (`app/error.tsx`, the root) wait for their own
 * pass; the guest's Event Hub (`app/[slug]/error.tsx`, and `app/papic/me/[token]/error.tsx` which re-exports it) is held
 * by another open PR and joins when it lands.
 *
 * 🛡 Mutation-checked (2026-12-08), each seen RED, then restored: the seat plan's boundary drawing its own <h1>
 * again (1); a second `function TryAgain` added to the supplier set-two folder (2); `router.refresh()` swapped for
 * `router.push('/')` in Try again (3); `survived` set to "" in the supplier boundary (1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** Every error boundary under the host, event dashboard and supplier areas. */
const AREAS = ['app/dashboard', 'app/vendor-dashboard', 'app/u'];
const boundaries = (): string[] => {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const n of readdirSync(join(WEB, rel))) {
      const r = `${rel}/${n}`;
      if (statSync(join(WEB, r)).isDirectory()) walk(r);
      else if (n === 'error.tsx') out.push(r);
    }
  };
  for (const a of AREAS) walk(a);
  return out.sort();
};

test('1 · every host, event and supplier error.tsx draws the ONE ErrorState with the ONE Try again — never its own card', () => {
  const files = boundaries();
  assert.ok(files.length >= 3, `anti-vacuity: only ${files.length} error boundaries found (${files.join(', ')})`);
  for (const f of files) {
    const src = read(f);
    assert.match(src, /from '@\/app\/_components\/states\/error-state'/, `${f}: does not use the one ErrorState`);
    assert.match(src, /from '@\/app\/_components\/states\/try-again'/, `${f}: does not use the one Try again`);
    assert.match(src, /<ErrorState\b/, `${f}: imports ErrorState but draws its own card`);
    assert.match(src, /<TryAgain\b[^>]*\breset=\{reset\}/, `${f}: Try again does not redraw the segment (pass reset)`);
    // Its own card is the bug this removes: a hand-made heading, button or "Something on our end" page.
    assert.doesNotMatch(src, /<h1\b|<button\b|Something on our end/, `${f}: draws a hand-made error card beside ErrorState`);
    // A failure never renders like emptiness or success.
    assert.doesNotMatch(src, /EmptyState|caught up|All set|No \w+ yet/, `${f}: a failure drawn as emptiness or success`);
    for (const beat of ['title', 'broke', 'survived', 'todo']) {
      const m = new RegExp(`\\b${beat}="([^"]*)"`).exec(src);
      assert.ok(m && m[1]!.trim().length > 8, `${f}: the "${beat}" beat is missing or empty`);
    }
    // It keeps the stale-tab reload and the crash report it had.
    assert.match(src, /recoverStaleTab\(error\)/, `${f}: a stale open tab draws the error card again`);
    assert.match(src, /reportCrash\(error, /, `${f}: the crash is no longer recorded`);
  }
});

test('2 · Try again is defined ONCE, in states/ — the old supplier path only points at it', () => {
  const one = 'app/_components/states/try-again.tsx';
  assert.match(read(one), /export function TryAgain\(/);
  const defs: string[] = [];
  const walk = (rel: string) => {
    for (const n of readdirSync(join(WEB, rel))) {
      if (n === 'node_modules' || n.startsWith('.')) continue;
      const r = `${rel}/${n}`;
      if (statSync(join(WEB, r)).isDirectory()) walk(r);
      else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) && /\bfunction TryAgain\(/.test(read(r))) defs.push(r);
    }
  };
  for (const d of ['app', 'components', 'lib']) walk(d);
  // The budget page's own retry link (its drawn look, `budget-page.module.css .retry`) folds in its own pass.
  assert.deepEqual(defs.sort(), ['app/_components/states/try-again.tsx', 'app/dashboard/[eventId]/budget/_components/budget-screen.tsx'], 'a second Try again was drawn');
  // The supplier path is a pointer kept only until the guest Event Hub's import moves (app/[slug] is held by an open PR).
  assert.equal(read('app/vendor-dashboard/_components/set-two/try-again.tsx').trim(), "export { TryAgain } from '@/app/_components/states/try-again';");
});

test('3 · Try again re-runs the read in place — it never navigates — and redraws an error boundary', () => {
  const src = read('app/_components/states/try-again.tsx');
  assert.match(src, /start\(\(\) => \{\s*router\.refresh\(\);\s*reset\?\.\(\);\s*\}\)/, 'Try again must refresh the read, then redraw');
  assert.doesNotMatch(src, /router\.(push|replace|back)\(|redirect\(|href=/, 'Try again must never leave the page');
  assert.match(src, /label="Try again"/);
  assert.match(src, /tone=\{main \? 'brand' : 'neutral'\}/, 'a part’s Try again is neutral (the screen keeps its own main button)');
});
