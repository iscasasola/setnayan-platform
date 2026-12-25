/**
 * 🔑 THE HUB AND THE MOOD BOARD CAN BE OFF — against the REPLAYED schema, counting real rows as each person through a real
 * `authenticated` session (migration 20271403608614).
 *
 *   1 · a supplier: View opens the part’s rows, Off closes them, and one part never moves the other;
 *   2 · a helper: a saved Off closes; a part nobody set, and a seat with no list of parts, close nothing;
 *   3 · the hosts and the booked coordinator read what they read before, and Off never opens a write.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
const W = { event: '', host: '', supplier: '', coordinator: '', helper: '' };
const FLAGS = { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false };

const ROWS = {
  invitations: `SELECT count(*)::int AS n FROM public.invitation_widgets WHERE event_id = $1`,
  mood_board: `SELECT count(*)::int AS n FROM public.event_inspiration_assets WHERE event_id = $1`,
} as const;
type Part = keyof typeof ROWS;
const PARTS = Object.keys(ROWS) as Part[];

async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
}
async function as<T>(uid: string, sql: string, params: unknown[]): Promise<{ rows: T[]; error: string | null }> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return { rows: (await db.query<T>(sql, params)).rows, error: null };
  } catch (e) {
    return { rows: [], error: (e as Error).message };
  } finally {
    await reset();
  }
}
async function reads(uid: string, part: Part): Promise<boolean> {
  const r = await as<{ n: number }>(uid, ROWS[part], [W.event]);
  assert.equal(r.error, null, `the read itself failed: ${r.error}`);
  return r.rows[0]!.n > 0;
}
async function newUser(email: string): Promise<string> {
  return (await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [email],
  )).rows[0]!.id;
}
async function shop(uid: string, name: string, services: string[], category: string): Promise<void> {
  const id = (await db.query<{ v: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', $3::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`, [uid, name, services],
  )).rows[0]!.v;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id)
     VALUES ($1, $2, $3::public.vendor_category, 'contracted', $4)`, [W.event, name, category, id],
  );
}
async function seat(uid: string, role: string, areas: Record<string, string | null> | null, hosts_off?: string[]): Promise<void> {
  await db.query(
    `INSERT INTO public.event_moderators (event_id, role_subtype, permissions_json, invited_by_user_id, user_id, accepted_at)
     VALUES ($1, $2, $3::jsonb, $4, $5, now())
     ON CONFLICT (event_id, user_id) DO UPDATE SET permissions_json = EXCLUDED.permissions_json, role_subtype = EXCLUDED.role_subtype`,
    [W.event, role, JSON.stringify(areas ? { ...FLAGS, areas, hosts_off } : FLAGS), W.host, uid],
  );
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  for (const who of ['host', 'supplier', 'coordinator', 'helper'] as const) W[who] = await newUser(`${who}@off.test`);
  W.event = (await db.query<{ e: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Off', 'birthday') RETURNING event_id AS e`)).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, joined_via) VALUES ($1, $2, 'couple', 'created_event')`, [W.event, W.host]);
  await shop(W.supplier, 'Shots by Ben', ['photographer'], 'photographer');
  await shop(W.coordinator, 'Planned by Ana', ['planner_coordinator'], 'planner_coordinator');
  await db.query(`INSERT INTO public.invitation_widgets (event_id, widget_type, display_order) VALUES ($1, 'greeting', 0) ON CONFLICT DO NOTHING`, [W.event]);
  await db.query(
    `INSERT INTO public.event_inspiration_assets
       (event_id, slot_key, slot_position, source_kind, image_url, sampled_hex_1, sampled_hex_2, sampled_hex_3, sampled_hex_4, sampled_hex_5, sampled_hex_6)
     SELECT $1, slot_key, 1, 'file_upload', 'https://example.test/a.jpg', '#AABBCC', '#AABBCC', '#AABBCC', '#AABBCC', '#AABBCC', '#AABBCC'
       FROM public.inspiration_parts ORDER BY sort_order LIMIT 1`, [W.event],
  );
  await db.query(`INSERT INTO public.event_site_drafts (event_id, draft_json) VALUES ($1, '{"v":1}')`, [W.event]);
  for (const p of PARTS) assert.equal(await reads(W.host, p), true, `nothing seeded behind ${p}`);
});
after(async () => {
  await reset();
  await db?.close?.();
});

test('1 · a supplier reads a part only while it is open, and one part never moves the other', async () => {
  for (const part of PARTS) {
    const other = PARTS.find((p) => p !== part)!;
    await seat(W.supplier, 'wedding_planner_external', { [part]: 'view', [other]: null });
    assert.equal(await reads(W.supplier, part), true, `${part} on View`);
    assert.equal(await reads(W.supplier, other), false, `${other} on Off`);
  }
  await seat(W.supplier, 'wedding_planner_external', { schedule: 'view' });
  for (const part of PARTS) assert.equal(await reads(W.supplier, part), false, `${part} was never opened`);
});

test('2 · a helper: a part a host pressed Off closes; a part with no level closes nothing by itself', async () => {
  for (const part of PARTS) {
    const other = PARTS.find((p) => p !== part)!;
    await seat(W.helper, 'viewer', { guest_list: 'view', [part]: null, [other]: null }, [part]);
    assert.equal(await reads(W.helper, part), false, `${part} pressed Off`);
    assert.equal(await reads(W.helper, other), true, `${other} has no level, and no host pressed Off`);
    await seat(W.helper, 'family_helper', { photos: 'view', [part]: null });
    assert.equal(await reads(W.helper, part), true, `${part} saved empty by an earlier write`);
    // Opened again by any other door: what the seat holds now wins over an older press.
    await seat(W.helper, 'viewer', { guest_list: 'view', [part]: 'view' }, [part]);
    assert.equal(await reads(W.helper, part), true, `${part} back on View`);
  }
  await seat(W.helper, 'viewer', null);
  for (const part of PARTS) assert.equal(await reads(W.helper, part), true, 'a seat with no list of parts');
});

test('the Hub’s draft is read by whoever the Hub is open to', async () => {
  const draft = async (uid: string) => (await as(uid, `SELECT event_id FROM public.event_site_drafts WHERE event_id = $1`, [W.event])).rows.length;
  await seat(W.coordinator, 'wedding_planner_external', { guest_list: 'edit', invitations: 'edit' });
  for (const [level, want] of [['view', 1], [null, 0]] as const) {
    await seat(W.supplier, 'wedding_planner_external', { schedule: 'view', invitations: level });
    await seat(W.helper, 'viewer', { schedule: 'view', invitations: level }, level ? [] : ['invitations']);
    assert.equal(await draft(W.supplier), want, `a supplier, ${level}`);
    assert.equal(await draft(W.helper), want, `a helper, ${level}`);
    assert.equal(await draft(W.coordinator), 1);
    assert.equal(await draft(W.host), 1);
  }
});

test('3 · the hosts and the booked coordinator read what they read, and Off opens no write', async () => {
  await seat(W.coordinator, 'wedding_planner_external', { guest_list: 'edit', invitations: 'edit', mood_board: 'edit' });
  for (const part of PARTS) {
    assert.equal(await reads(W.coordinator, part), true, `the coordinator: ${part}`);
    assert.equal(await reads(W.host, part), true, `the host: ${part}`);
  }
  for (const [uid, role] of [[W.supplier, 'wedding_planner_external'], [W.helper, 'viewer']] as const) {
    await seat(uid, role, { invitations: null, mood_board: null }, [...PARTS]);
    const block = await as(uid, `INSERT INTO public.invitation_widgets (event_id, widget_type, display_order) VALUES ($1, 'story', 9) RETURNING widget_id`, [W.event]);
    assert.ok(block.error, `${role} wrote an invitation block`);
    const photo = await as(uid, `UPDATE public.event_inspiration_assets SET image_url = 'x' WHERE event_id = $1 RETURNING event_id`, [W.event]);
    assert.equal(photo.rows.length, 0, `${role} changed a board photo`);
  }
});
