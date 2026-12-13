/**
 * one-button-guard.test.ts — `lint:one-button` counts every legacy button (`.button-primary` / `.button-secondary`,
 * a per-page `.btn`, a self-styled `SubmitButton`), spares ActionButton, `actionButtonClass` and a variable named
 * `btn`, and the committed baseline agrees with the tree (Phase 4 of the consolidation plan, owner 8 Dec 2026). The
 * repo-wide run is the CI step itself (`Lint one button`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one
 * `<button className="button-primary">` added to a component turned the CLI red (exit 1) naming that file and line;
 * removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guard, legacyButtons } from '../scripts/lint-one-button.mjs';

const n = (src: string) => legacyButtons(src).length;

test('the legacy global classes count, as class words in any string', () => {
  assert.equal(n('<button className="button-primary w-full">Save</button>'), 1);
  assert.equal(n("<Link className={cn('button-secondary', x)} href={h} />"), 1);
  assert.equal(n('<a className={`sm:button-primary ${tone}`} />'), 1);
});

test('a per-page .btn counts — as a class word or a CSS-module member', () => {
  assert.equal(n('<button className="btn btn-back">Back</button>'), 2);
  const mod = ["import s from './front.module.css';", '<a className={s.btn} />', '<a className={s.btnLine} />'].join('\n');
  assert.equal(n(mod), 2);
});

test('a SubmitButton that styles itself counts; one that reads actionButtonClass, or none, does not', () => {
  assert.equal(n('<SubmitButton className="rounded-md bg-ink px-4 text-paper">Save</SubmitButton>'), 1);
  assert.equal(n('<SubmitButton\n  pendingLabel="Saving…"\n  className={cls}\n>\n  Save\n</SubmitButton>'), 1);
  assert.equal(n("<SubmitButton className={actionButtonClass({ tone: 'primary' })}>Save</SubmitButton>"), 0);
  assert.equal(n('<SubmitButton onClick={() => go()}>Save</SubmitButton>'), 0, 'an arrow inside the tag is not its end');
});

test('ActionButton, a variable named btn and prose are not counted', () => {
  assert.equal(n('<ActionButton tone="primary" icon={Check}>Save</ActionButton>'), 0);
  assert.equal(n('const btn = ref.current; btn.focus(); const BTN = "inline-flex";'), 0);
  assert.equal(n("const label = 'the button-primary is legacy, and so is .btn';"), 0, 'a word in a sentence is not a class word');
  assert.equal(n('// className="button-primary"\n/* <SubmitButton className="x"> */'), 0, 'comments are stripped first');
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 100, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more legacy buttons than the baseline allows');
});
