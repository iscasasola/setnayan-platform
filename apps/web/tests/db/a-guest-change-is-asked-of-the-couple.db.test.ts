/**
 * 👥 A change in the guest count is ASKED of the couple (owner 2026-11-21): the shop's order carries the count it was made
 * for, one waits at a time, the total moves with a host's yes and with nobody else's. Real `authenticated` sessions on the
 * replayed schema.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-guest-change-is-asked-of-the-couple.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
/** As this person; a refusal is its message and leaves nothing behind. */
async function as(who: string, sql: string, args: unknown[] = []): Promise<unknown> {
  await db.exec('SAVEPOINT s');
  try {
    await setAuthUid(db, uid[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    const v = (await db.query<{ v: unknown }>(sql, args)).rows[0]?.v ?? null;
    await db.exec('RESET ROLE; RELEASE SAVEPOINT s');
    return v;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT s; RESET ROLE');
    return `refused: ${(e as Error).message}`;
  } finally {
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
/** Each case starts from the same booking and puts everything back. */
const scene = (name: string, run: () => Promise<void>) =>
  test(name, async () => {
    await db.exec('SAVEPOINT scene');
    try {
      await run();
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT scene');
    }
  });

/** The row the shop's app writes for a change in the count, then the id read back by the test itself. */
async function askFor(who: 'host' | 'supplier' | 'helper', delta: number, guests: number | null): Promise<string> {
  const title = `t${Math.random()}`;
  const said = await as(
    who,
    `INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, status, proposed_by_user_id, guest_count)
     VALUES ($1, $2, $3, $4, $5, $6, 'proposed', $7, $8)`,
    [id.booking, id.event, id.shop, who === 'supplier' ? 'vendor' : 'couple', title, delta, uid[who], guests],
  );
  if (typeof said === 'string') return said;
  return (await one<string>(`SELECT change_order_id AS v FROM public.vendor_change_orders WHERE title = $1`, [title]))!;
}
const takeBack = (order: string) => as('supplier', `SELECT public.withdraw_change_order($1)->>'status' AS v`, [order]);
const agreed = () => one<number>(`SELECT agreed_centavos::int AS v FROM public.change_floor_of($1)`, [id.booking]);
const booked = () => one<string>(`SELECT total_cost_php::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [id.booking]);
const answer = async (who: string, orderId: string, how: 'accept' | 'decline') => {
  const r = await as(who, how === 'accept' ? `SELECT public.accept_change_order($1) AS v` : `SELECT public.decline_change_order($1, 'no') AS v`, [orderId]);
  return typeof r === 'string' ? r : (r as { status: string }).status;
};
before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'helper', 'guest', 'supplier', 'stranger'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@guest-change.test`]))!;
  id.shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Guests', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'guest')`, [id.event, uid.host, uid.helper, uid.guest]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), '{"areas":{"vendors":"edit"}}'::jsonb)`,
    [id.event, uid.helper],
  );
  id.thread = (await one<string>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [id.event, id.shop, uid.host],
  ))!;
  id.booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1, 'photographer', 'The Shop', 'contracted', $2, 36000) RETURNING vendor_id AS v`,
    [id.event, id.shop],
  ))!;
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});


scene('the total moves with the host’s yes, as a line beside the price it was booked at', async () => {
  const order = await askFor('supplier', 25000, 52);
  assert.equal(await agreed(), 3_600_000, 'asked is not agreed');
  assert.equal(await answer('host', order, 'accept'), 'ok');
  assert.equal(await agreed(), 6_100_000);
  assert.equal(await booked(), '36000.00', 'the booked price itself is not rewritten');
});

scene('a no leaves everything as it was', async () => {
  assert.equal(await answer('host', await askFor('supplier', 25000, 52), 'decline'), 'ok');
  assert.equal(await agreed(), 3_600_000);
});

scene('a coordinator cannot say yes or no to it, whatever they may edit; nor can the shop', async () => {
  const order = await askFor('supplier', 25000, 52);
  for (const who of ['helper', 'guest', 'supplier', 'stranger']) {
    assert.match(await answer(who, order, 'accept'), /not_counterparty/, who);
    assert.match(await answer(who, order, 'decline'), /not_counterparty/, who);
  }
  assert.equal(await agreed(), 3_600_000);
});

scene('one waits at a time; taken back, the old one is no longer agreed to and a new one can be sent', async () => {
  const first = await askFor('supplier', 25000, 52);
  assert.match(await askFor('supplier', 30000, 62), /vendor_change_orders_one_open_guest_count/);
  // Any other change is still free to wait beside it.
  assert.doesNotMatch(await askFor('supplier', 500, null), /refused/);
  assert.equal(await takeBack(first), 'ok');
  const second = await askFor('supplier', 30000, 62);
  assert.equal(await answer('host', first, 'accept'), 'already', 'a yes to the one taken back agrees to nothing');
  assert.equal(await agreed(), 3_600_000);
  assert.equal(await answer('host', second, 'accept'), 'ok');
  assert.equal(await agreed(), 6_600_000, 'the amount they saw');
});

scene('a drop is asked the same way, with a minus', async () => {
  assert.equal(await answer('host', await askFor('supplier', 10000, 72), 'accept'), 'ok');
  assert.equal(await answer('host', await askFor('supplier', -4000, 64), 'accept'), 'ok');
  assert.equal(await agreed(), 4_200_000);
});

scene('only a shop’s order carries a guest count, and only a real one', async () => {
  assert.match(await askFor('host', 25000, 52), /vendor_change_orders_guest_count_check/);
  assert.match(await askFor('supplier', 25000, 0), /vendor_change_orders_guest_count_check/);
});

test('the migration can run again', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith('_a_guest_change_is_asked_of_the_couple.sql'))!), 'utf8');
  await db.exec(sql.replace(/^BEGIN;|^COMMIT;/gm, ''));
});
