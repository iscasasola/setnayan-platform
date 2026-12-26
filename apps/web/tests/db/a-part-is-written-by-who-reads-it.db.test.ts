/**
 * A PART IS WRITTEN BY WHO READS IT (26 Dec 2026, migration 20271408419736): gift records, wishes, the Suppliers tables
 * and paperwork. Every write is the direct one, as that person's own session. An update is tried with a condition and
 * without one, and the rows are counted as the owner of the database.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Do it as this person, then ask the owner of the database `count`. Undone after; a refusal is no change. */
async function after_(who: string, write: string, count: string): Promise<number> {
  await db.exec('SAVEPOINT t');
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT w; SET LOCAL ROLE authenticated');
  try {
    await db.query(write);
    await db.exec('RESET ROLE');
  } catch (e) {
    assert.match(String((e as Error).message), /row-level security|permission denied/, `${who}: refused for another reason — ${write}`);
    await db.exec('ROLLBACK TO SAVEPOINT w');
  }
  await setAuthUid(db, null);
  const n = Number(await one(count));
  await db.exec('ROLLBACK TO SAVEPOINT t');
  return n;
}

type Table = { t: string; set: string; is: string; add?: (who: string) => string; remove?: true };
const WISHES: Table = { t: 'event_wish_items', set: `name = 'Changed'`, is: `name = 'Changed'`, add: () => `(event_id, name) VALUES ('${event}', 'New')`, remove: true };
const GIFTS: readonly Table[] = [
  { t: 'event_gift_records', set: 'amount_php = 7', is: 'amount_php = 7' },
  { t: 'event_gift_records', set: `giver_name = 'Changed'`, is: `giver_name = 'Changed'` },
  { t: 'event_gift_records', set: `message = 'Changed'`, is: `message = 'Changed'` },
  { t: 'event_gift_records', set: 'removed_at = now()', is: 'removed_at IS NOT NULL' },
];
const SUPPLIERS: readonly Table[] = [
  { t: 'event_manual_vendors', set: `contact_number = '0999'`, is: `contact_number = '0999'`, add: () => `(event_id, business_name, contact_person, contact_number) VALUES ('${event}', 'New', 'Ana', '0917')`, remove: true },
  { t: 'event_category_decisions', set: `decision = 'excluded'`, is: `decision = 'excluded'`, add: () => `(event_id, decision, tile) VALUES ('${event}', 'deferred', 'new')`, remove: true },
  { t: 'event_appointments', set: `status = 'cancelled'`, is: `status = 'cancelled'`, add: () => `(event_id, vendor_profile_id, kind, type, status, initiated_by) VALUES ('${event}', '${id.shop}', 'video', 'consultation', 'proposed', 'couple')` },
  { t: 'proposal_amendments', set: `status = 'declined'`, is: `status = 'declined'`, add: (who) => `(event_id, vendor_profile_id, raised_by, proposed_by_user_id) VALUES ('${event}', '${id.shop}', 'couple', '${uid[who]}')` },
  { t: 'proposal_amendment_items', set: 'delivered_at = now()', is: 'delivered_at IS NOT NULL', add: () => `(amendment_id, event_id, vendor_profile_id, item_kind, label) VALUES ('${id.amendment}', '${event}', '${id.shop}', 'request', 'New')` },
];

/** What this person's own session leaves changed: add · change · change without a condition · remove · remove without one. */
async function does(who: string, x: Table): Promise<string[]> {
  const out: string[] = [];
  const all = `SELECT count(*) AS v FROM public.${x.t} WHERE event_id = '${event}'`;
  const had = Number(await one(all));
  assert.ok(had > 0, `${x.t}: no row to try`);
  assert.equal(Number(await one(`${all} AND ${x.is}`)), 0, `${x.t}: already changed`);
  if (x.add && (await after_(who, `INSERT INTO public.${x.t} ${x.add(who)}`, all)) > had) out.push('add');
  if ((await after_(who, `UPDATE public.${x.t} SET ${x.set} WHERE event_id = '${event}'`, `${all} AND ${x.is}`)) > 0) out.push('change');
  if ((await after_(who, `UPDATE public.${x.t} SET ${x.set}`, `${all} AND ${x.is}`)) > 0) out.push('change all');
  if (x.remove && (await after_(who, `DELETE FROM public.${x.t} WHERE event_id = '${event}'`, all)) < had) out.push('remove');
  if (x.remove && (await after_(who, `DELETE FROM public.${x.t}`, all)) < had) out.push('remove all');
  return out;
}
const everything = (x: Table) => [...(x.add ? ['add'] : []), 'change', 'change all', ...(x.remove ? ['remove', 'remove all'] : [])];

const PLANNER = 'wedding_planner_external';
const seat = (patch: Record<string, unknown>, off: string[] = []) => ({ areas: { ...COORDINATOR_AREAS, ...patch }, hosts_off: off });
const SEATS: ReadonlyArray<readonly [string, string, unknown]> = [
  ['coordinator', PLANNER, seat({})],
  ['coordinator without Budget', PLANNER, seat({ budget: null })],
  ['new coordinator', PLANNER, { edit_all: true }],
  ['limited coordinator', PLANNER, { access_level: 'limited', areas: { guest_list: 'view' } }],
  ['family helper', 'family_helper', seat({})],
  ['family helper, Suppliers Off', 'family_helper', seat({ vendors: null }, ['vendors'])],
  ['family helper, Budget Off', 'family_helper', seat({ budget: null }, ['budget'])],
  ['helper', 'viewer', { areas: { guest_list: 'view' } }],
];

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  const user = async (who: string) => {
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.replace(/[^a-z]+/gi, '-')}@writes.test`]))!;
  };
  for (const who of ['host', 'owner', 'invited', 'guest', 'planner owner', ...SEATS.map((s) => s[0])]) await user(who);
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, event_date, event_date_precision)
     VALUES ('Writes', 'wedding', 'civil', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'guest')`, [event, uid.host, uid.guest]);
  const shop = async (who: string, service: string, category: string) => {
    const v = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY[$3]::text[]) RETURNING vendor_profile_id AS v`,
      [uid[who], who, service],
    ))!;
    await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, $2, $3, 'contracted', $4)`, [event, who, category, v]);
    return v;
  };
  id.shop = await shop('owner', 'photography', 'photographer');
  // The same person helps the hosts, Suppliers Off, and owns a shop on the event.
  await user('helper who owns a shop');
  id.own = await shop('helper who owns a shop', 'catering', 'catering');
  for (const [who, role, permissions] of [...SEATS, ['helper who owns a shop', 'family_helper', seat({ vendors: null }, ['vendors'])] as const])
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`, [event, uid[who], role, JSON.stringify(permissions)]);
  // `accepted_at` fills itself in when it is left out, so an invitation nobody accepted says NULL.
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, NULL, $4::jsonb)`, [event, uid.invited, PLANNER, JSON.stringify(seat({}))]);
  await db.query(`INSERT INTO public.event_wish_items (event_id, name) VALUES ($1, 'Pot')`, [event]);
  await db.query(`INSERT INTO public.event_gift_records (event_id, method_kind, amount_php, giver_name) VALUES ($1, 'gcash', 100, 'Ana')`, [event]);
  await db.query(`INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number) VALUES ($1, 'Florist', 'Ben', '0918')`, [event]);
  await db.query(`INSERT INTO public.event_category_decisions (event_id, decision, tile) VALUES ($1, 'deferred', 'flowers')`, [event]);
  await db.query(`INSERT INTO public.event_paperwork (event_id, document_type) VALUES ($1, 'marriage_license')`, [event]);
  await db.query(`INSERT INTO public.event_appointments (event_id, vendor_profile_id, kind, type, status, initiated_by) VALUES ($1, $2, 'video', 'consultation', 'proposed', 'couple')`, [event, id.shop]);
  id.amendment = (await one<string>(`INSERT INTO public.proposal_amendments (event_id, vendor_profile_id, raised_by, note) VALUES ($1, $2, 'vendor', 'One more hour') RETURNING amendment_id AS v`, [event, id.shop]))!;
  await db.query(`INSERT INTO public.proposal_amendment_items (amendment_id, event_id, vendor_profile_id, item_kind, label, amount_php) VALUES ($1, $2, $3, 'addon', 'One more hour', 5000)`, [id.amendment, event, id.shop]);
  // Which side may say what of a change or a meeting has its own functions and its own test (each-side-writes-its-own-part).
  // They are off here, so that what is refused is refused by the rules of the table.
  for (const t of ['event_appointments', 'proposal_amendments', 'proposal_amendment_items']) await db.exec(`ALTER TABLE public.${t} DISABLE TRIGGER USER`);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('gift records: corrected by the seats that change the ways to give, and by no other', async () => {
  for (const x of GIFTS) {
    for (const who of ['host', 'coordinator']) assert.deepEqual(await does(who, x), everything(x), `${who} · ${x.set}`);
    for (const who of [...SEATS.map((s) => s[0]).filter((w) => w !== 'coordinator'), 'owner', 'invited', 'guest']) assert.deepEqual(await does(who, x), [], `${who} · ${x.set}`);
  }
});

test('wishes: the hosts and a coordinator, with or without Budget; a helper reads them', async () => {
  for (const who of ['host', 'coordinator', 'coordinator without Budget', 'new coordinator']) assert.deepEqual(await does(who, WISHES), everything(WISHES), who);
  for (const who of ['family helper', 'family helper, Budget Off', 'helper', 'limited coordinator', 'owner', 'invited', 'guest']) assert.deepEqual(await does(who, WISHES), [], who);
  await setAuthUid(db, uid['family helper']!);
  await db.exec('SAVEPOINT r; SET LOCAL ROLE authenticated');
  assert.equal(Number(await one(`SELECT count(*) AS v FROM public.event_wish_items WHERE event_id = '${event}'`)), 1, 'a helper reads the wishes as before');
  await db.exec('ROLLBACK TO SAVEPOINT r');
  await setAuthUid(db, null);
});

test('Suppliers: a helper whose Suppliers part is Off changes none; the others as before', async () => {
  for (const x of SUPPLIERS) {
    for (const who of ['host', 'coordinator', 'new coordinator', 'family helper', 'family helper, Budget Off']) {
      // The line with an amount follows Budget, as reading it does.
      const amount = x.t === 'proposal_amendment_items' && (who === 'new coordinator' || who === 'family helper, Budget Off');
      assert.deepEqual(await does(who, x), amount ? ['add'] : everything(x), `${who} · ${x.t}`);
    }
    for (const who of ['family helper, Suppliers Off', 'limited coordinator', 'helper', 'invited', 'guest']) assert.deepEqual(await does(who, x), [], `${who} · ${x.t}`);
  }
});

test('a guest’s gift is kept by the server as before, and no guest writes one of these tables directly', async () => {
  const all = `SELECT count(*) AS v FROM public.event_gift_records WHERE event_id = '${event}'`;
  const send = `INSERT INTO public.event_gift_records (event_id, method_kind, amount_php, giver_name) VALUES ('${event}', 'gcash', 50, 'Lia')`;
  await db.exec('SAVEPOINT g; SET LOCAL ROLE service_role');
  await db.query(send);
  await db.exec('RESET ROLE');
  assert.equal(Number(await one(all)), 2, 'the server keeps the gift');
  await db.exec('ROLLBACK TO SAVEPOINT g');
  assert.equal(await after_('guest', send, all), 1, 'signed in');
  for (const t of ['event_gift_records', 'event_wish_items', 'event_paperwork', ...SUPPLIERS.map((x) => x.t)]) {
    // Signed out: no door on any of them, by privilege or by rule.
    await db.exec('SAVEPOINT g; SET LOCAL ROLE anon');
    const n = await db.query(`DELETE FROM public.${t}`).then((r) => r.affectedRows ?? 0, () => 0);
    await db.exec('ROLLBACK TO SAVEPOINT g');
    assert.equal(n, 0, `${t}: signed out`);
  }
});

test('a coordinator’s proposal to lock a supplier is raised by a seat that reads Suppliers', async () => {
  const all = `SELECT count(*) AS v FROM public.vendor_lock_proposals WHERE event_id = '${event}'`;
  const line = await one<string>(`SELECT vendor_id AS v FROM public.event_vendors WHERE event_id = $1 AND marketplace_vendor_id = $2`, [event, id.shop]);
  for (const [who, n] of [['host', 1], ['coordinator', 1], ['family helper', 1], ['family helper, Suppliers Off', 0], ['limited coordinator', 0], ['helper', 0], ['guest', 0]] as const)
    assert.equal(await after_(who, `INSERT INTO public.vendor_lock_proposals (event_id, event_vendor_id, proposed_by_user_id) VALUES ('${event}', '${line}', '${uid[who]}')`, all), n, who);
});

test('a shop keeps its own lines, also when its owner helps the hosts', async () => {
  for (const x of SUPPLIERS.slice(2)) assert.deepEqual((await does('owner', x)).slice(-2), ['change', 'change all'], x.t);
  await db.exec('SAVEPOINT s');
  await db.query(`INSERT INTO public.event_appointments (event_id, vendor_profile_id, kind, type, status, initiated_by) VALUES ($1, $2, 'voice', 'consultation', 'proposed', 'vendor')`, [event, id.own]);
  const cancelled = `SELECT count(*) AS v FROM public.event_appointments WHERE status = 'cancelled'`;
  assert.equal(await after_('helper who owns a shop', `UPDATE public.event_appointments SET status = 'cancelled'`, `${cancelled} AND vendor_profile_id = '${id.own}'`), 1, 'their own shop’s line');
  assert.equal(await after_('helper who owns a shop', `UPDATE public.event_appointments SET status = 'cancelled'`, cancelled), 1, 'and no other');
  await db.exec('ROLLBACK TO SAVEPOINT s');
});

test('paperwork: the hosts and a seat whose invitation was accepted', async () => {
  const x: Table = { t: 'event_paperwork', set: `tracking_reference = 'X1'`, is: `tracking_reference = 'X1'`, add: () => `(event_id, document_type) VALUES ('${event}', 'cenomar_partner_1')`, remove: true };
  for (const who of ['host', 'coordinator', 'family helper']) assert.deepEqual(await does(who, x), everything(x), who);
  for (const who of ['invited', 'helper', 'limited coordinator', 'guest', 'owner']) assert.deepEqual(await does(who, x), [], who);
  await setAuthUid(db, uid.invited!);
  await db.exec('SAVEPOINT r; SET LOCAL ROLE authenticated');
  assert.equal(Number(await one(`SELECT count(*) AS v FROM public.event_paperwork`)), 0, 'an invitation nobody accepted reads none');
  await db.exec('ROLLBACK TO SAVEPOINT r');
  await setAuthUid(db, null);
});

test('who added a way to give and who last changed it is kept by the database, whatever is sent', async () => {
  const as = async (who: string | null, sql: string) => {
    if (who) {
      await setAuthUid(db, uid[who]!);
      await db.exec('SET LOCAL ROLE authenticated');
    }
    const v = await one<string>(sql);
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
    return v;
  };
  const m = (await as('coordinator', `INSERT INTO public.event_egift_methods (event_id, method_kind, label, handle, created_by_user_id) VALUES ('${event}', 'gcash', 'GCash', '0917', '${uid.host}') RETURNING egift_method_id AS v`))!;
  const stamp = async () => (await db.query<{ a: string | null; at: boolean; c: string | null; ct: boolean }>(`SELECT added_by_user_id a, added_at IS NOT NULL at, changed_by_user_id c, changed_at IS NOT NULL ct FROM public.event_egift_method_stamps WHERE egift_method_id = $1`, [m])).rows[0];
  assert.deepEqual(await stamp(), { a: uid.coordinator, at: true, c: null, ct: false });
  await as('host', `UPDATE public.event_egift_methods SET sort_order = 4 WHERE egift_method_id = '${m}' RETURNING 1 AS v`);
  assert.deepEqual(await stamp(), { a: uid.coordinator, at: true, c: null, ct: false }, 'the order is no change');
  await as('host', `UPDATE public.event_egift_methods SET handle = '0999' WHERE egift_method_id = '${m}' RETURNING 1 AS v`);
  assert.deepEqual(await stamp(), { a: uid.coordinator, at: true, c: uid.host, ct: true });
  for (const role of ['anon', 'authenticated']) {
    await setAuthUid(db, role === 'anon' ? null : uid.host!);
    await db.exec(`SAVEPOINT r; SET LOCAL ROLE ${role}`);
    await assert.rejects(db.query(`SELECT 1 FROM public.event_egift_method_stamps`), /permission denied/, role);
    await db.exec('ROLLBACK TO SAVEPOINT r');
  }
  await setAuthUid(db, null);
  // An account that leaves is let go of; the method stays.
  await db.query(`DELETE FROM auth.users WHERE id = $1`, [uid.coordinator]).then(
    async () => assert.equal((await stamp())!.a, null),
    () => assert.fail('an account could not leave'),
  );
});
