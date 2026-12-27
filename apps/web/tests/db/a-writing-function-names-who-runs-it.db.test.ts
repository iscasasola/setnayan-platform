/**
 * Each function that writes is run by the roles that call it, and still by them: naming who runs it must not take it away
 * from a page that needs it. The list is the migration's own (`…_a_function_that_writes_names_who_runs_it.sql`).
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

/** The app's own server, or another function that runs as its owner. */
const THE_SERVER = [
  'refresh_demand_radar_rollups()',
  'unlock_vendor_event_hold(uuid, uuid, uuid)',
];
/** Somebody signed in; a phone without an account of its own signs in as a visitor first, which is the same role. */
const SIGNED_IN = [
  'acquire_seating_editor_lock(uuid, text)',
  'create_vendor_subscription(text, text)',
  'link_creator_offer_deliverable(uuid, uuid)',
  'offer_creator_reach_hold(uuid, uuid, text, text, integer, timestamp with time zone)',
  'panood_camera_heartbeat(text)',
  'panood_claim_camera(text)',
  'papic_claim_seat(text)',
  'papic_create_vendor_challenge(uuid, text)',
  'papic_review_vendor_challenge(uuid, boolean)',
  'papic_tag_capture(text, uuid, text, text)',
  'recompute_market_funnel_bands()',
  'refresh_seating_editor_lock(uuid)',
  'refund_displaced_inquiry_unlock(uuid, uuid)',
  'reject_vendor_subscription(uuid, text)',
  'release_schedule_pools(uuid, text)',
  'release_seating_editor_lock(uuid)',
  'resolve_schedule_pool(uuid, text)',
  'set_vendor_calendar_day_state(uuid, uuid, date, text, text)',
  'unlock_vendor_event_free(uuid, uuid)',
  'vendor_cancel_admin_motion(uuid)',
  'vendor_claim_locked_qr(text, uuid)',
  'vendor_delete_cocktail_booth(uuid, uuid)',
  'vendor_delete_sign(uuid, uuid)',
  'vendor_move_cocktail_booth(uuid, uuid, numeric, numeric)',
  'vendor_move_sign(uuid, uuid, numeric, numeric, numeric)',
  'vendor_propose_admin_motion(uuid, uuid, text, text)',
  'vendor_set_booth_poster(uuid, text)',
  'vendor_set_booth_studio_content(uuid, jsonb)',
  'vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric)',
  'vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric, text)',
  'vendor_upsert_sign(uuid, uuid, text, numeric, numeric, numeric)',
  'vendor_vote_admin_motion(uuid, boolean)',
];

let db: PGlite;
before(async () => {
  ({ db } = await createReplayedDb());
});
after(async () => {
  await db?.close?.();
});

const runs = async (role: string, fn: string) =>
  (await db.query<{ ok: boolean }>(`SELECT has_function_privilege('${role}', 'public.${fn}', 'EXECUTE') AS ok`)).rows[0]!.ok;

for (const fn of SIGNED_IN) {
  test(`${fn} · signed in and the server, nobody else`, async () => {
    assert.deepEqual({ signedIn: await runs('authenticated', fn), server: await runs('service_role', fn), anyone: await runs('anon', fn) }, { signedIn: true, server: true, anyone: false });
  });
}
for (const fn of THE_SERVER) {
  test(`${fn} · the server only`, async () => {
    assert.deepEqual({ signedIn: await runs('authenticated', fn), server: await runs('service_role', fn), anyone: await runs('anon', fn) }, { signedIn: false, server: true, anyone: false });
  });
}
