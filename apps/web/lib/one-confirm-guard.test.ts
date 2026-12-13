/**
 * one-confirm-guard.test.ts — `lint:one-confirm` counts every browser dialog (`window.confirm`, `alert`, `prompt`,
 * and the bare globals), spares the house `useConfirm()` dialog and local helpers of the same name, and the
 * committed baseline agrees with the tree (Phase 4 of the consolidation plan, owner 8 Dec 2026). The repo-wide run
 * is the CI step itself (`Lint one confirm`).
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): one `window.confirm('Sure?')`
 * added to a component turned the CLI red (exit 1) naming that file and line; removing it turned it green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserDialogs, guard } from '../scripts/lint-one-confirm.mjs';

const n = (src: string) => browserDialogs(src).length;

test('the browser dialogs count, with or without window.', () => {
  assert.equal(n("if (!window.confirm('Remove it?')) return;"), 1);
  assert.equal(n("window.alert('Saved');"), 1);
  assert.equal(n("const name = window.prompt('Name?');"), 1);
  assert.equal(n("globalThis.confirm('x'); self.alert('y');"), 2);
  assert.equal(n("if (!confirm('Delete?')) return;\nalert('Done');"), 2, 'the bare globals are the browser’s');
});

test('the house dialog and a local helper of the same name are not the browser’s', () => {
  const house = [
    "import { useConfirm } from '@/app/_components/confirm-dialog';",
    'const { confirm, dialog } = useConfirm();',
    'if (!(await confirm({ title, body }))) return;',
  ].join('\n');
  assert.equal(n(house), 0);
  assert.equal(n('const confirm = useCallback(async () => {}, []);\nconfirm();'), 0);
  assert.equal(n('function confirm(id: string) {}\nconfirm(id);'), 0);
  assert.equal(n('function Row({ confirm }: Props) { return <b onClick={() => confirm()} />; }'), 0);
  assert.equal(n('toast.alert("x"); api.confirm(id); onConfirm(); reconfirm();'), 0, 'a method or a longer name');
});

test('prose that names a dialog is not a call', () => {
  assert.equal(n("const line = 'Force-confirm (idempotent)';\nconst s = 'Copy study prompt (for interview)';"), 0);
  assert.equal(n('// never window.confirm()\n/* alert(1) */'), 0, 'comments are stripped first');
});

test('the committed baseline matches the tree, and the walk is not blind', () => {
  const { files, counts } = guard.scan();
  assert.ok(files >= guard.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
  const baseline = guard.parseBaseline(readFileSync(guard.BASELINE_PATH, 'utf8'));
  assert.ok(Object.keys(baseline).length > 5, 'the baseline is suspiciously empty');
  assert.deepEqual(guard.compare(counts, baseline), [], 'a file holds more browser dialogs than the baseline allows');
});
