/** A new helper's seat, as the app writes it (2 Jan 2027): the database closes Budget for it and nothing else. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { withArea } from '../../lib/delegate-areas';
import { NEW_HELPER_PERMISSIONS } from '../../lib/new-helper-permissions';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let event = '';
const uid: Record<string, string> = {};
const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
const SEATS = { new: NEW_HELPER_PERMISSIONS, opened: withArea(NEW_HELPER_PERMISSIONS, 'budget', 'view'), before: { edit_all: false, areas: { guest_list: 'view', vendors: 'view', budget: 'view' } } };

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  event = (await one<string>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Helpers', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`))!;
  for (const [who, permissions] of Object.entries(SEATS)) {
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@newhelper.test`]))!;
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'viewer', now(), $3::jsonb)`, [event, uid[who], JSON.stringify(permissions)]);
  }
  await db.query(`INSERT INTO public.event_costs (event_id, plan_group_id, label, amount_php) VALUES ($1, 'florals', 'Flowers', 100)`, [event]);
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

const off = async (who: string, area: string) => {
  await setAuthUid(db, uid[who]!);
  const v = await one<boolean>(`SELECT $1::uuid IN (SELECT public.helper_off_event_ids($2)) AS v`, [event, area]);
  await setAuthUid(db, null);
  return v;
};

test('Budget is closed for a new helper, open again once the host opens it, and as it was for a helper from before', async () => {
  assert.equal(await off('new', 'budget'), true);
  for (const area of ['guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations', 'mood_board', 'photos']) assert.equal(await off('new', area), false, area);
  assert.equal(await off('opened', 'budget'), false);
  assert.equal(await off('before', 'budget'), false);
});

test('the budget’s own rows follow', async () => {
  for (const [who, n] of [['new', 0], ['opened', 1], ['before', 1]] as const) {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
    assert.equal(Number(await one(`SELECT count(*) AS v FROM public.event_costs WHERE event_id = $1`, [event])), n, who);
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
});
