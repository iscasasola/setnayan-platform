/**
 * 💬 MESSAGE THE COORDINATOR (migrations 20271381590094 + 20271382547823), asserted against the REPLAYED schema — the
 * writer is called as the service role exactly as POST /api/guest/day-message calls it; every read goes through a real
 * `authenticated` session.
 *
 * The Event Hub day template, owner-approved 8 Dec 2026 (drawing PR #8894, PLAN §5.3): "an in-app message, reusing Ask
 * the hosts. No call button." · "An event with no coordinator: does the same row message the hosts? — Yes."
 *
 *   1 · with a coordinator, a guest's message is ONE guest-lane row of the day-of stream (kind `request`, its author
 *       named) and one in-app notice per coordinator — the booked shop's owner and team to Run the day, a coordinator
 *       seat to Home — and the hosts are not told twice; no email;
 *   2 · with none, the same message goes to every host, and only to them;
 *   3 · refused, and nothing written: an unknown or removed guest, a blocked guest, an empty or too-long message, the
 *       sixth in an hour; and nobody signed in can call the writer;
 *   4 · the guest lane is read by the hosts and the coordinator — never by another guest with an account, who still
 *       reads the lanes it read before; and a row that is not the guest lane cannot name a guest.
 *
 * 🛡 Sabotage (run 8 Dec 2026, restored → green): the RESTRICTIVE read policy dropped → test 4 red (the guest member
 *    read the guest's message); the coordinator branch made to notify the couple → test 1 red.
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
  return (await db.query<{ v: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, $2, 'Cruz', 'both', 'friends') RETURNING guest_id AS v`,
    [eventId, first],
  )).rows[0]!.v;
}
type Sent = { status: string; to: string; request_id: string; told: number };
async function send(guestId: string, body: string): Promise<{ r: Sent | null; error: string | null }> {
  try {
    const res = await db.query<{ r: Sent }>(`SELECT public.guest_send_day_message($1, $2) AS r`, [guestId, body]);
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

  const row = (await db.query<{ origin: string; kind: string; status: string; body: string; author_guest_id: string; author_user_id: string | null }>(
    `SELECT origin::text, kind::text, status::text, body, author_guest_id, author_user_id FROM public.event_day_requests WHERE request_id = $1`,
    [r!.request_id],
  )).rows[0]!;
  assert.deepEqual(
    { origin: row.origin, kind: row.kind, status: row.status, body: row.body, author: row.author_guest_id, user: row.author_user_id },
    { origin: 'guest', kind: 'request', status: 'open', body: 'Table 4 needs a high chair, please', author: W.guest, user: null },
  );

  const told = await notices(W.withCoord);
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
  assert.ok(guestReads.includes('couple'), 'the guest lane’s rule took away a lane the member read before');

  await assert.rejects(
    db.query(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_guest_id) VALUES ($1, 'couple', 'x', $2, $3)`, [W.withCoord, W.host, W.guest]),
    /event_day_requests_guest_only_on_guest_lane/,
    'a couple-lane row named a guest',
  );
});
