/**
 * LEAVING A SHOP ENDS THE EVENT-DAY ACCESS THAT SHOP GAVE — migration 20271406271849.
 *
 *  1 · the person had the day (control), and a shop admin taking them off the team ends it in the same step;
 *  2 · another shop's access for the same person, and the hosts' own seat for them, stay;
 *  3 · an admin who takes themselves off loses that shop's days too;
 *  4 · a team vote ends it; 5 · a plan pause does not, and leaving for good does, also from a paused seat (5b);
 *  6 · a colleague's access is untouched, coming back does not switch the days on, and the shop can;
 *  7 · deleting the shop or the account still works.
 *
 * Every read of access is a REAL `authenticated` session asking the functions the app asks.
 * SABOTAGE: drop either trigger, the crew-pass half, or either half of the WHERE, and a test here fails.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const F = { owner: '', admin2: '', admin3: '', crew: '', mate: '', otherOwner: '', shop: '', other: '', event: '' };

async function role(r: string) {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [r]);
}
async function reset() {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await role('').catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  try {
    await setAuthUid(db, uid);
    await role('authenticated');
    await db.exec('SET ROLE authenticated');
    return await fn();
  } finally {
    await reset();
  }
}
const one = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0] ?? {})[0] as string;

const user = (email: string) =>
  one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'vendor')) RETURNING id`, [email]);

async function shop(owner: string, name: string) {
  const id = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id`,
    [owner, name],
  );
  await db.query(
    `UPDATE public.vendor_profiles SET verification_state = 'verified'::public.vendor_verification_state, last_verified_at = NOW(),
            public_visibility = 'verified'::public.vendor_public_visibility WHERE vendor_profile_id = $1`,
    [id],
  );
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'misc', $2, 'contracted', $3)`, [F.event, name, id]);
  await db.query(`INSERT INTO public.vendor_crew_codes (vendor_profile_id, event_id) VALUES ($1, $2)`, [id, F.event]);
  return id;
}
const join = (shopId: string, uid: string, r = 'agent') =>
  db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, $3::public.vendor_team_role)`, [shopId, uid, r]);
const grant = (shopId: string, uid: string) =>
  db.query(
    `INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id) VALUES ($1, $2, $3)
     ON CONFLICT (vendor_profile_id, event_id, grantee_user_id) DO UPDATE SET revoked_at = NULL`,
    [shopId, F.event, uid],
  );
const pass = (shopId: string, uid: string) =>
  db.query(
    `INSERT INTO public.vendor_crew_passes (vendor_profile_id, event_id, crew_user_id, display_name, status) VALUES ($1, $2, $3, 'Lab Crew', 'allowed')
     ON CONFLICT (vendor_profile_id, event_id, crew_user_id) DO UPDATE SET status = 'allowed'`,
    [shopId, F.event, uid],
  );
/** The day, as the app asks it: is the event in this person's granted days? */
const hasDay = (uid: string) =>
  as(uid, async () => (await db.query<{ e: string }>(`SELECT * FROM public.current_vendor_dayof_grant_event_ids() AS e`)).rows.some((r) => r.e === F.event));
const passStatus = (shopId: string, uid: string) => one(`SELECT status FROM public.vendor_crew_passes WHERE vendor_profile_id = $1 AND crew_user_id = $2`, [shopId, uid]);
const live = (shopId: string, uid: string) =>
  one(`SELECT (revoked_at IS NULL)::text FROM public.vendor_event_access_grants WHERE vendor_profile_id = $1 AND grantee_user_id = $2`, [shopId, uid]);
const onTeam = (shopId: string, uid: string) => one(`SELECT count(*)::text FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [shopId, uid]);
const takeOff = (by: string, uid: string) => as(by, () => db.query(`DELETE FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [F.shop, uid]));

/** The team votes an admin off. */
const voteOff = async (uid: string) => {
  const motion = await one(
    `INSERT INTO public.vendor_admin_motions (vendor_profile_id, target_member_id, target_user_id, kind, proposed_by)
     SELECT vendor_profile_id, vendor_team_member_id, user_id, 'remove', $2 FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $3 RETURNING motion_id`,
    [F.shop, F.owner, uid],
  );
  await db.query(`INSERT INTO public.vendor_admin_motion_votes (motion_id, voter_user_id, approve) VALUES ($1, $2, TRUE)`, [motion, F.owner]);
  await db.query(`SELECT public._resolve_vendor_admin_motion($1)`, [motion]);
};

before(async () => {
  db = (await createReplayedDb()).db;
  await reset();
  F.event = await one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Lab day', 'birthday', '2099-12-18') RETURNING event_id`);
  for (const k of ['owner', 'admin2', 'admin3', 'crew', 'mate', 'otherOwner'] as const) F[k] = await user(`${k.toLowerCase()}@leave.test`);
  F.shop = await shop(F.owner, 'Leave Test Shop');
  F.other = await shop(F.otherOwner, 'Another Shop');
  // The owner already sits on their own team as an admin (or is seated here).
  await db.query(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin') ON CONFLICT (vendor_profile_id, user_id) DO NOTHING`,
    [F.shop, F.owner],
  );
  await join(F.shop, F.crew);
  await join(F.shop, F.mate);
});
after(async () => {
  await reset();
  await db?.close?.();
});

test('1 + 6 · taking a person off the team ends the days that shop gave them, and nobody else’s', async () => {
  for (const u of [F.crew, F.mate]) {
    await grant(F.shop, u);
    await pass(F.shop, u);
  }
  assert.equal(await hasDay(F.crew), true, 'control: they had the day');
  await takeOff(F.owner, F.crew);
  assert.equal(await onTeam(F.shop, F.crew), '0', 'control: the removal went through');
  assert.equal(await hasDay(F.crew), false);
  assert.equal(await passStatus(F.shop, F.crew), 'removed');
  assert.equal(await hasDay(F.mate), true, 'a colleague keeps theirs');
  assert.equal(await passStatus(F.shop, F.mate), 'allowed');
});

test('6 · coming back does not switch the days on; the shop can', async () => {
  await join(F.shop, F.crew);
  assert.equal(await hasDay(F.crew), false);
  await as(F.owner, () => grant(F.shop, F.crew));
  assert.equal(await hasDay(F.crew), true);
});

test('2 · another shop’s access and the hosts’ own seat stay', async () => {
  await join(F.other, F.crew);
  await grant(F.other, F.crew);
  await pass(F.other, F.crew);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [F.event, F.crew]);
  await takeOff(F.owner, F.crew);
  assert.equal(await live(F.shop, F.crew), 'false');
  assert.equal(await live(F.other, F.crew), 'true');
  assert.equal(await passStatus(F.other, F.crew), 'allowed');
  assert.equal(await hasDay(F.crew), true, 'the day is still theirs, through the other shop');
  assert.equal(await one(`SELECT count(*)::text FROM public.event_members WHERE event_id = $1 AND user_id = $2`, [F.event, F.crew]), '1');
});

test('3 · an admin who takes themselves off loses that shop’s days', async () => {
  await join(F.shop, F.admin2, 'admin');
  await grant(F.shop, F.admin2);
  assert.equal(await hasDay(F.admin2), true, 'control');
  await takeOff(F.admin2, F.admin2);
  assert.equal(await onTeam(F.shop, F.admin2), '0', 'control: they did leave');
  assert.equal(await hasDay(F.admin2), false);
});

test('4 · a team vote that removes an admin ends their days', async () => {
  await join(F.shop, F.admin3, 'admin');
  await grant(F.shop, F.admin3);
  await voteOff(F.admin3);
  assert.equal(await onTeam(F.shop, F.admin3), '0', 'control: the vote removed them');
  assert.equal(await hasDay(F.admin3), false);
});

test('5 · a plan pause keeps the days for the seat’s return; being switched off for good ends them', async () => {
  const set = (sql: string) => db.query(`UPDATE public.vendor_team_members SET ${sql} WHERE vendor_profile_id = $1 AND user_id = $2`, [F.shop, F.mate]);
  await set('deactivated_at = NOW(), paused_by_plan_at = NOW()');
  assert.equal(await live(F.shop, F.mate), 'true');
  await set('deactivated_at = NULL, paused_by_plan_at = NULL');
  assert.equal(await live(F.shop, F.mate), 'true');
  await set('deactivated_at = NOW()');
  assert.equal(await live(F.shop, F.mate), 'false');
  assert.equal(await passStatus(F.shop, F.mate), 'removed');
});

test('5b · somebody ALREADY paused who then leaves, each way, loses the days', async () => {
  const seats = { removed: '', voted: '', self: '', off: '' };
  for (const k of Object.keys(seats) as (keyof typeof seats)[]) {
    seats[k] = await user(`paused-${k}@leave.test`);
    await join(F.shop, seats[k], k === 'voted' || k === 'self' ? 'admin' : 'agent');
    await grant(F.shop, seats[k]);
    await pass(F.shop, seats[k]);
    await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW(), paused_by_plan_at = NOW() WHERE vendor_profile_id = $1 AND user_id = $2`, [F.shop, seats[k]]);
    assert.equal(await live(F.shop, seats[k]), 'true', `${k}: control, paused keeps the day`);
  }
  await takeOff(F.owner, seats.removed);
  // A paused admin has no session rights on the team table, so their own row is taken off as the server would.
  await db.query(`DELETE FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [F.shop, seats.self]);
  await voteOff(seats.voted); // after the self one: every admin seat counts toward the vote
  await db.query(`UPDATE public.vendor_team_members SET paused_by_plan_at = NULL WHERE vendor_profile_id = $1 AND user_id = $2`, [F.shop, seats.off]);
  for (const k of ['removed', 'voted', 'self'] as const) assert.equal(await onTeam(F.shop, seats[k]), '0', `${k}: control, they are off the team`);
  for (const [k, u] of Object.entries(seats)) {
    assert.equal(await live(F.shop, u), 'false', k);
    assert.equal(await passStatus(F.shop, u), 'removed', k);
  }
});

test('7 · the account and the shop can still be deleted', async () => {
  await grant(F.other, F.crew);
  // The erasure path: the seats go first, then the account.
  await db.query(`SELECT public.erase_vendor_seats($1)`, [F.crew]);
  assert.equal(await live(F.other, F.crew), 'false');
  await db.query(`DELETE FROM auth.users WHERE id = $1`, [F.crew]);
  assert.equal(await onTeam(F.other, F.crew), '0');
  await join(F.other, F.mate);
  await grant(F.other, F.mate);
  await db.exec('BEGIN');
  await db.query(`SELECT set_config('app.vendor_seat_erasure', 'true', true)`);
  await db.query(`DELETE FROM public.event_vendors WHERE marketplace_vendor_id = $1`, [F.other]);
  await db.query(`DELETE FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [F.other]);
  await db.exec('COMMIT');
  assert.equal(await one(`SELECT count(*)::text FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [F.other]), '0', 'control: the shop is gone');
  // The grant names the shop without a key to it, so the row outlives the shop: it must be ended.
  assert.equal(await live(F.other, F.mate), 'false');
});
