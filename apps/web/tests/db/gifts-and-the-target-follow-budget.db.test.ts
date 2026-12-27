/**
 * MONEY GIFTS AND THE BUDGET TARGET FOLLOW BUDGET & PAYMENTS (25 Dec 2026).
 *
 * Read by the hosts and by a seat whose Budget the hosts opened — the same rule as every other amount
 * (`money_hidden_event_ids`). The event itself, its other columns and the wish list stay with every seat. A migration
 * that rebuilds `events_host` must keep the two columns covered; this is what says so.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

async function as(who: string, sql: string, role = 'authenticated'): Promise<string> {
  await setAuthUid(db, role === 'authenticated' ? uid[who]! : null);
  await db.exec(`SAVEPOINT t; SET LOCAL ROLE ${role}`);
  try {
    return String((await db.query<{ v: unknown }>(sql, [event])).rows[0]?.v ?? 'nothing');
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const target = `SELECT concat_ws(' ', display_name, estimated_budget_centavos, budget_band) AS v FROM public.events_host WHERE event_id = $1`;
const gifts = `SELECT string_agg(concat_ws(' ', giver_name, amount_php, message), ',') AS v FROM public.event_gift_records WHERE event_id = $1`;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coord', 'closed', 'helper', 'reader', 'guest'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@gifts.test`]))!;
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, estimated_budget_centavos, budget_band)
     VALUES ('Gifts', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day', 93000000, 'classic') RETURNING event_id AS v`,
  ))!;
  for (const [who, type] of [['host', 'couple'], ['coord', 'coordinator'], ['closed', 'coordinator'], ['helper', 'coordinator'], ['reader', 'coordinator'], ['guest', 'guest']])
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3::public.member_type)`, [event, uid[who!], type]);
  for (const [who, role, areas] of [
    ['coord', 'wedding_planner_external', COORDINATOR_AREAS],
    ['closed', 'wedding_planner_external', { ...COORDINATOR_AREAS, budget: null }],
    ['helper', 'viewer', { vendors: 'edit', guest_list: 'edit' }],
    ['reader', 'viewer', { budget: 'view' }],
  ] as const)
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), jsonb_build_object('areas', $4::jsonb))`, [
      event,
      uid[who],
      role,
      JSON.stringify(areas),
    ]);
  await db.query(`INSERT INTO public.event_gift_records (event_id, giver_name, amount_php, message) VALUES ($1, 'Tita', 5000, 'For the trip')`, [event]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('the hosts and a seat with Budget read the target and the gifts', async () => {
  for (const who of ['host', 'coord', 'reader']) {
    assert.equal(await as(who, target), 'Gifts 93000000 classic', who);
    assert.equal(await as(who, gifts), 'Tita 5000 For the trip', who);
  }
  assert.equal(await as('server', target, 'service_role'), 'Gifts 93000000 classic');
  assert.equal(await as('server', gifts, 'service_role'), 'Tita 5000 For the trip');
});

test('a seat without Budget reads the event, and neither of them', async () => {
  for (const who of ['closed', 'helper']) {
    assert.equal(await as(who, target), 'Gifts', who);
    assert.equal(await as(who, gifts), 'nothing', who);
  }
  assert.equal(await as('guest', target), 'nothing');
  assert.equal(await as('guest', gifts), 'nothing');
});
