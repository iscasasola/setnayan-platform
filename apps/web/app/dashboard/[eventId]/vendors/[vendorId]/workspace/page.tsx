// ============================================================================
// /dashboard/[eventId]/vendors/[vendorId]/workspace — Per-SERVICE workspace
//
// Service-scoped reframe (2026-06-04). This is the page a couple lands on when
// they click a finalized SERVICE card in their plan. It leads with the booked
// service/package — name · blurb · inclusions · price · order status — and
// demotes the vendor to a "by {vendor}" attribution line.
//
// The route's [vendorId] is the event_vendors.vendor_id PK, which binds
// to AT MOST ONE locked package (event_vendor_package_id → event_vendor_packages
// → vendor_packages + vendor_package_items). So one URL == one service context;
// no route or schema change was needed to make this service-scoped.
//
// Supersedes the vendor-first layout from the 2026-05-22 owner directive.
// Section order: service hero · what's included · order & payment status +
// payments · conversation · COLOUR ACCESS (MB16) · documents · schedules ·
// marketplace info · costing (host's 3-line total) · your notes ·
// bring-vendor-onto-Setnayan.
//
// MB16's card sits after Conversation on purpose: giving somebody standing
// permission to change your colours is a RELATIONSHIP decision, not a
// paperwork one, so it belongs beside the conversation rather than filed with
// the contracts.
//
// Unit boundary: event_vendors.*_php are PESOS; the vendor_packages /
// event_vendor_packages / vendor_package_items *_centavos columns are CENTAVOS.
// Package money is rendered via formatCentavosPhp (÷100); peso columns via the
// local formatPHP. Never cross the two.
//
// RLS handles auth — event membership gates the row; notFound() when the
// event_vendors row is missing or RLS denies.
//
// Deep-link anchors PRESERVED (other surfaces link to them, e.g. the
// Vendors-tab cards): #conversation · #documents · #payments.
// ============================================================================

import { CoupleBookingEndPanel, CoupleEndAskDoor } from '@/app/_components/booking-end/for-the-couple';
import { hostsLeft } from '@/lib/booked-by-payment';
import { isBookedStatus } from '@/lib/booked-status';
import { BOOKING_END_WORDS, bookingHasEnded } from '@/lib/booking-end';
import { LEFT_WORDS } from '@/lib/left-supplier';
import { LeaveSupplierButton, StillHaveSupplierButton } from './_components/left-supplier-buttons';
import { readBookingEnd } from '@/lib/booking-end.server';
import { EVENT_DAYS_COLUMNS, knownEventDay } from '@/lib/event-date-words';
import { ChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { readChangeFloor } from '@/lib/change-floor-read';
import { AGREED_PRICE_LINE } from '@/lib/agreed-price';
import { readAgreedPriceStands } from '@/lib/agreed-price.server';
import { AskForAChange } from './_components/ask-for-a-change';
import { LIMITED_HELPER_CHECK_FAILED } from '@/lib/limited-helper-gate';
import { mayAnswerQuotes } from '@/lib/quote-answer-right';
import { contractFileHref } from '@/lib/contract-file';
import { ContractsEmptyState } from '@/app/_components/contracts/contract-card';
import { CopyButton } from '@/app/_components/copy-button';
import { bookedCounterpartyPhone, shopIsBookedOnEvent } from '@/lib/shop-booking.server';
import { bookedTelHref, bookedViberHref } from '@/lib/booked-handoff';
import { readMyMute } from '@/lib/chat-mutes';
import { getCurrentUser } from '@/lib/auth';
import { manilaToday } from '@/lib/provisional-approval';
import { bookingMoneyMoved } from '@/lib/booking-money-moved';
import { feedsCrews } from '@/lib/crew-meals';
import { Suspense, type ReactNode } from 'react';
import { isMissingRelationError, logQueryError } from '@/lib/supabase/error-detect';
import { readThreadUnreadCount } from '@/lib/couple-inbox';
import { CLIENT_REFUND_SELECT, clientRefundOf, refundDayWords, refundedTotalPhp, type ClientRefund, type ClientRefundDbRow } from '@/lib/client-refunds';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import { priceBeforeBooking, supplierHeadState } from '@/lib/supplier-page-head';
import { paidToVendorPhp } from '@/lib/paid-to-vendor';
import {
  ACCEPTED_QUOTE_SELECT,
  acceptedQuoteTerms,
  firstPaymentSentence,
  manualCostingEditorShown,
  paymentScheduleSource,
  paymentDoor,
  scheduleDueText,
  quoteScheduleFrame,
  pesoFromCentavos,
  type AcceptedQuoteRow,
  type AcceptedQuoteTerms,
} from '@/lib/accepted-quote-terms';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import { shopInitials } from '@/lib/shop-initials';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  BookmarkCheck,
  Hourglass,
  CalendarPlus,
  CheckCircle2,
  Circle,
  FileText,
  Info,
  MessageCircle,
  Package as PackageIcon,
  Sparkles,
  UserCheck,
  Upload,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from '@/lib/vendors';
import { homeTileForRow } from '@/lib/shortlist-taxonomy';
import { readFindInspiration } from '@/lib/find-inspiration.server';
import { findBoardHref, type FindInspiration } from '@/lib/find-inspiration';
import { FindInspirationRow, FindInspirationStrip } from '../../_components/find-inspiration';
import { CoupleThreadBody } from '../../../messages/[threadId]/_components/couple-thread-body';
import { PickedSupplierShell } from './_components/picked-supplier-shell';
import { coupleNextStep, workColumnDefault } from '@/lib/client-next-step';
import { NextStepRow } from '@/app/_components/picked/next-step-row';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { PickedSupplierEmpty } from './_components/picked-supplier-empty';
import { ReportSupplierPage } from './_components/report-supplier-page';
import { PickedSupplierWho } from './_components/picked-supplier-who';
import {
  pickedSupplierAnchorOf,
  pickedSupplierMenuFor,
  visiblePickedSupplierPage,
  type PickedSupplierPage,
} from './_components/picked-supplier-menu';
import { hasClaimAsk } from '@/lib/move-supplier-category.server';
import { WEDDING_TILE_LABEL } from '@/lib/taxonomy';
import { readCoverCatalog } from '@/lib/cover-catalog.server';
import {
  formatCentavosPhp,
  VENDOR_PACKAGE_ITEM_SELECT,
  VENDOR_PACKAGE_SELECT,
  type VendorPackageItemRow,
  type VendorPackageRow,
} from '@/lib/vendor-packages';
import { AppointmentsSection } from '@/app/_components/appointments-section';
import {
  appointmentCategoriesFor,
  resolveAppointmentLabel,
  type AppointmentKind,
  type AppointmentTypePreset,
  type AppointmentView,
} from '@/lib/appointments';
import { CostsForm, CostsSubmit } from './_components/costs-form';
import { manualVendorNeedsAddress } from '@/lib/manual-venue-address';
import { HostServiceDetails } from './_components/host-service-details';
import { SelfAddedContactCard } from './_components/self-added-contact-card';
import { parseRemovedItemIds, workspaceSections } from './package-sections';
import {
  readPricingSnapshot,
  snapshotChargeLines,
  type SnapshotChargeLine,
} from '@/lib/package-pricing-snapshot';
import { bookedPackage } from '@/lib/package-agreed-copy';
import { DepositReservation } from './_components/deposit-reservation';
import {
  TEMPLATE_MONEY,
  TEMPLATE_SUBLINE,
  TemplateEmpty,
  TemplateFail,
  TemplateRow,
  TemplateRows,
  TemplateSection,
} from '@/app/_components/template-rows';
import { readBookedMoney } from '@/lib/booked-money-step.server';
import { PACKAGE_PRICE_WORDS, packagePriceOf, pricedInPackageWords } from '@/lib/package-part';
import { depositProofDisplayUrl } from '@/lib/deposit-proof.server';
import { ColourAccessCard } from './_components/colour-access-card';
import { isCoordinatorTrade } from '@/lib/coordinator-trade';
import { SeatsStillStand } from './_components/seats-still-stand';
import { PromoteCoordinatorCard, type PromoteCoordinatorFlash } from './_components/promote-coordinator-card';
import {
  laneForVendorCategory,
  type ColourChangeRow,
  type ColourDomain,
} from '@/lib/colour-access';
import {
  setVendorColourAccess,
  rejectColourChange,
} from '@/app/dashboard/[eventId]/colour-access-actions';
import { asksStillOpen } from '@/lib/next-payment-ask';
import { PaymentAsksCard } from './_components/payment-asks-card';

/** One open payment ask, as PostgREST returns it (NUMERIC arrives as a string). */
type CouplePaymentAskRow = {
  ask_id: string;
  amount_php: number | string | null;
  note: string | null;
  due_date: string | null;
  created_at: string;
};
import { ChangeOrderTrail, type ChangeOrderRow } from './_components/change-order-trail';
import { HandoverInbox, type HandoverRow } from './_components/handover-inbox';
import { ShotListCard, type ShotListCardState } from './_components/shot-list-card';
import { SupplierChecklistsCard } from './_components/supplier-checklists-card';
import { readCoupleChecklists, type CoupleChecklistsRead } from '@/lib/hub-tool-entries.server';
import { SupplierQuestionsCard } from './_components/supplier-questions-card';
import { SupplierFormsCard } from './_components/supplier-forms-card';
import { CouplePhotoApprovals } from './_components/couple-photo-approvals';
import { CoupleStoryShares } from './_components/couple-story-shares';
import type { ShotRow } from '@/lib/shot-list';
import { fetchVendorBudgetSummary } from '@/lib/budget';
import { agreedTotalNow } from '@/lib/agreed-total-and-its-changes';
import { followFromRows, guestFollowLine } from '@/lib/claimed-per-guest-follow';
import { readPublishedMethodsForCouple } from '@/lib/vendor-payment-methods.server';
import { depositStepHref, type CouplePayMethodsState } from '@/lib/deposit-pay-step';
import type { CoupleFacingMethod } from '@/lib/vendor-payment-methods';
import {
  fetchPlanForCouple,
  fetchPlanProgressForCouple,
  fetchPolicyAcknowledgementForCouple,
  type PolicyAcknowledgement,
} from '@/lib/vendor-service-payment-schedules.server';
import type {
  PlanInstance,
  PlanProgress,
} from '@/lib/vendor-service-payment-schedules';
import { PaymentPlanStepper } from '@/app/_components/payment-plan-stepper';
import { ReservationTermsAck } from './_components/reservation-terms-ack';
// REMOVED 2026-07-26 (owner ruling — "all setnayan in app services are either on
// their exact location on the dashboard or on suites"): the first-party
// "Setnayan-as-a-vendor" order-and-pay path that used to live on this page
// (InlineCheckoutDrawer + fetchPlatformSettings + fetchOrdersForEvent, keyed by a
// runtime-synthesised `setnayan_service__{category}`) is gone. Setnayan's own
// services are bought where they LIVE — the suite (/dashboard/[eventId]/suite) or
// the service's own studio page — from an admin-priced catalog SKU. This page is
// now only ever a THIRD-PARTY vendor relationship: a deal the couple records and
// settles off-platform.
import { fetchActiveAutoShareInvite } from '@/lib/vendor-invites';
import {
  canInviteSupplier,
  isOffPlatformSupplier,
} from '@/lib/supplier-invite-eligibility';
import { VendorProposalsCard } from './_components/vendor-proposals-card';
// Working folder — private-vs-shared per-vendor notes (Coordinator P4).
// Flag-gated (NEXT_PUBLIC_COORDINATOR_VENDOR_NOTES_ENABLED, default OFF): the
// component itself returns null with ZERO queries while the flag is off, so
// today's page is byte-for-byte unchanged.
import { WorkingFolderNotes } from './_components/working-folder-notes';
import { WithdrawAskButton } from '../../_components/withdraw-ask-button';
import { QuoteBridge, type QuoteCandidate } from './_components/quote-bridge';
import {
  detectAmountsFromVendorMessages,
  shouldOfferQuoteLog,
  splitProposalToCosting,
} from '@/lib/quote-detection';
import type { ProposalLineItem } from '@/lib/vendor-proposals';
import {
  CancelBookingButton,
  DisputeLinkButton,
} from '../../_components/cancel-booking-button';
import { VendorItemizationCard } from '../../../_components/vendor-itemization-card';
import {
  VendorMarketplaceInfo,
  fetchMarketplaceContact,
  fetchMarketplaceServices,
  fetchMarketplaceReviews,
} from '../../../_components/vendor-marketplace-info';
// Person-spine · Phase 2 · COUNSEL-GATED · FLAG-OFF. Renders null (no DB read)
// while NEXT_PUBLIC_PEOPLE_CONNECTIONS !== '1' — production-inert. Fed the true
// vendor_profiles id (ev.marketplace_vendor_id), never the event_vendors PK.
import { TrustedCircleBadge } from '../../_components/trusted-circle-badge';
import { ContactShortlistVendorButton } from '../../_components/contact-shortlist-vendor-button';
import { actionButtonClass } from '@/components/action-button-class';
import { ChangePickButton } from '../../_components/accordion-lock';
import { CancelRefusalNote } from '../../_components/cancel-refusal-note';
import { whyBookingNotTakenBack } from '@/lib/booking-cancel-refusal';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  deriveBookingContractState,
  bookingContractStateLabel,
  type ContractStatus,
} from '@/lib/contracts';
// Relationship Workspace shell (flag-gated · 2026-07-11). When
// NEXT_PUBLIC_RELATIONSHIP_WORKSPACE_ENABLED is set, the same section JSX is
// re-grouped into the unified chat-first tabbed shell; otherwise the current
// long-scroll page renders byte-for-byte unchanged.
import { isRelationshipWorkspaceEnabled } from '@/lib/relationship-workspace-flag';
// Chat-tab embed — mirror the couple thread page (Chat tab = the live thread).
// Call launcher is code-split (WebRTC · ssr:false) so the Call tab's bundle
// stays out of the initial page JS until that tab mounts — see the lazy loader.
// Completion handshake (Event Lifecycle Menu §6.1) — surface the couple's
// "confirm received" + review prompt inside the shell (flag-ON only). Reuses the
// same actions + review-state logic the standalone /review page uses.
import { completionDay, reviewState, type CompletionEvent, type ReviewState } from '@/lib/completion-handshake';
import { markableFrom } from '@/lib/supplier-completion-card';
import { withSupplierPart } from '@/lib/supplier-took-part';
import { coupleConfirmReceived } from '../review/actions';
import { ReportedProblem, ReportStillOpen } from '../review/_components/reported-problem';
import { SomethingMissing } from '../review/_components/something-missing';
import { DEPOSIT_DISPUTE_COLUMNS } from '@/lib/payment-refusal';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { HOSTS_ONLY } from '@/lib/money-mask';
import { StayForm } from '@/app/_components/stay-form';
import { readOneBookingMoney } from '@/lib/event-vendor-money';
// ⚡ The event date, three times a view, answered from the layout's ONE read of the row (speed pass 2026-11-14).
import { eventRowOnce } from '@/lib/event-row-once';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';

export const metadata = { title: 'Service workspace' };

type Props = {
  params: Promise<{ eventId: string; vendorId: string }>;
  // searchParams added for mark-read parity with the vendor side: the shell
  // reflects the active tab in `?tab=`, and a deep-link / quick-action landing
  // on a non-chat tab must NOT clear the unread badge. Read RAW below.
  // …and the Promote-your-coordinator card's own flash (hosts/actions.ts lands
  // here with `vendor_id` since the Hosts fold, 2026-09-30).
  searchParams: Promise<{ tab?: string } & PromoteCoordinatorFlash>;
};

// ----------------------------------------------------------------------------
// Order & payment status stepper — 3 truthful stages.
//
// `event_vendors.workspace_status` (the 7-value column from migration
// 20260604130000) is NOT written anywhere in V1 — its only writer,
// advanceWorkspaceStatus in this folder's actions.ts, ships unwired. So the
// stepper is driven off the vendor_status enum, which is the only signal that
// actually moves. That yields exactly three reachable stages:
//
//   'contracted'        → 'plan_finalized'
//   'deposit_paid'      → 'downpayment_paid'
//   'delivered'/'complete' → 'delivered'
//
// (The old 5-stage stepper advertised "Second payment paid" + "Paid in full",
// which could never light up. Collapsed here so the UI tells the truth. Wiring
// the richer states is a deferred follow-up — see the workspace actions.ts.)
// ----------------------------------------------------------------------------

type WorkspaceStage = 'plan_finalized' | 'downpayment_paid' | 'delivered';

const STAGE_ORDER: ReadonlyArray<WorkspaceStage> = [
  'plan_finalized',
  'downpayment_paid',
  'delivered',
];

const STAGE_LABEL: Record<WorkspaceStage, string> = {
  plan_finalized: 'Plan finalized',
  downpayment_paid: 'First payment paid',
  delivered: 'Delivered',
};

function inferStage(vendorStatus: string): WorkspaceStage | null {
  switch (vendorStatus) {
    case 'contracted':
      return 'plan_finalized';
    case 'deposit_paid':
      return 'downpayment_paid';
    case 'delivered':
    case 'complete':
      return 'delivered';
    default:
      return null;
  }
}

// ----------------------------------------------------------------------------
// formatPHP — peso formatter for event_vendors.*_php columns. (Package money
// uses formatCentavosPhp from @/lib/vendor-packages instead.)
// ----------------------------------------------------------------------------

function formatPHP(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return null;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(n);
}

function formatPaymentDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(d);
}


// Defense-in-depth: contract file URLs + vendor logo URLs are vendor-controlled.
// Only allow http(s) so a stored `javascript:` / `data:` URL can't execute when
// rendered as an <a href> or <img src>. Returns null for anything else.
function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Page component
// ----------------------------------------------------------------------------

export default async function VendorWorkspacePage({ params, searchParams }: Props) {
  const { eventId, vendorId } = await params;
  const search = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const relationshipShellEnabled = isRelationshipWorkspaceEnabled();

  // Primary fetch — event_vendors row, gated by RLS to host-on-event only.
  // `notFound()` covers both "row doesn't exist" and "row exists but RLS denied"
  // outcomes, since either way the host has no business viewing this URL.
  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const { data: vendorRaw, error: vendorErr } = await supabase
    .from('event_vendors')
    .select(
      'vendor_id, event_id, category, vendor_name, contact_email, contact_phone, status, workspace_status, lock_request_state, lock_request_expires_at, deposit_recorded_at, deposit_acknowledged_at, deposit_proof_url, notes, marketplace_vendor_id, manual_vendor_id, event_vendor_package_id, package_role, host_inclusions, covers_plan_groups, category_key, crew_size, crew_meal_covered, created_at, pricing_basis, pax_quote_base, booking_ends:booking_end_asks!booking_end_asks_event_vendor_id_fkey(state)',
    )
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  const vendorRow = vendorRaw
    ? { ...vendorRaw, ...(await readOneBookingMoney(supabase, eventId, vendorId)) }
    : vendorRaw;

  if (vendorErr || !vendorRow) notFound();

  /*
    🔒 "₱ — HOSTS ONLY" (FINAL RULINGS 2026-11-09). A coordinator of this event without Budget & payments reads no
    amount here. The database withholds the quote, change and payment-ask rows from them outright (migration
    20271333705710); this booking row still carries its price columns (a Suppliers grant reads the row), so every
    figure drawn from it is masked below. The database's own answer (`chat_money_hidden`) — the same predicate the
    chat's readers use; if it cannot answer, the page's own Budget & payments rule decides.
  */
  const moneyHidden = await supabase
    .rpc('chat_money_hidden', {
      p_event_id: eventId,
      p_vendor_profile_id: (vendorRow as { marketplace_vendor_id: string | null }).marketplace_vendor_id,
    })
    .then(async ({ data, error }) => {
      if (!error) return data === true;
      console.error('[supabase-error] app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx · rpc:chat_money_hidden', error);
      return !(await resolveBudgetVisibility(supabase, eventId, user.id)).mayRead;
    });

  /*
    👀 WHO MAY DO WHAT HERE, so nothing is drawn that the server would refuse:
      · `isHost` — a change to the price, the logged payments, the shop's questions, the photos it asks to show and a
        complaint are the hosts' alone;
      · `runsEvent` — what belongs to the event and to no part of it (colours, who coordinates, "we received
        everything"): the hosts and a coordinator, not a helper;
      · `reads` — Suppliers is View for this person: the page as it stands, without its forms and buttons.
    An unanswered check draws the page as before; every press is still asked at the server.
  */
  const isHost = await mayAnswerQuotes(supabase, eventId);
  const [partRefusal, eventRefusal] = isHost
    ? [null, null]
    : await Promise.all([limitedHelperRefusal(eventId, 'vendors'), limitedHelperRefusal(eventId, null)]);
  const reads = partRefusal !== null && partRefusal !== LIMITED_HELPER_CHECK_FAILED;
  const runsEvent = eventRefusal === null || eventRefusal === LIMITED_HELPER_CHECK_FAILED;

  /*
    THE SUPPLIER'S REFUSAL — READ SEPARATELY, AND THAT IS DELIBERATE.
    🪤 The two columns arrive with this change, and app code deploys in parallel
    with the migration. PostgREST refuses the WHOLE query when a select names a
    column it does not know, and the read above answers a refusal with
    `notFound()` — so folding these into it would turn a live celebration's
    supplier page into "not found" for the length of a deploy. Its own read
    degrades to "no refusal", which is exactly true while the column does not
    exist: nothing can have written one.
  */
  const depositRefusal = await (async () => {
    const { data, error } = await supabase
      .from('event_vendors')
      // The deposit's refusal columns, from the one list every reader uses
      // (lib/payment-refusal) — this card reads three of them.
      .select(DEPOSIT_DISPUTE_COLUMNS)
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (error) console.error('[supabase-error] app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx · from:event_vendors.select', error);
    if (error || !data) return null;
    const row = data as {
      deposit_declined_at: string | null;
      deposit_decline_reason: string | null;
      deposit_dispute_note: string | null;
    };
    if (!row.deposit_declined_at) return null;
    return {
      declinedAt: row.deposit_declined_at,
      reason: row.deposit_decline_reason,
      settlementNote: row.deposit_dispute_note,
    };
  })();

  /*
    WHAT THIS SUPPLIER IS WAITING FOR (S4, 2026-08-28).

    Read on the couple's OWN session: `vendor_payment_asks` carries a couple
    SELECT policy (their own event, plus their delegates). No admin client, no
    SECURITY DEFINER — the couple is the party being asked.

    ⚠ ITS OWN READ, NOT FOLDED INTO THE MAIN SELECT, for the same reason the
    deposit refusal above is separate: app code deploys in parallel with the
    migration, PostgREST refuses the WHOLE query when a select names a relation
    it does not know, and this page answers a refused primary read with
    `notFound()`. Folding it in would turn a live celebration's supplier page
    into "not found" for the length of a deploy.

    ⚠ AND `measured` IS CARRIED, NOT COLLAPSED TO `?? []`. Here empty and
    unreadable are OPPOSITE sentences: an empty list tells the couple nobody is
    waiting on their money.
  */
  const paymentAsks = await (async () => {
    const { data, error } = await supabase
      .from('vendor_payment_asks')
      .select('ask_id, amount_php, note, due_date, created_at')
      .eq('event_vendor_id', vendorId)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(20);
    /*
      🪤 A RELATION THIS DEPLOY HAS NOT SEEN YET IS NOT AN UNREADABLE ONE.
      App code and its migration land in parallel, so for the length of a deploy
      this table may not exist — and `measured: false` would put an amber "we
      could not check whether your supplier is waiting on a payment" banner on
      EVERY supplier page of EVERY celebration, about a table in which nothing
      can possibly have been written. `42P01` degrades to a true empty; only a
      genuine refusal or outage is reported as unmeasured.
    */
    if (error) {
      const absent = isMissingRelationError(error);
      if (!absent) {
        logQueryError('CoupleVendorWorkspace.paymentAsks', error, { eventId }, 'graceful_degrade');
      }
      return { measured: absent, rows: [] as CouplePaymentAskRow[] };
    }
    return { measured: true, rows: (data ?? []) as CouplePaymentAskRow[] };
  })();

  // ── PR-H · IS THIS BOOKED, OR MERELY ASKED? ─────────────────────────────
  // The workspace is the screen a couple opens to manage a booking, and every
  // word on it — the "Locked" chip, the next-step rail, "hold the date" — was
  // written when reaching this page meant the booking existed. Under the
  // handshake it can be reached on an ASK, where none of that is true yet.
  // Derived ONCE here by the shared core and read below; deriving it twice on
  // one page is how the header and the rail come to disagree.
  const awaitingSupplier =
    lockRequestStateOf(
      {
        status: (vendorRow as { status?: string | null }).status ?? null,
        lock_request_state:
          (vendorRow as { lock_request_state?: string | null }).lock_request_state ?? null,
      },
      isLockHandshakeEnabled(),
    ) === 'requested';

  const ev = vendorRow as {
    vendor_id: string;
    event_id: string;
    category: string;
    vendor_name: string;
    contact_email: string | null;
    contact_phone: string | null;
    status: string;
    workspace_status: string | null;
    lock_request_state: string | null;
    lock_request_expires_at: string | null;
    total_cost_php: number | string | null;
    transport_php: number | string | null;
    food_allowance_php: number | string | null;
    deposit_paid_php: number | string | null;
    deposit_recorded_at: string | null;
    deposit_acknowledged_at: string | null;
    deposit_proof_url: string | null;
    notes: string | null;
    marketplace_vendor_id: string | null;
    manual_vendor_id: string | null;
    event_vendor_package_id: string | null;
    package_role: string | null;
    host_inclusions: string[] | null;
    covers_plan_groups: string[] | null;
    category_key?: string | null;
    crew_size: number | null;
    crew_meal_covered: boolean | null;
    created_at: string;
    pricing_basis?: string | null;
    pax_quote_base?: number | null;
    booking_ends?: { state: string | null }[] | null;
  };
  // The hosts left this supplier, who has no shop here: booked no more, whatever was paid.
  const left = hostsLeft(ev);

  // 📞 Call · Viber under ⋯ (Unichat v3) — the ONE booking check, started here beside the page's other reads; the
  // shop's number is read only once it says yes (`bookedCounterpartyPhone` answers null without it). Fails closed.
  const shopId = ev.marketplace_vendor_id;
  const bookedCallP: Promise<{ booked: boolean; phone: string | null }> = shopId
    ? shopIsBookedOnEvent(eventId, shopId)
        .then(async (booked) => ({
          booked,
          phone: await bookedCounterpartyPhone({ booked, viewer: 'couple', eventId, vendorProfileId: shopId }),
        }))
        .catch(() => ({ booked: false, phone: null }))
    : Promise.resolve({ booked: false, phone: null });

  // 👥 AFTER THE CLAIM (20271343652941): a booking the couple priced per guest, now a claimed shop's, follows the
  // guest list. The one line under its Price says why the total is what it is. A refused read draws no line.
  const guestFollow =
    ev.marketplace_vendor_id && ev.pricing_basis === 'per_pax'
      ? await supabase
          .from('event_vendor_guest_follow')
          .select('agreed_guests, billed_guests')
          .eq('event_vendor_id', ev.vendor_id)
          .maybeSingle()
          .then(({ data, error }) => {
            if (error) {
              console.error('[supabase-error] app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx · from:event_vendor_guest_follow.select', error);
              return null;
            }
            return followFromRows(ev.pax_quote_base ?? null, data as { agreed_guests: number | null; billed_guests: number | null } | null);
          })
      : null;
  const guestFollowWords = guestFollowLine(guestFollow);

  // 🔒 The couple's deposit receipt is a PRIVATE file — a short-lived link scoped
  // to this booking's own event deposit folder, never the stored value.
  const depositProofUrl = await depositProofDisplayUrl(ev.deposit_proof_url, ev.event_id);

  // Crew-meal coverage context (2026-07-09): does the event have a crew-meal
  // provider booked (gates the "covered by crew meals" toggle on other vendors),
  // and how many meals does it cover (Σ crew_size of the vendors marked covered)?
  const { data: eventVendorCrewRows, error: eventVendorCrewRowsError } = await supabase
    .from('event_vendors')
    .select('vendor_id, category, crew_size, crew_meal_covered, marketplace_vendor_id')
    .eq('event_id', eventId);
  // ⚠ crew counts for this booking. Refused, the crew reads as zero, which on a
  // ⚠ meals-and-headcount surface is a number somebody plans catering against.
  if (eventVendorCrewRowsError) {
    logQueryError('VendorWorkspacePage.eventVendorCrewRows', eventVendorCrewRowsError, { eventId }, 'graceful_degrade');
  }
  const crewRows = (eventVendorCrewRows ?? []) as Array<{
    vendor_id: string;
    category: string;
    crew_size: number | null;
    crew_meal_covered: boolean | null;
    marketplace_vendor_id: string | null;
  }>;

  // "Quantity set by vendors" (owner 2026-07-09): a marketplace vendor DECLARES
  // its crew size on its listing — that's the source of truth. So crew_size flows
  // through automatically; the couple never has to re-key it. event_vendors.crew_size
  // is only the couple's optional OVERRIDE. Effective crew = override ?? the
  // vendor's largest listed crew_size (a vendor may list several services).
  const mpIds = Array.from(
    new Set(
      crewRows.map((r) => r.marketplace_vendor_id).filter((x): x is string => !!x),
    ),
  );
  const listingCrewByProfile = new Map<string, number>();
  if (mpIds.length > 0) {
    const { data: svcCrewRows, error: svcCrewRowsError } = await supabase
      .from('vendor_services')
      .select('vendor_profile_id, crew_size')
      .in('vendor_profile_id', mpIds)
      .not('crew_size', 'is', null);
    // ⚠ the service's own declared crew size. Refused, it falls back silently and the
    // ⚠ headcount above becomes the only source.
    if (svcCrewRowsError) {
      logQueryError('VendorWorkspacePage.svcCrewRows', svcCrewRowsError, { eventId }, 'graceful_degrade');
    }
    for (const s of (svcCrewRows ?? []) as Array<{
      vendor_profile_id: string;
      crew_size: number | null;
    }>) {
      const cur = listingCrewByProfile.get(s.vendor_profile_id) ?? 0;
      if ((s.crew_size ?? 0) > cur) listingCrewByProfile.set(s.vendor_profile_id, s.crew_size ?? 0);
    }
  }
  const effectiveCrew = (r: {
    crew_size: number | null;
    marketplace_vendor_id: string | null;
  }): number | null =>
    r.crew_size ??
    (r.marketplace_vendor_id ? listingCrewByProfile.get(r.marketplace_vendor_id) ?? null : null);

  // 🍱 Who feeds the crews (owner 2026-11-02, 4 additions (4)): the crew-meal provider — or the caterer, who plates them
  // on the day and now sees this count on their production sheet (`get_vendor_crew_meals`, 20271303132255).
  const hasCrewMealProvider = crewRows.some((r) => feedsCrews(r.category));
  const feederWords = crewRows.some((r) => r.category === 'crew_meals') ? 'your crew-meal provider' : 'your caterer';
  const coveredCrewMeals = crewRows.reduce(
    (sum, r) => sum + (r.crew_meal_covered ? effectiveCrew(r) ?? 0 : 0),
    0,
  );
  // This vendor's crew size, pre-filled from its listing so the couple sees the
  // vendor-declared number (editable as an override).
  const thisVendorCrew = effectiveCrew(ev);

  // Change-Order Trail (Wave 3) — the both-acknowledged add-on/removal log for
  // this booking. RLS-gated to couple-on-event reads. Rendered immutable-trail
  // style; the couple raises + responds to vendor-raised orders via the RPCs.
  // The lowest the total may become, said in the form. Withheld or unread is null: nothing said, the database decides.
  const changeFloorP = readChangeFloor(supabase, ev.vendor_id);
  const priceStandsP = readAgreedPriceStands(createAdminClient(), ev.vendor_id);
  const { data: changeOrderRows, error: changeOrderRowsError } = await supabase
    .from('vendor_change_orders')
    .select(
      'change_order_id, raised_by, vendor_profile_id, title, description, delta_amount_php, proposed_due_date, status, acknowledged_at, decline_reason, created_at',
    )
    .eq('event_vendor_id', ev.vendor_id)
    .order('created_at', { ascending: false });
  // ⚠ a SUPPLIER'S REQUEST to change the agreed deal. Refused, the couple sees none
  // ⚠ waiting — and the supplier is left waiting on an answer that never appears.
  // ⚠ The cost of this refusal falls on somebody who cannot see this page.
  const changeFloor = await changeFloorP;
  // Unread: the price is drawn as fixed, never as a box whose save may be refused.
  const priceStands = await priceStandsP;
  if (changeOrderRowsError) {
    logQueryError('VendorWorkspacePage.changeOrderRows', changeOrderRowsError, { eventId }, 'graceful_degrade');
  }
  const changeOrders = (changeOrderRows ?? []) as ChangeOrderRow[];

  // Delivery Handover (Wave 4) — the vendor-posted deliverables for this
  // booking. RLS-gated to couple-on-event reads (current_event_ids). The couple
  // confirms receipt via the single-winner acknowledge_handover RPC.
  const { data: handoverRows, error: handoverRowsError } = await supabase
    .from('booking_handovers')
    .select(
      'handover_id, kind, label, payload, status, delivered_at, couple_acknowledged_at',
    )
    .eq('event_vendor_id', ev.vendor_id)
    .order('created_at', { ascending: false });
  // ⚠ 🚨 THE COUPLE'S DELIVERY LOOKS UNDELIVERED. These rows ARE the supplier's
  // ⚠ handover — the gallery link, the files, the thing the couple is waiting for.
  // ⚠ `?? []` on a refused read empties the list, so a delivered wedding gallery
  // ⚠ reads as never delivered, on the most emotional asset in the product.
  // ⚠ 🔑 Same family as the couple's saved plans: an absence that reads as their
  // ⚠ own things being gone, not as an empty list.
  if (handoverRowsError) {
    logQueryError('VendorWorkspacePage.handoverRows', handoverRowsError, { eventId }, 'graceful_degrade');
  }
  const handovers = (handoverRows ?? []) as HandoverRow[];

  // DAY-10 · the supplier's day-of shot list (event_shot_list_items), read
  // through event_shot_list_items_event_read. Only a marketplace supplier can
  // keep one — a manual vendor has no console. `unreadable` is carried to the
  // render so a refused read never says "they haven't shared one".
  let shotList: ShotListCardState | null = null;
  // 👀 …and the supplier's checklist hub tools, beside it (owner 23 Nov 2026: "let couples see the checklist ticks").
  // Their own home (`vendor_hub_tool_entries`) and their own reader; which tools show is the library's flag.
  let checklists: CoupleChecklistsRead | null = null;
  if (ev.marketplace_vendor_id) {
    const [{ data: shotRows, error: shotRowsError }, checklistsRead] = await Promise.all([
      supabase
        .from('event_shot_list_items')
        .select('item_id, vendor_profile_id, label, position, captured_at')
        .eq('event_id', eventId)
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .order('position', { ascending: true }),
      readCoupleChecklists(supabase, eventId, ev.marketplace_vendor_id),
    ]);
    checklists = checklistsRead;
    if (shotRowsError || !shotRows) {
      logQueryError('VendorWorkspacePage.shotList', shotRowsError, { eventId }, 'graceful_degrade');
      shotList = { state: 'unreadable' };
    } else {
      shotList = { state: 'ok', rows: shotRows as ShotRow[] };
    }
  }
  // Offer the "also mark delivered" opt-in only when the booking hasn't already
  // reached delivered/complete (matches updateVendorStatus's own emit guard).
  // 📅 …AND ONLY ONCE THE DAY HAS PASSED (walk 13 Nov 2026, F-W1-72): it was offered — and pre-ticked — 179 days before
  // the event with nothing paid. A supplier cannot have delivered an event that has not happened; a refused or empty
  // date read offers nothing (never a guess). The box itself now starts unticked (`HandoverInbox`).
  const { data: deliverDateRow, error: deliverDateError } = await eventRowOnce(supabase, eventId, EVENT_DAYS_COLUMNS, () => supabase.from('events').select(EVENT_DAYS_COLUMNS).eq('event_id', eventId).maybeSingle());
  // A refused read offers nothing (the box waits for a day it can prove has passed) — and is logged, never silent.
  if (deliverDateError) logQueryError('CoupleVendorWorkspace.deliverDate', deliverDateError, { eventId }, 'graceful_degrade');
  // 📅 With only a month known the day has passed once the month has.
  const deliverEventDate = markableFrom(deliverDateRow as CompletionEvent | null);
  const dayHasPassed = deliverEventDate !== null && deliverEventDate < manilaToday();
  const canAdvanceToDelivered = dayHasPassed && ev.status !== 'delivered' && ev.status !== 'complete';

  // ── The couple's own service card for a self-added supplier (2026-09-20) ──
  // Under their own RLS (`event_manual_vendors_host_all`), keyed on the
  // manual_vendor_id the ownership-proven booking row already carries.
  //
  // 🔑 THE CARD RENDERS FOR EVERY OFF-PLATFORM SUPPLIER, not only the ones
  // that happen to have a contact row. Two production bookings with
  // `source = 'host_manual'` carry none (2026-09-15, 2026-06-18) — created
  // outside the Add-a-contact modal's two-step — and gating the card on the
  // row would leave exactly those couples with no way to record an address.
  // Saving creates the row; `hasContactCard` only decides whether the two
  // NOT NULL contact fields are marked required.
  //
  // ⚠ A READ ERROR IS NOT AN ABSENCE. An unreadable row keeps the card
  // mounted with empty fields rather than silently deciding nothing was typed.
  const selfAdded = isOffPlatformSupplier(ev);
  const manualContactRes =
    selfAdded && ev.manual_vendor_id
      ? await supabase
          .from('event_manual_vendors')
          .select('contact_person, contact_number, address, payment_method_note')
          .eq('manual_vendor_id', ev.manual_vendor_id)
          .eq('event_id', eventId)
          .maybeSingle()
      : null;
  const manualContact = (manualContactRes?.data ?? null) as {
    contact_person: string | null;
    contact_number: string | null;
    address: string | null;
    payment_method_note: string | null;
  } | null;

  // ----------------------------------------------------------------------
  // Auto-share-link invite (2026-05-22 owner directive).
  //
  // ANY vendor without a Setnayan account (marketplace_vendor_id IS NULL) gets
  // the claim-link CTA — host-typed manual vendors, venue_directory entries,
  // etc. The post-signup hook (applyClaimAutoLink) populates
  // marketplace_vendor_id when the vendor registers via the claim URL.
  //
  // Read-only here: minting an invite is a write, and a GET render (incl.
  // Next.js prefetch) must never write. The invite is normally created at
  // finalize time; if a locked manual vendor still has none, the claim section
  // renders an explicit "Create link" action (createAutoShareInviteAction).
  // ----------------------------------------------------------------------
  // 🔑 THE SHARED PREDICATE, not a fourth spelling of it. This page has always
  // had the RIGHT rule — its comment above says so — while two vendor actions
  // ANDed an extra `manual_vendor_id IS NOT NULL` and refused 12 of 12 eligible
  // off-platform suppliers in production. Calling the one definition is what
  // stops them drifting apart again; `canInviteSupplier` carries the
  // measurement and the reasoning.
  const needsInvite = canInviteSupplier(ev);
  const autoShareInvite = needsInvite
    ? await fetchActiveAutoShareInvite(supabase, ev.vendor_id)
    : null;
  // 🔗 THE CLAIM LINK HAS ONE DOOR NOW: their row on Suppliers › Booked › Team (corpus SCHEDULE_CHAPTERS_BUILD_PLAN
  // "Sync: … Move its door to the Team row"; `ClaimDoor` in booked-row.tsx, held by
  // `the-claim-link-has-one-door.test.ts`). The link is still made by the one idempotent writer, so it never dies with
  // the add modal (the 2026-09-20 dead end — Share there makes it when there is none). This page only says when they
  // have JOINED.

  // Couple-visibility fix (2026-07-01): the couple's OWN picked-vendor
  // marketplace HEADER (business_name / logo / city / slug),
  // SERVICES, and CONTACT are resolved via the ADMIN client. Ownership is
  // already proven above — the event_vendors row was fetched through the couple
  // RLS client keyed on (vendor_id, event_id), and a miss/deny hits notFound().
  // WHY: a vendor a couple added-manually + had claim (the #2463/#2470 flow) is
  // real but UNPUBLISHED (is_published=false); the public-read RLS on
  // vendor_profiles / vendor_services (USING is_published=TRUE) returns nothing,
  // so the header + services + contact came back empty and the couple saw their
  // just-connected vendor stripped. This mirrors the proven-ownership admin path
  // already used for direct-pay methods (readPublishedMethodsForCouple, below).
  // REVIEWS stay on the couple RLS client — vendor_reviews / vendor_review_stats
  // are public-read for marketplace consumption and carry no is_published gate.
  // This does NOT widen non-owner visibility: only this couple's own event's
  // booked vendor is read, and only when the ownership-proven row exists.
  const marketplaceAdmin = createAdminClient();
  // Parallel fetches for the panel data sources + the three marketplace-info
  // surfaces. None are critical-path — any failure renders that section's empty
  // state rather than crashing. The per-vendor budget snapshot (fetched below)
  // now also supplies the hero money, so the old standalone line-item / payment
  // fetches are gone.
  const [
    contractsRes,
    marketplaceProfileRes,
    chatThreadRes,
    marketplaceServicesData,
    marketplaceContactData,
    marketplaceReviewsData,
  ] = await Promise.all([
    // Contracts (RLS scopes to host-on-event)
    ev.marketplace_vendor_id
      ? supabase
          .from('vendor_contracts')
          .select('contract_id, public_id, title, file_url, file_name, status, created_at, sent_for_signature_at, fully_signed_at')
          .eq('event_id', eventId)
          .eq('vendor_profile_id', ev.marketplace_vendor_id)
          .neq('status', 'draft')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),

    // Marketplace profile — logo, business name, city, slug. ADMIN read
    // (ownership proven above) so an unpublished claimed vendor still hydrates
    // the header.
    //
    // ⚠ FIXED 2026-07-26 — this select also asked for `is_setnayan_service`, a
    // column that DOES NOT EXIST on `vendor_profiles`. It is a computed column of
    // the `vendor_market_stats` VIEW (an array-membership test over
    // `vendor_profiles.services`, migration 20260607020000), so PostgREST failed
    // the WHOLE query with a hard 42703 and `data` came back null — the header
    // silently lost the business name, logo, city and slug for every marketplace
    // pick, not just the attribution it was added for. Invisible in production
    // only because no `event_vendors` row has a `marketplace_vendor_id` yet.
    // It is NOT re-pointed at the view: the "Provided by Setnayan" attribution it
    // fed was removed together with the first-party buy path (owner ruling
    // 2026-07-26), and prod has 0 profiles with `is_setnayan_service = true`.
    ev.marketplace_vendor_id
      ? marketplaceAdmin
          .from('vendor_profiles')
          // ⚠ 2026-07-26 · #3769 removed `is_setnayan_service` from this list
          // but LEFT `city`, which also does not exist on vendor_profiles (the
          // column is `location_city`). One unknown column 42703s the WHOLE
          // row, so the fix was incomplete and this header STILL lost
          // business_name / business_slug / logo_url for every marketplace pick.
          .select('business_name, business_slug, logo_url, location_city')
          .eq('vendor_profile_id', ev.marketplace_vendor_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),

    // Chat thread for deep-link (orphan-prevention)
    ev.marketplace_vendor_id
      ? supabase
          .from('chat_threads')
          .select('thread_id')
          .eq('event_id', eventId)
          .eq('vendor_profile_id', ev.marketplace_vendor_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),

    // Marketplace info — services / contact / reviews. Each helper handles its
    // own 42P01 / 42703 graceful-degrade. Services + contact go through the
    // ADMIN client (couple's OWN pick, ownership proven above → unpublished
    // claimed vendors still hydrate). Reviews stay on the RLS client (public-
    // read, no is_published gate).
    ev.marketplace_vendor_id
      ? fetchMarketplaceServices(marketplaceAdmin, ev.marketplace_vendor_id)
      : Promise.resolve([]),
    ev.marketplace_vendor_id
      ? fetchMarketplaceContact(marketplaceAdmin, ev.marketplace_vendor_id)
      : Promise.resolve(null),
    ev.marketplace_vendor_id
      ? fetchMarketplaceReviews(supabase, ev.marketplace_vendor_id)
      : Promise.resolve({
          stats: {
            vendor_profile_id: '',
            avg_rating_overall: 0,
            total_count: 0,
            count_5_star: 0,
            count_4_star: 0,
            count_3_star: 0,
            count_2_star: 0,
            count_1_star: 0,
          },
          // ANTI-FRAUD (2026-07-05): trusted aggregate fallback for the no-
          // marketplace-vendor branch (0/0 → hero renders "No reviews yet").
          trustedStats: {
            vendor_profile_id: '',
            trusted_avg_rating: 0,
            trusted_review_count: 0,
          },
          reviews: [],
          // Nothing to read for an off-platform supplier — a true "none".
          reviewsMeasured: true,
        }),
  ]);

  // Per-vendor budget summary — single-vendor fetch (NOT the whole event's
  // snapshot). Supplies the embedded VendorItemizationCard AND the hero's
  // "Price / Paid so far" surfaces (itemizedTotal / paidTotal, both pesos).
  // Wrapped defensively — buildVendorPricingLookup graceful-degrades, but a
  // hard Postgres error shouldn't take down the page.
  let vendorBudgetSummary: Awaited<ReturnType<typeof fetchVendorBudgetSummary>> = null;
  try {
    vendorBudgetSummary = await fetchVendorBudgetSummary(supabase, eventId, ev.vendor_id);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[VendorWorkspacePage] fetchVendorBudgetSummary threw', e);
  }

  // Off-platform direct-pay: the vendor's PUBLISHED payment destinations,
  // resolved server-side via the secure helper (proves event ownership through
  // the couple RLS client before reading the owner-RLS'd table via the admin
  // client). Feeds the embedded VendorItemizationCard's "Pay {vendor} directly"
  // sheet. For off-platform/manual vendors the helper returns [] and the sheet
  // trigger collapses to the quiet "coordinate in chat" hint. Best-effort: a
  // failure degrades to [] rather than 500-ing the workspace.
  //
  // S19 · the OUTCOME is kept too, for the deposit step: there "no methods"
  // becomes a sentence to the couple, and a refused read must not print it.
  let directPayMethods: CoupleFacingMethod[] = [];
  let directPayState: CouplePayMethodsState = 'unreadable';
  try {
    const read = await readPublishedMethodsForCouple({
      authedClient: supabase,
      adminClient: createAdminClient(),
      eventId,
      eventVendorId: ev.vendor_id,
    });
    directPayMethods = read.methods;
    directPayState = read.state;
  } catch {
    directPayMethods = [];
    directPayState = 'unreadable';
  }

  // Per-booking PAYMENT PLAN (Phase 2 PR-B) — the installments frozen at lock
  // from the booked service's schedule template. Couple-RLS-scoped (the plan is
  // the couple's own booking), so the authed client reads it directly. null =
  // not locked / pre-PR-B; [] = locked but no schedule (direct-pay fallback);
  // [...] = render the installment list above the how-to-pay sheet. Best-effort.
  let paymentPlan: PlanInstance[] | null = null;
  try {
    paymentPlan = await fetchPlanForCouple({
      authedClient: supabase,
      eventId,
      eventVendorId: ev.vendor_id,
    });
  } catch {
    paymentPlan = null;
  }

  // Per-booking PLAN PROGRESS (Phase 2 PR-D) — the same frozen installments
  // folded with the couple's logged payments into per-installment states
  // (due / pending / paid), plus the plan-level cleared_at. Drives the progress
  // STEPPER that replaces the flat PR-B installment list. Couple-RLS read (both
  // tables are the couple's own). Best-effort.
  let planProgress: PlanProgress = { steps: null, clearedAt: null };
  // 🔎 The Next step row names an amount as DUE — so a plan it could not read is kept apart from "no plan".
  let planProgressUnread = false;
  try {
    planProgress = await fetchPlanProgressForCouple({
      authedClient: supabase,
      eventId,
      eventVendorId: ev.vendor_id,
    });
  } catch {
    planProgress = { steps: null, clearedAt: null };
    planProgressUnread = true;
  }
  if (planProgress.readComplete === false) planProgressUnread = true;

  // 💸 B2-E · REFUNDS THIS SUPPLIER GAVE YOU (`event_vendor_refunds`, the couple's own RLS arm). The supplier records
  // them; nothing moves on Setnayan. ONE request. Refused → said in words, never "no refunds".
  let supplierRefunds: { measured: boolean; rows: ClientRefund[] } = { measured: true, rows: [] };
  {
    const { data: refundRows, error: refundErr } = await supabase
      .from('event_vendor_refunds')
      .select(CLIENT_REFUND_SELECT)
      .eq('event_vendor_id', ev.vendor_id)
      .is('removed_at', null)
      .order('refunded_on', { ascending: false });
    if (refundErr) {
      logQueryError('VendorWorkspacePage.refunds', refundErr, { eventId }, 'graceful_degrade');
      supplierRefunds = { measured: false, rows: [] };
    } else {
      supplierRefunds = { measured: true, rows: ((refundRows ?? []) as ClientRefundDbRow[]).map(clientRefundOf) };
    }
  }

  // No-Show Downpayment Protection — the frozen reservation-terms acknowledgement
  // (when the booking locked under a protected downpayment policy). Read-only
  // here; couple-RLS read of the couple's own immutable evidence row. Best-effort.
  let policyAck: PolicyAcknowledgement | null = null;
  try {
    policyAck = await fetchPolicyAcknowledgementForCouple({
      authedClient: supabase,
      eventId,
      eventVendorId: ev.vendor_id,
    });
  } catch {
    policyAck = null;
  }

  // ⛔ A refused contracts read used to become `[]`: the chip said the booking had no contract and the panel said
  // "No contracts uploaded yet" — over a read that never answered (audit 2026-11-17). Measured now.
  const contractsMeasured = !contractsRes.error;
  if (!contractsMeasured) logQueryError('workspace.contracts', contractsRes.error, { event_id: eventId });
  const contracts = (contractsRes.data ?? []) as Array<{
    contract_id: string;
    public_id: string;
    title: string;
    file_url: string;
    file_name: string;
    status: string;
    created_at: string;
    sent_for_signature_at: string | null;
    fully_signed_at: string | null;
  }>;

  // Each file's own signed link: the column holds a private ref, never an address a browser can open.
  const contractHrefs = new Map(
    await Promise.all(
      contracts.map(
        async (c) =>
          [c.contract_id, await contractFileHref({ file_url: c.file_url, vendor_profile_id: ev.marketplace_vendor_id })] as const,
      ),
    ),
  );

  // Booking↔contract derived indicator (2026-06-22). The couple's contract
  // fetch above already excludes drafts (RLS + .neq('status','draft')), so from
  // here this resolves to 'none' / 'awaiting' / 'signed' — an honest read of
  // what the couple can actually see, derived from the linked contracts.
  const contractState = deriveBookingContractState(
    contracts.map((c) => c.status as ContractStatus),
  );

  const marketplaceProfile = (marketplaceProfileRes.data ?? null) as {
    business_name: string;
    business_slug: string | null;
    logo_url: string | null;
    location_city: string | null;
  } | null;

  const chatThread = (chatThreadRes.data ?? null) as { thread_id: string } | null;
  // 🔴 The Chat tab's unread count (v8.3) — started now, awaited at the shell, so it waits on nothing below.
  const chatUnreadP = chatThread ? readThreadUnreadCount(supabase, user.id, chatThread.thread_id) : Promise.resolve(null);
  // 🔕 Has the viewer muted this chat? Their own row (Pattern A). null = no chat, or the read failed → no ⋯ switch.
  const myMuteP = chatThread ? readMyMute(supabase, chatThread.thread_id, user.id) : Promise.resolve(null);

  /*
    ── ONE CHAT BOX (owner, 2026-09-18) ────────────────────────────────────────
    The couple's thread page is the one Messenger-style frame (#5586). Under
    the flag-on shell this workspace embedded its OWN copy of the conversation
    as a Chat tab — the same duplicate the supplier's client page carried. A
    chat landing here now lands on THE conversation; this page's sections stay
    reachable by `?tab=` and behind that frame's ⋮. The strip keeps "Chat" as
    a door to the thread. Same mechanism, same reasons, as the supplier side:
    see app/vendor-dashboard/clients/[eventId]/page.tsx.
  */
  const rawLanding = typeof search.tab === 'string' ? search.tab : undefined;
  /*
    🪞 THE CONVERSATION IS A PAGE OF THE PICKED SUPPLIER NOW (Supplier Build 3 · Lane A, 9 Nov 2026 — DECISION_LOG 🪞).
    Until today a chat landing here was sent to the full-screen thread (above, 2026-09-18). The flag-ON workspace is now
    the host's picked supplier (`PickedSupplierShell`, the ONE picked shell), whose Chat page draws THE conversation in
    place (`CoupleThreadBody` → the thread page itself, `__embed: 'chat'`) — exactly as the supplier's picked client
    stopped forwarding in THE ONE BUILD. So nothing redirects: `?tab=chat` (a Chats row) opens on Chat, no tab (the
    Suppliers list) on Details. The full-screen thread route stays for every other door.
  */

  // --------------------------------------------------------------------------
  // The booked service/package — the HERO of this page.
  //
  // Two-hop FK: event_vendors.event_vendor_package_id →
  // event_vendor_packages.booking_id → .package_id → vendor_packages +
  // vendor_package_items. Only 'locked' bookings are treated as a live header
  // (mirrors lib/budget.ts). Best-effort on a MISSING row: any null result
  // falls back to the category-label service title + host notes, never a 500.
  //
  // ⚠ A FAILED READ IS NOT A MISSING ROW. The booking row carries
  // `customizations_json`, i.e. which lines the couple REMOVED, and "no row"
  // and "the query errored" mean opposite things there: the first is a package
  // that isn't booked, the second is removals we cannot see. Swallowing the
  // error would print removed lines under "What's included" — so this read
  // throws. (A swallowed select error shipped a destructive bug in this repo
  // on 2026-07-27; the same shape, one table over.)
  // --------------------------------------------------------------------------
  // A row keeps its link after the package was let go; the booking says whether it is still part of one.
  let inPackage = Boolean(ev.event_vendor_package_id);
  let packageBooked = false;
  let packageStatus: string | null = null;
  let packageHeader: {
    name: string;
    description: string | null;
    priceCentavos: number | null;
  } | null = null;
  // 🔧 TWO LISTS, and neither re-derives the inclusion rule here — see
  // ./package-sections for the ruling and the shared helper.
  let packageIncludedItems: ReadonlyArray<VendorPackageItemRow> = [];
  let packageAddOnItems: ReadonlyArray<VendorPackageItemRow> = [];
  /** The couple's charged picks + extra hours, itemised from the lock snapshot. */
  let packageChoiceLines: ReadonlyArray<SnapshotChargeLine> = [];

  if (ev.event_vendor_package_id) {
    const { data: bookingRow, error: bookingErr } = await supabase
      .from('event_vendor_packages')
      // `customizations_json` is the whole point: `removed_item_ids` lives in
      // it, and without it this page had no way to know a line was removed.
      .select(
        'package_id, status, total_locked_centavos, customizations_json',
      )
      .eq('booking_id', ev.event_vendor_package_id)
      .maybeSingle();
    if (bookingErr) throw new Error(bookingErr.message);
    const booking = bookingRow as {
      package_id: string;
      status: string;
      total_locked_centavos: number | string | null;
      customizations_json: unknown;
    } | null;

    if (booking?.status === 'released') inPackage = false;
    packageBooked = booking?.status === 'locked';
    packageStatus = booking?.status ?? null;

    if (booking && booking.status === 'locked' && booking.package_id) {
      const [{ data: pkgRowRaw, error: pkgRowRawError }, { data: itemsRaw, error: itemsRawError }] = await Promise.all([
        supabase
          .from('vendor_packages')
          // The canonical constant, not a hand-typed subset — the row is handed
          // whole to `workspaceSections`, so it has to BE a package row.
          .select(VENDOR_PACKAGE_SELECT)
          .eq('package_id', booking.package_id)
          .maybeSingle(),
        supabase
          .from('vendor_package_items')
          // The canonical list, not a hand-typed copy of it. The old literal
          // asked for four columns and omitted both `item_id` — without which
          // no removal id can ever match a line — and `is_required`, which
          // `isRemovableItem` reads to decide that a MANDATORY line survives a
          // removal id. An absent column reads as `undefined` → falsy, so a
          // required line carrying a stale removal id would have vanished from
          // this page while the vendor was still delivering and charging for
          // it. `parent_option_id` used to be appended here; it is inside the
          // constant now (the charge path needs it on every money read), so
          // appending it would ask PostgREST for the same column twice.
          .select(VENDOR_PACKAGE_ITEM_SELECT)
          .eq('package_id', booking.package_id)
          .order('display_order', { ascending: true }),
      ]);
      if (pkgRowRawError) {
        logQueryError('VendorWorkspacePage.pkgRowRaw', pkgRowRawError, { event_id: eventId }, 'graceful_degrade');
      }
      if (itemsRawError) {
        logQueryError('VendorWorkspacePage.itemsRaw', itemsRawError, { event_id: eventId }, 'graceful_degrade');
      }

      // As agreed: the copy kept with the booking, else the live package (a booking made before the copy).
      const pkg = bookedPackage(booking, {
        row: pkgRowRaw as VendorPackageRow | null,
        items: itemsRaw as VendorPackageItemRow[] | null,
      });

      if (pkg) {
        const lockedTotal =
          booking.total_locked_centavos != null ? Number(booking.total_locked_centavos) : null;
        const listTotal =
          pkg.total_price_centavos != null ? Number(pkg.total_price_centavos) : null;
        packageHeader = {
          name: pkg.package_name,
          description: pkg.description,
          // Prefer the host's actual locked total; fall back to list price.
          priceCentavos: lockedTotal && lockedTotal > 0 ? lockedTotal : listTotal,
        };

        // A FOLLOW-UP is in neither list. `workspaceSections` drops them (the
        // DB forces every follow-up to `is_default_included = FALSE`, which is
        // also the add-on shape, so the add-on section is exactly where an
        // unguarded filter would leak "which style of lechon?" detached from
        // the lechon), but the filter stays here too: it is what makes the
        // object handed over already free of them.
        const lines = pkg.items.filter(
          (it) => it.parent_option_id == null,
        );
        const removedItemIds = parseRemovedItemIds(booking.customizations_json);
        const { included, addOns } = workspaceSections(
          { ...pkg, items: lines },
          removedItemIds,
        );
        packageIncludedItems = included;
        packageAddOnItems = addOns;
        // 🧾 THE CHOICES BEHIND THE TOTAL — from the frozen snapshot already on
        // the booking row this page loads, so no extra query.
        //
        // `lockedTotal` above now contains follow-up option deltas, every pick
        // on a pick-N line, and extra hours, and none of it appeared anywhere on
        // this surface. The extra hours matter most here: this is the vendor's
        // own workspace, and they were never told about time the couple bought
        // and paid for.
        packageChoiceLines = snapshotChargeLines(
          readPricingSnapshot(
            (booking.customizations_json as { pricing_snapshot?: unknown } | null)
              ?.pricing_snapshot,
          ),
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // Derived display values
  // --------------------------------------------------------------------------
  const displayName = marketplaceProfile?.business_name ?? ev.vendor_name;
  const logoUrl = safeHttpUrl(marketplaceProfile?.logo_url);
  // A supplier moved to a row the enum cannot name (Food Truck stores `misc`)
  // is called by that row's name, not by the enum's generic one.
  const movedRow =
    ev.category_key && homeTileForRow(ev) === ev.category_key
      ? (WEDDING_TILE_LABEL as Record<string, string>)[ev.category_key]
      : undefined;
  const categoryLabel =
    movedRow ?? (VENDOR_CATEGORY_LABEL as Record<string, string>)[ev.category] ?? 'Service';

  // ── MB16 · colour access for this booking ────────────────────────────────
  // The lane comes from the CATEGORY, resolved by the same map
  // `public.colour_domains_for_category` uses — this is the display half; the
  // write half is in SQL and refuses independently of anything decided here.
  const colourLane: ColourDomain[] = laneForVendorCategory(ev.category);
  let colourAccessOn = false;
  let colourChanges: ColourChangeRow[] = [];
  /** A7-23: a refused grants or changes read — the card is replaced by the refused-read notice, never "Off" / "No changes yet". */
  let colourReadRefused = false;
  if (colourLane.length > 0) {
    const [{ data: grantRows, error: grantErr }, { data: changeRows, error: changeErr }] =
      await Promise.all([
        supabase
          .from('event_colour_grants')
          .select('domain, is_active')
          .eq('event_id', eventId)
          .eq('vendor_id', ev.vendor_id),
        supabase
          .from('event_colour_changes')
          .select(
            'change_id, domain, target_kind, target_key, target_index, old_value, new_value, actor_kind, actor_label, vendor_id, created_at, reverted_at',
          )
          .eq('event_id', eventId)
          .eq('vendor_id', ev.vendor_id)
          .order('created_at', { ascending: false })
          .limit(12),
      ]);
    // ⚠ A REFUSED READ IS NOT "OFF" AND IS NOT "NO CHANGES YET". Both render
    // identically to the real thing — the couple would be shown a switch that
    // says Off for a supplier who can still write, and an empty log for a
    // supplier who has changed six colours. Logged rather than swallowed; the
    // card still renders, because hiding it would be a third wrong answer.
    if (grantErr) {
      logQueryError('VendorWorkspace.colourGrants', grantErr, { eventId }, 'graceful_degrade');
    }
    if (changeErr) {
      logQueryError('VendorWorkspace.colourChanges', changeErr, { eventId }, 'graceful_degrade');
    }
    colourReadRefused = Boolean(grantErr || changeErr);
    colourAccessOn = ((grantRows ?? []) as { is_active: boolean }[]).some((r) => r.is_active);
    colourChanges = (changeRows ?? []) as ColourChangeRow[];
  }

  // Service-scoped hero: package name is the service title; the category is the
  // fallback when this pick isn't tied to a locked package (manual/off-platform).
  const serviceTitle = packageHeader?.name ?? categoryLabel;
  const serviceDescription = packageHeader?.description ?? null;
  const attribution = `by ${displayName}`;

  // --------------------------------------------------------------------------
  // 🚫 REMOVED 2026-07-26 — "Setnayan as a vendor" order-and-pay (was: owner
  // directive 2026-06-04, interim).
  //
  // This page used to synthesise a `setnayan_service__{ev.category}` service_key
  // at RUNTIME and mount an InlineCheckoutDrawer against it, pricing the order
  // from a three-tier precedence whose LAST tier was `ev.total_cost_php` — a
  // number the COUPLE types into the Costing form below. That made it the third
  // instance of "a value the customer can edit decides what they are charged"
  // (after `events.event_type`/SEC-5 and the latent `events.estimated_pax`).
  //
  // The owner's ruling deletes the path outright rather than repricing it: every
  // in-app Setnayan service is sold from its OWN location — the suite
  // (/dashboard/[eventId]/suite) or its studio page — as an ordinary catalog SKU
  // with an admin-set price in `platform_retail_catalog_v2`. Monogram and Papic
  // already work that way.
  //
  // `event_vendors.total_cost_php` stays exactly where it is. It is the couple's
  // own BUDGET record, which is its real job; it simply stops being a price.
  //
  // The matching server resolver was removed from `lib/order-charge-authority.ts`
  // in the same change, so the key is inert on the POST path too.
  // --------------------------------------------------------------------------

  // "Paid so far" through the ONE paid rule (`lib/paid-to-vendor.ts`): the
  // summary's `paidTotal` already applies it (log wins, legacy
  // `deposit_paid_php` only with no logged payment). Only when the summary
  // itself could not be read does the page fall back — through the same rule,
  // never a bare read of the column (DEPOSIT-TRUTH, 2026-09-19).
  const paidSoFarPhp = vendorBudgetSummary
    ? vendorBudgetSummary.paidTotal
    : paidToVendorPhp([], ev.deposit_paid_php, ev.marketplace_vendor_id != null);
  const paidSoFarFormatted = paidSoFarPhp > 0 ? formatPHP(paidSoFarPhp) : null;
  // Nothing moves the status when a shop confirms the first payment: its own stamp says it (walk, 24 Dec 2026).
  // ✍️ Without a shop the logged payment says it, and books them here as everywhere else (`lib/booked-by-payment.ts`).
  const firstPaid = ev.marketplace_vendor_id ? ev.status === 'contracted' && Boolean(ev.deposit_acknowledged_at) : paidSoFarPhp > 0 && !left;
  const standing = firstPaid && ev.status !== 'delivered' && ev.status !== 'complete' ? 'deposit_paid' : ev.status;
  const stage = inferStage(standing);

  // 3-line total = Service + Transport + Food allowance (the Costing form).
  // `serviceCostNum` stays the HEADLINE: it is the value the Service price input
  // edits and the quote bridge compares against, so it must never carry a change.
  const serviceCostNum = Number(ev.total_cost_php ?? 0) || 0;
  const transportNum = Number(ev.transport_php ?? 0) || 0;
  const foodNum = Number(ev.food_allowance_php ?? 0) || 0;
  // The Total, though, is the agreed total NOW — the service price plus every
  // change agreed after the lock (owner 2026-09-11, "Show the total now"), from
  // the one rule the budget uses. This page is one of the two that also SHOWS
  // the change, as its own row between the inputs and the Total, so the sum on
  // screen still adds up. The lines come from the budget summary loaded above
  // (same rows, `is_change_delta` included); if that read failed there is
  // nothing to add and the Total is the service price, as it always was.
  const serviceNowNum =
    agreedTotalNow(ev.total_cost_php, vendorBudgetSummary?.lineItems ?? []) ?? 0;
  const changesSinceLockNum = serviceNowNum - serviceCostNum;
  const rolledTotalNum = serviceNowNum + transportNum + foodNum;

  // The head's price is the budget's own agreed total NOW (changes included), the same figure the ledger bills. A row a
  // package covers has no price of its own, so it reads the package's. The package and headline arms also stand in
  // when the summary could not be read; they add the same `changesSinceLockNum` the Costing row prints.
  const coveredByPackage = (vendorBudgetSummary?.vendor as { package_role?: string | null } | undefined)?.package_role === 'covered';
  const heroPriceFormatted = vendorBudgetSummary?.noAgreedTotal
    ? 'No agreed total yet'
    : vendorBudgetSummary && !ev.marketplace_vendor_id && !ev.event_vendor_package_id && !packageHeader && ev.total_cost_php == null && vendorBudgetSummary.itemizedTotal === 0 && vendorBudgetSummary.lineItems.length === 0
      ? 'No price set yet'
    : vendorBudgetSummary && !coveredByPackage && (vendorBudgetSummary.itemizedTotal !== 0 || !packageHeader)
      ? formatPHP(vendorBudgetSummary.itemizedTotal)
      : packageHeader?.priceCentavos
        ? formatCentavosPhp(packageHeader.priceCentavos + Math.round(changesSinceLockNum * 100))
        : // The summary read failed, so no change lines were loaded to add. An amount that was not read is a dash, never ₱0.
          serviceNowNum > 0 ? formatPHP(ev.total_cost_php) : null;

  // Conversation deep-link target
  const conversationHref = chatThread
    ? `/dashboard/${eventId}/messages/${chatThread.thread_id}`
    : `/dashboard/${eventId}/messages`;

  // --------------------------------------------------------------------------
  // Vendor-authored quote bridge (host-search improvement #1).
  //
  // ADVISORY ONLY. Scan recent VENDOR chat messages + the vendor's structured
  // proposals for a ₱ figure the couple can log into the Costing form with one
  // tap + an editable confirm modal. The detector never writes — the modal
  // posts to the existing updateVendorCosts. Every fetch is best-effort and
  // null-tolerant: a failure (or no thread / pre-migration table) simply means
  // no affordance shows.
  // --------------------------------------------------------------------------
  let chatQuoteAmounts: number[] = [];
  if (chatThread) {
    try {
      const { data: msgRows, error: msgRowsError } = await supabase
        .from('chat_messages')
        .select('sender_role, body, created_at')
        .eq('thread_id', chatThread.thread_id)
        .order('created_at', { ascending: false })
        .limit(20);
      // ⚠ A SWALLOW INSIDE A SWALLOW. This read is unbound AND sits in a try whose
      // catch resolves the amounts to []. Both arms make the same claim — that the
      // supplier quoted nothing in chat — by two different routes, and a quote the
      // couple was shown yesterday simply stops appearing.
      // 🔑 The fail-soft is defensible (a quote-detection helper must not take the
      // page down) but a DELIBERATE swallow still has to be visible.
      if (msgRowsError) {
        logQueryError('VendorWorkspacePage.msgRows', msgRowsError, { eventId }, 'graceful_degrade');
      }
      chatQuoteAmounts = detectAmountsFromVendorMessages(
        (msgRows ?? []) as Array<{
          sender_role: string | null;
          body: string | null;
          created_at: string | null;
        }>,
      );
    } catch {
      chatQuoteAmounts = [];
    }
  }
  const showChatQuoteChip = shouldOfferQuoteLog(chatQuoteAmounts, serviceCostNum);

  // Structured proposals the couple can SEE (sent/viewed/accepted — drafts
  // never cross RLS). Mirrors VendorProposalsCard's query so we only ever offer
  // a "Log as service price" action for a proposal already visible to them.
  let proposalCandidates: QuoteCandidate[] = [];
  // ➡ Next step: a sent quote nobody answered. null = the read was refused (the row then says nothing).
  let quoteToDecide: boolean | null = false;
  let acceptedQuotePhp: number | null = null;
  if (ev.marketplace_vendor_id) {
    try {
      const { data: propRows, error: propRowsError } = await supabase
        .from('vendor_proposals')
        .select('proposal_id, title, status, total_centavos, line_items')
        .eq('event_id', eventId)
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .in('status', ['sent', 'viewed', 'accepted'])
        .order('created_at', { ascending: false })
        .limit(3);
      // ⚠ the supplier's proposals. Refused, none are shown, so a quote awaiting the
      // ⚠ couple's answer is invisible to them.
      if (propRowsError) {
        logQueryError('VendorWorkspacePage.propRows', propRowsError, { eventId }, 'graceful_degrade');
        quoteToDecide = null;
      } else {
        const statuses = ((propRows ?? []) as Array<{ status: string | null }>).map((p) => p.status);
        quoteToDecide = !statuses.includes('accepted') && statuses.some((st) => st === 'sent' || st === 'viewed');
        const accepted = ((propRows ?? []) as Array<{ status: string | null; total_centavos: number | null }>).find(
          (p) => p.status === 'accepted',
        );
        acceptedQuotePhp = accepted?.total_centavos == null ? null : Number(accepted.total_centavos) / 100;
      }
      proposalCandidates = ((propRows ?? []) as Array<{
        proposal_id: string;
        title: string | null;
        total_centavos: number | null;
        line_items: ProposalLineItem[] | null;
      }>)
        .map((p) => {
          const split = splitProposalToCosting(p.total_centavos, p.line_items);
          return {
            id: p.proposal_id,
            label: p.title?.trim() || 'Quote',
            source: 'proposal' as const,
            servicePesos: split.servicePesos,
            transportPesos: split.transportPesos,
            foodPesos: split.foodPesos,
          };
        })
        // Only offer proposals that carry a real number to log.
        .filter(
          (c) => c.servicePesos + (c.transportPesos ?? 0) + (c.foodPesos ?? 0) > 0,
        );
    } catch {
      proposalCandidates = [];
      quoteToDecide = null;
    }
  }

  // The head's state and price, one rule (lib/supplier-page-head.ts).
  const headState = supplierHeadState(standing, awaitingSupplier);
  const beforeBooking = priceBeforeBooking({
    state: headState,
    acceptedQuotePhp,
    listPricePhp: serviceNowNum,
    listedPhp: vendorBudgetSummary?.itemizedTotal ?? 0,
    listedPer: vendorBudgetSummary?.vendorControlledItems.find((i) => i.source_kind === 'service')?.per,
  });
  const headPriceFormatted = beforeBooking
    ? `${beforeBooking.from ? 'From ' : ''}${formatPHP(beforeBooking.php)}${beforeBooking.per ? ` / ${beforeBooking.per}` : ''}`
    : heroPriceFormatted;

  // THE ACCEPTED QUOTE'S TERMS (owner, 2026-09-19: "i do not see the 3350
  // downpayment"). The quote's frozen payment schedule and its priced lines
  // had no reader on this page — the plan stepper reads
  // `event_vendor_payment_plan`, which is frozen from the SERVICE template and
  // is empty for a booking that locked through a quote. One read, one pure
  // rule (lib/accepted-quote-terms.ts) — the same rule `recordDeposit`
  // enforces as the minimum. A refused read is kept apart from "no quote":
  // `acceptedQuoteUnreadable` says so on the deposit card instead of silently
  // dropping the requested amount.
  let acceptedQuote: AcceptedQuoteTerms | null = null;
  let acceptedQuoteUnreadable = false;
  let acceptedQuoteEventDate: string | null = null;
  if (ev.marketplace_vendor_id) {
    const [{ data: aqRows, error: aqErr }, { data: aqEvent, error: aqEventErr }] = await Promise.all([
      supabase
        .from('vendor_proposals')
        .select(ACCEPTED_QUOTE_SELECT)
        .eq('event_id', eventId)
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .eq('status', 'accepted')
        .limit(1),
      eventRowOnce(supabase, eventId, EVENT_DAYS_COLUMNS, () => supabase.from('events').select(EVENT_DAYS_COLUMNS).eq('event_id', eventId).maybeSingle()),
    ]);
    if (aqErr) {
      logQueryError('VendorWorkspacePage.acceptedQuote', aqErr, { eventId }, 'graceful_degrade');
      acceptedQuoteUnreadable = true;
    }
    if (aqEventErr) {
      logQueryError('VendorWorkspacePage.acceptedQuoteEventDate', aqEventErr, { eventId }, 'graceful_degrade');
    }
    const aqDay = aqEvent as { event_date?: string | null; event_date_precision?: string | null } | null;
    acceptedQuoteEventDate = knownEventDay(aqDay?.event_date, aqDay?.event_date_precision);
    acceptedQuote = acceptedQuoteTerms((aqRows ?? []) as AcceptedQuoteRow[], acceptedQuoteEventDate);
  }
  // THE NEXT MONEY STEP (owner, 2026-09-20 — "Amount to pay"): which payment
  // is due now, from the one rule `moneyStep`. Read through the same helper
  // the chat quote card and the proposal page use.
  const bookedMoney = await readBookedMoney(supabase, {
    eventId,
    eventVendorId: ev.vendor_id,
    eventDate: acceptedQuoteEventDate,
    viewer: 'couple',
    otherName: displayName,
  });
  const itemizationDoor = paymentDoor({
    isMarketplaceVendor: Boolean(ev.marketplace_vendor_id),
    depositRecordedAt: ev.deposit_recorded_at,
    partOfPackage: bookedMoney.step.kind === 'part_of_package',
  });
  const showManualCosting = manualCostingEditorShown({
    isMarketplaceVendor: Boolean(ev.marketplace_vendor_id),
    acceptedQuote,
  });
  const scheduleSource = paymentScheduleSource({
    planStepCount: planProgress.steps?.length ?? null,
    planIsEstimate: Boolean(planProgress.isDefaultSeeded),
    acceptedQuote,
  });

  // Appointments (Relationship Workspace + Appointments, PR 12) — the two-sided
  // scheduler for THIS booked vendor. Only a connected (marketplace) vendor has
  // an "other side" to confirm, so the section is skipped for manual/off-platform
  // vendors (coordinated externally). One cheap reference read of the category →
  // meeting-type catalog + this (event, vendor) row set, both under couple RLS.
  let appointmentPresets: AppointmentTypePreset[] = [];
  let appointmentViews: AppointmentView[] = [];
  /** A7-23: a refused appointments read is not "No appointments yet" (that invites a duplicate booking). */
  let appointmentsReadRefused = false;
  if (ev.marketplace_vendor_id) {
    const apptCats = appointmentCategoriesFor([ev.category]);
    const [{ data: catalogRows, error: catalogRowsError }, { data: apptRows, error: apptRowsError }] = await Promise.all([
      supabase
        .from('appointment_type_catalog')
        .select('category, type, label, default_mode, default_duration_min, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('event_appointments')
        .select(
          'appointment_id, kind, type, custom_label, location, scheduled_at, duration_min, status, initiated_by, note, thread_id, room_created_at',
        )
        .eq('event_id', eventId)
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .order('created_at', { ascending: false }),
    ]);
    if (catalogRowsError) {
      logQueryError('VendorWorkspacePage.catalogRows', catalogRowsError, { event_id: eventId }, 'graceful_degrade');
    }
    if (apptRowsError) {
      logQueryError('VendorWorkspacePage.apptRows', apptRowsError, { event_id: eventId }, 'graceful_degrade');
      appointmentsReadRefused = true;
    }
    const catalog = (catalogRows ?? []) as Array<{
      category: string;
      type: string;
      label: string;
      default_mode: AppointmentKind;
      default_duration_min: number;
    }>;
    const typeLabels: Record<string, string> = {};
    for (const r of catalog) typeLabels[r.type] = r.label;
    appointmentPresets = catalog
      .filter((r) => apptCats.includes(r.category))
      .map((r) => ({
        type: r.type,
        label: r.label,
        default_mode: r.default_mode,
        default_duration_min: r.default_duration_min,
      }));
    appointmentViews = ((apptRows ?? []) as Array<Omit<AppointmentView, 'label'>>).map((a) => ({
      ...a,
      label: resolveAppointmentLabel(a, typeLabels),
    }));
  }

  // ------------------------------------------------------------------------
  // Section variables — each holds the EXACT JSX previously rendered inline in
  // the long-scroll return. Flag OFF renders them in the original order inside
  // the original wrappers (byte-identical); flag ON re-groups them into the
  // RelationshipTabShell tabs. Nothing INSIDE any section changed.
  // ------------------------------------------------------------------------

  const backNav = (
      <Link
        href={`/dashboard/${eventId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink/65 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to event home
      </Link>
  );

  // THE WAY BACK, once money is marked on it: Undo's own question (`lib/booking-cancel-refusal.ts`). `null` = the shop
  // answered "Not received", so the booking can go back and keep its record. A line of a package goes back with its
  // package, on the package's page.
  const moneyMoved = bookingMoneyMoved(ev);
  const hasWayBack = isHost && moneyMoved && (ev.status === 'contracted' || ev.status === 'deposit_paid') && Boolean(shopId) && !inPackage;
  const wayBack = hasWayBack ? await whyBookingNotTakenBack(supabase, eventId, { vendorId }, 'undo') : null;

  // CANCEL is offered only where the press would go through: to a host (`onlyTheyCancelABooking`), and by the server's own
  // question, logged payments included.
  const offersCancel = isHost && !moneyMoved && ev.status === 'contracted' && !reads && !inPackage;
  const cancelStands = offersCancel ? await whyBookingNotTakenBack(supabase, eventId, { vendorId }, 'remove') : null;

  // A booking with a confirmed payment ends by two people. A line of a package reads where its package stands and asks there.
  const endRead = shopId ? await readBookingEnd(supabase, { eventVendorId: vendorId, may: isHost }) : null;
  const endProps = endRead && {
    read: endRead,
    reader: { side: 'couple' as const, other: displayName, userId: user.id, mayAnswer: isHost, mayAsk: isHost },
    eventId,
    now: Date.now(),
  };
  const hasEnded = endRead !== null && bookingHasEnded(endRead);
  // ✍️ Without a shop nobody could agree, so a host ends it alone; the payment they logged stays.
  const mayLeave =
    isHost && !shopId && !left && !inPackage && headState === 'booked' && stage !== 'delivered' && Boolean(vendorBudgetSummary?.payments.some((p) => !p.payment_refused_at));
  const endUnread = Boolean(shopId) && !endRead && isHost && moneyMoved;

  const heroSection = (
      <section
        aria-labelledby="vendor-workspace-header"
        className="rounded-2xl border border-success-300/40 bg-success-50/40 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
              {categoryLabel}
            </p>
            <h1
              id="vendor-workspace-header"
              className="font-display text-2xl italic tracking-tight text-ink sm:text-3xl"
            >
              {serviceTitle}
            </h1>
            {serviceDescription ? (
              <p className="max-w-prose text-sm text-ink/70">{serviceDescription}</p>
            ) : null}

            {/* Vendor attribution — secondary line, small avatar */}
            <div className="flex items-center gap-2 pt-1">
              <div className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-ink/10 bg-cream">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xs text-ink/55 italic">
                    {shopInitials(displayName)}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink/65">
                {attribution}
                {marketplaceProfile?.location_city
                  ? ` · ${marketplaceProfile.location_city}`
                  : ''}
              </p>
            </div>
          </div>

          {/* PR-H · a green "Locked" over a supplier who has not answered is the
              single most misleading thing this page could say — it is the word
              the couple would quote back at us. */}
          {awaitingSupplier ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-100 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-warn-900">
              <Hourglass aria-hidden className="h-3 w-3" strokeWidth={2} />
              Asked
            </span>
          ) : headState === 'booked' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-100 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-success-800">
              <BookmarkCheck aria-hidden className="h-3 w-3" strokeWidth={2} />
              Booked
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center rounded-full bg-ink/5 px-2.5 py-1 text-xs text-ink/70">{left ? LEFT_WORDS.badge : hasEnded ? 'Booking ended' : 'Not booked yet'}</span>
          )}
        </div>

        {/* Money summary strip */}
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
              Price
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink">
              {moneyHidden ? HOSTS_ONLY : (headPriceFormatted ?? '—')}
            </dd>
            {!moneyHidden && guestFollowWords ? (
              <dd className="mt-0.5 text-xs text-ink/60" data-guest-follow="">
                {guestFollowWords}
              </dd>
            ) : null}
          </div>
          {/* CHAT-23 (walk 16 Nov 2026): "PAID SO FAR —" read as a figure nobody could find. A real ₱ amount or no
              line — the same `paidSoFarFormatted` as the Costing row (the one paid rule). Hosts-only still says so. */}
          {moneyHidden || paidSoFarFormatted ? (
            <div data-paid-so-far="">
              <dt className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
                Paid so far
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {moneyHidden ? HOSTS_ONLY : paidSoFarFormatted}
              </dd>
            </div>
          ) : null}
          {/* 🚪 ONLY THE CONTACT THE COUPLE TYPED THEMSELVES (owner 2026-09-10:
              "not to let them communicate outside the app"). A package lock
              COPIES the shop's own email and phone into this row
              (vendors/packages/actions.ts), so on a marketplace-linked row this
              cell would print a Setnayan shop's number — the door out the
              public page used to hold. Such a supplier is reached through the
              Conversation panel instead. An OFF-platform supplier has no
              in-app channel at all, so the couple's own note stays. */}
          {isOffPlatformSupplier(ev) && (ev.contact_email || ev.contact_phone) ? (
            <div className="col-span-2 sm:col-span-1">
              <dt className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
                Contact
              </dt>
              <dd className="mt-1 flex min-w-0 items-center gap-2 text-sm text-ink/80">
                <span className="truncate">{ev.contact_phone ?? ev.contact_email}</span>
                {/* 📋 Text is not selectable (owner 27 Nov 2026, R1): the contact is copied with a button. */}
                <CopyButton value={(ev.contact_phone ?? ev.contact_email) as string} label="Copy" />
              </dd>
            </div>
          ) : null}
        </dl>

        {endProps ? <div className="mt-5 empty:hidden"><CoupleBookingEndPanel {...endProps} /></div> : null}
        {endUnread ? <p role="status" className="mt-5 text-sn-base text-ink/80">{BOOKING_END_WORDS.unread}</p> : null}

        {left && isHost ? (
          <div className="mt-5 space-y-2" data-hosts-left="">
            <p className="text-sn-base text-ink/80">{LEFT_WORDS.kept(paidSoFarPhp)}</p>
            <StillHaveSupplierButton eventId={eventId} vendorId={vendorId} vendorName={displayName} />
          </div>
        ) : null}

        {isHost && isCoordinatorTrade([ev.category]) && headState !== 'booked' ? (
          <SeatsStillStand eventId={eventId} booking={{ vendor_id: vendorId, vendor_name: ev.vendor_name, contact_email: ev.contact_email }} ended={left || hasEnded} />
        ) : null}

        {/* Action row — All services + (cancel | dispute) per status. */}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href={`/dashboard/${eventId}/vendors`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-ink/15 bg-cream px-3 py-2 text-xs font-medium text-ink/70 transition-colors hover:border-ink/30 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            All services
          </Link>
          {/* The package's page is the hosts' own: what is in it, its total, and taking it back. */}
          {isHost && packageBooked && ev.event_vendor_package_id ? (
            <Link
              href={routes.dashboard.vendors.packages.detail(eventId, ev.event_vendor_package_id)}
              className={`${actionButtonClass('neutral', { quiet: true })} !h-11`}
            >
              See the package
            </Link>
          ) : null}
          {/* Cancel / dispute. The `!isSetnayanService &&` guard that used to
              wrap this was dropped 2026-07-26: it existed to hide "cancel this
              booking" / "raise a dispute" on a service Setnayan itself provided
              (you don't dispute your own platform). With the first-party path
              gone, this page is always a third-party vendor relationship, so the
              affordance is always the right one. */}
          {(() => {
            if (mayLeave) return <LeaveSupplierButton eventId={eventId} vendorId={vendorId} vendorName={displayName} paidPhp={paidSoFarPhp} />;
            // The SAME helper cancelBookingAsHost gates on — so a recorded
            // deposit (deposit_recorded_at, no deposit_paid_php) offers the
            // dispute, never a "Cancel booking" the server can only refuse.
            if (moneyMoved) {
              // The way back and the report are the hosts' own; anybody else reads the page.
              if (!isHost) return null;
              const report = <DisputeLinkButton eventId={eventId} vendorId={vendorId} variant="cta" />;
              if (wayBack?.way === 'answer' || wayBack?.way === 'budget') return <CancelRefusalNote eventId={eventId} vendorId={vendorId} refusal={wayBack} />;
              if (!hasWayBack || wayBack) return report;
              return (
                <ChangePickButton eventId={eventId} vendorId={vendorId} className={actionButtonClass('neutral', { quiet: true })}>
                  {report}
                </ChangePickButton>
              );
            }
            // A line of a booked package goes with its package: "See the package" stands above.
            if (cancelStands) {
              // While an ask to end it waits, the panel above says how it goes on; the report stays.
              const endAsked = endRead?.ask?.state === 'open' && cancelStands.way === 'dispute';
              if (!endAsked) return <CancelRefusalNote eventId={eventId} vendorId={vendorId} refusal={cancelStands} />;
              return <DisputeLinkButton eventId={eventId} vendorId={vendorId} variant="cta" />;
            }
            if (offersCancel) {
              return (
                <CancelBookingButton
                  eventId={eventId}
                  vendorId={ev.vendor_id}
                  vendorName={displayName}
                  hasShop={Boolean(ev.marketplace_vendor_id)}
                  redirectToHomeOnSuccess
                  variant="cta"
                />
              );
            }
            // An ended booking that was paid keeps its report, however the payment was written down.
            return hasEnded && isHost ? <DisputeLinkButton eventId={eventId} vendorId={vendorId} variant="cta" /> : null;
          })()}
          {endProps?.read.mayAsk && !inPackage ? <CoupleEndAskDoor {...endProps} /> : null}
        </div>
      </section>
  );

  // The manual-vendor fallback below fires only when the package contributed NO
  // lines at all — the same condition as before the two lists were split apart.
  const hasPackageLines =
    packageIncludedItems.length + packageAddOnItems.length > 0;

  // DIY parity (2026-06-11): "also covers" for the host-authored links on a
  // manual vendor. 🔑 THE SUPPLIERS PAGE'S OWN ROWS (owner 2026-10-20, "we do
  // not have the categories synced properly"): `readCoverCatalog` runs the same
  // `buildShortlistFolders` call the page draws its rows with, so Food Truck,
  // Food Cart, Massage Chair … can be ticked here as on the card sheet. The
  // booking's own row is said under the dropdown, locked (owner 2026-09-20:
  // "so they can pick all categories" — it states the fact, it cannot be
  // switched off into a lie). Only read when the editor below renders.
  const showsHostEditor = !hasPackageLines && isOffPlatformSupplier(ev);
  const [coverRead, claimAsk] = showsHostEditor
    ? await Promise.all([readCoverCatalog(eventId), hasClaimAsk(supabase, eventId, ev.vendor_id)])
    : [null, false];
  const coverCatalog = coverRead?.ok ? coverRead.catalog : undefined;
  // The row the card is drawn under — a moved supplier's `category_key` when
  // the enum cannot name it (Food Truck), so the locked row and the Suppliers
  // page say the same thing.
  const ownTile = homeTileForRow(ev);
  const ownCoverLabel =
    coverCatalog?.flatMap((f) => f.options).find((o) => o.tile === ownTile)?.label ??
    VENDOR_CATEGORY_LABEL[ev.category as VendorCategory] ??
    'Their own category';


  const includedSection =
      packageIncludedItems.length > 0 ? (
        <section
          aria-labelledby="included-heading"
          className="rounded-2xl border border-ink/10 bg-raised/60 p-5 sm:p-6"
        >
          <h2
            id="included-heading"
            className="mb-3 flex items-center gap-2 font-display text-lg italic text-ink"
          >
            <PackageIcon aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
            What&apos;s included
          </h2>
          <ul className="space-y-2">
            {packageIncludedItems.map((it) => (
              <li
                key={it.item_id}
                className="flex items-start gap-2 text-sm text-ink/80"
              >
                {/* One list, one meaning: every line here IS being delivered.
                    The dimmed-tick + " (optional add-on)" variant is gone —
                    add-ons have their own section below, and its heading
                    carries what the inline suffix used to have to. */}
                <CheckCircle2
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 text-terracotta"
                  strokeWidth={1.75}
                />
                <span>{it.service_description}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : showsHostEditor && reads ? (
        (ev.host_inclusions ?? []).length > 0 ? (
          <section aria-labelledby="included-heading">
            <h2 id="included-heading" className="mb-1 mt-[18px] text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
              What’s included
            </h2>
            <ul className="space-y-1 text-sn-lg text-ink">
              {(ev.host_inclusions ?? []).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        ) : null
      ) : showsHostEditor ? (
        /* DIY parity (owner doctrine 2026-06-11): an off-platform supplier has
           no vendor-authored package, so the HOST describes the order — what's
           included + which other plan categories it covers. The covers links
           flow to the Shortlist card chips + Compare inclusions.

           ⚠ THIS ALSO DEMANDED `manual_vendor_id IS NOT NULL` until 2026-09-03,
           the same wrong half that broke the invite gate — so for the 43 of 45
           production suppliers carrying both ids NULL this editor was NEVER
           RENDERED, and the couple had no way to describe a supplier only they
           can describe. A different question from the invite ("may the host
           author this?"), the same fact underneath it. */
        <HostServiceDetails
          eventId={eventId}
          vendorId={ev.vendor_id}
          displayName={displayName}
          initialInclusions={ev.host_inclusions ?? []}
          initialCovers={ev.covers_plan_groups ?? []}
          category={ev.category}
          homeTile={ownTile}
          claimAsk={claimAsk}
          ownLabel={ownCoverLabel}
          catalog={coverCatalog}
        />
      ) : null;

  /* The couple's own contact card for a self-added supplier — the contact
     person and number they typed (never rendered anywhere until 2026-09-20)
     plus the address, which is REQUIRED for the two categories that are a
     place. Sits beside the inclusions editor on Details: both are "what only
     the couple can tell us about this supplier". */
  const selfAddedContactSection = selfAdded && manualContactRes?.error ? (
    // A7-22: a refused contact read draws no form — a blank card's Save would write the empty address over the stored one.
    <ReadRefusedNotice what="their contact details" />
  ) : selfAdded && reads ? (
    (() => {
      const lines = [
        manualContact?.contact_person,
        manualContact?.contact_number,
        manualContact?.address,
        manualContact?.payment_method_note,
      ].filter((v): v is string => Boolean(v?.trim()));
      return lines.length > 0 ? (
        <section aria-label="Their contact details" className="space-y-1 text-sn-lg text-ink">
          {lines.map((line, i) => (
            <p key={i} className="whitespace-pre-line">{line}</p>
          ))}
        </section>
      ) : null;
    })()
  ) : selfAdded ? (
    <SelfAddedContactCard
      eventId={eventId}
      vendorId={ev.vendor_id}
      displayName={displayName}
      contactPerson={manualContact?.contact_person ?? null}
      contactNumber={manualContact?.contact_number ?? null}
      initialAddress={manualContact?.address ?? null}
      initialPaymentMethodNote={manualContact?.payment_method_note ?? null}
      addressRequired={manualVendorNeedsAddress(ev.category)}
      hasContactCard={Boolean(ev.manual_vendor_id)}
    />
  ) : null;

  /* The vendor's optional add-ons on this package, in their OWN labelled
     section — never folded into "What's included", never hidden. On a
     service-detail view "what else this vendor offers on this package" is live,
     useful context, and the owner's design models the couple side as
     Included · add-ons · requests.

     The copy names the STATUS and stops there: no CTA, because there is no
     purchase path for add-ons yet and an invitation would promise something the
     product cannot deliver; and no peso figure, because
     `replacement_value_centavos` is a replacement VALUE and printing one beside
     a line that was never billed reads as a charge.

     No count in the heading — no heading on this page carries one. */
  const addOnsSection =
      packageAddOnItems.length > 0 ? (
        <section
          aria-labelledby="add-ons-heading"
          className="rounded-2xl border border-ink/10 bg-cream/40 p-5 sm:p-6"
        >
          <h2
            id="add-ons-heading"
            className="mb-2 flex items-center gap-2 font-display text-lg italic text-ink"
          >
            <Circle aria-hidden className="h-4 w-4 text-ink/40" strokeWidth={1.75} />
            Not included
          </h2>
          <p className="mb-3 text-xs text-ink/55">
            Optional extras {displayName} offers on this package. They
            weren&apos;t part of what you booked, and nothing was charged for
            them.
          </p>
          <ul className="space-y-2">
            {packageAddOnItems.map((it) => (
              <li
                key={it.item_id}
                className="flex items-start gap-2 text-sm text-ink/70"
              >
                <Circle
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 text-ink/30"
                  strokeWidth={1.75}
                />
                <span>{it.service_description}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null;

  /* 🧾 THE COUPLE'S CHOICES — picks and extra hours, itemised from the lock
     snapshot. This is the half of the booking the vendor could not see: the
     locked total already contained these charges, and nothing on any surface
     named them. Extra hours especially — the vendor is owed time here.

     Amounts ARE printed, unlike the add-ons section above, and the reason is
     the opposite one: these were charged. A ₱0 pick still shows, because a
     choice the vendor must honour is delivery information whether or not it
     cost anything. */
  const choicesSection =
      packageChoiceLines.length > 0 ? (
        <section
          aria-labelledby="choices-heading"
          className="rounded-2xl border border-ink/10 bg-cream/40 p-5 sm:p-6"
        >
          <h2
            id="choices-heading"
            className="mb-2 flex items-center gap-2 font-display text-lg italic text-ink"
          >
            <Circle aria-hidden className="h-4 w-4 text-ink/40" strokeWidth={1.75} />
            Their choices
          </h2>
          <p className="mb-3 text-xs text-ink/55">
            What was picked when this package was booked, at the prices agreed
            then. These are part of the booked total.
          </p>
          <ul className="space-y-2">
            {packageChoiceLines.map((line) => (
              <li
                key={line.key}
                className="flex items-start justify-between gap-3 text-sm text-ink/75"
              >
                <span className="min-w-0 flex-1">
                  {line.label}
                  {line.detail ? (
                    <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-ink/45">
                      {line.detail}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-mono text-xs text-ink/70">
                  {moneyHidden
                    ? HOSTS_ONLY
                    : line.amountCentavos > 0
                      ? `+${formatCentavosPhp(line.amountCentavos)}`
                      : 'Included'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null;

  // 📐 THE PAYMENT PAGE THROUGH THE DESIGN TEMPLATE (owner-approved 2026-11-14,
  // `design_template_sheet_2026-11-14_fable.html` › "Supplier Payment · now → after"; owner: "the pages do not present
  // properly", "it looks dull and pale"). It opens on what the couple came to do — the amount, big, on the warm
  // surface, with ONE terracotta Pay and "Record payment" as the second button (`DepositReservation`). Then the
  // schedule as plain rows with bold, normal-font money; progress as one line; and each other part (refunds, terms,
  // changes, handover, shot list, itemization) as its own section of plain rows, in the same order, when it exists.
  // No card inside a card; no typewriter money; no 11 px words at half strength. Every fact and action is kept.
  const scheduleTotalCentavos =
    scheduleSource === 'quote' && acceptedQuote
      ? acceptedQuote.schedule.reduce((sum, r) => sum + r.amountCentavos, 0)
      : null;
  // R10 · booked = the row is at-or-past `contracted` (`inferStage` reads exactly CONFIRMED_VENDOR_STATUSES) — the
  // same rule the Budget and `moneyStep` use. An accepted quote alone is not a booking.
  const quoteSchedule = quoteScheduleFrame(stage !== null, displayName);
  // R12 · an unbooked quote's rows are terms, not debts — no "that day has already passed" on them.
  const quoteBooked = stage !== null;
  const itemization = vendorBudgetSummary ? (
    <VendorItemizationCard
      summary={vendorBudgetSummary}
      eventId={eventId}
      variant="embed"
      vendorName={displayName}
      directPayMethods={directPayMethods}
      directPayState={directPayState}
      installments={paymentPlan}
      acceptedQuoteLines={acceptedQuote?.lines ?? null}
      acceptedQuoteTotalCentavos={acceptedQuote?.totalCentavos ?? null}
      paymentDoor={itemizationDoor}
      // Its lines and payments are the hosts' to write; everybody else reads them.
      // Hosts who left them have nothing more to agree on or to add either.
      readOnly={!isHost || left}
      booked={stage !== null}
      ended={left || hasEnded}
    />
  ) : null;
  // 🤝 Registered after the event: the card says one line; no asks, no schedule, no progress to pay through.
  const paymentsNotTracked = bookedMoney.step.kind === 'not_tracked';
  // 📦 The package settles this price, as an accepted quote does; the host's other costs stay theirs to type.
  const packagePrice = packagePriceOf({
    packageRole: ev.package_role,
    fromShop: Boolean(ev.marketplace_vendor_id),
    packageStatus,
    lockRequestState: ev.lock_request_state,
  });
  // 🤝 Nobody types over a price the package or the two of them settled.
  const priceIsFixed = packagePrice !== null || priceStands !== false;
  // 📦 A line of a booked package: paid on its main line, which only a host is led to.
  const paidOnMainLine = bookedMoney.step.kind === 'part_of_package' ? bookedMoney.step.part : null;
  const statusSection = (
      <section id="payments" aria-label="Payment" className="space-y-1">
        <PaymentAsksCard
          vendorName={displayName}
          measured={paymentsNotTracked || paymentAsks.measured}
          asks={asksStillOpen(paymentsNotTracked ? [] : paymentAsks.rows, bookedMoney.counted ?? []).map(({ row: a, left }) => ({
            askId: a.ask_id,
            // PostgREST returns NUMERIC as a STRING, and `Number(null)` is 0 —
            // which would print "₱0", a real-looking figure for a value we do
            // not have. Unreadable becomes null and renders an em dash.
            amountPhp: left === null ? null : left / 100,
            ofPhp: left === null || left === Math.round(Number(a.amount_php) * 100) ? null : Number(a.amount_php),
            note: a.note,
            dueDate: a.due_date,
            createdAt: a.created_at,
          }))}
        />
        {/* The hosts left them: the card's way on, "log the payment and they count as booked", isn't true any more. What was
            paid is listed below. */}
        {left ? null : (
          <DepositReservation
            eventId={eventId}
            vendorId={ev.vendor_id}
            vendorName={displayName}
            depositRecordedAt={bookedMoney.deposit ? bookedMoney.deposit.recordedAt : ev.deposit_recorded_at}
            depositAcknowledgedAt={ev.deposit_acknowledged_at}
            dayHeld={bookedMoney.deposit?.dayHeld === true}
            dayChosen={bookedMoney.deposit?.dayChosen !== false}
            mayPay={isHost}
            noShop={!ev.marketplace_vendor_id}
            depositProofUrl={depositProofUrl}
            depositDeclinedAt={depositRefusal?.declinedAt ?? null}
            depositDeclineReason={depositRefusal?.reason ?? null}
            depositDisputeNote={depositRefusal?.settlementNote ?? null}
            payMethods={directPayMethods}
            payMethodsState={directPayState}
            requestedFirstPaymentCentavos={acceptedQuote?.firstPaymentCentavos ?? null}
            requestedFirstPaymentSentence={firstPaymentSentence(acceptedQuote)}
            requestedTermsUnreadable={acceptedQuoteUnreadable}
            asked={bookedMoney.asked}
            askOpen={ev.marketplace_vendor_id && paymentAsks.measured ? paymentAsks.rows.length > 0 : undefined}
            step={bookedMoney.step}
            planShown={scheduleSource === 'plan'}
            mainLineHref={isHost && paidOnMainLine?.main ? depositStepHref(eventId, paidOnMainLine.main.vendorId) : null}
            history={bookedMoney.history}
            logInSheet
          />
        )}

        {/*
          THE ACCEPTED QUOTE'S SCHEDULE — what is owed and when, from the quote the couple accepted. Drawn only when
          no real per-booking plan exists (`paymentScheduleSource`), so one booking never shows two schedules with two
          different amounts.
        */}
        {!paymentsNotTracked && !paidOnMainLine && scheduleSource === 'quote' && acceptedQuote ? (
          <TemplateSection
            label={quoteSchedule.label}
            right={scheduleTotalCentavos !== null ? <b className={TEMPLATE_MONEY}>Total {pesoFromCentavos(scheduleTotalCentavos)}</b> : undefined}
            tip={quoteSchedule.tip}
            data="schedule"
          >
            {quoteSchedule.line ? (
              <p className={`${TEMPLATE_SUBLINE} pb-2`} data-schedule-not-owed="">
                {quoteSchedule.line}
              </p>
            ) : null}
            <TemplateRows label="Payment schedule">
              {acceptedQuote.schedule.map((row, i) => (
                <TemplateRow
                  key={`${i}-${row.label}`}
                  title={row.label}
                  line={`Due ${scheduleDueText(row, manilaToday(), quoteBooked)}`}
                  right={<b className={`text-[15px] ${TEMPLATE_MONEY}`}>{pesoFromCentavos(row.amountCentavos)}</b>}
                />
              ))}
              {acceptedQuote.datesWait ? <p className={TEMPLATE_SUBLINE} data-dates-wait="">{acceptedQuote.datesWait}</p> : null}
              {acceptedQuote.publicId ? (
                <TemplateRow href={`/proposals/${acceptedQuote.publicId}`} title={isHost ? 'The quote you accepted' : 'The accepted quote'} data="accepted-quote" />
              ) : null}
            </TemplateRows>
          </TemplateSection>
        ) : null}

        {/*
          Payment plan PROGRESS STEPPER (Phase 2 PR-D). When the booked service carried a payment schedule,
          finalizeVendor froze it into a per-booking plan at lock; the stepper folds those installments with the
          couple's logged payments into per-installment states (due → pending → paid) and crowns the list with a
          "cleared" banner once the vendor settles the whole plan. A locked-but-no-schedule booking ([] steps) still
          renders the banner once cleared.
        */}
        {!paymentsNotTracked &&
        !left &&
        scheduleSource !== 'quote' &&
        planProgress.steps !== null &&
        (planProgress.steps.length > 0 || planProgress.clearedAt) ? (
          <TemplateSection
            label={`Payment plan${planProgress.isDefaultSeeded ? ' (estimated)' : ''}`}
            tip={
              planProgress.steps.length > 0
                ? !ev.marketplace_vendor_id
                  ? planProgress.isDefaultSeeded
                    ? 'A typical 50/50 split. Change it in your record.'
                    : 'Your record of what you agreed.'
                  : planProgress.isDefaultSeeded
                  ? `${displayName} hasn’t set payment terms yet, so this is a typical 50/50 estimate. Confirm the amounts and dates with ${displayName} before paying.`
                  : `${displayName} set up this plan. Pay each payment using the methods above; ${displayName} confirms each as received.`
                : undefined
            }
            data="plan"
          >
            <PaymentPlanStepper steps={planProgress.steps} clearedAt={planProgress.clearedAt} stayedSeqs={planProgress.stayedSeqs} />
          </TemplateSection>
        ) : null}

        {/* Order & payment status — 3 truthful stages, as ONE line (the frame's "Progress"). */}
        {paymentsNotTracked || left ? null : (
        <TemplateSection label="Progress" data="progress">
          <ol aria-label="Order and payment status" className="flex min-h-11 flex-wrap items-center gap-x-1.5 text-[14px]">
            {STAGE_ORDER.map((st, idx) => {
              const reached = stage !== null && STAGE_ORDER.indexOf(stage) >= idx;
              return (
                <li
                  key={st}
                  aria-current={stage === st ? 'step' : undefined}
                  className={reached ? 'font-semibold text-ink' : 'text-[color:var(--m-slate-2)]'}
                >
                  {reached ? <CheckCircle2 aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" style={{ color: 'rgb(var(--color-ok))' }} strokeWidth={2} /> : null}
                  {STAGE_LABEL[st]}
                  {/* The dash ends the step before it: at 360 px the last step wrapped as "— Delivered". */}
                  {idx < STAGE_ORDER.length - 1 ? <span aria-hidden className="ml-1.5 text-[color:var(--m-slate-2)]">—</span> : null}
                </li>
              );
            })}
          </ol>
          {stage === null ? (
            <p className={TEMPLATE_SUBLINE}>No payment progress recorded yet.{isHost && !hasEnded ? ' Log a payment above as money moves.' : null}</p>
          ) : null}
        </TemplateSection>
        )}

        {/* 💸 B2-E: refunds this supplier recorded giving you — beside your payments, in their words. */}
        {!supplierRefunds.measured ? (
          <TemplateFail data="workspace-refunds-unread">
            <span data-workspace-refunds-unread="">Refunds from {displayName} couldn&rsquo;t load just now. Refresh to try again.</span>
          </TemplateFail>
        ) : supplierRefunds.rows.length > 0 ? (
          <TemplateSection
            label={`Refunds from ${displayName}`}
            right={<b className={TEMPLATE_MONEY}>₱{refundedTotalPhp(supplierRefunds.rows).toLocaleString('en-PH')}</b>}
            tip={`${displayName} recorded giving this back to you. Paid amounts above are what you sent; this is what came back.`}
            data="refunds"
          >
            <div data-workspace-refunds={supplierRefunds.rows.length}>
              <TemplateRows label="Refunds">
                {supplierRefunds.rows.map((r) => (
                  <TemplateRow
                    key={r.refundId}
                    data={`workspace-refund-${r.refundId}`}
                    title={r.reason}
                    line={refundDayWords(r.refundedOn)}
                    right={<b className={`text-[15px] ${TEMPLATE_MONEY}`}>₱{r.amountPhp.toLocaleString('en-PH')}</b>}
                  />
                ))}
              </TemplateRows>
            </div>
          </TemplateSection>
        ) : null}

        {/*
          No-Show Downpayment Protection — the frozen reservation terms the couple acknowledged at lock, rendered
          read-only beside the plan. Only shows when the booking locked under a protected downpayment policy.
        */}
        {policyAck ? <ReservationTermsAck ack={policyAck} vendorName={displayName} /> : null}

        {left && changeOrders.length === 0 ? null : <ChatReadOnly value={!isHost || left}>
          <ChangeOrderTrail
            eventId={eventId}
            vendorId={ev.vendor_id}
            vendorName={displayName}
            changeOrders={changeOrders}
            readFailed={Boolean(changeOrderRowsError)}
            floor={changeFloor}
            totalNowPhp={vendorBudgetSummary ? rolledTotalNum : null}
            chatHref={chatThread ? routes.dashboard.messages.detail(eventId, chatThread.thread_id) : null}
            noShop={!ev.marketplace_vendor_id}
          />
        </ChatReadOnly>}

        {/* 📦 The Delivery Handover moved to Files (walk 13 Nov 2026, F-W1-71) — see `pickedBodies.files`. */}

        {/*
          DAY-10 · Shot list — the supplier's must-get shots from their day-of
          console, read-only, with what has been captured so far.
        */}
        {shotList ? (
          <ShotListCard vendorName={displayName} category={ev.category} list={shotList} />
        ) : null}
        {/* 👀 The supplier's checklists — the ticks, as they tick them (owner 23 Nov 2026). */}
        {checklists ? <SupplierChecklistsCard vendorName={displayName} read={checklists} /> : null}

        {itemization ? (
          itemization
        ) : !isHost || left ? (
          <TemplateEmpty data="milestones">No payment milestones added yet.</TemplateEmpty>
        ) : (
          <TemplateEmpty data="milestones">
            No payment milestones added yet. Add a line item or log a payment as money moves to {displayName}.
          </TemplateEmpty>
        )}
      </section>
  );

  const conversationSection = (
        <section
          id="conversation"
          aria-labelledby="conversation-heading"
          className="space-y-3 rounded-xl border border-ink/10 bg-cream/60 p-5"
        >
          <header className="flex items-center justify-between gap-3">
            <h2
              id="conversation-heading"
              className="flex items-center gap-2 text-sm font-semibold text-ink"
            >
              <MessageCircle
                aria-hidden
                className="h-4 w-4 text-terracotta"
                strokeWidth={1.75}
              />
              Conversation
            </h2>
          </header>

          {ev.marketplace_vendor_id ? (
            chatThread ? (
              <>
                <p className="text-xs text-ink/65">
                  Your thread with {displayName} stays here. Open the full
                  conversation to read older messages or reply.
                </p>
                <Link
                  href={conversationHref}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-terracotta/30 bg-cream px-3 py-2 text-xs font-medium text-terracotta-700 transition-colors hover:bg-terracotta/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                >
                  Open chat thread
                </Link>
              </>
            ) : (
              <>
                {/* 🔴 THIS TOLD THE COUPLE TO SEND THE FIRST NOTE AND THEN SENT
                    THEM WHERE THEY COULD NOT. The link went to the conversation
                    list, where starting one means typing an email address the
                    couple has never been shown. This branch already KNOWS the
                    supplier is on Setnayan (`ev.marketplace_vendor_id`) and
                    that no thread exists yet — which is exactly the shipped
                    button's job: it resolves or creates the thread and lands on
                    it. Dedupes on the chat_threads UNIQUE(event_id,
                    vendor_profile_id) index, so it can never make a second. */}
                <p className="text-xs text-ink/65">
                  {reads ? <>There is no chat with {displayName} yet.</> : <>You haven&rsquo;t started a chat with {displayName} yet.</>}
                </p>
                {reads ? null : <ContactShortlistVendorButton
                  eventId={eventId}
                  vendorId={ev.vendor_id}
                  openOnly={Boolean(ev.event_vendor_package_id)}
                  label="Send the first note"
                  pendingLabel="Opening…"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-terracotta/30 bg-cream px-3 py-2 text-xs font-medium text-terracotta-700 transition-colors hover:bg-terracotta/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta disabled:opacity-60"
                />}
              </>
            )
          ) : (
            <p className="text-xs text-ink/55">
              This supplier isn&rsquo;t connected to a Setnayan profile, so chat
              isn&rsquo;t available here. Reach out using the contact details
              above.
            </p>
          )}
        </section>
  );

  /* 🔑 A BOOKED PLANNER GETS THE PROMOTE CARD, NOT A COLOUR SWITCH (Hosts fold,
     owner 2026-09-30). A coordinator holds SEVERAL colour domains keyed to the
     person, which one per-booking switch cannot express — this card used to
     send the couple to the Hosts page for them. That page's "Promote your
     coordinator" now lives here, on the booking it is about, with the
     planner's grants and colour domains inside it. */
  const colourAccessSection = !runsEvent ? null : ev.category === 'planner_coordinator' ? (
    <PromoteCoordinatorCard
      eventId={eventId}
      vendor={{
        vendor_id: ev.vendor_id,
        vendor_name: ev.vendor_name,
        contact_email: ev.contact_email,
        marketplace_vendor_id: ev.marketplace_vendor_id,
        booked: headState === 'booked' || (isBookedStatus(ev.status) && !left),
      }}
      flash={{
        invite_sent: search.invite_sent,
        invite_error: search.invite_error,
        invite_revoked: search.invite_revoked,
        grant_updated: search.grant_updated,
        host_removed: search.host_removed,
        token: search.token,
      }}
    />
  ) : colourReadRefused ? (
    <ReadRefusedNotice what="what this supplier may change in your colours" />
  ) : (
    <ColourAccessCard
      vendorId={ev.vendor_id}
      displayName={displayName}
      /* The prototype reads "Florist · booked for your reception". The half
         after the dot is not derivable — a booking records no ceremony-vs-
         reception scope — so it says the true thing instead of the specific
         one. Inventing "reception" would be wrong for every ceremony-only
         supplier on the platform. */
      tradeLine={stage === null ? categoryLabel : `${categoryLabel} · booked for this event`}
      lane={colourLane}
      isOn={colourAccessOn}
      changes={colourChanges}
      /* `.bind` rather than an inline closure: a Server Action passed to a
         client component has to be an action reference, and binding the
         eventId keeps the client's call signature to the two things it
         actually knows. */
      setAccessAction={setVendorColourAccess.bind(null, eventId)}
      rejectAction={rejectColourChange.bind(null, eventId)}
    />
  );

  const documentsSection = (
        <section
          id="documents"
          aria-labelledby="documents-heading"
          className="space-y-3 rounded-xl border border-ink/10 bg-cream/60 p-5"
        >
          <header className="flex items-center justify-between gap-3">
            <h2
              id="documents-heading"
              className="flex items-center gap-2 text-sm font-semibold text-ink"
            >
              <FileText
                aria-hidden
                className="h-4 w-4 text-terracotta"
                strokeWidth={1.75}
              />
              Documents
            </h2>
            <div className="flex items-center gap-2">
              {/* Derived contract indicator (2026-06-22) — shows this booking's
                  contract status at a glance, linking to the contract. */}
              {contractsMeasured ? (
              <span
                className={[
                  'inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]',
                  contractState === 'signed'
                    ? 'bg-success-100 text-success-800'
                    : contractState === 'awaiting'
                      ? 'bg-success-50 text-success-700'
                      : 'bg-ink/10 text-ink/60',
                ].join(' ')}
              >
                {bookingContractStateLabel(contractState)}
              </span>
              ) : null}
              <Link
                href={`/dashboard/${eventId}/contracts`}
                className="inline-flex min-h-11 items-center gap-1 text-[11px] font-medium text-terracotta-700 hover:text-terracotta-800"
              >
                {reads ? null : <Upload aria-hidden className="h-3 w-3" strokeWidth={2} />}
                {reads ? 'Open' : 'Manage'}
              </Link>
            </div>
          </header>

          {!ev.marketplace_vendor_id ? (
            <p className="text-xs text-ink/55">
              Documents flow through the marketplace profile. This supplier
              isn&rsquo;t connected yet, so files aren&rsquo;t available here.
            </p>
          ) : !contractsMeasured ? (
            <p role="status" className="text-xs text-warn-800">
              Couldn&rsquo;t load contracts just now &mdash; that does not mean there are none.
            </p>
          ) : contracts.length === 0 ? (
            /* One line and one door (C18e; owner R3, 27 Nov 2026 "a fixed app, not an app with guidelines"): the same
               empty state the Contracts page draws. Couples can't upload contracts, so the door is the chat. */
            <ContractsEmptyState message="No contracts yet." action={{ href: conversationHref, label: 'Open chat' }} />
          ) : (
            <ul className="space-y-2">
              {contracts.map((c) => {
                const fileHref = contractHrefs.get(c.contract_id) ?? null;
                return (
                <li
                  key={c.contract_id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-ink/10 bg-cream/80 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    {fileHref ? (
                      <a
                        href={fileHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-sm font-medium text-ink hover:text-terracotta-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
                      >
                        {c.title}
                      </a>
                    ) : (
                      <span className="block truncate text-sm font-medium text-ink/70">
                        {c.title}
                      </span>
                    )}
                    <p className="text-[10px] text-ink/55">
                      Uploaded {formatPaymentDate(c.created_at)}
                    </p>
                  </div>
                  <span
                    className={[
                      'shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]',
                      c.status === 'fully_signed'
                        ? 'bg-success-100 text-success-800'
                        : c.status === 'cancelled'
                          ? 'bg-danger-100 text-danger-800'
                          : 'bg-success-50 text-success-700',
                    ].join(' ')}
                  >
                    {c.status === 'sent_for_signature'
                      ? 'Available'
                      : c.status.replace(/_/g, ' ')}
                  </span>
                </li>
                );
              })}
            </ul>
          )}
        </section>
  );

  // 🔒 What a coordinator without Budget & payments reads where the quote and the payments would be.
  const hostsOnlyPanel = (
        <section
          aria-label="Price and payments"
          data-money-hosts-only=""
          className="border-t border-ink/10 pt-4 text-sm text-ink/70"
        >
          The quotation, the price and the payments with {displayName} are the hosts’ to see ({HOSTS_ONLY}).
        </section>
  );

  const proposalsCard = moneyHidden ? hostsOnlyPanel : (
        <VendorProposalsCard
          eventId={eventId}
          marketplaceVendorId={ev.marketplace_vendor_id}
          displayName={displayName}
          registeredAfter={paymentsNotTracked}
        />
  );

  // The Schedules card used to list ad-hoc `vendor_meetings` rows — a table
  // nothing ever wrote, so it said "No meetings scheduled yet" to every couple
  // forever, including ones with confirmed appointments right below it. The
  // table was dropped 2026-09-18 (S39). Appointments (below) are how a time
  // with a Setnayan supplier gets booked; this card now appears ONLY for a
  // supplier the couple added themselves, where there is no scheduler, and
  // says so instead of implying one.
  const schedulesSection = ev.marketplace_vendor_id ? null : (
        <section
          id="schedules"
          aria-labelledby="schedules-heading"
          className="space-y-3 rounded-xl border border-ink/10 bg-cream/60 p-5"
        >
          <header className="flex items-center justify-between gap-3">
            <h2
              id="schedules-heading"
              className="flex items-center gap-2 text-sm font-semibold text-ink"
            >
              <CalendarPlus
                aria-hidden
                className="h-4 w-4 text-terracotta"
                strokeWidth={1.75}
              />
              Schedules
            </h2>
          </header>
          <p className="text-xs text-ink/55">
            You added {displayName} yourself, so there&rsquo;s no booking calendar with them
            here. Arrange consults, tastings and fittings with them directly.
          </p>
        </section>
  );

  const appointmentsSection =
      ev.marketplace_vendor_id && appointmentsReadRefused ? (
        <ReadRefusedNotice what="your appointments with this supplier" />
      ) : ev.marketplace_vendor_id ? (
        <AppointmentsSection
          role="couple"
          eventId={eventId}
          vendorProfileId={ev.marketplace_vendor_id}
          // The appointments live on the Schedule page — a booked time comes back THERE (a bare address opens Chat).
          returnPath={`/dashboard/${eventId}/vendors/${ev.vendor_id}/workspace?tab=schedule`}
          threadId={chatThread?.thread_id ?? null}
          currentUserId={user.id}
          counterpartyName={displayName}
          presets={appointmentPresets}
          appointments={appointmentViews}
        />
      ) : null;

  const marketplaceInfoSection =
      ev.marketplace_vendor_id ? (
        <>
          {/* Person-spine Phase 2 (flag-off · counsel-gated): trusted-circle
              signal for THIS marketplace vendor. Renders null in production
              (flag off ⇒ no DB read) and whenever there's no circle trust, so
              this mount is inert. `ev.marketplace_vendor_id` is the true
              vendor_profiles id (proven above by the ownership-scoped fetch). */}
          <TrustedCircleBadge
            eventId={eventId}
            vendorProfileId={ev.marketplace_vendor_id}
          />
          <VendorMarketplaceInfo
            services={marketplaceServicesData}
            contact={marketplaceContactData}
            reviewsData={marketplaceReviewsData}
            vendorBusinessName={displayName}
            vendorProfileSlug={marketplaceProfile?.business_slug ?? null}
            /* The in-app way to reach them, where the Contact card used to
               offer their phone and email — the SAME two controls the
               Conversation panel uses, so there is still one mechanism. */
            /* CHAT-23 (walk 16 Nov 2026): with a conversation, Chat is this picked supplier's own page beside
               Details (`PickedSupplierShell`), so a "Message" button here only re-opened where they already were.
               Without one, the start-a-chat control stays — it is the only way in. */
            reach={
              chatThread || reads ? null : (
                <ContactShortlistVendorButton
                  eventId={eventId}
                  vendorId={ev.vendor_id}
                  label={`Message ${displayName}`}
                  pendingLabel="Opening…"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-link hover:underline disabled:opacity-60"
                  wrapperClassName=""
                />
              )
            }
            reviewLinkHref={
              runsEvent && (ev.status === 'delivered' || ev.status === 'complete')
                ? `/dashboard/${eventId}/vendors/${ev.vendor_id}/review`
                : null
            }
          />
        </>
      ) : null;

  // Costing — the host's own 3-line budget record for this vendor.
  //
  // This used to be the ELSE arm of an `isSetnayanService ? … : …` ternary whose
  // other arm was the "Managed by Setnayan" pay card (a runtime-keyed
  // InlineCheckoutDrawer). That arm was deleted 2026-07-26 on the owner ruling —
  // see the block comment above `const stage` — so Costing is now unconditional,
  // which is what it always was for every real row.
  // ONE "Paid so far" row, drawn by both Costing variants — the same
  // `paidSoFarFormatted` the header shows (see the note in the manual editor).
  // A real ₱ amount or no row (CHAT-23) — never "Paid so far —".
  const paidSoFarRow = paidSoFarFormatted ? (
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink/65">Paid so far</span>
            <span className="font-medium text-ink">{paidSoFarFormatted}</span>
          </div>
  ) : null;

  // The crew this supplier brings — logistics, not price, so it stays editable
  // whichever way the price is settled.
  // One read of the trade per row (lib/no-taxonomy-literals: the compare count may only shrink).
  const isCaterer = ev.category === 'catering';
  const isCrewMealProvider = ev.category === 'crew_meals';
  const crewFields = (
        <>
          {/* Crew-meal coverage (2026-07-09). On the crew-meal PROVIDER: the
              derived meal count. On every OTHER vendor: its crew size + a toggle
              to have the provider feed this crew (supersedes its food allowance,
              so the cost is counted once — in the provider's package). */}
          {/* The caterer's own row says how many crews it feeds (the crew-meal provider's row below already does). */}
          {/* A7-23: a refused crew read is not "Feeding 0 crew meals" — the count the caterer plates from. */}
          {(isCaterer || isCrewMealProvider) && eventVendorCrewRowsError ? (
            <ReadRefusedNotice what="the crew meal count" />
          ) : isCaterer ? (
            <p className="rounded-md bg-cream/60 px-3 py-2 text-xs text-ink/70" data-crew-meals-covering="">
              Feeding{' '}
              <span className="font-medium text-ink">
                {coveredCrewMeals} crew meal{coveredCrewMeals === 1 ? '' : 's'}
              </span>{' '}
              across the suppliers you&rsquo;ve marked as fed — they see this count on their production sheet.
            </p>
          ) : null}
          {isCrewMealProvider ? (
            eventVendorCrewRowsError ? null : (
            <p className="rounded-md bg-cream/60 px-3 py-2 text-xs text-ink/70">
              Covering{' '}
              <span className="font-medium text-ink">
                {coveredCrewMeals} meal{coveredCrewMeals === 1 ? '' : 's'}
              </span>{' '}
              across the suppliers you&rsquo;ve marked as crew-meal covered.
              {priceIsFixed ? null : ' Set the Service price above to your per-meal rate × this count.'}
            </p>
            )
          ) : (
            <>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink/65">Crew size on the day</span>
                <input
                  name="crew_size"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  defaultValue={thisVendorCrew ?? ''}
                  className="w-32 rounded-md border border-ink/15 bg-white dark:bg-raised px-2 py-1 text-right font-medium text-ink focus:border-terracotta focus:outline-none"
                />
              </label>
              {hasCrewMealProvider ? (
                <label className="flex items-start gap-2 rounded-md bg-cream/60 px-2 py-2 text-sm text-ink/75">
                  <input
                    type="checkbox"
                    name="crew_meal_covered"
                    defaultChecked={ev.crew_meal_covered ?? false}
                    className="mt-0.5 h-4 w-4 accent-mulberry"
                  />
                  <span>
                    Crew fed by {feederWords}
                    <span className="block text-xs text-ink/50">
                      Covers this crew&rsquo;s meals in that booking — its food allowance
                      above won&rsquo;t be counted again.
                    </span>
                  </span>
                </label>
              ) : null}
            </>
          )}
        </>
  );

  // 🔒 AN ACCEPTED QUOTE IS THE PRICE (controller ruling, 2026-09-19; owner:
  // "i also do not get why there is this"). With an accepted marketplace quote
  // the manual editor and its "Log as service price" bridge do not render —
  // they were a second writer of `total_cost_php` beside the quote. What is
  // left is one read-only line pointing at the quote, plus the crew fields.
  // `updateVendorCosts` enforces the same rule server-side.
  const quoteCostingSection = acceptedQuote || paidOnMainLine ? (
        <section
          aria-labelledby="costing-heading"
          className="rounded-2xl border border-ink/10 bg-raised/60 p-5 sm:p-6"
        >
          <h2 id="costing-heading" className="mb-1 font-display text-lg italic text-ink">
            Costing
          </h2>
          {paidOnMainLine ? <p className="mb-4 text-sm text-ink/70">{pricedInPackageWords(paidOnMainLine)}</p> : acceptedQuote ? <p className="mb-4 text-sm text-ink/70">
            The price is set by {isHost ? 'the quote you accepted' : 'the accepted quote'}:{' '}
            <span className="font-medium text-ink">{pesoFromCentavos(acceptedQuote.totalCentavos)}</span>
            {acceptedQuote.publicId ? (
              <>
                {' '}
                (
                <Link
                  href={`/proposals/${acceptedQuote.publicId}`}
                  className="text-terracotta-700 underline-offset-2 hover:underline"
                >
                  view the quote
                </Link>
                )
              </>
            ) : null}
            .{serviceNowNum !== serviceCostNum || serviceCostNum * 100 !== acceptedQuote.totalCentavos ? <> With the changes since, it is <span className="font-medium text-ink">{pesoFromCentavos(Math.round(serviceNowNum * 100))}</span>.</> : null}
            {reads ? null : <> To change it, ask {displayName} to {stage === null ? 'send an updated quote' : 'propose a change'}.</>}
          </p> : null}
          <CostsForm className="space-y-3">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="vendor_id" value={ev.vendor_id} />
            {crewFields}
            {paidSoFarRow}
            {isCrewMealProvider ? null : (
              <CostsSubmit className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-mulberry px-4 py-2 text-sm font-medium text-cream dark:text-cream transition-colors hover:bg-mulberry-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta">Save crew</CostsSubmit>
            )}
          </CostsForm>
        </section>
      ) : null;

  // The hosts left them: the price stands as it was agreed, and there is nothing to change on it.
  const paymentModeSection = left ? null : paidOnMainLine || (!showManualCosting && !packagePrice) ? quoteCostingSection : (
        <section
          aria-labelledby="costing-heading"
          className="rounded-2xl border border-ink/10 bg-raised/60 p-5 sm:p-6"
        >
          <h2
            id="costing-heading"
            className="mb-1 font-display text-lg italic text-ink"
          >
            Costing
          </h2>
        {reads ? null : (
          <p className="mb-4 text-xs text-ink/55">
            What you&apos;ll budget is the service price + transport + food
            allowance. Leave a line blank to count it as ₱0.
          </p>
        )}

        {/* Vendor-authored quote bridge — calm, advisory chips that open an
            editable confirm modal; nothing saves without the couple's tap. */}
        {packagePrice && !reads ? (
          <div className="mb-4 space-y-2 text-sm text-ink/70" data-package-price={packagePrice}>
            <p>The price is the package’s.{isHost ? ` ${PACKAGE_PRICE_WORDS[packagePrice]}` : ''}</p>
            {packagePrice === 'asked' && isHost ? (
              <WithdrawAskButton vendorId={ev.vendor_id} vendorName={displayName} className={actionButtonClass('neutral')} wrapperClassName="block" errorClassName="mt-1 block text-sn-md text-[rgb(var(--color-danger))]" />
            ) : null}
          </div>
        ) : null}

        {priceStands === true && !packagePrice && !reads ? (
          <div className="mb-4 space-y-2 text-sm text-ink/70" data-agreed-price="">
            <p>{AGREED_PRICE_LINE}</p>
            <AskForAChange />
          </div>
        ) : null}

        {reads || priceIsFixed ? null : <div className="mb-4">
          <QuoteBridge
            eventId={eventId}
            vendorId={ev.vendor_id}
            chatAmountsPesos={chatQuoteAmounts}
            proposalCandidates={proposalCandidates}
            currentServicePesos={serviceCostNum || null}
            currentTransportPesos={transportNum || null}
            currentFoodPesos={foodNum || null}
            showChatChip={showChatQuoteChip}
          />
        </div>}

        <CostsForm className="space-y-3">
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="vendor_id" value={ev.vendor_id} />

          {priceIsFixed ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-ink/65">Service price</span>
              <span className="font-medium text-ink">{formatPHP(ev.total_cost_php) ?? '—'}</span>
            </div>
          ) : null}
          {[
            ...(priceIsFixed ? [] : [{ name: 'total_cost_php', label: 'Service price', value: ev.total_cost_php }]),
            { name: 'transport_php', label: 'Transport cost', value: ev.transport_php },
            { name: 'food_allowance_php', label: 'Food allowance', value: ev.food_allowance_php },
          ].map((line) => (
            <label
              key={line.name}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span className="text-ink/65">{line.label}</span>
              <span className="inline-flex items-center gap-1">
                <span className="text-ink/40">₱</span>
                <input
                  name={line.name}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={line.value ?? ''}
                  className="w-32 rounded-md border border-ink/15 bg-white dark:bg-raised px-2 py-1 text-right font-medium text-ink focus:border-terracotta focus:outline-none"
                />
              </span>
            </label>
          ))}

          {crewFields}

          {changesSinceLockNum !== 0 ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-ink/65">Changes since you booked</span>
              <span className="font-medium text-ink">
                {changesSinceLockNum < 0 ? '−' : '+'}
                {formatPHP(Math.abs(changesSinceLockNum))}
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-ink/10 pt-3">
            <span className="text-sm font-medium text-ink">Total</span>
            <span className="font-display text-lg italic text-ink">
              {formatPHP(rolledTotalNum) ?? '₱0'}
            </span>
          </div>
          {/* "PAID SO FAR", NOT "DEPOSIT PAID" (AREA-COUPLE, 2026-09-19). This
              row read `deposit_paid_php`, which the couple's own "Record
              deposit" never writes — the amount goes to the payment log. So a
              recorded, supplier-confirmed ₱2,000 deposit read "Deposit paid —"
              here while the header above said "Paid so far ₱2,000". One figure,
              one source: the same `paidSoFarFormatted` the header shows. */}
          {paidSoFarRow}

          <CostsSubmit className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-mulberry px-4 py-2 text-sm font-medium text-cream dark:text-cream transition-colors hover:bg-mulberry-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta">Save costs</CostsSubmit>
        </CostsForm>
        </section>
      );

  // Working folder — coordinator-private vs couple-shared notes on this
  // vendor (Coordinator P4). Self-gating server component: flag off ⇒ null.
  const workingFolderSection = (
    <WorkingFolderNotes
      reads={reads}
      eventId={eventId}
      vendorId={ev.vendor_id}
      displayName={displayName}
    />
  );

  const notesSection =
      ev.notes ? (
        <section
          aria-labelledby="notes-heading"
          className="rounded-2xl border border-ink/10 bg-cream/40 p-5"
        >
          <h2
            id="notes-heading"
            className="mb-2 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55"
          >
            Your notes
          </h2>
          <p className="whitespace-pre-line text-sm text-ink/80">{ev.notes}</p>
        </section>
      ) : null;

  const claimContent =
      needsInvite && autoShareInvite && autoShareInvite.status === 'claimed' ? (
        <section
          aria-labelledby="claim-linked-heading"
          className="rounded-2xl border border-success-200/80 bg-success-50/60 p-5"
        >
          <header className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success-100 text-success-800">
              <UserCheck aria-hidden className="h-4.5 w-4.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-success-800">
                Linked to supplier account
              </p>
              <h2
                id="claim-linked-heading"
                className="text-sm font-semibold text-ink"
              >
                {displayName} joined Setnayan
              </h2>
              <p className="text-xs text-ink/70">
                Chat unlocks above. They can confirm details, upload
                contracts, and sync their schedule directly with you.
              </p>
            </div>
          </header>
        </section>
      ) : null;

  const claimSection = claimContent;

  // ❓ "{SHOP} ASKS" — every supplier's questions for the couple, answered here (owner 2026-11-04, verbatim "Yes,
  // every supplier"). Only a supplier with a Setnayan shop can ask; the card renders nothing unless they ask something
  // AND are booked or sent their set from the chat. Lives on Details (flag-on) / after the inclusions (flag-off).
  // 📋 …and every form the shop SENT into this event (THE ONE BUILD · Forms), each its own section under it.
  // Their answers are the hosts' to read and to write: for anybody else the card would call every question unanswered.
  const questionsAreTheHosts = (
    <p className="py-2 text-sm text-ink/70" data-questions-hosts-only="">
      Only the hosts can read and answer these questions.
    </p>
  );
  const supplierQuestionsSection = !isHost ? null : ev.marketplace_vendor_id ? (
    <>
      <SupplierQuestionsCard
        supabase={supabase}
        eventId={eventId}
        eventVendorId={ev.vendor_id}
        vendorProfileId={ev.marketplace_vendor_id}
        shopName={displayName}
      />
      <SupplierFormsCard
        supabase={supabase}
        eventId={eventId}
        eventVendorId={ev.vendor_id}
        vendorProfileId={ev.marketplace_vendor_id}
        shopName={displayName}
      />
    </>
  ) : null;

  // ------------------------------------------------------------------------
  // Flag OFF — the current long-scroll page, byte-identical to before: the
  // same section variables, in the same order, inside the same wrappers (incl.
  // the 2-col coordination grid).
  // ------------------------------------------------------------------------
  if (!relationshipShellEnabled) {
    return (
      <ChatReadOnly value={reads}>
      <div className="space-y-6">
        {backNav}
        {heroSection}
        {selfAddedContactSection}
        {supplierQuestionsSection}
        {includedSection}
        {choicesSection}
        {addOnsSection}
        {moneyHidden ? null : statusSection}
        <div className="grid gap-5 lg:grid-cols-2">
          {conversationSection}
          {colourAccessSection}
          {documentsSection}
          {proposalsCard}
          {schedulesSection}
        </div>
        {appointmentsSection}
        {marketplaceInfoSection}
        {moneyHidden ? null : paymentModeSection}
        {notesSection}
        {workingFolderSection}
        {claimSection}
      </div>
      </ChatReadOnly>
    );
  }

  // ------------------------------------------------------------------------
  // Flag ON — the host's picked supplier (Supplier Build 3 · Lane A; until 9 Nov
  // 2026 the unified RelationshipTabShell). Everything below runs ONLY on this
  // branch, so the flag-OFF path adds zero queries and stays untouched.
  //
  // Chat page: the couple thread page itself (`CoupleThreadBody`). No Chat page
  // when there is no thread / the vendor is off-platform.
  // ------------------------------------------------------------------------

  // Completion handshake (Event Lifecycle Menu §6.1) — resolve the couple-facing
  // state so the Details tab can surface "confirm received" + the review prompt
  // in the shell (previously reachable only on the standalone /review page).
  // Only for connected vendors — an off-platform/manual vendor has no account to
  // mark complete and no profile to review. Flag-ON-only reads, so the flag-OFF
  // path adds zero queries. RLS session client (couple's own booking + event).
  let coupleHandshake: ReviewState | null = null;
  /** The celebration is still ahead (or has no day): nobody was asked for anything yet. */
  let beforeTheDay = false;
  if (ev.marketplace_vendor_id) {
    const [{ data: complRow, error: complRowError }, { data: evtRow, error: evtRowError }] = await Promise.all([
      supabase
        .from('event_vendors')
        .select(
          'completion_status, service_marked_complete_at, customer_confirmed_received_at',
        )
        .eq('vendor_id', ev.vendor_id)
        .eq('event_id', eventId)
        .maybeSingle(),
      eventRowOnce(supabase, eventId, EVENT_DAYS_COLUMNS, () => supabase.from('events').select(EVENT_DAYS_COLUMNS).eq('event_id', eventId).maybeSingle()),
    ]);
    if (complRowError) {
      logQueryError('VendorWorkspacePage.complRow', complRowError, { event_id: eventId }, 'graceful_degrade');
    }
    if (evtRowError) {
      logQueryError('VendorWorkspacePage.evtRow', evtRowError, { event_id: eventId }, 'graceful_degrade');
    }
    const compl = complRow as {
      completion_status: string | null;
      service_marked_complete_at: string | null;
      customer_confirmed_received_at: string | null;
    } | null;
    if (compl) {
      const handshakeDate = completionDay(evtRow as CompletionEvent | null);
      beforeTheDay = !evtRowError && (handshakeDate === null || handshakeDate.slice(0, 10) >= manilaToday());
      const { rows: handshakeRows } = await withSupplierPart(
        createAdminClient(),
        [{ vendor_id: ev.vendor_id, status: ev.status, ...compl }],
        () => handshakeDate,
      );
      coupleHandshake = reviewState(handshakeRows[0]!, handshakeDate);
    }
  }

  // Completion card for the Details tab. `awaiting_confirm` is the actionable
  // gap (vendor marked complete, couple hasn't confirmed); `reviewable` nudges
  // the review — but only when the marketplace-info section isn't ALSO showing a
  // review link (it only does so at legacy status 'delivered'/'complete'), so we
  // never double up.
  //
  // 🔴 `awaiting_vendor` USED TO RENDER NOTHING — "nothing to do yet" (CTRL-B2
  // build 2, fixed 2026-09-22). Nothing to DO is not nothing to SAY. After the
  // celebration a couple opens this page looking for their review and finds a
  // blank space, which is indistinguishable from a product that has forgotten
  // them — and they have no way to learn that the next move is the supplier's.
  //
  // 🔑 IT IS ONLY HONEST NOW BECAUSE BUILD 1 SHIPPED. Before it, the supplier
  // was never asked for the mark either, so this card would have promised a
  // step that nobody would ever take. A waiting-on-them line above a door
  // nobody is walking through is a worse lie than the blank.
  const reviewHref = `/dashboard/${eventId}/vendors/${ev.vendor_id}/review`;
  const coupleCompletionSection = !runsEvent || hasEnded ? null :
    coupleHandshake === 'awaiting_confirm' ? (
      <section
        aria-labelledby="completion-heading"
        className="rounded-2xl border border-success-300/50 bg-success-50/50 p-5 sm:p-6"
      >
        <h2
          id="completion-heading"
          className="flex items-center gap-2 text-sm font-semibold text-ink"
        >
          <CheckCircle2 aria-hidden className="h-4 w-4 text-success-600" strokeWidth={1.75} />
          Did you get everything from {displayName}?
        </h2>
        <p className="mt-1.5 text-xs text-ink/70">
          {displayName} marked their service complete. Confirm you received everything to
          unlock your review and photos — or let us know if something is missing.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <StayForm door="vendorReview.coupleConfirmReceived" action={coupleConfirmReceived}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="vendor_id" value={ev.vendor_id} />
            <SubmitButton
              pendingLabel="Confirming…"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-mulberry px-4 py-2 text-sm font-medium text-cream dark:text-cream transition-colors hover:bg-mulberry-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
            >
              Yes, I got everything
            </SubmitButton>
          </StayForm>
          <SomethingMissing eventId={eventId} vendorId={ev.vendor_id} vendorName={displayName} />
        </div>
        <p className="mt-3 text-[11px] text-ink/55">
          If you don&rsquo;t respond, this auto-confirms after 7 days so your review can still
          go up.
        </p>
      </section>
    ) : coupleHandshake === 'awaiting_vendor' ? (
      <section
        aria-labelledby="completion-heading"
        className="rounded-2xl border border-ink/10 bg-ink/[0.03] p-5 sm:p-6"
      >
        <h2
          id="completion-heading"
          className="flex items-center gap-2 text-sm font-semibold text-ink"
        >
          <Info aria-hidden className="h-4 w-4 text-ink/50" strokeWidth={1.75} />
          {beforeTheDay ? 'Your review comes after the day' : `Waiting on ${displayName}`}
        </h2>
        <p className="mt-1.5 text-xs text-ink/70">
          {beforeTheDay
            ? `It opens once ${displayName} confirms they delivered their service.`
            : `Your review opens once ${displayName} confirms they delivered their service. We’ve asked them — you don’t need to do anything yet.`}
        </p>
      </section>
    ) : coupleHandshake === 'disputed' ? (
      <section
        aria-labelledby="completion-heading"
        className="rounded-2xl border border-warn-300/60 bg-warn-50/60 p-5 sm:p-6"
      >
        <h2
          id="completion-heading"
          className="flex items-center gap-2 text-sm font-semibold text-ink"
        >
          <Info aria-hidden className="h-4 w-4 text-warn-700" strokeWidth={1.75} />
          A problem was reported
        </h2>
        <ReportedProblem eventId={eventId} vendorId={ev.vendor_id} vendorName={displayName} />
      </section>
    ) : coupleHandshake === 'reviewable' &&
      ev.status !== 'delivered' &&
      ev.status !== 'complete' ? (
      <section
        aria-labelledby="completion-heading"
        className="rounded-2xl border border-success-300/50 bg-success-50/50 p-5 sm:p-6"
      >
        <h2
          id="completion-heading"
          className="flex items-center gap-2 text-sm font-semibold text-ink"
        >
          <Sparkles aria-hidden className="h-4 w-4 text-success-600" strokeWidth={1.75} />
          How was {displayName}?
        </h2>
        <p className="mt-1.5 text-xs text-ink/70">
          Your service is complete. Leave a public review to help other couples decide.
        </p>
        <ReportStillOpen eventId={eventId} vendorId={ev.vendor_id} vendorName={displayName} />
        <Link
          href={reviewHref}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-mulberry px-4 py-2 text-sm font-medium text-cream dark:text-cream transition-colors hover:bg-mulberry-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          Leave a review
        </Link>
      </section>
    ) : null;

  // ------------------------------------------------------------------------
  // 🪞 THE HOST'S PICKED SUPPLIER (Supplier Build 3 · Lane A, 9 Nov 2026). The tabs the workspace drew in
  // `RelationshipTabShell` are now the pages of the ONE picked shell — the same section nodes, relocated, never redrawn
  // (Rule 0) — in the supplier's picked-client order (owner 11 Nov 2026, mirroring #7483): Chat · Details · Quotation ·
  // Payment · Forms · Schedule · Files · Inspiration · Report. The service hero heads Details (the shell's pinned row is the name; ✕ is the way back, so no back
  // link). Forms is the supplier's questions and forms (`supplierQuestionsSection`, moved off Details, not copied).
  //
  // ── A TAB THAT CAN ONLY EVER BE BLANK IS NOT OFFERED (2026-09-20) ─────────
  // `VendorProposalsCard` opens with `if (!marketplaceVendorId) return null`, so for a supplier the couple added
  // themselves the Quote tab rendered LITERALLY NOTHING. 🔑 A QUOTE IS SOMETHING A SUPPLIER SENDS — a self-added
  // supplier has no account to send one from, so there is no Quotation page (`pickedSupplierMenuFor`). Likewise no
  // Chat page without a conversation.
  // ------------------------------------------------------------------------
  const hasQuotesToShow = Boolean(ev.marketplace_vendor_id);
  const pickedMenu = pickedSupplierMenuFor({ chat: Boolean(chatThread), report: isHost });

  // 💗 INSPIRATION (the prototype's host tab) — the SHIPPED board's strip for this supplier's category
  // (`FindInspirationStrip`, Suppliers › Find), the looks the host saved there; "See all" opens the whole board. A
  // refused read is said in words, never an empty board (lib/find-inspiration.ts).
  const inspirationBoard = await readFindInspiration(
    supabase,
    eventId,
    new Set(ev.marketplace_vendor_id ? [ev.marketplace_vendor_id] : []),
  ).catch((): FindInspiration => ({ read: 'unread' }));
  const inspirationTile = homeTileForRow(ev);
  const inspirationSection = (
    <section aria-label="Inspiration" className="space-y-3" data-picked-supplier-page="inspiration">
      <FindInspirationRow board={inspirationBoard} href={findBoardHref(eventId)} />
      {inspirationTile ? (
        <FindInspirationStrip board={inspirationBoard} tile={inspirationTile} href={findBoardHref(eventId)} />
      ) : null}
    </section>
  );

  // 🫙 NO PAGE IS EVER BLANK (owner 11 Nov 2026, on his phone with a booked supplier: "Quotation" and "Forms" drew
  // nothing — `VendorProposalsCard` and the two forms cards render nothing when nothing was sent). Each now hands its
  // page ONE honest line and the one action the host has: ask in the chat (no chat → the line alone).
  // The words are the approved prototype's (owner 11 Nov 2026, `prototypes/client_supplier_page_2026-11-11/`).
  const askInChat = chatThread && !reads ? 'Ask in the chat' : null;
  const quotationEmpty = (
    <PickedSupplierEmpty
      page="quote"
      line={`No quote from ${displayName} yet. A quote is sent inside your conversation.`}
      ask={askInChat}
    />
  );
  const formsEmpty = (
    <PickedSupplierEmpty
      page="forms"
      line={`${displayName} hasn’t sent you a form yet. Their questions land here when they do.`}
      ask={askInChat}
    />
  );
  // The questions card draws the forms card after its questions; with no questions it draws the forms card that holds
  // the empty line — so the line shows only when there are neither questions nor forms.
  const formsCardFor = (marketplaceVendorId: string, whenEmpty: ReactNode) => (
    <SupplierFormsCard
      supabase={supabase}
      eventId={eventId}
      eventVendorId={ev.vendor_id}
      vendorProfileId={marketplaceVendorId}
      shopName={displayName}
      whenEmpty={whenEmpty}
    />
  );
  const formsPage = ev.marketplace_vendor_id ? (
    <SupplierQuestionsCard
      supabase={supabase}
      eventId={eventId}
      eventVendorId={ev.vendor_id}
      vendorProfileId={ev.marketplace_vendor_id}
      shopName={displayName}
      whenEmpty={formsCardFor(ev.marketplace_vendor_id, formsEmpty)}
    >
      {formsCardFor(ev.marketplace_vendor_id, null)}
    </SupplierQuestionsCard>
  ) : null;

  const formsBody = ev.marketplace_vendor_id && !isHost ? questionsAreTheHosts : (formsPage ?? (
    <p className="py-6 text-sm text-ink/60">{displayName} is not on Setnayan, so there are no forms from them to answer.</p>
  ));
  const pickedBodies: Record<PickedSupplierPage, ReactNode> = {
    details: (
      <div className="space-y-6" data-picked-supplier-page="details">
        {heroSection}
        {coupleCompletionSection}
        {colourAccessSection}
        {selfAddedContactSection}
        {includedSection}
        {choicesSection}
        {addOnsSection}
        {marketplaceInfoSection}
        {notesSection}
        {workingFolderSection}
        {claimSection}
        {/* 🗂 SEVEN TABS, MIRRORED (owner 18 Nov 2026): Forms and Inspiration are parts of Details now — moved whole. */}
        <section id="forms" aria-label="Forms" className="scroll-mt-4" data-picked-part="forms">
          <p className="home-k2 mb-2">Forms</p>
          {formsBody}
        </section>
        {/* A plain wrapper: `inspirationSection` is already the labelled <section> (never a section in a section). */}
        <div id="inspiration" className="scroll-mt-4" data-picked-part="inspiration">
          <p className="home-k2 mb-2">Inspiration</p>
          {inspirationSection}
        </div>
      </div>
    ),
    chat: chatThread ? (
      <Suspense
        fallback={
          <p className="px-4 py-6 text-sm text-ink/55" role="status" data-picked-supplier-page="chat">
            Loading the chat…
          </p>
        }
      >
        <CoupleThreadBody eventId={eventId} threadId={chatThread.thread_id} />
      </Suspense>
    ) : null,
    schedule: (
      <div className="space-y-6" data-picked-supplier-page="schedule">
        {schedulesSection}
        {appointmentsSection}
        {schedulesSection || appointmentsSection ? null : (
          <p className="py-6 text-sm text-ink/60">No times with {displayName} yet.</p>
        )}
      </div>
    ),
    // 💰 BOOK & BUDGET (owner 18 Nov 2026): the Payment body, then the quote — one money story per booking. A supplier
    // the host added themselves sent no quote, so that part is simply not drawn (never a blank one).
    quote: (
      <div className="space-y-6" data-picked-supplier-page="quote">
        {/* A plain wrapper: `statusSection` is already <section id="payments">, so the id is said ONCE — here only when
            the money is hidden and that section is not drawn. */}
        <div id={moneyHidden ? 'payments' : undefined} className="space-y-6 scroll-mt-4" data-picked-part="payments">
          {/* 🔒 Build 3 lane B: a coordinator without Budget & payments = View reads "₱ — hosts only", stripped server-side. */}
          {moneyHidden ? hostsOnlyPanel : statusSection}
          {moneyHidden ? null : paymentModeSection}
        </div>
        {hasQuotesToShow && !moneyHidden ? (
          <section id="quote" aria-label="Quotation" className="scroll-mt-4" data-picked-part="quote">
            <p className="home-k2 mb-2">Quotation</p>
            <VendorProposalsCard
              eventId={eventId}
              marketplaceVendorId={ev.marketplace_vendor_id}
              displayName={displayName}
              whenEmpty={quotationEmpty}
              registeredAfter={paymentsNotTracked}
            />
          </section>
        ) : null}
      </div>
    ),
    payments: null,
    forms: null,
    files: (
      <div className="space-y-6" data-picked-supplier-page="files">
        {/* 📸 Piece 3b: the shop asks to show photos as from your day — only with your yes (FIVE GUARDS 4). */}
        {ev.marketplace_vendor_id && isHost ? (
          <>
            <CouplePhotoApprovals eventId={eventId} vendorProfileId={ev.marketplace_vendor_id} shopName={displayName} />
            {/* ✓ Today v3 part 3: the photos the shop sent for your story at its wrap-up — Approve all · Hide some. */}
            <CoupleStoryShares eventId={eventId} vendorProfileId={ev.marketplace_vendor_id} shopName={displayName} />
          </>
        ) : null}
        {/*
          📦 Delivery Handover — the vendor posted finished work (gallery link / proof image / note / sign-off); the couple
          confirms receipt here. Acknowledge is a single-winner RPC; confirming can also mark the booking delivered.
          It lives in FILES (walk 13 Nov 2026, F-W1-71: the album was delivered and the couple looked for it in Files,
          where it was not — it sat under Payment). The supplier's "delivered your handover" notice opens this page.
        */}
        {handoverRowsError ? (
          // A7-23: a refused read is not "nothing delivered" — the album and "Confirm receipt" would just vanish.
          <ReadRefusedNotice what="what this supplier delivered" />
        ) : (
        <HandoverInbox
          eventId={eventId}
          vendorId={ev.vendor_id}
          vendorName={displayName}
          handovers={handovers}
          canAdvanceToDelivered={canAdvanceToDelivered}
        />
        )}
        {documentsSection}
      </div>
    ),
    inspiration: null,
    // 🚩 Report (owner 11 Nov 2026, "There is also no report") — the host's shipped Report a problem, about this supplier.
    report: isHost ? <ReportSupplierPage eventId={eventId} eventVendorId={ev.vendor_id} supplierName={displayName} /> : null,
  };

  // 👥 Every page but Chat opens with who can do what on it (the approved prototype's strip) — a blank page stays blank.
  const pickedPages = Object.fromEntries(
    (Object.entries(pickedBodies) as [PickedSupplierPage, ReactNode][]).map(([page, body]) => [
      page,
      page === 'chat' || body == null ? (
        body
      ) : (
        <div className="space-y-4">
          {/* What the hosts do and the shop does — not for somebody who does neither. */}
          {reads ? null : <PickedSupplierWho page={page} supplierName={displayName} />}
          {body}
        </div>
      ),
    ]),
  ) as Record<PickedSupplierPage, ReactNode>;

  // ➡ THE NEXT STEP ROW ON TOP OF CHAT (owner 19 Nov 2026 — the host's mirror of the supplier's row). Every input is a
  // read this page already made; a stage it could not read gives no row (`coupleNextStep`).
  // 🔒 A coordinator without Budget & payments sees no peso figure and no quote on this page (`moneyHidden`) — so the
  // row never names either for them. A plan the supplier marked cleared has nothing due.
  const nextDueStep = planProgress.clearedAt ? null : (planProgress.steps?.find((st) => st.state === 'due') ?? null);
  const hostNextStep = coupleNextStep({
    todayIso: manilaTodayIso(),
    eventDate: deliverEventDate,
    isBooked: stage !== null,
    quoteToDecide: moneyHidden || paymentsNotTracked ? false : quoteToDecide,
    nextDue: moneyHidden || paymentsNotTracked ? null : planProgressUnread ? undefined : nextDueStep && !nextDueStep.estimated ? { amountPhp: nextDueStep.amount_php, dueDate: nextDueStep.due_date, ...(nextDueStep.to_agree_since ? { toAgree: true as const } : {}) } : null,
    handoverWaiting: handoverRowsError ? undefined : handovers.some((h) => h.status === 'delivered' && !h.couple_acknowledged_at),
  });

  const bookedCall = await bookedCallP;
  const myMute = await myMuteP;

  return (
    <ChatReadOnly value={reads}>
    <PickedSupplierShell
      eventId={eventId}
      eventVendorId={ev.vendor_id}
      chatUnread={await chatUnreadP}
      supplierName={displayName}
      menu={pickedMenu}
      // The page the URL names, painted on the server — Chats rows name `?tab=chat`; the Suppliers list names none, and
      // opens on the menu's first page (Chat; Details when there is no conversation).
      initialPage={visiblePickedSupplierPage(rawLanding, pickedMenu)}
      landAt={pickedSupplierAnchorOf(rawLanding)}
      workDefault={workColumnDefault({ todayIso: manilaTodayIso(), eventDate: deliverEventDate, isBooked: stage !== null })}
      nextStep={hostNextStep && !reads ? <NextStepRow step={hostNextStep} /> : null}
      bodies={pickedPages}
      call={{ tel: bookedTelHref(bookedCall.booked, bookedCall.phone), viber: bookedViberHref(bookedCall.booked, bookedCall.phone) }}
      mute={chatThread && myMute !== null ? { threadId: chatThread.thread_id, muted: myMute } : null}
    />
    </ChatReadOnly>
  );
}
