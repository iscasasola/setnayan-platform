/**
 * a-saved-plan-moves.db.test.ts — `move_my_saved_plan(p_from, p_to)`: a plan made without an account goes to the account
 * its maker signs in to (…380). Against the REPLAYED schema.
 *
 *   · every column that would be deleted with the maker's old account is on one of the two lists below, with a reason;
 *     a new one makes this red until somebody decides;
 *   · what moves is there afterwards, also after the 30-day clean-up did what it does to the old account;
 *   · refused, with nothing moved: anything that is not such a plan, anything that is not a proven live account, money,
 *     and an account that is on the event as something else than a host;
 *   · twice is safe; an event the account already hosts stays, whole; only the service role may call it.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

/** Goes to the account. */
const MOVES = [
  'event_members.user_id',
  'event_moderators.user_id',
  'event_today_put_offs.user_id',
  'dependents.owner_user_id',
  'godparents.owner_user_id',
  'person_stewardships.steward_user_id',
  'papic_free_grant_claims.user_id',
  'chat_messages.recipient_user_id',
  'chat_thread_members.user_id',
  'chat_thread_reads.user_id',
  'chat_thread_mutes.user_id',
  'chat_message_hearts.user_id',
  'chat_message_reminders.user_id',
  'chat_file_removals.user_id',
  'chat_poll_votes.voter_user_id',
  'notifications.user_id',
  'guest_saved_vendors.user_id',
  'vendor_follows.follower_user_id',
  'vendor_date_waitlist.user_id',
  'couple_photo_shares.shared_by_user_id',
  'marketing_share_consents.customer_id',
  'event_change_requests.proposer_user_id',
  'event_deletion_requests.user_id',
];
/** With money on it nothing moves at all: the move is refused. */
const REFUSED = [
  'orders.user_id',
  'payments.user_id',
  'receipts.user_id',
  'maya_checkouts.user_id',
  'app_store_purchases.user_id',
  'comp_grants.user_id',
  'discount_code_redemptions.couple_user_id',
  'referral_redemptions.referred_user_id',
  'referral_redemptions.referrer_user_id',
];
/** Left behind, and why that is right. */
const STAYS: Record<string, string> = {};
const stay = (why: string, cols: string) => cols.trim().split(/\s+/).forEach((c) => (STAYS[c] = why));
stay('the old account itself', 'users.user_id account_deletion_requests.user_id');
stay('this phone and its first steps, not the plan', 'user_devices.user_id push_subscriptions.user_id notice_closes.user_id chat_blocker_shows.user_id first_run_steps.user_id signup_sources.user_id signup_attributions.user_id');
stay('a face is kept only on its owner’s own consent, given in the account it is kept in', 'user_face_profiles.user_id');
stay('for a few minutes only', 'seating_editor_locks.holder_user_id oauth_state.initiated_by patiktok_oauth_state.initiated_by live_studio_channel_oauth_state.initiated_by live_studio_encoder_claims.requested_by live_studio_encoder_tokens.requested_by');
stay('needs an account with an address', 'api_keys.user_id apple_sign_in_tokens.user_id admin_scopes.user_id founder_seats.user_id referral_codes.owner_user_id discount_code_eligible_users.user_id');
stay('the person among other people, not the plan', 'article_helpful_votes.user_id article_poll_votes.user_id article_reply_email_optins.user_id article_space_follows.user_id blocked_users.blocked_user_id blocked_users.blocker_user_id community_members.user_id samahan_messages.user_id samahan_reads.user_id samahan_stories.user_id user_follows.followed_user_id user_follows.follower_user_id user_unfollows.followed_user_id user_unfollows.follower_user_id invite_mutes.muted_user_id invite_mutes.user_id');
stay('written on somebody else’s event, or for one that was left', 'event_leave_notes.user_id event_access_requests.requester_user_id guest_claims.claimer_user_id event_type_requests.user_id');
stay('a shop, a shop’s team or a creator: an account with one is refused as p_from, or needs an address first', 'vendor_profiles.user_id vendor_team_members.user_id vendor_member_token_wallets.user_id vendor_app_store_plan_tokens.user_id vendor_ig_oauth_state.initiated_by vendor_admin_motion_votes.voter_user_id vendor_admin_motions.target_user_id vendor_review_appeals.reviewer_user_id creator_chapters.user_id creator_chapter_replies.user_id vendor_creator_offers.creator_user_id');
stay('a helper’s pass on somebody else’s event', 'vendor_crew_passes.crew_user_id vendor_event_access_grants.grantee_user_id supplier_shot_cameras.user_id');
stay('the supplier’s or the office’s side', 'lead_token_holds.holder_user_id waiting_inquiry_told.user_id shoe_client_feet.user_id admin_approval_requests.target_user_id admin_focus_put_offs.user_id admin_view_as_sessions.admin_user_id');

let replay: ReplayResult;
let db: ReplayResult['db'];
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<T & Record<string, unknown>>(sql, args)).rows[0] as T;
let n = 0;
async function plan(): Promise<string> {
  const { id } = await one<{ id: string }>(`INSERT INTO auth.users (is_anonymous, raw_user_meta_data) VALUES (true, '{}'::jsonb) RETURNING id`);
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, `anon+${id}@anon.setnayan.local`]);
  return id;
}
async function account(proven = true): Promise<string> {
  const email = `a${++n}@move.invalid`;
  const { id } = await one<{ id: string }>(
    `INSERT INTO auth.users (email, email_confirmed_at, is_anonymous, raw_user_meta_data) VALUES ($1, CASE WHEN $2 THEN now() END, false, '{}'::jsonb) RETURNING id`,
    [email, proven],
  );
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, email]);
  return id;
}
async function event(...hosts: string[]): Promise<string> {
  const { v } = await one<{ v: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Plan', 'birthday') RETURNING event_id AS v`);
  for (const h of hosts) await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [v, h]);
  if (hosts[0]) await db.query(`UPDATE public.events SET created_by_user_id = $2 WHERE event_id = $1`, [v, hosts[0]]);
  return v;
}
const hosts = async (e: string) =>
  (await db.query<{ u: string }>(`SELECT user_id AS u FROM public.event_members WHERE event_id = $1 AND member_type = 'couple' ORDER BY 1`, [e])).rows.map((r) => r.u);
const move = async (a: string, b: string) => (await one<{ r: { moved: string[]; already_there: number } }>(`SELECT public.move_my_saved_plan($1, $2) AS r`, [a, b])).r;
/** What lib/anon-draft-sweep.ts does with an account it takes: the events it still hosts, then the account. */
async function cleanUp(uid: string): Promise<void> {
  await db.query(`SELECT public.sweep_delete_abandoned_events(coalesce((SELECT array_agg(event_id) FROM public.event_members WHERE user_id = $1 AND member_type = 'couple'), '{}'))`, [uid]);
  await db.query(`DELETE FROM auth.users WHERE id = $1`, [uid]);
}

test('every row that would be deleted with the old account has been decided on', async () => {
  const { rows } = await db.query<{ c: string }>(
    `SELECT DISTINCT c.relname || '.' || a.attname AS c
       FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace s ON s.oid = c.relnamespace
       JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
      WHERE k.contype = 'f' AND k.confdeltype = 'c' AND s.nspname = 'public' AND cardinality(k.conkey) = 1
        AND k.confrelid IN ('auth.users'::regclass, 'public.users'::regclass) ORDER BY 1`,
  );
  const real = rows.map((r) => r.c);
  const decided = [...MOVES, ...REFUSED, ...Object.keys(STAYS)];
  assert.deepEqual(real.filter((c) => !decided.includes(c)), [], 'a new column: does it move with a plan, or stay? Put it on a list (and in the function)');
  assert.deepEqual(decided.filter((c) => !real.includes(c)), [], 'gone from the schema');
  assert.equal(new Set(decided).size, decided.length, 'on two lists');
  const { src } = await one<{ src: string }>(`SELECT prosrc AS src FROM pg_proc WHERE proname = 'move_my_saved_plan'`);
  for (const c of [...MOVES, ...REFUSED]) assert.ok(src.includes(`public.${c.split('.')[0]} `) || src.includes(`public.${c.split('.')[0]}(`), `${c} is on the list and not in the function`);
});

/** One row, its other required columns filled by type. The tables' own rules on WHO may write are not under test here. */
async function fill(table: string, row: Record<string, unknown>): Promise<void> {
  const missing = (
    await db.query<{ c: string; t: string }>(
      `SELECT column_name AS c, udt_name AS t FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND is_nullable = 'NO' AND column_default IS NULL AND is_identity = 'NO' AND column_name <> ALL ($2)`,
      [table, Object.keys(row)],
    )
  ).rows;
  const val = (u: string) =>
    /^(int|numeric|float)/.test(u) ? '1' : u === 'uuid' ? 'gen_random_uuid()' : /^timestamp|^date/.test(u) ? 'now()' : u === 'bool' ? 'false' : /json/.test(u) ? `'{}'` : u === 'text' || u === 'varchar' ? `'x'` : `(enum_range(NULL::public.${u}))[1]`;
  const keys = Object.keys(row);
  await db.query(`SET session_replication_role = replica`);
  try {
    await db.query(
      `INSERT INTO public.${table} (${[...keys, ...missing.map((m) => m.c)].join(', ')}) VALUES (${[...keys.map((_, i) => `$${i + 1}`), ...missing.map((m) => val(m.t))].join(', ')})`,
      Object.values(row),
    );
  } catch (e) {
    throw new Error(`${table}: ${(e as Error).message}`);
  } finally {
    await db.query(`SET session_replication_role = origin`);
  }
}
/** The person's own card (one per account), as this test wants it. */
async function card(uid: string, id: string, deleted = false): Promise<void> {
  await db.query(`DELETE FROM public.people WHERE claimed_by_user_id = $1`, [uid]);
  await fill('people', { person_id: id, claimed_by_user_id: uid, display_name: 'Me', deleted_at: deleted ? new Date().toISOString() : null });
}
const uuid = async () => (await one<{ v: string }>(`SELECT gen_random_uuid() AS v`)).v;
const DAY = '2027-07-01';

/** What a plan's own things hang on: a supplier, a chat with two lines and a poll, a group chat, a guest. */
async function world(e: string, host: string) {
  const w = { e, shop: await uuid(), thread: await uuid(), group: await uuid(), line: await uuid(), poll: await uuid(), child: await uuid() };
  await fill('vendor_profiles', { vendor_profile_id: w.shop, user_id: await account(), business_name: 'Shop' });
  await fill('chat_threads', { thread_id: w.thread, event_id: e, vendor_profile_id: w.shop, created_by_user_id: host });
  await fill('chat_threads', { thread_id: w.group, event_id: e, kind: 'group', group_kind: 'made', group_name: 'Us', created_by_user_id: host });
  await fill('chat_messages', { message_id: w.line, thread_id: w.thread, event_id: e, vendor_profile_id: w.shop, sender_user_id: host, sender_role: 'couple', body: 'Hello' });
  await fill('chat_polls', { poll_id: w.poll, thread_id: w.thread, question: 'Which?' });
  return w;
}
type World = Awaited<ReturnType<typeof world>>;
/** One row in EVERY table a plan moves (the names are the MOVES list), all belonging to `uid`. */
async function belongings(w: World, uid: string, over: { left?: boolean } = {}): Promise<Record<string, Record<string, unknown>>> {
  const rows: Record<string, Record<string, unknown>> = {
    event_moderators: { event_id: w.e, user_id: uid, role_subtype: 'co_host', invited_by_user_id: uid },
    event_today_put_offs: { event_id: w.e, user_id: uid, task_key: 't', until_day: DAY },
    dependents: { owner_user_id: uid, name: 'Kid', vendor_profile_id: w.shop },
    godparents: { owner_user_id: uid, dependent_id: w.child, godparent_name: 'G' },
    person_stewardships: { steward_user_id: uid, branch_person_id: w.child, kind: 'guardian' },
    papic_free_grant_claims: { user_id: uid, event_id: w.e },
    chat_messages: { thread_id: w.thread, event_id: w.e, vendor_profile_id: w.shop, sender_role: 'vendor', body: 'To you', recipient_user_id: uid, recipient_user_ids: [uid] },
    chat_thread_members: { thread_id: w.group, user_id: uid, added_by_user_id: await account(), left_at: over.left ? new Date().toISOString() : null, left_by_removal: Boolean(over.left) },
    chat_thread_reads: { thread_id: w.thread, user_id: uid },
    chat_thread_mutes: { thread_id: w.thread, user_id: uid },
    chat_message_hearts: { message_id: w.line, user_id: uid, thread_id: w.thread, event_id: w.e },
    chat_message_reminders: { message_id: w.line, user_id: uid, thread_id: w.thread, side: 'couple' },
    chat_file_removals: { message_id: w.line, user_id: uid, thread_id: w.thread },
    chat_poll_votes: { poll_id: w.poll, voter_user_id: uid, thread_id: w.thread },
    notifications: { user_id: uid, title: 'N', event_id: w.e },
    guest_saved_vendors: { user_id: uid, vendor_profile_id: w.shop, vendor_service_id: w.child },
    vendor_follows: { follower_user_id: uid, vendor_profile_id: w.shop },
    vendor_date_waitlist: { user_id: uid, vendor_profile_id: w.shop, requested_date: DAY, event_id: w.e, status: 'pending' },
    couple_photo_shares: { event_id: w.e, shared_by_user_id: uid, audience: 'hosts', credit_style: 'a_couple', credit_line: 'A couple', state: 'waiting', snapshot_r2_key: 'inspiration/x.jpg' },
    marketing_share_consents: { event_id: w.e, customer_id: uid, artifact_type: 'reel', artifact_ref: uid },
    event_change_requests: { event_id: w.e, proposer_user_id: uid, area: 'guest_list', op: 'guest_remove', target_id: w.child },
    event_deletion_requests: { event_id: w.e, user_id: uid, reason_code: 'not_happening', status: 'rejected' },
  };
  // Given with the first event already; one per person.
  await db.query(`DELETE FROM public.papic_free_grant_claims WHERE user_id = $1`, [uid]);
  for (const [t, r] of Object.entries(rows)) await fill(t, r);
  return rows;
}
const COLUMN = Object.fromEntries(MOVES.map((c) => c.split('.') as [string, string]));
const countOf = async (table: string, uid: string) =>
  (await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.${table} WHERE ${COLUMN[table]} = $1`, [uid])).n;
const born = async () =>
  one<{ notifications: number; mails: number; lines: number }>(
    `SELECT (SELECT count(*)::int FROM public.notifications) AS notifications, (SELECT count(*)::int FROM public.email_deliveries) AS mails, (SELECT count(*)::int FROM public.chat_messages) AS lines`,
  );

test('every kind of row goes over, nothing is told to anybody, and the clean-up of the old account takes nothing', async () => {
  const from = await plan();
  const to = await account();
  const e = await event(from);
  const w = await world(e, from);
  const rows = await belongings(w, from);
  assert.deepEqual(['event_members', ...Object.keys(rows)].sort(), Object.keys(COLUMN).sort(), 'a table on the list is not filled here');
  // The guest list is locked, and the maker is on it by her own card.
  const mine = await uuid();
  await db.query(`DELETE FROM public.people WHERE claimed_by_user_id = $1`, [to]);
  await card(from, mine);
  await fill('guests', { event_id: e, first_name: 'Me', last_name: 'Me', person_id: mine, rsvp_status: 'pending' });
  await db.query(`UPDATE public.events SET guest_count_locked_at = now() WHERE event_id = $1`, [e]);

  const before = await born();
  assert.deepEqual(await move(from, to), { moved: [e], already_there: 0 });
  assert.deepEqual(await born(), before, 'somebody was told, mailed or written to');
  // The group chat: one open seat, nobody left, nobody joined.
  assert.deepEqual((await db.query(`SELECT user_id AS u, left_at AS l FROM public.chat_thread_members WHERE thread_id = $1`, [w.group])).rows, [{ u: to, l: null }]);
  await cleanUp(from);
  assert.deepEqual(await born(), before);
  assert.deepEqual(await hosts(e), [to]);
  for (const t of Object.keys(COLUMN)) assert.equal(await countOf(t, to), 1, `${t} did not come along`);
  assert.deepEqual(await one(`SELECT created_by_user_id AS u FROM public.events WHERE event_id = $1`, [e]), { u: to });
  assert.deepEqual(await one(`SELECT sender_user_id AS u, body FROM public.chat_messages WHERE message_id = $1`, [w.line]), { u: to, body: 'Hello' });
  assert.deepEqual(await one(`SELECT recipient_user_ids AS r FROM public.chat_messages WHERE recipient_user_id = $1`, [to]), { r: [to] });
  assert.deepEqual(await one(`SELECT claimed_by_user_id AS u FROM public.people WHERE person_id = $1`, [mine]), { u: to });
  assert.deepEqual(await one(`SELECT person_id AS p FROM public.guests WHERE event_id = $1`, [e]), { p: mine });
});

test('where the account already has the same row, its own stays and nothing fails', async () => {
  // `host`: the account hosts the event too. Without it, its rows are from before (an old, closed chat seat).
  for (const host of [true, false]) {
    const from = await plan();
    const to = await account();
    const e = host ? await event(from, to) : await event(from);
    const w = await world(e, from);
    await belongings(w, from);
    if (!host) await db.query(`DELETE FROM public.event_moderators WHERE event_id = $1`, [e]);
    await belongings({ ...w, child: w.child }, to, { left: !host });
    await fill('chat_messages', { thread_id: w.thread, event_id: e, vendor_profile_id: w.shop, sender_role: 'vendor', body: 'To both', recipient_user_id: from, recipient_user_ids: [from, to] });
    const mine = await uuid();
    const theirs = await uuid();
    await card(from, theirs);
    await card(to, mine);
    await fill('guests', { event_id: e, first_name: 'Me', last_name: 'Me', person_id: theirs, rsvp_status: 'pending' });

    const before = await born();
    if (host) {
      assert.deepEqual(await move(from, to), { moved: [], already_there: 1 });
    } else {
      // A helper's seat on the event would be refused; here the account only has old rows.
      await db.query(`DELETE FROM public.event_members WHERE event_id = $1 AND user_id = $2`, [e, to]);
      assert.deepEqual(await move(from, to), { moved: [e], already_there: 0 });
    }
    assert.deepEqual(await born(), before, 'somebody was told, mailed or written to');
    assert.deepEqual((await db.query(`SELECT user_id AS u, left_at AS l FROM public.chat_thread_members WHERE thread_id = $1`, [w.group])).rows, [{ u: to, l: null }], 'the chat shows that somebody left');
    await cleanUp(from);
    assert.deepEqual(await hosts(e), [to]);
    for (const t of Object.keys(COLUMN)) assert.ok((await countOf(t, to)) >= 1, `${t} is gone`);
    assert.deepEqual(await one(`SELECT person_id AS p FROM public.guests WHERE event_id = $1`, [e]), { p: mine }, 'the guest row names the account’s own card');
    assert.deepEqual(await one(`SELECT claimed_by_user_id AS u FROM public.people WHERE person_id = $1`, [theirs]), { u: null });
  }
});

test('an account whose own card was deleted: the guest row keeps the maker’s card, never a deleted one', async () => {
  const from = await plan();
  const to = await account();
  const e = await event(from);
  const [live, dead] = [await uuid(), await uuid()];
  await card(from, live);
  await card(to, dead, true);
  await fill('guests', { event_id: e, first_name: 'Me', last_name: 'Me', person_id: live });
  await move(from, to);
  await cleanUp(from);
  assert.deepEqual(await one(`SELECT g.person_id AS p, x.deleted_at AS d FROM public.guests g JOIN public.people x ON x.person_id = g.person_id WHERE g.event_id = $1`, [e]), { p: live, d: null });
});

test('twice is safe, and somebody else’s plan is not touched', async () => {
  const from = await plan();
  const to = await account();
  const e = await event(from);
  const other = await plan();
  const theirs = await event(other);
  await move(from, to);
  assert.deepEqual(await move(from, to), { moved: [], already_there: 0 });
  assert.deepEqual([await hosts(e), await hosts(theirs)], [[to], [other]]);
});

test('an event the account already hosts stays, also after the clean-up', async () => {
  const from = await plan();
  const to = await account();
  const both = await event(from, to);
  assert.deepEqual(await move(from, to), { moved: [], already_there: 1 });
  await cleanUp(from);
  assert.deepEqual(await hosts(both), [to]);
});

test('refused, and nothing moved', async () => {
  const to = await account();
  const refuse = async (from: string, dest: string | null, why: RegExp, e?: string) => {
    await assert.rejects(db.query(`SELECT public.move_my_saved_plan($1, $2)`, [from, dest]), why);
    if (e) assert.deepEqual(await hosts(e), [from]);
  };
  // Not a plan without an account.
  const real = await account();
  await refuse(real, to, /plan_not_a_saved_plan/, await event(real));
  for (const change of [
    `UPDATE auth.users SET email = 'stuck@move.invalid' WHERE id = $1`,
    `UPDATE public.users SET suspended_at = now(), suspended_reason = 'x' WHERE user_id = $1`,
    `UPDATE auth.users SET is_anonymous = false WHERE id = $1`,
  ]) {
    const p = await plan();
    const e = await event(p);
    await db.query(change, [p]);
    await refuse(p, to, /plan_not_a_saved_plan/, e);
  }
  // Not a proven, live account.
  const p = await plan();
  const e = await event(p);
  await refuse(p, p, /plan_not_a_saved_plan/, e);
  await refuse(p, null, /plan_not_a_saved_plan/, e);
  await refuse(p, await account(false), /plan_no_such_account/, e);
  await refuse(p, await plan(), /plan_no_such_account/, e);
  for (const change of [`suspended_at = now(), suspended_reason = 'x'`, 'deleted_at = now()', 'is_internal = true', 'is_team_member = true']) {
    const a = await account();
    await db.query(`UPDATE public.users SET ${change} WHERE user_id = $1`, [a]);
    await refuse(p, a, /plan_no_such_account/, e);
  }
  // On the event already, as something else than a host.
  const guest = await account();
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'guest')`, [e, guest]);
  await refuse(p, guest, /plan_seat_taken/, e);
});

test('money on the plan: nothing moves', async () => {
  const from = await plan();
  const to = await account();
  const e = await event(from);
  await fill('orders', { user_id: from, event_id: e });
  await assert.rejects(db.query(`SELECT public.move_my_saved_plan($1, $2)`, [from, to]), /plan_has_money/);
  assert.deepEqual(await hosts(e), [from]);
});

test('a supplier’s or a helper’s account may take its own plan', async () => {
  const from = await plan();
  const owner = await account();
  await db.query(`INSERT INTO public.vendor_profiles (user_id, business_name, services) VALUES ($1, 'Own shop', '{}')`, [owner]);
  const e = await event(from);
  await move(from, owner);
  assert.deepEqual(await hosts(e), [owner]);
});

test('no browser may call it', async () => {
  assert.deepEqual(
    await one(
      `SELECT has_function_privilege('anon', f, 'EXECUTE') AS a, has_function_privilege('authenticated', f, 'EXECUTE') AS b, has_function_privilege('service_role', f, 'EXECUTE') AS c FROM (SELECT 'public.move_my_saved_plan(uuid, uuid)' AS f) x`,
    ),
    { a: false, b: false, c: true },
  );
});
