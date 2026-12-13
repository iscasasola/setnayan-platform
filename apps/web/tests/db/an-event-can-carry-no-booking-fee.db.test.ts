/**
 * 🎉 AN EVENT CAN CARRY NO BOOKING FEE (owner 13 Dec 2026, through the controller: "All suppliers for Cale-Ice will
 * have no booking fee for that event."; migration 20271386054196).
 *
 * Walked in SQL with the gate ON (`booking_fee_minting_live` + `fee_unlocks_event_enforced`), on a waived event and a
 * plain one side by side:
 *   1 · the migration's seed: an event whose slug is `cale-ice` is waived, found by its slug; nothing else is.
 *   2 · a priced supplier the couple added and approved (an EXISTING shop, on an event made for someone else — the case
 *       the rulings bill) is charged nothing on the waived event (`waived_import`, ₱0) and the gate, the RLS door and
 *       the scanner are open; the same booking on the plain event is billed and shut. Nothing else changed.
 *   3 · a booked shop with NO charge at all is open on the waived event (the "no handshake" lock does not apply).
 *   4 · a charge already pending when the event is waived becomes ₱0 `waived_import` the moment the waiver's backfill
 *       runs, and its gate opens.
 *   5 · the waiver table is service role only: a host cannot read it or waive their own event.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

const F = { host: '', truck: '', shop: '', cov: 0, cale: '', plain: '' };
type Walked = { eventId: string; rowId: string; guestToken: string };

async function mkEvent(name: string, slug: string | null): Promise<string> {
  await asOwner();
  const id = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision, for_whom)
       VALUES ($1, 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-18', 'day', 'someone') RETURNING event_id AS e`,
      [name],
    )
  ).rows[0]!.e;
  if (slug) await db.query(`UPDATE public.events SET slug = $2 WHERE event_id = $1`, [id, slug]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, F.host]);
  return id;
}

/** The couple adds the truck by hand, the truck (an EXISTING shop) claims the link, the couple pays and approves. */
async function bookTheTruck(eventId: string, totalPhp: number, mint: boolean): Promise<Walked> {
  await asOwner();
  const guestToken = (
    await db.query<{ t: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1, 'Guest', 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t`,
      [eventId],
    )
  ).rows[0]!.t;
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
  const token = `waive-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, NULL, 'Sample Donut Truck', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [rowId, F.host, token],
  );
  await asServer();
  const shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [F.truck, token])).rows[0]!.s;
  F.shop = shop;
  await db.query(
    `UPDATE public.vendor_invites SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending'`,
    [token, F.truck, shop],
  );
  const ask = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [rowId, shop, F.truck])).rows[0]!.a;
  await asUser(F.host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 1, 'GCash')`, [eventId, rowId]);
  await asServer();
  const ans = (
    await db.query<{ r: { booked: boolean; booking_vendor_id: string | null } }>(
      `SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`,
      [ask, F.host],
    )
  ).rows[0]!.r;
  assert.equal(ans.booked, true);
  // The fee Approve makes (`mintBookingFeeForBooking` → `booking_fee_open_lock_charge`), unless the walk skips it.
  if (mint) await db.query(`SELECT public.booking_fee_open_lock_charge($1)`, [ans.booking_vendor_id ?? rowId]);
  await asOwner();
  return { eventId, rowId, guestToken };
}

async function chargeOf(eventId: string): Promise<{ status: string; charged: number } | null> {
  await asOwner();
  const r = await db.query<{ status: string; charged: string }>(
    `SELECT status, amount_charged_centavos::text AS charged FROM public.booking_fee_charges
      WHERE vendor_profile_id = $1 AND event_id = $2 ORDER BY created_at DESC LIMIT 1`,
    [F.shop, eventId],
  );
  return r.rows[0] ? { status: r.rows[0].status, charged: Number(r.rows[0].charged) } : null;
}

async function gate(w: Walked): Promise<{ stage: string; door: boolean; scan: string }> {
  await asOwner();
  const stage = (await db.query<{ s: string }>(`SELECT public.vendor_event_fee_gate_stage_for_shop($1, $2, TRUE) AS s`, [w.eventId, F.shop])).rows[0]!.s;
  await asUser(F.truck);
  const door = (await db.query<{ o: boolean }>(`SELECT public.caller_shop_fee_open($1, $2) AS o`, [w.eventId, F.shop])).rows[0]!.o;
  const scan = await db
    .query<{ a: { outcome: string } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [w.eventId, F.cov, w.guestToken])
    .then(
      (x) => x.rows[0]!.a.outcome,
      (e: Error) => `refused: ${e.message}`,
    );
  await asOwner();
  return { stage, door, scan };
}

const W: { caleMinted?: Walked; plainMinted?: Walked; caleNoCharge?: Walked } = {};

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  F.host = await signUp('host@waive-walk.test', 'customer');
  // An EXISTING shop (account made before any link): billed on a plain event by 1abf35b.
  F.truck = await signUp('truck@waive-walk.test', 'vendor');
  await asOwner();
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE WHERE id = 1`);
  await db.query(`UPDATE public.platform_settings SET fee_unlocks_event_enforced = TRUE WHERE id = 1`);

  // The replay ran the migration before these events existed, so the seed found nothing. Run the seed's own statement
  // again, now that a `cale-ice` event exists — the same SQL, the same slug lookup.
  F.cale = await mkEvent('Indalecio and Claire (sample)', 'cale-ice');
  F.plain = await mkEvent('Another Wedding', null);
  const mig = readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations/20271386054196_event_booking_fee_waiver.sql'),
    'utf8',
  );
  const seedAt = mig.indexOf('SELECT public.booking_fee_event_waive(e.event_id, NULL,');
  await db.query(mig.slice(seedAt, mig.indexOf(";", mig.indexOf("WHERE lower(e.slug) = 'cale-ice'", seedAt)) + 1));

  W.caleMinted = await bookTheTruck(F.cale, 5000, true);
  W.plainMinted = await bookTheTruck(F.plain, 5000, true);
  await asOwner();
  F.cov = Number(
    (await db.query<{ id: string }>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'food_cart') RETURNING id`, [F.shop])).rows[0]!.id,
  );
  await asUser(F.truck);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [F.cov]);
  await asOwner();
});
after(async () => {
  await db?.close();
});

test('1 · the seed waives the event whose slug is cale-ice, found by its slug, and nothing else', async () => {
  await asServer();
  const waived = (await db.query<{ e: string }>(`SELECT event_id AS e FROM public.booking_fee_event_waivers`)).rows.map((r) => r.e);
  await asOwner();
  assert.deepEqual(waived, [F.cale]);
});

test('2 · a priced, existing shop on an event made for someone else: ₱0 and open on the waived event; billed and shut on the plain one', async () => {
  const cale = await chargeOf(F.cale);
  assert.deepEqual(cale, { status: 'waived_import', charged: 0 }, 'the waived event charged the supplier');
  const g = await gate(W.caleMinted!);
  assert.equal(g.stage, 'unlocked');
  assert.equal(g.door, true, 'the RLS write door shut on a waived event');
  assert.equal(g.scan, 'claimed', `the scanner did not count the guest: ${g.scan}`);

  const plain = await chargeOf(F.plain);
  assert.equal(plain?.status, 'pending', 'the plain event stopped billing (the waiver leaked)');
  const p = await gate(W.plainMinted!);
  assert.equal(p.stage, 'booked_fee_due');
  assert.equal(p.door, false);
});

test('3 · a booked shop with no charge at all is open on the waived event', async () => {
  const second = await mkEvent('Second waived (sample)', null);
  await asServer();
  await db.query(`SELECT public.booking_fee_event_waive($1, NULL, 'walk')`, [second]);
  await asOwner();
  W.caleNoCharge = await bookTheTruck(second, 5000, false);
  assert.equal(await chargeOf(second), null, 'the walk made a charge it was told not to');
  assert.equal((await gate(W.caleNoCharge)).stage, 'unlocked', 'the "no handshake" lock shut a waived event');
});

test('4 · waiving an event that already has a pending charge (the admin switch) makes it ₱0 waived_import, and opens', async () => {
  assert.equal((await chargeOf(F.plain))?.status, 'pending');
  await asServer();
  const r = (await db.query<{ r: { result: string; charges_waived: number } }>(`SELECT public.booking_fee_event_waive($1, NULL, 'walk') AS r`, [F.plain])).rows[0]!.r;
  await asOwner();
  assert.deepEqual([r.result, r.charges_waived], ['waived', 1]);
  assert.deepEqual(await chargeOf(F.plain), { status: 'waived_import', charged: 0 });
  const g = await gate(W.plainMinted!);
  assert.equal(g.stage, 'unlocked');
  assert.equal(g.door, true);
  // Stopping the waiver charges NEW bookings again; the waived charge stays waived (never taken back).
  await asServer();
  const u = (await db.query<{ r: { result: string } }>(`SELECT public.booking_fee_event_unwaive($1) AS r`, [F.plain])).rows[0]!.r;
  await asOwner();
  assert.equal(u.result, 'unwaived');
  assert.deepEqual(await chargeOf(F.plain), { status: 'waived_import', charged: 0 });
  assert.equal((await gate(W.plainMinted!)).stage, 'unlocked');
});

test('5 · only an admin or a migration can waive: the event’s host and a supplier on it are both refused, every way', async () => {
  // Owner 13 Dec 2026: "it comes from ADMIN only, never from the user". Both try on an event that is NOT waived yet.
  const target = await mkEvent('Not waived (sample)', null);
  for (const [who, uid] of [
    ['the host', F.host],
    ['a supplier on it', F.truck],
  ] as const) {
    await asUser(uid);
    const tries = {
      read: await db.query(`SELECT 1 FROM public.booking_fee_event_waivers`).then(() => 'allowed', () => 'refused'),
      insert: await db.query(`INSERT INTO public.booking_fee_event_waivers (event_id) VALUES ($1)`, [target]).then(() => 'allowed', () => 'refused'),
      waive: await db.query(`SELECT public.booking_fee_event_waive($1, $2, 'mine')`, [target, uid]).then(() => 'allowed', () => 'refused'),
      unwaive: await db.query(`SELECT public.booking_fee_event_unwaive($1)`, [F.cale]).then(() => 'allowed', () => 'refused'),
      ask: await db.query(`SELECT public.booking_fee_event_is_waived($1)`, [target]).then(() => 'allowed', () => 'refused'),
    };
    await asOwner();
    assert.deepEqual(tries, { read: 'refused', insert: 'refused', waive: 'refused', unwaive: 'refused', ask: 'refused' }, `${who} reached the waiver`);
  }
  // And nothing changed: the target is still charged, Cale-Ice still waived.
  await asServer();
  const rows = (await db.query<{ e: string }>(`SELECT event_id AS e FROM public.booking_fee_event_waivers WHERE event_id IN ($1, $2)`, [target, F.cale])).rows.map((r) => r.e);
  await asOwner();
  assert.deepEqual(rows, [F.cale]);
});
