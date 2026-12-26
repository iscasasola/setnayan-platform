/**
 * A GUEST'S FLASH REACHES MEMORY LANE BY ITSELF (migration 20271403590418, 25 Dec 2026).
 *
 * The app's server posts it, and `wall_approve_caption` answers the server for that one case only: a clean Flash that is
 * still waiting, not hidden and not taken back, while the event's switch is on. Everybody else is asked as before.
 * Real sessions on the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';
let guest = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v as T;
const claim = (role: string) => db.query(`SELECT set_config('request.jwt.claim.role', $1, false), set_config('request.jwt.claims', $2, false)`, [role, JSON.stringify({ role })]);

/** One waiting message, changed as asked, on its own photo that is on Memory lane. */
async function message(change = ''): Promise<string> {
  const capture = await one<string>(`INSERT INTO public.papic_guest_captures (event_id, guest_id) VALUES ($1, $2) RETURNING capture_id AS v`, [event, guest]);
  await db.query(`INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key) VALUES ($1, 'papic_guest_captures', $2, 'k')`, [event, capture]);
  const id = await one<string>(
    `INSERT INTO public.photo_messages (event_id, source_table, source_id, guest_id, body_text, consent_captured_at, moderation_state, voice_depth)
     VALUES ($1, 'papic_guest_captures', $2, $3, 'Mabuhay!', now(), 'clean', 'flash') RETURNING message_id AS v`,
    [event, capture, guest],
  );
  if (change) await db.query(`UPDATE public.photo_messages SET ${change} WHERE message_id = $1`, [id]);
  return id;
}

/** Post it as this person; 'server' is the app's own key, 'nobody' a signed-out call. A refusal is its message. */
async function post(who: string, id: string): Promise<boolean | string> {
  await setAuthUid(db, uid[who] ?? null);
  const role = who === 'server' ? 'service_role' : who === 'nobody' ? 'anon' : 'authenticated';
  if (!uid[who]) await claim(role);
  await db.exec(`SAVEPOINT t; SET LOCAL ROLE ${role}`);
  try {
    const v = (await db.query<{ v: boolean }>(`SELECT public.wall_approve_caption($1) AS v`, [id])).rows[0]!.v;
    await db.exec('RESET ROLE; RELEASE SAVEPOINT t');
    return v;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    return (e as Error).message;
  } finally {
    await setAuthUid(db, null);
    await claim('');
  }
}
const row = async (id: string) =>
  (await db.query<{ status: string; wall: boolean; hand: boolean; caption: string | null }>(
    `SELECT m.status, m.wall_eligible AS wall, (m.reviewed_by_couple_at IS NOT NULL) AS hand, f.caption_text AS caption
       FROM public.photo_messages m LEFT JOIN public.wall_feed f ON f.source_id = m.source_id WHERE m.message_id = $1`, [id])).rows[0]!;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coordinator', 'helper', 'editor', 'guest', 'supplier', 'stranger'])
    uid[who] = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@flash.test`]);
  event = await one<string>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Flash', 'birthday', current_date + 30, 'day') RETURNING event_id AS v`);
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type)
     VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator'), ($1, $5, 'coordinator'), ($1, $6, 'guest')`,
    [event, uid.host, uid.coordinator, uid.helper, uid.editor, uid.guest],
  );
  for (const [who, role, areas] of [['coordinator', 'wedding_planner_external', { photos: 'edit' }], ['helper', 'viewer', { photos: 'view' }], ['editor', 'viewer', { photos: 'edit' }]] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [event, uid[who], role, JSON.stringify({ areas })],
    );
  const shop = await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'A Shop', 'Manila', ARRAY['photography']::text[]) RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  );
  await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'A Shop', 'photographer', 'contracted', $2)`, [event, shop]);
  guest = await one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, role, group_category) VALUES ($1, 'A', 'Guest', 'bride', 'guest', 'friends') RETURNING guest_id AS v`,
    [event],
  );
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('the server posts a clean Flash that is waiting, and nobody is written down as having reviewed it', async () => {
  const id = await message();
  assert.equal(await post('server', id), true);
  assert.deepEqual(await row(id), { status: 'approved', wall: true, hand: false, caption: 'Mabuhay!' });
  assert.equal(await post('server', id), false, 'and only once');
});

test('the couple’s own answers decide: switch off, hidden, turned down, held, taken back, a Story', async () => {
  for (const change of [`hide_from_wall = true`, `status = 'rejected'`, `moderation_state = 'flagged'`, `user_deleted_at = now()`, `voice_depth = 'story'`]) {
    const id = await message(change);
    const was = await row(id);
    assert.equal(await post('server', id), false, change);
    assert.deepEqual(await row(id), was, change);
  }
  const id = await message();
  await db.query(`UPDATE public.events SET kwento_flash_auto_wall = false WHERE event_id = $1`, [event]);
  assert.equal(await post('server', id), false, 'the switch is off');
  assert.equal((await row(id)).status, 'pending');
  assert.equal(await post('host', id), true, 'a host still posts it by hand');
  assert.deepEqual(await row(id), { status: 'approved', wall: true, hand: true, caption: 'Mabuhay!' });
  await db.query(`UPDATE public.events SET kwento_flash_auto_wall = true WHERE event_id = $1`, [event]);
});

test('people are asked as before', async () => {
  for (const who of ['guest', 'supplier', 'stranger', 'helper']) assert.match(String(await post(who, await message())), /not authorized/, who);
  assert.match(String(await post('nobody', await message())), /permission denied/, 'signed out');
  for (const who of ['host', 'coordinator', 'editor']) assert.equal(await post(who, await message()), true, who);
  assert.match(String(await post('host', await message(`moderation_state = 'flagged'`))), /not_clean/);
});

test('nothing already waiting is posted by the change itself, and the couple is told only of a post that worked', () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('20271403590418'))!), 'utf8');
  assert.equal(sql.match(/UPDATE public\.photo_messages/g)!.length, 1, 'inside the function only');
  assert.match(sql.split('AS $function$')[1]!.split('$function$')[0]!, /UPDATE public\.photo_messages/);
  const route = readFileSync(join(process.cwd(), 'app/api/papic/kwento/route.ts'), 'utf8');
  const posted = route.indexOf("rpc('wall_approve_caption'");
  assert.ok(posted > 0 && route.indexOf('if (posted !== true) return;') > posted);
  assert.ok(route.indexOf("type: 'kwento_flash_auto_walled'") > route.indexOf('if (posted !== true) return;'));
  assert.match(route, /logQueryError\('kwento flash auto-wall: post', postErr/);
});
