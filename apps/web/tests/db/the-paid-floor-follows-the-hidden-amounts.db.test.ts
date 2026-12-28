/**
 * THE PAID FLOOR FOLLOWS THE HIDDEN AMOUNTS (migration 20271399135817, 25 Dec 2026).
 *
 * `chat_money_hidden` decides who sees an amount in a supplier's chat. The floor a paid quotation sets is one more amount,
 * so it is asked there too — and the money rules, which read the real number themselves, hold for every writer as before.
 * Real `authenticated` sessions on the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};
const FLOOR = 6_000_000;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
/** Ask as this person and put everything back; a refusal is its message. */
async function ask(who: string, sql: string, args: unknown[]): Promise<unknown> {
  await db.exec('SAVEPOINT t');
  try {
    await setAuthUid(db, uid[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    return (await db.query<{ v: unknown }>(sql, args)).rows[0]?.v ?? null;
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t; RESET ROLE');
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
const floor = (who: string) => ask(who, `SELECT public.paid_quote_floor_centavos($1, $2)::text AS v`, [id.event, id.shop]);
const hidden = (who: string) => ask(who, `SELECT public.chat_money_hidden($1, $2) AS v`, [id.event, id.shop]);
const counter = (who: string, centavos: number) =>
  ask(who, `SELECT public.ask_for_a_change($1, 'quote', '', $2, NULL, $3) IS NOT NULL AS v`, [id.thread, id.quote, centavos]);

const newQuote = (status: string, centavos: number) =>
  one<string>(
    `INSERT INTO public.vendor_proposals
       (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule, resolved_at, created_at)
     VALUES ($1, $2, 'Full-day coverage', $3, $4, NOW(),
             jsonb_build_array(jsonb_build_object('label','Coverage','detail',NULL,'amount_centavos',$4::bigint)), '{}'::jsonb,
             (NOW() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb, CASE WHEN $3 = 'accepted' THEN NOW() ELSE NULL END, clock_timestamp())
     RETURNING proposal_id AS v`,
    [id.event, id.shop, status, centavos],
  );

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'helper', 'budgetHelper', 'supplier', 'admin'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@paid-floor.test`]))!;
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [uid.admin]);
  id.shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Floor', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator')`, [id.event, uid.host, uid.helper, uid.budgetHelper]);
  for (const [who, areas] of [['helper', { vendors: 'edit' }], ['budgetHelper', { vendors: 'edit', budget: 'view' }]] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), $3::jsonb)`,
      [id.event, uid[who], JSON.stringify({ areas })],
    );
  id.thread = (await one<string>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [id.event, id.shop, uid.host],
  ))!;
  id.booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'photographer', 'The Shop', 'considering', $2) RETURNING vendor_id AS v`,
    [id.event, id.shop],
  ))!;
  await newQuote('accepted', FLOOR);
  await db.query(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method, vendor_confirmed_at) VALUES ($1, $2, 30000, 'GCash', now())`,
    [id.event, id.booking],
  );
  id.quote = (await newQuote('sent', FLOOR + 500_000))!;
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});

test('whoever chat_money_hidden withholds amounts from reads no floor; everyone else reads the real one', async () => {
  for (const who of ['host', 'budgetHelper', 'supplier', 'admin']) {
    assert.equal(await hidden(who), false, who);
    assert.equal(await floor(who), String(FLOOR), who);
  }
  assert.equal(await hidden('helper'), true);
  assert.equal(await floor('helper'), null);
});

test('withheld is told apart from no floor by the one question beside it', async () => {
  await db.exec('SAVEPOINT unpaid');
  await db.query(`UPDATE public.event_vendor_payments SET vendor_confirmed_at = NULL WHERE vendor_id = $1`, [id.booking]);
  assert.deepEqual([await floor('host'), await hidden('host')], [null, false], 'no floor yet');
  assert.deepEqual([await floor('helper'), await hidden('helper')], [null, true], 'withheld');
  await db.exec('ROLLBACK TO SAVEPOINT unpaid');
});

test('a price or a plan is not taken from somebody the amounts are withheld from; the answer names no figure', async () => {
  for (const centavos of [1, FLOOR - 1, FLOOR, FLOOR + 1])
    assert.equal(await counter('helper', centavos), 'refused: ask_for_a_change: AMOUNTS_ARE_THE_HOSTS', 'the same answer either side of the floor');
  const plan = `SELECT public.ask_for_a_change($1, 'plan', '', $2, NULL, NULL, NULL, '{"installments":[]}'::jsonb) IS NOT NULL AS v`;
  assert.equal(await ask('helper', plan, [id.thread, id.quote]), 'refused: ask_for_a_change: AMOUNTS_ARE_THE_HOSTS');
  // Words are still theirs to send.
  assert.equal(await ask('helper', `SELECT public.ask_for_a_change($1, 'quote', 'Can they start earlier?', $2) IS NOT NULL AS v`, [id.thread, id.quote]), true);
});

test('a price or a plan is answered by the hosts; words are answered as before', async () => {
  // An ask in the chat, as the database owner writes it; answered inside `ask()`, which puts everything back.
  const open = (by: 'supplier' | 'host', priced: 'price' | 'plan' | null) =>
    one<string>(
      `INSERT INTO public.booking_change_asks (event_id, thread_id, vendor_profile_id, subject, note, proposal_id, asked_by, raised_by, amount_centavos, proposed_plan)
       VALUES ($1, $2, $3, $4, 'x', $5, $6, $7, $8, $9::jsonb) RETURNING ask_id AS v`,
      [
        id.event, id.thread, id.shop, priced === 'plan' ? 'plan' : 'quote', id.quote, by === 'host' ? uid.host : uid.supplier, by,
        priced === 'price' ? FLOOR + 100_000 : null,
        priced === 'plan' ? JSON.stringify({ installments: [{ label: 'All of it', amount_centavos: FLOOR + 500_000 }] }) : null,
      ],
    );
  const answer = (who: string, askId: string | null, a: string) => ask(who, `SELECT public.answer_change_ask($1, $2) AS v`, [askId, a]);
  await db.exec('SAVEPOINT answers');
  const price = await open('supplier', 'price');
  const plan = await open('supplier', 'plan');
  for (const a of ['accepted', 'declined']) {
    for (const askId of [price, plan]) assert.equal(await answer('helper', askId, a), 'refused: answer_change_ask: AMOUNTS_ARE_THE_HOSTS', a);
    assert.equal(await answer('host', price, a), a, `host ${a}`);
    // A coordinator who sees the amounts still does not answer for the hosts (drawing approved 2026-11-20).
    assert.equal(await answer('budgetHelper', price, a), 'refused: answer_change_ask: QUOTE_IS_THE_HOSTS', a);
  }
  assert.equal(await answer('host', plan, 'declined'), 'declined');
  assert.match(String(await answer('supplier', price, 'accepted')), /NOT_THE_HOSTS_SIDE/, 'the shop does not answer its own');
  // The shop answers what the hosts ask, priced or not.
  const hostPrice = await open('host', 'price');
  for (const a of ['accepted', 'declined']) assert.equal(await answer('supplier', hostPrice, a), a, `the shop ${a}`);
  assert.equal(await answer('supplier', await open('host', null), 'revised'), 'revised');
  // Words come only from the hosts' side and are the shop's to answer; the helper is told that, not about amounts.
  assert.equal(await answer('helper', await open('host', null), 'declined'), 'refused: answer_change_ask: NOT_THE_SUPPLIER');
  await db.exec('ROLLBACK TO SAVEPOINT answers');
});

test('the floor holds for every writer, on the real number', async () => {
  for (const who of ['host', 'budgetHelper']) {
    assert.match(String(await counter(who, FLOOR - 1)), /BELOW_PAID_FLOOR/, who);
    assert.equal(await counter(who, FLOOR), true, who);
  }
  await db.exec('SAVEPOINT low');
  await assert.rejects(newQuote('sent', FLOOR - 1), /QUOTE_BELOW_PAID_FLOOR/);
  await db.exec('ROLLBACK TO SAVEPOINT low');
  assert.ok(await newQuote('sent', FLOOR));
});

test('the rules read the number themselves, never through the masked reader', async () => {
  const readers = (
    await db.query<{ n: string }>(
      `SELECT proname AS n FROM pg_proc WHERE pronamespace = 'public'::regnamespace
         AND regexp_replace(prosrc, '--[^\\n]*', '', 'g') ~ 'paid_quote_floor_centavos|quote_floor_of' ORDER BY 1`,
    )
  ).rows.map((r) => r.n);
  assert.deepEqual(readers, ['ask_for_a_change', 'change_floor_of', 'paid_quote_floor_centavos', 'take_package_line_out', 'tg_vendor_proposals_money_rules']);
  for (const fn of ['ask_for_a_change', 'change_floor_of', 'take_package_line_out', 'tg_vendor_proposals_money_rules'])
    assert.doesNotMatch((await one<string>(`SELECT prosrc AS v FROM pg_proc WHERE proname = $1 AND pronamespace = 'public'::regnamespace`, [fn]))!, /paid_quote_floor_centavos/, fn);
});

test('the migration can run twice', async () => {
  await db.exec('SAVEPOINT again');
  await db.exec(readFileSync(join(process.cwd(), '../../supabase/migrations/20271399135817_the_paid_floor_follows_the_hidden_amounts.sql'), 'utf8'));
  assert.equal(await floor('helper'), null);
  assert.equal(await floor('host'), String(FLOOR));
  await db.exec('ROLLBACK TO SAVEPOINT again');
});
