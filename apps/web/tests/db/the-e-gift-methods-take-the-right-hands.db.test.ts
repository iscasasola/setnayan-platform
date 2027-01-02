/**
 * WHO CHANGES THE WAYS TO GIVE (2 Jan 2027, migration 20271417500496; first 20271408397215).
 *
 * The e-gift methods are added, changed and removed by the hosts. Every other seat reads them and changes none: a
 * coordinator with Budget & payments open or not, a helper, a supplier's seat. Every case below is the direct write, as that person's own session. The words above the methods
 * (`events.pabuya_message`) are the hosts' alone.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';
let other = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** How many rows the write touched for this person; a refusal counts none. Undone after. */
async function rows(who: string, sql: string, role = 'authenticated'): Promise<number> {
  await setAuthUid(db, role === 'authenticated' ? uid[who]! : null);
  await db.exec(`SAVEPOINT t; SET LOCAL ROLE ${role}`);
  try {
    return (await db.query(sql, sql.includes('$2') ? [event, other] : [event])).rows.length;
  } catch (e) {
    assert.match(String((e as Error).message), /row-level security|permission denied/, `${who}: refused for another reason`);
    return 0;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const READ = `SELECT egift_method_id FROM public.event_egift_methods WHERE event_id = $1`;
const ADD = `INSERT INTO public.event_egift_methods (event_id, method_kind, label, handle) VALUES ($1, 'maya', 'Maya', '0917')`;
const ACCOUNT = `UPDATE public.event_egift_methods SET handle = '0999' WHERE event_id = $1`;
const REMOVE = `DELETE FROM public.event_egift_methods WHERE event_id = $1`;
const WORDS = `UPDATE public.events SET pabuya_message = 'Hello' WHERE event_id = $1`;
const back = ' RETURNING event_id';

/** who · the seat · its parts · the membership beside it · their shop on the event */
type Seat = readonly [who: string, role: string, permissions: unknown, member?: string, shop?: readonly [service: string, status: string]];
const PLANNER = 'wedding_planner_external';
/** Coordinators who work with Budget open: they read, as everybody does, and the gift records stay theirs to correct. */
const COORDINATORS: readonly Seat[] = [
  ['coordinator', PLANNER, { areas: COORDINATOR_AREAS }],
  ['coordinator, Budget on View', PLANNER, { areas: { ...COORDINATOR_AREAS, budget: 'view' } }],
  ['booked coordinator', PLANNER, { areas: COORDINATOR_AREAS }, 'coordinator', ['planner_coordinator', 'contracted']],
];
const SHUT: readonly Seat[] = [
  ['coordinator without Budget', PLANNER, { areas: { ...COORDINATOR_AREAS, budget: null } }],
  ['coordinator with nothing set', PLANNER, {}],
  ['coordinator set to limited', PLANNER, { access_level: 'limited', areas: COORDINATOR_AREAS }],
  ['coordinator switched off', PLANNER, { areas: { guest_list: null, seat_plan: null, schedule: null, vendors: null, invitations: 'view', budget: null } }],
  ['helper', 'viewer', { areas: { guest_list: 'edit' } }],
  ['helper with Budget', 'viewer', { areas: { budget: 'view' } }],
  ['family helper without Budget', 'family_helper', { areas: { guest_list: 'edit' } }],
  ['family helper with Budget', 'family_helper', { areas: { budget: 'view' } }],
  ['supplier booked', PLANNER, { areas: { ...COORDINATOR_AREAS } }, 'coordinator', ['photography', 'contracted']],
  ['supplier not booked', PLANNER, { areas: { ...COORDINATOR_AREAS } }, 'coordinator', ['photography', 'considering']],
  ['supplier with a supplier membership', PLANNER, { areas: { ...COORDINATOR_AREAS, budget: null } }, 'vendor', ['catering', 'contracted']],
];

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  const user = async (who: string) => {
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.replace(/[^a-z]+/gi, '-')}@egift.test`]))!;
  };
  const make = (name: string) =>
    one<string>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
       VALUES ($1, 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
      [name],
    );
  event = (await make('Ways to give'))!;
  other = (await make('Their own'))!;
  const member = (e: string, who: string, type: string) =>
    db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3::public.member_type)`, [e, uid[who], type]);
  for (const who of ['host', 'guest', 'stranger', 'admin']) await user(who);
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [uid.admin]);
  await member(event, 'host', 'couple');
  await member(event, 'guest', 'guest');
  for (const [who, role, permissions, type = 'coordinator', shop] of [...COORDINATORS, ...SHUT]) {
    await user(who);
    await member(event, who, type);
    if (shop) {
      const id = await one<string>(
        `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY[$3]::text[]) RETURNING vendor_profile_id AS v`,
        [uid[who], who, shop[0]],
      );
      await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, $2, $3, $4, $5)`, [event, who, shop[0] === 'photography' ? 'photographer' : shop[0], shop[1], id]);
    }
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now(), permissions_json = EXCLUDED.permissions_json, removed_at = NULL`,
      [event, uid[who], role, JSON.stringify(permissions)],
    );
  }
  await member(other, 'coordinator without Budget', 'couple');
  await db.query(`INSERT INTO public.event_egift_methods (event_id, method_kind, label, handle) VALUES ($1, 'gcash', 'GCash', '0918'), ($2, 'gcash', 'GCash', '0920')`, [event, other]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

/** Who read none before either: a supplier's seat reads no gifts (20271403505218). */
const READS_NONE = new Set(['coordinator switched off', 'supplier booked']);
const WRITES = [['add', ADD + back], ['account number', ACCOUNT + back], ['remove', REMOVE + back]] as const;

test('the hosts add, change and remove a way to give, and so does an admin', async () => {
  for (const who of ['host', 'admin']) for (const [name, sql] of WRITES) assert.equal(await rows(who, sql), 1, `${who} · ${name}`);
});

test('every other seat changes none', async () => {
  const through: string[] = [];
  for (const who of [...COORDINATORS, ...SHUT].map((s) => s[0]).concat('guest', 'stranger'))
    for (const [name, sql] of WRITES) if ((await rows(who, sql)) !== 0) through.push(`${who} · ${name}`);
  for (const [name, sql] of WRITES) if ((await rows('nobody', sql, 'anon')) !== 0) through.push(`signed out · ${name}`);
  assert.deepEqual(through, []);
});

test('a row is not carried across, and a write without RETURNING moves nothing', async () => {
  const who = 'coordinator without Budget';
  assert.equal(await rows(who, `UPDATE public.event_egift_methods SET event_id = $1 WHERE event_id = $2 RETURNING event_id`), 0, 'a method of their own event, moved onto this one');
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  await db.query(ACCOUNT, [event]);
  await db.query(REMOVE, [event]);
  await db.exec('RESET ROLE');
  await setAuthUid(db, null);
  assert.equal(await one(`SELECT handle AS v FROM public.event_egift_methods WHERE event_id = $1`, [event]), '0918');
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('reading them is as before, and a person’s own event stays theirs to change', async () => {
  for (const who of ['host', 'admin', ...COORDINATORS.map((s) => s[0]), 'coordinator without Budget', 'coordinator switched off', 'helper', 'helper with Budget', 'supplier booked']) assert.equal(await rows(who, READ), READS_NONE.has(who) ? 0 : 1, who);
  assert.equal(await rows('coordinator without Budget', `UPDATE public.event_egift_methods SET handle = '0999' WHERE event_id = $2 AND $1::uuid IS NOT NULL RETURNING event_id`), 1);
});

test('a coordinator who hosts their own event changes the ways to give there, and only there', async () => {
  const who = 'coordinator';
  await db.exec('SAVEPOINT own');
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [other, uid[who]]);
  assert.equal(await rows(who, `UPDATE public.event_egift_methods SET handle = '0999' WHERE event_id = $2 AND $1::uuid IS NOT NULL RETURNING event_id`), 1);
  assert.equal(await rows(who, ACCOUNT + back), 0);
  await db.exec('ROLLBACK TO SAVEPOINT own');
});

test('a host who also holds a coordinator’s seat on the same event is still a host', async () => {
  const who = 'coordinator';
  await db.exec('SAVEPOINT own');
  await db.query(`UPDATE public.event_members SET member_type = 'couple' WHERE event_id = $1 AND user_id = $2`, [event, uid[who]]);
  for (const [name, sql] of WRITES) assert.equal(await rows(who, sql), 1, name);
  await db.exec('ROLLBACK TO SAVEPOINT own');
});

test('a coordinator with Budget still corrects a gift record', async () => {
  await db.exec('SAVEPOINT gift');
  await db.query(`INSERT INTO public.event_gift_records (event_id, method_kind, amount_php, giver_name) VALUES ($1, 'gcash', 100, 'Ana')`, [event]);
  const fix = `UPDATE public.event_gift_records SET amount_php = 7 WHERE event_id = $1 RETURNING event_id`;
  for (const who of ['host', 'admin', ...COORDINATORS.map((s) => s[0])]) assert.equal(await rows(who, fix), 1, who);
  for (const who of SHUT.map((s) => s[0])) assert.equal(await rows(who, fix), 0, who);
  await db.exec('ROLLBACK TO SAVEPOINT gift');
});

test('the words above the methods are the hosts’ alone', async () => {
  assert.equal(await rows('host', WORDS + back), 1);
  for (const who of [...COORDINATORS, ...SHUT].map((s) => s[0])) assert.equal(await rows(who, WORDS + back), 0, who);
});
