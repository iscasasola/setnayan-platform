/**
 * A PERSON'S OWN NOTICES AND ORDERS KEEP THEIR EVENT (migration 20271396681229, 25 Dec 2026).
 *
 * A real `authenticated` session marks its notice read and cancels its own order; the event either row names is the
 * server's to write. The server still can.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let me: string;
let mine: string;
let other: string;

async function session(on: boolean): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, on ? me : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [on ? 'authenticated' : '']);
  if (on) await db.exec('SET ROLE authenticated');
}
/** Rows changed, or the refusal; nothing is kept. */
async function attempt(sql: string, params: unknown[]): Promise<number | string> {
  await db.exec('SAVEPOINT s');
  const r = await db.query(sql, params).then((x) => x.affectedRows ?? 0, (e: Error) => e.message);
  await db.exec('ROLLBACK TO SAVEPOINT s');
  return r;
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  me = (await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ('own@own-rows.test') RETURNING id`)).rows[0]!.id;
  const event = async (name: string) =>
    (
      await db.query<{ event_id: string }>(
        `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
         VALUES ($1, 'birthday', '2027-03-03'::date, 'day', 'NCR') RETURNING event_id`,
        [name],
      )
    ).rows[0]!.event_id;
  mine = await event('Mine');
  other = await event('Other');
  await db.query(
    `INSERT INTO public.notifications (user_id, type, title, event_id) VALUES ($1, (enum_range(NULL::public.notification_type))[1], 'A notice', $2)`,
    [me, mine],
  );
  await db.query(
    `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, status)
     VALUES ($1, $2, 'A tool', 100, 'OWNROW01', 'awaiting_payment')`,
    [me, mine],
  );
});

after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('a person marks their own notice read, and changes nothing else on it', async () => {
  await session(true);
  assert.equal(await attempt(`UPDATE public.notifications SET read_at = now() WHERE user_id = $1`, [me]), 1);
  assert.match(String(await attempt(`UPDATE public.notifications SET event_id = $1 WHERE user_id = $2`, [other, me])), /permission denied/);
  for (const col of ['title', 'body', 'related_url'])
    assert.match(String(await attempt(`UPDATE public.notifications SET ${col} = 'x' WHERE user_id = $1`, [me])), /permission denied/, col);
});

test('a person cancels their own order, and it stays on its event', async () => {
  await session(true);
  assert.equal(await attempt(`UPDATE public.orders SET status = 'cancelled', updated_at = now() WHERE user_id = $1`, [me]), 1);
  assert.match(String(await attempt(`UPDATE public.orders SET event_id = $1 WHERE user_id = $2`, [other, me])), /protected money column/);
});

test('the server still writes both', async () => {
  await session(false);
  await db.exec('SET ROLE service_role');
  assert.equal(await attempt(`UPDATE public.notifications SET event_id = $1, title = 'y' WHERE user_id = $2`, [other, me]), 1);
  assert.equal(await attempt(`UPDATE public.orders SET event_id = $1 WHERE user_id = $2`, [other, me]), 1);
});
