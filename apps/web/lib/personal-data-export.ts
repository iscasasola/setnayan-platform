import 'server-only';
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { displayUrlsForStoredAssets } from '@/lib/uploads';
import { listOutcome, singleOutcome, collectIncomplete } from '@/lib/export-integrity';
import { VENDOR_PROFILE_EXPORT_SELECT, VENDOR_PROFILE_EXPORT_SELECT_BEFORE, newestColumnIsMissing, vendorProfileForExport } from '@/lib/export-vendor-profile-columns';
import { readOwnFaceEnrollments } from '@/lib/export-own-face-enrollments';
import { readOwnGiftRecords } from '@/lib/export-own-gift-records';
import { readOwnHubViews } from '@/lib/export-own-hub-views';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { budgetPaymentProofPolicy } from '@/lib/r2-client-ref';
import {
  LEDGER_EXPORT_PROJECTION,
  LEDGER_SUPPLIER_PROJECTION,
  RECEIPT_LINK_TTL_SECONDS,
  REFUND_EXPORT_PROJECTION,
  shapeLedgerRows,
  shapeRefundRows,
  type LedgerExportRow,
  type LedgerSupplierRow,
  type ReceiptLink,
} from '@/lib/export-payment-ledger';

/*
  ONE BUILDER, TWO DOORS (lifted 2026-10-01 out of app/api/profile/export/route.ts).

  The RA 10173 file was built inside the self-serve route, so a request that
  reached the data protection officer by email — or came from someone who can
  no longer sign in — had no way to be answered from the console (admin audit
  2026-09-30 §2e). The body below is the route's, moved: the same selects, the
  same author-scoping WHY notes, the same integrity unwrap. Two callers:

    · app/api/profile/export/route.ts — the signed-in person, their own file.
      `supabase` is their RLS session client; behaviour is unchanged.
    · app/admin/users/[userId]/export/route.ts — an admin, on the person's
      request. `supabase` is the SERVICE-ROLE client and `preparedBy` is
      'setnayan_admin'. Every read below already filters on the subject's own
      id — including face enrollments and godparents, which since #6228 filter
      on the subject explicitly for BOTH callers instead of leaning on RLS. The file also
      drops message text (see ADMIN_PREPARED_WITHHELD) and says who prepared it.

  ⚠ PROPERTY 1 BELOW HAS A SECOND SOURCE NOW, said plainly rather than hidden:
  on the admin path the subject id comes from the URL, not from the caller's
  session. What bounds it there is the admin gate in that route (the same
  isAdminProfile predicate every /admin route handler re-checks, 404 for anyone
  else) plus a row in admin_data_access_log for every file prepared, which the
  account card's Privacy tab lists as who-viewed-whom.
*/

/**
 * RA 10173 data-export endpoint (V1 slice).
 *
 * Bundles the current user's PERSONAL data plus the rows they own or
 * authored across the app into a single JSON file. Auth-gated via the
 * Supabase session cookie. The user can only export their OWN data.
 *
 * Includes (for vendor accounts) the vendor's portfolio + day-of media,
 * resolved to usable URLs — the raw r2:// keys also stay inside
 * `vendor_profile` / `vendor_submitted_media` as the durable record, since the
 * resolved URLs are presigned and time-limited.
 *
 * Includes (2026-07-05 NPC/RA 10173 completeness) the subject's own order +
 * payment records (iteration 0034) and their own face-enrollment CONSENT
 * metadata (iteration 0012) — raw face_vector embeddings are excluded.
 *
 * Includes (2026-07-19 completeness) the subject's consent RECEIPTS:
 * coordinator-access data-sharing consents and marketing-share (social
 * sharing program) per-artifact consents, each with grant + revocation stamps.
 *
 * Includes (2026-07-21 completeness) the coordinator-workspace prose the
 * subject AUTHORED: per-vendor working notes and day-of broadcasts. Both are
 * author-scoped, never event-scoped — see the WHY blocks at each select. A
 * companion guardrail (lib/export-coverage-guardrail.test.ts) fails the build
 * when a new user-identifying table is neither exported nor explicitly
 * classified, so this class of silent omission cannot recur unreviewed.
 *
 * ── NO SILENT EMPTIES (2026-07-21 fix-forward) ───────────────────────────────
 * Every read below is unwrapped through lib/export-integrity, not `?? []`.
 * A failed or un-attempted read now becomes a NAMED line in `not_included`
 * and flips `export_complete` to false. Rationale: an empty array in a
 * subject-access file reads as the assertion "you have no such records", and
 * making that assertion when we simply failed to look is a false statement of
 * fact to a data subject under the very law this endpoint serves.
 *
 * ── WHY THREE SECTIONS USE THE SERVICE-ROLE CLIENT ───────────────────────────
 * Every other read on this route uses the RLS-enforced session client, and
 * that is right: for those tables a policy the subject already satisfies also
 * returns exactly the subject's own rows, so RLS and completeness agree.
 *
 * They DISAGREE for the two author-scoped coordinator tables:
 *
 *   • event_vendor_working_notes (migration 20270825279091) has NO author
 *     SELECT policy. Its only author-keyed policy is `evwn_author_delete`, a
 *     DELETE policy — and a filter is not a grant. Reads are granted only by
 *     `evwn_moderator_select` (current_moderator_event_ids) and
 *     `evwn_couple_select` (current_couple_event_ids AND visibility='shared').
 *   • coordinator_broadcasts (migration 20270825364600) grants SELECT only via
 *     `current_event_ids()` (event_members) and `current_moderator_event_ids()`.
 *     There is no sender policy at all.
 *
 * `removeHost` (app/dashboard/[eventId]/hosts/actions.ts) stamps
 * event_moderators.removed_at AND deletes the event_members row — closing BOTH
 * grants at once. A departed coordinator therefore reads ZERO rows from both
 * tables. That is precisely the person most likely to file a subject-access
 * request, and under the old `?? []` unwrap they received a file asserting they
 * had written nothing. A coordinator who authored 'coordinator_private' notes
 * and later lost the grant is in the same position.
 *
 * Error-surfacing alone cannot fix this: RLS-filtered-to-zero is NOT an error,
 * it is an ordinary successful empty result, indistinguishable at the client
 * from a true zero. Completeness therefore has to come from a read RLS cannot
 * narrow.
 *
 * The THIRD table, `vendor_profiles` (added 2026-07-27), is here for a related
 * but distinct reason — not RLS, but COLUMN privileges. Its subject-facing
 * columns include the vendor's BIR tax identity (tin_number, tin_type,
 * registered_*) and DTI/SEC registration numbers, which a logged-in NON-OWNER
 * can currently read off any verified vendor because `authenticated` holds
 * table-level SELECT on all 93 columns. The fix for that is a column-level
 * REVOKE — and column privileges are ROLE-level, not row-level, so the moment
 * they land the VENDOR CANNOT READ THEIR OWN tin_number either. PostgREST
 * fails the whole statement (42501), not the one column, so the subject's
 * entire `vendor_profile` section would vanish from their own RA 10173 export.
 * Reading it service-role, filtered to `user_id = auth.uid()`, is what keeps
 * the subject's own record whole while the role loses access to everyone
 * else's. (The cleaner shape is a `security_definer` self-view, exactly as
 * SEC-2b did with `public.events_host` — see the closing note below on why a
 * migration is not bundled into this route's change.)
 *
 * WHAT BOUNDS THE BYPASS — four properties, all of which must keep holding:
 *   1. The filter value is `user.id` from `supabase.auth.getUser()`, a
 *      server-verified session identity. It is NEVER taken from the request
 *      body, query string, or a header — this route accepts no input at all,
 *      so there is no parameter for a caller to tamper with.
 *   2. The filter column is the AUTHOR column (author_user_id / sender_user_id)
 *      — or, for vendor_profiles, the OWNER column `user_id` — i.e. the
 *      identity itself. The widest possible result set is "rows this exact
 *      authenticated uid wrote or owns" — definitionally the subject's own
 *      personal data, and exactly what the export exists to return.
 *   3. Scope is three tables and a fixed column projection. No `select('*')`,
 *      no joins that could pull a third party's row in behind the bypass.
 *      ⚠ THIS PROPERTY WAS NOT ACTUALLY TRUE UNTIL 2026-07-27. The rule was
 *      stated here from the start, but `vendor_profiles` was read `select('*')`
 *      one screen below — on the session client at the time, so the stated rule
 *      and the code did not visibly collide. Moving that read behind the bypass
 *      forced the collision, and it was resolved in the rule's favour: the
 *      wildcard is gone, replaced by the named projection in
 *      `lib/export-vendor-profile-columns`. There is now no `select('*')`
 *      anywhere on this route, privileged or not.
 *   4. Read-only. No write ever uses this client on this route.
 * If a future edit loosens (1) or (2) — an event_id filter, a caller-supplied
 * id, a widened select — the bypass stops being bounded and this pattern must
 * be REMOVED rather than extended.
 *
 * WHAT IS ACTUALLY PINNED BY TESTS (do not overstate this):
 *   • T6 (lib/export-coverage-guardrail) is a TEXT-PROXIMITY match asserting the
 *     author/sender column name appears near each table name. It catches a flip
 *     to .eq('event_id', …). It does NOT see which client issues the read.
 *   • T11 (same file) is the one that pins the client: it asserts all three
 *     reads are issued from `admin`, never from the RLS session client. Without
 *     it the whole fix could be reverted by a drive-by refactor with a green
 *     build — mutation-tested, it was.
 *   • T12 (same file) pins the HALF of property 3 that a human reviewer is
 *     worst at: that the vendor_profiles projection is COMPLETE. It asserts the
 *     named columns are exactly the table's column set minus an explicit,
 *     reasoned deny-list, so a column added by a future migration cannot
 *     silently drop out of a data subject's export. The "no joins" half of
 *     property 3, and property 4, are still reviewed by humans only.
 *
 * The cleaner long-term shape is author SELECT policies added by migration,
 * which would let the session client do this. It is not bundled here because a
 * migration only takes effect once pushed to prod and its failure mode if
 * unpushed is the same undetectable silent empty — flagged for owner sign-off.
 *
 * Not in scope for V1: see `not_included` in the payload below.
 */

/** The account the file is about. Both doors resolve it server-side. */
export type ExportSubject = {
  id: string;
  email?: string | null;
  created_at: string;
  last_sign_in_at?: string | null;
};

/** Who is preparing the file. An admin-prepared file says so (`prepared_by`). */
export type ExportPreparedBy = 'self' | 'setnayan_admin';

/**
 * What an admin-prepared file leaves out, in the file's own words. Message
 * text is the person's own data and they are entitled to it — they get it from
 * Profile › Download my data, where nobody but them opens the file.
 */
export const ADMIN_PREPARED_WITHHELD =
  'the TEXT of the chat and group messages you wrote — this file was prepared by a Setnayan admin, and Setnayan staff never read message text. ' +
  'Each message is still listed (when, where, in what role). To get the text too, sign in and use Profile › Download my data, or ask the DPO to send it to you directly.';

/** Drops the one field that carries what a person wrote in a message. */
function withoutMessageText(rows: unknown[]): unknown[] {
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const rest: Record<string, unknown> = { ...(row as Record<string, unknown>) };
    delete rest.body;
    return rest;
  });
}

/**
 * Build the RA 10173 personal-data file for `user`.
 *
 * `supabase` is the client the ordinary sections read through: the person's
 * own RLS session on the self-serve door, the service-role client on the admin
 * door. The privileged client for the author-scoped sections is made here, the
 * same way for both doors (see the block inside).
 */
export async function buildPersonalDataExport(
  user: ExportSubject,
  supabase: SupabaseClient,
  preparedBy: ExportPreparedBy = 'self',
): Promise<Record<string, unknown>> {
  const forAdmin = preparedBy === 'setnayan_admin';

  // Privileged read client for the two author-scoped sections above.
  //
  // We gate on SUPABASE_SERVICE_ROLE_KEY being PRESENT rather than on
  // createAdminClient() throwing. That is not belt-and-braces, it is the whole
  // point: lib/supabase/admin.ts has a documented dev-only fallback that swaps
  // in NEXT_PUBLIC_SUPABASE_ANON_KEY when the service key is unset under
  // NODE_ENV==='development'. Construction then SUCCEEDS, so the catch below
  // never fires — but the returned client carries no user session, auth.uid()
  // is NULL, both coordinator policies match nothing, and the read comes back
  // as zero rows with error null. That is indistinguishable from a true empty:
  // the export would ship empty author sections with export_complete: true,
  // i.e. the exact silent empty this route exists to kill, on the one surface
  // (a local dev server) anybody would use to hand-verify the fix.
  // Absent the key we take NO privileged read at all and mark both sections
  // NOT READ, in dev and in prod alike.
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let adminUnavailable: string | undefined;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      admin = createAdminClient();
    } catch {
      admin = null;
    }
  }
  if (!admin) {
    adminUnavailable =
      'The privileged read client required to guarantee completeness for author-scoped ' +
      'coordinator records was unavailable on this run.';
  }

  /*
    THE CALLER'S OWN COUPLE EVENTS, resolved ONCE (2026-09-11). Three sections
    are kept to the couple grain — the birth data, the payment ledger and the
    suppliers it was paid to — and all three must mean the same set of events,
    so the membership read that defines "the couple's events" is made once and
    awaited by each. ERROR FIRST, before a single row is touched: past this
    guard `ids` is an array, and a failed read is handed straight through so
    each section names itself in `not_included` instead of asserting the couple
    owns nothing. member_type='couple' is what keeps a coordinator on someone
    else's event from exporting that couple's data.
  */
  const coupleEventIds: Promise<{ ids: string[]; error: null } | { ids: null; error: { message: string } }> = (async () => {
    const owned = await supabase
      .from('event_members')
      .select('event_id')
      .eq('user_id', user.id)
      .eq('member_type', 'couple');
    if (owned.error) return { ids: null, error: owned.error };
    return {
      ids: owned.data
        .map((r) => (r as { event_id?: string }).event_id)
        .filter((id): id is string => typeof id === 'string'),
      error: null,
    };
  })();

  const [
    profileRes,
    eventsRes,
    ownedEventsRes,
    vendorProfileRes,
    messagesRes,
    ordersRes,
    paymentsRes,
    faceEnrollmentsRes,
    giftRecordsRes,
    hubViewsRes,
    dependentsRes,
    godparentsRes,
    communityMembershipsRes,
    samahanStoriesRes,
    samahanMessagesRes,
    coordinatorConsentsRes,
    marketingShareConsentsRes,
    papicFreeGrantClaimsRes,
    userUnfollowsRes,
    inviteMutesRes,
    chatMutesRes,
    eventTypeAsksRes,
    signupAttributionRes,
    signupSourceRes,
    firstRunStepsRes,
    vendorReuseRequestsRes,
    workingNotesRes,
    broadcastsSentRes,
    dayRequestsRes,
    accessRequestsRes,
    changeRequestsRes,
    eventRemovalReasonsRes,
    ownCostsRes,
    ownColourGrantsRes,
    ownColourChangesRes,
    ledgerRes,
    ledgerSuppliersRes,
    ledgerRefundsRes,
    ownSuggestionsRes,
    couplePhotoSharesRes,
    ownCrewPassesRes,
    ownHeartsRes,
    ownMoodBoardChangesRes,
    ownFeeDisputesRes,
    ownPollVotesRes,
    ownCakeDesignsRes,
    ownGownDesignsRes,
    ownRingDesignsRes,
    ownBagDesignsRes,
    ownBouquetDesignsRes,
    ownGownFittingsRes,
    ownShoeDesignsRes,
    ownShoeFittingsRes,
    ownShoeFeetRes,
    ownFocusPutOffsRes,
    ownEventPutOffsRes,
  ] = await Promise.all([
    supabase.from('users').select('*').eq('user_id', user.id).maybeSingle(),
    // The server's client when there is one: an invited seat's event does not travel on the person's own session.
    (admin ?? supabase)
      .from('event_members')
      // ⚠ `joined_at`, NOT `created_at` — public.event_members has no
      // `created_at`. PostgREST 42703s the whole query, so `event_memberships`
      // was ALWAYS an empty section in the RA 10173 subject-access export: the
      // data subject was told, in writing, that they belong to no events. The
      // route's own listOutcome() machinery did flag it in `not_included`, but
      // the wrong column meant the section could never populate at all.
      .select('event_id, member_type, joined_via, joined_at, events(public_id, display_name, event_date, slug)')
      .eq('user_id', user.id),
    // RA 10173 completeness (PR-G) — events the user OWNS (member_type='couple')
    // carry sensitive per-partner birth date/time + consent for the BaZi
    // date-check. The membership join above under-exports events (public_id /
    // display_name / event_date / slug only), so the opt-in birth fields would
    // be invisible without this owner-scoped select. Kept to the couple grain: a
    // coordinator on someone else's event must NOT export the couple's birth data.
    //
    // SEC-2b (20271008731642): the birth columns are SELECT-denied to
    // `authenticated` on public.events, so the old
    // `event_members → events(…birth…)` EMBED now 42501s for EVERYONE — it was
    // also the one embed in the codebase through which a plain GUEST could pull
    // the couple's birth data. Split in two: the membership query resolves the
    // caller's OWN couple event ids, then public.events_host (host-scoped
    // definer view) returns the private columns for exactly those. The
    // member_type='couple' filter is what keeps this at the couple grain —
    // events_host by itself would also admit an accepted moderator.
    (async () => {
      const owned = await coupleEventIds;
      // ERROR FIRST, before a single row is touched. The rejected shape here
      // was `const ids = (owned.data ?? []) …` with the error checked two
      // lines later: harmless as written, but it is the exact silhouette this
      // route was hardened against, and it puts the unwrap of a possibly-null
      // `data` UPSTREAM of the only thing that distinguishes "the read failed"
      // from "you own no events". One reordered edit and a 42501 on
      // event_members becomes a subject-access file that silently asserts the
      // couple has no birth data on record. Checking the error first is also
      // what removes the need for `?? []` at all — supabase-js settles to a
      // discriminated union, so past this guard `owned.data` is an array.
      //
      // The error is handed straight through: listOutcome() names
      // `owned_event_birth_data` in `not_included` and flips export_complete.
      if (owned.ids === null) {
        return { data: [] as unknown[], error: owned.error };
      }
      const ids = owned.ids;
      // A genuine empty: the subject holds no member_type='couple' row, so
      // there is no host-scoped birth data to fetch. Not a failure — the only
      // branch on this route entitled to return an empty with error null.
      if (ids.length === 0) {
        return { data: [] as unknown[], error: null };
      }
      return supabase
        .from('events_host')
        .select(
          'event_id, public_id, display_name, event_date, ceremony_type, secondary_ceremony_type, ' +
            'partner_a_birth_date, partner_a_birth_time, partner_b_birth_date, ' +
            'partner_b_birth_time, bazi_birthdata_consent_at',
        )
        .in('event_id', ids);
    })(),
    // RA 10173 — the subject's OWN vendor business record. Read PRIVILEGED and
    // with an EXPLICIT projection; both halves are load-bearing and neither is
    // cosmetic. See lib/export-vendor-profile-columns for the full argument:
    //   • the wildcard had to go because `select('*')` demands SELECT on every
    //     one of the 93 columns, which pinned the whole table open to
    //     `authenticated` and made a column-level revoke unexpressible;
    //   • the client had to change because once that revoke lands, column
    //     privileges being role-level means the vendor loses their own
    //     tin_number too, and PostgREST 42501s the entire row rather than
    //     omitting one field.
    // Bounded exactly as the two coordinator reads below are: .eq on the OWNER
    // column with a server-verified session identity, fixed projection, no
    // joins, read-only. When the service key is absent the read is NOT taken at
    // all and `not_included` says so — an empty vendor_profile must never be
    // mistaken for "you have no vendor record".
    admin
      ? admin
          .from('vendor_profiles')
          .select(VENDOR_PROFILE_EXPORT_SELECT)
          .eq('user_id', user.id)
          .maybeSingle()
          .then((read) =>
            newestColumnIsMissing(read.error)
              ? admin.from('vendor_profiles').select(VENDOR_PROFILE_EXPORT_SELECT_BEFORE).eq('user_id', user.id).maybeSingle()
              : read,
          )
      : Promise.resolve(null),
    supabase
      .from('chat_messages')
      .select('message_id, thread_id, sender_role, body, created_at')
      .eq('sender_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 completeness (2026-07-05) — the subject's OWN order records
    // (iteration 0034). Self-scoped: orders_owner_read RLS is widened to
    // co-hosts, so we add an explicit user_id filter to keep the export to the
    // subject's own orders only. Admin-only fields (admin_notes) are dropped.
    supabase
      .from('orders')
      .select(
        'public_id, event_id, service_key, description, requested_total_php, ' +
          'confirmed_total_php, status, reference_code, created_at, updated_at',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // The subject's OWN payment records. payments_owner_read scopes to
    // user_id = auth.uid(); we filter explicitly for defense in depth. Admin
    // reconciliation fields (admin_notes, reviewed_by_user_id) are dropped.
    supabase
      .from('payments')
      .select(
        'payment_id, order_id, amount_php, channel, reference_number, ' +
          'paid_at, status, created_at, updated_at',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // The subject's OWN biometric face-enrollment METADATA (iteration 0012).
    // 🔑 SCOPED TO THE SUBJECT'S OWN GUEST ROWS (event_members.guest_id where
    // user_id = the subject), never "rows RLS lets me read": RLS also admits a
    // HOST every guest's row at their events, and the service-role client of an
    // admin-prepared file admits every row on the platform (fixed 2026-10-01,
    // #6228). One filter for both callers — see lib/export-own-face-enrollments.
    // face_vector (the raw embedding) is never exported — RA 10173 discloses
    // what biometric data we hold, not the biometric itself.
    readOwnFaceEnrollments(supabase, user.id),
    // What the subject told a host through "I sent it" on a gift page (the
    // E-Gifts wish list, 2026-10-08). 🔑 SCOPED TO THE SUBJECT'S OWN GUEST ROWS,
    // exactly as the face section above: the table has no user column, its only
    // SELECT policy admits the HOSTS, and a host's or an admin's read would
    // otherwise carry every guest's gift. Read via the SERVICE-ROLE client
    // because a guest has no SELECT policy on it at all — see
    // lib/export-own-gift-records and the bounded-bypass block at the top of
    // this file. The screenshot itself is not copied into the file; the row
    // says whether one is held.
    readOwnGiftRecords(supabase, admin, user.id),
    // When the subject last opened an Event Hub with their own invitation (Who's here, 2026-10-29) — the one
    // timestamp a host's Home shows, kept a day at most. Scoped to the subject's own guest ids, exactly as above.
    readOwnHubViews(supabase, admin, user.id),
    // RA 10173 (2026-07-17) — Alaga (dependents) records: what the subject
    // stores as a guardian, what they claimed as their own profile, and what
    // they handed over (read-only history). Spouse-SHARED rows the OTHER
    // guardian owns are deliberately excluded — that's the other guardian's
    // stored data, not the subject's. Active claim_token values are excluded
    // (a live token is redeemable — exporting it would leak a bearer secret);
    // the consent stamps ARE included (durable RA 10173 proof).
    supabase
      .from('dependents')
      .select(
        'public_id, dependent_kind, name, birth_date, sex, religion, relationship, ' +
          'shared_with_spouse, birth_date_consent_at, religion_consent_at, ' +
          'handed_over_at, owner_user_id, claimed_user_id, handed_over_by_user_id, created_at, updated_at',
      )
      .or(
        `owner_user_id.eq.${user.id},claimed_user_id.eq.${user.id},handed_over_by_user_id.eq.${user.id}`,
      )
      .order('created_at', { ascending: true }),
    // Godparent (ninong/ninang) edges — the subject's own rows as guardian
    // plus the edges on a profile they claimed. 🔑 Both lanes EXPLICIT for both
    // callers (2026-10-01, #6228): godparents_owner_all also admits is_admin()
    // to every row, and the service-role client of an admin-prepared file
    // consults no policy at all. The claimed lane is resolved from `dependents`
    // the subject claimed (claimed_user_id = the subject), the policy's EXISTS.
    (async () => {
      const claimed = await supabase
        .from('dependents')
        .select('dependent_id')
        .eq('claimed_user_id', user.id);
      if (claimed.error) return { data: [] as unknown[], error: claimed.error };
      const claimedIds = claimed.data
        .map((r) => (r as { dependent_id?: string }).dependent_id)
        .filter((id): id is string => typeof id === 'string');
      return supabase
        .from('godparents')
        .select('godparent_id, dependent_id, godparent_name, godparent_email, role, created_at')
        .or(
          `owner_user_id.eq.${user.id}` +
            (claimedIds.length > 0 ? `,dependent_id.in.(${claimedIds.join(',')})` : ''),
        )
        .order('created_at', { ascending: true });
    })(),
    // RA 10173 (2026-07-17) — samahan memberships: the group's user-chosen
    // name, the subject's role, and when they joined. No kind/category exists
    // by design (owner 2026-07-17 — the platform never classifies groups).
    // + (2026-10-28, group unread) when the subject last READ each group — `samahan_reads`, their own marker only
    // (RLS: Pattern A self), embedded under the group so it rides the same row.
    supabase
      .from('community_members')
      .select('role, joined_at, communities(public_id, name, samahan_reads(last_read_at))')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true }),
    // RA 10173 (2026-08-24) — samahan stories the subject posted that are
    // still LIVE. Scoped to the AUTHOR, never the community: another
    // member's stories are their data, not this subject's. Metadata only —
    // the clip itself expires within 24 hours and is deleted, so the export
    // records that a story existed, not the video. Reads through the
    // subject's own session; RLS already hides expired rows.
    supabase
      .from('samahan_stories')
      .select('story_id, community_id, duration_ms, created_at, expires_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-08-24) — Usapan messages the subject WROTE, body
    // included (their own words are their data). Scoped to the author:
    // other members' messages are theirs, not this subject's. Soft-deleted
    // ones are included — the subject wrote them, and a take-down hides a
    // message from the group, it does not unwrite it.
    supabase
      .from('samahan_messages')
      .select('message_id, community_id, body, created_at, deleted_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-07-19) — coordinator-access consent receipts the subject
    // GAVE as the couple/host (Coordinator_Role_Feature_Spec_2026-07-18.md § 3a):
    // their explicit decision to share event planning data (guest list · seating
    // · schedule · vendor chats) with a coordinator, plus any later revocation.
    // RLS is event-scoped (hosts + admin), so we filter explicitly to
    // consented_by_user_id — the export ships only consents the SUBJECT gave,
    // not other hosts' consent rows on shared events. Internal bigserial id and
    // moderator FK stay out; coordinator email/label are the denormalised
    // self-describing audit fields. `scopes` (the {vendor_lock,checkout} money
    // powers the subject granted, added 2026-07-19) is included so the export
    // reflects WHAT was consented to, not just the scope_version — RA 10173
    // completeness (the version string alone doesn't tell the subject which
    // authorities they gave).
    supabase
      .from('coordinator_access_consents')
      .select(
        'event_id, coordinator_email, coordinator_label, scope_version, scopes, granted_at, revoked_at',
      )
      .eq('consented_by_user_id', user.id)
      .order('granted_at', { ascending: true }),
    // RA 10173 (2026-07-19) — marketing-share consent receipts (social sharing
    // program): the subject's per-artifact grants for Setnayan to feature their
    // creation on its Facebook page, incl. credit mode, revocation, and (if
    // posted) the post evidence + take-down stamp. RLS scopes to the couple's
    // own events; we filter explicitly to customer_id for defense in depth so
    // only consents the SUBJECT granted are exported.
    supabase
      .from('marketing_share_consents')
      .select(
        'consent_id, event_id, artifact_type, artifact_ref, credit_mode, ' +
          'consented_at, revoked_at, posted_at, post_url, taken_down_at, created_at, updated_at',
      )
      .eq('customer_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-09-06) — the subject's ONE free-Papic-pool claim
    // (migration 20271208142357). A fact held about THIS account and nobody
    // else: that its one free 50-credit grant has been used, and on which
    // event. Strictly 1:1 with the subject (PRIMARY KEY on user_id), so there
    // is no counterparty whose data this could also be. Exported rather than
    // excluded because a person asking what we hold about them is entitled to
    // the row that decides whether their next celebration starts with credits.
    supabase
      .from('papic_free_grant_claims')
      .select('user_id, event_id, claimed_at')
      .eq('user_id', user.id),
    // RA 10173 (2026-09-28) — the subject's own "I unfollowed them" memory
    // (migration 20271251336140): which accounts THIS person chose to stop
    // following, so automatic follows never re-follow them. Their stated
    // preference, keyed to them alone (follower_user_id) — exported, not
    // excluded. The OTHER side (followed_user_id) is never read here.
    supabase
      .from('user_unfollows')
      .select('followed_user_id, created_at')
      .eq('follower_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-09-28) — "Don't show me invites from this person"
    // (migration 20271252896804): the subject's own private mute list, keyed to
    // them (user_id). Exported as their stated preference; the muted person
    // never sees it and is never told.
    supabase
      .from('invite_mutes')
      .select('muted_user_id, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-21) — 🔕 "Mute this chat" (migration 20271356402294): the chats the subject muted, keyed to
    // them (user_id), private (Pattern A) — their own stated preference; the other side is never told.
    supabase
      .from('chat_thread_mutes')
      .select('thread_id, muted_at')
      .eq('user_id', user.id)
      .order('muted_at', { ascending: true }),
    // RA 10173 (2026-10-28) — the event types the subject ASKED us to add ("Can't find yours? Ask us to add
    // it", migration 20271294233183): their own words, keyed to them (user_id), readable under their own RLS.
    supabase
      .from('event_type_requests')
      .select('label, status, event_type, created_at, resolved_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-16) — which shop and printed piece brought the subject's sign-up (migration
    // 20271350227421, `signup_attributions`): one row, keyed to them (user_id), readable under their own RLS.
    supabase
      .from('signup_attributions')
      .select('vendor_profile_id, via, src, utm, created_at')
      .eq('user_id', user.id),
    // RA 10173 (30 Nov 2026) — which ad (utm words, click id present or not) brought the subject's sign-up (migration
    // 20271371953179, `signup_sources`): one row, keyed to them (user_id), readable under their own RLS.
    supabase
      .from('signup_sources')
      .select('utm_source, utm_medium, utm_campaign, fbclid_present, created_at')
      .eq('user_id', user.id),
    // RA 10173 (7 Dec 2026) — 👣 which first-run screens the subject reached, and when (migration 20271380719864,
    // `first_run_steps`): keyed to them (user_id), readable under their own RLS.
    supabase
      .from('first_run_steps')
      .select('step, detail, event_id, event_type, reached_at')
      .eq('user_id', user.id)
      .order('reached_at', { ascending: true }),
    // RA 10173 (2026-08-04) — RE-BOOKING REQUESTS the subject initiated
    // (migration 20271103100614). AUTHOR-scoped on requested_by_user_id, not
    // event-scoped: the row records a request THIS person made, and a co-host
    // who did not make it is not its data subject.
    // `quoted_total_php` is included deliberately — it is the price quoted TO
    // the subject, so it is their own data, not the vendor's private figure.
    // `scope_snapshot` is the sanitized, price-free, PII-free inclusions list
    // the migration guarantees never carries the SOURCE couple's data.
    supabase
      .from('vendor_reuse_requests')
      .select(
        'request_id, target_event_id, vendor_profile_id, vendor_name, category, ' +
          'status, scope_snapshot, quoted_total_php, quoted_at, decline_reason, ' +
          'created_at, updated_at',
      )
      .eq('requested_by_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-07-21) — per-vendor WORKING NOTES the subject AUTHORED
    // (coordinator P4, migration 20270825279091). AUTHOR-scoped on purpose;
    // event-scoping would be both incomplete AND a third-party disclosure:
    //   • a 'coordinator_private' note is the COORDINATOR's own working prep
    //     about a vendor. That migration deliberately inverts Pattern B —
    //     policy evwn_couple_select predicates on visibility = 'shared', so the
    //     couple cannot read private notes even on their own event. An
    //     event-scoped export would therefore hand a couple a silently PARTIAL
    //     set (RLS quietly filters it) and, for a coordinator working several
    //     events, would sweep in notes authored by other people.
    //   • even a 'shared' note has exactly ONE author; the other party only
    //     READS it. Event-scoping would drop the coordinator's words into the
    //     couple's subject-access file — a third-party disclosure, precisely
    //     the leak this endpoint must never commit.
    // Author-scoping is both COMPLETE (the subject gets every note they wrote,
    // at either visibility) and SAFE. Same grain as chat_messages_authored.
    // Read via the SERVICE-ROLE client because this table has no author SELECT
    // policy — see the bounded-bypass block at the top of this file.
    admin
      ? admin
          .from('event_vendor_working_notes')
          .select('note_id, event_id, event_vendor_id, author_role, visibility, body, created_at')
          .eq('author_user_id', user.id)
          .order('created_at', { ascending: true })
      : Promise.resolve(null),
    // RA 10173 (2026-07-21) — day-of BROADCASTS the subject SENT (coordinator
    // P3, migration 20270825364600). SENDER-scoped, for the same reason
    // chat_messages is scoped to sender_user_id: the export ships what the
    // subject WROTE, not what they received. A broadcast is one-author-to-many-
    // readers (policy coordinator_broadcasts_member_read gives every event
    // member read), so the message text is the SENDER's personal data. An
    // event-scoped read on a recipient's subject-access request would return
    // the couple's and coordinator's announcements as if they were the
    // recipient's own — disclosing a third party's data to every guest.
    // sender_role is exported as provenance only: the migration's own
    // COMMENT ON COLUMN says authority comes from RLS, never from this label.
    // Read via the SERVICE-ROLE client because this table has no sender SELECT
    // policy — see the bounded-bypass block at the top of this file.
    admin
      ? admin
          .from('coordinator_broadcasts')
          .select('broadcast_id, event_id, sender_role, body, created_at')
          .eq('sender_user_id', user.id)
          .order('created_at', { ascending: true })
      : Promise.resolve(null),
    // RA 10173 (2026-07-27) — the day-of requests stream (§10 #2/#6).
    // Scoped to author_user_id for the same reason chat_messages is scoped to
    // sender_user_id: the subject's data is what they WROTE. An event-scoped
    // read would hand a supplier the couple's private issue log and every other
    // supplier's reports on their own subject-access request. `resolved_by_
    // user_id` is deliberately not a second lane — clearing someone else's item
    // is an action ON their record, not personal data OF the person who cleared
    // it. Mirrors the erasure decision in lib/erasure/coverage.ts.
    (admin ?? supabase)
      .from('event_day_requests')
      .select('request_id, event_id, origin, kind, status, body, preset_key, created_at')
      .eq('author_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-07-27) — the subject's own asks for event access, scoped
    // to requester_user_id. `decided_by_user_id` is deliberately not a second
    // lane: answering someone else's request is an action ON their record.
    supabase
      .from('event_access_requests')
      .select('request_id, event_id, kind, requested_areas, note, status, decisions, created_at')
      .eq('requester_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (8 Nov 2026) — the changes the subject PROPOSED to a couple's guest list, seat plan or suppliers,
    // scoped to proposer_user_id (the author), with their own note and the answer. ⚖ `payload` and `summary` are
    // deliberately NOT selected: they hold the GUESTS' and other suppliers' details (a name, a phone, a meal) — other
    // people's data, which a subject-access export must not hand over. `decided_by_user_id` is not a second lane, the
    // same line drawn for event_access_requests above.
    supabase
      .from('event_change_requests')
      .select('change_id, event_id, area, op, note, status, answer_note, created_at, decided_at')
      .eq('proposer_user_id', user.id)
      .order('created_at', { ascending: true }),
    /*
      RA 10173 (2026-08-28) — why the subject removed a celebration, in their
      own words, plus any note they wrote asking us to remove one money was
      holding. Free text they typed about themselves: it belongs in their
      export.

      ⚖ `reviewed_by` and `admin_note` are deliberately NOT selected. The note
      is OUR answer written by a member of staff — an action ON their record,
      not personal data OF them — the same line already drawn for
      `event_day_requests` and `event_access_requests` above. They do receive
      that answer, as a notification, at the moment it is written.

      🔑 SCOPED TO `user_id`, THE AUTHOR — never to the celebration. A
      co-organiser's reason for removing a shared celebration is their record,
      not this person's.
    */
    supabase
      .from('event_deletion_requests')
      .select('event_name, reason_code, reason, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-09-03) — costs the subject RECORDED THEMSELVES (BA7,
    // migration 20271193967957). `event_costs` is the couple's own spending
    // with no supplier on the other side of it: the rings, the marriage
    // licence, tips, ang pao.
    //
    // AUTHOR-scoped, not event-scoped, for the same reason
    // `event_vendor_working_notes` is. A wedding budget is jointly authored:
    // an event-scoped read would drop the OTHER partner's entries into this
    // subject's access file, which is a third-party disclosure — precisely
    // what this endpoint must never commit. `created_by_user_id` is the one
    // column that says who typed a row, so it is the one the export follows.
    //
    // Read through the AUTHED client: `event_costs_couple_read` already scopes
    // the table to the caller's own events, so the eq() narrows an already-safe
    // set rather than bypassing anything. No service-role read is warranted.
    supabase
      .from('event_costs')
      .select('cost_id, event_id, plan_group_id, label, amount_php, paid_php, due_date, note, created_at')
      .eq('created_by_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (MB16) — the standing colour access this subject HOLDS.
    //
    // A fact about THEM, not about the event: it says what this person, by
    // name, may change on somebody else's Mood Board, and it persists until
    // the couple turns it off or removes them. Somebody asking what we hold
    // about them is entitled to see a live capability attached to their
    // account.
    //
    // SUBJECT-scoped on `user_id`, not on `granted_by_user_id`: the granter is
    // the couple, and exporting by that column would hand one partner a list
    // of permissions the other partner gave. The vendor half
    // (`event_colour_grants`) is deliberately NOT here — see its
    // DELIBERATE_EXCLUSIONS entry in export-coverage-guardrail.test.ts.
    (admin ?? supabase)
      .from('event_colour_grants_coordinator')
      .select('event_id, domain, is_active, granted_at, revoked_at, updated_at')
      .eq('user_id', user.id)
      .order('granted_at', { ascending: true }),
    // RA 10173 (MB16) — the colours this subject CHANGED on somebody's board.
    //
    // Their own activity record, and the only one of the three MB16 tables
    // that is unambiguously about the actor. AUTHOR-scoped for the same reason
    // `event_costs` above is: an event-scoped read would disclose what the
    // OTHER holders on that board did.
    //
    // `reverted_at` is included because it is part of the same fact — "I made
    // this change and the couple put it back" is the record, and giving them
    // half of it would be a more misleading answer than giving them none.
    (admin ?? supabase)
      .from('event_colour_changes')
      .select(
        'change_id, event_id, domain, target_kind, target_key, target_index, old_value, new_value, created_at, reverted_at',
      )
      .eq('actor_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-09-11) — THE COUPLE'S OWN PAYMENT LEDGER: every payment
    // they logged against a supplier, on the events they own. Couple-grain,
    // exactly like the birth data above, and on the SESSION client: the
    // ledger's couple read policy (current_couple_event_ids) returns precisely
    // these rows, so RLS and completeness agree and no bypass is needed. The
    // explicit .in('event_id', …) is defence in depth. Other people's account
    // ids (the supplier's staff, the admin who ruled) are not in the projection
    // — see LEDGER_EXPORT_OMITTED.
    (async () => {
      const owned = await coupleEventIds;
      if (owned.ids === null) return { data: [] as unknown[], error: owned.error };
      if (owned.ids.length === 0) return { data: [] as unknown[], error: null };
      return supabase
        .from('event_vendor_payments')
        .select(LEDGER_EXPORT_PROJECTION)
        .in('event_id', owned.ids)
        .order('paid_at', { ascending: true });
    })(),
    // …and WHOM each payment went to: the booking's supplier name and category,
    // for the same couple events. A narrow read — the rest of the booking is
    // not this section's business.
    (async () => {
      const owned = await coupleEventIds;
      if (owned.ids === null) return { data: [] as unknown[], error: owned.error };
      if (owned.ids.length === 0) return { data: [] as unknown[], error: null };
      return supabase.from('event_vendors').select(LEDGER_SUPPLIER_PROJECTION).in('event_id', owned.ids);
    })(),
    // …and the money each supplier says they GAVE BACK on those same couple events (Supplier Build 2, 2026-11-09):
    // `event_vendor_refunds`, couple-grain on the session client (its couple-read policy is the second bound).
    (async () => {
      const owned = await coupleEventIds;
      if (owned.ids === null) return { data: [] as unknown[], error: owned.error };
      if (owned.ids.length === 0) return { data: [] as unknown[], error: null };
      return supabase
        .from('event_vendor_refunds')
        .select(REFUND_EXPORT_PROJECTION)
        .in('event_id', owned.ids)
        .order('refunded_on', { ascending: true });
    })(),
    // RA 10173 (2026-10-19) — PHOTOS THE SUBJECT SUGGESTED to a couple's board as a booked supplier (migration
    // 20271279311294). AUTHOR-scoped on suggested_by_user_id: the row records an act THIS person made; the couple who
    // kept or declined it is not its data subject (their decision is the outcome on the row, not their data). Read
    // under the subject's own session — a supplier no longer booked reads nothing, which is said in the file.
    supabase
      .from('event_inspiration_suggestions')
      .select('suggestion_id, event_id, slot_key, shop_label, state, image_url, created_at, decided_at')
      .eq('suggested_by_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-10-30, #7089) — the subject's OWN photos they shared to a supplier's service card: AUTHOR-scoped
    // on shared_by_user_id (the consent, credit line and audience are theirs). Read under their own session (the
    // couple-read policy); the image itself is their own board upload, already in their file. No URL is minted here.
    supabase
      .from('couple_photo_shares')
      .select('share_id, event_id, vendor_service_id, state, audience, credit_style, credit_line, consent_version, consented_at, created_at, decided_at, withdrawn_at')
      .eq('shared_by_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-10-29) — the subject's OWN crew passes (migration …_crew_join_the_suppliers_event_hub_by_qr):
    // the name they typed to join a shop's crew for an event, their role and whether they were let in. Scoped to
    // crew_user_id — the shop that decided is not this row's data subject. Read under the subject's own session
    // (vendor_crew_passes_own_read).
    supabase
      .from('vendor_crew_passes')
      .select('event_id, display_name, crew_role, status, requested_at, decided_at')
      .eq('crew_user_id', user.id)
      .order('requested_at', { ascending: true }),
    // RA 10173 (2026-11-08, THE ONE BUILD) — the ♥ this subject put on chat messages (migration
    // …_a_message_can_be_hearted). AUTHOR-scoped on user_id: whose heart it is. Which message, and whether it is
    // still on — never the message's text (that is its sender's, exported to them as chat_messages_authored).
    supabase
      .from('chat_message_hearts')
      .select('message_id, thread_id, hearted, created_at, updated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-10-30) — THE MOOD BOARD CHANGES THIS SUBJECT MADE on somebody's board under Mood Board Edit
    // (migration 20271299051148). AUTHOR-scoped on actor_user_id, exactly like event_colour_changes above: an
    // event-scoped read would disclose what the other people on that board did. `undone_at` rides with it — "I made
    // this change and the owners put it back" is the record. The row-level before/after (`touched`) is the board's
    // own bookkeeping of photo ids and is not the subject's data, so it stays out.
    supabase
      .from('event_mood_board_changes')
      .select('change_id, event_id, kind, slot_key, part_label, shop_label, created_at, first_row_at, undone_at')
      .eq('actor_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-05) — THE BOOKING FEES THIS SUBJECT DISPUTED (migration 20271314842518). AUTHOR-scoped on
    // opened_by_user_id: their words and the outcome. The deciding admin's id (`decided_by_user_id`) is a staff stamp and
    // stays out; their note to the supplier is the answer the supplier was given, so it rides along.
    supabase
      .from('booking_fee_disputes')
      .select('dispute_id, charge_id, reason, status, decision_note, decided_at, created_at')
      .eq('opened_by_user_id', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-11) — THE VOTES THIS SUBJECT CAST on chat polls (migration 20271338412990). AUTHOR-scoped on
    // voter_user_id: which poll, which choice, when. The poll's question and the other side's votes are the
    // conversation's shared record, not the subject's, and stay out.
    supabase
      .from('chat_poll_votes')
      .select('poll_id, choice_id, thread_id, voted_at')
      .eq('voter_user_id', user.id)
      .order('voted_at', { ascending: true }),
    // RA 10173 (2026-11-21) — THE CAKE DESIGNS THIS SUBJECT SENT from the chat's Cake Maker (migration 20271356877338).
    // AUTHOR-scoped on created_by: the couple's own design (tiers, picks, words) and its estimate. The shop's options
    // are the shop's, not the subject's, and stay out.
    supabase
      .from('cake_designs')
      .select('design_id, thread_id, vendor_service_id, config, design, estimate_centavos, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-27) — THE GOWN DESIGNS THIS SUBJECT SENT from the chat's Attire Maker (gown maker port B1).
    // AUTHOR-scoped on created_by: her own design, the body numbers she typed, the quantities and the one estimate.
    // No cost line is ever stored on this row, so none can reach the file.
    supabase
      .from('gown_designs')
      .select('design_id, thread_id, vendor_service_id, config, body, measures, quantities, estimate_centavos, share_as, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-12-21) — THE RING DESIGNS THIS SUBJECT SENT from the chat's Ring Maker (migration 20271388261163).
    // AUTHOR-scoped on created_by: the couple's own design (the set, the stones, the metal, the finger sizes they gave).
    // No price is stored on this row; the jeweller's library is the jeweller's and stays out.
    supabase
      .from('ring_designs')
      .select('design_id, thread_id, config, design, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-12-21) — THE BAG DESIGNS THIS SUBJECT SENT from the chat's Bag Maker (specs BAG_MAKER_PLAN B3).
    // AUTHOR-scoped on created_by: her own design (shape, materials, details, the names on her entourage's copies).
    // No price is stored on this row, so none can reach the file.
    supabase
      .from('bag_designs')
      .select('design_id, thread_id, config, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-12-22) — THE BOUQUET DESIGNS THIS SUBJECT SENT from the chat's Bouquet Maker (specs
    // BOUQUET_MAKER_PLAN_2026-12-22 B2). AUTHOR-scoped on created_by: her own design (shape, flowers and colours, wrap,
    // the names on her entourage's copies) and the flower counts she saw. No price is stored on this row.
    supabase
      .from('bouquet_designs')
      .select('design_id, thread_id, config, counts, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-11-27, coordinator ruling) — THE DESIGNER'S TAPE ON HER GOWN DESIGNS. Her body, measured by the
    // shop: personal data about her, so it is in her file. Read-only here; in the app it stays shop-only (its RLS admits
    // the shop alone), so it is read on the SERVICE-ROLE client, scoped by an inner join to the designs SHE sent.
    admin
      ? admin
          .from('gown_fittings')
          .select('design_id, fit, fit_at, gown_designs!inner(created_by)')
          .eq('gown_designs.created_by', user.id)
          .order('fit_at', { ascending: true })
      : Promise.resolve(null),
    // RA 10173 (2026-12-21) — THE SHOE DESIGNS THIS SUBJECT SENT from the chat's Shoe Maker (migration 20271387876315).
    // AUTHOR-scoped on created_by: their own design in words and the feet they sent with it. No price is stored on it.
    supabase
      .from('shoe_designs')
      .select('design_id, thread_id, config, design, feet, created_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // RA 10173 (2026-12-21) — THE SHOEMAKER'S FIT ON THEIR SHOE DESIGNS: their feet, measured by the shop, so it is in
    // their file. Shop-only in the app (its RLS admits the shop alone), so read on the SERVICE-ROLE client, scoped by an
    // inner join to the designs THEY sent — the gown_fittings pattern.
    admin
      ? admin
          .from('shoe_fittings')
          .select('design_id, fit, fit_at, shoe_designs!inner(created_by)')
          .eq('shoe_designs.created_by', user.id)
          .order('fit_at', { ascending: true })
      : Promise.resolve(null),
    // RA 10173 (2026-12-21) — THE FEET THIS SUBJECT KEPT on their own record for a next pair. Owner-scoped on user_id.
    supabase.from('shoe_client_feet').select('feet, updated_at').eq('user_id', user.id),
    // RA 10173 (2026-11-19) — an admin's OWN "Do it tomorrow" on Focus (Today v3 part 4, migration 20271355036188).
    // Owner-scoped on user_id: which Focus item, until which day. Nobody else's record is in it.
    supabase
      .from('admin_focus_put_offs')
      .select('item_key, until_day, put_off_at')
      .eq('user_id', user.id)
      .order('put_off_at', { ascending: true }),
    // RA 10173 (2026-11-20) — the subject's OWN "Do it tomorrow" on an event's Today (migration 20271356173915).
    // Owner-scoped on user_id: which event, which Today row, until which day. No other host's record is in it.
    supabase
      .from('event_today_put_offs')
      .select('event_id, task_key, until_day, put_off_at')
      .eq('user_id', user.id)
      .order('put_off_at', { ascending: true }),
  ]);

  /*
    THE 39 UNDECIDED, SORTED (2026-11-05 — owner: "this is important"; DECISION_LOG
    2026-11-05, the 15 "act first" items, item 7). Each read below was on
    UNDECIDED_PERSON_KEYED_TABLES in lib/export-completeness.ts and is now on its
    exported list. The same three rules as every read above:
      · filtered on the SUBJECT's own id, explicitly — on the admin door
        `supabase` is the service-role client and consults no policy, so the
        filter is the only bound;
      · a fixed projection: other people's account ids, staff notes and
        credentials (an invitation token, a face vector) are never selected;
      · unwrapped through listOutcome, so a failed read is NAMED, never `[]`.
  */
  const [
    notificationsRes,
    receiptsRes,
    orderHistoryRes,
    accountDeletionRequestsRes,
    chatReadMarkersRes,
    compGrantsRes,
    eventTypeSignupsRes,
    weddingTypeSignupsRes,
    eventLeaveNotesRes,
    creatorChaptersRes,
    articleRepliesRes,
    articleVotesRes,
    articleFollowsRes,
    articleEmailRes,
    articlePollVotesRes,
    voucherEligibilityRes,
    cohostRolesRes,
    prepItemsRes,
    budgetBuildsRes,
    stageNotesRes,
    founderSeatRes,
    savedSuppliersRes,
    noticeClosesRes,
    helpMessagesRes,
    referralCodesRes,
    reservationsRes,
    faceProfileRes,
    dateWaitlistsRes,
    tokenBalancesRes,
    teamMembershipsRes,
    supplierScansRes,
    chatSeatsRes,
    blockerShowsRes,
    privateReceivedRes,
  ] = await Promise.all([
    // What Setnayan told this person in the app. Recipient-scoped: every row is
    // addressed to them. A body can quote a chat message somebody sent them, so
    // an admin-prepared file drops the body (see below).
    supabase
      .from('notifications')
      .select('notification_id, event_id, type, title, body, related_url, read_at, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Their BIR official receipts — the record /privacy says we keep for the
    // BIR period. Their own name and TIN as printed on the receipt.
    supabase
      .from('receipts')
      .select(
        'receipt_id, or_number, or_serial, issued_to_name, issued_to_email, issued_to_tin, ' +
          'pre_vat_php, vat_rate_pct, vat_amount_php, gross_total_php, issued_at, created_at, orders(public_id)',
      )
      .eq('user_id', user.id)
      .order('issued_at', { ascending: true }),
    // The step-by-step history of THEIR OWN orders (created, voucher applied,
    // payment uploaded / approved / refused, activated, refunded). Scoped to
    // orders the subject owns. Who pressed each step is given as a role only:
    // `actor_user_id` names a Setnayan admin on the approve/refuse rows, and
    // `metadata` is free-form internal bookkeeping — neither is selected.
    (async () => {
      const own = await supabase.from('orders').select('order_id').eq('user_id', user.id);
      if (own.error) return { data: [] as unknown[], error: own.error };
      const ownOrderIds = own.data
        .map((r) => (r as { order_id?: string }).order_id)
        .filter((id): id is string => typeof id === 'string');
      if (ownOrderIds.length === 0) return { data: [] as unknown[], error: null };
      return supabase
        .from('order_ledger')
        .select('ledger_id, event_type, amount_centavos, voucher_code, payment_id, actor_role, created_at, orders(public_id)')
        .in('order_id', ownOrderIds)
        .order('created_at', { ascending: true });
    })(),
    // Their own requests to delete their account. `reviewed_by` and
    // `admin_note` are our staff's answer — an action ON their record, the
    // same line event_deletion_requests draws above.
    supabase
      .from('account_deletion_requests')
      .select('request_id, status, reason, created_at, reviewed_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // When they last read each conversation, and which they archived.
    supabase
      .from('chat_thread_reads')
      .select('thread_id, last_read_at, archived_at')
      .eq('user_id', user.id),
    // Charges Setnayan waived for them. The admin's internal `rationale` and
    // the granting / approving admins' ids are not selected.
    supabase
      .from('comp_grants')
      .select('public_id, source, scope, scoped_skus, event_id, expiry, retail_value_centavos, revoked_at, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // "Tell me when you support my kind of event" sign-ups. This table has no
    // self-read policy (admin-only), so it is read on the privileged client,
    // bounded by the subject's own id exactly like the coordinator reads above.
    admin
      ? admin
          .from('couple_event_type_notify_signups')
          .select('signup_id, email, event_type, region, notes, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: true })
      : Promise.resolve(null),
    supabase
      .from('couple_wedding_type_notify_signups')
      .select('signup_id, email, ceremony_type_interested, region, expected_wedding_date, notes, notified_at, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // The note they kept for themselves when they left an event ("Leave this event"). No API role reaches the table
    // (RLS on, no policy, no grant), so it is read on the privileged client, bounded by the subject's own id.
    admin
      ? admin
          .from('event_leave_notes')
          .select('event_id, note, left_at, left_thread_ids')
          .eq('user_id', user.id)
          .order('left_at', { ascending: true })
      : Promise.resolve(null),
    // Creator chapters they wrote — their own words and links.
    supabase
      .from('creator_chapters')
      .select(
        'public_id, event_id, title, kind, body, embed_url, embed_provider, teaser_r2_key, substrate, status, ' +
          'happened_on, published_at, host_included_at, showcase_featured_at, view_count, slug, tags, removed_at, ' +
          'created_at, updated_at',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // 📰 Replies they wrote under articles (Build 2, 2026-11-17) — their own words, author-scoped.
    supabase
      .from('creator_chapter_replies')
      .select('reply_id, chapter_id, body, removed_at, created_at, updated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // ⬆ Their Helpful votes on articles and replies (Articles Stage 2) — their own picks, voter-scoped.
    supabase
      .from('article_helpful_votes')
      .select('chapter_id, reply_id, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // The Articles spaces they follow (Articles Stage 3) — their own choice, follower-scoped.
    supabase
      .from('article_space_follows')
      .select('space_key, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // "Email me too" on Articles replies (Articles Stage 4) — a row means they asked for it, and since when.
    supabase
      .from('article_reply_email_optins')
      .select('created_at')
      .eq('user_id', user.id),
    // Their votes on Articles polls (Articles Stage 5) — their own picks, voter-scoped.
    supabase
      .from('article_poll_votes')
      .select('chapter_id, choice, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Vouchers an admin made them eligible for (a targeting list they are on).
    // The admin who added them is not selected.
    supabase
      .from('discount_code_eligible_users')
      .select('discount_code_id, added_at')
      .eq('user_id', user.id)
      .order('added_at', { ascending: true }),
    // Co-host / coordinator roles they were given on someone's event — what
    // they may do, when invited, accepted, removed, and the reason given. The
    // live `invitation_token` (a credential), `guest_id` (not granted to the
    // public API at all) and the inviter's id are not selected. Their own row
    // stays readable after removal (event_moderators_select_own_events).
    supabase
      .from('event_moderators')
      .select(
        'moderator_id, event_id, role_subtype, display_label, permissions_json, invitation_email, invitation_phone, ' +
          'invitation_sent_at, invitation_expires_at, accepted_at, removed_at, removal_reason, created_at, updated_at',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Prep-list items they added themselves. AUTHOR-scoped on created_by, like
    // own_costs_recorded: a shared prep list must not hand one partner the
    // other's entries.
    supabase
      .from('event_preparation_items')
      .select('item_id, event_id, kind, label, notes, due_date, amount_php, completed_at, source_tag, created_at, updated_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // Budget builds they made. AUTHOR-scoped on created_by, for the same reason.
    supabase
      .from('budget_builds')
      .select('build_id, event_id, label, title, budget_php, basket, total_php, snapshot, created_at, updated_at')
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // Stage notes they SENT to a supplier on the day — their own words,
    // AUTHOR-scoped exactly like the working notes above. The sender policy is
    // event-scoped, so a coordinator who has since left the event would read
    // zero rows; read privileged and bounded by author_user_id = the subject.
    admin
      ? admin
          .from('event_stage_notes')
          .select('note_id, event_id, recipient_vendor_profile_id, body, created_at, read_at')
          .eq('author_user_id', user.id)
          .order('created_at', { ascending: true })
      : Promise.resolve(null),
    // Their founder seat, if they hold one. The granting admin is not selected.
    supabase
      .from('founder_seats')
      .select('seat_no, label, granted_at')
      .eq('user_id', user.id),
    // Suppliers they saved — and, since 2026-11-06, which of the supplier's services (null = the whole shop).
    supabase
      .from('guest_saved_vendors')
      .select('vendor_profile_id, vendor_service_id, source_event_id, saved_at')
      .eq('user_id', user.id)
      .order('saved_at', { ascending: true }),
    // Which notices they closed, when, and how many times (one notice system, 2026-11-14).
    supabase
      .from('notice_closes')
      .select('notice_key, closed_at, close_count')
      .eq('user_id', user.id)
      .order('closed_at', { ascending: true }),
    // What they wrote to Setnayan support. Our staff's internal `admin_notes`
    // and the handler's id are not selected.
    supabase
      .from('help_messages')
      .select('public_id, topic, subject, body, sender_name, sender_email, status, resolved_at, created_at, updated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Their own referral code(s) — made to be shared, not a secret.
    supabase
      .from('referral_codes')
      .select('code, created_at')
      .eq('owner_user_id', user.id)
      .order('created_at', { ascending: true }),
    // Reservations they made on a supplier's time slots. AUTHOR-scoped on
    // created_by. The id of whoever cancelled is not selected; the reason they
    // were given is.
    supabase
      .from('service_slot_reservations')
      .select(
        'reservation_id, event_id, vendor_profile_id, vendor_service_id, reserved_date, party_size, status, guest_note, ' +
          'confirmed_at, cancelled_at, cancel_reason, created_at, updated_at',
      )
      .eq('created_by', user.id)
      .order('created_at', { ascending: true }),
    // Their account-level face profile — METADATA ONLY, like face_enrollments:
    // `face_vector` and `vectors` (the biometric itself) are never exported.
    supabase
      .from('user_face_profiles')
      .select(
        'profile_id, vector_model, quality_score, consent_version, consent_granted_at, revoked_at, ' +
          'source_event_ids, reuse_event_ids, created_at, updated_at',
      )
      .eq('user_id', user.id),
    // Supplier date waitlists they joined.
    supabase
      .from('vendor_date_waitlist')
      .select('waitlist_id, vendor_profile_id, event_id, requested_date, status, created_at, notified_at, accepted_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Their balance in the RETIRED supplier token balance. The currency can no
    // longer be earned or spent, but the record is still held about them.
    supabase
      .from('vendor_member_token_wallets')
      .select('vendor_id, purchased_tokens, updated_at')
      .eq('user_id', user.id),
    // Supplier teams they belong (or belonged) to, and their role.
    supabase
      .from('vendor_team_members')
      .select('public_id, vendor_profile_id, role, team_label, created_at, updated_at, deactivated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    // Supplier claim scans they made as a shop's crew (2026-11-06, scanner slice 1). A supplier has no direct read
    // of this table — it sees counts, never a guest — so it is read privileged and bounded by
    // scanned_by_user_id = the subject. The guest scanned and the event are OTHER people's data and are not
    // selected: only what this person did, for which shop, when, and the number it drew.
    admin
      ? admin
          .from('supplier_scan_claims')
          .select('claim_id, vendor_profile_id, coverage_id, scan_number, mode, method, claimed_at')
          .eq('scanned_by_user_id', user.id)
          .order('claimed_at', { ascending: true })
      : Promise.resolve(null),
    // The supplier conversations this person is a HOST in (migration 20271330575424), when they joined, when they
    // left, and the note they left behind (20271330723629). Read privileged because `left_note` is withheld from the
    // `authenticated` column grant (the member reads their own through chat_thread_my_left_note()); bounded by
    // user_id = the subject. `added_by_user_id` is NOT selected — who seated them is the other host's act.
    admin
      ? admin
          .from('chat_thread_members')
          .select('thread_id, joined_at, left_at, left_note')
          .eq('user_id', user.id)
          .order('joined_at', { ascending: true })
      : Promise.resolve(null),
    // How many times this person was shown each unanswered chat blocker (migration 20271331503438) — the count that
    // sets their "Return to chat in N" hold. Own-read policy, subject-scoped.
    supabase
      .from('chat_blocker_shows')
      .select('thread_id, blocker_kind, subject_key, shown_count, first_shown_at, last_shown_at')
      .eq('user_id', user.id),
    // 🔒 RA 10173 access right (owner FINAL RULINGS 2026-11-09): the PRIVATE lines sent TO this person
    // (the subject is in `recipient_user_ids`, migrations 20271329968207 · 20271340374819). Their sender's own copy is
    // `chat_messages_authored`; this is the recipient's. Privileged when the key is present, because a host who
    // has since left the conversation still owns what was said to them; bounded by recipient_user_id = the
    // subject, fixed projection. Without the key, the person's own session reads it (the restrictive policy lets
    // a recipient read their own private lines).
    (admin ?? supabase)
      .from('chat_messages')
      .select('message_id, thread_id, sender_role, body, created_at')
      // 💬 2026-11-12: a private line may go to several people (recipient_user_ids, migration 20271340374819) —
      // this person is one of them, wherever in the list.
      .contains('recipient_user_ids', [user.id])
      .order('created_at', { ascending: true }),
  ]);

  // ── Unwrap every read through the integrity helper ──────────────────────────
  // `?? []` is banned on this route: it turns "the read failed" into the
  // assertion "you have no such records".
  const profile = singleOutcome('profile (users)', profileRes);
  const events = listOutcome('event_memberships', eventsRes);
  const ownedEvents = listOutcome<Record<string, unknown>>('owned_event_birth_data', ownedEventsRes);
  // `adminUnavailable` is passed for the same reason it is passed to the two
  // coordinator sections: without it, a run with no service key would ship
  // `vendor_profile: null` with `export_complete: true` — i.e. tell a vendor in
  // writing that Setnayan holds no business record for them, when in fact we
  // simply did not look.
  const vendorProfile = singleOutcome<{
    vendor_profile_id?: string;
    logo_url?: string | null;
    portfolio_r2_keys?: string[] | null;
  }>('vendor_profile', vendorProfileRes, adminUnavailable);
  const messages = listOutcome('chat_messages_authored', messagesRes);
  const orders = listOutcome('orders', ordersRes);
  const payments = listOutcome('payments', paymentsRes);
  const faceEnrollments = listOutcome('face_enrollments', faceEnrollmentsRes);
  const giftRecords = listOutcome('gifts_you_said_you_sent', giftRecordsRes, adminUnavailable);
  const hubViews = listOutcome('event_hub_opens', hubViewsRes, adminUnavailable);
  const dependents = listOutcome('alaga_dependents', dependentsRes);
  const godparents = listOutcome('alaga_godparents', godparentsRes);
  const communityMemberships = listOutcome('samahan_memberships', communityMembershipsRes);
  const samahanStories = listOutcome('samahan_stories', samahanStoriesRes);
  const samahanMessages = listOutcome('samahan_messages', samahanMessagesRes);
  const coordinatorConsents = listOutcome('coordinator_access_consents', coordinatorConsentsRes);
  const marketingShareConsents = listOutcome('marketing_share_consents', marketingShareConsentsRes);
  const papicFreeGrantClaims = listOutcome('papic_free_grant_claims', papicFreeGrantClaimsRes);
  const userUnfollows = listOutcome('user_unfollows', userUnfollowsRes);
  const inviteMutes = listOutcome('invite_mutes', inviteMutesRes);
  const chatMutes = listOutcome('chat_thread_mutes', chatMutesRes);
  const eventTypeAsks = listOutcome('event_type_requests', eventTypeAsksRes);
  const signupAttribution = listOutcome('signup_attributions', signupAttributionRes);
  const signupSource = listOutcome('signup_sources', signupSourceRes);
  const firstRunSteps = listOutcome('first_run_steps', firstRunStepsRes);
  const vendorReuseRequests = listOutcome('vendor_reuse_requests', vendorReuseRequestsRes);
  const ownSuggestions = listOutcome('event_inspiration_suggestions', ownSuggestionsRes);
  const couplePhotoShares = listOutcome('couple_photo_shares', couplePhotoSharesRes);
  const ownCrewPasses = listOutcome('vendor_crew_passes', ownCrewPassesRes);
  const ownHearts = listOutcome('chat_message_hearts', ownHeartsRes);
  const ownMoodBoardChanges = listOutcome('mood_board_changes_made', ownMoodBoardChangesRes);
  const ownFeeDisputes = listOutcome('booking_fee_disputes_raised', ownFeeDisputesRes);
  const ownPollVotes = listOutcome('chat_poll_votes', ownPollVotesRes);
  const ownCakeDesigns = listOutcome('cake_designs_sent', ownCakeDesignsRes);
  const ownGownDesigns = listOutcome('gown_designs_sent', ownGownDesignsRes);
  const ownRingDesigns = listOutcome('ring_designs_sent', ownRingDesignsRes);
  const ownBagDesigns = listOutcome('bag_designs_sent', ownBagDesignsRes);
  const ownBouquetDesigns = listOutcome('bouquet_designs_sent', ownBouquetDesignsRes);
  const ownGownFittings = listOutcome('gown_fittings_of_her_designs', ownGownFittingsRes, adminUnavailable);
  const ownShoeDesigns = listOutcome('shoe_designs_sent', ownShoeDesignsRes);
  const ownShoeFittings = listOutcome('shoe_fittings_of_their_designs', ownShoeFittingsRes, adminUnavailable);
  const ownShoeFeet = listOutcome('shoe_feet_kept', ownShoeFeetRes);
  const ownFocusPutOffs = listOutcome('admin_focus_put_offs', ownFocusPutOffsRes);
  const ownEventPutOffs = listOutcome('event_today_put_offs', ownEventPutOffsRes);
  const workingNotes = listOutcome(
    'vendor_working_notes_authored',
    workingNotesRes,
    adminUnavailable,
  );
  const broadcastsSent = listOutcome(
    'coordinator_broadcasts_sent',
    broadcastsSentRes,
    adminUnavailable,
  );
  const dayRequests = listOutcome('day_requests_authored', dayRequestsRes);
  const accessRequests = listOutcome('event_access_requests_made', accessRequestsRes);
  const changeRequests = listOutcome('event_changes_proposed', changeRequestsRes);
  const eventRemovalReasons = listOutcome(
    'event_removals_asked_for',
    eventRemovalReasonsRes,
  );
  const ownCosts = listOutcome('own_costs_recorded', ownCostsRes);
  const ownColourGrants = listOutcome('own_colour_access_held', ownColourGrantsRes);
  const ownColourChanges = listOutcome('own_colour_changes_made', ownColourChangesRes);
  const ledger = listOutcome<LedgerExportRow>('payment_ledger', ledgerRes);
  const ledgerSuppliers = listOutcome<LedgerSupplierRow>('payment_ledger_suppliers', ledgerSuppliersRes);
  const ledgerRefunds = listOutcome<Record<string, unknown>>('supplier_refunds_received', ledgerRefundsRes);
  const notificationsReceived = listOutcome('notifications_received', notificationsRes);
  const receipts = listOutcome('receipts', receiptsRes);
  const orderHistory = listOutcome('order_history', orderHistoryRes);
  const accountDeletionRequests = listOutcome('account_deletion_requests', accountDeletionRequestsRes);
  const chatReadMarkers = listOutcome('chat_read_markers', chatReadMarkersRes);
  const compGrants = listOutcome('comps_given_to_you', compGrantsRes);
  const eventTypeSignups = listOutcome('notify_me_signups (event types)', eventTypeSignupsRes, adminUnavailable);
  const weddingTypeSignups = listOutcome('notify_me_signups (wedding types)', weddingTypeSignupsRes);
  const eventLeaveNotes = listOutcome('event_leave_notes', eventLeaveNotesRes, adminUnavailable);
  const creatorChapters = listOutcome('creator_chapters', creatorChaptersRes);
  const articleReplies = listOutcome('article_replies', articleRepliesRes);
  const articleVotes = listOutcome('article_helpful_votes', articleVotesRes);
  const articleFollows = listOutcome('article_spaces_followed', articleFollowsRes);
  const articleEmail = listOutcome('article_reply_emails_asked_for', articleEmailRes);
  const articlePollVotes = listOutcome('article_poll_votes', articlePollVotesRes);
  const voucherEligibility = listOutcome('vouchers_you_were_offered', voucherEligibilityRes);
  const cohostRoles = listOutcome('cohost_roles', cohostRolesRes);
  const prepItems = listOutcome('prep_items_added', prepItemsRes);
  const budgetBuilds = listOutcome('budget_builds_made', budgetBuildsRes);
  const stageNotes = listOutcome('stage_notes_sent', stageNotesRes, adminUnavailable);
  const founderSeat = listOutcome('founder_seat', founderSeatRes);
  const savedSuppliers = listOutcome('saved_suppliers', savedSuppliersRes);
  const noticesClosed = listOutcome('notices_closed', noticeClosesRes);
  const helpMessages = listOutcome('help_messages_sent', helpMessagesRes);
  const referralCodes = listOutcome('referral_codes', referralCodesRes);
  const reservations = listOutcome('reservations_made', reservationsRes);
  const faceProfile = listOutcome('face_profile', faceProfileRes);
  const dateWaitlists = listOutcome('date_waitlists_joined', dateWaitlistsRes);
  const tokenBalances = listOutcome('retired_token_balances', tokenBalancesRes);
  const teamMemberships = listOutcome('supplier_team_memberships', teamMembershipsRes);
  const supplierScans = listOutcome('supplier_scans_made', supplierScansRes, adminUnavailable);
  const chatSeats = listOutcome('chat_conversations_hosted', chatSeatsRes, adminUnavailable);
  const blockerShows = listOutcome('chat_blocker_shows', blockerShowsRes);
  const privateReceived = listOutcome('chat_private_messages_received', privateReceivedRes);

  // Receipt links for the ledger: presigned from the payment-proof folder of the
  // row's OWN event (the only folder its writer accepts), with the expiry the
  // file states beside each link. A link that cannot be made keeps the durable
  // key in the row and says so — never a silent null.
  const receiptLinks = new Map<string, ReceiptLink>();
  const receiptExpiresAt = new Date(Date.now() + RECEIPT_LINK_TTL_SECONDS * 1000).toISOString();
  await Promise.all(
    ledger.rows.map(async (row) => {
      const key = typeof row.proof_r2_key === 'string' ? row.proof_r2_key : null;
      const eventId = typeof row.event_id === 'string' ? row.event_id : null;
      if (!key || !eventId || typeof row.payment_id !== 'string') return;
      try {
        const url = await displayUrlForPrivateStoredAsset(key, budgetPaymentProofPolicy(eventId), {
          ttlSeconds: RECEIPT_LINK_TTL_SECONDS,
        });
        if (url) receiptLinks.set(row.payment_id, { url, expiresAt: receiptExpiresAt });
      } catch {
        // Left out of the map: shapeLedgerRows notes it on the row.
      }
    }),
  );

  // Resolve the vendor's own media to usable URLs (additive — the raw r2:// keys
  // remain inside vendor_profile.* and each media row). RLS-enforced reads, so
  // a vendor only ever exports their OWN media.
  const vp = vendorProfile.row;

  let vendorPortfolioMedia: string[] = [];
  let vendorSubmittedMedia: unknown[] = [];
  let vendorMediaIncomplete: string | null = null;
  // Both media sections hang off `vp`, so when the profile read did not happen
  // they resolve to `[]` with nothing said — the silent empty, one level down.
  // A vendor whose portfolio is 40 photos would be handed two empty arrays and
  // `export_complete: true`. Named here through the same helper so the wording
  // matches every other NOT READ notice on this route.
  if (!vp && vendorProfile.incomplete) {
    vendorMediaIncomplete = listOutcome(
      'vendor_portfolio_media + vendor_submitted_media',
      null,
      adminUnavailable,
    ).incomplete;
  }
  if (vp) {
    vendorPortfolioMedia = await displayUrlsForStoredAssets([
      vp.logo_url ?? null,
      ...(vp.portfolio_r2_keys ?? []),
    ]);
    if (vp.vendor_profile_id) {
      const mediaRes = await supabase
        .from('editorial_vendor_media')
        .select(
          'public_id, event_id, media_type, still_r2_key, boomerang_r2_key, caption, moderation_state, created_at',
        )
        .eq('vendor_profile_id', vp.vendor_profile_id);
      const media = listOutcome<Record<string, unknown>>('vendor_submitted_media', mediaRes);
      vendorMediaIncomplete = media.incomplete;
      vendorSubmittedMedia = await Promise.all(
        media.rows.map(async (m) => ({
          ...m,
          media_urls: await displayUrlsForStoredAssets([
            (m.still_r2_key as string | null) ?? null,
            (m.boomerang_r2_key as string | null) ?? null,
          ]),
        })),
      );
    }
  }

  // Sections that FAILED or were NOT READ. Empty on a clean run — which is what
  // lets `export_complete` below be a true assertion rather than a hope.
  const incompleteSections = collectIncomplete([
    profile,
    eventLeaveNotes,
    events,
    ownedEvents,
    vendorProfile,
    { incomplete: vendorMediaIncomplete },
    messages,
    orders,
    payments,
    faceEnrollments,
    giftRecords,
    hubViews,
    dependents,
    godparents,
    communityMemberships,
    coordinatorConsents,
    marketingShareConsents,
    workingNotes,
    broadcastsSent,
    dayRequests,
    accessRequests,
    changeRequests,
    ownCosts,
    ownColourGrants,
    ownColourChanges,
    ledger,
    ledgerSuppliers,
    ledgerRefunds,
    couplePhotoShares,
    ownCrewPasses,
    ownHearts,
    ownMoodBoardChanges,
    ownFeeDisputes,
    ownPollVotes,
    ownCakeDesigns,
    ownGownDesigns,
    ownRingDesigns,
    ownBagDesigns,
    ownBouquetDesigns,
    ownGownFittings,
    ownShoeDesigns,
    ownShoeFittings,
    ownShoeFeet,
    ownFocusPutOffs,
    ownEventPutOffs,
    // ⚠ These ten were read and shipped but missing from this list until
    // 2026-11-05, so a failed read rendered `[]` under export_complete: TRUE —
    // the silent empty this file exists to prevent. Now pinned by
    // personal-data-export-sections-are-counted.test.ts.
    samahanStories,
    samahanMessages,
    papicFreeGrantClaims,
    userUnfollows,
    inviteMutes,
    chatMutes,
    eventTypeAsks,
    signupAttribution,
    signupSource,
    firstRunSteps,
    vendorReuseRequests,
    ownSuggestions,
    eventRemovalReasons,
    // The 39 undecided, sorted (2026-11-05).
    notificationsReceived,
    receipts,
    orderHistory,
    accountDeletionRequests,
    chatReadMarkers,
    compGrants,
    eventTypeSignups,
    weddingTypeSignups,
    creatorChapters,
    articleReplies,
    articleVotes,
    articleFollows,
    articleEmail,
    articlePollVotes,
    voucherEligibility,
    cohostRoles,
    prepItems,
    budgetBuilds,
    stageNotes,
    founderSeat,
    savedSuppliers,
    noticesClosed,
    helpMessages,
    referralCodes,
    reservations,
    faceProfile,
    dateWaitlists,
    tokenBalances,
    teamMemberships,
    supplierScans,
    chatSeats,
    blockerShows,
    privateReceived,
  ]);

  const exported = {
    exported_at: new Date().toISOString(),
    note: 'RA 10173 personal data export · Setnayan V1',
    // Who prepared this file — only stated when it was NOT the person
    // themselves, so the self-serve file stays byte-for-byte what it was: a
    // Setnayan admin prepared it on the person's request
    // (/admin/users/[userId]/export), and that is logged on their account.
    ...(forAdmin ? { prepared_by: 'A Setnayan admin, at your request' } : {}),
    // TRUE only when every section below was read without error. When false,
    // the failed sections are named at the end of `not_included` and their
    // empty arrays must NOT be read as "no such records exist".
    export_complete: incompleteSections.length === 0,
    media_note:
      'Media links are time-limited (presigned). The durable record is the r2:// keys inside vendor_profile / vendor_submitted_media.',
    auth: {
      user_id: user.id,
      email: user.email,
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at,
    },
    profile: profile.row,
    event_memberships: events.rows,
    // RA 10173 (PR-G) — the sensitive birth fields the user opted in to (BaZi
    // date-check), for events they own. Flattened to the birth-relevant fields
    // so the export is explicit about what sensitive data Setnayan holds.
    // SEC-2b: rows now come FLAT off public.events_host (the host-scoped view)
    // rather than as an `events` embed under an event_members row — see the
    // query above. Kept tolerant of either shape so the mapping is not the
    // thing that breaks if the query is ever restructured again.
    owned_event_birth_data: ownedEvents.rows.map((row) => {
      const rawEv = (row as { events?: unknown }).events;
      const embedded = (Array.isArray(rawEv) ? rawEv[0] : rawEv) as Record<string, unknown> | null;
      const ev = embedded ?? (row as Record<string, unknown>);
      return {
        event_id: (row as { event_id?: string }).event_id ?? null,
        public_id: (ev?.public_id as string | null) ?? null,
        display_name: (ev?.display_name as string | null) ?? null,
        event_date: (ev?.event_date as string | null) ?? null,
        ceremony_type: (ev?.ceremony_type as string | null) ?? null,
        secondary_ceremony_type: (ev?.secondary_ceremony_type as string | null) ?? null,
        partner_a_birth_date: (ev?.partner_a_birth_date as string | null) ?? null,
        partner_a_birth_time: (ev?.partner_a_birth_time as string | null) ?? null,
        partner_b_birth_date: (ev?.partner_b_birth_date as string | null) ?? null,
        partner_b_birth_time: (ev?.partner_b_birth_time as string | null) ?? null,
        bazi_birthdata_consent_at: (ev?.bazi_birthdata_consent_at as string | null) ?? null,
      };
    }),
    // 🪪 A staff uid leaves as a label ("Setnayan staff"), never the uid — `VENDOR_PROFILE_EXPORT_STAFF_LABELS`.
    vendor_profile: vendorProfileForExport(vendorProfile.row),
    vendor_portfolio_media: vendorPortfolioMedia,
    vendor_submitted_media: vendorSubmittedMedia,
    // 🔒 An ADMIN-PREPARED file carries no message text: Setnayan staff never
    // read chat bodies (lint-admin-chat-guard · the published trust promise),
    // and a file an admin downloads is a file an admin can open. Metadata
    // stays; the text is named in `not_included` with how the person gets it.
    chat_messages_authored: forAdmin ? withoutMessageText(messages.rows) : messages.rows,
    // RA 10173 (2026-07-05) — the subject's own commerce + biometric records.
    orders: orders.rows,
    payments: payments.rows,
    // Biometric CONSENT metadata only — raw face_vector embeddings are
    // intentionally excluded from the export.
    face_enrollments: faceEnrollments.rows,
    // What you told a host you sent as a gift, in your own words — the amount,
    // your message, the name it carries and when. Setnayan never held or saw
    // the money. A screenshot you attached is held privately for that host
    // (`screenshot_held`); it is not copied into this file.
    gifts_you_said_you_sent: giftRecords.rows,
    // When you last opened an event's Event Hub with your own invitation — what its hosts' "Who's here" card
    // showed. One time per event, deleted after a day.
    event_hub_opens: hubViews.rows,
    // RA 10173 (2026-07-17) — Alaga records (guardian-stored, claimed-as-own,
    // and handed-over history) + godparent edges. Consent stamps included.
    alaga_dependents: dependents.rows,
    alaga_godparents: godparents.rows,
    // Samahan memberships — group name (user-chosen), role, joined_at.
    samahan_memberships: communityMemberships.rows,
    // Samahan stories the subject posted that are still live (24-hour
    // lifetime) — metadata only; the clip file itself is deleted at expiry.
    samahan_stories: samahanStories.rows,
    // Usapan messages the subject wrote, including ones they took down.
    samahan_messages: forAdmin ? withoutMessageText(samahanMessages.rows) : samahanMessages.rows,
    // RA 10173 (2026-07-19) — consent receipts the subject gave: coordinator
    // data-sharing consents (grant + revocation stamps) and marketing-share
    // consents (per-artifact FB-feature grants incl. post/take-down evidence).
    coordinator_access_consents: coordinatorConsents.rows,
    marketing_share_consents: marketingShareConsents.rows,
    papic_free_grant_claims: papicFreeGrantClaims.rows,
    user_unfollows: userUnfollows.rows,
    invite_mutes: inviteMutes.rows,
    chats_you_muted: chatMutes.rows,
    event_type_requests: eventTypeAsks.rows,
    signup_attribution: signupAttribution.rows,
    signup_source: signupSource.rows,
    first_run_steps: firstRunSteps.rows,
    vendor_reuse_requests: vendorReuseRequests.rows,
    // 🤝🖼 Photos the subject suggested to couples' boards as a booked supplier (author-scoped).
    inspiration_suggestions_sent: ownSuggestions.rows,
    // 📸 Photos the subject shared to suppliers' service cards (author-scoped; consent · credit · who sees it).
    photos_shared_to_suppliers: couplePhotoShares.rows,
    crew_passes: ownCrewPasses.rows,
    chat_message_hearts: ownHearts.rows,
    // RA 10173 (2026-07-21) — coordinator-workspace prose the subject AUTHORED.
    // Author-scoped, never event-scoped (see the WHY blocks at each select).
    // Read privileged so a coordinator whose grant was later revoked still
    // receives the words they wrote (see the bounded-bypass block above).
    vendor_working_notes_authored: workingNotes.rows,
    coordinator_broadcasts_sent: broadcastsSent.rows,
    // The day-of notes the subject wrote (§10 #2/#6), author-scoped.
    day_requests_authored: dayRequests.rows,
    // Access the subject ASKED for (not what they were granted — that lives on
    // the moderator record).
    event_access_requests_made: accessRequests.rows,
    // Changes the subject PROPOSED (8 Nov 2026) — their note and the answer; never the guests' details.
    event_changes_proposed: changeRequests.rows,
    event_removals_asked_for: eventRemovalReasons.rows,
    // The costs the subject recorded themselves — author-scoped, so a shared
    // wedding budget never hands one partner the other's entries.
    own_costs_recorded: ownCosts.rows,
    // The standing colour access this subject HOLDS on other people's mood
    // boards — a live capability attached to their account, subject-scoped.
    own_colour_access_held: ownColourGrants.rows,
    // The colours this subject changed under that access, and whether the
    // couple put each one back. Author-scoped.
    own_colour_changes_made: ownColourChanges.rows,
    // The Mood Board photo changes this subject made under Mood Board Edit, and whether the owners undid each one.
    // Author-scoped.
    mood_board_changes_made: ownMoodBoardChanges.rows,
    // The booking fees this subject disputed, in their words, and what Setnayan decided. Author-scoped.
    booking_fee_disputes_raised: ownFeeDisputes.rows,
    // 🗳 The votes the subject cast on chat polls (which choice, when). Author-scoped.
    chat_poll_votes: ownPollVotes.rows,
    // 🎂 The cake designs the subject sent from the chat's Cake Maker (their picks and the estimate). Author-scoped.
    cake_designs_sent: ownCakeDesigns.rows,
    // 👗 The gown designs the subject sent from the chat's Attire Maker (her design, her numbers, the estimate). Author-scoped.
    gown_designs_sent: ownGownDesigns.rows,
    // 💍 The ring designs the subject sent from the chat's Ring Maker (the set, the stones, their sizes). Author-scoped.
    ring_designs_sent: ownRingDesigns.rows,
    // 👜 The bag designs the subject sent from the chat's Bag Maker (her design and her copies' names). Author-scoped.
    bag_designs_sent: ownBagDesigns.rows,
    // 💐 The bouquet designs the subject sent from the chat's Bouquet Maker (her design, her copies' names). Author-scoped.
    bouquet_designs_sent: ownBouquetDesigns.rows,
    // 📏 The designer's tape on the gown designs she sent (her body, measured by the shop). Read-only; the shop's
    // own staff id is not in the projection.
    gown_fittings_of_her_designs: ownGownFittings.rows.map((r) => {
      const { gown_designs: _join, ...row } = r as Record<string, unknown>;
      return row;
    }),
    // 👟 The shoe designs the subject sent from the chat's Shoe Maker (their design in words, the feet sent with it).
    shoe_designs_sent: ownShoeDesigns.rows,
    // 📏 The shoemaker's fit on the shoe designs they sent (their feet, measured by the shop). Read-only.
    shoe_fittings_of_their_designs: ownShoeFittings.rows.map((r) => {
      const { shoe_designs: _join, ...row } = r as Record<string, unknown>;
      return row;
    }),
    // 👣 The feet the subject kept on their own record for a next pair.
    shoe_feet_kept: ownShoeFeet.rows,
    // ⏭ An admin's own Focus items put off with "Do it tomorrow". Owner-scoped.
    admin_focus_put_offs: ownFocusPutOffs.rows,
    // ⏭ The subject's own event Today rows put off with "Do it tomorrow". Owner-scoped.
    event_today_put_offs: ownEventPutOffs.rows,
    // RA 10173 (2026-09-11) — the payments this couple logged on events they
    // own, each naming the supplier it was paid to. See lib/export-payment-ledger.
    payment_ledger: shapeLedgerRows(ledger.rows, ledgerSuppliers.rows, receiptLinks),
    payment_ledger_note:
      'Every payment you logged against a supplier on an event you own, with the supplier’s confirmation, any “it never reached me” and Setnayan’s ruling. receipt_link is presigned and stops working at receipt_link_expires_at; the durable record of each receipt is proof_r2_key.',
    // Supplier Build 2 (2026-11-09) — the refunds a supplier recorded giving you back on an event you own, each naming
    // the supplier. A removed one stays, with removed_at. See lib/export-payment-ledger (REFUND_EXPORT_*).
    supplier_refunds_received: shapeRefundRows(ledgerRefunds.rows, ledgerSuppliers.rows),
    // ── Added 2026-11-05: the record types that were missing (see
    // lib/export-completeness.ts). Each is scoped to you.
    // What Setnayan told you in the app. An admin-prepared file leaves out each
    // notification's text, because it can quote a message someone sent you.
    notifications_received: forAdmin ? withoutMessageText(notificationsReceived.rows) : notificationsReceived.rows,
    // Your BIR official receipts, as issued to you.
    receipts: receipts.rows,
    // The step-by-step history of your own orders.
    order_history: orderHistory.rows,
    account_deletion_requests: accountDeletionRequests.rows,
    // When you last read each conversation, and which you archived.
    chat_read_markers: chatReadMarkers.rows,
    // Charges Setnayan waived for you.
    comps_given_to_you: compGrants.rows,
    // "Tell me when you support my event" sign-ups.
    notify_me_signups: { event_types: eventTypeSignups.rows, wedding_types: weddingTypeSignups.rows },
    // The notes you kept for yourself when you left an event.
    event_leave_notes: eventLeaveNotes.rows,
    creator_chapters: creatorChapters.rows,
    // Replies they wrote under articles.
    article_replies: articleReplies.rows,
    // The posts and replies they found helpful, and the spaces they follow, on Articles.
    article_helpful_votes: articleVotes.rows,
    article_spaces_followed: articleFollows.rows,
    article_reply_emails_asked_for: articleEmail.rows,
    article_poll_votes: articlePollVotes.rows,
    vouchers_you_were_offered: voucherEligibility.rows,
    // Co-host and coordinator roles you were given on other people's events.
    cohost_roles: cohostRoles.rows,
    // Prep-list items and budget builds you made yourself (author-scoped).
    prep_items_added: prepItems.rows,
    budget_builds_made: budgetBuilds.rows,
    // Day-of notes you sent to a supplier (author-scoped).
    stage_notes_sent: stageNotes.rows,
    founder_seat: founderSeat.rows,
    saved_suppliers: savedSuppliers.rows,
    // Notices you closed (Got it / Not now / Hide), so they stay closed on a new phone.
    notices_closed: noticesClosed.rows,
    // What you wrote to Setnayan support.
    help_messages_sent: helpMessages.rows,
    referral_codes: referralCodes.rows,
    reservations_made: reservations.rows,
    // Your face profile's consent record — never the face data itself.
    face_profile: faceProfile.rows,
    date_waitlists_joined: dateWaitlists.rows,
    // Your balance in the supplier token balance, which is retired.
    retired_token_balances: tokenBalances.rows,
    supplier_team_memberships: teamMemberships.rows,
    // Claim scans you made as a supplier's crew — what you scanned for which shop, when, and its number. The guest
    // you scanned is theirs, not yours, and is not in your file.
    supplier_scans_made: supplierScans.rows,
    // The supplier conversations you are (or were) a host in — joined, left, and the note you left.
    chat_conversations_hosted: chatSeats.rows,
    // How often each unanswered chat reminder was shown to you.
    chat_blocker_shows: blockerShows.rows,
    // The private messages sent TO you inside a shared chat — only you and their sender could read them. An
    // admin-prepared file carries no message text (the same rule as chat_messages_authored).
    chat_private_messages_received: forAdmin ? withoutMessageText(privateReceived.rows) : privateReceived.rows,
    not_included: [
      // CORRECTED 2026-07-21 — the previous single line claimed "no user-scoped
      // access-log table in V1". That was FALSE: supabase/migrations/
      // 20270212405352 creates public.admin_data_access_log with an
      // `accessed_user_id` column and an index its own comment labels
      // "(subject-access)". The two claims are now separated and each is true.
      'API-access audit log — genuinely does not exist: the 0033 gateway ships api_keys only and V1 has no public API endpoints, so no per-request access trail was ever recorded.',
      'admin_data_access_log — this DOES exist and IS keyed to you (accessed_user_id): it records which Setnayan admin viewed your account, when, and on which surface. It is not shipped in this file because each row also names the admin who looked, and the disclosure shape for that is pending DPO review. Request it from the DPO and it will be provided.',
      'face_vector embeddings (biometric raw data — metadata only is exported)',
      'active loved-one claim_token values (live bearer secrets — never exported)',
      'working notes + day-of broadcasts authored by OTHERS (third-party personal data — the export ships what the subject wrote, not what they received)',
      'in payment_ledger, the account ids of the supplier-side people and the Setnayan admin who confirmed, refused or ruled on a payment (their identifiers, not yours — what each of them recorded, and when, IS included)',
      'in supplier_refunds_received, the account ids of the supplier-side people who recorded or removed a refund (their identifiers, not yours — the amount, day, reason and when ARE included)',
      // 2026-11-05 — what the new sections deliberately leave out, so a field
      // that is missing reads as a decision, not an accident.
      'Setnayan staff’s internal notes on your records — the note on an account-deletion request, the reason written for a comp, the notes on a help message — and the ids of the staff who handled them. When each was handled IS included.',
      'in order_history, who pressed each step is given as a role (you, an admin, the system), not as an account id, and our internal bookkeeping field is left out',
      'in cohost_roles, the live invitation token (a working key — never exported)',
      'your face profile’s face vectors (biometric raw data — the consent record only is exported, as with face_enrollments)',
      'the fraud-prevention device identifier (see /privacy § Device identifier), enforcement actions on a supplier’s shop, and a supplier’s private notes about a client — whether these belong in this file is awaiting a decision. Until then, request them from the DPO.',
      ...(forAdmin ? [ADMIN_PREPARED_WITHHELD] : []),
      ...(forAdmin
        ? [
            'the TEXT of your notifications — this file was prepared by a Setnayan admin, and a notification can quote a message someone sent you. Each notification is still listed (when, what kind, read or not). To get the text, sign in and use Profile › Download my data.',
          ]
        : []),
      // Anything that failed or went unread on THIS run, named. Empty on a
      // clean export; `export_complete` above is the machine-readable twin.
      ...incompleteSections,
    ],
  };

  return exported;
}

/** The file as a download — the same headers the self-serve door always sent. */
export function personalDataExportResponse(
  exported: Record<string, unknown>,
  userId: string,
): NextResponse {
  return new NextResponse(JSON.stringify(exported, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="setnayan-data-${userId}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
