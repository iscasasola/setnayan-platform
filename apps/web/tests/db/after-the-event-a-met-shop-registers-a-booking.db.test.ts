/**
 * AFTER THE EVENT, A SHOP THE COUPLE MET ON SETNAYAN REGISTERS A BOOKING (migration 20271408058269).
 *
 *  1 · ₱50,000, four ways: met or not, the shop's own client or not;
 *  2 · proof: what counts, what does not, before the end of the last day only; kept, never taken back;
 *  3 · the price: the last quote sent before the end, a later one never; no quote = the shop enters, the hosts say yes;
 *  4 · two presses, one bill; removing and adding again changes nothing; a no and day 30 leave no debt;
 *  5 · before the payment nothing that reads bookings has anything to read;
 *  6 · paid: a normal booking, the gift lands on an event that is over, a review and a cancellation work as usual;
 *  7 · who may press, and what no browser reads.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

const PACK = 'PAPIC_GUEST_150';
const PHP = 100;
const PRICE = 50_000 * PHP;
const FEE = 2_500 * PHP;

let db: PGlite;
let n = 0;
let F: { host: string; owner: string; shop: string; event: string };

const reset = async () => {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
};
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  try {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    return await fn();
  } finally {
    await reset();
  }
}
const one = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0] ?? {})[0] as string;
const num = async (sql: string, args: unknown[] = []) => Number(await one(sql, args));
const user = (type: string) => {
  n += 1;
  return one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`, [`after${n}@event.test`, type]);
};
async function newShop(owner: string, verifiedDaysAgo = 400) {
  const id = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Sunday Photos')
     ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id`, [owner]);
  await db.query(
    `UPDATE public.vendor_profiles SET verification_state = 'verified', public_visibility = 'verified',
            last_verified_at = NOW() - make_interval(days => $2::int) WHERE vendor_profile_id = $1`, [id, verifiedDaysAgo]);
  return id;
}
/** The event's last day was `days` days ago (Manila). */
async function ended(days: number, ev = F.event) {
  await db.exec(`SET session_replication_role = replica`);
  await db.query(
    `UPDATE public.events SET event_date = (NOW() AT TIME ZONE 'Asia/Manila')::date - $2::int - 1,
            event_end_date = (NOW() AT TIME ZONE 'Asia/Manila')::date - $2::int WHERE event_id = $1`, [ev, days]);
  await db.exec(`SET session_replication_role = origin`);
}
async function quietly(sql: string, args: unknown[] = []) {
  await db.exec(`SET session_replication_role = replica`);
  try {
    return await one(sql, args);
  } finally {
    await db.exec(`SET session_replication_role = origin`);
  }
}
const chat = (source: string | null, daysAgo = 20) =>
  one(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source, created_at) VALUES ($1, $2, $3, NOW() - make_interval(days => $4::int)) RETURNING thread_id`, [F.event, F.shop, source, daysAgo]);
/** A quote as it was sent; the write rules of a live quote have their own tests. */
const quote = (centavos: number, daysAgo: number, status = 'sent') =>
  quietly(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, valid_until_legacy, sent_at, created_at)
     VALUES ($1, $2, 'Photos', $3::text, $4, TRUE, CASE WHEN $3::text <> 'draft' THEN NOW() - make_interval(days => $5::int) END, NOW() - make_interval(days => $5::int)) RETURNING proposal_id`,
    [F.event, F.shop, status, centavos, daysAgo]);
async function stock(packs = 5) {
  const each = await num(`SELECT points FROM public.papic_pass_tiers WHERE service_code = $1`, [PACK]);
  await db.query(
    `INSERT INTO public.shop_gift_stock_entries (vendor_profile_id, gift_kind, delta, kind, pack_code, packs) VALUES ($1, 'papic', $2, 'bought', $3, $4)`,
    [F.shop, packs * each, PACK, packs]);
}
const free = () => num(`SELECT COALESCE(balance, 0) - COALESCE(held, 0) FROM public.shop_gift_pack_stock_status($1, NULL) WHERE pack_code = $2`, [F.shop, PACK]);
const host = (op: string) => as(F.host, () => one(`SELECT public.work_credit_host($1, $2, $3)`, [F.event, F.shop, op]));
const credit = () => one(`SELECT credit_id FROM public.event_work_credits WHERE event_id = $1 AND vendor_profile_id = $2`, [F.event, F.shop]);
const status = () => one(`SELECT status FROM public.event_work_credits WHERE event_id = $1 AND vendor_profile_id = $2`, [F.event, F.shop]);
async function answer(op: string) {
  const id = await credit();
  return as(F.owner, () => one(`SELECT public.work_credit_shop($1, $2)`, [id, op]));
}
async function register(codes: string[] = [PACK], uid = F.owner) {
  const id = await credit();
  return as(uid, () => one(`SELECT public.work_credit_register($1, $2)`, [id, codes]));
}
type Bill = { charge_id: string; status: string; amount_charged_centavos: number; attribution: string; reused: boolean };
async function bill(): Promise<Bill> {
  return (await db.query<{ v: Bill }>(`SELECT public.booking_fee_open_lock_charge(p_event_vendor_id => NULL, p_work_credit_id => $1) AS v`, [await credit()])).rows[0]!.v;
}
const pay = (chargeId: string) => db.query(`SELECT public.booking_fee_settle_charge($1, 'manual', 'LAB')`, [chargeId]);
async function deal() {
  return (await db.query<Record<string, unknown>>(`SELECT * FROM public.event_work_credit_bookings WHERE credit_id = $1`, [await credit()])).rows[0];
}
const price = async (op: string, centavos: number | null, note: string | null = null) => {
  const id = await credit();
  return as(op.startsWith('host') ? F.host : F.owner, () => one(`SELECT public.work_credit_price($1, $2, $3, $4)`, [id, op, centavos, note]));
};
const rows = () => num(`SELECT count(*) FROM public.event_vendors WHERE event_id = $1`, [F.event]);
const tidy = () => num(`SELECT public.work_credit_tidy($1)`, [F.shop]);
/** The day the bill must be paid by has passed. */
async function passDay30() {
  await ended(31);
  await db.query(`UPDATE public.event_work_credit_bookings SET pay_by = (NOW() AT TIME ZONE 'Asia/Manila')::date - 1 WHERE credit_id = $1`, [await credit()]);
}

before(async () => {
  ({ db } = await createReplayedDb());
  await reset();
  await db.query(`UPDATE public.platform_settings SET bookings_open = TRUE, launch_offer_enabled = FALSE WHERE id = 1`);
});
beforeEach(async () => {
  const [h, o] = [await user('customer'), await user('vendor')];
  const ev = await one(`INSERT INTO public.events (display_name, event_type, event_date, for_whom) VALUES ('Lab day', 'birthday', '2099-12-18', 'someone_else') RETURNING event_id`).catch(() =>
    one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Lab day', 'birthday', '2099-12-18') RETURNING event_id`));
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [ev, h]);
  F = { host: h, owner: o, shop: await newShop(o), event: ev };
  await ended(3);
  await stock();
});
after(async () => {
  await db?.close();
});

test('1 · ₱50,000: met on Setnayan pays the normal fee; never met is free; the shop’s own client is free with proof', async () => {
  // Met here: a chat from Find, then the quote.
  await chat('explore');
  await quote(PRICE, 10);
  assert.equal(await host('add'), 'added');
  assert.equal(await answer('accept'), 'register', 'the plain yes does not name a shop that was met here');
  assert.equal(await status(), 'asked');
  assert.equal(await register(), 'registered');
  const b = await bill();
  assert.deepEqual([b.status, Number(b.amount_charged_centavos)], ['pending', FEE]);

  // Never met: free, as before, and no way to a bill.
  F.shop = await newShop((F.owner = await user('vendor')));
  await host('add');
  assert.equal(await register(), 'no_proof');
  assert.equal(await answer('accept'), 'accepted');
  assert.equal(await num(`SELECT count(*) FROM public.booking_fee_charges WHERE vendor_profile_id = $1`, [F.shop]), 0);
  assert.equal((await bill() as unknown as { skipped: string }).skipped, 'not_found');
});

test('1 · a verified shop’s own client, with a quote: no fee, a gift, named at the yes', async () => {
  // The shop brought this event through its own door, after it was verified.
  await quote(PRICE, 10);
  await chat('website', 20);
  assert.equal(await one(`SELECT public.booking_fee_attribution_for($1, $2)`, [F.shop, F.event]), 'import');
  await host('add');
  assert.equal(await register(), 'registered');
  const b = await bill();
  assert.deepEqual([b.status, Number(b.amount_charged_centavos)], ['waived_import', 0]);
  assert.equal(await status(), 'booked');
  assert.equal(await rows(), 1);
  assert.equal(await num(`SELECT count(*) FROM public.booking_gift_lines WHERE event_id = $1 AND from_stock`, [F.event]), 1);
});

test('1 · a shop that is not verified is not listed at all, so there is nothing to bill', async () => {
  await chat('explore');
  await db.query(`UPDATE public.vendor_profiles SET verification_state = 'unverified', public_visibility = 'hidden' WHERE vendor_profile_id = $1`, [F.shop]);
  assert.equal(await host('add'), 'no_shop');
  await db.query(`UPDATE public.vendor_profiles SET verification_state = 'verified', public_visibility = 'verified' WHERE vendor_profile_id = $1`, [F.shop]);
  await quote(PRICE, 9);
  await host('add');
  await db.query(`UPDATE public.vendor_profiles SET verification_state = 'unverified', public_visibility = 'hidden' WHERE vendor_profile_id = $1`, [F.shop]);
  assert.equal(await register(), 'no_shop');
});

test('2 · what is proof and what is not, and only before the end of the last day', async () => {
  const proof = async () => (await db.query<{ met_by: string; price_centavos: string | null }>(`SELECT met_by, price_centavos FROM public.work_credit_proof($1, $2)`, [F.event, F.shop])).rows[0];
  assert.equal(await proof(), undefined);
  // Seen, saved, and a chat from the shop's own link: not proof.
  await db.query(`INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status, source) VALUES ($1, $2, 'photographer', 'Sunday Photos', 'considering', 'host_marketplace_search')`, [F.event, F.shop]);
  const own = await chat('website');
  assert.equal(await proof(), undefined);
  await db.query(`DELETE FROM public.chat_threads WHERE thread_id = $1`, [own]);
  // A chat from Find, but begun after the event.
  const t = await chat('explore', 1);
  assert.equal(await proof(), undefined);
  // The last minute of the last day counts; the first minute after it does not.
  const edge = (min: number) => db.query(`UPDATE public.chat_threads SET created_at = ((public.work_credit_last_day($2) + 1)::timestamp AT TIME ZONE 'Asia/Manila') + make_interval(mins => $3::int) WHERE thread_id = $1`, [t, F.event, min]);
  await edge(0);
  assert.equal(await proof(), undefined);
  await edge(-1);
  assert.equal((await proof())?.met_by, 'chat');
  // A booking ask outranks the chat; a draft is not a quote; a sent quote outranks both.
  await quietly(`UPDATE public.event_vendors SET lock_requested_at = NOW() - INTERVAL '10 days' WHERE event_id = $1 RETURNING vendor_id`, [F.event]);
  assert.equal((await proof())?.met_by, 'ask');
  await quote(PRICE, 9, 'draft');
  assert.equal((await proof())?.met_by, 'ask');
  await quote(PRICE, 9);
  assert.deepEqual(await proof(), { met_by: 'quote', price_centavos: PRICE });
});

test('2 · proof is kept: found later it opens the bill, and it never goes away again', async () => {
  await host('add');
  assert.equal(await deal(), undefined);
  const q = await quote(PRICE, 10);
  assert.equal(await answer('accept'), 'register', 'read again at the yes');
  await quietly(`DELETE FROM public.vendor_proposals WHERE proposal_id = $1 RETURNING 1`, [q]);
  assert.equal(await answer('accept'), 'register', 'and kept');
  await host('remove');
  assert.equal(await host('add'), 'again');
  assert.equal(await answer('accept'), 'register', 'removing and adding again changes nothing');
  assert.equal(await register(), 'registered');
  assert.equal(Number((await bill()).amount_charged_centavos), FEE);
});

test('3 · the last quote sent before the end sets the price; a withdrawn or expired one counts; a later one never does', async () => {
  await quote(90_000 * PHP, 12);
  await quote(PRICE, 10, 'expired');
  await quote(1_000 * PHP, 1);
  await host('add');
  assert.equal(Number((await deal())!.price_centavos), PRICE);
  assert.equal(await price('shop_set', 1_000 * PHP), 'price_set', 'the shop types no price of its own');
  assert.equal(await price('shop_wrong', null, 'We agreed on less.'), 'price_check');
  assert.equal(await register(), 'price_check', 'no yes while Setnayan checks the price');
  const listed = (await db.query<Record<string, unknown>>(`SELECT * FROM public.work_credits_to_look_at() WHERE vendor_profile_id = $1`, [F.shop])).rows;
  assert.deepEqual([listed.length, listed[0]?.price_doubt_note], [1, 'We agreed on less.']);
  assert.equal(await one(`SELECT public.work_credit_admin_price($1, $2)`, [await credit(), 40_000 * PHP]), 'price_set');
  assert.equal(await register(), 'registered');
  assert.equal(Number((await bill()).amount_charged_centavos), 2_000 * PHP);
});

test('3 · a browser cannot say a quote was sent on another day', async () => {
  const body = await one(`SELECT prosrc FROM pg_proc WHERE proname = 'vendor_proposals_a_browser_write_is_draft_or_sent'`);
  assert.match(body, /NEW\.sent_at := NOW\(\)/);
  assert.match(body, /NEW\.sent_at := OLD\.sent_at/);
});

test('3 · no quote: the shop enters the price, the hosts confirm that very number, and Setnayan sees it', async () => {
  await chat('explore');
  await host('add');
  assert.equal(await register(), 'no_price');
  assert.equal(await price('shop_set', 0), 'bad_price');
  assert.equal(await price('shop_set', 30_000 * PHP), 'price_sent');
  assert.equal(await register(), 'price_waiting');
  assert.equal(await price('host_no', 30_000 * PHP), 'price_no');
  assert.equal(await price('shop_set', PRICE), 'price_sent');
  assert.equal(await price('host_yes', 30_000 * PHP), 'gone', 'a yes to a number that is no longer there');
  assert.equal(await price('host_yes', PRICE), 'price_yes');
  assert.equal(await price('shop_set', 1_000 * PHP), 'price_set');
  assert.equal(await num(`SELECT count(*) FROM public.work_credits_to_look_at() WHERE vendor_profile_id = $1`, [F.shop]), 1);
  assert.equal(await register(), 'registered');
  assert.equal(Number((await bill()).amount_charged_centavos), FEE);
});

test('4 · two presses make one bill, and the picked gift is held once', async () => {
  await quote(PRICE, 10);
  await host('add');
  const was = await free();
  assert.equal(await register(), 'registered');
  assert.equal(await register(), 'waiting');
  const [a, b] = [await bill(), await bill()];
  assert.equal(a.charge_id, b.charge_id);
  assert.equal(b.reused, true);
  assert.equal(await num(`SELECT count(*) FROM public.booking_fee_charges WHERE vendor_profile_id = $1`, [F.shop]), 1);
  assert.equal(await free(), was - 1);
  assert.equal(await host('add'), 'already');
});

test('4 · a no after the yes, or a removal, closes the bill: no debt, the gift is free again', async () => {
  await quote(PRICE, 10);
  await host('add');
  const was = await free();
  await register();
  const b = await bill();
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [b.charge_id]);
  assert.equal(await answer('decline'), 'declined');
  assert.equal(await one(`SELECT status FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]), 'cancelled_unbilled');
  assert.equal(await num(`SELECT count(*) FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text AND status NOT IN ('cancelled', 'refunded')`, [b.charge_id]), 0);
  assert.equal(await one(`SELECT public.booking_fee_shop_overdue($1)::text`, [F.shop]), 'false');
  assert.equal(await free(), was);
  assert.equal(await rows(), 0);
  assert.equal(await host('add'), 'declined');
});

test('4 · unpaid at day 30: over, not named, nothing owed; money already sent waits for its check', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  assert.equal(await one(`SELECT ((expires_at AT TIME ZONE 'Asia/Manila')::date = public.work_credit_last_day($2) + 30)::text FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id, F.event]), 'true');
  assert.equal(await tidy(), 0, 'not before the day has passed');
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [b.charge_id]);
  const order = await one(`SELECT order_id FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [b.charge_id]);
  const payment = await one(`INSERT INTO public.payments (order_id, user_id, amount_php, channel, paid_at, reference_number) VALUES ($1, $2, 2500, 'manual', CURRENT_DATE, 'REF1') RETURNING payment_id`, [order, F.owner]);
  await passDay30();
  assert.equal(await one(`SELECT public.booking_fee_shop_overdue($1)::text`, [F.shop]), 'false');
  assert.equal(await tidy(), 0);
  assert.equal(await answer('decline'), 'checking');
  assert.equal(await host('remove'), 'checking');
  await db.query(`UPDATE public.payments SET status = 'rejected' WHERE payment_id = $1`, [payment]);
  assert.equal(await tidy(), 1);
  assert.equal(await status(), 'lapsed');
  assert.equal(await one(`SELECT status FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]), 'cancelled_unbilled');
  assert.equal(await host('add'), 'over');
  assert.equal(await rows(), 0);
});

test('5 · before the payment no booking exists, and a saved row is left exactly as it was', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  await bill();
  assert.equal(await status(), 'waiting');
  assert.equal(await rows(), 0);
  assert.equal(await num(`SELECT count(*) FROM public.booking_gift_lines WHERE event_id = $1`, [F.event]), 0);
  await assert.rejects(as(F.host, () => db.query(
    `INSERT INTO public.vendor_reviews (event_id, vendor_profile_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body) VALUES ($1, $2, $3, 5, 5, 5, 5, 5, 'Lovely.')`,
    [F.event, F.shop, F.host])));

  // A shop the hosts had saved before the event.
  F.shop = await newShop((F.owner = await user('vendor')));
  await stock();
  await db.query(`INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status) VALUES ($1, $2, 'florist', 'Sunday Photos', 'considering')`, [F.event, F.shop]);
  const saved = () => one(`SELECT to_jsonb(ev)::text FROM public.event_vendors ev WHERE event_id = $1 AND marketplace_vendor_id = $2`, [F.event, F.shop]);
  const was = await saved();
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  assert.equal(await saved(), was);
  await pay(b.charge_id);
  assert.equal(await rows(), 1, 'paid: the saved row becomes the booking');
  assert.equal(await one(`SELECT status || '/' || total_cost_php::int FROM public.event_vendors WHERE event_id = $1`, [F.event]), 'contracted/50000');
});

test('6 · paid: a normal booking, and the gift lands on the event that is over', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  const credits = () => num(`SELECT COALESCE(sum(points), 0) FROM public.papic_event_point_grants WHERE event_id = $1`, [F.event]);
  const was = await credits();
  await pay(b.charge_id);
  await pay(b.charge_id);
  assert.equal(await status(), 'booked');
  assert.equal(await rows(), 1);
  const row = (await db.query<Record<string, unknown>>(`SELECT * FROM public.event_vendors WHERE event_id = $1`, [F.event])).rows[0]!;
  assert.deepEqual([row.status, Number(row.total_cost_php), row.lock_request_state, row.marketplace_vendor_id], ['contracted', 50_000, 'agreed', F.shop]);
  assert.ok(row.lock_agreed_at);
  assert.equal(await one(`SELECT event_vendor_id FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]), row.vendor_id);
  assert.equal((await credits()) - was, await num(`SELECT points FROM public.papic_pass_tiers WHERE service_code = $1`, [PACK]), 'the couple holds the credits');
  assert.equal(await one(`SELECT COALESCE(held_up, 'fine') FROM public.event_work_credit_bookings WHERE event_vendor_id = $1`, [row.vendor_id]), 'fine');
  // From here the ordinary doors: no more credit, and the booking's own ending works on it.
  assert.equal(await host('add'), 'already');
  assert.equal(await answer('decline'), 'already');
  const ended = () => one(`SELECT COALESCE(booking_ended_at::text, 'no') FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]);
  await db.query(`UPDATE public.event_vendors SET archived_at = NOW() WHERE vendor_id = $1`, [row.vendor_id]);
  assert.equal(await ended(), 'no', 'cancelled after the day: the fee stands, as on any booking');
  await db.query(`SELECT public.booking_fee_end_booking($1, TRUE, TRUE, TRUE, FALSE)`, [row.vendor_id]);
  assert.notEqual(await ended(), 'no', 'Setnayan can still end it, as on any booking');
});

test('6 · a booking that cannot be made keeps the payment, tells Setnayan, and is made on the next try', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  await db.exec(`CREATE FUNCTION public.lab_refuses() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'lab'; END $$;
                 CREATE TRIGGER lab_refuses BEFORE INSERT ON public.event_vendors FOR EACH ROW EXECUTE FUNCTION public.lab_refuses();`);
  try {
    await pay(b.charge_id);
    assert.equal(await one(`SELECT status FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]), 'paid');
    assert.deepEqual([await status(), (await deal())!.held_up], ['waiting', 'booking']);
    assert.equal(await num(`SELECT count(*) FROM public.work_credits_to_look_at() WHERE vendor_profile_id = $1`, [F.shop]), 1);
  } finally {
    await db.exec(`DROP TRIGGER lab_refuses ON public.event_vendors; DROP FUNCTION public.lab_refuses();`);
  }
  await passDay30();
  await tidy();
  assert.equal(await status(), 'booked', 'a paid fee is never closed by day 30');
});

test('6 · a real booking made while the yes waits takes the same bill over', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  const row = await one(`INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status, total_cost_php) VALUES ($1, $2, 'photographer', 'Sunday Photos', 'contracted', 50000) RETURNING vendor_id`, [F.event, F.shop]);
  const again = (await db.query<{ v: Bill }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [row])).rows[0]!.v;
  assert.equal(again.charge_id, b.charge_id);
  await pay(b.charge_id);
  assert.equal(await rows(), 1);
  assert.equal(await num(`SELECT count(*) FROM public.booking_fee_charges WHERE event_id = $1 AND kind = 'primary'`, [F.event]), 1);
});

test('7 · the yes needs a gift the shop holds, a Papic pack, open bookings and no unpaid older fee', async () => {
  await quote(PRICE, 10);
  await host('add');
  assert.equal(await register([]), 'gift_none');
  assert.equal(await register(['EVENT_PLUS']), 'gift_unknown_pack', 'a plan does nothing after the event');
  assert.equal(await register(Array.from({ length: 6 }, () => PACK)), 'gift_needs_stock');
  await db.query(`UPDATE public.platform_settings SET bookings_open = FALSE WHERE id = 1`);
  assert.equal(await register(), 'bookings_closed');
  await db.query(`UPDATE public.platform_settings SET bookings_open = TRUE WHERE id = 1`);

  const old = await one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Older', 'birthday', '2099-01-01') RETURNING event_id`);
  const row = await one(`INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status, total_cost_php) VALUES ($1, $2, 'photographer', 'Sunday Photos', 'contracted', 20000) RETURNING vendor_id`, [old, F.shop]);
  await db.query(`SELECT public.booking_fee_open_lock_charge($1)`, [row]);
  await quietly(`UPDATE public.booking_fee_charges SET expires_at = NOW() - INTERVAL '3 days' WHERE event_vendor_id = $1 AND status = 'pending' RETURNING charge_id`, [row]);
  assert.equal(await register(), 'fee_overdue');
  assert.equal(await status(), 'asked');
});

test('7 · only the shop presses, and no browser reads the bill side or calls the server’s half', async () => {
  await quote(PRICE, 10);
  await host('add');
  const other = await user('vendor');
  await newShop(other);
  for (const uid of [F.host, other]) assert.equal(await register([PACK], uid), 'gone');
  const id = await credit();
  assert.equal(await as(other, () => one(`SELECT public.work_credit_price($1, 'shop_wrong', NULL, NULL)`, [id])), 'gone');
  assert.equal(await as(other, () => one(`SELECT public.work_credit_price($1, 'host_yes', 100, NULL)`, [id])), 'not_host');
  for (const uid of [F.host, F.owner]) {
    await assert.rejects(as(uid, () => db.query(`SELECT * FROM public.event_work_credit_bookings`)), /permission denied/);
    for (const call of [`public.work_credit_admin_price('${id}', 100)`, `public.work_credit_book('${id}', TRUE)`, `public.work_credit_tidy(NULL)`, `public.booking_fee_open_lock_charge(NULL, 'x', '${id}')`]) {
      await assert.rejects(as(uid, () => db.query(`SELECT ${call}`)), /permission denied/);
    }
  }
  assert.equal((await as(other, () => db.query(`SELECT * FROM public.work_credit_gift_holds($1)`, [F.shop]))).rows.length, 0);
});
