/**
 * A shop's yes is given to the price its page showed. `vendor_agree_to_price` compares it with the row it locks: another
 * price takes the whole yes back, and the ask still waits. `vendor_agree_to_lock` alone decides who may answer.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/the-yes-is-to-the-price-shown.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};
type Answer = { status: string; price_now?: number; event_id?: string };

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
/** The yes, from this person's own session; a refusal by exception is its message. */
async function yes(who: string, ...seen: [] | [number | null]): Promise<Answer> {
  await db.exec('SAVEPOINT s');
  try {
    await setAuthUid(db, uid[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    const r = await db.query<{ v: Answer }>(
      seen.length ? `SELECT public.vendor_agree_to_price($1, $2::numeric) AS v` : `SELECT public.vendor_agree_to_price($1) AS v`,
      [id.booking, ...seen],
    );
    await db.exec('RESET ROLE; RELEASE SAVEPOINT s');
    return r.rows[0]!.v;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT s; RESET ROLE');
    return { status: `refused: ${(e as Error).message}` };
  } finally {
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
const scene = (name: string, run: () => Promise<void>) =>
  test(name, async () => {
    await db.exec('SAVEPOINT scene');
    try {
      await run();
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT scene');
    }
  });
/** Everything of the booking a yes could have written, in one text: the row, its fees, its history, its chat lines. */
const state = () =>
  one<string>(
    `SELECT jsonb_build_object(
       'row', to_jsonb(ev),
       'charges', (SELECT count(*) FROM public.booking_fee_charges),
       'lines', (SELECT count(*) FROM public.chat_messages),
       'history', (SELECT count(*) FROM public.booking_changes))::text AS v
       FROM public.event_vendors ev WHERE ev.vendor_id = $1`,
    [id.booking],
  );
const status = () => one<string>(`SELECT status::text || '/' || lock_request_state AS v FROM public.event_vendors WHERE vendor_id = $1`, [id.booking]);
const reprice = (to: string) => db.query(`UPDATE public.event_vendors SET total_cost_php = ${to} WHERE vendor_id = $1`, [id.booking]);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'supplier', 'rival'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@price-shown.test`]))!;
  for (const who of ['supplier', 'rival'])
    id[who] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], `Shop ${who}`],
    ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Price', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 90, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id.event, uid.host]);
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted')`, [id.event, id.supplier, uid.host]);
  id.booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php, lock_request_state, lock_requested_at)
     VALUES ($1, 'photographer', 'Shop supplier', 'considering', $2, 36000, 'pending', now()) RETURNING vendor_id AS v`,
    [id.event, id.supplier],
  ))!;
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});

scene('the price that was shown is the price on the row: booked', async () => {
  assert.equal((await yes('supplier', 36000)).status, 'ok');
  assert.equal(await status(), 'contracted/agreed');
});

for (const to of ['36000.01', '20000', '0', 'NULL'])
  scene(`the price became ${to} since the page was opened: nothing is written, and the ask still waits`, async () => {
    await reprice(to);
    const was = await state();
    const said = await yes('supplier', 36000);
    assert.equal(said.status, 'price_changed');
    assert.equal(Number(said.price_now), to === 'NULL' ? 0 : Number(to), 'the price as it is now');
    assert.equal(said.event_id, id.event);
    assert.equal(await state(), was);
    assert.equal(await status(), 'considering/pending');
    assert.equal((await yes('supplier', Number(said.price_now))).status, 'ok', 'answered again on the new price');
  });

scene('no price on either side is no difference, but a first price since then is', async () => {
  await reprice('NULL');
  assert.equal((await yes('supplier', 0)).status, 'ok');
  await db.exec('ROLLBACK TO SAVEPOINT scene');
  assert.equal((await yes('supplier', 0)).status, 'price_changed');
});

scene('a page from before the field posts no price and goes on as it did', async () => {
  await reprice('20000');
  assert.equal((await yes('supplier')).status, 'ok');
  await db.exec('ROLLBACK TO SAVEPOINT scene');
  await reprice('20000');
  assert.equal((await yes('supplier', null)).status, 'ok');
});

scene('who is not asked learns no price, whatever they send', async () => {
  for (const who of ['host', 'rival']) assert.match((await yes(who, 1)).status, /^refused: not_your_booking/);
});

scene('every other answer comes back as it is', async () => {
  assert.equal((await yes('supplier', 36000)).status, 'ok');
  assert.equal((await yes('supplier', 1)).status, 'already');
});

test('nobody signed out may call it', async () => {
  assert.equal(await one<boolean>(`SELECT has_function_privilege('anon', 'public.vendor_agree_to_price(uuid, numeric)', 'EXECUTE') AS v`), false);
  assert.equal(await one<boolean>(`SELECT has_function_privilege('authenticated', 'public.vendor_agree_to_price(uuid, numeric)', 'EXECUTE') AS v`), true);
});
