/**
 * 🍩 A CLAIM FILES ITS SCANNER SERVICE FROM THE COUPLE'S RECORD (18 Dec walk, #9046 row B7).
 *
 * A shop that joined from the couple's link got a coverage (the row its scanner, the guests' stub and its Explore
 * listing hang off) only when it answered the claim door's optional "Which one?". Skipped, Shop › Scanner said "Add a
 * service first" and the truck the couple approved could not scan on the day.
 *
 * The claim now files one from the couple's record (`recordServiceLeaf`, lib/open-shop-service-vocab.ts), judged here
 * against the REPLAYED taxonomy through the reader's own pure halves (`coverageTreeFromRows` → `pickerTreeFrom`) and
 * written through the REAL coverage write (`insertCoverage`):
 *   1 · the rule on the live tree: Food Carts → its generic leaf; a tile that is its own leaf → that leaf; a tile with
 *       one leaf → that leaf; a coarse category that is a leaf → that leaf; many leaves and no generic → nothing.
 *   2 · the walk: the couple adds the truck by hand (Food Carts, catering) and shares the link; the truck claims it and
 *       answers no "Which one?"; the claim files `food_cart_generic`; the truck sets Once; the couple approves →
 *       `supplier_scan_services` lists exactly that one service, and a guest's scan is #1.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { makeAdminClient } from './supabase-over-pglite'; // also installs the `server-only` shim
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { pickerTreeFrom, recordServiceLeaf, type PickerParent } from '../../lib/open-shop-service-vocab';
import type { CanonRow, CategoryRow, SchemaRow } from '../../lib/vendor-coverages';

let replay: ReplayResult;
let db: PGlite;
let tree: PickerParent[] = [];

async function setAuthRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole(null);
}
async function asUser(uid: string): Promise<void> {
  await asOwner();
  await setAuthUid(db, uid);
  await setAuthRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
}
async function asServer(): Promise<void> {
  await asOwner();
  await setAuthRole('service_role');
}
async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
  await asOwner();
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
      [email, accountType],
    )
  ).rows[0]!.id;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  // The reader's own three selects, then its own pure halves — the tree the claim door's picker offers.
  const { coverageTreeFromRows } = await import('../../lib/vendor-coverages');
  const cats = await db.query<CategoryRow>(
    `SELECT id, parent_id, tier, label_en, sort_order, status, marketplace_hidden, applicable_event_types FROM public.service_categories ORDER BY sort_order`,
  );
  const canon = await db.query<CanonRow>(
    `SELECT canonical_service, folder_id, tile_id, marketplace_hidden, applicable_event_types FROM public.canonical_service_taxonomy`,
  );
  const schemas = await db.query<SchemaRow>(`SELECT canonical_service, display_name_en FROM public.canonical_service_schemas`);
  tree = pickerTreeFrom(coverageTreeFromRows(cats.rows, canon.rows, schemas.rows));
  assert.ok(tree.length > 0, 'the taxonomy did not replay: the rule would be judged on nothing');
});
after(async () => {
  await db?.close();
});

test('1 · the rule on the replayed tree: one honest leaf, or none', () => {
  // Food Carts has twenty kinds and its generic one.
  assert.equal(recordServiceLeaf(tree, { category: 'catering', tileId: 'food_cart' }), 'food_cart_generic');
  // A tile that is its own leaf.
  assert.equal(recordServiceLeaf(tree, { category: 'photobooth', tileId: 'photo_booth' }), 'photo_booth');
  // A tile with exactly one leaf.
  assert.equal(recordServiceLeaf(tree, { category: 'catering', tileId: 'stations' }), 'live_cooking_station');
  // No tile recorded (older rows): the coarse category, when it is a leaf.
  assert.equal(recordServiceLeaf(tree, { category: 'catering', tileId: null }), 'catering');
  // Many leaves, no generic, a coarse category that is no leaf: nothing is guessed.
  assert.equal(recordServiceLeaf(tree, { category: 'florist', tileId: 'florist' }), null);
  assert.equal(recordServiceLeaf(tree, { category: 'photographer', tileId: 'photo_video' }), null);
  // A first-party SKU is never filed, even by its own key.
  assert.equal(recordServiceLeaf(tree, { category: 'setnayan_papic', tileId: null }), null);
});

test('2 · claim with no "Which one?" → approve → the scanner lists the one service, and a guest is #1', async () => {
  const host = await signUp('host@claim-files.test', 'customer');
  const truck = await signUp('truck@claim-files.test', 'vendor');
  await asOwner();
  const eventId = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
       VALUES ('Sample Wedding', 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id AS e`,
    )
  ).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, host]);
  const guestToken = (
    await db.query<{ t: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1, 'Guest', 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t`,
      [eventId],
    )
  ).rows[0]!.t;

  // The couple adds the truck by hand under Food Carts and shares the link (their own session).
  await asUser(host);
  const card = await db.query<{ id: string }>(
    `INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number)
     VALUES ($1, 'Sample Donut Truck', 'Tita Lorna', '09170000000') RETURNING manual_vendor_id AS id`,
    [eventId],
  );
  const rowId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, category_key, vendor_name, manual_vendor_id, status, source)
       VALUES ($1, 'catering', 'food_cart', 'Sample Donut Truck', $2, 'considering', 'host_manual') RETURNING vendor_id AS id`,
      [eventId, card.rows[0]!.id],
    )
  ).rows[0]!.id;
  const linkToken = `claim-files-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, NULL, 'Sample Donut Truck', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [rowId, host, linkToken],
  );

  // The truck claims it: the claim action's own steps (service role), answering no "Which one?".
  await asServer();
  const shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [truck, linkToken])).rows[0]!.s;
  await asOwner();
  const before = await db.query(`SELECT 1 FROM public.vendor_coverages WHERE vendor_profile_id = $1`, [shop]);
  assert.equal(before.rows.length, 0, 'the shop already had a service: the walk would prove nothing');

  // What the claim files for the couple's record service (`recordServiceLeaf`), through the REAL coverage write.
  const leaf = recordServiceLeaf(tree, { category: 'catering', tileId: 'food_cart' });
  assert.equal(leaf, 'food_cart_generic');
  const { insertCoverage } = await import('../../lib/vendor-coverage-write');
  const filed = await insertCoverage(makeAdminClient(db), shop, { canonicalService: leaf!, eventTypes: ['wedding'], faiths: [] });
  assert.equal(filed.status, 'added', JSON.stringify(filed));

  await asServer();
  await db.query(
    `UPDATE public.vendor_invites SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending'`,
    [linkToken, truck, shop],
  );
  const ask = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [rowId, shop, truck])).rows[0]!.a;
  await asUser(truck);
  await db.query(`SELECT public.unlock_vendor_event_free($1, $2)`, [shop, eventId]);

  // The truck's only setup: Shop › Scanner → Once, on the service the claim filed (its own RLS).
  await asOwner();
  const cov = Number(
    (await db.query<{ id: string }>(`SELECT id FROM public.vendor_coverages WHERE vendor_profile_id = $1`, [shop])).rows[0]!.id,
  );
  await asUser(truck);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [cov]);

  // The couple approves (and records the payment — either order books it).
  await asUser(host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 1000, 'GCash')`, [
    eventId,
    rowId,
  ]);
  await asServer();
  const ans = (await db.query<{ r: { granted: boolean } }>(`SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`, [ask, host]))
    .rows[0]!.r;
  assert.equal(ans.granted, true);

  await asUser(truck);
  const listed = await db.query<{ coverage_id: string; canonical_service: string; mode: string }>(
    `SELECT coverage_id::text, canonical_service, mode FROM public.supplier_scan_services($1)`,
    [eventId],
  );
  assert.deepEqual(
    listed.rows.map((r) => [Number(r.coverage_id), r.canonical_service, r.mode]),
    [[cov, 'food_cart_generic', 'once']],
    'the approved truck has no scanner to open on the day',
  );
  const a = (
    await db.query<{ a: { outcome: string; number: number } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [
      eventId,
      cov,
      guestToken,
    ])
  ).rows[0]!.a;
  await asOwner();
  assert.equal(a.outcome, 'claimed', JSON.stringify(a));
  assert.equal(a.number, 1);
});
