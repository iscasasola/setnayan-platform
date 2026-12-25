/**
 * A QUOTE IS ACCEPTED OR DECLINED BY THE HOSTS. A COUNTER MAY BE SENT BY SOMEBODY THEY LET CHANGE SUPPLIERS AND SEE
 * THE AMOUNTS (approved drawing 2026-11-20: the coordinator does not Accept for the hosts, and sends a counter for them).
 *
 * Every person on one event asks for every way of settling a price on the hosts' side: Accept / Decline a quote
 * (`respond_vendor_proposal`), answer the shop's counter (`answer_change_ask`), send a counter (`ask_for_a_change`).
 *
 * Run (from apps/web): npx tsx --test tests/db/the-hosts-answer-a-quote.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const uid: Record<string, string> = {};
const id: Record<string, string> = {};

/** Every seat, the areas the hosts set, and whether they may send a counter for the hosts. None of them answers. */
const SEATS: Record<string, { kind: string; areas: Record<string, string | null>; may: boolean }> = {
  coordinator: { kind: 'wedding_planner_external', areas: { vendors: 'edit', budget: 'view' }, may: true },
  noAmounts: { kind: 'wedding_planner_external', areas: { vendors: 'edit', budget: null }, may: false },
  noSuppliers: { kind: 'wedding_planner_external', areas: { vendors: null, budget: 'view' }, may: false },
  looksOnly: { kind: 'viewer', areas: { vendors: 'view', budget: 'view' }, may: false },
  helperEdits: { kind: 'viewer', areas: { vendors: 'edit', budget: 'view' }, may: true },
  helperNoAmounts: { kind: 'viewer', areas: { vendors: 'edit', budget: null }, may: false },
};

const one = async <T>(sql: string, p: unknown[] = []) => ((await db.query<{ v: T }>(sql, p)).rows[0]?.v ?? null) as T;

/** Run as `who` and put everything back; the answer, or the refusal. */
async function as(who: string, sql: string, p: unknown[]): Promise<unknown> {
  await db.exec('SAVEPOINT press');
  await setAuthUid(db, uid[who] ?? null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [uid[who] ? 'authenticated' : 'anon']);
  await db.exec(`SET LOCAL ROLE ${uid[who] ? 'authenticated' : 'anon'}`);
  try {
    return (await db.query<{ v: unknown }>(sql, p)).rows[0]?.v;
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT press');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}

const respond = (who: string, answer: string) =>
  as(who, `SELECT count(*) = 1 AS v FROM public.respond_vendor_proposal($1, $2, 'photographer')`, [id.quote, answer]);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const n of ['host', 'supplier', 'guest', 'stranger', ...Object.keys(SEATS)])
    uid[n] = await one<string>(
      `INSERT INTO auth.users (email) VALUES ($1) RETURNING id AS v`,
      [`answer-${n}@example.test`],
    );
  id.shop = await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  );
  id.event = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Answers', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'guest')`, [id.event, uid.host, uid.guest]);
  for (const [n, seat] of Object.entries(SEATS)) {
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [id.event, uid[n], seat.kind, JSON.stringify({ areas: seat.areas })],
    );
  }
  id.thread = await one<string>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [id.event, id.shop, uid.host],
  );
  id.quote = await one<string>(
    `INSERT INTO public.vendor_proposals
       (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
     VALUES ($1, $2, 'Quote', 'sent', 5000000, now(), '[{"label":"Photos","detail":null,"amount_centavos":5000000}]'::jsonb, '{}'::jsonb,
             (NOW() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb) RETURNING proposal_id AS v`,
    [id.event, id.shop],
  );
  id.ask = await one<string>(
    `INSERT INTO public.booking_change_asks (event_id, thread_id, vendor_profile_id, subject, note, proposal_id, asked_by, raised_by, amount_centavos)
     VALUES ($1, $2, $3, 'quote', 'x', $4, $5, 'supplier', 4900000) RETURNING ask_id AS v`,
    [id.event, id.thread, id.shop, id.quote, uid.supplier],
  );
});
after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('the hosts accept and decline a quote', async () => {
  for (const a of ['accepted', 'declined']) assert.equal(await respond('host', a), true, a);
});

test('no coordinator and no helper answers a quote, whatever their areas', async () => {
  for (const who of Object.keys(SEATS))
    for (const a of ['accepted', 'declined']) assert.match(String(await respond(who, a)), /quote_is_the_hosts_to_answer/, `${who} ${a}`);
});

test('a counter from the shop is answered by the hosts; one is sent by whoever sees the amounts and may change Suppliers', async () => {
  for (const [who, may] of [['host', true] as const, ...Object.entries(SEATS).map(([w, s]) => [w, s.may] as const)]) {
    const answer = await as(who, `SELECT public.answer_change_ask($1, 'declined') AS v`, [id.ask]);
    const counter = await as(who, `SELECT public.ask_for_a_change($1, 'quote', '', $2, NULL, 4800000) IS NOT NULL AS v`, [id.thread, id.quote]);
    if (who === 'host') assert.equal(answer, 'declined');
    else assert.match(String(answer), /QUOTE_IS_THE_HOSTS|AMOUNTS_ARE_THE_HOSTS/, `${who}: ${answer}`);
    if (may) assert.equal(counter, true, who);
    else assert.match(String(counter), /PRICE_IS_THE_HOSTS|AMOUNTS_ARE_THE_HOSTS/, `${who}: ${counter}`);
  }
});

test('the shop, a guest and a stranger cannot answer for the hosts; the shop still sends its own counter', async () => {
  for (const who of ['supplier', 'guest', 'stranger']) assert.match(String(await respond(who, 'accepted')), /not_your_event/, who);
  assert.equal(
    await as('supplier', `SELECT public.ask_for_a_change($1, 'quote', '', $2, NULL, 4800000) IS NOT NULL AS v`, [id.thread, id.quote]),
    true,
  );
});

test('a coordinator does not bargain for the hosts over the quote of their own shop', async () => {
  await db.exec('SAVEPOINT own');
  await db.query(`UPDATE public.vendor_profiles SET user_id = $2 WHERE vendor_profile_id = $1`, [id.shop, uid.coordinator]);
  assert.equal(await as('coordinator', `SELECT public.may_propose_price($1, $2) AS v`, [id.event, id.shop]), false);
  await db.exec('ROLLBACK TO SAVEPOINT own');
  assert.equal(await as('coordinator', `SELECT public.may_propose_price($1, $2) AS v`, [id.event, id.shop]), true);
});

test('a seat that was taken back answers nothing', async () => {
  await db.exec('SAVEPOINT gone');
  await db.query(`UPDATE public.event_moderators SET removed_at = now() WHERE event_id = $1 AND user_id = $2`, [id.event, uid.coordinator]);
  assert.match(String(await respond('coordinator', 'accepted')), /not_your_event/);
  await db.exec('ROLLBACK TO SAVEPOINT gone');
});

test('somebody signed out may not ask either question', async () => {
  assert.match(String(await as('nobody', `SELECT public.may_answer_quotes($1) AS v`, [id.event])), /permission denied/);
  assert.match(String(await as('nobody', `SELECT public.may_propose_price($1, $2) AS v`, [id.event, id.shop])), /permission denied/);
});

test('the migration can run twice', async () => {
  const dir = join(process.cwd(), '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_the_hosts_answer_a_quote.sql'));
  assert.ok(file);
  await db.exec(readFileSync(join(dir, file), 'utf8'));
  assert.equal(await respond('host', 'accepted'), true);
});
