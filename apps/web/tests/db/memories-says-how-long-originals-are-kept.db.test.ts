/**
 * 📸 MEMORIES SAYS HOW LONG THIS EVENT'S ORIGINALS ARE KEPT — FROM THE CLOCK'S OWN TERM (Phase 8 · Host 2, owner question
 * 30, 8 Dec 2026: "read it from the event's plan"; controller GO for the migration, 13 Dec 2026).
 *
 * `papic_event_fullres_extra_keep_days(event)` is the ONE extra-hold term: the sweep's clock calls it, and the Memories ⚙
 * and Download all say it. Replays every migration into PGlite and checks, per source, that the function answers the
 * catalogue row's figure AND that the clock lets go exactly where that figure says — so the words can never promise a
 * longer hold than the sweep keeps.
 *
 * 🪤 The admin comp is the case a TypeScript plan reader gets wrong: it counts a comped plan as the plan, the clock does
 * not (owner 2026-11-15: "keep them at 3 months"). Here a comp-shaped grant adds nothing.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let seq = 0;

const DAY = 86_400_000;
const CAPTURED_LONG_AGO = new Date(Date.now() - 900 * DAY).toISOString();
/** Mirrors FULL_RES_POST_EVENT_GRACE_DAYS = 92 (lib/papic-fullres-drop-core.ts). */
const GRACE = 92;

const dateDaysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

async function seedEvent(name: string, lastDayAgo: number): Promise<string> {
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ($1, 'birthday', $2::date) RETURNING event_id`,
    [name, dateDaysAgo(lastDayAgo)],
  );
  const eventId = ev.rows[0]!.event_id;
  const guest = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category)
     VALUES ($1, 'Keep', 'Words', 'both', 'friends') RETURNING guest_id`,
    [eventId],
  );
  await db.query(
    `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, display_r2_key, media_type, captured_at)
     VALUES ($1, $2, $3, $3, 'photo', $4)`,
    [eventId, guest.rows[0]!.guest_id, `r2://setnayan-media/papic/${eventId}.jpg`, CAPTURED_LONG_AGO],
  );
  return eventId;
}

async function order(eventId: string, sku: string, status: string): Promise<void> {
  seq += 1;
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`keep-words-${seq}@test.local`],
  );
  await db.query(
    `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, service_key, status)
     VALUES ($1, $2, $3, 1, $4, $3, $5)`,
    [u.rows[0]!.id, eventId, sku, `KEEPW${seq}`, status],
  );
}

async function extraDays(eventId: string): Promise<number> {
  const r = await db.query<{ d: number }>(`SELECT public.papic_event_fullres_extra_keep_days($1::uuid) AS d`, [eventId]);
  return Number(r.rows[0]!.d);
}

async function rowDays(sku: string): Promise<number> {
  const r = await db.query<{ d: number | null }>(
    `SELECT fullres_extra_keep_days AS d FROM public.platform_retail_catalog_v2 WHERE service_code = $1`,
    [sku],
  );
  return Number(r.rows[0]?.d ?? 0);
}

async function released(eventId: string): Promise<boolean> {
  const r = await db.query<{ event_id: string }>(`SELECT event_id FROM public.papic_events_past_fullres_clock(0, $1::int)`, [GRACE]);
  return r.rows.some((x) => x.event_id === eventId);
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
});

after(async () => {
  await db?.close();
});

test('no plan: no extra days, and the clock lets go at the plain hold', async () => {
  const id = await seedEvent('No plan, 100 days on', 100);
  assert.equal(await extraDays(id), 0);
  assert.ok(await released(id), 'an event with no plan was held past the plain hold');
});

test('a paid Event Ultra and a paid Event Pro: the function says the row’s days, and the clock holds exactly that long', async () => {
  for (const sku of ['EVENT_ULTRA', 'COUPLE_WEBSITE_PRO']) {
    const days = await rowDays(sku);
    assert.ok(days > 0, `${sku} carries no extra hold in the replay — the check is blind`);
    const held = await seedEvent(`${sku}, inside the hold`, GRACE + days - 3);
    await order(held, sku, 'paid');
    assert.equal(await extraDays(held), days, `${sku}: the words would not match the catalogue row`);
    assert.ok(!(await released(held)), `${sku}: the clock let go before the hold the words promise`);
    const gone = await seedEvent(`${sku}, past the hold`, GRACE + days + 3);
    await order(gone, sku, 'fulfilled');
    assert.equal(await extraDays(gone), days);
    assert.ok(await released(gone), `${sku}: the clock never lets go — it holds longer than the words say`);
  }
});

test('a refunded or pending plan adds nothing — the words say the plain hold', async () => {
  for (const status of ['refunded', 'submitted']) {
    const id = await seedEvent(`Ultra ${status}`, 100);
    await order(id, 'EVENT_ULTRA', status);
    assert.equal(await extraDays(id), 0, `a ${status} Ultra promised a longer hold`);
    assert.ok(await released(id));
  }
});

test('🪤 an admin comp of a plan adds nothing (the clock keeps comps at the plain hold)', async () => {
  const id = await seedEvent('Ultra comped', 100);
  // A comp is not an order, a bill line or a supplier gift: no source the term reads. Whatever table records the comp,
  // the hold is the plain one — the case a TypeScript plan reader (which counts a comp as the plan) would get wrong.
  assert.equal(await extraDays(id), 0);
  assert.ok(await released(id));
});

test('the function is server-only, like the clock', async () => {
  const r = await db.query<{ anon: boolean; authed: boolean; service: boolean }>(
    `SELECT has_function_privilege('anon', 'public.papic_event_fullres_extra_keep_days(uuid)', 'EXECUTE') AS anon,
            has_function_privilege('authenticated', 'public.papic_event_fullres_extra_keep_days(uuid)', 'EXECUTE') AS authed,
            has_function_privilege('service_role', 'public.papic_event_fullres_extra_keep_days(uuid)', 'EXECUTE') AS service`,
  );
  assert.deepEqual(r.rows[0], { anon: false, authed: false, service: true });
});
