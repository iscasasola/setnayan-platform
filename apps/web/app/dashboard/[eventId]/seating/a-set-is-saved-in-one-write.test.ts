/**
 * Seating QA (PR #9108): `commitWeld` saved the pieces of a joined set or a serpentine one UPDATE at a time, so a failure
 * midway left part of the set moved (the editor re-laid it on load). It now saves the whole batch through ONE call to
 * `commit_weld` (migration 20271387244169_commit_weld_is_one_write), which re-checks the seating lock and writes every
 * piece in one transaction. The per-row writes survive only as the fallback for a build that runs ahead of its
 * migration. It also refreshes Guests › Seats, which draws the same tables where they stand.
 * The database half is proven in tests/db/a-set-is-saved-in-one-write.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/actions.ts'), 'utf8'));
const start = src.indexOf('export async function commitWeld(');
const body = src.slice(start, src.indexOf('\n}\n', start));

test('commitWeld saves the set through one commit_weld call, after the lock check', () => {
  assert.ok(start > 0 && body.length > 0, 'commitWeld moved');
  const rpcs = [...body.matchAll(/supabase\.rpc\('commit_weld'/g)];
  assert.equal(rpcs.length, 1, 'one call saves the whole set');
  const assertAt = body.indexOf('assertSeatingLockHeld(');
  const rpcAt = body.indexOf("supabase.rpc('commit_weld'");
  assert.ok(assertAt > 0 && rpcAt > assertAt, 'the lock is checked before the write');
  assert.match(body, /p_event_id: eventId, p_lock_id: lockId, p_poses: clean/);
});

test('the one-row-at-a-time writes run only when commit_weld is not deployed', () => {
  const rpcAt = body.indexOf("supabase.rpc('commit_weld'");
  const rowWrite = body.indexOf(".from('event_tables')");
  assert.ok(rowWrite > rpcAt, 'no table is written before the one call');
  const guard = body.slice(rpcAt, rowWrite);
  assert.match(guard, /if \(!isMissingRelationError\(rpcError\)\) throw new Error\(rpcError\.message\);/);
  assert.match(guard, /seating_lock_not_held[\s\S]*throw new SeatingLockError\(\)/, 'a lost lock is the typed lock error');
});

test('a saved set refreshes every screen that draws the tables', () => {
  assert.match(body, /revalidateTablePositions\(eventId\);/);
  const helper = src.slice(src.indexOf('function revalidateTablePositions('));
  const helperBody = helper.slice(0, helper.indexOf('\n}\n'));
  assert.match(helperBody, /revalidatePath\(`\/dashboard\/\$\{eventId\}\/seating`\)/);
  assert.match(helperBody, /revalidatePath\(`\/dashboard\/\$\{eventId\}\/guests`\)/);
});

test('the migration writes every pose in one UPDATE after the lock check, and anon cannot call it', () => {
  const sql = readFileSync(
    join(process.cwd(), '../../supabase/migrations/20271387244169_commit_weld_is_one_write.sql'),
    'utf8',
  ).replace(/--.*$/gm, '');
  const lock = sql.indexOf('PERFORM public.assert_seating_lock_held(p_event_id, p_lock_id)');
  const update = sql.indexOf('UPDATE public.event_tables');
  assert.ok(lock > 0 && update > lock, 'lock check, then the write');
  assert.equal([...sql.matchAll(/UPDATE public\.event_tables/g)].length, 1, 'one statement');
  assert.match(sql, /SECURITY INVOKER/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.commit_weld\(UUID, UUID, JSONB\) FROM PUBLIC, anon;/);
  assert.doesNotMatch(sql.slice(update, sql.indexOf('GET DIAGNOSTICS')), /link_group_id/, 'positioning, never linking');
});
