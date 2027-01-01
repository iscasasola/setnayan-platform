/**
 * "DONE — START THE NEXT PART" STARTS THE PART IT NAMES. The screens read the program by time, then by the chapter's own
 * number; `advance_schedule_block` lights "next" the same way. A part whose time was changed keeps its old number, so the
 * two used to be able to name different parts.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { deriveRunOfShow, type RunOfShowBlock } from '@/lib/run-of-show';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const host = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('host@next.test', '{"account_type":"customer"}') RETURNING id`)).rows[0]!.id;
  eventId = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Next part', 'birthday') RETURNING event_id`)).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [eventId, host]);
  // Dinner was moved later and Photos earlier; each kept its number. Cake and Toast share a time.
  await db.query(
    `INSERT INTO public.event_schedule_blocks (event_id, label, start_at, sort_order) VALUES
       ($1, 'Arrival', '2027-03-01T15:00:00Z', 10),
       ($1, 'Dinner',  '2027-03-01T18:00:00Z', 20),
       ($1, 'Photos',  '2027-03-01T16:00:00Z', 30),
       ($1, 'Toast',   '2027-03-01T19:00:00Z', 50),
       ($1, 'Cake',    '2027-03-01T19:00:00Z', 40)`,
    [eventId],
  );
  await setAuthUid(db, host);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
});

after(async () => {
  await db?.close?.();
});

const read = async () =>
  deriveRunOfShow(
    (await db.query<RunOfShowBlock>(
      `SELECT block_id, label, start_at::text AS start_at, NULL AS end_at, NULL AS location, run_state::text AS run_state, NULL AS actual_start_at, sort_order
         FROM public.event_schedule_blocks WHERE event_id = $1`,
      [eventId],
    )).rows,
  );

test('every press starts the part the button named, to the last one', async () => {
  const ran: string[] = [];
  for (let press = 0; press < 5; press += 1) {
    const now = await read();
    const named = now.next!;
    await db.query(`SELECT public.advance_schedule_block($1)`, [(now.current ?? named).block_id]);
    const after = await read();
    assert.equal(after.current?.label, named.label);
    ran.push(named.label);
  }
  assert.deepEqual(ran, ['Arrival', 'Photos', 'Dinner', 'Cake', 'Toast']);
  assert.equal((await read()).next, null);
});
