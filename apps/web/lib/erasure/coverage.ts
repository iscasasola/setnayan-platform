/**
 * RA 10173 right-to-erasure — the erasure SURFACE, expressed as data.
 *
 * WHY THIS FILE EXISTS. Erasure used to be a set of column names typed inline
 * into `.update({ … })` calls in `app/admin/users/actions.ts`, against an
 * UNTYPED supabase-js client (`createAdminClient()` returns `SupabaseClient`
 * with no generated Database type). Nothing connected those strings to the real
 * schema, in either direction:
 *
 *   • a column that DOESN'T EXIST is accepted by the compiler and rejected at
 *     runtime by PostgREST (PGRST204) — which rejects the WHOLE statement, so
 *     one bad name silently voids every other column in the same update. That
 *     is not hypothetical: `owner_email` and `owner_display_name` were never
 *     columns of `public.events` (they are output aliases of an admin-console
 *     VIEW), so from the day they were added the owned-event purge failed in
 *     full and NONE of the birth data or the photo-delivery credential was ever
 *     cleared in production. The failure was swallowed into an
 *     `erasure_purge_failed` audit row by the (correct) best-effort design, so
 *     it never surfaced.
 *   • a column that is ADDED LATER is invisible — `vendor_profiles` grew 16
 *     further PII columns (hq_address, tin_number, registered_address, …) after
 *     the 10-column scrub was written, and none of them were ever erased.
 *
 * So the fix is not "add the missing names once". It is to make the target set
 * DATA that a test can hold against the real schema, and to make the same data
 * the thing the code actually executes — there is no second list to drift.
 *
 * Two consumers, deliberately:
 *   1. `lib/erasure/purge.ts` builds its update payloads FROM these constants.
 *   2. `lib/erasure/coverage-guardrail.test.ts` checks every name here against
 *      the schema parsed out of `supabase/migrations`, and every subject-bearing
 *      table against the three review buckets at the bottom of this file.
 *   3. `tests/db/erasure-completeness.db.test.ts` runs the REAL purge against the
 *      REAL replayed schema — the backstop that catches anything a static list
 *      cannot see.
 *
 * NO `server-only` / `next/*` import may enter this module (same rule as
 * `lib/account-erasure.ts`): the tests run under tsx, which cannot import them.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1 · wizard_state — the JSONB second copy
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The ONLY keys allowed to survive erasure inside an `events.wizard_state` task
 * entry. Everything else in the entry is stripped.
 *
 * ── WHY AN ALLOW-LIST AND NOT A DENY-LIST ───────────────────────────────────
 * `WizardState` (lib/wizard.ts) declares two named fields plus an OPEN index
 * signature (`[key: string]: unknown`), and the wizard task helpers (`markTaskDone` and the
 * since-removed `markTaskInFlight`; app/dashboard/[eventId]/wizard-actions.ts) copy ANY
 * `meta_*` form field straight into a nested `meta` object. The key set is
 * therefore unbounded and grows every time a card is added. A deny-list would
 * fail OPEN for every key someone adds after it is written — which is exactly
 * how this gap was born in the first place. An allow-list fails CLOSED: a new
 * card's payload is erased on day one, before anyone remembers this file.
 *
 * ── WHY THESE TWO, AND ONLY THESE TWO ───────────────────────────────────────
 * They are the progress spine, not payload. `isTaskComplete` / `isTaskInFlight`
 * (lib/wizard.ts) read `completed_at` and `in_flight_since` and nothing else, so
 * the sequence resolver still knows exactly where setup got to. Everything else
 * in an entry is a DUPLICATE of a first-class column or a personal payload:
 *   date / scheduled_date  → the wedding + prenup dates (also events.event_date)
 *   pax · centavos         → guest count + budget (also events.estimated_*)
 *   initials · style       → the couple's monogram
 *   slug · visibility      → the public site handle
 *   event_vendor_id · marketplace_vendor_id · palette_name · assigned_count ·
 *   total_rsvp_count · last_added_* · reasons_count
 *   meta { … }             → UNBOUNDED. Its target task ids are cenomar_bride,
 *                            cenomar_groom, church_paperwork and
 *                            marriage_license — slots designed to hold PSA and
 *                            CENOMAR reference numbers, i.e. Philippine civil-
 *                            registry document identifiers. Sensitive personal
 *                            information under RA 10173 §3(l).
 *
 * ── WHY STRIP, RATHER THAN DELETE THE COLUMN'S CONTENTS ─────────────────────
 * A wedding has two partners plus coordinators, and setup progress is SHARED
 * state. Blanking `wizard_state` would erase the co-partner's progress through
 * ~38 planning cards — over-deletion is a real harm, not a safe default. This
 * keeps the shared progress and removes the leaving user's personal payload,
 * which is the same line the column purge already draws (it clears BOTH
 * partners' birth data but leaves bride/groom names and venue).
 */
export const WIZARD_STATE_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'completed_at',
  'in_flight_since',
]);

export type WizardScrubResult = {
  /** The scrubbed value, safe to write back to `events.wizard_state`. */
  next: Record<string, unknown>;
  /** `task_id.key` paths that were removed — audit detail, never the values. */
  strippedPaths: string[];
  /** False when the input was already clean (skip the write entirely). */
  changed: boolean;
};

/**
 * Strip every non-allow-listed key from every task entry in a `wizard_state`
 * JSONB value, keeping the task keys themselves and their progress stamps.
 *
 * Defensive about shape because this is erasure and the column is free-form
 * JSONB written by ~15 call sites: a non-object root, a null entry, or an entry
 * that is a scalar/array rather than an object all resolve to something safe
 * rather than throwing. A purge that crashes on a malformed row is a purge that
 * doesn't happen.
 *
 * Reports only key PATHS, never values — the audit row must not become a second
 * copy of the CENOMAR number we are erasing.
 */
export function scrubWizardState(raw: unknown): WizardScrubResult {
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return { next: {}, strippedPaths: [], changed: false };
  }

  const next: Record<string, unknown> = {};
  const strippedPaths: string[] = [];
  let changed = false;

  for (const [taskId, entry] of Object.entries(raw as Record<string, unknown>)) {
    // A null / non-object entry carries no personal payload — `parseWizardState`
    // tolerates it and the resolver treats it as pending. Preserve verbatim.
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      next[taskId] = entry;
      continue;
    }

    const kept: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(entry as Record<string, unknown>)) {
      if (WIZARD_STATE_ALLOWED_KEYS.has(key)) {
        kept[key] = value;
      } else {
        strippedPaths.push(`${taskId}.${key}`);
        changed = true;
      }
    }
    next[taskId] = kept;
  }

  return { next, strippedPaths, changed };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2 · Column write-maps
//
// Every constant below is BOTH the payload the purge executes and the input the
// guardrail checks against the migration-parsed schema. One source, so the
// guard can never disagree with the code.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `public.events` — the owner's OWN data carried on an event they own.
 *
 * ⚠ `owner_email` / `owner_display_name` were REMOVED 2026-07-26. They never
 * existed as columns (only as output aliases of the admin-intelligence view in
 * migration 20261202001000), so PostgREST rejected this entire statement and
 * the seven real columns below were never cleared in production. The guardrail
 * now makes that class of mistake fail in CI instead of in a swallowed audit row.
 *
 * SHARED fields (bride_name, groom_name, venue, and the ~20 other jointly
 * authored jsonb blobs on this row) are deliberately NOT here — see
 * DPO_QUESTIONS below.
 */
export const EVENTS_OWNER_PII_NULLS = {
  // BaZi date-check birth data. Both partners' — precedent set by the original
  // purge and kept: the owner supplied both, and it is sensitive PI (§3(l)).
  partner_a_birth_date: null,
  partner_a_birth_time: null,
  partner_b_birth_date: null,
  partner_b_birth_time: null,
  bazi_birthdata_consent_at: null,
  // The owner's Google account + the LIVE encrypted photo-delivery OAuth token.
  // A credential must not survive erasure.
  photo_delivery_account_email: null,
  photo_delivery_oauth_token_encrypted: null,
} as const;

/** Columns on `events` written with a computed value rather than NULL. */
export const EVENTS_COMPUTED_COLUMNS = ['wizard_state'] as const;

/**
 * `public.event_paperwork` — payload stripped, progress kept.
 *
 * This is the purpose-built home for PSA / CENOMAR / marriage-licence documents
 * (`document_type` ∈ cenomar/psa/marriage_license/…). `tracking_reference` is
 * the civil-registry reference number and `document_r2_key` points at the
 * scanned document itself; `notes` is free text beside them. All three are the
 * same class of sensitive PI as the birth data the purge already clears, and
 * `wizard_state.meta` is merely the informal copy of the same numbers — erasing
 * one without the other would be theatre.
 *
 * `document_type` and `status` stay (both NOT NULL): they are the co-partner's
 * shared checklist progress, the exact analogue of `completed_at` in
 * wizard_state. Same payload-vs-progress split, applied twice.
 *
 * ⚠ WHICH ROWS this is applied to changed 2026-07-26 (owner ruling): only rows
 * with `subject_user_id = <leaver>`, never the whole event. See
 * ERASURE_FILTER_COLUMNS and the per-partner scoping block in
 * `purge.ts › purgeOwnedEventData`. Eight of the fifteen `document_type` values
 * are per-partner (psa_birth_cert / cenomar / baptismal_cert /
 * confirmation_cert × partner_1|partner_2) and seven are joint (marriage_license,
 * pre_cana_certificate, banns_posted, canonical_interview_complete,
 * inc_counseling_complete, sharia_counseling_complete, cfo_counseling_complete);
 * a joint document has no single subject and so can never be attributed, which
 * means it is never erased while the event still has a remaining partner.
 */
export const EVENT_PAPERWORK_PII_NULLS = {
  tracking_reference: null,
  document_r2_key: null,
  notes: null,
} as const;

/**
 * `public.vendor_profiles` — the leaving user's OWN shop.
 *
 * The first 10 keys are the original scrub. The rest are the columns that were
 * added to the table AFTER it was written and never reached — the drift this PR
 * exists to close. Live proof at the time of writing: `hq_address` held a real
 * street address on a profile whose `business_owner_name` right beside it was
 * already being nulled.
 *
 * NOT NULL columns take their schema default rather than null (`microsite_
 * sections` '{}'::jsonb, `portfolio_r2_keys` / `gallery_video_links`
 * ARRAY[]::text[]).
 *
 * ⚠ `tin_number` / `tin_type` / `registration_number_*` are scrubbed here on
 * purpose: the BIR retention basis attaches to `receipts` and
 * `vendor_2307_filings` (both untouched by erasure), not to a marketplace
 * profile. Flagged in the PR body so the DPO can reverse it if counsel disagrees.
 */
export const VENDOR_PROFILE_PII_SCRUB = {
  // ── original 10 ──
  //
  // ⚠ `business_name` IS DELIBERATELY ABSENT — owner ruling 2026-08-10, made
  // after the tension below was put to them in writing and reaffirmed.
  //
  // The rule: *"their old shop's name will never be deleted (unless manual
  // delete by admin)."* A closed shop keeps its identity so the address it held
  // means something for the year it is reserved, and so an admin looking at a
  // dormant record can tell which business it was rather than reading a blank.
  //
  // 🔴 THE COST, STATED RATHER THAN BURIED: a sole-proprietor shop is very
  // often the person's own name — "Maria Santos Photography" — so on those
  // shops this leaves personal data behind after someone exercised their legal
  // right to have it removed. Every other identifying field still goes:
  // `business_owner_name`, contact email and phone, address, coordinates, tax
  // identifiers, logo. What survives is the TRADING NAME of a business, which
  // is a public commercial identity rather than a private fact — the argument
  // that makes this defensible, and the argument counsel would have to accept.
  //
  // The DPO is the owner, so this is their call to make. It is recorded in
  // DECISION_LOG.md with the date and the wording, and it is reversible by
  // deleting this comment and restoring one line.
  //
  // 🔑 `business_slug` STILL GOES, and that is not an inconsistency. The name
  // is kept as a record; the ADDRESS is a scarce, claimable word that must be
  // released after a year — it is held in `slug_change_log` for exactly that
  // long, then frees itself. Keeping it on the row instead would reserve it
  // forever, which is the opposite of what was asked for.
  business_slug: null,
  tagline: null,
  website: null,
  contact_email: null,
  contact_phone: null,
  logo_url: null,
  business_owner_name: null,
  // Added with the column (2026-08-10). It is a role attached to a NAMED
  // person — leaving "Owner" behind on a profile whose owner name has just
  // been erased is the same name-drift gap the block below records.
  business_owner_position: null,
  location_city: null,
  is_published: false,
  // ── missed by name-drift, added 2026-07-26 ──
  hq_address: null,
  hq_region: null,
  hq_latitude: null,
  hq_longitude: null,
  registered_business_name: null,
  registered_address: null,
  registered_zip: null,
  registration_number_raw: null,
  registration_number_normalized: null,
  tin_number: null,
  tin_type: null,
  screen_name: null,
  screen_name_slug: null,
  social_post_url: null,
  microsite_about: null,
  microsite_hero_photo_key: null,
  microsite_sections: [] as unknown as null,
  portfolio_r2_keys: [] as unknown as null,
  gallery_video_links: [] as unknown as null,
  // Added with the column (2026-11-09, migration 20271334860034): a title a shop gave a video link can name a client
  // ("Ana & Ben · same-day edit"). NOT NULL DEFAULT '{}' — it takes its default, like the arrays above.
  gallery_video_titles: {} as unknown as null,
} as const;

/**
 * `public.users` — the identity row. NULL-valued columns only; `email`,
 * `deleted_at` and `updated_at` are computed and listed in
 * USERS_COMPUTED_COLUMNS.
 *
 * `public_profile_enabled` added 2026-07-26: `slug` was already nulled but the
 * flag stayed true, so a public profile route could still resolve to an empty
 * shell. `public_id` is retained — it is the join handle on retained business
 * records, not personal data on its own.
 *
 * ⚠ THREE MORE PHANTOMS REMOVED 2026-07-26: `venue_address`, `venue_name` and
 * `social_post_url` are NOT columns of `public.users` — `venue_*` live on
 * `events` and `social_post_url` lives on `vendor_profiles` (verified against
 * information_schema). Because PostgREST rejects the whole payload on one
 * unknown key, THIS ENTIRE STATEMENT failed, which meant no identity PII was
 * ever anonymized AND `deleted_at` was never stamped — so the middleware /
 * dashboard lockout that depends on it never engaged either. The intent behind
 * the three names is now served where the data actually lives:
 * `social_post_url` by VENDOR_PROFILE_PII_SCRUB, and the event venue by the
 * shared-record DPO question (it is the wedding's venue, not the user's).
 */
export const USERS_ANONYMIZE_NULLS = {
  display_name: null,
  phone: null,
  profile_photo_url: null,
  birth_date: null,
  slug: null,
  religion: null,
  religion_consent_at: null,
  civil_status: null,
  civil_status_consent_at: null,
  sex: null,
  sex_consent_at: null,
  address_normalized: null,
  last_login_at: null,
  last_ghost_check_at: null,
  public_profile_enabled: false,
} as const;

/** `users` columns written with a computed value (tombstone email, timestamps). */
export const USERS_COMPUTED_COLUMNS = ['email', 'deleted_at', 'updated_at'] as const;

/** `public.people` — the user's own durable identity node. */
export const PEOPLE_ANONYMIZE_NULLS = {
  display_name: null,
  first_name: null,
  last_name: null,
  email: null,
  phone: null,
  profile_photo_url: null,
  birth_date: null,
} as const;

/** `people` columns written with a computed value. */
export const PEOPLE_COMPUTED_COLUMNS = ['deleted_at'] as const;

/**
 * `public.event_moderators` — rows where the LEAVING USER is the moderator.
 *
 * `invitation_email` / `invitation_phone` are the contact details the invite was
 * sent TO, i.e. the subject's own; `invitation_token` is a live bearer secret
 * tied to them. `display_label` is deliberately NOT scrubbed — it is the host's
 * record of who their coordinator was, the same call the code already makes for
 * bride/groom names on a shared event row.
 *
 * Rows where the subject is the INVITER (`invited_by_user_id`) are left alone:
 * that is third-party PII the subject entered about someone else, excluded by
 * the same rule as `event_vendors` (see DPO_QUESTIONS).
 */
export const EVENT_MODERATOR_SELF_NULLS = {
  invitation_email: null,
  invitation_phone: null,
  invitation_token: null,
} as const;

/**
 * `public.scan_events` — rows the subject SCANNED.
 *
 * Surgical rather than a delete: the row is also the host's per-guest scan
 * record. Drop the scanner's identity + device trail, keep the scan.
 */
export const SCAN_EVENT_SCANNER_NULLS = {
  scanner_user_id: null,
  user_agent: null,
  ip_anon: null,
} as const;

/**
 * ELEVEN TABLES WHERE THE SUBJECT'S UUID SURVIVED ERASURE (settled 2026-08-02).
 *
 * ── WHY THEY WERE ALL MISSED THE SAME WAY ──────────────────────────────────
 * Nine of the eleven declare `ON DELETE SET NULL` on the subject column, and
 * that clause reads like the problem is already handled. It is not:
 *
 *   🔑 ERASURE ISSUES NO DELETE. `purge.ts` anonymizes the auth user in place
 *   via `auth.admin.updateUserById` — it never calls `auth.admin.deleteUser` —
 *   so `ON DELETE SET NULL` NEVER FIRES on the erasure path. The subject's uuid
 *   is still sitting in the column after their erasure request completes.
 *
 * SET NULL fires only for a hard delete (the anon-draft sweep). Reading it as
 * "self-de-identifying" is what excluded these tables in the first place.
 *
 * ⚠ Two of them are worse: `vendor_change_orders` and
 * `vendor_feature_recommendations` carry the uuid with **no FK at all**, so no
 * clause exists to fire under any circumstance.
 *
 * ── WHY COLUMN-NULL AND NOT ROW-DELETE, FOR MOST ───────────────────────────
 * These rows are read by EVENT or by VENDOR, not by their author — a shared
 * agenda, a playlist, a walkthrough note, a call log. Deleting rows keyed on
 * the author would strip the co-partner's or the vendor's own records because
 * the person who typed them left. Nulling the author costs nothing: none of
 * these columns is selected by any reader, none carries a label, and no RLS
 * policy consults it. Same call already made for `scan_events.scanner_user_id`.
 *
 * ── HOW THIS SET WAS ARRIVED AT ────────────────────────────────────────────
 * An earlier bulk pass over the whole 78-table backlog was 53% wrong, in the
 * direction of under-erasure, because it reasoned from `CREATE TABLE` text that
 * migration 20271032282809 had already invalidated. These eleven were re-settled
 * one table per agent against `tests/db/user-fk-behaviour.generated.txt`, then
 * each settlement attacked by an independent reader: 10 of 11 survived
 * unchanged, and the eleventh came back "keep the disposition, fix the wording".
 * Every column below is exact-matched against `prod-schema.snapshot.txt`.
 */
export const AUTHOR_UUID_NULLS: ReadonlyArray<{
  table: string;
  /** The column holding the subject's uuid. Nulled, and filtered on. */
  column: string;
  why: string;
}> = [
  {
    table: 'event_preparation_items',
    column: 'created_by',
    why: 'The shared preparation agenda. Read by event, so the row is the co-partner’s and the booked vendor’s too — the author’s uuid goes, the item stays.',
  },
  {
    table: 'event_playlist_picks',
    column: 'created_by_user_id',
    why: 'The couple’s shared playlist. Made nullable by 20271032282809, so it CAN be de-identified in place — the earlier pass excluded it believing it was still NOT NULL.',
  },
  // H4 (2026-09-11) — the ledger's refusal stamps. Plain uuids with NO foreign
  // key, mirroring event_vendor_payments.vendor_confirmed_by, so nothing nulls
  // them on deletion unless erasure does. The row is the COUPLE's record of
  // paying a supplier; deleting it because the supplier's staffer (or the admin
  // who refereed) left would erase the couple's proof of payment.
  // FOLLOW-UPS A (2026-09-11) — the deposit-refusal HISTORY. Plain uuids with no
  // foreign key (the history must outlive its booking), so nothing nulls them
  // on deletion unless erasure does. The row is Setnayan's record of a money
  // dispute between two parties; erasing one party's account removes their
  // stamp, never the record of what was said and how it ended.
  {
    table: 'event_vendor_deposit_refusals',
    column: 'refused_by_user_id',
    why: 'Which supplier-side account refused the deposit. An actor stamp on Setnayan’s dispute history — the stamp goes, the refusal and how it ended stay.',
  },
  {
    table: 'event_vendor_deposit_refusals',
    column: 'dispute_settled_by_user_id',
    why: 'Which Setnayan admin ruled. Same actor-stamp test; the decision itself is also in admin_audit_log.',
  },
  {
    table: 'event_vendor_deposit_refusals',
    column: 'closed_by_user_id',
    why: 'Who ended the refusal (the couple re-sending, the supplier confirming, an admin). An actor stamp; the closure kind stays.',
  },
  {
    table: 'event_vendor_payments',
    column: 'payment_refused_by_user_id',
    why: 'Which supplier-side account said a payment never arrived. An actor stamp on the couple’s own payment record — the stamp goes, the payment and the refusal it describes stay.',
  },
  {
    table: 'event_vendor_payments',
    column: 'payment_dispute_settled_by_user_id',
    why: 'Which Setnayan admin settled the dispute. The permanent history of that decision is admin_audit_log; the stamp on the couple’s row goes with the admin’s account.',
  },
  // Supplier Build 2 lane E (2026-11-08) — a refund a supplier records giving a
  // client money back. Plain uuids, no foreign key, nullable (migration
  // 20271328327292). The row is the shop's record AND the couple's (they read
  // it with their payments); erasing the staffer who typed it must not erase
  // what was given back.
  {
    table: 'event_vendor_refunds',
    column: 'recorded_by_user_id',
    why: 'Which supplier-side account recorded the refund. An actor stamp on a money record both the shop and the couple read — the stamp goes, the refund stays.',
  },
  {
    table: 'event_vendor_refunds',
    column: 'removed_by_user_id',
    why: 'Which supplier-side account took the refund back (swipe-left remove). An actor stamp; the removal time stays.',
  },
  {
    table: 'vendor_reuse_requests',
    column: 'requested_by_user_id',
    why: 'A couple↔vendor re-booking request. Its subjects are the target event and the vendor profile (both CASCADE); this column is only the stamp of who pressed the button, so erasing that person must not delete the vendor’s pending request. Made nullable + ON DELETE SET NULL on 2026-08-04 — it shipped NOT NULL with no foreign key at all, which left a dangling uuid on deletion and stated no verdict for G6 to read. Both consumers use it solely to address a notification and now skip when it is NULL, so an erased person is never emailed.',
  },
  {
    table: 'event_walkthrough_zones',
    column: 'uploaded_by_user_id',
    why: 'Venue walkthrough notes belonging to the event. Deleting them would erase the co-partner’s record of the venue.',
  },
  {
    table: 'editorial_vendor_media',
    column: 'created_by',
    why: 'The vendor shop’s day-of submission must outlive the team member who pressed submit — the same call vendor_profiles makes in keeping the profile shell.',
  },
  {
    table: 'kwento_assignments',
    column: 'assigned_by_user_id',
    why: 'Who handed out a story assignment. The assignment belongs to the event and is read by it.',
  },
  {
    table: 'thread_calls',
    column: 'started_by_user_id',
    why: 'Who opened a call on a shared thread. The call log is the counterparty’s record as much as the subject’s.',
  },
  {
    table: 'meta_ads',
    column: 'created_by',
    why: 'The admin who pressed Create on one of Setnayan\'s own Facebook ads. The ad is the company\'s marketing record and survives; the stamp does not (the FK is also ON DELETE SET NULL).',
  },
  {
    table: 'social_posts',
    column: 'created_by',
    why: 'The staff author of an announcement. The announcement is platform content and survives; the stamp does not.',
  },
  {
    table: 'vendor_change_orders',
    column: 'proposed_by_user_id',
    why: '⚠ NO FK AT ALL — a raw uuid that no ON DELETE clause can ever clear. The change order is the contract record and stays.',
  },
  {
    table: 'vendor_change_orders',
    column: 'acknowledged_by_user_id',
    why: '⚠ NO FK AT ALL, same table, the counter-signature side. Nulled on the same pass.',
  },
  {
    table: 'vendor_payment_asks',
    column: 'asked_by_user_id',
    why: 'Which member of the shop typed "please send ₱X" (S4, 2026-08-28). An ACTOR STAMP by the schema\'s own test — SET NULL + nullable — and no reader selects it: the couple sees the SHOP asking, never a named person. The ask itself is the counterparty\'s record of what they were asked for and stays. Same call as vendor_change_orders.proposed_by_user_id, whose table this one is modelled on.',
  },

  // ── batch 2, settled 2026-08-02 ──────────────────────────────────────────
  // 🔑 THE SCHEMA ITSELF SORTS THESE. Where a column is CASCADE + NOT NULL the
  // row is ABOUT the person (it belongs in SUBJECT_ROW_DELETES); where it is
  // SET NULL + nullable it is an ACTOR STAMP and belongs here. That is the same
  // actor-or-subject test migration 20271032282809 applied to 30 FKs, read back
  // out of tests/db/user-fk-behaviour.generated.txt rather than re-argued.
  {
    table: 'guest_checkins',
    column: 'checked_in_by_user_id',
    why: 'Whoever worked the door. The row’s subject is the arriving GUEST; the couple’s desk list reads it by event, never by its author.',
  },
  {
    table: 'guest_souvenir_claims',
    column: 'claimed_by_user_id',
    why: 'The crew member handing out the souvenir, not the guest receiving it. Same object as a scan_events row with a different noun.',
  },
  {
    table: 'supplier_scan_claims',
    column: 'scanned_by_user_id',
    why: 'The supplier’s crew member who scanned, not the guest whose claim it is. The claim, its number and the count stay; only the scanner’s stamp goes (ON DELETE SET NULL already).',
  },
  {
    table: 'supplier_scan_sessions',
    column: 'opened_by_user_id',
    why: 'The crew member who opened a group shot. The shot, its number and prints stay; only the stamp goes (ON DELETE SET NULL already).',
  },
  {
    table: 'supplier_scan_settings',
    column: 'updated_by_user_id',
    why: 'The shop operator who last flipped a service’s scanner. The shop’s setting stays; only the operator’s stamp goes (ON DELETE SET NULL already).',
  },
  {
    table: 'event_blocked_users',
    column: 'blocked_by_user_id',
    why: 'Who applied the block. The block protects the EVENT and must outlive the organiser who set it, or it silently lifts.',
  },
  {
    table: 'vendor_client_notes',
    column: 'author_user_id',
    why: 'The shop’s working notes on a client. The note belongs to the vendor business and is read by it; only the staff author’s identity goes.',
  },
  {
    table: 'person_connections',
    column: 'created_by_user_id',
    why: 'Who recorded that two people are related. The relationship is the OTHER two people’s, so the edge stays and the recorder’s stamp goes.',
  },
  {
    table: 'vendor_guest_reviews',
    column: 'hidden_by_user_id',
    why: 'The Setnayan admin who hid a guest review (owner ruling A, 6 Nov 2026). SET NULL + nullable ⇒ an actor stamp; the review is the GUEST’s words about a shop, and whether it is hidden is kept by hidden_at, not by who pressed it.',
  },
  {
    table: 'vendor_reviews',
    column: 'couple_user_id',
    why: 'Nulling anonymises the review; deleting it would silently move a vendor’s public star rating, which is a third party’s commercial record erasure does not reach.',
  },
  {
    table: 'event_vendors',
    column: 'lock_requested_by_user_id',
    why: 'Who ASKED the vendor to hold the date (lock handshake, 2026-08-04). SET NULL + nullable ⇒ an actor stamp. The row’s subject is the BOOKING between a couple and a vendor; deleting it because one member of the couple requested the lock would erase the vendor’s commercial record and the other partner’s booking.',
  },
  {
    table: 'event_vendors',
    column: 'lock_answered_by_user_id',
    why: 'The vendor-side twin: whichever team member agreed or declined. Same actor-stamp test, and deleting on it would destroy the couple’s booking because a vendor’s staffer answered it.',
  },
  {
    table: 'person_stewardships',
    column: 'created_by_user_id',
    why: 'Who recorded the stewardship. Deleting on this column would destroy a THIRD PARTY’s stewardship because the subject happened to set it up.',
  },

  // ── batch 3, settled 2026-08-02 · every split is the FK map's own verdict ──
  {
    table: 'event_appointments',
    column: 'proposed_by_user_id',
    why: 'Who proposed the meeting time. Nullable with NO FK, so nothing could ever clear it. The appointment belongs to both parties and is read by event.',
  },
  {
    table: 'feature_reviews',
    column: 'couple_user_id',
    why: 'Nulling anonymises the feedback; the review itself is product data the platform acts on, not a record about the person.',
  },
  {
    table: 'booking_fee_charges',
    column: 'given_back_choice_by',
    why: 'The admin who said what happens to a refunded booking fee (2027-01-02). An admin actor stamp on the shop’s fee record: the stamp goes, the fee and its answer stay.',
  },
  {
    table: 'booking_fee_disputes',
    column: 'opened_by_user_id',
    why: 'The shop account that disputed a booking fee (2026-11-05). The dispute is the SHOP’s record of a fee and Setnayan’s answer — it must survive the person leaving, exactly as the fee it is about does.',
  },
  {
    table: 'booking_fee_disputes',
    column: 'decided_by_user_id',
    why: 'The admin who decided the dispute. An admin actor stamp on the shop’s fee record.',
  },
  {
    table: 'vendor_disputes',
    column: 'opened_by_user_id',
    why: 'Who raised the dispute. The dispute is a two-party record and the vendor’s side of it must survive the complainant leaving.',
  },
  {
    table: 'vendor_correction_requests',
    column: 'requested_by',
    why: 'Who asked for the shop: its owner or a Shop Manager. SET NULL ⇒ actor stamp; the request is the shop’s own record.',
  },
  {
    table: 'vendor_correction_requests',
    column: 'resolved_by',
    why: 'The staff member who resolved it. An admin actor stamp on someone else’s correction request.',
  },
  {
    table: 'vendor_creator_offers',
    column: 'holder_user_id',
    why: 'The member who pays for the offer. SET NULL ⇒ actor stamp; the offer belongs to the store, and its creator side is handled separately below.',
  },
  {
    table: 'vendor_invites',
    column: 'claimed_by_user_id',
    why: 'The vendor who accepted an invitation. SET NULL ⇒ a stamp on the STORE’s invite; the store keeps its record when a staff member leaves.',
  },

  {
    table: 'vendor_team_invites',
    column: 'invited_by',
    why: 'Who asked. A stamp on the SHOP’s invite. Their seat goes with the erasure, and that ends every invite they left waiting (vendor_team_seat_change_ends_invites, migration 20271407231904).',
  },
  {
    table: 'vendor_team_invites',
    column: 'answered_by',
    why: 'Who said yes or no. purge.ts deletes the invites the subject answered before this runs, so nothing is left to null; listed because the column is SET NULL.',
  },

  // ── batch 4, settled 2026-08-02 ──
  {
    table: 'event_work_credits',
    column: 'asked_by',
    why: 'The host who named a shop that worked the event. SET NULL ⇒ actor stamp; the credit belongs to the event and the shop.',
  },
  {
    table: 'event_work_credits',
    column: 'answered_by',
    why: 'Who at the shop answered. SET NULL ⇒ actor stamp; the shop’s answer stays.',
  },
  {
    table: 'event_work_credit_bookings',
    column: 'price_confirmed_by',
    why: 'The host who said yes to a price. SET NULL ⇒ actor stamp on a booking’s money record, which the fee needs.',
  },
  {
    table: 'event_work_credit_bookings',
    column: 'yes_by',
    why: 'Who at the shop registered the booking. SET NULL ⇒ actor stamp; the record belongs to the shop and the event.',
  },
  {
    table: 'event_journey_steps',
    column: 'completed_by',
    why: 'Who ticked a planning step. Twin of event_preparation_items.created_by — the shared journey belongs to the event, the tick’s author does not.',
  },
  {
    table: 'event_meaningful_dates',
    column: 'created_by_user_id',
    why: 'Who added an anniversary or milestone. The date is the couple’s shared record; only the recorder’s identity goes.',
  },
  {
    table: 'proposal_amendments',
    column: 'proposed_by_user_id',
    why: '⚠ NO FK — a raw uuid nothing can clear. Successor table to vendor_change_orders and takes the identical call: the amendment is the contract record and stays.',
  },
  {
    table: 'stewardship_transfers',
    column: 'created_by_user_id',
    why: 'Who recorded the handover. The transfer audit is the ward’s protection and must outlive every party to it.',
  },
  {
    table: 'stewardship_transfers',
    column: 'from_user_id',
    why: 'The outgoing steward. SET NULL ⇒ a party stamp; the purge is subject-scoped, so only the leaver’s own occurrence is cleared and the counterparty’s stays.',
  },
  {
    table: 'stewardship_transfers',
    column: 'to_user_id',
    why: 'The incoming steward, same shape as from_user_id. Nulling one side never touches the other.',
  },

  // ── batch 5, settled 2026-08-02 · mostly STAFF stamps on platform content ──
  {
    table: 'concierge_brain_chunks',
    column: 'last_verified_by_user_id',
    why: 'Which staff member last checked a knowledge-base entry. The entry is Setnayan-authored platform content; only the reviewer’s identity is personal.',
  },
  {
    table: 'concierge_plan_templates',
    column: 'admin_edited_by_user_id',
    why: 'Staff edit stamp on a platform planning template.',
  },
  {
    table: 'concierge_response_cache',
    column: 'admin_edited_by_user_id',
    why: 'Staff edit stamp on a cached answer. The cache row holds no person’s data.',
  },
  {
    table: 'discount_codes',
    column: 'created_by_admin_id',
    why: 'Which admin minted the code. The code is a platform pricing object with no subject.',
  },
  {
    table: 'discount_code_eligible_users',
    column: 'added_by_admin_id',
    why: 'Which admin granted eligibility. ⚠ The row’s own user_id is retained — see PARTIALLY_PURGED; this entry covers only the staff stamp.',
  },
  {
    table: 'event_feature_policy_override',
    column: 'set_by_admin_id',
    why: 'Which admin flipped a per-event feature. The override belongs to the event.',
  },
  {
    table: 'event_inspiration_assets',
    column: 'added_by_user_id',
    why: 'Who pinned an inspiration image. The mood board is the couple’s shared work.',
  },
  // ── final batch, settled 2026-08-02 · closes the 78-table backlog ──
  {
    table: 'photo_delivery_jobs',
    column: 'triggered_by_user_id',
    why: 'Who pressed “Release to Drive”. The job row is about the EVENT — file counters and a status — not about a person.',
  },
  {
    table: 'service_included_templates',
    column: 'updated_by',
    why: 'Which admin last saved one of Setnayan’s starting "What’s included" lists (Quick Forms, migration 20271351904391). Platform content; the list stays, the clerk goes.',
  },
  {
    table: 'form_templates',
    column: 'updated_by',
    why: 'Which admin last saved a "Suggested for your service" form template. Platform content; the template stays, the clerk goes.',
  },
  {
    table: 'platform_compliance_facts',
    column: 'updated_by',
    why: 'Which admin last saved Setnayan’s own DPO/NPC registration facts. A singleton config row with a staff stamp.',
  },
  {
    table: 'platform_expenses',
    column: 'created_by',
    why: 'Which admin logged an internal expense. Setnayan’s own money-out ledger; the entry stays, the clerk goes.',
  },
  {
    table: 'promo_free_windows',
    column: 'created_by',
    why: 'Which admin scheduled a free-services window. Platform promo config.',
  },
  {
    table: 'reveal_studio_config',
    column: 'updated_by_admin_id',
    why: 'Staff stamp on a five-column singleton config row.',
  },
  {
    table: 'setnayan_pay_methods',
    column: 'updated_by_user_id',
    why: 'Which admin last edited a payment-rail row. Every rail is inactive in V1; the config is not a person’s record.',
  },
  {
    table: 'site_widgets',
    column: 'updated_by_admin_id',
    why: 'Staff stamp on a homepage widget slug.',
  },
  {
    table: 'vendor_recommendations',
    column: 'recommended_by_user_id',
    why: 'Who recommended a vendor. The row is ABOUT the vendor; only the authorship is about the subject.',
  },
  {
    table: 'vendor_locked_qr_tokens',
    column: 'claimed_by_user_id',
    why: 'The couple’s “this account consumed the token” stamp. #4032 settled the TOKEN separately — single use is enforced by the claim RPC’s conditional UPDATE, so rotation buys nothing; this covers the identity half it left open.',
  },
  {
    table: 'vendor_review_appeals',
    column: 'decided_by_admin',
    why: 'Which admin ruled on the appeal. A staff stamp; the appeal itself is the reviewer’s and is deleted.',
  },
  {
    table: 'vendor_crew_codes',
    column: 'created_by',
    why: 'Which shop admin issued the crew QR. The QR is the SHOP’s; deleting on this would end every crew pass of a third party.',
  },
  {
    table: 'vendor_crew_passes',
    column: 'decided_by',
    why: 'Which shop admin allowed or removed a crew phone. An actor stamp on the CREW MEMBER’s row; nulling it removes nobody.',
  },
  {
    table: 'vendor_event_access_grants',
    column: 'granted_by',
    why: 'Who issued the access grant. Deleting on this would revoke a THIRD PARTY’s access — the event_delegates lesson.',
  },

  // ── batch 6, settled 2026-08-02 · mostly staff stamps on platform config ──
  {
    table: 'event_schedule_suggestions',
    column: 'resolved_by_user_id',
    why: 'Who accepted or declined a vendor’s timeline suggestion. The couple’s decision stamp; the suggestion itself is handled separately.',
  },
  {
    table: 'feature_policy',
    column: 'updated_by_admin_id',
    why: 'Which admin last changed a feature’s policy. One row per feature slug — platform config with a staff stamp on it.',
  },
  {
    table: 'force_majeure_flags',
    column: 'couple_user_id',
    why: 'Who raised the force-majeure flag. The flag is a two-party dispute record and the vendor’s side must survive.',
  },
  {
    table: 'force_majeure_flags',
    column: 'admin_handler_user_id',
    why: 'Which admin handled it. A staff stamp on the same record.',
  },
  {
    table: 'founder_seats',
    column: 'granted_by',
    why: 'Who granted the seat. An actor stamp — the seat itself is the holder’s and is deleted separately.',
  },
  {
    table: 'homepage_background_videos',
    column: 'updated_by_admin_id',
    why: 'Which admin last swapped a homepage clip. Six seeded rows of marketing config.',
  },
  {
    table: 'shop_papic_wallet_entries',
    column: 'created_by',
    why: 'Who pressed a shop-wallet spend or wrote an admin credit row. The ledger is the SHOP’s money record (owner 2026-10-23, option A) and stays; the stamp goes.',
  },
  {
    table: 'shop_gift_purchases',
    column: 'created_by',
    why: 'Who pressed Buy on a shop’s gift stock. The purchase is the SHOP’s money record and stays; the stamp goes.',
  },
  {
    table: 'shop_gift_stock_entries',
    column: 'created_by',
    why: 'Who caused a gift-stock entry (a buy, a delivery, a reversal). The ledger is the SHOP’s and stays; the stamp goes.',
  },
  {
    table: 'shop_gift_order_lines',
    column: 'created_by',
    why: 'Who pressed Buy now on a gift-store order. The lines are the SHOP’s money record and stay; the stamp goes.',
  },
  {
    table: 'shop_badge_rewards',
    column: 'revoked_by',
    why: 'Which admin took back a shop’s free booking fee (badge rewards, 2026-11-05). The reward is the SHOP’s record and stays — its key keeps the badge step from paying twice; the stamp goes.',
  },
  {
    table: 'hub_music_tracks',
    column: 'created_by',
    why: 'Which admin uploaded an Event Hub music track. The track is Setnayan’s own catalogue and stays; the stamp goes.',
  },
  {
    table: 'manpower_gigs',
    column: 'posted_by_user_id',
    why: 'Who posted the gig. A host↔vendor business record read by both; only the poster’s identity goes.',
  },
  {
    table: 'moodboard_library_assets',
    column: 'uploaded_by',
    why: 'Who contributed an asset to the SHARED platform library. The asset stays for everyone else.',
  },
  {
    table: 'owner_alerts',
    column: 'acknowledged_by',
    why: 'Which staff member acknowledged an internal ops alert. The alert is about the PLATFORM, not a person.',
  },
  {
    table: 'moodboard_part_finalizations',
    column: 'requested_by_user_id',
    why: 'Who asked a supplier to sign off on one part of the Mood Board (MB12). The handshake belongs to the EVENT and to the SUPPLIER, both of whom are still standing after this person leaves — and the row is what freezes that part of the design, so deleting it because the partner who pressed Ask left would silently un-freeze work a supplier is already building against. The uuid is a stamp: selected by no reader, shown in no label, consulted by no RLS policy (the couple-side gate is event_members, the supplier-side gate is current_vendor_event_vendor_ids). Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'moodboard_part_finalizations',
    column: 'answered_by_user_id',
    why: 'Which member of the SUPPLIER’s team agreed to or turned down one part of a design (MB12). The agreement is the shop’s, not the individual’s — the same call editorial_vendor_media.created_by makes — and it is what a couple’s board is frozen against. Deleting it because a staff member left would release a design nobody agreed to release. Nulling de-identifies it at zero cost; the supplier’s own WORDS on a decline live in decline_reason, which is the shop’s statement about the work, not personal data about the leaver.',
  },
  {
    table: 'moodboard_part_finalizations',
    column: 'reopen_requested_by_user_id',
    why: 'Who asked the supplier to re-open a part they had already agreed to (MB12). Same shape as requested_by_user_id: an actor stamp on a row whose subjects are the event and the booking. It is also load-bearing in the other direction — an open re-open request is a question the supplier still owes an answer to, and it must not vanish because the person who asked it deleted their account.',
  },
  {
    table: 'moodboard_part_finalizations',
    column: 'reopen_answered_by_user_id',
    why: 'Which member of the supplier’s team answered a re-open request (MB12). Same call as answered_by_user_id — the answer is the shop’s, and on a YES it is the receipt for a design that was released back to the couple.',
  },
  {
    table: 'event_colour_grants',
    column: 'granted_by_user_id',
    why: 'Which partner flipped ON a supplier’s standing colour access (MB16). The grant belongs to the EVENT and to the BOOKING, both of which are still standing after this person leaves — and it is a LIVE permission a supplier is working under, so deleting it because the partner who pressed the switch left would silently revoke access mid-build with nothing on any screen to explain it. The uuid is a stamp: selected by no reader, shown in no label, consulted by no RLS policy (the gate is colour_access_caller_is_couple → current_couple_event_ids, and the holder’s own gate is current_vendor_event_vendor_ids). Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_colour_grants_coordinator',
    column: 'granted_by_user_id',
    why: 'Same stamp on the coordinator half (MB16). ⚠ NOT the same column as `user_id` beside it — that one IS the subject and is in OWN_ROW_DELETES. This is who GRANTED, on a row about somebody else, so erasing the granter must not take away a coordinator’s live access to a wedding they are still running.',
  },
  {
    table: 'event_colour_changes',
    column: 'actor_user_id',
    why: 'Who changed a colour on somebody’s Mood Board under a standing grant (MB16). 🔑 THE ROW IS THE COUPLE’S RECORD, NOT THE ACTOR’S — it is the entire oversight this mechanism has (there is no per-change approval), and `reject_colour_change` operates on it, so deleting it would take away the couple’s undo for a change that is still live on their board. It is also readable without the uuid: `actor_label` denormalises the shop or person name AS IT READ AT THE TIME, precisely so the log survives the booking being deleted or the person leaving. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_colour_changes',
    column: 'reverted_by_user_id',
    why: 'Which partner rejected a colour change (MB16). An actor stamp on the same couple-owned row. ⚠ Its CHECK is deliberately ONE-DIRECTIONAL (`reverted_by_user_id IS NULL OR reverted_at IS NOT NULL`) rather than a biconditional, precisely so this null lands: a biconditional would make ON DELETE SET NULL behave as RESTRICT and refuse the account deletion outright. A date with no author is the honest record an erased account leaves.',
  },
  {
    table: 'event_inspiration_suggestions',
    column: 'suggested_by_user_id',
    why: 'Which supplier-side account sent a photo suggestion to a couple\u2019s board (2026-10-19, migration 20271279311294). 🔑 THE ROW IS THE COUPLE\u2019S RECORD as much as the shop\u2019s: a kept photo on their board points at it (event_inspiration_assets.from_suggestion_id, ON DELETE CASCADE), so deleting it because the sender left would take a photo off the couple\u2019s board. The credit is `shop_label`, denormalised as it read, never this uuid; no screen and no RLS policy reads it (the gates are current_couple_event_ids / current_vendor_event_vendor_ids). Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_inspiration_suggestions',
    column: 'decided_by_user_id',
    why: 'Which partner pressed Keep / No thanks on a supplier\u2019s photo (or which supplier account withdrew it). An actor stamp on the same row; the decision (state, decided_at) stays and the stamp goes. No CHECK pairs it with anything, so the SET NULL lands. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_mood_board_changes',
    column: 'actor_user_id',
    why: 'Who changed a couple\u2019s Mood Board photos under Mood Board Edit (2026-10-30, migration 20271299051148). 🔑 THE ROW IS THE COUPLE\u2019S RECORD, NOT THE ACTOR\u2019S \u2014 the same shape as event_colour_changes: it is the owners\u2019 24-hour Undo for a change still live on their board, so deleting it because the coordinator left would take the Undo away. Readable without the uuid: `actor_label` denormalises the role and name AS IT READ. The trigger only matches an OPEN change by this uuid for 5 minutes; a NULL just means a later write opens a new change. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_mood_board_changes',
    column: 'undone_by_user_id',
    why: 'Which owner pressed Undo on a Mood Board change (2026-10-30). An actor stamp on the same couple-owned row; `undone_at` stays and the stamp goes. No CHECK pairs it with anything, so the SET NULL lands. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_date_change_requests',
    column: 'asked_by_user_id',
    why: 'Which partner pressed "Ask them to move or unlock?" (the clashing-date flow, 2026-10-01). The REQUEST belongs to the EVENT and is answered by its booked suppliers: a still-open one is what their Move / Unlock card and the couple\u2019s Home card stand on, so deleting it because one partner left would silently withdraw an ask other people are mid-way through answering. The uuid is a stamp read by no screen and no RLS policy (the gate is current_couple_event_ids()). Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'papic_guest_share_choices',
    column: 'answered_by_user_id',
    why: 'Which signed-in account pressed an answer to \u201cCan the hosts feature your shots?\u201d (Papic, 2026-12-05). The ANSWER is the GUEST\u2019s consent record (keyed to guest_id, which goes with the guest) and is what keeps that guest\u2019s shots private or featurable, so the row stays and the stamp goes. The table is append-only, and its trigger allows exactly this one change (the stamp to NULL). Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_date_change_answers',
    column: 'answered_by_user_id',
    why: 'Which person pressed Move / Unlock (a supplier\u2019s team member) or Drop (a partner) on a date change. An actor stamp on a row that is the BOOKING\u2019s record of what was decided — and an Unlock or Drop may point at an open admin money case (money_flag_id) that is settled from it — so the row stays and the stamp goes. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_egift_methods',
    column: 'created_by_user_id',
    why: '⚠ This stamp records WHO FIRST PRESSED ADD, not whose account it is — the update path rewrites the handle and account name but never this column. So a row now holding the OTHER partner’s GCash number still carries the leaver’s uuid. Nulling is the only safe move; see PARTIALLY_PURGED for what is deliberately retained.',
  },
  {
    table: 'event_egift_method_stamps',
    column: 'added_by_user_id',
    why: 'Who added a way to give, written by the database (2026-12-26); the E-Gifts page says it under the method (2027-01-01). The method belongs to the EVENT and outlives the person who typed it, so the row stays and the stamp goes. Nullable with ON DELETE SET NULL from the day it shipped.',
  },
  {
    table: 'event_egift_method_stamps',
    column: 'changed_by_user_id',
    why: 'Who last changed a way to give. Same row and same call as added_by_user_id above.',
  },
  {
    table: 'event_wish_items',
    column: 'created_by_user_id',
    why: 'Which host pressed "Add an item" on the E-Gifts wish list (2026-10-08). The wish belongs to the EVENT — it is the couple’s shared list, guests may already have sent toward it, and its gift records hang off it — so deleting it because one partner or a co-host left would take a wish, and the meter guests are filling, away from the people still standing. Same stamp, same call as event_egift_methods beside it: selected by no reader, shown in no label, consulted by no RLS policy (the gate is the moderators / couple-member predicate). Nullable with ON DELETE SET NULL from the day it shipped. ⚠ Its sibling event_gift_records carries NO account column at all — a giver is a guest row plus the name they typed — so this detector cannot see it; what a guest wrote there is the couple’s record of a gift and is not touched by this rule.',
  },
  {
    table: 'vendor_invites',
    column: 'invited_by_user_id',
    why: 'Who tapped "Invite to Setnayan". MOVED here from SUBJECT_ROW_DELETES by owner ruling 2026-09-06, together with migration 20271210831005 which made the column nullable + SET NULL. The old reason read "CASCADE + NOT NULL — the schema’s own verdict that an invitation dies with whoever sent it", which argued FROM the constraint to the disposition and so could never notice the constraint was wrong. It was: the row is a LIVE CLAIM CREDENTIAL held by the INVITEE and carrying THEIR email, so deleting it kills a claim link a supplier is holding and applyClaimAutoLink answers INVITE_NOT_FOUND to somebody who did nothing. The invitee’s email is third-party data this file already excludes from erasure elsewhere. The sender is de-identified either way; the delete only added a second victim. Its sibling claimed_by_user_id was already nulled here, so the table now treats both stamps alike.',
  },
  {
    table: 'vendor_lock_proposals',
    column: 'proposed_by_user_id',
    why: 'The coordinator who raised a lock proposal. MOVED here from SUBJECT_ROW_DELETES by owner ruling 2026-09-06, with migration 20271210831005. The old reason called it "a proposal the subject personally raised" and leaned on NOT NULL + CASCADE being "the schema’s own answer" — the same circular step. The row is ADDRESSED TO THE COUPLE ("your coordinator wants to lock vendor X — confirm or dismiss") and a pending one is the ONLY thing that renders their confirm strip, so deleting it removes a live decision from their dashboard for a reason that has nothing to do with them. Nulling keeps the decision theirs and still de-identifies the coordinator.',
  },
  {
    table: 'comp_grants',
    column: 'granted_by',
    why: 'The ADMIN who issued a comp. Added 2026-09-06 to close a gap this file had left open: the FK became ON DELETE SET NULL that morning (migration 20271208517365), but erasure ANONYMIZES IN PLACE and issues no delete, so the FK never fires on this path and the erased admin\u2019s uuid simply stayed. 🔑 A DELETE RULE AND AN ERASURE RULE ARE TWO DIFFERENT MECHANISMS AND YOU NEED BOTH — fixing one and calling it done is how the residual survived the morning it was created. The ROW is retained on the lawful-retention basis (financial record of a waived charge), so this is a column null, not a delete; the same shape as discount_code_eligible_users, where the staff stamp goes and the commercial concession stays.',
  },
  {
    table: 'comp_grants',
    column: 'approved_by',
    why: 'The SECOND admin on a comp, where one was required. Nulled alongside granted_by for the same reason and in the same commit — clearing one admin\u2019s identity while keeping the other\u2019s would be a half-fix that reads as a decision. Already ON DELETE SET NULL since the table shipped; this is the erasure half.',
  },
  {
    table: 'vendor_admin_motions',
    column: 'proposed_by',
    why: 'Who RAISED a motion to demote or remove another vendor admin. Owner ruling 2026-09-06, answering the DPO question this file had carried open: clear it. The motion’s value is the DECISION and the VOTES, not who raised it, and the target’s record survives either way — so retaining an erased person’s uuid buys nothing and costs a residual. The row itself must NOT be deleted: vendor_admin_motion_votes.motion_id CASCADEs off it, so deleting the motion would destroy OTHER admins’ votes (the event_delegates over-deletion in a different suit). Migration 20271210831005 made the column nullable + SET NULL, which handles a hard DELETE; this entry is what handles an ERASURE, which anonymizes in place and issues no delete. Both halves are needed — the FK alone never fires on the erasure path.',
  },
  // Supplier Build 3 · lane B (2026-11-09) — two actor stamps on records other people read.
  {
    table: 'booking_changes',
    column: 'changed_by',
    why: 'Who moved a booking value (the date, the guest count, a call time, a meeting time). A plain uuid with NO foreign key, the event_vendor_refunds.recorded_by_user_id shape (migration 20271329937802 says so). The row is the event\u2019s and its suppliers\u2019 shared history of what changed — the stamp goes, the change stays.',
  },
  // Supplier Build 3 · lane C (2026-11-09) — the ask for a change (migration 20271332041210).
  // Ending a paid booking (30 Dec 2026, migration 20271417500482).
  {
    table: 'booking_end_asks',
    column: 'asked_by',
    why: 'Who asked to end a booking. The ask belongs to the event and the shop, who both read it; the stamp goes, the ask stays.',
  },
  {
    table: 'booking_end_asks',
    column: 'refused_by',
    why: 'Who did not agree to end the booking. Same record: the stamp goes, the answer stays for the other side.',
  },
  {
    table: 'booking_end_asks',
    column: 'closed_by',
    why: 'Who agreed, took the ask back or decided on it. Same record: the stamp goes, how it ended stays.',
  },
  {
    table: 'booking_refund_question_answers',
    column: 'answered_by',
    why: 'Which member of the shop said that a refunded booking stands. The shop’s own answer: the stamp goes, the answer stays.',
  },
  {
    table: 'booking_change_asks',
    column: 'asked_by',
    why: 'Which host or coordinator asked the supplier to change a quote, a plan or a form. A plain uuid with NO foreign key (the booking_changes.changed_by shape). The ask is the chat\u2019s shared record of what was asked and answered — the stamp goes, the ask and its answer stay.',
  },
  {
    table: 'booking_change_asks',
    column: 'answered_by',
    why: 'Which member of the shop answered the ask (revised / declined). Same shape and reason as asked_by: nulled in place, the answer stays for the hosts who read it.',
  },
  {
    table: 'chat_thread_members',
    column: 'added_by_user_id',
    why: 'Which host seated ANOTHER host in a supplier conversation (migration 20271330575424). The row is the other host\u2019s seat — deleting it would throw them out of the conversation because the person who added them left. ON DELETE SET NULL covers a hard delete; erasure anonymizes in place and issues none, so this is the erasure half.',
  },
  // Round 2 (migration 20271332497337) — a decision topic is the CONVERSATION's: either side closes it, anyone reopens.
  {
    table: 'chat_decision_topics',
    column: 'opened_by_user_id',
    why: 'Who pinned a decision topic in a supplier conversation. The topic (its title, open / closed) is the whole chat\u2019s shared record — the other side still needs it settled — so the stamp goes and the topic stays. ON DELETE SET NULL covers a hard delete; this is the erasure half.',
  },
  {
    table: 'chat_decision_topics',
    column: 'closed_by_user_id',
    why: 'Who closed a decision topic. Same call as opened_by_user_id: the shared topic stays, the actor stamp goes.',
  },
  // 🗳 2026-11-11 (migration 20271338412990) — filing a message under a decision, and the chat's Poll card.
  {
    table: 'chat_decision_messages',
    column: 'added_by_user_id',
    why: 'Who filed a message under a decision topic. The filing is the whole chat\u2019s shared record (either side reads, moves and removes it) and the message itself is its sender\u2019s, so the stamp goes and the filing stays. ON DELETE SET NULL covers a hard delete; this is the erasure half.',
  },
  {
    table: 'chat_polls',
    column: 'asked_by_user_id',
    why: 'Who asked a poll in a supplier conversation. The poll (question, choices, counts, the decision it was saved as) is the conversation\u2019s shared record — the other side voted on it — so the asker stamp goes and the poll stays. Same call as chat_decision_topics.opened_by_user_id.',
  },
  {
    table: 'chat_polls',
    column: 'closed_by_user_id',
    why: 'Who closed a poll. Same call as asked_by_user_id: the shared poll stays, the actor stamp goes.',
  },
] as const;

/**
 * Rows whose whole reason for existing is the subject, keyed by a column the
 * generic OWN_ROW_DELETES list cannot express (a non-`user_id` name, or no FK).
 * Deleting the row IS the erasure here — keeping it would be keeping a dossier
 * on someone who asked to be forgotten.
 */
export const SUBJECT_ROW_DELETES: ReadonlyArray<{
  table: string;
  column: string;
  why: string;
}> = [
  {
    table: 'supplier_shot_cameras',
    column: 'user_id',
    why: '📸 CASCADE + NOT NULL — which Papic camera this crew member held for their shop at one event (migration 20271410469023). It is their right to shoot, so it goes with them; the photos they took, the shot and the shop’s wallet lines stay.',
  },
  {
    table: 'vendor_offline_devices',
    column: 'member_user_id',
    why: '🔳 NOT NULL, no FK — one member\u2019s phone key for offline client QR codes (the public half only) and when that phone was last seen (supplier offline engine, migration 20271377622517). It is about that person\u2019s phone; it goes with them (its code uses go with it, by CASCADE), and the shop\u2019s calendar entries stay.',
  },
  {
    table: 'vendor_offline_code_uses',
    column: 'member_user_id',
    why: '🔳 NOT NULL, no FK — which member\u2019s phone made an offline client QR that was used (migration 20271377622517). The schedule entry it made stays on the shop\u2019s calendar; this record of whose phone it was goes with them.',
  },
  {
    table: 'vendor_offline_holds',
    column: 'member_user_id',
    why: '📅 NOT NULL, no FK — one member\u2019s expo-mode date claim (migration 20271377622517). It only says that person is handling those dates; it goes with them and the dates open for the team.',
  },
  {
    table: 'vendor_offline_writes',
    column: 'member_user_id',
    why: '📶 NOT NULL, no FK — one member\u2019s record of each change made offline and its answer (the idempotency ledger, migration 20271377622517). The changes themselves live on the shop\u2019s rows; this log of what that person\u2019s phone sent goes with them.',
  },
  {
    table: 'admin_focus_put_offs',
    column: 'user_id',
    why: '⏭ CASCADE + NOT NULL — one admin\u2019s own "Do it tomorrow" on their Focus list (Today v3 part 4, migration 20271355036188). It is about that admin\u2019s day and nobody else reads it; it goes with them, and the item stays in every other admin\u2019s Focus.',
  },
  {
    table: 'event_today_put_offs',
    column: 'user_id',
    why: '⏭ CASCADE + NOT NULL — one person\u2019s own "Do it tomorrow" on an event\u2019s Today (Event Today, Focus shape, migration 20271356173915). It is about that person\u2019s day and nobody else reads it; it goes with them, and the task stays on every other host\u2019s Today.',
  },
  {
    table: 'chat_poll_votes',
    column: 'voter_user_id',
    why: '🗳 CASCADE + NOT NULL — a vote is this person\u2019s own pick on a chat poll (migration 20271338412990). It goes with them; the poll and the other side\u2019s votes stay.',
  },
  {
    table: 'couple_photo_shares',
    column: 'shared_by_user_id',
    why: '📸 The subject’s consent and credit line for THEIR OWN photo on a supplier’s service card (#7089) — CASCADE + NOT NULL: the row is about them. Before the row goes, purge.ts deletes each share’s FROZEN COPY (couple-looks/<share_id>/… in whichever bucket its audience put it) through the cleanup executor, scoped to that share’s folder; the photo then leaves every card at once. A share SENT TO the subject’s shop is the COUPLE’s, so it is withdrawn and its copy deleted, not erased (purge.ts, same step).',
  },
  {
    table: 'vendor_feature_recommendations',
    column: 'recommended_by_user_id',
    why: '⚠ NOT NULL with NO FK — nothing can null it and nothing would cascade it. The row is the subject’s own suggestion, authored by them and about their own opinion.',
  },
  {
    table: 'vendor_web_dossiers',
    column: 'requested_by',
    why: 'A verbatim snapshot of the subject’s own vendor profile, taken at their request. The row is ABOUT them, so it goes with them.',
  },
  {
    table: 'person_stewardships',
    column: 'steward_user_id',
    why: 'CASCADE + NOT NULL — the row records that THIS person stewards someone. The ward’s own record lives on people.claimed_by_user_id and is untouched; the transfer audit survives via ON DELETE SET NULL.',
  },

  // ── batch 3 · every one of these is CASCADE + NOT NULL, or has no FK at all ──
  {
    table: 'creator_chapters',
    column: 'user_id',
    why: 'CASCADE + NOT NULL. A creator chapter is the subject’s own body of work on the platform.',
  },
  {
    table: 'creator_chapter_replies',
    column: 'user_id',
    why: 'CASCADE + NOT NULL. A reply under an article (Build 2, 2026-11-17) is the subject’s own words; it goes with the account. The article it answered stays, its other replies stay.',
  },
  {
    table: 'article_helpful_votes',
    column: 'user_id',
    why: '⬆ CASCADE + NOT NULL — a Helpful vote is this person\u2019s own pick on an article or a reply (Articles Stage 2, migration 20271380934589). It goes with them; the score drops by one and the post stays.',
  },
  {
    table: 'article_space_follows',
    column: 'user_id',
    why: '🧭 CASCADE + NOT NULL — which Articles spaces this person follows (Articles Stage 3, migration 20271381628477). It is about their own feed and nobody else reads it; it goes with them.',
  },
  {
    table: 'article_reply_email_optins',
    column: 'user_id',
    why: '📧 CASCADE (the primary key) — this person\u2019s own "Email me too" on Articles replies (Articles Stage 4, migration 20271382571649). Nobody else reads it; it goes with them.',
  },
  {
    table: 'article_poll_votes',
    column: 'user_id',
    why: '📊 CASCADE + NOT NULL — this person\u2019s own vote on an Articles poll (Articles Stage 5, migration 20271382968264). Nobody reads who voted; it goes with them and the percent moves by one.',
  },
  {
    table: 'shoe_client_feet',
    column: 'user_id',
    why: '👟 CASCADE (the primary key) — this person\u2019s own kept foot measurements, kept only because they ticked "Keep my feet" (Shoe Maker, migration 20271387876315). Nobody else reads it (a shop sees feet only inside a design sent to it); it goes with them.',
  },
  {
    table: 'lead_token_holds',
    column: 'holder_user_id',
    why: 'CASCADE + NOT NULL. A hold the subject personally placed; it expires on its own and holds no counterparty record.',
  },
  {
    table: 'vendor_date_waitlist',
    column: 'user_id',
    why: 'CASCADE + NOT NULL. The subject asked to be told when a date frees up — a standing request to CONTACT them, which must not outlive the account. Leaving it would email an erased person.',
  },
  {
    table: 'vendor_creator_offers',
    column: 'creator_user_id',
    why: 'CASCADE + NOT NULL — the offer is addressed TO this creator, so the row is about them. Its holder side is an actor stamp and is nulled instead.',
  },
  {
    table: 'coordinator_broadcasts',
    column: 'sender_user_id',
    why: '⚠ NOT NULL with NO FK — nulling is impossible (Postgres rejects it and voids the whole statement) and nothing would cascade. The row is 1–500 chars of prose the subject typed to the couple’s guests on a day now long past; same call as chat_messages, where authored prose goes and the thread stays.',
  },

  // ── batch 4, settled 2026-08-02 ──
  {
    table: 'event_vendor_working_notes',
    column: 'author_user_id',
    why: '⚠ NOT NULL with NO FK — nulling would be rejected and would void the statement. The row is free prose the subject wrote about a booking; same call as chat_messages and coordinator_broadcasts.',
  },
  {
    table: 'papic_free_grant_claims',
    column: 'user_id',
    why: 'CASCADE + PRIMARY KEY (so NOT NULL) — the schema\u2019s own verdict that the row dies with the account, and it is strictly 1:1 with the subject: the single fact that THIS account has used its one free Papic pool grant. Nobody else is a data subject of it. \u26a0 The consequence is deliberate and worth stating: erasing an account also erases the claim, so a re-signup starts fresh. That is the correct trade \u2014 retaining a row keyed to an erased person to deny them 50 credits later would be retaining personal data to their detriment, which is what RA 10173 forbids. The cheap reset this replaced (deleting your own event_members row, 2026-09-05) cost nothing; this one costs the whole account.',
  },
  {
    table: 'referral_codes',
    column: 'owner_user_id',
    why: 'CASCADE + NOT NULL, and UNIQUE — one code per account, so the row is strictly 1:1 with the subject and co-owned by nobody.',
  },
  {
    table: 'referral_redemptions',
    column: 'referred_user_id',
    why: 'CASCADE + NOT NULL. The row cannot exist without both parties, and the schema says it dies with either.',
  },
  {
    table: 'referral_redemptions',
    column: 'referrer_user_id',
    why: 'CASCADE + NOT NULL, the other side of the same row. Both are subject columns; neither could be nulled even as a fallback.',
  },
  {
    table: 'vendor_admin_motion_votes',
    column: 'voter_user_id',
    why: 'CASCADE + NOT NULL, and half the PRIMARY KEY — a row IS one named person’s single ballot, with no shared payload in it.',
  },
  // ── final batch ──
  {
    table: 'vendor_team_members',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — the row IS this person’s seat in a store, and a seat is a credential that must not outlive the account. ⚠ Collides with the open VENDOR_LAST_ADMIN question: a store whose only admin leaves. That is a product decision about the STORE, not a reason to keep a departed person’s access.',
  },
  {
    table: 'vendor_member_token_wallets',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a personal, non-transferable balance mixing purchases, admin comps and escrow refunds. An earlier pass called it “lawful retention (a token purchase)” and was refuted: the money history lives in vendor_token_purchases and the redemption logs, which are untouched.',
  },
  {
    table: 'vendor_review_appeals',
    column: 'reviewer_user_id',
    why: 'CASCADE + NOT NULL — the appeal is a dossier about this reviewer’s own review. Nulling is impossible and would void the statement.',
  },
  {
    table: 'vendor_crew_passes',
    column: 'crew_user_id',
    why: 'CASCADE + NOT NULL — the row is THIS person’s crew pass for one event (the name they typed, their role). Its decided_by side is an actor stamp and is nulled instead.',
  },
  {
    table: 'vendor_event_access_grants',
    column: 'grantee_user_id',
    why: 'CASCADE + NOT NULL — the row is THIS person’s access to an event. Its granted_by side is an actor stamp and is nulled instead, so nobody else loses access.',
  },

  // ── batch 6 ──
  {
    table: 'event_schedule_suggestions',
    column: 'suggested_by_user_id',
    why: '⚠ NOT NULL with NO FK — nulling is rejected and would void the statement. The row is the vendor’s own proposal; its resolution stamp is nulled instead, so the couple’s decision record is not disturbed.',
  },
  {
    table: 'founder_seats',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a founder seat is a per-person entitlement, not config. The row is the record that THIS person holds one.',
  },
  /*
    ⚠ `founder_time_log` WAS HERE AND IS DELIBERATELY REMOVED — the TABLE
    itself was dropped 2026-09-19 (S40 orphan sweep: 0 rows, no dashboard ever
    shipped in the 4 months since it was created, migration 20271233873951).

    🔑 THIS LIST IS EXECUTABLE, SAME REASON AS THE `calendar_feed_tokens` NOTE
    ABOVE. `erasure/purge.ts` issues a real `.delete().eq(column, userId)` for
    every row in it; against a dropped table PostgREST errors and `step()`
    stamps a permanent, meaningless FAILURE onto the audit trail instead of
    throwing. `coverage-guardrail.test.ts` KEEPS an annotated entry for this
    table (its parser unions every historical CREATE TABLE and never reads
    DROP TABLE), for the same reason `calendar_feed_tokens` does there.
  */
  {
    table: 'community_members',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a membership row is the record of THIS person belonging to a community.',
  },
  {
    table: 'chat_message_hearts',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a ♥ is this person\u2019s own act on a message (THE ONE BUILD, 2026-11-08). It goes with them; the message it was on stays its sender\u2019s.',
  },
  {
    table: 'samahan_messages',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a message is the person\u2019s own words in a group they chose to join. Mirrors chat_messages authored-body erasure; the soft `deleted_at` take-down is a PRODUCT act, not an erasure one, so erasure deletes the row outright rather than trusting a flag readers filter on.',
  },
  {
    table: 'samahan_stories',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — a story is the subject\u2019s own clip, already 24-hour-ephemeral by design. \u26a0 The R2 objects (clip + poster) are named by NOTHING but the row, so purgeSamahanStories (purge.ts) hands them to storage BEFORE this generic row delete runs — the loop then no-ops. Do not reorder it after purgeUserOwnedRecords.',
  },
  {
    table: 'coordinator_feature_recommendations',
    column: 'recommended_by_user_id',
    why: '⚠ NOT NULL with NO FK — nulling is rejected by Postgres and would void the whole statement, and no clause could ever clear it. The row is the subject’s own suggestion.',
  },
  {
    table: 'vendor_admin_motions',
    column: 'target_user_id',
    why: 'CASCADE + NOT NULL — the motion is ABOUT this person’s admin standing. ⚠ DELIBERATELY NOT proposed_by, which is also CASCADE + NOT NULL: deleting a motion because the subject PROPOSED it would destroy a governance record about a THIRD PARTY. The cost is recorded honestly — see the residual note below.',
  },
] as const;

/**
 * ⚠ RESIDUAL, KNOWN AND ACCEPTED: `vendor_admin_motions.proposed_by`.
 *
 * It WAS CASCADE + NOT NULL like `target_user_id`, so the schema's own verdict
 * read as "the motion dies with its proposer too". We deliberately did NOT
 * delete on it, because a motion is a governance record ABOUT its target —
 * removing it because the PROPOSER left would erase a third party's record of a
 * demotion that happened. That is the `event_delegates` over-deletion in a
 * different suit.
 *
 * ✅ THE SCHEMA NOW AGREES, AND THE HARDER HALF OF THAT WAS NOT THE UUID.
 * Migration 20271210831005 converted `proposed_by` to SET NULL + nullable, on
 * the argument that `vendor_admin_motion_votes.motion_id` CASCADEs off the
 * motion — so a hard delete of the proposer destroyed OTHER admins' votes, not
 * merely the proposer's stamp.
 *
 * ⚠ BUT THE RESIDUAL BELOW IS NOT CLEARED BY THAT, AND MUST NOT BE READ AS IF
 * IT WERE. `ON DELETE SET NULL` fires on DELETE only. RA 10173 erasure
 * anonymizes IN PLACE and issues no delete (`purge.ts` goes through
 * `auth.admin.updateUserById`), so the FK never fires on the erasure path and
 * the subject's uuid still sits in `proposed_by` afterwards. What changed is
 * that nulling is now POSSIBLE — the technical excuse is gone, the decision is
 * not. Clearing it for real means an `AUTHOR_UUID_NULLS` entry, and that is the
 * product/DPO call the `why` below still asks for.
 *
 * Written down rather than quietly picked, because a silent residual is how the
 * first 78 got classified wrong.
 */
export const KNOWN_RESIDUAL_SUBJECT_UUIDS: ReadonlyArray<{ column: string; why: string }> = [
  // EMPTY, and that is the point: the one entry this list ever held
  // (`vendor_admin_motions.proposed_by`) was RESOLVED on 2026-09-06 rather than
  // re-explained. The schema half landed in migration 20271210831005 (nullable +
  // SET NULL, so a hard delete clears the stamp instead of destroying other
  // admins' votes) and the erasure half is now an AUTHOR_UUID_NULLS entry, which
  // is what actually fires on an anonymize-in-place request.
  //
  // Keep it empty rather than deleting the export: a residual that nobody has
  // anywhere to write down is a residual that goes unwritten, and this file's
  // own note says a silent residual is how the first 78 got classified wrong.
] as const;

/**
 * `public.vendor_verification_applications` — the government-ID payload.
 *
 * ── WHY THIS TABLE HAD NO ERASURE CODE AT ALL ───────────────────────────────
 * `doc_uploads` (JSONB) is where a vendor's uploaded GOVERNMENT ID, DTI/SEC
 * certificate, BIR 2303 and Mayor's Permit land — the heaviest identity
 * documents anywhere in the product — in the PRIVATE `setnayan-vendor-verification`
 * bucket. Account deletion never touched it, and could not be made to notice:
 * the table is keyed by `vendor_profile_id`, its only `*_user_id` column is
 * `admin_user_id` (a STAFF actor, which the guardrail's detector correctly
 * ignores), so `coverage-guardrail.test.ts`'s "unclassified subject-bearing
 * table" check was STRUCTURALLY incapable of ever flagging it. It is now pinned
 * in that file's `PURGED_WITHOUT_SUBJECT_COLUMN` so the blind spot stays counted
 * rather than being mistaken for coverage.
 *
 * ── WHY SCRUB THE JSONB RATHER THAN DELETE THE ROW ──────────────────────────
 * The row is also the verification DECISION record — `admin_user_id`,
 * `decision`, `decision_reason`, `decided_at`, the SLA timestamps. Deleting it
 * would destroy an admin accountability trail (the same reason
 * `vendor_verifications` sits in DELIBERATE_EXCLUSIONS), and it would do so to
 * satisfy a request that only concerns the documents. So: the documents go, the
 * decision stays. Identical shape to the `vendor_profiles` call — scrub the PII,
 * keep the shell.
 *
 * `docs_complete` is reset alongside because it is a cached derivative of
 * `doc_uploads`; leaving it TRUE over an empty map would put the application in
 * the admin's "ready to review" queue with nothing to review.
 */
export const VENDOR_VERIFICATION_DOC_SCRUB = {
  doc_uploads: {} as unknown as null,
  docs_complete: false,
} as const;

/**
 * Pull every R2 object reference out of a `doc_uploads` JSONB value.
 *
 * ── WHY A RECURSIVE WALK AND NOT A KNOWN-KEY LOOKUP ─────────────────────────
 * `DocUpload` (lib/vendor-verification.ts) is a SEVEN-MEMBER UNION and the shape
 * differs per slot: most slots are `{ r2_key, uploaded_at, notes }`, but
 * `portfolio_samples` is an ARRAY of `{ r2_key }`, `client_references` is an
 * array of structured objects, `social_media` is an open platform→link map with
 * an index signature, and `government_id` carries third-party verification ids.
 * Reading one fixed key off the top level would silently miss the array slots —
 * and a missed ref means the government ID stays in R2 with the row that named
 * it wiped, i.e. unreachable-but-retained, the worst of both outcomes (the same
 * failure the chat-attachment purge exists to avoid).
 *
 * So the walk is shape-agnostic: recurse the whole value and collect any string
 * that is an `r2://bucket/key` ref, whatever key or nesting depth it sits at.
 * That fails SAFE as the union grows — a slot shape added next year is covered
 * on the day it ships. Non-R2 strings (social links, Veriff session ids, ISO
 * timestamps) are ignored, and the storage adapter is the final arbiter of what
 * is deletable anyway.
 *
 * Deduplicated and depth-capped; defensive about shape because this is erasure
 * and a purge that throws on a malformed row is a purge that doesn't happen.
 */
export function collectStoredAssetRefs(raw: unknown, maxDepth = 8): string[] {
  const found = new Set<string>();
  const walk = (value: unknown, depth: number): void => {
    if (depth > maxDepth || value === null || value === undefined) return;
    if (typeof value === 'string') {
      if (value.startsWith('r2://') && value.length > 'r2://'.length) found.add(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const v of value) walk(v, depth + 1);
      return;
    }
    if (typeof value === 'object') {
      for (const v of Object.values(value as Record<string, unknown>)) walk(v, depth + 1);
    }
  };
  walk(raw, 0);
  return [...found];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3 · Whole-row deletes, keyed by the subject's own FK
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tables where the subject's rows are DELETED outright, keyed by the named
 * column. Every one is reachable only as the subject's own data.
 *
 * ── WHY THESE ROWS SURVIVED UNTIL NOW ───────────────────────────────────────
 * They were never "not covered" by choice. `eraseUserAccount` stopped issuing
 * `auth.admin.deleteUser` (it threw for any account with activity — see its
 * docstring), and with it the ~60 `ON DELETE CASCADE` foreign keys to
 * auth.users / public.users stopped firing. Nothing replaced them, and the
 * docstring recorded the RESTRICT-FK motivation without noting that the switch
 * also disarmed every CASCADE. This list restores the cleanup for the subset
 * that is unambiguously the subject's own personal data with no retention,
 * audit or shared-record role.
 *
 * Everything NOT here is either in DELIBERATE_EXCLUSIONS or KNOWN_GAPS below.
 */
/**
 * SEATS LEFT PERMANENTLY TAKEN BY A GHOST — and why freeing them REQUIRES
 * rotating the token in the same statement.
 *
 * ── THE DEFECT ─────────────────────────────────────────────────────────────
 * Erasure names neither of these tables (verified — they had zero references
 * in this file), so `claimer_user_id` survives as a dangling uuid pointing at
 * a deleted account. Both claim paths refuse a row that already has a claimer:
 *
 *     if (seat.claimer_user_id) return 'taken';     // app/papic/actions.ts
 *     if (cam.claimer_user_id)  return 'taken';     // app/panood/actions.ts
 *
 * So the couple paid for a Papic seat that NOBODY can ever claim again. It is
 * held by someone who no longer exists, and RA 10173 obliges us to clear that
 * reference regardless.
 *
 * ── ⚠ WHY THE OBVIOUS FIX IS THE ACTUAL SECURITY DEFECT ────────────────────
 * Nulling `claimer_user_id` alone — the one-line fix, and what every other
 * construct in this file would do — flips the row back to `claimable`. The
 * erased person's QR is still printed and still in their hands, and it points
 * at this exact token. Freeing the seat WITHOUT rotating hands it back to them.
 *
 * The rotation is therefore not the fix. It is the PRECONDITION that makes the
 * fix safe, and the two must land in one statement or the row is briefly a live
 * door. That is why this is neither a null-map nor a row-delete.
 *
 * ⚠ THE TOKEN IS REPLACED, NOT NULLED. Nulling leaves a seat that can never be
 * re-issued, and `claim_qr_token` is NOT NULL on both tables, so it would throw.
 * `reissuePanoodCameraToken()` (lib/panood-camera-seats.ts) already did exactly
 * this pairing for one table; this puts it on the erasure path, where it was
 * missing.
 *
 * ── WHY ONLY TWO TABLES ────────────────────────────────────────────────────
 * `vendor_invites` and `vendor_locked_qr_tokens` carry claim tokens too and were
 * in the first draft. They are excluded for DIFFERENT reasons, and an earlier
 * version of this comment gave a wrong one for both — see the PR.
 *
 * `vendor_locked_qr_tokens` — SETTLED. Single-use is enforced by the conditional
 * `UPDATE … WHERE token = p_token AND status = 'pending'` inside
 * `vendor_claim_locked_qr` (20270427212060), so a claimed token cannot re-grant
 * the entitlement to any bearer no matter who holds it. Rotation buys nothing.
 * (`page.tsx:94`'s status check is real but is only ONE of four token-keyed
 * readers — it was never what made the token safe.)
 *
 * `vendor_invites` — UNRESOLVED, deliberately out of scope here. A claimed
 * invite token is NOT dead: `resolveClaimContextForService`
 * (lib/vendor-claim-link.server.ts) takes a claimed token as its INTENDED input and
 * returns the couple's `coupleDisplayName` through the RLS-bypassing admin
 * client. So a residual credential does survive erasure. It is left alone
 * because rotating it changes the guided first-service flow, which is a product
 * decision and not this change's to make — and because clearing
 * `claimed_by_user_id`, which the first draft did, would not have closed it
 * anyway while breaking the vendor's "Already locked in" branch and orphaning
 * `claimed_event_id`.
 *
 * ⚠ THE DATABASE CAN PERFORM THE UNCLAIM WITHOUT US. `paparazzi_seats
 * .claimer_user_id` is `REFERENCES auth.users(id) ON DELETE SET NULL` and
 * `claim_qr_token` is not in that clause, so ANY hard-delete of the auth row
 * unclaims the seat and leaves the printed QR live. `runAnonDraftSweep()`
 * (lib/anon-draft-sweep.ts) does exactly that to login-free claimers after 30
 * days; it now rotates through this same constant BEFORE deleting. Any future
 * caller of `auth.admin.deleteUser` must do the same.
 *
 * Found 2026-08-01.
 */
export const CLAIM_TOKEN_ROTATIONS: ReadonlyArray<{
  table: string;
  /** The column holding the printed credential. Replaced, never nulled. */
  tokenColumn: string;
  /** How the erased subject is linked to the row. */
  subjectColumn: string;
  /**
   * Primary key, used to rotate ONE ROW AT A TIME. Both token columns are
   * UNIQUE, so a single table-wide update would write one value to every row
   * the person claimed and trip the index the moment they held two seats.
   */
  idColumn: string;
  /** Columns returning the row to an unclaimed state alongside the rotation. */
  clear: Readonly<Record<string, null>>;
  reason: string;
}> = [
  {
    table: 'paparazzi_seats',
    tokenColumn: 'claim_qr_token',
    idColumn: 'id',
    subjectColumn: 'claimer_user_id',
    clear: { claimer_user_id: null, claimed_at: null },
    reason:
      'A Papic crew seat \u2014 the couple\u2019s paid entitlement, so the row must survive. seatClaimability() returns \u201ctaken\u201d while claimer_user_id is set, so erasure left the seat unclaimable forever; freeing it without rotating would hand it back to the erased person\u2019s printed QR.',
  },
  {
    table: 'panood_camera_operators',
    tokenColumn: 'claim_qr_token',
    idColumn: 'id',
    subjectColumn: 'claimer_user_id',
    clear: { claimer_user_id: null, claimed_at: null },
    reason:
      'A Live Watch camera slot. Identical shape and identical cameraClaimability() gate, and reissuePanoodCameraToken() already paired the unclaim with a rotation \u2014 erasure simply never called it.',
  },
] as const;

/**
 * A fresh URL-safe claim token — 24 random bytes, base64url, unpadded. Matches
 * the format `generateCameraClaimToken()` produces, so a rotated value is
 * indistinguishable from a freshly issued one to every reader.
 */
export function freshClaimToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const OWN_ROW_DELETES: ReadonlyArray<{
  table: string;
  column: string;
  why: string;
}> = [
  {
    table: 'event_type_requests',
    column: 'user_id',
    why: 'The subject’s own asks for an event type we do not have (“Can’t find yours? Ask us to add it”, 2026-10-28) — what they typed, theirs alone; no audit, money or shared-record role. The type an admin made from it lives on in event_type_vocab, which carries no trace of who asked.',
  },
  {
    table: 'signup_attributions',
    column: 'user_id',
    why: '🏷 Which shop and printed piece brought the subject’s sign-up (owner 2026-11-16, migration 20271350227421) — one row about this person and nobody else; CASCADE on auth.users covers a hard delete, this is the erasure half. The shop keeps nothing but the aggregate count it already lost the row for.',
  },
  {
    table: 'signup_sources',
    column: 'user_id',
    why: '🎯 Which ad (utm words; a Facebook click id as present-or-not only) brought the subject’s sign-up (30 Nov 2026, migration 20271371953179) — one row about this person and nobody else; CASCADE on auth.users covers a hard delete, this is the erasure half. The admin count of sign-ups per ad simply drops by one.',
  },
  {
    table: 'first_run_steps',
    column: 'user_id',
    why: '👣 Which first-run screens the subject reached, and when (owner 7 Dec 2026, migration 20271380719864) — rows about this person and nobody else; CASCADE on auth.users covers a hard delete, this is the erasure half. The admin first-run funnel simply drops by one account.',
  },
  {
    table: 'waiting_inquiry_told',
    column: 'user_id',
    why: 'Which waiting inquiry the subject was already told about, and when (28 Dec 2026) — rows about this person and nobody else, read by the server alone. An erased account signs in no more, so nobody is told twice for want of them.',
  },
  {
    table: 'notifications',
    column: 'user_id',
    why: 'The subject’s own notification feed — titles/bodies quote payment amounts and deep-link into their dashboard.',
  },
  {
    table: 'api_keys',
    column: 'user_id',
    why: 'Bearer credential material issued to the subject. A credential must not outlive the account (same rule as the photo-delivery OAuth token).',
  },
  {
    table: 'apple_sign_in_tokens',
    column: 'user_id',
    why:
      'The subject’s sealed Sign in with Apple refresh token, held only so erasure can revoke the grant at Apple (App Store 5.1.1(v)). ' +
      'Read by the revoke step (purge.ts step 2b) BEFORE this loop deletes it; a credential must not outlive the account, revoked or not.',
  },
  {
    table: 'chat_thread_reads',
    column: 'user_id',
    why: 'The subject’s own read cursors. Pseudonymous, no counterparty value — the thread itself is untouched.',
  },
  {
    table: 'chat_thread_members',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — the subject\u2019s own seat as a host in a supplier conversation, with the note they left (2026-11-09, migrations 20271330575424 · 20271330723629). Seats are the ONLY door a host reads a thread through (current_thread_ids()), so it goes with them; the thread, its messages and the other hosts\u2019 seats are untouched.',
  },
  {
    table: 'event_leave_notes',
    column: 'user_id',
    why: 'CASCADE + PRIMARY KEY (so NOT NULL) — the note THIS person kept for themself when they left an event ("Leave this event", migration 20271376109018). Nobody else ever reads it (no API grant; the server reads it pinned to them), so it has no counterparty value and goes with them.',
  },
  {
    table: 'chat_blocker_shows',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — how many times THIS person was shown a chat blocker (migration 20271331503438). A per-person UI counter with no counterparty value.',
  },
  {
    table: 'samahan_reads',
    column: 'user_id',
    why: 'The subject’s own group read markers (group unread, 2026-10-28). No counterparty value — the group and its messages are untouched. CASCADE + NOT NULL as well.',
  },
  {
    table: 'guest_saved_vendors',
    column: 'user_id',
    why: 'The subject’s private saved-vendor list, keyed to them alone.',
  },
  {
    table: 'notice_closes',
    column: 'user_id',
    why: 'CASCADE + NOT NULL — which notices THIS person closed (one notice system, 2026-11-14). A per-person memory with no counterparty value.',
  },
  {
    table: 'event_colour_grants_coordinator',
    column: 'user_id',
    why:
      'Standing permission for THIS PERSON to change colours on a couple’s ' +
      'Mood Board (MB16). The row’s whole reason for existing is them — it ' +
      'says what they, specifically, may touch — so deleting it IS the ' +
      'erasure; keeping it would be keeping a live capability attached to an ' +
      'account that no longer exists. 🔑 The row already disappears on a hard ' +
      'account delete (the composite FK to event_members CASCADEs, and that ' +
      'table CASCADEs from auth.users); this makes it a DECISION rather than ' +
      'a side effect, which is the same call event_deletion_requests makes ' +
      'above. ⚖ Not a shared record: the couple loses nothing they can act on ' +
      'when a coordinator leaves — their history of what that person changed ' +
      'lives in event_colour_changes, which is retained and de-identified ' +
      'rather than deleted.',
  },
  {
    table: 'event_deletion_requests',
    column: 'user_id',
    why:
      'The subject’s own words about why they removed a celebration, plus any ' +
      'note they wrote asking us to. Free text they typed, keyed to them alone. ' +
      '⚖ IT IS NOT AN ACCOUNTABILITY RECORD, unlike account_deletion_requests ' +
      'beside it: that one is the erasure request itself and must survive to ' +
      'evidence that erasure was asked for. This one is about a CELEBRATION, ' +
      'and the money decision behind it lives in orders / payments / receipts, ' +
      'which carry their own classifications. 🔑 The row already disappears ' +
      'with a hard account delete (user_id REFERENCES auth.users ON DELETE ' +
      'CASCADE); this makes that a decision rather than a side effect.',
  },
  {
    table: 'user_follows',
    column: 'follower_user_id',
    why: 'The subject’s OUTBOUND follow list. Inbound edges (followed_user_id) are another account’s list — left, and flagged in the PR.',
  },
  {
    table: 'invite_mutes',
    column: 'user_id',
    why:
      'The subject’s own private "Don’t show me invites from this person" list (owner 2026-09-28; ' +
      'migration 20271252896804) — their preference, keyed to them. Rows where they are the MUTED ' +
      'person are another account’s private list — left, and never shown to them.',
  },
  {
    table: 'chat_thread_mutes',
    column: 'user_id',
    why:
      'The subject’s own "Mute this chat" rows (Unichat, controller ruling 2026-11-21; migration ' +
      '20271356402294) — their private phone-notice preference per chat, keyed to them. Nobody else ' +
      'reads it. Deleted with the subject (also ON DELETE CASCADE from public.users).',
  },
  {
    table: 'user_unfollows',
    column: 'follower_user_id',
    why:
      'The subject’s own "I unfollowed them" memory (owner 2026-09-28: a guest "can unfollow any ' +
      'time"; migration 20271251336140) — their preference, keyed to them. Inbound rows ' +
      '(followed_user_id) are another account’s memory — left, like user_follows.',
  },
  {
    table: 'vendor_follows',
    column: 'follower_user_id',
    why: 'The subject’s outbound vendor-follow list.',
  },
  {
    table: 'seating_editor_locks',
    column: 'holder_user_id',
    why: 'Ephemeral advisory lock that carries the subject’s display name in holder_label (NOT NULL).',
  },
  {
    table: 'event_part_editor_locks',
    column: 'holder_user_id',
    // `bumped_user_id` (a host took the part from the subject) is NOT a delete filter: that row is the HOST's pen, and
    // the column is nullable + ON DELETE SET NULL, so erasing the subject clears it without freeing someone else's part.
    why: 'Ephemeral one-editor-per-part pen (migration 20271360932916) carrying the subject’s first name in holder_label; it frees itself 5 s after the last edit.',
  },
  {
    table: 'oauth_state',
    column: 'initiated_by',
    why: 'Transient OAuth handshake token. Nothing expires these — 28 had accumulated for a single account.',
  },
  {
    table: 'vendor_ig_oauth_state',
    column: 'initiated_by',
    why: 'Transient OAuth handshake token (Instagram).',
  },
  {
    table: 'patiktok_oauth_state',
    column: 'initiated_by',
    why: 'Transient OAuth handshake token (Patiktok).',
  },
  {
    table: 'live_studio_channel_oauth_state',
    column: 'initiated_by',
    why: 'Transient OAuth handshake token (Live Watch channel).',
  },
  {
    table: 'event_change_requests',
    column: 'proposer_user_id',
    why: 'The subject’s own proposed changes to a couple’s guest list, seat plan or suppliers (owner 8 Nov 2026), with a note they wrote. Their request, their words — ON DELETE CASCADE removes them with the account. An ACCEPTED change already lives in the couple’s list as the couple’s data. `decided_by_user_id` needs no entry: it is ON DELETE SET NULL, and answering someone else’s change is an action ON their record.',
  },
  {
    table: 'event_access_requests',
    column: 'requester_user_id',
    why: 'The subject’s own asks for access to an event, including a free-text note they wrote. Their request, their words — and the grant it may have produced lives in event_moderators, which erasure handles separately. `decided_by_user_id` needs no entry: it is ON DELETE SET NULL, and answering someone else’s request is an action ON their record, not personal data OF the answerer.',
  },
  /*
    ⚠ `calendar_feed_tokens` WAS HERE AND IS DELIBERATELY REMOVED — the TABLE
    itself was dropped 2026-08-22 with the all-events calendar subscription
    (owner: *"block delete."*, migration 20271157440480).

    🔑 THIS LIST IS EXECUTABLE, WHICH IS WHY THE ENTRY HAD TO GO RATHER THAN BE
    REWORDED. `erasure/purge.ts` issues a real `.delete().eq(column, userId)`
    for every row in it. Against a dropped table PostgREST answers with an
    error, and `step()` does NOT throw — it calls `auditFail`. So a leftover
    entry would have stamped a permanent, meaningless FAILURE onto the audit
    trail of every RA 10173 erasure request from now on, while looking to a
    reader like extra diligence.

    ⚠ AND IT IS THE OPPOSITE CHOICE FROM THE ONE MADE IN THE TWO GUARDRAIL
    FILES, ON PURPOSE. `coverage-guardrail.test.ts` and
    `export-coverage-guardrail.test.ts` KEEP an entry for this table, because
    their schema parsers union every `CREATE TABLE` ever written and never read
    `DROP TABLE` — so the table is still visible to them and removing the line
    fails their "every subject-bearing table is classified" gate. Documentation
    lists keep a retirement note; the executable list drops the row. Same table,
    two correct answers, for two different reasons.
  */
  {
    table: 'event_day_requests',
    column: 'author_user_id',
    why: 'Free text the subject wrote on the day ("we are running late", "the cake is missing") in the day-of requests stream. Same call as chat_messages: authored prose is the author’s personal data, the event it coordinated is long over, and the coordinator’s remaining rows are unaffected. `resolved_by_user_id` needs no entry — it is ON DELETE SET NULL, so triage attribution detaches on its own.',
  },
];

/**
 * Pre-signup marketing captures. These have NO user FK at all — the only
 * identifier is the email address, so a user_id-driven erasure cannot reach them
 * by construction. Matched on the ORIGINAL email, which must be captured before
 * step 1 tombstones it.
 */
export const OWN_ROW_DELETES_BY_EMAIL: ReadonlyArray<{ table: string; why: string }> = [
  // couple_waitlist_signups was the first entry until 2026-09-18 — DROPPED by
  // migration 20271234094457 (the pre-launch waitlist; Setnayan has been live
  // for couples since 2026-07-24 and the table held 0 rows). A DELETE against a
  // dropped table is recorded by purge.ts as an erasure audit FAILURE, not
  // thrown, so leaving the rule would have failed every erasure request forever.
  {
    table: 'couple_event_type_notify_signups',
    why: 'Notify-me capture; user_id is nullable and often unset, so email is the only reliable key.',
  },
  {
    table: 'couple_wedding_type_notify_signups',
    why: 'Notify-me capture holding the ceremony type, region and expected wedding date against an email; user_id is nullable here too.',
  },
  {
    table: 'vendor_team_invites',
    why: 'A shop asked this email to join its team (migration 20271407231904). The address is the only thing that names the person until they answer. purge.ts also deletes the ones they answered, and every invite of their own shop. An invite they SENT for another shop ends with their seat. Everybody else’s address goes 30 days after the invite ends (vendor_team_invites_forget_old).',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// 4 · Derived: every column name erasure writes, per table
//
// Derived, never hand-listed, so it cannot disagree with the payloads above.
// Consumed by the guardrail's phantom-column check.
// ─────────────────────────────────────────────────────────────────────────────

export const ERASURE_COLUMN_WRITES: Readonly<Record<string, readonly string[]>> = {
  events: [...Object.keys(EVENTS_OWNER_PII_NULLS), ...EVENTS_COMPUTED_COLUMNS],
  event_paperwork: Object.keys(EVENT_PAPERWORK_PII_NULLS),
  vendor_profiles: Object.keys(VENDOR_PROFILE_PII_SCRUB),
  vendor_verification_applications: Object.keys(VENDOR_VERIFICATION_DOC_SCRUB),
  users: [...Object.keys(USERS_ANONYMIZE_NULLS), ...USERS_COMPUTED_COLUMNS],
  people: [...Object.keys(PEOPLE_ANONYMIZE_NULLS), ...PEOPLE_COMPUTED_COLUMNS],
  event_moderators: Object.keys(EVENT_MODERATOR_SELF_NULLS),
  scan_events: Object.keys(SCAN_EVENT_SCANNER_NULLS),
  // DERIVED from AUTHOR_UUID_NULLS — one entry per table, columns merged, so a
  // typo is a G1 phantom-column failure instead of a silent PGRST204 that voids
  // the whole update and gets swallowed by the best-effort step().
  ...AUTHOR_UUID_NULLS.reduce<Record<string, string[]>>((acc, r) => {
    (acc[r.table] ??= []).push(r.column);
    return acc;
  }, {}),
  // Written with literal payloads inside purge.ts (tombstone strings, not
  // reusable constants) — named here so the guardrail still checks them.
  guest_claims: ['claimer_name', 'claimer_email', 'otp_sent_to'],
  help_messages: ['sender_email', 'sender_name', 'subject', 'body'],
  guests: ['photo_url', 'photo_source', 'photo_updated_at'],
  // The screenshot a guest attached to "I sent it" (E-Gifts wish list,
  // 2026-10-08) — the pointer is nulled after the object itself is deleted.
  // The name, the amount and their words stay: see PARTIALLY_PURGED in the
  // guardrail (the row is also the host's list of who gave what).
  event_gift_records: ['screenshot_r2_key'],
  // DERIVED from CLAIM_TOKEN_ROTATIONS, never re-typed. Hand-copying the column
  // names here would make the guardrail compare two hand-typed lists, which
  // drift together and stay green — the exact failure G1 exists to catch. This
  // way a typo in the rotation is a phantom-column failure, not a silent
  // PGRST204 that the best-effort purge logs and walks past.
  ...Object.fromEntries(
    CLAIM_TOKEN_ROTATIONS.map((r) => [
      r.table,
      [r.tokenColumn, ...Object.keys(r.clear)],
    ]),
  ),
};

/** Tables erasure deletes rows from, with the column it filters on. */
export const ERASURE_ROW_DELETES: Readonly<Record<string, readonly string[]>> = {
  // DERIVED from SUBJECT_ROW_DELETES — see the note on ERASURE_COLUMN_WRITES.
  ...Object.fromEntries(SUBJECT_ROW_DELETES.map((r) => [r.table, [r.column]])),
  chat_messages: ['sender_user_id'],
  user_face_profiles: ['user_id'],
  push_subscriptions: ['user_id'],
  // By the subject's own shop, AND (since 2026-11-21) every device the subject registered on any shop (`user_id`).
  vendor_push_tokens: ['vendor_profile_id', 'user_id'],
  // Purged inline in purge.ts through the subject's vendor profile — it has NO
  // user column, so the generic .eq(column, targetUserId) loop cannot reach it.
  vendor_ig_connections: ['vendor_profile_id'],
  dependents: ['owner_user_id'],
  godparents: ['owner_user_id'],
  guest_face_enrollments: ['guest_id'],
  // Who's here (2026-10-29): when the subject's guest rows last opened an Event Hub — deleted by guest id in purge.ts.
  hub_guest_views: ['guest_id'],
  // ⚠ Was `event_id` — event-wide, which revoked the CO-PARTNER's Google
  // credential. Now the account that actually completed the consent.
  oauth_grants: ['granted_by_user_id'],
  ...Object.fromEntries(OWN_ROW_DELETES.map((d) => [d.table, [d.column]])),
  ...Object.fromEntries(OWN_ROW_DELETES_BY_EMAIL.map((d) => [d.table, ['email']])),
};

/**
 * Columns erasure FILTERS an UPDATE on, per table — the scoping half of a
 * column write.
 *
 * A third list is needed because G1/G2 only see what is WRITTEN and what
 * row-DELETES filter on. A phantom name in an `.eq()` on an update is the same
 * class of bug with the same blast radius: Postgres rejects the whole statement
 * (`column "x" does not exist`), the best-effort handler logs it, and the purge
 * quietly stops purging. `subject_user_id` is a brand-new column that exists in
 * exactly one migration, which is precisely the shape of name that goes stale
 * first — so it is checked rather than trusted.
 *
 * Only non-obvious scoping columns belong here; `user_id`-style filters are
 * already covered by the row-delete map.
 */
export const ERASURE_FILTER_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  // DERIVED — every column the eleven-leak purge filters on.
  ...AUTHOR_UUID_NULLS.reduce<Record<string, string[]>>((acc, r) => {
    (acc[r.table] ??= []).push(r.column);
    return acc;
  }, {}),
  ...Object.fromEntries(SUBJECT_ROW_DELETES.map((r) => [r.table, [r.column]])),
  // DERIVED — the rotation filters on the subject to FIND rows and on the
  // primary key to rotate each one. Both must be real columns or the select
  // returns nothing and the whole step silently no-ops.
  ...Object.fromEntries(
    CLAIM_TOKEN_ROTATIONS.map((r) => [r.table, [r.subjectColumn, r.idColumn]]),
  ),
  // Per-partner paperwork scoping (owner ruling 2026-07-26) — fail closed.
  event_paperwork: ['event_id', 'subject_user_id'],
  // The fail-closed residue probe reads oauth_grants by event + attribution.
  oauth_grants: ['event_id', 'granted_by_user_id'],
  // A gift record has no user column — it is keyed to a GUEST. The screenshot
  // purge finds the subject's records by their guest ids and nulls each pointer
  // by its own primary key, held to the same guest ids.
  event_gift_records: ['giver_guest_id', 'gift_record_id'],
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DPO_QUESTIONS — the erasure decisions that are NOT engineering's to make
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * 🔑 THIS SYMBOL WAS CITED TWICE IN THIS FILE AND HAD NEVER EXISTED. Both
 * references arrived in the same commit that mentioned them
 * (`9637655d5`, "make account deletion actually finish"), and `git log -S` finds
 * no commit in the history that ever defined it. So two live retention
 * decisions — that jointly-authored event fields are deliberately kept, and
 * that `event_vendors` third-party PII is excluded — were justified by a
 * document nobody had written. Those are precisely the decisions a Data
 * Protection Officer has to defend under RA 10173 §16(e), and "see the thing
 * that does not exist" is not a defence.
 *
 * Each row is a genuine conflict between the data subject's right to erasure
 * and somebody else's lawful interest. Engineering must NOT resolve one
 * silently in either direction: erasing destroys a third party's record,
 * keeping withholds a statutory right. The honest state is "asked, unanswered",
 * written down where the next session reads it.
 *
 * ⚖ Answering one is an owner/DPO ruling. Record it in the corpus
 * `DECISION_LOG.md`, then change the code and this row in the same commit.
 */
export type DpoQuestion = {
  key: string;
  /** Exactly what erasure does TODAY — the status quo, stated without spin. */
  today: string;
  /** The competing lawful interest. Why the obvious answer is not obvious. */
  tension: string;
  /** What would change in the code if the ruling went the subject's way. */
  ifRuledForSubject: string;
  /** The tables the ruling would touch. */
  tables: readonly string[];
};

export const DPO_QUESTIONS: readonly DpoQuestion[] = [
  {
    key: 'jointly-authored-event-fields',
    today:
      'Shared fields on the event row — bride_name, groom_name, venue and the ~20 jointly authored jsonb blobs — are NOT cleared when one partner erases. Only the birth data and the owner-specific columns in EVENTS_OWNER_PII_NULLS are.',
    tension:
      'The row is one wedding belonging to two people. Clearing it on one partner’s request destroys the other partner’s record of their own celebration, which they did not ask for and cannot get back.',
    ifRuledForSubject:
      'EVENTS_OWNER_PII_NULLS grows to cover the shared columns, and the purge needs a rule for what the remaining partner keeps — a blanked event is not obviously better for them than a deleted one.',
    tables: ['events'],
  },
  {
    key: 'event-vendors-third-party-pii',
    today:
      'On `event_vendors` only the actor stamps are cleared (lock_requested_by_user_id, lock_answered_by_user_id, SET NULL). The booking itself survives the couple’s erasure.',
    tension:
      'The booking is the SUPPLIER’s commercial record of work they were hired for. Deleting it because one member of the couple erased would destroy a third party’s business record and the other partner’s booking.',
    ifRuledForSubject:
      'The purge would need a supplier-facing redaction rather than a delete — keep the commercial fact, drop the couple’s identity from it.',
    tables: ['event_vendors'],
  },
  {
    key: 'deposit-proof-receipt',
    today:
      // The column is named here, in a COMMENT, on purpose:
      // `event_vendors.deposit_proof_url`.
      //
      // 🪤 It may NOT appear inside the quoted prose below.
      // `lib/deposit-proofs-are-private.test.ts` flags any single-line quoted
      // string containing that token as a SURFACE READING the receipt — and a
      // register entry is a record, not a surface. The guard is right to be
      // blunt: prose like this is exactly what would slip past a subtler rule.
      // Comments are stripped before it scans, so the exact name stays
      // greppable here and the guard stays strict.
      'NOTHING erases the couple’s uploaded proof-of-deposit column on `event_vendors` (its exact name is in the comment above). It is stored privately and served through a signed URL by depositProofDisplayUrl — the migration comment calling it a "public URL" is stale. It survives erasure indefinitely and is readable on the admin dispute and force-majeure surfaces.',
    tension:
      'It is the supplier’s only evidence that a deposit was actually paid. Register row DATA-01 says the supplier must keep exactly this class of artefact; RA 10173 says the couple may ask for their own uploaded document to go. Both cannot hold.',
    ifRuledForSubject:
      'The column is nulled AND the private R2 object is handed to storage for deletion — a nulled ref with the object left behind is not an erasure. A dispute window (hold N days, then drop) is the likely middle answer and would need its own column.',
    tables: ['event_vendors'],
  },
  {
    key: 'private-messages-addressed-to-the-subject',
    today:
      'A PRIVATE chat line (chat_messages.recipient_user_id, migration 20271329968207) written TO the subject by another host or the supplier survives the subject\u2019s erasure with the subject\u2019s uuid still in recipient_user_id. Erasure deletes only the lines the subject SENT (sender_user_id). The FK is ON DELETE CASCADE, but erasure anonymizes in place and issues no delete, so the cascade never fires on this path.',
    tension:
      'The words are the SENDER\u2019s, and the sender can still read their own private line; deleting it erases a third party\u2019s record of what they said. Keeping it keeps the subject\u2019s identity on a message addressed only to them. And nulling recipient_user_id is NOT a middle answer: NULL means "everyone in the thread", so it would turn a private line public — the reason the migration chose CASCADE over SET NULL.',
    ifRuledForSubject:
      'A SUBJECT_ROW_DELETES-shaped step deletes chat_messages rows WHERE recipient_user_id = the subject (mirroring the CASCADE). It must be its own step in purge.ts, because ERASURE_ROW_DELETES pins chat_messages to sender_user_id and a generic entry would be shadowed there.',
    tables: ['chat_messages'],
  },
];
