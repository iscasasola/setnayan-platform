/**
 * THE OTHER PARTS ARE WRITTEN BY WHO READS THEM (26 Dec 2026, migration 20271408436528): the Schedule, the Guest list, the
 * Hub and Photos. Every write is the direct one, as that person's own session; an update is tried without a condition, and
 * the rows are counted as the owner of the database. Then every door of a guest and of a phone, signed out, signed in, and
 * as a guest who also helps the hosts with every part Off.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS, DELEGATE_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

type Table = { part: string; t: string; row: () => string; set: string; is: string; may: string };
/** `row` is one row of the table; `may` is what its doors let a host's side do: a(dd) · c(hange) · r(emove). */
const TABLES: readonly Table[] = [
  { part: 'schedule', t: 'event_day_requests', row: () => `(event_id, origin, body) VALUES ('${event}', 'couple', 'Chairs')`, set: `status = 'resolved'`, is: `status = 'resolved'`, may: 'c' },
  { part: 'schedule', t: 'event_stage_notes', row: () => `(event_id, recipient_vendor_profile_id, body, author_user_id) VALUES ('${event}', '${id.shop}', 'Start', auth.uid())`, set: '', is: '', may: 'a' },
  { part: 'guest_list', t: 'guest_checkins', row: () => `(event_id, guest_id, method) VALUES ('${event}', '${id.guest}', 'manual_search')`, set: `method = 'nfc_tap'`, is: `method = 'nfc_tap'`, may: 'acr' },
  { part: 'guest_list', t: 'guest_souvenir_claims', row: () => `(event_id, guest_id, method) VALUES ('${event}', '${id.guest}', 'manual_search')`, set: `method = 'qr_scan'`, is: `method = 'qr_scan'`, may: 'acr' },
  { part: 'guest_list', t: 'guest_columns', row: () => `(event_id, guest_id, title, body_text, consent_captured_at) VALUES ('${event}', '${id.guest}', 'T', 'B', now())`, set: `status = 'rejected'`, is: `status = 'rejected'`, may: 'c' },
  { part: 'guest_list', t: 'guest_message_blocks', row: () => `(event_id, guest_id) VALUES ('${event}', '${id.guest}')`, set: 'event_id = event_id', is: 'true', may: 'ar' },
  { part: 'invitations', t: 'event_site_drafts', row: () => `(event_id, draft_json) VALUES ('${event}', '{}')`, set: `draft_json = '{"a":1}'`, is: `draft_json ? 'a'`, may: 'acr' },
  { part: 'invitations', t: 'invitation_widgets', row: () => `(event_id, widget_type, display_order) VALUES ('${event}', 'custom_6', 77)`, set: 'display_order = 99', is: 'display_order = 99', may: 'acr' },
  { part: 'invitations', t: 'event_editorial', row: () => `(event_id) VALUES ('${event}')`, set: `updated_at = '2020-01-01'`, is: `updated_at = '2020-01-01'`, may: 'acr' },
  { part: 'photos', t: 'photo_messages', row: () => `(event_id, source_table, source_id, guest_id, body_text, consent_captured_at) VALUES ('${event}', 'papic_guest_captures', gen_random_uuid(), '${id.guest}', 'Hi', now())`, set: `status = 'rejected'`, is: `status = 'rejected'`, may: 'c' },
  { part: 'photos', t: 'papic_missions', row: () => `(event_id, mission_type, source, prompt) VALUES ('${event}', 'prompt', 'couple', 'A hug')`, set: `prompt = 'Changed'`, is: `prompt = 'Changed'`, may: 'acr' },
  { part: 'photos', t: 'papic_mission_completions', row: () => `(event_id, mission_id, guest_id) VALUES ('${event}', '${id.mission}', '${id.guest}')`, set: `status = 'rejected'`, is: `status = 'rejected'`, may: 'c' },
  { part: 'photos', t: 'kwento_assignments', row: () => `(event_id, moment_key, assigned_guest_id) VALUES ('${event}', 'first_kiss', '${id.guest}')`, set: `moment_key = 'changed'`, is: `moment_key = 'changed'`, may: 'acr' },
  { part: 'photos', t: 'patiktok_source_clips', row: () => `(event_id, r2_object_key) VALUES ('${event}', 'k')`, set: `status = 'discarded'`, is: `status = 'discarded'`, may: 'ac' },
  { part: 'photos', t: 'wall_display_sessions', row: () => `(event_id, display_code) VALUES ('${event}', 'ABC123')`, set: `display_code = 'ZZZ999'`, is: `display_code = 'ZZZ999'`, may: 'acr' },
  { part: 'photos', t: 'live_studio_highlights', row: () => `(event_id) VALUES ('${event}')`, set: '', is: '', may: 'ar' },
  { part: 'photos', t: 'live_studio_overlay_settings', row: () => `(event_id) VALUES ('${event}')`, set: `updated_at = '2020-01-01'`, is: `updated_at = '2020-01-01'`, may: 'acr' },
  { part: 'photos', t: 'live_studio_roam_zones', row: () => `(event_id, zone_index, label) VALUES ('${event}', 7, 'Bar')`, set: `label = 'Changed'`, is: `label = 'Changed'`, may: 'acr' },
  { part: 'photos', t: 'panood_camera_operators', row: () => `(event_id, camera_index, claim_qr_token) VALUES ('${event}', 7, 'tok-row')`, set: `status = 'revoked'`, is: `status = 'revoked'`, may: 'acr' },
  { part: 'photos', t: 'panood_control_state', row: () => `(event_id) VALUES ('${event}')`, set: `updated_at = '2020-01-01'`, is: `updated_at = '2020-01-01'`, may: 'acr' },
  { part: 'photos', t: 'panood_moments', row: () => `(event_id, label) VALUES ('${event}', 'Vows')`, set: `label = 'Changed'`, is: `label = 'Changed'`, may: 'acr' },
  { part: 'photos', t: 'panood_screens', row: () => `(event_id, screen_index) VALUES ('${event}', 7)`, set: `status = 'offline'`, is: `status = 'offline'`, may: 'acr' },
  { part: 'photos', t: 'live_watch_venue_checks', row: () => `(event_id) VALUES ('${event}')`, set: '', is: '', may: 'a' },
];

/** What this person's own session leaves done, each try from a table that holds exactly one row (or none, to add one). */
async function does(who: string, x: Table): Promise<string> {
  const rows = `SELECT count(*) AS v FROM public.${x.t} WHERE event_id = '${event}'`;
  let out = '';
  for (const [k, write, count, done] of [
    ['a', `INSERT INTO public.${x.t} ${x.row()}`, rows, (n: number) => n > 0],
    ['c', `UPDATE public.${x.t} SET ${x.set}`, `${rows} AND ${x.is}`, (n: number) => n > 0],
    ['r', `DELETE FROM public.${x.t}`, rows, (n: number) => n === 0],
  ] as const) {
    if (k === 'c' && (!x.set || !x.may.includes('c'))) continue;
    await db.exec('SAVEPOINT t');
    await db.query(`DELETE FROM public.${x.t} WHERE event_id = '${event}'`);
    await setAuthUid(db, uid.host!);
    if (k !== 'a') await db.query(`INSERT INTO public.${x.t} ${x.row()}`);
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT w; SET LOCAL ROLE authenticated');
    try {
      await db.query(write);
      await db.exec('RESET ROLE');
    } catch (e) {
      assert.match((e as Error).message, /row-level security|permission denied/, `${who} · ${x.t} · ${k}`);
      await db.exec('ROLLBACK TO SAVEPOINT w');
    }
    await setAuthUid(db, null);
    if (done(Number(await one(count)))) out += k;
    await db.exec('ROLLBACK TO SAVEPOINT t');
  }
  return out;
}

const PLANNER = 'wedding_planner_external';
const OPEN = { ...COORDINATOR_AREAS, photos: 'edit' };
const PARTS = [...new Set(TABLES.map((x) => x.part))];

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  const user = async (who: string) => {
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.replace(/[^a-z]+/gi, '-')}@parts.test`]))!;
  };
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Parts', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 10, 'day') RETURNING event_id AS v`,
  ))!;
  const seat = async (who: string, role: string, areas: unknown, off: readonly string[]) => {
    await user(who);
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`, [event, uid[who], role, JSON.stringify({ areas, hosts_off: off })]);
  };
  for (const who of ['host', 'owner', 'guest', 'stranger']) await user(who);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'guest')`, [event, uid.host, uid.guest]);
  await seat('coordinator', PLANNER, OPEN, []);
  await seat('family helper', 'family_helper', OPEN, []);
  for (const part of PARTS) await seat(`${part} Off`, 'family_helper', { ...OPEN, [part]: null }, [part]);
  await seat('guest who helps, all Off', 'family_helper', Object.fromEntries(DELEGATE_AREAS.map((a) => [a, null])), DELEGATE_AREAS);
  id.shop = (await one<string>(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Band', 'Manila', ARRAY['band']::text[]) RETURNING vendor_profile_id AS v`, [uid.owner]))!;
  id.guest = (await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Gia', 'Guest', 'both', 'friends') RETURNING guest_id AS v`, [event]))!;
  id.mission = (await one<string>(`INSERT INTO public.papic_missions (event_id, mission_type, source, prompt) VALUES ($1, 'prompt', 'couple', 'A toast') RETURNING mission_id AS v`, [event]))!;
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('each part: the hosts, a coordinator and a helper write as before; a helper whose part is Off writes nothing', async () => {
  const wrong: string[] = [];
  const say = async (who: string, x: Table, want: string) => {
    const got = await does(who, x);
    if (got !== want) wrong.push(`${who} · ${x.t}: ${got || 'nothing'}, not ${want || 'nothing'}`);
  };
  for (const x of TABLES) {
    await db.exec(`SET CONSTRAINTS ALL IMMEDIATE; SAVEPOINT x; ALTER TABLE public.${x.t} DISABLE TRIGGER USER`);
    for (const who of ['host', 'coordinator', 'family helper']) await say(who, x, x.may);
    for (const who of [`${x.part} Off`, 'guest who helps, all Off', 'guest', 'stranger']) await say(who, x, '');
    await db.exec('ROLLBACK TO SAVEPOINT x');
  }
  assert.deepEqual(wrong, []);
});

/** Ask a door as this person, or signed out (null), then ask the owner of the database `check`. Undone after. */
async function door(who: string | null, role: 'anon' | 'authenticated' | 'service_role', ask: string, check: string): Promise<{ said: unknown; kept: boolean }> {
  await db.exec('SAVEPOINT d');
  await setAuthUid(db, who ? uid[who]! : null);
  await db.exec(`SET LOCAL ROLE ${role}`);
  const said = await one<unknown>(ask);
  await db.exec('RESET ROLE');
  const kept = (await one<boolean>(check, who ? [uid[who]] : [null]))!;
  await setAuthUid(db, null);
  await db.exec('ROLLBACK TO SAVEPOINT d');
  return { said, kept };
}

test('a guest’s doors: what a guest sends is kept, signed out, signed in, and when the guest also helps with every part Off', async () => {
  const capture = await one<string>(`INSERT INTO public.papic_guest_captures (event_id, guest_id) VALUES ($1, $2) RETURNING capture_id AS v`, [event, id.guest]);
  await db.query(`INSERT INTO public.wall_display_sessions (event_id, display_code, expires_at) VALUES ($1, 'WALL77', now() + interval '1 hour')`, [event]);
  const kept = (t: string, where: string) => `SELECT EXISTS (SELECT 1 FROM public.${t} WHERE event_id = '${event}' AND ${where}) AND ($1::uuid IS NULL OR TRUE) AS v`;
  const doors: ReadonlyArray<readonly [string, string, string]> = [
    ['a column', `SELECT (public.guest_submit_column('${id.guest}', 'My day', 'It rained.', 'clean')).status AS v`, kept('guest_columns', `title = 'My day'`)],
    ['a note on a photo', `SELECT (public.submit_photo_message('${id.guest}', 'papic_guest_captures', '${capture}', 'So happy', NULL, 'clean')).status AS v`, kept('photo_messages', `body_text = 'So happy'`)],
    ['a challenge done', `SELECT public.papic_complete_mission('${id.guest}', '${id.mission}', '${capture}') AS v`, kept('papic_mission_completions', `guest_id = '${id.guest}'`)],
    ['a message on the day', `SELECT public.guest_send_day_message('${id.guest}', '${event}', 'Where do I park?') AS v`, kept('event_day_requests', `body = 'Where do I park?'`)],
    ['a wall screen', `SELECT (public.wall_claim_display('${event}', 'wall77')).display_code AS v`, kept('wall_display_sessions', 'claimed_at IS NOT NULL')],
    ['an arrival', `INSERT INTO public.guest_checkins (event_id, guest_id, method) VALUES ('${event}', '${id.guest}', 'qr_scan') RETURNING method AS v`, kept('guest_checkins', `method = 'qr_scan'`)],
  ];
  // The server asks these for the guest, whoever is signed in on the phone.
  for (const [what, ask, check] of doors)
    for (const who of [null, 'guest', 'guest who helps, all Off'])
      assert.equal((await door(who, 'service_role', ask, check)).kept, true, `${what} · ${who ?? 'signed out'}`);
  // None of these tables takes a guest's own direct write, as before (the test above; and signed out, here).
  for (const x of TABLES) {
    await db.exec('SAVEPOINT o; SET LOCAL ROLE anon');
    const n = await db.query(`INSERT INTO public.${x.t} ${x.row()}`).then((r) => r.affectedRows ?? 1, () => 0);
    await db.exec('ROLLBACK TO SAVEPOINT o');
    assert.equal(n, 0, `${x.t} · signed out`);
  }
});

test('a phone’s doors: the camera is claimed and keeps beating; its holder keeps their own row and no other', async () => {
  await db.query(`INSERT INTO public.panood_camera_operators (event_id, camera_index, claim_qr_token) VALUES ($1, 1, 'tok-one'), ($1, 2, 'tok-two')`, [event]);
  const mine = `SELECT EXISTS (SELECT 1 FROM public.panood_camera_operators WHERE claim_qr_token = 'tok-one' AND claimer_user_id = $1::uuid) AS v`;
  const claim = `SELECT public.panood_claim_camera('tok-one')->>'status' AS v`;
  assert.equal(await one(`SELECT has_function_privilege('anon', 'public.panood_claim_camera(text)', 'EXECUTE') AS v`), false, 'a phone signs in as a visitor first');
  for (const who of ['stranger', 'guest', 'guest who helps, all Off', 'photos Off']) assert.deepEqual(await door(who, 'authenticated', claim, mine), { said: 'claimed', kept: true }, who);
  // The page writes through the two functions. A direct change reaches the holder's own row where it did before, and no other.
  for (const [who, own] of [['guest who helps, all Off', 'live'], ['photos Off', 'offline']] as const) {
    await db.exec('SAVEPOINT c');
    await setAuthUid(db, uid[who]!);
    await db.exec('SET LOCAL ROLE authenticated');
    await db.query(claim);
    assert.equal(await one(`SELECT public.panood_camera_heartbeat('tok-one')->>'status' AS v`), 'beating', who);
    await db.query(`UPDATE public.panood_camera_operators SET status = 'offline'`);
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
    assert.equal(await one(`SELECT string_agg(claim_qr_token || ' ' || status, ', ' ORDER BY camera_index) AS v FROM public.panood_camera_operators WHERE event_id = $1`, [event]), `tok-one ${own}, tok-two open`, who);
    await db.exec('ROLLBACK TO SAVEPOINT c');
  }
});
