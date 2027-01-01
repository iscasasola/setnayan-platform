/**
 * THE PLACE IS ONE NAME (migration 20271417500484): "Where", typed as the event is made, and "Name of the place", typed
 * later, are the same name for the hosts, the booked suppliers and the guests.
 *
 * The replay is an empty database, so older rows are made with the trigger off and the migration file is run over them.
 *
 * Run (from apps/web): tsx --test tests/db/the-place-is-one-name.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

let db: PGlite;
let sql: string;
before(async () => {
  db = (await createReplayedDb()).db;
  sql = readFileSync(join(import.meta.dirname, '../../../../supabase/migrations/20271417500484_the_place_is_one_name.sql'), 'utf8');
});
after(async () => {
  await db?.close();
});

const event = async (where: string | null, name: string | null = null) =>
  (
    await db.query<{ id: string }>(
      `INSERT INTO public.events (slug, event_type, for_whom, display_name, venue_name, std_film_venue_name) VALUES ($1,'corporate','someone','Place Test',$2,$3) RETURNING event_id AS id`,
      [`place-${randomUUID().slice(0, 8)}`, where, name],
    )
  ).rows[0]!.id;
const names = async (id: string) => {
  const r = (await db.query<{ w: string | null; n: string | null }>(`SELECT venue_name AS w, std_film_venue_name AS n FROM public.events WHERE event_id = $1`, [id])).rows[0]!;
  return [r.w, r.n];
};
const set = (id: string, col: string, value: string | null) => db.query(`UPDATE public.events SET ${col} = $2 WHERE event_id = $1`, [id, value]);

test('"Where" shows in the box, and the name typed later is the one the suppliers and the guests read', async () => {
  const id = await event(' Pasig ');
  assert.deepEqual(await names(id), ['Pasig', 'Pasig']);
  await set(id, 'std_film_venue_name', 'Glass Garden');
  assert.deepEqual(await names(id), ['Glass Garden', 'Glass Garden']);
  await set(id, 'std_film_venue_name', null);
  assert.deepEqual(await names(id), [null, null], 'taken out is taken out everywhere');
  await set(id, 'venue_name', 'Casa Lab');
  assert.deepEqual(await names(id), ['Casa Lab', 'Casa Lab']);
});

test('an event made without a place gets it from the box, and another save leaves both alone', async () => {
  const id = await event(null);
  assert.deepEqual(await names(id), [null, null]);
  await set(id, 'std_film_venue_name', 'Glass Garden');
  await set(id, 'display_name', 'Renamed');
  assert.deepEqual(await names(id), ['Glass Garden', 'Glass Garden']);
});

test('the older events: the later word wins, an empty box is filled, nothing else on the event moves, and a second run finds nothing', async () => {
  await db.exec('ALTER TABLE public.events DISABLE TRIGGER events_place_is_one_name');
  const both = await event('Pasig', 'Glass Garden');
  const where = await event('Pasig');
  const box = await event(null, 'Glass Garden');
  const none = await event(null);
  assert.deepEqual(await names(both), ['Pasig', 'Glass Garden'], 'fixture: two names');
  const rest = async () =>
    JSON.stringify([
      (await db.query(`SELECT to_jsonb(e) - 'venue_name' - 'std_film_venue_name' - 'updated_at' AS e FROM public.events e ORDER BY event_id`)).rows,
      (await db.query(`SELECT count(*)::int AS n FROM public.booking_changes`)).rows,
      (await db.query(`SELECT count(*)::int AS n FROM public.chat_messages`)).rows,
      (await db.query(`SELECT count(*)::int AS n FROM public.notifications`)).rows,
    ]);
  const before = await rest();
  await db.exec(sql);
  assert.deepEqual(await Promise.all([both, where, box, none].map(names)), [
    ['Glass Garden', 'Glass Garden'],
    ['Pasig', 'Pasig'],
    ['Glass Garden', 'Glass Garden'],
    [null, null],
  ]);
  assert.equal(await rest(), before);
  const again = await db.query(`SELECT 1 FROM public.events WHERE venue_name IS DISTINCT FROM std_film_venue_name`);
  assert.equal(again.rows.length, 0);
});

test('nobody can call the function by hand', async () => {
  const r = await db.query<{ a: boolean; b: boolean }>(
    `SELECT has_function_privilege('anon','public.events_place_is_one_name()','EXECUTE') AS a, has_function_privilege('authenticated','public.events_place_is_one_name()','EXECUTE') AS b`,
  );
  assert.deepEqual([r.rows[0]!.a, r.rows[0]!.b], [false, false]);
});
