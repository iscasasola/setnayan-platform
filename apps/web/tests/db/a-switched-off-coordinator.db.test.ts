/**
 * A SWITCHED-OFF COORDINATOR SEES WHAT WAS FIRST SHARED, AND CHANGES NOTHING (migration 20271403615161, 25 Dec 2026).
 *
 * The hosts' one switch: Off = "they see only what you first shared" (owner, 7 Oct 2026). Off is read from the seat the
 * switch writes, so it closes and opens at once. A shop's own rows stay its own. Real sessions on the replayed
 * schema; a-supplier-sees-the-parts-opened-to-it.db.test.ts scans every read rule that admits a seat by itself.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS, COORDINATOR_OFF_AREAS, coordinatorSwitchedOff, levelOfChoice, withArea } from '../../lib/delegate-areas';
import { areaCells, coordinatorSwitchWrites } from '../../lib/people-with-access';
import type { ModeratorPermissions } from '../../lib/event-moderators';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

/** What the hosts' switch really writes, line by line, on a booked coordinator's seat. */
const BOOKED = { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas: { ...COORDINATOR_AREAS } } as ModeratorPermissions;
const SWITCHED_OFF = coordinatorSwitchWrites(areaCells(BOOKED), false).reduce((p, w) => withArea(p, w.area, levelOfChoice(w.choice)), BOOKED);

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';
let shop = '';
let otherShop = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Ask as this person and put everything back; a refusal is its message. */
async function as<T = unknown>(who: string, sql: string, args: unknown[] = []): Promise<T | string | null> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const sees = (who: string, table: string) => as<string>(who, `SELECT count(*)::text AS v FROM public.${table} WHERE event_id = $1`, [event]);
const seat = (who: string, permissions: unknown) =>
  db.query(`UPDATE public.event_moderators SET permissions_json = $3::jsonb WHERE event_id = $1 AND user_id = $2`, [event, uid[who], JSON.stringify(permissions)]);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coord', 'helper', 'owner'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@switched-off.test`]))!;
  for (const [who, name] of [['coord', 'Their Shop'], ['owner', 'Another Shop']] as const) {
    const id = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], name],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [id, uid[who]]);
    if (who === 'coord') shop = id;
    else otherShop = id;
  }
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Off', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator')`,
    [event, uid.host, uid.coord, uid.helper],
  );
  for (const [who, role, areas] of [
    ['host', 'co_host', null],
    ['coord', 'wedding_planner_external', COORDINATOR_AREAS],
    ['helper', 'viewer', { schedule: 'view', vendors: 'view' }],
  ] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [event, uid[who], role, JSON.stringify(areas ? { areas } : { edit_all: true })],
    );
  await db.query(`INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_user_id) VALUES ($1, 'host', 'request', 'More ice', $2)`, [event, uid.host]);
  for (const v of [shop, otherShop])
    await db.query(
      `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
       VALUES ($1, $2, 'Quote', 'sent', 100000, now(), '[]'::jsonb, '{}'::jsonb, (NOW() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb)`,
      [event, v],
    );
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('switched on, the coordinator reads and changes as before', async () => {
  assert.equal(await as('coord', `SELECT public.is_limited_helper($1) AS v`, [event]), false);
  assert.equal(await sees('coord', 'event_day_requests'), '1');
  assert.equal(await sees('coord', 'vendor_proposals'), '2');
  assert.equal(await as('coord', `SELECT public.may_propose_price($1, $2) AS v`, [event, otherShop]), true);
});

test('switched off, they are limited at once and read only what was first shared', async () => {
  await seat('coord', SWITCHED_OFF);
  assert.equal(coordinatorSwitchedOff(SWITCHED_OFF), true, 'the screens say the same');
  // the switch has no line for the Hub: its saved Edit waits, the look stays
  assert.equal(SWITCHED_OFF.areas?.invitations, 'edit');
  assert.equal(await as('coord', `SELECT public.moderator_area_level($1, 'invitations') AS v`, [event]), 'view');
  assert.equal(await as('coord', `SELECT public.helper_may_change($1, 'invitations') AS v`, [event]), false);
  assert.equal(await as('coord', `SELECT public.is_limited_helper($1) AS v`, [event]), true);
  assert.equal(await sees('coord', 'event_day_requests'), '0');
  assert.equal(await as('coord', `SELECT public.may_propose_price($1, $2) AS v`, [event, otherShop]), false);
  assert.equal(await as('coord', `SELECT public.may_answer_quotes($1) AS v`, [event]), false);
  // what stays: the event, their own seat, the Hub to look at — and their own shop's quote
  assert.equal(await sees('coord', 'events'), '1');
  assert.equal(await sees('coord', 'event_moderators'), '1');
  assert.equal(await sees('coord', 'invitation_widgets'), await sees('host', 'invitation_widgets'));
  assert.equal(await as('coord', `SELECT string_agg(vendor_profile_id::text, ',') AS v FROM public.vendor_proposals WHERE event_id = $1`, [event]), shop);
});

test('the hosts switch them on again and everything is back', async () => {
  await seat('coord', { areas: COORDINATOR_AREAS });
  assert.equal(await as('coord', `SELECT public.is_limited_helper($1) AS v`, [event]), false);
  assert.equal(await sees('coord', 'event_day_requests'), '1');
});

test('which guest a shop scanned is of the guest list: switched off, only their own shop’s scans stay', async () => {
  const guest = await one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Sample', 'Guest', 'both', 'friends') RETURNING guest_id AS v`,
    [event],
  );
  for (const v of [shop, otherShop]) {
    const coverage = await one<string>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'photo_booth') RETURNING id::text AS v`, [v]);
    await db.query(
      `INSERT INTO public.supplier_scan_claims (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, method) VALUES ($1, $2, $3, $4, 1, 'once', 'supplier_qr')`,
      [event, guest, coverage, v],
    );
  }
  const shops = (who: string) => as(who, `SELECT string_agg(vendor_profile_id::text, ',') AS v FROM public.supplier_scan_claims WHERE event_id = $1`, [event]);
  for (const who of ['host', 'coord', 'helper']) assert.equal(await sees(who, 'supplier_scan_claims'), '2', who);
  await seat('coord', SWITCHED_OFF);
  assert.equal(await shops('coord'), shop);
  assert.equal(await sees('host', 'supplier_scan_claims'), '2');
  assert.equal(await sees('owner', 'supplier_scan_claims'), '0', 'a shop without a seat reads its counts, not the rows');
  await seat('coord', { areas: COORDINATOR_AREAS });
  assert.equal(await sees('coord', 'supplier_scan_claims'), '2');
});

test('only that switch counts as Off', async () => {
  const off = async (who: string) => await as(who, `SELECT ($1::uuid IN (SELECT public.switched_off_event_ids())) AS v`, [event]);
  for (const permissions of [{ edit_all: true }, {}, { areas: { seat_plan: 'view' } }, { areas: { invitations: 'edit' } }, { areas: { ...COORDINATOR_OFF_AREAS, budget: 'view' } }]) {
    await seat('coord', permissions);
    assert.equal(await off('coord'), false, JSON.stringify(permissions));
    assert.equal(coordinatorSwitchedOff(permissions as never), false, 'the screens say the same');
  }
  await seat('coord', { areas: COORDINATOR_AREAS });
  assert.equal(await off('helper'), false);
  assert.equal(await off('host'), false);
  assert.equal(await sees('helper', 'event_day_requests'), '1');
});
