/**
 * A booked package stays as it was agreed — the count that locks it, run against the replayed schema and its real rules.
 *
 * The bookings admit no shop, so a count made with the shop's own session is zero with no error, and every package
 * looked unbooked: its lines and price could be replaced under a booking. `countActiveBookings` is called here for real,
 * the shop's session as `authenticated` under RLS and the server's own access without it.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-booked-package-stays-as-agreed.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AGREED_PACKAGE_ITEM_SELECT, AGREED_PACKAGE_SELECT, bookedPackage, buildAgreedPackage } from '@/lib/package-agreed-copy';
import { countActiveBookings } from '@/lib/package-draft-loader';
import type { VendorPackageWithItems } from '@/lib/vendor-packages';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const F = { owner: '', other: '', shop: '', otherShop: '', pkg: '', event: '', booking: '' };

async function as(uid: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [uid ? 'authenticated' : '']);
  if (uid) await db.exec('SET ROLE authenticated');
}

/** The part of the client these reads use, over the real database: `uid` is the signed-in person, null the server itself. */
function client(uid: string | null): SupabaseClient {
  const from = (table: string) => {
    let cols = '*';
    let one = false;
    let head = false;
    const where: string[] = [];
    const args: unknown[] = [];
    const run = async () => {
      await as(uid);
      try {
        const r = await db.query(`SELECT ${cols} FROM public.${table} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`, args as never[]);
        return { data: head ? null : one ? (r.rows[0] ?? null) : r.rows, count: r.rows.length, error: null };
      } catch (error) {
        return { data: null, count: null, error };
      } finally {
        await as(null);
      }
    };
    const q = {
      select: (c: string, o?: { head?: boolean }) => ((cols = c), (head = o?.head === true), q),
      eq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text = $${args.length}`), q),
      neq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text <> $${args.length}`), q),
      in: (c: string, v: unknown[]) => (args.push(v), where.push(`${c}::text = ANY($${args.length}::text[])`), q),
      maybeSingle: () => ((one = true), run()),
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => run().then(ok, no),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

const id = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, string>>(sql, args as never[])).rows[0]!)[0]!;
const count = (question?: 'agreed' | 'online' | 'ever', uid = F.owner, shop = F.shop) => countActiveBookings(client(uid), client(null), shop, F.pkg, question);
/** Sets the booking and its own line; the rules on how a booking moves are not what is tested here. */
async function booking(status: string, line: string, ask: string | null, hoursLeft = 48): Promise<void> {
  await as(null);
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`UPDATE public.event_vendor_packages SET status = $1 WHERE booking_id = $2`, [status, F.booking]);
  await db.query(
    `UPDATE public.event_vendors SET status = $1::public.vendor_status, lock_request_state = $2, lock_requested_at = now(), lock_agreed_at = now(), lock_declined_at = now(), lock_request_cancelled_at = now(), lock_request_expires_at = now() + make_interval(hours => $4) WHERE event_vendor_package_id = $3`,
    [line, ask, F.booking, hoursLeft],
  );
  await db.exec(`SET session_replication_role = origin`);
}

before(async () => {
  db = (await createReplayedDb()).db;
  await as(null);
  const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);
  F.owner = await user('owner@stays-agreed.test');
  F.other = await user('other@stays-agreed.test');
  F.shop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Shop One') RETURNING vendor_profile_id`, [F.owner]);
  F.otherShop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Shop Two') RETURNING vendor_profile_id`, [F.other]);
  F.pkg = await id(
    `INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1, 'Garden table', 8000000, 'catering') RETURNING package_id`,
    [F.shop],
  );
  await db.query(
    `INSERT INTO public.vendor_package_items (package_id, canonical_service, service_description, is_default_included, replacement_value_centavos) VALUES ($1, 'catering', 'Long table for eighty', true, 4000000)`,
    [F.pkg],
  );
  await db.exec(`SET session_replication_role = replica`);
  F.event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ('Lab event', 'birthday') RETURNING event_id`);
  F.booking = await id(`INSERT INTO public.event_vendor_packages (event_id, package_id, status) VALUES ($1, $2, 'locked') RETURNING booking_id`, [F.event, F.pkg]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role) VALUES ($1, 'Shop One', 'catering', 'contracted', $2, $3, 'anchor')`,
    [F.event, F.shop, F.booking],
  );
  await db.exec(`SET session_replication_role = origin`);
});

after(async () => {
  await db?.close();
});

test('the shop’s own session reads no booking — zero rows, and no error to notice it by', async () => {
  const { data, error } = (await client(F.owner).from('event_vendor_packages').select('booking_id')) as { data: unknown[]; error: unknown };
  assert.equal(error, null);
  assert.equal(data.length, 0);
});

test('a booked package counts its booking, so its lines and price stay as agreed', async () => {
  assert.equal(await count(), 1);
  assert.equal(await count('ever'), 1);
});

test('another shop learns nothing, not even a number', async () => {
  assert.equal(await count('agreed', F.other, F.otherShop), null);
  assert.equal(await count('ever', F.other, F.otherShop), null);
});

test('an ask holds the package until it is answered; a no lets it go', async () => {
  await booking('considering', 'considering', 'pending');
  assert.equal(await count(), 1, 'the package can change under an ask');
  await booking('considering', 'considering', 'pending', -1);
  assert.equal(await count(), 0, 'an ask past its deadline still holds the package');
  for (const ask of ['declined', 'cancelled', 'expired']) {
    await booking('considering', 'considering', ask);
    assert.equal(await count(), 0, `an ask that was ${ask} holds the package for good`);
  }
  assert.equal(await count('ever'), 1, 'a delete would take the record of the ask');
});

test('a finished booking without its own copy keeps the package online: offline, the couple cannot read it', async () => {
  await booking('locked', 'complete', 'agreed');
  assert.equal(await count(), 1);
  assert.equal(await count('online'), 1);
  await as(null);
  await db.query(`UPDATE public.vendor_packages SET is_active = false WHERE package_id = $1`, [F.pkg]);
  await as(F.other);
  const seen = await db.query(`SELECT 1 FROM public.vendor_packages WHERE package_id = $1`, [F.pkg]);
  await as(null);
  assert.equal(seen.rows.length, 0, 'an offline package became readable: going offline may then wait for open bookings only');
});

test('the couple’s own booking keeps the whole package, and still reads it when the shop is offline', async () => {
  // Read as the couple, with the columns the lock asks for.
  await as(null);
  await db.query(`UPDATE public.vendor_packages SET is_active = true WHERE package_id = $1`, [F.pkg]);
  const couple = client(F.other);
  const row = (await couple.from('vendor_packages').select(AGREED_PACKAGE_SELECT).eq('package_id', F.pkg).maybeSingle()) as unknown as { data: object; error: unknown };
  assert.equal(row.error, null);
  const items = (await couple.from('vendor_package_items').select(AGREED_PACKAGE_ITEM_SELECT).eq('package_id', F.pkg)) as unknown as { data: object[]; error: unknown };
  assert.equal(items.error, null);
  assert.equal(items.data.length, 1);
  const copy = buildAgreedPackage({ ...row.data, items: items.data } as unknown as VendorPackageWithItems);
  assert.ok(copy, 'the real row does not make a copy: every package booking would be refused');
  await as(null);
  await db.query(`UPDATE public.event_vendor_packages SET customizations_json = $1::jsonb WHERE booking_id = $2`, [JSON.stringify({ agreed_package: copy }), F.booking]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [F.event, F.other]);
  await db.query(`UPDATE public.vendor_packages SET is_active = false, package_name = 'Renamed' WHERE package_id = $1`, [F.pkg]);

  const mine = (await couple.from('event_vendor_packages').select('package_id, customizations_json').eq('booking_id', F.booking).maybeSingle()) as unknown as { data: { package_id: string; customizations_json: unknown } };
  const booked = bookedPackage(mine.data, { row: null, items: null });
  assert.equal(booked?.package_name, 'Garden table');
  assert.deepEqual(booked?.items.map((i) => i.service_description), ['Long table for eighty']);

  assert.equal(await count('online'), 0, 'a finished booking with its copy still keeps the package online');
  assert.equal(await count(), 1, 'a finished booking with its copy lets the package change');
  await booking('locked', 'contracted', 'agreed');
  assert.equal(await count('online'), 1, 'an open booking lets the package go offline');
});

test('a released or cancelled booking holds nothing', async () => {
  await booking('released', 'considering', 'agreed');
  assert.equal(await count(), 0);
  await booking('locked', 'considering', 'cancelled');
  assert.equal(await count(), 0);
});
