/**
 * A SUPPLIER IS IN ITS OWN CHAT AND IN GROUPS IT WAS ADDED TO (migration 20271402568674, 25 Dec 2026).
 *
 * 9 Nov 2026: a supplier chat holds its hosts, the event's coordinator and that shop. 8 Nov: a supplier the hosts open a
 * part to sees that part only. 21 Nov: a coordination shop is in every chat once booked. Real sessions on the replayed
 * schema: reading, every write door, the unread counts, who is told, private lines, whispers, the call, a group.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const shop: Record<string, string> = {};
const thread: Record<string, string> = {};
let event = '';
let group = '';
let line = '';
let poll = '';
let choice = '';
let topic = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
const all = async (sql: string, args: unknown[] = []) => (await db.query<{ v: string }>(sql, args)).rows.map((r) => r.v);

/** Ask as this person and put everything back; a refusal is its message. */
async function as(who: string, sql: string, args: unknown[] = []): Promise<string> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    const r = await db.query<{ v: unknown }>(sql, args);
    return String(r.rows[0]?.v ?? 'nothing');
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}

/** The chats this person reads, by name. */
const chats = async (who: string) => {
  const ids = (await as(who, `SELECT string_agg(thread_id::text, ',') AS v FROM public.chat_threads WHERE kind = 'supplier'`)).split(',');
  return Object.keys(thread).filter((k) => ids.includes(thread[k]!)).sort();
};
const say = (who: string, to: string) =>
  as(
    who,
    `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body)
     SELECT $1::uuid, $2::uuid, $3::uuid, 'Hello' RETURNING sender_role::text AS v`,
    [thread[to], event, shop[to]],
  );

/** Who is in every chat, and who is in their own only. */
const IN_ALL = ['planner', 'ownPlanner', 'helper'];
const OWN_ONLY: Record<string, string[]> = { caterer: ['caterer'], florist: ['florist'], unbooked: ['unbooked'] };

/** Every write door of a chat, aimed at the caterer's chat. */
const DOORS: Record<string, () => [string, unknown[]]> = {
  heart: () => [`INSERT INTO public.chat_message_hearts (message_id, user_id, hearted) VALUES ($1, auth.uid(), true) RETURNING 'ok' AS v`, [line]],
  'open a poll': () => [`SELECT public.chat_poll_open($1, 'Which?', ARRAY['A', 'B']) AS v`, [thread.caterer]],
  vote: () => [`SELECT public.chat_poll_vote($1, $2) AS v`, [poll, choice]],
  'close the poll': () => [`SELECT public.chat_poll_close($1) AS v`, [poll]],
  'open a decision': () => [`SELECT public.chat_decision_open($1, 'Menu') AS v`, [thread.caterer]],
  'rename a decision': () => [`SELECT public.chat_decision_rename($1, 'New') AS v`, [topic]],
  'settle a decision': () => [`SELECT public.chat_decision_set_closed($1, true) AS v`, [topic]],
  'file a line': () => [`SELECT public.chat_decision_file_message($1, $2) AS v`, [topic, line]],
  'ask for a change': () => [`SELECT public.ask_for_a_change($1, 'quote', 'Less salt') AS v`, [thread.caterer]],
  'add a host': () => [`SELECT public.chat_thread_add_host($1, $2) AS v`, [thread.caterer, uid.host]],
  remind: () => [
    `INSERT INTO public.chat_message_reminders (message_id, thread_id, user_id, remind_at, side) VALUES ($1, $2, auth.uid(), now() + interval '1 day', 'couple') RETURNING 'ok' AS v`,
    [line, thread.caterer],
  ],
};
const REFUSED = /^refused|not_found|not_allowed|^nothing$/;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'planner', 'ownPlanner', 'helper', 'caterer', 'florist', 'unbooked', 'hostShop'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@own-chat.test`]))!;
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Own chat', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'couple')`, [event, uid.host, uid.hostShop]);
  for (const [who, trade, category, status] of [
    ['planner', 'planner_coordinator', 'planner_coordinator', 'contracted'],
    ['unbooked', 'planner_coordinator', 'planner_coordinator', 'shortlisted'],
    ['caterer', 'catering', 'catering', 'contracted'],
    ['florist', 'florist', 'florist', 'contracted'],
    ['hostShop', 'photography', 'photographer', 'contracted'],
  ] as const) {
    shop[who] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], `Shop ${who}`, trade],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop[who], uid[who]]);
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, $2::vendor_category, $3, $4::vendor_status, $5)`,
      [event, category, `Shop ${who}`, status, shop[who]],
    );
    thread[who] = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted') RETURNING thread_id AS v`, [
      event,
      shop[who],
    ]))!;
    await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING`, [thread[who], uid.host, uid.hostShop]);
  }
  // The seats, as the app writes them; the membership follows by its own trigger.
  for (const [who, role, areas] of [
    ['planner', 'wedding_planner_external', COORDINATOR_AREAS],
    ['ownPlanner', 'wedding_planner_external', COORDINATOR_AREAS], // the hosts' own planner: no shop on this event
    ['unbooked', 'wedding_planner_external', COORDINATOR_AREAS],
    ['helper', 'viewer', { vendors: 'view' }],
    ['caterer', 'wedding_planner_external', { seat_plan: 'view' }], // one part
    ['florist', 'wedding_planner_external', { seat_plan: 'view', schedule: 'view', guest_list: 'view', vendors: 'view' }], // several
  ] as const)
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`, [
      event,
      uid[who],
      role,
      JSON.stringify({ areas }),
    ]);
  // The host's line, poll and decision in the caterer's chat.
  await setAuthUid(db, uid.host!);
  line = (await one<string>(
    `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role) VALUES ($1, $2, $3, 'Menu?', auth.uid(), 'couple') RETURNING message_id AS v`,
    [thread.caterer, event, shop.caterer],
  ))!;
  poll = (await one<string>(`SELECT public.chat_poll_open($1, 'Which?', ARRAY['Beef', 'Fish']) AS v`, [thread.caterer]))!;
  topic = (await one<string>(`SELECT public.chat_decision_open($1, 'Menu') AS v`, [thread.caterer]))!;
  group = (await one<string>(`SELECT public.chat_group_create($1, 'Setup crew', $2) AS v`, [event, [uid.florist, uid.helper]]))!;
  await setAuthUid(db, null);
  choice = (await one<string>(`SELECT choice_id AS v FROM public.chat_poll_choices WHERE poll_id = $1 LIMIT 1`, [poll]))!;
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('each supplier reads its own chat; the coordinator, the hosts’ own planner and a helper read every one', async () => {
  const every = Object.keys(thread).sort();
  for (const who of [...IN_ALL, 'host', 'hostShop']) assert.deepEqual(await chats(who), every, who);
  for (const [who, own] of Object.entries(OWN_ONLY)) assert.deepEqual(await chats(who), own, who);
  for (const table of ['chat_messages', 'chat_polls', 'chat_poll_choices', 'chat_decision_topics', 'chat_thread_members']) {
    const where = table === 'chat_poll_choices' ? 'poll_id = $1' : 'thread_id = $1';
    const count = (who: string) => as(who, `SELECT count(*)::int AS v FROM public.${table} WHERE ${where}`, [table === 'chat_poll_choices' ? poll : thread.caterer]);
    assert.equal(await count('florist'), '0', `florist: ${table}`);
    assert.equal(await count('unbooked'), '0', `unbooked: ${table}`);
    assert.notEqual(await count('planner'), '0', `planner: ${table}`);
    assert.notEqual(await count('caterer'), '0', `caterer: ${table}`);
  }
});

test('every write door follows the same list', async () => {
  for (const who of ['host', 'hostShop']) assert.equal(await say(who, 'caterer'), 'couple', who);
  for (const who of ['planner', 'ownPlanner']) assert.equal(await say(who, 'caterer'), 'coordinator', who);
  // A helper who only views Suppliers reads the chat (the test above) and does not write in it.
  assert.match(await say('helper', 'caterer'), /^refused/, 'helper');
  assert.equal(await say('caterer', 'caterer'), 'vendor');
  for (const who of ['florist', 'unbooked']) {
    assert.match(await say(who, 'caterer'), /^refused/, who);
    assert.equal(await say(who, who), 'vendor', `${who}: their own chat`);
    for (const [name, door] of Object.entries(DOORS)) assert.match(await as(who, ...door()), REFUSED, `${who}: ${name}`);
  }
  for (const name of ['heart', 'vote', 'open a decision', 'remind']) assert.doesNotMatch(await as('planner', ...DOORS[name]!()), REFUSED, `planner: ${name}`);
});

test('the counts, the notices and the call follow it', async () => {
  const unread = (who: string) => as(who, `SELECT public.count_unread_message_threads() AS v`);
  assert.equal(await unread('florist'), '0');
  assert.equal(await unread('unbooked'), '0');
  assert.equal(await unread('caterer'), '1');
  assert.equal(await unread('planner'), '1');
  const told = await all(`SELECT r::text AS v FROM public.chat_message_reader_ids($1, $2, $3, $4, NULL) AS r`, [thread.caterer, event, shop.caterer, uid.host]);
  assert.deepEqual(told.sort(), ['caterer', 'helper', 'hostShop', 'ownPlanner', 'planner'].map((w) => uid[w]!).sort());
  for (const [who, may] of [['florist', 'false'], ['unbooked', 'false'], ['planner', 'true'], ['caterer', 'true'], ['host', 'true']] as const)
    assert.equal(await as(who, `SELECT public.call_rtc_can_access($1) AS v`, [`call:${thread.caterer}`]), may, who);
});

test('nobody outside the chat is shown in it, whispered to, or sent a private line', async () => {
  const faces = JSON.stringify(await one(`SELECT public.thread_chat_hosts($1) AS v`, [thread.caterer]));
  for (const who of ['planner', 'ownPlanner', 'helper', 'host']) assert.ok(faces.includes(uid[who]!), who);
  for (const who of ['florist', 'unbooked']) assert.ok(!faces.includes(uid[who]!), who);
  const side = (who: string, to: string) => one<string>(`SELECT public.chat_whisper_side_of($1, $2) AS v`, [thread[to], uid[who]]);
  assert.equal(await side('planner', 'caterer'), 'hosts');
  assert.equal(await side('florist', 'caterer'), null);
  assert.equal(await side('florist', 'florist'), 'team');
  const privately = (to: string) =>
    as('host', `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, recipient_user_id) VALUES ($1, $2, $3, 'Only you', $4) RETURNING 'sent' AS v`, [
      thread.caterer,
      event,
      shop.caterer,
      uid[to],
    ]);
  assert.equal(await privately('planner'), 'sent');
  assert.equal(await privately('caterer'), 'sent');
  assert.match(await privately('florist'), /PRIVATE_NOT_A_MEMBER/);
});

test('in a group they were added to, a supplier reads and writes as a supplier', async () => {
  const inGroup = (who: string) =>
    as(who, `INSERT INTO public.chat_messages (thread_id, event_id, body) VALUES ($1, $2, 'On my way') RETURNING sender_role::text AS v`, [group, event]);
  assert.equal(await inGroup('florist'), 'vendor');
  assert.equal(await inGroup('helper'), 'coordinator');
  assert.match(await inGroup('caterer'), /^refused/, 'not in this group');
  assert.notEqual(await as('florist', `SELECT count(*)::int AS v FROM public.chat_messages WHERE thread_id = $1`, [group]), '0');
});

test('booked, a coordination shop is in every chat; its own chat never depends on a seat', async () => {
  const book = (who: string, status: string) =>
    db.query(`UPDATE public.event_vendors SET status = $3::vendor_status WHERE event_id = $1 AND marketplace_vendor_id = $2`, [event, shop[who], status]);
  await book('planner', 'shortlisted'); // one coordinator is booked at a time
  assert.deepEqual(await chats('planner'), ['planner']);
  await book('unbooked', 'contracted');
  assert.deepEqual(await chats('unbooked'), Object.keys(thread).sort());
  await book('unbooked', 'shortlisted');
  assert.deepEqual(await chats('unbooked'), ['unbooked']);
  // The hosts take the part back.
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE event_id = $1 AND user_id = $2`, [event, uid.caterer]);
  assert.deepEqual(await chats('caterer'), ['caterer']);
  assert.equal(await say('caterer', 'caterer'), 'vendor');
  assert.equal(await as('caterer', `SELECT count(*)::int AS v FROM public.chat_messages WHERE thread_id = $1 AND message_id = $2`, [thread.caterer, line]), '1');
});
