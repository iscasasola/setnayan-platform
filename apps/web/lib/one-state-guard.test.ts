/**
 * one-state-guard.test.ts — `lint:one-state` counts every local empty or failure state (a `…Empty…` / `…ReadFailed`
 * component defined outside `states/`, an `error.tsx` without ErrorState), spares the shared pieces and their uses,
 * and the committed baseline agrees with the tree (Phase 4 of the consolidation plan, owner 8 Dec 2026). The
 * repo-wide run is the CI step itself (`Lint one state`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one `function GuestsEmpty()` added
 * to a component turned the CLI red (exit 1) naming that file and line; removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guard, localStates } from '../scripts/lint-one-state.mjs';

const n = (src: string, rel?: string) => localStates(src, rel).length;

test('a component that draws its own empty or failure state counts', () => {
  assert.equal(n('function EmptyState({ title }: P) { return <p>{title}</p>; }'), 1);
  assert.equal(n('export function CocktailReadFailed({ eventId }: P) {}'), 1);
  assert.equal(n('export function ReadFailedNote({ children }: P) {}'), 1);
  assert.equal(n('const GuestsEmpty = () => <p>None yet</p>;'), 1);
  assert.equal(n('function EmptyRail() {}\nfunction ChaptersEmpty() {}'), 2);
});

test('using the shared pieces, a helper and prose are not counted', () => {
  assert.equal(n("import { EmptyState } from '@/app/_components/states/empty-state';\n<EmptyState title=\"x\" />"), 0);
  assert.equal(n('<ReadFailed what="guests" />'), 0);
  assert.equal(n('function isEmpty(x: unknown[]) {} const emptyRows = [];'), 0, 'a lower-case helper is not a component');
  assert.equal(n('// function EmptyState() {}'), 0, 'comments are stripped first');
});

test('an error.tsx counts once unless it renders ErrorState', () => {
  const bare = "'use client';\nexport default function Error() { return <p>Oops</p>; }";
  assert.deepEqual(
    localStates(bare, 'app/x/error.tsx').map((h) => h.lineNumber),
    [2],
  );
  assert.equal(n("import { ErrorState } from '@/app/_components/states/error-state';\nexport default function E() { return <ErrorState />; }", 'app/x/error.tsx'), 0);
  assert.equal(n(bare, 'app/x/page.tsx'), 0, 'only a route error boundary is asked for ErrorState');
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 20, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more local states than the baseline allows');
});
