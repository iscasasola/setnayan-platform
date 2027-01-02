/**
 * Vendors tab — Plan + Budget Accordion (server entry).
 *
 * Design-locked in Vendors_Plan_Budget_Tab_Spec_2026-05-31.md. Replaces the
 * flat StatsStrip + AddVendorForm + VendorCard list with a scroll-driven
 * sticky-header accordion that fuses the couple's PLAN (shortlist + picks per
 * category, grouped into the 10 taxonomy folders) with their BUDGET (Chosen
 * total + projected Range vs target). Same event_vendors data + same server
 * actions (createVendor / updateVendorStatus / deleteVendor + the no-cron
 * review sweep) — a new surface, not a schema change.
 *
 * The page returns bare content; the dashboard [eventId]/layout.tsx provides
 * the tab chrome + outer <main> (matching the old flat-list page's pattern).
 * The old page is preserved at page.flat-list.bak.tsx.txt (not compiled).
 */

import { askWasTakenBack } from '@/lib/withdrawn-ask';
import { daysUntilEventDay, manilaTodayISO } from '@/lib/event-board';
import { routes } from '@/lib/routes';
import { FINDABLE_SHOP_GATE, shopVerifiedNote, threadShowsNotYetVerified } from '@/lib/findable-shop';
import { readOnePerEventGroups } from '@/lib/one-per-event';
import { Spotlight } from '@/app/_components/spotlight';
import { HOST_PAGE_TOURS, HOST_PAGE_TOURS_AFTER } from '@/lib/host-page-tours';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { NotSharedWithYou } from '../_components/not-shared-with-you';
import { profileSetup, resolveProfileByEvent } from '@/lib/event-type-profile';

import { getCurrentUser } from '@/lib/auth';
import { startRead } from '@/lib/start-read';
import { readAskedPackages, readBookedPackages } from '@/lib/booked-packages';
import { partOfPackageLabel } from '@/lib/package-part';
import { readPackageParts } from '@/lib/package-part.server';
import { readServiceLabels } from '@/lib/service-labels';
import { getIapGate, isStoreShellRequest } from '@/lib/request-platform';
import { setnayanAiTierInApp } from '@/lib/iap/setnayan-ai-in-app.server';
import { storeShellAllowsPaidFeature } from '@/lib/store-shell';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readEventNeedsFor } from '@/lib/event-needs-read.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { agreedTotalNow, fetchChangeLinesByVendor } from '@/lib/agreed-total-and-its-changes';
import { buildBenchStandings } from '@/lib/conversation-list';
import { priceablePax, resolveLivePax } from '@/lib/pax';
import type { SupplierStanding } from '@/lib/supplier-standing';
import { emitNotification } from '@/lib/notification-emit';
import { resolveVendorDisplayName } from '@/lib/vendors';
import { claimReveals, invitedCoupleName, revealFor, type AnsweredClaimAsk, type ClaimReveal } from '@/lib/supplier-corrections';
import { readEventVendorsMeasured } from '@/lib/event-vendors-read';
import { teamCountsLine, teamRows, type TeamRowFacts } from '@/lib/your-team-rows';
import type { BookedFacts } from '@/lib/booked-rows';
import { coveredKeyOf } from '@/lib/supplier-where';
import { bookingMoneyMoved } from '@/lib/booking-money-moved';
import { suppliersOpeningTab, buildTally, suppliersDateFact, suppliersPlaceFact, type LiveTallyBase } from '@/lib/suppliers-shell';
import { dateFitOf, takenOnWords, type DateFit } from '@/lib/calendar-truth';
import { readCalendarTruth } from '@/lib/calendar-truth.server';
import { readOpenDateChange } from '@/lib/date-change.server';
import { buildLinesOf, buildMoneyOf, buildSnapshotOf, buildViewOf } from '@/lib/suppliers-build';
import { displayBuildTitle, normalizeBuildTitle, sortSavedBuilds } from '@/lib/named-builds';
import { BLOCKED_LOCK_ROW, someCategoryNeedsItsServicesNamed } from '@/lib/explore-info-copy';
import { pickVenueBookingRows, type VenueBookingRow } from '@/lib/event-venues';
import { regionLabel } from '@/lib/region-source';
import { plannedTileIdSet } from '@/lib/leaf-suggestions';
import { addedCategoriesOf, resolveBenchRing, ringBuildCount } from '@/lib/explore-in-plan';
import { starterTilesFor } from '@/lib/supplier-find';
import { readFindGrid } from '@/lib/find-grid.server';
import { readFindCategories } from '@/lib/find-categories.server';
import { buildMyList, listWaitsWords, quoteOf, type SetBudget } from '@/lib/my-list';
import { readEventToPay } from '@/lib/event-to-pay.server';
import { owedPhpOf, paidPhpOf, owedVendorIdsOf } from '@/lib/budget-truth';
import { addOwnCategoriesFromRows } from '@/lib/add-your-own';
import { FindGrid } from './_components/find-grid';
import { SetsControl } from './_components/sets-sheet';
import { readCompareFacts, type CompareReads } from '@/lib/category-compare.server';
import type { CompareFacts } from '@/lib/category-compare';
import { MyList } from './_components/my-list';
import { hasVerifiedBadge } from '@/lib/verified-badge';
import { readUnreadChatCountsByThread } from '@/lib/vendor-unread-threads';
import { benchUnreadFrom } from '@/lib/bench-unread';
import { isTrueNameTier } from '@/lib/vendor-tier-caps';
import { isVerifiedForReach, reachCeilingKm, resolveDeclaredRings } from '@/lib/vendor-service-radius';
import { buildPlanBudgetModel, type VendorEnrichment } from '@/lib/vendors-plan-budget';
import { fetchPlanGroupScope } from '@/lib/plan-groups-by-event-type';
import { depositStepOf, type DepositStep } from '@/lib/deposit-pay-step';
import { readRegisteredAfter } from '@/lib/registered-after';
import { resolveAllocationInputs, fetchSavedAllocationPlan } from '@/lib/budget-allocation-data';
import { resolvePlanned, suggestedPlanByBucket } from '@/lib/budget-ledger';
import { computeBudgetAllocation } from '@/lib/budget-allocation';
import { vendorBudgetFitRatio } from '@/lib/vendor-budget-fit';
import {
  allHoldingEventIds,
  countInquiringCouples,
  groupHoldsByVendor,
  inquiryPairKey,
  type SameDateHold,
} from '@/lib/same-date-demand';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { buildEventBrief, type EventBriefSource } from '@/lib/event-brief';
import Link from 'next/link';
import { getTaxonomy } from '@/lib/taxonomy-db';
import {
  isSetnayanAiActiveForEvent,
  shouldOfferSetnayanAiPurchaseForEvent,
  setnayanAiOffered,
} from '@/lib/setnayan-ai';
import {
  resolveSetnayanAiPaywallEnabled,
} from '@/lib/integration-config';
import {
  BUDGET_BUILD_TABS,
  isBudgetBuildEnabled,
  type BudgetBuildTab,
} from '@/lib/budget-build';
import type { ChatInquiryStatus } from '@/lib/chat';
import { haversineKm } from '@/lib/distance';
import { nearestKm, pinOf } from '@/lib/mall-card';
import { readBranchPins } from '@/lib/supplier-places.server';
import { readNearAnchors } from '@/lib/find-near-anchors.server';
import { type NearPin } from '@/lib/find-sort-choices';
import { publicUrlForStoredAsset } from '@/lib/uploads';
import { readShopFileServes, shopFileUrl } from '@/lib/supplier-file-sign.server';
import {
  bucketVendorsByGroup,
  canonicalServiceToPlanGroupId,
  PLAN_GROUPS,
  type EventVendorRowInput,
} from '@/lib/wedding-plan-groups';
import { getCanonicalBuckets, servicesInFolder } from '@/lib/vendor-counts';
import { readInviteStatusByVendorId } from '@/lib/supplier-invite-status.server';
import { readWaitingRecordIds } from '@/lib/claim-access-asks.server';
import type { WeddingFolder } from '@/lib/taxonomy';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PlanBudgetAccordion, type VendorReviewStatus } from './_components/plan-budget-accordion';
import { completionDay, lastDayIsBefore, reviewState, type CompletionEvent } from '@/lib/completion-handshake';
import { withSupplierPart } from '@/lib/supplier-took-part';
import { FindInspirationStrip, InspirationBoardSheet } from './_components/find-inspiration';
import { findBoardHref } from '@/lib/find-inspiration';
import { InspirationBoardBody } from '../studio/mood-board/_components/mood-board-editor';
import { readFindInspiration } from '@/lib/find-inspiration.server';
import type { FindInspiration } from '@/lib/find-inspiration';
import { Suspense, type ComponentProps } from 'react';
import {
  PendingLockProposals,
  type PendingLockProposal,
} from './_components/pending-lock-proposals';
import { isCoordinatorProposeLockEnabled } from '@/lib/coordinator-propose-lock';
import { isExploreReplanEnabled } from '@/lib/explore-replan-flag';
import { fetchBenchServiceCards } from '@/lib/bench-service-cards';
import type { BenchServiceCard } from '@/lib/bench-service-card';
import {
  blockedLockReason,
  resolveBenchCardActions,
  type BlockedLockReason,
} from '@/lib/bench-card-actions';
import { WaitingForQuotes, type WaitingInquiry } from './_components/waiting-for-quotes';
import { isBookedStatus, isBookedView } from '@/lib/booked-status';
import {
  buildShortlistFolders,
  COVER_TILE_PREFIX,
  homeTileForRow,
  LOCKED_VENDOR_STATUSES,
  planGroupForCover,
  type ShortlistVendor,
} from '@/lib/shortlist-taxonomy';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import {
  classifyAgainstBuildWindow,
  formatDayKeyLabel,
  freeDaysLine,
  resolveBuildDateWindow,
  resolveProbeWindow,
  type BuildDateWindow,
  type ProbeWindow,
  type TeamCalendarMember,
} from '@/lib/build-date-window';
import { buildCoupleFaithSet } from '@/lib/taxonomy-filters';
import { ServicesTakeover } from './_components/services-takeover';
import { SuppliersSettingsRows } from './_components/suppliers-settings-rows';
import { loadSuppliersSettings } from '@/lib/suppliers-settings.server';
import { LastSeenCapture } from '@/app/_components/last-seen/last-seen-capture';
import { DatePlaceLine } from './_components/date-place-line';
import { BookedBody } from './_components/booked-body';
import { BookedSlot } from './_components/booked-slot';
import { MerkadoGuardBanner } from './_components/merkado-guard-banner';
import { computeBuildGuard, type GuardPick } from '@/lib/merkado-guard';
import { QuoteFillRow, type FillableCategory } from './_components/quote-fill';
import { TeamClearCandidates } from './_components/team-controls';
import { ReuseBookingsPanel } from './_components/reuse-bookings-panel';
import { type SavedPlanBuild, type PlanBuildSnapshot } from './build-actions';
import {
  getBatchVendorAvailableDays,
  computeCandidateWindow,
  formatDayKey,
} from '@/lib/vendor-availability';
import { knownEventDay } from '@/lib/event-date-words';
import { CONFIRMED_VENDOR_STATUSES, formatEventDateWithPrecision, type EventDatePrecision } from '@/lib/events';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ViewerBooksProvider } from './_components/viewer-books';
import { WorkedOurEvent } from './_components/worked-our-event';
import { readHostCredits } from '@/lib/work-credits.server';
import { theDayClosed } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';
import { HelpTheHostsChoose } from './_components/help-the-hosts-choose';
import { BOOKED_SCHEDULE_PART, YOUR_TEAM_BUDGET_PART, budgetPageHref, schedulePageHref } from '@/lib/pillar-parts';
import { openDashboardEventRow } from '@/lib/event-row-once';
import { formatPhp } from '@/lib/php';
import { formatCount } from '@/lib/format-number';
import { BuyDoor } from '@/app/dashboard/[eventId]/_components/closed-controls';

// The browser tab says what the screen says ("supplier", never "vendor", in UI).
export const metadata = { title: 'Suppliers' };

type Props = {
  params: Promise<{ eventId: string }>;
  // status query param kept for backward-compat with old links; the accordion
  // ignores it (folder-scoped browsing happens in the marketplace, not here).
  // tab (2026-06-12) = the takeover section to open (summary · shortlist ·
  // build · compare · lock) — written by the takeover on every switch so
  // refresh + deep links land on the same section.
  // open (2026-06-16) = a Shortlist tile key to pre-expand (checklist "Book your
  // caterer" → ?tab=shortlist&open=catering jumps right to that category).
  // inspect (2026-07-15) = the Shortlist bench vendor to open in the desktop
  // inspector column (`v:<vendorId>`); resolved server-side to a quick-view body.
  // part = an OLD address only: `budget` (2026-09-29 → 2026-11-01) and `schedule` (2026-10-29 → 2026-11-02) drew those
  // pages here; each now FORWARDS to its own page with its query (lib/pillar-parts.ts). Booked is just the team.
  // pay (2026-10-24) = one payment's line item — carried to the Budget page, which opens its Pay sheet.
  searchParams: Promise<{
    status?: string;
    tab?: string;
    open?: string;
    inspect?: string;
    part?: string;
    pay?: string;
    settings?: string;
    /** The old Booked › Schedule address carries the Schedule page's own query (a view, a lens, a save's flash). */
    view?: string;
    ros?: string;
    note?: string;
    host_answers?: string;
    /** Carried to the Schedule page by the old `?part=schedule` forward (its requests sheet, its To do filter). */
    sheet?: string;
    filter?: string;
    announce?: string;
    /** 🔗 Booked › Team opens on this supplier's row (`event_vendors.vendor_id`) — "Not on Setnayan yet — invite them". */
    team?: string;
    /** 💡 `1` = Find with "Your inspiration board" open (`findBoardHref`, reorg R5). */
    board?: string;
    /** 🔎 `1` = Find with its box open (`findDoorHref`) — an old door, so the page opens on Find. */
    find?: string;
    /** 🛍 Find's category (owner 3 Dec 2026, drawing S2) — one shipped category tile, else every category. */
    c?: string;
    /** 🛍 Find's search words (drawing S3) — a name, a city or a word. */
    q?: string;
    /** ⫿ My list with this category's Compare open (S8) — the service card's "Compare with N others" door (S6). */
    compare?: string;
  }>;
};

type EventBudgetRow = {
  event_date: string | null;
  event_date_precision: string | null;
  estimated_budget_centavos: number | null;
  /** The couple's budget FEEL (`events.budget_band`) — the only budget answer
   *  many couples ever give. Read so budget-fit can fall back to the band-
   *  derived figure when no peso amount was stated (lib/budget-band-money). */
  budget_band: string | null;
  /** Set when the couple has locked/updated their mood board — feeds the
   *  dependency engine (florals/cake/LED/invites design from it · §4B). */
  mood_board_updated_at: string | null;
  venue_latitude: number | null;
  venue_longitude: number | null;
  /** The ceremony's own pin (Details › Venues) — with the reception's, what "Nearest" measures from. */
  ceremony_venue_latitude: number | null;
  ceremony_venue_longitude: number | null;
  /** event_type_vocab key (DB-driven, defaults to 'wedding') — scopes the
   *  Shortlist's taxonomy categories + guards faith filtering. */
  event_type: string | null;
  ceremony_type: string | null;
  secondary_ceremony_type: string | null;
  venue_setting: string | null;
  // Match-criteria columns — feed the plan-budget model + Build/Lock anchors.
  region: string | null;
  estimated_pax: number | null;
  mood_feel_key: string | null;
  date_mode: string | null;
  date_candidates: string[] | null;
  date_window_start: string | null;
  date_window_end: string | null;
  // 🗓 "Some months" (owner 2026-11-17, migration 20271355916558): the picked months, read so the date line says them.
  date_months: string[] | null;
  // 📅 The main span's last day and the day count (owner 2026-11-13) — the date · place line reads them.
  event_end_date: string | null;
  event_days: number | null;
  // Planning mode (owner 2026-06-05) — 'manual' collapses the strip + (Home)
  // turns off Setnayan AI + deadlines. Default 'guided'.
  planning_mode: string | null;
  // Per-event Setnayan AI entitlement — only consulted when the paywall flag
  // is on (lib/setnayan-ai). Optional: absent on rows selected before the col.
  setnayan_ai_active?: boolean | null;
  // The couple's onboarding plan blob — interested_categories drives the
  // Shortlist "Your plan" strip (non-wedding generic onboarding · 2026-06-28).
  style_preferences?: Record<string, unknown> | null;
};

export default async function VendorsPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  // Takeover deep-link (2026-06-12): ?tab= opens that section; anything
  // off-registry falls back to the Shortlist bench (owner 2026-06-25 — the
  // Summary cover was removed, the workspace opens straight on Shortlist).
  const sp = await searchParams;
  // 🛒 THE TAB OPENS ON FIND (owner 3 Dec 2026, DECISION_LOG 2026-12-03 "OWNER APPROVED", the README's Q1): with no
  // `?tab=` the page opens on Find, like a shopping app. Every OLD address still lands — a `?tab=` picks its body, and
  // `?open=<tile>` (Find with a category open) is now Find with that category set (`suppliersOpeningTab`).
  const namedTab: BudgetBuildTab | null = (BUDGET_BUILD_TABS as readonly string[]).includes(sp.tab ?? '')
    ? (sp.tab as BudgetBuildTab)
    : null;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 💰 THE BUDGET IS ITS OWN PAGE, OPENED FROM HOME (owner 2026-11-01, *"Okay place it in home"*). It was drawn here at
  // `?part=budget` from 2026-09-29; that address now forwards to the one Budget page, carrying `?pay=`, so an old
  // link, bookmark or notification still lands on the payment it named. Nothing in the app links it any more.
  if (sp.part === YOUR_TEAM_BUDGET_PART) redirect(budgetPageHref(eventId, { pay: sp.pay }));
  // 📅 …AND THE SCHEDULE (owner 2026-11-02, "BOOKED IS JUST THE TEAM": *"no just schedule"*). Drawn here under Booked
  // at `?part=schedule` from 2026-10-29; that address now forwards to the Schedule page with every param it carried.
  if (sp.part === BOOKED_SCHEDULE_PART) {
    redirect(
      schedulePageHref(eventId, { view: sp.view, ros: sp.ros, note: sp.note, host_answers: sp.host_answers, sheet: sp.sheet, filter: sp.filter, announce: sp.announce }),
    );
  }
  // Read by the review-badge read, a function declaration that is STARTED early
  // (see "STARTS AT ONCE") — TypeScript does not carry the narrowing above into it.
  const viewerId = user.id;

  // Event-type backstop (0053): the vendor bench is the MARKETPLACE, and
  // `marketplace_enabled = false` is the column that encodes a vendor-free type.
  // The nav has hidden this since 2026-06-27, yet the page still rendered the
  // full bench from a direct URL — including a Setnayan AI upsell, on the one
  // type where the assistant is not offered at all (owner lock 2026-07-27).
  // Gated on the COLUMN, never the type name, so a future vendor-free type is
  // covered without editing this file.
  //
  // 🧭 …AND IT IS A TAB ON EVERY EVENT NOW (owner 22 Oct 2026, "Fix both": every event wears the
  // wedding's bar — `lib/event-menu-gates.ts`). A redirect here made the Suppliers tab of a vendor-free
  // type a door that re-opened Home — the dead-tab shape the owner removed from the app's More
  // (#6725). So the page answers in its own place, in the words Find a supplier already uses, and still
  // renders NO bench and NO upsell.
  // ⚡ Wave 5 speed pass (2026-11-15): who this viewer is does not depend on the event type's profile, so it is read
  // BESIDE it instead of after it — one round trip fewer before anything is drawn. It is awaited at the same line as
  // before, so a refused read still throws from there. (On the rare event type with no marketplace it is one read the
  // early return below never uses.)
  const supabaseRead = createClient();
  const viewerRead = startRead(supabaseRead.then((sb) => fetchEventViewer(sb, eventId, user.id)));
  const profile = await resolveProfileByEvent(eventId);
  if (profile.marketplaceEnabled !== true) {
    return (
      <section className="sn-col sn-col-wide space-y-6" data-suppliers-not-listed="">
        <PageMasthead title="Suppliers" />
        <p className="text-[15px] text-ink/65">Suppliers aren&rsquo;t listed for this kind of event yet.</p>
      </section>
    );
  }

  const supabase = await supabaseRead;
  // 🗂 THE EVENT'S ROW, ONCE, AS THIS VIEWER (lib/event-row-once.ts): the layout's chrome, the menu's
  // needs, the access window and the head count are each a few columns of it — one request for all.
  openDashboardEventRow(supabase, eventId);

  // 👥 People with access (owner 2026-10-03): Suppliers is its own area. A
  // delegate the host set to Off reads no bookings (20271262573732 closed the
  // door) — say so, never draw an empty team.
  const viewer = await viewerRead;
  if (isDelegateWithoutArea(viewer, 'vendors')) {
    return <NotSharedWithYou title="Suppliers" thing="supplier list" />;
  }

  // No-cron lazy review-request sweep (PR #47, 2026-05-14). Any vendor still
  // in contracted/deposit_paid 24h after the event flips to delivered + fires
  // a review_request. Idempotent — flipped rows no longer match.
  // ⚡ AFTER THE RESPONSE, NOT IN FRONT OF IT (2026-10-20, the performance audit: it was awaited
  // inline — its read, then each flip and each notice, one after another, before anything on the
  // Suppliers screen was drawn). It is housekeeping that only matters a day after the event, the
  // same lazy-sweep shape the event layout already runs in `after()` (`sweepGuardNotifications`).
  // The flip shows on the next view of this page; it is never lost — the sweep is idempotent and
  // every view runs it.
  after(() => sweepRipeReviewRequests(eventId, user.id));

  const [vendorsRead, eventCtx, photoMaps, changeLines, openDateChange] = await Promise.all([
    // MEASURED, so a refused read reaches the screen as "Couldn't load your
    // team" — never as an empty team (lib/event-vendors-read.ts).
    readEventVendorsMeasured(supabase, eventId),
    supabase
      // SEC-2b: public.events_host, not public.events — this select names a column
      // (budget / birth data / Drive folder) that is SELECT-denied to `authenticated`
      // on the base table by 20271008731642. The view is the couple/moderator-scoped
      // read path; same columns, same row shape, guests get zero rows.
      .from('events_host')
      .select(
        'event_date, event_date_precision, event_end_date, event_days, estimated_budget_centavos, budget_band, mood_board_updated_at, venue_latitude, venue_longitude, ceremony_venue_latitude, ceremony_venue_longitude, event_type, ceremony_type, secondary_ceremony_type, venue_setting, region, estimated_pax, mood_feel_key, date_mode, date_candidates, date_window_start, date_window_end, date_months, planning_mode, setnayan_ai_active, style_preferences, timezone',
      )
      // `event_id`, NOT `id`. The view carries BOTH: `id` is the hidden
      // bigserial (internal joins only) and `event_id` is the uuid every route
      // param, URL and API surface uses. Sending a uuid to the bigint column
      // makes PostgREST fail the WHOLE statement with 22P02 "invalid input
      // syntax for type bigint" — never a row, never an error anybody read.
      // Every one of the 13 sibling queries on this page already filters on
      // `event_id`; this was the only one that did not. Guarded by
      // lib/security/query-column-scan.ts (`scanSurrogateIdFilters`).
      .eq('event_id', eventId)
      .maybeSingle(),
    // Hero photos (CLAUDE.md 2026-05-31 "finish the data wiring" · #8). The
    // card's photo ladder is service_primary_photo_url → manual_vendor_photo_url
    // → marketplace_logo_url → initials, but the page never populated the first
    // two. Resolve them here (mirrors event-home's locked-card avatar pass).
    // …and, for the one-screen Suppliers page, each pick's SERVICE CARD in the
    // same pass (the ids are already in hand there) — no extra round on the page.
    fetchVendorPhotoMaps(supabase, eventId, isExploreReplanEnabled() ? new Date() : null),
    // Every change agreed after a lock, in ONE read for the whole page — so each
    // supplier's price on this list is the agreed total NOW (owner 2026-09-11,
    // "Show the total now"). `fetchEventVendors` is shared with other surfaces,
    // so the lines are joined here rather than inside it.
    fetchChangeLinesByVendor(supabase, eventId),
    // …and a date change asked of a booked supplier shows here too (answer 10). One row when there is none.
    readOpenDateChange(supabase, eventId).catch(() => ({ ok: false as const })),
  ]);
  // ⛔ A REFUSED TEAM READ STOPS HERE. Every surface below — the rows, the
  // bench, Picks, Plans — is built from these rows, and each would draw the
  // absence as a fact: "No one on your team yet", "Nothing to lock yet", an
  // empty bench. Say what happened instead (your-team-read-is-honest.test.ts).
  if (!vendorsRead.measured) {
    return (
      <section className="sn-col sn-col-wide space-y-4">
        <PageMasthead title="Suppliers" />
        {/* 📐 Design template rule 1: no visible title that restates the menu — the masthead names the page. */}
        <BookedBody
          eventId={eventId}
          state={{ kind: 'unreadable', retryHref: `/dashboard/${eventId}/vendors` }}
        />
      </section>
    );
  }
  const vendors = vendorsRead.rows;
  if (changeLines.error) {
    // Non-fatal: the list falls back to the price the lock wrote — exactly what
    // it showed before this read existed — and the refusal is reported.
    logQueryError(
      'vendors/page change lines',
      { message: changeLines.error },
      { event_id: eventId },
      'graceful_degrade',
    );
  }

  // A FAILED read is not "no data". This one row carries the event date, the
  // budget, the venue coordinates, the guest count and the Setnayan-AI
  // entitlement, so `?? null` degrades the whole page into "couple who has
  // filled in nothing" — the Unlock banner for a couple who already paid, an
  // "add your venue" nudge for a couple who has one, and a budget/distance
  // model with no inputs. Indistinguishable from a genuinely blank event, which
  // is why the wrong filter column survived. Surface it the way the rest of the
  // repo does (console + Sentry, non-fatal); the page still renders.
  if (eventCtx.error) {
    logQueryError('vendors/page events_host context', eventCtx.error, { event_id: eventId });
  }

  const ev = (eventCtx.data as EventBudgetRow | null) ?? null;
  // 📍 WHERE "NEAREST" MEASURES FROM (owner 2026-10-30, "Reception + Ceremony"): the Event Hub's own two venues — a
  // booked venue's pin, else the couple's own (`lib/find-near-anchors.server.ts`). Started here, awaited where used.
  const nearAnchorsRead = readNearAnchors(createAdminClient(), eventId, ev ?? {});
  // ⚙ Suppliers ⚙'s sheet (owner 2026-10-27, "SUPPLIERS GETS ITS ⚙"): started here, awaited where the shell is drawn,
  // so its reads overlap the page's own instead of queueing in front of them.
  const suppliersSettingsRead = loadSuppliersSettings(supabase, eventId, {
    isCouple: viewer.isCouple,
    eventDate: ev?.event_date ?? null,
    ceremonyType: ev?.ceremony_type ?? null,
  });
  // 🤝 "They worked our event": drawn only after the event, so nothing here is read into the plan or the money.
  const hostCreditsRead = startRead(readHostCredits(supabase, createAdminClient(), eventId, viewer.isCouple));
  // PR5 — the date the couple is planning on IS the event's date: a pick on this page (or in the Maker) saves to the
  // event at once (owner 2026-11-05, "it shouldn't rely on the hub"), so the line, the bench's date fit and Build's
  // fit line all read the live row — one date, never a drafted second one.
  const planDate = ev?.event_date ?? null;
  const planPrecision = (ev?.event_date_precision as string | null | undefined) ?? 'day';
  const eventDate = ev?.event_date ?? null;
  const daysUntilWedding = eventDate
    ? // 🕗 Counted in Manila's days, never from a UTC instant — after 8 PM Manila the old sum lost a day.
      daysUntilEventDay(eventDate, manilaTodayISO())
    : null;

  // ─── EVERY INDEPENDENT READ BELOW STARTS AT ONCE ─────────────────────────
  // ⚡ Owner 2026-10-05, live on maria-and-jose at 375 px: Suppliers sat on
  // "Opening your suppliers" for ~6 s. Measured on prod the same day: the page's
  // server payload took 1.3–2.2 s against ~0.9 s for Guests and ~1.0 s for
  // Home, because after the gates above it waited on ~25 database trips ONE
  // AFTER ANOTHER — the paywall flag, the store-shell check, the taxonomy, the
  // plan-group scope, the build picks, the deposits, the review badges, the
  // bench pins, the live headcount, the saved requests, the category
  // decisions (three times), the unread counts and the saved plans — though
  // none of them needs another's answer.
  // Each is STARTED here (`startRead`) and awaited at the SAME place it always
  // was, so every graceful-degrade branch below reads exactly as before; only
  // the waiting overlaps. A read that needs an earlier answer (the same-date
  // holds need the picks' marketplace ids; the standings need the bench) stays
  // where it is.
  // 🔒 Every read here starts AFTER the gates above: the delegate refusal, the
  // review sweep, and the refused-team-read return.
  // ⚠ ADD A NEW INDEPENDENT READ HERE AS ANOTHER STARTED PROMISE — a plain
  // `await` further down puts a whole database trip back in front of the page
  // (`suppliers-opens-fast.test.ts`).
  // The packages booked now. Their rows are not cancelled one by one, whoever looks; "See the package" is for a host,
  // whose own page it is.
  // Both start only once this viewer is one of the event's own: a host, or somebody the host gave a seat.
  const bookedPackagesRead = startRead(viewer.hostsEvent ? readBookedPackages(createAdminClient(), eventId) : Promise.resolve(new Map<string, string>()));
  const askedPackagesRead = startRead(viewer.hostsEvent ? readAskedPackages(createAdminClient(), { eventId }) : Promise.resolve(undefined));
  const paywallRead = startRead(resolveSetnayanAiPaywallEnabled());
  const storeShellRead = startRead(isStoreShellRequest());
  // 🍎 Apple sells Setnayan AI in this app (`getIapGate().iap`, owner 2026-10-23) — false everywhere else.
  const appleIapRead = startRead(getIapGate().then((g) => g.iap, () => false));
  const taxonomyRead = startRead(getTaxonomy());
  // The ⓘ of a category nobody has written one for names its services (owner 2026-10-31, "there is not (i)") — read
  // their Admin names only when some category needs that line, chained on the taxonomy so it never waits in front.
  const serviceLabelsRead = startRead(
    taxonomyRead.then((t) => (someCategoryNeedsItsServicesNamed(t) ? readServiceLabels() : {})),
  );
  const planGroupScopeRead = startRead(fetchPlanGroupScope(supabase));
  // ⚡ Wave 5 speed pass (2026-11-15): the saved plan was already started on every path, just late — it now
  // leaves with the page's other early reads, and is awaited where it always was.
  const savedPlanRead = startRead(fetchSavedAllocationPlan(supabase, eventId));
  const buildPicksRead = startRead(
    supabase.from('event_build_picks').select('plan_group_id, vendor_id').eq('event_id', eventId),
  );
  const benchPinsRead = startRead(
    supabase.from('event_bench_arrangement').select('tile, vendor_id, position').eq('event_id', eventId),
  );
  const allocationInputsRead =
    ev?.estimated_budget_centavos != null || (ev?.budget_band != null && ev?.estimated_pax != null)
      ? startRead(resolveAllocationInputs(supabase, eventId))
      : null;
  const livePaxRead = startRead(resolveLivePax(supabase, eventId));
  const unreadChatsRead = startRead(readUnreadChatCountsByThread(supabase, user.id));
  // 🔢 "To pay" is ONE number (owner 6 Dec 2026): the SAME reader as the event's Today, started with the page's reads.
  const toPayRead = startRead(readEventToPay(supabase, eventId, user.id));
  const savedBuildsRead = isBudgetBuildEnabled()
    ? startRead(
        supabase
          .from('budget_builds')
          // created_at feeds the named-builds (BUILD_3STATE_ENABLED) column ordering;
          // the .order('label') keeps the legacy A/B/C order untouched (named
          // rows have label NULL → sorted client-side by sortSavedBuilds).
          .select('build_id, label, title, budget_php, total_php, snapshot, created_at')
          .eq('event_id', eventId)
          .order('label'),
      )
    : null;
  const decidedGroupsRead = isExploreReplanEnabled()
    ? startRead(
        supabase
          .from('event_category_decisions')
          .select('plan_group_id, tile')
          .eq('event_id', eventId)
          .in('decision', ['excluded', 'complete']),
      )
    : null;
  // The three blocks below are declared further down, where their reasons are
  // written; they are function declarations, so they can be STARTED here.
  const depositStepsRead = startRead(readDepositSteps());
  const packagePartsRead = startRead(readPackageParts(createAdminClient(), { eventId }));
  const reviewStatusRead = startRead(readReviewStatus());
  const excludedTilesRead = startRead(readExcludedTiles());
  // Where each self-added supplier's claim link stands (owner 2026-10-10: the couple is told when the supplier declines
  // or never answers) — drawn on My list's rows. One read, the one-screen page only; `null` = the read failed, said.
  const inviteStatusRead = isExploreReplanEnabled()
    ? startRead(readInviteStatusByVendorId(supabase, vendors.map((v) => v.vendor_id), Date.now()))
    : null;
  // Who waits for the hosts' yes (only they can give it) — from the asks, beside the read above.
  const waitingRecordsRead = viewer.isCouple && inviteStatusRead ? startRead(readWaitingRecordIds(supabase, eventId)) : null;
  // ⚡ The one-per-event groups need nothing but the session — started with the rest (speed pass 2026-11-14; it was
  // awaited alone, mid-page). It never throws; awaited where it was.
  const onePerEventStarted = startRead(readOnePerEventGroups(supabase));

  // Coordinator "propose a lock" (spec § 4) — pending proposals for the couple
  // to confirm. Only the couple sees the confirm strip (the money-adjacent
  // decision is theirs), and the whole mechanic is flag-gated. The page admits
  // coordinators too, so resolve couple-vs-coordinator from event_members.
  let pendingLockProposals: PendingLockProposal[] = [];
  if (isCoordinatorProposeLockEnabled()) {
    const proposalAdmin = createAdminClient();
    const { data: coupleRow, error: coupleRowError } = await proposalAdmin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('member_type', 'couple')
      .maybeSingle();
    // ⚠ THIS ONE FAILS CLOSED IN THE PERMISSION SENSE AND STILL LOSES SOMETHING.
    // `if (coupleRow)` gates the whole pending-proposal strip, so a refused read
    // reads as "not the couple" and the strip never renders — nobody is shown data
    // they should not see, which is why it looked safe. But a lock proposal is a
    // thing a SUPPLIER IS WAITING ON THEM TO ANSWER, so the cost of the refusal is
    // borne by somebody who cannot see this page at all.
    // 🔑 Fail-closed is the right DIRECTION and still not the whole answer: an
    // absence that denies a prompt is invisible on both sides of the conversation.
    if (coupleRowError) {
      logQueryError('CoupleVendorsPage.coupleRow', coupleRowError, { eventId }, 'graceful_degrade');
    }
    if (coupleRow) {
      const { data: props, error: propsError } = await proposalAdmin
        .from('vendor_lock_proposals')
        .select('id, event_vendor_id')
        .eq('event_id', eventId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      // ⚠ pending lock proposals. Refused, the couple sees none waiting — and a
      // ⚠ proposal is a thing a supplier is waiting on them to answer.
      if (propsError) {
        logQueryError('CoupleVendorsPage.props', propsError, { eventId }, 'graceful_degrade');
      }
      const rows = props ?? [];
      if (rows.length > 0) {
        const vids = rows.map((r) => r.event_vendor_id);
        const { data: vs, error: vsError } = await proposalAdmin
          .from('event_vendors')
          .select('vendor_id, vendor_name')
          .in('vendor_id', vids);
        // ⚠ supplier NAMES for those proposals. Refused, every one reads 'A vendor'.
        // ⚠ A label failure, not a count failure — the proposals are still listed.
        if (vsError) {
          logQueryError('CoupleVendorsPage.vs', vsError, { eventId }, 'graceful_degrade');
        }
        const nameById = new Map(
          (vs ?? []).map((v) => [v.vendor_id as string, v.vendor_name ?? 'A supplier']),
        );
        pendingLockProposals = rows.map((r) => ({
          id: r.id as number,
          eventVendorId: r.event_vendor_id as string,
          vendorName: nameById.get(r.event_vendor_id as string) ?? 'A supplier',
        }));
      }
    }
  }

  // ── Card enrichment (CLAUDE.md 2026-05-31 "finish the data wiring") ──────
  // The card UI already renders photo / distance / stars / Verified+Setnayan
  // badges + a resolved (hybrid-anonymity) name — it just never received the
  // data. Join the picked marketplace vendors to vendor_market_stats (reviews
  // + is_setnayan_service + hq coords + logo + city + public_visibility) and
  // vendor_profiles (name_revealed_at + screen_name, which the view lacks) so
  // the name resolves through resolveVendorDisplayName. Off-platform / custom
  // picks (no marketplace_vendor_id) keep initials + the typed name. Every
  // field renders only when present — never fabricated.
  const marketplaceIds = [
    ...new Set(
      vendors
        .map((v) => v.marketplace_vendor_id)
        .filter((id): id is string => !!id),
    ),
  ];

  /* ⫿ S8 · Compare in a category: each shop's live quote ("good until") and reply time, started with the rest. */
  const compareFactsRead = readCompareFacts(supabase, createAdminClient(), eventId, marketplaceIds).catch(
    (): CompareReads => ({ quotes: 'unread', replies: 'unread' }),
  );

  /* 💡 THE INSPIRATION BOX (owner 2026-10-28, "INSPIRATION LIVES IN SUPPLIERS › FIND"): the couple's board, read once
     beside the rest — "On your list" = a photo from a shop already in these picks. A refused read is `unread`, said. */
  const findInspirationRead = readFindInspiration(supabase, eventId, new Set(marketplaceIds)).catch(
    (): FindInspiration => ({ read: 'unread' }),
  );

  const marketplaceCardByVendorId = new Map<
    string,
    { name: string | null; logo: string | null; city: string | null }
  >();
  const enrichmentByVendorId = new Map<string, VendorEnrichment>();
  // ✏️ THE SUPPLIERS WHO JOINED FROM THIS COUPLE'S LINK AND WERE LET IN (DECISION_LOG 2026-11-07) — the row they were
  // approved onto, their shop, and what they corrected. Read on the couple's OWN session: the ask is couple-scoped
  // (`event_access_requests_host_read`), so for any other viewer this stays empty and every name stays anonymous.
  let claimRevealByRow: Map<string, ClaimReveal> = new Map();
  // "Waiting for quotes" strip (inquiry-accepted-visibility 2026-06-16) — the
  // marketplace picks whose inquiry is still `pending` (couple reached out, no
  // acceptance/quote yet), built inside the enrichment pass below and rendered
  // read-only at the TOP of the Shortlist. Oldest-first. Empty → strip hides.
  const waitingForQuotes: WaitingInquiry[] = [];

  // Hoisted out of the marketplace block (SUP-65): the rails' Planned figure
  // must show for a couple who has not shortlisted anyone yet — that is when
  // a target is most useful.
  //
  // Budget-fit for the per-candidate compat % (compat-score `budgetFit` dim,
  // 0.20). Allocate the couple's budget across categories with the SAME
  // median-anchored engine the Budget tab + the category-search overlay use,
  // then score each vendor's "starts at" against its category's share — so the
  // budget planner's own % finally reflects budget fit (it fed only distance/
  // reviews/verified before, leaving budgetFit frozen at neutral). One extra
  // allocation read, skipped entirely when no budget is set (→ every
  // budget_fit stays neutral anyway), and fail-open: any error → empty map →
  // neutral, never blocks the vendors page.
  const budgetByPlanGroup = new Map<string, number>();
  const plannedByGroup = new Map<string, { plannedPhp: number; plannedSource: 'saved' | 'suggested' }>();
  // SUP-65 · the per-category ₱ the couple SEES on each rail. Deliberately
  // NOT `budgetByPlanGroup`: that one also folds in the band estimate so the
  // ranking has something to score against, which is fine for an ordering
  // and wrong for a figure printed as "your plan". This is `/budget`'s
  // Planned column, built by the same two helpers — saved plan first, then
  // the unpinned suggestion from the couple's own typed budget, weddings
  // only — so one category can never read two amounts on two pages.
  const isWeddingPlan = (ev?.event_type ?? 'wedding') === 'wedding';
  const savedPlanPromise = savedPlanRead;
  let suggestedPlan = new Map<string, number | null>();
  // PRICE DECIDES REACH: the gate now also opens for a couple who chose a
  // budget FEEL and a guest count but never typed a figure — the resolver
  // turns their band into a number (lib/budget-band-money) and this page's
  // budget_fit stops being frozen at neutral for exactly the couples whose
  // only budget answer WAS the band. Still skipped for a couple who answered
  // neither, so the no-budget path issues the queries it always did.
  if (ev?.estimated_budget_centavos != null || (ev?.budget_band != null && ev?.estimated_pax != null)) {
    try {
      const alloc = await allocationInputsRead!;
      // Same explicit opt-in as the category-search overlay, so the page's %
      // and the overlay's % can never disagree about this couple's budget.
      const searchBudgetPhp = alloc.budgetPhp ?? alloc.estimatedBudgetPhp;
      if (searchBudgetPhp != null) {
        const allocResult = computeBudgetAllocation({
          budgetPhp: searchBudgetPhp,
          leaves: alloc.leaves,
          config: alloc.config,
        });
        for (const l of allocResult.leaves) budgetByPlanGroup.set(l.canonicalService, l.amountPhp);
      }
      suggestedPlan = suggestedPlanByBucket({
        isWedding: isWeddingPlan,
        budgetPhp: alloc.budgetPhp,
        leaves: alloc.leaves,
        config: alloc.config,
      });
    } catch {
      // budget-fit stays neutral — never blocks the vendors page.
    }
  }
  // `fetchSavedAllocationPlan` never throws (it logs and returns an empty
  // map), so a failed read shows the suggestion or nothing — never ₱0.
  const savedPlan = await savedPlanPromise;
  for (const id of new Set([...savedPlan.keys(), ...suggestedPlan.keys()])) {
    const p = resolvePlanned(id, savedPlan, suggestedPlan);
    if (p) plannedByGroup.set(id, p);
  }

  if (marketplaceIds.length > 0) {
    // Couple-visibility fix (2026-07-01): the picked-vendor marketplace
    // enrichment (name / logo / rating / badges) is read through the ADMIN
    // client, NOT the couple RLS client. `marketplaceIds` is derived from the
    // couple's own RLS-scoped event_vendors picks above, so this admin read is
    // legitimately scoped to the couple's OWN connected vendors — the same trust
    // model event-home (page.tsx:957) + lib/vendor-cards.ts:56 already use.
    // WHY: a vendor a couple added-manually + had claim (the #2463/#2470 flow)
    // is a real but UNPUBLISHED (is_published=false) vendor. The public-read RLS
    // on vendor_market_stats / vendor_profiles (USING is_published=TRUE) returns
    // NOTHING for it, so `if (!s) continue` below skipped enrichment and the row
    // rendered stripped (typed name + initials only). Reading the couple's own
    // picks via admin hydrates them regardless of public is_published state,
    // WITHOUT widening what non-owners can see. No verification_state /
    // is_published filter is applied to the couple's own picks (by design). The
    // chat_threads read stays on the couple RLS client — it's the couple's own
    // event's threads, correctly RLS-scoped, not the public vendor row.
    const enrichmentAdmin = createAdminClient();
    const [statsRes, profRes, threadsRes, ringsRes, firstVerifiedRes, claimAsksRes, bookedRes, branchPinsByProfile] = await Promise.all([
      enrichmentAdmin
        .from('vendor_market_stats')
        .select(
          'vendor_profile_id, business_name, logo_url, location_city, hq_latitude, hq_longitude, avg_rating_overall, review_count, is_setnayan_service, public_visibility, services, compatible_ceremony_types',
        )
        .in('vendor_profile_id', marketplaceIds),
      enrichmentAdmin
        .from('vendor_profiles')
        .select(
          'vendor_profile_id, name_revealed_at, screen_name, tier_state, verification_state, next_renewal_due_at, is_demo, papers_current',
        )
        .in('vendor_profile_id', marketplaceIds),
      // Accept-gate state (#1c, CLAUDE.md 2026-06-02) — the chat thread per
      // picked marketplace vendor for THIS event. Surfaces a Waiting / Open /
      // Not-available badge on the accordion card so the couple sees where each
      // auto-inquiry stands. RLS: the couple is an event member → reads its own
      // event's threads.
      // `thread_id` rides along (Explore Replan slice D · spec §12.1 step 3):
      // ONE extra column on a select that already runs, so the bench card's
      // "💬 Check inquiry" can link straight to the thread. A rail holds dozens
      // of cards — a per-card `.maybeSingle()` probe is explicitly forbidden.
      supabase
        .from('chat_threads')
        .select('thread_id, vendor_profile_id, inquiry_status, created_at, archived_at')
        .eq('event_id', eventId)
        .in('vendor_profile_id', marketplaceIds),
      // INNER / OUTER SERVICE RADIUS (owner 2026-07-27 · spec §17 · migration
      // 20271013561924). Two columns off the SAME `marketplaceIds` list — no
      // extra fan-out, and it runs in this same Promise.all so it costs no
      // round-trip.
      //
      // ⚠ ISOLATED FROM THE `profRes` SELECT ON PURPOSE. Vercel ships on merge
      // and migrations apply on their own schedule, so there is a window where
      // this code is live and the columns are not. Folded into the select two
      // entries up, a missing column (42703) would null the WHOLE row and strip
      // every picked vendor of its name, tier and reach. Isolated, the worst
      // case is an empty rings map — which reads as "nobody has declared", which
      // is exactly right in that window. Same rule as std-video-gate.ts:116.
      enrichmentAdmin
        .from('vendor_profiles')
        .select('vendor_profile_id, inner_radius_km, outer_radius_km')
        .in('vendor_profile_id', marketplaceIds),
      // FIRST-VERIFICATION ANCHOR for the "New here" lens (§15.1). The honest
      // question is "when did this vendor become available to couples", and the
      // ONLY column on vendor_profiles that looks like an answer —
      // `last_verified_at` — is the wrong one: both admin approval paths
      // overwrite it on EVERY approval (`admin/verify/actions.ts:150,:361`), so
      // an established vendor who just renewed reads as brand new. Migration
      // 20260516050000 also backfilled it to the migration's own NOW() for
      // hand-approved rows. `vendor_profiles.created_at` is worse still — for
      // admin-seeded profiles it is the ADMIN's date.
      //
      // `vendor_tier_history` is an append-only audit of verification_state
      // TRANSITIONS, written only when the state actually MOVES
      // (`toState !== fromState`). So a renewal of an already-verified vendor
      // writes no row and cannot reset the anchor, while a demote→re-verify
      // writes a SECOND row that MIN() correctly ignores. MIN(created_at) over
      // to_state='verified' is therefore "first verified", by construction.
      //
      // Isolated select for the same reason as the rings read above: a failure
      // here yields an empty map, which reads as "we don't know when they were
      // verified" → freshnessRatio null → NEUTRAL. Freshness only ever LIFTS,
      // so an absent anchor costs a genuinely-new vendor its head-start but can
      // never make an established vendor falsely read "New on Setnayan". That
      // is the safe direction to fail.
      //
      // Flag-gated so the flag-OFF page makes exactly the queries it makes in
      // production today — the anchor only feeds a lens that cannot render
      // while the flag is off, so paying for the round-trip would be waste.
      isExploreReplanEnabled()
        ? enrichmentAdmin
            .from('vendor_tier_history')
            .select('vendor_profile_id, created_at')
            .in('vendor_profile_id', marketplaceIds)
            .eq('to_state', 'verified')
        : Promise.resolve({ data: null }),
      // ✏️ Same round trip, the couple's own session (see `claimRevealByRow`).
      supabase
        .from('event_access_requests')
        .select('event_vendor_id, vendor_profile_id, decisions')
        .eq('event_id', eventId)
        .eq('kind', 'claim')
        .eq('status', 'answered'),
      // 📖 CYC-15b (owner 2026-11-15, DECISION_LOG e8650540): each picked shop's confirmed bookings on Setnayan, so a
      // shop with bookings and no reviews reads "No reviews yet", never "New to Setnayan". Same round trip; one column.
      enrichmentAdmin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .in('marketplace_vendor_id', marketplaceIds)
        .in('status', [...CONFIRMED_VENDOR_STATUSES]),
      // 🃏 Card 14 (owner 20 Nov, "straight line, about X km"): the shop's live branches, so the distance is from its
      // NEAREST place — HQ or branch. Same round trip; fails soft to "no branches" (the HQ still measures).
      readBranchPins(enrichmentAdmin, marketplaceIds),
    ]);
    // A refused read is UNKNOWN (null), never 0 — 0 would call an established shop "New".
    if (bookedRes.error) logQueryError('dashboard/[eventId]/vendors/page.tsx: booked counts', bookedRes.error, { event_id: eventId });
    const bookedByProfile = bookedRes.error ? null : new Map<string, number>();
    for (const r of ((bookedRes.data as { marketplace_vendor_id: string | null }[] | null) ?? [])) {
      if (bookedByProfile && r.marketplace_vendor_id) bookedByProfile.set(r.marketplace_vendor_id, (bookedByProfile.get(r.marketplace_vendor_id) ?? 0) + 1);
    }
    if (claimAsksRes.error) {
      // Refused → nobody is revealed and nothing is marked: the anonymous name is the safe side to fail on.
      logQueryError('dashboard/[eventId]/vendors/page.tsx: answered claim asks', claimAsksRes.error, { event_id: eventId });
    }
    claimRevealByRow = claimReveals((claimAsksRes.data as AnsweredClaimAsk[] | null) ?? []);

    type StatsRow = {
      vendor_profile_id: string;
      business_name: string | null;
      logo_url: string | null;
      location_city: string | null;
      hq_latitude: number | null;
      hq_longitude: number | null;
      avg_rating_overall: number | string | null;
      review_count: number | null;
      is_setnayan_service: boolean | null;
      public_visibility: string | null;
      services: string[] | null;
      compatible_ceremony_types: string[] | null;
    };
    type ProfRow = {
      vendor_profile_id: string;
      name_revealed_at: string | null;
      screen_name: string | null;
      tier_state: string | null;
      verification_state: string | null;
      /** Q7 — the Verified badge's own deadline (lib/verified-badge.ts). */
      next_renewal_due_at: string | null;
      is_demo: boolean | null;
      /** 📄 Generated `papers_lapsed_at IS NULL` — false once the papers lapsed after 30 March. */
      papers_current: boolean | null;
    };

    if (statsRes.error) {
      // A refused read strips the card to typed-name + initials — the same
      // shape as a genuinely off-platform pick (see the comment above this
      // Promise.all) — so at least keep the reason in the logs.
      logQueryError('dashboard/[eventId]/vendors/page.tsx: card enrichment vendor_market_stats', statsRes.error, {
        event_id: eventId,
      });
    }
    const statsByProfile = new Map<string, StatsRow>();
    for (const s of (statsRes.data as StatsRow[] | null) ?? []) {
      statsByProfile.set(s.vendor_profile_id, s);
    }
    const anonByProfile = new Map<string, ProfRow>();
    for (const p of (profRes.data as ProfRow[] | null) ?? []) {
      anonByProfile.set(p.vendor_profile_id, p);
    }
    // Declared travel rings, RAW (un-clamped) — the tier clamp is applied per
    // candidate below, where the tier is in hand. A pre-migration read leaves
    // this map empty and every vendor reads as "not declared".
    type RingRow = {
      vendor_profile_id: string;
      inner_radius_km: number | null;
      outer_radius_km: number | null;
    };
    const ringsByProfile = new Map<string, RingRow>();
    for (const r of (ringsRes.data as RingRow[] | null) ?? []) {
      ringsByProfile.set(r.vendor_profile_id, r);
    }
    // First-verification anchor — MIN(created_at) per vendor over the
    // to_state='verified' transition rows. Reduced in JS rather than via a
    // GROUP BY so this stays a plain PostgREST read (no RPC, no new object).
    // Absent → the vendor simply has no anchor → NEUTRAL freshness.
    const firstVerifiedAtByProfile = new Map<string, string>();
    for (const h of (firstVerifiedRes.data as
      | { vendor_profile_id: string; created_at: string | null }[]
      | null) ?? []) {
      if (!h.created_at) continue;
      const prev = firstVerifiedAtByProfile.get(h.vendor_profile_id);
      if (prev == null || h.created_at < prev) {
        firstVerifiedAtByProfile.set(h.vendor_profile_id, h.created_at);
      }
    }
    const inquiryByProfile = new Map<string, ChatInquiryStatus>();
    // Pending-since (inquiry-accepted-visibility 2026-06-16) — when the couple
    // has reached out but the vendor hasn't accepted/quoted yet, remember WHEN
    // they reached out so the Shortlist's "Waiting for quotes" strip can show
    // how long it's been. Only `pending` threads are tracked here.
    const pendingSinceByProfile = new Map<string, string | null>();
    // Slice D — thread id per profile, built in the SAME loop (spec §12.1 §3).
    const threadIdByProfile = new Map<string, string>();
    for (const t of (threadsRes.data as
      | {
          thread_id: string | null;
          vendor_profile_id: string;
          inquiry_status: ChatInquiryStatus;
          created_at: string | null;
          archived_at: string | null;
        }[]
      | null) ?? []) {
      if (askWasTakenBack(t)) {
        inquiryByProfile.set(t.vendor_profile_id, 'withdrawn');
        continue;
      }
      inquiryByProfile.set(t.vendor_profile_id, t.inquiry_status);
      if (t.thread_id) threadIdByProfile.set(t.vendor_profile_id, t.thread_id);
      if (t.inquiry_status === 'pending') {
        pendingSinceByProfile.set(t.vendor_profile_id, t.created_at ?? null);
      }
    }

    const anchors = await nearAnchorsRead;
    const kmFrom = (pin: NearPin | null, lat: number | null, lng: number | null) =>
      pin && lat != null && lng != null ? haversineKm(pin.latitude, pin.longitude, lat, lng) : null;


    // Faith-fit for the compat % (compat-score `faithMatch` → `faithFit` dim,
    // 0.07). Read the couple's faith list from the Event Brief — the SAME source
    // + representation the category-search overlay uses: raw lowercase ceremony
    // ids (`catholic`, `civil`, …), so it intersects `compatible_ceremony_types`
    // (also lowercase) directly. (A title-case WeddingFaithKey set would never
    // match — the namespaces differ.) Empty when the event has no ceremony →
    // faith stays neutral. A vendor matches when it EXPLICITLY lists one of the
    // couple's faiths; NULL = "serves all" → neutral (never a penalty — the gate
    // already guaranteed compatibility).
    const coupleFaiths = buildEventBrief(ev as unknown as EventBriefSource).constraints.ceremony
      .faiths;

    for (const v of vendors) {
      const pid = v.marketplace_vendor_id;
      if (!pid) continue;
      const s = statsByProfile.get(pid);
      if (!s) continue;
      const a = anonByProfile.get(pid);

      // Resolved (hybrid-anonymity) name: real business_name once revealed /
      // venue-exempt; the screen name while still hidden. Phase C: Pro/
      // Enterprise (isTrueNameTier) reveal day-1; Free/Verified stay
      // anonymized until name_revealed_at is stamped. `?? null` → free → hidden.
      const resolvedName = resolveVendorDisplayName({
        business_name: s.business_name,
        name_revealed_at: a?.name_revealed_at ?? null,
        isPaidTier: isTrueNameTier(a?.tier_state ?? null),
        is_verified: a?.verification_state === 'verified',
        primary_canonical_service: s.services?.[0] ?? null,
        location_city: s.location_city,
        services: s.services,
        screen_name: a?.screen_name ?? null,
      });
      // 🏷 The shop's logo shows with its real name for every shop (owner ruling 2026-11-16 (15) — real shop name
      // everywhere; the Messages list follows the same ruling). Was: masked until `isVendorNameRevealed` (Data Flow
      // Map audit gap #6), which kept the card on screen-name initials.
      // 🔓 The couple who invited this supplier and let them in already knows who it is: their row reads the shop's
      // REAL name (and logo) even while the shop is anonymous to everyone else (DECISION_LOG 2026-11-07).
      const invitedBy = revealFor(claimRevealByRow, v.vendor_id, pid);
      marketplaceCardByVendorId.set(v.vendor_id, {
        name: invitedCoupleName(invitedBy, s.business_name, resolvedName),
        logo: s.logo_url,
        city: s.location_city,
      });

      const rating =
        s.avg_rating_overall != null ? Number(s.avg_rating_overall) : null;
      // 📍 The nearest of the HQ and the live branches (card 14). No branches → exactly the HQ distance, as before.
      const branchPins = branchPinsByProfile.get(pid) ?? [];
      const distanceKm =
        branchPins.length > 0 && anchors.reception
          ? nearestKm({ lat: anchors.reception.latitude, lng: anchors.reception.longitude }, [
              pinOf(s.hq_latitude, s.hq_longitude),
              ...branchPins,
            ])
          : kmFrom(anchors.reception, s.hq_latitude, s.hq_longitude);
      const ceremonyDistanceKm = kmFrom(anchors.ceremony, s.hq_latitude, s.hq_longitude);

      // Fit-badge · service-radius reach (2026-07-09). Same ceiling + fail-open
      // rule the category-search overlay uses (`reachCeilingKm`): since 2026-11-19
      // reach is NOT a plan allowance (owner: "unlock the range. not plan dependend
      // anymore"), so the ceiling is ∞ for a verified shop and 0 for an unverified
      // one — both unscoped, so within=null and the shop's OWN declared rings below
      // (`resolveDeclaredRings`) are the only distance claim. Never a false "out of range".
      const radiusKm = reachCeilingKm(isVerifiedForReach(a?.verification_state ?? null));
      const hasFiniteRadius = Number.isFinite(radiusKm) && radiusKm > 0;
      const withinRadius =
        distanceKm == null || !hasFiniteRadius
          ? null
          : distanceKm <= radiusKm;

      // INNER / OUTER SERVICE RADIUS (owner 2026-07-27 · §17). The vendor's own
      // declaration, CLAMPED HERE to the verification ceiling (never the plan, owner
      // 2026-11-19) so an un-verified shop's stale column reads 0. Either ring
      // resolving null → the bench keeps the tier-derived `within_radius` badge
      // above, unchanged — a blank is never a penalty and never a claim.
      //
      // ⚠ Composed through `resolveDeclaredRings` — the SAME function the
      // server-side free-transport enforcement calls before it zeroes a quote's
      // transportation line (`lib/vendor-free-transport.ts`). The badge below is
      // a promise about money; that enforcement is the rule the vendor is held
      // to. They must read the same two numbers, so they read them from one
      // function rather than composing the helpers twice. Do not inline this
      // back into two calls.
      const declaredRings = ringsByProfile.get(pid);
      const { innerKm: effectiveInnerKm, outerKm: declaredOuterKm } = resolveDeclaredRings({
        declaredInnerKm: declaredRings?.inner_radius_km ?? null,
        declaredOuterKm: declaredRings?.outer_radius_km ?? null,
        verified: isVerifiedForReach(a?.verification_state ?? null),
      });

      // Positive faith match only (true) — a non-match / serves-all / non-wedding
      // stays null so the scorer applies its neutral (never a penalty).
      const faithMatch =
        coupleFaiths.length > 0 && Array.isArray(s.compatible_ceremony_types)
          ? s.compatible_ceremony_types.some((t) => coupleFaiths.includes(t))
          : false;

      enrichmentByVendorId.set(v.vendor_id, {
        rating: rating != null && rating > 0 ? rating : null,
        review_count: s.review_count ?? null,
        booked_count: bookedByProfile ? (bookedByProfile.get(pid) ?? 0) : null,
        // Q7/Q4/Q5 (owner 2026-09-11): the Verified BADGE follows its own
        // deadline (hasVerifiedBadge), separate from public_visibility
        // (listing/bookability, untouched — stays listed past the deadline).
        is_verified: hasVerifiedBadge({
          verification_state: a?.verification_state ?? null,
          next_renewal_due_at: a?.next_renewal_due_at ?? null,
        }),
        is_setnayan_service: s.is_setnayan_service === true,
        // 🛡 Owner 2026-11-16 (36d74d48): a couple is always told when a supplier is not yet verified — the same test as
        // the chat head's line (`threadShowsNotYetVerified`). Drawn from a READ state only; an unread row draws nothing.
        not_yet_verified: threadShowsNotYetVerified(a),
        // 📄 …and the line reads "Renewing their papers with Setnayan" for a shop whose papers lapsed (owner 16 Nov).
        papers_renewing: shopVerifiedNote(a) === 'renewing',
        distance_km: distanceKm,
        ceremony_distance_km: ceremonyDistanceKm,
        within_radius: withinRadius,
        service_radius_km: hasFiniteRadius ? radiusKm : null,
        inner_radius_km: effectiveInnerKm,
        outer_radius_km: declaredOuterKm,
        starting_price_php: photoMaps.startingPriceByVendor.get(v.vendor_id) ?? null,
        budget_fit_ratio: vendorBudgetFitRatio({
          vendorCategory: v.category ?? null,
          startingPricePhp: photoMaps.startingPriceByVendor.get(v.vendor_id) ?? null,
          budgetByPlanGroup,
        }),
        faith_match: faithMatch ? true : null,
        // "New here" lens anchor (§15.1) — first verification, never row
        // creation and never last-verification. Null → NEUTRAL freshness.
        first_verified_at: firstVerifiedAtByProfile.get(pid) ?? null,
        inquiry_status: inquiryByProfile.get(pid) ?? null,
        thread_id: threadIdByProfile.get(pid) ?? null,
        linked_services: photoMaps.linkedByVendorId.get(v.vendor_id),
      });

      // Waiting-for-quotes row — only when this pick's inquiry is still pending.
      if (inquiryByProfile.get(pid) === 'pending') {
        waitingForQuotes.push({
          vendorId: v.vendor_id,
          name: resolvedName || v.vendor_name || 'Supplier',
          city: s.location_city ?? null,
          waitingSince: pendingSinceByProfile.get(pid) ?? null,
          // 🔴 THIS WAS THE INBOX, WITH THE THREAD ID RESOLVED ELEVEN LINES
          // ABOVE (`thread_id: threadIdByProfile.get(pid)`). The rows most
          // likely to have something to read — the suppliers a couple is still
          // waiting on — sent every tap to the full list, and the component
          // that renders them says the opposite in its own docblock: "tap a row
          // to jump to the thread". Falls back to the list only when there is
          // genuinely no thread to open.
          href: threadIdByProfile.get(pid)
            ? `/dashboard/${eventId}/messages/${threadIdByProfile.get(pid)}`
            : `/dashboard/${eventId}/messages`,
        });
      }
    }

    // Oldest-first (the longest-waiting inquiry leads). Rows with no timestamp
    // sort last (treated as "just now"). Fail-soft — a bad date never throws.
    waitingForQuotes.sort((a, b) => {
      const ta = a.waitingSince ? new Date(a.waitingSince).getTime() : Infinity;
      const tb = b.waitingSince ? new Date(b.waitingSince).getTime() : Infinity;
      const va = Number.isFinite(ta) ? ta : Infinity;
      const vb = Number.isFinite(tb) ? tb : Infinity;
      return va - vb;
    });
  }

  // Map the fetched event_vendors rows into the canonical bucketer's input
  // shape, now carrying the resolved marketplace identity (name / logo / city)
  // so the card shows the real vendor instead of initials. null fields are
  // off-platform picks (the card falls back to initials + the typed name).
  const vendorRows: EventVendorRowInput[] = vendors.map((v) => {
    const mk = marketplaceCardByVendorId.get(v.vendor_id);
    return {
      vendor_id: v.vendor_id,
      // 🏷 RW-264 (re-walk 14 Nov 2026): a row tied to a shop reads the shop's CURRENT name (`mk.name`, the same
      // hybrid-anonymity answer the card uses) — after an approved rename it no longer shows the name copied in at
      // booking time. A couple's own typed supplier keeps their typed name.
      vendor_name: mk?.name ?? v.vendor_name,
      category: v.category,
      status: v.status,
      // PR-H · the marker and the DB-stamped deadline. Both carried RAW; the
      // one derivation that turns them into what a couple is TOLD lives in
      // lib/lock-request-state.ts and nowhere else.
      lock_request_state: v.lock_request_state ?? null,
      lock_request_expires_at: v.lock_request_expires_at ?? null,
      lock_agreed_at: v.lock_agreed_at ?? null,
      lock_requested_at: v.lock_requested_at ?? null,
      // The agreed total NOW (lock price + changes since), through the one rule
      // the budget uses. Every price this page derives from a pick — the card,
      // the plan-budget roll-up, "remaining budget", the build guard — reads
      // this field, so this is the one place it is folded. Display only: no
      // form on this page writes a pick's price back as a headline.
      total_cost_php: agreedTotalNow(v.total_cost_php, changeLines.byVendor.get(v.vendor_id)),
      notes: v.notes,
      // No contact_email / contact_phone: nothing downstream reads them, and this
      // row feeds a CLIENT prop (see PlanCardPick in lib/wedding-plan-groups.ts).
      marketplace_vendor_id: v.marketplace_vendor_id,
      marketplace_business_name: mk?.name ?? null,
      marketplace_logo_url: mk?.logo ?? null,
      marketplace_city: mk?.city ?? null,
      // DIY parity (2026-06-11): host-authored package description for manual
      // vendors — inclusions flow to Compare; covers become "comes with" chips
      // via the enrichment merge below.
      host_inclusions: v.host_inclusions ?? null,
      covers_plan_groups: v.covers_plan_groups ?? null,
      // A moved supplier's row when the enum cannot name it (`homeTileForRow`).
      category_key: v.category_key ?? null,
      // Hero photo (#8) — vendor's own service photo wins, then a manual
      // contact's uploaded photo; both null for off-platform picks with
      // neither → card falls through to logo → initials. Never fabricated.
      service_primary_photo_url:
        photoMaps.servicePhotoByVendor.get(v.vendor_id) ?? null,
      manual_vendor_photo_url:
        photoMaps.manualPhotoByVendor.get(v.vendor_id) ?? null,
      // Adaptive Pax Pricing (migration 20261211000000) — the vendor-confirmed
      // per-pax surcharge baked into total_cost_php + the counts that explain
      // it, so the accordion card can footnote "+₱X for Y guests over the
      // Z-guest package". All nullable → no footnote on the common (no-rate) row.
      pax_surcharge_php: v.pax_surcharge_php ?? null,
      pax_quote_base: v.pax_quote_base ?? null,
      cost_basis_pax: v.cost_basis_pax ?? null,
    };
  });
  // ⚡ Started as soon as its one input exists, so it runs beside the
  // same-date reads below instead of after them (see the "STARTS AT ONCE" block).
  const marketPoolRead = startRead(
    fetchActiveCategoryMarketPool(vendorRows, ev?.ceremony_type ?? null, ev?.venue_setting ?? null),
  );

  // DIY parity (owner doctrine 2026-06-11): a manual vendor's host-authored
  // "also covers" links render through the SAME linked-services chips the
  // marketplace path uses — one display pipeline, two sources of truth
  // (vendor-authored vendor_service_links vs host-authored covers). Only
  // manual rows can carry covers (the workspace editor + action are
  // manual-only), so no marketplace double-counting is possible.
  {
    const groupLabelById = new Map<string, string>(
      PLAN_GROUPS.map((g) => [g.id as string, g.label]),
    );
    // The Suppliers page's own row names, for a cover key that names a row no
    // plan group opens on (`tile:food_truck`, 2026-10-20) — the same snapshot
    // the rows below are drawn from (already in flight since the top).
    const coverTileLabel = (await taxonomyRead).tileLabel as Record<string, string>;
    for (const v of vendors) {
      // Carry the group id alongside the label (2026-06-12): a plan-group key
      // feeds category-satisfaction directly; a row-only key (`tile:…`) says
      // "comes with Food Truck" and carries no group (`planGroupForCover`).
      const covers = (v.covers_plan_groups ?? [])
        .map((id) => {
          const groupId = planGroupForCover(id);
          const tile = id.startsWith(COVER_TILE_PREFIX) ? id.slice(COVER_TILE_PREFIX.length) : null;
          const label = (groupId === id ? groupLabelById.get(id) : null) ?? (tile ? coverTileLabel[tile] : undefined);
          return { label, groupId };
        })
        .filter((c): c is { label: string; groupId: string | null } => Boolean(c.label));
      if (covers.length === 0) continue;
      const existing = enrichmentByVendorId.get(v.vendor_id);
      enrichmentByVendorId.set(v.vendor_id, {
        ...(existing ?? {}),
        linked_services: [...(existing?.linked_services ?? []), ...covers],
      });
    }
  }

  // 3-line cost (CLAUDE.md 2026-05-31): build the transport + food-allowance
  // maps from the new event_vendors columns so the accordion's rolled_cost_php
  // = Service (total_cost_php) + Transport + Food. Null columns are skipped →
  // the model treats them as ₱0 (total = Service only until entered, never
  // fabricated). Maps key on vendor_id, exactly what enrich() expects.
  const transportByVendorId = new Map<string, number>();
  const crewMealByVendorId = new Map<string, number>();
  for (const v of vendors) {
    if (v.transport_php != null) {
      transportByVendorId.set(v.vendor_id, Number(v.transport_php));
    }
    if (v.food_allowance_php != null) {
      crewMealByVendorId.set(v.vendor_id, Number(v.food_allowance_php));
    }
  }

  // ── Same-date competition (spec §6a) — aggregate-only count of OTHER
  // couples interested in the same vendor on the same wedding date. Admin
  // client because RLS blocks couple→couple reads; we only ever surface the
  // COUNT, never identities (RA 10173). Dedup by event. eq(event_date) is exact
  // same-day (event_date is a date col); a type mismatch would undercount → no
  // chip, the safe failure.
  //
  // ── 2026-07-27 · TWO COUNTS, ONE QUERY PAIR (Explore_Replan §15.3)
  // The legacy count answers the WRONG question. `status IN
  // ('considering','contracted')` is written by merely SAVING a vendor
  // (`explore/actions.ts` saveVendorToPicks, `onboarding/wedding/actions.ts`)
  // with zero contact ever made. The owner's 2026-06-02 ruling
  // (`Schedule_Matrix_and_Date_Finder_2026-06-02.md:141`, DECISION_LOG.md:470)
  // is explicit: competition "starts at the inquiry (Stage 2), NEVER at search
  // (Stage 1) … counting it as competition = manufactured scarcity (a fineable
  // dark pattern)."
  //
  // So the replan build resolves an HONEST count alongside it: the same holds,
  // narrowed to events that ALSO have a `chat_threads` row for that vendor —
  // i.e. an inquiry was actually fired. `unlock-category.ts` is the clean
  // pattern (it inserts 'considering' AND opens a thread); a saved-but-never-
  // contacted vendor has no thread and contributes ZERO. The honest count is
  // then FLOORED at MIN_DEMAND_COUPLE_COUNT — 06-02 §8.3, "Don't show a '1'":
  // n=1 on a solo vendor plus an exact date in a small municipality is
  // functionally re-identifying. Below the floor nothing leaves the server.
  //
  // The swap is FLAG-GATED. Flag OFF, `eyeingByVendorId` is byte-identical to
  // production (save-count, no floor) and `demandByVendorId` is empty. Flag ON,
  // BOTH read the honest floored count — a lens that says "3 couples inquired"
  // must not sit beside a chip that says "1 also eyeing" from a different
  // basis.
  const honestDemand = isExploreReplanEnabled();
  const eyeingByVendorId = new Map<string, number>();
  const demandByVendorId = new Map<string, number>();

  // ── DPO GATE (2026-07-30) ────────────────────────────────────────────────
  // This whole block is the marketplace's only CROSS-COUPLE disclosure: couple A
  // learns something about couple B's booking behaviour. It is now a Data-Privacy
  // control the owner approves at /admin/data-privacy (`same_date_demand`, seeded
  // 'inactive'), because §6 decision 3 of the Explore handoff had logged "no
  // opt-out, no DPO sign-off" and then closed it by writing prose. Prose is not a
  // gate — the owner went looking for the sign-off and there was nothing to sign.
  //
  // ⚠⚠ IT GATES THE ENTIRE BLOCK, NOT `honestDemand`. Setting `honestDemand =
  // false` would fall through to the raw save-count branch below — the
  // manufactured-scarcity path the 2026-06-02 ruling forbids — so gating the
  // PRIVACY control off would have switched the DARK PATTERN back on. Not
  // approved ⇒ both maps stay empty ⇒ no chip, no lens, no count. The cross-couple
  // read is the same disclosure whichever counting rule is applied to it, and it
  // is worse under the save-count rule, so one gate covers both.
  //
  // Reads through the cached service-role helper; any failure returns false
  // (fail-closed), so an unreachable control table also means no demand signal.
  const demandApproved = await isDataPrivacyControlActive('same_date_demand');
  if (demandApproved && eventDate && marketplaceIds.length > 0) {
    try {
      const admin = createAdminClient();
      const { data: holds, error: holdsError } = await admin
        .from('event_vendors')
        .select(
          /*
            ⚠ THE FOREIGN KEY IS NAMED ON PURPOSE — same ambiguity as the
            ripe-review sweep at the bottom of this file, and as lib/ghosting.ts.
            A bare `events!inner` is refused with PGRST201.

            🚨 The comment directly below already described the harm exactly:
            "An absence that deletes a warning is invisible by construction."
            It was not hypothetical — this query has been returning PGRST201,
            so the caution has never once been shown to anybody.
          */
          'marketplace_vendor_id, event_id, event:events!event_vendors_event_id_fkey!inner(event_date, same_date_count_opt_out)',
        )
        .in('marketplace_vendor_id', marketplaceIds)
        .in('status', ['considering', 'contracted'])
        .neq('event_id', eventId)
        .eq('event.event_date', eventDate);
      // ⚠ A THIRD SHAPE: absence here does not show a false state, it REMOVES A
      // WARNING. These rows are what tell a couple that another couple is holding
      // this supplier on their date. `?? []` on a refused read silently drops that
      // caution, and the page then looks exactly like a date with no competition.
      // 🔑 An absence that deletes a warning is invisible by construction — there is
      // no empty state to look wrong, because the warning simply is not there.
      if (holdsError) {
        logQueryError('CoupleVendorsPage.sameDateHolds', holdsError, { eventId }, 'graceful_degrade');
      }
      // ⚖ DPO ruling 2026-10-23: a couple may leave the same-date count. The
      // flag rides on the same row, and `groupHoldsByVendor` drops it.
      const holdRows: SameDateHold[] = (
        (holds ?? []) as Array<{
          marketplace_vendor_id: string | null;
          event_id: string;
          event?: { same_date_count_opt_out?: boolean | null } | null;
        }>
      ).map((h) => ({
        marketplaceVendorId: h.marketplace_vendor_id,
        eventId: h.event_id,
        optedOut: h.event?.same_date_count_opt_out === true,
      }));
      const otherEventsByProfile = groupHoldsByVendor(holdRows);

      // Inquiry discriminator — the (event, vendor) pairs that actually opened a
      // thread. `chat_threads` is UNIQUE (event_id, vendor_profile_id), so a row
      // is exactly "this couple reached out to this vendor". Bounded by the hold
      // set above, so it adds one small read and never a table scan.
      const inquiredPairs = new Set<string>();
      const holdEventIds = allHoldingEventIds(holdRows);
      if (honestDemand && holdEventIds.length > 0) {
        const { data: inquiries, error: inquiriesError } = await admin
          .from('chat_threads')
          .select('event_id, vendor_profile_id')
          .in('event_id', holdEventIds)
          .in('vendor_profile_id', marketplaceIds);
        // ⚠ which same-date holders actually opened a thread. Refused, the demand signal
        // ⚠ under-counts, so a contested date looks quieter than it is.
        if (inquiriesError) {
          logQueryError('CoupleVendorsPage.inquiries', inquiriesError, { eventId }, 'graceful_degrade');
        }
        for (const t of (inquiries ?? []) as Array<{
          event_id: string;
          vendor_profile_id: string;
        }>) {
          inquiredPairs.add(inquiryPairKey(t.event_id, t.vendor_profile_id));
        }
      }

      // `countInquiringCouples` applies BOTH honesty rules — inquiry-only and
      // the min-N floor — so a below-floor count never leaves this server.
      const inquiringByProfile = honestDemand
        ? countInquiringCouples(otherEventsByProfile, inquiredPairs)
        : null;

      for (const v of vendors) {
        const pid = v.marketplace_vendor_id;
        if (!pid) continue;
        if (inquiringByProfile) {
          const n = inquiringByProfile.get(pid);
          if (n == null) continue;
          demandByVendorId.set(v.vendor_id, n);
          eyeingByVendorId.set(v.vendor_id, n);
          continue;
        }
        const n = otherEventsByProfile.get(pid)?.size ?? 0;
        if (n > 0) eyeingByVendorId.set(v.vendor_id, n);
      }
    } catch (e) {
      console.error('[vendors] same-date competition count failed:', e);
    }
  }

  // ── Market pool (recap real numbers, 2026-06-02 · owner "no mockups") ────
  // The recap's "Searched / hours saved" was a placeholder formula (spec §6).
  // Replace with the REAL count of marketplace-published vendors (verified +
  // coming_soon — what couples actually browse) across the couple's ACTIVE
  // categories. 0 on any failure → the recap shows 0, never fabricated.
  const marketPoolCount = await marketPoolRead;

  // Setnayan AI gate — an ENTITLEMENT STATE, not a toggle (owner 2026-07-15,
  // DECISION_LOG): the Merkado's per-surface Manual switch (SummaryAiToggle) is
  // retired. Ownership alone decides — paywall off → AI on; paywall on → on iff
  // the event/user owns it (`setnayan_ai_active` / the per-user subscription,
  // via the same lib/setnayan-ai gate as before), with the Unlock banner below
  // as the only door in.
  // 🙋 `planning_mode` COUNTS HERE AGAIN (owner 2026-10-02, tracker d4: one
  // free "Plan it myself" switch in Your info that turns the automatic help —
  // supplier matching among it — off). It was neutralized on this surface only
  // because a couple who flipped the old toggle had no control left to flip
  // back; Your info › Plan it myself is that control now, for every host.
  // Paywall flag is DB-first/env-fallback (Integration Activation Console);
  // resolved once and threaded into both gates on this surface.
  const paywallEnabled = await paywallRead;
  const aiGateOpts = { paywallEnabled };
  const storeShell = await storeShellRead;
  const appleIap = storeShell && (await appleIapRead) === true;
  // ✦ …and Apple sells Setnayan AI for THIS event's tier (one product per web tier, owner 2026-10-23) — only then
  // may a Sai bought anywhere be used here, or offered (3.1.3(b)).
  const appleSai = appleIap && paywallEnabled && (await setnayanAiTierInApp(createAdminClient(), eventId)).status === 'sellable';
  // 🔒 A web-bought Sai does not light up in the App Store / Play Store shell
  // (guideline 3.1.3(b); lib/store-shell.ts) — unless the paywall is off and
  // Sai is free for everyone, in which case it is planning and stays.
  // 🍎 …or Apple sells it in this app (2026-10-23): then a Sai bought on the web OR in the app lights up.
  const aiActive =
    isSetnayanAiActiveForEvent(ev, aiGateOpts) &&
    storeShellAllowsPaidFeature(storeShell, paywallEnabled, appleSai);

  // DB-driven category headers (owner 2026-06-09 — "taxonomy applies to all 5
  // menus"): the 10 folder labels/order/slugs come from `service_categories`
  // via getTaxonomy(), so an /admin/taxonomy edit flows to every plan-builder
  // tab. Falls back to the TS constants on any read error (resolver-internal).
  const taxonomy = await taxonomyRead;

  // Build picks (Shortlist "Add to build" / Build "Pin") — plan_group_id →
  // pinned vendor_id. One per category; the model marks the matching pick
  // `isBuildPick` + exposes `buildPickVendorId`. Fails open (no picks) on error.
  const { data: buildPickRows, error: buildPickRowsError } = await buildPicksRead;
  // ⚠ the couple's OWN PICKS per plan group. `?? []` on a refused read makes every
  // ⚠ group look UNPICKED — their choices simply are not there. Same shape as the
  // ⚠ saved plans: not "nothing here", but "you did not choose", said to somebody
  // ⚠ who did.
  if (buildPickRowsError) {
    logQueryError('CoupleVendorsPage.buildPickRows', buildPickRowsError, { eventId }, 'graceful_degrade');
  }
  // plan_group_id → vendor_ids (multi-pick Look/Booths/Prints can have several).
  const buildPicksByGroup = new Map<string, string[]>();
  for (const r of (buildPickRows ?? []) as Array<{ plan_group_id: string; vendor_id: string }>) {
    const arr = buildPicksByGroup.get(r.plan_group_id);
    if (arr) arr.push(r.vendor_id);
    else buildPicksByGroup.set(r.plan_group_id, [r.vendor_id]);
  }

  // ONE PER EVENT — the categories' switch (owner 2026-10-29), read once; display-only here (the database guard
  // refuses a second booking where it is on, whatever this read says).
  const onePerEventRead = await onePerEventStarted;
  const onePerEventGroups = onePerEventRead.ok ? onePerEventRead.groups : new Set<string>();
  // eslint-disable-next-line no-console
  if (!onePerEventRead.ok) console.warn('[suppliers] One per event unreadable — every category drawn as multi-pick');
  const model = buildPlanBudgetModel({
    // PR-H · read here, passed in. The model is a pure core.
    lockHandshakeEnabled: isLockHandshakeEnabled(),
    onePerEventGroups,
    vendorRows,
    // Only this event type's categories (Admin › Event type › Scope categories);
    // a wedding's list is unchanged, a birthday stops seeing Bridal car.
    eventType: ev?.event_type ?? null,
    planGroupScope: await planGroupScopeRead,
    estimatedBudgetCentavos: ev?.estimated_budget_centavos ?? null,
    daysUntilWedding,
    ceremonyType: ev?.ceremony_type ?? null,
    venueSetting: ev?.venue_setting ?? null,
    transportByVendorId,
    crewMealByVendorId,
    // Eyeing is a Setnayan AI nudge — pass an empty map when AI is off.
    eyeingByVendorId: aiActive ? eyeingByVendorId : new Map<string, number>(),
    enrichmentByVendorId,
    marketPoolCount,
    personalizationEnabled: aiActive,
    moodBoardSet: ev?.mood_board_updated_at != null,
    taxonomy,
    buildPicksByGroup,
    plannedByGroup,
  });

  // Committed-date label + precision — feed the Build/Lock date anchor + the
  // vendor-availability intersection. (The "Matching you on" strip that also
  // used these was removed from the Shortlist in the 0016 Plan Builder sync —
  // the cover now lives only on the Summary tab; Refine personalization is
  // reachable from Summary's Setnayan-AI row → /details.)
  const matchPrecision =
    (ev?.event_date_precision as EventDatePrecision | null | undefined) ?? 'day';
  const matchFormattedDate = ev?.event_date
    ? formatEventDateWithPrecision(ev.event_date, matchPrecision)
    : null;

  // In-app Setnayan services now nest INSIDE the accordion's category rails
  // (✦ Setnayan cards, float-to-top) + a Design › Digital Services rail + a
  // "Tools & extras" strip — the standalone InAppServicesSection launcher grid
  // was retired (Digital_Services_Cross_Surface_Map_2026-06-03.md §2).
  // Soft paywall (PR #1433 follow-up) — when the AI paywall is ON and the event
  // hasn't purchased Setnayan AI, prompt the unlock at the TOP of the shortlist,
  // where the ranked match is felt. Dormant until SETNAYAN_AI_PAYWALL_ENABLED=true
  // (shouldOfferSetnayanAiPurchase returns false while the paywall is off → no
  // banner today). Links to Event services (`eventServices(…, 'ai')`), where Event
  // Pro · Event Ultra and the Setnayan AI single are sold at the catalogue price. Renders in both the takeover shortlist slot and the bare return.
  // Never in the App Store / Play Store shell: it advertises a paid purchase and
  // links to a route the store shell is refused (lib/store-shell.ts).
  // 🍎 Where Apple sells Setnayan AI for THIS event (lib/iap/setnayan-ai-in-app.server.ts), the banner shows in the
  // app too — it carries no price, and its page's pay step is Apple's sheet.
  const aiOffer =
    shouldOfferSetnayanAiPurchaseForEvent(ev, aiGateOpts) &&
    (!storeShell || appleSai);
  // 🧭 …and only while this event has Suppliers on (the onboarding's "What do you need?" row,
  // `setnayanAiOffered`, owner 2026-10-26) — the one rule every Setnayan AI offer follows. Asked only
  // when there is an offer to make.
  const saiOffered = aiOffer && setnayanAiOffered(await readEventNeedsFor(supabase, eventId, 'VendorsPage'));
  const aiOfferBanner = saiOffered ? (
    <BuyDoor>
    <Link
      href={routes.dashboard.eventServices(eventId, 'ai')}
      className="mb-4 mt-4 block rounded-xl border border-mulberry/25 bg-mulberry/5 px-4 py-3 transition-colors hover:bg-mulberry/10"
      data-sai-offer=""
    >
      <span className="text-sm text-ink/80">
        <span className="font-medium text-mulberry">See your ranked shortlist.</span>{' '}
        Setnayan AI sorts every supplier by how well they fit your date, budget &amp; guest count.
      </span>{' '}
      {/* 🔗 Unlock is a TEXT LINK (walkthrough 5 § 2d): "Add a category" is this page's one filled button. */}
      <span className="whitespace-nowrap text-sm font-semibold text-mulberry" data-sai-unlock="">
        Unlock ›
      </span>
    </Link>
    </BuyDoor>
  ) : null;
  // ── The deposit, per LOCKED supplier (S19, 2026-09-18) ──────────────────
  // Owner, on the booking run: after Lock the card read "Locked in ✓" and gave
  // the couple nothing to do. The next step is paying the deposit, so each
  // locked row now carries it — `depositStepOf` decides the state, the row
  // links to the deposit card. Couple's OWN session (RLS: their event). A
  // refused read becomes `unknown` for every row — never `due`, which would tell
  // a couple who already paid to pay again.
  const depositStepByVendorId = await depositStepsRead;
  // 📦 null = refused: a first payment still due is then not asked for, on any row.
  const packageParts = await packagePartsRead;
  async function readDepositSteps(): Promise<Map<string, DepositStep>> {
    const m = new Map<string, DepositStep>();
    // ONLY `contracted` — the state the supplier's agree writes. `deposit_paid`
    // is already past it (the printed Locked-QR path promotes there without
    // stamping `deposit_recorded_at`, so reading the column would say "due" to
    // a couple who paid), and delivered/complete are past the event.
    const lockedIds = vendors
      .filter((v) => v.status === 'contracted')
      .map((v) => v.vendor_id);
    if (lockedIds.length === 0) return m;
    const [{ data, error }, registered] = await Promise.all([
      supabase
        .from('event_vendors')
        .select('vendor_id, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at')
        .eq('event_id', eventId)
        .in('vendor_id', lockedIds),
      readRegisteredAfter(supabase, { eventId }),
    ]);
    if (error) {
      logQueryError('CoupleVendorsPage.depositSteps', error, { eventId }, 'graceful_degrade');
    }
    type DepositRow = {
      vendor_id: string;
      deposit_recorded_at: string | null;
      deposit_acknowledged_at: string | null;
      deposit_declined_at: string | null;
    };
    const byId = new Map(
      (error ? [] : ((data ?? []) as DepositRow[])).map((r) => [r.vendor_id, r]),
    );
    const ownPaid = new Set(vendors.filter((v) => v.own_paid).map((v) => v.vendor_id));
    for (const id of lockedIds) {
      const step = depositStepOf(byId.get(id) ?? null, registered && registered.has(id));
      // 🧾 No shop on Setnayan, and a payment is logged already: the reservation fee is not asked for again.
      if (step === 'due' && ownPaid.has(id)) continue;
      m.set(id, step);
    }
    return m;
  }

  // ── Review status badges (PR12: couple post-event review flow) ──────────
  // For completed vendors, determine whether to show "Leave a review" (open
  // window, no review yet) or "Review submitted ✓" on their accordion card.
  // Scope: only event_vendors where status = 'complete' — the handshake gate
  // (completion-handshake.ts) already tracks the richer path (vendor marks
  // complete → couple confirms), but the badge uses legacy status 'complete'
  // as the cheapest proxy. Window: 30d–365d after events.event_date (server-
  // enforced; the review page also enforces it on submit). Fail-soft: an
  // error here never blocks the page from rendering.
  const reviewStatusByVendorId = await reviewStatusRead;
  async function readReviewStatus(): Promise<Map<string, VendorReviewStatus>> {
    const m = new Map<string, VendorReviewStatus>();
    try {
      // Candidates: any booking linked to a marketplace profile (the direct FK
      // — marketplace "Save" + the vendor-invite QR import) OR an older row
      // linked only by contact_email. NOT gated on status==='complete':
      // imported off-platform vendors never run the vendor-driven completion
      // handshake, so a status proxy would hide their review CTA forever. We
      // instead use the SAME reviewState() gate the review page + RLS enforce
      // (which includes the N=30d post-event auto-complete once the supplier
      // took part), so an imported vendor surfaces a "Leave a review" CTA once
      // its event is 30d+ past.
      const candidates = vendors.filter(
        (v) => v.marketplace_vendor_id || v.contact_email,
      );
      if (candidates.length === 0) return m;

      const admin = createAdminClient();

      // Completion-handshake fields per booking → reviewState() eligibility.
      const { data: completionRows, error: completionRowsError } = await admin
        .from('event_vendors')
        .select(
          'vendor_id, status, completion_status, service_marked_complete_at, customer_confirmed_received_at',
        )
        .eq('event_id', eventId)
        .in(
          'vendor_id',
          candidates.map((v) => v.vendor_id),
        );
      // ⚠ which suppliers the couple already marked COMPLETE. Refused, every one falls
      // ⚠ back to not-complete, so finished work reappears as outstanding.
      if (completionRowsError) {
        logQueryError('CoupleVendorsPage.completionRows', completionRowsError, { eventId }, 'graceful_degrade');
      }
      type CompletionRow = {
        vendor_id: string;
        status: string | null;
        completion_status: string | null;
        service_marked_complete_at: string | null;
        customer_confirmed_received_at: string | null;
      };
      const countsFrom = completionDay(ev);
      const { rows: withPart } = await withSupplierPart(admin, (completionRows ?? []) as CompletionRow[], () => countsFrom);
      const completionByVendorId = new Map(withPart.map((r) => [r.vendor_id, r] as const));

      // 🤝 The supplier marked the job done and waits on the couple's word (`awaiting_confirm`) — said on the row,
      // with the review page (its confirm step) as the door. Post-wedding walk, 19 Dec 2026.
      for (const v of candidates) {
        const c = completionByVendorId.get(v.vendor_id);
        if (c && reviewState(c, countsFrom) === 'awaiting_confirm') m.set(v.vendor_id, 'confirm');
      }

      // Keep only bookings whose review window is actually open right now.
      const eligible = candidates.filter((v) => {
        const c = completionByVendorId.get(v.vendor_id);
        return c ? reviewState(c, countsFrom) === 'reviewable' : false;
      });
      if (eligible.length === 0) return m;

      // Resolve vendor_profile_id: PREFER the direct FK marketplace_vendor_id;
      // fall back to a contact_email lookup for legacy rows without the FK.
      const emailsToCheck = eligible
        .filter((v) => !v.marketplace_vendor_id && v.contact_email)
        .map((v) => v.contact_email as string);
      const profileByEmail = new Map<string, string>();
      if (emailsToCheck.length > 0) {
        const { data: profiles, error: profilesError } = await admin
          .from('vendor_profiles')
          .select('vendor_profile_id, contact_email')
          .in('contact_email', emailsToCheck);
        // ⚠ supplier profile lookup by email. Refused, an existing supplier reads as not
        // ⚠ on Setnayan.
        if (profilesError) {
          logQueryError('CoupleVendorsPage.profiles', profilesError, { eventId }, 'graceful_degrade');
        }
        type ProfileRow = { vendor_profile_id: string; contact_email: string | null };
        for (const p of (profiles ?? []) as ProfileRow[]) {
          if (p.contact_email) {
            profileByEmail.set(p.contact_email.toLowerCase(), p.vendor_profile_id);
          }
        }
      }

      const vendorIdToProfileId = new Map<string, string>();
      for (const v of eligible) {
        const pid =
          v.marketplace_vendor_id ??
          (v.contact_email ? profileByEmail.get(v.contact_email.toLowerCase()) ?? null : null);
        if (pid) vendorIdToProfileId.set(v.vendor_id, pid);
      }
      if (vendorIdToProfileId.size === 0) return m;

      // Fetch existing reviews for this user + event + these vendor profiles.
      const profileIds = Array.from(new Set(vendorIdToProfileId.values()));
      const { data: existingReviews, error: existingReviewsError } = await supabase
        .from('vendor_reviews')
        .select('vendor_profile_id')
        .eq('event_id', eventId)
        .eq('couple_user_id', viewerId)
        .in('vendor_profile_id', profileIds);

      // ⚠ A REFUSED READ HERE DENIES WORK THE COUPLE ALREADY DID. `?? []` makes
      // `reviewedProfileIds` empty, so every vendor falls to 'open' — "not yet
      // reviewed" — including the ones they HAVE reviewed, inviting a second
      // review. Returning the map UNSET is the honest state: the surface then
      // claims neither 'open' nor 'submitted' rather than claiming the wrong one.
      // 🔑 Same shape as the saved plans above: not "nothing here", but "you did
      // not do this", said to somebody who did.
      if (existingReviewsError) {
        logQueryError('CoupleVendorsPage.existingReviews', existingReviewsError, { eventId }, 'graceful_degrade');
        return m;
      }
      type ReviewRow = { vendor_profile_id: string };
      const reviewedProfileIds = new Set(
        (existingReviews ?? []).map((r: ReviewRow) => r.vendor_profile_id),
      );

      // Build the status map: open (no review) or submitted (review exists).
      for (const [vendorId, profileId] of vendorIdToProfileId) {
        m.set(
          vendorId,
          reviewedProfileIds.has(profileId) ? 'submitted' : 'open',
        );
      }
    } catch (e) {
      // Fail-soft — never block the vendors page over a review badge fetch.
      console.error('[vendors] review status fetch failed:', e);
    }
    return m;
  }

  // `services` = the legacy plan-group accordion. Still the KILL-SWITCH fallback
  // (BUDGET_BUILD_ENABLED=false → `return services`) and the Summary/Build/Lock
  // tabs keep the plan-group `model`. The takeover's Shortlist tab uses the new
  // taxonomy browser below instead.
  const services = (
    <>
      {aiOfferBanner}
      <PlanBudgetAccordion
        model={model}
        eventId={eventId}
        eventType={ev?.event_type ?? null}
        reviewStatusByVendorId={reviewStatusByVendorId}
      />
    </>
  );

  // Shortlist tab (Explore takeover) — the COMPLETE taxonomy for the event,
  // faith + event-type scoped (owner 2026-06-16: "full taxonomy for the event's
  // type … show whichever taxonomy it is compatible to"). A single-open,
  // tile-driven category browser with a carousel of considered vendors per tile;
  // decoupled from the plan-group lock/build model so it can't destabilize the
  // other tabs. Faith set unions the primary + secondary rite (mixed weddings).
  // "Your plan" surfacing (non-wedding generic onboarding · 2026-06-28). The
  // couple's onboarding category picks live in style_preferences.interested_-
  // categories (taxonomy ids = shortlist tile ids). Mark + surface them so the
  // plan the reveal promised is front-and-center where they act on it. Scoped to
  // NON-wedding (wedding keeps its own rich plan/build machinery untouched).
  const plannedTiles = (() => {
    // ⚖ Owner 2026-10-08 ("which rows a wedding shows": *"go"*) — a wedding
    // honours its OWN onboarding picks too. They were ignored here since
    // 2026-06-28, which is why a wedding's bench showed every category. The
    // picks are onboarding PICKER keys for a wedding and tile ids elsewhere;
    // `plannedTileIdSet` is the one bridge (it keeps a raw tile id as it is).
    // …plus every category the couple added under the ring since
    // (`added_categories`, `lib/explore-in-plan.ts`).
    const prefs = (ev?.style_preferences ?? {}) as Record<string, unknown>;
    const picks = Array.isArray(prefs.interested_categories)
      ? (prefs.interested_categories as unknown[]).filter((p): p is string => typeof p === 'string')
      : [];
    const tiles = plannedTileIdSet(picks);
    for (const t of addedCategoriesOf(prefs)) tiles.add(t);
    return tiles.size > 0 ? tiles : undefined;
  })();

  // ── Bench date fit — CALENDAR TRUTH (P5, owner 2026-10-10: "Not set", never "Free") ──
  // "Free on your date" / "Booked that day" / "Calendar not set" on the bench card, the sheet and Build's fit line.
  // ONE read (`lib/calendar-truth.server.ts`): the lock's own refusal (`service_cards_unbookable_on` — closure, the
  // shop's hard hold, a full calendar, a full slot: what marks the supplier's own Dates day Blocked or full) and
  // whether the shop has a calendar at all (a schedule pool). It used to read calendar BLOCKS only and call an unset
  // calendar "free". GATED as before: behind BUDGET_BUILD_ENABLED and a COMMITTED (day-precision) date. ADMIN client
  // (the RPC is service_role-only; only a verdict per supplier leaves the server). A failed read → no badges at all.
  const dateFitByVendorId = new Map<string, DateFit>();
  if (isBudgetBuildEnabled() && planDate && planPrecision === 'day') {
    const committed = computeCandidateWindow(planDate, 'day');
    if (committed) {
      const committedKey = formatDayKey(committed.start);
      // vendor_id → marketplace vendor_profile_id, for connected picks only.
      // Off-platform / manual vendors have no calendar → never a date badge.
      const profileByVendorId = new Map<string, string>();
      for (const v of vendors) {
        if (v.marketplace_vendor_id) profileByVendorId.set(v.vendor_id, v.marketplace_vendor_id);
      }
      const truth = await readCalendarTruth({
        admin: createAdminClient(),
        supplierIds: [...profileByVendorId.values()],
        days: [committedKey],
      });
      if (truth) {
        for (const [vendorId, profileId] of profileByVendorId) {
          const fit = dateFitOf(truth.get(profileId), committedKey);
          if (fit) dateFitByVendorId.set(vendorId, fit);
        }
      }
    }
  }

  // ── Explore Replan PR-G1 · build-candidate schedule convergence, SOFT tier ──
  // Owner (§6): "when they add someone to the build, the options on the bench
  // change … the goal is to bring everything down to one choice."
  //
  // The build's SHARED-DATE WINDOW = the intersection of every locked +
  // candidate vendor's declared calendar, inside the couple's date-probe window
  // (their onboarding date candidates, or the month they named). A bench vendor
  // with no free day left in that window sinks behind a "Doesn't fit your build"
  // divider naming the candidate it clashes with — and comes straight back when
  // that candidate is removed.
  //
  // COST: exactly ONE extra read, and only when the flag is ON — the SAME
  // batched `getBatchVendorAvailableDays` the date-fit badge above already uses,
  // over the union of team + bench profiles. No per-card probe, no N+1, no new
  // query pattern. Flag OFF ⇒ this whole block is a `null` and a pair of empty
  // maps, and the bench renders byte-identically to production.
  //
  // FAIL-OPEN is preserved end-to-end: the helper hands back a full window on a
  // read error, a vendor with no entry gets `null` (never a clash), and any
  // throw clears everything. A calendar flake reads "free", never a false
  // "booked" — and it certainly never sinks a vendor.
  //
  // This tier RESERVES NOTHING. It reads vendor-declared calendars and says so;
  // that is precisely why it was unblocked from the lock-reserves-date gate that
  // still holds the hard anchor tier (PR-G2).
  const replanConvergence = isExploreReplanEnabled() && isBudgetBuildEnabled();
  let buildDateWindow: BuildDateWindow | null = null;
  let probeWindow: ProbeWindow | null = null;
  let teamCalendar: TeamCalendarMember[] = [];
  const freeDaysByVendorId = new Map<string, string[]>();
  if (replanConvergence) {
    try {
      probeWindow = resolveProbeWindow({
        eventDate,
        precision: matchPrecision,
        candidates: ev?.date_candidates ?? null,
        months: { mode: ev?.date_mode, list: ev?.date_months },
      });
      // An ANCHORED window costs NOTHING: the couple has committed to a day, the
      // soft tier stands down for the anchor tier, and the shipped `dateFit`
      // badge above has already asked the calendar that exact question. Building
      // the banner from the probe alone avoids re-running the same read.
      if (probeWindow && !probeWindow.anchored) {
        // The team = every LOCKED vendor plus every build candidate. Both come
        // off rows already in memory (`vendors` + `buildPicksByGroup`), so the
        // membership costs nothing. Only marketplace-connected picks can carry
        // a calendar — an off-platform vendor never constrains the window.
        // (Lock REQUESTS are not a state yet; when PR-H lands they join here.)
        const candidateVendorIds = new Set([...buildPicksByGroup.values()].flat());
        const profileByVendorId = new Map<string, string>();
        const teamVendors: { vendorId: string; profileId: string; name: string }[] = [];
        for (const v of vendors) {
          if (!v.marketplace_vendor_id) continue;
          profileByVendorId.set(v.vendor_id, v.marketplace_vendor_id);
          const onTeam =
            isBookedStatus(v.status) ||
            candidateVendorIds.has(v.vendor_id);
          if (onTeam) {
            teamVendors.push({
              vendorId: v.vendor_id,
              profileId: v.marketplace_vendor_id,
              name:
                marketplaceCardByVendorId.get(v.vendor_id)?.name ?? v.vendor_name ?? 'Your supplier',
            });
          }
        }
        const probeKeys = new Set(probeWindow.dayKeys);
        const allProfileIds = [...new Set(profileByVendorId.values())];
        if (allProfileIds.length > 0) {
          const [ys, ms, ds] = probeWindow.rangeStart.split('-').map(Number);
          const [ye, me, de] = probeWindow.rangeEnd.split('-').map(Number);
          const availByProfile = await getBatchVendorAvailableDays(
            createAdminClient(),
            allProfileIds,
            new Date(ys ?? 1970, (ms ?? 1) - 1, ds ?? 1),
            new Date(ye ?? 1970, (me ?? 1) - 1, de ?? 1),
          );
          // Per-vendor free days, clipped to the probe window. A profile the
          // helper could not answer for is simply absent → the card gets no
          // line and no verdict.
          for (const [vendorId, profileId] of profileByVendorId) {
            const days = availByProfile.get(profileId);
            if (!days) continue;
            freeDaysByVendorId.set(
              vendorId,
              probeWindow.dayKeys.filter((k) => days.has(k)),
            );
          }
          teamCalendar = teamVendors
            .filter((t) => availByProfile.has(t.profileId))
            .map((t) => ({
              vendorId: t.vendorId,
              name: t.name,
              freeDays: new Set(
                [...(availByProfile.get(t.profileId) ?? [])].filter((k) => probeKeys.has(k)),
              ),
            }));
        }
        buildDateWindow = resolveBuildDateWindow({
          enabled: true,
          probe: probeWindow,
          members: teamCalendar,
        });
      } else if (probeWindow) {
        // Anchored: banner only ("Your date is set: …"), no members, no read.
        buildDateWindow = resolveBuildDateWindow({
          enabled: true,
          probe: probeWindow,
          members: [],
        });
      }
    } catch {
      // Fail-open — no banner, no sinking, no disabled buttons. A broken
      // calendar read must never cost the couple a vendor.
      buildDateWindow = null;
      probeWindow = null;
      teamCalendar = [];
      freeDaysByVendorId.clear();
    }
  }

  // ── The couple's own order, per category (owner 2026-09-09) ──────────────
  // Read on the couple's OWN client so RLS answers "is this a host of this
  // celebration?" rather than a check this file could forget. Fail-open and
  // SILENT is wrong here and right nowhere else on this page: an unreadable
  // arrangement must not take the bench down, but it must also not be reported
  // as "you have not arranged anything" — so the empty map means "no pins we
  // could see", the rail falls back to the lens's order, and the "Your order"
  // chip simply does not appear rather than appearing with a Reset that would
  // delete rows the couple cannot see.
  const benchArrangement: Record<string, { vendorId: string; position: number }[]> = {};
  {
    const { data: pinRows, error: pinError } = await benchPinsRead;
    if (pinError) {
      // A refused read and an empty table look identical through this API — say
      // which one this was, in the log, rather than letting the bench imply the
      // couple never arranged anything.
      console.error('[vendors] bench arrangement unreadable', pinError.message);
    }
    for (const row of (pinRows ?? []) as { tile: string; vendor_id: string; position: number }[]) {
      (benchArrangement[row.tile] ??= []).push({
        vendorId: row.vendor_id,
        position: row.position,
      });
    }
  }

  // Per-card verdicts, resolved once here (server) rather than per render. NULL
  // for every vendor when the tier isn't running — the client then partitions
  // nothing and disables nothing.
  const buildFitByVendorId = new Map<string, { fits: boolean; clashWith: string | null }>();
  if (buildDateWindow && probeWindow) {
    for (const v of vendors) {
      const verdict = classifyAgainstBuildWindow({
        window: buildDateWindow,
        vendorFreeDays: freeDaysByVendorId.has(v.vendor_id)
          ? new Set(freeDaysByVendorId.get(v.vendor_id))
          : null,
        vendorId: v.vendor_id,
        members: teamCalendar,
        probeDayKeys: probeWindow.dayKeys,
      });
      if (verdict) {
        buildFitByVendorId.set(v.vendor_id, {
          fits: verdict.fits,
          clashWith: verdict.fits ? null : verdict.clashWith,
        });
      }
    }
  }

  // The "Free: …" line, formatted ONCE per vendor against the probe window's
  // size (name the days when the couple is choosing between a handful of
  // candidate dates; count them when the window is a whole month).
  const freeDaysLineByVendorId = new Map<string, string>();
  if (probeWindow) {
    for (const [vendorId, days] of freeDaysByVendorId) {
      const line = freeDaysLine({ freeDays: days, windowSize: probeWindow.dayKeys.length });
      if (line) freeDaysLineByVendorId.set(vendorId, line);
    }
  }

  const shortlistFolders = buildShortlistFolders({
    vendorRows,
    enrichmentByVendorId,
    dateFitByVendorId,
    // ⚠ PRODUCT QUESTION, NOT AN IMPLEMENTATION CHOICE (surfaced in the PR).
    // The same-date demand signal is already Setnayan-AI-gated everywhere it
    // exists today — `buildPlanBudgetModel` is handed an EMPTY map when the
    // couple doesn't own Setnayan AI. Whether the "In demand right now" lens
    // should be paid-only is the owner's call; until they make it, this
    // MIRRORS the shipped gate rather than quietly widening or narrowing it.
    // AI off → no vendor carries a demand signal → the lens cannot
    // discriminate → the visibility gate hides its chip. Nothing leaks.
    demandByVendorId: aiActive ? demandByVendorId : undefined,
    buildFitByVendorId,
    freeDaysLineByVendorId,
    freeDaysByVendorId,
    // PR-H · the flag is READ HERE and PASSED IN; the builder is a pure core and
    // must never reach for the env itself.
    lockHandshakeEnabled: isLockHandshakeEnabled(),
    eventType: ev?.event_type ?? null,
    faithSet: buildCoupleFaithSet({
      eventType: ev?.event_type ?? null,
      ceremonyType: ev?.ceremony_type ?? null,
      secondaryCeremonyType: ev?.secondary_ceremony_type ?? null,
    }),
    taxonomy,
    serviceLabels: await serviceLabelsRead,
    eventId,
    plannedTiles,
    totalBudgetPhp:
      ev?.estimated_budget_centavos != null
        ? Math.round(ev.estimated_budget_centavos / 100)
        : null,
  });

  // 🛍 FIND'S CARD GRID (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02` S1): every service card free on the
  // date across the categories this event lists — the bench's own scope (`shortlistFolders`), so Find and My list can
  // never disagree about what this event books. Started here, awaited with the page's other reads.
  const findScope = shortlistFolders.flatMap((f) => f.tiles.map((t) => ({ tile: t.tile as string, label: t.label })));
  const findTile = (() => {
    const want = (typeof sp.c === 'string' && sp.c) || (typeof sp.open === 'string' && sp.open) || null;
    return want && findScope.some((t) => t.tile === want) ? want : null;
  })();
  const findQuery = typeof sp.q === 'string' ? sp.q.slice(0, 80) : '';
  // Find is the page's face with the flag on or off (owner 3 Dec: the old list is retired), so it always reads —
  // a flag-off page must never say "Couldn't read suppliers" when nothing was asked.
  const findGridRead = nearAnchorsRead
    // An unread place only means nobody is moved first — never a failed Find.
    .catch(() => null)
    .then((anchors) => readFindGrid({
        // Saved first needs the place (the category search's anchor: the reception).
        venue: anchors?.reception ?? null,
        admin: createAdminClient(),
        eventId,
        scope: findScope,
        tile: findTile,
        query: findQuery,
        // The event's dates, at their own precision; a refused event read → null (Find says it could not check).
        days:
          eventCtx.error || !ev
            ? null
            : (resolveProbeWindow({ eventDate, precision: matchPrecision, candidates: ev?.date_candidates ?? null, months: { mode: ev?.date_mode, list: ev?.date_months } })?.dayKeys ?? []),
        inList: new Set(
          shortlistFolders.flatMap((f) => f.tiles.flatMap((t) => t.vendors.map((v) => v.marketplaceVendorId).filter((id): id is string => Boolean(id)))),
        ),
      }));

  // 🗂 CATEGORIES MADE SMALL (owner 3 Dec 2026, drawing S1 · S13 · S14 · S15): Still need chips, the 8 folders and the
  // words a category answers to — over the SAME scope Find lists, started here, awaited with the page's other reads.
  const findCategoriesRead = readFindCategories({
    admin: createAdminClient(),
    folders: shortlistFolders,
    eventType: ev?.event_type ?? null,
    ceremonyType: ev?.ceremony_type ?? null,
    typeWord: profile.terminology.eventWord,
    solemn: profile.terminology.register === 'solemn',
    usual: [...starterTilesFor(ev?.event_type ?? null, profileSetup(profile).coreCategories)],
    taxonomy,
  }).catch((err) => {
    console.error('[vendors] find categories read failed', err);
    return null;
  });

  // ── Owner 2026-09-11 · which build picks cannot be locked right now ────────
  // Read off the CARD's own resolver — the same call the bench makes — so the
  // Picks column never offers "Lock to confirm" for a supplier whose card hides
  // Lock (declined inquiry, a slot another booking took) or whose calendar shows
  // the committed day taken. `inBuild: true` because only build picks reach that
  // list, and a build pick is exempt from the SOFT window tier by design.
  // Flag OFF ⇒ the resolver offers nothing ⇒ the map stays empty ⇒ the column
  // renders as it shipped.
  const lockBlockedByVendorId = new Map<string, BlockedLockReason>();
  {
    const replanOn = isExploreReplanEnabled();
    for (const folder of shortlistFolders) {
      for (const tile of folder.tiles) {
        for (const v of tile.vendors) {
          const why = blockedLockReason(
            resolveBenchCardActions({ enabled: replanOn, vendor: v, inBuild: true }),
          );
          if (why) lockBlockedByVendorId.set(v.vendorId, why);
        }
      }
    }
  }

  // ── WHERE EACH SUPPLIER STANDS (2026-09-09) ────────────────────────────────
  // A bench card used to offer "Check inquiry" and say nothing about WHERE
  // THINGS STAND — the same button whether the supplier answered an hour ago,
  // sent a quote waiting on the couple, or went quiet for three weeks. The
  // couple had to open every one to find out, which makes three caterers side
  // by side a comparison they cannot actually make.
  //
  // ⚡ TWO QUERIES FOR THE WHOLE BENCH. `buildBenchStandings` reuses the same
  // batched couple-side stage probes the conversation column already runs and
  // adds one last-message read, then hands the facts to the ONE derivation in
  // `lib/supplier-standing.ts`. No per-card probe: a rail holds dozens of cards
  // and the page holds many rails.
  //
  // `Date.now()` is read ONCE here so every card on the page agrees about what
  // "12 days" means — a per-card clock would let two cards rendered in the same
  // paint disagree across a midnight boundary.
  const standingsByVendorId: Record<string, SupplierStanding> = await (async () => {
    const out: Record<string, SupplierStanding> = {};
    const contactable = shortlistFolders
      .flatMap((f) => f.tiles.flatMap((t) => t.vendors))
      .filter((v) => v.marketplaceVendorId != null && v.threadId != null);
    if (contactable.length === 0) return out;
    try {
      const standings = await buildBenchStandings({
        supabase,
        eventId,
        nowMs: Date.now(),
        // One headcount for the whole bench — each card compares it with the
        // count that supplier was asked with ("Guest count changed", SUP-2).
        // Owner Add 35: an unread count compares nothing (no "Guest count changed"), never the estimate.
        livePax: priceablePax(await livePaxRead),
        vendors: contactable.map((v) => ({
          key: v.vendorId,
          vendorProfileId: v.marketplaceVendorId as string,
          threadId: v.threadId,
          inquiryStatus: v.inquiryStatus,
        })),
        });
      for (const [key, standing] of standings) if (standing) out[key] = standing;
    } catch (caught) {
      // Fail-SILENT, never fail-loud. The standing is an addition to a card that
      // already works; a thrown read must cost the couple the sentence, never
      // the bench.
      logQueryError(
        'VendorsPage.benchStandings (threw)',
        caught instanceof Error ? caught : new Error(String(caught)),
        { event_id: eventId },
        'graceful_degrade',
      );
    }
    return out;
  })();

  // Explore Replan slice C · the ADAPTIVE CATEGORY SET. Tile-grain
  // `event_category_decisions` rows (migration 20271016100000) carrying
  // decision='excluded' are the categories the couple removed with "Not needed?
  // Remove"; they leave the bench and reappear as "＋ Add to your event" chips.
  // Column-explicit, RLS-scoped, one query, and only behind the flag — OFF
  // means no query at all and a byte-identical pre-replan bench. Fail-soft: a
  // read error degrades to "nothing excluded", which can only ever show MORE
  // categories, never hide one.
  const excludedTiles: string[] = await excludedTilesRead;
  async function readExcludedTiles(): Promise<string[]> {
    if (!isExploreReplanEnabled()) return [];
    try {
      const { data, error: excludedError } = await supabase
        .from('event_category_decisions')
        .select('tile')
        .eq('event_id', eventId)
        .eq('decision', 'excluded')
        .not('tile', 'is', null);
      if (excludedError) {
        logQueryError(
          'CoupleVendorsPage.excludedTiles',
          excludedError,
          { event_id: eventId },
          'graceful_degrade',
        );
      }
      return (data ?? [])
        .map((r: { tile: string | null }) => r.tile)
        .filter((t): t is string => typeof t === 'string' && t.length > 0);
    } catch {
      return [];
    }
  }

  // ── The unread counter on every team card (owner 2026-09-22: *"make a badge
  // counter on the category/ cards"*, counting **messages** — "1. messages").
  //
  // 🔑 THE SAME READ THE SUPPLIER'S "Unread" DOT USES, at a finer resolution.
  // `readUnreadChatCountsByThread` pages to the server's exact count and reports
  // `error` / `complete`; `benchUnreadFrom` folds both into one `measured` flag,
  // and an unmeasured read renders NO badge rather than a zero — a badge is
  // exactly the surface where "we could not check" and "your inbox is clear"
  // draw the same blank space.
  //
  // Couple RLS client + this user: `notifications` is user-scoped, and the
  // couple's chat notification carries `/dashboard/<eventId>/messages/<threadId>`
  // so the thread id is the last segment, same as the supplier's.
  const unreadRead = await unreadChatsRead;

  // ── YOUR TEAM, AS ROWS (owner-APPROVED phone design, 2026-10-01) ──────────
  // Booked first, one next step each. NO NEW READ AND NO NEW STATE: every fact
  // below was already resolved above for the bench, Picks or Payments, and the
  // one derivation that turns them into a row is lib/your-team-rows.ts.
  // What the Booked body needs beside a row (`lib/booked-rows.ts`) — filled in
  // the same pass, from the same maps. Its one read, the packages booked now, was started at the top.
  const bookedPackages = await bookedPackagesRead;
  const bookedFacts: BookedFacts[] = [];
  const teamRowList = (() => {
    const replanOn = isExploreReplanEnabled();
    // The supplier's OWN bench card (not an "also covers" copy) — its name,
    // its category label, and the card's own Lock verdict.
    const ownCard = new Map<string, { v: ShortlistVendor; label: string }>();
    for (const folder of shortlistFolders) {
      for (const tile of folder.tiles) {
        for (const v of tile.vendors) {
          if (v.includedWith != null || ownCard.has(v.vendorId)) continue;
          ownCard.set(v.vendorId, { v, label: tile.label });
        }
      }
    }
    // Where the plan model placed each pick — the group, its price and the
    // verification flag the Picks list hands the same lock button.
    const placed = new Map<
      string,
      { groupId: string; label: string; pricePhp: number | null; isVerified?: boolean }
    >();
    for (const f of model.folders) {
      for (const c of f.children) {
        for (const p of c.picks) {
          if (placed.has(p.vendor_id)) continue;
          placed.set(p.vendor_id, {
            groupId: c.groupId as string,
            label: c.label,
            pricePhp: p.rolled_cost_php,
            isVerified: p.is_verified,
          });
        }
      }
    }
    const inBuildIds = new Set([...buildPicksByGroup.values()].flat());
    const facts: TeamRowFacts[] = vendors.map((row) => {
      const card = ownCard.get(row.vendor_id);
      const where = placed.get(row.vendor_id);
      const ext = enrichmentByVendorId.get(row.vendor_id);
      const inBuild = inBuildIds.has(row.vendor_id);
      const blocked = lockBlockedByVendorId.get(row.vendor_id) ?? null;
      // The card's own Lock verdict when the replan bench is on; flag OFF, the
      // Picks list's rule — a build pick locks in the group it sits in.
      const lockGroupId = replanOn
        ? card
          ? resolveBenchCardActions({ enabled: true, vendor: card.v, inBuild }).lockGroupId
          : null
        : inBuild && !blocked
          ? (where?.groupId ?? null)
          : null;
      const depositStep = depositStepByVendorId.get(row.vendor_id) ?? null;
      bookedFacts.push({
        vendorId: row.vendor_id,
        groupId: where?.groupId ?? null,
        // No shop on Setnayan: the couple added them and keeps the record.
        own: row.marketplace_vendor_id == null,
        shopId: row.marketplace_vendor_id ?? null,
        pricePhp: where?.pricePhp ?? card?.v.totalCostPhp ?? null,
        threadId: ext?.thread_id ?? card?.v.threadId ?? null,
        // The SAME helper `cancelBookingAsHost` gates on. A recorded first
        // payment (sent · confirmed · refused) is the couple's own claim that
        // money moved — it stamps `deposit_recorded_at`, never `deposit_paid_php`.
        moneyMoved: bookingMoneyMoved({
          status: row.status,
          deposit_paid_php: row.deposit_paid_php,
          deposit_recorded_at:
            depositStep === 'sent' || depositStep === 'confirmed' || depositStep === 'refused' ? 'recorded' : null,
        }),
        lockRequestExpiresAt: row.lock_request_expires_at ?? null,
        // 📍 What this booking also brings ("Catering" with Seda) — the SAME list the Find card's "comes with"
        // chips draw (`linked_services`: the couple's own covers and the shop's linked services) — and the in-house
        // groups whose chapters the host changed (owner 2026-11-01, `lib/supplier-where.ts`).
        covered: (ext?.linked_services ?? []).map((c) => ({ key: coveredKeyOf(c), label: c.label })),
        coveredWhere: row.covered_where ?? null,
        packageBookingId: viewer.isCouple ? (bookedPackages.get(row.vendor_id) ?? null) : null,
        inPackage: bookedPackages.has(row.vendor_id),
        corrections: revealFor(claimRevealByRow, row.vendor_id, row.marketplace_vendor_id)?.corrections ?? null,
      });
      return {
        vendorId: row.vendor_id,
        name:
          card?.v.name ??
          marketplaceCardByVendorId.get(row.vendor_id)?.name ??
          row.vendor_name ??
          'Supplier',
        service: card?.label ?? where?.label ?? null,
        logoUrl: marketplaceCardByVendorId.get(row.vendor_id)?.logo ?? null,
        status: row.status,
        lockRequestState: row.lock_request_state ?? null,
        lockRequestExpiresAt: row.lock_request_expires_at ?? null,
        inBuild,
        lockGroupId,
        lockBlocked: blocked,
        inquiryStatus: ext?.inquiry_status ?? card?.v.inquiryStatus ?? null,
        threadId: ext?.thread_id ?? card?.v.threadId ?? null,
        pricePhp: where?.pricePhp ?? card?.v.totalCostPhp ?? null,
        noPrice: viewer.isCouple && (where?.pricePhp ?? card?.v.totalCostPhp ?? null) === null,
        depositStep: packageParts === null && (depositStep === 'due' || depositStep === 'refused') ? 'unknown' : depositStep,
        partOf: packageParts?.get(row.vendor_id) ?? null,
        reviewStatus: reviewStatusByVendorId.get(row.vendor_id) ?? null,
        quoteWaitingOnCouple: standingsByVendorId[row.vendor_id]?.needsYou === true,
        isVerified: where?.isVerified,
        notYetVerified: ext?.not_yet_verified === true,
        papersRenewing: ext?.papers_renewing === true,
      };
    });
    return teamRows(facts, { eventId, lockHandshakeEnabled: isLockHandshakeEnabled() });
  })();
  // 🧭 `face` — the Suppliers face's still-needed rows (owner 1 Dec 2026), known only once the Build lines are drawn.
  const teamSlotWith = (face: ComponentProps<typeof BookedSlot>['face'] = null) => (
    <BookedSlot
      eventId={eventId}
      rows={teamRowList}
      facts={bookedFacts}
      firstOpen={typeof sp.team === 'string' && sp.team ? sp.team : null}
      // A delegate the host kept out of the Schedule reads no moments — their rows draw no call-time line.
      scheduleShared={!isDelegateWithoutArea(viewer, 'schedule')}
      moneyHidden={isDelegateWithoutArea(viewer, 'budget')}
      face={face}
    />
  );
  const benchUnread = benchUnreadFrom(unreadRead);

  const findInspiration = await findInspirationRead;
  // Budget "Build" takeover (flag-gated · BUDGET_BUILD_ENABLED, default OFF).
  // When on, /vendors becomes a full-screen FOCUS MODE takeover with its own
  // 5-tab section nav: Shortlist houses today's Services experience and Build
  // hosts the median-anchored allocation planner (the auto-fit plan + shopping
  // ranges + cushion + peso-pin tilt — the same engine the Budget tab uses).
  // Compare / Summary / Lock fill in across later phases. When off, render
  // exactly as before (zero production change — the alloc query is gated here so
  // it never runs unless the flag is on).
  if (isBudgetBuildEnabled()) {
    // Started with the other independent reads at the top (`savedBuildsRead`).
    const { data: savedBuildRows, error: savedBuildsError } = (await savedBuildsRead)!;
    // ⚠ A REFUSED READ HERE DOES NOT LOOK LIKE AN EMPTY LIST — IT LOOKS LIKE
    // DATA LOSS. These are the couple's OWN SAVED BUDGET PLANS. Supabase resolves
    // with `{ error }`, so a refused read arrived as null, `?? []` made it empty,
    // and the compare view said "No saved plans yet. Add candidates to your build,
    // then save your team under a name." — an instruction to redo work they have
    // already done, shown to somebody looking for the plans they saved.
    // 🔑 A NEW SHAPE, AND WORSE THAN ANY IN S8: every admin instance was an absence
    // that read as NOTHING (a quiet queue), or on the health monitor as a
    // CATASTROPHE. This is an absence that reads as THEIR OWN WORK BEING GONE.
    const savedBuildsMeasured = Array.isArray(savedBuildRows);
    if (savedBuildsError) {
      logQueryError('CoupleVendorsPage.savedBuilds', savedBuildsError, { eventId }, 'graceful_degrade');
    }
    const savedBuilds = (savedBuildRows ?? []) as SavedPlanBuild[];

    // Current plan snapshot (PR F) — the couple's live vendor picks per category.
    // Compare shows this as the "Current" column and saves it into a slot.
    const planPicks = model.folders
      .flatMap((f) => f.children)
      .filter((c) => c.picks.length > 0 || c.coveredBy != null)
      .map((c) => {
        // Covered by another supplier's package (owner 2026-09-21 — "linked
        // everytime, even when they are making builds"): the build carries the
        // category as that supplier, at ₱0 — their one price already sits on
        // their own category. NO `vendorId`, deliberately: loading a saved build
        // pins only picks that carry one (`planPicksToApply`), so this row can
        // never write a second build pick for the same booking.
        if (c.coveredBy) {
          return {
            groupId: c.groupId as string,
            label: c.label,
            vendorName: c.coveredBy.vendorName,
            costPhp: 0,
            locked: c.coveredBy.locked,
            inclusions: [`Included with their ${c.coveredBy.fromGroupLabel} package`],
          };
        }
        const lockedPick = c.picks.find((p) => isBookedStatus(p.raw_status));
        const pick = lockedPick ?? c.picks[0]!;
        return {
          groupId: c.groupId as string,
          label: c.label,
          vendorName: pick.vendor_name ?? '(unnamed)',
          costPhp: pick.rolled_cost_php ?? null,
          locked: !!lockedPick,
          vendorId: pick.vendor_id,
          // Vendor-authored linked services + host-authored DIY inclusions —
          // Compare's expandable cell shows both (DIY parity 2026-06-11).
          inclusions: [
            ...(pick.linked_services?.map((l) => l.label) ?? []),
            ...(pick.host_inclusions ?? []),
          ],
        };
      });
    // ── THE BUILD BODY'S LINES (Suppliers PR3, owner 2026-10-07) ─────────────
    // NO NEW READ. One line per category row Find shows (the same
    // `resolveBenchRing`), holding the booked supplier, the build pick, and the
    // dropdown: the couple's own shortlist for it — priced, and free on their
    // date. Prices are the plan model's (the figures the segment's own total
    // sums); "cannot be booked" is the card's own verdict
    // (`lockBlockedByVendorId`) plus a calendar that shows the day taken.
    const onePage = isExploreReplanEnabled();
    // 🛒 The set's price rule (drawing S7 / S12): a ★ not booked yet counts at their quote if one is in, else their
    // card's "from" — the same two figures My list's line and Compare show (`quoteOf`, `starting_price_php`) — and is
    // marked "estimate". `setFromIds`: the ones counted at "from" (Compare sets says "from ₱…").
    const setPhpOf: Record<string, number> = {};
    const setFromIds = new Set<string>();
    for (const v of vendors) {
      const quote = quoteOf(standingsByVendorId[v.vendor_id]);
      const from = enrichmentByVendorId.get(v.vendor_id)?.starting_price_php ?? null;
      if (quote != null) setPhpOf[v.vendor_id] = quote;
      else if (from != null) {
        setPhpOf[v.vendor_id] = from;
        setFromIds.add(v.vendor_id);
      }
    }
    const buildBudgetPhp =
      ev?.estimated_budget_centavos != null ? Math.round(ev.estimated_budget_centavos / 100) : null;
    // The set strip and Compare sets say "Couldn't read" when the event row failed — never "no budget set".
    // A seat without Budget & payments reads the target as empty: the strip then leaves the budget out.
    const budgetHidden = isDelegateWithoutArea(viewer, 'budget');
    const setBudgetPhp: SetBudget = eventCtx.error ? 'unread' : budgetHidden ? 'hidden' : buildBudgetPhp;
    // 📋 ONE RING FOR BUILD'S LINES AND BUILD N/M (walkthrough 29 Nov, item 4). The lines called `resolveBenchRing`
    // WITHOUT `listedOnly` while Build N/M (below) called it WITH it, so the lines grew the starter and planned
    // categories the couple never added, folded as "Nobody yet · N", beside a Home that said every category was
    // booked. Both now read this one ring — only the categories the couple added (owner 2026-11-12), as Find lists.
    const buildInBuild = new Set([...buildPicksByGroup.values()].flat());
    const buildRingTiles = shortlistFolders.flatMap((f) =>
      f.tiles.map((t) => ({
        tile: t.tile,
        planned: t.planned,
        vendorCount: t.vendors.length,
        lockedCount: t.vendors.filter((v) => isBookedView(v)).length,
        buildCount: t.vendors.filter((v) => buildInBuild.has(v.vendorId)).length,
      })),
    );
    const buildRing = resolveBenchRing({
      tiles: buildRingTiles,
      excludedTiles,
      pinnedTile: sp.open ?? null,
      starterTiles: [...starterTilesFor(ev?.event_type ?? null, profileSetup(profile).coreCategories)],
      listedOnly: true,
    });
    const buildLines = (() => {
      if (!onePage) return [];
      const inBuild = buildInBuild;
      const tiles = shortlistFolders.flatMap((f) => f.tiles);
      const ring = buildRing;
      const priceByVendorId = new Map<string, number | null>();
      // What each price comes with — the two lists the old "Current" column
      // saved into a build (the supplier's linked services, the couple's own).
      const inclusionsByVendorId = new Map<string, string[]>();
      for (const c of model.folders.flatMap((f) => f.children)) {
        for (const p of c.picks) {
          // Booked: what was agreed (the plan model's own). A ★ not booked yet: the set's price rule above.
          const agreed = p.raw_status != null && (LOCKED_VENDOR_STATUSES as readonly string[]).includes(p.raw_status);
          priceByVendorId.set(p.vendor_id, agreed ? p.rolled_cost_php : (setPhpOf[p.vendor_id] ?? p.rolled_cost_php));
          inclusionsByVendorId.set(p.vendor_id, [
            ...(p.linked_services?.map((l) => l.label) ?? []),
            ...(p.host_inclusions ?? []),
          ]);
        }
      }
      const blocked = new Map<string, string>();
      for (const [vendorId, why] of lockBlockedByVendorId) blocked.set(vendorId, BLOCKED_LOCK_ROW[why]);
      for (const [vendorId, fit] of dateFitByVendorId) {
        if (fit === 'booked' && !blocked.has(vendorId)) blocked.set(vendorId, BLOCKED_LOCK_ROW.not_available);
      }
      return buildLinesOf({
        tiles: tiles
          .filter((t) => ring.inPlan.has(t.tile))
          .map((t) => ({
            tile: t.tile,
            label: t.label,
            vendors: t.vendors.map((v) => ({
              vendorId: v.vendorId,
              name: v.name,
              status: v.status,
              planGroupId: v.planGroupId,
              lockState: v.lockRequestState,
              // "Also covers": the line names them "· with <their row>" and
              // carries no money of its own (`lib/covered-row-name.ts`).
              includedWith: v.includedWith,
            })),
          })),
        priceOf: (vendorId) => priceByVendorId.get(vendorId) ?? null,
        inclusionsOf: (vendorId) => inclusionsByVendorId.get(vendorId) ?? [],
        inBuild,
        blocked,
      });
    })();
    // 🔑 On the one-screen page a build is the BOOKED suppliers plus the PICKS
    // (`buildSnapshotOf`) — what Save posts and what "This build" compares.
    // Flag off, the old "Current" column is unchanged.
    const currentPlan: PlanBuildSnapshot = onePage
      ? buildSnapshotOf(buildLines, buildBudgetPhp)
      : {
          budgetPhp: buildBudgetPhp,
          totalPhp: planPicks.reduce((s, p) => s + (p.costPhp ?? 0), 0),
          picks: planPicks,
        };
    // (The "available dates for the locked team" panel was retired 2026-06-20
    // with "Build absorbs Lock" — PR2: the standalone Lock tab is gone and its
    // vendor-availability-intersection extra went with it; the per-build date
    // intersection left with the Build tab, 3 Dec 2026.)
    // Build tab (PR E) — anchors (PR D) + per-category Flag/Compute. The
    // Lean/Fits/Stretch planner is retired here (owner: "replace the estimator
    // fully"). Open categories (budgeted, no vendor) can be flagged → Compute
    // auto-fills them; finalized ones are the locked count.
    const buildChildren = model.folders.flatMap((f) => f.children);

    // ── The quote-fill row's input (`Explore_Integration_BUILD_SPEC_2026-07-29.md`
    // §4). The Lock/Auto/Hidden grid and its state table are both gone (the
    // table was dropped 2026-09-18, S37); "Not needed" / "✓ Covered" below is
    // the couple's only way to take a category out.

    // Categories the couple REMOVED ("Not needed") or FINISHED ("✓ Covered").
    // Rows key on EITHER grain — plan_group_id for complete, tile for excluded —
    // so read both and bridge tile → group through the same `catalogTile` map
    // the bench uses. Flag OFF → no query at all. Fail-soft to "nothing decided",
    // which can only ever OFFER more, never silently drop a category.
    // ⚖ ONE CLAUSE OF HONESTY ON THAT: it is literally true, and for the `excluded`
    // rows the fail-open RE-SURFACES A CATEGORY THE COUPLE EXPLICITLY SAID NO TO.
    // That is harmless next to silently dropping one, and it is still not nothing —
    // "fail-open is safe" is doing a little work here and should not be quoted as a
    // general licence.
    const decidedGroupIds: Set<string> = await (async () => {
      const out = new Set<string>();
      if (!isExploreReplanEnabled() || !decidedGroupsRead) return out;
      try {
        const { data, error: decidedError } = await decidedGroupsRead;
        if (decidedError) {
          logQueryError(
            'CoupleVendorsPage.decidedGroups',
            decidedError,
            { event_id: eventId },
            'graceful_degrade',
          );
        }
        const groupByTile = new Map<string, string>();
        for (const g of PLAN_GROUPS) {
          if (g.catalogTile) groupByTile.set(g.catalogTile, g.id);
        }
        for (const r of (data ?? []) as Array<{ plan_group_id: string | null; tile: string | null }>) {
          if (r.plan_group_id) out.add(r.plan_group_id);
          if (r.tile) {
            const viaTile = groupByTile.get(r.tile);
            if (viaTile) out.add(viaTile);
          }
        }
      } catch {
        /* fail-soft */
      }
      return out;
    })();

    // FILLABLE = ≥1 quoted inquiry (total_cost_php != null) · no locked vendor ·
    // no existing build pick · not decided above.
    // `proposeBuildFromQuotes` re-derives the SAME four conditions server-side
    // before it writes — this list only decides what the row SAYS.
    /** What My list calls each supplier's service, and who has a shop here (only a shop sends a quote). */
    const listNameOf = new Map(vendorRows.map((v) => {
      const tile = homeTileForRow(v);
      return [v.vendor_id, tile ? taxonomy.tileLabel[tile] : undefined] as const;
    }));
    const listShopOf = new Set(vendorRows.filter((v) => v.marketplace_vendor_id != null).map((v) => v.vendor_id));
    const quoteFillable: FillableCategory[] = !isExploreReplanEnabled()
      ? []
      : buildChildren
          .map((c) => ({
            child: c,
            options: c.picks
              // A shop that declined has no quote to fill the build with (the action asks the same).
              .filter((p) => p.total_cost_php != null && (isBookedStatus(p.raw_status) || enrichmentByVendorId.get(p.vendor_id)?.inquiry_status !== 'declined'))
              .map((p) => ({
                vendorId: p.vendor_id,
                name: p.marketplace_business_name ?? p.vendor_name ?? 'Supplier',
                pricePhp: p.rolled_cost_php ?? p.total_cost_php ?? null,
                service: listNameOf.get(p.vendor_id) ?? c.label,
                typed: !listShopOf.has(p.vendor_id),
              })),
          }))
          .filter(
            ({ child, options }) =>
              options.length > 0 &&
              !child.picks.some(
                (p) => isBookedStatus(p.raw_status),
              ) &&
              child.buildPickVendorIds.length === 0 &&
              !decidedGroupIds.has(child.groupId as string),
          )
          .map(({ child, options }) => ({
            groupId: child.groupId as string,
            label: child.label,
            options,
          }));

    // "Build absorbs Lock" 2026-06-20 (PR2 · Vendor_Transaction_Lifecycle_2026-06-20.md):
    // the standalone Lock tab is gone. The 3-state assembler AND the lock surface
    // (`BuildLocked` — "Ready to lock" finalize CTAs + the read-only "Locked in"
    // list) now stack in the SAME Build tab, so the couple assembles and locks in
    // one place. `BuildLocked` self-handles its empty state.
    // ── S4 watch guard (2026-07-10) — Setnayan AI watches the picked TEAM for
    // feasibility conflicts (budget · shared date · reach) + demand contention,
    // reusing data already resolved for the fit-badges. Warn-only; AI-active only.
    const pickedVendorIds = [...new Set([...buildPicksByGroup.values()].flat())];
    const showGuard = aiActive && pickedVendorIds.length > 0;
    let buildGuard = { ok: true, issues: [] } as ReturnType<typeof computeBuildGuard>;
    let guardDemand: { name: string; count: number }[] = [];
    if (showGuard) {
      const infoById = new Map<string, { name: string; price: number | null }>();
      for (const r of vendorRows) {
        infoById.set(r.vendor_id, {
          name: r.vendor_name,
          price:
            typeof r.total_cost_php === 'number'
              ? r.total_cost_php
              : r.total_cost_php != null
                ? Number(r.total_cost_php)
                : null,
        });
      }
      const guardPicks: GuardPick[] = pickedVendorIds
        .filter((vid) => infoById.has(vid))
        .map((vid) => {
          const info = infoById.get(vid)!;
          const df = dateFitByVendorId.get(vid);
          return {
            vendorId: vid,
            label: info.name,
            pricePhp: info.price,
            withinReach: enrichmentByVendorId.get(vid)?.within_radius ?? null,
            // Committed-date availability → a single synthetic candidate key.
            freeCandidateDayKeys: df === 'free' ? ['d'] : df === 'booked' ? [] : null,
          };
        });
      buildGuard = computeBuildGuard({
        picks: guardPicks,
        candidateDayKeys: ['d'],
        totalBudgetPhp:
          ev?.estimated_budget_centavos != null
            ? Math.round(ev.estimated_budget_centavos / 100)
            : null,
      });
      guardDemand = pickedVendorIds
        .map((vid) => ({ name: infoById.get(vid)?.name ?? '', count: eyeingByVendorId.get(vid) ?? 0 }))
        .filter((d) => d.count > 0 && d.name);
    }

    // ── THE SHELL'S FACTS (Suppliers PR1, owner 2026-10-07) ──────────────────
    // NO NEW READ: the plan model, the team rows and the event row above are
    // everything the top of the one screen says.
    //   · Build N/M and the build's money — `buildTally` over the SAME children
    //     `BuildLocked` draws, summed by the same `teamMoney`.
    //   · the date · place line — the event's date at its own precision; the
    //     BOOKED venue (reception first, else the ceremony — the rule the Event
    //     Hub answers "where is this event?" with, `pickVenueBookingRows`) and
    //     the event's area. A venue the couple is still considering is not
    //     where the event is, so it is never named here.
    // ⛔ A REFUSED EVENT READ IS NOT "NO DATE YET". With no row the line says it
    // could not load — never "Pick your date" to a couple who has one.
    // "Build N/M" is counted over THE RING — the category rows Find shows —
    // through the same `resolveBenchRing` the bench calls, so the segment can
    // never count a category the list does not show (owner 2026-10-08). The
    // money stays `buildTally`'s (one sum, the Build body's own). Flag off, the
    // old shape keeps the plan model's own count.
    // …and the SAME inputs, handed to the shell so it can count again at a press (`liveBuildTally`): "Add to build"
    // answers in place, and Build N/M and the cart peek must move with it (batch-3 walk, 2026-10-13).
    const liveTallyBase: LiveTallyBase = {
      children: buildChildren.map((c) => ({
        groupId: c.groupId,
        picks: c.picks.map((p) => ({ vendor_id: p.vendor_id, raw_status: p.raw_status ?? null, rolled_cost_php: p.rolled_cost_php })),
        buildPickVendorIds: [...c.buildPickVendorIds],
        coveredBy: c.coveredBy != null ? true : null,
      })),
      lockedCentavos: model.chosenCentavos,
      ring: null,
      drawnIn: [...new Set([...buildPicksByGroup.values()].flat())],
      // 🛒 Asked and not answered — they left the cart for Book (the team rows' own 'asked' group, flag-aware).
      askedVendorIds: teamRowList.filter((r) => r.group === 'asked').map((r) => r.vendorId),
      candidatePhpOf: setPhpOf,
    };
    const shellTally = (() => {
      const money = buildTally(buildChildren, model.chosenCentavos, setPhpOf);
      if (!isExploreReplanEnabled()) return money;
      // 📋 Build N/M counts the SAME rows Find lists and Build's lines draw — the one ring above (item 4).
      const ringTiles = buildRingTiles;
      const ring = buildRing;
      liveTallyBase.ring = {
        tiles: shortlistFolders.flatMap((f) =>
          f.tiles.map((t) => ({ tile: t.tile, lockedCount: t.vendors.filter((v) => isBookedView(v)).length, vendorIds: t.vendors.map((v) => v.vendorId) })),
        ),
        inPlan: [...ring.inPlan],
      };
      return { ...money, ...ringBuildCount(ringTiles, ring.inPlan) };
    })();
    const shellFacts = (() => {
      if (eventCtx.error || !ev) return null;
      const venueRows: VenueBookingRow[] = vendors.map((v) => ({
        category: v.category,
        status: v.status,
        vendor_name: v.vendor_name,
        updated_at: null,
      }));
      const won = pickVenueBookingRows(venueRows);
      const at = won.reception ?? won.ceremony;
      const booked = at ? vendors[venueRows.indexOf(at)] : undefined;
      // The name the Booked body's own row says (a marketplace supplier's
      // revealed name), never a second spelling of it.
      const venueName = booked
        ? (teamRowList.find((r) => r.vendorId === booked.vendor_id)?.name ?? booked.vendor_name)
        : null;
      return {
        date: suppliersDateFact(planDate, planPrecision, {
          endDate: ev.event_end_date ?? null,
          options: {
            mode: ev.date_mode,
            candidates: ev.date_candidates,
            windowStart: ev.date_window_start,
            windowEnd: ev.date_window_end,
            days: ev.event_days ?? 1,
            months: ev.date_months,
          },
        }),
        // The area by its own name; an unlisted spelling is shown as typed
        // (what the Build body's Location tile already prints).
        place: suppliersPlaceFact(venueName, regionLabel(ev.region) ?? ev.region),
      };
    })();

    // ── THE SET, AS ONE VALUE (`lib/suppliers-build.ts`) ─────────────────────
    // The ★ (`event_build_picks`) and the saved sets (`budget_builds`) that Sets ▾ (S11) and Compare sets (S12)
    // draw. Choosing a set asks nothing and books nothing (drawing `suppliers_simplest_2026-12-02`).
    const buildDayLabel = planPrecision === 'day' && planDate ? formatDayKeyLabel(planDate.slice(0, 10)) : null;
    const buildView = onePage
      ? buildViewOf({
          lines: buildLines,
          money: buildMoneyOf(buildChildren, model.chosenCentavos, buildBudgetPhp),
          dateFit: dateFitByVendorId.size > 0 ? dateFitByVendorId : null,
          dateLabel: buildDayLabel,
          saved: sortSavedBuilds(savedBuilds).map((b, i) => ({
            id: b.build_id,
            name: displayBuildTitle(b, i),
            title: normalizeBuildTitle(b.title),
            budgetPhp: b.snapshot?.budgetPhp ?? b.budget_php ?? null,
            picks: b.snapshot?.picks ?? [],
          })),
          buildsMeasured: savedBuildsMeasured,
          // The old Compare table's "Free:" row left with the Build tab — Compare sets does not draw it, so its
          // calendar reads are not made.
          freeByBuildId: {},
        })
      : null;

    // PR5 — Help me choose offers only the days EVERY PRICED pick can take (owner 2026-10-10 answer 8): the build's
    // priced picks, booked ones included (the server adds every booked supplier itself).
    const pricedPickIds = (buildView?.lines ?? [])
      .map((l) => l.booked ?? l.pick)
      .filter((x): x is NonNullable<typeof x> => x != null && x.pricePhp != null)
      .map((x) => x.vendorId);

    // 🛒 MY LIST (drawing S7): the bench's own folders and standings, one line per supplier (`lib/my-list.ts`).
    const toPay = await toPayRead;
    const hostCredits = await hostCreditsRead;
    const initialTab = suppliersOpeningTab({
      named: namedTab,
      asksFind: Boolean(findTile) || findQuery !== '' || typeof sp.c === 'string' || typeof sp.open === 'string',
      addsOpen: hostCredits?.canAdd === true,
    });
    const listView = buildMyList({
      eventId,
      folders: shortlistFolders,
      standings: standingsByVendorId,
      // A row's Pay is the Booked row's Pay — one derivation (`teamRows`). Only a host pays: a coordinator's My list
      // carries no pay link at all.
      payHrefByVendorId: viewer.isCouple
        ? Object.fromEntries(
            teamRowList.flatMap((r) => (r.action?.kind === 'pay' ? [[r.vendorId, r.action.href] as const] : [])),
          )
        : {},
      noPriceVendorIds: new Set(teamRowList.filter((r) => r.noPrice).map((r) => r.vendorId)),
      partOfByVendorId: Object.fromEntries([...(packageParts ?? [])].map(([id, part]) => [id, partOfPackageLabel(part)])),
      // …and every booking with money still owed, from the one money reader (only a host pays).
      owedVendorIds: viewer.isCouple ? owedVendorIdsOf(toPay.money) : undefined,
      ownPaidOwedPhp: viewer.isCouple
        ? new Map(vendors.filter((v) => v.own_paid).map((v) => [v.vendor_id, owedPhpOf(toPay.money, v.vendor_id)] as const))
        : undefined,
      // 🗓 After the day a booking still unpaid says what is owed, for those who see the money (the hosts here).
      owedAfterTheDayPhp:
        viewer.isCouple && ev && theDayClosed(eventClockOf(ev))
          ? new Map(vendors.map((v) => [v.vendor_id, owedPhpOf(toPay.money, v.vendor_id)] as const))
          : undefined,
      // 🚪 Suppliers with no shop here whom the hosts left: what was paid, as far as this person's own read goes.
      leftPaidPhp: new Map(vendors.filter((v) => v.hosts_left).map((v) => [v.vendor_id, paidPhpOf(toPay.money, v.vendor_id)] as const)),
      // 🤝 Registered after the event: "Worked your event", and the review is what is next.
      registeredAfter: Object.fromEntries(
        teamRowList.flatMap((r) => (r.registeredAfter ? [[r.vendorId, viewer.isCouple && r.action?.kind === 'review' ? r.action.href : null] as const] : [])),
      ),
      starredVendorIds: new Set([...buildPicksByGroup.values()].flat()),
      // Owner 13 Nov 2026 — a supplier taken on the committed day reads "Taken on Dec 12" (the prototype's words).
      takenOnLabel: planPrecision === 'day' ? takenOnWords(planDate) : null,
      // A self-added supplier's claim link: sent · opened · declined · ran out · joined (owner 2026-10-10).
      inviteStatusByVendorId: inviteStatusRead ? await inviteStatusRead : undefined,
      waitingRecordIds: waitingRecordsRead ? await waitingRecordsRead : undefined,
      ownCardVendorIds: new Set(Object.keys(photoMaps.serviceCardByVendorId ?? {})),
      askedPackages: await askedPackagesRead,
    });
    // ⫿ S8 · Compare in a category — what each supplier on My list is compared on, every figure read above.
    const compareReads = await compareFactsRead;
    const compareFacts: Record<string, CompareFacts> = {};
    for (const v of vendors) {
      const pid = v.marketplace_vendor_id;
      const en = enrichmentByVendorId.get(v.vendor_id);
      const quote = pid && compareReads.quotes !== 'unread' ? compareReads.quotes.get(pid) : undefined;
      compareFacts[v.vendor_id] = {
        validUntil: !pid ? null : compareReads.quotes === 'unread' ? 'unread' : (quote?.validUntil ?? null),
        included:
          pid && compareReads.quotes === 'unread'
            ? 'unread'
            : quote?.title
              ? [quote.title]
              : (en?.linked_services ?? []).map((x) => x.label),
        fromPhp: en?.starting_price_php ?? null,
        rating: en?.rating ?? null,
        reviewCount: en?.review_count ?? null,
        replies: !pid ? null : compareReads.replies === 'unread' ? 'unread' : (compareReads.replies.get(pid) ?? null),
        dateFit: dateFitByVendorId.get(v.vendor_id) ?? null,
      };
    }

    return (
      /* 💾 Suppliers is kept on the phone and shown at once on the next open,
         then refreshed (owner 2026-10-02, DECISION_LOG "LAST-SEEN DATA SHOWS
         INSTANTLY, THEN REFRESHES"). Only this branch — the team read above
         was MEASURED to get here. The Budget part (`?part=budget`, returned
         earlier) is never kept, the takeover's Budget and Plans sections carry
         `data-money`, and every peso figure is masked (lib/last-seen). */
      <ViewerBooksProvider books={viewer.isCouple}>
      {/* 🧭 The coordinator helps the hosts choose; the hosts book and pay (owner 2026-11-21). */}
      {viewer.isCouple ? null : (
        <div className="sn-col sn-col-wide mb-4">
          <HelpTheHostsChoose eventId={eventId} />
        </div>
      )}
      <LastSeenCapture page="suppliers">
        <ServicesTakeover
          eventId={eventId}
          settingsSlot={<SuppliersSettingsRows eventId={eventId} view={await suppliersSettingsRead} />}
          // `?settings=1` — a moved row's old address (`MOVED_SETTINGS`) lands with the sheet open.
          settingsOpenAtFirst={sp.settings === '1'}
          // `?tab=` picks the FIRST body (the lock door, a checklist deep link,
          // the finished-event summary); anything else opens on Find, or on My list for the 30 days after the event.
          initialTab={initialTab}
          // The date · place line — the only place on this page they appear.
          factsSlot={
            <DatePlaceLine
              eventId={eventId}
              facts={shellFacts}
              // The word opens the sheet, and the sheet is the hosts'. A coordinator reads each answer on the booked rows.
              changeAsked={viewer.isCouple && openDateChange.ok && openDateChange.view != null}
              priced={pricedPickIds}
            />
          }
          // Builds' own count and money (⚙ "Plan and compare builds") — and the set strip's.
          tally={shellTally}
          liveTally={liveTallyBase}
          // 🛍 Find · 🛒 My list (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02` S1 · S7).
          findSlot={
            <FindGrid
              eventId={eventId}
              read={await findGridRead}
              scope={findScope}
              categories={await findCategoriesRead}
              tile={findTile}
              query={findQuery}
              guests={Number.isInteger(ev?.estimated_pax) && (ev?.estimated_pax ?? 0) > 0 ? (ev?.estimated_pax ?? null) : null}
              inspiration={
                findTile ? <FindInspirationStrip board={findInspiration} tile={findTile} href={findBoardHref(eventId)} max={4} /> : null
              }
              addOwn={{
                categories: addOwnCategoriesFromRows(shortlistFolders.flatMap((f) => f.tiles.map((t) => ({ t, group: f.label })))),
                quotedShops: shortlistFolders.flatMap((f) =>
                  f.tiles.flatMap((t) =>
                    t.vendors
                      .filter((v) => v.marketplaceVendorId && standingsByVendorId[v.vendorId]?.needsYou === true)
                      .map((v) => ({
                        category: t.category,
                        name: v.name,
                        threadHref: v.threadId ? routes.dashboard.messages.detail(eventId, v.threadId) : null,
                      })),
                  ),
                ),
              }}
            />
          }
          listSlot={
            <MyList
              eventId={eventId}
              view={listView}
              nobodyListed={(await findGridRead)?.noneListed === true && findTile === null}
              compareAtFirst={sp.compare ?? null}
              strip={{
                filled: shellTally.filled,
                total: shellTally.total,
                booked: teamCountsLine(teamRowList).booked,
                noDayYet: Boolean(ev) && !knownEventDay(ev?.event_date, ev?.event_date_precision),
                knownPhp: shellTally.knownPhp,
                unpriced: shellTally.unpriced,
                budgetPhp: setBudgetPhp,
                estimate: listView.groups.some((g) => g.rows.some((r) => r.starred && r.state !== 'to_pay')),
              }}
              bookedSlot={teamSlotWith(null)}
              // What waits on the couple stays above the list (a supplier's lock proposal is theirs to answer), and the
              // AI shortlist offer stays under it (walkthrough 5 § 2d) — neither is in the drawing, neither is dropped.
              topSlot={
                <>
                  {/* Sai's watch line, which sat over the Build tab, now sits over the set it watches. */}
                  {showGuard ? <MerkadoGuardBanner guard={buildGuard} demand={guardDemand} /> : null}
                  <WaitingForQuotes items={waitingForQuotes} />
                  <PendingLockProposals eventId={eventId} proposals={pendingLockProposals} />
                  {/* 🤝 After the event, for 30 days: name who worked it. A credit, not a booking. */}
                  {hostCredits ? <WorkedOurEvent eventId={eventId} face={hostCredits} /> : null}
                </>
              }
              // The Build tab's extras, kept reachable under the list (drawing: "Quote fill → the set strip"):
              // fill your set from your quotes (nothing when there are none) · clear the ★ · reuse a past booking.
              endSlot={
                <>
                  <QuoteFillRow eventId={eventId} fillable={quoteFillable} budgetPhp={buildBudgetPhp} budgetHidden={budgetHidden} />
                  {buildLines.some((l) => l.pick && !l.booked) ? (
                    <div className="flex justify-end">
                      <TeamClearCandidates eventId={eventId} />
                    </div>
                  ) : null}
                  {/* Dark behind NEXT_PUBLIC_REUSABLE_BOOKINGS_ENABLED; null when off. */}
                  <ReuseBookingsPanel />
                  {aiOfferBanner}
                </>
              }
              compareFacts={compareFacts}
              compareDateLabel={planPrecision === 'day' && planDate ? formatDayKeyLabel(planDate.slice(0, 10)) : null}
              // Sets ▾ (S11 · S12): the saved sets, read where the build view is built; no view, no button.
              setsSlot={
                buildView ? (
                  <SetsControl
                    eventId={eventId}
                    view={buildView}
                    budgetPhp={setBudgetPhp}
                    fromVendorIds={[...setFromIds]}
                    dateLine={shellFacts && !shellFacts.date.open ? [shellFacts.date.text, shellFacts.place.open ? null : shellFacts.place.text].filter(Boolean).join(' · ') : null}
                  />
                ) : null
              }
              // Pairs, not a Map — a Set/Map crosses to the client as an array and is rebuilt there.
              unread={{ pairs: [...benchUnread.countByThread], measured: benchUnread.measured }}
            />
          }
          listCount={listView.count}
          waitsLine={listWaitsWords(listView, toPay.now)}
        />
      </LastSeenCapture>
      {/* 💡 C · "Your inspiration board", whole — the shipped board in the house sheet, over Find (reorg R5). */}
      {sp.board === '1' ? (
        <InspirationBoardSheet>
          <Suspense fallback={<p className="py-6 text-sm text-ink/70">Opening your board…</p>}>
            <InspirationBoardBody eventId={eventId} />
          </Suspense>
        </InspirationBoardSheet>
      ) : null}
      {/* 🔦 First visit only — the page's own spotlight, after the host journey (owner 2026-10-25). */}
      <Spotlight tourKey={HOST_PAGE_TOURS.suppliers} after={HOST_PAGE_TOURS_AFTER} replay="page" />
      </ViewerBooksProvider>
    );
  }

  // ⛔ Not kept as last-seen data: the kill-switch path is the plan-budget
  // accordion, a budget surface (money is never cached — lib/last-seen).
  return services;
}

/**
 * Real count of marketplace-published vendors (verified + coming_soon) across
 * the couple's ACTIVE categories — powers the recap "Searched" stat + the
 * hoursSaved basis (2026-06-02 · owner "no mockups" · spec §6 resolved via the
 * Time & Money Saved model). Re-buckets the picks to find which folders are
 * active, unions their canonical services, counts distinct published vendors
 * overlapping that set. Admin client (the marketplace is anonymous-read). 0 on
 * any failure / no active categories → the recap shows 0, never a fabricated
 * figure.
 *
 * NOTE: counts the browseable pool (verified + coming_soon) — what a couple
 * actually sees in the marketplace today — NOT verified-only (which is ~0
 * pre-launch). The owner picked "verified-vendor market pool"; using the full
 * published pool keeps the number real AND meaningful. Flip the visibility
 * filter to verified-only once the verified roster is populated.
 */
async function fetchActiveCategoryMarketPool(
  vendorRows: ReadonlyArray<EventVendorRowInput>,
  ceremonyType: string | null,
  venueSetting: string | null,
): Promise<number> {
  try {
    const bucketed = bucketVendorsByGroup(vendorRows, ceremonyType, venueSetting);
    const activeFolders = new Set<WeddingFolder>();
    for (const g of PLAN_GROUPS) {
      if ((bucketed.get(g.id)?.length ?? 0) > 0) {
        activeFolders.add(g.catalogFolder);
      }
    }
    const canonical = new Set<string>();
    const buckets = await getCanonicalBuckets();
    for (const f of activeFolders) {
      for (const c of servicesInFolder(buckets, f)) canonical.add(c);
    }
    if (canonical.size === 0) return 0;
    const admin = createAdminClient();
    const { count, error } = await admin
      .from('vendor_market_stats')
      .select('vendor_profile_id', { count: 'exact', head: true })
      // 🔎 The available-pool count must match the marketplace: the ONE findable
      // rule (lib/findable-shop.ts, DECISION_LOG 2026-11-07).
      .match(FINDABLE_SHOP_GATE)
      .not('business_name', 'is', null)
      .neq('business_name', '')
      .overlaps('services', [...canonical]);
    if (error) {
      logQueryError('dashboard/[eventId]/vendors/page.tsx: fetchActiveCategoryMarketPool vendor_market_stats', error);
    }
    if (error || count == null) return 0;
    return count;
  } catch (e) {
    console.error('[vendors] market-pool count failed:', e);
    return 0;
  }
}

/**
 * Resolve each pick's hero photo (CLAUDE.md 2026-05-31 "finish the data
 * wiring" · #8). Two sources, in card-ladder priority:
 *   1. vendor_services.primary_photo_r2_key — the vendor's own service photo
 *      (marketplace picks, linked by event_vendors.service_id).
 *   2. event_manual_vendors.photo_r2_key — a photo the host uploaded for an
 *      off-platform contact (linked by event_vendors.manual_vendor_id).
 * Returns vendor_id → public URL maps for the page to thread into the row
 * shape. Everything degrades to empty (card keeps logo → initials) — never
 * throws, never fabricates a photo.
 *
 * WHY a separate event_vendors read instead of extending fetchEventVendors:
 * the shared helper has many callers, and manual_vendor_id may be absent on a
 * pre-migration DB (event-home does the same defensive select). Keeping the
 * id-map local contains the blast radius to this page + the fallback.
 *
 * Client split mirrors event-home: vendor_services via the admin client (RLS
 * doesn't expose arbitrary service photo keys to couples), event_manual_vendors
 * via the RLS client (the couple owns its own event's manual rows).
 */
async function fetchVendorPhotoMaps(
  supabase: SupabaseClient,
  eventId: string,
  /** The render's clock when the bench draws service cards; null = do not read
   *  them (the pre-replan bench has nowhere to put one). */
  cardsAt: Date | null = null,
): Promise<{
  servicePhotoByVendor: Map<string, string>;
  manualPhotoByVendor: Map<string, string>;
  /** vendor_id → linked-services-on-card labels for its picked service. */
  linkedByVendorId: Map<string, { label: string; groupId: string | null }[]>;
  /** vendor_id → the picked service's "starts at" price (starting_price_php),
   *  the budget-fit fallback basis when a vendor hasn't quoted yet. */
  startingPriceByVendor: Map<string, number>;
  /** vendor_id → the supplier's own service card for that pick. `null` = the
   *  read failed (or was not asked for) — never the same as "no cards". */
  serviceCardByVendorId: Record<string, BenchServiceCard> | null;
}> {
  const servicePhotoByVendor = new Map<string, string>();
  const manualPhotoByVendor = new Map<string, string>();
  const linkedByVendorId = new Map<string, { label: string; groupId: string | null }[]>();
  const startingPriceByVendor = new Map<string, number>();

  // 1. vendor_id → service_id / manual_vendor_id. Falls back to a service_id-
  //    only select when manual_vendor_id isn't migrated yet.
  type IdRow = {
    vendor_id: string;
    service_id: string | null;
    manual_vendor_id?: string | null;
  };
  let idRows: IdRow[] = [];
  const full = await supabase
    .from('event_vendors')
    .select('vendor_id, service_id, manual_vendor_id')
    .eq('event_id', eventId);
  if (!full.error) {
    idRows = (full.data ?? []) as IdRow[];
  } else if (/manual_vendor_id/i.test(full.error.message)) {
    const reduced = await supabase
      .from('event_vendors')
      .select('vendor_id, service_id')
      .eq('event_id', eventId);
    idRows = (reduced.data ?? []) as IdRow[];
  } else {
    // Any other error → no photos; the plan still renders.
    return { servicePhotoByVendor, manualPhotoByVendor, linkedByVendorId, startingPriceByVendor, serviceCardByVendorId: null };
  }

  const serviceIdByVendor = new Map<string, string>();
  const manualIdByVendor = new Map<string, string>();
  for (const r of idRows) {
    if (r.service_id) serviceIdByVendor.set(r.vendor_id, r.service_id);
    if (r.manual_vendor_id) manualIdByVendor.set(r.vendor_id, r.manual_vendor_id);
  }
  const serviceIds = Array.from(new Set(serviceIdByVendor.values()));
  const manualIds = Array.from(new Set(manualIdByVendor.values()));
  if (serviceIds.length === 0 && manualIds.length === 0) {
    // The picks WERE read and none points at a card — an honest empty.
    return { servicePhotoByVendor, manualPhotoByVendor, linkedByVendorId, startingPriceByVendor, serviceCardByVendorId: cardsAt ? {} : null };
  }

  // 2. Batch-fetch the r2 keys (one round trip per table, only when needed).
  type SvcRow = {
    vendor_service_id: string;
    primary_photo_r2_key: string | null;
    starting_price_php: number | null;
  };
  type ManRow = { manual_vendor_id: string; photo_r2_key: string | null };
  type LinkRow = { vendor_service_id: string; linked_label: string | null; linked_canonical_service: string; display_order: number };
  const admin = createAdminClient();
  const [svcRes, manRes, linkRes, serviceCardByVendorId] = await Promise.all([
    serviceIds.length > 0
      ? admin
          .from('vendor_services')
          .select('vendor_service_id, primary_photo_r2_key, starting_price_php')
          .in('vendor_service_id', serviceIds)
      : Promise.resolve({ data: [] as SvcRow[] }),
    manualIds.length > 0
      ? supabase
          .from('event_manual_vendors')
          .select('manual_vendor_id, photo_r2_key')
          .in('manual_vendor_id', manualIds)
      : Promise.resolve({ data: [] as ManRow[] }),
    // Linked-services-on-card: the categories each picked service "comes with".
    serviceIds.length > 0
      ? admin
          .from('vendor_service_links')
          .select('vendor_service_id, linked_label, linked_canonical_service, display_order')
          .in('vendor_service_id', serviceIds)
          .order('display_order', { ascending: true })
      : Promise.resolve({ data: [] as LinkRow[] }),
    // The service cards themselves — `serviceIdByVendor` came from the couple's
    // own RLS-scoped read above, which is what proves they may see them.
    cardsAt ? fetchBenchServiceCards(admin, serviceIdByVendor, cardsAt) : Promise.resolve(null),
  ]);

  // service_id → ordered linked labels → resolve to vendor_id.
  const linksByServiceId = new Map<string, { label: string; groupId: string | null }[]>();
  for (const row of (linkRes.data ?? []) as LinkRow[]) {
    const label = row.linked_label ?? row.linked_canonical_service;
    const arr = linksByServiceId.get(row.vendor_service_id) ?? [];
    // groupId (2026-06-12 category-satisfaction): which plan group this link
    // covers. Null when the canonical service maps to no group — the chip
    // still renders, it just can't mark a category covered.
    arr.push({ label, groupId: canonicalServiceToPlanGroupId(row.linked_canonical_service) });
    linksByServiceId.set(row.vendor_service_id, arr);
  }
  for (const [vendorId, serviceId] of serviceIdByVendor) {
    const links = linksByServiceId.get(serviceId);
    if (links && links.length > 0) linkedByVendorId.set(vendorId, links);
  }

  // 3. r2 key → public URL, keyed first by the source id, then resolved to
  //    vendor_id (what the row map consumes). NULL keys skip (no photo yet).
  const svcUrlByServiceId = new Map<string, string>();
  // service_id → "starts at" price (budget-fit fallback basis). Resolved to
  // vendor_id in the same pass that maps service photos below.
  const startingPriceByServiceId = new Map<string, number>();
  const svcRows = (svcRes.data ?? []) as SvcRow[];
  // 🔒 FREE FILES STAY PRIVATE (spec § ★ J): a supplier Setnayan has not verified yet shows its cover here as a
  // 15-minute link (the couple is signed in), never the permanent public address (lib/free-shop-files.ts).
  const svcServes = await readShopFileServes(svcRows.map((r) => r.primary_photo_r2_key), { signedIn: true });
  for (const row of svcRows) {
    // A ref we cannot address resolves to null — leave the entry OUT so the
    // card falls back to its placeholder rather than to a broken image.
    const svcPhotoUrl = await shopFileUrl(row.primary_photo_r2_key, svcServes, publicUrlForStoredAsset);
    if (svcPhotoUrl) svcUrlByServiceId.set(row.vendor_service_id, svcPhotoUrl);
    if (typeof row.starting_price_php === 'number' && row.starting_price_php > 0) {
      startingPriceByServiceId.set(row.vendor_service_id, row.starting_price_php);
    }
  }
  const manualUrlByManualId = new Map<string, string>();
  for (const row of (manRes.data ?? []) as ManRow[]) {
    const manualPhotoUrl = publicUrlForStoredAsset(row.photo_r2_key);
    if (manualPhotoUrl) manualUrlByManualId.set(row.manual_vendor_id, manualPhotoUrl);
  }
  for (const [vendorId, serviceId] of serviceIdByVendor) {
    const url = svcUrlByServiceId.get(serviceId);
    if (url) servicePhotoByVendor.set(vendorId, url);
    const price = startingPriceByServiceId.get(serviceId);
    if (price != null) startingPriceByVendor.set(vendorId, price);
  }
  for (const [vendorId, manualId] of manualIdByVendor) {
    const url = manualUrlByManualId.get(manualId);
    if (url) manualPhotoByVendor.set(vendorId, url);
  }

  return { servicePhotoByVendor, manualPhotoByVendor, linkedByVendorId, startingPriceByVendor, serviceCardByVendorId };
}

/**
 * No-cron review-request sweep (lifted verbatim from the old flat-list page —
 * it was a module-local helper there, not a shared import). Any vendor still
 * in contracted/deposit_paid REVIEW_FALLBACK_DAYS past the event date flips to
 * delivered + a review_request notification fires. Race-guarded + idempotent.
 *
 * 🕰 30 DAYS, NOT 24 HOURS (owner, 20 Dec 2026, the second morning after the first wedding: a review waits for the
 * supplier to mark the job done — "up to 30 days"). The supplier's own "Mark service complete" is the way a review
 * opens; this sweep is only the fallback for a supplier who never marks, a month after the day. Before, it flipped
 * every booked supplier to "delivered" the day after and told the couple so, although nobody had marked anything.
 * 🔒 lib/a-review-waits-for-the-supplier.test.ts
 */
/** The fallback: a month after the day, a supplier who never marked the job done is treated as delivered. */
const REVIEW_FALLBACK_DAYS = 30;

async function sweepRipeReviewRequests(
  eventId: string,
  coupleUserId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const cutoffIso = new Date(Date.now() - REVIEW_FALLBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: ripe, error: ripeError } = await admin
      .from('event_vendors')
      .select(
        /*
          ⚠ THE FOREIGN KEY IS NAMED ON PURPOSE — lib/ghosting.ts already
          carries this exact fix, and the warning that came with it. A bare
          `events!inner` is AMBIGUOUS: PostgREST finds TWO ways to reach
          `events` from `event_vendors` — the direct
          `event_vendors_event_id_fkey` and a many-to-many through
          `event_build_picks` — and refuses the WHOLE query with PGRST201
          rather than guessing.

          🚨 MEASURED IN PRODUCTION 2026-08-21: this returned PGRST201 on
          every single load, so `ripe` was null, `?? []` made it an empty
          list, and THE REVIEW FLOW'S TRIGGER HAS NEVER FIRED. No supplier
          was ever flipped to `delivered` 24h after the event, and not one
          `review_request` notification has ever been sent. The couple-facing
          symptom is an absence: a review prompt that simply never arrives.

          The alias mirrors ghosting.ts so the FILTER below names `event.`,
          the shape already proven in this codebase.
        */
        'vendor_id, vendor_name, event:events!event_vendors_event_id_fkey!inner(event_date, event_date_precision, event_end_date)',
      )
      .eq('event_id', eventId)
      .in('status', ['contracted', 'deposit_paid'])
      .lt('event.event_date', cutoffIso);
    // ⚠ suppliers whose date has passed, for the review prompt. Refused, nobody is
    // ⚠ prompted — a silent loss of a nudge, not a false statement.
    if (ripeError) {
      logQueryError('CoupleVendorsPage.ripe', ripeError, { eventId }, 'graceful_degrade');
    }
    // 🕰 An event of several days: the month counts from its LAST day, so nothing is flipped early.
    const rows = ((ripe ?? []) as unknown as Array<{
      vendor_id: string;
      vendor_name: string | null;
      event: CompletionEvent | null;
    }>).filter((r) => lastDayIsBefore(r.event, cutoffIso));
    for (const v of rows) {
      const { data: updated, error: updErr } = await admin
        .from('event_vendors')
        .update({ status: 'delivered', updated_at: new Date().toISOString() })
        .eq('vendor_id', v.vendor_id)
        .in('status', ['contracted', 'deposit_paid'])
        .select('vendor_id');
      if (updErr) console.error('[supabase-error] app/dashboard/[eventId]/vendors/page.tsx · from:event_vendors.update', updErr);
      if (updErr || !updated || updated.length === 0) continue;
      await emitNotification({
        userId: coupleUserId,
        type: 'review_request',
        title: `How was ${v.vendor_name ?? 'your supplier'}?`,
        body: 'It has been a month since your event. Take a minute to leave a public review.',
        relatedUrl: `/dashboard/${eventId}/vendors/${v.vendor_id}/review`,
      });
    }
  } catch (e) {
    console.error('[reviews] ripe-review sweep failed:', e);
  }
}
