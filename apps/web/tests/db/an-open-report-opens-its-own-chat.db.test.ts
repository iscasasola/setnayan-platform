/**
 * AN OPEN REPORT OPENS ITS OWN CHAT — migration 20271417500463.
 *
 * "Setnayan staff can read it only while a dispute about this booking is open." A report that names its booking opens to
 * the team exactly what one with an order opens, while it is open, and nothing else is opened by it.
 *
 * Run (from apps/web): tsx --test tests/db/an-open-report-opens-its-own-chat.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const FILE = '../../supabase/migrations/20271417500463_an_open_report_opens_its_own_chat.sql';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function setClaimRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function reset(): Promise<void> {
  await db.exec(`ROLLBACK`).catch(() => {});
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await setClaimRole(null).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await setClaimRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}

let seq = 0;
const uniq = () => `orc-${++seq}`;

async function newUser(firstName: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@test.local`],
  );
  const id = r.rows[0]!.id;
  await db.query(`UPDATE public.users SET first_name = $2 WHERE user_id = $1`, [id, firstName]);
  return id;
}

type World = { eventId: string; host: string; supplier: string; admin: string; stranger: string; shop: string; thread: string };

async function newWorld(): Promise<World> {
  const host = await newUser('Ana');
  const supplier = await newUser('Rosa');
  const admin = await newUser('Ops');
  const stranger = await newUser('Xia');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  const shop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles
         (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['catering']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
      [supplier, `Rosa's Catering ${uniq()}`],
    )
  ).rows[0]!.v;
  const eventId = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
       VALUES ('Ana & Miguel', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS e`,
    )
  ).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, host]);
  const thread = (
    await db.query<{ t: string }>(
      `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status)
       VALUES ($1,$2,$3,'accepted') RETURNING thread_id AS t`,
      [eventId, shop, host],
    )
  ).rows[0]!.t;
  // The host is IN the chat (the shipped membership row); an idempotent insert in case a trigger already wrote it.
  await db.query(
    `INSERT INTO public.chat_thread_members (thread_id, user_id)
     SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM public.chat_thread_members WHERE thread_id = $1 AND user_id = $2)`,
    [thread, host],
  );

  // One row in every narrowed table (seeded as the table owner — RLS is what is under test, not the writers).
  // The message is the host's own browser write (its triggers fill the sender's side).
  const msg = await as(host, async () =>
    (
      await db.query<{ m: string }>(
        `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body)
         VALUES ($1,$2,$3,'Can we move the tasting?') RETURNING message_id AS m`,
        [thread, eventId, shop],
      )
    ).rows[0]!.m,
  );
  const topic = (
    await db.query<{ t: string }>(
      `INSERT INTO public.chat_decision_topics (thread_id, title, opened_by_user_id) VALUES ($1,'Tasting day',$2) RETURNING topic_id AS t`,
      [thread, host],
    )
  ).rows[0]!.t;
  await db.query(
    `INSERT INTO public.chat_decision_messages (topic_id, message_id, thread_id, added_by_user_id) VALUES ($1,$2,$3,$4)`,
    [topic, msg, thread, host],
  );
  const poll = (
    await db.query<{ p: string }>(
      `INSERT INTO public.chat_polls (thread_id, question, asked_by_user_id) VALUES ($1,'Which Saturday?',$2) RETURNING poll_id AS p`,
      [thread, host],
    )
  ).rows[0]!.p;
  const choice = (
    await db.query<{ c: string }>(
      `INSERT INTO public.chat_poll_choices (poll_id, thread_id, position, label) VALUES ($1,$2,1,'The 5th') RETURNING choice_id AS c`,
      [poll, thread],
    )
  ).rows[0]!.c;
  await db.query(
    `INSERT INTO public.chat_poll_votes (poll_id, voter_user_id, choice_id, thread_id) VALUES ($1,$2,$3,$4)`,
    [poll, host, choice, thread],
  );
  await db.query(
    `INSERT INTO public.thread_calls (thread_id, event_id, vendor_profile_id, kind, started_by_user_id) VALUES ($1,$2,$3,'voice',$4)`,
    [thread, eventId, shop, host],
  );
  await db.query(
    `INSERT INTO public.booking_change_asks (thread_id, event_id, vendor_profile_id, subject, note) VALUES ($1,$2,$3,'quote','Fewer desserts please')`,
    [thread, eventId, shop],
  );
  return { eventId, host, supplier, admin, stranger, shop, thread };
}

const TABLES = [
  'chat_decision_topics',
  'chat_decision_messages',
  'chat_polls',
  'chat_poll_choices',
  'chat_poll_votes',
  'chat_thread_members',
  'thread_calls',
  'booking_change_asks',
] as const;

/** How many rows of THIS thread each narrowed table (and the change-asks reader) hands the caller. */
async function counts(uid: string, thread: string): Promise<Record<string, number>> {
  return as(uid, async () => {
    const out: Record<string, number> = {};
    for (const t of TABLES) {
      const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.${t} WHERE thread_id = $1`, [thread]);
      out[t] = r.rows[0]!.n;
    }
    out.change_asks_read = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.change_asks_read($1)`, [thread])).rows[0]!.n;
    return out;
  });
}
const none = Object.fromEntries([...TABLES, 'change_asks_read'].map((t) => [t, 0]));


async function book(eventId: string, shop: string): Promise<string> {
  return (
    await db.query<{ v: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, linked_vendor_profile_id, marketplace_vendor_id)
       VALUES ($1, 'catering', 'Rosa', 'contracted', $2, $2) RETURNING vendor_id AS v`,
      [eventId, shop],
    )
  ).rows[0]!.v;
}
/** As the hosts' press files it (the service role): the booking, and an order only when asked for. */
async function report(w: World, name: { booking?: string; order?: boolean }): Promise<string> {
  const order = name.order
    ? (
        await db.query<{ o: string }>(
          `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code) VALUES ($1,$2,'Catering', 1000, $3) RETURNING order_id AS o`,
          [w.host, w.eventId, `OR${++seq}REF`],
        )
      ).rows[0]!.o
    : null;
  await setClaimRole('service_role');
  const d = (
    await db.query<{ d: string }>(
      `INSERT INTO public.vendor_disputes (vendor_profile_id, order_id, event_vendor_id, opened_by_user_id, category, description)
       VALUES ($1,$2,$3,$4,'quality_issue','The album is missing') RETURNING dispute_id AS d`,
      [w.shop, order, name.booking ?? null, w.host],
    )
  ).rows[0]!.d;
  await reset();
  return d;
}
async function settle(dispute: string, status: string): Promise<void> {
  await setClaimRole('service_role');
  await db.query(`UPDATE public.vendor_disputes SET status = $2, resolved_at = now() WHERE dispute_id = $1`, [dispute, status]);
  await reset();
}
/** What the team's private-line reads ask, as this person. */
const privateLine = async (uid: string, eventId: string, shop: string) =>
  (await as(uid, () => db.query<{ x: boolean }>(`SELECT public.chat_private_in_dispute($1, $2) AS x`, [eventId, shop]))).rows[0]!.x;
const threads = async (uid: string) => (await as(uid, () => db.query<{ t: string }>(`SELECT public.admin_disputed_thread_ids() AS t`))).rows.map((r) => r.t).sort();

test('a report on a booking without a bill opens to the team what one with an order opens, no more', async () => {
  const bill = await newWorld();
  await report(bill, { order: true });
  const booking = await newWorld();
  await report(booking, { booking: await book(booking.eventId, booking.shop) });
  const withBill = await counts(bill.admin, bill.thread);
  assert.notDeepEqual(withBill, none, 'an order’s report opens nothing here, so the comparison proves nothing');
  assert.deepEqual(await counts(booking.admin, booking.thread), withBill);
  assert.deepEqual(await threads(booking.admin), [bill.thread, booking.thread].sort(), 'the two reported chats, once each');
  assert.equal(await privateLine(booking.admin, booking.eventId, booking.shop), true);
  // Both named on one report: the chat is there once.
  const both = await newWorld();
  await report(both, { order: true, booking: await book(both.eventId, both.shop) });
  assert.equal((await threads(both.admin)).filter((t) => t === both.thread).length, 1);
});

test('it closes the moment the hosts say it is sorted, and when the team decides', async () => {
  for (const status of ['withdrawn', 'resolved_for_couple', 'resolved_for_vendor']) {
    const w = await newWorld();
    const d = await report(w, { booking: await book(w.eventId, w.shop) });
    assert.notDeepEqual(await counts(w.admin, w.thread), none);
    await settle(d, status);
    assert.deepEqual(await counts(w.admin, w.thread), none, status);
    assert.equal(await privateLine(w.admin, w.eventId, w.shop), false, status);
    assert.ok(!(await threads(w.admin)).includes(w.thread), status);
  }
});

test('a report without a booking, as every older row, opens nothing by itself', async () => {
  const w = await newWorld();
  await book(w.eventId, w.shop);
  // Its order is on no event: only the report's own event could open anything, and it has none.
  const order = (
    await db.query<{ o: string }>(`INSERT INTO public.orders (user_id, description, requested_total_php, reference_code) VALUES ($1,'Catering',1000,$2) RETURNING order_id AS o`, [w.host, `OR${++seq}REF`])
  ).rows[0]!.o;
  await db.query(`INSERT INTO public.vendor_disputes (vendor_profile_id, order_id, event_id, opened_by_user_id, category, description) VALUES ($1,$2,$3,$4,'other','x')`, [w.shop, order, w.eventId, w.host]);
  assert.deepEqual(await counts(w.admin, w.thread), none);
  assert.equal(await privateLine(w.admin, w.eventId, w.shop), false);
});

test('another shop of the same event, and another event of the same shop, stay closed', async () => {
  const w = await newWorld();
  await report(w, { booking: await book(w.eventId, w.shop) });
  const chat = async (eventId: string, shop: string, by: string) =>
    (await db.query<{ t: string }>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1,$2,$3,'accepted') RETURNING thread_id AS t`, [eventId, shop, by])).rows[0]!.t;
  const other = await newWorld();
  const otherShop = await chat(w.eventId, other.shop, w.host);
  const otherEvent = await chat(other.eventId, w.shop, other.host);
  const open = await threads(w.admin);
  assert.ok(open.includes(w.thread));
  for (const closed of [otherShop, otherEvent, other.thread]) assert.ok(!open.includes(closed));
  assert.equal(await privateLine(w.admin, w.eventId, other.shop), false);
  assert.equal(await privateLine(w.admin, other.eventId, w.shop), false);
});

test('nobody but the team gets anything from it, and the host and the shop read what they read before', async () => {
  const w = await newWorld();
  const booking = await book(w.eventId, w.shop);
  const before = [await counts(w.host, w.thread), await counts(w.supplier, w.thread), await counts(w.stranger, w.thread)];
  await report(w, { booking });
  assert.deepEqual([await counts(w.host, w.thread), await counts(w.supplier, w.thread), await counts(w.stranger, w.thread)], before);
  for (const uid of [w.host, w.supplier, w.stranger]) {
    assert.deepEqual(await threads(uid), []);
    assert.equal(await privateLine(uid, w.eventId, w.shop), false);
  }
});

test('a file in the chat belongs to the booking once it is reported, also after the report is settled or withdrawn', async () => {
  const w = await newWorld();
  const msg = (await db.query<{ m: string }>(`SELECT message_id AS m FROM public.chat_messages WHERE thread_id = $1 AND proposal_id IS NULL ORDER BY created_at DESC LIMIT 1`, [w.thread])).rows[0]!.m;
  await db.query(`DELETE FROM public.chat_decision_messages WHERE thread_id = $1`, [w.thread]);
  const held = async () => (await db.query<{ x: boolean }>(`SELECT public.chat_message_is_booking_file($1) AS x`, [msg])).rows[0]!.x;
  const booking = await book(w.eventId, w.shop);
  await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [booking]);
  assert.equal(await held(), false, 'held already, so this proves nothing');
  const d = await report(w, { booking });
  assert.equal(await held(), true);
  for (const status of ['withdrawn', 'resolved_for_couple']) {
    await settle(d, status);
    assert.equal(await held(), true, status);
  }
});

test('who may call the three functions is as before', async () => {
  const may = async (fn: string, role: string) => (await db.query<{ x: boolean }>(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS x`, [role, fn])).rows[0]!.x;
  const all: Record<string, boolean[]> = {};
  for (const fn of ['public.admin_disputed_thread_ids()', 'public.chat_private_in_dispute(uuid,uuid)', 'public.chat_message_is_booking_file(uuid)']) {
    all[fn] = [await may(fn, 'anon'), await may(fn, 'authenticated'), await may(fn, 'service_role')];
  }
  assert.deepEqual(all, {
    'public.admin_disputed_thread_ids()': [false, true, true],
    'public.chat_private_in_dispute(uuid,uuid)': [false, true, true],
    'public.chat_message_is_booking_file(uuid)': [false, false, true],
  });
});

test('run twice, it is the same', async () => {
  await db.exec(readFileSync(FILE, 'utf8'));
  const w = await newWorld();
  await report(w, { booking: await book(w.eventId, w.shop) });
  assert.notDeepEqual(await counts(w.admin, w.thread), none);
});
