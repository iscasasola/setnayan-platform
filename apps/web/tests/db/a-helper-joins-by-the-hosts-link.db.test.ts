/**
 * A guest the hosts picked as Limited helper joins by the hosts' own link (`accept_event_invitation`): one person, one use, until
 * it runs out; decided from the seat as it stands at the press; and nothing about the guest's card, reply or the seat's parts moves.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let n = 0;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;
const person = (email: string, confirmed = true) =>
  one<string>(`INSERT INTO auth.users (email, email_confirmed_at, raw_user_meta_data) VALUES ($1, CASE WHEN $2 THEN now() END, '{"account_type":"customer"}') RETURNING id AS v`, [email, confirmed]);
const GIVES = { edit_all: false, checkout: false, areas: { guest_list: 'view', budget: null }, hosts_off: ['budget'] };

async function scene(more: { role?: string; expires?: string | null } = {}) {
  n += 1;
  const host = await person(`host${n}@helper.test`);
  const joy = await person(`joy${n}@helper.test`);
  const other = await person(`other${n}@helper.test`);
  const event = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region) VALUES ('Lab', 'debut', '2027-08-14', 'day', 'NCR') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, host]);
  const guest = (name: string) =>
    one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, rsvp_status, role, side, group_category) VALUES ($1, $2, 'Lab', 'pending', 'guest', 'both', 'friends') RETURNING guest_id AS v`, [event, name]);
  const card = await guest('Joy');
  const token = `h${n}`.padEnd(43, 'x');
  const expires = more.expires === undefined ? '7 days' : more.expires;
  const seat = await one<string>(
    `INSERT INTO public.event_moderators (event_id, guest_id, role_subtype, permissions_json, invited_by_user_id, invitation_sent_at, invitation_expires_at, invitation_token, accepted_at)
     VALUES ($1, $2, $3, $4, $5, now(), now() + $6::interval, $7, NULL) RETURNING moderator_id AS v`,
    [event, card, more.role ?? 'viewer', JSON.stringify(GIVES), host, expires, token]);
  return {
    host, joy, other, event, card, token, seat, guest,
    accept: (uid: string) => one<string>(`SELECT public.accept_event_invitation($1, $2) AS v`, [token, uid]),
    bind: (uid: string, g: string) => db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [event, uid, g]),
    row: async () =>
      (await db.query<{ user_id: string | null; invitation_token: string | null; role_subtype: string; permissions_json: unknown; guest_id: string | null }>(
        `SELECT user_id, invitation_token, role_subtype, permissions_json, guest_id FROM public.event_moderators WHERE moderator_id = $1`, [seat])).rows[0]!,
    member: (uid: string) => one<string | null>(`SELECT (SELECT member_type::text FROM public.event_members WHERE event_id = $1 AND user_id = $2) AS v`, [event, uid]),
  };
}

test('whoever takes it joins with what the seat gives, once; the card and the reply stay', async () => {
  const s = await scene();
  const before = await one(`SELECT to_jsonb(g) AS v FROM public.guests g WHERE guest_id = $1`, [s.card]);
  assert.equal(await s.accept(s.joy), 'accepted');
  const row = await s.row();
  assert.equal(row.user_id, s.joy);
  assert.equal(row.invitation_token, null);
  assert.equal(row.role_subtype, 'viewer');
  assert.deepEqual(row.permissions_json, GIVES);
  assert.equal(await s.member(s.joy), 'coordinator');
  assert.deepEqual(await one(`SELECT to_jsonb(g) AS v FROM public.guests g WHERE guest_id = $1`, [s.card]), before);
  assert.equal(await one(`SELECT guest_id AS v FROM public.event_members WHERE event_id = $1 AND user_id = $2`, [s.event, s.joy]), null, 'the card is not bound by helping');
  assert.equal(await s.accept(s.other), 'spent', 'one person');
  assert.equal(await s.member(s.other), null);
  // Her own yes later opens nothing twice and moves nothing.
  await db.query(`UPDATE public.guests SET rsvp_status = 'attending' WHERE guest_id = $1`, [s.card]);
  assert.equal((await s.row()).user_id, s.joy);
  assert.equal(await one(`SELECT count(*)::int AS v FROM public.event_moderators WHERE event_id = $1 AND removed_at IS NULL`, [s.event]), 1);
});

test('a guest who saved their invitation: only that account; the link stays alive for them', async () => {
  const s = await scene();
  await s.bind(s.joy, s.card);
  assert.equal(await s.accept(s.other), 'someone_else');
  assert.equal(await s.member(s.other), null);
  assert.equal((await s.row()).invitation_token, s.token);
  assert.equal(await s.accept(s.joy), 'accepted');
  assert.equal(await one(`SELECT guest_id AS v FROM public.event_members WHERE event_id = $1 AND user_id = $2`, [s.event, s.joy]), s.card);
});

test('an account that is another guest of the event does not take it', async () => {
  const s = await scene();
  await s.bind(s.other, await s.guest('Ben'));
  assert.equal(await s.accept(s.other), 'someone_else');
  assert.equal(await s.member(s.other), 'guest');
  assert.equal(await s.accept(s.joy), 'accepted');
});

test('a host, a coordinator and a booked supplier are on the event already, and keep what they have', async () => {
  const s = await scene();
  assert.equal(await s.accept(s.host), 'already');
  assert.equal(await s.member(s.host), 'couple');
  const coordinator = await person(`coord${n}@helper.test`);
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1, $2, 'wedding_planner_external', '{"edit_all":true}', now())`, [s.event, coordinator]);
  assert.equal(await s.accept(coordinator), 'already');
  assert.deepEqual(await one(`SELECT permissions_json AS v FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`, [s.event, coordinator]), { edit_all: true });
  const shop = await one<string>(`INSERT INTO public.vendor_profiles (user_id, business_name, business_slug, services) VALUES ($1, $2, $3, '{catering}') RETURNING vendor_profile_id AS v`, [s.other, `Lab ${n}`, `lab-helper-${n}`]);
  await db.query(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Lab', 'catering', 'contracted', $2)`, [s.event, shop]);
  assert.equal(await s.accept(s.other), 'already');
  assert.equal((await s.row()).invitation_token, s.token, 'the link stands');
});

test('an account with no email of its own opens nothing', async () => {
  const s = await scene();
  assert.equal(await s.accept(await one<string>(`INSERT INTO auth.users (is_anonymous) VALUES (true) RETURNING id AS v`)), 'wrong_account');
  assert.equal(await s.accept(await person(`x${n}@anon.setnayan.local`)), 'wrong_account');
  assert.equal(await s.accept(await person(`unproven${n}@helper.test`, false)), 'wrong_account');
  assert.equal((await s.row()).user_id, null);
});

test('out of date, or without a last day, it opens nothing', async () => {
  for (const expires of ['-1 minute', null]) {
    const s = await scene({ expires });
    assert.equal(await s.accept(s.joy), 'expired');
  }
});

test('the link ends when the hosts raise the person, take the pick away, or the guest leaves the list; picking again does not bring it back', async () => {
  const raised = await scene();
  await db.query(`UPDATE public.event_moderators SET role_subtype = 'co_host' WHERE moderator_id = $1`, [raised.seat]);
  assert.equal((await raised.row()).invitation_token, null);
  await db.query(`UPDATE public.event_moderators SET role_subtype = 'viewer' WHERE moderator_id = $1`, [raised.seat]);
  assert.equal(await raised.accept(raised.joy), 'spent');
  const gone = await scene();
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE moderator_id = $1`, [gone.seat]);
  await db.query(`UPDATE public.event_moderators SET removed_at = NULL WHERE moderator_id = $1`, [gone.seat]);
  assert.equal(await gone.accept(gone.joy), 'spent');
  const off = await scene();
  await db.query(`UPDATE public.guests SET deleted_at = now() WHERE guest_id = $1`, [off.card]);
  assert.equal(await off.accept(off.joy), 'spent');
  const parts = await scene();
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"guest_list":null}}' WHERE moderator_id = $1`, [parts.seat]);
  assert.equal(await parts.accept(parts.joy), 'accepted', 'a part set meanwhile keeps the link');
  assert.deepEqual((await parts.row()).permissions_json, { areas: { guest_list: null } });
});

test('a co-host’s seat never opens by a link, whatever email stands on it', async () => {
  const s = await scene({ role: 'co_host' });
  await db.query(`UPDATE public.event_moderators SET invitation_email = $2 WHERE moderator_id = $1`, [s.seat, `joy${n}@helper.test`]);
  assert.equal(await s.accept(s.joy), 'spent');
});

test('a person removed earlier comes back only by a link made after that, on their one row', async () => {
  for (const [removed, want] of [['1 day', 'accepted'], ['-1 day', 'withdrawn']] as const) {
    const s = await scene();
    const old = await one<string>(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at, created_at, removed_at)
       VALUES ($1, $2, 'wedding_planner_external', '{"edit_all":true}', now() - interval '9 days', now() - interval '9 days', now() - $3::interval) RETURNING moderator_id AS v`,
      [s.event, s.joy, removed]);
    assert.equal(await s.accept(s.joy), want);
    const now = (await db.query<{ guest_id: string | null; role_subtype: string; permissions_json: unknown; gone: boolean }>(
      `SELECT guest_id, role_subtype, permissions_json, removed_at IS NOT NULL AS gone FROM public.event_moderators WHERE moderator_id = $1`, [old])).rows[0]!;
    if (want === 'accepted') assert.deepEqual(now, { guest_id: s.card, role_subtype: 'viewer', permissions_json: GIVES, gone: false });
    else assert.equal(now.gone, true);
    assert.equal(await one(`SELECT count(*)::int AS v FROM public.event_moderators WHERE event_id = $1 AND removed_at IS NULL`, [s.event]), 1);
  }
});

test('only the server may accept, and only a host reads a waiting link', async () => {
  const s = await scene();
  const helper = await person(`helper${n}@helper.test`);
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1, $2, 'viewer', $3, now())`, [s.event, helper, JSON.stringify(GIVES)]);
  for (const role of ['anon', 'authenticated']) {
    assert.equal(await one(`SELECT has_function_privilege($1, 'public.accept_event_invitation(text, uuid)', 'EXECUTE') AS v`, [role]), false);
    assert.equal(await one(`SELECT has_function_privilege($1, 'public.a_helper_link_ends_with_the_pick()', 'EXECUTE') AS v`, [role]), false);
  }
  const reads = async (uid: string) => {
    await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]);
    await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [uid]);
    await db.exec('SET ROLE authenticated');
    try {
      return await one<number>(`SELECT count(*)::int AS v FROM public.event_moderators WHERE invitation_token = $1`, [s.token]);
    } finally {
      await db.exec('RESET ROLE');
    }
  };
  assert.equal(await reads(s.host), 1);
  assert.equal(await reads(helper), 0);
  assert.equal(await reads(s.other), 0);
});
