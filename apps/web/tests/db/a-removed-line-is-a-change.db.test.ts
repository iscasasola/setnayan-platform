/**
 * A line taken out of a booked package is a change beside the agreed total — run against the replayed schema.
 *
 * Owner, 2026-09-09: "Both, shown separately." Owner, 2026-11-08: once a payment is confirmed, the paid quotation is
 * the minimum; "before any payment the quote moves freely." `takePackageLineOut` is called here for real, over the
 * real tables and functions. How the step holds together is a-package-is-written-in-one-step.db.test.ts.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-removed-line-is-a-change.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { agreedTotalNow, type ChangeLineRow } from '@/lib/agreed-total-and-its-changes';
import './supabase-over-pglite'; // installs the `server-only` shim the next import needs
import { takePackageLineOut } from '@/lib/package-removal-money';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let shop = '';
let n = 0;

async function as(uid: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [uid ? 'authenticated' : '']);
  if (uid) await db.exec('SET ROLE authenticated');
}

/** The part of the client the money step uses, over the real database: `uid` is the signed-in person, null the server. */
function client(uid: string | null): SupabaseClient {
  const run = async (sql: string, args: unknown[], pick: (rows: Record<string, unknown>[]) => unknown) => {
    await as(uid);
    try {
      return { data: pick((await db.query<Record<string, unknown>>(sql, args as never[])).rows), error: null };
    } catch (error) {
      return { data: null, error };
    } finally {
      await as(null);
    }
  };
  const from = (table: string) => {
    let verb = 'select';
    let cols = '*';
    let one = false;
    const args: unknown[] = [];
    const set: string[] = [];
    const where: string[] = [];
    const go = () => {
      const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const sql =
        verb === 'update' ? `UPDATE public.${table} SET ${set.join(', ')} ${w}` : verb === 'delete' ? `DELETE FROM public.${table} ${w}` : `SELECT ${cols} FROM public.${table} ${w}`;
      return run(sql, args, (rows) => (one ? (rows[0] ?? null) : rows));
    };
    const q = {
      select: (c: string) => ((cols = c), q),
      update: (v: Record<string, unknown>) => ((verb = 'update'), Object.entries(v).forEach(([k, x]) => (args.push(x), set.push(`${k} = $${args.length}`))), q),
      delete: () => ((verb = 'delete'), q),
      eq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text = $${args.length}`), q),
      is: (c: string) => (where.push(`${c} IS NULL`), q),
      not: (c: string) => (where.push(`${c} IS NOT NULL`), q),
      limit: () => q,
      maybeSingle: () => ((one = true), go()),
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => go().then(ok, no),
    };
    return q;
  };
  const rpc = (fn: string, a: Record<string, unknown>) =>
    run(`SELECT public.${fn}(${Object.keys(a).map((k, i) => `${k} => $${i + 1}`).join(', ')}) AS r`, Object.values(a), (rows) => rows[0]?.r ?? null);
  return { from, rpc } as unknown as SupabaseClient;
}

const id = async (sql: string, args: unknown[] = []) => String(Object.values((await db.query<Record<string, unknown>>(sql, args as never[])).rows[0]!)[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

type World = { couple: string; event: string; booking: string; anchor: string };

/** A package booked at ₱80,000, its money on the anchor row, as the lock writes it. */
async function booked(): Promise<World> {
  await as(null);
  const tag = `w${++n}`;
  const couple = await user(`${tag}@removed-line.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`, [tag]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  const pkg = await id(
    `INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1, 'Garden table', 8000000, 'catering') RETURNING package_id`,
    [shop],
  );
  const booking = await id(`INSERT INTO public.event_vendor_packages (event_id, package_id, status, locked_at, total_locked_centavos) VALUES ($1, $2, 'locked', now(), 8000000) RETURNING booking_id`, [event, pkg]);
  const anchor = await id(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, total_cost_php)
     VALUES ($1, 'Lab Table', 'catering', 'contracted', $2, $3, 'anchor', 80000) RETURNING vendor_id`,
    [event, shop, booking],
  );
  return { couple, event, booking, anchor };
}

/** The same removal the action sends, its figures worked out from the booking as it stands. */
async function money(w: World, from: number, to: number, itemName = 'Agreed dessert', item = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0')) {
  const { rows } = await db.query<{ at: string; c: { removed_item_ids?: string[] }; total: number }>(
    `SELECT updated_at::text AS at, customizations_json AS c, total_locked_centavos::int / 100 AS total FROM public.event_vendor_packages WHERE booking_id = $1`,
    [w.booking],
  );
  assert.equal(rows[0]!.total, from);
  return takePackageLineOut(client(null), {
    actorUserId: w.couple,
    eventId: w.event,
    bookingId: w.booking,
    itemId: item,
    itemName,
    readAt: rows[0]!.at,
    customizations: { ...rows[0]!.c, removed_item_ids: [...(rows[0]!.c.removed_item_ids ?? []), item] },
    remainingCentavos: 0,
    totalCentavos: to * 100,
    category: 'catering',
  });
}
/** What Budget, the supplier's page and the booking page read. */
async function read(w: World) {
  const head = Number(await id(`SELECT total_cost_php FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]));
  const { rows } = await db.query<ChangeLineRow & { label: string }>(
    `SELECT label, amount_php::text, is_change_delta FROM public.event_vendor_line_items WHERE vendor_id = $1 ORDER BY created_at, amount_php`,
    [w.anchor],
  );
  return { before: head, changes: rows.map((r) => Number(r.amount_php)), labels: rows.map((r) => r.label), now: agreedTotalNow(head, rows) };
}
const mint = async (w: World) => JSON.parse(await id(`SELECT public.booking_fee_open_lock_charge($1)::text`, [w.anchor])) as { charge_id: string };
const fees = async (w: World) =>
  (
    await db.query<{ kind: string; status: string; charged: number; credit: number; base: number }>(
      `SELECT kind, status, amount_charged_centavos::int / 100 AS charged, COALESCE(credit_centavos, 0)::int / 100 AS credit, proposal_amount_centavos::int / 100 AS base
         FROM public.booking_fee_charges WHERE event_vendor_id = $1 ORDER BY created_at, kind DESC`,
      [w.anchor],
    )
  ).rows;
async function pay(w: World, confirmed: boolean): Promise<void> {
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1, $2, 20000, now(), $3)`, [
    w.event,
    w.anchor,
    confirmed ? new Date().toISOString() : null,
  ]);
  await db.exec(`SET session_replication_role = origin`);
}

before(async () => {
  db = (await createReplayedDb()).db;
  await as(null);
  const owner = await user('shop@removed-line.test');
  shop = await id(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Lab Table', 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id`,
    [owner],
  );
  // The first five booking fees of a shop are free; the figures below are of the ones after.
  for (let i = 0; i < 5; i++) await mint(await booked());
});
after(async () => {
  await db?.close();
});

test('before a payment: ₱80,000 stays, −₱10,000 stands beside it, ₱70,000 is agreed now', async () => {
  const w = await booked();
  assert.equal((await money(w, 80_000, 70_000)).ok, true);
  assert.deepEqual(await read(w), { before: 80_000, changes: [-10_000], labels: ['Taken out: Agreed dessert'], now: 70_000 });
});

test('a second line comes off the total as it stands, and a change made elsewhere is kept', async () => {
  const w = await booked();
  assert.equal((await money(w, 80_000, 70_000)).ok, true);
  assert.equal((await money(w, 70_000, 55_000, 'Agreed photo corner')).ok, true);
  assert.deepEqual((await read(w)).changes, [-10_000, -15_000]);
  assert.equal((await read(w)).now, 55_000);
  await db.query(`SELECT public.record_agreed_price_change($1, $2, 60000)`, [w.event, w.anchor]);
  assert.equal((await money(w, 55_000, 50_000, 'Flowers')).ok, true);
  assert.equal((await read(w)).now, 55_000, 'the ₱5,000 the two sides added in the chat was lost');
});

test('two presses for the same line take its amount off once', async () => {
  const w = await booked();
  const item = '00000000-0000-4000-8000-0000000000ff';
  assert.deepEqual(await money(w, 80_000, 70_000, 'Agreed dessert', item), { ok: true, takenOffCentavos: 1_000_000, vendorProfileId: shop });
  // The second press answers that it is done, with nothing to tell the shop again.
  assert.deepEqual(await money(w, 70_000, 60_000, 'Agreed dessert', item), { ok: true, takenOffCentavos: null, vendorProfileId: null });
  assert.deepEqual(await read(w), { before: 80_000, changes: [-10_000], labels: ['Taken out: Agreed dessert'], now: 70_000 });
});

test('the unpaid payments follow the removal', async () => {
  const w = await booked();
  await mint(w);
  const plan = [
    { seq: 1, label: 'First payment', amount_php: 20_000, due_date: null, amount_kind: 'fixed', percent_bps: null },
    { seq: 2, label: 'Balance', amount_php: 60_000, due_date: null, amount_kind: 'fixed', percent_bps: null },
  ];
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1, $2, $3::jsonb)`, [w.event, w.anchor, JSON.stringify(plan)]);
  await db.exec(`SET session_replication_role = origin`);
  const asked = async () => Number(await id(`SELECT SUM((e->>'amount_php')::numeric) FROM public.event_vendor_payment_plan p, jsonb_array_elements(p.instances_json) e WHERE event_vendor_id = $1`, [w.anchor]));
  const answer = await money(w, 80_000, 70_000);
  assert.ok(answer.ok);
  assert.equal(await asked(), 70_000, 'the unpaid payments do not follow the removal');
});

test('an extra that was in the price takes nothing off and records no change, also after a payment', async () => {
  const w = await booked();
  await pay(w, true);
  assert.equal((await money(w, 80_000, 80_000, 'Welcome drink')).ok, true);
  assert.deepEqual((await read(w)).changes, []);
});

test('a payment that waits for the supplier’s yes is no floor yet', async () => {
  const w = await booked();
  await pay(w, false);
  assert.equal((await money(w, 80_000, 70_000)).ok, true);
});

test('after a confirmed payment the removal is refused with the floor, and nothing moves', async () => {
  const w = await booked();
  await mint(w);
  await pay(w, true);
  // A package booked without a quotation has no quote to read a floor from.
  const { data: quoted } = await client(w.couple).rpc('paid_quote_floor_centavos', { p_event_id: w.event, p_vendor_profile_id: shop });
  assert.equal(quoted, null);
  const answer = await money(w, 80_000, 70_000);
  assert.deepEqual(answer, { ok: false, error: "Can't go below ₱80,000, the price you agreed, because a payment is already confirmed. To swap this for something else, ask the supplier in your chat." });
  assert.equal((await read(w)).now, 80_000);
  assert.equal((await fees(w))[0]!.base, 80_000);
});

test('the database holds the floor by itself on this same row', async () => {
  const w = await booked();
  await pay(w, true);
  await assert.rejects(db.query(`SELECT public.record_agreed_price_change($1, $2, 70000)`, [w.event, w.anchor]), /CHANGE_BELOW_PAID_FLOOR/);
});

test('a booking with no agreed total on record is refused before anything is written, also when it has change lines', async () => {
  for (const first of [null, 0]) {
    const w = await booked();
    await db.query(`SELECT public.record_agreed_price_change($1, $2, 90000)`, [w.event, w.anchor]);
    await db.exec(`SET session_replication_role = replica`);
    await db.query(`UPDATE public.event_vendors SET total_cost_php = $1 WHERE vendor_id = $2`, [first, w.anchor]);
    await db.exec(`SET session_replication_role = origin`);
    const answer = await money(w, 80_000, 70_000);
    assert.ok(!answer.ok);
    assert.match(answer.error, /Ask support to check this booking/);
    const { rows } = await db.query<{ t: string | null }>(`SELECT total_cost_php::int::text AS t FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]);
    assert.equal(rows[0]!.t, first === null ? null : '0', 'the new total was written as the first price');
    assert.deepEqual((await read(w)).changes, [10_000]);
  }
});

test('every refusal is said in words, and an error says that nothing was changed', async () => {
  const answers = (data: unknown, error: unknown = null) =>
    takePackageLineOut({ rpc: async () => ({ data, error }) } as unknown as SupabaseClient, { actorUserId: '', eventId: '', bookingId: '', itemId: '', itemName: '', readAt: '', customizations: {}, remainingCentavos: 0, totalCentavos: 0, category: '' });
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const [status, words] of [
      ['moved', /changed at the same moment\. Reload/],
      ['not_booked', /not booked any more/],
      ['not_found', /could not be found/],
      ['no_agreed_total', /Ask support to check this booking/],
      ['something new', /nothing was changed\. Try again/],
    ] as const) {
      const said = await answers({ status });
      assert.ok(!said.ok, status);
      assert.match(said.error, words);
    }
    const below = await answers({ status: 'below_floor', floor_centavos: 7_000_000 });
    assert.ok(!below.ok);
    assert.match(below.error, /^Can't go below ₱70,000, the price you agreed, because a payment is already confirmed\. To swap this/);
    const failed = await answers(null, { message: 'connection lost' });
    assert.deepEqual(failed, { ok: false, error: 'We couldn’t remove this line, so nothing was changed. Try again.' });
  } finally {
    console.error = quiet;
  }
});

test('the booking fee follows: a pending one is billed on the new total, a paid one leaves a credit', async () => {
  const pending = await booked();
  await mint(pending);
  const was = await fees(pending);
  assert.equal((await money(pending, 80_000, 70_000)).ok, true);
  const now = await fees(pending);
  console.log('# pending fee', JSON.stringify(was), '→', JSON.stringify(now));
  assert.deepEqual([was[0]!.base, now[0]!.base, now.length], [80_000, 70_000, 1]);
  assert.deepEqual([was[0]!.charged, now[0]!.charged], [4_000, 3_500]);

  const paid = await booked();
  const { charge_id } = await mint(paid);
  await db.query(`UPDATE public.booking_fee_charges SET status = 'paid', paid_at = now() WHERE charge_id = $1`, [charge_id]);
  assert.equal((await money(paid, 80_000, 70_000)).ok, true);
  const settled = await fees(paid);
  console.log('# paid fee →', JSON.stringify(settled));
  assert.equal(settled[0]!.charged, 4_000, 'a paid fee was rewritten');
  assert.deepEqual([settled[1]!.kind, settled[1]!.credit], ['amendment_credit', 500]);
});

test('the main line sits on the supplier’s own row, with the agreed total: a removal never deletes that row', async () => {
  const w = await booked();
  // The database keeps this row itself while the package is booked.
  await as(w.couple);
  await assert.rejects(db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]), /booked as part of a package/);
  await as(null);
  assert.equal(Number(await id(`SELECT count(*) FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor])), 1);

  const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/vendors/packages/actions.ts'), 'utf8');
  const removal = src.slice(src.indexOf('export async function removeItemFromPackage'));
  assert.doesNotMatch(removal, /\.(delete|update|insert)\(/, 'the removal writes beside its one step again');
  assert.match(removal, /await takePackageLineOut\(admin, \{\s*actorUserId: user\.id,/);
  assert.match(removal, /if \(!taken\.ok\) return \{ error: taken\.error \};/);
});
