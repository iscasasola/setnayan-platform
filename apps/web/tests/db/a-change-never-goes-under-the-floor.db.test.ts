/**
 * A change never brings the agreed total under its floor: said when it is asked and decided again when it is accepted,
 * from either side. Real `authenticated` sessions on the replayed schema.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-change-never-goes-under-the-floor.db.test.ts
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

const SIDE = { host: 'couple', supplier: 'vendor', stranger: 'couple' } as const;
/** The row the two apps write, then the id read back by the test itself. */
async function askFor(who: keyof typeof SIDE, delta: number, booking = id.booking): Promise<string> {
  const title = `t${Math.random()}`;
  const said = await as(
    who,
    `INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, status, proposed_by_user_id)
     VALUES ($1, $2, $3, $4, $5, $6, 'proposed', $7)`,
    [booking, id.event, id.shop, SIDE[who], title, delta, uid[who]],
  );
  if (typeof said === 'string') return said;
  return (await one<string>(`SELECT change_order_id AS v FROM public.vendor_change_orders WHERE title = $1`, [title]))!;
}
const answer = async (who: string, orderId: string, how: 'accept' | 'decline') => {
  const r = await as(who, how === 'accept' ? `SELECT public.accept_change_order($1) AS v` : `SELECT public.decline_change_order($1, 'no') AS v`, [orderId]);
  return typeof r === 'string' ? r : (r as { status: string }).status;
};
const other = (who: string) => (who === 'host' ? 'supplier' : 'host');
const agreed = () => one<number>(`SELECT agreed_centavos::int AS v FROM public.change_floor_of($1)`, [id.booking]);
const lowest = () => one<number>(`SELECT lowest_centavos::int AS v FROM public.change_floor_of($1)`, [id.booking]);
const pay = (more = 'now()') =>
  db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method, vendor_confirmed_at) VALUES ($1, $2, 18000, 'GCash', ${more})`, [id.event, id.booking]);
const quote = (centavos: number, status = 'accepted') =>
  db.query(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule, resolved_at, created_at)
     VALUES ($1, $2, 'Q', $3, $4, now(), '[]'::jsonb, '{}'::jsonb, (now() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb, clock_timestamp(), clock_timestamp())`,
    [id.event, id.shop, status, centavos],
  );
const PAID = /CHANGE_BELOW_PAID_FLOOR/;
const ZERO = /CHANGE_BELOW_ZERO/;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'helper', 'guest', 'supplier', 'stranger'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@change-floor.test`]))!;
  id.shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Floor', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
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

for (const who of ['host', 'supplier'] as const) {
  scene(`${who}: after a confirmed payment a removal alone is refused when it is asked, and an add-on is not`, async () => {
    await pay();
    assert.match(await askFor(who, -6000), PAID);
    assert.equal(await answer(other(who), await askFor(who, 12000), 'accept'), 'ok');
    assert.equal(await answer(other(who), await askFor(who, -6000), 'accept'), 'ok', '42,000 stays above the 36,000 they paid for');
    assert.equal(await agreed(), 4_200_000);
    assert.match(await askFor(who, -6000.01), PAID);
    assert.equal(await answer(other(who), await askFor(who, -6000), 'accept'), 'ok', 'to the floor itself');
    assert.equal(await agreed(), 3_600_000);
  });

  scene(`${who}: before a payment the price moves freely, but never under zero`, async () => {
    await pay('NULL');
    assert.match(await askFor(who, -36000.01), ZERO);
    assert.equal(await answer(other(who), await askFor(who, -30000), 'accept'), 'ok');
    assert.match(await askFor(who, -6001), ZERO);
    assert.equal(await agreed(), 600_000);
  });
}

scene('two open removals: each fits alone, the second is counted with the first and can only be declined', async () => {
  await pay();
  await answer('supplier', await askFor('host', 10000), 'accept');
  const [a, b] = [await askFor('host', -8000), await askFor('host', -8000)];
  assert.equal(await answer('supplier', a, 'accept'), 'ok');
  assert.match(await answer('supplier', b, 'accept'), PAID);
  assert.equal(await one(`SELECT status AS v FROM public.vendor_change_orders WHERE change_order_id = $1`, [b]), 'proposed', 'still waits');
  assert.equal(await agreed(), 3_800_000, 'the refused one left no line');
  assert.equal(await answer('supplier', b, 'decline'), 'ok');
});

scene('an ask from before the payment is refused at the answer once the payment is confirmed', async () => {
  const early = await askFor('host', -6000);
  await pay();
  assert.match(await answer('supplier', early, 'accept'), PAID);
  assert.equal(await answer('supplier', early, 'decline'), 'ok');
});

scene('a total already under the floor stays as it is; it only cannot go lower', async () => {
  await answer('supplier', await askFor('host', -6000), 'accept');
  await pay();
  assert.equal(await agreed(), 3_000_000);
  assert.equal(await lowest(), 3_000_000);
  assert.match(await askFor('host', -1), PAID);
  assert.equal(await answer('supplier', await askFor('host', 500), 'accept'), 'ok');
});

scene('the accepted quotation holds while it is the last thing agreed: not for a package, not after a later deal', async () => {
  await pay();
  await quote(4_000_000);
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 36000 WHERE vendor_id = $1`, [id.booking]);
  await answer('supplier', await askFor('host', 10000), 'accept');
  assert.equal(await lowest(), 4_000_000, 'the higher of the two');
  assert.match(await askFor('host', -6001), PAID);
  await db.exec('SAVEPOINT deal');
  await db.query(`UPDATE public.chat_threads SET locked_at = clock_timestamp() + interval '1 second', agreed_price_centavos = 3600000 WHERE thread_id = $1`, [id.thread]);
  assert.equal(await lowest(), 3_600_000, 'a deal made in the chat after the quotation');
  await db.exec('ROLLBACK TO SAVEPOINT deal');
  await db.exec(`SET LOCAL session_replication_role = replica`);
  await db.query(`UPDATE public.event_vendors SET package_role = 'anchor' WHERE vendor_id = $1`, [id.booking]);
  await db.exec(`SET LOCAL session_replication_role = origin`);
  assert.equal(await lowest(), 3_600_000, 'a package: its booked price');
});

scene('with no booked total nothing is agreed yet: lines the hosts keep for themselves are no price of the shop', async () => {
  await db.query(`UPDATE public.event_vendors SET total_cost_php = NULL WHERE vendor_id = $1`, [id.booking]);
  await db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php) VALUES ($1, $2, 'Ours', 9000)`, [id.event, id.booking]);
  assert.equal(await agreed(), 0);
  assert.match(await askFor('host', -1), ZERO);
});

scene('the reader: the hosts and the shop read the numbers; a masked helper, a guest with an account and a stranger read nothing', async () => {
  await pay();
  const read = (who: string) => as(who, `SELECT public.lowest_total_after_a_change($1) AS v`, [id.booking]);
  const all = { agreed_centavos: 3_600_000, lowest_centavos: 3_600_000, is_paid: true };
  assert.deepEqual(await read('host'), all);
  assert.deepEqual(await read('supplier'), all);
  assert.equal(await read('helper'), null);
  assert.equal(await read('guest'), null);
  assert.equal(await read('stranger'), null);
  assert.match(String(await as('host', `SELECT agreed_centavos AS v FROM public.change_floor_of($1)`, [id.booking])), /permission denied/);
  // Either side of the floor a stranger gets the same answer.
  const small = await askFor('stranger', -1);
  assert.doesNotMatch(small, /FLOOR|ZERO/);
  assert.equal(small, await askFor('stranger', -900000));
});

test('the migration can run again', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith('_a_change_never_goes_under_the_floor.sql'))!), 'utf8');
  const def = () => one<string>(`SELECT pg_get_functiondef('public.accept_change_order(uuid)'::regprocedure) AS v`);
  const before = await def();
  await db.exec(sql.replace(/^BEGIN;|^COMMIT;/gm, ''));
  assert.equal(await def(), before);
});
