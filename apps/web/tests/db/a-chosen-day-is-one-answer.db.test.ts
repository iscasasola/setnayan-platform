/**
 * 📅 One question, two languages: is this a day the hosts chose, and which is the last day it can still be?
 *
 * The app answers in lib/event-date-words.ts (`knownEventDay`, `lastPossibleEventDay`), the database in
 * `known_event_day` and `last_possible_event_day`. A cron reads one, a page the other: they must never differ. The same
 * rows go through both here, so a change on one side alone is red.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { knownEventDay, lastPossibleEventDay } from '../../lib/event-date-words';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

const ROWS: ReadonlyArray<readonly [string | null, string | null]> = [
  ['2027-07-18', 'day'],
  ['2027-01-01', 'day'],
  ['2027-07-01', 'month'],
  ['2027-02-01', 'month'],
  ['2028-02-01', 'month'],
  ['2027-12-01', 'month'],
  ['2027-01-01', 'year'],
  ['2027-07-18', 'year'],
  ['2027-07-18', null],
  [null, null],
  [null, 'day'],
  [null, 'month'],
  [null, 'year'],
];

test('the app and the database know the same day, and the same last day', async () => {
  for (const [date, precision] of ROWS) {
    const { rows } = await db.query<{ known: string | null; last: string | null }>(
      `SELECT public.known_event_day($1::date, $2::text)::text AS known,
              public.last_possible_event_day($1::date, $2::text)::text AS last`,
      [date, precision],
    );
    const at = `${date} / ${precision}`;
    assert.equal(rows[0]!.known, knownEventDay(date, precision), `known day differs: ${at}`);
    assert.equal(rows[0]!.last, lastPossibleEventDay(date, precision), `last possible day differs: ${at}`);
  }
});

test('both say what the rule says: a month is no day and ends with its last one, a leap February included', async () => {
  const { rows } = await db.query<{ a: string | null; b: string; c: string; d: string }>(
    `SELECT public.known_event_day('2027-07-01', 'month')::text a, public.last_possible_event_day('2027-07-01', 'month')::text b,
            public.last_possible_event_day('2028-02-01', 'month')::text c, public.known_event_day('2027-07-18', NULL)::text d`,
  );
  assert.deepEqual(rows[0], { a: null, b: '2027-07-31', c: '2028-02-29', d: '2027-07-18' });
});

/** An event of its own, dated as asked. */
async function newEvent(date: string, precision: string): Promise<string> {
  const { rows } = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (event_type, display_name, event_date, event_date_precision, timezone)
     VALUES ('birthday', 'Chosen day', $1, $2, 'Asia/Manila') RETURNING event_id`,
    [date, precision],
  );
  return rows[0]!.event_id;
}
const doneAt = async (id: string, at: string) =>
  (await db.query<{ d: boolean }>(`SELECT public.papic_event_is_done($1, $2::timestamptz) d`, [id, at])).rows[0]!.d;

test('an event in July is not done in the middle of July; it is done when July is', async () => {
  const id = await newEvent('2031-07-01', 'month');
  assert.equal(await doneAt(id, '2031-07-20 12:00+08'), false);
  assert.equal(await doneAt(id, '2031-08-02 12:00+08'), true);
});

test('an event on a chosen day is done after that day, as before', async () => {
  const id = await newEvent('2031-07-01', 'day');
  assert.equal(await doneAt(id, '2031-07-01 12:00+08'), false);
  assert.equal(await doneAt(id, '2031-07-03 12:00+08'), true);
});

test('the thirty days for a shop’s work count from the last day it can be, and a later end date counts', async () => {
  const last = async (id: string) =>
    (await db.query<{ d: string | null }>(`SELECT public.work_credit_last_day($1)::text d`, [id])).rows[0]!.d;
  const month = await newEvent('2031-07-01', 'month');
  const day = await newEvent('2031-07-31', 'day');
  assert.equal(await last(month), await last(day));
  await db.query(`UPDATE public.events SET event_end_date = '2031-08-03' WHERE event_id = $1`, [month]);
  assert.notEqual(await last(month), await last(day));
});

test('full-size photos stay the promised time after the last day it can be', async () => {
  const month = await newEvent('2024-07-01', 'month');
  const day = await newEvent('2024-07-01', 'day');
  for (const id of [month, day]) {
    const guest = await db.query<{ guest_id: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Lab', 'Guest', 'both', 'friends') RETURNING guest_id`,
      [id],
    );
    await db.query(
      `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, display_r2_key, media_type, captured_at) VALUES ($1, $2, $3, $3, 'photo', '2024-06-20')`,
      [id, guest.rows[0]!.guest_id, `r2://setnayan-media/papic/${id}.jpg`],
    );
  }
  // Days kept after the event: a number that falls between the first and the last day of that July, counted from today.
  const between = Number((await db.query<{ n: number }>(`SELECT (now()::date - '2024-07-15'::date)::int n`)).rows[0]!.n);
  const over = (await db.query<{ event_id: string }>(`SELECT event_id FROM public.papic_events_past_fullres_clock(0, $1)`, [between])).rows.map((r) => r.event_id);
  assert.ok(over.includes(day), 'anti-vacuity: the chosen day has passed its time');
  assert.ok(!over.includes(month), 'the month counts from its last day');
});

test('an anniversary is greeted on a chosen day, never on the first of a month nobody chose', async () => {
  const user = (await db.query<{ id: string }>(`INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'lab-anniversary@example.test') RETURNING id`)).rows[0]!.id;
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, 'lab-anniversary@example.test') ON CONFLICT DO NOTHING`, [user]);
  const month = await newEvent('2024-07-01', 'month');
  const day = await newEvent('2024-07-01', 'day');
  for (const id of [month, day]) {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, user]);
  }
  const greeted = (await db.query<{ event_id: string }>(`SELECT event_id FROM public.couples_with_anniversary_today('2025-07-01')`)).rows.map((r) => r.event_id);
  assert.ok(greeted.includes(day), 'anti-vacuity: the chosen day is greeted');
  assert.ok(!greeted.includes(month));
});
