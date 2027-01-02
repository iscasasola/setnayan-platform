'use server';

// Every `revalidatePath()` below uses `'layout'` mode (not default 'page')
// so the dashboard layout invalidates too. Vendor lock/unlock/switch + custom
// vendor add + invite + payout flows touch event_vendors rows that the
// dashboard layout aggregates into the chrome event-switcher labels and
// monogram refresh logic; without 'layout' the chrome stays stale until
// manual reload. Same canonical fix as wizard-actions.ts (PR #514) — see
// CLAUDE.md 2026-05-24 "Fix: chrome monogram (+ layout-cached fields) stay
// stale after wizard save".
import { readClaimStandings } from '@/lib/claim-access-asks.server';
import { BOOKED_BY_PAYMENT_EMBED, withEmbeddedPayments, type BookedByPaymentRow } from '@/lib/booked-by-payment';
import { isBookedStatus } from '@/lib/booked-status';
import type { BookingEndOutcome } from '@/lib/booking-end';
import { leftSaid, type LeftSaid } from '@/lib/left-supplier';
import { logQueryError } from '@/lib/supabase/error-detect';
import { runBookingEnd } from '@/lib/booking-end.server';
import { formatPhp } from '@/lib/php';
import { isTheSameRow, repeatOf, sentRowId } from '@/lib/sent-once';
import { SENT_FIELD, repeatWords, savedAlreadyAs } from '@/lib/sent-once-words';
import { theChangeAlreadyThere } from '@/lib/shop-change-order.server';
import { AGREED_PRICE_REFUSED, agreedPriceWords } from '@/lib/agreed-price';
import { readAgreedPriceStands } from '@/lib/agreed-price.server';
import { NOBODY_ANSWERS_A_CHANGE } from '@/lib/change-order-answer';
import { keepsDateReasons } from '@/lib/date-reasons.server';
import { agree } from '@/lib/client-words';
import { candidatesOnOrAfterFirstEventDay } from '@/lib/event-date-floor';
import { FINDABLE_SHOP_GATE } from '@/lib/findable-shop';
import { eventDateFloorExempt } from '@/lib/event-date-floor.server';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { whyBookingNotTakenBack, type CancelRefusal } from '@/lib/booking-cancel-refusal';
import { tellShopBookingCancelled } from '@/lib/booking-cancelled-notice.server';
import {
  ACCEPTED_QUOTE_SELECT,
  acceptedQuoteTerms,
  decideDepositAmount,
  decideDepositRecord,
  manualCostingEditorShown,
  type AcceptedQuoteRow,
} from '@/lib/accepted-quote-terms';
import { firstPaymentThereWords, saveFirstPayment } from '@/lib/first-payment-once';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { ANSWER_IN_PLACE_FIELD, answersInPlace } from '@/lib/answer-in-place';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThePlacesChange, tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { readCoverCatalog, type CoverCatalogRead } from '@/lib/cover-catalog.server';
import { categoryKeyForAdd, homeTileForRow } from '@/lib/shortlist-taxonomy';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { hasClaimAsk } from '@/lib/move-supplier-category.server';
import { ABSENT_IS_FINE_HEADER } from '@/lib/supabase/db-error-log';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { retireQuoteOfCancelledBooking } from '@/lib/cancelled-quote.server';
import { coupleMoneyNotYet } from '@/lib/couple-booked-and-settled.server';
import { packageLinePaymentRefusal, readPackagePrice } from '@/lib/package-part.server';
import { refusalWords } from '@/lib/safe-form';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { emitNotification } from '@/lib/notification-emit';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { sweepShopBadgesAfter } from '@/lib/badge-earned.server';
import { supplierChatHref, supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import { uploadPublicAsset } from '@/lib/storage';
import { uploadDepositProof } from '@/lib/deposit-proof.server';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { PAX_UNREAD, PAX_UNREAD_WORDS, resolveLivePax } from '@/lib/pax';
import {
  VENDOR_CATEGORIES,
  VENDOR_STATUSES,
  displayServiceLabel,
  type VendorCategory,
  type VendorStatus,
} from '@/lib/vendors';
import { planGroupForCategory } from '@/lib/wedding-plan-groups';
import { isOnePerEventGroup, readOnePerEventGroups } from '@/lib/one-per-event';
import { releaseForcedDate } from '@/lib/release-forced-date';
import { notifyWaitlistIfBookingReleased } from '@/lib/vendor-waitlist';
import { CONFIRMED_VENDOR_STATUSES, recomputeReceptionAnchor } from '@/lib/events';
import { isMarketplaceVendorBookable } from '@/lib/vendor-verification';
import { CLOSED_DAY_COUPLE_MESSAGE, closedDayRefusal } from '@/lib/closed-day.server';
import { couplesWordsForBookingRefusal } from '@/lib/closed-day';
import { orderIsTooSoon, orderTooSoonMessage } from '@/lib/availability-styles';
import { bookingWindowRefusal } from '@/lib/booking-window.server';
import { phTodayIso } from '@/lib/vendor-day-picker';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { demoBookingRefusal, demoRefusalFromDbError } from '@/lib/demo-scope';
import { workedOurEventFirst } from '@/lib/work-credits.server';
import { triggerVendorActivityRecompute } from '@/lib/vendor-activity';
import { getBatchVendorAvailableDays } from '@/lib/vendor-availability';
import { intersectViableCandidates, formatCandidateDate } from '@/lib/candidate-dates';
import { computeFinalizeReady } from '@/lib/lock-milestones';
import {
  computeAuspiciousReasons,
  type CeremonyType,
  type MeaningfulDateKind,
} from '@/lib/auspicious-date';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { buildClaimUrl, ensureAutoShareInvite, fetchActiveAutoShareInvite } from '@/lib/vendor-invites';
import { supplierInviteStatus, type SupplierInviteStatus } from '@/lib/supplier-invite-status';
import {
  SUPPLIER_ALREADY_HAS_ACCOUNT_MESSAGE,
  canInviteSupplier,
} from '@/lib/supplier-invite-eligibility';
import { renderUrlQrSvg } from '@/lib/qr';
import {
  fetchSlotsForCoupleBooking,
  type VendorServiceTimeSlot,
} from '@/lib/vendor-time-slots';
import {
  acquireSchedulePoolsForBooking,
  bookingDayHeld,
  DATE_NOT_CHECKED_NOTHING_RECORDED,
  releaseSchedulePoolsForBooking,
} from '@/lib/schedule-pools';
import {
  centavosToPhp,
  downpaymentPolicyFromRows,
  isProtectedPolicy,
  pctOfTotalPhp,
  type PaymentScheduleItemRow,
  type PolicySnapshot,
} from '@/lib/vendor-service-payment-schedules';
import { installmentForPayment, snapshotPolicyAcknowledgement } from '@/lib/vendor-service-payment-schedules.server';
import { fetchPublishedMethodsForCouple } from '@/lib/vendor-payment-methods.server';
import type { CoupleFacingMethod } from '@/lib/vendor-payment-methods';
import { isPaymentGatedLockEnabled } from '@/lib/payment-gated-lock';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { tellSupplierLockRequestWithdrawn } from '@/lib/lock-request-notices.server';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import { closingCopy } from '@/lib/thread-closing-copy';
import { knownEventDay } from '@/lib/event-date-words';
import type { PlanDates } from '@/lib/record-card-plan';
import { freezePaymentPlanAtBooking } from '@/lib/booking-payment-plan.server';
import {
  changeOrderAnsweredNotice,
  changeOrderLine,
  changeOrderProposedNotice,
  type ChangeOrderForNotice,
} from '@/lib/change-order-notice';
import { readChangeOrderJustRaised } from '@/lib/change-order-notice.server';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { vendorClientTabHref } from '@/lib/vendor-client-return';
import { isExploreReplanEnabled } from '@/lib/explore-replan-flag';
import { isBudgetBuildEnabled } from '@/lib/budget-build';
import { computeLockImpact, type LockImpact } from '@/lib/lock-impact';
import {
  lockedGroupIdsFromVendorRows,
  lockImpactTeams,
  savedPlansFromBuildRows,
  sunkVendors,
  type ImpactBuildRow,
  type ImpactVendorRow,
} from '@/lib/lock-impact-inputs';
import { resolveProbeWindow } from '@/lib/build-date-window';
import {
  agreedTotalNow,
  CHANGE_LINES_EMBED,
  type ChangeLineRow,
} from '@/lib/agreed-total-and-its-changes';
import { isCoordinatorProposeLockEnabled } from '@/lib/coordinator-propose-lock';
import { coordinatorMoneyScopeAllowed, ONLY_A_HOST_BOOKS, ONLY_A_HOST_PAYS } from '@/lib/coordinator-money-scope';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/coordinator-trade';
import { isCoordinatorConsentGateEnabled } from '@/lib/coordinator-consent-gate';
import { checkManualVenueAddress } from '@/lib/manual-venue-address';
import { addOwnContactError } from '@/lib/add-your-own';
import { stampManualLeakMatch } from '@/lib/manual-add-leak.server';
import { supplierSharePayload } from '@/lib/supplier-share.server';
import type { SupplierSharePayload } from '@/lib/supplier-share';
import { saveSelfAddedServiceCard, updateHostServiceDetails } from './[vendorId]/workspace/actions';
import { saveSelfAddedPaymentPlan } from './[vendorId]/workspace/payment-plan-actions';
import {
  PLAN_PAID_FIELD,
  PLAN_PRESENT_FIELD,
  onLockAnchorIso,
  paidAtAddPayments,
  planProofField,
  type PaidAtAdd,
  partialSaveSentence,
  planInstanceSeqs,
  planInstancesToRows,
  planSaveStep,
  type EditablePlanRow,
} from '@/lib/self-added-payment-plan';
import { lastPlanReplot } from '@/lib/plan-replot';
import { COSTS_START_FIELD, costLines, costsTouched } from '@/lib/costs-from-base';
import {
  DETAILS_START_FIELD,
  DETAIL_BOXES,
  PAY_WAYS_START_FIELD,
  PLACE_BOXES,
  PLAN_BOXES,
  PLAN_EDITED_FIELD,
  PLAN_START_FIELD,
  SHEET_RELOAD,
  detailsStart,
  isBoxes,
  nextRecordStart,
  planStartOf,
  readJson,
  recordStart,
  recordWork,
  typedLines,
} from '@/lib/record-save';
import { CARD_BASE_FIELD, CARD_OPENED_FIELD } from '@/lib/card-merge-fields';
import { PLAN_PAYMENT_COLUMNS, planMoney, planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { budgetPaymentProofPolicy, parseClientRef } from '@/lib/r2-client-ref';
import { contactCardHasPayWays, readPayWaysForRecord, writePayWaysToContactCard } from '@/lib/self-added-pay-ways.server';
import {
  PAY_WAYS_PRESENT_FIELD,
  PAY_WAY_NEEDED_WORDS,
  parsePostedPayWays,
  payWaysNeeded,
  planPostsPayments,
  type PayWayView,
} from '@/lib/self-added-pay-ways';
import { geocodeAddressWithCity } from '@/lib/geo';
import { refuseLimitedHelper, limitedHelperRefusal } from '@/lib/host-gate';
import { readOneBookingMoney } from '@/lib/event-vendor-money';
import { bookingCostWrite, totalDiffers } from '@/lib/booking-cost-write';
import { floorFlagOf, floorFlagWords } from '@/lib/change-floor';
import { pieceBookingIdsOf } from '@/lib/piece-seats';
import { moveScheduleWithDate } from '@/lib/ceremony-time.server';
import { routes } from '@/lib/routes';
import {
  AGREED_COUNT_FIELD,
  PRICE_BASIS_FIELD,
  agreedCountFromRow,
  basisFromColumn,
  parseAgreedCount,
  parseSelfAddedBasis,
  type SelfAddedBasis,
} from '@/lib/self-added-price-basis';

function isValidCategory(value: unknown): value is VendorCategory {
  return typeof value === 'string' && (VENDOR_CATEGORIES as readonly string[]).includes(value);
}

function isValidStatus(value: unknown): value is VendorStatus {
  return typeof value === 'string' && (VENDOR_STATUSES as readonly string[]).includes(value);
}

const CEREMONY_TYPE_VALUES = [
  'catholic',
  'civil',
  'inc',
  'christian',
  'muslim',
  'cultural',
  'mixed',
] as const;

function asCeremonyType(value: unknown): CeremonyType | null {
  return typeof value === 'string' &&
    (CEREMONY_TYPE_VALUES as readonly string[]).includes(value)
    ? (value as CeremonyType)
    : null;
}

function parseMoney(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

// ============================================================================
// 3-line cost edit (CLAUDE.md 2026-05-31): Service + Transport + Food allowance.
// The couple edits all three together in the vendor workspace Costing section;
// the accordion then rolls them into the card/topbar total via
// buildPlanBudgetModel. Blank field → null (₱0). RLS scopes the update to the
// couple's own event; same auth + parseMoney pattern as the (since-removed) createVendor.
// ============================================================================

/** A refusal with a reason is the ANSWER (`refusalWords`): production hides the words of anything thrown. */
export async function updateVendorCosts(formData: FormData): Promise<void | { status: 'error'; message: string } | { status: 'ok'; note: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const newTotal = parseMoney(formData.get('total_cost_php'));

  // 🔀 A form with every cost on it says what each read when it was opened, and only what was changed on it is written
  // (`lib/costs-from-base.ts`). A page from before that would write every old figure back: it is told to reload.
  const base = readJson(formData.get(COSTS_START_FIELD));
  if (formData.get('price_only') !== '1' && !isBoxes(base)) return { status: 'error', message: SHEET_RELOAD };
  const touched = isBoxes(base) ? costsTouched(base, formData) : undefined;

  // #7 (money bug-hunt): a manual edit of the base total must re-baseline the
  // pax-surcharge bookkeeping — otherwise the stale pax_surcharge_php /
  // pax_quote_base would charge against the NEW total on the next guest-count
  // confirm (wrong amount). Only re-baseline when the total actually CHANGED
  // (the form also carries transport/food). The edited total is the price for
  // the CURRENT pax, so the surcharge re-derives from there (zero until pax
  // grows further).
  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const { data: existingRow } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id, crew_size, crew_meal_covered')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  const existing = existingRow
    ? { ...existingRow, ...(await readOneBookingMoney(supabase, eventId, vendorId)) }
    : existingRow;

  // 🔒 AN ACCEPTED QUOTE IS THE PRICE (controller ruling, 2026-09-19). This
  // form used to overwrite `total_cost_php` with whatever the couple typed —
  // a second writer of a price the supplier's accepted quote already settled.
  // With an accepted marketplace quote the editor does not render
  // (`manualCostingEditorShown`), and this action — the door a stale tab or a
  // hand-built POST still reaches — leaves the three price columns alone and
  // writes only the crew fields. Fails closed: an unreadable quote read writes
  // nothing rather than guessing the price is the couple's to set.
  const existingMarketplaceId =
    (existing as { marketplace_vendor_id?: string | null } | null)?.marketplace_vendor_id ?? null;
  let quoteSettlesPrice = false;
  if (existingMarketplaceId) {
    const { data: quoteRows, error: quoteErr } = await supabase
      .from('vendor_proposals')
      .select(ACCEPTED_QUOTE_SELECT)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', existingMarketplaceId)
      .eq('status', 'accepted')
      .limit(1);
    if (quoteErr) throw new Error(quoteErr.message);
    quoteSettlesPrice = !manualCostingEditorShown({
      isMarketplaceVendor: true,
      acceptedQuote: acceptedQuoteTerms((quoteRows ?? []) as AcceptedQuoteRow[]),
    });
  }

  // 📦 A package settles the price the same way. On its main line the total stands and the rest of the form saves; on a
  // line it covers, only the crew is written.
  let packageSettlesPrice = false;
  if (existingRow) {
    const by = await readPackagePrice(createAdminClient(), vendorId);
    if (by === null) return { status: 'error', message: 'We couldn’t check whether this supplier is part of a package, so nothing was saved. Please try again.' };
    packageSettlesPrice = by === 'booked' || by === 'asked';
    if (by !== 'none') quoteSettlesPrice = by === 'covered';
  }

  // 🤝 A price both sides agreed to stands (lib/agreed-price.ts): the page draws it as fixed and posts none. An older
  // page that still posts another one is told, and nothing of it is saved.
  if (!quoteSettlesPrice && !packageSettlesPrice && existing) {
    const stands = await readAgreedPriceStands(createAdminClient(), vendorId);
    if (stands === null) throw new Error('We couldn’t check the price you agreed to, so nothing was saved. Please try again.');
    if (stands) {
      if (formData.has('total_cost_php') && (!touched || touched.has('total_cost_php')) && totalDiffers(existing, newTotal)) throw new Error(AGREED_PRICE_REFUSED);
      packageSettlesPrice = true;
    }
  }

  // Crew-meal coverage (2026-07-09): when the couple marks this vendor's crew as
  // fed by the event's crew-meal provider, its own crew-meal line
  // (food_allowance_php) is SUPERSEDED — nulled here so the budget rollup counts
  // the crew-meal cost ONCE (in the provider's package), never twice. crew_size
  // is the crew this vendor brings (feeds the provider's derived meal count).
  const crewMealCovered = formData.get('crew_meal_covered') === 'on';
  const crewSizeRaw = formData.get('crew_size');
  const crewSizeNum =
    typeof crewSizeRaw === 'string' && crewSizeRaw.trim() !== '' ? Number(crewSizeRaw) : NaN;
  const crewSize = Number.isFinite(crewSizeNum) ? Math.max(0, Math.trunc(crewSizeNum)) : null;

  // ── PRICE-ONLY WRITES (2026-09-21) ────────────────────────────────────────
  // 🔴 This action rewrites EVERY costing column on each call, reading an
  // absent field as null / false — correct for the workspace Costing form,
  // which always posts all of them. But three callers manage ONLY the price:
  // the bench's inline price control, and the Add-manually and Details
  // sheets. The bench control shipped in #5777 echoing back transport and food
  // and NOT crew, so typing a price on a card silently set `crew_size` to null
  // and `crew_meal_covered` to false — erasing "the event feeds this crew",
  // and with it the food-allowance rule that depends on it.
  // Echoing every column from every caller is how that happened; one more
  // column added here later would repeat it. So a caller that means "just the
  // price" says so, and nothing else on the row is touched.
  const priceOnly = formData.get('price_only') === '1';

  // 🔒 A FIELD YOU CANNOT SEE IS A FIELD YOU DO NOT WRITE (#5936): when the
  // reader hid this booking's amounts (Suppliers delegate, Budget Off), the
  // payload carries NONE of them and the total is never compared — see
  // lib/booking-cost-write.ts, held by lib/a-hidden-price-is-never-erased.test.ts.
  const { payload: updatePayload, totalChanged } = bookingCostWrite({
    priceOnly,
    quoteSettlesPrice,
    packageSettlesPrice,
    existing,
    newTotal,
    transport: parseMoney(formData.get('transport_php')),
    foodAllowance: parseMoney(formData.get('food_allowance_php')),
    crewSize,
    crewMealCovered,
    touched,
    crewFedNow: existing?.crew_meal_covered === true,
  });
  if (totalChanged) {
    // ⚖ OWNER ADD 35: an unread count prices nothing — the save is REFUSED with the words and nothing is written
    // (never a price saved with its guest-count base blanked to null, never the estimate).
    const livePaxRead = await resolveLivePax(supabase, eventId);
    if (livePaxRead === PAX_UNREAD) return { status: 'error', message: PAX_UNREAD_WORDS };
    const livePax = livePaxRead;
    updatePayload.pax_quote_base = livePax;
    updatePayload.pax_surcharge_php = 0;
    updatePayload.cost_basis_pax = livePax;
  }

  // Price-only on a booking whose accepted quote settles the price: there is
  // nothing this caller may change, so write nothing rather than an empty UPDATE.
  if (Object.keys(updatePayload).length === 0) return;

  const { error } = await supabase
    .from('event_vendors')
    .update(updatePayload)
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId);
  if (error) throw new Error(agreedPriceWords(error.message) ?? error.message);

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
  const lines = isBoxes(base) && existing ? costLines(base, formData, existing.money_shown ? existing : { crew_size: existing.crew_size }, new Set(Object.keys(updatePayload))) : [];
  if (lines.length > 0) return { status: 'ok', note: lines.join(' ') };
}

/** The statuses a row becomes when it is BOOKED (`BOOKED_EVENT_VENDOR_STATUSES`) — reaching one is a booking. */
const BOOKING_STATUSES: ReadonlySet<string> = new Set(BOOKED_EVENT_VENDOR_STATUSES);

/** 🔒 Undoing a booking is the hosts' alone, as booking is (owner 2026-11-21). Null = it may go on. The database refuses it
 *  too (`event_vendors_only_a_host_cancels`); a supplier who isn't booked stays anybody's to take off who may edit the list. */
async function onlyTheyCancelABooking(eventId: string, userId: string, status: string | null | undefined): Promise<string | null> {
  if (!status || !(CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(status)) return null;
  if (await coordinatorMoneyScopeAllowed(createAdminClient(), eventId, userId, 'vendor_lock')) return null;
  const words = await eventWordsForEvent(eventId).catch(() => null);
  return `Only ${words?.theOrganizer ?? 'the hosts'} can cancel a booking.`;
}

async function updateVendorStatus(formData: FormData) {
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const status = formData.get('status');

  if (typeof eventId !== 'string' || typeof vendorId !== 'string' || !isValidStatus(status)) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Snapshot the prior state so we can detect the "first-time delivered"
  // transition that triggers the review-request notification below, and
  // the white→BOOKED capacity transition for the schedule-pool gate.
  const placesRead = tellIfThisBookingIsAPlace(vendorId);
  const { data: prev } = await supabase
    .from('event_vendors')
    .select('status, vendor_name, marketplace_vendor_id, service_id, category, contact_email, event_vendor_package_id')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();

  // ── Schedule-pool gate (owner lock 2026-06-12) ─────────────────────────
  // White (considering..contracted) is unlimited and consumes nothing; only
  // BOOKED (deposit_paid/delivered/complete) consumes pool capacity. The
  // acquire fires BEFORE the status write so a full/closed date blocks the
  // flip atomically (the RPC holds the pool row locks); the reverse
  // transition releases via released_at status-flip — never a DELETE.
  // Off-platform vendors (no marketplace_vendor_id) and rows without a
  // booked service degrade open — no shared scheduling primitive.
  const prevRow = prev as {
    status?: VendorStatus;
    vendor_name?: string;
    marketplace_vendor_id?: string | null;
    service_id?: string | null;
    category?: string | null;
    contact_email?: string | null;
    event_vendor_package_id?: string | null;
  } | null;
  const wasConsuming = prevRow?.status
    ? DOWNPAID_STATUSES.has(prevRow.status)
    : false;
  const willConsume = DOWNPAID_STATUSES.has(status);

  // 🔒 ONLY A HOST BOOKS (owner 2026-11-21, *"no booking, no paying"*). `event_vendors_moderator_write` lets a
  // coordinator change a supplier row, so the status flip INTO booked — contracted or downpaid, from a row that was not
  // booked — is refused here for anybody who is not a host. Moving a booked row along (delivered, complete) is
  // not booking and stays theirs; taking it back is the hosts' too (`event_vendors_only_a_host_cancels`).
  if (
    BOOKING_STATUSES.has(status)
    && !(prevRow?.status && BOOKING_STATUSES.has(prevRow.status))
    && !(await coordinatorMoneyScopeAllowed(createAdminClient(), eventId, user.id, 'vendor_lock'))
  ) {
    throw new Error(ONLY_A_HOST_BOOKS);
  }
  let dayTaken = false;
  if (
    !wasConsuming
    && willConsume
    && prevRow?.marketplace_vendor_id
    && (prevRow.service_id || prevRow.category)
  ) {
    // By its service when this row picked one, else by its category (a package's lines carry a category and no
    // service_id), and never twice for one package: `acquireSchedulePoolsForBooking`. The server asks, after the rule
    // above: whoever may move this booking along holds its day, the couple or not.
    {
      dayTaken = !(await bookingDayHeld(createAdminClient(), { eventId, eventVendorId: vendorId, packageBookingId: prevRow.event_vendor_package_id ?? null }));
      const acq = await acquireSchedulePoolsForBooking(createAdminClient(), eventId, vendorId);
      if (acq.status === 'full') {
        throw new Error(
          `That date is fully booked for ${acq.poolLabel || 'this category'} on the supplier's schedule — message the supplier or adjust the date before marking the payment paid.`,
        );
      }
      if (acq.status === 'blocked' || acq.status === 'locked') {
        // PHASE 5: 'locked' is a vendor's explicit hard hold on the date —
        // same couple-facing outcome as a closure block (never who/why).
        throw new Error(
          "The supplier has closed this date on their calendar — message them before marking the payment paid.",
        );
      }
      if (acq.status === 'whitelist') {
        // PHASE 5: the vendor wants to approve bookings on this date first.
        throw new Error(
          "This date needs the supplier to confirm before it can be booked — message them before marking the payment paid.",
        );
      }
      if (acq.status === 'error' || acq.status === 'not_authorized') {
        console.error('[vendors/actions] the day could not be held (status)', vendorId, acq);
        throw new Error(DATE_NOT_CHECKED_NOTHING_RECORDED);
      }
      // 'ok' | 'no_date' | 'no_pools' go on: no day yet, or a supplier with no calendar.
    }
  }

  await placesRead;
  const { data: moved, error } = await supabase
    .from('event_vendors')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .select('vendor_id');
  // Nothing moved = not theirs to change: the server gives back and holds nothing for a change that did not happen.
  if (error || (moved ?? []).length === 0) {
    // The day this call took goes back; one the payment already held stays.
    if (dayTaken) {
      await releaseSchedulePoolsForBooking(createAdminClient(), eventId, vendorId, 'status_downgrade');
    }
    throw new Error(couplesWordsForBookingRefusal(error?.message ?? 'Could not change this booking, so it stands as it was.'));
  }

  // BOOKED → white downgrade frees the date (status-flip, never DELETE).
  // Best-effort: the visible status change already succeeded.
  if (wasConsuming && !willConsume) {
    await releaseSchedulePoolsForBooking(createAdminClient(), eventId, vendorId, 'status_downgrade');
    // …and tell the couples waiting on that date. The status write above
    // already fired event_vendor_reopen_on_release (migration 20271121865976),
    // which un-does the auto-block that closed the date at deposit_paid — so by
    // the time this runs the day is genuinely bookable again. The helper
    // re-reads the calendar and stays silent unless it really is open, so it is
    // safe regardless of ordering. after() keeps the emails off the response.
    // NOT wired to the two rollback releases above (a flip that never landed
    // released nothing) nor to the hard-delete paths, which refuse downpaid rows
    // and therefore never closed a date in the first place.
    after(() =>
      notifyWaitlistIfBookingReleased(vendorId).catch((e) => {
        console.error('[waitlist] auto-notify on booking release failed:', String(e));
      }),
    );
  }

  // 🚪 Coordinator auto-grant — "access is automatic on booking" (owner 2026-06-22 · 2026-11-21). The ONE shared door
  // (lib/coordinator-grant.ts) reads the row fresh and opens the seat only when it is BOOKED and a coordinator's;
  // idempotent, best-effort — it never blocks or rolls back the booking-status write above.
  if (BOOKING_STATUSES.has(status)) await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: vendorId, actorUserId: user.id });

  // Phase-2 review-request emit: the moment a vendor's service is marked
  // delivered (and wasn't already delivered/complete), drop a notification
  // on the couple's tray asking them to leave a review.
  // ⚠ "+ send a Resend email" was written here for months. There is no such
  // email: `review_request` is not on the email allowlist and is declared
  // app-only (lib/couple-supplier-notices.ts; owner 2026-10-11, "we manage
  // without emails"). Failure to emit must never roll back the status change
  // itself, so emitNotification swallows errors internally.
  if (
    status === 'delivered'
    && prev?.status !== 'delivered'
    && prev?.status !== 'complete'
  ) {
    const vendorName = prev?.vendor_name ?? 'your supplier';
    await emitNotification({
      userId: user.id,
      type: 'review_request',
      title: `How was ${vendorName}?`,
      body: 'Their service is marked delivered. Take a minute to leave a public review.',
      relatedUrl: routes.dashboard.vendors.review(eventId, vendorId),
    });
  }

  // A marketplace vendor's booking status just changed — refresh their
  // finalized_booking_count / inquiry_to_booking_pct off the request path
  // (cron-free; after() runs post-response; wrapper swallows its own errors).
  if (prevRow?.marketplace_vendor_id) {
    const vpid = prevRow.marketplace_vendor_id;
    after(() => triggerVendorActivityRecompute(vpid));
    // 🏅 A booking just became delivered/complete — the shop's Events badge may have climbed; its reward is paid and
    // the shop told now, after the response (owner 2026-11-15, "firing when earned").
    if ((status === 'delivered' || status === 'complete') && prev?.status !== 'delivered' && prev?.status !== 'complete') {
      sweepShopBadgesAfter(vpid);
    }
  }

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
}

export async function deleteVendor(formData: FormData): Promise<void | { status: 'error'; message: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read the category before deleting so we know whether removing this pick
  // frees the reception "ground 0" anchor (CLAUDE.md 2026-06-02 directive 3),
  // and the status for the booked-row guard below.
  const { data: removing } = await supabase
    .from('event_vendors')
    .select('category, status, marketplace_vendor_id, lock_request_state')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();

  // Booked rows (deposit_paid+) can't be hard-deleted from the tracker —
  // money has moved and the row holds live schedule-pool reservations.
  // Route through the cancel/dispute flow instead (2026-06-04 conflict
  // audit finding #6; owner status-flip lock 2026-06-12).
  const removingStatus = (removing as { status?: VendorStatus } | null)?.status;
  const notTheirs = await onlyTheyCancelABooking(eventId, user.id, removingStatus);
  if (notTheirs) return { status: 'error', message: notTheirs };
  if (removingStatus && DOWNPAID_STATUSES.has(removingStatus)) {
    throw new Error(
      'This supplier is already booked (first payment recorded). Use the cancel flow on their workspace page instead of deleting.',
    );
  }

  // SUP-67 — the PROPERTY, not the status: any payment logged against this
  // supplier blocks the delete, because `event_vendor_payments` cascades off
  // this row. The status list above never saw the budget page's recorded
  // costs (locked at `contracted`, money in the log). The database refuses it
  // either way (`event_vendors_refuse_delete_with_payments`); asking here is
  // what lets the couple read why instead of a constraint name.
  const refusal = await whyBookingNotTakenBack(supabase, eventId, { vendorId }, 'remove');
  // Answered, not thrown: production replaces the words of a thrown one.
  if (refusal) return { status: 'error', message: refusal.message };

  // Any seat it still holds in the shop's calendar goes with the row (ON DELETE CASCADE), and only if the row goes.
  await tellIfThisBookingIsAPlace(vendorId);
  const { error } = await supabase
    .from('event_vendors')
    .delete()
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  // The quote they had accepted goes with the LAST pick of this shop: its price must not come back as a booking (owner,
  // 25 Dec 2026). While another pick of the shop is still here nothing was cancelled, and the quote stands.
  await retireQuoteOfCancelledBooking(createAdminClient(), {
    eventId,
    vendorProfileId: (removing as { marketplace_vendor_id?: string | null } | null)?.marketplace_vendor_id ?? null,
  });

  // 🔴 THE ROW JUST DELETED MAY HAVE CARRIED A BOOKING REQUEST THE SUPPLIER WAS
  // ASKED TO ANSWER. Deleting it takes the request away exactly as Withdraw
  // does — the answer card disappears from their Today — and until 2026-10-10
  // this door told them nothing. Read off the row BEFORE the delete (it is
  // gone now); a row already booked is not a pending ask whatever marker it
  // carries. Best-effort: the removal is done and a notice must not undo it.
  const removed = (removing ?? null) as {
    status?: VendorStatus;
    marketplace_vendor_id?: string | null;
    lock_request_state?: string | null;
  } | null;
  // The ONE derivation of "is a request still waiting" (lib/lock-request-state.ts)
  // — never the raw column. `true`, not the flag: this asks what the ROW says,
  // exactly as the expiry sweep does, because a request written while the
  // handshake was on is still on the supplier's Today if the flag goes off.
  const tookAnAskAway =
    lockRequestStateOf(
      { status: removed?.status ?? null, lock_request_state: removed?.lock_request_state ?? null },
      true,
    ) === 'requested';
  if (tookAnAskAway && removed?.marketplace_vendor_id) {
    try {
      await tellSupplierLockRequestWithdrawn(createAdminClient(), {
        eventId,
        marketplaceVendorId: removed.marketplace_vendor_id,
      });
    } catch (e) {
      console.error(
        `[deleteVendor] withdrawn-request notify failed for vendor_id=${vendorId} event_id=${eventId}:`,
        e,
      );
    }
  }
  /*
    ⛔ NOT TOLD, AND IT SHOULD BE: a supplier removed while a CONVERSATION is
    still open (no booking request, just a thread). No notification type says
    "the couple set you aside" — `inquiry_displaced` means the thread was
    released because they booked someone else, and this thread is NOT released:
    it stays open and the supplier can still answer and quote. Saying it needs
    a new enum value, i.e. a migration, which was not written on 2026-10-10:

        ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'supplier_removed';

    Until then the supplier's Today keeps showing "Reply to a new inquiry" for
    a couple who removed them.
  */

  // Re-anchor "ground 0" if a RECEPTION venue pick was just removed — the
  // distance chips for every other vendor fall back to the next reception
  // (or leave the existing anchor untouched if none has resolvable coords,
  // never blanking distance). recomputeReceptionAnchor reads coords across
  // RLS, so it takes the service client. Best-effort — never throws.
  if (removing?.category === 'venue') {
    await recomputeReceptionAnchor(createAdminClient(), eventId);
  }

  // Removing the vendor whose lock forced the date is the couple undoing that
  // lock — give the date back. Same shared conditions as the revert path; the
  // helper is a no-op unless the stamp names THIS vendor, nobody else is
  // confirmed, and the date has not already gone out to guests.
  await releaseForcedDate(supabase, { eventId, vendorId });

  // A card that already took itself off the page (`answer_in_place`) must not
  // be answered with a whole-page render — see `lib/answer-in-place.ts`; it
  // pays one refresh later, for every press, when the couple leaves Find.
  if (answersInPlace(formData)) return;
  // Revalidate both surfaces so an incompatible-pick Remove on the event
  // home (PR B 2026-05-22) clears the chip without a hard refresh, and
  // the vendor tracker stays in sync.
  revalidatePath(`/dashboard/${eventId}`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
}

// ============================================================================
// finalizeVendor (2026-05-22) — Lock-this-vendor action from PlanCardCompare.
//
// Flips a vendor's status from 'considering' / 'shortlisted' → 'contracted'
// (the first entry in CONFIRMED_VENDOR_STATUSES from lib/events.ts). Returns
// a Result shape so the client compare drawer can render confirmation /
// hard-single conflict / error states without the "thrown error → page-fault"
// UX that synchronous form actions produce.
//
// Hard-single conflict gate: per CLAUDE.md 2026-05-09 saturation rules. Which
// groups allow only ONE locked vendor at a time is the category's "One per
// event" switch (`service_categories.one_per_event`, owner 2026-10-29 — read
// through lib/one-per-event.ts; LED is multi since that ruling). If the host tries to lock a second
// vendor in one of those groups, the action returns 'hard_single_conflict'
// with the existing locked vendor's info; the UI then offers a Switch flow
// that (a) reverts the existing locked vendor to 'considering' and
// (b) locks the new vendor in one pass.
//
// Multi-host race: per iteration 0048, two hosts (e.g. a couple member + a
// parent_of_bride moderator) could both try to lock different vendors in
// the same hard-single category concurrently. The first lock wins because
// the conflict check reads from the same row that the update would write
// to — the second host sees the conflict modal and chooses Switch or
// Cancel. Acceptable for V1 pilot; tighter row-level locking lands V1.x if
// real contention emerges.
//
// Auth: relies on RLS on event_vendors (same as updateVendorStatus). The
// `if (!user) redirect('/login')` guard keeps the action from running for
// signed-out users; everything beyond that is RLS-enforced.
// ============================================================================

/** What the just-completed lock unlocked — drives the milestone congrats card. */
export type LockMilestone = {
  /** "Reception venue" — the plan-group (or category) the couple just picked. */
  pickedLabel: string;
  /** True when this action ALSO finalized the wedding date (force-to-one flow). */
  dateLocked: boolean;
  /** Set only when the new lock completed a downstream feature's prerequisites. */
  finalizeReady: { featureLabel: string; helper: string; href: string } | null;
};

/** A save the database turned down: its own words go to the log, and the person reads plain ones. */
function notSaved(where: string, error: { message: string }, message: string): { status: 'error'; message: string } {
  console.error(`[${where}] refused:`, error.message);
  return { status: 'error', message };
}
const NOT_SENT = 'The change was not sent. Please try again.';

export type FinalizeVendorResult =
  | {
      status: 'ok';
      vendorId: string;
      lockedStatus: string;
      milestone: LockMilestone;
      /** The category is One per event (`service_categories.one_per_event`) — the client asks "add another?" only when not. */
      onePerEvent: boolean;
    }
  // PR-H: the press was an ASK, not a booking. The supplier now has 48 HOURS to
  // agree or decline; nothing downstream has fired and no money is owed. Only
  // reachable with NEXT_PUBLIC_LOCK_HANDSHAKE_ENABLED on AND a marketplace
  // supplier behind the row — an off-platform name has nobody who could answer,
  // so it still books directly and returns 'ok'.
  | {
      status: 'lock_requested';
      vendorId: string;
      vendorName: string;
      /** ISO. Mirrors the deadline the trigger materialized on the row. */
      expiresAt: string;
      /** 🪑 The card rents by the piece (owner Q2, 20 Nov: no couple picker) — the ask went with no number and the
       *  supplier says how many they can give. FALSE when not, or when the read was refused (logged; the plain
       *  "sent" line is still true). */
      byThePiece?: boolean;
    }
  // Locking this vendor narrows the couple's remaining candidate dates to a
  // single day — so confirming the lock also finalizes the wedding date. The
  // UI surfaces "Locking this service will finally set your date to {date} —
  // continue?"; on confirm it re-calls with confirm_date_lock=1.
  | {
      status: 'date_will_lock';
      vendorId: string;
      vendorName: string;
      resultingDate: string; // 'YYYY-MM-DD'
      dateLabel: string; // "Saturday, September 12, 2027"
      // Owner ruling 2026-09-06 — what ELSE this lock costs, carried on the
      // SAME gate so the couple answers one question, not two in a row. NULL
      // when the announcement is off (see resolveLockImpact) or the lock costs
      // nothing; the modal then renders exactly the date sentence it always has.
      impact: LockImpact | null;
    }
  // Owner ruling 2026-09-06: *"announce that the following builds are no longer
  // possible for you, and these services are no longer possible once you lock
  // this vendor."* This lock kills something but does NOT set the date, so the
  // date gate never fires and nothing else would have said so. The UI opens the
  // same confirm modal; on confirm it re-calls with confirm_lock_impact=1.
  //
  // ⚠ ONLY EVER RETURNED WITH A NON-EMPTY IMPACT. A confirm that always fires
  // gets clicked through unread, which would make the announcement worse than
  // not shipping it — `computeLockImpact().isEmpty` is the gate, not a hint.
  | {
      status: 'lock_will_cost';
      vendorId: string;
      vendorName: string;
      impact: LockImpact;
    }
  | { status: 'not_signed_in' }
  | { status: 'not_secured' }
  | { status: 'not_found' }
  | { status: 'already_locked'; vendorId: string }
  | {
      status: 'hard_single_conflict';
      groupId: string;
      groupLabel: string;
      existingVendorId: string;
      existingVendorName: string;
    }
  // PR A · soft-hold limit reached (Rule 3 of the lock/delete/overlap
  // architecture — CLAUDE.md 2026-05-24 row "Canonical wizard sequence
  // reconciled 38 → 45 + Lock/delete/overlap architecture"). Fires when the
  // target vendor's max_soft_holds_per_date is already filled by N other
  // hosts' contracted-status picks on the same event_date. UI surfaces a
  // polite "{vendorName} already has {existingHoldCount} confirmed soft
  // holds for your wedding date · they only accept {currentLimit}" copy
  // plus a Browse-similar-vendors CTA. Off-platform / custom vendors
  // (marketplace_vendor_id IS NULL) skip the check — no shared scheduling
  // primitive to gate on. Events without wedding_date also skip — no date
  // means no overlap.
  | {
      status: 'soft_hold_limit_reached';
      vendorId: string;
      vendorName: string;
      currentLimit: number;
      existingHoldCount: number;
    }
  // Tier #3 (owner 2026-06-09 · couple picks the slot). The booked service has
  // active time slots but the couple didn't choose one — the UI must surface a
  // picker and resubmit with `service_time_slot_id`. Distinct from the generic
  // 'error' so the client can render the inline picker rather than a red toast.
  | {
      status: 'slot_required';
      vendorId: string;
      vendorName: string;
    }
  // No-Show Downpayment Protection — the booked service's downpayment carries a
  // PROTECTED reservation policy (non-refundable downpayment and/or no-show
  // forfeit) the couple must explicitly acknowledge before the lock commits.
  // The UI surfaces a "Reservation terms" gate with the frozen terms text + a
  // tick-box; on confirm it re-calls with acknowledge_reservation_terms=1. The
  // server snapshots the acknowledged policy into an immutable evidence row at
  // lock. No money moves — this is the couple's consent + the paper trail.
  | {
      status: 'reservation_terms_required';
      vendorId: string;
      vendorName: string;
      policy: PolicySnapshot;
    }
  // Payment-gated lock — HARD server gate (NEXT_PUBLIC_PAYMENT_GATED_LOCK_ENABLED).
  // Every "can I lock" gate has passed, but a marketplace vendor with published
  // payment methods requires the downpayment BEFORE the lock commits. The UI
  // opens the downpayment picker (methods + required screenshot); on submit it
  // re-calls with deposit_method_id + deposit_php + proof, which commits the
  // lock AND records the downpayment atomically. Off-platform / no-published-
  // methods vendors never see this (nothing to pay through) — they lock directly.
  | {
      status: 'downpayment_required';
      vendorId: string;
      vendorName: string;
      methods: CoupleFacingMethod[];
      /** The service's downpayment amount when resolvable (prefill), else null. */
      suggestedAmountPhp: number | null;
      /** The accepted quote's on-lock first payment — the least the lock takes. null = none. */
      minimumAmountPhp: number | null;
    }
  // Coordinator "propose a lock" (corpus spec § 4). When the caller is a
  // coordinator (a non-couple host) and NEXT_PUBLIC_COORDINATOR_PROPOSE_LOCK_ENABLED
  // is on, finalizeVendor does NOT lock — it records a pending
  // vendor_lock_proposals row and returns this so the couple can confirm.
  // Money-adjacent guard (locking seeds the payment schedule).
  | { status: 'proposed'; vendorId: string; vendorName: string }
  // Booking-requires-verified gate (owner 2026-07-24: "they can only book
  // customers if they are verified"). A MARKETPLACE vendor can only be LOCKED
  // once its vendor_profiles.verification_state = 'verified'. Returned before
  // any write so the couple sees a friendly "still verifying" message; the DB
  // trigger event_vendors_require_verified_before_lock is the hard guard that
  // also catches the wizard + package-cascade + slot-RPC write paths.
  // Off-platform / manual vendors carry no verification concept and never hit
  // this. Grandfathered: already-locked rows return 'already_locked' first.
  | { status: 'vendor_not_verified'; vendorId: string; vendorName: string }
  /** 🚪 Bookings are closed on Setnayan (owner 2026-11-02, `lib/bookings-open.ts`, door 2). */
  | { status: 'bookings_closed'; vendorId: string }
  /** `held` = the supplier booked here now can't be switched from: why, and the way on. */
  | { status: 'error'; message: string; held?: { vendorId: string; refusal: CancelRefusal } };

const LOCKED_STATUS: VendorStatus = 'contracted';

// True when a lock write lost the hard-single race to a concurrent host: the
// event_vendors_hard_single_lock_uniq partial index (migration 20261210000000)
// rejects the second CONFIRMED row in a hard-single group with 23505.
function isHardSingleUniqueViolation(
  err: { code?: string; message?: string; details?: string } | null | undefined,
): boolean {
  if (!err || err.code !== '23505') return false;
  return `${err.message ?? ''} ${err.details ?? ''}`.includes(
    'event_vendors_hard_single_lock_uniq',
  );
}

// Re-read the now-locked sibling so a lost-the-race write surfaces the SAME
// Switch/Cancel modal as the early fast-path check. Returns null if the
// sibling can't be resolved (caller then falls back to a generic error).
async function buildHardSingleConflict(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  vendorId: string,
  groupId: string | null,
  groupCategories: VendorCategory[],
): Promise<Extract<FinalizeVendorResult, { status: 'hard_single_conflict' }> | null> {
  const { data: siblings } = await supabase
    .from('event_vendors')
    .select('vendor_id, vendor_name, status')
    .eq('event_id', eventId)
    .in('category', groupCategories as unknown as string[])
    .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[])
    .is('archived_at', null)
    .neq('vendor_id', vendorId)
    .limit(1);
  const sib = siblings?.[0];
  if (!sib) return null;
  const { PLAN_GROUPS: planGroups } = await import('@/lib/wedding-plan-groups');
  const groupRow = planGroups.find((g) => g.id === groupId);
  return {
    status: 'hard_single_conflict',
    groupId: groupId ?? '',
    groupLabel: groupRow?.label ?? groupId ?? 'this category',
    existingVendorId: sib.vendor_id as string,
    existingVendorName: sib.vendor_name as string,
  };
}

/**
 * What does locking this vendor COST the couple? — owner ruling 2026-09-06.
 *
 * Returns NULL for "say nothing", which is the answer in every case where a
 * warning would be a guess or a lie:
 *
 *  • **The announcement is off.** It rides `isExploreReplanEnabled()` — and that
 *    is a correctness gate, not a rollout habit. With the flag OFF, Load applies
 *    every pick a snapshot holds (`build-compare.tsx` only calls
 *    `planPicksToApply` when `replan` is true) so a lock costs a saved plan
 *    NOTHING, and the soft convergence tier never runs so no vendor is ever
 *    sunk. Warning about either would describe a product the couple is not
 *    using. `isBudgetBuildEnabled()` joins it because saved plans and the bench
 *    both live inside the Build takeover.
 *  • **The press is only an ASK.** Under the lock handshake a marketplace press
 *    writes `lock_request_state='pending'` and NOT `status='contracted'`, so no
 *    category is settled, no plan becomes un-loadable and the date window does
 *    not move. Announcing losses at request time would be the same defect
 *    §6.1 keeps out of the date gate: acting on a supplier's answer before they
 *    have given one.
 *  • **A read failed.** Every read here aborts the whole computation rather
 *    than degrading to an empty list. That is not the "reads are honest"
 *    pattern — it is the opposite failure that matters here: a refused
 *    `event_vendors` read would make `lockedGroupIds` empty, which makes plans
 *    that DIED THREE LOCKS AGO look newly killed by this one. Under-warning is
 *    recoverable; naming a casualty that isn't one is not.
 *
 * Cost: four small reads plus the SAME batched `getBatchVendorAvailableDays`
 * the bench uses, on a deliberate, rare press. It re-reads `events` rather than
 * threading state through the hardened date gate below — one indexed row, for
 * not touching a gate that guards the couple's wedding date.
 */
async function resolveLockImpact(args: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  eventId: string;
  targetVendorId: string;
  /** The plan group this lock settles. Null ⇒ nothing to settle, no impact. */
  groupId: string | null;
  /** True when this press is a handshake REQUEST, not a booking. */
  handshakeAsk: boolean;
  /** True once the couple has already answered this modal. */
  alreadyConfirmed: boolean;
}): Promise<LockImpact | null> {
  if (args.handshakeAsk || args.alreadyConfirmed || !args.groupId) return null;
  if (!isExploreReplanEnabled() || !isBudgetBuildEnabled()) return null;

  try {
    const [{ data: evRow, error: evErr }, { data: vendorRows, error: vendorErr }] =
      await Promise.all([
        args.supabase
          .from('events')
          .select('event_date, event_date_precision, date_candidates, date_mode, date_months')
          .eq('event_id', args.eventId)
          .maybeSingle(),
        args.supabase
          .from('event_vendors')
          .select('vendor_id, vendor_name, category, status, marketplace_vendor_id')
          .eq('event_id', args.eventId)
          .is('archived_at', null),
      ]);
    if (evErr || vendorErr || !Array.isArray(vendorRows)) return null;

    const [{ data: buildRows, error: buildErr }, { data: pickRows, error: pickErr }] =
      await Promise.all([
        args.supabase
          .from('budget_builds')
          .select('build_id, label, title, created_at, snapshot')
          .eq('event_id', args.eventId),
        args.supabase
          .from('event_build_picks')
          .select('vendor_id')
          .eq('event_id', args.eventId),
      ]);
    // A refused saved-plans read is the couple's own work reading as absent —
    // the exact shape `page.tsx` calls out. Here it would UNDER-report, so we
    // say nothing at all rather than "this lock is free" on missing evidence.
    if (buildErr || pickErr || !Array.isArray(buildRows) || !Array.isArray(pickRows)) {
      return null;
    }

    const rows: ImpactVendorRow[] = vendorRows.map((r) => ({
      vendorId: r.vendor_id as string,
      name: (r.vendor_name as string | null) ?? 'Your supplier',
      category: (r.category as string | null) ?? null,
      status: (r.status as string | null) ?? null,
      profileId: (r.marketplace_vendor_id as string | null) ?? null,
    }));

    // ── The plans half ──────────────────────────────────────────────────────
    const lockedGroupIds = lockedGroupIdsFromVendorRows(rows);
    const savedPlans = savedPlansFromBuildRows(buildRows as unknown as ImpactBuildRow[]);

    // ── The services half ───────────────────────────────────────────────────
    // Computed with `build-date-window.ts` — the module the bench renders from
    // — twice: as things stand, and with this vendor folded in as locked. The
    // DIFF is what this lock costs. When no probe window resolves (a committed
    // day, or a year-precision date), both sets are empty and the services half
    // is simply absent — never guessed.
    const probe = resolveProbeWindow({
      eventDate: (evRow as { event_date?: string | null } | null)?.event_date ?? null,
      precision:
        (evRow as { event_date_precision?: string | null } | null)?.event_date_precision ?? null,
      candidates: Array.isArray((evRow as { date_candidates?: unknown } | null)?.date_candidates)
        ? ((evRow as { date_candidates: unknown[] }).date_candidates.filter(
            (c): c is string => typeof c === 'string',
          ))
        : null,
      months: { mode: (evRow as { date_mode?: string | null } | null)?.date_mode, list: (evRow as { date_months?: unknown[] | null } | null)?.date_months },
    });

    let sunkBefore: ReturnType<typeof sunkVendors> = [];
    let sunkAfter: ReturnType<typeof sunkVendors> = [];
    if (probe && !probe.anchored) {
      const profileIds = [
        ...new Set(rows.map((r) => r.profileId).filter((p): p is string => !!p)),
      ];
      if (profileIds.length > 0) {
        const [ys, ms, ds] = probe.rangeStart.split('-').map(Number);
        const [ye, me, de] = probe.rangeEnd.split('-').map(Number);
        const availByProfile = await getBatchVendorAvailableDays(
          createAdminClient(),
          profileIds,
          new Date(ys ?? 1970, (ms ?? 1) - 1, ds ?? 1),
          new Date(ye ?? 1970, (me ?? 1) - 1, de ?? 1),
        );
        // Clip to the probe window, exactly as the page does — a profile the
        // helper could not answer for stays ABSENT, never an empty set (which
        // would read as "free nowhere" and sink a vendor on a calendar flake).
        const probeKeys = new Set(probe.dayKeys);
        const freeDaysByProfileId = new Map<string, ReadonlySet<string>>();
        for (const [profileId, days] of availByProfile) {
          freeDaysByProfileId.set(
            profileId,
            new Set([...days].filter((k) => probeKeys.has(k))),
          );
        }
        const { membersBefore, membersAfter, bench } = lockImpactTeams({
          rows,
          candidateVendorIds: (pickRows as Array<{ vendor_id: string }>).map((r) => r.vendor_id),
          freeDaysByProfileId,
          targetVendorId: args.targetVendorId,
        });
        sunkBefore = sunkVendors({ probe, members: membersBefore, bench });
        sunkAfter = sunkVendors({ probe, members: membersAfter, bench });
      }
    }

    return computeLockImpact({
      groupId: args.groupId,
      lockedGroupIds,
      savedPlans,
      sunkBefore,
      sunkAfter,
    });
  } catch {
    // A calendar or PostgREST flake must never block a lock the couple wants,
    // and must never fabricate a casualty. Say nothing.
    return null;
  }
}

export async function finalizeVendor(
  formData: FormData,
): Promise<FinalizeVendorResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const overrideExistingRaw = formData.get('override_existing');
  const overrideExisting = overrideExistingRaw === '1' || overrideExistingRaw === 'true';
  // Tier #3 — the couple's chosen time slot (owner 2026-06-09). Only meaningful
  // when the booked service has active slots; ignored otherwise.
  const chosenSlotIdRaw = formData.get('service_time_slot_id');
  const chosenSlotId =
    typeof chosenSlotIdRaw === 'string' && chosenSlotIdRaw.length > 0
      ? chosenSlotIdRaw
      : null;
  // Set by the date-lock confirmation modal — the couple agreed that locking
  // this vendor (which narrows their candidates to one) also finalizes the date.
  const confirmDateLockRaw = formData.get('confirm_date_lock');
  const confirmDateLock = confirmDateLockRaw === '1' || confirmDateLockRaw === 'true';
  // Set by the lock-impact confirmation (owner 2026-09-06) — the couple has
  // been shown which saved plans and which bench vendors this lock closes, and
  // said go ahead. `confirm_date_lock` counts too: that modal carries the same
  // lists, so answering it answers this. Two flags, one consent.
  const confirmLockImpactRaw = formData.get('confirm_lock_impact');
  const confirmLockImpact = confirmLockImpactRaw === '1' || confirmLockImpactRaw === 'true';
  // No-Show Downpayment Protection — set when the couple ticked the reservation-
  // terms acknowledgement in the lock gate. Drives the acknowledgement snapshot.
  const ackTermsRaw = formData.get('acknowledge_reservation_terms');
  const acknowledgedReservationTerms = ackTermsRaw === '1' || ackTermsRaw === 'true';

  if (typeof eventId !== 'string' || eventId.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }
  if (typeof vendorId !== 'string' || vendorId.length === 0) {
    return { status: 'error', message: 'Missing supplier id' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }
  // Anon-draft guard: locking a vendor emits booking_confirmed to that vendor.
  // An anon couple can't reach here without first inquiring (already gated), so
  // this is defense-in-depth — secure the account before contracting a vendor.
  if (user.is_anonymous) {
    return { status: 'not_secured' };
  }

  // Read the target vendor and any already-locked siblings in one trip.
  // marketplace_vendor_id added 2026-05-22 — drives the auto-add cascade
  // below. Off-platform / custom vendors (where the host typed the
  // vendor name themselves and has no vendor_profiles link) won't have
  // OTHER services to cascade in from, so the cascade is gated on the
  // marketplace link being non-null.
  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const placesRead = tellIfThisBookingIsAPlace(vendorId);
  const { data: targetVendorRow, error: targetErr } = await supabase
    .from('event_vendors')
    // The change lines ride along (named-FK embed) so the downpayment below is a
    // share of the agreed total NOW — a change order can be accepted before a
    // lock (owner 2026-09-11, "Show the total now"). A refused embed lands in
    // `targetErr` and the lock stops with the message, as any refused read does.
    .select(
      `vendor_id, category, status, vendor_name, marketplace_vendor_id, manual_vendor_id, service_id, ${CHANGE_LINES_EMBED}`,
    )
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();
  const targetVendor = targetVendorRow
    ? { ...targetVendorRow, ...(await readOneBookingMoney(supabase, eventId, vendorId)) }
    : targetVendorRow;
  if (targetErr) {
    return { status: 'error', message: targetErr.message };
  }
  if (!targetVendor) {
    return { status: 'not_found' };
  }

  const targetCategory = targetVendor.category as VendorCategory;

  // Already locked → idempotent no-op. Surface the state to the caller
  // so the UI can collapse the action without a misleading "succeeded".
  if (
    typeof targetVendor.status === 'string' &&
    (CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(targetVendor.status)
  ) {
    return { status: 'already_locked', vendorId };
  }

  // ── Booking requires a VERIFIED vendor (owner 2026-07-24) ─────────────────
  // A marketplace vendor can only be BOOKED/LOCKED once verified. This is the
  // friendly, couple-facing PRE-CHECK; the DB trigger
  // (event_vendors_require_verified_before_lock) is the HARD guard that also
  // covers the wizard + package-cascade + slot-RPC write paths. Runs BEFORE the
  // coordinator propose-lock branch so a coordinator can't even PROPOSE an
  // unverified vendor. Off-platform / manual vendors (no marketplace_vendor_id)
  // have no verification concept → lock directly. Grandfathering is automatic:
  // an already-locked row returned 'already_locked' above and never reaches
  // here, so existing contracted rows with (now-)unverified vendors are safe.
  // The read uses the admin client (public RLS on vendor_profiles is
  // verified-only; the couple already proved they own this booking above).
  if (targetVendor.marketplace_vendor_id) {
    // 🚪 DOOR 2 · BOOKINGS CLOSED (owner 2026-11-02). A closed platform books nobody; the trigger is the backstop.
    if (!(await areBookingsOpen())) return { status: 'bookings_closed', vendorId };
    // 🧪 A REAL EVENT NEVER BOOKS A DEMO SHOP, a demo event never books a real one (owner 2026-11-06,
    // lib/demo-scope.ts). The trigger `refuse_demo_cross_booking` is the backstop.
    const demoRefusal = await demoBookingRefusal(createAdminClient(), {
      eventId,
      vendorProfileId: targetVendor.marketplace_vendor_id as string,
    });
    if (demoRefusal) return { status: 'error', message: demoRefusal };
    const bookable = await isMarketplaceVendorBookable(
      createAdminClient(),
      targetVendor.marketplace_vendor_id,
    );
    if (!bookable) {
      return {
        status: 'vendor_not_verified',
        vendorId,
        vendorName: (targetVendor.vendor_name as string | null) ?? 'this supplier',
      };
    }
    // 🤝 A shop they had only saved, booked after the last day: "They worked our event" first (`workedOurEventFirst`).
    const after = await workedOurEventFirst(createAdminClient(), eventId, targetVendor.marketplace_vendor_id as string);
    if (after) return { status: 'error', message: after };
  }

  // Coordinator "propose a lock" (corpus spec § 4) — money-adjacent guard.
  // Locking commits the couple to a vendor and seeds the payment schedule, so a
  // coordinator (a non-couple host) may only PROPOSE it; the couple confirms.
  // Flag-gated: OFF = coordinators lock directly (current behavior via the
  // event_vendors_moderator_write RLS policy).
  if (isCoordinatorProposeLockEnabled()) {
    const { data: coupleMember } = await supabase
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('member_type', 'couple')
      .maybeSingle();
    if (!coupleMember) {
      // Record a pending proposal instead of locking. Idempotent — the partial
      // unique index (one pending per vendor) collapses re-proposals; a
      // duplicate 23505 is a no-op, the proposal already stands.
      await createAdminClient()
        .from('vendor_lock_proposals')
        .insert({
          event_id: eventId,
          event_vendor_id: vendorId,
          proposed_by_user_id: user.id,
        });
      return {
        status: 'proposed',
        vendorId,
        vendorName: targetVendor.vendor_name ?? 'this supplier',
      };
    }
  }

  // 🔒 ONLY A HOST BOOKS (owner 2026-11-21, *"no booking, no paying"*). A direct lock commits the couple to a supplier
  // and seeds the payment schedule; a coordinator finds, recommends and shortlists instead. No opt-in scope, no
  // control: `coordinatorMoneyScopeAllowed` is true for a host alone. Runs AFTER the propose-lock branch, so that flag
  // (if ever ON) keeps its propose path — a proposal books nothing.
  {
    const lockAllowed = await coordinatorMoneyScopeAllowed(
      createAdminClient(),
      eventId,
      user.id,
      'vendor_lock',
    );
    if (!lockAllowed) {
      return {
        status: 'error',
        message:
          ONLY_A_HOST_BOOKS,
      };
    }
  }

  // Hard-single conflict check. The DB enforces the invariant via the
  // event_vendors_hard_single_lock_uniq partial index (migration
  // 20261210000000) no matter which write path runs; this early read is the
  // FAST-PATH UX that surfaces the Switch/Cancel modal before we attempt the
  // write. The two write paths below convert a lost-the-race 23505 into the
  // same modal.
  const groupId = planGroupForCategory(targetCategory);
  // ONE PER EVENT is read, not listed (owner 2026-10-29). A refused read must not lock as if "none" were one per
  // event — say so and stop; the database guard would refuse a second booking anyway.
  const onePerEvent = await readOnePerEventGroups(supabase);
  if (!onePerEvent.ok) {
    return { status: 'error', message: 'Couldn’t check this category just now — try booking again.' };
  }
  const isHardSingle = isOnePerEventGroup(groupId, onePerEvent.groups);
  const groupCategories: VendorCategory[] = isHardSingle
    ? VENDOR_CATEGORIES.filter((c) => planGroupForCategory(c) === groupId)
    : [];
  let existingLocked:
    | { vendor_id: string; vendor_name: string; category: VendorCategory }
    | null = null;

  if (isHardSingle) {
    const { data: lockedSiblings, error: lockedErr } = await supabase
      .from('event_vendors')
      .select('vendor_id, vendor_name, category, status')
      .eq('event_id', eventId)
      .in('category', groupCategories as unknown as string[])
      .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[])
      .is('archived_at', null)
      .neq('vendor_id', vendorId)
      .limit(1);
    if (lockedErr) {
      return { status: 'error', message: lockedErr.message };
    }
    const sibling = lockedSiblings?.[0];
    if (sibling) {
      existingLocked = {
        vendor_id: sibling.vendor_id as string,
        vendor_name: sibling.vendor_name as string,
        category: sibling.category as VendorCategory,
      };
    }
  }

  if (existingLocked) {
    // Switching takes the booked one back, so it is asked first: where that is refused, Switch is never offered.
    const refusal = await whyBookingNotTakenBack(supabase, eventId, { vendorId: existingLocked.vendor_id }, 'undo');
    if (refusal) {
      const message = `${existingLocked.vendor_name} is already booked for this. ${refusal.message}`;
      return { status: 'error', message, held: { vendorId: existingLocked.vendor_id, refusal: { ...refusal, message } } };
    }
  }

  if (existingLocked && !overrideExisting) {
    // Surface the conflict to the UI for the Switch / Cancel modal.
    // Use the canonical group label (defer to the call site if it wants
    // to label it differently — the server returns the groupId so the
    // client can resolve the label from PLAN_GROUPS).
    const { PLAN_GROUPS: planGroups } = await import('@/lib/wedding-plan-groups');
    const groupRow = planGroups.find((g) => g.id === groupId);
    return {
      status: 'hard_single_conflict',
      groupId: groupId ?? '',
      groupLabel: groupRow?.label ?? groupId ?? 'this category',
      existingVendorId: existingLocked.vendor_id,
      existingVendorName: existingLocked.vendor_name,
    };
  }

  await placesRead;
  // Switch flow: revert the existing locked vendor to 'considering' so the
  // host's prior research stays on the card but doesn't double-occupy the
  // hard-single slot. We don't delete the row — the host can re-lock the
  // other vendor later if they change their mind.
  if (existingLocked && overrideExisting) {
    const { error: revertErr } = await supabase
      .from('event_vendors')
      .update({ status: 'considering', updated_at: new Date().toISOString() })
      .eq('vendor_id', existingLocked.vendor_id)
      .eq('event_id', eventId);
    if (revertErr) {
      // Refused after the question above said yes: a payment may have been confirmed in between, so it is asked again.
      console.error('[supabase-error] finalizeVendor · switch from:event_vendors.update', revertErr);
      const since = await whyBookingNotTakenBack(supabase, eventId, { vendorId: existingLocked.vendor_id }, 'undo');
      return {
        status: 'error',
        message: since
          ? `${existingLocked.vendor_name} is already booked for this. ${since.message}`
          : `We couldn’t switch from ${existingLocked.vendor_name}, so nothing was changed. Try again.`,
      };
    }
  }

  // ── IS THIS PRESS AN ASK, OR A BOOKING? ───────────────────────────────────
  // Owner ruling 2026-07-27: a lock is a REQUEST — the supplier's yes is what
  // books them (vendor_agree_to_lock, migration 20271143289546).
  //
  // ⚠ THE marketplace_vendor_id HALF IS NOT DEFENSIVE, IT IS THE MAJORITY CASE.
  // 44 of 45 bookings in production are off-platform (measured 2026-08-15) —
  // a name the couple typed, with no Setnayan account behind it. Nobody can
  // ever answer a request addressed to one, and the DB agrees: the shipped
  // CHECK `event_vendors_lock_request_marketplace_chk` makes
  // lock_request_state='pending' a constraint violation when
  // marketplace_vendor_id IS NULL. Without this branch, pressing Lock on the
  // ordinary case would throw a raw Postgres string at the couple.
  // So: no counterparty ⇒ keep today's direct lock, byte-identical.
  const handshakeAsk = isLockHandshakeEnabled() && !!targetVendor.marketplace_vendor_id;

  // ── What does this lock COST? (owner 2026-09-06) ─────────────────────────
  // *"of course adjustments on the saved build will change when a vendor is
  // locked, and announce that the following builds are no longer possible for
  // you, and these services are no longer possible once you lock this vendor."*
  //
  // Both consequences were already REAL and already computed — `isPlanLoadable`
  // has been silently disabling the Load button, and the convergence tier has
  // been silently sinking bench cards. They were just never said before the
  // couple committed. Resolved HERE, once, so the date gate below can carry the
  // lists on its own confirm rather than showing a second modal after it.
  // NULL ⇒ announce nothing; see resolveLockImpact for every reason it can be.
  const lockImpact = await resolveLockImpact({
    supabase,
    eventId,
    targetVendorId: vendorId,
    groupId,
    handshakeAsk,
    alreadyConfirmed: confirmLockImpact || confirmDateLock,
  });

  // ── Candidate-date narrowing gate (date-as-output, force-to-one) ─────────
  // If the couple has NOT yet locked a wedding date but committed candidate
  // dates at onboarding, locking this marketplace vendor narrows those
  // candidates to the days every locked vendor (the already-contracted ones +
  // this target) is free. When that leaves exactly ONE candidate, confirming
  // the lock should ALSO finalize the wedding date — so we gate behind a
  // confirmation: return 'date_will_lock' unless the couple already confirmed.
  // forcedDateKey is carried to the post-lock block, which writes the date.
  // Off-platform vendors (no marketplace profile) can't constrain a date and
  // never trigger this gate.
  //
  // 🔴 SKIPPED ENTIRELY WHEN THIS PRESS IS ONLY AN ASK, and that is a live
  // defect fix rather than tidiness. The gate builds its constraining set as
  // the already-confirmed vendors PLUS THIS TARGET, added explicitly — so under
  // the handshake, merely ASKING would narrow the couple's candidates against a
  // supplier who has not agreed and can still decline, return 'date_will_lock',
  // and on confirmation write the couple's FINAL wedding date at request time.
  // The date would then survive the decline, because the write is
  // `.is('event_date', null)`-guarded and nothing clears it.
  // Owner 2026-08-04 §6.1: the date is a property of the EVENT narrowing to one
  // candidate, never of one supplier's answer. Re-running the narrowing at the
  // agreement is slice B; asking must simply not touch the date.
  let forcedDateKey: string | null = null;
  if (targetVendor.marketplace_vendor_id && !handshakeAsk) {
    const { data: dateRow } = await supabase
      .from('events')
      .select('event_date, date_candidates')
      .eq('event_id', eventId)
      .maybeSingle();
    const existingDate = (dateRow as { event_date?: string | null } | null)?.event_date ?? null;
    // 💍 A candidate before December 19, 2026 is not a date this event may take (owner
    // 2026-11-01, lib/event-date-floor.ts) — dropped before narrowing, so no lock ever
    // writes it. The founders' events keep every candidate.
    const candidates = await candidatesOnOrAfterFirstEventDay(
      Array.isArray((dateRow as { date_candidates?: unknown } | null)?.date_candidates)
        ? ((dateRow as { date_candidates: unknown[] }).date_candidates).filter(
            (s): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s),
          )
        : [],
      () => eventDateFloorExempt(supabase, { eventId }),
    );

    if (!existingDate && candidates.length > 0) {
      // Profile ids of vendors that constrain the date: already-locked
      // marketplace vendors + this target.
      const { data: lockedRows } = await supabase
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', eventId)
        .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[])
        .is('archived_at', null)
        .not('marketplace_vendor_id', 'is', null);
      const profileIds = [
        ...new Set<string>([
          ...(lockedRows ?? []).map((r) => r.marketplace_vendor_id as string),
          targetVendor.marketplace_vendor_id,
        ]),
      ];

      const sorted = [...candidates].sort();
      const [ys = 2027, ms = 1, ds = 1] = (sorted[0] ?? '2027-01-01').split('-').map(Number);
      const [ye = 2027, me = 1, de = 1] = (sorted[sorted.length - 1] ?? sorted[0] ?? '2027-01-01')
        .split('-')
        .map(Number);
      const avail = await getBatchVendorAvailableDays(
        createAdminClient(),
        profileIds,
        new Date(ys, ms - 1, ds),
        new Date(ye, me - 1, de),
      );
      const viable = intersectViableCandidates(candidates, avail, profileIds);

      if (viable.length === 1) {
        forcedDateKey = viable[0]!;
        if (!confirmDateLock) {
          return {
            status: 'date_will_lock',
            vendorId,
            vendorName: targetVendor.vendor_name as string,
            resultingDate: forcedDateKey,
            dateLabel: formatCandidateDate(forcedDateKey),
            // One modal, both facts. A couple told "this sets your date", then
            // told "and it closes these plans" on a second screen, is being
            // asked to re-decide something they just decided.
            impact: lockImpact && !lockImpact.isEmpty ? lockImpact : null,
          };
        }
      }
    }
  }

  // ── The announcement, when the date gate did NOT fire ────────────────────
  // Owner ruling 2026-09-06 (asked which locks should warn): EVERY lock that
  // kills something, not only the date-setting one. Silent when a lock costs
  // nothing — `isEmpty` is what keeps this from becoming a nag, and a nag is
  // clicked through without reading.
  //
  // Placed after the date gate so a date-setting lock shows ONE modal carrying
  // both, and before every write so the couple can still say no. Nothing has
  // been written at this point.
  if (lockImpact && !lockImpact.isEmpty) {
    return {
      status: 'lock_will_cost',
      vendorId,
      vendorName: targetVendor.vendor_name as string,
      impact: lockImpact,
    };
  }

  // No-Show Downpayment Protection — reservation-terms acknowledgement gate.
  //
  // If the booked service's downpayment (seq 0) carries a PROTECTED policy
  // (non-refundable downpayment and/or no-show forfeit), the couple must
  // explicitly acknowledge the terms before the lock commits. We resolve the
  // policy + its frozen snapshot here (BEFORE any lock side-effect: the slot
  // acquire and the status flip below), so a couple who hasn't ticked the box
  // is sent back the 'reservation_terms_required' result to surface the gate.
  // Setnayan holds no money — this records the couple's consent + (post-lock)
  // freezes the policy text into immutable evidence for a forfeit dispute.
  //
  // Only marketplace services carry a schedule (off-platform/manual vendors have
  // no vendor_services row), so the gate is naturally scoped to them. Reading
  // the template needs the vendor's owner-RLS'd rows — use the admin client
  // (the couple has already proven they own this booking via the supabase
  // lookups above). reservationSnapshot is reused by the post-lock evidence
  // write so the policy is read once.
  let reservationSnapshot: PolicySnapshot | null = null;
  if (targetVendor.marketplace_vendor_id && targetVendor.service_id) {
    const { data: schedRows } = await createAdminClient()
      .from('vendor_service_payment_schedules')
      .select('*')
      .eq('vendor_service_id', targetVendor.service_id)
      .order('seq', { ascending: true });
    const rows = (schedRows ?? []) as PaymentScheduleItemRow[];
    const policy = downpaymentPolicyFromRows(rows);
    if (isProtectedPolicy(policy) && policy) {
      const dpRow = rows.find((r) => r.seq === 0) ?? null;
      const totalCostPhp = agreedTotalNow(
        targetVendor.total_cost_php as number | string | null,
        (targetVendor as { change_lines?: ChangeLineRow[] | null }).change_lines,
      );
      // Resolve the downpayment amount for the evidence snapshot when possible.
      //
      // 🔴 THIS ROUNDED TO THE WHOLE PESO AND THE RESULT IS PERSISTED, not
      // merely shown: `reservationSnapshot` is both the text the couple is
      // gated on ("reservation_terms_required") and the evidence row written
      // after the lock. The downpayment is the very first money the couple is
      // asked to send, so a rounded figure here is an instruction to transfer
      // an amount the schedule does not name. Same centavo-exact helpers
      // `computePlanInstances` uses — one rule, two call sites, no third
      // spelling.
      let downpaymentAmountPhp: number | null = null;
      if (dpRow) {
        if (dpRow.amount_kind === 'fixed' && dpRow.amount_centavos != null) {
          downpaymentAmountPhp = centavosToPhp(dpRow.amount_centavos);
        } else if (
          dpRow.amount_kind === 'percent' &&
          dpRow.percent_bps != null &&
          totalCostPhp != null
        ) {
          downpaymentAmountPhp = pctOfTotalPhp(totalCostPhp, dpRow.percent_bps);
        }
      }
      reservationSnapshot = {
        ...policy,
        downpayment_label: dpRow?.label ?? null,
        downpayment_amount_php: downpaymentAmountPhp,
      };
      // Gate: the couple must have ticked the acknowledgement. Surface the terms
      // so the UI can render the gate with the exact policy text.
      if (!acknowledgedReservationTerms) {
        return {
          status: 'reservation_terms_required',
          vendorId,
          vendorName: targetVendor.vendor_name as string,
          policy: reservationSnapshot,
        };
      }
    }
  }

  // ── Payment-gated lock · HARD server gate ────────────────────────────────
  // (NEXT_PUBLIC_PAYMENT_GATED_LOCK_ENABLED). Every couple-interaction gate above
  // has passed. A MARKETPLACE vendor that PUBLISHES payment methods now requires
  // the downpayment BEFORE the lock commits — the gate is enforced server-side at
  // each commit point below (slot-acquire + the generic lock write), so a lock
  // can't slip through without it. When the couple submits the downpayment
  // (deposit_method_id + deposit_php + proof), we validate it here (pre-commit)
  // and persist it AFTER a successful commit. Off-platform / no-published-methods
  // vendors have nothing to pay through → the gate no-ops and they lock directly.
  const dpFlagOn = isPaymentGatedLockEnabled();
  const dpMethodIdRaw = formData.get('deposit_method_id');
  const dpProvided =
    typeof dpMethodIdRaw === 'string' && dpMethodIdRaw.length > 0;
  // ⚠ NOTHING IS OWED FOR AN ASK. Under the handshake, payment is steps 3-4 —
  // the supplier sends a payment request AFTER agreeing. Leaving this gate armed
  // would make the couple pay real pesos and upload a screenshot at step 1, to a
  // supplier who has not said yes and may decline, inverting the owner's own
  // ordering. (Currently inert either way: NEXT_PUBLIC_PAYMENT_GATED_LOCK_ENABLED
  // is unset in production. Two dark flags that become wrong together is exactly
  // the seam this codebase keeps getting bitten by, so it is closed here rather
  // than left to the day somebody flips the other one.)
  const dpWantGate = dpFlagOn && !!targetVendor.marketplace_vendor_id && !handshakeAsk;
  let dpMethodsCache: CoupleFacingMethod[] | null = null;
  const getDpMethods = async (): Promise<CoupleFacingMethod[]> => {
    if (dpMethodsCache) return dpMethodsCache;
    dpMethodsCache = await fetchPublishedMethodsForCouple({
      authedClient: supabase,
      adminClient: createAdminClient(),
      eventId,
      eventVendorId: vendorId,
    });
    return dpMethodsCache;
  };

  // Pre-commit VALIDATION when the couple submitted a downpayment: the chosen
  // method must be one of THIS vendor's published methods (blocks a forged id),
  // the amount > 0, and the proof present. Invalid → return before committing.
  let dpChosen: CoupleFacingMethod | null = null;
  let dpAmountPhp: number | null = null;
  // THE LOCK DOWNPAYMENT IS HELD TO THE SAME MINIMUM AS "Record deposit"
  // (2026-09-20 · #5717 follow-up b). When the supplier's ACCEPTED quote names
  // an on-lock first payment, less than it is refused — the one rule,
  // `decideDepositAmount`, read the same way `recordDeposit` reads it: admin
  // client, scoped to this booking's supplier, only after the RLS-gated
  // `targetVendor` read proved the caller may act on it. Fails CLOSED: a
  // refused read cannot tell "no minimum" from "₱3,350".
  const readLockMinimum = async (): Promise<
    { ok: true; minimumCentavos: number | null } | { ok: false }
  > => {
    if (!targetVendor.marketplace_vendor_id) return { ok: true, minimumCentavos: null };
    const { data: quoteRows, error: quoteErr } = await createAdminClient()
      .from('vendor_proposals')
      .select(ACCEPTED_QUOTE_SELECT)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', targetVendor.marketplace_vendor_id)
      .eq('status', 'accepted')
      .limit(1);
    if (quoteErr) {
      // eslint-disable-next-line no-console
      console.error(`[finalizeVendor] accepted-quote read failed for vendor_id=${vendorId}:`, quoteErr.message);
      return { ok: false };
    }
    const terms = acceptedQuoteTerms((quoteRows ?? []) as AcceptedQuoteRow[]);
    // Only an ON-LOCK first payment is owed at the lock.
    const first = terms?.schedule.find((r) => r.isFirstPayment) ?? null;
    return {
      ok: true,
      minimumCentavos: first && first.due === 'on_lock' ? (terms?.firstPaymentCentavos ?? null) : null,
    };
  };
  if (dpWantGate && dpProvided) {
    const onMainLine = await packageLinePaymentRefusal(createAdminClient(), vendorId);
    if (onMainLine) return { status: 'error', message: onMainLine };
    const methods = await getDpMethods();
    dpChosen = methods.find((m) => m.payment_method_id === dpMethodIdRaw) ?? null;
    if (!dpChosen) {
      return {
        status: 'error',
        message: 'That payment method is no longer available — pick another and try again.',
      };
    }
    dpAmountPhp = parseMoney(formData.get('deposit_php'));
    if (dpAmountPhp === null || dpAmountPhp <= 0) {
      return { status: 'error', message: 'Enter the first payment amount you paid.' };
    }
    const lockMinimum = await readLockMinimum();
    if (!lockMinimum.ok) {
      return {
        status: 'error',
        message:
          "We couldn't check the payment terms on your accepted quote, so nothing was booked. Please try again.",
      };
    }
    const dpDecision = decideDepositAmount({
      amountPhp: dpAmountPhp,
      minimumCentavos: lockMinimum.minimumCentavos,
      vendorName: targetVendor.vendor_name as string | null,
    });
    if (!dpDecision.ok) {
      return { status: 'error', message: dpDecision.message };
    }
    const proofEntry = formData.get('proof');
    if (!(proofEntry instanceof File) || proofEntry.size === 0) {
      return {
        status: 'error',
        message: 'Attach a screenshot of your payment to confirm the booking.',
      };
    }
  }

  // The gate itself — fires ONLY when the flag is on, the vendor is marketplace,
  // no downpayment was provided yet, AND the vendor actually publishes methods
  // (else there is nothing to pay through → lock directly). Checked at each
  // commit point below so neither the slot path nor the generic path can commit
  // a lock without it.
  const downpaymentGate = async (): Promise<
    Extract<FinalizeVendorResult, { status: 'downpayment_required' }> | null
  > => {
    if (!dpWantGate || dpProvided) return null;
    const methods = await getDpMethods();
    if (methods.length === 0) return null;
    // The modal prefills the requested on-lock first payment and states it as
    // the minimum. A refused read prefills nothing; the submit re-checks and
    // refuses (above), so the prefill is never the only line of defence.
    const lockMinimum = await readLockMinimum();
    const minimumPhp =
      lockMinimum.ok && lockMinimum.minimumCentavos ? lockMinimum.minimumCentavos / 100 : null;
    return {
      status: 'downpayment_required',
      vendorId,
      vendorName: targetVendor.vendor_name as string,
      methods,
      suggestedAmountPhp: minimumPhp,
      minimumAmountPhp: minimumPhp,
    };
  };

  // PR A · Soft-hold limit gate (Rule 3 of the lock/delete/overlap
  // architecture — CLAUDE.md 2026-05-24 row "Canonical wizard sequence
  // reconciled 38 → 45 + Lock/delete/overlap architecture").
  //
  // ⚠ THE LIMIT IS FIXED AT 3 TODAY. NO VENDOR CAN CHANGE IT.
  //
  // This comment used to read "vendors can configure max_soft_holds_per_date
  // on their profile", and the column's own comment in production named
  // `/vendor-dashboard/settings/availability` as where they do it. That route
  // has never existed, and the column has ZERO writers app-wide — so every
  // shop sits on the DEFAULT 3 (verified in production: both live shops).
  //
  // The column keeps its DEFAULT 3 and its 1-20 CHECK, so a control can be
  // built later without a migration. Until one is, this is a platform
  // constant wearing a per-vendor setting's clothes, and saying otherwise is
  // how a reader concludes the feature works and stops looking.
  //
  // Once 3 hosts have contracted-status picks on the same wedding date,
  // further lock attempts return 'soft_hold_limit_reached' with the current
  // limit + existing hold count + a suggestion to browse similar vendors.
  //
  // The check skips when:
  //   • Target is an off-platform / custom vendor (marketplace_vendor_id
  //     IS NULL) — no shared scheduling primitive, hosts independently
  //     track these themselves.
  //   • Target event has no wedding_date set yet — no date means no
  //     overlap; the wizard will surface the check the moment Card 01
  //     locks a date.
  //   • Target vendor row's marketplace_vendor_id resolution somehow
  //     fails — degrade open (lock proceeds) rather than block on an
  //     internal data issue. Defensive: better than crashing the lock
  //     CTA when a vendor_profiles row is in an unexpected state.
  //
  // Filipino-market reality: vendors regularly juggle multiple soft holds
  // for the same date until money commits — the limit isn't a hard ban,
  // it's a vendor-controlled queue depth. When a downpayment confirms
  // (Rule 4, lands in PR D), the auto-release trigger frees the other
  // soft holds and Setnayan emails each affected host with a similar-
  // vendors strip per [0028 template auto_released_due_to_other_booking].
  // ── Capacity gate · per-service ────────────────────────────────────────
  // Two mutually-exclusive models per service, by precedence:
  //   #3 (Enterprise time-bound slots): if the booked service has >=1 ACTIVE
  //      slot AND the event date is day-precise, the couple PICKS a slot
  //      (owner 2026-06-09) and acquire_service_time_slot consumes capacity
  //      ATOMICALLY (it locks the chosen slot row, counts the full confirmed
  //      set on events.event_date, and writes status+slot inside the lock).
  //      This SKIPS the #2 daily_capacity gate AND the generic lock write
  //      below (slotPathLocked short-circuits it).
  //   #2 (daily_capacity): services with ZERO active slots keep the existing
  //      per-day count gate — repointed from the (ungenerated) wedding_date
  //      mirror to the canonical events.event_date column (verifier C5/C6), and
  //      counted by the server-only service_card_bookings_on (LOCK-PATH
  //      CAPACITY) because the couple's own session cannot see other couples'
  //      bookings. Day-precise events only.
  // Both degrade OPEN on missing data so a lock is never wrongly blocked.
  // 📅 HOW FAR AWAY THE SHOP TAKES BOOKINGS (owner 2026-11-19, "AT LEAST AND AT MOST, EMPTY AT MOST = 3 YEARS"):
  // every card of the shop — the slot path AND the daily-capacity path — the same window Check a date and Find showed
  // the couple. It sits ABOVE the slot/#2 split on purpose (ship review of #8058: a card with time slots was asked with
  // no window check). A card's own "Order at least N days" (#2 below) can only be stricter. Day-precise events only;
  // a refused read degrades OPEN, logged, like every capacity read here.
  if (targetVendor.marketplace_vendor_id) {
    const { data: windowDay } = await supabase
      .from('events')
      .select('event_date, event_date_precision')
      .eq('event_id', eventId)
      .maybeSingle();
    const wd = windowDay as { event_date?: string | null; event_date_precision?: string | null } | null;
    if (wd?.event_date_precision === 'day' && wd.event_date) {
      // ONE helper for every door that asks or books (`lib/booking-window.server.ts`, walk 22 Nov 2026).
      const outside = await bookingWindowRefusal({ vendorProfileId: targetVendor.marketplace_vendor_id, day: wd.event_date });
      if (outside) return { status: 'error', message: outside };
      // 🗓 MADE TO ORDER — "Order at least N days before the date they need it" (Availability plan step 3, owner
      // 2026-11-19). A hard rule, asked of ONE server-only definer (`service_card_order_lead_days`, NULL unless the card
      // is Made to order with a rule). ABOVE the slot / #2 split (walk 22 Nov 2026): it sat only on the no-slot path, so
      // a Made-to-order card that kept time slots was asked with no lead check. A refused read degrades OPEN, like every
      // capacity read here — never silently.
      if (targetVendor.service_id) {
        const { data: leadRaw, error: leadErr } = await createAdminClient().rpc('service_card_order_lead_days', {
          p_service_id: targetVendor.service_id,
        });
        if (leadErr) console.error('[finalizeVendor] order-lead read failed', leadErr.message);
        const lead = typeof leadRaw === 'number' ? leadRaw : null;
        if (lead !== null && orderIsTooSoon(phTodayIso(), wd.event_date, lead)) {
          return { status: 'error', message: orderTooSoonMessage(lead) };
        }
      }
    }
  }
  let slotPathLocked = false;
  if (targetVendor.marketplace_vendor_id && targetVendor.service_id) {
    const { count: slotCount } = await supabase
      .from('vendor_service_time_slots')
      .select('slot_id', { count: 'exact', head: true })
      .eq('vendor_service_id', targetVendor.service_id)
      .eq('is_active', true);

    // 🪑 RENTED BY THE PIECE (owner Q2, 20 Nov: NO): the couple's ask carries no number — the supplier says how many
    // they can give at the yes (`vendor_agree_to_lock` refuses a piece yes with no number: `pieces_needed`). A couple
    // never sees, and never states against, the stock.

    let useSlotPath = false;
    if ((slotCount ?? 0) > 0) {
      // Only enforce/assign a slot on a day-precise event (verifier C4).
      // year/month-precision events have a placeholder DATE — degrade to a
      // date-only booking (fall through to #2, which itself no-ops without a
      // daily_capacity, so the generic lock write handles it).
      const { data: precRow } = await supabase
        .from('events')
        .select('event_date_precision')
        .eq('event_id', eventId)
        .maybeSingle();
      const precision =
        (precRow as { event_date_precision?: string | null } | null)
          ?.event_date_precision ?? null;
      useSlotPath = precision === 'day';
    }

    if (useSlotPath) {
      // ── #3 SLOT PATH — couple must have chosen a slot. ──
      if (!chosenSlotId) {
        return {
          status: 'slot_required',
          vendorId,
          vendorName: targetVendor.vendor_name as string,
        };
      }
      // 🔴 THE SLOT PATH MUST NOT RUN FOR AN ASK — it BOOKS.
      // acquire_service_time_slot is SECURITY DEFINER and writes
      // `status='contracted', service_time_slot_id, selection_match_rank=1,
      // linked_vendor_profile_id` itself, then sets slotPathLocked so the
      // generic write below is skipped. Left alone under the flag, every
      // supplier who offers time windows would be booked outright at the
      // couple's press while the UI said "we've asked them" — the exact bug this
      // whole change exists to kill, behind a screen that now claims otherwise.
      // It cannot be caught by the guard trigger either: DEFINER runs as
      // `postgres`, and that trigger gates on authenticated/anon.
      //
      // So: keep the slot REQUIREMENT (the couple still chooses a window, and it
      // is stamped on the request below), skip the ACQUIRE, and let capacity be
      // consumed inside vendor_agree_to_lock when the supplier says yes.
      // Latent today — production has zero active time slots — but slots are
      // vendor-authored, so one supplier creating a window activates this.
      if (!handshakeAsk) {
        // HARD payment gate — the slot RPC commits the lock atomically, so the
        // downpayment must be collected BEFORE it. Slot is chosen; ask to pay now.
        const dpGateSlot = await downpaymentGate();
        if (dpGateSlot) return dpGateSlot;
        const { data: acq, error: acqErr } = await supabase.rpc(
        'acquire_service_time_slot',
        {
          p_event_id: eventId,
          p_vendor_id: vendorId,
          p_service_id: targetVendor.service_id,
          p_slot_id: chosenSlotId,
        },
      );
      if (acqErr) {
        // The slot RPC flips status→'contracted' inside its lock; if that loses
        // the hard-single race it raises 23505 on the partial index. Surface
        // the Switch/Cancel modal instead of a red error.
        if (isHardSingle && isHardSingleUniqueViolation(acqErr)) {
          const conflict = await buildHardSingleConflict(
            supabase, eventId, vendorId, groupId, groupCategories,
          );
          if (conflict) return conflict;
        }
        return { status: 'error', message: acqErr.message };
      }
      const acqStatus =
        (acq as { status?: string } | null)?.status ?? 'error';
      switch (acqStatus) {
        case 'ok':
          // The RPC already flipped status→'contracted' + stamped the slot
          // inside the lock; skip the generic lock write below.
          slotPathLocked = true;
          break;
        case 'full':
          // All capacity on the chosen window is taken — reuse the existing
          // at-capacity modal contract (currentLimit/existingHoldCount aren't
          // surfaced per-slot, so 0/0; the client renders generic copy).
          return {
            status: 'soft_hold_limit_reached',
            vendorId,
            vendorName: targetVendor.vendor_name as string,
            currentLimit: 0,
            existingHoldCount: 0,
          };
        case 'blocked':
          // 2026-10-14: the chosen time meets the supplier's "Not available"
          // hours that day (e.g. every Sunday morning) — the same couple-facing
          // words as a closed date (never who / why), so they pick another time.
        // falls through
        case 'locked':
          // PHASE 5 gapfix: the vendor has a hard hold on this date — same
          // couple-facing outcome as a closure (never who / why / which state).
          // Mirrors the pool path's 'blocked'/'locked' copy above.
          return {
            status: 'error',
            message:
              "The supplier has closed this date on their calendar — message them before booking this time.",
          };
        case 'whitelist':
          // PHASE 5 gapfix: the vendor wants to approve bookings on this date
          // first. Mirrors the pool path's 'whitelist' copy above.
          return {
            status: 'error',
            message:
              "This date needs the supplier to confirm before it can be booked — message them before booking this time.",
          };
        case 'slot_required':
        case 'slot_not_found':
          // Chosen slot is gone/inactive — ask the couple to pick again.
          return {
            status: 'slot_required',
            vendorId,
            vendorName: targetVendor.vendor_name as string,
          };
        case 'not_authorized':
          return {
            status: 'error',
            message: "We couldn't confirm this is your event. Refresh and try again.",
          };
        case 'no_date':
          // Date became non-day-precise between the read and the RPC — degrade
          // open to a date-only booking via the generic lock write below.
          break;
        default:
          return { status: 'error', message: 'Could not reserve the time slot.' };
        }
      }
      // handshakeAsk falls through here with slotPathLocked still false, so the
      // write below records the REQUEST (stamping the chosen window) instead of
      // the acquire having booked it.
    } else {
      // ── #2 DAILY-CAPACITY PATH (service has no active slots). ──
      // 🔒 A DAY THE SUPPLIER CLOSED TAKES NO ASK (`lib/closed-day.server.ts`): the date sheet the couple was shown
      // reads it "Not bookable", so the ask is refused here — the same words the slot path says — not first at the
      // deposit. The same check refuses the supplier's yes. Day-precise events only; fails open on a read error.
      {
        const { data: dayRow } = await supabase
          .from('events')
          .select('event_date, event_date_precision')
          .eq('event_id', eventId)
          .maybeSingle();
        const d = dayRow as { event_date?: string | null; event_date_precision?: string | null } | null;
        if (
          d?.event_date_precision === 'day' &&
          (await closedDayRefusal({
            vendorProfileId: targetVendor.marketplace_vendor_id,
            serviceId: targetVendor.service_id,
            day: d.event_date,
          })) === 'closed'
        ) {
          return { status: 'error', message: CLOSED_DAY_COUPLE_MESSAGE };
        }
        // 🗓 The Made-to-order lead is asked above the slot / #2 split (every card, not only this path).
      }
      // The card's own "Bookings per day" INSIDE its plan (owner 2026-11-06, "BOOKINGS PER DATE PER SERVICE IS A PLAN
      // ALLOWANCE" — Solo 1 · Pro 3 · Ultra 5, plus a bought "+1 booking per date"; Free · Verified 1 each, like Solo,
      // owner click 2026-11-06). ONE server-only definer answers it — `service_card_daily_limit`, the SAME limit
      // the supplier's yes and the bench search read — and returns only a number. Its input is the card on the
      // couple's own booking row, read through their session above. Degrades OPEN on a read error, like every
      // capacity read here (the supplier's yes still refuses on it) — but never silently.
      const { data: capacityRaw, error: capacityErr } = await createAdminClient().rpc('service_card_daily_limit', {
        p_service_id: targetVendor.service_id,
      });
      if (capacityErr) {
        console.error('[finalizeVendor] #2 daily-limit: limit read failed', capacityErr.message);
      }
      const capacity = typeof capacityRaw === 'number' ? capacityRaw : null;
      if (typeof capacity === 'number' && capacity > 0) {
        // event_date is the canonical DATE column; wedding_date is a generated
        // mirror with NO migration DDL, so it can silently no-op on a fresh DB
        // (verifier C5/C6). Read through the couple's session: it is their own
        // event, and that read is what proves the date is theirs to ask about.
        const { data: capEventRow, error: capEventErr } = await supabase
          .from('events')
          .select('event_date, event_date_precision')
          .eq('event_id', eventId)
          .maybeSingle();
        if (capEventErr) {
          console.error('[finalizeVendor] #2 daily-limit: event read failed', capEventErr.message);
        }
        const capEvent = capEventRow as
          | { event_date?: string | null; event_date_precision?: string | null }
          | null;
        const capDate = capEvent?.event_date ?? null;
        // 🔒 LOCK-PATH CAPACITY (N5, 2026-09-11). This used to count the card's
        // bookings by reading `events` + `event_vendors` through the COUPLE'S
        // session — and RLS shows a couple only their own events, so it always
        // counted 0 and a daily limit of 2 took a third, fourth, fifth couple.
        // Now ONE server-only definer count answers (migration 20271222330608),
        // the same one the bench search hides full cards with. Its inputs are
        // the card on the couple's own booking row and the date on the couple's
        // own event, both just read through their session. Day-precise only: a
        // month-only event is stored as the 1st, and is no booking on the 1st.
        if (capDate && capEvent?.event_date_precision === 'day') {
          const { data: booked, error: bookedErr } = await createAdminClient().rpc(
            'service_card_bookings_on',
            {
              p_service_id: targetVendor.service_id,
              p_day: capDate,
              p_exclude_vendor_id: vendorId,
            },
          );
          if (bookedErr) {
            // Degrades OPEN, like every capacity read here — but never silently.
            console.error('[finalizeVendor] #2 daily-limit: count failed', bookedErr.message);
          } else if (typeof booked === 'number' && booked >= capacity) {
            return {
              status: 'soft_hold_limit_reached',
              vendorId,
              vendorName: targetVendor.vendor_name as string,
              currentLimit: capacity,
              existingHoldCount: booked,
            };
          }
        }
      }
    }
  }

  // Skip the vendor-level soft-hold gate (and the generic lock write below)
  // on the #3 slot path: acquire_service_time_slot already committed the lock
  // atomically, so re-checking gates after a committed write is incorrect.
  if (!slotPathLocked && targetVendor.marketplace_vendor_id) {
    // Read wedding_date + the vendor's configured limit in parallel-friendly
    // sequential calls. (Single round trip via .from('events').select is
    // already cheap; the limit lookup hits a different table.)
    const [{ data: eventRow, error: eventErr }, { data: vendorProfileRow, error: vpErr }] =
      await Promise.all([
        supabase
          .from('events')
          .select('event_date, event_date_precision')
          .eq('event_id', eventId)
          .maybeSingle(),
        supabase
          .from('vendor_profiles')
          .select('max_soft_holds_per_date')
          .eq('vendor_profile_id', targetVendor.marketplace_vendor_id)
          .maybeSingle(),
      ]);
    if (eventErr) {
      return { status: 'error', message: eventErr.message };
    }
    if (vpErr) {
      return { status: 'error', message: vpErr.message };
    }

    const weddingDate = eventRow?.event_date as string | null | undefined;
    const limit = (vendorProfileRow?.max_soft_holds_per_date as number | undefined) ?? null;

    // Skip the check when the event has no real DAY yet (no date, or only a
    // month/year — stored as the 1st, which is no hold on the 1st), OR when the
    // vendor's profile/limit can't be resolved. Degrades open.
    //
    // 🔒 LOCK-PATH 2 (2026-09-11, migration 20271223386305). This used to count
    // the shop's holds by listing same-date `events` and counting
    // `event_vendors` THROUGH THE COUPLE'S SESSION — and RLS shows a couple only
    // their own events, so it always counted 0 and a shop "limited to 3" took a
    // fourth, fifth, sixth couple on one date. Now ONE server-only definer count
    // answers: the OTHER couples (one per event — a package's covered lines are
    // not extra holds) holding this shop at status 'contracted' (a soft hold:
    // agreed, not yet paid), not archived, on a day-precise event that day. Its
    // inputs are the shop on the couple's own booking row and the date on the
    // couple's own event, both read through their session just above.
    if (weddingDate && eventRow?.event_date_precision === 'day' && typeof limit === 'number') {
      const { data: held, error: heldErr } = await createAdminClient().rpc(
        'vendor_soft_holds_on',
        {
          p_vendor_profile_id: targetVendor.marketplace_vendor_id,
          p_day: weddingDate,
          p_exclude_event_id: eventId,
        },
      );
      if (heldErr) {
        // Degrades OPEN, like the #2 daily-limit count — an internal read
        // failure the couple cannot act on must not block their lock — but
        // never silently.
        console.error('[finalizeVendor] hold limit: count failed', heldErr.message);
      } else if (typeof held === 'number' && held >= limit) {
        return {
          status: 'soft_hold_limit_reached',
          vendorId,
          vendorName: targetVendor.vendor_name as string,
          currentLimit: limit,
          existingHoldCount: held,
        };
      }
    }
  }

  // Generic lock write — for the date-only / #2 path. The #3 slot path already
  // flipped status→'contracted' + stamped service_time_slot_id inside the
  // acquire RPC's lock, so it skips this write (slotPathLocked).
  if (!slotPathLocked) {
    // HARD payment gate — the generic write below flips status→'contracted'.
    // Collect the downpayment first (marketplace + published-methods vendors);
    // off-platform / no-methods vendors no-op through and lock directly.
    const dpGateGeneric = await downpaymentGate();
    if (dpGateGeneric) return dpGateGeneric;
    // Status precondition (conflict-guard re-audit 2026-06-13, item 4): never
    // let this soft-hold lock-write clobber a row that concurrently advanced
    // to a money status. Without it, a finalize racing a downpayment could
    // downgrade deposit_paid/delivered/complete back to 'contracted'.
    //
    // selection_match_rank = 1 (owner-approved 2026-06-19): the locked vendor
    // IS the couple's chosen pick for that leaf category, so stamp it as the
    // RECOMMENDED #1 pick here. This activates the vendor-side "From Your
    // Vendors" editorial-media feature + the #1-match stat, both of which gate
    // on selection_match_rank = 1 (getEditorialEligibility,
    // lib/editorial-vendor-media.ts; editorial firstPick stat,
    // app/[slug]/_components/editorial/data.ts). Idempotent — the write always
    // sets rank=1 on the lock transition, and the lock path is guarded against
    // re-running on an already-confirmed row (CONFIRMED_VENDOR_STATUSES
    // already_locked short-circuit above).
    //
    // linked_vendor_profile_id (QA fix 2026-06-19): the marketplace-attribution
    // FK was NEVER written by the lock path, so the public completed-events
    // count stayed permanently 0 and the Pro/Enterprise editorial credit never
    // fired (both join event_vendors → vendor_profiles ON
    // linked_vendor_profile_id; see 20260515020000_public_stats_exclusion.sql).
    // Stamp it to the chosen vendor's profile id alongside the lock. Same FK
    // target as marketplace_vendor_id (vendor_profiles.vendor_profile_id), so
    // they're interchangeable here. NULL for off-platform / custom vendors
    // (no profile to attribute to) — left NULL, which is correct.
    //
    // ⚠ UNDER THE HANDSHAKE THIS WRITES AN ASK, NOT A BOOKING.
    // The row stays 'considering' and carries lock_request_state='pending'; the
    // guard trigger materializes the 48-hour deadline and clears any nudge stamp
    // from a previous round. The supplier's yes is what writes 'contracted', in
    // one statement inside vendor_agree_to_lock.
    //
    // selection_match_rank / linked_vendor_profile_id are DELIBERATELY NOT
    // stamped on an ask. They mean "this is our chosen supplier" — the public
    // editorial reader keys `isFirstPick` off them with no status filter — and
    // the only thing that clears them, revertVendorToConsidering, refuses unless
    // the row is already confirmed. So on an ask that is later declined,
    // expired or withdrawn (all of which leave status='considering') they would
    // be permanent. A forward primitive with no inverse.
    //
    // ⚠ THIS COMMENT USED TO END: "The agree RPC stamps both alongside
    // 'contracted', exactly as acquire_service_time_slot already does, so a real
    // booking is unchanged." HALF OF THAT WAS FALSE FROM THE DAY IT WAS WRITTEN.
    // acquire_service_time_slot DOES stamp both; vendor_agree_to_lock stamped
    // NEITHER — read out of production with pg_get_functiondef, not from a
    // migration and not from a comment.
    // 🔑 A SENTENCE IS NOT A MECHANISM, and a sentence written HERE about what a
    // DIFFERENT object does is the least checkable kind there is: nothing
    // typechecks it, no test exercised it, and it read as settled fact.
    // Corrected by migration 20271144481150, which adds both stamps to the agree
    // flip — so the claim is true now. tests/db/agree-stamps-the-link.db.test.ts fails if
    // the migration ever stops writing them, so the next reader is TOLD rather
    // than trusted.
    const lockPayload = handshakeAsk
      ? {
          lock_request_state: 'pending',
          lock_requested_at: new Date().toISOString(),
          lock_requested_by_user_id: user.id,
          ...(chosenSlotId ? { service_time_slot_id: chosenSlotId } : {}),
          updated_at: new Date().toISOString(),
        }
      : {
          status: LOCKED_STATUS,
          selection_match_rank: 1,
          linked_vendor_profile_id: targetVendor.marketplace_vendor_id ?? null,
          updated_at: new Date().toISOString(),
        };
    const { error: lockErr } = await supabase
      .from('event_vendors')
      .update(lockPayload)
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .not('status', 'in', '("deposit_paid","delivered","complete")');
    if (lockErr) {
      // Lost the hard-single race to a concurrent host: the partial-unique
      // index rejected this second CONFIRMED row with 23505. Re-read the
      // winning sibling and surface the same Switch/Cancel modal as the early
      // fast-path check — this is the authoritative, DB-serialized gate.
      if (isHardSingle && isHardSingleUniqueViolation(lockErr)) {
        const conflict = await buildHardSingleConflict(
          supabase, eventId, vendorId, groupId, groupCategories,
        );
        if (conflict) return conflict;
      }
      await insertFaultLog({
        event_type: 'SUPABASE_SAVE_ERROR',
        element_name: 'Lock (finalize) supplier booking',
        file_path: 'app/dashboard/[eventId]/vendors/actions.ts',
        error_message: lockErr.message,
        payload_snapshot: { eventId, vendorId, targetCategory, overrideExisting },
      });
      return { status: 'error', message: couplesWordsForBookingRefusal(lockErr.message) };
    }

    /**
     * ⚖ THE GIFT PROMISE IS RECORDED HERE — owner 2026-09-16, asked which of the
     * two lock moments freezes it: **"both. the supplier needs to pay us before
     * this becomes true."**
     *
     * This is the FIRST of the two. It records what the couple was promised at
     * the moment they committed; `vendor_agree_to_lock`'s caller CONFIRMS it and
     * makes it immutable. Between the two the price can move — the couple keeps
     * the better number, and the supplier's charge rides with it (see
     * stamp_setnayan_gift_at_lock).
     *
     * ⚠ INSIDE the `if (lockErr)`-cleared branch and AFTER the write, so a
     * refused lock stamps nothing. Best-effort: a stamp failure must never fail
     * the lock, and an unstamped booking falls back to live derivation, which is
     * exactly today's behaviour.
     */
    try {
      await createAdminClient().rpc('stamp_setnayan_gift_at_lock', {
        p_event_vendor_id: vendorId,
        p_confirm: false,
      });
    } catch {
      /* the booking stands; the gift falls back to live derivation */
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  // THE ASK STOPS HERE — BEFORE EVERY SIDE EFFECT THAT SAYS "IT IS DONE".
  //
  // Everything below this point announces or acts on a COMPLETED booking:
  // the claim-link invite, the `booking_confirmed` notification, the frozen
  // payment plan plus its "your payment info is ready" email, the sweep that
  // archives every rival the couple was considering, the displacement and
  // refund of rival inquiry threads, the category auto-complete, the
  // vendor_lock_proposals auto-resolve, and the vendor-activity recompute
  // whose own comment says "the vendor just reached the first FINALIZED
  // status". Firing any of them on an ASK would tell both sides a deal is
  // done and kill the couple's rival conversations before anyone agreed —
  // and the payment plan would anchor its due dates on the REQUEST date, so
  // a supplier answering on day 6 inherits a downpayment dated six days
  // before they said yes, frozen.
  //
  // They belong to the agreement.
  //
  // ⚠ THIS BLOCK ENDED "…and they run from vendorAgreeToLock." UNTIL 2026-10-10
  // NONE OF THEM DID. `vendorAgreeToLock` called the `vendor_agree_to_lock` RPC,
  // stamped the gift, narrowed the date and told the couple "they said yes" —
  // and that was all, so a booking made through the handshake had no frozen
  // payment plan and no "your payment info is ready".
  //
  // ✅ THE PAYMENT PLAN AND ITS NOTICE NOW DO: both callers go through
  // `freezePaymentPlanAtBooking` (lib/booking-payment-plan.server.ts).
  //
  // ⛔ STILL NOT RUN AT THE YES, each for a stated reason:
  //   · the reservation-terms evidence (`snapshotPolicyAcknowledgement`, below):
  //     its input is the policy text the couple acknowledged AT THE ASK, and
  //     nothing stores that between the ask and the yes;
  //   · the rival sweep, the displacement, the category auto-complete and the
  //     lock-proposal auto-resolve: not traced past this file's TypeScript.
  // Bookings made before this change can be counted with
  //   select count(*) from event_vendors ev
  //    where ev.lock_request_state = 'agreed'
  //      and ev.marketplace_vendor_id is not null
  //      and ev.event_vendor_package_id is null
  //      and not exists (select 1 from event_vendor_payment_plan p
  //                       where p.event_vendor_id = ev.vendor_id);
  // ══════════════════════════════════════════════════════════════════════
  if (handshakeAsk) {
    const requestedAt = new Date();
    // The DB materializes the real deadline; this mirrors the same 48 hours for
    // the toast. Slice B reads the stored value back for the countdown, so the
    // number shown is the number enforced.
    const expiresAt = new Date(requestedAt.getTime() + 7 * 86_400_000).toISOString();

    // Tell the supplier they have been ASKED — never `booking_confirmed`,
    // which says the opposite. Fail-soft: the request is already recorded, and
    // an unsent notification must not roll it back. The 24-hour nudge and the
    // 7-day expiry are the safety net if this one never lands.
    try {
      const adminClient = createAdminClient();
      const [{ data: vProfile }, { data: evRow }] = await Promise.all([
        adminClient
          .from('vendor_profiles')
          .select('user_id')
          .eq('vendor_profile_id', targetVendor.marketplace_vendor_id as string)
          .maybeSingle(),
        adminClient
          .from('events')
          .select('display_name')
          .eq('event_id', eventId)
          .maybeSingle(),
      ]);
      const vendorUserId = (vProfile as { user_id: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        const who =
          (evRow as { display_name: string } | null)?.display_name ?? 'A couple';
        await emitShopNotice({
          vendorProfileId: targetVendor.marketplace_vendor_id as string,
          userId: vendorUserId,
          holderUrl: routes.vendorDashboard.clients.detail(eventId),
          type: 'lock_request_received',
          title: `${who} ${agree(who, 'wants', 'want')} to book you`,
          body: `${who} ${agree(who, 'has', 'have')} asked you to take their booking. You have 48 hours to agree or decline — if nobody answers, the request closes and they will look elsewhere.`,
          relatedUrl: routes.vendorDashboard.index(),
          eventId,
        });
      }
    } catch (e) {
      console.error(
        `[finalizeVendor] lock_request_received notify failed for vendor_id=${vendorId} event_id=${eventId}:`,
        e,
      );
    }

    const piece = await pieceBookingIdsOf(supabase, [vendorId]);
    if (piece.error) console.error('[finalizeVendor] piece-card read failed', piece.error.message);

    revalidatePath(`/dashboard/${eventId}/vendors`);
    return {
      status: 'lock_requested',
      vendorId,
      vendorName: targetVendor.vendor_name as string,
      expiresAt,
      byThePiece: piece.ids?.has(vendorId) ?? false,
    };
  }

  // ----------------------------------------------------------------------
  // Auto-create claim-link invite for manual vendors (CLAUDE.md 2026-05-22
  // owner directive — verbatim: "when we lock a vendor for an event without
  // an account here, there will be a link the host can send to the vendor
  // to login and lock this schedule for them. they will have access to the
  // free account for vendors.")
  //
  // Triggers when `canInviteSupplier` says so — i.e. when
  // `marketplace_vendor_id IS NULL`, the supplier has no Setnayan account.
  //
  // ⚠ IT USED TO ALSO DEMAND `manual_vendor_id IS NOT NULL`, and that half was
  // wrong: 43 of 45 production event_vendors rows carry BOTH ids NULL
  // (measured 2026-09-03), so locking one of them minted no invite at all and
  // the couple was never offered a QR. The condition now lives in ONE place —
  // `canInviteSupplier` in lib/vendor-invites.ts — with the measurement.
  //
  // Idempotent — ensureAutoShareInvite re-uses any existing pending row
  // (partial unique index vendor_invites_auto_share_live_unique enforces
  // one pending row per event_vendors id), so repeat finalize/switch
  // cycles don't spam invites.
  //
  // Failure mode: silently swallows errors (returns null from the helper).
  // The lock has already succeeded — failing the entire finalize because
  // of an invite-creation hiccup would be hostile UX. The workspace page
  // re-attempts ensure on render (via the same helper), so a transient
  // failure here self-heals next time the host opens the workspace.
  // ----------------------------------------------------------------------
  if (canInviteSupplier(targetVendor)) {
    try {
      await ensureAutoShareInvite(supabase, {
        eventVendorId: vendorId,
        invitedByUserId: user.id,
        businessName: targetVendor.vendor_name as string,
        serviceCategory: targetVendor.category as string,
      });
    } catch {
      // Silent — see comment block above.
    }
  }

  // ----------------------------------------------------------------------
  // booking_confirmed signal → marketplace vendor (cross-actor audit
  // 2026-06-07). Before this, locking a MARKETPLACE vendor was SILENT: the
  // couple's finalize wrote event_vendors (couple-only RLS) and the vendor —
  // who has no read path to that table — never learned they'd been booked.
  // Their dashboard "Confirmed bookings" tile counts accepted inquiries, NOT
  // couple finalizations, so a real booking could go entirely unnoticed.
  //
  // Manual / off-platform vendors are covered by the claim-link invite above
  // (no Setnayan account to notify yet); this `else if` covers the
  // marketplace case. Best-effort + fail-soft — the lock already succeeded,
  // so a notification hiccup must never roll it back. Deep-links to the
  // existing chat thread when one exists, else the vendor bookings list.
  // ----------------------------------------------------------------------
  else if (targetVendor.marketplace_vendor_id) {
    try {
      const adminClient = createAdminClient();
      const [{ data: profileRow }, { data: eventRow }, { data: threadRow }] =
        await Promise.all([
          adminClient
            .from('vendor_profiles')
            .select('user_id')
            .eq('vendor_profile_id', targetVendor.marketplace_vendor_id)
            .maybeSingle(),
          adminClient
            .from('events')
            .select('display_name')
            .eq('event_id', eventId)
            .maybeSingle(),
          adminClient
            .from('chat_threads')
            .select('thread_id')
            .eq('event_id', eventId)
            .eq('vendor_profile_id', targetVendor.marketplace_vendor_id)
            .maybeSingle(),
        ]);
      const vendorUserId =
        (profileRow as { user_id: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        const eventDisplay =
          (eventRow as { display_name: string } | null)?.display_name ??
          'A couple';
        const threadId =
          (threadRow as { thread_id: string } | null)?.thread_id ?? null;
        await emitShopNotice({
          vendorProfileId: targetVendor.marketplace_vendor_id,
          userId: vendorUserId,
          type: 'booking_confirmed',
          // ⚠ THE COUPLE'S SIDE ONLY — the vendor has not agreed to anything at
          // this point. This fires from finalizeVendor, i.e. the couple setting
          // the row to LOCKED_STATUS ('contracted'); the vendor's own agree /
          // decline happens later, on the deposit. The old wording ("You have a
          // new confirmed booking" / "…confirmed their booking with you") told
          // the supplier a deal was done and read as a commitment they had made,
          // which is the one thing that had not happened yet.
          // `type` stays 'booking_confirmed' — it is a stored enum value read by
          // the notification pipeline, not copy. Renaming it here would be a
          // phantom enum value, and the write would be rejected, not thrown.
          title: 'A couple marked you as booked',
          body: `${eventDisplay} marked you as booked on Setnayan. That is their side of it — open the conversation to agree the details and next steps.`,
          relatedUrl: threadId
            ? supplierChatHref(eventId, threadId)
            : routes.vendorDashboard.customersBookings(),
          eventId,
        });
      }
    } catch (e) {
      // Fail-soft — the lock already succeeded; never roll it back.
      console.error(
        `[finalizeVendor] booking_confirmed notify failed for vendor_id=${vendorId} event_id=${eventId}:`,
        e,
      );
    }
  }

  // ----------------------------------------------------------------------
  // Payment-plan SNAPSHOT (Vendor Transaction Lifecycle · Phase 2 · PR-B).
  //
  // At lock, freeze the booked service's PAYMENT SCHEDULE TEMPLATE (PR-A's
  // vendor_service_payment_schedules) into a CONCRETE per-booking plan in
  // event_vendor_payment_plan, then tell the couple their payment info is
  // ready (payment_info_sent). The couple's workspace renders the plan
  // alongside the existing "how to pay" (PR-B render).
  //
  // Resolution (computePlanInstances, pure):
  //   • amount: percent → total_cost_php * percent_bps / 10000; fixed →
  //     amount_centavos / 100. A percent installment with NO total snapshots
  //     amount_php:null + retains percent_bps so it resolves later.
  //   • due_date: on_lock → lock date + offset; before_event → event_date -
  //     offset (null when the event has no/tentative date).
  //
  // A service with NO schedule still gets a plan row (empty instances) so the
  // couple sees "pay the vendor directly" via the existing methods.
  //
  // Best-effort + fully fail-soft — wrapped exactly like the booking_confirmed
  // emit + the audit inserts: a snapshot error must NEVER roll back the lock.
  // Only marketplace vendors carry a schedule (off-platform / manual vendors
  // have no vendor_services rows), so the snapshot is gated on the marketplace
  // link — but we still create an empty plan for them so the workspace render
  // has a consistent read.
  // ----------------------------------------------------------------------
  try {
    const planAdmin = createAdminClient();

    // 🔑 ONE FUNCTION, TWO CALLERS (lib/booking-payment-plan.server.ts). This is
    // the DIRECT path: the couple's press made the booking, so the plan is
    // frozen now and the person who pressed is told. With the handshake on,
    // this line is never reached — the function returned at the ask above — and
    // `vendorAgreeToLock` calls the same function when the supplier says yes.
    await freezePaymentPlanAtBooking(planAdmin, {
      eventId,
      vendorId,
      booking: {
        vendor_name: (targetVendor.vendor_name as string | null) ?? null,
        marketplace_vendor_id: (targetVendor.marketplace_vendor_id as string | null) ?? null,
        service_id: (targetVendor.service_id as string | null) ?? null,
      },
      tellUserId: user.id,
      tag: 'finalizeVendor',
    });

    // No-Show Downpayment Protection — freeze the acknowledged reservation
    // policy into immutable evidence. reservationSnapshot is non-null only when
    // the booked service carried a PROTECTED policy AND the couple ticked the
    // acknowledgement gate above (otherwise we returned reservation_terms_required
    // and never reach here). Write-once via the service-role client; a re-lock
    // never overwrites the original acknowledgement. Best-effort — never rolls
    // back the lock (this is the same fail-soft contract as the plan upsert).
    if (reservationSnapshot) {
      await snapshotPolicyAcknowledgement({
        adminClient: planAdmin,
        eventId,
        eventVendorId: vendorId,
        vendorProfileId: targetVendor.marketplace_vendor_id ?? null,
        snapshot: reservationSnapshot,
        acknowledgedBy: user.id,
      });
    }
  } catch (e) {
    // Fail-soft — the lock already succeeded; never roll it back.
    console.error(
      `[finalizeVendor] payment-plan snapshot failed for vendor_id=${vendorId} event_id=${eventId}:`,
      e,
    );
  }

  // ----------------------------------------------------------------------
  // Finalize auto-cleanup (CLAUDE.md 2026-05-22 owner directive — Task #26).
  //
  // Owner verbatim: "when the vendor is finalized, the other vendors there
  // will be removed from the recommended vendors. this technique will help
  // the host of the event find a faster way to process other services
  // since they already locked this service with that vendor."
  //
  // Auto-archive every OTHER considering pick in the SAME category — the
  // host has committed to this vendor, so the rest of the shortlist no
  // longer needs to clutter the planning grid. Uses the
  // 20260604100000_event_vendors_archive_pattern.sql archived_at column
  // (soft-delete; rows stay in DB for audit + potential restore via the
  // existing SwitchVendorConfirm flow).
  //
  // Status filter: only archive 'considering' + 'shortlisted' rows. We
  // never touch rows already in CONFIRMED_VENDOR_STATUSES (those wouldn't
  // exist anyway after the hard-single conflict gate above on
  // ceremony_venue/reception_venue/officiant — but for the multi-pick
  // groups like Music & Entertainment, multiple confirmed vendors IS the
  // happy path, so we don't accidentally archive a legitimate co-lock).
  //
  // HARD-SINGLE ONLY (owner 2026-07-27): a multi-pick category keeps its
  // shortlist after a lock — the couple may want a SECOND caterer / photo
  // booth, and their remaining research is exactly what they'd pick #2
  // from. Sweeping only applies where the slot is genuinely filled (one
  // venue / officiant / coordinator / host / LED).
  //
  // Failure mode: if the archive sweep fails, we DON'T roll back the lock
  // because the lock itself was the primary action the host took. The
  // host can manually delete or re-confirm any stale considering picks
  // from the vendor tracker. We log the error to console.warn so it
  // surfaces in Sentry for ops attention, but the action returns ok.
  // ----------------------------------------------------------------------
  if (isHardSingle) {
    const { error: archiveErr } = await supabase
      .from('event_vendors')
      .update({
        archived_at: new Date().toISOString(),
        // Stamp WHO displaced these, so revertVendorToConsidering can un-archive
        // exactly this set. Without it the undo left every displaced pick
        // archived forever and the couple lost their research on a mis-tap.
        archived_by_lock_of: vendorId,
        updated_at: new Date().toISOString(),
      })
      .eq('event_id', eventId)
      .eq('category', targetCategory)
      .neq('vendor_id', vendorId)
      .in('status', ['considering', 'shortlisted'])
      .is('archived_at', null);
    if (archiveErr) {
      // Surface to Sentry-style logging without rolling back the lock.
      // eslint-disable-next-line no-console
      console.warn(
        `[finalizeVendor] archive-others cleanup failed for event=${eventId} category=${targetCategory}:`,
        archiveErr.message,
      );
    }
  }

  // ----------------------------------------------------------------------
  // EXCLUSIVITY on lock (payment-gated lock · NEXT_PUBLIC_PAYMENT_GATED_LOCK_ENABLED).
  //
  // Archiving above hides the couple's OWN losing picks. This also closes out
  // the OTHER SIDE: when the couple locks a HARD-SINGLE pick (one venue /
  // officiant / coordinator / host / LED at a time), the other marketplace
  // vendors they were inquiring in the same group are out of the running.
  // Displace their open inquiry threads (chat_inquiry_status → 'displaced' — the
  // provisioned "slot filled by another booking · REVIVABLE" state) so BOTH
  // sides stop chasing a dead lead, and notify each released vendor.
  //
  // Couple-authorized: the couple owns their side of these threads
  // (chat_threads_member_write · event_id IN current_couple_event_ids), and the
  // only inquiry_status trigger fires solely on →'accepted', so this couple-RLS
  // write is unblocked. HARD-SINGLE groups only — a multi-pick category (e.g.
  // two entertainers) excludes no one. Best-effort + fail-soft: the lock already
  // succeeded, so a displacement/notify hiccup never rolls it back. Gated behind
  // the payment-gated-lock flag so it ships dormant until the owner flips it.
  //
  // ⚠ THE MOMENT THIS RUNS IS NOT THE MOMENT THE RULINGS NAME (read 2026-10-11;
  // NOT changed — it is the owner's to settle).
  //   · THE CODE releases the rivals HERE: the couple's press on the DIRECT
  //     path, status → contracted, before the supplier has accepted any money.
  //     Under the lock handshake `finalizeVendor` returns above this block and
  //     nothing releases anybody — not `vendorAgreeToLock`, not
  //     `vendor_agree_to_lock`, and no database trigger writes 'displaced'.
  //   · THE RULINGS release them at PAYMENT-VERIFIED, i.e. when the supplier
  //     accepts the payment (`vendorAcknowledgeDeposit` / `confirmVendorPayment`
  //     → `runDepositAcknowledgedEffects`, status → deposit_paid):
  //     "removals execute only on Payment-Verified", "the cascade fires on
  //     deposit_paid (the real lock), never on the mere request"
  //     (Customer_Vendor_Marketplace_Architecture_2026-06-04 §3, §5a, §10);
  //     "locking applies only once the vendor accepts the payment"
  //     (DECISION_LOG 2026-07-27).
  // Moving it is more than a move: the thread write below is the COUPLE's RLS
  // write and `refund_displaced_inquiry_unlock` is couple-scoped
  // (current_couple_event_ids), while Payment-Verified is the SUPPLIER's action.
  // ----------------------------------------------------------------------
  if (isPaymentGatedLockEnabled() && isHardSingle) {
    try {
      const winnerVpid = targetVendor.marketplace_vendor_id ?? null;
      // Other marketplace vendors the couple has in the same hard-single GROUP
      // (may span >1 category), excluding the winner.
      const { data: groupRows } = await supabase
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', eventId)
        .in('category', groupCategories as unknown as string[])
        .not('marketplace_vendor_id', 'is', null);
      const loserVpids = Array.from(
        new Set(
          (groupRows ?? [])
            .map((r) => (r as { marketplace_vendor_id: string | null }).marketplace_vendor_id)
            .filter((id): id is string => !!id && id !== winnerVpid),
        ),
      );
      if (loserVpids.length > 0) {
        // The couple's OPEN inquiry threads with those vendors on this event.
        // inquiry_status is carried so we can (a) stamp displaced_from_status
        // for the revive-on-unlock path (revertVendorToConsidering) and (b)
        // refund vendors whose thread was 'accepted' — they burned 1-3 tokens
        // to answer; 'pending' vendors spent nothing.
        const { data: threadRows } = await supabase
          .from('chat_threads')
          .select('thread_id, vendor_profile_id, inquiry_status')
          .eq('event_id', eventId)
          .in('vendor_profile_id', loserVpids)
          .in('inquiry_status', ['pending', 'accepted']);
        const openThreads = (threadRows ?? []) as {
          thread_id: string;
          vendor_profile_id: string;
          inquiry_status: 'pending' | 'accepted';
        }[];
        if (openThreads.length > 0) {
          // Displace them (couple-RLS write — the couple owns these threads),
          // stamping the PRIOR status into displaced_from_status so a later
          // un-lock can revive each thread to exactly where it was. Partition by
          // prior status because Supabase .update() can't copy column→column.
          const nowIso = new Date().toISOString();
          let displaceFailed = false;
          for (const priorStatus of ['pending', 'accepted'] as const) {
            const ids = openThreads
              .filter((t) => t.inquiry_status === priorStatus)
              .map((t) => t.thread_id);
            if (ids.length === 0) continue;
            const { error: dispErr } = await supabase
              .from('chat_threads')
              .update({
                inquiry_status: 'displaced',
                displaced_from_status: priorStatus,
                updated_at: nowIso,
              })
              .in('thread_id', ids);
            if (dispErr) {
              displaceFailed = true;
              console.warn(
                `[finalizeVendor] displace-others failed for event=${eventId} group=${groupId}:`,
                dispErr.message,
              );
            }
          }
          if (!displaceFailed) {
            // REFUND (fairness · payment-gated) — vendors whose thread was
            // 'accepted' burned tokens via unlock_vendor_event. Losing the
            // couple to a rival they never got to compete against should not
            // cost them, so credit those tokens back. Refund is per
            // (vendor, event) — one unlock covers all a vendor's services — and
            // idempotent: refund_displaced_inquiry_unlock guards on
            // refunded_at, so a re-displace after a revive never double-refunds,
            // and it leaves the unlock row so revival never re-charges. The
            // couple is the actor; the RPC is SECURITY DEFINER + couple-scoped
            // (current_couple_event_ids) because no couple RLS reaches vendor
            // wallets. Best-effort: a refund hiccup must never roll back the
            // lock.
            const refundVpids = Array.from(
              new Set(
                openThreads
                  .filter((t) => t.inquiry_status === 'accepted')
                  .map((t) => t.vendor_profile_id),
              ),
            );
            for (const vpid of refundVpids) {
              const { error: refundErr } = await supabase.rpc(
                'refund_displaced_inquiry_unlock',
                { p_vendor_profile_id: vpid, p_event_id: eventId },
              );
              if (refundErr) {
                console.warn(
                  `[finalizeVendor] displacement refund failed for event=${eventId} vendor=${vpid}:`,
                  refundErr.message,
                );
              }
            }
            // Notify each released vendor — cross-party, so resolve their auth
            // user via the admin client (same pattern as booking_confirmed).
            const notifyAdmin = createAdminClient();
            const { data: vps } = await notifyAdmin
              .from('vendor_profiles')
              .select('vendor_profile_id, user_id')
              .in('vendor_profile_id', loserVpids);
            const userByVpid = new Map(
              ((vps ?? []) as { vendor_profile_id: string; user_id: string | null }[])
                .filter((v) => !!v.user_id)
                .map((v) => [v.vendor_profile_id, v.user_id as string]),
            );
            // 🗣 THE OWNER'S APPROVED SENTENCE, READ FROM ITS ONE HOME — never
            // retyped (2026-09-22, "the sentences are fine, keep them"). The
            // thread this notice opens closes with the same words, so the tray
            // and the conversation cannot disagree.
            // The old body ended "We’ll let you know if it reopens." Nothing
            // does: `revertVendorToConsidering` puts a displaced thread back
            // without a word to anybody, and the "date reopened — still
            // interested?" prompt ruled on 2026-06-12 is not built. A promise
            // the app does not keep is removed, not reworded.
            const released = closingCopy({ inquiry_status: 'displaced' }, 'vendor', {
              counterpartyLabel: '',
            }).sentence;
            for (const t of openThreads) {
              const uid = userByVpid.get(t.vendor_profile_id);
              if (!uid) continue;
              await emitShopNotice({
                vendorProfileId: t.vendor_profile_id,
                userId: uid,
                type: 'inquiry_displaced',
                title: 'An inquiry was released',
                body: released,
                // 🚪 Kept on the thread page (the one reasoned exception in
                // lib/supplier-notices-open-the-picked-client.test.ts): a released
                // inquiry may no longer open the picked client, and this page is
                // where `closingCopy` says who closed it.
                relatedUrl: supplierThreadPageHref(t.thread_id),
                eventId,
              });
            }
          }
        }
      }
    } catch (e) {
      // Fail-soft — the lock already succeeded; never roll it back.
      console.warn(`[finalizeVendor] exclusivity block failed for event=${eventId}:`, e);
    }
  }

  // ----------------------------------------------------------------------
  // Auto-add cascade on finalize — REMOVED (owner 2026-06-12, link-gated
  // rule; supersedes the CLAUDE.md 2026-05-22 "everything-cascade"
  // directive).
  //
  // The old block here read ALL of the locked vendor's active
  // vendor_services rows and auto-inserted considering picks
  // (source='auto_cascade_from_finalize') into every other plan group.
  // Owner-locked replacement: if the vendor did not explicitly link a
  // service via vendor_service_links, it must NOT be auto-added to the
  // couple's build.
  //
  //   • LINKED services already reach the build through the shipped
  //     category-satisfaction system in lib/vendors-plan-budget.ts — a
  //     committed pick's vendor_service_links mark covered categories
  //     "✓ included with {vendor}". They are price-included coverage,
  //     not separate picks, so inserting event_vendors rows for them
  //     would double-represent the link.
  //   • UNLINKED services surface only via opt-in channels: the
  //     cross-category RECOMMENDED badge (buildCrossCategoryRecommendations
  //     in lib/wedding-plan-groups.ts) and inquiry cross-sell.
  //
  // Historical rows with source='auto_cascade_from_finalize' persist in
  // the DB; UI rendering for them is kept. No new rows are produced.
  // ----------------------------------------------------------------------

  // Re-anchor "ground 0" when a RECEPTION venue is the thing just locked.
  // A LOCKED reception wins the anchor over any 'considering' one, so every
  // other vendor's marketplace distance chip now re-measures from the
  // reception the couple actually committed to (CLAUDE.md 2026-06-02
  // directive 3 · "reception will be ground 0 for the distance of other
  // vendors"). recomputeReceptionAnchor reads coords across RLS
  // (marketplace + venue_directory) so it takes the service client.
  // Best-effort — never throws; the lock already succeeded.
  if (targetCategory === 'venue') {
    await recomputeReceptionAnchor(createAdminClient(), eventId);
  }

  // ── Force-to-one: finalize the wedding date the lock just narrowed to. ───
  // Only fires when the gate above set forcedDateKey AND the couple confirmed.
  // Guarded with `.is('event_date', null)` so a concurrent date-lock wins
  // (never clobbers an existing date). Mirrors lockEventDate's writes:
  // event_date + precision 'day' + date_status 'locked' + auspicious_reasons.
  // Best-effort — the vendor lock already succeeded; a date-write hiccup must
  // never roll it back.
  let dateLockedNow = false;
  if (forcedDateKey && confirmDateLock) {
    const { data: stillRow } = await supabase
      .from('events')
      .select('event_date, ceremony_type, secondary_ceremony_type')
      .eq('event_id', eventId)
      .maybeSingle();
    const stillNoDate = !(stillRow as { event_date?: string | null } | null)?.event_date;
    if (stillNoDate) {
      const ceremonyType = asCeremonyType(
        (stillRow as { ceremony_type?: unknown } | null)?.ceremony_type,
      );
      const meaningAdmin = createAdminClient();
      const { data: meaningfulRows } = await meaningAdmin
        .from('event_meaningful_dates')
        .select('meaningful_date, kind, note')
        .eq('event_id', eventId);
      const [yy = 2027, mm = 1, dd = 1] = forcedDateKey.split('-').map(Number);
      const reasons = !(await keepsDateReasons(eventId)) ? [] : computeAuspiciousReasons(
        new Date(yy, mm - 1, dd),
        ceremonyType,
        (meaningfulRows ?? []).map((r) => ({
          date: r.meaningful_date as string,
          kind: r.kind as MeaningfulDateKind,
          note: (r.note as string | null) ?? null,
        })),
        isChineseWedding(stillRow),
      );
      // ⚠ `.is('event_date', null)` is a CONCURRENCY guard, and it must stay: the
      // `stillNoDate` pre-read above is TOCTOU, so it is the only thing stopping a
      // slow lock from clobbering a date the couple set in a parallel tab.
      //
      // But a guarded UPDATE that matches ZERO rows SUCCEEDS WITH NO ERROR. Reading
      // `!dateErr` as "the date was written" therefore told the couple "your date is
      // now locked" when they had LOST that race and the date is someone else's —
      // a milestone, a toast and a `dateJustLocked` flag, all for a write that never
      // happened. `.select('event_id')` makes the row count the answer instead of
      // the absence of an error.
      const { data: dateRows, error: dateErr } = await supabase
        .from('events')
        .update({
          event_date: forcedDateKey,
          event_date_precision: 'day',
          date_status: 'locked',
          auspicious_reasons: reasons,
          // WHOSE DATE IS IT — stamped in the SAME statement as the date, so the
          // stamp lands if and only if this lock genuinely created it. A separate
          // write would leave a window where a stamp outlives a date it did not
          // cause. NULL on every other writer means "the couple chose this", and
          // no vendor exit may clear it.
          date_forced_by_lock_of: vendorId,
        })
        .eq('event_id', eventId)
        .is('event_date', null)
        .select('event_id');
      dateLockedNow = !dateErr && (dateRows?.length ?? 0) > 0;
      if (dateLockedNow) {
        // The Schedule follows this date as it follows a picked one. The booking and the date stand either way.
        const shifted = await moveScheduleWithDate({ supabase, eventId, fromDay: null, toDay: forcedDateKey });
        if (!shifted.ok) console.error('[finalizeVendor] the schedule did not follow the date:', shifted.error);
      }
    }
  }

  // ── Milestone: "you picked X" + optional "you can now finalize Y". ───────
  // Best-effort — failure here must never roll back the lock. Reads the
  // post-lock confirmed set so a venue lock that completes both venues (plus a
  // date) surfaces the Save-the-Date finalize CTA on this very lock.
  const lockedGroupId = planGroupForCategory(targetCategory);
  let milestone: LockMilestone = {
    pickedLabel: displayServiceLabel(targetCategory),
    dateLocked: dateLockedNow,
    finalizeReady: null,
  };
  try {
    const { PLAN_GROUPS: planGroups } = await import('@/lib/wedding-plan-groups');
    const pickedLabel =
      planGroups.find((g) => g.id === lockedGroupId)?.label ??
      displayServiceLabel(targetCategory);

    const [{ data: confirmedRows }, { data: evDateRow }] = await Promise.all([
      supabase
        .from('event_vendors')
        .select('category')
        .eq('event_id', eventId)
        .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[])
        .is('archived_at', null),
      supabase.from('events').select('event_date').eq('event_id', eventId).maybeSingle(),
    ]);
    const confirmedGroupIds = new Set<string>();
    for (const r of confirmedRows ?? []) {
      const gid = planGroupForCategory(r.category as VendorCategory);
      if (gid) confirmedGroupIds.add(gid);
    }
    const hasDateNow = Boolean((evDateRow as { event_date?: string | null } | null)?.event_date);

    const finalizeDef = computeFinalizeReady({
      hasDate: hasDateNow,
      confirmedGroupIds,
      justLockedGroupId: lockedGroupId,
      dateJustLocked: dateLockedNow,
    });
    milestone = {
      pickedLabel,
      dateLocked: dateLockedNow,
      finalizeReady: finalizeDef
        ? {
            featureLabel: finalizeDef.featureLabel,
            helper: finalizeDef.helper,
            href: finalizeDef.href(eventId),
          }
        : null,
    };
  } catch (e) {
    console.error(`[finalizeVendor] milestone compute failed for event=${eventId}:`, e);
  }

  // Refresh both the event home (FinalizedChipStrip + Today's-one-thing
  // hero read from the same event_vendors fetch) and the vendor tracker
  // (separate surface that lists every vendor + status).
  revalidatePath(`/dashboard/${eventId}`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');

  // The vendor just reached the first FINALIZED status ('contracted') — refresh
  // their finalized_booking_count / inquiry_to_booking_pct off the request path
  // (cron-free; after() runs post-response; wrapper swallows its own errors).
  if (targetVendor.marketplace_vendor_id) {
    const vpid = targetVendor.marketplace_vendor_id as string;
    after(() => triggerVendorActivityRecompute(vpid));
  }

  // Payment-gated lock: the couple submitted the downpayment WITH this lock
  // (validated pre-commit above). Persist it now that the lock is committed —
  // proof → R2, stamp the deposit markers + method provenance, log the couple's
  // ledger row, notify the vendor to confirm. Best-effort: the lock already
  // committed, so a persist hiccup never rolls it back (the couple can re-submit
  // from the workspace). deposit_recorded_at is set fresh (first record).
  if (dpProvided && dpChosen) {
    try {
      const proofEntry = formData.get('proof');
      // 🔒 The PRIVATE bucket, stored as a ref (lib/deposit-proof.server.ts) —
      // a deposit screenshot is a bank record, never a public URL.
      let proofUrl: string | null = null;
      if (proofEntry instanceof File && proofEntry.size > 0) {
        const up = await uploadDepositProof(eventId, proofEntry);
        if (up.ok) proofUrl = up.ref;
      }
      const methodLabel = buildMethodLabel(dpChosen);
      // SINGLE-WINNER marker stamp: the `.is('deposit_recorded_at', null)`
      // precondition makes exactly ONE concurrent finalize record the deposit
      // (two tabs / a server-action retry race here since the generic-write
      // status precondition doesn't exclude 'contracted'). Only the winner logs
      // the ledger row + notifies — no double-log, no duplicate notification.
      const markedAt = new Date().toISOString();
      const { data: stampWon } = await supabase
        .from('event_vendors')
        .update({
          deposit_recorded_at: markedAt,
          deposit_method_id: dpChosen.payment_method_id,
          deposit_method_label: methodLabel,
          ...(proofUrl ? { deposit_proof_url: proofUrl } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('vendor_id', vendorId)
        .eq('event_id', eventId)
        .is('deposit_recorded_at', null)
        .select('vendor_id');
      const wonDepositRecord = (stampWon ?? []).length > 0;
      if (wonDepositRecord) {
        // The booking stands already, so a day that is full or could not be checked undoes nothing: it is only not said to be held.
        const hold = await acquireSchedulePoolsForBooking(createAdminClient(), eventId, vendorId);
        const dayHeld = hold.status === 'ok' && hold.poolIds.length > 0;
        if (!['ok', 'no_date', 'no_pools'].includes(hold.status)) console.error('[finalizeVendor] the day was not held', vendorId, hold);
        const { error: payErr } = await supabase.from('event_vendor_payments').insert({
          event_id: eventId,
          vendor_id: vendorId,
          amount_php: dpAmountPhp ?? 0,
          // 🗓 Manila's day: the column's own default is the server's, so before 8 AM a payment read as yesterday's.
          paid_at: manilaTodayIso(),
          method: methodLabel,
          reference: nullIfBlank(formData.get('reference')),
          notes: 'Downpayment (lock · awaiting vendor confirmation)',
        });
        if (payErr) {
          // Never silent — a lost ledger row is a money-tracking gap ops must see.
          // eslint-disable-next-line no-console
          console.error(
            `[finalizeVendor] downpayment ledger insert failed for vendor_id=${vendorId}:`,
            payErr.message,
          );
          // The mark never stands without its payment: it goes again, with the day it held, and the shop is asked nothing.
          const { error: unmarkErr } = await supabase
            .from('event_vendors')
            .update({ deposit_recorded_at: null, updated_at: new Date().toISOString() })
            .eq('vendor_id', vendorId)
            .eq('event_id', eventId)
            .eq('deposit_recorded_at', markedAt);
          if (unmarkErr) console.error(`[finalizeVendor] the mark could not be taken off for vendor_id=${vendorId}:`, unmarkErr.message);
          await releaseSchedulePoolsForBooking(createAdminClient(), eventId, vendorId, 'status_downgrade');
        }
        if (!payErr && targetVendor.marketplace_vendor_id) {
          const { data: vp } = await createAdminClient()
            .from('vendor_profiles')
            .select('user_id')
            .eq('vendor_profile_id', targetVendor.marketplace_vendor_id)
            .maybeSingle();
          const vendorUserId = (vp as { user_id?: string } | null)?.user_id ?? null;
          if (vendorUserId) {
            await emitShopNotice({
              vendorProfileId: targetVendor.marketplace_vendor_id,
              userId: vendorUserId,
              type: 'payment_logged',
              title: 'First payment submitted — please confirm',
              body: `A couple submitted their first payment via ${methodLabel}${dayHeld ? ' and the date is held' : ''}. Open the client to confirm you received it.`,
              relatedUrl: routes.vendorDashboard.clients.detail(eventId),
              eventId,
            });
          }
        }
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[finalizeVendor] downpayment persist failed for vendor_id=${vendorId}:`, e);
    }
  }

  // Explore Replan slice A: a hard-single lock FILLS the slot — auto-mark the
  // category 'complete' so the bench collapses it to "✓ Covered". Multi-pick
  // groups instead get the toast question client-side. Best-effort + flag-
  // gated; a failure never rolls back the lock. Undo deletes the row.
  if (isExploreReplanEnabled() && isHardSingle && groupId) {
    try {
      await supabase.from('event_category_decisions').upsert(
        {
          event_id: eventId,
          plan_group_id: groupId,
          decision: 'complete',
          decided_at: new Date().toISOString(),
        },
        { onConflict: 'event_id,plan_group_id' },
      );
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn(`[finalizeVendor] auto-complete failed for group=${groupId}:`, e);
    }
  }

  // Couple locked a vendor a coordinator had proposed — resolve the pending
  // proposal so it drops off the couple's "to confirm" strip. Best-effort; the
  // lock already succeeded. No-op when there was no proposal.
  try {
    await createAdminClient()
      .from('vendor_lock_proposals')
      .update({
        status: 'confirmed',
        resolved_at: new Date().toISOString(),
        resolved_by_user_id: user.id,
      })
      .eq('event_id', eventId)
      .eq('event_vendor_id', vendorId)
      .eq('status', 'pending');
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`[finalizeVendor] proposal auto-resolve failed for vendor_id=${vendorId}:`, e);
  }

  // ----------------------------------------------------------------------
  // NO FEE HERE ANY MORE (owner 2026-07-27, the LOCK HANDSHAKE ruling — the
  // FIFTH ruling on this trigger, reaffirmed 2026-08-03: "vendor will confirm
  // the payment. confirming it will lead them to the booking fee").
  //
  // A couple's lock is a REQUEST. The syncing fee is billed when the VENDOR
  // ACCEPTS THE PAYMENT — `vendorAcknowledgeDeposit`, which is now the ONE and
  // ONLY caller of `collectBookingFeeAtLock`. That is enforced, not just
  // described: `lib/booking-fee-single-trigger.test.ts` fails if a second
  // non-test call site ever appears, and fails just as loudly if the one
  // remaining caller disappears.
  // ----------------------------------------------------------------------

  // 🚪 A coordinator booked by this press gets their seat here too (the one shared door; a no-op unless the row is
  // BOOKED and a coordinator's — an ask booked nobody).
  await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: vendorId, actorUserId: user.id });

  return { status: 'ok', vendorId, lockedStatus: LOCKED_STATUS, milestone, onePerEvent: isHardSingle };
}

// ============================================================================
// listLockTimeSlots (tier #3, owner 2026-06-09) — couple-side slot picker
// feed. The lock UI calls this lazily before locking: if the booked vendor's
// service has >=1 ACTIVE time slot, the couple is shown a <select> of those
// windows and must choose one; the chosen slot_id is passed back into
// finalizeVendor (service_time_slot_id). Returns [] for date-only / #2 / off-
// platform bookings (no picker needed). Couple-RLS-scoped via
// fetchSlotsForCoupleBooking. Empty array → the lock proceeds with the existing
// one-tap happy path, unchanged for the vast majority of vendors.
// ============================================================================
export async function listLockTimeSlots(
  eventId: string,
  vendorId: string,
): Promise<VendorServiceTimeSlot[]> {
  if (!eventId || !vendorId) return [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  return fetchSlotsForCoupleBooking(supabase, eventId, vendorId);
}

// ============================================================================
// revertVendorToConsidering (2026-05-22) — Undo for the lock action.
//
// Companion to finalizeVendor. Used by the 5-second Undo affordance on the
// confirmation toast so a host who clicks Lock then immediately realizes
// they meant a different vendor can roll back without leaving the compare
// drawer. Sets the row's status back to 'considering' (the canonical
// pre-lock state for picks added via /vendors or the manual-add flow).
// ============================================================================

export type RevertVendorResult =
  | { status: 'ok'; vendorId: string }
  | { status: 'not_signed_in' }
  | { status: 'not_found' }
  | { status: 'not_locked' }
  | { status: 'refused'; refusal: CancelRefusal }
  | { status: 'error'; message: string };

/**
 * WITHDRAW THE ASK — the inverse slice A shipped without.
 *
 * 🔴 `cancel_vendor_lock_request` shipped EXECUTE-granted with ZERO CALLERS
 * ANYWHERE (measured at origin/main ce5ee9b88 and again at b2cd23d54). So a
 * couple who asked the wrong supplier, or simply changed their mind, had no way
 * out: the request sat `pending`, held both pending indexes and the supplier's
 * hard-single slot, and the ONLY thing that could close it was the 7-day fuse or
 * the supplier answering a question the couple no longer wanted answered.
 *
 * 🔑 A FORWARD PRIMITIVE WITH NO INVERSE. Exactly the shape that once left a
 * vendor reading BUSY to everyone forever, and the same shape the sweep was
 * built to rescue slice A from. Asking anyone for anything is only safe when
 * un-asking is one press away.
 *
 * The RPC is the authority and is deliberately NOT re-checked here: it is
 * couple-only (`current_couple_event_ids()`, NOT couple-or-coordinator — a
 * coordinator must not erase a request they may have raised), it refuses
 * anything that is not still `pending`, and it returns the `event_id` READ OFF
 * THE ROW IT AUTHORIZED. Every side effect below keys on that envelope value and
 * never on the form, for the same confused-deputy reason the vendor's answer
 * actions carry in their own docblock.
 *
 * ⚠ NOT the same act as "Change pick". `revertVendorToConsidering` unwinds a
 * REAL booking the supplier already agreed to, with archive-restores, thread
 * revivals and a schedule release behind it. This withdraws a question nobody
 * has answered. Collapsing the two would make backing out of an ask carry the
 * weight of cancelling a booking — and would fire a `booking_cancelled` notice
 * at a supplier who was never booked.
 */
export type WithdrawLockRequestResult =
  | { status: 'ok'; vendorName: string }
  /** The supplier answered (or the fuse blew) between the render and the press.
   *  The screen is simply stale — re-reading it shows the real outcome. */
  | { status: 'not_pending' }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

export async function withdrawVendorLockRequest(
  formData: FormData,
): Promise<WithdrawLockRequestResult> {
  const vendorId = formData.get('vendor_id');
  if (typeof vendorId !== 'string' || vendorId.length === 0) {
    return { status: 'error', message: 'Missing supplier id' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  const { data, error } = await supabase.rpc('cancel_vendor_lock_request', {
    p_event_vendor_id: vendorId,
  });
  if (error) {
    return { status: 'error', message: error.message };
  }
  const env = (data ?? {}) as { status?: string; event_id?: string };
  const eventId = typeof env.event_id === 'string' ? env.event_id : null;

  // 'already' and 'not_pending' are the same thing to the couple: the ask is no
  // longer outstanding. Only 'ok' is a fresh withdrawal worth telling anyone
  // about — re-pressing must not send the supplier a second notice.
  if (env.status !== 'ok') {
    if (eventId) revalidatePath(`/dashboard/${eventId}/vendors`);
    return { status: 'not_pending' };
  }

  // Tell the SUPPLIER. Best-effort: the withdrawal is already committed and a
  // notification hiccup must never roll it back — but silence here is its own
  // harm, because the answer card just disappeared from their Overview and
  // nothing else in the product would ever explain why.
  let vendorName = 'this supplier';
  try {
    const admin = createAdminClient();
    const { data: ev } = await admin
      .from('event_vendors')
      .select('vendor_name, marketplace_vendor_id')
      .eq('vendor_id', vendorId)
      .maybeSingle();
    const row = (ev ?? null) as {
      vendor_name?: string;
      marketplace_vendor_id?: string | null;
    } | null;
    vendorName = row?.vendor_name ?? vendorName;
    if (row?.marketplace_vendor_id && eventId) {
      // The words live in ONE place: ✕ Remove on a card with a pending request
      // takes the request away too, and has to say the same sentence.
      await tellSupplierLockRequestWithdrawn(admin, {
        eventId,
        marketplaceVendorId: row.marketplace_vendor_id,
      });
    }
  } catch (e) {
    console.error(
      `[withdrawVendorLockRequest] notify failed for vendor_id=${vendorId} event_id=${eventId}:`,
      e,
    );
  }

  if (eventId) {
    revalidatePath(`/dashboard/${eventId}/vendors`);
    revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
  }
  return { status: 'ok', vendorName };
}

export async function revertVendorToConsidering(
  formData: FormData,
): Promise<RevertVendorResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }
  if (typeof vendorId !== 'string' || vendorId.length === 0) {
    return { status: 'error', message: 'Missing supplier id' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  const { data: current, error: readErr } = await supabase
    .from('event_vendors')
    .select('status, marketplace_vendor_id, category, lock_request_state, deposit_declined_at')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (readErr) {
    return { status: 'error', message: readErr.message };
  }
  if (!current) {
    return { status: 'not_found' };
  }
  if (
    typeof current.status !== 'string' ||
    !(CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(current.status)
  ) {
    // Defensive — Undo should only fire while the vendor is in a locked
    // state. If the host already moved past it (e.g. deposit_paid via the
    // vendor tracker), don't silently roll back to 'considering'.
    return { status: 'not_locked' };
  }

  const notTheirs = await onlyTheyCancelABooking(eventId, user.id, current.status);
  if (notTheirs) return { status: 'error', message: notTheirs };

  // A paid booking ends through the same steps whichever button is pressed (`lib/booking-cancel-refusal.ts`).
  const refusal = await whyBookingNotTakenBack(supabase, eventId, { vendorId }, 'undo');
  if (refusal) return { status: 'refused', refusal };

  // Un-picking a vendor must also drop the #1-pick flag + the marketplace
  // editorial credit (QA fix 2026-06-19). finalizeVendor stamps both
  // selection_match_rank=1 and linked_vendor_profile_id on lock; reverting to
  // 'considering' clears them so a no-longer-chosen vendor stops counting as
  // the recommended pick AND stops contributing to the vendor's public
  // completed-events count / Pro-Enterprise editorial credit.
  //
  // ⚠ AND THE HANDSHAKE MARKER GOES WITH IT — slice B. Undoing a lock that a
  // supplier AGREED to left `lock_request_state = 'agreed'` standing on a row
  // whose status had just been walked back to 'considering'. The record then
  // said the supplier holds this booking while the couple's screens said nobody
  // does. `lock-request-state.ts` already ASSERTED this write existed ("the flag
  // arm there also writes 'cancelled'") — it did not; the claim is made true
  // here rather than deleted, because the honest value for a couple undoing
  // their own request is exactly 'cancelled'.
  // The forgery guard permits it: an authenticated caller may write 'pending' or
  // 'cancelled' and is refused only 'agreed' / 'declined' / 'expired'. So this
  // needs no RPC, and `cancel_vendor_lock_request` could not do it anyway — that
  // one refuses everything except a still-pending request, by design.
  await tellIfThisBookingIsAPlace(vendorId);
  const { error: revertErr } = await supabase
    .from('event_vendors')
    .update({
      status: 'considering',
      selection_match_rank: null,
      linked_vendor_profile_id: null,
      // ONLY when the row actually CARRIES a marker. A confirmed row with
      // lock_request_state NULL — every legacy booking, everything locked while
      // the flag was off, and the printed Locked-QR path, which promotes to
      // deposit_paid without touching a single lock_* column — was never asked
      // for, so stamping 'cancelled' on it would print "you withdrew this" over
      // a booking nobody ever requested.
      ...(isLockHandshakeEnabled() && current.lock_request_state != null
        ? {
            lock_request_state: 'cancelled',
            lock_request_cancelled_at: new Date().toISOString(),
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId);
  if (revertErr) {
    // As in Switch: refused after the question said yes, so it is asked again.
    console.error('[supabase-error] revertVendorToConsidering · from:event_vendors.update', revertErr);
    const since = await whyBookingNotTakenBack(supabase, eventId, { vendorId }, 'undo');
    return since ? { status: 'refused', refusal: since } : { status: 'error', message: 'We couldn’t undo this booking, so it stands. Try again.' };
  }

  // Explore Replan slice A: undoing a lock reopens the category — clear any
  // 'complete' decision (the auto hard-single one or a toast-answered one).
  // Deliberately NOT flag-gated: rows written while the flag was on must stay
  // clearable; deleting an absent row is a no-op.
  {
    const revertGroup = planGroupForCategory(current.category as VendorCategory);
    if (revertGroup) {
      await supabase
        .from('event_category_decisions')
        .delete()
        .eq('event_id', eventId)
        .eq('plan_group_id', revertGroup)
        .eq('decision', 'complete')
        // Absent is the goal: RLS's DELETE and SELECT doors are the same here (current_event_ids).
        .setHeader(ABSENT_IS_FINE_HEADER, '1');
    }
  }

  // A booking the shop had AGREED to is now cancelled: its accepted quote is retired with it (owner, 25 Dec 2026).
  if (current.lock_request_state === 'agreed') {
    await retireQuoteOfCancelledBooking(createAdminClient(), {
      eventId,
      vendorProfileId: (current as { marketplace_vendor_id?: string | null }).marketplace_vendor_id ?? null,
      cancelled: true,
    });
  }

  // The place it held goes back to the shop's calendar, and a shop that had answered this booking is told, as in a cancel.
  await releaseSchedulePoolsForBooking(createAdminClient(), eventId, vendorId, 'host_cancelled');
  const answeredBy = (current as { marketplace_vendor_id?: string | null }).marketplace_vendor_id;
  if (answeredBy && (current.lock_request_state === 'agreed' || current.deposit_declined_at)) {
    await tellShopBookingCancelled(createAdminClient(), { eventId, vendorProfileId: answeredBy, hostUserId: user.id });
  }

  // ── UN-ARCHIVE the picks THIS lock displaced ─────────────────────────────
  // finalizeVendor archives every other considering/shortlisted pick in the
  // won category. Until 2026-07-26 nothing reversed that, so undoing a lock
  // left the couple's whole shortlist for that category archived — a mis-tap
  // silently destroyed their research with no path back but re-adding each
  // vendor by hand.
  //
  // Scoped by `archived_by_lock_of = vendorId`, so this restores EXACTLY what
  // this lock hid and never resurrects a row the host archived deliberately.
  // Rows archived before the column existed carry NULL and are left alone —
  // they are indistinguishable from a manual archive, and guessing would
  // un-hide picks the couple meant to hide.
  //
  // Best-effort, like the sweep itself: the revert has already committed, and
  // a failure here must not roll it back. It surfaces in logging instead.
  const { error: unarchiveErr } = await supabase
    .from('event_vendors')
    .update({
      archived_at: null,
      archived_by_lock_of: null,
      updated_at: new Date().toISOString(),
    })
    .eq('event_id', eventId)
    .eq('archived_by_lock_of', vendorId);
  if (unarchiveErr) {
    // eslint-disable-next-line no-console
    console.warn(
      `[revertVendorToConsidering] un-archive failed for event_id=${eventId} vendor_id=${vendorId}:`,
      unarchiveErr.message,
    );
  }

  // ── REVIVE displaced inquiries (fairness · payment-gated) ────────────────
  // Un-locking a HARD-SINGLE pick reverses the exclusivity displacement its
  // lock caused: restore the inquiries this couple's lock pushed to 'displaced'
  // back to the status they held before it (chat_threads.displaced_from_status,
  // stamped by finalizeVendor's exclusivity block), then clear the marker.
  // 'displaced' is the documented REVIVABLE state — this closes the loop.
  // Scoped to THIS event + the reverted pick's hard-single GROUP categories;
  // only that group's inquiries were ever displaced by this lock. Couple-RLS
  // write (the couple owns these threads). Gated behind the same
  // payment-gated-lock flag as the displace it undoes. Best-effort + fail-soft:
  // the un-lock already succeeded, so a revive hiccup never rolls it back.
  //
  // Token accounting (refund ↔ revival): a revived 'accepted' thread is NOT
  // re-charged. The vendor was already refunded on displacement and keeps its
  // (refunded, still-present) unlock row, so answering the revived inquiry costs
  // nothing — a displace→revive flip-flop is the couple's indecision and must
  // never bill the vendor twice nor double-refund them (the refund RPC's
  // refunded_at guard enforces the no-double-refund half).
  const revertedCategory = (current as { category?: string | null }).category;
  const revertGroupId =
    typeof revertedCategory === 'string' && isValidCategory(revertedCategory)
      ? planGroupForCategory(revertedCategory)
      : null;
  const revertOnePerEvent = revertGroupId ? await readOnePerEventGroups(supabase) : null;
  if (revertOnePerEvent && !revertOnePerEvent.ok) {
    // eslint-disable-next-line no-console
    console.warn(`[revertVendorToConsidering] One per event unreadable — revive skipped for event_id=${eventId} vendor_id=${vendorId}`);
  }
  if (
    isPaymentGatedLockEnabled() &&
    revertGroupId &&
    revertOnePerEvent?.ok &&
    isOnePerEventGroup(revertGroupId, revertOnePerEvent.groups)
  ) {
    try {
      const revertGroupCategories = VENDOR_CATEGORIES.filter(
        (c) => planGroupForCategory(c) === revertGroupId,
      );
      // Marketplace vendors the couple has in this event's group (the reverted
      // winner + the ones its lock displaced).
      const { data: groupRows } = await supabase
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', eventId)
        .in('category', revertGroupCategories as unknown as string[])
        .not('marketplace_vendor_id', 'is', null);
      const groupVpids = Array.from(
        new Set(
          (groupRows ?? [])
            .map((r) => (r as { marketplace_vendor_id: string | null }).marketplace_vendor_id)
            .filter((id): id is string => !!id),
        ),
      );
      if (groupVpids.length > 0) {
        // Displaced threads with a recoverable prior status for those vendors.
        const { data: displacedRows } = await supabase
          .from('chat_threads')
          .select('thread_id, displaced_from_status')
          .eq('event_id', eventId)
          .in('vendor_profile_id', groupVpids)
          .eq('inquiry_status', 'displaced')
          .not('displaced_from_status', 'is', null);
        const revivable = (displacedRows ?? []) as {
          thread_id: string;
          displaced_from_status: 'pending' | 'accepted';
        }[];
        // Restore each thread to its prior status + clear the marker. Partition
        // by target status (Supabase .update() can't copy column→column).
        const reviveNowIso = new Date().toISOString();
        for (const targetStatus of ['pending', 'accepted'] as const) {
          const ids = revivable
            .filter((t) => t.displaced_from_status === targetStatus)
            .map((t) => t.thread_id);
          if (ids.length === 0) continue;
          const { error: reviveErr } = await supabase
            .from('chat_threads')
            .update({
              inquiry_status: targetStatus,
              displaced_from_status: null,
              updated_at: reviveNowIso,
            })
            .in('thread_id', ids);
          if (reviveErr) {
            console.warn(
              `[revertVendorToConsidering] revive failed for event=${eventId} group=${revertGroupId}:`,
              reviveErr.message,
            );
          }
        }
      }
    } catch (e) {
      // Fail-soft — the un-lock already succeeded; never roll it back.
      console.warn(
        `[revertVendorToConsidering] revive block failed for event=${eventId}:`,
        e,
      );
    }
  }

  revalidatePath(`/dashboard/${eventId}`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');

  // Reverting out of a CONFIRMED status drops this vendor from
  // finalized_booking_count — refresh their stats off the request path
  // (cron-free; after() runs post-response; wrapper swallows its own errors).
  const revertedVpid = (current as { marketplace_vendor_id?: string | null }).marketplace_vendor_id;
  if (revertedVpid) {
    after(() => triggerVendorActivityRecompute(revertedVpid));
  }

  // The couple undid the lock that forced the date — give the date back.
  // Shared with deleteVendor + cancelBookingAsHost; every condition (stamp
  // ownership, no other confirmed vendor, not already sent outward) lives in
  // the helper so the three exits cannot drift apart.
  await releaseForcedDate(supabase, { eventId, vendorId });

  return { status: 'ok', vendorId };
}

// ============================================================================
// Manual vendor primitive (2026-05-22) — Photo + Name + Contact Person + Phone.
//
// Owner directive: "When we add a vendor for the card, can we show a drop
// down of all manually added vendors, so we can choose them as well, and
// have an option to add a new one if not there? Manual input must have
// Photo, Vendor Name, Contact Person, Contact Number."
//
// Pattern: create a manual vendor ONCE per event with rich contact info,
// then attach the same manual_vendor_id across N planning categories.
// Each category attach creates a fresh event_vendors row (so per-category
// status / total cost / deposit tracking stays independent) but they all
// share the same manual_vendor_id — editing the manual vendor row (e.g.
// updating the contact number) propagates everywhere it's attached.
//
// Schema: supabase/migrations/20260604080000_event_manual_vendors_table.sql
//
// All four actions return Result-shaped responses so the client dropdown
// + modal can render pending / saved / error states without the
// "thrown error → page-level fault" UX that synchronous form actions
// produce.
// ============================================================================

export type ManualVendorResult =
  | { status: 'ok'; manualVendorId: string; userId: string; /** The same sheet a second time: the card was already there. */ again?: 'same' | 'partly' }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

export type AttachManualVendorResult =
  | { status: 'ok'; eventVendorId: string; manualVendorId: string }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

export type DeleteManualVendorResult =
  | { status: 'ok' }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

const PHOTO_PATH_PREFIX = 'manual-vendors';

function readStringField(
  formData: FormData,
  key: string,
  maxLen: number,
): { ok: true; value: string } | { ok: false; message: string } {
  const raw = formData.get(key);
  if (typeof raw !== 'string') {
    return { ok: false, message: `${key} is required` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, message: `${key} is required` };
  }
  if (trimmed.length > maxLen) {
    return { ok: false, message: `${key} must be ${maxLen} chars or fewer` };
  }
  return { ok: true, value: trimmed };
}

/** A contact field that may be left empty: '' → null; too long → refused. */
function readOptionalContact(
  formData: FormData,
  key: string,
  maxLen: number,
): { ok: true; value: string | null } | { ok: false; message: string } {
  const raw = formData.get(key);
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > maxLen) return { ok: false, message: `${key} must be ${maxLen} chars or fewer` };
  return { ok: true, value: trimmed };
}

/**
 * Creates a manual vendor row for an event with the 4 owner-directive
 * fields (business_name, contact_person, contact_number, optional photo).
 *
 * Photo upload is OPTIONAL — host can skip it at create-time and add
 * later by editing the contact. When present, the photo runs through
 * uploadPublicAsset which (a) validates MIME + size, (b) falls back to
 * Supabase Storage if R2 env vars are unset (dev / preview env), (c)
 * returns an R2 object key we persist to photo_r2_key.
 *
 * Returns the manual_vendor_id so the caller (typically the dropdown's
 * "+ Add new" modal) can pipe it into attachManualVendorToCategory
 * without a roundtrip.
 */
async function createManualVendor(
  formData: FormData,
): Promise<ManualVendorResult> {
  const eventIdRaw = formData.get('event_id');
  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }

  const businessName = readStringField(formData, 'business_name', 128);
  if (!businessName.ok) return { status: 'error', message: businessName.message };
  // ── WHO THEY TALK TO, OR THEIR MOBILE — ONE IS ENOUGH IN THE WALK ──────────
  // The four-step "Add your own" walk (owner-approved 2026-10-10, step 3) asks
  // for either, and says so (`addOwnContactError`). The table has allowed either
  // to be empty since 20271259075750 ("NULL = not given yet"); this form had
  // not. The walk opts in with `contact_either`; the eight-field sheet sends no
  // such field and still requires both, exactly as before. A missing one is
  // stored as NULL — never a typed placeholder.
  const contactEither = formData.get('contact_either') === '1';
  const contactPersonRaw = readOptionalContact(formData, 'contact_person', 128);
  const contactNumberRaw = readOptionalContact(formData, 'contact_number', 32);
  if (contactEither) {
    if (!contactPersonRaw.ok) return { status: 'error', message: contactPersonRaw.message };
    if (!contactNumberRaw.ok) return { status: 'error', message: contactNumberRaw.message };
    const refusal = addOwnContactError(contactPersonRaw.value ?? '', contactNumberRaw.value ?? '');
    if (refusal) return { status: 'error', message: refusal };
  }
  const contactPerson = contactEither
    ? { ok: true as const, value: contactPersonRaw.ok ? contactPersonRaw.value : null }
    : readStringField(formData, 'contact_person', 128);
  if (!contactPerson.ok) return { status: 'error', message: contactPerson.message };
  const contactNumber = contactEither
    ? { ok: true as const, value: contactNumberRaw.ok ? contactNumberRaw.value : null }
    : readStringField(formData, 'contact_number', 32);
  if (!contactNumber.ok) return { status: 'error', message: contactNumber.message };

  // 🔑 THE ADDRESS GATE RUNS SERVER-SIDE TOO, not only in the modal (owner
  // 2026-09-20). `category` rides in as a hidden field because the requirement
  // is a property of the CATEGORY being attached, and this table cannot see it.
  // The modal marks the input `required`, but a required attribute is a
  // courtesy, not a gate — the one rule both sides ask lives in
  // lib/manual-venue-address.ts.
  const address = checkManualVenueAddress(formData.get('category'), formData.get('address'));
  if (!address.ok) return { status: 'error', message: address.message };

  // The map pin, when the couple placed one. BOTH or NEITHER — the table's
  // own CHECK refuses half a coordinate, and half a coordinate is not a
  // location. A non-finite value is dropped rather than stored: a NaN
  // latitude would pass a null check and fail the range CHECK at insert.
  const pinLat = Number(formData.get('address_latitude'));
  const pinLng = Number(formData.get('address_longitude'));
  const hasPin =
    Number.isFinite(pinLat) &&
    Number.isFinite(pinLng) &&
    Math.abs(pinLat) <= 90 &&
    Math.abs(pinLng) <= 180 &&
    formData.get('address_latitude') !== null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // Optional photo upload. The FormData carries either a File object
  // (when the host picked one) or an empty File / no entry (when they
  // skipped). Skip the upload pipeline entirely when no file present so
  // the create flow stays fast.
  let photoR2Key: string | null = null;
  const photoEntry = formData.get('photo');
  if (photoEntry instanceof File && photoEntry.size > 0) {
    const uploadResult = await uploadPublicAsset({
      pathPrefix: `${PHOTO_PATH_PREFIX}/${eventIdRaw}`,
      file: photoEntry,
    });
    if (!uploadResult.ok) {
      return { status: 'error', message: uploadResult.error };
    }
    photoR2Key = uploadResult.key;
  }

  const main = { business_name: businessName.value };
  const rest = { contact_person: contactPerson.value, contact_number: contactNumber.value, address: address.value };
  const cardId = sentRowId({ kind: 'own_supplier', userId: user.id, place: eventIdRaw, form: formData });
  const { data: inserted, error } = await supabase
    .from('event_manual_vendors')
    .insert({
      ...(cardId ? { manual_vendor_id: cardId } : {}),
      event_id: eventIdRaw,
      ...main,
      ...rest,
      address_latitude: hasPin ? pinLat : null,
      address_longitude: hasPin ? pinLng : null,
      photo_r2_key: photoR2Key,
      created_by_user_id: user.id,
    })
    .select('manual_vendor_id')
    .single();

  // 🧾 The same sheet a second time (`lib/sent-once.ts`): the card is there, so `addManualSupplier` finishes the rest.
  if (cardId && isTheSameRow(error, 'event_manual_vendors')) {
    const { data: first } = await supabase
      .from('event_manual_vendors')
      .select('event_id, business_name, contact_person, contact_number, address')
      .eq('manual_vendor_id', cardId)
      .maybeSingle();
    const repeat = repeatOf(first, (r) => r.event_id === eventIdRaw, main, rest, () => ({ amountPhp: 0 }));
    if (repeat.state === 'other') return { status: 'error', message: savedAlreadyAs(first!.business_name) };
    if (repeat.state === 'unread') return { status: 'error', message: repeatWords(repeat)! };
    return { status: 'ok', manualVendorId: cardId, userId: user.id, again: repeat.state };
  }
  if (error || !inserted) {
    return { status: 'error', message: error?.message ?? 'Insert failed' };
  }

  // The walk draws its own answer (`answer_in_place`) — no whole-page render rides back.
  if (!answersInPlace(formData)) {
    revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
    revalidatePath(`/dashboard/${eventIdRaw}/vendors`, 'layout');
  }
  return { status: 'ok', manualVendorId: inserted.manual_vendor_id, userId: user.id };
}

/**
 * Hard-deletes a manual vendor row. Per the FK ON DELETE SET NULL on
 * event_vendors.manual_vendor_id, every linked event_vendors row
 * survives with its manual_vendor_id zeroed out — the host's saved
 * categories don't disappear, they just lose the contact-info link.
 *
 * This intentionally doesn't cascade-delete the event_vendors rows.
 * Some hosts use the manual-vendor dropdown to attach the same person
 * to multiple categories, then realize they want different contacts
 * per category — deleting the manual vendor should leave the per-
 * category status / cost tracking intact for re-attachment.
 */
async function deleteManualVendor(
  formData: FormData,
): Promise<DeleteManualVendorResult> {
  const manualVendorIdRaw = formData.get('manual_vendor_id');
  if (typeof manualVendorIdRaw !== 'string' || manualVendorIdRaw.length === 0) {
    return { status: 'error', message: 'Missing manual supplier id' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // Read the event_id for revalidation before we delete the row.
  const { data: row } = await supabase
    .from('event_manual_vendors')
    .select('event_id')
    .eq('manual_vendor_id', manualVendorIdRaw)
    .maybeSingle();
  const eventIdForRevalidate = row?.event_id as string | undefined;

  if (eventIdForRevalidate) await tellIfThePlacesChange(eventIdForRevalidate);
  const { error } = await supabase
    .from('event_manual_vendors')
    .delete()
    .eq('manual_vendor_id', manualVendorIdRaw);
  if (error) {
    return { status: 'error', message: error.message };
  }

  if (eventIdForRevalidate) {
    revalidatePath(`/dashboard/${eventIdForRevalidate}`, 'layout');
    revalidatePath(`/dashboard/${eventIdForRevalidate}/vendors`, 'layout');
  }
  return { status: 'ok' };
}

/**
 * THE ROW AN ADD CAME FROM (owner 2026-10-20: *"We want them to be designated
 * to their category"*). An add opened from a Suppliers-page row posts that row
 * as `category_key`; this keeps it only when it is a row the page draws AND it
 * refines the posted enum `category` (`categoryKeyForAdd`). Food Truck stores
 * `misc`; without the key its card would be drawn under Everything else.
 * Anything else — no row, the top-level Everything else row, an unknown or
 * contradicting key — answers null, and the add writes what it always wrote.
 */
async function categoryKeyFromAdd(formData: FormData, category: string): Promise<string | null> {
  const raw = formData.get('category_key');
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  const known = (await getTaxonomy()).tileLabel as Record<string, string>;
  return categoryKeyForAdd(category, raw, (t) => typeof known[t] === 'string');
}

/**
 * Attaches a manual vendor to a planning category by creating a fresh
 * event_vendors row linked via manual_vendor_id. The new row gets the
 * vendor's business_name as vendor_name (for backwards-compat with
 * surfaces that read vendor_name directly), the category passed in,
 * and status='considering' (initial state — host promotes via the
 * Compare drawer's Lock action).
 *
 * Reuse semantics — calling this N times against the same manual
 * vendor with N different categories creates N event_vendors rows that
 * all read the same contact info. The host sees "Tito Marcel" in both
 * the Coordinator card and the Host/MC card, status tracked
 * independently per card.
 *
 * Does NOT dedupe — if the host accidentally attaches the same manual
 * vendor to the same category twice, we'll create two event_vendors
 * rows. The dropdown UX should prevent that (greyed-out option once
 * already-attached for THIS category), but the server stays permissive
 * so concurrent inserts from multi-host events don't fail.
 */
async function attachManualVendorToCategory(
  formData: FormData,
): Promise<AttachManualVendorResult> {
  const eventIdRaw = formData.get('event_id');
  const manualVendorIdRaw = formData.get('manual_vendor_id');
  const categoryRaw = formData.get('category');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }
  if (typeof manualVendorIdRaw !== 'string' || manualVendorIdRaw.length === 0) {
    return { status: 'error', message: 'Missing manual supplier id' };
  }
  if (!isValidCategory(categoryRaw)) {
    return { status: 'error', message: 'Unknown category' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // Read the manual vendor's business_name so the event_vendors row
  // carries a vendor_name (some surfaces still read vendor_name
  // directly; updating it here lets edits to the manual vendor
  // propagate without rewriting every event_vendors row).
  const { data: manualVendor, error: readErr } = await supabase
    .from('event_manual_vendors')
    .select('business_name, event_id')
    .eq('manual_vendor_id', manualVendorIdRaw)
    .maybeSingle();
  if (readErr) {
    return { status: 'error', message: readErr.message };
  }
  if (!manualVendor) {
    return { status: 'error', message: 'Manual supplier not found' };
  }
  // Defensive: the manual vendor must belong to the same event the
  // host is attaching from. RLS would also catch a cross-event attach
  // but the explicit check produces a clearer error path.
  if (manualVendor.event_id !== eventIdRaw) {
    return { status: 'error', message: 'Manual supplier belongs to a different event' };
  }

  // The row it was added from, when the enum cannot name it (Food Truck).
  const rowId = sentRowId({ kind: 'own_supplier_row', userId: user.id, place: eventIdRaw, form: formData });
  const categoryKey = await categoryKeyFromAdd(formData, categoryRaw);
  const { data: inserted, error: insertErr } = await supabase
    .from('event_vendors')
    .insert({
      event_id: eventIdRaw,
      category: categoryRaw,
      ...(categoryKey ? { category_key: categoryKey } : {}),
      ...(rowId ? { vendor_id: rowId } : {}),
      vendor_name: manualVendor.business_name,
      manual_vendor_id: manualVendorIdRaw,
      status: 'considering',
      // Stamp source='host_manual' so the AutoCascadedChip doesn't
      // fire on rows the host added themselves (manual vendor attach).
      source: 'host_manual',
    })
    .select('vendor_id')
    .single();
  // 🧾 The same sheet a second time: the supplier is under its category already.
  if (rowId && isTheSameRow(insertErr, 'event_vendors')) {
    const { data: first } = await supabase.from('event_vendors').select('event_id, manual_vendor_id').eq('vendor_id', rowId).maybeSingle();
    return first?.event_id === eventIdRaw && first.manual_vendor_id === manualVendorIdRaw
      ? { status: 'ok', eventVendorId: rowId, manualVendorId: manualVendorIdRaw }
      : { status: 'error', message: repeatWords({ state: 'unread' })! };
  }
  if (insertErr || !inserted) {
    return { status: 'error', message: insertErr?.message ?? 'Insert failed' };
  }

  // The walk draws its own answer (`answer_in_place`) — no whole-page render rides back.
  if (!answersInPlace(formData)) {
    revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
    revalidatePath(`/dashboard/${eventIdRaw}/vendors`, 'layout');
  }
  return {
    status: 'ok',
    eventVendorId: inserted.vendor_id,
    manualVendorId: manualVendorIdRaw,
  };
}

// ============================================================================
// createManualVendorInvite (2026-06-11) — the "Add a contact" modal's
// post-save step lets the host generate the claim link RIGHT after adding
// their own vendor (owner: Shortlist must make adding-your-vendor easy —
// entry + price + invite in one place). Reuses the same idempotent
// ensureAutoShareInvite primitive finalizeVendor uses; this just makes it
// host-initiated at add time instead of lock time. Returns the URL so the
// client renders copy/share affordances without another round trip.
// ============================================================================

export type ManualVendorInviteResult =
  | {
      ok: true;
      url: string;
      qrSvg: string;
      /**
       * 📨 Asked for with `withShare` (the self-added supplier's Share, DECISION_LOG 2026-10-30): the approved message
       * and their digital card, built from this link (`supplierSharePayload`). Null = their details could not be read.
       */
      share?: SupplierSharePayload | null;
      /**
       * 📶 Where this link stands — "Link made today · not opened yet" / "They opened your link · not joined yet"
       * (`supplierInviteStatus`, the one sentence the My list row says too). Absent when it could not be read.
       */
      status?: SupplierInviteStatus | null;
    }
  | {
      ok: false;
      error: string;
      /**
       * 🤝 THEY ALREADY JOINED (supplier growth walk, 13 Dec 2026): a claimed link waits for the couple's Approve, so
       * no second link is made — and that is not a failure. The record card draws the way to Access requests instead
       * of a red "Their link is not ready yet".
       */
      joined?: true;
      /** Their ask waits for this person's answer: only then is there something to review. */
      waits?: true;
    };

export async function createManualVendorInvite(input: {
  eventId: string;
  vendorId: string;
  /** Also hand back the Share's message and card — ONE request for the Share, no new action or route. */
  withShare?: boolean;
}): Promise<ManualVendorInviteResult> {
  const helperRefusal = await limitedHelperRefusal(input.eventId, 'vendors');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  if (
    !input ||
    typeof input.eventId !== 'string' ||
    input.eventId.length === 0 ||
    typeof input.vendorId !== 'string' ||
    input.vendorId.length === 0
  ) {
    return { ok: false, error: 'Invalid input' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };

  // RLS scopes the read to the host's own events. Only off-platform suppliers
  // get a claim link — one with a Setnayan account already has somewhere to
  // log in.
  const { data: row } = await supabase
    .from('event_vendors')
    .select('vendor_id, vendor_name, category, marketplace_vendor_id')
    .eq('event_id', input.eventId)
    .eq('vendor_id', input.vendorId)
    .maybeSingle();
  if (!row) return { ok: false, error: 'Supplier not found.' };
  // 🔑 ONE PREDICATE, in lib/vendor-invites.ts, not a fourth copy. This gate
  // used to ALSO demand `manual_vendor_id IS NOT NULL` and refused 12 of 12
  // eligible off-platform suppliers in production — with a sentence saying they
  // were already on Setnayan, which was false for every one of them.
  if (!canInviteSupplier(row)) {
    return { ok: false, error: SUPPLIER_ALREADY_HAS_ACCOUNT_MESSAGE };
  }

  const invite = await ensureAutoShareInvite(supabase, {
    eventVendorId: input.vendorId,
    invitedByUserId: user.id,
    businessName:
      typeof row.vendor_name === 'string' && row.vendor_name.trim().length > 0
        ? row.vendor_name.trim()
        : 'Supplier',
    serviceCategory: typeof row.category === 'string' ? row.category : null,
  });
  if (!invite) {
    // No live link was made — either the write failed, or the supplier already joined from the last one (a claimed
    // link waits for the couple's Approve and is never replaced). Ask which, so a joined supplier is not called an error.
    const latest = await fetchActiveAutoShareInvite(supabase, input.vendorId).catch(() => null);
    if (latest?.status === 'claimed') {
      // …and how the answer stands, from the asks: after a no, or for a helper, there is nothing to review.
      const standing = (await readClaimStandings(supabase, input.eventId))?.get(input.vendorId);
      const name = typeof row.vendor_name === 'string' && row.vendor_name.trim() ? row.vendor_name.trim() : 'Your supplier';
      if (standing === 'waiting') return { ok: false, joined: true, waits: true, error: `${name} joined from your link. Approve them to let them into your event.` };
      return { ok: false, joined: true, error: `${name} joined from your link${standing === 'not_let_in' ? ' and you didn’t let them in' : ''}.` };
    }
    return { ok: false, error: 'Could not create the invite link. Try again.' };
  }
  const status = supplierInviteStatus(
    { status: invite.status, sentAt: invite.sent_at, expiresAt: invite.expires_at, openedAt: invite.first_opened_at ?? null },
    Date.now(),
  );
  // The couple shows this QR to the off-platform vendor — scanning it opens
  // the claim/login page on the vendor's phone (owner 2026-07-01: "Add
  // manually will create a QR code for the vendor to log in from"). Rendered
  // server-side (the `qrcode` lib is server-only); the client just paints it.
  const url = buildClaimUrl(invite.claim_token);
  if (input.withShare) {
    // The Share needs the message and the card, not the QR picture.
    return { ok: true, url, qrSvg: '', status, share: await supplierSharePayload(supabase, input.eventId, input.vendorId, url) };
  }
  return { ok: true, url, qrSvg: await renderUrlQrSvg(url), status };
}

// ============================================================================
// searchMarketplaceVendorsByName (2026-05-23) — autocomplete for the
// "Add a contact" modal's Vendor Name input.
//
// Owner directive 2026-05-22 (screenshot of Hair & Makeup Add modal):
//   "When a customer types a vendor name in the manual add form, ALSO
//    search the existing Setnayan marketplace so the host can pick from
//    existing vendor_profiles instead of duplicating a manual entry.
//    Search hits ALL vendors regardless of category. If the matched
//    vendor doesn't have service for the current category, surface a
//    polite notice so the host knows — they can still pick the vendor."
//
// Shape: debounced ilike against vendor_profiles.business_name + a
// follow-up vendor_services read so the caller can render the
// cross-category notice ("Maria's Hair Studio doesn't list Photography
// as a service — they offer Hair & Makeup").
//
// Auth: host must be signed in. We use the admin client for the
// vendor_profiles + vendor_services reads because vendor_services RLS
// restricts to the vendor's own user_id (same admin-client pattern as
// the other marketplace-add actions in this file). The signed-in check
// still gates the action — anonymous browsers can't search.
//
// Graceful-degrade: if vendor_profiles / vendor_services / event_vendors
// tables aren't on prod (42P01) or columns are missing (42703), the
// search returns []. The manual-add form stays fully functional in that
// state — the autocomplete just never surfaces matches.
//
// No event_vendors writes here — that's attachMarketplaceVendorToCategory
// below. This action is a read-only lookup that powers the dropdown.
// ============================================================================

export type MarketplaceVendorSuggestion = {
  vendor_profile_id: string;
  business_name: string;
  /** Pre-resolved logo URL. NULL = fall back to initials in the UI. The
   *  display URL is resolved via displayLogoUrl so r2:// refs become
   *  presigned GET URLs with 24h TTL — no client-side fetch needed.
   *
   *  🔑 NAMED `logo_display_url`, NOT `logo_url`, ON PURPOSE (2026-08-08).
   *  It held a RESOLVED url under the raw column's name, so every reader —
   *  human and automated — had to already know that to read it correctly.
   *  Two separate debt scans booked this file as "renders a raw r2:// ref"
   *  and it was a false positive both times; `stored-asset-render.test.ts`
   *  even warns in its own docblock that "a field named logo_url may already
   *  hold a resolved URL, and this scan cannot tell." When a value's NAME is
   *  what misleads, rename the value — a comment does not travel with it into
   *  a call site, a log line, or the next person's grep. */
  logo_display_url: string | null;
  city: string | null;
  /** All canonical VendorCategory values this vendor has an active
   *  service for. May be empty if the vendor hasn't added any services
   *  yet (rare — most published vendors have ≥1). */
  categories: VendorCategory[];
  /** TRUE iff `categories` includes the current card's category. Drives
   *  the amber "Pick them anyway?" chip in the UI. */
  serves_current_category: boolean;
  /** 🕵️ FOUND-YOU (2026-11-05): when THIS couple first opened this shop on
   *  Setnayan for this event (`event_vendor_found.first_found_at`), else null.
   *  Drives the add walk's "You found them on Setnayan" nudge. Optional so the
   *  lab's fixtures and the older sheet need not carry it. */
  found_on?: string | null;
};

export type SearchMarketplaceVendorsResult =
  | { status: 'ok'; matches: ReadonlyArray<MarketplaceVendorSuggestion> }
  | { status: 'not_signed_in' }
  | { status: 'invalid_input' };

/**
 * Server action invoked from the Add-a-contact modal's debounced
 * autocomplete. Returns up to 8 marketplace vendors whose business_name
 * matches `query` (ilike, case-insensitive, partial). Vendors already
 * linked to `eventId` are filtered out so the host never sees a duplicate
 * suggestion.
 */
export async function searchMarketplaceVendorsByName(
  query: string,
  eventId: string,
  currentCategory: string,
): Promise<SearchMarketplaceVendorsResult> {
  const trimmed = query.trim();
  // Mirror the client-side >=2 guard. Server stays the source of truth so
  // a curl client can't trigger a full-table scan with an empty query.
  if (trimmed.length < 2) {
    return { status: 'ok', matches: [] };
  }
  if (typeof eventId !== 'string' || eventId.length === 0) {
    return { status: 'invalid_input' };
  }
  if (!isValidCategory(currentCategory)) {
    return { status: 'invalid_input' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // adminClient bypasses RLS on vendor_services (restricted to vendor's
  // own user_id) the same way the other marketplace-add actions do. The
  // signed-in check above + the per-event filter below remain the
  // authorization gates.
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const adminClient = createAdminClient();

  // Step 1 — find vendor_profiles matching the name. PostgREST escape
  // for ilike: % and _ are pattern chars; the marketplace page already
  // does this raw (`%${filters.q}%`) without sanitization. We follow
  // suit — the worst case is a host typing % matches more rows; no
  // injection risk because Supabase parameterizes the value.
  let profilesQuery = adminClient
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, logo_url, location_city')
    .ilike('business_name', `%${trimmed}%`)
    // 🚨 WAS `.eq('is_published', true).in('public_visibility', ['verified',
    // 'coming_soon'])` — two defects in one chain. `is_published` is set by
    // nothing in the approval flow, so this search returned NOTHING for every
    // couple who typed a real shop's name; and 'coming_soon' was retired on
    // 2026-07-27 (migration 20271013500000) because under the old rules it
    // exposed unapproved shops. Now one definition: since 2026-11-07 the ONE
    // findable rule (lib/findable-shop.ts) — verified, plus shops not yet
    // decided until their first inquiry. Demo shops keep their existing rule
    // here (not excluded), unchanged.
    .match(FINDABLE_SHOP_GATE)
    .order('business_name', { ascending: true })
    .limit(16); // Over-fetch — filter event-vendors below, then slice to 8.

  const profilesResult = await profilesQuery;
  if (profilesResult.error) {
    // Graceful-degrade: 42P01 (relation does not exist) or 42703
    // (column does not exist) mean the marketplace schema isn't on this
    // deploy. Return empty matches so the manual-add form behaves as
    // today.
    const code = (profilesResult.error as { code?: string }).code;
    if (code === '42P01' || code === '42703') {
      return { status: 'ok', matches: [] };
    }
    // Other errors — also degrade silently. The autocomplete is best-
    // effort; surfacing a server error to the host here would noise up
    // a simple Add-contact flow.
    return { status: 'ok', matches: [] };
  }
  const profiles = profilesResult.data ?? [];
  if (profiles.length === 0) {
    return { status: 'ok', matches: [] };
  }
  const profileIds = profiles.map((p) => p.vendor_profile_id);

  // Step 2 — filter out vendors already attached to this event so the
  // host never sees a duplicate suggestion. Uses the user-scoped client
  // (not adminClient) so the per-event RLS policy gates this read — a
  // host can only filter against their own events.
  const { data: alreadyLinked, error: alreadyErr } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('event_id', eventId)
    .in('marketplace_vendor_id', profileIds);
  if (alreadyErr) console.error('[supabase-error] app/dashboard/[eventId]/vendors/actions.ts · from:event_vendors.select', alreadyErr);
  // We don't graceful-degrade alreadyErr — if event_vendors can't be
  // read the autocomplete is unusable. Treat as no-matches.
  if (alreadyErr) {
    return { status: 'ok', matches: [] };
  }
  const linkedIds = new Set(
    (alreadyLinked ?? [])
      .map((r) => r.marketplace_vendor_id)
      .filter((id): id is string => typeof id === 'string'),
  );
  const candidates = profiles.filter((p) => !linkedIds.has(p.vendor_profile_id));
  if (candidates.length === 0) {
    return { status: 'ok', matches: [] };
  }

  // Step 3 — fetch the active service categories for the surviving
  // candidates. Powers (a) the `categories` array, (b) the
  // `serves_current_category` boolean that drives the cross-category
  // notice. Bulk read keyed on vendor_profile_id.
  const candidateIds = candidates.map((p) => p.vendor_profile_id);
  const { data: services, error: servicesErr } = await adminClient
    .from('vendor_services')
    .select('vendor_profile_id, category, is_active')
    .in('vendor_profile_id', candidateIds)
    .eq('is_active', true);
  // Services missing → render rows with empty categories (no cross-cat
  // notice; the row simply offers the vendor as a stretch).
  const servicesByVendor = new Map<string, Set<VendorCategory>>();
  if (!servicesErr && services) {
    for (const svc of services) {
      const cat = svc.category;
      if (typeof cat !== 'string') continue;
      if (!(VENDOR_CATEGORIES as readonly string[]).includes(cat)) continue;
      const id = svc.vendor_profile_id;
      if (typeof id !== 'string') continue;
      if (!servicesByVendor.has(id)) servicesByVendor.set(id, new Set());
      servicesByVendor.get(id)!.add(cat as VendorCategory);
    }
  }

  // Step 3b — 🕵️ FOUND-YOU (DECISION_LOG 2026-07-27; built 2026-11-05): which
  // of these shops THIS couple already opened on Setnayan for this event. ONE
  // read, under the COUPLE'S session — `event_vendor_found` is couple-only by
  // RLS, so the read is also the ownership check. Only on a name search (≥ 2
  // letters, debounced), never on a scroll. A failed read just shows no nudge:
  // the nudge is a courtesy, the claim check is what counts.
  const foundOn = new Map<string, string>();
  {
    const { data: foundRows, error: foundErr } = await supabase
      .from('event_vendor_found')
      .select('vendor_profile_id, first_found_at')
      .eq('event_id', eventId)
      .in('vendor_profile_id', candidateIds);
    if (foundErr) console.error('[supabase-error] app/dashboard/[eventId]/vendors/actions.ts · from:event_vendor_found.select', foundErr);
    for (const r of (foundRows ?? []) as { vendor_profile_id: string; first_found_at: string }[]) {
      foundOn.set(r.vendor_profile_id, r.first_found_at);
    }
  }

  // Step 4 — presign logos so the dropdown rows render with the vendor's
  // actual brand mark instead of initials. r2:// refs need a signed GET
  // URL with 24h TTL; legacy http(s) URLs pass through unchanged.
  const { displayLogoUrl } = await import('@/lib/uploads');
  const presigned = await Promise.all(
    candidates.map(async (p) => {
      const logoUrl = await displayLogoUrl({ logo_url: p.logo_url ?? null });
      const cats = Array.from(
        servicesByVendor.get(p.vendor_profile_id) ?? [],
      );
      return {
        vendor_profile_id: p.vendor_profile_id,
        business_name: p.business_name,
        logo_display_url: logoUrl,
        city: p.location_city ?? null,
        categories: cats,
        serves_current_category: cats.includes(
          currentCategory as VendorCategory,
        ),
        found_on: foundOn.get(p.vendor_profile_id) ?? null,
      } satisfies MarketplaceVendorSuggestion;
    }),
  );

  // Sort: vendors who serve the current category first, then by name.
  // Surfaces the most directly-relevant matches at the top of the
  // dropdown so the host's eye lands on them first.
  presigned.sort((a, b) => {
    // A shop the couple already found here first — it is most likely who they mean.
    if (a.found_on && !b.found_on) return -1;
    if (!a.found_on && b.found_on) return 1;
    if (a.serves_current_category && !b.serves_current_category) return -1;
    if (!a.serves_current_category && b.serves_current_category) return 1;
    return a.business_name.localeCompare(b.business_name);
  });

  return { status: 'ok', matches: presigned.slice(0, 8) };
}

// ============================================================================
// attachMarketplaceVendorToCategory (2026-05-23) — sibling of
// attachManualVendorToCategory; called when the host picks a marketplace
// vendor from the autocomplete dropdown.
//
// Reuses the cross-category recommended-add shape — insert an
// event_vendors row with marketplace_vendor_id +
// service_id (when an active service exists for the category) + status =
// 'considering' + source = 'host_marketplace_search'. Idempotent: if
// (event_id, marketplace_vendor_id, category) already exists, returns
// 'already_attached' so the UI can surface a friendly toast instead of
// a duplicate row.
//
// Unlike the cross-category recommended-add flow, this action doesn't
// require a "source pick" on the event — the host is starting from a name-search
// in a brand-new card, not from a cross-category recommendation. The
// service_id is best-effort: if the vendor has an active service for
// the current category we attach it; if not, the row inserts WITHOUT a
// service_id (matches the "no service for current category" case the
// owner specifically called out: "pick them anyway").
// ============================================================================

export type AttachMarketplaceVendorResult =
  | {
      status: 'ok';
      eventVendorId: string;
      marketplaceVendorId: string;
      /** TRUE if we found + attached an active vendor_services row for
       *  the current category. FALSE means the host picked a vendor who
       *  doesn't list this category — the row is still inserted but
       *  `service_id` stays NULL. */
      service_linked: boolean;
    }
  | { status: 'not_signed_in' }
  | { status: 'invalid_category' }
  | { status: 'invalid_input' }
  | { status: 'already_attached'; eventVendorId: string }
  | { status: 'marketplace_vendor_not_found' }
  | { status: 'error'; message: string };

export async function attachMarketplaceVendorToCategory(
  formData: FormData,
): Promise<AttachMarketplaceVendorResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventIdRaw = formData.get('event_id');
  const marketplaceVendorIdRaw = formData.get('marketplace_vendor_id');
  const categoryRaw = formData.get('category');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { status: 'invalid_input' };
  }
  if (
    typeof marketplaceVendorIdRaw !== 'string' ||
    marketplaceVendorIdRaw.length === 0
  ) {
    return { status: 'invalid_input' };
  }
  if (!isValidCategory(categoryRaw)) {
    return { status: 'invalid_category' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // Idempotent guard. The autocomplete already filters out
  // already-linked vendors, but a stale dropdown render (host opens two
  // tabs of the same event) could submit a duplicate. Surface
  // 'already_attached' so the modal can show a friendly toast instead
  // of inserting a second row.
  const { data: existing, error: existingErr } = await supabase
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventIdRaw)
    .eq('marketplace_vendor_id', marketplaceVendorIdRaw)
    .eq('category', categoryRaw)
    .is('archived_at', null)
    .limit(1)
    .maybeSingle();
  if (existingErr) {
    // archived_at column may not exist on every deploy — graceful-degrade
    // by checking without it. If THAT also fails, fall through to the
    // insert and let the DB enforce its own constraints.
    const code = (existingErr as { code?: string }).code;
    if (code !== '42703') {
      return { status: 'error', message: existingErr.message };
    }
  }
  if (existing) {
    return { status: 'already_attached', eventVendorId: existing.vendor_id };
  }

  // Look up the marketplace vendor's canonical name + the active
  // vendor_services row for this category. adminClient bypasses
  // vendor_services RLS (same admin-client pattern as the other
  // marketplace-add actions).
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const adminClient = createAdminClient();
  const { data: profile, error: profileErr } = await adminClient
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name')
    .eq('vendor_profile_id', marketplaceVendorIdRaw)
    .maybeSingle();
  if (profileErr) {
    return { status: 'error', message: profileErr.message };
  }
  if (!profile) {
    return { status: 'marketplace_vendor_not_found' };
  }
  // 🧪 A real event never adds a demo shop; a demo event adds only demo shops (owner 2026-11-06, lib/demo-scope.ts).
  const demoRefusal = await demoBookingRefusal(adminClient, {
    eventId: eventIdRaw,
    vendorProfileId: marketplaceVendorIdRaw,
  });
  if (demoRefusal) return { status: 'error', message: demoRefusal };
  // 🤝 After the last day: "They worked our event" first (`workedOurEventFirst`).
  const after = await workedOurEventFirst(adminClient, eventIdRaw, marketplaceVendorIdRaw);
  if (after) return { status: 'error', message: after };

  const { data: serviceRow } = await adminClient
    .from('vendor_services')
    .select('vendor_service_id')
    .eq('vendor_profile_id', marketplaceVendorIdRaw)
    .eq('category', categoryRaw)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  const serviceId = serviceRow?.vendor_service_id ?? null;

  // Insert. Stamp source so downstream chips (AutoCascadedChip etc.) can
  // distinguish "host picked from marketplace name-search" from the
  // existing 'host_manual' (typed in the form) and the recommendation
  // / cascade paths.
  const insertPayload: Record<string, unknown> = {
    event_id: eventIdRaw,
    category: categoryRaw,
    vendor_name: profile.business_name,
    status: 'considering',
    marketplace_vendor_id: marketplaceVendorIdRaw,
    source: 'host_marketplace_search',
  };
  // Asked from a row the enum cannot name (Food Truck) — the card is drawn there.
  const categoryKey = await categoryKeyFromAdd(formData, categoryRaw);
  if (categoryKey) insertPayload.category_key = categoryKey;
  if (serviceId) {
    insertPayload.service_id = serviceId;
  }
  const { data: inserted, error: insertErr } = await supabase
    .from('event_vendors')
    .insert(insertPayload)
    .select('vendor_id')
    .single();
  if (insertErr || !inserted) {
    await insertFaultLog({
      event_type: 'SUPABASE_SAVE_ERROR',
      element_name: 'Add marketplace supplier to category',
      file_path: 'app/dashboard/[eventId]/vendors/actions.ts',
      error_message: insertErr?.message ?? 'Insert failed',
      payload_snapshot: {
        eventId: eventIdRaw,
        marketplaceVendorId: marketplaceVendorIdRaw,
        category: categoryRaw,
        serviceLinked: serviceId !== null,
      },
    });
    return {
      status: 'error',
      message: demoRefusalFromDbError(insertErr) ?? insertErr?.message ?? 'Insert failed',
    };
  }

  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
  revalidatePath(`/dashboard/${eventIdRaw}/vendors`, 'layout');
  return {
    status: 'ok',
    eventVendorId: inserted.vendor_id,
    marketplaceVendorId: marketplaceVendorIdRaw,
    service_linked: serviceId !== null,
  };
}

// ============================================================================
// cancelBookingAsHost (2026-05-24, PR B) — Host-side cancel pre-downpayment.
//
// CLAUDE.md decision-log row "Canonical wizard sequence reconciled 38 → 45 +
// Lock/delete/overlap architecture" (2026-05-24). Rule 1 of 5 from the
// lock/delete/overlap pillar — pilot-critical batch with PR A
// (`max_soft_holds_per_date` schema + finalizeVendor extension) and PR C
// (PLAN_GROUPS.bridal_car alignment) landing same session.
//
// Why this exists:
//   Pilot couples WILL change their minds on picks (5-20 personal/family
//   cohort exercising real BDO/GCash payment cycle 2026-06-01 onwards).
//   Without an in-app cancel path, admin would manually delete event_vendors
//   rows from Supabase Studio — bad UX, slow turnaround, no audit. The
//   existing `deleteVendor` server action is a blunt hard-delete that:
//     (a) doesn't notify the vendor (they'd discover via stale calendar +
//         lose a soft-hold slot silently), and
//     (b) shouldn't fire on `deposit_paid` / `delivered` / `complete` rows
//         where real money has moved — those need the dispute flow.
//
// Status → action matrix (the canonical lock):
//   considering / shortlisted     → existing deleteVendor (no notification)
//   contracted (no payment)       → cancelBookingAsHost (this action)
//   contracted (payment confirmed) → downpaid_use_dispute_flow → 0023 § 3.6
//   deposit_paid / delivered / complete → downpaid_use_dispute_flow
//
// V1 payment-signal source: per the canonical lock, the gate is
// "ANY row in service_order_payments exists with confirmed_at IS NOT NULL
//  for this event_vendor". In V1, the actual `public.payments` table
// (migration 20260513150000) is keyed on `order_id` (not event_vendor_id)
// and the order→vendor link is via `orders.service_key` — there's no
// direct event_vendor_id FK on payments yet (deferred to V1.x payment
// reconciliation refactor per CLAUDE.md 2026-05-16 row 8). The canonical
// V1 signal is instead:
//   (a) event_vendors.status IN ('deposit_paid','delivered','complete'), OR
//   (b) event_vendors.deposit_paid_php > 0
// Both flip at the same time per the existing workspace status stepper
// (workspace page.tsx:122 inferStageFromVendorStatus). We check (a) AND
// (b) belt-and-suspenders so a host who manually entered a deposit
// figure (via the inline contact form) without flipping the status pill
// still triggers the dispute gate. When V1.x adds the direct payments
// link, this check extends without changing the action signature.
//
// Notification trigger: PR B is scoped to "no schema migration" per the
// batch contract (PR A owns schema changes for this lock/delete/overlap
// arc). Two schema gaps relevant to PR B's vendor-notification step:
//   1. `chat_messages.sender_role` has no 'system' value (enum: couple /
//      vendor / coordinator) — inserting a system thread message would
//      require an ADD VALUE migration. SKIPPED for PR B.
//   2. `public.notification_type` has no 'booking_cancelled' value (per
//      apps/web/lib/notifications.ts NotificationType union). The
//      canonical emitNotification path would 22P02-fail on insert.
//      SKIPPED for PR B; we send a direct Resend email instead.
//
// V1.x follow-up (paired with PR A's schema work) adds both enum
// values + restores the canonical emitNotification path. For PR B
// pilot scope, a direct email via sendEmail() + a chat-deep-link in
// the body delivers the vendor-side signal cleanly without spec drift.
// When RESEND_API_KEY isn't configured (dev / preview env), sendEmail
// no-ops and returns ok:false reason:'not_configured' — we log and
// continue. The cancel itself is the load-bearing action; the
// notification is best-effort.
//
// Idempotent: re-cancel after the row is gone returns 'not_found' (not
// an error). RLS on event_vendors gates the action to host-on-event
// members; an outside user submitting a forged form sees 'not_found'
// the same way (RLS-denied select == row missing from the response).
//
// Entry points (orphan-prevention per feedback_setnayan_orphan_prevention):
//   - /dashboard/[eventId]/vendors/[eventVendorId]/workspace — primary
//     detail surface (added in this PR alongside the action)
//   - /dashboard/[eventId]/vendors list — replaces the existing Trash2
//     icon for `contracted` rows with the new modal flow (PR B UI work)
// ============================================================================

export type CancelBookingAsHostResult =
  | { status: 'ok'; vendorId: string; vendorName: string }
  | { status: 'not_signed_in' }
  | { status: 'not_found' }
  | { status: 'downpaid_use_dispute_flow' }
  // SUP-67: money is logged against this supplier. Not a dispute — the couple
  // may simply have recorded it on the budget page — so it carries the words.
  | { status: 'has_logged_payments'; message: string }
  // A booking with a confirmed payment ends by two people (`lib/booking-end.server.ts`); the outcome carries its own words.
  | { status: 'booking_end'; outcome: BookingEndOutcome }
  // A supplier with no shop here: a host ends it alone, and takes that back alone (`lib/left-supplier.ts`).
  | { status: 'hosts_left'; outcome: LeftSaid }
  | { status: 'error'; message: string };

const DOWNPAID_STATUSES = new Set<VendorStatus>([
  'deposit_paid',
  'delivered',
  'complete',
]);

/**
 * Cancels a host's vendor booking BEFORE any downpayment lands. Hard-
 * deletes the event_vendors row + notifies the vendor (when marketplace-
 * linked) via the standard notification pipeline.
 *
 * Form fields:
 *   - event_id: UUID of the event
 *   - vendor_id: UUID of the event_vendors row
 *
 * Status routing: any row already past `contracted` (deposit_paid /
 * delivered / complete) returns 'downpaid_use_dispute_flow' so the UI
 * can swap to the dispute CTA. The host can't accidentally hard-delete
 * a row where money has moved.
 *
 * Returns vendor name on success so the UI's confirmation toast reads
 * "Cancelled your booking with {Vendor Name}" without an extra fetch.
 */
export async function cancelBookingAsHost(
  formData: FormData,
): Promise<CancelBookingAsHostResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventIdRaw = formData.get('event_id');
  const vendorIdRaw = formData.get('vendor_id');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }
  if (typeof vendorIdRaw !== 'string' || vendorIdRaw.length === 0) {
    return { status: 'error', message: 'Missing supplier id' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  // Ask to end it, take that back, agree or refuse: the database decides, nothing below runs.
  if (formData.get('booking_end')) {
    const outcome = await runBookingEnd(supabase, formData, 'couple');
    if (outcome.ok) revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
    return { status: 'booking_end', outcome };
  }
  // "We left this supplier" · "We still have them": the same, for a supplier who has no shop here.
  const left = formData.get('hosts_left');
  if (left === 'leave' || left === 'back') {
    await tellIfThisBookingIsAPlace(vendorIdRaw);
    const { data, error } = await supabase.rpc(left === 'leave' ? 'hosts_leave_supplier' : 'hosts_still_have_supplier', { p_event_vendor_id: vendorIdRaw });
    if (error && error.code !== '42501') logQueryError('cancelBookingAsHost (hosts left)', error, { vendor_id: vendorIdRaw });
    const name = String(formData.get('vendor_name') ?? '').trim() || 'This supplier';
    const outcome = leftSaid(error ? (error.code === '42501' ? 'not_yours' : null) : (data as { result?: string } | null)?.result, name);
    if (outcome.ok) revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
    return { status: 'hosts_left', outcome };
  }

  // Read the target row — RLS gates this to host-on-event members. A
  // forged vendor_id from outside the event will return null (RLS deny
  // is indistinguishable from row-missing in PostgREST), which we
  // surface as 'not_found' for the same idempotent re-cancel path.
  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const { data: vendorRaw, error: readErr } = await supabase
    .from('event_vendors')
    .select(
      'vendor_id, vendor_name, status, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at, marketplace_vendor_id, event_id',
    )
    .eq('vendor_id', vendorIdRaw)
    .eq('event_id', eventIdRaw)
    .maybeSingle();
  const vendorRow = vendorRaw
    ? { ...vendorRaw, ...(await readOneBookingMoney(supabase, eventIdRaw, vendorIdRaw)) }
    : vendorRaw;
  if (readErr) {
    // 42P01 / 42703 on event_vendors would mean the migration didn't
    // land — surface a clean error instead of leaking the SQL code.
    return { status: 'error', message: readErr.message };
  }
  if (!vendorRow) {
    return { status: 'not_found' };
  }

  const ev = vendorRow as {
    vendor_id: string;
    vendor_name: string;
    status: VendorStatus;
    deposit_paid_php: number | string | null;
    deposit_recorded_at: string | null;
    deposit_acknowledged_at: string | null;
    deposit_declined_at: string | null;
    marketplace_vendor_id: string | null;
    event_id: string;
  };

  const notTheirs = await onlyTheyCancelABooking(eventIdRaw, user.id, ev.status);
  if (notTheirs) return { status: 'error', message: notTheirs };

  // MAY IT BE CANCELLED BY A BUTTON? The one shared question (`lib/booking-cancel-refusal.ts`): the statuses past
  // `contracted`, a typed deposit, the couple's own "Record deposit" (`deposit_recorded_at`), and ANY row in the payment
  // log (SUP-67: the Budget page records one without touching the status, and the delete below would cascade it away; the
  // database refuses that too). Money that moved goes to the dispute path; the rest is said in words.
  // One line of a booked package goes with its package.
  const refusal = await whyBookingNotTakenBack(supabase, eventIdRaw, { vendorId: ev.vendor_id }, 'remove');
  if (refusal?.way === 'dispute') return { status: 'downpaid_use_dispute_flow' };
  if (refusal?.way === 'budget') return { status: 'has_logged_payments', message: refusal.message };
  if (refusal) return { status: 'error', message: refusal.message };

  // Any seat it still holds in the shop's calendar goes with the row (ON DELETE CASCADE), and only if the row goes.
  // PRIMARY ACTION — hard-delete the event_vendors row. RLS enforces
  // host-on-event membership. If the row vanished between our read and
  // this delete (multi-host race), the delete affects 0 rows but doesn't
  // throw — we still return 'ok' because the desired state (row gone) is
  // achieved. Only the press that took the row away tells the shop, so two at once tell it once.
  await tellIfThisBookingIsAPlace(vendorIdRaw);
  const { data: taken, error: deleteErr } = await supabase
    .from('event_vendors')
    .delete()
    .eq('vendor_id', vendorIdRaw)
    .eq('event_id', eventIdRaw)
    .select('vendor_id');
  if (deleteErr) {
    await insertFaultLog({
      event_type: 'SUPABASE_SAVE_ERROR',
      element_name: 'Cancel supplier booking (host)',
      file_path: 'app/dashboard/[eventId]/vendors/actions.ts',
      error_message: deleteErr.message,
      payload_snapshot: { eventId: eventIdRaw, vendorId: vendorIdRaw, status: ev.status },
    });
    return { status: 'error', message: deleteErr.message };
  }

  // The couple cancelled the booking whose lock forced the date — give the date
  // back. Only reachable on the NON-downpaid branch: the downpaid case returned
  // 'downpaid_use_dispute_flow' far above, and a dispute must never quietly
  // erase a wedding date. Same shared conditions as the other two exits.
  await releaseForcedDate(supabase, { eventId: eventIdRaw, vendorId: vendorIdRaw });

  // The accepted quote is retired with the booking, so it reads "Cancelled" and its price books nothing (owner, 25 Dec 2026).
  await retireQuoteOfCancelledBooking(createAdminClient(), { eventId: eventIdRaw, vendorProfileId: ev.marketplace_vendor_id, cancelled: true });

  if (ev.marketplace_vendor_id && (taken ?? []).length > 0) {
    await tellShopBookingCancelled(createAdminClient(), { eventId: eventIdRaw, vendorProfileId: ev.marketplace_vendor_id, hostUserId: user.id });
  }

  // Revalidate both surfaces — event home + vendor tracker — so the
  // cancelled vendor disappears from every host-facing view without a
  // hard refresh. 'layout' mode mirrors the convention used across this
  // file (see file-top comment block).
  revalidatePath(`/dashboard/${eventIdRaw}`, 'layout');
  revalidatePath(`/dashboard/${eventIdRaw}/vendors`, 'layout');

  return { status: 'ok', vendorId: ev.vendor_id, vendorName: ev.vendor_name };
}

// ==========================================================================
// Deposit Reservation Lock-Free (Wave 3 · booking-lifecycle cluster)
//
// The missing booking-lifecycle state: "the host RECORDED a deposit → the date
// is HELD → awaiting the vendor's confirmation" — DISTINCT from confirmed-paid.
//
// OFF-PLATFORM MONEY (owner lock): Setnayan NEVER holds funds.
// recordDeposit + acknowledgeDeposit are RECORD + ACKNOWLEDGE + date-hold ONLY
// — not money movement, no gateway, no OR, no tax. The deposit amount is a
// host-entered PHP figure for the couple's own ledger.
//
// ORTHOGONAL MARKERS (owner lock): these write the orthogonal
// deposit_recorded_at / deposit_acknowledged_at / deposit_proof_url columns —
// they NEVER repurpose the event_vendors.status enum (precedent:
// contract_signed_at). The host can still advance status separately.
// ==========================================================================

/**
 * recordDeposit — COUPLE side.
 *
 * Records that the host paid a deposit off-platform: stamps
 * deposit_recorded_at = now(), optionally uploads a proof artifact to R2 →
 * deposit_proof_url, logs an event_vendor_payments row, and — crucially — HOLDS
 * the date the INSTANT the deposit is logged by calling the existing
 * acquireSchedulePools with pools resolved via resolvePoolIdsForService /
 * resolvePoolIdsForCategory (same gate updateVendorStatus uses on the booked
 * transition). Then notifies the vendor (payment_logged).
 *
 * Does NOT flip status — recorded-but-unsettled is orthogonal to the status
 * enum. The host advances status (→ deposit_paid) separately when ready.
 *
 * Idempotent-friendly: re-recording on an already-recorded row leaves
 * deposit_recorded_at at its original value (we COALESCE) but still logs the
 * new payment row + refreshes the hold; the vendor's acknowledge is the
 * single-winner half (acknowledge_vendor_deposit RPC).
 */
export async function recordDeposit(
  formData: FormData,
): Promise<{ status: 'ok' | 'error' | 'not_signed_in'; message?: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    return { status: 'error', message: 'Invalid input' };
  }
  const amountPhp = parseMoney(formData.get('deposit_php'));
  if (amountPhp === null || amountPhp <= 0) {
    return { status: 'error', message: 'Enter the payment amount you paid.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // 🔒 ONLY A HOST RECORDS A PAYMENT (owner 2026-11-21, `lib/coordinator-money-scope.ts`): the invite-time scopes are
  // retired, so whoever is not a couple member is refused here, whatever they were granted. Recording stamps money and
  // holds the supplier's day, and everything below runs as a host.
  const placesRead = tellIfThisBookingIsAPlace(vendorId);
  const { data: callerMember } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  const callerIsCouple =
    (callerMember as { member_type?: string } | null)?.member_type === 'couple';
  if (!callerIsCouple) {
    const depositAllowed = await coordinatorMoneyScopeAllowed(
      createAdminClient(),
      eventId,
      user.id,
      'checkout',
    );
    if (!depositAllowed) {
      return {
        status: 'error',
        message:
          ONLY_A_HOST_PAYS,
      };
    }
  }

  // RLS-gated read (couple-on-event only). We need the pool-resolution inputs
  // and the prior recorded marker so a re-record doesn't reset the hold clock.
  const { data: row, error: readErr } = await supabase
    .from('event_vendors')
    .select(
      'vendor_id, vendor_name, marketplace_vendor_id, service_id, category, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at, updated_at, contact_email',
    )
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (readErr) return { status: 'error', message: readErr.message };
  if (!row) return { status: 'error', message: 'Supplier not found on this event.' };

  const ev = row as {
    vendor_id: string;
    vendor_name: string | null;
    marketplace_vendor_id: string | null;
    service_id: string | null;
    category: string | null;
    deposit_recorded_at: string | null;
    deposit_acknowledged_at: string | null;
    deposit_declined_at: string | null;
    updated_at: string | null;
    contact_email: string | null;
  };

  // ⚖ NO HANDSHAKE, NO RECORD (owner 2026-10-07; 2026-10-12 #1; audit C6).
  // This used to record a payment — and hold the supplier's date — before the
  // supplier had said any yes. Server-side, so no screen can skip it.
  const notYet = await coupleMoneyNotYet(createAdminClient(), vendorId, isLockHandshakeEnabled());
  if (notYet) return { status: 'error', message: notYet };

  // 📦 A line of a booked package is paid on the package's main line (`lib/package-part.ts`).
  const onMainLine = await packageLinePaymentRefusal(createAdminClient(), vendorId);
  if (onMainLine) return { status: 'error', message: onMainLine };

  // 🧪 A REAL COUPLE NEVER PAYS A DEMO SHOP (owner 2026-11-06, lib/demo-scope.ts) — not even on a booking that
  // pre-dates the rule. Refused before anything is written.
  if (ev.marketplace_vendor_id) {
    const demoRefusal = await demoBookingRefusal(createAdminClient(), {
      eventId,
      vendorProfileId: ev.marketplace_vendor_id,
    });
    if (demoRefusal) return { status: 'error', message: demoRefusal };
  }

  // THE REQUESTED FIRST PAYMENT IS THE MINIMUM (owner, 2026-09-19: "it should
  // follow the amount requested and that means that is the minimum"). The
  // accepted quote's frozen schedule names it; `decideDepositAmount`
  // (lib/accepted-quote-terms.ts) is the rule, executed by its test. Read on
  // the admin client, scoped to THIS booking's supplier, only AFTER the
  // RLS-gated read above proved the caller may act on it — so a coordinator
  // whose RLS cannot see proposals is held to the same minimum as the couple.
  // 🔒 FAILS CLOSED: a refused read cannot tell "no minimum" from "₱3,350", so
  // nothing is recorded until the terms can be checked.
  let depositMinimumCentavos: number | null = null;
  if (ev.marketplace_vendor_id) {
    const { data: quoteRows, error: quoteErr } = await createAdminClient()
      .from('vendor_proposals')
      .select(ACCEPTED_QUOTE_SELECT)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', ev.marketplace_vendor_id)
      .eq('status', 'accepted')
      .limit(1);
    if (quoteErr) {
      // eslint-disable-next-line no-console
      console.error(`[recordDeposit] accepted-quote read failed for vendor_id=${vendorId}:`, quoteErr.message);
      return {
        status: 'error',
        message:
          "We couldn't check the payment terms on your accepted quote, so nothing was recorded. Please try again.",
      };
    }
    depositMinimumCentavos =
      acceptedQuoteTerms((quoteRows ?? []) as AcceptedQuoteRow[])?.firstPaymentCentavos ?? null;
  }
  const amountDecision = decideDepositAmount({
    amountPhp,
    minimumCentavos: depositMinimumCentavos,
    vendorName: ev.vendor_name,
  });
  if (!amountDecision.ok) {
    return { status: 'error', message: amountDecision.message };
  }

  // ONE FIRST PAYMENT, ONE DOOR (2026-09-20). Money already logged through
  // "+ Log a payment" before any deposit was recorded would be counted twice if
  // this recorded it again; `decideDepositRecord` refuses that, and says how to
  // turn the logged payment into the deposit. It also carries the old inline
  // re-record guard: an already-recorded deposit adds NO second ledger row.
  // Admin client, scoped to this booking, only after the RLS-gated read above —
  // the ledger's RLS is couple-only, and a coordinator is held to the same rule.
  let ledgerCount: number | null = null;
  let ledgerPhp: number | null = null;
  // 💳 A mark that nobody confirmed, with no payment behind it, is not a recorded payment: this record writes the row,
  // and keeps the first moment and the picture that is there (a new picture replaces it).
  let markAlone = false;
  if (!ev.deposit_acknowledged_at) {
    const { data: ledgerRows, error: ledgerErr } = await createAdminClient()
      .from('event_vendor_payments')
      .select(PLAN_PAYMENT_COLUMNS)
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId);
    if (ledgerErr) {
      // eslint-disable-next-line no-console
      console.error(`[recordDeposit] ledger read failed for vendor_id=${vendorId}:`, ledgerErr.message);
    } else {
      const all = (ledgerRows ?? []) as { amount_php: number | string | null; is_deposit_record: boolean | null; payment_refused_at: string | null }[];
      markAlone = Boolean(ev.deposit_recorded_at) && !all.some((r) => r.is_deposit_record);
      // A payment that was "Not received" is not money on the ledger, and it can't be deleted either.
      const rows = all.filter((r) => !r.payment_refused_at);
      ledgerCount = rows.length;
      ledgerPhp = rows.reduce((sum, r) => sum + (Number(r.amount_php) || 0), 0);
    }
  }
  const depositRecord = decideDepositRecord({
    depositRecordedAt: markAlone ? null : ev.deposit_recorded_at,
    paymentsOnLedger: ledgerCount,
    paymentsLoggedPhp: ledgerPhp,
    vendorName: ev.vendor_name,
  });
  if (!depositRecord.ok) {
    return { status: 'error', message: depositRecord.message };
  }

  /** The booking's mark and the one first payment on it, read past the ledger's own rule only after the read above. */
  const readFirstPayment = async () => {
    const [mark, row] = await Promise.all([
      createAdminClient().from('event_vendors').select('deposit_recorded_at').eq('vendor_id', vendorId).eq('event_id', eventId).maybeSingle(),
      createAdminClient().from('event_vendor_payments').select('amount_php').eq('vendor_id', vendorId).eq('event_id', eventId).eq('is_deposit_record', true).maybeSingle(),
    ]);
    if (mark.error || row.error) {
      console.error('[recordDeposit] the first payment could not be read', vendorId, mark.error?.message ?? row.error?.message);
      return null;
    }
    return { marked: Boolean(mark.data?.deposit_recorded_at), savedPhp: row.data ? Number(row.data.amount_php) : null };
  };
  /** Already there, and not by this post: nothing is written, nobody is told again. */
  const alreadyThere = (savedPhp: number | null): { status: 'ok' | 'error'; message?: string } => {
    const words = firstPaymentThereWords(savedPhp, amountPhp);
    return words ? { status: 'error', message: words } : { status: 'ok' };
  };
  // The same record sent a second time. Only "Not received" opens it again.
  if (!depositRecord.insertLedgerRow && !ev.deposit_declined_at) return alreadyThere((await readFirstPayment())?.savedPhp ?? null);

  // Optional proof artifact — to the PRIVATE bucket under this event's deposit
  // folder, stored as a ref and read back only through a short-lived signed
  // link (lib/deposit-proof.server.ts). It used to go to the public media
  // bucket as a permanent URL. Record-keeping only; Setnayan is not the payee
  // and does not verify funds.
  let proofUrl: string | null = null;
  const proofEntry = formData.get('proof');
  if (proofEntry instanceof File && proofEntry.size > 0) {
    const uploadResult = await uploadDepositProof(eventId, proofEntry);
    if (!uploadResult.ok) {
      return { status: 'error', message: uploadResult.error };
    }
    proofUrl = uploadResult.ref;
  }

  // HOLD THE DATE the instant the deposit is logged (not only on full payment).
  // Reuse the exact pool-resolution + acquire path updateVendorStatus uses on
  // the booked transition. Off-platform vendors (no marketplace_vendor_id) and
  // rows without a booked service degrade open — no shared scheduling primitive.
  let dayHeld = false;
  if (ev.marketplace_vendor_id && (ev.service_id || ev.category)) {
    {
      // Only a host reaches this (checked above), so it is asked in their own session.
      const acq = await acquireSchedulePoolsForBooking(supabase, eventId, vendorId);
      dayHeld = acq.status === 'ok' && acq.poolIds.length > 0;
      if (acq.status === 'full') {
        return {
          status: 'error',
          message: `That date is fully booked for ${acq.poolLabel || 'this category'} on the supplier's schedule — message the supplier or adjust the date before recording the payment.`,
        };
      }
      if (acq.status === 'blocked' || acq.status === 'locked') {
        // PHASE 5: 'locked' = the vendor's explicit hard hold — couple-facing
        // outcome identical to a closure block (privacy lock — never who/why).
        return {
          status: 'error',
          message: "The supplier has closed this date on their calendar — message them before recording the payment.",
        };
      }
      if (acq.status === 'whitelist') {
        // PHASE 5: the vendor wants to approve bookings on this date first.
        return {
          status: 'error',
          message: "This date needs the supplier to confirm before it can be booked — message them before recording the payment.",
        };
      }
      if (acq.status === 'error' || acq.status === 'not_authorized') {
        console.error('[recordDeposit] the day could not be held', vendorId, acq);
        return { status: 'error', message: DATE_NOT_CHECKED_NOTHING_RECORDED };
      }
      // 'ok' | 'no_date' | 'no_pools' go on: no day yet, or a supplier with no calendar.
    }
  }

  // Stamp the orthogonal markers. The ORIGINAL recorded moment stays on a re-record (the date was held then); a re-record
  // never reopens the vendor's acknowledgement (we leave deposit_acknowledged_at alone — only the RPC may set it).
  // Update proof_url only when a new file was uploaded.
  const markedAt = new Date().toISOString();
  await placesRead;
  const update: Record<string, unknown> = {
    deposit_recorded_at: ev.deposit_recorded_at ?? markedAt,
    updated_at: markedAt,
  };
  if (proofUrl !== null) update.deposit_proof_url = proofUrl;

  // FIRST RECORD: the mark, then the money on the couple's ledger (their own record — not a charge through Setnayan).
  // FAIL-CONSISTENT (2026-07-19): a ledger insert that fails takes this post's mark off and gives the day back, so deposit
  // state and ledger never diverge. ONE WINNER (30 Dec 2026): of two posts at once only the one that sets the mark writes,
  // and only it may undo (`lib/first-payment-once.ts`).
  if (depositRecord.insertLedgerRow) {
    // Only a host is here (above), so this is their own session; the other arm is never taken.
    const ledgerClient =
      !callerIsCouple && (await isCoordinatorConsentGateEnabled())
        ? createAdminClient()
        : supabase;
    const instalmentSeq = await installmentForPayment(ledgerClient, eventId, vendorId, amountPhp);
    const first = await saveFirstPayment({
      mark: async () => {
        const booking = supabase.from('event_vendors').update(update).eq('vendor_id', vendorId).eq('event_id', eventId);
        // A mark that stands alone is taken by whoever still finds the booking as it was read.
        const { data, error } = await (markAlone
          ? booking.eq('updated_at', ev.updated_at ?? '')
          : booking.is('deposit_recorded_at', null)
        ).select('vendor_id');
        if (error) return { error: error.message };
        return (data ?? []).length > 0 ? 'mine' : 'taken';
      },
      write: async () => {
        const { error } = await ledgerClient.from('event_vendor_payments').insert({
          event_id: eventId,
          vendor_id: vendorId,
          amount_php: amountPhp,
          // 🗓 Manila's day: the column's own default is the server's, so before 8 AM a payment read as yesterday's.
          paid_at: manilaTodayIso(),
          method: nullIfBlank(formData.get('method')),
          reference: nullIfBlank(formData.get('reference')),
          notes: 'Deposit (date held · awaiting vendor confirmation)',
          schedule_instance_seq: instalmentSeq,
        });
        if (error) console.error(`[recordDeposit] ledger insert failed for vendor_id=${vendorId}:`, error.message);
        return error ? error.message : null;
      },
      unmark: async () => {
        const { error } = await supabase
          .from('event_vendors')
          .update({ deposit_recorded_at: null, updated_at: new Date().toISOString() })
          .eq('vendor_id', vendorId)
          .eq('event_id', eventId)
          .eq('deposit_recorded_at', markedAt);
        if (error) console.error(`[recordDeposit] marker rollback failed for vendor_id=${vendorId}:`, error.message);
      },
      read: readFirstPayment,
      letDayGo: async () => {
        // A day held since the first record stays with it.
        if (markAlone) return;
        await releaseSchedulePoolsForBooking(createAdminClient(), eventId, vendorId, 'status_downgrade');
      },
    });
    if (first.kind === 'failed') return { status: 'error', message: first.message };
    if (first.kind === 'there') return alreadyThere(first.savedPhp);
  } else {
    const { data: stamped, error: updateErr } = await supabase
      .from('event_vendors')
      .update(update)
      .eq('vendor_id', vendorId)
      .eq('event_id', eventId)
      .select('vendor_id');
    if (updateErr || (stamped ?? []).length === 0) {
      return { status: 'error', message: updateErr?.message ?? 'Could not record the payment, so nothing was saved. Please try again.' };
    }
  }

  /*
    💰 SENT AGAIN, WITH THE AMOUNT TYPED NOW (walk, 24 Dec 2026). A re-send adds no second row (`decideDepositRecord`),
    and it used to change nothing on the first one either: ₱60,000 typed by mistake, answered "Not received" and sent
    again as ₱17,500 still asked the shop to confirm ₱60,000. The one deposit row takes what was typed this time. Only
    after a refusal, only while unconfirmed; BEFORE the refusal is cleared, so a failure leaves the question as it stood.
  */
  if (!depositRecord.insertLedgerRow && ev.deposit_declined_at) {
    const rowClient = !callerIsCouple && (await isCoordinatorConsentGateEnabled()) ? createAdminClient() : supabase;
    const { error: resentErr } = await rowClient
      .from('event_vendor_payments')
      .update({
        amount_php: amountPhp,
        // The instalment the NEW amount finishes (none for part of one): the old amount's name would call it settled.
        schedule_instance_seq: await installmentForPayment(rowClient, eventId, vendorId, amountPhp),
        method: nullIfBlank(formData.get('method')),
        reference: nullIfBlank(formData.get('reference')),
      })
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .eq('is_deposit_record', true)
      .is('vendor_confirmed_at', null);
    if (resentErr) {
      // eslint-disable-next-line no-console
      console.error(`[recordDeposit] re-send amount not saved for vendor_id=${vendorId}:`, resentErr.message);
      return { status: 'error', message: 'Could not save the new amount, so nothing was sent. Please try again.' };
    }
  }

  /*
    SENDING IT AGAIN CLEARS THE SUPPLIER'S REFUSAL (2026-08-27, owner: the couple
    keeps their record).
    🔑 THE DATABASE CANNOT INFER THIS. `deposit_recorded_at` is COALESCEd above,
    so a re-send changes no marker a trigger could watch — the couple's act of
    re-recording IS the fresh claim, and this is the only thing that puts the
    question back on the supplier's desk after a refusal.
    🔒 THROUGH A DEFINER, NOT THIS SESSION (FOLLOW-UPS A, 2026-09-11). A session
    may no longer clear the refusal or Setnayan's ruling — guard_event_vendor_
    deposit_ack refuses it, because a session clear erased the dispute from
    /admin/disputes without a trace. `resend_vendor_deposit` is server-only: it
    runs on the admin client, AFTER this action has already proven the caller is
    a host (above), and the database
    archives the refusal and any ruling to event_vendor_deposit_refusals before
    clearing them. The caller's id goes with it, so the history says who re-sent.
    🪤 ITS OWN STATEMENT, AFTER the write above, deliberately: a couple recording
    money must never be told it failed because the re-send's clear did. A failed
    clear is logged; the worst case is a stale refusal on a claim just re-sent.
  */
  {
    const { data: resend, error: clearErr } = await createAdminClient().rpc('resend_vendor_deposit', {
      p_event_vendor_id: vendorId,
      p_actor_user_id: user.id,
    });
    if (clearErr) {
      // eslint-disable-next-line no-console
      console.error(
        `[recordDeposit] could not clear the supplier's refusal for vendor_id=${vendorId}:`,
        clearErr.message,
      );
    } else if ((resend as { status?: string } | null)?.status === 'not_recorded') {
      // eslint-disable-next-line no-console
      console.error(`[recordDeposit] re-send found no recorded deposit for vendor_id=${vendorId}`);
    }
  }

  // Notify the vendor that a deposit was logged against their booking. Reuses
  // the existing payment_logged type (vendor-recipient). emitNotification fails
  // soft — never rolls back the record above.
  if (ev.marketplace_vendor_id) {
    const { data: vp } = await createAdminClient()
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', ev.marketplace_vendor_id)
      .maybeSingle();
    const vendorUserId = (vp as { user_id?: string } | null)?.user_id ?? null;
    if (vendorUserId) {
      await emitShopNotice({
        vendorProfileId: ev.marketplace_vendor_id,
        userId: vendorUserId,
        type: 'payment_logged',
        title: 'Payment recorded — please confirm',
        body: `A couple recorded a payment for your booking${dayHeld ? ' and the date is held' : ''}. Open the client to confirm you received it.`,
        relatedUrl: routes.vendorDashboard.clients.detail(eventId),
        eventId,
      });
    }
  }

  // 🚪 A booked coordinator whose seat is not open yet (booked by a door that had none before 22 Nov) gets it with the
  // payment — the one shared door; a no-op unless the row is BOOKED and a coordinator's.
  await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: vendorId, actorUserId: user.id });

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  return { status: 'ok' };
}

// `acknowledgeDeposit` — the VENDOR-side acknowledge that used to sit here — is
// DELETED (2026-09-18), not moved. It had zero callers (`git grep acknowledgeDeposit`
// finds only this note), and it was a third door onto `acknowledge_vendor_deposit`
// that ran none of the acknowledge effects (fee + schedule). The two live doors
// are `vendorAcknowledgeDeposit` (clients card) and `confirmVendorPayment`
// (payment card), both routed through `lib/deposit-acknowledged-effects.server.ts`;
// `lib/deposit-acknowledge-fires-from-every-door.test.ts` refuses a caller of that
// RPC that does not run them, which is how this dead export was found.

// ==========================================================================
// Payment-gated lock (flag: NEXT_PUBLIC_PAYMENT_GATED_LOCK_ENABLED).
//
// Reverses the "Lock-Free" default: after a couple locks a vendor, the lock
// button opens a mandatory downpayment prompt that records the deposit through
// the vendor's PUBLISHED payment method with a REQUIRED screenshot. finalizeVendor
// is UNTOUCHED — these two actions run AFTER a successful lock (which already
// held the date). The vendor then confirms via the existing acknowledge path.
//
// OFF-PLATFORM (owner lock): unchanged — the couple pays the
// vendor directly off-platform and uploads proof; Setnayan is never the payee.
// ==========================================================================

/** A short, provenance-grade label frozen at pay-time (survives method edits). */
function buildMethodLabel(m: CoupleFacingMethod): string {
  const parts: string[] = [];
  if (m.label && m.label.trim().length > 0) parts.push(m.label.trim());
  if (m.provider) parts.push(m.provider);
  if (m.method_type === 'bank' && m.account_number) {
    const tail = m.account_number.replace(/\s+/g, '').slice(-4);
    if (tail) parts.push(`•••• ${tail}`);
  } else if (m.method_type === 'link' && m.link_domain) {
    parts.push(m.link_domain);
  }
  const label = parts.join(' · ').slice(0, 200);
  return label.length > 0 ? label : 'Payment method';
}


// ==========================================================================
// Delivery Handover (Wave 4 · day-of run-of-show & handover)
//
// The COUPLE confirms receipt of a vendor-posted handover (gallery link / file
// / note / sign-off). acknowledge_handover is a single-winner SECURITY DEFINER
// RPC (FOR UPDATE + status='delivered' precondition + ROW_COUNT + idempotent),
// couple-gated via current_event_ids. On a successful first acknowledge we
// OPTIONALLY advance event_vendors.status→'delivered' by REUSING the existing
// delivered transition in updateVendorStatus (which owns the review-request
// emit + schedule-pool gate) — no duplicate emit, no money. The vendor-side
// post action lives in vendor-dashboard/clients/[eventId]/actions.ts.
// ==========================================================================

/**
 * acknowledgeHandover — COUPLE confirms receipt of a vendor delivery handover.
 *
 * Calls the single-winner acknowledge_handover RPC, then — only on the first
 * 'ok' (the single-winner that flipped delivered→acknowledged) and when the
 * caller opted in (advance_status) — advances the booking to 'delivered' by
 * reusing updateVendorStatus, which is the SOLE owner of the review-request
 * emit. We never re-implement that emit here.
 */
export async function acknowledgeHandover(
  formData: FormData,
): Promise<{ status: 'ok' | 'already' | 'not_ackable' | 'error' | 'not_signed_in'; message?: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const handoverId = formData.get('handover_id');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const advanceStatus = formData.get('advance_status') === 'on';
  if (typeof handoverId !== 'string') {
    return { status: 'error', message: 'Invalid input' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  const { data, error } = await supabase.rpc('acknowledge_handover', {
    p_handover_id: handoverId,
  });
  if (error) return notSaved('acknowledgeHandover', error, 'That was not saved, so it still waits for you. Please try again.');

  const env = (data ?? {}) as { status?: string; event_vendor_id?: string | null };

  // Optionally advance the booking to 'delivered' — but ONLY on the first
  // acknowledge (status 'ok'), and ONLY by reusing updateVendorStatus so the
  // existing review-request emit fires exactly once (it self-guards against a
  // re-emit when the row is already delivered/complete).
  if (env.status === 'ok' && advanceStatus) {
    const eventVendorId = env.event_vendor_id ?? (typeof vendorId === 'string' ? vendorId : null);
    if (eventVendorId && typeof eventId === 'string' && eventId.length > 0) {
      try {
        const fd = new FormData();
        fd.set('event_id', eventId);
        fd.set('vendor_id', eventVendorId);
        fd.set('status', 'delivered');
        await updateVendorStatus(fd);
      } catch (e) {
        console.error('[acknowledgeHandover] the booking was not moved to delivered', eventVendorId, e);
        // Best-effort — a failed status advance never undoes the acknowledge
        // (the receipt is already recorded). The couple can mark delivered
        // manually from the vendor row if needed.
      }
    }
  }

  if (typeof eventId === 'string' && eventId.length > 0) {
    revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
    if (typeof vendorId === 'string' && vendorId.length > 0) {
      revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
    }
    revalidatePath(`/vendor-dashboard/clients/${eventId}`, 'layout');
  }

  if (env.status === 'ok') return { status: 'ok' };
  if (env.status === 'already') return { status: 'already' };
  if (env.status === 'not_ackable') return { status: 'not_ackable' };
  return { status: 'error', message: `Unexpected acknowledge status: ${env.status ?? 'none'}` };
}

// ==========================================================================
// Change-Order Trail (Wave 3 · booking-lifecycle cluster)
//
// The missing booking-lifecycle artifact: a BOTH-ACKNOWLEDGED record of a
// mid-plan add-on or removal. Line items (event_vendor_line_items) are
// unilaterally couple-edited today — no audit trail, no vendor sign-off when
// scope/price changes after booking. A change order is a propose →
// accept/decline/withdraw STATE MACHINE on a ROW (like vendor_proposals /
// event_schedule_suggestions) — NEVER a 2-way write into the other side's data.
//
// OFF-PLATFORM MONEY (owner lock): Setnayan NEVER holds funds.
// delta_amount_php is a host/vendor-entered PHP figure (signed: +add-on /
// −removal). On ACCEPT the single-winner accept_change_order RPC settles it into
// the existing budget ledger (event_vendor_line_items) — the single source of
// truth — and is single-winner + idempotent. No gateway, no OR, no tax.
//
// These are the COUPLE-side actions (raise / accept / decline / withdraw); the
// VENDOR-side mirror lives in vendor-dashboard/clients/[eventId]/actions.ts.
// ==========================================================================

/**
 * raiseChangeOrder — COUPLE raises a change order against a booked vendor.
 *
 * Inserts a `proposed` vendor_change_orders row (RLS-gated: couple-on-event +
 * raised_by='couple' + proposed_by_user_id=auth.uid()). The signed delta is
 * derived from a positive magnitude (`amount_php`) and an explicit
 * `change_kind` ∈ add-on/removal — removals are stored negative. The vendor
 * acknowledges (accept/decline) on their client page; only on ACCEPT does the
 * RPC settle the delta into the budget ledger. Notifies the vendor best-effort.
 */
export async function raiseChangeOrder(
  formData: FormData,
): Promise<{ status: 'ok' | 'error' | 'not_signed_in'; message?: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    return { status: 'error', message: 'Invalid input' };
  }
  const title = nullIfBlank(formData.get('title'));
  if (!title) {
    return { status: 'error', message: 'Give the change order a short title.' };
  }
  const magnitude = parseMoney(formData.get('amount_php'));
  if (magnitude === null || magnitude <= 0) {
    return { status: 'error', message: 'Enter the change amount in pesos.' };
  }
  const kind = formData.get('change_kind');
  const isRemoval = kind === 'removal';
  const delta = isRemoval ? -magnitude : magnitude;
  const dueDateRaw = formData.get('proposed_due_date');
  const dueDate = typeof dueDateRaw === 'string' && dueDateRaw.length > 0 ? dueDateRaw : null;
  const description = (() => {
    const d = nullIfBlank(formData.get('description'));
    return d ? d.slice(0, 2000) : null;
  })();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // RLS-gated read (couple-on-event). Resolve the vendor profile so the row
  // carries the denormalized vendor_profile_id the vendor-side read RLS keys on.
  const { data: row, error: readErr } = await supabase
    .from('event_vendors')
    .select('vendor_id, vendor_name, marketplace_vendor_id')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (readErr) return notSaved('raiseChangeOrder', readErr, NOT_SENT);
  if (!row) return { status: 'error', message: 'Supplier not found on this event.' };
  const ev = row as {
    vendor_id: string;
    vendor_name: string | null;
    marketplace_vendor_id: string | null;
  };
  // ✋ A supplier without a shop can't answer, so nothing is asked: the hosts keep that price themselves.
  if (!ev.marketplace_vendor_id) return { status: 'error', message: NOBODY_ANSWERS_A_CHANGE };

  // ⚖ NO HANDSHAKE, NO RECORD (owner 2026-10-07; audit F2). A change order is
  // money against a BOOKED supplier — its own docblock says so — and nothing
  // checked that it was one.
  const notYet = await coupleMoneyNotYet(createAdminClient(), vendorId, isLockHandshakeEnabled());
  if (notYet) return { status: 'error', message: notYet };

  // 🧪 A REAL COUPLE NEVER PAYS A DEMO SHOP (owner 2026-11-06, lib/demo-scope.ts) — not even on a booking that
  // pre-dates the rule. Refused before anything is written.
  if (ev.marketplace_vendor_id) {
    const demoRefusal = await demoBookingRefusal(createAdminClient(), {
      eventId,
      vendorProfileId: ev.marketplace_vendor_id,
    });
    if (demoRefusal) return { status: 'error', message: demoRefusal };
  }

  const main = { delta_amount_php: delta, proposed_due_date: dueDate };
  const rest = { title: title.slice(0, 120), description };
  const orderId = sentRowId({ kind: 'change_order', userId: user.id, place: vendorId, form: formData });
  const { error: insertErr } = await supabase.from('vendor_change_orders').insert({
    ...(orderId ? { change_order_id: orderId } : {}),
    event_vendor_id: vendorId,
    event_id: eventId,
    vendor_profile_id: ev.marketplace_vendor_id,
    raised_by: 'couple',
    ...main,
    ...rest,
    status: 'proposed',
    proposed_by_user_id: user.id,
  });
  // 🧾 The same sheet a second time (`lib/sent-once.ts`): nothing was written, so nobody is told again.
  if (orderId && isTheSameRow(insertErr, 'vendor_change_orders')) {
    const words = repeatWords(await theChangeAlreadyThere(supabase, orderId, vendorId, main, rest));
    revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
    return words ? { status: 'error', message: words } : { status: 'ok' };
  }
  if (insertErr) return notSaved('raiseChangeOrder', insertErr, floorFlagWords(floorFlagOf(insertErr.message), 'ask') ?? NOT_SENT);

  // Notify the vendor a change order awaits their acknowledgement. Best-effort.
  if (ev.marketplace_vendor_id) {
    const asked = await readChangeOrderJustRaised(createAdminClient(), { eventVendorId: vendorId, raisedByUserId: user.id });
    await postThreadSystemLine(createAdminClient(), {
      eventId,
      vendorProfileId: ev.marketplace_vendor_id,
      body: changeOrderLine('asked', asked, title),
    });
    const { data: vp } = await createAdminClient()
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', ev.marketplace_vendor_id)
      .maybeSingle();
    const vendorUserId = (vp as { user_id?: string } | null)?.user_id ?? null;
    if (vendorUserId) {
      // Its OWN type since 2026-10-10 — it moves what the couple owes, so it
      // has its own label and names its figure; `schedule_suggestion` carried
      // it before. In-app only (owner 2026-10-11). The figure is read back off
      // the row, never taken from the form.
      const notice = changeOrderProposedNotice({
        from: 'couple',
        row: asked,
        typedTitle: title,
      });
      await emitShopNotice({
        vendorProfileId: ev.marketplace_vendor_id,
        userId: vendorUserId,
        type: 'change_order_proposed',
        title: notice.title,
        body: notice.body,
        relatedUrl: vendorClientTabHref(eventId, 'schedule'),
        eventId,
      });
    }
  }

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
  return { status: 'ok' };
}

/**
 * respondChangeOrder — COUPLE accepts/declines a VENDOR-raised change order.
 *
 * Forwards to the single-winner accept_change_order / decline_change_order
 * SECURITY DEFINER RPCs (SELECT … FOR UPDATE + status=proposed precondition;
 * idempotent). Ownership (couple is the counterparty to a vendor-raised order)
 * is enforced inside the RPC. On accept the RPC settles the delta into
 * event_vendor_line_items atomically. Notifies the vendor best-effort.
 */
export async function respondChangeOrder(
  formData: FormData,
): Promise<{ status: 'ok' | 'already' | 'error' | 'not_signed_in'; message?: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const changeOrderId = formData.get('change_order_id');
  const decision = formData.get('decision');
  if (
    typeof eventId !== 'string' ||
    typeof vendorId !== 'string' ||
    typeof changeOrderId !== 'string' ||
    (decision !== 'accept' && decision !== 'decline')
  ) {
    return { status: 'error', message: 'Invalid input' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  const { data, error } =
    decision === 'accept'
      ? await supabase.rpc('accept_change_order', { p_change_order_id: changeOrderId })
      : await supabase.rpc('decline_change_order', {
          p_change_order_id: changeOrderId,
          p_reason: nullIfBlank(formData.get('reason')),
        });
  if (error) {
    const under = floorFlagWords(floorFlagOf(error.message), 'accept');
    return notSaved('respondChangeOrder', error, under ?? 'Your answer was not saved, so the change still waits for you. Please try again.');
  }
  const env = (data ?? {}) as { status?: string };

  // Notify the vendor only on a fresh resolution (status 'ok'). Best-effort.
  if (env.status === 'ok') {
    const { data: co } = await supabase
      .from('vendor_change_orders')
      .select('vendor_profile_id, title, delta_amount_php')
      .eq('change_order_id', changeOrderId)
      .maybeSingle();
    const vendorProfileId = (co as { vendor_profile_id?: string } | null)?.vendor_profile_id ?? null;
    if (vendorProfileId) {
      await postThreadSystemLine(createAdminClient(), {
        eventId,
        vendorProfileId,
        body: changeOrderLine(decision === 'accept' ? 'accepted' : 'declined', co as ChangeOrderForNotice),
      });
      const { data: vp } = await createAdminClient()
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', vendorProfileId)
        .maybeSingle();
      const vendorUserId = (vp as { user_id?: string } | null)?.user_id ?? null;
      if (vendorUserId) {
        const notice = changeOrderAnsweredNotice({
          by: 'couple',
          decision,
          row: (co as ChangeOrderForNotice | null) ?? null,
        });
        await emitShopNotice({
          vendorProfileId: vendorProfileId,
          userId: vendorUserId,
          type: 'change_order_answered',
          title: notice.title,
          body: notice.body,
          relatedUrl: vendorClientTabHref(eventId, 'schedule'),
          eventId,
        });
      }
    }
  }

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
  if (env.status === 'ok') return { status: 'ok' };
  if (env.status === 'already') return { status: 'already' };
  return { status: 'error', message: `Unexpected change-order status: ${env.status ?? 'none'}` };
}

/**
 * withdrawChangeOrder — COUPLE retracts their own (couple-raised) proposed
 * change order. Forwards to the single-winner withdraw_change_order RPC.
 */
export async function withdrawChangeOrder(
  formData: FormData,
): Promise<{ status: 'ok' | 'already' | 'error' | 'not_signed_in'; message?: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const changeOrderId = formData.get('change_order_id');
  if (
    typeof eventId !== 'string' ||
    typeof vendorId !== 'string' ||
    typeof changeOrderId !== 'string'
  ) {
    return { status: 'error', message: 'Invalid input' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  const { data, error } = await supabase.rpc('withdraw_change_order', {
    p_change_order_id: changeOrderId,
  });
  if (error) return notSaved('withdrawChangeOrder', error, 'The change was not taken back. Please try again.');
  const env = (data ?? {}) as { status?: string };

  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`, 'layout');
  if (env.status === 'ok') return { status: 'ok' };
  if (env.status === 'already') return { status: 'already' };
  return { status: 'error', message: `Unexpected change-order status: ${env.status ?? 'none'}` };
}

/**
 * Dismiss a coordinator's pending vendor-lock proposal (corpus spec § 4).
 * Couple-only — the couple decides not to lock this vendor now. Flag-gated
 * mechanic (NEXT_PUBLIC_COORDINATOR_PROPOSE_LOCK_ENABLED); harmless when off.
 */
export async function dismissVendorLockProposal(
  formData: FormData,
): Promise<{ ok: boolean }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const proposalIdRaw = formData.get('proposal_id');
  if (typeof eventId !== 'string' || typeof proposalIdRaw !== 'string') {
    return { ok: false };
  }
  const proposalId = Number(proposalIdRaw);
  if (!Number.isFinite(proposalId)) return { ok: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  // Couple-only: only the couple resolves a proposal.
  const { data: coupleMember } = await supabase
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  if (!coupleMember) return { ok: false };

  await createAdminClient()
    .from('vendor_lock_proposals')
    .update({
      status: 'dismissed',
      resolved_at: new Date().toISOString(),
      resolved_by_user_id: user.id,
    })
    .eq('id', proposalId)
    .eq('event_id', eventId)
    .eq('status', 'pending');

  revalidatePath(`/dashboard/${eventId}/vendors`);
  return { ok: true };
}

// ============================================================================
// addManualSupplier (2026-09-20) — ONE SAVE FOR THE WHOLE "Add manually" SHEET.
//
// Owner's field list, verbatim: "Vendor Name · Contact Person · Contact Number
// · Address Pin · Services Covered · Inclusions · Price · Payment Plan", with
// the instruction "how about we keep it simple?".
//
// ── Why one action and not five client calls ─────────────────────────────
// Those eight fields previously landed through FOUR surfaces: this modal (3
// fields), its post-save panel (price), the workspace Details tab (services +
// inclusions) and the Payments tab. Consolidating the SCREEN without
// consolidating the SAVE would have meant the browser firing four or five
// server actions in sequence, where a failure on the third leaves a supplier
// that exists, is attached, has no price and no plan — and a couple looking at
// a success screen. One call, one ordered sequence, one honest result.
//
// ── COMPOSES THE PRIMITIVES, NEVER RESTATES THEM ─────────────────────────
// `createManualVendor` and `attachManualVendorToCategory` are called here
// rather than re-implemented: they own the photo upload, the address rule, the
// category validation and the duplicate-attach guard, and a second copy of any
// of that is a second thing to get wrong. Both already take FormData, so this
// builds theirs. Price goes through `updateVendorCosts` (the one writer of
// `total_cost_php`) and the plan through the shape
// `event_vendor_payment_plan` documents.
//
// ── PARTIAL FAILURE IS REPORTED, NEVER SWALLOWED ─────────────────────────
// The supplier row is the anchor: once it exists and is attached, the add has
// SUCCEEDED and the modal must close, because a couple who is told "failed"
// will add them again and get a duplicate. Anything after that point which
// fails is reported as a WARNING against a real supplier the couple can
// finish on the workspace — never as a failed add, and never silently.
// ============================================================================

/**
 * 🧾 HOW THE PRICE WORKS, SAVED — v2 (owner 2026-11-13, "SELF-ADDED PRICE: THE COUPLE RECORDS WHAT WAS AGREED"). The
 * basis and the agreed count land on the booking: per guest → the guests agreed in the shipped `pax_quote_base`; per
 * hour → `agreed_hours` (migration 20271342032145). The TOTAL is never written here — it goes through the shipped
 * `updateVendorCosts` exactly as One price always did. One price clears the basis and its count.
 * Only a record with no Setnayan shop — a claimed supplier's price is theirs.
 */
async function saveSelfAddedPriceBasis(
  eventId: string,
  vendorId: string,
  basis: SelfAddedBasis,
  countRaw: FormDataEntryValue | null,
): Promise<{ ok: true } | { ok: false }> {
  const supabase = await createClient();
  const count = parseAgreedCount(basis, countRaw);
  if (basis !== 'fixed' && count == null) return { ok: false };
  const patch =
    basis === 'per_pax'
      ? { pricing_basis: basis, pax_quote_base: count, agreed_hours: null }
      : basis === 'per_hour'
        ? { pricing_basis: basis, agreed_hours: count }
        : { pricing_basis: null, agreed_hours: null };
  const { data: written, error } = await supabase
    .from('event_vendors')
    .update(patch)
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .is('marketplace_vendor_id', null)
    .select('vendor_id');
  if (error) {
    console.error('[saveSelfAddedPriceBasis] the price basis was not saved:', error.message);
    return { ok: false };
  }
  return written && written.length > 0 ? { ok: true } : { ok: false };
}

export type AddManualSupplierResult =
  | {
      status: 'ok';
      eventVendorId: string;
      manualVendorId: string;
      warning?: string;
      /** Their claim link, when the call asked for it (`with_link=1`). `null` = it could not be made. */
      invite?: SupplierInviteView;
      /** The lines ticked "Already paid", as logged on `event_vendor_payments` (makers-match § 1). */
      paid?: Array<PaidAtAdd & { withProof: boolean }>;
    }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

type AddLeft = { pricePhp: number | null; payWays: boolean; details: boolean; plan: boolean; /** payment id → has a receipt */ payments: ReadonlyMap<string, boolean> };
const NOTHING_YET: AddLeft = { pricePhp: null, payWays: false, details: false, plan: false, payments: new Map() };

/** What the first press of an "Add a supplier" sheet already wrote. Null = not readable, so nothing more is written. */
async function whatTheAddLeft(eventId: string, eventVendorId: string, manualVendorId: string): Promise<AddLeft | null> {
  const supabase = await createClient();
  const [row, card, plan, payments, money] = await Promise.all([
    supabase.from('event_vendors').select('host_inclusions, covers_plan_groups').eq('event_id', eventId).eq('vendor_id', eventVendorId).maybeSingle(),
    contactCardHasPayWays(supabase, eventId, manualVendorId),
    supabase.from('event_vendor_payment_plan').select('plan_id').eq('event_id', eventId).eq('event_vendor_id', eventVendorId).maybeSingle(),
    supabase.from('event_vendor_payments').select('payment_id, proof_r2_key').eq('event_id', eventId).eq('vendor_id', eventVendorId),
    readOneBookingMoney(supabase, eventId, eventVendorId),
  ]);
  if (row.error || !row.data || card === null || plan.error || payments.error || !money.money_shown) return null;
  const some = (v: unknown) => Array.isArray(v) && v.length > 0;
  return {
    pricePhp: money.total_cost_php == null ? null : Number(money.total_cost_php),
    payWays: card,
    details: some(row.data.host_inclusions) || some(row.data.covers_plan_groups),
    plan: Boolean(plan.data),
    payments: new Map((payments.data ?? []).map((p) => [p.payment_id as string, p.proof_r2_key != null])),
  };
}

export async function addManualSupplier(
  formData: FormData,
): Promise<AddManualSupplierResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const category = formData.get('category');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    return { status: 'error', message: 'Missing event id' };
  }
  if (typeof category !== 'string' || category.length === 0) {
    return { status: 'error', message: 'Missing category' };
  }

  // 0 · HOW TO PAY THEM (owner 2026-11-13) — read BEFORE anything exists: a way that cannot be kept as typed (a QR
  //     that is not this event's own private object), or a plan with payments and nowhere to send them, refuses the
  //     add instead of saving a supplier without them.
  const payWays =
    formData.get(PAY_WAYS_PRESENT_FIELD) === '1'
      ? parsePostedPayWays(formData, (ref) => parseClientRef(ref, budgetPaymentProofPolicy(eventId)) != null)
      : null;
  if (payWays && !payWays.ok) return { status: 'error', message: payWays.message };
  if (payWays?.ok && payWaysNeeded(planPostsPayments(formData), payWays.ways)) {
    return { status: 'error', message: PAY_WAY_NEEDED_WORDS };
  }

  // 1 · The contact card. Owns the photo upload and re-asks the address rule,
  //     so an invalid address stops here — before anything exists.
  const created = await createManualVendor(formData);
  if (created.status !== 'ok') return created;

  // 2 · Attach it to the category the sheet was opened from.
  const attachFd = new FormData();
  attachFd.set('event_id', eventId);
  attachFd.set('manual_vendor_id', created.manualVendorId);
  attachFd.set('category', category);
  // The Suppliers-page row the add was opened from (validated in the attach).
  const rowKey = formData.get('category_key');
  if (typeof rowKey === 'string' && rowKey.length > 0) attachFd.set('category_key', rowKey);
  if (answersInPlace(formData)) attachFd.set(ANSWER_IN_PLACE_FIELD, '1');
  const sentId = formData.get(SENT_FIELD);
  if (typeof sentId === 'string') attachFd.set(SENT_FIELD, sentId);
  const attached = await attachManualVendorToCategory(attachFd);
  if (attached.status !== 'ok') return attached;

  const eventVendorId = attached.eventVendorId;
  const ok = (warning?: string): AddManualSupplierResult => ({
    status: 'ok',
    eventVendorId,
    manualVendorId: created.manualVendorId,
    ...(warning ? { warning } : {}),
  });

  // ── Past this line the supplier EXISTS. Nothing below may return an error.
  const warnings: string[] = [];

  // 3 · Price. `updateVendorCosts` throws; a throw here would surface as a
  //     failed add for a supplier that was created, so it is caught.
  //     v2 (owner 2026-11-13): the total is typed for every basis and goes through the same price-only write; Per
  //     guest / Per hour also save the guests / hours agreed (never read from the guest list or the schedule).
  const basis = parseSelfAddedBasis(formData.get(PRICE_BASIS_FIELD));
  const priceRaw = formData.get('total_cost_php');
  const priceNum = typeof priceRaw === 'string' ? Number(priceRaw.replace(/,/g, '')) : NaN;
  // 🧾 The same sheet a second time: what is there stays as it is, what is missing is written now.
  const there = created.again ? await whatTheAddLeft(eventId, eventVendorId, created.manualVendorId) : NOTHING_YET;
  if (!there) return { status: 'error', message: repeatWords({ state: 'unread' })! };
  if (there.pricePhp !== null && Number.isFinite(priceNum) && priceNum > 0 && Math.round(there.pricePhp * 100) !== Math.round(priceNum * 100)) {
    return { status: 'error', message: savedAlreadyAs(formatPhp(there.pricePhp)) };
  }
  const priced = there.pricePhp !== null;
  if (!priced && (basis === 'per_pax' || basis === 'per_hour')) {
    const kept = await saveSelfAddedPriceBasis(eventId, eventVendorId, basis, formData.get(AGREED_COUNT_FIELD));
    if (!kept.ok) warnings.push('how the price works');
  }
  if (!priced && Number.isFinite(priceNum) && priceNum > 0) {
    try {
      const costFd = new FormData();
      costFd.set('event_id', eventId);
      costFd.set('vendor_id', eventVendorId);
      costFd.set('total_cost_php', String(Math.round(priceNum * 100) / 100));
      // Price only — the sheet carries no transport, food or crew, and must not
      // reset them (see the price-only note in updateVendorCosts).
      costFd.set('price_only', '1');
      if (refusalWords(await updateVendorCosts(costFd))) warnings.push('the price');
    } catch {
      warnings.push('the price');
    }
  }

  // 3c · How to pay them — onto the contact card the couple owns (`event_manual_vendors.pay_ways`), under their own
  //      RLS, exactly where the record card writes them.
  //      Written by the pay-ways module, never here: this file writes the event's money, and a way to pay is inert
  //      (`the-payment-note-is-inert.test.ts`).
  if (!there.payWays && payWays?.ok && payWays.ways.length > 0) {
    const wrote = await writePayWaysToContactCard(await createClient(), eventId, created.manualVendorId, payWays.ways);
    if (!wrote) warnings.push('how to pay them');
  }

  // 4 · Services covered + inclusions, through the shipped host-authored path.
  const covers = formData.getAll('covers').filter((c): c is string => typeof c === 'string');
  const inclusions = formData.get('inclusions');
  if (!there.details && (covers.length > 0 || (typeof inclusions === 'string' && inclusions.trim().length > 0))) {
    try {
      const detailsFd = new FormData();
      detailsFd.set('event_id', eventId);
      detailsFd.set('vendor_id', eventVendorId);
      detailsFd.set('inclusions', typeof inclusions === 'string' ? inclusions : '');
      for (const c of covers) detailsFd.append('covers', c);
      detailsFd.set(DETAILS_START_FIELD, detailsStart({ inclusions: [], covers: [] }, {}));
      if (await updateHostServiceDetails(detailsFd)) warnings.push('what they cover');
    } catch {
      warnings.push('what they cover');
    }
  }

  // 5 · The payment plan. Skipped entirely when the sheet sent no rows — a
  //     couple who has not agreed terms yet must not be blocked from adding
  //     the supplier, and `buildCouplePaymentPlan` would refuse an empty set.
  //     ⚖ A row counts when it carries an amount or a day (2026-11-07). The add sheet starts with two NAMED lines
  //     ("Reservation", "Balance") and nothing else — left as they are, the couple agreed no terms here, and refusing
  //     them would greet a plain add with "every payment needs an amount".
  const planLabels = formData.getAll('plan_label');
  const filledAt = (k: string, i: number) => {
    const v = formData.getAll(k)[i];
    return typeof v === 'string' && v.trim().length > 0;
  };
  const hasPlanRows = planLabels.some(
    (l, i) => typeof l === 'string' && l.trim().length > 0 && (filledAt('plan_value', i) || filledAt('plan_anchor', i)),
  );
  let planSaved = there.plan;
  if (hasPlanRows && !planSaved) {
    try {
      const planFd = new FormData();
      planFd.set('event_id', eventId);
      planFd.set('vendor_id', eventVendorId);
      for (const k of ['plan_label', 'plan_value', 'plan_kind', 'plan_anchor', 'plan_days', 'plan_seq']) {
        for (const v of formData.getAll(k)) planFd.append(k, typeof v === 'string' ? v : '');
      }
      await saveSelfAddedPaymentPlan(planFd);
      planSaved = true;
    } catch (e) {
      // 🔑 THIS ONE CARRIES ITS REASON. A plan is refused for a reason the
      // couple can act on — "your payments add up to ₱60,000 of ₱80,000" —
      // and swallowing that into a generic "the payment plan" would hide the
      // only sentence that tells them what to fix.
      const msg = e instanceof Error ? e.message : '';
      warnings.push(msg && !msg.startsWith('An error occurred') ? msg : 'the payment plan');
    }
  }

  // 5b · "ALREADY PAID" (makers-match § 1, owner 2026-11-07). Each ticked line is logged as the SAME
  //      `event_vendor_payments` row the workspace's `logPayment` writes — amount · paid_at · proof_r2_key ·
  //      schedule_instance_seq — on the instalment the plan just saved it as (`paidAtAddPayments`; the amount is the
  //      saved instalment's, read back by seq). No new column. A self-added supplier is off-platform, so `logPayment`'s
  //      first-payment door and handshake gate (both about Setnayan suppliers) do not apply. Under the couple's own RLS.
  //      The receipt is optional evidence: one that cannot be stored costs the receipt, never the payment.
  let paid: Array<PaidAtAdd & { withProof: boolean }> | undefined;
  const ticked = formData.getAll(PLAN_PAID_FIELD).some((v) => v === '1');
  if (ticked && !planSaved) {
    warnings.push('the payments you marked paid (the plan did not save, so there was no payment to mark)');
  } else if (ticked) {
    try {
      const supabase = await createClient();
      const { data: planRow, error: planErr } = await supabase
        .from('event_vendor_payment_plan')
        .select('instances_json')
        .eq('event_id', eventId)
        .eq('event_vendor_id', eventVendorId)
        .maybeSingle();
      if (planErr) throw new Error(planErr.message);
      const lines = paidAtAddPayments({
        labels: planLabels,
        values: formData.getAll('plan_value'),
        seqs: formData.getAll('plan_seq'),
        paid: formData.getAll(PLAN_PAID_FIELD),
        instances: (planRow as { instances_json?: unknown } | null)?.instances_json,
      });
      const today = manilaTodayIso();
      const logged: Array<PaidAtAdd & { withProof: boolean }> = [];
      let proofLost = false;
      await tellIfThisBookingIsAPlace(eventVendorId);
      for (const line of lines) {
        const paymentId = sentRowId({ kind: 'own_supplier_payment', userId: created.userId, place: eventId, form: formData, part: line.seq });
        if (paymentId && there.payments.has(paymentId)) {
          logged.push({ ...line, withProof: there.payments.get(paymentId)! });
          continue;
        }
        let proofR2Key: string | null = null;
        const file = formData.get(planProofField(line.index));
        if (file && typeof file !== 'string' && file.size > 0) {
          const up = await uploadDepositProof(eventId, file);
          if (up.ok && parseClientRef(up.ref, budgetPaymentProofPolicy(eventId))) proofR2Key = up.ref;
          else proofLost = true;
        }
        const { error: payErr } = await supabase.from('event_vendor_payments').insert({
          ...(paymentId ? { payment_id: paymentId } : {}),
          event_id: eventId,
          vendor_id: eventVendorId,
          line_item_id: null,
          amount_php: line.amountPhp,
          paid_at: today,
          method: null,
          reference: null,
          notes: null,
          proof_r2_key: proofR2Key,
          schedule_instance_seq: line.seq,
        });
        // The same line from the same sheet, written a moment ago by its first press.
        if (payErr && !(paymentId && isTheSameRow(payErr, 'event_vendor_payments'))) throw new Error(payErr.message);
        logged.push({ ...line, withProof: proofR2Key != null });
      }
      paid = logged;
      if (proofLost) warnings.push('a payment proof (the payment itself is logged)');
      if (lines.length < formData.getAll(PLAN_PAID_FIELD).filter((v) => v === '1').length) {
        warnings.push('a payment you marked paid that has no amount in the plan');
      }
    } catch {
      warnings.push('the payments you marked paid');
    }
  }

  // 6 · THE FEE-LEAK CHECK, inside the same call (build status 2026-10-08 C.3 —
  //     no second request). A name, or a price within the owner's 10 %, that
  //     matches a quote this event already received in the category stamps the
  //     record with that shop (`lib/manual-add-leak.server.ts`). "Not them?"
  //     (`name_dismissed`) turns the name half off — owner 2026-10-12: a
  //     dismissed match does not count. Never seen by the couple and never an
  //     error to them (owner 2026-10-12: couples are not told about the fee).
  {
    const supabase = await createClient();
    const typedName = formData.get('business_name');
    await stampManualLeakMatch(supabase, createAdminClient(), {
      eventId,
      manualVendorId: created.manualVendorId,
      category,
      typedName: typeof typedName === 'string' ? typedName : '',
      typedPricePhp: Number.isFinite(priceNum) && priceNum > 0 ? priceNum : null,
      nameDismissed: formData.get('name_dismissed') === '1',
    });
  }

  // 7 · THEIR LINK, ALWAYS, in the same press. Owner 2026-10-30, verbatim: *"no need to wait to create link. create an
  //     automatic link"* — a supplier the couple adds has their claim link from the moment they exist, nobody presses
  //     anything. `createManualVendorInvite` is the shipped, idempotent writer (one live link per supplier, the
  //     `vendor_invites_live_unique` index); a link that could not be made is not a failed add — the record card makes
  //     it the first time it opens, and says so in place if it still cannot. `with_link` now only decides whether the
  //     link rides back on this answer (the walk's step 4 and the add sheet's saved step draw it at once).
  let invite: SupplierInviteView | undefined;
  {
    const link = await createManualVendorInvite({ eventId, vendorId: eventVendorId });
    if (formData.get('with_link') === '1') invite = link.ok ? { url: link.url, qrSvg: link.qrSvg } : null;
  }

  // The walk draws its own answer (`answer_in_place`) and refreshes once,
  // behind the link step — so no whole-page render rides back on this call.
  if (!answersInPlace(formData)) {
    revalidatePath(`/dashboard/${eventId}`, 'layout');
    revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  }

  const withLink = (r: AddManualSupplierResult): AddManualSupplierResult =>
    r.status === 'ok'
      ? { ...r, ...(invite !== undefined ? { invite } : {}), ...(paid && paid.length > 0 ? { paid } : {}) }
      : r;
  if (warnings.length === 0) return withLink(ok(created.again === 'partly' ? repeatWords({ state: 'partly' })! : undefined));
  return withLink(
    ok(`Added — but we could not save ${warnings.join(' and ')}. Open their page to finish.`),
  );
}

// ============================================================================
// locateAddressPin (2026-09-20) — address text → a point on the map.
//
// Owner asked for an "Address Pin", not an address. This is the geocoding half:
// the couple types a street, this returns the coordinates the map centres on,
// and they drag the crosshair to correct it.
//
// ⚖ A SIBLING OF `locateShopAddress` (app/open-shop/city-actions.ts), NOT a
// second geocoder. Both are four lines around `geocodeAddressWithCity`, which
// owns the Nominatim call, the PH country filter and the 1-req/sec courtesy.
// They are separate only because that one is named for a shop's HQ and
// returns a city for the shop form; importing it into a couple's venue field
// would put "shop" in the couple's call stack for no gain.
//
// Auth: signed-in only. It reads no row and writes nothing — it is a proxy to
// a public geocoder that exists so the browser does not call OpenStreetMap
// directly with our User-Agent.
// ============================================================================

export type AddressPinResult = { lat: number; lng: number; label: string } | null;

export async function locateAddressPin(query: string): Promise<AddressPinResult> {
  if (typeof query !== 'string' || query.trim().length < 3) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const r = await geocodeAddressWithCity(query);
  if (!r) return null;
  return { lat: r.latitude, lng: r.longitude, label: r.displayName };
}

// ============================================================================
// THE SELF-ADDED CARD ON "YOUR TEAM" (2026-09-21)
//
// Owner: tapping the card of a supplier the couple added themselves opens the
// DETAILS — "with this we have the power to update [and] improve the purchase
// details for that vendor" — until there is a real vendor, at which point the
// card goes back to opening the vendor–user connection. And a [Connect] button
// that "give[s] the vendor a portal to connect this to their new account".
//
// Three actions below, and none of them is a new writer:
//   · loadSelfAddedSupplier  — READ, to pre-fill the same one-screen sheet.
//   · updateSelfAddedSupplier — COMPOSES the writers that already exist.
//   · readSupplierInvite     — READ-ONLY lookup of an existing claim link.
// ============================================================================

/**
 * The card sheet's "Also covers" list — the Suppliers page's own rows for this
 * event (`readCoverCatalog`: the same `buildShortlistFolders` call the page
 * draws them with). READ-ONLY; owner 2026-10-20, "we do not have the
 * categories synced properly". `{ ok: false }` is said in the sheet, never
 * shown as an empty list.
 */
export async function loadCoverCatalog(eventId: string): Promise<CoverCatalogRead> {
  return readCoverCatalog(eventId);
}

export type SelfAddedSupplierPrefill = {
  vendorId: string;
  category: string;
  name: string;
  contactPerson: string;
  contactNumber: string;
  address: string;
  pin: { lat: number; lng: number } | null;
  covers: string[];
  /** The row the card is drawn under (`homeTileForRow`) — finer than `category` for a moved supplier. */
  homeTile?: string | null;
  /** Booked as every list says it, a payment logged to them included. */
  booked?: boolean;
  /** They claimed the couple's link and wait for Approve (#6709). */
  claimAsk?: boolean;
  inclusions: string;
  /** The HEADLINE price the couple edits — see the note where it is read. */
  price: string;
  /** How the price works (owner-approved 2026-11-13) — One price unless the record says per guest / per hour. */
  basis?: SelfAddedBasis;
  /** The guests / hours agreed when the basis is per guest / per hour; '' otherwise (v2). */
  agreedCount?: string;
  /** The plan's payments as stored: what a save of this sheet is worked out over (`lib/record-save.ts`). */
  planStored?: unknown;
  planRows: EditablePlanRow[];
  /** A plan row EXISTS — so an empty `planRows` means "saved with no payments",
   *  not "no plan yet" (which opens on the 50/50 starter). */
  planSaved?: boolean;
  /**
   * THE RECORD CARD'S DATED ROWS (2026-10-29). What "after you book" counts from and the event date — so each stored
   * rule opens as the day it falls on, and a typed day posts back as the rule that lands on it
   * (`lib/record-card-plan.ts`). Absent (an older caller) → the card draws the plan as it is and can still save it.
   */
  planDates?: PlanDates;
  /** Each plan row's stored `seq`, in `planRows` order — posted back so a payment stays on its instalment. */
  planSeqs?: Array<number | null>;
  /** Instalments the money logged (and not refused) covers — the card keeps them as they are. */
  settledSeqs?: number[];
  /** What each instalment already holds, in pesos: a part-paid one never goes under it. */
  heldPhp?: Record<number, number>;
  /** The newest plan a price change replaced (`replot_history`) — "Price changed ₱A → ₱B · plan updated". */
  lastReplot?: { fromPhp: number; toPhp: number; at: string } | null;
  /** How to pay them. `null` = the read was refused — said on the card, never drawn as "none added". */
  payWays?: PayWayView[] | null;
};

export type LoadSelfAddedSupplierResult =
  | { status: 'ok'; prefill: SelfAddedSupplierPrefill }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

export async function loadSelfAddedSupplier(
  eventId: string,
  vendorId: string,
): Promise<LoadSelfAddedSupplierResult> {
  if (typeof eventId !== 'string' || !eventId || typeof vendorId !== 'string' || !vendorId) {
    return { status: 'error', message: 'Invalid input' };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // Under the couple's own RLS — the read is the ownership check.
  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const { data: evRow, error: evErr } = await supabase
    .from('event_vendors')
    .select(
      `vendor_id, status, category, vendor_name, host_inclusions, covers_plan_groups, category_key, manual_vendor_id, marketplace_vendor_id, pricing_basis, pax_quote_base, agreed_hours, ${BOOKED_BY_PAYMENT_EMBED}`,
    )
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();
  const ev = evRow
    ? { ...evRow, ...(await readOneBookingMoney(supabase, eventId, vendorId)) }
    : evRow;
  if (evErr) return { status: 'error', message: evErr.message };
  if (!ev) return { status: 'error', message: 'Supplier not found.' };
  const row = ev as {
    vendor_id: string;
    category: string | null;
    vendor_name: string | null;
    total_cost_php: number | string | null;
    host_inclusions: string[] | null;
    covers_plan_groups: string[] | null;
    category_key: string | null;
    manual_vendor_id: string | null;
    marketplace_vendor_id: string | null;
    pricing_basis: string | null;
    pax_quote_base: number | string | null;
    agreed_hours: number | string | null;
  };
  // Once they have an account, the card opens the vendor–user connection
  // instead — their details are theirs to publish, not the couple's to edit.
  if (row.marketplace_vendor_id) {
    return { status: 'error', message: 'This supplier is on Setnayan now — open their page instead.' };
  }

  const [manualRes, planRes, claimAsk, eventRes, paidRes, waysRes] = await Promise.all([
    row.manual_vendor_id
      ? supabase
          .from('event_manual_vendors')
          .select('business_name, contact_person, contact_number, address, address_latitude, address_longitude')
          .eq('manual_vendor_id', row.manual_vendor_id)
          .eq('event_id', eventId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('event_vendor_payment_plan')
      .select('instances_json, is_default_seeded, on_lock_anchor_date, replot_history')
      .eq('event_id', eventId)
      .eq('event_vendor_id', vendorId)
      .maybeSingle(),
    hasClaimAsk(supabase, eventId, vendorId),
    supabase.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle(),
    // What the money covers (the re-plot's own reading, `planMoney`). Nobody can refuse a payment to them: no account.
    supabase
      .from('event_vendor_payments')
      .select(PLAN_PAYMENT_COLUMNS)
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId),
    readPayWaysForRecord(supabase, eventId, row.manual_vendor_id),
  ]);
  // A refused read is not an empty supplier: pre-filling blanks over a real
  // contact card would invite the couple to "save" their data away.
  if (manualRes.error) return { status: 'error', message: manualRes.error.message };
  if (planRes.error) return { status: 'error', message: planRes.error.message };
  // A refused read of the payments would draw a paid instalment as editable — refuse the open instead.
  if (paidRes.error) return { status: 'error', message: paidRes.error.message };
  const planRow = (planRes.data ?? null) as {
    instances_json?: unknown;
    is_default_seeded?: boolean | null;
    on_lock_anchor_date?: string | null;
    replot_history?: unknown;
  } | null;
  const m = (manualRes.data ?? null) as {
    business_name: string | null;
    contact_person: string | null;
    contact_number: string | null;
    address: string | null;
    address_latitude: number | string | null;
    address_longitude: number | string | null;
  } | null;

  const storedPlan = Array.isArray(planRow?.instances_json) ? (planRow.instances_json as { seq: number; amount_php: number | null }[]) : [];
  const money = planMoney(storedPlan, ((paidRes.data ?? []) as unknown as PlanPaymentRow[]).map((p) => planPaymentOf(p, null)));

  const lat = m?.address_latitude == null ? NaN : Number(m.address_latitude);
  const lng = m?.address_longitude == null ? NaN : Number(m.address_longitude);

  // ⚖ THE HEADLINE, NOT THE AGREED TOTAL NOW. This value pre-fills the field
  // the couple EDITS and that `updateVendorCosts` writes back as the headline.
  // Pre-filling `agreedTotalNow` (headline + accepted change lines) would, on
  // save, fold the changes INTO the headline and count them twice. A
  // self-added supplier has no account to raise a change order, so the two
  // are equal today; the distinction is what keeps it right if that changes.
  const price =
    row.total_cost_php == null || !Number.isFinite(Number(row.total_cost_php))
      ? ''
      : String(Number(row.total_cost_php));

  return {
    status: 'ok',
    prefill: {
      vendorId: row.vendor_id,
      category: row.category ?? '',
      booked: isBookedStatus(withEmbeddedPayments([evRow as unknown as BookedByPaymentRow])[0]!.status),
      name: (m?.business_name ?? row.vendor_name ?? '').trim(),
      contactPerson: m?.contact_person ?? '',
      contactNumber: m?.contact_number ?? '',
      address: m?.address ?? '',
      pin: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
      covers: Array.isArray(row.covers_plan_groups) ? row.covers_plan_groups : [],
      homeTile: homeTileForRow({ category: row.category ?? '', category_key: row.category_key }),
      claimAsk,
      inclusions: Array.isArray(row.host_inclusions) ? row.host_inclusions.join('\n') : '',
      price,
      basis: basisFromColumn(row.pricing_basis),
      agreedCount: (() => {
        const n = agreedCountFromRow(basisFromColumn(row.pricing_basis), row);
        return n == null ? '' : String(n);
      })(),
      // The lock's own 50/50 estimate comes back as its rule (on lock · 14 days
      // before), not as two blank-dated rows every later save would refuse.
      planStored: planRow?.instances_json ?? null,
      planRows: planInstancesToRows(planRow?.instances_json, { defaultSeeded: planRow?.is_default_seeded === true }),
      planSaved: planRes.data != null,
      planDates: {
        lockIso: onLockAnchorIso(planRow?.on_lock_anchor_date, manilaTodayIso()),
        eventIso: eventRes.error ? null : knownEventDay((eventRes.data as { event_date: string | null } | null)?.event_date, (eventRes.data as { event_date_precision: string | null } | null)?.event_date_precision),
        dayToCome: Boolean((eventRes.data as { event_date: string | null } | null)?.event_date),
      },
      planSeqs: planInstanceSeqs(planRow?.instances_json),
      settledSeqs: money.coveredSeqs,
      heldPhp: money.heldPhp,
      lastReplot: lastPlanReplot(planRow?.replot_history),
      payWays: waysRes.status === 'ok' ? waysRes.ways : null,
    },
  };
}

export type UpdateSelfAddedSupplierResult =
  /** `warning` = some of it did not save. `note` = it did, over a change made on another screen. `next` = what the open sheet starts from now, `now` = the record as it stands. */
  | { status: 'ok'; warning?: string; note?: string; next?: { base: string; opened: string }; now?: SelfAddedSupplierPrefill }
  | { status: 'not_signed_in' }
  | { status: 'error'; message: string };

/**
 * Save the Details sheet for an EXISTING self-added supplier.
 *
 * Composes the same writers `addManualSupplier` does, in the same order, and
 * with the same honesty about partial failure — the difference is that the
 * supplier already exists, so the FIRST step (the contact card, which enforces
 * the venue-address rule) is the gate: if it refuses, nothing else is written
 * and the couple sees the reason. Past it, a later failure is reported as what
 * did not save, never as "nothing saved".
 *
 * Price goes through `updateVendorCosts` with `price_only`, so editing the
 * price here cannot reset transport, food or crew set on the workspace.
 */
export async function updateSelfAddedSupplier(
  formData: FormData,
): Promise<UpdateSelfAddedSupplierResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || !eventId || typeof vendorId !== 'string' || !vendorId) {
    return { status: 'error', message: 'Invalid input' };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // 🔀 TWO HOSTS, ONE RECORD (`lib/record-save.ts`): the sheet says what it started from, and only what was changed on it
  // is written. A sheet from before that would put every old value back: it is told to reload, and nothing is written.
  const start = recordStart(formData);
  if (!start) return { status: 'error', message: SHEET_RELOAD };
  const standing = await loadSelfAddedSupplier(eventId, vendorId);
  if (standing.status !== 'ok') return standing;
  const now = standing.prefill;
  const { write, basis, lines } = recordWork(start, formData, now);

  // 1 · The contact card — name, contact, address, pin. It throws the
  //     couple-facing sentence on a bad address, before anything is written.
  try {
    const cardFd = new FormData();
    for (const [k, v] of formData) if (k !== CARD_BASE_FIELD && k !== CARD_OPENED_FIELD) cardFd.append(k, v);
    for (const k of ['business_name', 'contact_person', 'contact_number', ...PLACE_BOXES]) cardFd.set(`${k}_was`, start.base[k]?.[0] ?? '');
    if (!PLACE_BOXES.some((k) => (start.base[k]?.[0] ?? '') !== String(formData.get(k) ?? ''))) {
      // The place was not touched: it is asked about as it stands, and not written.
      for (const k of ['address', 'address_was']) cardFd.set(k, now.address);
    }
    cardFd.set(PAY_WAYS_START_FIELD, JSON.stringify({ was: start.opened.payWays ?? [], base: start.base }));
    const refusal = await saveSelfAddedServiceCard(cardFd);
    if (refusal) return refusal;
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    return { status: 'error', message: msg || 'Could not save their details.' };
  }

  /** What did not save, and — when it has one the couple can act on — why. */
  const warnings: Array<{ what: string; why?: string }> = [];
  /** The boxes of a part that did not save: the next press still counts them as changed. */
  const unsaved: string[] = [];
  const failed = (what: string, boxes: readonly string[], why?: string) => {
    warnings.push({ what, ...(why ? { why } : {}) });
    unsaved.push(...boxes);
  };

  await tellIfThisBookingIsAPlace(vendorId);
  // 2 · The booking's own name, which is what the bench card prints.
  const name = formData.get('business_name');
  if (write.name && typeof name === 'string' && name.trim().length > 0) {
    const { error } = await supabase
      .from('event_vendors')
      .update({ vendor_name: name.trim().slice(0, 128) })
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .is('marketplace_vendor_id', null);
    if (error) failed('the name on your suppliers list', ['business_name']);
  }

  // 3 · Price — price-only, so nothing else on the row moves.
  //     🧾 How the price works (v2, owner 2026-11-13): the total is typed for every basis and written here as it always
  //     was; Per guest / Per hour also save the guests / hours agreed, One price clears them. The guests agreed go in
  //     AFTER the total: a new total starts the count over from the guest list (`updateVendorCosts`).
  if (write.price) {
    try {
      const costFd = new FormData();
      costFd.set('event_id', eventId);
      costFd.set('vendor_id', vendorId);
      const p = formData.get('total_cost_php');
      costFd.set('total_cost_php', typeof p === 'string' ? p.replace(/,/g, '') : '');
      costFd.set('price_only', '1');
      if (refusalWords(await updateVendorCosts(costFd))) failed('the price', ['total_cost_php']);
    } catch {
      failed('the price', ['total_cost_php']);
    }
  }
  const way = basis ? parseSelfAddedBasis(basis.way) : null;
  if (basis && way) {
    const priced = await saveSelfAddedPriceBasis(eventId, vendorId, way, basis.count);
    if (!priced.ok) failed('how the price works', [PRICE_BASIS_FIELD, AGREED_COUNT_FIELD]);
  }

  // 3b · THE PRICE CHECK (owner 2026-10-10: "10% allowance +-"). The record
  //      sheet is where the couple types the price they agreed; a price within
  //      the tolerance of a quote this event already received in the category
  //      stamps the record with that shop. Name half off: a renamed record is not
  //      the couple saying who they meant. Silent to the couple, never an error.
  {
    const p = write.price ? formData.get('total_cost_php') : now.price;
    const priced = typeof p === 'string' ? Number(p.replace(/,/g, '')) : NaN;
    if (Number.isFinite(priced) && priced > 0) {
      const { data: rec } = await supabase
        .from('event_vendors')
        .select('manual_vendor_id, category, vendor_name')
        .eq('event_id', eventId)
        .eq('vendor_id', vendorId)
        .is('marketplace_vendor_id', null)
        .maybeSingle();
      const r = rec as { manual_vendor_id: string | null; category: string | null; vendor_name: string | null } | null;
      if (r?.manual_vendor_id && r.category) {
        await stampManualLeakMatch(supabase, createAdminClient(), {
          eventId,
          manualVendorId: r.manual_vendor_id,
          category: r.category,
          typedName: r.vendor_name ?? '',
          typedPricePhp: priced,
          nameDismissed: true,
        });
      }
    }
  }

  // 4 · Services covered + inclusions.
  if (write.details) {
    try {
      const detailsFd = new FormData();
      detailsFd.set('event_id', eventId);
      detailsFd.set('vendor_id', vendorId);
      const inc = formData.get('inclusions');
      detailsFd.set('inclusions', typeof inc === 'string' ? inc : '');
      for (const c of formData.getAll('covers')) {
        if (typeof c === 'string') detailsFd.append('covers', c);
      }
      detailsFd.set(DETAILS_START_FIELD, detailsStart({ inclusions: typedLines(start.opened.inclusions), covers: start.opened.covers }, start.base));
      if (await updateHostServiceDetails(detailsFd)) failed('what they cover', DETAIL_BOXES);
    } catch {
      failed('what they cover', DETAIL_BOXES);
    }
  }

  // 5 · The payment plan — saved as typed, INCLUDING typed down to none.
  //     🔴 A plan whose payments were all removed used to skip this step and
  //     report "saved" while the OLD plan stayed (and came back on the next
  //     open). `planSaveStep` tells an untouched form from an emptied one by
  //     the editor's own presence; `saveSelfAddedPaymentPlan` writes the
  //     emptied plan as no payments.
  //     ⚖ AFTER the price (step 3): the plan is checked against the price
  //     typed in this same save, never the one it replaces.
  const planStep = planSaveStep({
    editorPresent: formData.get(PLAN_PRESENT_FIELD) === '1',
    postedLabels: formData.getAll('plan_label'),
    postedValues: formData.getAll('plan_value'),
  });
  if (write.plan && planStep !== 'skip') {
    try {
      const planFd = new FormData();
      planFd.set('event_id', eventId);
      planFd.set('vendor_id', vendorId);
      for (const k of [PLAN_PRESENT_FIELD, PLAN_EDITED_FIELD, ...PLAN_BOXES]) {
        for (const v of formData.getAll(k)) planFd.append(k, typeof v === 'string' ? v : '');
      }
      planFd.set(PLAN_START_FIELD, JSON.stringify(planStartOf(start.opened)));
      planFd.set('plan_over', JSON.stringify(planStartOf(now)));
      planFd.set('plan_sheet_total', String(formData.get('total_cost_php') ?? '').replace(/,/g, ''));
      const { apart } = await saveSelfAddedPaymentPlan(planFd);
      if (apart) lines.push(apart);
    } catch (e) {
      // The plan's own refusal ("₱60,000 of ₱80,000") is the only sentence
      // that says what to fix, so it is passed through as the WHY, after
      // naming what did not save.
      const msg = e instanceof Error ? e.message : '';
      failed('the payment plan', PLAN_BOXES, msg && !msg.startsWith('An error occurred') ? msg : undefined);
    }
  }

  revalidatePath(`/dashboard/${eventId}`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  const said = [partialSaveSentence(warnings), warnings.length > 0 ? null : lines.length > 0 ? 'Saved.' : null, ...lines].filter(Boolean).join(' ');
  if (!said) return { status: 'ok' };
  // The sheet stays open on that sentence, so the next press starts from what was just saved.
  const after = await loadSelfAddedSupplier(eventId, vendorId);
  const next = nextRecordStart(start, formData, unsaved, after.status === 'ok' ? after.prefill : now);
  return warnings.length > 0 ? { status: 'ok', warning: said, next } : { status: 'ok', note: said, next, ...(after.status === 'ok' ? { now: after.prefill } : {}) };
}

export type SupplierInviteView = {
  url: string;
  qrSvg: string;
  /** 📶 Where the link stands, when the writer read it (`ManualVendorInviteResult.status`). */
  status?: SupplierInviteStatus | null;
} | null;

/**
 * The supplier's existing claim link, if there is one — READ ONLY.
 *
 * ⚠ Opening [Connect] must never create a row by itself. `createManualVendorInvite`
 * mints one (idempotently), which is right when the couple presses "Create
 * link" and wrong when they merely looked. So the panel opens on this read and
 * offers the write as a deliberate button.
 */
export async function readSupplierInvite(
  eventId: string,
  vendorId: string,
): Promise<SupplierInviteView> {
  if (typeof eventId !== 'string' || !eventId || typeof vendorId !== 'string' || !vendorId) {
    return null;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  // Ownership under the couple's RLS, and the one account question.
  const { data: row, error: rowErr } = await supabase
    .from('event_vendors')
    .select('vendor_id, marketplace_vendor_id')
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();
  if (rowErr) {
    // Recorded, not swallowed. Returning null here makes the panel offer
    // "Create their link" — safe only because that writer is idempotent and
    // returns the existing link — so the reason must be visible somewhere.
    console.error(
      `[readSupplierInvite] could not read vendor_id=${vendorId} event_id=${eventId}:`,
      rowErr.message,
    );
    return null;
  }
  if (!row || !canInviteSupplier(row)) return null;
  const invite = await fetchActiveAutoShareInvite(supabase, vendorId);
  if (!invite || invite.status !== 'pending') return null;
  const url = buildClaimUrl(invite.claim_token);
  return { url, qrSvg: await renderUrlQrSvg(url) };
}
