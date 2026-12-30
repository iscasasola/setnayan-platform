/**
 * THE TEAM ROLE DECIDES WHAT A CLIENT'S CHAT RETURNS — migration 20271417500495.
 *
 * A Helper reads what people typed and the meeting cards of the shop's clients, and writes nothing as the shop. Marketing
 * and Event Crew have no clients. The owner, a Shop Manager and whoever was given the client read as before, and a person
 * who is also on the event keeps what that seat gives.
 *
 * Run (from apps/web): tsx --test tests/db/the-team-role-decides-what-a-clients-chat-returns.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function reset(): Promise<void> {
  await db.exec(`ROLLBACK`).catch(() => {});
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
const q = <T>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r.rows);
const one = async (sql: string, params: unknown[] = []) => (await q<{ v: string }>(sql, params))[0]!.v;

let seq = 0;
const newUser = () =>
  one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`role-${++seq}@test.local`]);
const newShop = (owner: string) =>
  one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
    [owner, `Shop ${++seq}`],
  );
async function seat(shop: string, role: string, duty: string, user?: string): Promise<{ user: string; seat: string }> {
  const who = user ?? (await newUser());
  return {
    user: who,
    seat: await one(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3::public.vendor_team_role, $4) RETURNING vendor_team_member_id AS v`,
      [shop, who, role, duty],
    ),
  };
}
/** A reading seat on the card this client booked: the way a Helper gets to a client's chat at all. */
async function reader(w: { shop: string; card: string }, duty: string, user?: string): Promise<{ user: string; seat: string }> {
  const s = await seat(w.shop, 'viewer', duty, user);
  await q(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1, $2)`, [w.card, s.seat]);
  return s;
}
const give = (thread: string, memberId: string | null) => q(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE thread_id = $1`, [thread, memberId]);
/** A seat the hosts gave: their coordinator, or a family helper with every part open. */
async function hostsSeat(event: string, role: 'wedding_planner_external' | 'family_helper', user?: string): Promise<string> {
  const who = user ?? (await newUser());
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'coordinator')`, [event, who]);
  await q(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1, $2, $3, '{"areas":{"vendors":"edit","budget":"view"}}'::jsonb, NOW())`, [event, who, role]);
  return who;
}

const TYPED = ['See you at 2pm', 'We are so excited'];
const ALL = ['Quote', 'See you at 2pm', 'System', 'We are so excited'];

/** A client of the shop with two typed lines, one about a quote and one the app wrote, and an open ask about the price. */
async function client(shop: string, owner: string) {
  const host = await newUser();
  const event = await one(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('A celebration', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  );
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, host]);
  const thread = await one(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [event, shop, host],
  );
  const card = await one(`INSERT INTO public.vendor_services (vendor_profile_id, category, title, is_active) VALUES ($1, 'photographer', 'Full day', false) RETURNING vendor_service_id AS v`, [shop]);
  await q(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1, 'photographer', 'Shop', 'considering', $2, $3)`, [event, shop, card]);
  const proposal = await one(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, total_centavos, status, valid_until)
     VALUES ($1, $2, 'Full day', 9900000, 'sent', (NOW() AT TIME ZONE 'Asia/Manila')::date + 7) RETURNING proposal_id AS v`,
    [shop, event],
  );
  const line = (body: string, sender: string | null, role: string, about: string | null = null) =>
    one(
      `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role, proposal_id)
       VALUES ($1,$2,$3,$4,$5,$6::public.chat_sender_role,$7) RETURNING message_id AS v`,
      [thread, event, shop, body, sender, role, about],
    );
  const typed = await line('We are so excited', host, 'couple');
  await line('See you at 2pm', owner, 'vendor');
  await line('Quote', owner, 'vendor', proposal);
  await line('System', null, 'system');
  await q(
    `INSERT INTO public.booking_change_asks (thread_id, event_id, vendor_profile_id, subject, proposal_id, note, asked_by, amount_centavos, raised_by)
     VALUES ($1, $2, $3, 'quote', $4, 'Can we meet here?', $5, 9000000, 'host')`,
    [thread, event, shop, proposal, host],
  );
  return { host, event, thread, typed, proposal, card };
}
/** Which of the four lines this person reads, from the table and from the function; a line a trigger adds is left out. */
const lines = (uid: string, thread: string) =>
  as(uid, async () => {
    const read = async (from: string) => (await q<{ body: string }>(`SELECT body FROM ${from} WHERE thread_id = $1 AND body = ANY ($2) ORDER BY body`, [thread, ALL])).map((r) => r.body);
    const [table, fn] = [await read('public.chat_messages'), await read('public.chat_thread_messages_read($1)')];
    assert.deepEqual(fn, table, 'the function reads what the table gives');
    return table;
  });
const asks = (uid: string, thread: string) =>
  as(uid, async () => [
    (await q(`SELECT ask_id FROM public.booking_change_asks WHERE thread_id = $1`, [thread])).length,
    (await q(`SELECT ask_id FROM public.change_asks_read($1)`, [thread])).length,
  ]);

async function world() {
  const owner = await newUser();
  const shop = await newShop(owner);
  return { owner, shop, ...(await client(shop, owner)) };
}

test('a Helper reads what people typed; Marketing and Event Crew read no line', async () => {
  const w = await world();
  assert.deepEqual(await lines((await reader(w, 'helper')).user, w.thread), TYPED);
  for (const duty of ['marketing', 'event_crew']) assert.deepEqual(await lines((await reader(w, duty)).user, w.thread), [], duty);
});

test('the owner, a Shop Manager, whoever was given the client and the hosts’ side read every line', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  const account = await seat(w.shop, 'agent', 'account_manager');
  assert.deepEqual(await lines(account.user, w.thread), [], 'not given');
  await give(w.thread, account.seat);
  for (const uid of [w.owner, manager.user, account.user, w.host, await hostsSeat(w.event, 'wedding_planner_external')]) assert.deepEqual(await lines(uid, w.thread), ALL);
});

test('a Helper in one shop keeps what a better seat gives: in another shop, or on the event', async () => {
  const w = await world();
  const both = await reader(w, 'helper');
  const theirs = await newShop(both.user);
  const own = await client(theirs, both.user);
  assert.deepEqual(await lines(both.user, own.thread), ALL, 'their own shop');
  assert.deepEqual(await lines(both.user, w.thread), TYPED);
  await reader(w, 'helper', w.host);
  assert.deepEqual(await lines(w.host, w.thread), ALL, 'a host who also helps in the shop');
});

test('an ask about the price: nothing for a reading seat, and it follows the client', async () => {
  const w = await world();
  for (const duty of ['helper', 'marketing', 'event_crew']) assert.deepEqual(await asks((await reader(w, duty)).user, w.thread), [0, 0], duty);
  const first = await seat(w.shop, 'agent', 'account_manager');
  const second = await seat(w.shop, 'agent', 'account_manager');
  await give(w.thread, first.seat);
  assert.deepEqual([await asks(first.user, w.thread), await asks(second.user, w.thread)], [[1, 1], [0, 0]]);
  // Handed over: the new one at once, the one before nothing.
  await give(w.thread, second.seat);
  assert.deepEqual([await asks(first.user, w.thread), await asks(second.user, w.thread)], [[0, 0], [1, 1]]);
  // Taken back: the shop's owner and its Shop Managers.
  await give(w.thread, null);
  assert.deepEqual([await asks(first.user, w.thread), await asks(second.user, w.thread)], [[0, 0], [0, 0]]);
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  for (const uid of [w.owner, manager.user, w.host]) assert.deepEqual(await asks(uid, w.thread), [1, 1]);
});

test('who a line is from: the shop by whoever answers its clients, never by a reading seat', async () => {
  const w = await world();
  const say = (uid: string, sentAs: string | null = null) =>
    as(uid, () => one(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sent_as) VALUES ($1,$2,$3,'Hello',$4) RETURNING sender_role AS v`, [w.thread, w.event, w.shop, sentAs])).catch(() => 'refused');
  const account = await seat(w.shop, 'agent', 'account_manager');
  await give(w.thread, account.seat);
  assert.deepEqual([await say(account.user), await say(account.user, 'vendor')], ['vendor', 'vendor'], 'given the client');
  const helper = await reader(w, 'helper');
  assert.deepEqual([await say(helper.user), await say(helper.user, 'vendor')], ['refused', 'refused'], 'the card, and no seat on the event');
  const family = await hostsSeat(w.event, 'family_helper');
  await reader(w, 'helper', family);
  assert.deepEqual([await say(family), await say(family, 'vendor')], ['coordinator', 'refused'], 'on the event too: as what they are there, never for the shop');
  assert.equal(await say(w.host), 'couple');
});

test('a group chat is as it was for a Helper who is in it', async () => {
  const w = await world();
  await q(`UPDATE public.event_vendors SET status = 'contracted' WHERE event_id = $1`, [w.event]);
  const helper = await reader(w, 'helper');
  const group = await as(w.host, () => one(`SELECT public.chat_group_create($1, 'Crew', $2) AS v`, [w.event, [helper.user]]));
  const role = await as(helper.user, () => one(`INSERT INTO public.chat_messages (thread_id, event_id, body) VALUES ($1,$2,'Load-in at 2') RETURNING sender_role AS v`, [group, w.event]));
  assert.equal(role, 'vendor');
  assert.equal((await as(helper.user, () => q(`SELECT * FROM public.chat_thread_messages_read($1) WHERE body = 'Load-in at 2'`, [group]))).length, 1);
});

/** What somebody in the chat may do, each by itself: done, or refused. */
async function doings(w: Awaited<ReturnType<typeof world>>, uid: string) {
  const poll = await one(`INSERT INTO public.chat_polls (thread_id, question, asked_by_user_id) VALUES ($1, 'Which day?', $2) RETURNING poll_id AS v`, [w.thread, w.host]);
  const choice = await one(`INSERT INTO public.chat_poll_choices (poll_id, thread_id, position, label) VALUES ($1, $2, 1, 'Friday') RETURNING choice_id AS v`, [poll, w.thread]);
  const each: Record<string, () => Promise<unknown>> = {
    line: () => q(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body) VALUES ($1,$2,$3,'Hello') RETURNING message_id`, [w.thread, w.event, w.shop]),
    heart: () => q(`INSERT INTO public.chat_message_hearts (message_id, user_id, thread_id, event_id, vendor_profile_id, hearted) VALUES ($1,$2,$3,$4,$5,true)`, [w.typed, uid, w.thread, w.event, w.shop]),
    vote: () => q(`SELECT public.chat_poll_vote($1, $2)`, [poll, choice]),
    closePoll: () => q(`SELECT public.chat_poll_close($1)`, [poll]),
    poll: () => q(`SELECT public.chat_poll_open($1, 'Which place?', ARRAY['Garden','Hall'])`, [w.thread]),
    decision: () => q(`SELECT public.chat_decision_open($1, 'The day')`, [w.thread]),
  };
  const out: Record<string, boolean> = {};
  for (const [name, act] of Object.entries(each)) {
    out[name] = await as(uid, act).then(() => true, () => false);
  }
  await q(`UPDATE public.chat_polls SET closed_at = NOW() WHERE thread_id = $1 AND closed_at IS NULL`, [w.thread]);
  return out;
}
const YES = { line: true, heart: true, vote: true, closePoll: true, poll: true, decision: true };
const NO = { line: false, heart: false, vote: false, closePoll: false, poll: false, decision: false };

test('a reading seat writes nothing as the shop: no line, heart, vote, poll or decision', async () => {
  const w = await world();
  for (const duty of ['helper', 'marketing', 'event_crew']) assert.deepEqual(await doings(w, (await reader(w, duty)).user), NO, duty);
  const helper = await reader(w, 'helper');
  await assert.rejects(as(helper.user, () => q(`SELECT public.ask_for_a_change($1, 'quote', 'Can it be more?', $2)`, [w.thread, w.proposal])));
});

test('everybody who answers in the chat goes on doing so', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  const account = await seat(w.shop, 'agent', 'account_manager');
  await give(w.thread, account.seat);
  const people = {
    owner: w.owner, manager: manager.user, account: account.user, host: w.host,
    coordinator: await hostsSeat(w.event, 'wedding_planner_external'),
    familyHelper: await hostsSeat(w.event, 'family_helper'),
  };
  for (const [who, uid] of Object.entries(people)) assert.deepEqual(await doings(w, uid), YES, who);
});

test('somebody who helps in the shop and is on the event too keeps what the event gives, reading and writing', async () => {
  const w = await world();
  // The hosts' own family helper, and the coordinator they booked through another shop.
  const familyHelper = await hostsSeat(w.event, 'family_helper');
  const coordinator = await hostsSeat(w.event, 'wedding_planner_external');
  const theirShop = await newShop(coordinator);
  await q(`UPDATE public.vendor_profiles SET services = ARRAY['planner_coordinator'] WHERE vendor_profile_id = $1`, [theirShop]);
  await q(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'planner_coordinator', 'Coordinators', 'contracted', $2)`, [w.event, theirShop]);
  for (const [who, uid] of Object.entries({ host: w.host, familyHelper, coordinator })) {
    assert.deepEqual(await lines(uid, w.thread), ALL, `${who}, before`);
    await reader(w, 'helper', uid);
    assert.deepEqual(await lines(uid, w.thread), ALL, who);
    assert.deepEqual(await doings(w, uid), YES, who);
  }
  // Somebody who coordinates without being booked for it, and whose shop supplies the event, was already a supplier here
  // (`seat_is_a_suppliers`): the event's seat opens no chat for them, so they read as the Helper they are.
  const supplier = await hostsSeat(w.event, 'wedding_planner_external');
  await reader(w, 'helper', supplier);
  assert.deepEqual(await lines(supplier, w.thread), TYPED);
  assert.deepEqual(await doings(w, supplier), NO);
});

test('polls and decisions: a Helper reads them, a role without clients none of the five tables', async () => {
  const w = await world();
  const poll = await one(`INSERT INTO public.chat_polls (thread_id, question, asked_by_user_id) VALUES ($1, 'Which day?', $2) RETURNING poll_id AS v`, [w.thread, w.host]);
  const choice = await one(`INSERT INTO public.chat_poll_choices (poll_id, thread_id, position, label) VALUES ($1, $2, 1, 'Friday') RETURNING choice_id AS v`, [poll, w.thread]);
  await q(`INSERT INTO public.chat_poll_votes (poll_id, voter_user_id, choice_id, thread_id) VALUES ($1,$2,$3,$4)`, [poll, w.host, choice, w.thread]);
  const topic = await one(`INSERT INTO public.chat_decision_topics (thread_id, title, opened_by_user_id) VALUES ($1, 'The day', $2) RETURNING topic_id AS v`, [w.thread, w.host]);
  await q(`INSERT INTO public.chat_decision_messages (topic_id, message_id, thread_id, added_by_user_id) VALUES ($1,$2,$3,$4)`, [topic, w.typed, w.thread, w.host]);
  const read = (uid: string) =>
    as(uid, async () => {
      const out: number[] = [];
      for (const t of ['chat_polls', 'chat_poll_choices', 'chat_poll_votes', 'chat_decision_topics', 'chat_decision_messages'])
        out.push((await q(`SELECT 1 FROM public.${t} WHERE thread_id = $1`, [w.thread])).length);
      return out.join('');
    });
  for (const uid of [w.owner, w.host, (await reader(w, 'helper')).user]) assert.equal(await read(uid), '11111');
  for (const duty of ['marketing', 'event_crew']) assert.equal(await read((await reader(w, duty)).user), '00000', duty);
  await reader(w, 'marketing', w.host);
  assert.equal(await read(w.host), '11111', 'a host who also works in the shop');
});

test('the functions that hand a shop an amount give a Helper none', async () => {
  // They run with their own rights, so a row rule doesn't hold in them. A new one belongs here.
  const w = await world();
  await q(`UPDATE public.event_vendors SET status = 'contracted', total_cost_php = 99000 WHERE event_id = $1`, [w.event]);
  const helper = await reader(w, 'helper');
  const rows = (uid: string, sql: string, param: string) => as(uid, () => q(sql, [param])).then((r) => r.length, (e: Error) => (/forbidden|^not_/i.test(e.message) ? 0 : Promise.reject(e)));
  const event = [`SELECT 1 FROM public.event_vendor_money_read($1) WHERE money_shown`, `SELECT 1 FROM public.vendor_payday_installments() WHERE event_id = $1`, `SELECT 1 FROM public.vendor_proposals WHERE event_id = $1`];
  const shop = [
    `SELECT 1 FROM public.vendor_deal_size($1, now() - interval '1 year')`,
    `SELECT 1 FROM public.vendor_quote_stats($1, now() - interval '1 year')`,
    `SELECT 1 FROM public.vendor_source_attribution($1, now() - interval '1 year', NULL)`,
    `SELECT 1 FROM public.vendor_win_loss($1, now() - interval '1 year')`,
    `SELECT 1 FROM public.vendor_booking_daily_series($1, 30, NULL)`,
    `SELECT 1 FROM public.vendor_booking_monthly_series($1, 3, NULL)`,
  ];
  for (const sql of event) assert.equal(await rows(helper.user, sql, w.event), 0, sql);
  for (const sql of shop) assert.equal(await rows(helper.user, sql, w.shop), 0, sql);
});
