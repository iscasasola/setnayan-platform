/**
 * one-pop-up-guard.test.ts — `lint:one-pop-up` counts every hand-built modal marker (`aria-modal`, `role="dialog"`,
 * `<dialog>`), spares the shared pieces and prose, and the committed baseline agrees with the tree (Phase 4 of the
 * consolidation plan, owner 8 Dec 2026). The repo-wide run is the CI step itself (`Lint one pop-up`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one
 * `<div role="dialog" aria-modal="true">` added to a component turned the CLI red (exit 1) naming that file and line;
 * removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHARED_POP_UPS, guard, popUps } from '../scripts/lint-one-pop-up.mjs';

const n = (src: string) => popUps(src).length;

test('the markers of a hand-built modal count, in every quoting, one per use', () => {
  assert.equal(n('<div role="dialog" aria-modal="true" aria-label="Edit">'), 2);
  assert.equal(n("<div role='alertdialog'>"), 1);
  assert.equal(n('<div role={"dialog"} aria-modal>'), 2);
  assert.equal(n('<dialog ref={ref} className="x">'), 1);
});

test('using the shared piece, a longer word and prose are not counted', () => {
  assert.equal(n('<Sheet open={open} onClose={close} title="Edit">'), 0);
  assert.equal(n('<RiseScreen title="Seat plan" />'), 0);
  assert.equal(n('<div role="dialogue-row" data-aria-modal-ish="x" /><dialogs />'), 0);
  assert.equal(n('// no aria-modal here\n/* <dialog> */'), 0, 'comments are stripped first');
});

test('the shared pieces exist — they ARE the pop-up and are never counted', () => {
  for (const rel of SHARED_POP_UPS) assert.ok(existsSync(join(process.cwd(), rel)), `${rel} moved — update SHARED_POP_UPS`);
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 20, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more hand-built pop-ups than the baseline allows');
});
