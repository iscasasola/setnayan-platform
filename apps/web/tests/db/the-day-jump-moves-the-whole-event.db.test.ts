/**
 * THE DAY JUMP MOVES THE WHOLE EVENT, AND NOTHING ELSE — tests/rehearsal/day-jump.sql on the schema as shipped.
 *
 * Built on the staging seed (9 events with guests, bookings, chats, payments), so a table a migration adds is moved
 * or caught here. It holds: each stage reads as that stage on the app's one clock · every gap between two dates of the
 * event is kept · jumping back lands on the first dates exactly · other events, people and shops do not move · a row
 * per day does not collide with its neighbour · a stage nobody wrote is refused.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { eventClock } from '../../lib/event-clock';
import { STAGING_ACCOUNTS, accountEmail, accountEmails } from '../../../../scripts/staging/accounts';
import { seedSettingsSql } from '../../../../scripts/staging/seed-core';
import { DAY_JUMP_RESULT_SQL, dayJumpSettingsSql, type DayJumpResult, type DayJumpStage } from '../rehearsal/day-jump';

const KIT = path.resolve(import.meta.dirname, '../../../../scripts/staging');
const JUMP = fs.readFileSync(path.resolve(import.meta.dirname, '../rehearsal/day-jump.sql'), 'utf8');
const ACCOUNTS = accountEmails((k) => accountEmail(k));

let replay: ReplayResult;
let eventId = '';

const rows = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await replay.db.query(sql, params)).rows as T[];
async function jump(stage: DayJumpStage): Promise<DayJumpResult> {
  await replay.db.exec('BEGIN');
  try {
    await replay.db.exec(dayJumpSettingsSql(eventId, stage));
    await replay.db.exec(JUMP);
    const [r] = await rows<{ result: string }>(DAY_JUMP_RESULT_SQL);
    await replay.db.exec('COMMIT');
    return JSON.parse(r!.result) as DayJumpResult;
  } catch (e) {
    await replay.db.exec('ROLLBACK');
    throw e;
  }
}
/** Every dated thing of the event this proof follows, as text. */
const picture = () =>
  rows<{ what: string; at: string | null }>(
    `SELECT 'event' AS what, event_date::text AS at FROM public.events WHERE event_id = $1
     UNION ALL SELECT 'block ' || block_id, start_at::text FROM public.event_schedule_blocks WHERE event_id = $1
     UNION ALL SELECT 'booking ' || vendor_id, created_at::text FROM public.event_vendors WHERE event_id = $1
     UNION ALL SELECT 'reply ' || guest_id, rsvp_responded_at::text FROM public.guests WHERE event_id = $1
     UNION ALL SELECT 'message ' || m.message_id, m.created_at::text FROM public.chat_messages m JOIN public.chat_threads t USING (thread_id) WHERE t.event_id = $1
     UNION ALL SELECT 'due ' || p.event_vendor_id || ' ' || (i ->> 'seq'), i ->> 'due_date' FROM public.event_vendor_payment_plan p, jsonb_array_elements(p.instances_json) i WHERE p.event_id = $1
     ORDER BY 1`,
    [eventId],
  );
const others = () =>
  rows<{ what: string; at: string | null }>(
    `SELECT 'event ' || slug AS what, event_date::text || created_at::text AS at FROM public.events WHERE event_id <> $1
     UNION ALL SELECT 'user ' || user_id, created_at::text FROM public.users
     UNION ALL SELECT 'shop ' || vendor_profile_id, created_at::text || updated_at::text FROM public.vendor_profiles
     UNION ALL SELECT 'card ' || vendor_service_id, created_at::text FROM public.vendor_services
     UNION ALL SELECT 'guest ' || guest_id, created_at::text FROM public.guests WHERE event_id <> $1
     ORDER BY 1`,
    [eventId],
  );

test.before(async () => {
  replay = await createReplayedDb({ bookingsAsMigrated: true });
  for (const a of STAGING_ACCOUNTS) await replay.db.query('INSERT INTO auth.users (email) VALUES ($1)', [ACCOUNTS[a.key]]);
  await replay.db.exec(seedSettingsSql({ accounts: ACCOUNTS }));
  await replay.db.exec(fs.readFileSync(path.join(KIT, 'seed.sql'), 'utf8'));
  eventId = (await rows<{ event_id: string }>(`SELECT event_id FROM public.events WHERE slug = 'stg-bea-paolo'`))[0]!.event_id;
  // A booked plan's due dates sit inside a list: one dated a fortnight before the day, one with no date.
  await replay.db.query(
    `INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json)
     SELECT ev.event_id, ev.vendor_id, jsonb_build_array(
              jsonb_build_object('seq', 0, 'label', 'First payment', 'due_date', NULL, 'amount_php', 100),
              jsonb_build_object('seq', 1, 'label', 'Final balance', 'due_date', (e.event_date - 14)::text, 'amount_php', 900))
       FROM public.event_vendors ev JOIN public.events e USING (event_id) WHERE ev.event_id = $1 LIMIT 1
     ON CONFLICT (event_id, event_vendor_id) DO UPDATE SET instances_json = EXCLUDED.instances_json`,
    [eventId],
  );
});
test.after(async () => {
  await replay?.db.close();
});

test('each stage reads as that stage on the one clock, and going back is exact', async () => {
  const start = await jump('planning');
  const before = await picture();
  const rest = await others();
  assert.ok(before.length > 100, `the seeded event has ${before.length} dated rows to follow`);
  const want: Record<DayJumpStage, { stage: string; day: string; menu: string }> = {
    planning: { stage: 'save_the_date', day: 'inactive', menu: 'plan' },
    invitation: { stage: 'rsvp', day: 'inactive', menu: 'plan' },
    week_before: { stage: 'rsvp', day: 'inactive', menu: 'plan' },
    the_day: { stage: 'event', day: 'live', menu: 'dayof' },
    morning_after: { stage: 'editorial', day: 'post', menu: 'after' },
    month_after: { stage: 'editorial', day: 'inactive', menu: 'after' },
  };
  for (const [stage, expected] of Object.entries(want) as [DayJumpStage, (typeof want)[DayJumpStage]][]) {
    const r = await jump(stage);
    const [e] = await rows<{ d: string }>('SELECT event_date::text AS d FROM public.events WHERE event_id = $1', [eventId]);
    assert.equal(e!.d, r.to);
    const c = eventClock({ event: { event_date: e!.d } });
    assert.deepEqual({ stage: c.automatic, day: c.day, menu: c.menu }, expected, stage);

    const moved = (Date.parse(r.to) - Date.parse(start.to)) / 86_400_000;
    const now = await picture();
    for (const [i, b] of before.entries()) {
      assert.equal(now[i]!.what, b.what);
      if (b.at === null) assert.equal(now[i]!.at, null, b.what);
      else assert.equal(Date.parse(now[i]!.at!) - Date.parse(b.at), moved * 86_400_000, `${stage}: ${b.what}`);
    }
  }
  await jump('planning');
  assert.deepEqual(await picture(), before, 'back to the first day, to the microsecond');
  assert.deepEqual(await others(), rest, 'another event, a person or a shop moved');
});

test('time passing tells nobody: no trigger runs, and triggers are back on after', async () => {
  const count = async () =>
    (await rows<{ n: number }>(`SELECT (SELECT count(*) FROM public.notifications)::int + (SELECT count(*) FROM public.event_schedule_day_anchor)::int AS n`))[0]!.n;
  const before = await count();
  await jump('the_day');
  assert.equal(await count(), before);
  assert.equal((await rows<{ r: string }>(`SELECT current_setting('session_replication_role') AS r`))[0]!.r, 'origin');
});

test('one row per day does not collide with the next day', async () => {
  await replay.db.exec(`CREATE TABLE public.day_jump_probe (event_id uuid NOT NULL, on_day date NOT NULL, UNIQUE (event_id, on_day))`);
  try {
    await replay.db.query(`INSERT INTO public.day_jump_probe SELECT $1, current_date + g FROM generate_series(1, 200) g`, [eventId]);
    const r = await jump('week_before');
    const [p] = await rows<{ n: number; first: string }>(`SELECT count(*)::int AS n, (min(on_day) - $1::int)::text AS first FROM public.day_jump_probe`, [r.days]);
    const [t] = await rows<{ d: string }>(`SELECT (current_date + 1)::text AS d`);
    assert.deepEqual([p!.n, p!.first], [200, t!.d]);
  } finally {
    await replay.db.exec('DROP TABLE public.day_jump_probe');
  }
});

test('only a known stage and a real event id reach the SQL', () => {
  assert.throws(() => dayJumpSettingsSql(eventId, 'someday' as DayJumpStage), /no stage/);
  assert.throws(() => dayJumpSettingsSql(`x'; DROP TABLE users; --`, 'the_day'), /not a uuid/);
});
