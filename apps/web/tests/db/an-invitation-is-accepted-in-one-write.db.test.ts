/**
 * `accept_event_invitation`: the link is unused, in date and sent to this account; a seat opened again gets what the new
 * invitation gives; and the hosts' latest word wins over an earlier invitation. One write, for the server only.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let n = 0;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await setAuthUid(db, null);
  await db?.close();
});

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;
const person = (email: string) =>
  one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}') RETURNING id AS v`, [email]);
const GIVES = { edit_all: false, checkout: false, areas: { guest_list: 'edit', budget: null } };
const HAD = { edit_all: true, checkout: true, areas: { guest_list: null, budget: 'view' } };

type Seat = { role_subtype: string; permissions_json: unknown; accepted_at: unknown; removed_at: unknown; opened_by_event_vendor_id: unknown; moderator_id: string };
async function scene() {
  n += 1;
  const host = await person(`host${n}@invite.test`);
  const email = `helper${n}@invite.test`;
  const who = await person(email);
  const event = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
     VALUES ('Lab', 'birthday', '2027-06-06', 'day', 'NCR') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, host]);
  const token = `t${n}`.padEnd(40, 'x');
  return {
    host, who, email, event, token,
    /** An invitation sent `ago` before now. */
    invite: (ago = '0 minutes', more: { email?: string | null; expires?: string; role?: string } = {}) =>
      one<string>(
        `INSERT INTO public.event_moderators (event_id, role_subtype, permissions_json, invited_by_user_id, invitation_email,
           invitation_sent_at, invitation_expires_at, invitation_token, accepted_at)
         VALUES ($1, $2, $3, $4, $5, now() - $6::interval, now() + $7::interval, $8, NULL) RETURNING moderator_id AS v`,
        [event, more.role ?? 'wedding_planner_external', JSON.stringify(GIVES), host, more.email === undefined ? email.toUpperCase() : more.email, ago, more.expires ?? '7 days', token]),
    /** A seat they have held since `since` before now. */
    seat: (role: string, since: string, removed: string | null = null) =>
      one<string>(
        `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at, created_at, removed_at)
         VALUES ($1, $2, $3, $4, now() - $5::interval, now() - $5::interval, now() - $6::interval) RETURNING moderator_id AS v`,
        [event, who, role, JSON.stringify(HAD), since, removed]),
    accept: (uid = who) => one<string>(`SELECT public.accept_event_invitation($1, $2) AS v`, [token, uid]),
    held: async () =>
      (await db.query<Seat>(`SELECT * FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`, [event, who])).rows[0] ?? null,
    member: async () =>
      (await db.query<{ t: string }>(`SELECT member_type::text t FROM public.event_members WHERE event_id = $1 AND user_id = $2`, [event, who])).rows[0]?.t ?? null,
  };
}

test('a first invitation seats the person, once', async () => {
  const s = await scene();
  await s.invite();
  assert.equal(await s.accept(), 'accepted');
  assert.equal(await s.member(), 'coordinator');
  assert.deepEqual((await s.held())!.permissions_json, GIVES);
  assert.equal(await s.accept(), 'spent', 'a second press opens nothing');
});

test('a person removed earlier gets the seat back with only what the new invitation gives', async () => {
  const s = await scene();
  const seat = await s.seat('wedding_planner_external', '9 days', '2 days');
  const invite = await s.invite('1 day');
  await db.query(`INSERT INTO public.coordinator_access_consents (event_id, moderator_id, scope_version) VALUES ($1, $2, 'v2')`, [s.event, invite]);
  assert.equal(await s.accept(), 'accepted');
  const now = (await s.held())!;
  assert.equal(now.moderator_id, seat);
  assert.equal(now.removed_at, null);
  assert.deepEqual(now.permissions_json, GIVES, 'nothing of what they had before');
  assert.equal(await s.member(), 'coordinator');
  assert.equal(await one(`SELECT moderator_id AS v FROM public.coordinator_access_consents WHERE event_id = $1`, [s.event]), seat);
  assert.equal(await one(`SELECT count(*)::int AS v FROM public.event_moderators WHERE event_id = $1 AND removed_at IS NULL AND role_subtype = 'wedding_planner_external'`, [s.event]), 1);
  // The hosts take it away again: the spent link does not bring it back.
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE moderator_id = $1`, [seat]);
  assert.equal(await s.accept(), 'spent');
  assert.equal(await s.member(), null);
});

test('a link that is withdrawn, out of date or somebody else’s opens nothing', async () => {
  const gone = await scene();
  const id = await gone.invite();
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE moderator_id = $1`, [id]);
  assert.equal(await gone.accept(), 'spent');
  const late = await scene();
  await late.invite('9 days', { expires: '-1 day' });
  assert.equal(await late.accept(), 'expired');
  const other = await scene();
  await other.invite();
  assert.equal(await other.accept(await person(`stranger${n}@invite.test`)), 'wrong_account');
  const nobody = await scene();
  await nobody.invite('0 minutes', { email: null });
  assert.equal(await nobody.accept(), 'wrong_account', 'sent to no address, it belongs to nobody');
  for (const s of [gone, late, other, nobody]) {
    assert.equal(await s.held(), null);
    assert.equal(await s.member(), null);
  }
});

test('an invitation sent before the seat was removed opens nothing', async () => {
  const s = await scene();
  await s.seat('wedding_planner_external', '9 days', '1 day');
  await s.invite('2 days');
  assert.equal(await s.accept(), 'withdrawn');
  assert.ok((await s.held())!.removed_at);
  assert.equal(await s.member(), null);
});

test('a limited helper is raised by a later invitation, and a part the hosts changed since stays as they set it', async () => {
  const raised = await scene();
  await raised.seat('viewer', '9 days');
  await raised.invite('1 day');
  assert.equal(await raised.accept(), 'accepted');
  assert.equal((await raised.held())!.role_subtype, 'wedding_planner_external');
  assert.deepEqual((await raised.held())!.permissions_json, GIVES);

  const earlier = await scene();
  await earlier.seat('viewer', '1 day');
  await earlier.invite('2 days');
  assert.equal(await earlier.accept(), 'already');

  const changed = await scene();
  const seat = await changed.seat('viewer', '9 days');
  await changed.invite('1 day');
  await setAuthUid(db, changed.host);
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"guest_list":null}}' WHERE moderator_id = $1`, [seat]);
  await setAuthUid(db, null);
  assert.equal(await changed.accept(), 'already');
  assert.deepEqual((await changed.held())!.permissions_json, { areas: { guest_list: null } });
});

test('only the hosts’ own change counts as a change to the seat', async () => {
  const s = await scene();
  const seat = await s.seat('viewer', '9 days');
  const stamp = () => one<string | null>(`SELECT hosts_changed_at::text AS v FROM public.event_moderators WHERE moderator_id = $1`, [seat]);
  await db.query(`UPDATE public.event_moderators SET updated_at = now(), display_label = 'Lab' WHERE moderator_id = $1`, [seat]);
  assert.equal(await stamp(), null, 'a write that changes no part');
  await setAuthUid(db, await person(`coordinator${n}@invite.test`));
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"schedule":"view"}}' WHERE moderator_id = $1`, [seat]);
  assert.equal(await stamp(), null, 'somebody who is not a host');
  await setAuthUid(db, null);
  await s.invite('1 day');
  assert.equal(await s.accept(), 'accepted');
  assert.equal(await stamp(), null, 'the acceptance itself');
  await setAuthUid(db, s.host);
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{}}' WHERE moderator_id = $1`, [seat]);
  await setAuthUid(db, null);
  assert.ok(await stamp(), 'a host');
});

test('a supplier who holds parts is raised only by an invitation sent after that seat', async () => {
  for (const [since, sent, want] of [['9 days', '1 day', 'accepted'], ['1 day', '2 days', 'already']] as const) {
    const s = await scene();
    const shop = await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, business_slug, services) VALUES ($1, $2, $3, '{catering}') RETURNING vendor_profile_id AS v`,
      [s.who, `Lab Shop ${n}`, `lab-shop-${n}`]);
    await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Lab Shop', 'catering', 'contracted', $2)`, [s.event, shop]);
    await s.seat('wedding_planner_external', since);
    assert.equal(await one(`SELECT public.seat_is_a_suppliers($1, $2) AS v`, [s.event, s.who]), true);
    await s.invite(sent);
    assert.equal(await s.accept(), want);
    assert.deepEqual((await s.held())!.permissions_json, want === 'accepted' ? GIVES : HAD);
  }
});

test('a coordinator or a co-host who holds a seat keeps it exactly as it is', async () => {
  for (const role of ['wedding_planner_external', 'co_host']) {
    const s = await scene();
    await s.seat(role, '9 days');
    await s.invite('1 day');
    assert.equal(await s.accept(), 'already');
    assert.deepEqual((await s.held())!.permissions_json, HAD);
    assert.equal((await s.held())!.role_subtype, role);
  }
});

/** The person is on the guest list, coming, and joined with their account. */
async function onTheGuestList(s: Awaited<ReturnType<typeof scene>>) {
  const guest = await one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, rsvp_status, role, side, group_category) VALUES ($1, 'Lab', 'Helper', 'attending', 'guest', 'both', 'friends') RETURNING guest_id AS v`, [s.event]);
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)
     ON CONFLICT (event_id, user_id) DO UPDATE SET guest_id = EXCLUDED.guest_id`, [s.event, s.who, guest]);
  return guest;
}
const give = (s: Awaited<ReturnType<typeof scene>>, guest: string, ago = '0 minutes', role = 'viewer') =>
  db.query(
    `INSERT INTO public.event_moderators (event_id, guest_id, role_subtype, permissions_json, invited_by_user_id, accepted_at, created_at)
     VALUES ($1, $2, $6, $3, $4, NULL, now() - $5::interval)`, [s.event, guest, JSON.stringify(GIVES), s.host, ago, role]);

test('a seat given from the guest list after one was taken away opens with only what it gives', async () => {
  const s = await scene();
  const old = await s.seat('wedding_planner_external', '9 days', '1 day');
  const guest = await onTheGuestList(s);
  await give(s, guest);
  const now = (await s.held())!;
  assert.equal(now.moderator_id, old, 'one row a person');
  assert.equal(now.removed_at, null);
  assert.equal(now.role_subtype, 'viewer');
  assert.deepEqual(now.permissions_json, GIVES, 'nothing of what they had before');
  assert.equal(await one(`SELECT guest_id AS v FROM public.event_moderators WHERE moderator_id = $1`, [old]), guest);
  assert.equal(await one(`SELECT count(*)::int AS v FROM public.event_moderators WHERE event_id = $1 AND removed_at IS NULL`, [s.event]), 1);
  assert.equal(await s.member(), 'coordinator');
  // Taken away again, it stays away.
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE moderator_id = $1`, [old]);
  await db.query(`SELECT public.activate_guest_seats($1)`, [guest]);
  assert.ok((await s.held())!.removed_at);
  assert.equal(await s.member(), 'guest');
});

test('a seat waiting since before the removal does not open, until the hosts give it again', async () => {
  const s = await scene();
  await s.seat('wedding_planner_external', '9 days', '1 day');
  const guest = await onTheGuestList(s);
  await give(s, guest, '2 days');
  assert.ok((await s.held())!.removed_at);
  assert.equal(await s.member(), 'guest');
  // The hosts take the waiting seat away and give it again.
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE event_id = $1 AND guest_id = $2`, [s.event, guest]);
  await db.query(`UPDATE public.event_moderators SET removed_at = NULL, accepted_at = NULL WHERE event_id = $1 AND guest_id = $2`, [s.event, guest]);
  assert.equal((await s.held())!.removed_at, null);
  assert.deepEqual((await s.held())!.permissions_json, GIVES);
});

test('a live helper the hosts then pick as co-host becomes one when they are coming, and helps until then', async () => {
  const s = await scene();
  const seat = await s.seat('viewer', '9 days');
  const guest = await onTheGuestList(s);
  await db.query(`UPDATE public.guests SET rsvp_status = 'pending' WHERE guest_id = $1`, [guest]);
  await give(s, guest, '1 day', 'co_host');
  assert.equal((await s.held())!.role_subtype, 'viewer');
  assert.equal(await s.member(), 'coordinator');
  // The hosts change one part meanwhile: the pick still stands.
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"schedule":"view"}}' WHERE moderator_id = $1`, [seat]);
  await db.query(`UPDATE public.guests SET rsvp_status = 'attending' WHERE guest_id = $1`, [guest]);
  const now = (await s.held())!;
  assert.equal(now.moderator_id, seat);
  assert.equal(now.role_subtype, 'co_host');
  assert.deepEqual(now.permissions_json, GIVES);
  assert.equal(await s.member(), 'couple');
  // Added as a helper first, then changed to co-host, as People with access does it.
  const two = await scene();
  await two.seat('viewer', '9 days');
  const row = await onTheGuestList(two);
  await give(two, row);
  assert.equal((await two.held())!.role_subtype, 'viewer', 'a second helper seat changes nothing');
  await db.query(`UPDATE public.event_moderators SET role_subtype = 'co_host' WHERE guest_id = $1`, [row]);
  assert.equal((await two.held())!.role_subtype, 'co_host');
  assert.equal(await two.member(), 'couple');
  // A pick from before the helper invitation is the older word.
  const older = await scene();
  await older.seat('viewer', '1 day');
  await give(older, await onTheGuestList(older), '2 days', 'co_host');
  assert.equal((await older.held())!.role_subtype, 'viewer');
  assert.equal(await older.member(), 'coordinator');
});

test('a seat they still hold is left as it is when the guest list gives another', async () => {
  const s = await scene();
  await s.seat('co_host', '9 days');
  await give(s, await onTheGuestList(s));
  const now = (await s.held())!;
  assert.equal(now.role_subtype, 'co_host');
  assert.deepEqual(now.permissions_json, HAD);
});

test('nobody but the server may call it', async () => {
  const s = await scene();
  await s.invite();
  for (const role of ['anon', 'authenticated']) {
    assert.equal(await one(`SELECT has_function_privilege($1, 'public.accept_event_invitation(text, uuid)', 'EXECUTE') AS v`, [role]), false);
  }
  await db.exec('SET ROLE anon');
  await assert.rejects(db.query(`SELECT public.accept_event_invitation($1, $2)`, [s.token, s.who]), /permission denied/);
  await db.exec('RESET ROLE');
  assert.equal(await one(`SELECT has_function_privilege('service_role', 'public.accept_event_invitation(text, uuid)', 'EXECUTE') AS v`), true);
});
