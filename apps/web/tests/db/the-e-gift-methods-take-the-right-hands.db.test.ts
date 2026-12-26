/**
 * THE WAYS TO GIVE ARE CHANGED BY THE HOSTS AND A WORKING COORDINATOR (26 Dec 2026).
 *
 * The page draws Add, Edit and Remove only where the database takes the write (`pabuya/egift-methods-gate.server.ts`).
 * This holds the database's half: a host and a coordinator with Budget may add, change and remove a method; a limited
 * helper reads them and changes none, with Budget or without. A coordinator whose Budget is off is answered by the
 * same gate in the app (`lib/the-e-gift-buttons-follow-the-seat.test.ts`).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** How many rows the write touched for this person, or 'refused'. Undone after. */
async function rows(who: string, sql: string): Promise<number | 'refused'> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return (await db.query(sql, [event])).rows.length;
  } catch (e) {
    assert.match(String((e as Error).message), /row-level security/, `${who}: refused for another reason`);
    return 'refused';
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const READ = `SELECT egift_method_id FROM public.event_egift_methods WHERE event_id = $1`;
const ADD = `INSERT INTO public.event_egift_methods (event_id, method_kind, label, handle) VALUES ($1, 'maya', 'Maya', '0917') RETURNING egift_method_id`;
const EDIT = `UPDATE public.event_egift_methods SET label = 'New' WHERE event_id = $1 RETURNING egift_method_id`;
const REMOVE = `DELETE FROM public.event_egift_methods WHERE event_id = $1 RETURNING egift_method_id`;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coord', 'helper', 'reader'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@egift.test`]))!;
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Ways to give', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  for (const who of ['host', 'coord', 'helper', 'reader'])
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3::public.member_type)`, [event, uid[who], who === 'host' ? 'couple' : 'coordinator']);
  for (const [who, role, areas] of [
    ['coord', 'wedding_planner_external', COORDINATOR_AREAS],
    ['helper', 'viewer', { guest_list: 'edit' }],
    ['reader', 'viewer', { budget: 'view' }],
  ] as const)
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), jsonb_build_object('areas', $4::jsonb))`, [
      event,
      uid[who],
      role,
      JSON.stringify(areas),
    ]);
  await db.query(`INSERT INTO public.event_egift_methods (event_id, method_kind, label, handle) VALUES ($1, 'gcash', 'GCash', '0918')`, [event]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('a host and a coordinator with Budget add, change and remove a way to give', async () => {
  for (const who of ['host', 'coord'])
    for (const [name, sql] of [['add', ADD], ['edit', EDIT], ['remove', REMOVE]] as const)
      assert.equal(await rows(who, sql), 1, `${who} · ${name}`);
});

test('a limited helper reads them and changes none, with Budget or without', async () => {
  for (const who of ['helper', 'reader']) {
    assert.equal(await rows(who, READ), 1, `${who} · read`);
    assert.equal(await rows(who, ADD), 'refused', `${who} · add`);
    assert.equal(await rows(who, EDIT), 0, `${who} · edit`);
    assert.equal(await rows(who, REMOVE), 0, `${who} · remove`);
  }
});
