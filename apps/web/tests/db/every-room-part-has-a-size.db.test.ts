/**
 * 🪑 EVERY ROOM PART HAS A SIZE, AND A TABLE CAN BE SQUARE: migration
 * 20271374645024_seat_plan_part_sizes_and_square_table.sql.
 * Owner, 2 Dec 2026, "Yes, both": on the approved seat-plan drawing
 * (prototypes/seat_plan_simple_2026-12-02), every part of the room is sized in metres
 * (corner dot, or W/L ± ½ m), and the table styles include Square.
 *
 *   • a booth, a sign, the speakers, the entrance and the service door take a size in metres;
 *   • no size (NULL) is allowed and is what every existing row keeps (the shipped default footprint);
 *   • a size under 0.5 m or over 60 m is refused by the database;
 *   • 'square' is a table type, and the migration can be run again (idempotent).
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

const MIGRATION = join(
  __dirname, '..', '..', '..', '..', 'supabase', 'migrations',
  '20271374645024_seat_plan_part_sizes_and_square_table.sql',
);

let replay: ReplayResult;
let db: PGlite;
let eventId = '';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, slug, ceremony_type, venue_setting)
     VALUES ('Sizes', 'wedding', 'part-sizes', 'catholic', 'banquet_hall') RETURNING event_id`,
  );
  eventId = ev.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_floor_plan (event_id) VALUES ($1)`, [eventId]);
});

after(async () => {
  await db?.close();
});

async function refused(sql: string, params: unknown[]): Promise<boolean> {
  try {
    await db.query(sql, params);
    return false;
  } catch {
    return true;
  }
}

test('a square table is a table type, seated by its capacity', async () => {
  const r = await db.query<{ table_type: string; capacity: number }>(
    `INSERT INTO public.event_tables (event_id, table_label, table_type, capacity)
     VALUES ($1, '1', 'square', 8) RETURNING table_type::text, capacity`,
    [eventId],
  );
  assert.equal(r.rows[0]!.table_type, 'square');
  assert.equal(r.rows[0]!.capacity, 8);
});

test('a booth and a sign take a size in metres, and no size is allowed', async () => {
  const b = await db.query<{ width_m: string | null; length_m: string | null }>(
    `INSERT INTO public.event_floor_booths (event_id, booth_type, label, x_pos, y_pos)
     VALUES ($1, 'custom', 'Buffet', 50, 50) RETURNING width_m, length_m`,
    [eventId],
  );
  assert.equal(b.rows[0]!.width_m, null, 'an unsized booth keeps its default footprint');
  await db.query(`UPDATE public.event_floor_booths SET width_m = 5, length_m = 1.5 WHERE event_id = $1`, [eventId]);
  const s = await db.query<{ width_m: string | null }>(
    `INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos, rotation_deg)
     VALUES ($1, 'Welcome', 10, 10, 0) RETURNING width_m`,
    [eventId],
  );
  assert.equal(s.rows[0]!.width_m, null);
  await db.query(`UPDATE public.event_floor_signs SET width_m = 1.5, length_m = 0.5 WHERE event_id = $1`, [eventId]);
});

test('the speakers and both doors take a size in metres', async () => {
  await db.query(
    `UPDATE public.event_floor_plan
        SET speakers_width_m = 1.5, speakers_length_m = 1, entrance_width_m = 2.5, service_entrance_width_m = 1.5
      WHERE event_id = $1`,
    [eventId],
  );
  const r = await db.query<{ entrance_width_m: string }>(`SELECT entrance_width_m FROM public.event_floor_plan WHERE event_id = $1`, [eventId]);
  assert.equal(Number(r.rows[0]!.entrance_width_m), 2.5);
});

test('a size under half a metre or over 60 m is refused', async () => {
  assert.ok(await refused(`UPDATE public.event_floor_booths SET width_m = 0.2 WHERE event_id = $1`, [eventId]));
  assert.ok(await refused(`UPDATE public.event_floor_signs SET length_m = 61 WHERE event_id = $1`, [eventId]));
  assert.ok(await refused(`UPDATE public.event_floor_plan SET speakers_width_m = 0 WHERE event_id = $1`, [eventId]));
  assert.ok(await refused(`UPDATE public.event_floor_plan SET entrance_width_m = 100 WHERE event_id = $1`, [eventId]));
});

test('the migration runs again without harm', async () => {
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.event_tables WHERE table_type = 'square'`);
  assert.equal(r.rows[0]!.n, 1);
});
