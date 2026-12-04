/**
 * GUARD — AN OFFLINE ACTION RUNS ONCE (review of #8284; owner 2026-11-24, DECISION_LOG "The supplier dashboard works
 * offline and catches up when back online": "a retry gets the same answer, never a second write").
 *
 *   1 · THE CLAIM STAYS (bug 1) — an item's claim (`vendor_offline_writes`) is freed only by a failed attempt that never
 *       reached the shipped action. Once it has been reached, every answer is kept — a `retry` (it threw, or its answer
 *       was lost) is kept as "couldn't tell" — so a replay of the same item id gets the earlier answer, never a second run.
 *   2 · ONE INVITE PER ADD A CLIENT (bug 2) — the queued item's id goes in WITH the invite, from the replay scope (never a
 *       browser field), unique per shop in the database; an item that already made its invite goes on as that invite,
 *       before any stock check or insert. The database half is test 10 of `tests/db/the-supplier-works-offline.db.test.ts`.
 *       (Bug 3, a member who leaves lets every hold go, is all database: test 9 there.)
 *
 * Sabotages (2026-12-04), each turns its own test red:
 *   1 · `reachedAction ? … : { free: true }` → `{ free: true }` for every retry; or dropping one `reach(ctx)` before a
 *       shipped action in engine.server.ts;
 *   2 · dropping `offline_item_id: offlineItemId` from saveOwnClient's insert; or moving `inviteOfItem(` below the
 *       `fitsStock(` check in clientAdd.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { COULD_NOT_TELL, settlementOf, type SyncOutcome } from './kinds';

const root = path.join(import.meta.dirname, '..', '..');
const read = (p: string) => stripComments(readFileSync(path.join(root, p), 'utf8'));
const engine = read('lib/supplier-offline/engine.server.ts');

/** The body of `async function <name>(` up to the next top-level `async function`/`function`. */
function bodyOf(src: string, name: string): string {
  const start = src.indexOf(`async function ${name}(`);
  assert.ok(start >= 0, `${name} is gone from engine.server.ts`);
  const rest = src.slice(start + 1);
  const next = rest.search(/\n(?:export )?(?:async )?function /);
  return next < 0 ? rest : rest.slice(0, next);
}

test('1 · the claim stays: only a failed attempt that never reached the shipped action frees it', () => {
  const answers: SyncOutcome[] = [
    { status: 'applied' },
    { status: 'refused', why: 'no' },
    { status: 'no_gifts_left', asOf: '2026-12-04T00:00:00Z' },
    { status: 'clash', clash: { why: 'booked', by: null, at: null, dates: null } },
  ];
  for (const out of answers) {
    for (const reached of [true, false]) {
      assert.deepEqual(settlementOf(out, reached), { free: false, keep: out }, `a ${out.status} answer was not kept`);
    }
  }
  // A retry after the shipped action ran: it may have saved — kept as "couldn't tell", never run again.
  assert.deepEqual(settlementOf({ status: 'retry', why: 'unread' }, true), { free: false, keep: { status: 'refused', why: COULD_NOT_TELL } });
  assert.deepEqual(settlementOf({ status: 'retry', why: 'signed_out' }, true), { free: false, keep: { status: 'refused', why: COULD_NOT_TELL } });
  // A retry before it: nothing was written — the claim is let go so the next pass runs it.
  assert.deepEqual(settlementOf({ status: 'retry', why: 'unread' }, false), { free: true });

  // The ledger obeys it: one settle, decided by settlementOf, the kept answer is the one sent back.
  const settle = bodyOf(engine, 'settleItem');
  assert.match(settle, /settlementOf\(out, ctx\.reachedAction\)/, 'settleItem no longer asks settlementOf');
  assert.doesNotMatch(settle, /out\.status === 'retry'/, 'settleItem frees the claim on any retry again');
  assert.match(engine, /return done\(await settleItem\(ctx, item, out\)\)/, 'the answer sent back is not the one kept on the claim');

  // Every shipped action is reached only after `reach(ctx)` in the same function.
  const shipped = [
    ['replayDoor', /runFor\(d\.run/],
    ['moneyAction', /runFor\(confirmVendorPayment/],
    ['moneyAction', /runFor\(actions\.vendorAcknowledgeDeposit/],
    ['moneyAction', /runFor\(actions\.vendorAgreeToLock/],
    ['clientAdd', /saveOwnClient\(\{ status: 'idle' \}/],
    ['messageSend', /sendChatMessageCore\(/],
  ] as const;
  for (const [fn, call] of shipped) {
    const body = bodyOf(engine, fn);
    const at = body.search(call);
    assert.ok(at >= 0, `${fn} no longer makes the call ${call}`);
    assert.match(body.slice(0, at), /reach\(ctx\);/, `${fn} runs a shipped action (${call}) before reach(ctx) — its claim could be freed after a save`);
  }
});

test('2 · one invite per offline Add a client: keyed in the insert, checked before any stock check or insert', () => {
  const action = read('app/vendor-dashboard/invite/own-client-actions.ts');
  assert.match(action, /offlineReplayNow\(\)/, 'saveOwnClient no longer reads the replay scope');
  assert.match(action, /replay\?\.shop === shop && replay\.itemId/, 'the item id is not tied to the shop being saved');
  assert.match(action, /offline_item_id: offlineItemId,/, 'the invite insert does not carry the queued item’s id');
  assert.doesNotMatch(action, /formData\.get\('offline_item_id'\)/, 'a browser field may name the queued item');

  const add = bodyOf(engine, 'clientAdd');
  const made = add.indexOf('inviteOfItem(');
  assert.ok(made >= 0, 'clientAdd no longer looks for the invite its item already made');
  for (const later of ['fitsStock(', 'saveOwnClient(']) {
    assert.ok(add.indexOf(later) > made, `clientAdd reaches ${later} before checking the item’s own invite`);
  }
  assert.match(add, /if \(!made\) \{/, 'clientAdd makes a new invite even when its item already made one');
  assert.match(bodyOf(engine, 'inviteOfItem'), /\.eq\('offline_item_id', item\.itemId\)/);
  assert.match(engine, /runAsOfflineReplay\(\{[^}]*itemId: item\.itemId/, 'the replay scope does not carry the item id');
});
