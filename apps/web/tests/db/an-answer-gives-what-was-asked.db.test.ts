/**
 * 🔑 AN ANSWER GIVES WHAT WAS ASKED — against the REPLAYED schema, every read and answer through a real `authenticated`
 * session, counting real rows as the supplier (migration 20271403602277).
 *
 *   1 · one part asked and granted opens that part and no other, for a seat that is new;
 *   2 · the same for a seat that is opened again, or was invited and never accepted;
 *   3 · a live seat keeps what it holds: with a list of parts, and an older one without a list;
 *   4 · a removed person's ask is the hosts': the coordinator is refused with nothing written, and the ask stays open;
 *   5 · a removal hands an ask that is already waiting to the hosts;
 *   6 · a booked coordinator is given exactly the granted parts, on Edit.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const NARROW = { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false };
const COORDINATOR_AREAS = {
  guest_list: 'edit', seat_plan: 'edit', schedule: 'edit', vendors: 'edit',
  invitations: 'edit', mood_board: 'view', budget: null, photos: null,
};

const W = {
  eventId: '',
  otherEventId: '',
  host: '',
  coordinator: '',
  coordinator2: '',
  photographer: '',
  florist: '',
  stranger: '',
  photoShop: '',
  coordShop: '',
  floristShop: '',
  coordShop2: '',
  guestId: '',
  guest2Id: '',
  tableId: '',
  floristRow: '',
  blockId: '',
};

async function asUser(uid: string): Promise<void> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
}
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
}
async function as<T = Record<string, unknown>>(
  uid: string,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; error: string | null }> {
  await asUser(uid);
  try {
    const r = await db.query<T>(sql, params);
    return { rows: r.rows, error: null };
  } catch (e) {
    return { rows: [], error: (e as Error).message };
  } finally {
    await reset();
  }
}
async function newUser(email: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [email],
  );
  return r.rows[0]!.id;
}
async function bookedShop(uid: string, name: string, services: string[], category: string, eventId = W.eventId): Promise<string> {
  const vp = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', $3::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id`,
    [uid, name, services],
  );
  const shop = vp.rows[0]!.vendor_profile_id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, total_cost_php, contact_phone, contact_email)
     VALUES ($1, $2, $3::public.vendor_category, 'contracted', $4, 50000, '09170000001', 'shop@example.test')`,
    [eventId, name, category, shop],
  );
  return shop;
}
async function seat(uid: string, perms: unknown, role = 'wedding_planner_external'): Promise<void> {
  await db.query(
    `INSERT INTO public.event_moderators (event_id, role_subtype, permissions_json, invited_by_user_id, user_id, accepted_at)
     VALUES ($1, $2, $3::jsonb, $4, $5, now())
     ON CONFLICT (event_id, user_id) DO UPDATE SET permissions_json = EXCLUDED.permissions_json, removed_at = NULL`,
    [W.eventId, role, JSON.stringify(perms), W.host, uid],
  );
}
async function ask(uid: string, shop: string, areas: string[]): Promise<{ id: string | null; error: string | null }> {
  const r = await as<{ request_id: string }>(
    uid,
    `INSERT INTO public.event_access_requests (event_id, requester_user_id, vendor_profile_id, requested_areas)
     VALUES ($1, $2, $3, $4::text[]) RETURNING request_id`,
    [W.eventId, uid, shop, areas],
  );
  return { id: r.rows[0]?.request_id ?? null, error: r.error };
}
async function answer(uid: string, requestId: string, verdicts: Record<string, string>) {
  return as<{ r: Record<string, unknown> }>(uid, `SELECT public.answer_area_access_request($1, $2::jsonb) AS r`, [
    requestId,
    JSON.stringify(verdicts),
  ]);
}
async function levelOf(uid: string, area: string): Promise<string | null> {
  const r = await as<{ l: string | null }>(uid, `SELECT public.moderator_area_level($1, $2) AS l`, [W.eventId, area]);
  return r.rows[0]?.l ?? null;
}
async function owner<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await reset();
  return (await db.query<T>(sql, params)).rows;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;

  W.host = await newUser('host@final-say.test');
  W.coordinator = await newUser('coordinator@final-say.test');
  W.coordinator2 = await newUser('coordinator2@final-say.test');
  W.photographer = await newUser('photographer@final-say.test');
  W.florist = await newUser('florist@final-say.test');
  W.stranger = await newUser('stranger@final-say.test');

  W.eventId = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('Final Say', 'birthday') RETURNING event_id`,
  )).rows[0]!.event_id;
  W.otherEventId = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('Elsewhere', 'birthday') RETURNING event_id`,
  )).rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type, joined_via) VALUES ($1, $2, 'couple', 'created_event')`,
    [W.eventId, W.host],
  );
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type, joined_via) VALUES ($1, $2, 'couple', 'created_event')`,
    [W.otherEventId, W.stranger],
  );

  W.coordShop = await bookedShop(W.coordinator, 'Planned by Ana', ['planner_coordinator', 'day_of_coordinator'], 'planner_coordinator');
  // A second coordinator shop, booked under another category (one coordinator booking per category is the lock) —
  // the trade fact reads the shop's services, never the booking's category.
  W.coordShop2 = await bookedShop(W.coordinator2, 'Second Planner', ['planner_coordinator'], 'misc');
  W.photoShop = await bookedShop(W.photographer, 'Shots by Ben', ['photographer'], 'photographer');
  W.floristShop = await bookedShop(W.florist, 'Bloom & Co.', ['florist'], 'florist');
  W.floristRow = (await owner<{ v: string }>(
    `SELECT vendor_id AS v FROM public.event_vendors WHERE marketplace_vendor_id = $1`,
    [W.floristShop],
  ))[0]!.v;

  // The coordinator holds the coordinator grant. Budget: not held.
  await seat(W.coordinator, { ...NARROW, areas: COORDINATOR_AREAS });

  W.guestId = (await owner<{ g: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Lorna', 'Reyes', 'both', 'family') RETURNING guest_id AS g`,
    [W.eventId],
  ))[0]!.g;
  W.guest2Id = (await owner<{ g: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Mario', 'Cruz', 'both', 'friends') RETURNING guest_id AS g`,
    [W.eventId],
  ))[0]!.g;
  W.tableId = (await owner<{ t: string }>(
    `INSERT INTO public.event_tables (event_id, table_label, table_type, capacity) VALUES ($1, 'Table 4', 'round_8', 8) RETURNING table_id AS t`,
    [W.eventId],
  ))[0]!.t;
  W.blockId = (await owner<{ b: string }>(
    `INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at) VALUES ($1, 'Ceremony', 'ceremony', '2027-02-14 15:00+08') RETURNING block_id AS b`,
    [W.eventId],
  ))[0]!.b;
  await seedEveryPart();
});

after(async () => {
  await reset();
  await db?.close?.();
});

const ASKABLE = ['guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations', 'mood_board', 'budget'] as const;
const EVERY_PART = [...ASKABLE, 'payments', 'photos'] as const;

/** What stands behind each part, counted as the signed-in person. The mood board and Memories have no row of their own here. */
const ROWS: Record<string, string> = {
  guest_list: `SELECT count(*)::int AS n FROM public.guests WHERE event_id = $1`,
  seat_plan: `SELECT count(*)::int AS n FROM public.event_tables WHERE event_id = $1`,
  vendors: `SELECT count(*)::int AS n FROM public.event_vendors WHERE event_id = $1`,
  invitations: `SELECT count(*)::int AS n FROM public.invitation_widgets WHERE event_id = $1`,
  budget: `SELECT count(*)::int AS n FROM public.event_vendor_payments WHERE event_id = $1`,
};
const CONTACTS = `SELECT (count(email) + count(mobile))::int AS n FROM public.guests WHERE event_id = $1`;

async function count(uid: string, sql: string): Promise<number> {
  const r = await as<{ n: number }>(uid, sql, [W.eventId]);
  assert.equal(r.error, null, `the read itself failed: ${r.error}`);
  return r.rows[0]!.n;
}
/** The person holds exactly these parts: the level of every part, and the rows behind each one. */
async function holdsOnly(uid: string, parts: readonly string[], label: string): Promise<void> {
  for (const p of EVERY_PART) {
    assert.equal((await levelOf(uid, p)) !== null, parts.includes(p), `${label}: ${p} is ${parts.includes(p) ? 'closed' : 'open'}`);
  }
  for (const [p, sql] of Object.entries(ROWS)) {
    assert.equal((await count(uid, sql)) > 0, parts.includes(p), `${label}: the rows of ${p}`);
  }
  assert.equal((await count(uid, CONTACTS)) > 0, parts.includes('guest_list'), `${label}: guest phones and emails`);
}
async function noSeat(uid: string): Promise<void> {
  await owner(`DELETE FROM public.event_access_requests WHERE event_id = $1 AND requester_user_id = $2`, [W.eventId, uid]);
  await owner(`DELETE FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`, [W.eventId, uid]);
}
async function removeSeat(uid: string): Promise<void> {
  await owner(`UPDATE public.event_moderators SET removed_at = now(), removal_reason = 'removed_by_couple' WHERE event_id = $1 AND user_id = $2`, [W.eventId, uid]);
}
async function seatOf(uid: string) {
  return (await owner<{ removed: boolean; role: string; p: { areas?: Record<string, string | null> } }>(
    `SELECT removed_at IS NOT NULL AS removed, role_subtype AS role, permissions_json AS p FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`,
    [W.eventId, uid],
  ))[0];
}
async function answerable(id: string): Promise<boolean> {
  return (await owner<{ a: boolean }>(`SELECT answerable_by_coordinator AS a FROM public.event_access_requests WHERE request_id = $1`, [id]))[0]!.a;
}

async function seedEveryPart(): Promise<void> {
  await owner(`UPDATE public.guests SET email = 'lorna@example.test', mobile = '09170000002' WHERE guest_id = $1`, [W.guestId]);
  await owner(`INSERT INTO public.invitation_widgets (event_id, widget_type, display_order) VALUES ($1, 'greeting', 0) ON CONFLICT DO NOTHING`, [W.eventId]);
  await owner(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 1000)`,
    [W.eventId, W.floristRow],
  );
  // Every read below can fail to find rows only because of access: the host sees all of them.
  for (const [p, sql] of Object.entries(ROWS)) assert.ok((await count(W.host, sql)) > 0, `nothing seeded behind ${p}`);
  assert.ok((await count(W.host, CONTACTS)) > 0, 'no guest contact seeded');
}

test('1 · one part granted to a new seat opens that part and no other', async () => {
  for (const part of ASKABLE) {
    await noSeat(W.photographer);
    await holdsOnly(W.photographer, [], 'before');
    const a = await ask(W.photographer, W.photoShop, [part]);
    assert.equal(a.error, null, `could not ask for ${part}: ${a.error}`);
    const r = await answer(W.host, a.id!, { [part]: 'granted' });
    assert.equal(r.error, null, `the host could not answer ${part}: ${r.error}`);
    await holdsOnly(W.photographer, [part], `${part} granted`);
    const s = await seatOf(W.photographer);
    assert.deepEqual(Object.keys(s!.p.areas ?? {}).sort(), [...EVERY_PART].sort(), 'every part is written on the seat');
  }
});

test('1 · a part that was declined stays closed beside the one that was granted, whoever answers', async () => {
  await noSeat(W.photographer);
  const a = await ask(W.photographer, W.photoShop, ['schedule', 'guest_list']);
  const r = await answer(W.coordinator, a.id!, { schedule: 'granted', guest_list: 'declined' });
  assert.equal(r.error, null, r.error ?? '');
  await holdsOnly(W.photographer, ['schedule'], 'answered by the coordinator');
});

test('2 · a seat opened again gets only what is granted now, never what it held', async () => {
  for (const perms of [{ ...NARROW, areas: COORDINATOR_AREAS }, { ...NARROW, edit_all: true, checkout: true }]) {
    await noSeat(W.photographer);
    await seat(W.photographer, perms);
    await removeSeat(W.photographer);
    const a = await ask(W.photographer, W.photoShop, ['seat_plan']);
    assert.equal(a.error, null, a.error ?? '');
    const r = await answer(W.host, a.id!, { seat_plan: 'granted' });
    assert.equal(r.error, null, r.error ?? '');
    assert.equal((await seatOf(W.photographer))!.removed, false);
    await holdsOnly(W.photographer, ['seat_plan'], 'opened again');
  }
});

test('2 · an invitation nobody accepted gives nothing by itself, nor its role', async () => {
  await noSeat(W.photographer);
  await seat(W.photographer, { ...NARROW, edit_all: true, checkout: true }, 'viewer');
  await owner(`UPDATE public.event_moderators SET accepted_at = NULL WHERE event_id = $1 AND user_id = $2`, [W.eventId, W.photographer]);
  const a = await ask(W.photographer, W.photoShop, ['schedule']);
  assert.equal(a.error, null, a.error ?? '');
  assert.equal((await answer(W.host, a.id!, { schedule: 'granted' })).error, null);
  await holdsOnly(W.photographer, ['schedule'], 'invited, then answered');
  assert.equal((await seatOf(W.photographer))!.role, 'wedding_planner_external');
});

test('3 · a live seat keeps what it holds — with a list of parts, and an older one without', async () => {
  await noSeat(W.photographer);
  await seat(W.photographer, { ...NARROW, areas: { guest_list: 'view', seat_plan: null } });
  const a = await ask(W.photographer, W.photoShop, ['schedule']);
  assert.equal((await answer(W.host, a.id!, { schedule: 'granted' })).error, null);
  await holdsOnly(W.photographer, ['guest_list', 'schedule'], 'a list of parts');

  await noSeat(W.photographer);
  await seat(W.photographer, NARROW);
  const held: string[] = [];
  for (const p of EVERY_PART) if ((await levelOf(W.photographer, p)) !== null) held.push(p);
  assert.ok(held.includes('guest_list') && !held.includes('budget'), 'the older seat holds what it always did');
  const b = await ask(W.photographer, W.photoShop, ['budget']);
  assert.equal((await answer(W.host, b.id!, { budget: 'granted' })).error, null);
  await holdsOnly(W.photographer, [...held, 'budget'], 'no list of parts');
});

test('4 · a removed person’s ask waits for a host — the coordinator is refused and nothing is written', async () => {
  await noSeat(W.photographer);
  await seat(W.photographer, { ...NARROW, areas: { schedule: 'view' } });
  await removeSeat(W.photographer);
  const a = await ask(W.photographer, W.photoShop, ['schedule']);
  assert.equal(a.error, null, a.error ?? '');
  assert.equal(await answerable(a.id!), false, 'the ask is the hosts’ from the start');
  for (const verdict of ['granted', 'declined']) {
    assert.notEqual((await answer(W.coordinator, a.id!, { schedule: verdict })).error, null, `the coordinator ${verdict} it`);
  }
  assert.equal((await seatOf(W.photographer))!.removed, true);
  assert.equal((await owner<{ s: string }>(`SELECT status AS s FROM public.event_access_requests WHERE request_id = $1`, [a.id]))[0]!.s, 'pending');
  await holdsOnly(W.photographer, [], 'still removed');
  assert.equal((await answer(W.host, a.id!, { schedule: 'granted' })).error, null, 'a host answers it');
  await holdsOnly(W.photographer, ['schedule'], 'let back in by a host');
});

test('5 · a removal hands an ask that is already waiting to the hosts', async () => {
  await noSeat(W.photographer);
  await seat(W.photographer, { ...NARROW, areas: { schedule: 'view' } });
  const a = await ask(W.photographer, W.photoShop, ['guest_list']);
  assert.equal(await answerable(a.id!), true, 'an open seat’s ask is the coordinator’s to answer too');
  await removeSeat(W.photographer);
  assert.equal(await answerable(a.id!), false);
  assert.equal((await as(W.coordinator, `SELECT 1 FROM public.event_access_requests WHERE request_id = $1`, [a.id])).rows.length, 0);
  assert.equal((await as(W.host, `SELECT 1 FROM public.event_access_requests WHERE request_id = $1`, [a.id])).rows.length, 1);
  assert.notEqual((await answer(W.coordinator, a.id!, { guest_list: 'granted' })).error, null);
  await holdsOnly(W.photographer, [], 'removed while waiting');
});

test('6 · a booked coordinator is given exactly the granted parts, on Edit', async () => {
  await noSeat(W.coordinator2);
  // The rows of the invitation are any booked coordinator's with a seat (the hosts' one switch closes them as a whole);
  // their level is still checked below.
  const before: Record<string, number> = {};
  for (const [p, sql] of Object.entries(ROWS)) before[p] = await count(W.coordinator2, sql);
  assert.equal(before.guest_list, 0);
  const a = await ask(W.coordinator2, W.coordShop2, ['guest_list']);
  assert.equal(a.error, null, a.error ?? '');
  assert.equal((await answer(W.host, a.id!, { guest_list: 'granted' })).error, null);
  for (const [p, sql] of Object.entries(ROWS)) {
    if (p === 'invitations') continue;
    if (p === 'guest_list') assert.ok((await count(W.coordinator2, sql)) > 0, 'the guest list did not open');
    else assert.equal(await count(W.coordinator2, sql), before[p], `the rows of ${p} changed`);
  }
  for (const p of EVERY_PART) assert.equal(await levelOf(W.coordinator2, p), p === 'guest_list' ? 'edit' : null, p);
});

test('6 · a part declined, or left unanswered, stays closed to a booked coordinator beside the one granted', async () => {
  const answers: Record<string, string>[] = [{ schedule: 'granted', guest_list: 'declined' }, { schedule: 'granted' }];
  for (const verdicts of answers) {
    await noSeat(W.coordinator2);
    const a = await ask(W.coordinator2, W.coordShop2, ['schedule', 'guest_list']);
    assert.equal(a.error, null, a.error ?? '');
    assert.equal((await answer(W.host, a.id!, verdicts)).error, null);
    assert.equal(await count(W.coordinator2, ROWS.guest_list!), 0, 'the guests opened');
    assert.equal(await count(W.coordinator2, CONTACTS), 0, 'guest phones and emails opened');
    for (const p of EVERY_PART) assert.equal(await levelOf(W.coordinator2, p), p === 'schedule' ? 'edit' : null, p);
  }
});
