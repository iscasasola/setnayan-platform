/**
 * ONE PICKED DAY IS THE DATE, for the events made since the first fill (migration 20271417500483).
 *
 * The replay is an empty database, so the rows are seeded here and the migration file is run against them:
 * who is filled, who is left alone, what a shop learns, that nothing is booked, held or due because of it, that one
 * refused event stops nobody else, and that a second run changes nothing.
 *
 * Run (from apps/web): tsx --test tests/db/one-picked-day-is-filled-in-for-every-type.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

const DAY = '2030-05-18';
let db: PGlite;
let fill: string;
before(async () => {
  db = (await createReplayedDb()).db;
  fill = readFileSync(join(import.meta.dirname, '../../../../supabase/migrations/20271417500483_one_picked_day_is_the_date_for_every_type.sql'), 'utf8');
});
after(async () => {
  await db?.close();
});
const q = <T>(sql: string, args: unknown[] = []) => db.query<T>(sql, args).then((r) => r.rows);
const v = async <T = string>(sql: string, args: unknown[] = []) => (await q<{ v: T }>(sql, args))[0]?.v as T;

let n = 0;
const person = () =>
  v(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`fill-${++n}-${Date.now()}@t.local`]);
const event = (days: string[], over: { type?: string; mode?: string | null; date?: string | null; archived?: boolean; length?: number } = {}) =>
  v(
    `INSERT INTO public.events (slug, event_type, for_whom, display_name, date_mode, date_candidates, event_date, event_date_precision, archived, event_days)
     VALUES ($1,$2,'someone','One Pick Test',$3,$4::date[],$5::date,'day',$6,$7) RETURNING event_id AS v`,
    [`fill-${randomUUID().slice(0, 8)}`, over.type ?? 'birthday', over.mode === undefined ? 'specific' : over.mode, days, over.date ?? null, over.archived ?? false, over.length ?? 1],
  );
async function shop() {
  const owner = await person();
  const id = await v(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Fill Studio','Manila',ARRAY['photography']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS v`,
    [owner],
  );
  const service = await v(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, title, starting_price_php, daily_capacity, is_active) VALUES ($1,'photography','Photos',50000,1,false) RETURNING vendor_service_id AS v`,
    [id],
  );
  return { owner, id, service };
}
type Shop = Awaited<ReturnType<typeof shop>>;
const line = (e: string, s: Shop, status: string, ask: string | null = null) =>
  v(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id, total_cost_php, lock_request_state, lock_requested_at)
     VALUES ($1,'photographer','Fill Studio',$2::public.vendor_status,$3,$4,50000,$5, CASE WHEN $5::text IS NULL THEN NULL ELSE now() END) RETURNING vendor_id AS v`,
    [e, status, s.id, s.service, ask],
  );
const chat = (e: string, s: Shop) => v(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source, inquiry_status) VALUES ($1,$2,'explore','accepted') RETURNING thread_id AS v`, [e, s.id]);
const lines = (e: string) => q<{ body: string }>(`SELECT body FROM public.chat_messages WHERE event_id = $1 AND sender_role = 'system' AND body LIKE 'Event date%'`, [e]);
const camera = (e: string, from: string | null = null) =>
  v(`INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, valid_from) VALUES ($1,$2,'PAPIC_CAMERA_MINI_DAY',$3,$4) RETURNING seat_id AS v`, [e, ++n, randomUUID().replace(/-/g, ''), from]);
async function dayCheck(s: Shop, l: string) {
  await setAuthUid(db, s.owner);
  await db.exec('SET ROLE authenticated');
  try {
    return await v<{ status: string; daily_full?: boolean; date?: string }>(`SELECT public.vendor_day_check($1) AS v`, [l]);
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
/** Everything the fill may touch or must not touch. */
const everything = async () =>
  JSON.stringify([
    await q(`SELECT event_id, event_date::text, event_date_precision, date_candidates::text, date_status, event_end_date::text FROM public.events ORDER BY event_id`),
    await money(),
    await q(`SELECT seat_id, valid_from::text, valid_until::text FROM public.paparazzi_seats ORDER BY seat_id`),
    await v<number>(`SELECT count(*)::int AS v FROM public.chat_messages`),
    await v<number>(`SELECT count(*)::int AS v FROM public.booking_changes`),
  ]);
/** Bookings, fees, bills, payment plans and held days. */
const money = async () =>
  JSON.stringify([
    await q(`SELECT vendor_id, status, lock_request_state, archived_at, total_cost_php FROM public.event_vendors ORDER BY vendor_id`),
    await q(`SELECT charge_id, status, expires_at, amount_charged_centavos FROM public.booking_fee_charges ORDER BY charge_id`),
    await q(`SELECT order_id, status, requested_total_php FROM public.orders ORDER BY order_id`),
    await q(`SELECT plan_id, instances_json FROM public.event_vendor_payment_plan ORDER BY plan_id`),
    await q(`SELECT vendor_profile_id, blocked_at FROM public.vendor_calendar_blocks ORDER BY block_id`),
  ]);
const dateOf = async (e: string) =>
  (await q<{ d: string | null; p: string; c: string | null; s: string; end: string | null }>(
    `SELECT event_date::text AS d, event_date_precision AS p, date_candidates::text AS c, date_status AS s, event_end_date::text AS "end" FROM public.events WHERE event_id = $1`,
    [e],
  ))[0]!;
const FILLED = { d: DAY, p: 'day', c: null, s: 'locked', end: null };

const e: Record<string, string> = {};
let asked: string;
let full: string;
let theShop: Shop;
let fullShop: Shop;
let moneyBefore: string;
let leftBefore: unknown[];
const LEFT = ['two', 'window', 'months', 'gone', 'archived', 'booked', 'agreed', 'fee', 'refused'] as const;

test('seed: every kind of event, and the shop reads "no day" today', async () => {
  e.alone = await event([DAY]);
  e.debut = await event([DAY], { type: 'debut', mode: null });
  e.trip = await event([DAY], { type: 'travel', length: 3 });
  e.two = await event([DAY, '2030-05-25']);
  e.window = await event([DAY], { mode: 'window' });
  e.months = await event([DAY], { mode: 'months' });
  e.gone = await event(['2026-01-10']);
  e.archived = await event([DAY], { archived: true });
  e.refused = await event([DAY]);

  // A shop that was asked and has room; one that already works that day.
  theShop = await shop();
  e.asked = await event([DAY]);
  asked = await line(e.asked, theShop, 'considering', 'pending');
  await chat(e.asked, theShop);
  fullShop = await shop();
  const other = await event([], { date: DAY });
  await line(other, fullShop, 'contracted');
  e.full = await event([DAY]);
  full = await line(e.full, fullShop, 'considering', 'pending');
  await chat(e.full, fullShop);

  // Booked, agreed, and an ended booking that still carries its fee.
  const s = await shop();
  e.booked = await event([DAY]);
  await chat(e.booked, s);
  const bookedLine = await line(e.booked, s, 'contracted');
  await q(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,'[{"seq":1,"label":"Balance","amount_centavos":100,"due_date":null,"due_anchor":"before_event","due_offset_days":14}]'::jsonb)`, [e.booked, bookedLine]);
  e.agreed = await event([DAY]);
  await q(`UPDATE public.event_vendors SET lock_agreed_at = now() WHERE vendor_id = $1`, [await line(e.agreed, await shop(), 'considering')]);
  e.fee = await event([DAY]);
  const f = await shop();
  const feeLine = await line(e.fee, f, 'contracted');
  const charge = (await v<{ charge_id: string }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [feeLine])).charge_id;
  assert.ok(charge, 'fixture: a real fee');
  await q(`UPDATE public.event_vendors SET status = 'considering', lock_agreed_at = NULL WHERE vendor_id = $1`, [feeLine]);

  e.seat = await camera(e.alone!);
  e.kept = await camera(e.alone!, '2030-05-01');

  // One event whose save is refused by a guard.
  await db.exec(`CREATE FUNCTION public.test_refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$`);
  await db.exec(`CREATE TRIGGER test_refuse BEFORE UPDATE OF event_date ON public.events FOR EACH ROW WHEN (OLD.event_id = '${e.refused}') EXECUTE FUNCTION public.test_refuse()`);

  assert.equal((await dayCheck(theShop, asked)).status, 'no_date', 'the shop had no day to check');
  assert.equal((await dayCheck(fullShop, full)).status, 'no_date', 'nor did the full one');
  moneyBefore = await money();
  leftBefore = await Promise.all(LEFT.map((k) => dateOf(e[k]!)));
  assert.ok(leftBefore.every((x) => (x as { d: string | null }).d === null));
});

test('the fill runs to its end, although one event is refused', async () => {
  await db.exec(fill);
});

test('an event with one picked day has it as its date, whatever its type', async () => {
  for (const k of ['alone', 'debut', 'asked', 'full']) assert.deepEqual(await dateOf(e[k]!), FILLED, k);
  assert.deepEqual(await dateOf(e.trip!), { ...FILLED, end: '2030-05-20' }, 'three days end two days later');
});

test('two picks, a window, months, a day gone by, an archived, a booked or agreed event, one with a fee, and the refused one are untouched', async () => {
  for (const [i, k] of LEFT.entries()) assert.deepEqual(await dateOf(e[k]!), leftBefore[i], k);
  assert.equal((await lines(e.booked!)).length, 0, 'its shop is told nothing, because nothing changed');
});

test('no booking, fee, bill, payment date or held day changed', async () => {
  assert.equal(await money(), moneyBefore);
});

test('a shop that was asked learns the day in one line, and gets the real answer for it', async () => {
  for (const k of ['asked', 'full']) assert.deepEqual((await lines(e[k]!)).map((l) => /^Event date set · .*May 18, 2030|^Event date set · .*18 May 2030/.test(l.body)), [true], k);
  const free = await dayCheck(theShop, asked);
  assert.deepEqual([free.status, free.date, free.daily_full], ['ok', DAY, false]);
  assert.equal((await dayCheck(fullShop, full)).daily_full, true, 'the full shop now reads that it is full');
});

test('a camera with no window opens around the day; one with a window keeps it', async () => {
  const w = (id: string) => v(`SELECT valid_from::text || ' ' || COALESCE(to_char(valid_until AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD HH24:MI'), '-') AS v FROM public.paparazzi_seats WHERE seat_id = $1`, [id]);
  assert.equal(await w(e.seat!), '2029-11-18 2030-05-19 11:59');
  assert.equal(await w(e.kept!), '2030-05-01 -');
});

test('a second run changes nothing', async () => {
  const first = await everything();
  await db.exec(fill);
  assert.equal(await everything(), first);
});
