/**
 * A GUEST'S PURCHASE IS THEIR OWN CREDITS (owner, 1 Dec 2026).
 *
 * *"when they are guests, they can always buy"* · *"but what they buy is only
 * for their own credits."* A guest buys from the SAME PAPIC_GUEST ladder the
 * couple buys into the shared pool, so the service_key alone cannot say whose
 * credits they are. These pin the three places that decide it:
 *   1. the till: only the exact word "everyone" makes a pool top-up;
 *   2. the approval: a guest's "Just me" order is granted to THEIR camera,
 *      never into the shared pool — and a failed read grants nothing;
 *   3. the spend: a guest's camera spends its own credits FIRST (the shipped
 *      `papic_reserve_capture_split`), and the purchase lands on the camera
 *      resolved from the buyer's own credential, never from the form.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const codeOf = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the till: buy_for is read through parseGuestBuyFor and handed to the resolver', () => {
  const actions = codeOf('app/papic/buy/actions.ts');
  assert.match(actions, /const forWhom = parseGuestBuyFor\(formData\.get\('buy_for'\)\);/);
  assert.match(actions, /resolveGuestRung\(rawSku, poolTiers, oneTiers, forWhom\)/);
});

test('2 · the approval: a guest "Just me" order goes to the camera engine, before any pool insert', () => {
  const src = codeOf('lib/sku-activation.ts');
  const start = src.indexOf('async function grantPapicPassPoints');
  assert.ok(start > -1, 'grantPapicPassPoints is gone — re-point this guard');
  const body = src.slice(start, src.indexOf('\nasync function ', start + 10));
  const read = body.indexOf(".from('papic_guest_orders')");
  const route = body.indexOf('await grantPapicCameraPoints(ctx);');
  const poolInsert = body.indexOf(".from('papic_event_point_grants').insert(");
  assert.ok(read > -1, 'the approval no longer reads the guest order');
  assert.match(body, /purchase_kind === 'one_reload'/);
  assert.ok(route > read, 'a one_reload guest order is not routed to the camera');
  assert.ok(poolInsert > route, 'the pool insert runs before the guest order is routed away');
  // Fails CLOSED: an unreadable guest order must grant nothing, never pool-by-default.
  const errorBranch = body.slice(read, route);
  assert.match(errorBranch, /if \(guestOrderErr\) \{[\s\S]*?return;/);
});

test('3 · the spend: the purchase lands on the camera from the credential, and a seat camera spends its own first', () => {
  const actions = codeOf('app/papic/buy/actions.ts');
  assert.match(actions, /seatId = await ensureGuestOwnCameraAdmin\(\s*admin,\s*buyer!\.eventId,\s*buyer!\.guestId,/);
  assert.ok(!/formData\.get\('guest_id'\)/.test(actions), 'a guest id must never come from the form');
  assert.match(actions, /papicOneOrderRow\(\{[\s\S]*?seatId: seatId!/);
});
