/**
 * 🍩 A SUPPLIER THE COUPLE BROUGHT, AND THE BOOKING FEE GATE — walked in SQL with the gate ON (controller, 12 Dec 2026:
 * the owner's wedding is the first live run, and a sponsored donut truck must scan guests' passes on the day).
 *
 * The walk is the one the couple and the truck take: the couple adds the truck by hand and shares the link, the truck
 * claims it, the couple approves a record that carries a payment, and the server makes the fee exactly as the app's
 * Approve does (`mintBookingFeeForBooking` → `booking_fee_open_lock_charge`, door `claim_approved`). Then, with
 * `platform_settings.fee_unlocks_event_enforced` ON:
 *
 *   A · a FOR YOU event (the couple made it for themselves), priced, and the truck's account is MADE from the couple's
 *       link → `waived_import`: the gate is open, the RLS door `caller_shop_fee_open` is open, and the scanner counts
 *       a guest. (DECISION_LOG 1abf35b (2): the couple's own invite that created the shop books free.)
 *   A2 · the same truck, now an EXISTING shop, on a second For you event → billed (1abf35b (2): "an already-existing
 *       shop claiming the couple's invite pays the normal fee"), and an unverified shop pays the flat rate (99b6ab50).
 *       So a supplier who already had a Setnayan account before the couple shared the link is NOT free on the day.
 *   B · an event made for SOMEONE ELSE, the truck sponsored at ₱0 → a ₱0 settled charge: open, the same three ways.
 *   C · an event made for SOMEONE ELSE, priced → the fee is BILLED and the gate is shut until the truck pays it. This is
 *       the owner's ruling, not a slip: DECISION_LOG 2026-11-23 "Free booking fee only on 'For you' events" — "an event
 *       made for someone else always pays the fee", and it names the clients a supplier brings. The scanner itself
 *       (`supplier_scan_claim`) is not fee-gated in SQL; the day-of page that holds it is (`resolveEventFeeGate`).
 *       If the owner rules a couple-brought supplier free on every event, case C is the line to change, with the
 *       lock RPC's import arm.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

async function setAuthRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole(null);
}
async function asUser(uid: string): Promise<void> {
  await asOwner();
  await setAuthUid(db, uid);
  await setAuthRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
}
async function asServer(): Promise<void> {
  await asOwner();
  await setAuthRole('service_role');
}
async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
  await asOwner();
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
      [email, accountType],
    )
  ).rows[0]!.id;
}

const F = { host: '', truck: '', shop: '', cov: 0 };

type Walked = { eventId: string; rowId: string; guestToken: string; chargeStatus: string | null };

/** The couple adds the truck by hand on a new event, the truck claims the link, the couple approves a paid record,
 *  and the server makes the fee — the whole path, one event. */
async function walk(name: string, forWhom: 'self' | 'someone', totalPhp: number): Promise<Walked> {
  // The couple shares the link first; a truck with no account yet makes one from it (below).
  await asOwner();
  const eventId = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision, for_whom)
       VALUES ($1, 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-16', 'day', $2) RETURNING event_id AS e`,
      [name, forWhom],
    )
  ).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, F.host]);
  const guestToken = (
    await db.query<{ t: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1, 'Guest', 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t`,
      [eventId],
    )
  ).rows[0]!.t;

  // The couple, on their own session: the hand-added record, its price, and the shared link.
  await asUser(F.host);
  const card = await db.query<{ id: string }>(
    `INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number)
     VALUES ($1, 'Sample Donut Truck', 'Tita Lorna', '09170000000') RETURNING manual_vendor_id AS id`,
    [eventId],
  );
  const rowId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source, total_cost_php)
       VALUES ($1, 'catering', 'Sample Donut Truck', $2, 'considering', 'host_manual', $3) RETURNING vendor_id AS id`,
      [eventId, card.rows[0]!.id, totalPhp],
    )
  ).rows[0]!.id;
  const token = `donut-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, NULL, 'Sample Donut Truck', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [rowId, F.host, token],
  );

  // The truck opens the link. On the first walk it has no account yet and signs up from it — so its shop is made AFTER
  // the couple's link was sent, which is what makes it the couple's 'new' shop (`booking_fee_couple_invite_shop`).
  if (!F.truck) F.truck = await signUp('truck@fee-walk.test', 'vendor');
  // The truck claims the link (`applyClaimAutoLink`: ready the shop, spend the link, raise the ask).
  await asServer();
  const shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [F.truck, token])).rows[0]!.s;
  if (F.shop) assert.equal(shop, F.shop, 'one truck, one shop across its events');
  F.shop = shop;
  await db.query(
    `UPDATE public.vendor_invites
        SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending'`,
    [token, F.truck, shop],
  );
  const ask = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [rowId, shop, F.truck])).rows[0]!.a;

  // The couple records a payment and approves (the how-to's order: pay, then Approve).
  await asUser(F.host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 1, 'GCash')`, [
    eventId,
    rowId,
  ]);
  await asServer();
  const ans = (
    await db.query<{ r: { granted: boolean; booked: boolean; booking_vendor_id: string | null } }>(
      `SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`,
      [ask, F.host],
    )
  ).rows[0]!.r;
  assert.equal(ans.granted, true, `${name}: the approval did not grant`);
  assert.equal(ans.booked, true, `${name}: a paid hand-added record must arrive booked`);

  // The app's Approve makes the fee next — the same RPC, the same row (`answerClaimAccess` → `mintBookingFeeForBooking`).
  await db.query(`SELECT public.booking_fee_open_lock_charge($1)`, [ans.booking_vendor_id ?? rowId]);
  const charge = await db.query<{ status: string }>(
    `SELECT status FROM public.booking_fee_charges WHERE vendor_profile_id = $1 AND event_id = $2 ORDER BY created_at DESC LIMIT 1`,
    [shop, eventId],
  );
  await asOwner();
  return { eventId, rowId, guestToken, chargeStatus: charge.rows[0]?.status ?? null };
}

/** The gate, three ways: the rule (`vendor_event_fee_gate_stage_for_shop`), the RLS door the write policies call as
 *  the truck (`caller_shop_fee_open`), and a real scan on the truck's own session. */
async function gate(w: Walked): Promise<{ stage: string; door: boolean; scan: string }> {
  await asOwner();
  const stage = (
    await db.query<{ s: string }>(`SELECT public.vendor_event_fee_gate_stage_for_shop($1, $2, TRUE) AS s`, [w.eventId, F.shop])
  ).rows[0]!.s;
  await asUser(F.truck);
  const door = (await db.query<{ o: boolean }>(`SELECT public.caller_shop_fee_open($1, $2) AS o`, [w.eventId, F.shop])).rows[0]!.o;
  const scan = await db
    .query<{ a: { outcome: string } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [
      w.eventId,
      F.cov,
      w.guestToken,
    ])
    .then(
      (x) => x.rows[0]!.a.outcome,
      (e: Error) => `refused: ${e.message}`,
    );
  await asOwner();
  return { stage, door, scan };
}

const W: Record<'A' | 'A2' | 'B' | 'C', Walked> = {} as never;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  F.host = await signUp('host@fee-walk.test', 'customer');
  await asOwner();
  // The gate ON, as production would run it: the fee is being made (`booking_fee_minting_live`), then enforced — the
  // setting refuses enforcement without minting.
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE WHERE id = 1`);
  await db.query(`UPDATE public.platform_settings SET fee_unlocks_event_enforced = TRUE WHERE id = 1`);

  W.A = await walk('For You Wedding', 'self', 5000);
  W.A2 = await walk('Second For You Wedding', 'self', 5000);
  W.B = await walk('Sponsored Truck Event', 'someone', 0);
  W.C = await walk('Planned For Someone', 'someone', 5000);

  // The truck's service and its scanner, once per guest — on its own session, through RLS.
  await asOwner();
  F.cov = Number(
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'food_cart') RETURNING id`,
        [F.shop],
      )
    ).rows[0]!.id,
  );
  await asUser(F.truck);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [F.cov]);
  await asOwner();
});
after(async () => {
  await db?.close();
});

test('the gate is ON for this walk (otherwise every answer below is trivially open)', async () => {
  await asOwner();
  const on = (await db.query<{ v: boolean }>(`SELECT fee_unlocks_event_enforced AS v FROM public.platform_settings WHERE id = 1`)).rows[0]!.v;
  assert.equal(on, true);
});

test('A · For you, priced, the truck made its account from the couple’s link: waived (waived_import), never fee-locked', async () => {
  assert.equal(W.A.chargeStatus, 'waived_import', 'a supplier the couple brought, on their own event, pays nothing');
  const g = await gate(W.A);
  assert.equal(g.stage, 'unlocked');
  assert.equal(g.door, true, 'the RLS write door shut on a waived booking');
  assert.equal(g.scan, 'claimed', `the scanner did not count the guest: ${g.scan}`);
});

test('A2 · For you, priced, but the truck’s shop already existed: billed (1abf35b), the gate shuts until it pays (or disputes)', async () => {
  assert.equal(W.A2.chargeStatus, 'pending', 'an existing shop claiming the couple’s invite pays the normal fee (1abf35b (2))');
  const g = await gate(W.A2);
  assert.equal(g.stage, 'booked_fee_due');
  assert.equal(g.door, false);
});

/** The bill the walk left on an event (pending), and the shop's own dispute of it — the shipped "Dispute this fee". */
async function chargeOf(eventId: string): Promise<string> {
  await asOwner();
  return (
    await db.query<{ c: string }>(
      `SELECT charge_id AS c FROM public.booking_fee_charges WHERE vendor_profile_id = $1 AND event_id = $2 ORDER BY created_at DESC LIMIT 1`,
      [F.shop, eventId],
    )
  ).rows[0]!.c;
}

test('A2 · THE OWNER’S OWN WAY OUT, no build: the shop disputes the bill — its first dispute is accepted at once, the day opens', async () => {
  await asServer();
  const r = (
    await db.query<{ r: { result: string } }>(`SELECT public.booking_fee_open_dispute($1, $2, 'The couple brought us') AS r`, [
      await chargeOf(W.A2.eventId),
      F.truck,
    ])
  ).rows[0]!.r;
  await asOwner();
  assert.equal(r.result, 'auto_accepted', 'a shop’s first dispute waives the fee (booking_fee_open_dispute)');
  const g = await gate(W.A2);
  assert.equal(g.stage, 'unlocked');
  assert.equal(g.door, true);
});

test('B · for someone else, sponsored at ₱0: a ₱0 settled charge, never fee-locked', async () => {
  assert.equal(W.B.chargeStatus, 'paid', 'a ₱0 booking leaves a settled charge, nothing to collect');
  const g = await gate(W.B);
  assert.equal(g.stage, 'unlocked');
  assert.equal(g.door, true);
  assert.equal(g.scan, 'claimed', `the scanner did not count the guest: ${g.scan}`);
});

test('C · for someone else, priced: billed by the 23 Nov ruling — the gate shuts until the truck pays', async () => {
  assert.equal(W.C.chargeStatus, 'pending', 'an import on an event made for someone else pays the fee (owner 2026-11-23)');
  const g = await gate(W.C);
  assert.equal(g.stage, 'booked_fee_due');
  assert.equal(g.door, false, 'the RLS write door stayed open over an unpaid fee');
  // The scan RPC is not fee-gated in SQL: what shuts on the day is the page that holds the scanner (resolveEventFeeGate).
  assert.equal(g.scan, 'claimed');
  // A LATER dispute waits for an admin; the owner accepting it at /admin/disputes opens the day the same way.
  await asServer();
  const opened = (
    await db.query<{ r: { result: string; dispute_id: string } }>(`SELECT public.booking_fee_open_dispute($1, $2, 'The couple brought us') AS r`, [
      await chargeOf(W.C.eventId),
      F.truck,
    ])
  ).rows[0]!.r;
  assert.equal(opened.result, 'under_review', 'only a shop’s FIRST dispute is accepted at once');
  await asOwner();
  const admin = await signUp('owner@fee-walk.test', 'customer');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  await asServer();
  const decided = (
    await db.query<{ r: { result: string; fee_waived: boolean } }>(`SELECT public.booking_fee_decide_dispute($1, $2, TRUE, 'Sponsored by the couple') AS r`, [
      opened.dispute_id,
      admin,
    ])
  ).rows[0]!.r;
  assert.deepEqual([decided.result, decided.fee_waived], ['accepted', true]);
  const waived = await gate(W.C);
  assert.equal(waived.stage, 'unlocked', 'an accepted dispute did not open the day');
  assert.equal(waived.door, true);
  // (Paying it would open it the same way — the path every other shop takes.)
  await asOwner();
  await db.query(
    `UPDATE public.booking_fee_charges SET status = 'paid', paid_at = now() WHERE vendor_profile_id = $1 AND event_id = $2 AND status = 'pending'`,
    [F.shop, W.C.eventId],
  );
  const after = await gate(W.C);
  assert.equal(after.stage, 'unlocked');
  assert.equal(after.door, true);
});
