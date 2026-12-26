/**
 * An announcement for one guest is read by that guest and the hosts' side (migration 20271409498217, 27 Dec 2026).
 * (`coordinator_broadcasts` therefore asks about the guest list for those rows alone.)
 * An announcement to everybody reaches everybody on the event, as before. Real sessions on the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS, COORDINATOR_OFF_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const guest: Record<string, string> = {};
const shop: Record<string, string> = {};
let event = '';

const SEATS: Record<string, { role: string; permissions: object }> = {
  coordinator: { role: 'wedding_planner_external', permissions: { areas: COORDINATOR_AREAS } },
  switchedOff: { role: 'wedding_planner_external', permissions: { areas: { ...COORDINATOR_OFF_AREAS } } },
  helper: { role: 'viewer', permissions: { areas: { guest_list: 'view' } } },
  bookedSupplier: { role: 'wedding_planner_external', permissions: { areas: { seat_plan: 'view' } } },
  helperNoGuests: { role: 'family_helper', permissions: { areas: { schedule: 'edit', guest_list: null }, hosts_off: ['guest_list'] } },
};
const PEOPLE = ['host', 'thatGuest', 'otherGuest', 'sender', 'shopMember', 'stranger', 'admin', ...Object.keys(SEATS)];

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;

/** What this person's own session reads, by a direct request with no condition. */
async function reads(who: string): Promise<string[]> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return (await db.query<{ body: string }>(`SELECT body FROM public.coordinator_broadcasts ORDER BY body`)).rows.map((r) => r.body);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of PEOPLE)
    uid[who] = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@one-guest.test`]);
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [uid.admin]);
  event = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('One guest', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'vendor'), ($1, $4, 'vendor')`, [event, uid.host, uid.sender, uid.shopMember]);
  for (const [who, seat] of Object.entries(SEATS)) {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'coordinator')`, [event, uid[who]]);
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`, [event, uid[who], seat.role, JSON.stringify(seat.permissions)]);
  }
  for (const [who, name] of [['bookedSupplier', 'Their Shop'], ['sender', 'Another Shop']] as const) {
    shop[who] = await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], name],
    );
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop[who], uid[who]]);
    await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, $2, 'catering', 'contracted', $3)`, [event, name, shop[who]]);
  }
  for (const who of ['thatGuest', 'otherGuest']) {
    guest[who] = await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Sample', 'Guest', 'both', 'friends') RETURNING guest_id AS v`, [event]);
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [event, uid[who], guest[who]]);
  }
  await db.exec(`SET session_replication_role = replica`);
  await db.query(
    `INSERT INTO public.coordinator_broadcasts (event_id, sender_user_id, sender_role, body, target_guest_id)
     VALUES ($1, $2, 'couple', 'all', NULL), ($1, $3, 'supplier', 'one', $4)`,
    [event, uid.host, uid.sender, guest.thatGuest],
  );
  await db.exec(`SET session_replication_role = origin`);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});

test('it is read by that guest, the hosts’ side and whoever sent it', async () => {
  for (const who of ['host', 'thatGuest', 'sender', 'admin', 'coordinator', 'helper']) assert.deepEqual(await reads(who), ['all', 'one'], who);
});

test('nobody else reads it, and the announcement to everybody stays', async () => {
  for (const who of ['otherGuest', 'shopMember', 'bookedSupplier', 'switchedOff', 'helperNoGuests']) assert.deepEqual(await reads(who), ['all'], who);
  assert.deepEqual(await reads('stranger'), []);
});

test('the server still reads a guest’s own notice for the Event Hub', async () => {
  await db.exec('SAVEPOINT s; SET LOCAL ROLE service_role');
  assert.equal(await one<number>(`SELECT count(*)::int AS v FROM public.coordinator_broadcasts WHERE target_guest_id IS NOT NULL`), 1);
  await db.exec('ROLLBACK TO SAVEPOINT s');
});

test('a guest who is on the event twice reads the notice of the row their account is linked to, as they read that guest row', async () => {
  await db.exec('SAVEPOINT twice');
  const second = await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Sample', 'Guest', 'both', 'family') RETURNING guest_id AS v`, [event]);
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`INSERT INTO public.coordinator_broadcasts (event_id, sender_user_id, sender_role, body, target_guest_id) VALUES ($1, $2, 'supplier', 'second', $3)`, [event, uid.sender, second]);
  await db.exec(`SET session_replication_role = origin`);
  const ownRows = async () => {
    await setAuthUid(db, uid.thatGuest!);
    await db.exec('SAVEPOINT o; SET LOCAL ROLE authenticated');
    const r = (await db.query<{ guest_id: string }>(`SELECT guest_id FROM public.guests WHERE event_id = $1`, [event])).rows.map((x) => x.guest_id);
    await db.exec('ROLLBACK TO SAVEPOINT o');
    await setAuthUid(db, null);
    return r;
  };
  assert.deepEqual(await ownRows(), [guest.thatGuest]);
  assert.deepEqual(await reads('thatGuest'), ['all', 'one']);
  // An account is linked to one row of an event at a time; linked to the other, both the row and its notice follow.
  await db.query(`UPDATE public.event_members SET guest_id = $3 WHERE event_id = $1 AND user_id = $2`, [event, uid.thatGuest, second]);
  assert.deepEqual(await ownRows(), [second]);
  assert.deepEqual(await reads('thatGuest'), ['all', 'second']);
  await db.exec('ROLLBACK TO SAVEPOINT twice');
});

test('a booked supplier with a seat and no guest list reads their own shop’s scans; with the guest list, all of them', async () => {
  await db.exec('SAVEPOINT scans');
  for (const v of Object.values(shop)) {
    const coverage = await one<string>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'photo_booth') RETURNING id::text AS v`, [v]);
    await db.query(
      `INSERT INTO public.supplier_scan_claims (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, method) VALUES ($1, $2, $3, $4, 1, 'once', 'supplier_qr')`,
      [event, guest.thatGuest, coverage, v],
    );
  }
  const shops = async (who: string) => {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT o; SET LOCAL ROLE authenticated');
    const r = (await db.query<{ v: string }>(`SELECT vendor_profile_id AS v FROM public.supplier_scan_claims`)).rows.map((x) => x.v).sort();
    await db.exec('ROLLBACK TO SAVEPOINT o');
    await setAuthUid(db, null);
    return r;
  };
  const all = Object.values(shop).sort();
  for (const who of ['host', 'coordinator', 'helper', 'admin']) assert.deepEqual(await shops(who), all, who);
  assert.deepEqual(await shops('bookedSupplier'), [shop.bookedSupplier]);
  for (const who of ['switchedOff', 'helperNoGuests', 'sender', 'thatGuest', 'stranger']) assert.deepEqual(await shops(who), [], who);
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"guest_list":"view"}}' WHERE event_id = $1 AND user_id = $2`, [event, uid.bookedSupplier]);
  assert.deepEqual(await shops('bookedSupplier'), all);
  await db.exec('ROLLBACK TO SAVEPOINT scans');
});

test('an announcement sent by the couple or a coordinator still answers with its row', async () => {
  for (const who of ['host', 'coordinator']) {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT o; SET LOCAL ROLE authenticated');
    const { rows } = await db.query<{ body: string; sender_user_id: string }>(
      `INSERT INTO public.coordinator_broadcasts (event_id, body) VALUES ($1, 'Dinner is served') RETURNING body, sender_user_id`,
      [event],
    );
    assert.deepEqual(rows, [{ body: 'Dinner is served', sender_user_id: uid[who] }], who);
    await db.exec('ROLLBACK TO SAVEPOINT o');
    await setAuthUid(db, null);
  }
});
