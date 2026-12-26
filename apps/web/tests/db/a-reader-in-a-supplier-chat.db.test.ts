/**
 * WHO WRITES IN A SUPPLIER'S CHAT (migration 20271408391257, 25 Dec 2026).
 *
 * The hosts and their coordinator write (9 and 20 Nov 2026); only the hosts' one off switch closes that (21 Nov). A helper
 * reads, and writes when the hosts set Suppliers to Edit. The shop writes in its own chat, and its seat counts in no other. Every door is tried as the
 * person: a line, a heart, a poll and its vote, a decision, an asked change, an edit, adding somebody to the chat.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS, COORDINATOR_OFF_AREAS } from '../../lib/delegate-areas';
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

const say = (who: string, to: string) =>
  as(who, `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body) SELECT thread_id, event_id, vendor_profile_id, 'Hello' FROM public.chat_threads WHERE thread_id = $1 RETURNING 'sent' AS v`, [to]);
const seat = (who: string, areas: unknown) =>
  db.query(`UPDATE public.event_moderators SET permissions_json = $3::jsonb WHERE event_id = $1 AND user_id = $2`, [event, uid[who], JSON.stringify({ areas })]);

/** The doors besides a line: what each one answers when it goes through. */
const DOORS: Record<string, () => [string, unknown[]]> = {
  heart: () => [`INSERT INTO public.chat_message_hearts (message_id, user_id, hearted) VALUES ($1, auth.uid(), true) RETURNING 'ok' AS v`, [line]],
  vote: () => [`SELECT public.chat_poll_vote($1, $2) AS v`, [poll, choice]],
  'close the poll': () => [`SELECT public.chat_poll_close($1) AS v`, [poll]],
  'open a decision': () => [`SELECT public.chat_decision_open($1, 'Flowers') AS v`, [thread.other]],
  'rename a decision': () => [`SELECT public.chat_decision_rename($1, 'New name') AS v`, [topic]],
  'settle a decision': () => [`SELECT public.chat_decision_set_closed($1, true) AS v`, [topic]],
  'take a filed line out': () => [`SELECT public.chat_decision_remove_message($1, $2) AS v`, [topic, line]],
  'add a host': () => [`SELECT public.chat_thread_add_host($1, $2) AS v`, [thread.other, uid.cohost]],
};

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'cohost', 'coord', 'reader', 'editor', 'owner', 'caterer'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@chat-reader.test`]))!;
  for (const [key, who, service] of [['own', 'coord', 'planner_coordinator'], ['other', 'owner', 'photography'], ['third', 'caterer', 'catering']] as const) {
    shop[key] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], `Shop ${key}`, service],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop[key], uid[who]]);
  }
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Chat', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type)
     VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator'), ($1, $5, 'coordinator'), ($1, $6, 'coordinator')`,
    [event, uid.host, uid.coord, uid.reader, uid.editor, uid.caterer],
  );
  await db.query(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Shop own', 'planner_coordinator', 'contracted', $2), ($1, 'Shop third', 'catering', 'contracted', $3)`,
    [event, shop.own, shop.third],
  );
  for (const [who, role, areas] of [
    ['coord', 'wedding_planner_external', COORDINATOR_AREAS],
    ['reader', 'viewer', { vendors: 'view' }],
    ['editor', 'viewer', { vendors: 'edit' }],
    // A supplier the hosts opened a part to.
    ['caterer', 'wedding_planner_external', { schedule: 'view', vendors: 'edit' }],
  ] as const)
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now(), permissions_json = EXCLUDED.permissions_json`, [
      event,
      uid[who],
      role,
      JSON.stringify({ areas }),
    ]);
  for (const key of ['own', 'other', 'third'])
    thread[key] = (await one<string>(
      `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted')
       ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET inquiry_status = 'accepted' RETURNING thread_id AS v`,
      [event, shop[key]],
    ))!;
  await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [thread.other, uid.host]);
  // A second host, who joined the event after that chat began.
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, uid.cohost]);
  // The host's line, poll and decision, kept.
  await setAuthUid(db, uid.host!);
  line = (await one<string>(
    `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role) VALUES ($1, $2, $3, 'Peonies?', auth.uid(), 'couple') RETURNING message_id AS v`,
    [thread.other, event, shop.other],
  ))!;
  poll = (await one<string>(`SELECT public.chat_poll_open($1, 'Which?', ARRAY['Pink', 'White']) AS v`, [thread.other]))!;
  topic = (await one<string>(`SELECT public.chat_decision_open($1, 'Bouquet') AS v`, [thread.other]))!;
  await db.query(`SELECT public.chat_decision_file_message($1, $2)`, [topic, line]);
  await setAuthUid(db, null);
  choice = (await one<string>(`SELECT choice_id AS v FROM public.chat_poll_choices WHERE poll_id = $1 LIMIT 1`, [poll]))!;
  // One group chat the reader was put in.
  group = (await one<string>(`INSERT INTO public.chat_threads (event_id, kind, group_kind, group_name) VALUES ($1, 'group', 'made', 'Helpers') RETURNING thread_id AS v`, [event]))!;
  for (const who of ['host', 'reader']) await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2)`, [group, uid[who]]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('the hosts, their coordinator, an Edit helper and the shop write; a view-only helper reads', async () => {
  for (const who of ['host', 'coord', 'editor', 'owner']) assert.equal(await say(who, thread.other!), 'sent', who);
  assert.match(await say('reader', thread.other!), /^refused/);
  assert.notEqual(await as('reader', `SELECT count(*)::int AS v FROM public.chat_messages WHERE thread_id = $1`, [thread.other]), '0');
});

test('every other door in the chat answers the same way', async () => {
  for (const [name, door] of Object.entries(DOORS)) {
    const [sql, args] = door();
    for (const who of ['host', 'coord', 'editor']) assert.doesNotMatch(await as(who, sql, args), /^refused|not_allowed/, `${who}: ${name}`);
    assert.match(await as('reader', sql, args), /^refused/, `reader: ${name}`);
  }
});

test('the coordinator is closed out only by the one switch, never of their own shop’s chat', async () => {
  await seat('coord', { ...COORDINATOR_AREAS, vendors: null });
  assert.equal(await say('coord', thread.other!), 'sent', 'a single saved Off is not the switch');
  await seat('coord', COORDINATOR_OFF_AREAS);
  // The chat is not theirs to read any more either, so there is nothing to write in; asked directly, the answer is no.
  assert.equal(await say('coord', thread.other!), 'nothing');
  assert.equal(await as('coord', `SELECT public.chat_may_write($1) AS v`, [thread.other]), 'false');
  assert.equal(await say('coord', thread.own!), 'sent');
  await seat('coord', COORDINATOR_AREAS);
  assert.equal(await say('coord', thread.other!), 'sent');
});

test('a supplier with a part does not write in another supplier’s chat', async () => {
  assert.equal(await as('caterer', `SELECT public.chat_may_write($1) AS v`, [thread.other]), 'false');
  assert.match(await say('caterer', thread.other!), /^refused|^nothing$/);
  for (const [name, door] of Object.entries(DOORS)) assert.match(await as('caterer', ...door()), /^(refused|not_)/, name);
});

test('the same supplier writes in their own chat', async () => {
  assert.equal(await as('caterer', `SELECT public.chat_may_write($1) AS v`, [thread.third]), 'true');
  assert.equal(await say('caterer', thread.third!), 'sent');
});

test('a coordinator who also has a shop writes in both', async () => {
  for (const to of [thread.own!, thread.other!]) assert.equal(await say('coord', to), 'sent');
});

test('a group chat is its members’ to write in, and a new answer counts at once', async () => {
  assert.equal(await as('reader', `SELECT public.chat_may_write($1) AS v`, [group]), 'true');
  await seat('reader', { vendors: 'edit' });
  assert.equal(await say('reader', thread.other!), 'sent');
  await seat('reader', { vendors: 'view' });
});

test('an edit is a write; taking your own line back is not', async () => {
  await seat('reader', { vendors: 'edit' });
  await setAuthUid(db, uid.reader!);
  const mine = (await one<string>(
    `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role) VALUES ($1, $2, $3, 'Mine', auth.uid(), 'coordinator') RETURNING message_id AS v`,
    [thread.other, event, shop.other],
  ))!;
  await setAuthUid(db, null);
  await seat('reader', { vendors: 'view' });
  assert.match(await as('reader', `SELECT edited_at AS v FROM public.edit_my_chat_message($1, 'Changed')`, [mine]), /^refused/);
  assert.doesNotMatch(await as('reader', `SELECT 'back' AS v FROM public.unsend_my_chat_message($1)`, [mine]), /^refused/);
});

test('everybody in a chat reads the shop’s name, its own shop with a seat too; an outsider reads none', async () => {
  const name = (who: string, to: string) => as(who, `SELECT business_name AS v FROM public.couple_thread_supplier_names($1) WHERE thread_id = $2`, [event, to]);
  for (const who of ['host', 'coord', 'reader', 'editor']) assert.equal(await name(who, thread.other!), 'Shop other', who);
  await seat('coord', COORDINATOR_OFF_AREAS);
  assert.equal(await name('coord', thread.own!), 'Shop own');
  assert.equal(await name('coord', thread.other!), 'nothing');
  await seat('coord', COORDINATOR_AREAS);
  // The shop with no seat asks from its own side of the app.
  assert.equal(await name('owner', thread.other!), 'nothing');
});

test('a reader’s report of the chat is kept in their own name', async () => {
  const file = (who: string, by: string) =>
    as(who, `INSERT INTO public.user_reports (reporter_user_id, event_id, target_type, target_id, reason) VALUES ($1, $2, 'user', $3, 'spam') RETURNING 'kept' AS v`, [uid[by], event, uid.owner]);
  assert.equal(await file('reader', 'reader'), 'kept');
  assert.match(await file('reader', 'host'), /^refused/);
});
