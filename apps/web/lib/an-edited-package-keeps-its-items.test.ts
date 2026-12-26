/** An edited package is never left without items: whichever write is refused, the old list or the new one is there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { swapPackageItems } from './package-item-swap';

type Fail = { read?: boolean; second?: boolean; row?: boolean; removeOld?: boolean; takeBack?: boolean; lostAnswer?: boolean };
const no = { message: 'refused' };

async function edit(fail: Fail = {}) {
  let items = ['old1', 'old2'];
  let name = 'Old';
  const items_ = {
    select: () => ({ eq: async () => (fail.read ? { data: null, error: no } : { data: items.map((item_id) => ({ item_id })), error: null }) }),
    delete: () => ({
      eq: () => ({
        in: async (_c: string, ids: string[]) => {
          const old = ids.includes('old1');
          if ((old && fail.removeOld) || (!old && fail.takeBack)) return { error: no };
          items = items.filter((i) => !ids.includes(i));
          return { error: old && fail.lostAnswer ? no : null };
        },
      }),
    }),
  };
  const said = await swapPackageItems({ from: () => items_ } as never, 'p1', {
    writeNew: async (wrote) => {
      items.push('new1');
      wrote.push('new1');
      if (fail.second) return { status: 'error', message: 'nothing' };
      items.push('new2');
      wrote.push('new2');
      return null;
    },
    saveRow: async () => {
      if (fail.row) return { error: no };
      name = 'New';
      return { error: null };
    },
    refused: { nothing: () => 'nothing', some: () => 'some' },
  });
  return { items: items.join(), name, said: said && 'message' in said ? said.message : null };
}

const OLD = 'old1,old2';
const NEW = 'new1,new2';

test('saved: the new items stand alone', async () => {
  assert.deepEqual(await edit(), { items: NEW, name: 'New', said: null });
});

// SABOTAGE: remove the old items before the new are written → RED.
test('the new items did not save: the package is as it was', async () => {
  assert.deepEqual(await edit({ second: true }), { items: OLD, name: 'Old', said: 'nothing' });
  assert.deepEqual(await edit({ row: true }), { items: OLD, name: 'Old', said: 'nothing' });
  assert.deepEqual(await edit({ read: true }), { items: OLD, name: 'Old', said: 'nothing' });
});

test('the old items would not go: they stay, the list is not doubled, and it says part was saved', async () => {
  assert.deepEqual(await edit({ removeOld: true }), { items: OLD, name: 'New', said: 'some' });
});

test('an answer lost after the old items went: the new ones are kept', async () => {
  assert.deepEqual(await edit({ lostAnswer: true }), { items: NEW, name: 'New', said: 'some' });
});

test('even when the new items cannot be taken back, the old are there', async () => {
  const r = await edit({ second: true, takeBack: true });
  assert.match(r.items, /^old1,old2/);
  assert.equal(r.said, 'some');
});

test('the package editor saves through it, and nothing there empties a package first', () => {
  const src = readFileSync('app/vendor-dashboard/packages/actions.ts', 'utf8');
  assert.match(src, /await swapPackageItems<SavePackageResult>\(supabase, packageId, \{\s*writeNew: \(wrote\) => writeItems\(supabase, packageId, draft, wrote\),\s*saveRow,/);
  assert.match(src, /wrote\.push\(\.\.\.inserted\.map/);
  assert.doesNotMatch(src, /from\('vendor_package_items'\)\s*\.delete\(/);
});
