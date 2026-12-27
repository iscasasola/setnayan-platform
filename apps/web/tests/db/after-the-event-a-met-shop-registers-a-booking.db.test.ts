/**
 * AFTER THE EVENT, A SHOP THE COUPLE MET ON SETNAYAN REGISTERS A BOOKING (migration 20271408058269).
 *
 *  1 · ₱50,000, four ways: met or not, the shop's own client or not;
 *  2 · proof: what counts, what does not, before the end of the last day only; kept, never taken back;
 *  3 · the price: the last quote sent before the end, a later one never; no quote = the shop enters, the hosts say yes;
 *  4 · two presses, one bill; removing and adding again changes nothing; a no and day 30 leave no debt;
 *  5 · before the payment nothing that reads bookings has anything to read;
 *  6 · paid: a normal booking, the gift lands on an event that is over, a review and a cancellation work as usual;
 *  7 · who may press, and what no browser reads;
 *  8 · that booking owes nothing: the credit it carries, who writes it, when it goes.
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

test('6 · Setnayan confirms the booking is off: the paid fee is carried over once, and the shop is not listed again without a fee', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  await pay(b.charge_id);
  const carry = () => num(`SELECT public.booking_fee_carry_available($1)`, [F.shop]);
  const off = async () => (await db.query<{ v: { result: string; carried_centavos?: number } }>(`SELECT public.booking_fee_confirm_booking_off($1) AS v`, [b.charge_id])).rows[0]!.v;
  const id = await one(`SELECT vendor_id FROM public.event_vendors WHERE event_id = $1`, [F.event]);
  // The couple never recorded a payment, so nothing but Setnayan's word moves the fee.
  assert.equal(await one(`SELECT public.booking_fee_couple_has_paid(ev)::text FROM public.event_vendors ev WHERE vendor_id = $1`, [id]), 'false');
  assert.equal(await one(`SELECT (work_credit_id IS NOT NULL)::text FROM public.booking_fee_charges WHERE charge_id = $1`, [b.charge_id]), 'true');
  await db.query(`UPDATE public.event_vendors SET archived_at = NOW() WHERE vendor_id = $1`, [id]);
  assert.equal(await carry(), 0, 'nothing moves by itself once the day has come');
  assert.deepEqual(await off(), { result: 'carried', carried_centavos: FEE, waiting_centavos: FEE, bills: [] });
  assert.equal((await off()).result, 'already_carried');
  assert.equal(await carry(), FEE);

  // The same row cannot name the shop again: not by adding, answering, registering, the clean-up or a deleted booking.
  const nothingAgain = async () => {
    assert.equal(await host('add'), 'already');
    assert.equal(await host('remove'), 'gone');
    assert.equal(await answer('accept'), 'already');
    assert.notEqual(await register(), 'registered');
    await tidy();
    assert.equal(await status(), 'booked');
    assert.equal(await num(`SELECT count(*) FROM public.event_vendors WHERE event_id = $1 AND archived_at IS NULL`, [F.event]), 0);
    assert.equal(await num(`SELECT count(*) FROM public.event_work_credits WHERE event_id = $1 AND status = 'accepted'`, [F.event]), 0);
  };
  await nothingAgain();
  await db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [id]);
  await nothingAgain();
  assert.equal(await carry(), FEE, 'carried once');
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

/** Registered and paid for: the booking row, and the credit it carries. */
async function registered() {
  await quote(PRICE, 10);
  await host('add');
  await register();
  await pay((await bill()).charge_id);
  return one(`SELECT vendor_id FROM public.event_vendors WHERE event_id = $1`, [F.event]);
}
const marked = (id: string) => one(`SELECT work_credit_id FROM public.event_vendors WHERE vendor_id = $1`, [id]);

test('8 · a registered booking carries its credit and is done on both sides, and the couple is not marked as having paid', async () => {
  const noticesBefore = await num(`SELECT count(*) FROM public.notifications`);
  const id = await registered();
  assert.equal(await marked(id), await credit());
  const row = (await db.query<Record<string, unknown>>(
    `SELECT status::text, completion_status::text, service_marked_complete_at IS NOT NULL AS marked, customer_confirmed_received_at IS NOT NULL AS received,
            deposit_paid_php, deposit_recorded_at, deposit_acknowledged_at FROM public.event_vendors WHERE vendor_id = $1`, [id])).rows[0];
  assert.deepEqual(row, { status: 'contracted', completion_status: 'confirmed', marked: true, received: true, deposit_paid_php: null, deposit_recorded_at: null, deposit_acknowledged_at: null });
  assert.equal(await num(`SELECT count(*) FROM public.event_vendor_payments WHERE event_id = $1`, [F.event]), 0);
  assert.equal(await num(`SELECT count(*) FROM public.notifications WHERE type::text LIKE 'completion%'`), 0, 'nobody is asked to confirm anything');
  assert.ok((await num(`SELECT count(*) FROM public.notifications`)) >= noticesBefore);
  assert.equal(await as(F.host, () => one(`SELECT public.host_review_booking_is_complete($1, $2)::text`, [F.event, F.shop])), 'true', 'the hosts can review at once');
  // A complaint about them opens as on any booking, and it freezes the review.
  await as(F.host, () => db.query(`INSERT INTO public.force_majeure_flags (event_id, event_vendor_id, couple_user_id, flag_type, description) VALUES ($1, $2, $3, 'other', 'They left two hours before the program ended.')`, [F.event, id, F.host]));
  assert.equal(await num(`SELECT count(*) FROM public.force_majeure_flags WHERE event_vendor_id = $1`, [id]), 1);
  // As on any booking already confirmed done: the complaint is on file, the mark and the open review stay.
  assert.equal(await one(`SELECT completion_status::text FROM public.event_vendors WHERE vendor_id = $1`, [id]), 'confirmed');
  assert.equal(await as(F.host, () => one(`SELECT public.host_review_booking_is_complete($1, $2)::text`, [F.event, F.shop])), 'true');
  assert.equal(await num(`SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'host_review_booking_is_complete' AND prosrc ~ 'work_credit'`), 0, 'the review gate knows no special case');
  await db.query(`UPDATE public.event_vendors SET completion_status = 'disputed', completion_disputed_at = NOW() WHERE vendor_id = $1`, [id]);
  assert.equal(await as(F.host, () => one(`SELECT public.host_review_booking_is_complete($1, $2)::text`, [F.event, F.shop])), 'false');
  assert.equal(await marked(id), await credit());
});

test('8 · no browser writes the credit on a booking, on insert or on update, and no row carries another booking\'s credit', async () => {
  const id = await registered();
  const cid = await credit();
  const refused = /written only when a booking is registered after the event|permission denied/;
  await assert.rejects(as(F.host, () => db.query(`UPDATE public.event_vendors SET work_credit_id = NULL WHERE vendor_id = $1`, [id])), refused);
  const mine = await as(F.host, () => one(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status) VALUES ($1, 'cake_maker', 'Hand typed', 'considering') RETURNING vendor_id`, [F.event]));
  await assert.rejects(as(F.host, () => db.query(`UPDATE public.event_vendors SET work_credit_id = $2 WHERE vendor_id = $1`, [mine, cid])), refused);
  await assert.rejects(
    as(F.host, () => db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, work_credit_id) VALUES ($1, 'cake_maker', 'Hand typed 2', 'considering', $2)`, [F.event, cid])),
    refused,
  );
  await assert.rejects(db.query(`UPDATE public.event_vendors SET work_credit_id = $2 WHERE vendor_id = $1`, [mine, cid]), /does not belong to this booking/);
  // The one function that may write it. A new one has to be looked at here.
  const writers = (await db.query<{ proname: string }>(
    `SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosrc ~* '(INSERT INTO|UPDATE)\\s+(public\\.)?event_vendors\\M[^;]*\\mwork_credit_id\\M' ORDER BY 1`)).rows.map((r) => r.proname);
  assert.deepEqual(writers, ['booked_qr_is_an_ordinary_booking', 'work_credit_book']);
});

test('8 · the credit on the booking outlives the credit row', async () => {
  const id = await registered();
  const cid = await credit();
  await quietly(`DELETE FROM public.event_work_credits WHERE credit_id = $1`, [cid]);
  assert.equal(await marked(id), cid);
  assert.equal(await num(`SELECT count(*) FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey) WHERE c.contype = 'f' AND c.conrelid = 'public.event_vendors'::regclass AND a.attname = 'work_credit_id'`), 0);
});

test('8 · ended and agreed again, it is an ordinary booking that owes as usual', async () => {
  const id = await registered();
  await as(F.host, () => db.query(`UPDATE public.event_vendors SET updated_at = NOW() WHERE vendor_id = $1`, [id]));
  assert.equal(await marked(id), await credit(), 'any other change leaves it');
  await db.query(`UPDATE public.event_vendors SET archived_at = NOW() WHERE vendor_id = $1`, [id]);
  await db.query(`UPDATE public.event_vendors SET archived_at = NULL WHERE vendor_id = $1`, [id]);
  assert.equal(await marked(id), await credit(), 'taken off the list and put back is the same booking');
  await as(F.host, () => db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [id]));
  await db.query(`UPDATE public.event_vendors SET status = 'contracted', lock_agreed_at = NOW() WHERE vendor_id = $1`, [id]);
  assert.equal(await marked(id), null);
  assert.equal(await one(`SELECT completion_status::text FROM public.event_vendors WHERE vendor_id = $1`, [id]), 'awaiting_vendor', 'the new one is not done yet');
});

test('8 · agreed again without being ended first, it is ordinary too', async () => {
  const id = await registered();
  await db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() + interval '1 minute' WHERE vendor_id = $1`, [id]);
  assert.equal(await marked(id), null);
});

test('8 · a Booked QR on that booking brings its own plan, so it is ordinary from there', async () => {
  const id = await registered();
  const token = await one(
    `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, total_php, schedule_json)
     VALUES ($1, $2, 'photographer', 60000, '[]'::jsonb) RETURNING token`, [F.shop, F.owner]);
  const said = await as(F.host, () => one(`SELECT public.vendor_claim_locked_qr($1, $2) ->> 'status'`, [token, F.event]));
  assert.equal(said, 'ok');
  assert.equal(await marked(id), null);
});

test('8 · a real booking that takes the bill over keeps its own plan: it does not carry the credit', async () => {
  await quote(PRICE, 10);
  await host('add');
  await register();
  const b = await bill();
  const id = await one(`INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, linked_vendor_profile_id, category, vendor_name, status, total_cost_php) VALUES ($1, $2, $2, 'photographer', 'Sunday Photos', 'deposit_paid', 50000) RETURNING vendor_id`, [F.event, F.shop]);
  await db.query(`SELECT public.booking_fee_open_lock_charge($1)`, [id]);
  assert.equal(await status(), 'booked', 'the booking took it over');
  await pay(b.charge_id);
  assert.equal(await marked(id), null);
  assert.equal(await one(`SELECT completion_status::text FROM public.event_vendors WHERE vendor_id = $1`, [id]), 'awaiting_vendor');
});

test('8 · a hand-typed record claimed by the same shop folds into that booking, which stays as it is', async () => {
  const id = await registered();
  const rec = await one(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php) VALUES ($1, 'photographer', 'Sunday (typed)', 'contracted', 70000) RETURNING vendor_id`, [F.event]);
  assert.equal(await one(`SELECT public.claim_link_record_to_shop($1, $2)`, [rec, F.shop]), id);
  assert.equal(await marked(id), await credit());
  assert.equal(await marked(rec), null, 'the typed row never gets it');
});

test('8 · the shop\'s payment timeline asks for nothing on it, with a plan or without, and asks as usual on an ordinary booking made after its day', async () => {
  const id = await registered();
  const payday = () => as(F.owner, async () => (await db.query<{ label: string; amount: string }>(`SELECT label, amount_php::text AS amount FROM public.vendor_payday_installments() WHERE event_vendor_id = $1 ORDER BY seq`, [id])).rows);
  assert.deepEqual(await payday(), []);
  await quietly(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1, $2, '[{"seq":1,"label":"First payment","amount_php":1000,"due_date":"2026-01-01"}]')`, [F.event, id]);
  assert.deepEqual(await payday(), []);
  // Agreed again as an ordinary booking, on the same day after the event: it owes.
  await db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() + interval '1 minute' WHERE vendor_id = $1`, [id]);
  assert.equal(await marked(id), null);
  assert.deepEqual((await payday()).map((r) => r.label), ['First payment']);
  await quietly(`DELETE FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [id]);
  assert.deepEqual((await payday()).map((r) => r.label), ['Balance']);
});

test('8 · a saved row with an old plan, a declined first payment, an open ask and a logged payment: nothing is asked, and what was logged stays', async () => {
  const v = await one(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'photographer', 'Saved shop', 'considering', $2) RETURNING vendor_id`, [F.event, F.shop]);
  await quietly(`UPDATE public.event_vendors SET deposit_recorded_at = NOW() - interval '60 days', deposit_declined_at = NOW() - interval '59 days', deposit_acknowledged_at = NULL WHERE vendor_id = $1`, [v]);
  await quietly(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1, $2, '[{"seq":1,"label":"First payment","amount_php":1000,"due_date":"2026-01-01"},{"seq":2,"label":"Balance","amount_php":49000,"due_date":"2026-02-01"}]')`, [F.event, v]);
  await quietly(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, due_date) VALUES ($1, $2, 'Old balance', 49000, '2026-02-01')`, [F.event, v]);
  await quietly(`INSERT INTO public.vendor_payment_asks (event_id, event_vendor_id, vendor_profile_id, amount_php) VALUES ($1, $2, $3, 1000)`, [F.event, v, F.shop]);
  await quietly(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1, $2, 5000, CURRENT_DATE - 50, NOW() - interval '49 days')`, [F.event, v]);
  const about = `SELECT count(*) FROM public.notifications WHERE type::text ~ '(payment|deposit|plan|completion)' AND type::text !~ 'booking_fee'`;
  const before = await num(about);
  assert.equal(await registered(), v, 'the saved row becomes the booking');
  assert.equal(await marked(v), await credit());
  assert.equal(await num(about), before, 'nobody is told about a payment, a plan or a completion');
  const asked = await as(F.owner, async () => (await db.query<{ label: string; amount: string; confirmed: boolean }>(`SELECT label, amount_php::float8::text AS amount, confirmed FROM public.vendor_payday_installments() WHERE event_vendor_id = $1`, [v])).rows);
  assert.deepEqual(asked, [{ label: 'Payment', amount: '5000', confirmed: true }], 'only the money that came in');
  assert.equal(await num(`SELECT count(*) FROM public.event_vendor_payments WHERE vendor_id = $1 AND payment_refused_at IS NULL`, [v]), 1);
});

test('8 · a change agreed on it: the fee follows as on an ordinary booking after its day, and its payments stay untracked', async () => {
  /** The hosts raise a change, the shop says yes. */
  const change = async (id: string, php: number) => {
    const co = await one(
      `INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, proposed_by_user_id)
       VALUES ($1, $2, $3, 'couple', 'One more hour', $4, $5) RETURNING change_order_id`, [id, F.event, F.shop, php, F.host]);
    await as(F.owner, () => db.query(`SELECT public.accept_change_order($1)`, [co]));
  };
  const bills = async (id: string) =>
    (await db.query<Record<string, unknown>>(
      `SELECT kind, status, amount_charged_centavos::int AS fee, credit_centavos::int AS credit, expires_at::date - NOW()::date AS due_in
         FROM public.booking_fee_charges WHERE event_vendor_id = $1 AND kind <> 'primary' ORDER BY kind`, [id])).rows;
  const id = await registered();
  await change(id, 20_000);
  const raised = await bills(id);
  assert.deepEqual(raised.map((r) => [r.kind, r.status, r.fee]), [['amendment_delta', 'pending', 1_000 * PHP]], 'a rise opens the difference');
  assert.equal(await marked(id), await credit());
  assert.deepEqual(await as(F.owner, async () => (await db.query(`SELECT label FROM public.vendor_payday_installments() WHERE event_vendor_id = $1`, [id])).rows), [], 'the change is not asked for either');
  await change(id, -30_000);
  const lowered = await bills(id);
  assert.deepEqual(lowered.map((r) => [r.kind, r.status, r.fee, r.credit]), [['amendment_credit', 'paid', 0, 500 * PHP], ['amendment_delta', 'expired', 1_000 * PHP, null]], 'a drop closes it and records the difference');
  assert.equal(await marked(id), await credit());

  // The very same two changes on an ordinary booking whose day has passed.
  const [h, o] = [await user('customer'), await user('vendor')];
  const ev = await one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Lab day two', 'birthday', '2099-12-18') RETURNING event_id`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [ev, h]);
  F = { host: h, owner: o, shop: await newShop(o), event: ev };
  await ended(3);
  await chat('explore');
  const plain = await one(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id) VALUES ($1, 'photographer', 'Lab shop', 'contracted', 50000, $2) RETURNING vendor_id`, [ev, F.shop]);
  const b = (await db.query<{ v: Bill }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [plain])).rows[0]!.v;
  await pay(b.charge_id);
  assert.equal(await marked(plain), null);
  await change(plain, 20_000);
  assert.deepEqual(await bills(plain), raised);
  await change(plain, -30_000);
  assert.deepEqual((await bills(plain)).map((r) => ({ ...r, due_in: null })), lowered.map((r) => ({ ...r, due_in: null })));
});
