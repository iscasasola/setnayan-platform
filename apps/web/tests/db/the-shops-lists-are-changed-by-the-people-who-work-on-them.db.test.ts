/**
 * THE SHOP'S LISTS ARE CHANGED BY THE PEOPLE WHO WORK ON THEM (migration 20271417500471): its songs, segments, questions,
 * forms, lines and the originals of its photos. Every seat adds, changes and removes a real row of each, rows counted, and
 * reads what it read before. Real sessions against the replayed database.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
let shop = '';
let other = '';
const songs: number[] = [];

const SEATS: Record<string, [role: string, duty: string, paused?: boolean]> = {
  manager: ['admin', 'shop_manager'],
  branchManager: ['agent', 'branch_manager'],
  accountManager: ['agent', 'account_manager'],
  marketing: ['viewer', 'marketing'],
  eventCrew: ['viewer', 'event_crew'],
  helper: ['viewer', 'helper'],
  ownerOfAnother: ['viewer', 'helper'],
  pausedManager: ['admin', 'shop_manager', true],
  pausedMarketing: ['viewer', 'marketing', true],
};
const EVERYBODY = ['owner', ...Object.keys(SEATS), 'admin', 'stranger'];
const WORK_ON_ALL = ['owner', 'manager', 'branchManager', 'accountManager', 'marketing', 'admin'];
/** Event Crew write lines on the day; Marketing don't work the day. */
const WORK_ON_LINES = ['owner', 'manager', 'branchManager', 'accountManager', 'eventCrew', 'admin'];

type List = { who: readonly string[]; id: string; insert: (shopId: string, n: number) => [sql: string, args: unknown[]]; change: string; /** Put away, never removed: nobody has the right. */ kept?: true };
const LISTS: Record<string, List> = {
  vendor_songs: { who: WORK_ON_ALL, id: 'song_id', insert: (s, n) => ['(vendor_profile_id, song_id) VALUES ($1,$2)', [s, songs[n]]], change: `performance_url = 'https://youtu.be/abcdefghijk'` },
  vendor_activities: { who: WORK_ON_ALL, id: 'activity_id', insert: (s, n) => ['(vendor_profile_id, label) VALUES ($1,$2)', [s, `Segment ${n}`]], change: `label = 'Changed'` },
  vendor_questions: { who: WORK_ON_ALL, id: 'question_id', insert: (s, n) => ['(vendor_profile_id, prompt) VALUES ($1,$2)', [s, `Question ${n}`]], change: `prompt = 'Changed'`, kept: true },
  vendor_forms: { who: WORK_ON_ALL, id: 'form_id', insert: (s, n) => ['(vendor_profile_id, title) VALUES ($1,$2)', [s, `Form ${n}`]], change: `title = 'Changed'`, kept: true },
  supplier_photo_originals: {
    who: WORK_ON_ALL,
    id: 'id',
    insert: (s, n) => ['(vendor_profile_id, public_ref, original_ref) VALUES ($1,$2,$3)', [s, `r2://setnayan-media/vendors/${s}/p${n}.jpg`, `r2://setnayan-vendor-verification/vendor-originals/${s}/p${n}.jpg`]],
    change: 'marked_at = NOW()',
  },
  vendor_lines: { who: WORK_ON_LINES, id: 'line_id', insert: (s, n) => ['(vendor_profile_id, body, label_key) VALUES ($1,$2,$3)', [s, `Line ${n}`, `line ${n}`]], change: `body = 'Changed'` },
};

/** As this person, thrown away afterwards: how many rows the step touched, or the refusal's code. */
async function as(who: string, sql: string, args: unknown[] = []): Promise<number | string> {
  await db.exec('BEGIN');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    const r = await db.query(sql, args);
    return /^\s*SELECT/i.test(sql) ? r.rows.length : (r.affectedRows ?? 0);
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).message;
  } finally {
    await db.exec('ROLLBACK');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  for (const k of EVERYBODY) {
    U[k] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k.toLowerCase()}@lists.test`])).rows[0]!.id;
  }
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [U.admin]);
  const makeShop = async (owner: string, name: string) =>
    (await db.query<{ id: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,$2,'Manila',ARRAY['host_emcee'],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
      [owner, name],
    )).rows[0]!.id;
  shop = await makeShop(U.owner!, 'Sample hosts');
  other = await makeShop(U.ownerOfAnother!, 'Another sample');
  // The seat a shop is opened with.
  for (const [s, who] of [[shop, 'owner'], [other, 'ownerOfAnother']] as const) await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1,$2,'owner','shop_manager') ON CONFLICT DO NOTHING`, [s, U[who]]);
  for (const [who, [role, duty, paused]] of Object.entries(SEATS)) {
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,$5)`, [shop, U[who], role, duty, paused ? new Date() : null]);
  }
  for (const n of [0, 1]) songs.push(Number((await db.query<{ id: number }>(`INSERT INTO public.songs (title, artist) VALUES ($1,'Sample band') RETURNING song_id AS id`, [`Sample song ${n}`])).rows[0]!.id));
  // One real row of each list in each shop; the tries add the second.
  for (const [table, list] of Object.entries(LISTS)) for (const s of [shop, other]) {
    const [values, args] = list.insert(s, 0);
    await db.query(`INSERT INTO public.${table} ${values}`, args);
  }
});
after(async () => { await db?.close(); });

for (const [table, list] of Object.entries(LISTS)) {
  test(`${table}: whoever works on it adds, changes and removes; nobody else does`, async () => {
    for (const who of EVERYBODY) {
      const may = list.who.includes(who);
      const [values, args] = list.insert(shop, 1);
      assert.equal(await as(who, `INSERT INTO public.${table} ${values}`, args), may ? 1 : '42501', `${who} adds`);
      assert.equal(await as(who, `UPDATE public.${table} SET ${list.change} WHERE vendor_profile_id = $1`, [shop]), may ? 1 : 0, `${who} changes`);
      assert.equal(await as(who, `DELETE FROM public.${table} WHERE vendor_profile_id = $1`, [shop]), list.kept ? '42501' : may ? 1 : 0, `${who} removes`);
    }
  });

  test(`${table}: somebody who reads in one shop and owns another works on their own`, async () => {
    const who = 'ownerOfAnother';
    const [values, args] = list.insert(other, 1);
    assert.equal(await as(who, `INSERT INTO public.${table} ${values}`, args), 1);
    assert.equal(await as(who, `UPDATE public.${table} SET ${list.change} WHERE vendor_profile_id = $1`, [other]), 1);
    assert.equal(await as(who, `UPDATE public.${table} SET vendor_profile_id = $1 WHERE vendor_profile_id = $2`, [shop, other]), '42501', 'a row is not moved into the other shop');
    assert.equal(await as(who, `DELETE FROM public.${table} WHERE vendor_profile_id = $1`, [other]), list.kept ? '42501' : 1);
    assert.equal(await as('helper', `UPDATE public.${table} SET ${list.change} WHERE vendor_profile_id = $1`, [other]), 0);
  });

  test(`${table}: everybody reads what they read before`, async () => {
    const kinds = (await db.query<{ cmd: string; open: boolean }>(`SELECT polcmd::text AS cmd, polpermissive AS open FROM pg_policy WHERE polrelid = $1::regclass AND polname LIKE 'shop_reader_%'`, [`public.${table}`])).rows;
    assert.deepEqual(kinds.map((k) => `${k.cmd}${k.open}`).sort(), list.kept ? ['afalse', 'wfalse'] : ['afalse', 'dfalse', 'wfalse'], 'a rule for each right people have, none of them for reading');
    const read = `SELECT ${list.id} FROM public.${table} WHERE vendor_profile_id = $1`;
    for (const who of ['owner', 'manager', 'branchManager', 'accountManager', 'marketing', 'eventCrew', 'helper', 'ownerOfAnother', 'admin']) assert.equal(await as(who, read, [shop]), 1, `${who} reads`);
    assert.equal(await as('pausedManager', read, [shop]), await as('stranger', read, [shop]), 'a paused seat reads what a stranger reads');
  });
}

test('the question itself: only a seat that reads is named, and only to the person who has it', async () => {
  const names = (who: string, day: boolean) => as(who, `SELECT public.shops_i_only_read($1)`, [day]);
  const says: Record<string, [lists: number, day: number]> = { helper: [1, 1], ownerOfAnother: [1, 1], eventCrew: [1, 0], marketing: [0, 1] };
  for (const who of EVERYBODY) assert.deepEqual([await names(who, false), await names(who, true)], says[who] ?? [0, 0], who);
});
