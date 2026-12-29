/**
 * WHO ANSWERS FOR A SHOP (migration 20271416650390). A counter, a plan, the answer to the hosts' counter, a dropped offer,
 * the yes or no to a booking and the bookings behind the other answers belong to the owner, a manager, and the Account or
 * Branch Manager who was given that client. Every seat, every door; the hosts' side as before. Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let event = '';
let thread = '';
let quote = '';
let booking = '';
let card = '';
let offer = '';

/** Seats that answer for this client, and seats that do not. */
const YES = ['owner', 'manager', 'accountManager', 'handles', 'branchManager'] as const;
const NO = ['otherAccountManager', 'pausedManager', 'pausedAccountManager', 'helper', 'helperWithTheCard', 'marketing', 'eventCrew', 'stranger'] as const;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Do something as this person, then put everything back. */
async function as<T>(who: string, fn: () => Promise<T>, look?: () => Promise<void>): Promise<{ value?: T; error?: string }> {
  await db.exec('SAVEPOINT a');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('RESET ROLE');
    await look?.();
    return { value };
  } catch (e) {
    if ((e as Error).name === 'AssertionError') throw e;
    return { error: (e as Error).message };
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT a');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const counter = (amount = 5_500_000) =>
  one<string>(`SELECT public.ask_for_a_change(p_thread_id => $1, p_subject => 'quote', p_note => '', p_proposal_id => $2, p_amount_centavos => $3::bigint) AS v`, [thread, quote, amount]);
const answer = (id: string, a: string) => one<string>(`SELECT public.answer_change_ask($1, $2, NULL) AS v`, [id, a]);
const PLAN = JSON.stringify({
  installments: [
    { seq: 0, label: 'First payment', kind: 'fixed', amount_centavos: 3_000_000, raw_centavos: 3_000_000, percent_bps: null, due: 'on_lock', offset_days: 0, is_downpayment: true, is_auto_balance: false, credit_applied_centavos: 0 },
    { seq: 1, label: 'Final balance', kind: 'auto', amount_centavos: 3_000_000, raw_centavos: 3_000_000, percent_bps: null, due: 'on_lock', offset_days: 0, is_downpayment: false, is_auto_balance: true, credit_applied_centavos: 0 },
  ],
});
const saved = (raisedBy: string, status = 'open', by = 'host') =>
  one<string>(
    `INSERT INTO public.booking_change_asks (thread_id, event_id, vendor_profile_id, subject, proposal_id, note, asked_by, amount_centavos, raised_by, status, answered_by, answered_at)
     VALUES ($1,$2,$3,'quote',$4,'',$5,5500000,$6,$7,CASE WHEN $7 = 'open' THEN NULL ELSE $5::uuid END,CASE WHEN $7 = 'open' THEN NULL ELSE now() END) RETURNING ask_id AS v`,
    [thread, event, shop, quote, U[by], raisedBy, status],
  );

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...YES, ...NO, 'host'])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@answers.test`]))!;
  shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Sample shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [U.owner],
  ))!;
  const seats: [string, string, string | null, boolean][] = [
    ['manager', 'admin', 'shop_manager', false],
    ['accountManager', 'agent', 'account_manager', false],
    ['handles', 'agent', 'account_manager', false],
    ['branchManager', 'agent', 'branch_manager', false],
    ['otherAccountManager', 'agent', 'account_manager', false],
    ['pausedManager', 'admin', 'shop_manager', true],
    ['pausedAccountManager', 'agent', 'account_manager', true],
    ['helper', 'viewer', 'helper', false],
    ['helperWithTheCard', 'viewer', 'helper', false],
    ['marketing', 'viewer', 'marketing', false],
    ['eventCrew', 'viewer', 'event_crew', false],
  ];
  for (const [who, role, duty, paused] of seats)
    SEAT[who] = (await one<string>(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) RETURNING vendor_team_member_id AS v`,
      [shop, U[who], role, duty, paused],
    ))!;
  card = (await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'photography', false, 50000) RETURNING vendor_service_id AS v`, [shop]))!;
  for (const who of ['accountManager', 'branchManager', 'pausedAccountManager', 'helperWithTheCard'])
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Sample', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 200, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.host]);
  booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'photographer','Sample shop','shortlisted',$2,$3) RETURNING vendor_id AS v`,
    [event, shop, card],
  ))!;
  thread = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3) RETURNING thread_id AS v`, [event, shop, SEAT.handles]))!;
  await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [thread, U.host]);
  await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, event, U.eventCrew, U.owner]);
  quote = (await one<string>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
     VALUES ($1,$2,'Quote','sent',6000000,now(),'[]'::jsonb,'{}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$3::jsonb) RETURNING proposal_id AS v`,
    [event, shop, PLAN],
  ))!;
  offer = (await one<string>(`INSERT INTO public.vendor_offers (vendor_profile_id, name, pct_off) VALUES ($1,'Weekday',10) RETURNING id AS v`, [shop]))!;
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

const REFUSED = /CLIENT_NOT_YOURS|NOT_IN_THIS_CHAT|NOT_THE_SUPPLIER/;

test('one question answers who may change a client', async () => {
  for (const who of YES) assert.equal((await as(who, () => one(`SELECT public.may_change_client($1,$2) AS v`, [shop, event]))).value, true, who);
  for (const who of NO) assert.equal((await as(who, () => one(`SELECT public.may_change_client($1,$2) AS v`, [shop, event]))).value, false, who);
});

test('a counter and a plan from the shop come from whoever has the client, in their own name', async () => {
  const plan = () => one<string>(`SELECT public.ask_for_a_change(p_thread_id => $1, p_subject => 'plan', p_note => '', p_proposal_id => $2, p_proposed_plan => $3::jsonb) AS v`, [thread, quote, PLAN]);
  for (const send of [() => counter(), plan]) {
    for (const who of YES) {
      const r = await as(who, send, async () => {
        const row = (await db.query<{ raised_by: string; asked_by: string }>(`SELECT raised_by, asked_by FROM public.booking_change_asks WHERE thread_id = $1`, [thread])).rows;
        assert.deepEqual(row, [{ raised_by: 'supplier', asked_by: U[who] }], who);
      });
      assert.equal(r.error, undefined, `${who}: ${r.error}`);
    }
    for (const who of NO) assert.match((await as(who, send)).error ?? 'went through', REFUSED, who);
  }
});

test('the hosts’ counter is answered by whoever has the client, and an answered one stays answered', async () => {
  await db.exec('SAVEPOINT t');
  const open = (await saved('host'))!;
  for (const a of ['accepted', 'declined']) {
    for (const who of YES) {
      const r = await as(who, () => answer(open, a), async () => {
        const row = (await db.query(`SELECT status, answered_by FROM public.booking_change_asks WHERE ask_id = $1`, [open])).rows[0];
        assert.deepEqual(row, { status: a, answered_by: U[who] }, who);
      });
      assert.equal(r.error, undefined, `${who} ${a}: ${r.error}`);
    }
    for (const who of NO) assert.match((await as(who, () => answer(open, a))).error ?? 'went through', REFUSED, `${who} ${a}`);
  }
  // Answered before this rule, by a seat that could then: nothing moves.
  const done = (await saved('host', 'accepted', 'helper'))!;
  for (const who of ['owner', 'accountManager'])
    assert.equal((await as(who, () => answer(done, 'declined'), async () => assert.equal(await one(`SELECT status AS v FROM public.booking_change_asks WHERE ask_id = $1`, [done]), 'accepted'))).value, 'already');
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('the hosts counter and answer the shop as before, and the shop never answers itself', async () => {
  await db.exec('SAVEPOINT t');
  assert.equal((await as('host', () => counter())).error, undefined);
  const theirs = (await saved('supplier', 'open', 'owner'))!;
  assert.equal((await as('host', () => answer(theirs, 'accepted'))).value, 'accepted');
  for (const who of [...YES, 'helper']) assert.match((await as(who, () => answer(theirs, 'accepted'))).error ?? '', /NOT_THE_HOSTS_SIDE/, who);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('an offer in the chat is dropped by whoever has the client', async () => {
  const drop = () =>
    db.query(
      `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, vendor_offer_id, offer_good_until) VALUES ($1,$2,$3,'Offer',$4,(NOW() AT TIME ZONE 'Asia/Manila')::date + 3)`,
      [thread, event, shop, offer],
    );
  for (const who of YES) {
    const r = await as(who, drop);
    // The one who only handles the chat writes there through the app's own door; the offer itself is theirs to drop.
    if (who === 'handles') assert.doesNotMatch(r.error ?? '', /OFFER_NOT_YOURS/, who);
    else assert.equal(r.error, undefined, `${who}: ${r.error}`);
  }
  for (const who of NO) assert.match((await as(who, drop)).error ?? 'went through', /OFFER_NOT_YOURS|row-level security|party to this|supplier side|42501/, who);
});

test('the yes and the no to a booking, and the check of its day, are theirs too', async () => {
  for (const call of ['vendor_agree_to_lock($1)', 'vendor_decline_lock($1)', 'vendor_day_check($1)']) {
    const go = () => one(`SELECT public.${call} AS v`, [booking]);
    for (const who of YES) assert.doesNotMatch((await as(who, go)).error ?? '', /not_your_booking/, `${who} ${call}`);
    for (const who of NO) assert.match((await as(who, go)).error ?? 'went through', /not_your_booking/, `${who} ${call}`);
  }
});

test('the halls and the schedules of that day are read by whoever may say yes', async () => {
  for (const f of ['vendor_card_halls_on($1)', `vendor_card_schedules_on($1, '{}'::uuid[])`]) {
    const go = () => one<{ status: string }>(`SELECT public.${f} AS v`, [booking]);
    for (const who of YES) {
      const r = await as(who, go);
      assert.equal(r.error, undefined, `${who} ${f}: ${r.error}`);
      assert.notEqual(r.value?.status, 'not_authorized', `${who} ${f}`);
    }
    for (const who of NO) assert.equal((await as(who, go)).value?.status, 'not_authorized', `${who} ${f}`);
  }
});

test('the bookings behind the other answers are the clients they were given', async () => {
  const mine = () => one<string[]>(`SELECT array_agg(x) AS v FROM public.current_vendor_event_vendor_ids() x`);
  for (const who of YES) assert.deepEqual((await as(who, mine)).value, [booking], who);
  for (const who of NO) assert.equal((await as(who, mine)).value, null, who);
});

test('a client handed on is closed again', async () => {
  await db.exec('SAVEPOINT t');
  await db.query(`UPDATE public.chat_threads SET handled_by_member_id = $1 WHERE thread_id = $2`, [SEAT.otherAccountManager, thread]);
  assert.match((await as('handles', () => counter())).error ?? '', REFUSED);
  assert.equal((await as('otherAccountManager', () => counter())).error, undefined);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('a card’s price is the owner’s and a manager’s; the seat it is given to reads it', async () => {
  const price = () => db.query(`UPDATE public.vendor_services SET starting_price_php = 1 WHERE vendor_service_id = $1 RETURNING 1`, [card]).then((r) => r.rows.length);
  const read = () => one<string>(`SELECT count(*)::text AS v FROM public.vendor_services WHERE vendor_service_id = $1`, [card]);
  for (const who of ['owner', 'manager']) assert.equal((await as(who, price)).value, 1, who);
  for (const who of ['accountManager', 'branchManager', 'helperWithTheCard', 'otherAccountManager', 'helper', 'eventCrew', 'pausedManager', 'stranger'])
    assert.notEqual((await as(who, price)).value, 1, who);
  for (const who of ['owner', 'manager', 'accountManager', 'branchManager', 'helperWithTheCard']) assert.equal((await as(who, read)).value, '1', who);
});

test('the card editor still saves: the owner and a manager everything, Marketing the words, and a manager makes a card', async () => {
  // The editor's own two steps: the saved card through the server's function, then the rest on the person's session.
  const save = (id: string | null, title: string) =>
    one<string>(
      `SELECT public.save_vendor_service($1::uuid, $2::uuid, $3::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, false) AS v`,
      [shop, id, JSON.stringify({ category: 'photography', title, starting_price_php: 61000 })],
    );
  const rest = (id: string) =>
    db.query(`UPDATE public.vendor_services SET availability_style = availability_style, description = 'What it is', starting_price_php = 62000 WHERE vendor_service_id = $1 AND vendor_profile_id = $2 RETURNING 1`, [id, shop]).then((r) => r.rows.length);
  await db.exec('SAVEPOINT c');
  const made = (await save(null, 'Made by the editor'))!;
  assert.equal(await save(card, 'Saved again'), card);
  for (const who of ['owner', 'manager']) {
    for (const id of [made, card]) {
      const r = await as(who, () => rest(id));
      assert.equal(r.error, undefined, `${who}: ${r.error}`);
      assert.equal(r.value, 1, who);
    }
    const r = await as(who, () => db.query(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'photography', false) RETURNING 1`, [shop]).then((x) => x.rows.length));
    assert.equal(r.value, 1, `${who} makes a card: ${r.error}`);
  }
  const words = () => db.query(`UPDATE public.vendor_services SET title = 'New words', description = 'New text', showcase_photo_r2_keys = showcase_photo_r2_keys WHERE vendor_service_id = $1 RETURNING 1`, [card]).then((r) => r.rows.length);
  const w = await as('marketing', words);
  assert.equal(w.error, undefined, w.error);
  assert.equal(w.value, 1);
  assert.match((await as('marketing', () => rest(card))).error ?? 'went through', /VENDOR_SERVICE_MARKETING_CONTENT_ONLY/);
  assert.match((await as('marketing', () => db.query(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'photography', false)`, [shop]))).error ?? 'went through', /row-level security/);
  await db.exec('ROLLBACK TO SAVEPOINT c');
});
