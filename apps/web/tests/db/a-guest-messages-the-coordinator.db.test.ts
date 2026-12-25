/**
 * 💬 MESSAGE THE COORDINATOR (migrations 20271381590094 + 20271382547823), asserted against the REPLAYED schema — the
 * writer is called as the service role exactly as POST /api/guest/day-message calls it; every read goes through a real
 * `authenticated` session.
 *
 * The Event Hub day template, owner-approved 8 Dec 2026 (drawing PR #8894, PLAN §5.3): "an in-app message, reusing Ask
 * the hosts. No call button." · "An event with no coordinator: does the same row message the hosts? — Yes."
 *
 *   1 · with a coordinator, a guest's message is ONE guest-lane row of the day-of stream (kind `request`, its author
 *       named, and the name the bell says snapshotted on the row) and one in-app notice per coordinator — the booked
 *       shop's owner and team to Run the day, a coordinator seat to Home — and the hosts are not told twice; no email;
 *       the writer RETURNS the notices it wrote (`notified`), the list the route pushes;
 *   2 · with none, the same message goes to every host, and only to them;
 *   3 · refused, and nothing written: a guest of ANOTHER event than the one named (review 1, B1), an unknown or
 *       removed guest, a blocked guest, an empty or too-long message, the sixth in an hour; and nobody signed in can
 *       call the writer;
 *   4 · the guest lane is read by the hosts and the coordinator — never by another guest with an account, who
 *       reads no lane; and a row that is not the guest lane cannot name a guest.
 *   5 · who is a coordinator is THE booking fact (`booking_is_a_coordinators`, review 1 item 2): a shop booked on a
 *       coordinator CARD is told though its own list is another trade; a shop booked for another card is not.
 *   6 · HOSTS GET THE LIST (owner, 9 Dec 2026): with no coordinator, a host marks a guest's message Seen, then Done,
 *       through their own session — the Seen · Done of Home's "Messages from guests" (`setDayRequestStatus`); a
 *       coordinator who holds a seat (not a booked shop) does too; another guest with an account changes nothing.
 *
 * 🛡 Sabotage (run 8 Dec 2026, restored → green): the RESTRICTIVE read policy dropped → test 4 red (the guest member
 *    read the guest's message); the coordinator branch made to notify the couple → test 1 red;
 *    `services_make_a_coordinator(vp.services)` put back in day_message_coordinator_ids → test 5 red.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { GUEST_DAY_MESSAGE_NOTICE } from '../../lib/guest-day-message-rule';

let replay: ReplayResult;
let db: PGlite;

const W = {
  withCoord: '',
  noCoord: '',
  host: '',
  cohost: '',
  shopOwner: '',
  shopTeam: '',
  seatCoord: '',
  guestMember: '',
  soloHost: '',
  guest: '',
  blockedGuest: '',
  removedGuest: '',
  soloGuest: '',
  cardEvent: '',
  cardShopOwner: '',
  lightsOwner: '',
  cardGuest: '',
};

async function newUser(email: string, name: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [email],
  );
  const id = r.rows[0]!.id;
  await db.query(`UPDATE public.users SET display_name = $2 WHERE user_id = $1`, [id, name]);
  return id;
}
async function newEvent(name: string): Promise<string> {
  return (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`, [name])).rows[0]!.event_id;
}
async function member(eventId: string, uid: string, type: string): Promise<void> {
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3)`, [eventId, uid, type]);
}
async function newGuest(eventId: string, first: string): Promise<string> {
  const id = (await db.query<{ v: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, $2, 'Cruz', 'both', 'friends') RETURNING guest_id AS v`,
    [eventId, first],
  )).rows[0]!.v;
  eventOf.set(id, eventId);
  return id;
}
type Sent = {
  status: string;
  to: string;
  request_id: string;
  event_id: string;
  told: number;
  notified: Array<{ user_id: string; related_url: string }>;
  title: string;
  body: string;
};
/** The event of each guest, as the route names the page's event (the writer refuses a mismatch). */
const eventOf = new Map<string, string>();
async function send(guestId: string, body: string, eventId?: string): Promise<{ r: Sent | null; error: string | null }> {
  try {
    const res = await db.query<{ r: Sent }>(`SELECT public.guest_send_day_message($1, $2, $3) AS r`, [
      guestId,
      eventId ?? eventOf.get(guestId) ?? '00000000-0000-0000-0000-000000000000',
      body,
    ]);
    return { r: res.rows[0]!.r, error: null };
  } catch (e) {
    return { r: null, error: (e as Error).message };
  }
}
async function notices(eventId: string): Promise<Array<{ user_id: string; title: string; body: string; related_url: string }>> {
  return (await db.query<{ user_id: string; title: string; body: string; related_url: string }>(
    `SELECT user_id, title, body, related_url FROM public.notifications WHERE type = $2::public.notification_type AND event_id = $1 ORDER BY user_id`,
    [eventId, GUEST_DAY_MESSAGE_NOTICE],
  )).rows;
}
async function guestRows(eventId: string): Promise<number> {
  return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.event_day_requests WHERE event_id = $1 AND origin = 'guest'`, [eventId])).rows[0]!.n;
}
async function emails(): Promise<number> {
  return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.email_deliveries`)).rows[0]!.n;
}
async function asUser<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  if (uid) {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec(`SET ROLE authenticated`);
  } else {
    await db.exec(`SET ROLE anon`);
  }
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`).catch(() => {});
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
async function readsAs(uid: string, eventId: string): Promise<string[]> {
  return asUser(uid, async () =>
    (await db.query<{ origin: string }>(`SELECT origin::text AS origin FROM public.event_day_requests WHERE event_id = $1 ORDER BY origin`, [eventId])).rows.map((r) => r.origin),
  );
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;

  W.host = await newUser('gmc-host@guest-message.test', 'Claire');
  W.cohost = await newUser('gmc-cohost@guest-message.test', 'Ice');
  W.shopOwner = await newUser('gmc-shop@guest-message.test', 'Ana');
  W.shopTeam = await newUser('gmc-team@guest-message.test', 'Bea');
  W.seatCoord = await newUser('gmc-seat@guest-message.test', 'Tita Lorna');
  W.guestMember = await newUser('gmc-guest@guest-message.test', 'Gina');
  W.soloHost = await newUser('gmc-solo@guest-message.test', 'Sol');

  W.withCoord = await newEvent('With a coordinator');
  W.noCoord = await newEvent('With no coordinator');

  await member(W.withCoord, W.host, 'couple');
  await member(W.withCoord, W.cohost, 'couple');
  await member(W.withCoord, W.seatCoord, 'coordinator');
  await member(W.withCoord, W.guestMember, 'guest');
  await member(W.noCoord, W.soloHost, 'couple');
  await member(W.noCoord, W.guestMember, 'guest');

  // The booked coordinator shop — its owner and one live team member.
  const shop = (await db.query<{ v: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
     VALUES ($1, 'Ayos Coordination', 'Manila', ARRAY['day_of_coordinator']::text[]) RETURNING vendor_profile_id AS v`,
    [W.shopOwner],
  )).rows[0]!.v;
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin')`, [shop, W.shopTeam]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1, 'planner_coordinator', 'Ayos Coordination', 'contracted', $2, 50000)`,
    [W.withCoord, shop],
  );

  W.guest = await newGuest(W.withCoord, 'Rosa');
  W.blockedGuest = await newGuest(W.withCoord, 'Loud');
  W.removedGuest = await newGuest(W.withCoord, 'Gone');
  W.soloGuest = await newGuest(W.noCoord, 'Nena');
  await db.query(`INSERT INTO public.guest_message_blocks (event_id, guest_id) VALUES ($1, $2)`, [W.withCoord, W.blockedGuest]);
  await db.query(`UPDATE public.guests SET deleted_at = now() WHERE guest_id = $1`, [W.removedGuest]);

  // Test 5: one event, two booked shops whose own lists are lights — one booked on a coordinator CARD, one on a lights card.
  W.cardEvent = await newEvent('A coordinator by the card');
  await member(W.cardEvent, await newUser('gmc-cardhost@guest-message.test', 'Pia'), 'couple');
  W.cardShopOwner = await newUser('gmc-cardshop@guest-message.test', 'Liwanag');
  W.lightsOwner = await newUser('gmc-lights@guest-message.test', 'Ilaw');
  for (const [owner, category] of [[W.cardShopOwner, 'day_of_coordinator'], [W.lightsOwner, 'lights_and_sound']] as const) {
    const s = (await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
       VALUES ($1, $2, 'Manila', ARRAY['lights_and_sound']::text[]) RETURNING vendor_profile_id AS v`,
      [owner, `Shop of ${category}`],
    )).rows[0]!.v;
    const card = (await db.query<{ v: string }>(
      `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key)
       VALUES ($1, $2, 1000, FALSE, 'vendor-media/guest-message/cover.jpg') RETURNING vendor_service_id AS v`,
      [s, category],
    )).rows[0]!.v;
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id)
       VALUES ($1, 'lights_and_sound', 'Liwanag', 'contracted', $2, $3)`,
      [W.cardEvent, s, card],
    );
  }
  W.cardGuest = await newGuest(W.cardEvent, 'Dina');

  // A row of another lane, so test 4 can see the guest member still reads what it read before.
  await db.query(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id) VALUES ($1, 'couple', 'Cake is late', $2)`, [W.withCoord, W.host]);
});

after(async () => {
  await replay?.db.close();
});

test('1 · with a coordinator: one guest-lane row, one notice per coordinator, the hosts not told, no email', async () => {
  assert.equal((await db.query<{ v: string }>(`SELECT public.guest_day_message_goes_to($1) AS v`, [W.withCoord])).rows[0]!.v, 'coordinator');
  const emailsBefore = await emails();
  const { r, error } = await send(W.guest, '  Table 4 needs a high chair, please  ');
  assert.equal(error, null, `the guest could not send: ${error}`);
  assert.equal(r?.status, 'ok');
  assert.equal(r?.to, 'coordinator');
  assert.equal(r?.told, 3, 'not every coordinator was told');
  assert.equal(r?.event_id, W.withCoord);

  const row = (await db.query<{ origin: string; kind: string; status: string; body: string; author_guest_id: string; author_guest_name: string; author_user_id: string | null }>(
    `SELECT origin::text, kind::text, status::text, body, author_guest_id, author_guest_name, author_user_id FROM public.event_day_requests WHERE request_id = $1`,
    [r!.request_id],
  )).rows[0]!;
  assert.deepEqual(
    { origin: row.origin, kind: row.kind, status: row.status, body: row.body, author: row.author_guest_id, name: row.author_guest_name, user: row.author_user_id },
    { origin: 'guest', kind: 'request', status: 'open', body: 'Table 4 needs a high chair, please', author: W.guest, name: 'Rosa Cruz', user: null },
  );

  const told = await notices(W.withCoord);
  // The writer hands back exactly the notices it wrote — the route's push list — with the one title and body.
  assert.deepEqual(
    r!.notified.map((n) => `${n.user_id} ${n.related_url}`).sort(),
    told.map((n) => `${n.user_id} ${n.related_url}`).sort(),
    'the notices returned are not the notices written',
  );
  assert.equal(r!.title, 'Message from Rosa Cruz');
  assert.equal(r!.body, 'Table 4 needs a high chair, please');
  // A rename after the send does not rewrite who sent it: the bell and the inbox keep one name.
  await db.query(`UPDATE public.guests SET display_name = 'Rosie' WHERE guest_id = $1`, [W.guest]);
  assert.equal(
    (await db.query<{ v: string }>(`SELECT author_guest_name AS v FROM public.event_day_requests WHERE request_id = $1`, [r!.request_id])).rows[0]!.v,
    'Rosa Cruz',
  );
  assert.deepEqual(told.map((n) => n.user_id).sort(), [W.shopOwner, W.shopTeam, W.seatCoord].sort(), 'the notice missed a coordinator or reached a host');
  for (const n of told) {
    assert.equal(n.title, 'Message from Rosa Cruz');
    assert.equal(n.body, 'Table 4 needs a high chair, please');
    const want = n.user_id === W.seatCoord ? `/dashboard/${W.withCoord}` : `/vendor-dashboard/on-the-day?event=${W.withCoord}`;
    assert.equal(n.related_url, want, 'the notice does not open the desk the coordinator reads');
  }
  assert.equal(await emails(), emailsBefore, 'a guest message queued an email');
});

test('2 · with no coordinator: the same message goes to every host, and only to them', async () => {
  assert.equal((await db.query<{ v: string }>(`SELECT public.guest_day_message_goes_to($1) AS v`, [W.noCoord])).rows[0]!.v, 'hosts');
  const { r, error } = await send(W.soloGuest, 'Where is the parking?');
  assert.equal(error, null, error ?? '');
  assert.equal(r?.to, 'hosts');
  const told = await notices(W.noCoord);
  assert.deepEqual(told.map((n) => n.user_id), [W.soloHost], 'a guest member or nobody was told instead of the host');
  assert.equal(told[0]!.related_url, `/dashboard/${W.noCoord}`);
  assert.equal(await guestRows(W.noCoord), 1);
});

test('3 · refused, and nothing written — an unknown, removed or blocked guest, a bad message, the sixth in an hour, any signed-in caller', async () => {
  const rows = await guestRows(W.withCoord);
  const told = (await notices(W.withCoord)).length;
  const other = await send(W.guest, 'hi', W.noCoord);
  assert.ok(other.error?.includes('daymsg:other_event'), `a guest wrote to another event: ${other.error ?? JSON.stringify(other.r)}`);
  for (const [why, guest, body, code] of [
    ['an unknown guest', '00000000-0000-0000-0000-000000000000', 'hi', 'daymsg:unknown_guest'],
    ['a removed guest', W.removedGuest, 'hi', 'daymsg:unknown_guest'],
    ['a blocked guest', W.blockedGuest, 'hi', 'daymsg:blocked'],
    ['an empty message', W.guest, '   ', 'daymsg:bad_body'],
    ['a message over 240', W.guest, 'x'.repeat(241), 'daymsg:bad_body'],
  ] as const) {
    const res = await send(guest, body);
    assert.ok(res.error?.includes(code), `${why}: expected ${code}, got ${res.error ?? JSON.stringify(res.r)}`);
  }
  assert.equal(await guestRows(W.withCoord), rows, 'a refused message still wrote a row');
  assert.equal((await notices(W.withCoord)).length, told, 'a refused message still told someone');

  // Five in a rolling hour: four more pass (one was sent in test 1), the sixth is refused.
  for (let i = 0; i < 4; i += 1) assert.equal((await send(W.guest, `again ${i}`)).r?.status, 'ok');
  const sixth = await send(W.guest, 'one more');
  assert.ok(sixth.error?.includes('daymsg:rate_limited'), `the sixth in an hour went through: ${JSON.stringify(sixth)}`);
  assert.equal(await guestRows(W.withCoord), rows + 4);

  // Nobody signed in may call it — not a host, not the guest member, not anon.
  for (const uid of [W.host, W.guestMember, null]) {
    const res = await asUser(uid, () => send(W.guest, 'from a browser'));
    assert.ok(res.error && /permission denied/i.test(res.error), `a ${uid ?? 'signed-out'} caller could call the writer: ${JSON.stringify(res)}`);
  }
});

test('4 · the guest lane is read by the hosts and the coordinator, never by another guest; only the guest lane names a guest', async () => {
  assert.ok((await readsAs(W.host, W.withCoord)).includes('guest'), 'a host cannot read a guest’s message');
  assert.ok((await readsAs(W.seatCoord, W.withCoord)).includes('guest'), 'the coordinator seat cannot read a guest’s message');
  assert.ok((await readsAs(W.shopOwner, W.withCoord)).includes('guest'), 'the booked coordinator cannot read a guest’s message');

  const guestReads = await readsAs(W.guestMember, W.withCoord);
  assert.ok(!guestReads.includes('guest'), 'another guest with an account reads a guest’s message');
  // The lanes are the team's list (20271395699583): an invited member reads none of them, and the hosts still read theirs.
  assert.deepEqual(guestReads, [], 'an invited member reads the team’s day list');
  assert.ok((await readsAs(W.host, W.withCoord)).includes('couple'), 'a host lost the couple’s lane');

  await assert.rejects(
    db.query(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_guest_id) VALUES ($1, 'couple', 'x', $2, $3)`, [W.withCoord, W.host, W.guest]),
    /event_day_requests_guest_only_on_guest_lane/,
    'a couple-lane row named a guest',
  );
  await assert.rejects(
    db.query(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_guest_name) VALUES ($1, 'couple', 'x', $2, 'Rosa')`, [W.withCoord, W.host]),
    /event_day_requests_guest_name_only_on_guest_lane/,
    'a couple-lane row carried a guest’s name',
  );
});

test('5 · a coordinator is THE booking fact: booked on a coordinator card → told; booked on another card → not', async () => {
  assert.equal((await db.query<{ v: string }>(`SELECT public.guest_day_message_goes_to($1) AS v`, [W.cardEvent])).rows[0]!.v, 'coordinator');
  const { r, error } = await send(W.cardGuest, 'The lights by the stage are off');
  assert.equal(error, null, error ?? '');
  assert.equal(r?.to, 'coordinator');
  assert.deepEqual(
    (await notices(W.cardEvent)).map((n) => n.user_id),
    [W.cardShopOwner],
    'the card-booked coordinator was not told, or the lights shop was',
  );
});

test('6 · hosts get the list: a host, and a coordinator seat, mark a guest’s message Seen then Done; another guest cannot', async () => {
  // Test 2 sent Nena's message on the event with no coordinator; test 1 sent Rosa's on the event with one.
  const mark = (uid: string, eventId: string, status: string) =>
    asUser(uid, async () =>
      (await db.query<{ request_id: string }>(
        `UPDATE public.event_day_requests SET status = $2::public.day_request_status WHERE event_id = $1 AND origin = 'guest' RETURNING request_id`,
        [eventId, status],
      )).rows.length,
    );
  const statusOf = async (eventId: string) =>
    (await db.query<{ s: string }>(`SELECT DISTINCT status::text AS s FROM public.event_day_requests WHERE event_id = $1 AND origin = 'guest'`, [eventId])).rows.map((r) => r.s);

  assert.ok((await readsAs(W.soloHost, W.noCoord)).includes('guest'), 'the host of an event with no coordinator cannot read the guest’s message');
  assert.ok((await mark(W.soloHost, W.noCoord, 'acknowledged')) > 0, 'the host could not mark the guest’s message Seen');
  assert.deepEqual(await statusOf(W.noCoord), ['acknowledged']);
  assert.ok((await mark(W.soloHost, W.noCoord, 'resolved')) > 0, 'the host could not mark the guest’s message Done');
  assert.deepEqual(await statusOf(W.noCoord), ['resolved']);

  assert.equal(await mark(W.guestMember, W.noCoord, 'open'), 0, 'another guest with an account reopened a guest’s message');
  assert.deepEqual(await statusOf(W.noCoord), ['resolved']);

  assert.ok((await mark(W.seatCoord, W.withCoord, 'acknowledged')) > 0, 'the coordinator seat could not mark the guest’s message Seen');
  assert.equal(await mark(W.guestMember, W.withCoord, 'resolved'), 0, 'another guest with an account cleared a guest’s message');
  assert.deepEqual(await statusOf(W.withCoord), ['acknowledged']);
});

test('7 · only the writer writes who wrote it: a host, the coordinator seat and the booked shop cannot touch author_guest_*, and can still mark Seen · Done', async () => {
  // Review 5: 20271013100000 granted INSERT/UPDATE on the WHOLE table, so the two new
  // columns came in writable by every signed-in user the row policy admits. They are
  // now left out of the column grants; only guest_send_day_message writes them.
  const authorOf = async (eventId: string) =>
    (await db.query<{ id: string | null; name: string | null }>(
      `SELECT author_guest_id::text AS id, author_guest_name AS name FROM public.event_day_requests WHERE event_id = $1 AND origin = 'guest' ORDER BY created_at LIMIT 1`,
      [eventId],
    )).rows[0]!;
  /** The rows the statement touched, or the SQLSTATE it was refused with. */
  const tryAs = (uid: string, sql: string, params: unknown[]) =>
    asUser(uid, async () => {
      try {
        return { rows: (await db.query(sql, params)).rows.length, code: null as string | null };
      } catch (e) {
        return { rows: 0, code: (e as { code?: string }).code ?? String(e) };
      }
    });

  const before = { with: await authorOf(W.withCoord), no: await authorOf(W.noCoord) };
  assert.ok(before.with.id && before.with.name, 'the guest’s message on the event with a coordinator has no author to protect');
  assert.ok(before.no.id && before.no.name, 'the guest’s message on the event with no coordinator has no author to protect');

  const people: Array<[string, string, string]> = [
    ['a host', W.host, W.withCoord],
    ['the coordinator seat', W.seatCoord, W.withCoord],
    ['the booked shop', W.shopOwner, W.withCoord],
    ['the host of an event with no coordinator', W.soloHost, W.noCoord],
  ];
  for (const [who, uid, eventId] of people) {
    const rename = await tryAs(uid,
      `UPDATE public.event_day_requests SET author_guest_name = 'Someone else' WHERE event_id = $1 AND origin = 'guest' RETURNING request_id`,
      [eventId]);
    assert.equal(rename.rows, 0, `${who} rewrote the guest’s name on a guest’s message`);
    assert.equal(rename.code, '42501', `${who}: renaming the guest was not refused for want of the privilege (got ${rename.code})`);

    const unlink = await tryAs(uid,
      `UPDATE public.event_day_requests SET author_guest_id = NULL WHERE event_id = $1 AND origin = 'guest' RETURNING request_id`,
      [eventId]);
    assert.equal(unlink.rows, 0, `${who} cut the guest off their own message`);
    assert.equal(unlink.code, '42501', `${who}: unlinking the guest was not refused for want of the privilege (got ${unlink.code})`);

    const forge = await tryAs(uid,
      `INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_user_id, author_guest_name) VALUES ($1, 'guest', 'request', 'forged', $2, 'Rosa') RETURNING request_id`,
      [eventId, uid]);
    assert.equal(forge.rows, 0, `${who} wrote a message in a guest’s name`);
    assert.equal(forge.code, '42501', `${who}: writing in a guest’s name was not refused for want of the privilege (got ${forge.code})`);
  }
  assert.deepEqual(await authorOf(W.withCoord), before.with, 'the guest’s author changed on the event with a coordinator');
  assert.deepEqual(await authorOf(W.noCoord), before.no, 'the guest’s author changed on the event with no coordinator');

  // The triage the hosts and the coordinator do is untouched: status + who cleared it.
  for (const [who, uid, eventId] of [people[1]!, people[3]!]) {
    for (const status of ['acknowledged', 'resolved'] as const) {
      const res = await tryAs(uid,
        `UPDATE public.event_day_requests SET status = $2::public.day_request_status, resolved_by_user_id = CASE WHEN $2 = 'resolved' THEN $3::uuid END WHERE event_id = $1 AND origin = 'guest' RETURNING request_id`,
        [eventId, status, uid]);
      assert.equal(res.code, null, `${who} could not mark the guest’s message ${status} (${res.code})`);
      assert.ok(res.rows > 0, `${who} marked the guest’s message ${status} on no row`);
    }
  }
  // The stream's own lanes still file as before: an insert that names no guest column passes.
  const filed = await tryAs(W.host,
    `INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_user_id) VALUES ($1, 'host', 'issue', 'a host note', $2) RETURNING request_id`,
    [W.withCoord, W.host]);
  assert.equal(filed.code, null, `a host could no longer file on the host lane (${filed.code})`);
  assert.equal(filed.rows, 1);
});
