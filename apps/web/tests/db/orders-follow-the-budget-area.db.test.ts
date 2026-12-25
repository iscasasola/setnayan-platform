/**
 * AN EVENT'S ORDERS FOLLOW BUDGET & PAYMENTS (migration 20271403560427, 25 Dec 2026).
 *
 * The hosts read every order of their event; a helper or a coordinator reads them only with Budget & payments. An order a
 * person placed is always theirs. Real `authenticated` sessions on the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** The references this person reads, sorted. */
async function reads(who: string): Promise<string[]> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    const r = await db.query<{ reference_code: string }>(
      `SELECT reference_code FROM public.orders WHERE event_id = $1 ORDER BY reference_code`,
      [event],
    );
    return r.rows.map((x) => x.reference_code);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'cohost', 'planner', 'plannerNoBudget', 'noBudget', 'budget', 'buyer', 'guest', 'stranger', 'admin'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [
      `${who.toLowerCase()}@orders-budget.test`,
    ]))!;
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [uid.admin]);
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Orders', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  for (const [who, type] of [
    ['host', 'couple'],
    ['cohost', 'couple'],
    ['planner', 'coordinator'],
    ['plannerNoBudget', 'coordinator'],
    ['noBudget', 'coordinator'],
    ['budget', 'coordinator'],
    ['buyer', 'coordinator'],
    ['guest', 'guest'],
  ] as const)
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3)`, [event, uid[who], type]);
  for (const [who, role, areas] of [
    ['planner', 'wedding_planner_external', { vendors: 'edit', budget: 'view', payments: 'view' }],
    ['plannerNoBudget', 'wedding_planner_external', { vendors: 'edit' }],
    ['noBudget', 'viewer', { vendors: 'edit', guest_list: 'edit' }],
    ['budget', 'viewer', { vendors: 'view', budget: 'view' }],
    ['buyer', 'viewer', { vendors: 'view' }],
  ] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [event, uid[who], role, JSON.stringify({ areas })],
    );
  for (const [who, ref] of [
    ['host', 'REF-HOST'],
    ['buyer', 'REF-BUYER'],
  ] as const)
    await db.query(
      `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, status)
       VALUES ($1, $2, 'A service', 1000, $3, 'submitted')`,
      [uid[who], event, ref],
    );
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

const ALL = ['REF-BUYER', 'REF-HOST'];

test('the hosts and an admin read every order', async () => {
  for (const who of ['host', 'cohost', 'admin']) assert.deepEqual(await reads(who), ALL, who);
});

test('a coordinator or a helper with Budget & payments reads them as before', async () => {
  for (const who of ['planner', 'budget']) assert.deepEqual(await reads(who), ALL, who);
});

test('without Budget & payments no order is read', async () => {
  for (const who of ['noBudget', 'plannerNoBudget']) assert.deepEqual(await reads(who), [], who);
});

test('an order a helper placed stays theirs, and only that one', async () => {
  assert.deepEqual(await reads('buyer'), ['REF-BUYER']);
});

test('a guest and a stranger still read none', async () => {
  for (const who of ['guest', 'stranger']) assert.deepEqual(await reads(who), [], who);
});

test('the server reads them all, so an active service is still found', async () => {
  await db.exec('SAVEPOINT s; SET LOCAL ROLE service_role');
  try {
    assert.equal(await one<string>(`SELECT count(*)::text AS v FROM public.orders WHERE event_id = $1`, [event]), '2');
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
  }
});
