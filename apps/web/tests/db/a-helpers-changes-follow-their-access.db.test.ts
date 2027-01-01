/**
 * A HELPER'S CHANGES FOLLOW THE ACCESS THE HOSTS SET — on every table and in every function that admits a seat.
 *
 *   1 · seven tables, each person INSERTs and UPDATEs: the hosts and a coordinator write; a helper who only views, a
 *       coordinator set to Limited, and a helper with Edit elsewhere do not (`invitations` opens the Hub's two tables);
 *   2 · ten functions, each person calls: the same answer, by the area the function belongs to;
 *   3 · the guest's own answer to a photo challenge and the server still write;
 *   4 · THE WHOLE SCHEMA: a writable table, or a function that changes something, that admits a seat must ask the
 *       level — or be named below with the reason it does not.
 *
 * Run (from apps/web): npx tsx --test tests/db/a-helpers-changes-follow-their-access.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const uid: Record<string, string> = {};
const id: Record<string, string> = {};

const VIEW = { guest_list: 'view', seat_plan: 'view', schedule: 'view', vendors: 'view', invitations: 'view', mood_board: 'view', budget: 'view', photos: 'view' };
const SEATS: Record<string, { kind: string; perms: object }> = {
  // The event's maker holds a seat too (wedding onboarding writes it).
  host: { kind: 'co_host', perms: { edit_all: true } },
  coordinator: { kind: 'wedding_planner_external', perms: { edit_all: true, areas: { ...VIEW, vendors: 'edit', mood_board: 'edit', invitations: 'edit', photos: null } } },
  limited: { kind: 'wedding_planner_external', perms: { edit_all: false, areas: VIEW, access_level: 'limited' } },
  views: { kind: 'viewer', perms: { areas: VIEW } },
  // Edit on what a helper can be given; photos and papers are not among them.
  edits: { kind: 'viewer', perms: { areas: { ...VIEW, vendors: 'edit', mood_board: 'edit' } } },
  editsTheHub: { kind: 'viewer', perms: { areas: { ...VIEW, invitations: 'edit' } } },
};

/** A helper with Edit on every part but one, or on none; a helper who edits all; a coordinator the hosts switched Off. */
const PARTS = Object.keys(VIEW).concat('payments');
const without = (...off: string[]) => ({ areas: Object.fromEntries(PARTS.map((p) => [p, off.includes(p) ? null : 'edit'])), hosts_off: off });
const HELPERS: Record<string, { kind: string; perms: object }> = {
  'edits all': { kind: 'family_helper', perms: without() },
  ...Object.fromEntries(['photos', 'mood_board', 'vendors', 'guest_list', 'schedule', 'invitations'].map((p) => [`${p} Off`, { kind: 'family_helper', perms: without(p) }])),
  'all Off': { kind: 'family_helper', perms: without(...PARTS) },
  'coordinator, all Off': { kind: 'wedding_planner_external', perms: without(...PARTS) },
};

const one = async <T>(sql: string, p: unknown[] = []) => ((await db.query<{ v: T }>(sql, p)).rows[0]?.v ?? null) as T;

/** Do `fn` as `who`, then put everything back. */
async function as<T>(who: string, fn: () => Promise<T>): Promise<T | string> {
  await db.exec('SAVEPOINT press');
  await setAuthUid(db, uid[who] ?? null);
  const role = who === 'server' ? 'service_role' : 'authenticated';
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try {
    return await fn();
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT press');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const n of ['supplier', 'guest', 'stranger', ...Object.keys(SEATS), ...Object.keys(HELPERS)])
    uid[n] = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${n.toLowerCase().replace(/[^a-z]+/g, '-')}@helper-access.test`]);
  id.shop = await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  );
  id.event = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Helpers', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'guest')`, [id.event, uid.host, uid.guest]);
  for (const [n, s] of Object.entries({ ...SEATS, ...HELPERS }))
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [id.event, uid[n], s.kind, JSON.stringify(s.perms)],
    );
  id.guestRow = await one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role) VALUES ($1, 'Lola', 'Test', 'both', 'family', 'guest') RETURNING guest_id AS v`,
    [id.event],
  );
  id.booking = await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'photographer', 'The Shop', 'contracted', $2) RETURNING vendor_id AS v`,
    [id.event, id.shop],
  );
  id.mission = await one<string>(
    `INSERT INTO public.papic_missions (event_id, mission_type, prompt, source, approved, is_active, vendor_id) VALUES ($1, 'prompt', 'Smile', 'vendor', false, true, $2) RETURNING mission_id AS v`,
    [id.event, id.booking],
  );
  id.capture = await one<string>(`INSERT INTO public.papic_guest_captures (event_id, guest_id) VALUES ($1, $2) RETURNING capture_id AS v`, [id.event, id.guestRow]);
  id.message = await one<string>(
    `INSERT INTO public.photo_messages (event_id, source_table, source_id, guest_id, body_text, consent_captured_at, moderation_state)
     VALUES ($1, 'papic_guest_captures', $2, $3, 'Hello', now(), 'clean') RETURNING message_id AS v`,
    [id.event, id.capture, id.guestRow],
  );
  id.handover = await one<string>(`INSERT INTO public.booking_handovers (event_vendor_id, event_id, kind) VALUES ($1, $2, 'note') RETURNING handover_id AS v`, [id.booking, id.event]);
  const part = (key: string, state: string, reopen: string | null) =>
    one<string>(
      `INSERT INTO public.moodboard_part_finalizations (event_id, part_id, vendor_id, design_snapshot, state, agreed_at, reopen_state)
       VALUES ($1, $2, $3, '{}'::jsonb, $4, CASE WHEN $4 = 'agreed' THEN now() END, $5) RETURNING finalization_id AS v`,
      [id.event, key, id.booking, state, reopen],
    );
  id.asked = await part('room:aisle', 'pending', null);
  id.agreed = await part('room:stage', 'agreed', null);
  id.reopening = await part('room:tables', 'agreed', 'pending');
});
after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

type TableCase = { insert: [string, unknown[]] | null; set: string; hub?: true };
const TABLES = (): Record<string, TableCase> => ({
  event_editorial: { insert: [`(event_id) VALUES ($1)`, []], set: 'updated_at = now()' },
  event_paperwork: { insert: [`(event_id, document_type) VALUES ($1, 'marriage_license')`, []], set: 'updated_at = now()' },
  event_meaningful_dates: { insert: [`(event_id, meaningful_date, kind) VALUES ($1, '2020-01-01', 'honor')`, []], set: `kind = 'birthday'` },
  invitation_widgets: { insert: [`(event_id, widget_type, display_order) VALUES ($1, 'countdown', 99)`, []], set: 'display_order = display_order', hub: true },
  event_site_drafts: { insert: [`(event_id, draft_json) VALUES ($1, '{}'::jsonb)`, []], set: 'draft_json = draft_json', hub: true },
  // The hosts decide these two; nobody on their side adds a row through a session.
  papic_mission_completions: { insert: null, set: `status = 'rejected'` },
  editorial_vendor_media: { insert: null, set: `status = 'rejected'` },
});

/** A row in `t` to change, written by the database owner. */
async function seed(t: string) {
  if (t === 'papic_mission_completions')
    return db.query(`INSERT INTO public.${t} (event_id, mission_id, guest_id) VALUES ($1, $2, $3)`, [id.event, id.mission, id.guestRow]);
  if (t === 'editorial_vendor_media')
    return db.query(`INSERT INTO public.${t} (event_id, vendor_profile_id, media_type, still_r2_key) VALUES ($1, $2, 'photo', 'x/y.jpg')`, [id.event, id.shop]);
  const [sql, args] = TABLES()[t]!.insert!;
  if (!(await one<boolean>(`SELECT EXISTS (SELECT 1 FROM public.${t} WHERE event_id = $1) AS v`, [id.event])))
    await db.query(`INSERT INTO public.${t} ${sql}`, [id.event, ...args]);
}

test('seven tables: hosts and a coordinator write; a helper only where the hosts gave them Edit', async () => {
  for (const [t, c] of Object.entries(TABLES())) {
    for (const who of Object.keys(SEATS)) {
      const may = ['host', 'coordinator'].includes(who) || (c.hub === true && who === 'editsTheHub');
      if (c.insert) {
        const got = await as(who, () => db.query(`INSERT INTO public.${t} ${c.insert![0]}`, [id.event, ...c.insert![1]]).then(() => 'ok'));
        // The row policy is asked before the unique key: a duplicate on a table the event already fills was let through.
        if (may) assert.match(String(got), /^ok$|duplicate key/, `${t} INSERT ${who}`);
        else assert.match(String(got), /row-level security/, `${t} INSERT ${who}`);
      }
      await db.exec('SAVEPOINT row');
      await seed(t);
      const n = await as(who, () => db.query(`UPDATE public.${t} SET ${c.set} WHERE event_id = $1`, [id.event]).then((r) => (r.affectedRows ?? 0) > 0));
      // A coordinator holds the update on a shop's story photos but no read, so a session of theirs changes none.
      assert.equal(n, may && !(t === 'editorial_vendor_media' && who === 'coordinator'), `${t} UPDATE ${who}`);
      await db.exec('ROLLBACK TO SAVEPOINT row');
    }
  }
});

test('ten functions: the same answer, by the area each belongs to', async () => {
  const calls: Array<{ fn: string; area: 'photos' | 'mood_board' | 'vendors'; args: unknown[] }> = [
    { fn: 'wall_retract', area: 'photos', args: ['papic_guest_captures', id.capture] },
    { fn: 'wall_unhide', area: 'photos', args: ['papic_guest_captures', id.capture] },
    { fn: 'wall_approve_caption', area: 'photos', args: [id.message] },
    { fn: 'wall_clear_caption', area: 'photos', args: [id.message] },
    { fn: 'papic_review_vendor_challenge', area: 'photos', args: [id.mission, true] },
    { fn: 'request_part_finalization', area: 'mood_board', args: [id.event, 'room:entrance', id.booking, '{}'] },
    { fn: 'request_part_reopen', area: 'mood_board', args: [id.agreed] },
    { fn: 'cancel_part_finalization_request', area: 'mood_board', args: [id.asked] },
    { fn: 'cancel_part_reopen_request', area: 'mood_board', args: [id.reopening] },
    { fn: 'acknowledge_handover', area: 'vendors', args: [id.handover] },
  ];
  for (const { fn, area, args } of calls) {
    const call = (who: string) =>
      as(who, async () => (await db.query<{ v: unknown }>(`SELECT public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) AS v`, args)).rows[0]!.v);
    for (const who of ['supplier', 'guest', 'stranger', ...Object.keys(SEATS), ...Object.keys(HELPERS)]) {
      const got = await call(who);
      const may = ['host', 'coordinator'].includes(who) || (who in HELPERS && !who.endsWith('all Off') && who !== `${area} Off`) || (who === 'edits' && area !== 'photos');
      if (!may) assert.match(String(got), /refused: (not_your_event|not authorized)/, `${fn} ${who}: ${JSON.stringify(got)}`);
      else assert.ok(got === true || (got as { status?: string }).status === 'ok', `${fn} ${who}: ${JSON.stringify(got)}`);
    }
  }
});

test('the photo board, the family links and a call time follow their part too', async () => {
  const hosts = ['host', 'coordinator', 'edits all'];
  const others = Object.keys(HELPERS).filter((w) => w !== 'edits all' && !w.endsWith('all Off'));
  const refusedTo = (part: string) => [`${part} Off`, 'all Off', 'coordinator, all Off', 'supplier', 'guest', 'stranger'];

  // The board is built when the page or a guest's camera opens; the server builds it with nobody signed in.
  for (const fn of ['ensure_papic_board', 'ensure_papic_auto_missions']) {
    const call = (who: string) => as(who, async () => (await db.query<{ v: number }>(`SELECT public.${fn}($1) AS v`, [id.event])).rows[0]!.v);
    for (const who of [...hosts, 'views', ...others.filter((w) => w !== 'photos Off')]) assert.equal(typeof (await call(who)), 'number', `${fn} ${who}`);
    for (const who of refusedTo('photos')) assert.match(String(await call(who)), /refused: not authorized/, `${fn} ${who}`);
  }
  assert.equal(typeof (await as('server', async () => (await db.query<{ v: number }>(`SELECT public.ensure_papic_board($1) AS v`, [id.event])).rows[0]!.v)), 'number', 'a guest’s board');

  // A birthday has no family links to make, so 0 is the answer of somebody who was let through.
  const links = (who: string) => as(who, async () => (await db.query<{ v: number }>(`SELECT public.generate_event_connections($1) AS v`, [id.event])).rows[0]!.v);
  for (const who of [...hosts, 'limited', ...others.filter((w) => w !== 'guest_list Off')]) assert.equal(await links(who), 0, `links ${who}`);
  for (const who of [...refusedTo('guest_list'), 'views']) assert.match(String(await links(who)), /refused: only the event's hosts/, `links ${who}`);

  await db.exec('SAVEPOINT call_time');
  await db.query(`INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, responsible_vendor_ids) SELECT $1, 'Portraits', b.block_type, now() + interval '60 days', ARRAY[$2]::uuid[] FROM (SELECT (enum_range(NULL::public.schedule_block_type))[1] AS block_type) b`, [id.event, id.booking]);
  const told = (who: string) => as(who, async () => (await db.query<{ v: boolean }>(`SELECT public.chat_call_time_for($1, $2) IS NOT NULL AS v`, [id.event, id.shop])).rows[0]!.v);
  for (const who of [...hosts, 'views', 'supplier', ...others.filter((w) => w !== 'schedule Off')]) assert.equal(await told(who), true, `call time ${who}`);
  for (const who of refusedTo('schedule').filter((w) => w !== 'supplier')) assert.equal(await told(who), false, `call time ${who}`);
  await db.exec('ROLLBACK TO SAVEPOINT call_time');
});

test('a helper whose Suppliers part is Off does not write in a supplier chat; the shop and the others do', async () => {
  await db.exec('SAVEPOINT chat');
  const thread = await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id) VALUES ($1, $2) RETURNING thread_id AS v`, [id.event, id.shop]);
  const may = (who: string) => as(who, async () => (await db.query<{ v: boolean }>(`SELECT public.chat_may_write($1) AS v`, [thread])).rows[0]!.v);
  for (const who of ['host', 'coordinator', 'edits', 'edits all', 'photos Off', 'supplier']) assert.equal(await may(who), true, who);
  for (const who of ['vendors Off', 'all Off', 'coordinator, all Off', 'views']) assert.equal(await may(who), false, who);
  await db.exec('ROLLBACK TO SAVEPOINT chat');
});

test('a shop’s story photos: decided by who may open the Hub, also by an update with no condition', async () => {
  await db.exec('SAVEPOINT story');
  await seed('editorial_vendor_media');
  const left = async (who: string) => {
    await db.exec('SAVEPOINT s');
    await setAuthUid(db, uid[who]!);
    await db.exec('SET LOCAL ROLE authenticated');
    await db.query(`UPDATE public.editorial_vendor_media SET status = 'rejected'`);
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
    const n = await one<number>(`SELECT count(*)::int AS v FROM public.editorial_vendor_media WHERE event_id = $1 AND status = 'rejected'`, [id.event]);
    await db.exec('ROLLBACK TO SAVEPOINT s');
    return n;
  };
  for (const who of ['host', 'coordinator', 'edits all', 'photos Off']) assert.equal(await left(who), 1, who);
  for (const who of ['invitations Off', 'all Off', 'coordinator, all Off', 'views', 'guest', 'stranger']) assert.equal(await left(who), 0, who);
  await db.exec('ROLLBACK TO SAVEPOINT story');
});

test('the server still records a photo challenge answer, and a shop keeps its own story photos', async () => {
  assert.equal(
    await as('server', () => db.query(`INSERT INTO public.papic_mission_completions (event_id, mission_id, guest_id) VALUES ($1, $2, $3)`, [id.event, id.mission, id.guestRow]).then(() => 'ok')),
    'ok',
  );
  // A shop whose owner is also a helper on the event still keeps its own rows.
  await db.exec('SAVEPOINT own_shop');
  await seed('editorial_vendor_media');
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [id.shop, uid.supplier]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'viewer', now(), $3::jsonb)`,
    [id.event, uid.supplier, JSON.stringify({ areas: VIEW })],
  );
  assert.equal(await as('supplier', async () => (await db.query<{ v: boolean }>(`SELECT public.is_limited_helper($1) AS v`, [id.event])).rows[0]!.v), true);
  // …by removing them; adding and changing go through the page's own save (20271403211000).
  assert.equal(await as('supplier', () => db.query(`DELETE FROM public.editorial_vendor_media WHERE event_id = $1`, [id.event]).then((r) => r.affectedRows)), 1);
  await db.exec('ROLLBACK TO SAVEPOINT own_shop');
});

// ── THE WHOLE SCHEMA ────────────────────────────────────────────────────────────────────────────────────────────

/** A table a seat may write without a level being asked, and why that is right. A new line needs a reason, not a wish. */
const TABLE_EXCEPTIONS: Record<string, string> = {
  'chat_messages.INSERT': 'who may write in a chat is the chat’s own rule (current_thread_ids), kept with the chats',
  'event_day_requests.INSERT': 'the arm is the BOOKED coordinator shop asking the hosts, who approve it',
  'event_schedule_suggestions.INSERT': 'current_user_may_ask_supplier asks for The Day at Edit itself',
};

/**
 * These read a seat and admit nobody through it: they say which clients of a SHOP a person on its team works. Only
 * somebody on the team is answered, and what the shop may write is the shop's own rule.
 */
const SHOP_QUESTIONS = ['clients_given_to_me'];

/** A function that changes something for a seat without asking its level, and why that is right. */
const FUNCTION_EXCEPTIONS: Record<string, string> = {
  apply_colour_change: 'needs the hosts’ own colour grant for that person',
  ask_hosts_for_more_access: 'asks the hosts for access; it changes nothing',
  booking_end_decide: 'Setnayan’s admins only; a seat on the event is named to turn away an admin who is a side of it',
  chat_blocker_shown: 'notes that a card was shown to the reader',
  chat_group_open: 'the event’s group chats, open to the hosts and their coordinator',
  chat_group_open_role: 'the event’s group chats, open to the hosts and their coordinator',
  crew_request_schedule_move: 'a crew pass asks the hosts; nothing moves until they agree',
  crew_request_schedule_skip: 'a crew pass asks the hosts; nothing moves until they agree',
  ensure_papic_auto_missions: 'fills the standard photo board; it takes no choice, and is refused where Photos is Off',
  ensure_papic_board: 'fills the standard photo board; it takes no choice, and is refused where Photos is Off',
  expire_lapsed_quotes: 'marks quotes past their own Valid until, whoever reads them first',
  host_agree_coordinator_access: 'the hosts only (current_couple_event_ids)',
  hosts_leave_supplier: 'the hosts only (current_couple_event_ids)',
  hosts_still_have_supplier: 'the hosts only (current_couple_event_ids)',
  set_coordinator_colour_access: 'the hosts only (colour_access_caller_is_couple)',
  set_supplier_where: 'the hosts only (current_couple_event_ids)',
  supplier_scan_ready: 'the booked shop’s own scanner',
  trusted_circle_vendor_signal: 'the reader’s own circle, no event change',
};

const LEVEL = 'is_limited_helper|moderator_area_level|current_moderator_area_levels|helper_may_change|may_answer_quotes|may_propose_price';

test('every writable table that admits a seat asks its level, or is named with a reason', async () => {
  const { rows } = await db.query<{ v: string }>(`
    WITH RECURSIVE f AS (
      SELECT p.proname AS n, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') AS s FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.prorettype <> 'trigger'::regtype
         AND p.proname <> ALL ('{${SHOP_QUESTIONS.join(',')}}'::text[])
    ), seat AS (
      SELECT n FROM f WHERE s ~ 'event_moderators|''coordinator'''
      UNION SELECT f.n FROM f JOIN seat ON f.s ~ ('\\m' || seat.n || '\\s*\\(')
    ), pol AS (
      SELECT c.relname::text AS t, k.cmd,
             coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') AS x
        FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid AND c.relnamespace = 'public'::regnamespace
        CROSS JOIN (VALUES ('a', 'INSERT'), ('w', 'UPDATE'), ('d', 'DELETE')) AS k(ch, cmd)
       WHERE p.polpermissive AND (p.polcmd::text = k.ch OR p.polcmd = '*')
         AND (p.polroles = '{0}' OR 'authenticated'::regrole = ANY (p.polroles))
         AND (has_table_privilege('authenticated', c.oid, k.cmd) OR (k.cmd <> 'DELETE' AND has_any_column_privilege('authenticated', c.oid, k.cmd)))
    )
    SELECT DISTINCT pol.t || '.' || pol.cmd AS v FROM pol
     WHERE (pol.x ~ 'event_moderators|coordinator' OR EXISTS (SELECT 1 FROM seat WHERE pol.x ~ ('\\m' || seat.n || '\\(')))
       AND pol.x !~ '${LEVEL}'
       AND NOT EXISTS (
         SELECT 1 FROM pg_policies r WHERE r.schemaname = 'public' AND r.tablename = pol.t AND r.permissive = 'RESTRICTIVE'
            AND r.cmd IN (pol.cmd, 'ALL') AND coalesce(r.qual, '') || coalesce(r.with_check, '') ~ 'is_limited_helper')
     ORDER BY 1`);
  assert.deepEqual(rows.map((r) => r.v), Object.keys(TABLE_EXCEPTIONS).sort());
});

test('every function that changes something for a seat asks its level, or is named with a reason', async () => {
  const { rows } = await db.query<{ v: string }>(`
    SELECT DISTINCT p.proname AS v
      FROM pg_proc p CROSS JOIN LATERAL (SELECT regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') AS s) b
     WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND p.provolatile = 'v' AND p.prorettype <> 'trigger'::regtype
       AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
       AND b.s ~ 'event_moderators|current_moderator_event_ids|current_couple_or_coordinator_event_ids|current_event_ids|coordinator|is_event_member'
       AND b.s !~ '${LEVEL}'
     ORDER BY 1`);
  assert.deepEqual(rows.map((r) => r.v), Object.keys(FUNCTION_EXCEPTIONS).sort());
});

/**
 * The functions that ask through somebody else's question, or by no level at all, are the ones a part's Off can miss.
 * Each is called above with its part Off. A new one belongs in that call, then here; or in FUNCTION_EXCEPTIONS.
 */
const CALLED_WITH_THE_PART_OFF = [
  'acknowledge_handover', 'cancel_part_finalization_request', 'cancel_part_reopen_request', 'ensure_papic_auto_missions', 'ensure_papic_board',
  'papic_review_vendor_challenge', 'request_part_finalization', 'request_part_reopen', 'wall_approve_caption', 'wall_clear_caption', 'wall_retract', 'wall_unhide',
];

/** The hosts alone: no seat gets past the first line (current_couple_event_ids). */
const THE_COUPLE_ONLY = ['hosts_leave_supplier', 'hosts_still_have_supplier', 'work_credit_host', 'work_credit_price'];

/** Of no part, so no part opens it to a helper: called by each kind of helper in event-group-chats-and-a-private-line-to-several. */
const OF_NO_PART = ['chat_group_add'];

test('every function that changes something for a seat without naming a level itself is called with the part Off', async () => {
  const { rows } = await db.query<{ v: string }>(`
    SELECT DISTINCT p.proname AS v
      FROM pg_proc p CROSS JOIN LATERAL (SELECT regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') AS s) b
     WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND p.provolatile = 'v' AND p.prorettype <> 'trigger'::regtype
       AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
       AND b.s ~ 'event_moderators|current_moderator_event_ids|current_couple_or_coordinator_event_ids|current_event_ids|coordinator|is_event_member|helper_may_change|is_limited_helper'
       AND b.s !~ 'moderator_area_level|current_moderator_area_levels|may_answer_quotes|may_propose_price'
     ORDER BY 1`);
  assert.deepEqual(rows.map((r) => r.v).filter((f) => !THE_COUPLE_ONLY.includes(f) && !OF_NO_PART.includes(f)).filter((f) => !(f in FUNCTION_EXCEPTIONS) || CALLED_WITH_THE_PART_OFF.includes(f)), CALLED_WITH_THE_PART_OFF);
});

test('the migrations can run twice', async () => {
  const dir = join(process.cwd(), '..', '..', 'supabase', 'migrations');
  for (const name of ['_a_helpers_changes_follow_their_access.sql', '_a_part_that_is_off_is_not_changed_by_a_function.sql']) {
    const file = readdirSync(dir).find((f) => f.endsWith(name));
    assert.ok(file, name);
    await db.exec(readFileSync(join(dir, file), 'utf8'));
  }
});
