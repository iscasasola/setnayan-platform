/**
 * A REPORT NAMES ITS BOOKING — migration 20271417500462.
 *
 * A booking without an order or a payout can be reported; one report stands open per booking; the event comes from the
 * booking; a deleted booking or event leaves the report; and nobody reads or writes more than before.
 *
 * Run: pnpm --filter @setnayan/web exec tsx --test tests/db/a-report-names-its-booking.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function setClaimRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await setClaimRole(null).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await setClaimRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
async function attempt(uid: string, fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await as(uid, fn);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;

let seq = 0;
const uniq = () => `rb-${++seq}`;
async function newUser(): Promise<string> {
  return (
    await one<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [`${uniq()}@test.local`],
    )
  ).id;
}
async function newShop(owner: string, contactEmail: string | null = null): Promise<string> {
  return (
    await one<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, contact_email, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['florist']::text[], 'verified', NOW(), $3, 'verified') RETURNING vendor_profile_id AS v`,
      [owner, `Shop ${uniq()}`, contactEmail],
    )
  ).v;
}
async function newEvent(couple: string, eventDate = '2020-01-15'): Promise<string> {
  const e = (
    await one<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('A party', 'birthday', $1::date) RETURNING event_id AS e`,
      [eventDate],
    )
  ).e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [e, couple]);
  return e;
}

const FILE = '../../supabase/migrations/20271417500462_a_report_names_its_booking.sql';

async function world() {
  const supplier = await newUser();
  const couple = await newUser();
  const shop = await newShop(supplier);
  const eventId = await newEvent(couple);
  const booking = await newBooking(eventId, shop);
  return { supplier, couple, shop, eventId, booking };
}
async function newBooking(eventId: string, shop: string | null): Promise<string> {
  return (
    await one<{ v: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, linked_vendor_profile_id, marketplace_vendor_id)
       VALUES ($1, 'florist', 'Bloom', 'contracted', $2, $2) RETURNING vendor_id AS v`,
      [eventId, shop],
    )
  ).v;
}
async function newOrder(w: { couple: string; eventId: string; shop: string }): Promise<string> {
  return (
    await one<{ o: string }>(
      `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, vendor_profile_id)
       VALUES ($1, $2, 'Flowers', 1000, $3, $4) RETURNING order_id AS o`,
      [w.couple, w.eventId, `REF${uniq().replace('-', '')}`, w.shop],
    )
  ).o;
}
type Row = { dispute_id: string; event_id: string | null; event_vendor_id: string | null; order_id: string | null; status: string; description: string };
/** As the app writes it: the service role. */
async function report(shop: string, booking: string | null, more: { event?: string; order?: string; by?: string } = {}): Promise<Row> {
  await setClaimRole('service_role');
  try {
    return await one<Row>(
      `INSERT INTO public.vendor_disputes (vendor_profile_id, event_vendor_id, event_id, order_id, opened_by_user_id, category, description)
       VALUES ($1, $2, $3, $4, $5, 'quality_issue', 'The album is missing.') RETURNING *`,
      [shop, booking, more.event ?? null, more.order ?? null, more.by ?? null],
    );
  } finally {
    await setClaimRole(null);
  }
}
const row = (id: string) => one<Row>(`SELECT * FROM public.vendor_disputes WHERE dispute_id = $1`, [id]);

test('a booking without an order or a payout can be reported, and the report carries its event', async () => {
  const w = await world();
  const r = await report(w.shop, w.booking, { by: w.couple });
  assert.deepEqual([r.event_vendor_id, r.event_id, r.order_id, r.status], [w.booking, w.eventId, null, 'open']);
});

test('the event comes from the booking, whatever the caller says; without a booking there is none', async () => {
  const w = await world();
  const other = await newEvent(await newUser());
  assert.equal((await report(w.shop, w.booking, { event: other })).event_id, w.eventId);
  const order = await newOrder(w);
  assert.equal((await report(w.shop, null, { event: other, order })).event_id, null);
});

test('a booking of another shop, and a report about nothing, are refused', async () => {
  const w = await world();
  const stranger = await newShop(await newUser());
  await assert.rejects(report(stranger, w.booking), /a booking of this supplier/);
  await assert.rejects(report(w.shop, null), /an order, a payout or a booking/);
  await assert.rejects(report(w.shop, await newBooking(w.eventId, null)), /a booking of this supplier/);
});

test('one open report per booking; a second event with the same shop has its own; after a decision a new one may open', async () => {
  const w = await world();
  const first = await report(w.shop, w.booking, { by: w.couple });
  await assert.rejects(report(w.shop, w.booking, { by: w.couple }), /vendor_disputes_one_open_per_booking/);
  const second = await newBooking(await newEvent(w.couple), w.shop);
  await report(w.shop, second, { by: w.couple });
  await setClaimRole('service_role');
  await db.query(`UPDATE public.vendor_disputes SET status = 'withdrawn', resolved_at = now() WHERE dispute_id = $1`, [first.dispute_id]);
  await setClaimRole(null);
  await report(w.shop, w.booking, { by: w.couple });
});

test('older reports, named by their order alone, stay as they were', async () => {
  const w = await world();
  const order = await newOrder(w);
  const a = await report(w.shop, null, { order });
  const b = await report(w.shop, null, { order });
  assert.deepEqual([a.event_vendor_id, a.event_id, b.event_vendor_id], [null, null, null]);
});

test('a deleted booking or event leaves the report and its words', async () => {
  // By the host, in their own session, and by the server.
  for (const how of ['host', 'server'] as const) {
    const w = await world();
    const r = await report(w.shop, w.booking, { by: w.couple });
    await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [w.booking]);
    const del = () => db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [w.booking]);
    const res = how === 'host' ? await as(w.couple, del) : await del();
    assert.equal(res.affectedRows, 1, `${how}: the booking was not deleted, so this proves nothing`);
    const after = await row(r.dispute_id);
    assert.deepEqual([after.event_vendor_id, after.event_id, after.status, after.description], [null, w.eventId, 'open', 'The album is missing.'], how);
  }
  const w = await world();
  const r = await report(w.shop, w.booking, { by: w.couple });
  await db.query(`DELETE FROM public.events WHERE event_id = $1`, [w.eventId]);
  const after = await row(r.dispute_id);
  // A booked supplier's booking outlives its event, without one; the report stays on it.
  assert.equal((await one<{ event_id: string | null }>(`SELECT event_id FROM public.event_vendors WHERE vendor_id = $1`, [w.booking])).event_id, null);
  assert.deepEqual([after.event_vendor_id, after.event_id, after.description], [w.booking, null, 'The album is missing.']);
});

test('a person who files by hand names no booking, so nobody takes the one open place of another', async () => {
  const w = await world();
  const order = await newOrder(w);
  await as(w.couple, () =>
    db.query(
      `INSERT INTO public.vendor_disputes (vendor_profile_id, order_id, event_id, event_vendor_id, opened_by_user_id, category, description)
       VALUES ($1, $2, $3, $4, $5, 'other', 'By hand')`,
      [w.shop, order, w.eventId, w.booking, w.couple],
    ),
  );
  const byHand = await one<Row>(`SELECT * FROM public.vendor_disputes WHERE order_id = $1`, [order]);
  assert.deepEqual([byHand.event_id, byHand.event_vendor_id], [null, null]);
  await report(w.shop, w.booking, { by: w.couple });
  const err = await attempt(w.couple, () =>
    db.query(
      `INSERT INTO public.vendor_disputes (vendor_profile_id, event_vendor_id, opened_by_user_id, category, description) VALUES ($1, $2, $3, 'other', 'x')`,
      [w.shop, w.booking, w.couple],
    ),
  );
  assert.match(String(err), /your own orders with this supplier/);
});

test('the shop answers a report, and can’t move it to another booking or loosen it', async () => {
  const w = await world();
  const r = await report(w.shop, w.booking, { by: w.couple });
  const other = await newBooking(await newEvent(w.couple), w.shop);
  const res = await as(w.supplier, () =>
    db.query(`UPDATE public.vendor_disputes SET vendor_contest = 'It was sent.', event_vendor_id = $2, event_id = NULL WHERE dispute_id = $1`, [r.dispute_id, other]),
  );
  assert.equal(res.affectedRows, 1);
  await as(w.supplier, () => db.query(`UPDATE public.vendor_disputes SET event_vendor_id = NULL WHERE dispute_id = $1`, [r.dispute_id]));
  const after = await one<Row & { vendor_contest: string }>(`SELECT * FROM public.vendor_disputes WHERE dispute_id = $1`, [r.dispute_id]);
  assert.deepEqual([after.vendor_contest, after.event_vendor_id, after.event_id], ['It was sent.', w.booking, w.eventId]);
});

test('who reads a report is who read one before: who filed it and the shop, not another host, supplier or shop', async () => {
  const w = await world();
  const cohost = await newUser();
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [w.eventId, cohost]);
  const elsewhere = await newUser();
  await newBooking(w.eventId, await newShop(elsewhere));
  await report(w.shop, w.booking, { by: w.couple });
  const seen = async (uid: string) => (await as(uid, () => db.query(`SELECT 1 FROM public.vendor_disputes WHERE event_vendor_id = $1`, [w.booking]))).rows.length;
  assert.deepEqual([await seen(w.couple), await seen(w.supplier), await seen(cohost), await seen(elsewhere), await seen(await newUser())], [1, 1, 0, 0, 0]);
});

test('a settled report can’t be opened again beside a newer open one of the same booking', async () => {
  const w = await world();
  const old = await report(w.shop, w.booking, { by: w.couple });
  const set = async (status: string) => {
    await setClaimRole('service_role');
    try {
      await db.query(`UPDATE public.vendor_disputes SET status = $2 WHERE dispute_id = $1`, [old.dispute_id, status]);
    } finally {
      await setClaimRole(null);
    }
  };
  await set('withdrawn');
  const newer = await report(w.shop, w.booking, { by: w.couple });
  await assert.rejects(set('open'), /vendor_disputes_one_open_per_booking/);
  assert.deepEqual([(await row(old.dispute_id)).status, (await row(newer.dispute_id)).status], ['withdrawn', 'open']);
});

test('an order a report names can be deleted by the server, and the report stays; a host can’t delete an order', async () => {
  const w = await world();
  const order = await newOrder(w);
  const r = await report(w.shop, null, { order, by: w.couple });
  const byHost = await attempt(w.couple, () => db.query(`DELETE FROM public.orders WHERE order_id = $1`, [order]));
  assert.match(String(byHost), /permission denied for table orders/);
  assert.equal((await row(r.dispute_id)).order_id, order);
  // As the app's server deletes: before this migration the CHECK refused it, because the report would have named nothing.
  await setClaimRole('service_role');
  await db.query(`DELETE FROM public.orders WHERE order_id = $1`, [order]);
  await setClaimRole(null);
  const after = await row(r.dispute_id);
  assert.deepEqual([after.order_id, after.status, after.description], [null, 'open', 'The album is missing.']);
});

test('run twice, it is the same', async () => {
  const w = await world();
  const r = await report(w.shop, w.booking, { by: w.couple });
  await db.exec(readFileSync(FILE, 'utf8'));
  assert.equal((await row(r.dispute_id)).event_vendor_id, w.booking);
  await assert.rejects(report(w.shop, w.booking), /vendor_disputes_one_open_per_booking/);
});
