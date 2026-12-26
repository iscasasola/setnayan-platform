/**
 * 🖼 A PHOTO THE HOSTS DELETE FOREVER COMES OFF THE OUR DAY POSTER, by the one rule a guest's own delete uses (migration
 * `the_hosts_delete_clears_the_day_poster`), executed against the replayed schema.
 *
 * The guest's function was re-created to call that rule. The version before it is installed here beside it, from its own
 * migration file, and both are run over the same cases: every answer and every row must come out the same.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

const MIGRATIONS = join(process.cwd(), '../../supabase/migrations');
let replay: ReplayResult;
let db: ReplayResult['db'];
let n = 0;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const sql = readFileSync(join(MIGRATIONS, readdirSync(MIGRATIONS).find((f) => f.endsWith('_a_guest_deletes_a_photo_they_sent.sql'))!), 'utf8');
  const from = sql.indexOf('CREATE OR REPLACE FUNCTION public.papic_guest_delete_own_shot(');
  const before = sql.slice(from, sql.indexOf('$function$;', from) + '$function$;'.length);
  assert.match(before, /The Our Day poster keeps a photo by its file/, 'this is not the version that wrote the rule out');
  await db.exec(before.replace('public.papic_guest_delete_own_shot(', 'public.papic_guest_delete_own_shot_before('));
});
after(async () => {
  await db?.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, T>>(sql, params);
  return Object.values(r.rows[0] ?? {})[0] as T;
}
async function event(): Promise<string> {
  n += 1;
  return one<string>(`INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`, [`Poster ${n}`]);
}
async function guest(e: string): Promise<string> {
  n += 1;
  return one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status) VALUES ($1, $2, 'Sample', 'both', 'friends', 'attending') RETURNING guest_id`,
    [e, `Guest${n}`]);
}
async function seat(e: string, g: string | null): Promise<string> {
  n += 1;
  return one<string>(
    `INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, tier, guest_id)
     VALUES ($1, $2, 'PAPIC_CAMERA_MINI_DAY', $3, 'unlimited', $4) RETURNING seat_id`,
    [e, 300 + n, randomUUID().replace(/-/g, ''), g]);
}
const media = (key: string) => `r2://setnayan-media/${key}`;
async function photo(e: string, s: string, name: string): Promise<string> {
  const base = `papic/event-${e}/seat-${s}/${name}`;
  return one<string>(
    `INSERT INTO public.papic_photos (event_id, paparazzi_seat_id, r2_object_key, display_r2_key, moderation_state)
     VALUES ($1, $2, $3, $4, 'clean') RETURNING photo_id`,
    [e, s, media(`${base}.jpg`), media(`derivatives/${base}.jpg.avif`)]);
}
const fileOf = (id: string) => one<string>(`SELECT r2_object_key FROM public.papic_photos WHERE photo_id = $1`, [id]);
const letsGo = (e: string, files: unknown[]) => one<boolean>(`SELECT public.papic_day_poster_lets_go($1, $2::text[])`, [e, files]);
type Details = { kept?: string; day_poster?: Record<string, unknown> & { main: { ref: string } | null; supporting: Array<{ ref: string }>; finalized_at: string | null } };
const details = (e: string) => one<Details | null>(`SELECT print_details FROM public.events WHERE event_id = $1`, [e]);
const setDetails = (e: string, d: unknown) => db.query(`UPDATE public.events SET print_details = $2::jsonb WHERE event_id = $1`, [e, JSON.stringify(d)]);
const p = (ref: string) => ({ ref, w: 10, h: 20 });
const AT = '2026-12-01T00:00:00Z';

test('only that photo comes off, the others keep their order, and the poster is a draft again', async () => {
  const e = await event();
  const s = await seat(e, null);
  const [main, sup, other] = [await photo(e, s, 'a'), await photo(e, s, 'b'), await photo(e, s, 'c')];
  const [m, b, c] = [await fileOf(main), await fileOf(sup), await fileOf(other)];
  const own = media(`events/${e}/poster/mine.jpg`);
  const poster = { template: 'collage', main: p(m), supporting: [p(own), p(b), p(c)], line: 'Ours', finalized_at: AT };
  await setDetails(e, { kept: 'word', day_poster: poster });

  assert.equal(await letsGo(e, [media(`papic/event-${e}/seat-${s}/not-on-it.jpg`)]), false);
  assert.equal(await letsGo(e, []), false);
  assert.equal(await letsGo(await event(), [m]), false, 'another event');
  assert.deepEqual(await details(e), { kept: 'word', day_poster: poster }, 'a poster without the photo was touched');

  assert.equal(await letsGo(e, [b]), true);
  assert.deepEqual(await details(e), { kept: 'word', day_poster: { ...poster, supporting: [p(own), p(c)], finalized_at: null } });
  assert.equal(await letsGo(e, [m.replace('r2://setnayan-media/', '')]), true, 'the file named without its bucket');
  assert.deepEqual(await details(e), { kept: 'word', day_poster: { ...poster, main: null, supporting: [p(own), p(c)], finalized_at: null } });
  assert.equal(await letsGo(e, [b]), false, 'pressed again');
});

test('a guest’s own delete does exactly what it did before the rule moved', async () => {
  type World = { e: string; s: string; g: string; mine: string; second: string; theirs: string };
  const world = async (): Promise<World> => {
    const e = await event();
    const g = await guest(e);
    const s = await seat(e, g);
    const w = { e, g, s, mine: await photo(e, s, 'mine'), second: await photo(e, s, 'second'), theirs: await photo(e, await seat(e, null), 'theirs') };
    await db.query(`INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key) VALUES ($1, 'papic_photos', $2, 'x')`, [e, w.mine]);
    for (const id of [w.mine, w.theirs]) {
      await db.query(`INSERT INTO public.drive_copy_artifacts (event_id, artifact_type, source_table, r2_object_key, file_name) VALUES ($1, 'papic', 'papic_photos', $2, 'x.jpg')`, [e, await fileOf(id)]);
    }
    return w;
  };
  /** Everything the function can write, with this world's own ids and the clock taken out so two worlds compare. */
  const state = async (w: World) => {
    const rows = {
      photos: (await db.query(`SELECT r2_object_key, display_r2_key, clip_web_r2_key, wall_hidden_by_guest_id, couple_approved_for_showcase,
          guest_deleted_at IS NOT NULL AS deleted, hidden_at IS NOT NULL AS hidden, wall_hidden_at IS NOT NULL AS off_wall
        FROM public.papic_photos WHERE event_id = $1`, [w.e])).rows,
      wall: (await db.query(`SELECT source_id, wall_hidden_at IS NOT NULL AS off FROM public.wall_feed WHERE event_id = $1`, [w.e])).rows,
      drive: (await db.query(`SELECT r2_object_key FROM public.drive_copy_artifacts WHERE event_id = $1`, [w.e])).rows,
      details: await details(w.e),
    };
    let text = JSON.stringify(rows);
    for (const [name, id] of Object.entries(w)) text = text.split(id).join(`<${name}>`);
    // The hosts' seat is the one id left; it is made fresh in each world.
    const plain = JSON.parse(text.replace(/seat-[0-9a-f-]{36}/g, 'seat-<hosts>')) as typeof rows;
    // Sorted only now: sorted by the real keys, the order would follow each world's random ids.
    const sorted = (list: unknown[]) => list.map((r) => JSON.stringify(r)).sort();
    return { ...plain, photos: sorted(plain.photos), drive: sorted(plain.drive) };
  };
  const cases: Array<[string, (w: World) => Promise<void>, ((w: World) => [string, string])?]> = [
    ['no poster', async () => {}],
    ['on it as the main photo', async (w) => { await setDetails(w.e, { kept: 1, day_poster: { main: p(await fileOf(w.mine)), supporting: [p(await fileOf(w.theirs))], line: 'x', finalized_at: AT } }); }],
    ['on it as a small photo, twice', async (w) => { const f = await fileOf(w.mine); await setDetails(w.e, { day_poster: { main: p(await fileOf(w.theirs)), supporting: [p(f), p(await fileOf(w.second)), p(f)], finalized_at: AT } }); }],
    ['on it by its display copy', async (w) => { await setDetails(w.e, { day_poster: { main: p((await fileOf(w.mine)).replace('r2://setnayan-media/', 'r2://setnayan-media/derivatives/') + '.avif'), supporting: [], finalized_at: AT } }); }],
    ['a poster without it', async (w) => { await setDetails(w.e, { day_poster: { main: p(await fileOf(w.theirs)), supporting: [], finalized_at: AT } }); }],
    ['no photos picked yet', async (w) => { await setDetails(w.e, { day_poster: { template: 'one', finalized_at: null } }); }],
    ['a poster that is not an object', async (w) => { await setDetails(w.e, { day_poster: 'odd' }); }],
    ['its copy names another photo, which is on the poster', async (w) => {
      await db.query(`UPDATE public.papic_photos SET clip_web_r2_key = $2 WHERE photo_id = $1`, [w.mine, await fileOf(w.theirs)]);
      await setDetails(w.e, { day_poster: { main: p(await fileOf(w.theirs)), supporting: [p(await fileOf(w.mine))], finalized_at: AT } });
    }],
    ['not theirs', async (w) => { await setDetails(w.e, { day_poster: { main: p(await fileOf(w.theirs)), supporting: [], finalized_at: AT } }); }, (w) => ['papic_photos', w.theirs]],
    ['blocked by the safety screen', async (w) => { await db.query(`UPDATE public.papic_photos SET moderation_state = 'nsfw_blocked' WHERE photo_id = $1`, [w.mine]); }],
    ['not a photo table', async () => {}, (w) => ['vendor_papic_captures', w.mine]],
  ];
  const seen = new Set<string>();
  for (const [name, arrange, target] of cases) {
    const results = [];
    for (const fn of ['papic_guest_delete_own_shot_before', 'papic_guest_delete_own_shot']) {
      const w = await world();
      await arrange(w);
      const [table, id] = target?.(w) ?? ['papic_photos', w.mine];
      const answers = [];
      for (let press = 0; press < 2; press += 1) answers.push(await one<string>(`SELECT public.${fn}($1, $2, $3, $4)`, [w.e, w.g, table, id]));
      results.push({ answers, state: await state(w) });
      seen.add(answers.join());
    }
    assert.deepEqual(results[1], results[0], name);
  }
  assert.deepEqual([...seen].sort(), ['deleted,already', 'held,held', 'not_yours,not_yours'], 'the cases no longer reach every answer');
});

test('only the server may call it', async () => {
  for (const role of ['anon', 'authenticated']) {
    for (const fn of ['papic_day_poster_lets_go(uuid,text[])', 'papic_guest_delete_own_shot(uuid,uuid,text,uuid)']) {
      assert.equal(await one<boolean>(`SELECT has_function_privilege($1, $2, 'EXECUTE')`, [role, `public.${fn}`]), false, `${role} ${fn}`);
    }
  }
  assert.equal(await one<boolean>(`SELECT has_function_privilege('service_role', 'public.papic_day_poster_lets_go(uuid,text[])', 'EXECUTE')`), true);
});
