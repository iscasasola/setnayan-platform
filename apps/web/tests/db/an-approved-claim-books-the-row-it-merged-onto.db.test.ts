/**
 * AN APPROVED CLAIM BOOKS THE ROW IT MERGED ONTO (migration 20271405302741).
 *
 * The hosts saved a shop from search, then typed the same shop in by hand and sent its link. Approve merges the typed
 * record onto the saved row, and that row — the one both sides see — is the one that must be booked. When a booking rule
 * refuses, the approval stands and the answer says `booked: false`.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let host = '';
let n = 0;

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;
const role = (r: string) => db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [r]);
const user = (email: string, type: string) =>
  one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id AS v`, [email, type]);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await role('service_role');
  await setAuthUid(db, null);
  host = await user('merged-host@audit.test', 'customer');
  await db.query(`UPDATE public.platform_settings SET bookings_open = TRUE`);
});
after(async () => {
  await db?.close();
});

type Saved = { status?: string; pending?: boolean } | null;

/** One event, one shop: saved from search (or not), typed in by hand, claimed through the link, approved. */
async function approve(saved: Saved, opts: { typed?: string; bookings?: boolean; category?: string } = {}) {
  const k = ++n;
  const category = opts.category ?? 'photographer';
  const eventId = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Merge ' || $1::text, 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 200, 'day') RETURNING event_id AS v`,
    [k],
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [eventId, host]);
  const uid = await user(`merged-shop-${k}@audit.test`, 'vendor');
  const shop = await one<string>(`SELECT vendor_profile_id AS v FROM public.vendor_profiles WHERE user_id = $1`, [uid]);
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Merge Shop ' || $2::text, services = ARRAY[$3]::text[],
            verification_state = 'verified', last_verified_at = now(), public_visibility = 'verified' WHERE vendor_profile_id = $1`,
    [shop, k, category],
  );
  let survivor: string | null = null;
  if (saved) {
    survivor = await one<string>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, marketplace_vendor_id, status, source, created_at)
       VALUES ($1, $4::public.vendor_category, 'Merge Shop', $2, $3::public.vendor_status, 'host_marketplace_search', now() - interval '1 day') RETURNING vendor_id AS v`,
      [eventId, shop, saved.status ?? 'considering', category],
    );
    if (saved.pending) {
      await db.query(`UPDATE public.event_vendors SET lock_request_state = 'pending', lock_requested_at = now() WHERE vendor_id = $1`, [survivor]);
    }
  }
  const card = await one<string>(
    `INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number) VALUES ($1, 'Typed', 'Tita Lorna', '09170000000') RETURNING manual_vendor_id AS v`,
    [eventId],
  );
  const record = await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source)
     VALUES ($1, $4::public.vendor_category, 'Typed', $2, $3::public.vendor_status, 'host_manual') RETURNING vendor_id AS v`,
    [eventId, card, opts.typed ?? 'considering', category],
  );
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, business_name, service_category, claim_token, status, source, expires_at, claimed_at, claimed_by_user_id, claimed_vendor_profile_id)
     VALUES ($1, $2, 'Typed', $3, $4, 'claimed', 'auto_share_link', now() + interval '90 days', now(), $5, $6)`,
    [record, host, category, `merge-${k}-token`, uid, shop],
  );
  const ask = await one<string>(`SELECT public.claim_ask_for_access($1, $2, $3) AS v`, [record, shop, uid]);
  if (opts.bookings === false) await db.query(`UPDATE public.platform_settings SET bookings_open = FALSE`);
  const answer = await one<Record<string, unknown>>(`SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS v`, [ask, host]);
  await db.query(`UPDATE public.platform_settings SET bookings_open = TRUE`);
  const live = (
    await db.query<{ id: string; status: string; source: string }>(
      `SELECT vendor_id AS id, status::text, source::text FROM public.event_vendors WHERE event_id = $1 AND archived_at IS NULL`,
      [eventId],
    )
  ).rows;
  return { answer, live, survivor, eventId, shop };
}

test('saved from search, then typed in: Approve books the saved row, which keeps where it came from', async () => {
  const r = await approve({});
  assert.equal(r.answer.merged, true);
  assert.equal(r.answer.booked, true);
  assert.deepEqual(r.live, [{ id: r.survivor, status: 'contracted', source: 'host_marketplace_search' }]);
});

test('typed in alone: booked as before', async () => {
  const r = await approve(null);
  assert.equal(r.answer.booked, true);
  assert.equal(r.live.length, 1);
  assert.equal(r.live[0]!.status, 'contracted');
});

test('a typed record already marked paid books the saved row at least as far', async () => {
  const r = await approve({}, { typed: 'deposit_paid' });
  assert.equal(r.answer.booked, true);
  assert.ok(['deposit_paid', 'contracted'].includes(r.live[0]!.status), r.live[0]!.status);
});

test('a saved row that is already further on is left as it is', async () => {
  const r = await approve({ status: 'deposit_paid' });
  assert.equal(r.answer.booked, true);
  assert.equal(r.live[0]!.status, 'deposit_paid');
});

test('a booking rule refuses: they are let in, the row is not booked, and the answer says so', async () => {
  const r = await approve({}, { bookings: false });
  assert.equal(r.answer.booked, false);
  assert.equal(r.live[0]!.status, 'considering');
});

test('a request that waits for the supplier’s yes is not answered for them', async () => {
  const r = await approve({ pending: true });
  assert.equal(r.answer.booked, false);
  assert.equal(r.live[0]!.status, 'considering');
});
