/**
 * An agreed price stands: from the shop's yes on, or once a payment is confirmed, a signed-in session no longer moves
 * the booked price, and a booking that was taken back is booked again only by a new yes. The server's own functions
 * write as before. Real `authenticated` sessions on the replayed schema; the page's own answer is held to the same.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/an-agreed-price-stands.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { agreedPriceStands } from '../../lib/agreed-price';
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

const STANDS = /AGREED_PRICE_STANDS/;
const ASK_AGAIN = /ASK_AGAIN/;
const price = () => one<string | null>(`SELECT total_cost_php::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [id.booking]);
/** What this person's own session gets for the write: the refusal, or how many rows it moved. */
const write = (who: string, set: string) =>
  as(who, `WITH w AS (UPDATE public.event_vendors SET ${set} WHERE vendor_id = $1 RETURNING 1) SELECT count(*)::int AS v FROM w`, [id.booking]);
const pay = (confirmed = 'now()') =>
  db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method, vendor_confirmed_at) VALUES ($1, $2, 18000, 'GCash', ${confirmed})`, [id.event, id.booking]);
/** The shop's yes, as its own function leaves the row. */
const yes = () => db.query(`UPDATE public.event_vendors SET lock_request_state = 'agreed', lock_requested_at = now(), lock_agreed_at = now() WHERE vendor_id = $1`, [id.booking]);
/** The page's answer for the same row. */
const page = async () => {
  const r = (await db.query<{ total: string | null; status: string; yes: string | null; shop: string | null; paid: number }>(
    `SELECT ev.total_cost_php::text AS total, ev.status::text AS status, ev.lock_agreed_at::text AS yes, ev.marketplace_vendor_id::text AS shop,
            (SELECT count(*)::int FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL) AS paid
       FROM public.event_vendors ev WHERE ev.vendor_id = $1`, [id.booking])).rows[0]!;
  return agreedPriceStands({ fromShop: r.shop !== null, totalPhp: r.total, status: r.status, lockAgreedAt: r.yes, hasConfirmedPayment: r.paid > 0 });
};

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'helper', 'supplier', 'admin'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@agreed-price.test`]))!;
  id.shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Agreed', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator')`, [id.event, uid.host, uid.helper]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), '{"areas":{"vendors":"edit"}}'::jsonb)`,
    [id.event, uid.helper],
  );
  id.thread = (await one<string>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [id.event, id.shop, uid.host],
  ))!;
  await db.query(`UPDATE public.users SET is_internal = TRUE WHERE user_id = $1`, [uid.admin]);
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


for (const [what, agree] of [['after a confirmed payment', () => pay()], ['after the shop said yes, before any payment', yes]] as const) {
  for (const who of ['host', 'helper']) {
    scene(`${what}, a ${who} moves the agreed price neither down nor up`, async () => {
      await agree();
      assert.equal(await page(), true, 'the page draws it as fixed');
      for (const to of ['1000', '35999.99', '360000', '0', 'NULL']) assert.match(String(await write(who, `total_cost_php = ${to}`)), STANDS, `to ${to}`);
      assert.equal(await price(), '36000.00');
      assert.equal(await write(who, 'total_cost_php = 36000'), 1, 'the same amount');
      assert.equal(await write(who, `notes = 'ours', transport_php = 500`), 1, 'another column');
    });
  }

  scene(`${what}, an admin and the server still write it`, async () => {
    await agree();
    assert.doesNotMatch(String(await write('admin', 'total_cost_php = 35000')), STANDS);
    await db.query(`UPDATE public.event_vendors SET total_cost_php = 30000 WHERE vendor_id = $1`, [id.booking]);
    assert.equal(await price(), '30000.00');
  });

  scene(`${what}, a booking with no price yet gets its first one, and then that one stands`, async () => {
    await db.query(`UPDATE public.event_vendors SET total_cost_php = NULL WHERE vendor_id = $1`, [id.booking]);
    await agree();
    assert.equal(await page(), false);
    assert.equal(await write('host', 'total_cost_php = 0'), 1, 'empty and 0 are the same');
    assert.equal(await write('host', 'total_cost_php = 20000'), 1);
    assert.match(String(await write('host', 'total_cost_php = 19000')), STANDS);
  });
}

scene('the shop writes no booked price from its own session', async () => {
  await yes();
  assert.notEqual(await write('supplier', 'total_cost_php = 99000'), 1);
  assert.equal(await price(), '36000.00');
});

scene('nothing agreed yet: a booked price without a yes, and a payment that waits or was refused, leave it free', async () => {
  await pay('NULL');
  assert.equal(await page(), false);
  assert.equal(await write('host', 'total_cost_php = 35000'), 1);
  await db.query(`UPDATE public.event_vendor_payments SET payment_refused_at = now() WHERE vendor_id = $1`, [id.booking]);
  assert.equal(await write('host', 'total_cost_php = 34000'), 1);
});

scene('a supplier the hosts typed themselves is theirs to price, paid or not', async () => {
  await db.query(`UPDATE public.event_vendors SET marketplace_vendor_id = NULL WHERE vendor_id = $1`, [id.booking]);
  await pay();
  assert.equal(await page(), false);
  assert.equal(await write('host', 'total_cost_php = 5'), 1);
});

scene('taken back after the yes: the price is free, the old yes books nothing, and a new ask is a new yes', async () => {
  await yes();
  assert.equal(await write('host', `status = 'considering'`), 1);
  assert.equal(await page(), false);
  assert.equal(await write('host', 'total_cost_php = 1'), 1);
  for (const to of ['contracted', 'deposit_paid']) assert.match(String(await write('host', `status = '${to}'`)), ASK_AGAIN, to);
  assert.equal(await write('host', `lock_request_state = 'cancelled', lock_request_cancelled_at = now()`), 1);
  assert.match(String(await write('host', `status = 'contracted', total_cost_php = 2`)), ASK_AGAIN);
  assert.equal(await write('host', `lock_request_state = 'pending', lock_requested_at = now(), lock_request_cancelled_at = NULL`), 1);
  assert.equal(await page(), false, 'asked again: free until the new yes');
  assert.equal(await write('host', 'total_cost_php = 3'), 1);
  await db.query(`UPDATE public.event_vendors SET status = 'contracted', lock_request_state = 'agreed', lock_agreed_at = now() WHERE vendor_id = $1`, [id.booking]);
  assert.match(String(await write('host', 'total_cost_php = 4')), STANDS);
});

scene('a first payment recorded on a booking that was taken back is not refused by the old yes', async () => {
  await yes();
  await write('host', `status = 'considering'`);
  assert.equal(await write('host', 'deposit_recorded_at = now()'), 1);
});

test('the move of price and status in one statement is judged by what was agreed before it', async () => {
  await db.exec('SAVEPOINT one');
  await yes();
  assert.match(String(await write('host', `status = 'considering', total_cost_php = 1`)), STANDS);
  await db.exec('ROLLBACK TO SAVEPOINT one');
});

test('running the migration again changes nothing', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_an_agreed_price_is_not_moved_from_the_browser.sql'))!;
  await db.exec(readFileSync(join(dir, file), 'utf8').replace(/^(BEGIN|COMMIT);$/gm, ''));
});
