/**
 * AN EVENT'S ADDRESS IS COMPARED WHOLE by the three functions that take one: the 3D room, the seat search and the guest
 * page's stamp. Capitals still open; a sign stands only for itself. Each is asked with the comparison it had, then with
 * the migration run again over it. The room and the seat search are run by the server only; the stamp keeps its grants.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

let db: PGlite;
const MIGRATIONS = join(__dirname, '../../../../supabase/migrations');
const SQL = readFileSync(join(MIGRATIONS, readdirSync(MIGRATIONS).find((f) => f.endsWith('_an_event_address_is_compared_whole.sql'))!), 'utf8');
const FUNCTIONS = ['public_venue_scene', 'public_seat_lookup', 'event_public_stamp'];

before(async () => {
  db = (await createReplayedDb()).db;
  const event = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, slug, ceremony_type, venue_setting) VALUES ('Lab', 'wedding', 'lab-one-two', 'catholic', 'banquet_hall') RETURNING event_id`,
    )
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_floor_plan (event_id, published_at) VALUES ($1, now())`, [event]);
  const table = (
    await db.query<{ table_id: string }>(`INSERT INTO public.event_tables (event_id, table_label, table_type, capacity) VALUES ($1, 'Table 1', 'round_8', 8) RETURNING table_id`, [event])
  ).rows[0]!.table_id;
  const guest = (
    await db.query<{ guest_id: string }>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Lab', 'Guest', 'both', 'friends') RETURNING guest_id`, [event])
  ).rows[0]!.guest_id;
  await db.query(`INSERT INTO public.event_seat_assignments (event_id, table_id, guest_id) VALUES ($1, $2, $3)`, [event, table, guest]);
});
after(async () => {
  await db?.close();
});

/** Which of the three answer for this address: room · seat · stamp. */
async function answers(address: string): Promise<string> {
  const n = async (sql: string) => (await db.query<{ n: number }>(sql, [address])).rows[0]!.n > 0;
  const room = await n(`SELECT (COALESCE((public.public_venue_scene($1, NULL)->>'published')::boolean, true))::int AS n`);
  const seat = await n(`SELECT count(*)::int AS n FROM public.public_seat_lookup($1, 'Lab Guest')`);
  const stamp = await n(`SELECT count(*)::int AS n FROM public.event_public_stamp($1)`);
  return [room && 'room', seat && 'seat', stamp && 'stamp'].filter(Boolean).join(' ');
}
const ALL = 'room seat stamp';
const grants = async () =>
  (await db.query<{ g: string }>(`SELECT proname || ' ' || proacl::text AS g FROM pg_proc WHERE proname = ANY($1) ORDER BY 1`, [FUNCTIONS])).rows.map((r) => r.g);

test('an address opens in any capitals, and a sign stands only for itself', async () => {
  for (const a of ['lab-one-two', 'Lab-One-Two', 'LAB-ONE-TWO']) assert.equal(await answers(a), ALL, a);
  for (const a of ['lab_one_two', 'lab-one-tw_', 'lab%', '%', '', 'lab-one', 'lab-one-two-three', 'lab*', 'lab-one-two\\']) assert.equal(await answers(a), '', a);
});

test('the server runs the room and the seat search; a browser runs neither', async () => {
  const may = async (role: string, f: string) => (await db.query<{ m: boolean }>(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS m`, [role, `public.${f}(text, text)`])).rows[0]!.m;
  for (const f of ['public_venue_scene', 'public_seat_lookup']) {
    assert.deepEqual([await may('service_role', f), await may('anon', f), await may('authenticated', f)], [true, false, false], f);
  }
});

test('the same questions, with the comparison they had and with the migration run over it: grants stay', async () => {
  const before = await grants();
  for (const f of FUNCTIONS) {
    const def = (await db.query<{ d: string }>(`SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE proname = $1`, [f])).rows[0]!.d;
    assert.equal(def.split('lower(e.slug) = lower(p_slug)').length, 2, `${f} compares the address in one place`);
    await db.exec(def.replace('lower(e.slug) = lower(p_slug)', 'e.slug ILIKE p_slug'));
  }
  assert.equal(await answers('lab_one_two'), ALL);
  assert.equal(await answers('lab%'), ALL);
  await db.exec(SQL);
  assert.equal(await answers('lab_one_two'), '');
  assert.equal(await answers('lab%'), '');
  assert.equal(await answers('Lab-One-Two'), ALL);
  assert.deepEqual(await grants(), before);
});
