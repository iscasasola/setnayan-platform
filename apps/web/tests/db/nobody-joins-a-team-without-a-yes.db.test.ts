/**
 * NOBODY JOINS A SHOP'S TEAM WITHOUT THEIR OWN YES (migration 20271407231904).
 *
 *  1 · a waiting invite is no seat and opens nothing; a yes by the invited person makes exactly the seat shown;
 *  2 · the shop hears the same with and without an account, and no function answers a browser;
 *  3 · the limits, one waiting invite per email, take back, a "no" holds 30 days, 14 days;
 *  4 · another account, an unconfirmed email, a changed invite and a changed team are refused;
 *  5 · a removed person's old invite, and one whose sender may no longer give the role, do not work;
 *  6 · the direct way in is closed, and every other writer of a seat still works.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let n = 0;

async function reset() {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function as<T>(uid: string | null, role: 'authenticated' | 'anon' | 'service_role', fn: () => Promise<T>): Promise<T> {
  try {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
    await db.exec(`SET ROLE ${role}`);
    return await fn();
  } finally {
    await reset();
  }
}
const one = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, unknown>>(sql, args)).rows[0] ?? {})[0] as string;
async function person(opts: { type?: string; confirmed?: boolean; email?: string } = {}) {
  n += 1;
  const email = opts.email ?? `person${n}@team.test`;
  const id = await one(
    `INSERT INTO auth.users (email, email_confirmed_at, raw_user_meta_data)
     VALUES ($1, CASE WHEN $2::boolean THEN NOW() END, jsonb_build_object('account_type', $3::text)) RETURNING id`,
    [email, opts.confirmed ?? true, opts.type ?? 'customer'],
  );
  return { id, email };
}
/** A shop as sign-up makes it: the founder's seat comes from the sign-up trigger, never from this test. */
async function shop() {
  const owner = await person({ type: 'vendor' });
  const id = await one(`SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`, [owner.id]);
  assert.ok(id, 'sign-up made no shop');
  return { id, owner };
}
const seat = (shopId: string, userId: string) =>
  one(`SELECT duty || '/' || COALESCE(branch_id::text, 'main') || '/' || COALESCE(team_label, '-') FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [shopId, userId]);
const size = async (shopId: string) => Number(await one(`SELECT count(*) FROM public.vendor_team_members WHERE vendor_profile_id = $1`, [shopId]));
async function send(shopId: string, by: string, email: string, duty = 'helper', branch: string | null = null, label: string | null = null) {
  return as(null, 'service_role', async () =>
    (await db.query<{ result: string; invite_id: string | null }>(`SELECT * FROM public.vendor_team_invite_send($1,$2,$3,$4,$5,$6)`, [shopId, by, email, duty, branch, label])).rows[0]!,
  );
}
async function answer(invite: string | null, by: string, yes: boolean, seen: { duty?: string; branch?: string | null; members?: number } = {}) {
  const row = (await db.query<{ s: string; d: string; b: string | null }>(`SELECT vendor_profile_id AS s, duty AS d, branch_id AS b FROM public.vendor_team_invites WHERE invite_id = $1`, [invite])).rows[0];
  const members = seen.members ?? (row ? await size(row.s) : 0);
  return as(null, 'service_role', () =>
    one(`SELECT public.vendor_team_invite_answer($1,$2,$3,$4,$5,$6)`, [invite, by, yes, seen.duty ?? row?.d ?? 'helper', seen.branch === undefined ? (row?.b ?? null) : seen.branch, members]),
  );
}
const takeBack = (shopId: string, by: string, invite: string | null) =>
  as(null, 'service_role', () => one(`SELECT public.vendor_team_invite_take_back($1,$2,$3)`, [shopId, by, invite]));
const status = (invite: string | null) => one(`SELECT status FROM public.vendor_team_invites WHERE invite_id = $1`, [invite]);
/** A branch, without the papers a real one waits for — those have their own test. */
async function branch(shopId: string, label: string) {
  await db.exec(`SET session_replication_role = replica`);
  try {
    return await one(`INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_radius_km, review_state) VALUES ($1, $2, 25, 'accepted') RETURNING branch_id`, [shopId, label]);
  } finally {
    await db.exec(`SET session_replication_role = origin`);
  }
}

before(async () => {
  ({ db } = await createReplayedDb());
});
after(async () => {
  await reset();
  await db?.close?.();
});

test('1 · a waiting invite opens nothing; the yes makes exactly the seat that was shown', async () => {
  const s = await shop();
  const p = await person();
  const b = await branch(s.id, 'Makati');
  const sent = await send(s.id, s.owner.id, `  ${p.email.toUpperCase()} `, 'account_manager', b, ' Front desk ');
  assert.equal(sent.result, 'sent');
  assert.equal(await seat(s.id, p.id), undefined, 'an invite made a seat');
  const seen = await as(p.id, 'authenticated', async () => [
    (await db.query(`SELECT 1 FROM public.current_vendor_ids('viewer') v(id) WHERE v.id = $1`, [s.id])).rows.length,
    (await db.query(`SELECT 1 FROM public.vendor_team_members`)).rows.length,
  ]);
  assert.deepEqual(seen, [0, 0], 'a waiting invite opened the shop');

  assert.equal(await answer(sent.invite_id, p.id, true), 'joined');
  assert.equal(await seat(s.id, p.id), `account_manager/${b}/Front desk`);
  assert.equal(await answer(sent.invite_id, p.id, true), 'already_on_team', 'a second press');
  assert.equal(await size(s.id), 2);
});

test('2 · the same answer with and without an account; no browser reads or calls any of it', async () => {
  const s = await shop();
  const p = await person();
  const [withAccount, without] = [await send(s.id, s.owner.id, p.email), await send(s.id, s.owner.id, 'nobody-here@team.test')];
  assert.equal(withAccount.result, 'sent');
  assert.equal(without.result, 'sent');
  const lines = (await db.query(`SELECT status, duty, (expires_at - created_at)::text AS d FROM public.vendor_team_invites WHERE vendor_profile_id = $1`, [s.id])).rows;
  assert.deepEqual(lines[0], lines[1], 'the two waiting lines differ');
  // The sender's function never asks whose email it is outside this shop's own team.
  const body = await one(`SELECT prosrc FROM pg_proc WHERE proname = 'vendor_team_invite_send'`);
  assert.doesNotMatch(body, /auth\.users/);
  assert.equal((body.match(/public\.users/g) ?? []).length, 1);
  assert.match(body, /vendor_team_members m JOIN public\.users u ON u\.user_id = m\.user_id\s+WHERE m\.vendor_profile_id = p_shop/);

  for (const role of ['authenticated', 'anon'] as const) {
    await assert.rejects(as(s.owner.id, role, () => db.query(`SELECT * FROM public.vendor_team_invites`)), /permission denied/);
    for (const call of [
      `public.vendor_team_invite_send('${s.id}','${s.owner.id}','x@y.zz','helper',NULL,NULL)`,
      `public.vendor_team_invite_take_back('${s.id}','${s.owner.id}','${withAccount.invite_id}')`,
      `public.vendor_team_invite_answer('${withAccount.invite_id}','${p.id}',true,'helper',NULL,1)`,
      `public.vendor_team_may_give('${s.id}','${s.owner.id}','helper',NULL)`,
    ]) {
      await assert.rejects(as(s.owner.id, role, () => db.query(`SELECT ${call}`)), /permission denied/, `${role} can call ${call}`);
    }
  }
});

test('3 · one waiting invite per email, 3 a day to one person, 20 a day for a shop, and a take back does not reset either', async () => {
  const s = await shop();
  const first = await send(s.id, s.owner.id, 'again@team.test', 'helper');
  const second = await send(s.id, s.owner.id, 'again@team.test', 'marketing');
  assert.equal(second.invite_id, first.invite_id, 'a second invite made a second link');
  assert.equal(await one(`SELECT duty FROM public.vendor_team_invites WHERE invite_id = $1`, [first.invite_id]), 'marketing');
  assert.equal(await takeBack(s.id, s.owner.id, first.invite_id), 'taken_back');
  const third = await send(s.id, s.owner.id, 'again@team.test');
  assert.equal(third.result, 'sent');
  assert.notEqual(third.invite_id, first.invite_id, 'the old link came back to life');
  assert.equal((await send(s.id, s.owner.id, 'again@team.test')).result, 'email_limit');

  for (let i = 0; i < 17; i += 1) assert.equal((await send(s.id, s.owner.id, `many${i}@team.test`)).result, 'sent', `invite ${i}`);
  assert.equal((await send(s.id, s.owner.id, 'one-more@team.test')).result, 'shop_limit');
  await db.query(`UPDATE public.vendor_team_invites SET sent_at = ARRAY[NOW() - INTERVAL '25 hours'] WHERE vendor_profile_id = $1`, [s.id]);
  assert.equal((await send(s.id, s.owner.id, 'one-more@team.test')).result, 'sent', 'the next day');
  assert.equal((await send(s.id, s.owner.id, 'not an email')).result, 'bad_email');
});

test('3 · take back, a no and 14 days each end the link', async () => {
  const s = await shop();
  const [a, b, c] = [await person(), await person(), await person()];
  const back = await send(s.id, s.owner.id, a.email);
  await takeBack(s.id, s.owner.id, back.invite_id);
  assert.equal(await answer(back.invite_id, a.id, true), 'over');

  const no = await send(s.id, s.owner.id, b.email);
  assert.equal(await answer(no.invite_id, b.id, false), 'declined');
  assert.equal(await answer(no.invite_id, b.id, true), 'over', 'a no turned into a yes');
  assert.equal((await send(s.id, s.owner.id, b.email)).result, 'said_no');
  assert.equal(await takeBack(s.id, s.owner.id, no.invite_id), 'over', 'a take back rubbed out the no');
  await db.query(`UPDATE public.vendor_team_invites SET answered_at = NOW() - INTERVAL '29 days' WHERE invite_id = $1`, [no.invite_id]);
  assert.equal((await send(s.id, s.owner.id, b.email)).result, 'said_no');
  await db.query(`UPDATE public.vendor_team_invites SET answered_at = NOW() - INTERVAL '31 days' WHERE invite_id = $1`, [no.invite_id]);
  assert.equal((await send(s.id, s.owner.id, b.email)).result, 'sent');
  assert.equal(await status(no.invite_id), undefined, 'an old answer is still kept');

  const old = await send(s.id, s.owner.id, c.email);
  await db.query(`UPDATE public.vendor_team_invites SET expires_at = NOW() - INTERVAL '1 minute' WHERE invite_id = $1`, [old.invite_id]);
  assert.equal(await answer(old.invite_id, c.id, true), 'over');
  const fresh = await send(s.id, s.owner.id, c.email);
  assert.equal(fresh.result, 'sent');
  assert.notEqual(fresh.invite_id, old.invite_id);
  assert.equal(await status(old.invite_id), 'ended');
  for (const p of [a, b, c]) assert.equal(await seat(s.id, p.id), undefined);
});

test('4 · only the invited account answers, to what it was shown, on the team that was counted', async () => {
  const s = await shop();
  const [p, other, fresh] = [await person(), await person(), await person({ confirmed: false })];
  const inv = await send(s.id, s.owner.id, p.email);
  assert.equal(await answer(inv.invite_id, other.id, true), 'other_account');
  assert.equal(await answer(inv.invite_id, other.id, false), 'other_account', 'a stranger said no for them');
  assert.equal(await answer(inv.invite_id, s.owner.id, true), 'other_account', 'the shop said yes for them');
  const unconfirmed = await send(s.id, s.owner.id, fresh.email);
  assert.equal(await answer(unconfirmed.invite_id, fresh.id, true), 'unconfirmed');

  await send(s.id, s.owner.id, p.email, 'shop_manager');
  assert.equal(await answer(inv.invite_id, p.id, true, { duty: 'helper' }), 'changed');
  assert.equal(await answer(inv.invite_id, p.id, true, { members: 7 }), 'count_again');
  assert.equal(await status(inv.invite_id), 'waiting');
  assert.equal(await size(s.id), 1);
});

test('4 · a Branch Manager asks for their own branch and the roles below theirs; a Helper asks nobody', async () => {
  const s = await shop();
  const [bm, helper] = [await person(), await person()];
  const [mine, theirs] = [await branch(s.id, 'Mine'), await branch(s.id, 'Theirs')];
  await answer((await send(s.id, s.owner.id, bm.email, 'branch_manager', mine)).invite_id, bm.id, true);
  await answer((await send(s.id, s.owner.id, helper.email)).invite_id, helper.id, true);
  assert.equal((await send(s.id, bm.id, 'a@team.test', 'helper', mine)).result, 'sent');
  assert.equal((await send(s.id, bm.id, 'b@team.test', 'helper', theirs)).result, 'not_allowed');
  assert.equal((await send(s.id, bm.id, 'c@team.test', 'marketing', mine)).result, 'not_allowed');
  assert.equal((await send(s.id, helper.id, 'd@team.test')).result, 'not_allowed');
  const whole = await send(s.id, s.owner.id, 'e@team.test', 'marketing');
  assert.equal(await takeBack(s.id, bm.id, whole.invite_id), 'not_found');
  const elsewhere = await shop();
  assert.equal((await send(s.id, s.owner.id, 'f@team.test', 'helper', await branch(elsewhere.id, 'Other shop'))).result, 'bad_branch');
  assert.equal(await takeBack(elsewhere.id, elsewhere.owner.id, whole.invite_id), 'not_found');
});

test('5 · leaving the team ends the invites that lean on the seat', async () => {
  const s = await shop();
  const [mate, asked, manager] = [await person(), await person(), await person()];
  const joined = await send(s.id, s.owner.id, mate.email);
  await answer(joined.invite_id, mate.id, true);
  assert.equal((await send(s.id, s.owner.id, mate.email)).result, 'already_on_team');
  // An invite left waiting to a person who is on the team by another road.
  const stale = await one(
    `INSERT INTO public.vendor_team_invites (vendor_profile_id, email, duty, invited_by) VALUES ($1, $2, 'shop_manager', $3) RETURNING invite_id`,
    [s.id, mate.email, s.owner.id],
  );
  await as(s.owner.id, 'authenticated', () => db.query(`DELETE FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [s.id, mate.id]));
  assert.equal(await seat(s.id, mate.id), undefined, 'the shop could not remove them');
  assert.equal(await status(stale), 'taken_back');
  assert.equal(await answer(stale, mate.id, true), 'over');
  assert.equal(await answer(joined.invite_id, mate.id, true), 'over', 'the link they first joined with let them back in');

  // The sender steps down: what they may no longer give is gone, what stands is not touched.
  await answer((await send(s.id, s.owner.id, manager.email, 'shop_manager')).invite_id, manager.id, true);
  const theirs = await send(s.id, manager.id, asked.email);
  const owners = await send(s.id, s.owner.id, 'kept@team.test');
  await as(manager.id, 'authenticated', () => db.query(`UPDATE public.vendor_team_members SET role = 'agent' WHERE vendor_profile_id = $1 AND user_id = $2`, [s.id, manager.id]));
  assert.equal(await status(theirs.invite_id), 'taken_back');
  assert.equal(await status(owners.invite_id), 'waiting');
  assert.equal(await answer(theirs.invite_id, asked.id, true), 'over');
});

test('5 · a deleted branch takes its invites along, and a deleted sender theirs', async () => {
  const s = await shop();
  const boss = await person();
  await answer((await send(s.id, s.owner.id, boss.email, 'shop_manager')).invite_id, boss.id, true);
  const b = await branch(s.id, 'Closing');
  const there = await send(s.id, s.owner.id, 'there@team.test', 'helper', b);
  const byBoss = await send(s.id, boss.id, 'byboss@team.test');
  await db.query(`DELETE FROM public.vendor_branches WHERE branch_id = $1`, [b]);
  assert.equal(await status(there.invite_id), undefined);
  await db.query(`SELECT public.erase_vendor_seats($1)`, [boss.id]).catch(() => null);
  await db.query(`DELETE FROM public.vendor_team_members WHERE user_id = $1`, [boss.id]);
  assert.equal(await status(byBoss.invite_id), 'taken_back');

  // The account itself goes: whichever order the database clears it in, nothing they sent stays open.
  const gone = await person();
  await answer((await send(s.id, s.owner.id, gone.email, 'shop_manager')).invite_id, gone.id, true);
  const left = await send(s.id, gone.id, 'left@team.test');
  await db.query(`DELETE FROM auth.users WHERE id = $1`, [gone.id]);
  assert.equal(await status(left.invite_id), 'taken_back');
});

test('5 · an invite that is over is forgotten after 30 days, in a shop that never sends another', async () => {
  const s = await shop();
  const guest = await person();
  const yes = await send(s.id, s.owner.id, guest.email);
  await answer(yes.invite_id, guest.id, true);
  const no = await person();
  const refused = await send(s.id, s.owner.id, no.email);
  await answer(refused.invite_id, no.id, false);
  const back = await send(s.id, s.owner.id, 'forget-back@team.test');
  await takeBack(s.id, s.owner.id, back.invite_id);
  const ranOut = await send(s.id, s.owner.id, 'forget-out@team.test');
  const open = await send(s.id, s.owner.id, 'forget-open@team.test');
  const sweep = () => as(null, 'service_role', () => one(`SELECT public.vendor_team_invites_forget_old()`));
  const left = async () =>
    (await db.query<{ invite_id: string }>(`SELECT invite_id FROM public.vendor_team_invites WHERE vendor_profile_id = $1`, [s.id])).rows.map((r) => r.invite_id).sort();
  const over = [yes, refused, back].map((i) => i.invite_id);

  // Twenty-nine days after each ended: all still there.
  await db.query(`UPDATE public.vendor_team_invites SET answered_at = NOW() - INTERVAL '29 days' WHERE invite_id = ANY($1)`, [over]);
  await db.query(`UPDATE public.vendor_team_invites SET expires_at = NOW() - INTERVAL '29 days' WHERE invite_id = $1`, [ranOut.invite_id]);
  await sweep();
  assert.equal((await left()).length, 5);

  await db.query(`UPDATE public.vendor_team_invites SET answered_at = NOW() - INTERVAL '31 days' WHERE invite_id = ANY($1)`, [over]);
  await db.query(`UPDATE public.vendor_team_invites SET expires_at = NOW() - INTERVAL '31 days' WHERE invite_id = $1`, [ranOut.invite_id]);
  assert.ok(Number(await sweep()) >= 4);
  assert.deepEqual(await left(), [open.invite_id], 'only the invite that is still open keeps its address');
  assert.ok(await seat(s.id, guest.id), 'the seat it gave stays');
  await assert.rejects(as(s.owner.id, 'authenticated', () => one(`SELECT public.vendor_team_invites_forget_old()`)), /permission denied/);
});

test('6 · no browser session adds a seat or moves one; the Team page’s own changes still save', async () => {
  const s = await shop();
  const [p, mate] = [await person(), await person()];
  await answer((await send(s.id, s.owner.id, mate.email)).invite_id, mate.id, true);
  const asOwner = (sql: string, args: unknown[]) => as(s.owner.id, 'authenticated', () => db.query(sql, args));
  await assert.rejects(asOwner(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'viewer')`, [s.id, p.id]), /permission denied/);
  await assert.rejects(asOwner(`UPDATE public.vendor_team_members SET user_id = $2 WHERE vendor_profile_id = $1 AND user_id = $3`, [s.id, p.id, mate.id]), /permission denied/);
  const other = await shop();
  await assert.rejects(asOwner(`UPDATE public.vendor_team_members SET vendor_profile_id = $2 WHERE vendor_profile_id = $1`, [s.id, other.id]), /permission denied/);
  await asOwner(
    `UPDATE public.vendor_team_members SET role = 'agent', duty = 'account_manager', branch_id = NULL, team_label = 'Video', whole_branch_keys = ARRAY['main'], updated_at = NOW()
      WHERE vendor_profile_id = $1 AND user_id = $2`,
    [s.id, mate.id],
  );
  assert.equal(await seat(s.id, mate.id), 'account_manager/main/Video');
  assert.equal(await seat(s.id, p.id), undefined);
});

test('6 · the server’s own writers still seat people: sign-up, open shop, the plan pause, a team vote', async () => {
  const s = await shop(); // sign-up: `shop()` reads the seat the sign-up trigger made
  assert.match(await seat(s.id, s.owner.id), /^shop_manager\//);
  const p = await person();
  // Open shop writes the founder's seat with the server key, as an upsert.
  await as(null, 'service_role', () =>
    db.query(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin') ON CONFLICT (vendor_profile_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [s.id, p.id],
    ),
  );
  assert.match(await seat(s.id, p.id), /^shop_manager\//);
  // The plan pause.
  const helper = await person();
  await answer((await send(s.id, s.owner.id, helper.email)).invite_id, helper.id, true);
  await as(null, 'service_role', () =>
    db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW(), paused_by_plan_at = NOW() WHERE vendor_profile_id = $1 AND user_id = $2`, [s.id, helper.id]),
  );
  assert.ok(await one(`SELECT deactivated_at FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [s.id, helper.id]));
  // Two managers: one asks to remove the other, and the vote's own function does it.
  const said = await as(s.owner.id, 'authenticated', () =>
    db.query<{ status: string | null }>(`SELECT * FROM public.vendor_propose_admin_motion($1, $2, 'remove', 'agent')`, [s.id, p.id]),
  );
  // The vote belongs to the seat and goes with it, so the answer is empty: `lib/team-vote-removal.ts` asks the team.
  assert.equal(said.rows[0]!.status, null);
  assert.equal(await seat(s.id, p.id), undefined);
});
