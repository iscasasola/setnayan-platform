/** A Shop Manager answers a client's review as the owner does, and writes nothing else on it (migration 20271417500475). */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const who: Record<string, string> = {};
let shop = '';
let other = '';
let event = '';

const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;
const SEATS = { manager: ['admin', 'shop_manager'], accounts: ['agent', 'account_manager'], branch: ['agent', 'branch_manager'], marketing: ['viewer', 'marketing'], helper: ['viewer', 'helper'], crew: ['viewer', 'event_crew'], paused: ['admin', 'shop_manager'] } as const;

before(async () => {
  db = (await createReplayedDb()).db;
  for (const name of ['owner', 'otherOwner', 'client', ...Object.keys(SEATS)])
    who[name] = (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${name.toLowerCase()}-answers@test.local`])).id;
  const newShop = async (owner: string, name: string) =>
    (await one<{ v: string }>(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['florist']::text[]) RETURNING vendor_profile_id AS v`, [owner, name])).v;
  shop = await newShop(who.owner!, 'Sample Flowers');
  other = await newShop(who.otherOwner!, 'Another Flowers');
  for (const [name, [role, duty]] of Object.entries(SEATS))
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1, $2, $3, $4, $5)`, [shop, who[name], role, duty, name === 'paused' ? '2026-12-01T00:00:00Z' : null]);
  event = (await one<{ e: string }>(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('A party', 'birthday', '2020-01-15') RETURNING event_id AS e`)).e;
});
after(async () => {
  await db?.close();
});

const review = async (at: string, author: string) =>
  (await one<{ review_id: string }>(
    `INSERT INTO public.vendor_reviews (vendor_profile_id, event_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body)
     VALUES ($1, $2, $3, 4, 4, 4, 4, 4, 'Lovely.') RETURNING review_id`, [at, event, author])).review_id;

/** One statement as a signed-in person, undone after: how many rows it changed, or the refusal. */
async function press(name: string, sql: string, args: unknown[]): Promise<number | string> {
  await db.exec('BEGIN');
  try {
    await setAuthUid(db, who[name]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    return (await db.query(sql, args)).affectedRows ?? 0;
  } catch (e) {
    return (e as Error).message;
  } finally {
    await db.exec('ROLLBACK');
    await setAuthUid(db, null);
  }
}
const REPLY = `UPDATE public.vendor_reviews SET vendor_reply = 'Thank you.' WHERE review_id = $1`;

test('the owner and a Shop Manager answer; nobody else of the shop does', async () => {
  const r = await review(shop, who.client!);
  assert.equal(await press('owner', REPLY, [r]), 1);
  assert.equal(await press('manager', REPLY, [r]), 1);
  for (const name of ['accounts', 'branch', 'marketing', 'helper', 'crew', 'paused', 'otherOwner']) assert.equal(await press(name, REPLY, [r]), 0, name);
  // A Shop Manager writes the reply and nothing else.
  for (const change of [`rating_overall = 5`, `body = 'x'`, `reviewer_display = 'anonymous'`, `voided_by_fraud = true`, `couple_user_id = NULL`])
    assert.match(String(await press('manager', `UPDATE public.vendor_reviews SET ${change} WHERE review_id = $1`, [r])), /supplier writes only its reply|violates/, change);
  // A posted reply stands.
  await db.query(REPLY, [r]);
  assert.match(String(await press('manager', `UPDATE public.vendor_reviews SET vendor_reply = 'Changed.' WHERE review_id = $1`, [r])), /locked once set/);
});

test('never another shop’s review', async () => {
  const r = await review(other, who.client!);
  assert.equal(await press('manager', REPLY, [r]), 0);
});

test('never a review that Shop Manager wrote', async () => {
  await db.exec(`ALTER TABLE public.vendor_reviews DISABLE TRIGGER vendor_reviews_block_related_account`);
  const own = (await one<{ review_id: string }>(
    `INSERT INTO public.vendor_reviews (vendor_profile_id, event_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body)
     VALUES ($1, (SELECT event_id FROM public.events WHERE event_id <> $2 LIMIT 1), $3, 5, 5, 5, 5, 5, 'Mine.') RETURNING review_id`, [shop, event, who.manager])).review_id;
  const said = await press('manager', REPLY, [own]);
  assert.notEqual(said, 1);
});
