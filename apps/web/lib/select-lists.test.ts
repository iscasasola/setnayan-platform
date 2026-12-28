import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectListsIn } from './select-lists';

test('a select says its own words, or the words of the one list it names', () => {
  const src = "const A_COLUMNS =\n  `id, door, ${CLOCK}` as const;\nconst B_COLUMNS = 'other';\nq.select('x, y');\nq.select(\n  A_COLUMNS,\n);\nq.select(`z`, { count: 'exact' });";
  assert.deepEqual(selectListsIn(src), ['x, y', 'id, door, ${CLOCK}', 'z']);
  assert.ok(!selectListsIn(src.replace('door, ', '')).join().includes('door'), 'a column that leaves the list is gone here');
});

test('a list that is not in the file is never read as nothing', () => {
  assert.throws(() => selectListsIn("import { FAR_COLUMNS } from './far';\nq.select(FAR_COLUMNS)"), /FAR_COLUMNS/);
});
