/**
 * D7c (29 Nov) · "＋ Add to your event" sends no DELETE when there is no exclusion row to remove — that empty
 * delete was filed in Admin › Problems as "DELETE matched zero rows". A real row is still removed, its stamp
 * still comes back (it un-archives the conversations), and a failed read still deletes as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { removeTileExclusion } from './tile-exclusion-remove';

type Read = { data: unknown; error: unknown };

function fakeClient(read: Read, del: { error: unknown } = { error: null }) {
  const calls: string[] = [];
  const chain = (kind: 'select' | 'delete') => {
    const q = {
      eq: () => q,
      maybeSingle: async () => read,
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
        Promise.resolve(kind === 'delete' ? del : read).then(ok, bad),
    };
    return q;
  };
  const client = {
    from: (table: string) => ({
      select: (cols: string) => {
        calls.push(`select ${table} ${cols}`);
        return chain('select');
      },
      delete: () => {
        calls.push(`delete ${table}`);
        return chain('delete');
      },
    }),
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const INPUT = { eventId: 'e1', tile: 'photo_booth' };

test('no exclusion row → no DELETE is sent, and the restore goes on', async () => {
  const { client, calls } = fakeClient({ data: null, error: null });
  assert.deepEqual(await removeTileExclusion(client, INPUT), { ok: true, stamp: null });
  assert.deepEqual(calls, ['select event_category_decisions decided_at'], 'an empty DELETE was sent');
});

test('a real exclusion row is read first, then deleted, and its stamp comes back', async () => {
  const { client, calls } = fakeClient({ data: { decided_at: '2026-09-06T10:00:00.000Z' }, error: null });
  assert.deepEqual(await removeTileExclusion(client, INPUT), { ok: true, stamp: '2026-09-06T10:00:00.000Z' });
  assert.deepEqual(calls, ['select event_category_decisions decided_at', 'delete event_category_decisions']);
});

test('a failed read cannot tell, so the delete still runs (as before)', async () => {
  const { client, calls } = fakeClient({ data: null, error: { message: 'boom' } });
  assert.deepEqual(await removeTileExclusion(client, INPUT), { ok: true, stamp: null });
  assert.deepEqual(calls, ['select event_category_decisions decided_at', 'delete event_category_decisions']);
});

test('a refused delete is said, never reported as done', async () => {
  const { client } = fakeClient({ data: { decided_at: 'x' }, error: null }, { error: { message: 'denied' } });
  assert.deepEqual(await removeTileExclusion(client, INPUT), { ok: false, error: 'denied' });
});
