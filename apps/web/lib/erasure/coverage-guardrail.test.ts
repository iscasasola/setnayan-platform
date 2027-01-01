/**
 * RA 10173 right-to-ERASURE coverage guardrail.
 *
 * Sibling of `lib/export-coverage-guardrail.test.ts` (subject ACCESS) and built
 * on the same extracted parser (`lib/security/migration-schema.ts`). Export had
 * a guardrail; erasure had none — which is why erasure drifted from the schema
 * in both directions and nobody noticed.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * WHAT THIS CATCHES — and, more importantly, WHAT IT DOES NOT
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CATCHES (each maps to a real defect this PR fixed):
 *
 *   G1 · PHANTOM COLUMN. Every column name erasure writes must exist on that
 *        table in the migration corpus. `events.owner_email` and
 *        `events.owner_display_name` never existed — they are output aliases of
 *        the admin-intelligence VIEW in 20261202001000 — and because PostgREST
 *        rejects the WHOLE statement on one unknown key (PGRST204), the entire
 *        owned-event purge failed in production from the day they were added.
 *        Nobody saw it: the best-effort design (correctly) logged
 *        `erasure_purge_failed` and carried on. This test is the reason that
 *        cannot recur, and it is the single highest-value assertion in the file.
 *
 *   G2 · PHANTOM FILTER. Same, for the columns row-deletes filter on.
 *
 *   G3 · UNDECIDED NEW TABLE. Every table carrying a subject-identifying column
 *        must sit in exactly one of four buckets. A NEW table lands in none and
 *        CI goes red — the silent default ("new table = never erased") is gone.
 *
 *   G4 · PARSER NARROWING. Every classified table must still be SEEN by the
 *        parser, so a future tightening of the regex fails loudly instead of
 *        silently shrinking the guarded set.
 *
 * DOES NOT CATCH — read this before trusting a green run:
 *
 *   1. It cannot tell whether a purge is CORRECT, only whether its column names
 *      are real. `.update({ tin_number: null }).eq('user_id', x)` and the same
 *      statement with the wrong filter both pass here. Scoping is proved by
 *      `tests/db/erasure-completeness.db.test.ts`, which runs the real purge
 *      against the real replayed schema, and nowhere else.
 *   2. It only sees columns written through the constants in
 *      `lib/erasure/coverage.ts`. A key typed inline into a `.update({ … })`
 *      literal in `purge.ts` is INVISIBLE here — the db test is the backstop.
 *   3. ⚠ THE ENFORCED TIER IS NOT A SUPERSET OF WHAT ERASURE MUST COVER.
 *      Six tables this purge reaches carry NO subject column at all and are
 *      therefore invisible to the detector: guest_face_enrollments,
 *      vendor_verification_applications and the four *_oauth_state tables
 *      (couple_waitlist_signups was an eighth until it was DROPPED on 2026-09-18;
 *      vendor_push_tokens left the list on 2026-11-21 when it gained `user_id`). They are keyed by event_id / vendor_profile_id /
 *      guest_id / email. So a future table
 *      shaped like the old `oauth_grants` — personal data hung off an event with
 *      no user FK — will NOT be flagged by G3. That is the residual blind spot,
 *      it is structural, and no amount of regex fixes it.
 *      `PURGED_WITHOUT_SUBJECT_COLUMN` below pins the ones we know about so at
 *      least the count stays visible.
 *
 *      ⚠ The proof that this blind spot is not academic:
 *      `vendor_verification_applications` — the vendor's GOVERNMENT ID, DTI/SEC
 *      certificate and BIR 2303 in a private R2 bucket — had NO erasure code at
 *      all until 2026-07-26, and this guardrail could never have said so. Its
 *      one `*_user_id` column is `admin_user_id`, a STAFF actor the detector
 *      deliberately ignores. It was found by reading, not by CI.
 *
 *      ⚠ Moving the other way, same date: `event_paperwork` and `oauth_grants`
 *      LEFT this list. They gained `subject_user_id` / `granted_by_user_id`
 *      (migration 20271009200000) so the purge could scope per-partner instead
 *      of event-wide, and the side effect is that the detector can now see them.
 *      Attribution columns shrink the blind spot as well as preventing
 *      over-deletion — worth knowing next time a table lands in this list.
 *   4. The parser's own limits (DO blocks, dynamic SQL, non-public schemas,
 *      changes applied straight to prod) are inherited verbatim — see
 *      `lib/security/migration-schema.ts`.
 *   5. `UNDECIDED_BACKLOG` is NOT a clean bill of health. It is 82 tables that
 *      pre-date this guardrail and have had NO erasure decision made about them.
 *      The ratchet (G5) only guarantees the number never goes UP.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readSchema, type TableSchema } from '../security/migration-schema';
import {
  KNOWN_RESIDUAL_SUBJECT_UUIDS,
  AUTHOR_UUID_NULLS,
  SUBJECT_ROW_DELETES,
  ERASURE_COLUMN_WRITES,
  ERASURE_FILTER_COLUMNS,
  ERASURE_ROW_DELETES,
  WIZARD_STATE_ALLOWED_KEYS,
} from './coverage';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // apps/web/lib/erasure
const WIZARD_LIB = path.resolve(HERE, '..', 'wizard.ts');

// Same two detectors as the export guardrail. Kept as literal copies rather than
// exported from there, because the two guardrails are allowed to disagree about
// WHO the subject is (an operator stamp is not subject data for export, but a
// staff member erasing their own account still owns their operator rows) — and a
// shared regex would hide that disagreement instead of surfacing it. If they
// ever need to diverge, the divergence should be visible here.
const SUBJECT_COL = /^([a-z0-9_]*_)?user_id$/;
const STAFF_ACTOR =
  /^(admin_user_id|reviewed_by_user_id|approved_by_user_id|decided_by_user_id|handled_by_user_id|moderated_by_user_id|resolved_by_user_id|actor_user_id)$/;

function isSubjectColumn(col: string, userFks: Set<string>): boolean {
  if (STAFF_ACTOR.test(col)) return false;
  if (SUBJECT_COL.test(col)) return true;
  return userFks.has(col);
}

function inScopeTables(schema: Map<string, TableSchema>): string[] {
  return [...schema.entries()]
    .filter(([, s]) => [...s.cols].some((col) => isSubjectColumn(col, s.userFks)))
    .map(([t]) => t)
    .sort();
}

/** DERIVED from the erasure surface, never hand-written. */
const PURGED: ReadonlySet<string> = new Set([
  ...Object.keys(ERASURE_COLUMN_WRITES),
  ...Object.keys(ERASURE_ROW_DELETES),
]);

/**
 * Tables erasure reaches that the subject-column detector CANNOT SEE — they have
 * no `*_user_id` column and no inline FK to public.users. Pinned so the size of
 * the blind spot in note 3 above stays honest and countable.
 */
const PURGED_WITHOUT_SUBJECT_COLUMN: ReadonlySet<string> = new Set([
  'guest_face_enrollments', // keyed by (event_id, guest_id)
  // Keyed by giver_guest_id — a guest's "I sent it" (E-Gifts wish list,
  // 2026-10-08). No user column at all, so the detector cannot see it; erasure
  // reaches it through the subject's guest ids and removes the screenshot.
  'event_gift_records',
  // Keyed by guest_id — when a guest last opened the Event Hub with their own pass (Who's here, 2026-10-29). No user
  // column, so the detector cannot see it; erasure deletes it through the subject's guest ids.
  'hub_guest_views',
  // Keyed by (vendor_profile_id, event_id) — the shop's crew QR (2026-10-29). Its one person column is `created_by`
  // (the issuing admin, nulled as an actor stamp in AUTHOR_UUID_NULLS), which the `*_user_id` detector cannot see.
  'vendor_crew_codes',
  // Keyed by (vendor_profile_id, email) — a shop's team invite (2026-12-26). The person asked has no user column until
  // they answer; erasure deletes it by their email. `invited_by` / `answered_by` are nulled as actor stamps.
  'vendor_team_invites',
  // Keyed by vendor_profile_id. Its ONLY *_user_id column is `admin_user_id` —
  // the reviewing staff member, which the detector correctly treats as a staff
  // actor and skips. So the table holding vendors' government IDs / DTI / BIR
  // 2303 in the private setnayan-vendor-verification bucket was invisible here
  // for its entire uncovered life. Purged as of 2026-07-26
  // (purgeVendorVerificationDocuments); pinned so the blind spot stays counted.
  'vendor_verification_applications',
  // 'couple_waitlist_signups' (keyed by email only — no FK at all) sat here
  // until 2026-09-18, when the table was DROPPED (migration 20271234094457) and
  // its OWN_ROW_DELETES_BY_EMAIL rule removed with it. G7 measures PURGED minus
  // in-scope, so the pin had to leave in the same change.
  // Event Hub music (2026-10-08). Its one user column is `created_by` →
  // auth.users: the admin who uploaded a track. Neither a `*_user_id` name nor
  // an inline FK to public.users, so the detector cannot see it; the stamp is
  // nulled all the same (AUTHOR_UUID_NULLS).
  'hub_music_tracks',
  // The SHOP wallet (2026-10-23, option A) — keyed by vendor_profile_id; its one
  // user column is `created_by` (no FK), the actor who pressed a spend. Same
  // blind spot as hub_music_tracks; the stamp is nulled (AUTHOR_UUID_NULLS).
  'shop_papic_wallet_entries',
  // Supplier gifts (2026-11-05) — the shop's gift purchases and its gift-stock ledger, keyed by vendor_profile_id;
  // the one user column of each is `created_by` (no FK), the actor who pressed Buy or caused the entry. Same blind
  // spot as the wallet; the stamp is nulled (AUTHOR_UUID_NULLS).
  'shop_gift_purchases',
  'shop_gift_stock_entries',
  // The gift store's order lines (2026-11-17) — one row per item of a cart order, keyed by vendor_profile_id; its one
  // user column is `created_by` (no FK). Same blind spot; the stamp is nulled (AUTHOR_UUID_NULLS).
  'shop_gift_order_lines',
  // Badge rewards (2026-11-05) — what each badge gave a shop, keyed by vendor_profile_id; its one user column is
  // `revoked_by` (no FK), the admin who took back a free booking fee. Same blind spot; the stamp is nulled
  // (AUTHOR_UUID_NULLS).
  'shop_badge_rewards',
  // The booking change log (2026-11-09, migration 20271329937802) — keyed by (event_id, vendor_profile_id); its one
  // person column is `changed_by` (no FK), the actor who moved a value. Same blind spot; the stamp is nulled
  // (AUTHOR_UUID_NULLS).
  'booking_changes',
  // Ending a paid booking (2026-12-30, migration 20271417500482) — keyed by the event and the shop; the person columns are
  // `asked_by`, `refused_by`, `closed_by` and `answered_by`. Same blind spot; the stamps are nulled (AUTHOR_UUID_NULLS).
  'booking_end_asks',
  'booking_refund_question_answers',
  // The ask for a change (2026-11-09, migration 20271332041210) — keyed by thread_id / vendor_profile_id; its two person
  // columns are `asked_by` and `answered_by` (no FK). Same blind spot; both stamps are nulled (AUTHOR_UUID_NULLS).
  'booking_change_asks',
  // They worked our event (2026-12-26) — keyed by event_id / vendor_profile_id; the person columns are `asked_by` and
  // `answered_by`, `price_confirmed_by` and `yes_by`. Same blind spot; the stamps are nulled (AUTHOR_UUID_NULLS).
  'event_work_credits',
  'event_work_credit_bookings',
  'oauth_state',
  'vendor_ig_oauth_state',
  'patiktok_oauth_state',
  'live_studio_channel_oauth_state',
  // ⚠ REMOVED 2026-07-26: `event_paperwork` and `oauth_grants`. Migration
  // 20271009200000 gave them `subject_user_id` / `granted_by_user_id` so the
  // purge could stop deleting event-wide, and that makes them visible to the
  // detector — they are now in the ENFORCED tier, not this one.
]);

/**
 * Tables THIS PR considered and deliberately did NOT purge, one reason each.
 * These are answers, not debt. Anything not reasoned about here belongs in
 * UNDECIDED_BACKLOG instead — a fabricated reason would be worse than an honest
 * "not looked at yet".
 */
const DELIBERATE_EXCLUSIONS: Record<string, string> = {
  // ── added 2026-12-13 with the table (per-event booking-fee waiver, migration 20271386054196) ──
  booking_fee_event_waivers:
    'An admin decision about an EVENT (no booking fee on it), not about a person. The row goes with the event (event_id ON DELETE CASCADE); waived_by_user_id is an actor stamp, nullable + ON DELETE SET NULL, so deleting the admin strips it on its own.',
  // ── added 2026-12-01 with the table (maker card on file, migration 20271374141552) ──
  vendor_payment_cards:
    'A SHOP’s card saved through Maya Vault for maker auto-renew: Maya’s customer id and card token, the last four and the type — never a card number. The row belongs to the vendor_profile (ON DELETE CASCADE with the shop); added_by is an actor stamp, ON DELETE SET NULL, so deleting the person strips it on its own. Remove card (the shop’s own press) asks Maya to forget it.',
  // ── added 2026-11-13 with the tables (admin areas × levels, migration 20271350705084) ──
  admin_scopes:
    'Which admin areas a staff member may act in. user_id is NOT NULL ON DELETE CASCADE, so the rows go with the account on their own; granted_by is an actor stamp, ON DELETE SET NULL. Console configuration, nothing a customer typed.',
  work_escalations:
    'Admin Escalate ▸ notes about a WORK ITEM (a queue row), not about a person. escalated_by / resolved_by are actor stamps, nullable + ON DELETE SET NULL, so deleting the admin strips them on its own.',
  // ── added 2026-11-20 with the tables (Unichat H1, migration 20271354347259) ──
  chat_message_revisions:
    'What a chat message held before its sender edited or unsent it. It has no life of its own: message_id is NOT NULL ON DELETE CASCADE, so when erasure deletes the subject\'s authored chat_messages rows (purge.ts) every revision of them goes in the same statement; changed_by is nullable ON DELETE SET NULL and only ever names the message\'s own sender.',
  chat_message_reminders:
    'A person\'s own "Remind me" timer on a chat message. user_id is NOT NULL ON DELETE CASCADE, so the rows go with the account on their own; the row holds no content (a message id and a time).',
  // ── added 2026-11-13 with the table (migration 20271342335343) ──
  chat_file_removals:
    'A removal mark on a chat file. user_id is NOT NULL ON DELETE CASCADE, so the account holder\'s rows go with their account on their own; the mark holds no content (the file and its message are erased with chat_messages).',
  // ── added 2026-11-08 with the tables themselves (service card checks, migration 20271328838140) ──
  // ADMIN configuration. The only user column on each is an actor stamp — `created_by` / `granted_by`, nullable + ON
  // DELETE SET NULL — so deleting the admin's account strips the stamp on its own. The rows are a word list and which
  // SHOP may use a word: nothing in them is about a person (a shop's allowance goes with the shop, ON DELETE CASCADE).
  card_claim_words:
    'Admin word list. Only user column is created_by, ON DELETE SET NULL — an actor stamp that self-clears on account deletion; the row is a phrase and a note, about nobody.',
  card_claim_word_allowances:
    'Admin allowance (a shop may use a word). Only user column is granted_by, ON DELETE SET NULL — an actor stamp; the row names a SHOP (CASCADE with it) and a word, about no person.',

  // ── added 2026-10-28 with the tables (admin supplier slice, migration 20271330825868) ──
  hub_tools:
    'Setnayan-authored tool library. `updated_by` is the ADMIN who last edited a tool — an actor stamp, nullable + ON DELETE SET NULL; no person is the subject of a tool.',
  category_hub_settings:
    'Setnayan configuration per supplier category (default scan mode). `updated_by` is the ADMIN who saved it — an actor stamp, nullable + ON DELETE SET NULL.',
  // ── added 2026-09-03 with the table itself (BA7) ──
  // The ONLY subject-identifying column is `created_by_user_id`, declared
  // nullable + ON DELETE SET NULL in the migration that creates it
  // (20271193967957) — so account deletion strips the attribution on its own
  // and what survives is "Wedding rings · ₱40,000", the COUPLE's shared budget
  // on an event that outlives either partner's account. It is an ACTOR stamp,
  // not a subject: per the project rule stated in the event_stage_notes entry
  // below, CASCADE + NOT NULL means the row is ABOUT them, SET NULL means it
  // records that they acted. A purge rule here would delete the other
  // partner's record of what their wedding cost.
  //
  // ⚠ Deliberately NOT the same answer the EXPORT guardrail gives this table —
  // there it is referenced by app/api/profile/export/route.ts, author-scoped.
  // The two questions differ, exactly as they do for event_playlist_slot_vibes:
  // erasure asks "must this be destroyed" (no, it self-clears), export asks
  // "must we hand the subject a copy" (yes, of the rows they typed). Same row,
  // two honest answers.
  event_costs:
    'Only subject column is created_by_user_id, ON DELETE SET NULL — account deletion de-identifies the row; the remainder is the couple\'s shared budget for an event that outlives either account. Nothing in it is PII about a third party either: it is a category, a label, and two amounts.',

  // ── added 2026-08-05 with the table itself ──
  event_stage_notes:
    'De-identifies itself on account deletion. The ONLY subject-identifying column is ' +
    '`author_user_id`, declared nullable + ON DELETE SET NULL in the same migration that ' +
    'creates it (20271111090000) — deliberately, because the FK cannot fire against a ' +
    'NOT NULL column. It is an ACTOR stamp: the note is an operational instruction about ' +
    'the WEDDING ("hold the toast, the father is still parking"), authored by a ' +
    'coordinator, read by the host, and belonging to an event that outlives either ' +
    'account. Erasing the author strips the attribution and what survives says nothing ' +
    'about them. Per the project rule: CASCADE + NOT NULL means the row is ABOUT them; ' +
    'SET NULL means it records that they acted. ⚠ `recipient_vendor_profile_id` is a ' +
    'VENDOR PROFILE, not a user — vendor-account erasure is a separate path and this ' +
    'column follows the profile, not a person.',

  // ── final batch, settled 2026-08-02 ──
  platform_settings:
    'No user-bearing column exists — verified column by column against prod-schema.snapshot.txt, and the table has ZERO lines in user-fk-behaviour.generated.txt. Key/value platform configuration written by admins through a settings surface that stamps nothing. Nothing to erase.',

  // ── settled 2026-08-02, batch 2 ──
  creator_applications:
    'DOES NOT EXIST IN PRODUCTION. Created by 20270813536704 and DROPPED by 20270815042234 (the self-apply→approve pipe was retired). The parser sees it because it unions every CREATE TABLE ever written; prod-schema.snapshot.txt has zero columns for it. Nothing to erase.',
  blocked_users:
    'A platform-wide block the SUBJECT placed or received. Erasing it would silently un-block someone — restoring contact the other party may have blocked for their own safety. The safety of the counterparty outranks the tidiness of the subject’s row; revisit only with a DPO ruling.',

  // ── de-identifies itself on account deletion ──
  // The ONLY subject-identifying column is `set_by_user_id`, declared
  // `ON DELETE SET NULL` (migration 20271022150821). Erasing the account
  // therefore strips the attribution automatically and what survives is
  // "dinner → jazz" — the EVENT's planning data, jointly authored by a couple,
  // on an event that outlives one partner's account. Nothing subject-bearing is
  // left to purge, so a purge rule here would delete the other partner's choice.
  //
  // ⚠ Deliberately NOT the same answer the export guardrail gives this table
  // (there it is a KNOWN_GAP). The two questions differ: erasure asks "must this
  // be destroyed" — no, it self-clears — while export asks "must we hand the
  // subject a copy", and a genre they personally chose is arguably theirs to
  // receive. Same row, two honest answers.
  event_playlist_slot_vibes:
    'Only subject column is set_by_user_id, ON DELETE SET NULL — account deletion de-identifies the row; the remainder is the couple\'s shared event planning data.',
  // ── lawful retention: financial + BIR records ──
  orders: 'Financial record retained under the BIR/bookkeeping basis (0026). The personal data on it is the transaction, not the profile.',
  payments: 'Financial record — retained with the order it settles.',
  // ── added 2026-10-18 with the table itself (Apple In-App Purchase, PR #6637) ──
  app_store_purchases:
    'Financial record — the Apple half of an order (its transaction id, environment and the price Apple charged), retained with the order it settled on the same BIR/bookkeeping basis, and needed to answer Apple’s own refund notifications. No profile data: user_id is the buyer, the rest is the transaction.',
  // ── added 2026-11-21 with the table itself (Maya Checkout, owner "MAYA CHECKOUT — BUILD IT") ──
  maya_checkouts:
    'Financial record — the Maya half of an order (Maya’s checkout and payment ids, sandbox/production, the amount asked, why a payment was queued), retained with the order it settled on the same BIR/bookkeeping basis, and needed to answer Maya refunds and disputes. No profile data: user_id is the payer, the rest is the transaction.',
  // ── added 2026-11-23 with the table itself (Apple supplier plans: the server names the shop) ──
  vendor_app_store_plan_tokens:
    'Not retained past the account: user_id REFERENCES auth.users ON DELETE CASCADE, so deleting the account deletes every token that person started. Nothing else on the row is about them — the token is an internal key Apple signs back and the shop it was issued for. A subscription already granted keeps its shop through vendor_app_store_subscriptions, which needs no token.',
  receipts: 'BIR Official Receipt. issued_to_name/email/tin are the statutory content of the document; erasing them destroys the receipt.',
  order_refunds: 'Reconciliation decision attached to a retained financial record.',
  supplies_orders: 'Purchase record; delivery_address is part of the fulfilment evidence.',
  // ⚠ CORRECTED 2026-07-26. This previously read "the audit trail behind a
  // retained payment" — describing a table that does not exist. The richer
  // shape was declared by 20260628000000 but never landed (CREATE TABLE IF NOT
  // EXISTS no-opped against an out-of-band table); prod has SEVEN columns and
  // none of them is `verified_at`, `verified_by_admin_id`, `rejection_reason`
  // or `customer_user_id`. So there is no reconciliation trail to retain, and
  // no direct subject key on the row at all — it links to a person only
  // indirectly, through `event_id`. Retention basis restated to match the
  // columns that are actually there. See 20271011873973 and
  // apps/web/tests/db/schema-drift.db.test.ts.
  manual_payment_logs: 'Financial record for the manual QR/bank rail: reference_number + amount_php + payment_status against an event_id. No direct subject key (attribution is via event_id) and no staff-authored fields — the reconciliation trail the old note claimed was never built.',
  vendor_2307_filings: 'BIR Form 2307 artifact — a statutory filing.',
  vendor_token_purchases: 'Financial record (token pack purchase).',
  discount_code_redemptions: 'Redemption record attached to a retained order.',
  // ⚠ TABLE DROPPED 2026-08-01 (migration 20271028225106) with the per-USER
  // Setnayan AI path — owner: "it is per event". The entry STAYS because
  // lib/security/migration-schema.ts derives the schema from migration HISTORY
  // and does not parse DROP TABLE, so the historical CREATE still makes this
  // table visible to the classifier. Removing the line fails the "every
  // subject-bearing table is classified" gate. Several already-dropped tables
  // (patiktok_*, panood_roam_*, telemetry_events, creator_applications) sit in
  // these lists for the same reason; teaching the parser about DROP TABLE would
  // prune them all at once and is deliberately NOT bundled into this change.
  homepage_hero_config:
    'Table DROPPED 2026-08-06 — the retired sign-in hero config; nothing left to erase.',
  // ⚠ TABLES DROPPED 2026-09-18 (migration 20271234122426, S39) — no writer
  // ever shipped for either, 0 rows in prod. Their SET NULL purge rules were
  // removed from coverage.ts in the same change (a rule against a dropped table
  // records an erasure FAILURE on every request). Listed only because the
  // migration parser cannot see a DROP — same reason as the entries above.
  vendor_meetings:
    'Table DROPPED 2026-09-18 — ad-hoc meetings table nothing wrote; appointments replaced it. Nothing left to erase.',
  vendor_self_comp_caps:
    'Table DROPPED 2026-09-18 — per-store comp-cap override nothing wrote; the cap is a fixed 12. Nothing left to erase.',
  // ⚠ TABLE DROPPED 2026-08-22 (migration 20271157440480) with the all-events
  // calendar subscription — owner: "block delete." Its executable purge rule
  // was REMOVED from OWN_ROW_DELETES in coverage.ts at the same time (a DELETE
  // against a dropped table is recorded by purge.ts as an erasure audit
  // FAILURE, not thrown — so leaving it would have failed every erasure
  // request forever). This entry exists only because the migration parser
  // unions every historical CREATE TABLE and does not read DROP TABLE, so G3
  // still sees the table and would call it unclassified. Same reason as
  // homepage_hero_config directly above.
  calendar_feed_tokens:
    'Table DROPPED 2026-08-22 — the retired all-events calendar subscription feed; prod held one token, never once read. Nothing left to erase.',
  user_ai_subscription: 'Table DROPPED 2026-08-01 — no rows ever existed; nothing to erase.',
  // ⚠ TABLE DROPPED 2026-09-19 (S40 orphan sweep, migration 20271233873951)
  // — the never-built weekly founder self-report; its own migration scoped
  // "the dashboard React components" out and none ever shipped in the 4
  // months it existed. 0 rows. Its executable purge rule was REMOVED from
  // SUBJECT_ROW_DELETES in coverage.ts at the same time, for the same reason
  // as calendar_feed_tokens above. Same reason this entry stays: the parser
  // unions every historical CREATE TABLE and does not read DROP TABLE.
  founder_time_log: 'Table DROPPED 2026-09-19 — the never-built weekly founder self-report; 0 rows, 0 readers, 0 writers in the 4 months it existed. Nothing left to erase.',
  // ⚠ TABLE DROPPED 2026-09-18 (migration 20271234083820, S37) — soft-hold
  // release audit whose writers never shipped. Its two SET NULL purge rules were
  // removed from coverage.ts in the same change (a rule against a dropped table
  // records an erasure FAILURE on every request). Listed only because the
  // parser cannot see a DROP — same reason as calendar_feed_tokens above.
  vendor_release_history:
    'Table DROPPED 2026-09-18 — writers never shipped, 0 rows in prod ever. Nothing left to erase.',
  // ⚠ TABLES DROPPED 2026-10-26 (migration 20271289858095, owner-approved) — the
  // retired Mood Board render schema. Their two SET NULL rules were removed from
  // coverage.ts in the same change (a rule against a dropped table records an
  // erasure FAILURE). Listed only because the parser cannot see a DROP.
  event_renders: 'Table DROPPED 2026-10-26 — the retired Mood Board renders; 0 rows in prod. Nothing left to erase.',
  event_render_share_consent:
    'Table DROPPED 2026-10-26 — the retired renders\u2019 share consent; its one row (the owner\u2019s own) was erased with owner approval. Nothing left to erase.',
  // Same parser limit. Their purge rules left coverage.ts in the same change.
  event_delegates:
    'Table DROPPED 2026-09-18 (S37) — superseded by event_moderators, no writer ever, 0 rows. Nothing left to erase.',
  vendor_subscriptions: 'Subscription billing record.',
  vendor_ad_subscriptions: 'Subscription billing record.',

  // ── lawful retention: contracts under RA 8792 ──
  vendor_contracts: 'Executed contract — retained for the limitation period.',
  // ⚠ TABLE DROPPED 2026-09-18 (migration 20271234094457). Contracts are
  // upload-only by owner lock (2026-05-18: "we will not make contracts for
  // them"); no signature row was ever written (prod: 0). The entry STAYS for
  // the same reason as calendar_feed_tokens above — the parser unions every
  // historical CREATE TABLE and never reads DROP TABLE, so G3 still sees the
  // table's signer_user_id and would call it unclassified.
  vendor_contract_signatures:
    'Table DROPPED 2026-09-18 — the dual e-signature evidence table from the retired in-app signing flow; never written to. Nothing left to erase. (Had it lived, the DPO note stands: a signature image + IP is a heavier retention than a receipt.)',

  // ── accountability: audit trails ──
  admin_received_transactions: 'Our own BDO bank record (owner 2026-11-17): reference, amount and time of money that arrived, read from the ADMIN\'s screenshots. No customer column — the only user ids are created_by / matched_by, STAFF stamps that ON DELETE SET NULL clears when that staff account goes; the customer is reached only through matched_payment_id, whose payment row is retained on the lawful-retention basis payments always carry.',
  admin_data_access_log: 'Record of ADMIN access to an account. Erasing the subject id destroys the accountability trail that protects that same subject.',
  admin_approval_requests: 'Two-admin governance record.',
  admin_view_as_sessions: 'Record of an ADMIN viewing as an account (View as, owner 11 Dec 2026): who looked, at whom, why, for how long. Erasing the subject id destroys the accountability trail that protects that same subject — the same reason as admin_data_access_log.',
  vendor_plan_contents: 'Setnayan plan configuration (owner 2026-11-13); changed_by/confirmed_by are the two admins who approved a plan change — the accountability stamp of a two-admin decision.',
  vendor_plan_content_changes: 'The change history of plan configuration — the two-admin accountability trail; erasing the admin id destroys it.',
  event_action_log: 'Per-event action trail used for dispute resolution.',
  account_deletion_requests:
    'The erasure REQUEST itself. Deleting it would erase the evidence that erasure was asked for and fulfilled — and this is also where a failed erasure is discoverable.',

  // ── anti-abuse: disclosure or deletion defeats detection ──
  blacklisted_emails: 'Anti-abuse block-list — deleting the row re-opens signup to the blocked address (and `blacklistUser` writes it deliberately, at erasure time).',
  // ⚠ TABLES DROPPED 2026-11-26 (migration 20271363906595, owner ruling R7): the
  // retired AI abuse desk's queue and the retired "years you grouped" clusters.
  // event_clusters' CASCADE purge rule left coverage.ts in the same change.
  // Listed only because the migration parser cannot see a DROP.
  concierge_abuse_flags: 'Table DROPPED 2026-11-26 — the retired AI Concierge abuse queue; no writer left. Nothing left to erase.',
  event_clusters: 'Table DROPPED 2026-11-26 — the retired "years you grouped" clusters (with event_cluster_members). Nothing left to erase.',
  chat_message_flags: 'Anti-abuse enforcement record — metadata only, never message text.',
  fraud_signals: 'Fraud-detection signal; deleting it on request makes the control trivially defeatable.',
  integrity_flags: 'Price-under-declaration integrity signal.',
  user_reports: 'Safety report — may have been filed BY or ABOUT the subject; deleting either side harms the other party.',
  vendor_image_flags: 'Content-moderation record.',
  vendor_qr_media_flags: 'Content-moderation record.',

  // ── retention review already open, do not pre-empt ──
  user_devices:
    'Device-fingerprint rows feed the fraud identity graph. `Device_Fingerprint_Data_Use_DPO_Review_2026-07-12.md` is open on exactly this; erasure must not settle it unilaterally. ⚠ Note the existing half-and-half: erasure DOES null users.address_normalized, another fraud-graph input.',

  // ── consent receipts: the proof that consent was given ──
  marketing_share_consents: 'Consent receipt — the artifact proving lawful basis. Erasing it erases the proof.',
  coordinator_access_consents: 'Consent receipt for coordinator access to the event.',

  // ── shared records: the own-vs-shared line (DPO questions in the PR) ──
  chat_threads: 'The conversation container is shared with the vendor and co-partner; only the subject’s own MESSAGES are deleted.',
  event_members: 'Membership is the event’s record of who was on it — and erasure’s own lookups resolve through it.',
  event_manual_vendors:
    'Third-party contact PII the subject entered ABOUT someone else — excluded by the same rule as event_vendors. Removed with the event (event_id ON DELETE CASCADE). ⚠ Since 2026-09-20 this row ALSO holds the supplier’s street address + map pin and `payment_method_note` — free text that will routinely contain a supplier’s GCash or BANK ACCOUNT NUMBER, a heavier category than a name and phone. The classification is unchanged (it is still the supplier’s data, not the subject’s), but the DPO question it raises is OPEN: a supplier who later claims an account has no path to erase a couple’s note of their account number, because this table is keyed to the couple’s event, not to them.',
  // ⚠ TABLE DROPPED 2026-11-27 (migration 20271364844438, brief Add 41 / A2-I14) — sponsors are guests now. The
  // entry stays only because the parser unions every historical CREATE TABLE and does not read DROP TABLE.
  event_sponsors: 'Table DROPPED 2026-11-27 — sponsors moved into the guest list. Nothing left to erase.',

  // ── the uid is a staff actor, not the subject ──
  vendor_verifications: 'Admin decision record — the uid on it is the reviewing staff member.',
};

/**
 * Tables erasure purges IN PART, where the remainder is a deliberate deferral
 * rather than an oversight. A third state is needed because the own-vs-shared
 * line runs THROUGH these tables, not between them — the whole point of the
 * design is that a row can be half the subject's and half somebody else's.
 * Being in PURGED alone would over-claim; being in DELIBERATE_EXCLUSIONS alone
 * would under-claim.
 */
const PARTIALLY_PURGED: Record<string, string> = {
  // ── settled 2026-08-02, batch 5 ──
  event_egift_methods:
    'PURGED: created_by_user_id. DEFERRED: account_name, handle (a GCash/Maya number, bank account or PayPal.me URL) and the uploaded payment QR. The stamp records WHO FIRST PRESSED ADD — the update path rewrites the handle but never the stamp — so nothing in the schema maps a payout destination to partner 1 or partner 2. Under the owner’s 2026-07-26 ruling (delete only what is PROVABLY the leaver’s) these are retained, which means a financial identifier can outlive an erasure request when its owner cannot be proven. Same shared-record question as events.our_photos. ⚠ NEEDS A DPO/OWNER CALL.',
  comp_grants:
    'PURGED: granted_by and approved_by, the two ADMIN stamps. DEFERRED: user_id, the customer the comp was FOR, and the money itself (retail_value_centavos, rationale) — the row is the platform’s record of a charge it waived, retained on the lawful-retention basis it has always carried. MOVED here from DELIBERATE_EXCLUSIONS on 2026-09-06: the old note said erasure touches nothing on this table, which stopped being true the moment the admin stamps were added to AUTHOR_UUID_NULLS. Same shape as discount_code_eligible_users below — the staff stamp goes, the commercial concession stays.',
  discount_code_eligible_users:
    'PURGED: added_by_admin_id, the staff stamp. DEFERRED: user_id, which is CASCADE + NOT NULL — the schema’s verdict is that the row dies with the account, but the eligibility grant is the platform’s record of a commercial concession it made. Retained on that basis and flagged rather than silently deleted.',

  events:
    'PURGED: birth/consent data, the photo-delivery account + credential, and the wizard_state personal payload. DEFERRED: bride/groom names, venue, and ~20 jointly-authored jsonb blobs (love_story, our_photos, std_media, reception_design …) — the shared-record DPO question.',
  event_gift_records:
    'PURGED: the screenshot the subject attached to "I sent it" — the object in the private bucket and the pointer to it (their own bank or e-wallet screen: financial personal data, theirs alone). DEFERRED: giver_name, amount_php and message — the row is also the HOST’s list of who gave what and what they wrote with it, the same own-vs-shared line already drawn for `guests`. Open for the DPO/owner: whether the words a guest wrote with a gift should go with the account too.',
  guests:
    'PURGED: the subject’s face enrolments, the R2 selfies behind them, and their selfie display photo. DEFERRED: first/last name, email, mobile, address on the same rows — that row is also the host’s record of their invitee.',
  chat_messages:
    'PURGED: every message the subject AUTHORED, plus the R2 attachment objects behind them. DEFERRED: the counterparty’s messages and the thread itself — the shared conversation.',
  vendor_profiles:
    'PURGED: all contact/identity/registration PII + unpublished from the marketplace. DEFERRED: the profile SHELL, kept for vendor-team continuity (a shop can have staff who are not the erased owner).',
  event_moderators:
    'PURGED: the subject’s own invitation email/phone/token. DEFERRED: rows where the subject was the INVITER — third-party PII about someone else — and display_label, the host’s record of who their coordinator was.',
  scan_events:
    'PURGED: scanner_user_id, user_agent, ip_anon. DEFERRED: the scan row itself, which is the host’s per-guest attendance record.',
  people:
    'PURGED: the subject’s claimed identity node (7 PII columns + deleted_at). DEFERRED: claimed_by_user_id, retained on purpose so the biometric purge can still resolve through the person spine, and nodes the subject CREATED for third parties.',
  event_paperwork:
    'PURGED: tracking_reference, document_r2_key, notes — but ONLY on rows with subject_user_id = the leaver (owner ruling 2026-07-26). DEFERRED, fail-closed: every row with a NULL subject, which today is ALL of them (nothing populates the column yet, and no user↔partner-slot mapping exists to populate it honestly). Destroying the co-partner’s PSA/CENOMAR scan is the worse failure; the retained rows are audit-logged as erasure_unattributed_retained.',
  oauth_grants:
    'PURGED: grants with granted_by_user_id = the leaver, deleted whole (a live credential must not outlive the account). DEFERRED, fail-closed: NULL-attributed grants — the connected Google/YouTube account may be the co-partner’s. Also DEFERRED: calling the provider’s own revoke endpoint (a DPO question, see the PR).',
  vendor_verification_applications:
    'PURGED: doc_uploads (the R2 objects behind the government ID / DTI / BIR 2303 / Mayor’s Permit, plus the JSONB refs) and the docs_complete derivative. DEFERRED: the row itself and its decision fields (admin_user_id, decision, decision_reason, decided_at) — the admin verification accountability trail, excluded by the same rule as vendor_verifications.',
};

/**
 * Real shortfalls, pinned and greppable (`TODO(RA10173-erasure):`) so they stay
 * countable rather than dissolving into the backlog.
 */
const KNOWN_GAPS: Record<string, string> = {
  // TODO(RA10173-erasure): auth.identities.identity_data survives erasure.
  // Not a public table, so the detector never sees it — listed by hand.
  // Each linked provider (email/google/facebook/apple) keeps a copy of the full
  // name, email, avatar URL and provider subject id. `updateUserById` scrubs the
  // email and (as of this PR) user_metadata, but does not touch identities, and
  // no auth.users DELETE is ever issued so the CASCADE never fires. The fix
  // needs either a verified `auth.admin.deleteIdentity` on the pinned
  // supabase-js version or a SECURITY DEFINER helper over the auth schema —
  // deliberately NOT attempted in this PR.
  'auth.identities':
    'Per-provider copy of name/email/avatar/subject-id. Needs a verified identity-delete API or an auth-schema helper; out of scope here.',
};

/**
 * ⚠ NOT A CLEAN BILL OF HEALTH — the opposite.
 *
 * 82 subject-bearing tables that pre-date this guardrail and about which NO
 * erasure decision has been made. Frozen as a RATCHET: G5 asserts the count can
 * only go DOWN. New tables cannot join it (they fail G3 until classified), and
 * every entry moved into PURGED or DELIBERATE_EXCLUSIONS shrinks it.
 *
 * Why a ratchet instead of 82 reasons written today: the export guardrail's own
 * docblock names the failure mode — "a ~200-entry allowlist nobody reads, i.e.
 * exactly the rubber stamp this test exists to prevent". Eighty-two reasons
 * invented in one sitting would be that. An honest "not yet decided", counted
 * and unable to grow, is worth more than eighty-two sentences nobody trusts.
 *
 * ── 🧪 THAT WARNING WAS TESTED, AND IT HELD (2026-08-02) ────────────────────
 * A systematic pass classified all 78 in one sitting, each verdict then attacked
 * by an independent reader. 41 of 78 were overturned — 23 kept the bucket but
 * had unusable evidence, and 17 had the DECISION wrong. ELEVEN of those 17 moved
 * EXCLUDE → PURGE: the first pass would have left personal data alive after an
 * erasure request, in eleven tables, with confident reasons attached.
 *
 * So the backlog stays a ratchet, and the bar for leaving it is unchanged: read
 * the schema, read the readers, and be ready to defend it. Bulk classification
 * does not clear this list.
 *
 * 🔑 BEFORE DECIDING ANY TABLE HERE, READ
 * `tests/db/user-fk-behaviour.generated.txt` — NOT the migration text. Migration
 * 20271032282809 rewrites 30 FKs from inside a `DO $$` block via
 * `EXECUTE format(...)`, so the CREATE TABLE you grep no longer says what the
 * schema does. That is precisely what produced the wrong half of the 41: columns
 * read as "NOT NULL, cannot be de-identified in place, therefore exclude" that
 * the database had already made nullable and SET NULL.
 *
 * ⚠ And SET NULL does NOT mean "erasure handled it" — erasure ANONYMIZES in
 * place and issues no DELETE, so the clause never fires on that path.
 */
const UNDECIDED_BACKLOG: readonly string[] = [
  // EMPTY — every subject-bearing table now carries a decision.
];

/** Ratchet high-water mark. May be LOWERED, never raised. */
const BACKLOG_HIGH_WATER = 0;

// ─────────────────────────────────────────────────────────────────────────────

test('G0 · the parser sees a real corpus (guards against an empty-schema pass)', () => {
  const schema = readSchema();
  assert.ok(schema.size > 300, `expected >300 parsed tables, got ${schema.size}`);
  // A vacuous readSchema() would make every other test in this file trivially
  // green, so pin the two tables the erasure path cares about most.
  assert.ok(schema.get('events')?.cols.has('wizard_state'), 'events.wizard_state not parsed');
  assert.ok(schema.get('users')?.cols.has('deleted_at'), 'users.deleted_at not parsed');
});

test('G1 · every column erasure WRITES exists on that table', () => {
  const schema = readSchema();
  const missing: string[] = [];
  for (const [table, cols] of Object.entries(ERASURE_COLUMN_WRITES)) {
    const entry = schema.get(table);
    if (!entry) {
      missing.push(`${table} (table not found in migrations)`);
      continue;
    }
    for (const col of cols) {
      if (!entry.cols.has(col)) missing.push(`${table}.${col}`);
    }
  }
  assert.deepEqual(
    missing,
    [],
    'Erasure writes to columns that do not exist. PostgREST rejects the ENTIRE update on ' +
      'one unknown key (PGRST204), so each of these silently voids every other column in the ' +
      'same statement — the exact defect that left events.owner_email failing in production ' +
      `for months. Missing: ${missing.join(', ')}`,
  );
});

test('G2 · every column erasure FILTERS row-deletes on exists', () => {
  const schema = readSchema();
  const missing: string[] = [];
  for (const [table, cols] of Object.entries(ERASURE_ROW_DELETES)) {
    const entry = schema.get(table);
    if (!entry) {
      missing.push(`${table} (table not found in migrations)`);
      continue;
    }
    for (const col of cols) {
      if (!entry.cols.has(col)) missing.push(`${table}.${col}`);
    }
  }
  assert.deepEqual(missing, [], `Row-delete filters on non-existent columns: ${missing.join(', ')}`);
});

test('G2b · every column erasure SCOPES an update on exists', () => {
  // The scoping half of G1. A phantom name in the `.eq()` of an UPDATE fails the
  // whole statement exactly as a phantom name in its payload does — Postgres
  // rejects it, best-effort logs it, and the purge stops purging. This matters
  // most for the newest names: `event_paperwork.subject_user_id` and
  // `oauth_grants.granted_by_user_id` exist in ONE migration each, and they are
  // the only thing standing between the leaver's documents and the
  // co-partner's.
  const schema = readSchema();
  const missing: string[] = [];
  for (const [table, cols] of Object.entries(ERASURE_FILTER_COLUMNS)) {
    const entry = schema.get(table);
    if (!entry) {
      missing.push(`${table} (table not found in migrations)`);
      continue;
    }
    for (const col of cols) {
      if (!entry.cols.has(col)) missing.push(`${table}.${col}`);
    }
  }
  assert.deepEqual(
    missing,
    [],
    'Erasure scopes an UPDATE on columns that do not exist. The statement will be rejected in ' +
      `full and the purge will silently do nothing. Missing: ${missing.join(', ')}`,
  );
});

test('G3 · every subject-bearing table is classified (a NEW table fails here)', () => {
  const inScope = inScopeTables(readSchema());
  const unclassified = inScope.filter(
    (t) =>
      !PURGED.has(t) &&
      !(t in DELIBERATE_EXCLUSIONS) &&
      !(t in KNOWN_GAPS) &&
      !UNDECIDED_BACKLOG.includes(t),
  );
  assert.deepEqual(
    unclassified,
    [],
    'These tables carry a subject-identifying column but no erasure decision. Put each in ' +
      'PURGED (by covering it in lib/erasure/coverage.ts), DELIBERATE_EXCLUSIONS (with a ' +
      'reason), or KNOWN_GAPS. They may NOT be appended to UNDECIDED_BACKLOG — that list is ' +
      `frozen. Unclassified: ${unclassified.join(', ')}`,
  );
});

test('G4 · every classified table is still SEEN (guards parser narrowing)', () => {
  const schema = readSchema();
  const unseen = [
    ...Object.keys(DELIBERATE_EXCLUSIONS),
    ...UNDECIDED_BACKLOG,
    ...PURGED,
  ].filter((t) => !t.startsWith('auth.') && !schema.has(t));
  assert.deepEqual(
    unseen,
    [],
    'Tables classified here are no longer visible to the migration parser. Either the parser ' +
      'was narrowed (fix it — a silent shrink of the guarded set is how this whole class of ' +
      `bug happens) or the table was genuinely dropped (prune the entry). Unseen: ${unseen.join(', ')}`,
  );
});

test('G5 · the undecided backlog is a RATCHET — it may only shrink', () => {
  assert.ok(
    UNDECIDED_BACKLOG.length <= BACKLOG_HIGH_WATER,
    `UNDECIDED_BACKLOG grew to ${UNDECIDED_BACKLOG.length} (high-water ${BACKLOG_HIGH_WATER}). ` +
      'A new table must be DECIDED, not parked. Lower BACKLOG_HIGH_WATER when you clear entries.',
  );
  assert.equal(
    new Set(UNDECIDED_BACKLOG).size,
    UNDECIDED_BACKLOG.length,
    'duplicate entries in UNDECIDED_BACKLOG',
  );
});

test('G6 · no table sits in two buckets at once', () => {
  const overlaps: string[] = [];
  for (const t of UNDECIDED_BACKLOG) {
    if (PURGED.has(t)) overlaps.push(`${t} (backlog + purged — promote it out of the backlog)`);
    if (t in DELIBERATE_EXCLUSIONS) overlaps.push(`${t} (backlog + excluded)`);
  }
  for (const t of Object.keys(DELIBERATE_EXCLUSIONS)) {
    if (PURGED.has(t)) {
      overlaps.push(
        `${t} (excluded + purged — erasure DOES touch it, so the "not purged" reason is false. ` +
          'If it is purged in part, move the entry to PARTIALLY_PURGED and say which part.)',
      );
    }
  }
  // A partial-purge note only makes sense for a table erasure actually touches.
  for (const t of Object.keys(PARTIALLY_PURGED)) {
    if (!PURGED.has(t)) {
      overlaps.push(`${t} (PARTIALLY_PURGED but erasure touches no column on it — the note is fiction)`);
    }
    if (t in DELIBERATE_EXCLUSIONS) overlaps.push(`${t} (partially purged + excluded)`);
  }
  assert.deepEqual(overlaps, [], overlaps.join('; '));
});

test('G9 · every table where the own-vs-shared line runs THROUGH it is documented', () => {
  // The tables erasure writes SOME columns of but not all the personal ones.
  // Each must carry an explicit note saying which part is deferred, so "we
  // purged that table" can never be read as "that table is clean".
  const partialByDesign = [
    'events',
    'guests',
    'chat_messages',
    'vendor_profiles',
    'event_moderators',
    'scan_events',
    'people',
    // Added 2026-07-26. The first two are partial in a NEW way — not "some
    // columns deferred" but "some ROWS deferred", because per-partner scoping
    // fails closed on anything it cannot attribute. Same requirement either
    // way: "we purged that table" must never be readable as "that table is
    // clean".
    'event_paperwork',
    'oauth_grants',
    'vendor_verification_applications',
    // Added 2026-10-08 — the screenshot goes, the host's list of gifts stays.
    'event_gift_records',
  ];
  const undocumented = partialByDesign.filter((t) => !(t in PARTIALLY_PURGED));
  assert.deepEqual(
    undocumented,
    [],
    `Partially-purged tables missing a deferral note: ${undocumented.join(', ')}`,
  );
});

test('G7 · tables erasure purges WITHOUT a subject column stay pinned', () => {
  const inScope = new Set(inScopeTables(readSchema()));
  const invisible = [...PURGED].filter((t) => !inScope.has(t));
  assert.deepEqual(
    invisible.sort(),
    [...PURGED_WITHOUT_SUBJECT_COLUMN].sort(),
    'The set of purged-but-undetectable tables changed. These are the ones G3 can never flag ' +
      '(personal data keyed by event_id / vendor_profile_id / guest_id / email, with no user ' +
      'FK), so the count is the honest measure of this guardrail’s blind spot. Update ' +
      'PURGED_WITHOUT_SUBJECT_COLUMN and say so in the PR.',
  );
});

test('G8 · the wizard_state allow-list matches WizardState’s CLOSED fields', () => {
  const src = fs.readFileSync(WIZARD_LIB, 'utf8');
  const decl = /export type WizardState = Partial<[\s\S]*?\n>;/.exec(src)?.[0];
  assert.ok(decl, 'could not locate the WizardState type declaration in lib/wizard.ts');

  // The named (closed) fields of a task entry, ignoring the open index signature.
  const named = new Set(
    [...decl.matchAll(/^\s{6}([a-z0-9_]+)\?:/gm)].map((m) => m[1] as string),
  );
  assert.ok(named.size > 0, 'parsed zero named fields — the regex has drifted from the type');

  assert.deepEqual(
    [...named].sort(),
    [...WIZARD_STATE_ALLOWED_KEYS].sort(),
    'lib/wizard.ts declared a new NAMED field on a wizard task entry. The erasure allow-list ' +
      '(WIZARD_STATE_ALLOWED_KEYS) is the set of keys that SURVIVE erasure, so a new named ' +
      'field needs a decision: is it progress (add it, and say why it holds no personal data) ' +
      'or payload (leave it out — it is already stripped, this test just makes you look).',
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// G6 · ACTOR-OR-SUBJECT — the schema decides, not the author of the list.
//
// A column you DELETE rows on must be the one the database itself marks as
// dying with the account (ON DELETE CASCADE). A column you merely NULL must not
// be. Getting this backwards is not a style error: on 2026-08-02 a settlement
// proposed deleting an `event_delegates` row whenever the subject appeared in
// ANY of its three user columns — which would revoke a WORKING COORDINATOR's
// access because the leaver happened to be the person who granted it.
//
// ⚠ THE DB TEST DOES NOT CATCH THAT ON ITS OWN. `purge.ts` runs the null loop
// BEFORE the delete loop, so a column listed in both is nulled first and the
// delete then matches nothing. The over-deletion is masked by ORDERING — swap
// the two loops and it becomes live again with every test still green. That is
// why this check is structural and not behavioural.
//
// Source of truth is the generated FK map, never the migration text: migration
// 20271032282809 rewrites 30 FKs inside a DO block, so CREATE TABLE lies.
// ─────────────────────────────────────────────────────────────────────────────

const FK_MAP = path.resolve(HERE, '..', '..', 'tests', 'db', 'user-fk-behaviour.generated.txt');

/** `table.column` -> 'CASCADE' | 'SET NULL' | … , read from the generated map. */
function fkBehaviour(): Map<string, string> {
  const out = new Map<string, string>();
  if (!fs.existsSync(FK_MAP)) return out;
  for (const raw of fs.readFileSync(FK_MAP, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(\S+)\s+(NO ACTION|RESTRICT|CASCADE|SET NULL|SET DEFAULT)\s/.exec(line);
    if (m?.[1] && m[2]) out.set(m[1], m[2]);
  }
  return out;
}

test('META · the generated FK map is readable (an empty map would pass everything)', () => {
  const fk = fkBehaviour();
  assert.ok(fk.size > 150, `only ${fk.size} FK behaviours parsed — regenerate the map, do not trust this run`);
});

test('G6 · no column is BOTH nulled and deleted-on — ordering must not be load-bearing', () => {
  const nulled = new Set(AUTHOR_UUID_NULLS.map((r) => `${r.table}.${r.column}`));
  const both = SUBJECT_ROW_DELETES.map((r) => `${r.table}.${r.column}`).filter((k) => nulled.has(k));
  assert.deepEqual(
    both,
    [],
    'A column in both lists is nulled first and the delete then matches nothing — the row survives ' +
      'only because of loop order in purge.ts. Pick one: is the row ABOUT this person, or did they just touch it?\n  ' +
      both.join('\n  '),
  );
});

/**
 * Row-deletes on a NON-CASCADE column, each with the argument for why the
 * schema's clause is not the last word here.
 *
 * ⚠ The heuristic is strong but it is NOT a law. `ON DELETE CASCADE` is only
 * evidence that someone APPLIED the actor-or-subject test — true of the 30
 * columns migration 20271032282809 classified deliberately, and not guaranteed
 * of anything older. A `SET NULL` that nobody ever thought about proves nothing.
 * So an exception is allowed, and it has to be argued in writing.
 */
const DELETE_ON_NON_CASCADE: Record<string, string> = {
  'vendor_web_dossiers.requested_by':
    'The row is a verbatim snapshot of the SUBJECT’S OWN vendor profile, taken at their request — it is about them, not authored by them about someone else. Its SET NULL looks like an unexamined default: on a hard delete it would leave an orphaned dossier of a person who no longer exists, which is the outcome erasure exists to prevent. Settled 2026-08-02 and survived an adversarial pass.',
};

test('G6 · a row-delete column is one the schema says dies with the account', () => {
  const fk = fkBehaviour();
  const wrong = SUBJECT_ROW_DELETES.filter((r) => {
    const key = `${r.table}.${r.column}`;
    if (key in DELETE_ON_NON_CASCADE) return false;
    const b = fk.get(key);
    // No FK at all is allowed — nothing could ever have cleared it, which is
    // precisely why erasure must. Anything WITH an FK must be CASCADE.
    return b !== undefined && b !== 'CASCADE';
  }).map((r) => `${r.table}.${r.column} is ${fk.get(`${r.table}.${r.column}`)}, not CASCADE`);

  assert.deepEqual(
    wrong,
    [],
    'These are ACTOR stamps by the database’s own reckoning, and deleting rows on them destroys ' +
      'records belonging to whoever the row is actually about:\n  ' + wrong.join('\n  '),
  );
});

test('G6 · a nulled column is NOT one the schema says dies with the account', () => {
  const fk = fkBehaviour();
  const wrong = AUTHOR_UUID_NULLS.filter((r) => fk.get(`${r.table}.${r.column}`) === 'CASCADE')
    .map((r) => `${r.table}.${r.column}`);
  assert.deepEqual(
    wrong,
    [],
    'CASCADE means the row is ABOUT this person — nulling the column keeps a record that should ' +
      'have gone with the account:\n  ' + wrong.join('\n  '),
  );
});

test('G6 · every non-CASCADE delete exception is real and argued', () => {
  const listed = new Set(SUBJECT_ROW_DELETES.map((r) => `${r.table}.${r.column}`));
  for (const [key, why] of Object.entries(DELETE_ON_NON_CASCADE)) {
    assert.ok(listed.has(key), `${key} is excepted but is not in SUBJECT_ROW_DELETES — stale exception, delete it`);
    assert.ok(why.trim().length > 80, `${key} is excepted with no argument — write one or drop the row-delete`);
  }
});

test('G7 · every known residual subject uuid is real and argued', () => {
  // A residual is a column erasure knowingly LEAVES. The list must stay tiny and
  // each entry must name why neither delete nor null was available — otherwise
  // it becomes a quiet dumping ground for "too hard", which is how the first 78
  // tables ended up unclassified.
  for (const { column, why } of KNOWN_RESIDUAL_SUBJECT_UUIDS) {
    assert.match(column, /^[a-z0-9_]+\.[a-z0-9_]+$/, `${column} is not a table.column`);
    assert.ok(why.trim().length > 60, `${column} is left in place with no argument`);
  }
  assert.ok(
    KNOWN_RESIDUAL_SUBJECT_UUIDS.length <= 3,
    `${KNOWN_RESIDUAL_SUBJECT_UUIDS.length} residuals — this list is becoming a backlog. Settle them.`,
  );
});
