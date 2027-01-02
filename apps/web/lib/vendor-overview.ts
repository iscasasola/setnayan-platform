import { reportAbout } from '@/lib/force-majeure';
import { readListedPlaces } from '@/lib/shop-places.server';
import { shopPlaceNames } from '@/lib/shop-places';
import { routes } from '@/lib/routes';
import { reportSaid } from '@/lib/booking-report';
import type { NewDayHolds } from '@/lib/new-day-holds';
import 'server-only';

import { knownEventDate, lastPossibleEventDay } from './event-date-words';
import { askedCountOf } from '@/lib/guest-count-given';
import { eventsWithNoCountGiven } from '@/lib/guest-count-given.server';
import { isNewInquiry } from '@/lib/new-inquiry';
import { readAskedPackages, type AskedPackage } from '@/lib/booked-packages';
import { bookedThisMonthCount } from '@/lib/booked-this-month';
import { shopCountSinceMs } from '@/lib/shop-count-window';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { readAskedServiceNames } from '@/lib/supplier-event-lines.server';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { budgetPaymentProofPolicy } from '@/lib/r2-client-ref';
import { depositProofDisplayUrl } from '@/lib/deposit-proof.server';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { fetchVendorThreadsDetailed } from '@/lib/chat';
import { shortenGeneratedBody } from '@/lib/conversation-list';
import { fetchReviewsForVendorWithCouple, shownCoupleName } from '@/lib/reviews';
import { fetchVendorContracts } from '@/lib/contracts';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';
// 🔒 EVERY DOOR ONTO A CUSTOMER CARD NAMES ITS SECTION. A bare
// /vendor-dashboard/clients/<id> is a CHAT landing since #5614, so "open the
// customer card" and "open the chat" are the same URL unless `?tab=` is there.
import {
  customerCardHref,
  upcomingScheduleDoor,
  supplierChatHref,
} from '@/lib/upcoming-schedule-door';
import { resolveRegion } from '@/lib/region-source';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  buildInquiryCard,
  type InquiryWhatsNewCard,
} from '@/lib/vendor-overview-inquiry-card';
import {
  lockAskPhase,
  meetingAskPhase,
  needsCompletionMark,
  reviewNeedsReply,
  threadOwesReply,
  isSystemLine,
} from '@/lib/answers-desk';
import { resolveAppointmentLabel, type AppointmentKind } from '@/lib/appointments';
import { displayServiceLabel } from '@/lib/vendors';
import { computeMonthlySubtotals, fetchVendorLedgerEarnings } from '@/lib/vendor-earnings';
import { buildPaydayTimeline, manilaTodayIso } from '@/lib/vendor-cashflow';
import { readVendorPaydayInstallments } from '@/lib/vendor-payday-read';
import { readInChunks } from '@/lib/read-all-pages';
import { recordedDepositPhp } from '@/lib/paid-to-vendor';
import {
  readDeclinedDepositIds,
  readBookingsAwaitingCompletion,
  readDateChangeAsks,
  readBookingEndAsks,
  readChangeOrderAsks,
  readOpenReports,
  readOpenDeliveryReports,
  readDeletionRequests,
  readLaterPaymentsAwaiting,
  readDepositsAwaitingAcknowledgement,
  readLockAgreementRequests,
} from '@/lib/vendor-overview-desk-reads';

/**
 * vendor-overview.ts — the server-side data assembly for the vendor dashboard
 * Overview (/vendor-dashboard root · the finalized 6-menu-shell prototype).
 *
 * The prototype's Overview is a DECISION SURFACE — "what needs you today" — not
 * a stat board. Three live streams feed it:
 *
 *   1. WHAT'S NEW — THE ANSWERS DESK. Every answer this shop owes anybody, one
 *      list across all their celebrations, OLDEST WAITING FIRST with the age on
 *      the row. Each card is one thing to answer, and — the 2026-08-27 delta —
 *      the answer is given ON the row wherever the answer works:
 *        · New inquiry (pending chat thread) — Accept (free) or Decline.
 *        · Booking ask — the couple asked; agree or turn it down. Past its
 *          7-day deadline it becomes a closed line that keeps its place.
 *        · A celebration you were paid for is being removed — agree or hold.
 *        · Downpayment recorded — confirm it.
 *        · An unanswered review AT ANY RATING, with the reply box on the card.
 *        · Delivery delay flagged — a judgement, so a sentence and a way in.
 *        · A reply owed in an accepted conversation.
 *        · A meeting time the couple proposed.
 *        · A quote, and a contract, written and never sent.
 *   2. ONGOING     — the vendor's open tasks: unanswered inquiries and booking
 *        asks. (Draft contracts moved INTO the feed — one thing, one list.)
 *   3. UPCOMING    — the next booked events by date (`fetchVendorRoomEvents`:
 *        the pool, plus agreed-lock and claimed Locked-QR bookings — SUP-8).
 *
 * DATA-SOURCE HONESTY (per the build brief — never invent a number):
 *   · Inquiries / reviews / contracts / handovers / schedule-pool bookings are
 *     all read under the vendor's OWN session RLS (fail-soft helpers).
 *   · Lock requests + the place/category enrichment on booked events read
 *     event_vendors / events via the admin client, SCOPED to this vendor's own
 *     `vendor_profile_id`. event_vendors carries couple-only RLS, so the
 *     vendor's session can't see it directly — this mirrors the exact pattern
 *     already used by fetchVendorPoolBookings + the clients/[eventId] brief.
 *   · When a stream has no rows the section renders its own empty/zero state;
 *     nothing is fabricated.
 */

/** A single card in the "What's new" decision feed. */
export type WhatsNewCard =
  // Pre-accept inquiry — masked by construction (no couple identity, no
  // `eventName`); see `vendor-overview-inquiry-card.ts`.
  | InquiryWhatsNewCard
  // PR-H step 2 — the couple ASKED, the supplier has not answered. Its own kind
  // on purpose: the 'lock' card below is step 5 (confirm the DEPOSIT, keyed on
  // payment proof) and overloading it would put two different questions, at two
  // different rungs, behind one button.
  | {
      kind: 'lock_request';
      id: string;
      eventId: string;
      eventVendorId: string;
      /**
       * WHO IS ASKING — `events.display_name`, admin-scoped via
       * `fetchEventMeta`. "A couple" only when the event has no name (owner
       * 2026-09-19: the asker shows their full detail, never a stand-in).
       */
      coupleName: string;
      eventDate: string | null;
      requestedAt: string;
      /** Materialized on the row by the guard trigger — shown AND enforced. */
      expiresAt: string | null;
      /** The package they asked for, with its total; absent = this supplier alone. */
      askedPackage?: Pick<AskedPackage, 'name' | 'totalPhp'> | null;
      /**
       * 💬 The conversation with this couple, when one exists — from the threads the desk already read (no query
       * of its own). Today's Next card draws "Chat" only with it (simpler supplier dashboard 2026-10-14).
       */
      threadId?: string | null;
    }
  /*
    The couple wants to REMOVE a celebration this supplier was paid for, and
    only the supplier can release it (owner 2026-08-21). Its own kind: the
    lock_request card above asks "will you take this booking?", this one asks
    "may this booking's celebration be erased?" — opposite direction, and the
    consequences of a mistaken tap are not symmetric.
  */
  | {
      kind: 'delete_request';
      id: string;
      eventId: string;
      eventVendorId: string;
      eventDate: string | null;
      requestedAt: string;
      /** WHO is asking — `events.display_name` from the same meta read (Today's row: "Cancel request · <name>"). */
      coupleName?: string;
    }
  /*
    🗓 A COUPLE ASKS TO MOVE THEIR DATE, AND IT CLASHES WITH THIS SHOP'S
    CALENDAR (owner 2026-10-01, "A CLASHING DATE GOES TO THE SUPPLIER IN
    CONFLICT"). Two answers: Move to <date> · Unlock my service. Its own kind:
    it is neither "will you take this booking?" nor "may it be erased?" — it
    moves (or releases) a booking the shop already holds, on a 3-day deadline
    after which the couple may release it themselves.
  */
  | {
      kind: 'date_change';
      id: string;
      eventId: string;
      /** The booked row the answer is given on (a package answers as one). */
      eventVendorId: string;
      coupleName: string;
      fromDate: string | null;
      fromPrecision: 'day' | 'month' | 'year';
      proposedDate: string;
      proposedPrecision: 'day' | 'month' | 'year';
      askedAt: string;
      dueAt: string;
      /** What the shop already has that day; read on the client's Details only (`client-day-answers.server`). Null = unread. */
      newDayHolds?: NewDayHolds | null;
    }
  | {
      kind: 'lock';
      id: string;
      eventId: string;
      eventVendorId: string;
      coupleName: string;
      eventDate: string | null;
      /** Vendor-visible deposit proof URL, when the couple attached one. */
      proofUrl: string | null;
      recordedAt: string;
      /** What they say they paid (₱), and how — their own words (`deposit_paid_php` · `deposit_method_label`). */
      amountPhp?: number | null;
      method?: string | null;
    }
  /** A payment after the first one, logged by the couple and not answered yet. */
  | {
      kind: 'later_payment';
      id: string;
      paymentId: string;
      eventId: string;
      coupleName: string;
      eventDate: string | null;
      proofUrl: string | null;
      recordedAt: string;
      amountPhp: number;
      method: string | null;
    }
  /** The couple asks to change the agreed booking, and only the shop can say yes. */
  | {
      kind: 'change_order';
      id: string;
      changeOrderId: string;
      eventId: string;
      coupleName: string;
      eventDate: string | null;
      title: string | null;
      description: string | null;
      deltaPhp: number;
      askedAt: string;
    }
  /** The couple asks to end a booking with a confirmed payment; answered on the client's page (`lib/booking-end.ts`). */
  | {
      kind: 'booking_end';
      id: string;
      eventId: string;
      coupleName: string;
      eventDate: string | null;
      answerUntil: string;
      askedAt: string;
    }
  /*
    THE BOOKING ASK WHOSE WINDOW CLOSED. Its own kind, because it is not a
    question any more: `vendor_agree_to_lock` expires LAZILY — only on the answer
    path — so a lapsed ask keeps `lock_request_state = 'pending'` and the
    answerable card above kept offering it, saying "Last day to answer" (the day
    count floors at 0) about something that now returns `expired` when pressed.
    It holds its place in the feed for a week and carries no buttons at all.
  */
  | {
      kind: 'lock_request_lapsed';
      id: string;
      eventId: string;
      eventVendorId: string;
      /**
       * WHO IS ASKING — `events.display_name`, admin-scoped via
       * `fetchEventMeta`. "A couple" only when the event has no name (owner
       * 2026-09-19: the asker shows their full detail, never a stand-in).
       */
      coupleName: string;
      eventDate: string | null;
      requestedAt: string;
      expiresAt: string | null;
    }
  | {
      /**
       * THE STARTER MOTOR (CTRL-B2 build 1). The event has happened and nobody
       * has said the service was delivered — so the couple cannot confirm, so
       * the review door never opens, so the shop never builds a track record.
       * Measured 2026-09-22: `service_marked_complete_at` set on 0 of 51.
       */
      kind: 'mark_complete';
      id: string;
      eventVendorId: string;
      eventId: string;
      eventName: string;
      eventDate: string | null;
      /** Sorts this row on the desk, like every other: oldest waiting first. */
      createdAt: string;
    }
  | {
      kind: 'review';
      id: string;
      reviewId: string;
      coupleName: string;
      quote: string | null;
      /** 1–5, or null when unreadable. Decides the card's words AND its colour. */
      rating: number | null;
      createdAt: string;
    }
  /*
    THE COUPLE REPORTED A PROBLEM WITH THIS SHOP to Setnayan (`force_majeure_flags`), and it is not settled. The row says that
    and what it is about, never what they wrote: only the hosts and Setnayan read that.
  */
  | {
      kind: 'report';
      id: string;
      eventId: string;
      eventName: string;
      /** "Supplier cancellation", or null when they chose "Other". */
      about: string | null;
      createdAt: string;
      threadHref: string | null;
      /** A report about the delivery: this shop may read what they wrote, on the client's page. */
      wordsHref?: string;
    }
  | {
      kind: 'dispute';
      id: string;
      eventId: string;
      eventName: string;
      label: string | null;
      createdAt: string;
      /**
       * The conversation, because the card's own copy tells the supplier to
       * *"read what they said and answer them in your own words"* — and the
       * customer card's handover list shows the status chip and no reply box.
       * Null when there is no thread; the card then names the section instead.
       */
      threadHref: string | null;
    }
  /*
    A REPLY OWED IN AN ACCEPTED CONVERSATION — and it is probably the commonest
    row on this desk. The enquiry card above is PRE-accept only, so a couple the
    shop has already booked waiting on an answer appeared nowhere, while that is
    the exact thing we measure and publish as this shop's reply speed.
  */
  | {
      kind: 'message';
      id: string;
      threadId: string;
      eventId: string;
      coupleName: string;
      /** A short excerpt of what they said last — never the whole thread. */
      excerpt: string | null;
      lastMessageAt: string;
    }
  /*
    THE COUPLE PROPOSED A TIME. Deadlined by the meeting itself, so `passed`
    rows drop out of the waited-longest order (see `meetingAskPhase`).
  */
  | {
      kind: 'meeting';
      id: string;
      appointmentId: string;
      eventId: string;
      vendorProfileId: string;
      coupleName: string;
      label: string;
      meetingKind: AppointmentKind;
      location: string | null;
      scheduledAt: string | null;
      durationMin: number | null;
      proposedAt: string;
      /** True once the proposed time has been and gone — a closed line, no buttons. */
      passed: boolean;
    }
  /*
    A QUOTE THIS SHOP WROTE AND NEVER SENT. A reminder that OPENS it — never a
    Send button on a feed card: sending retires every other live quote this shop
    has out with that couple, which is not a decision to make in one tap from a
    list.
  */
  | {
      kind: 'quote_draft';
      id: string;
      proposalId: string;
      publicId: string | null;
      eventId: string | null;
      title: string;
      totalCentavos: number | null;
      createdAt: string;
    }
  /** A contract this shop drafted and never sent. Same shape, same treatment. */
  | {
      kind: 'contract_draft';
      id: string;
      contractId: string;
      eventId: string;
      title: string;
      createdAt: string;
    };

/** A single row in the "Ongoing" open-tasks list. */
export type OngoingTask = {
  id: string;
  label: string;
  /** Pre-formatted due chip ("Due in 2 days" · "This week" · "No date" · "Awaiting you 1 day"). */
  dueChip: string;
  href: string;
};

/**
 * The React id of an Upcoming row: (event, date), the key `dedupe` in
 * `vendor-room-access-rule.ts` already makes unique. Never `poolBookingId` —
 * an agreed or Locked-QR booking has none, and every such row would share
 * `up-null`.
 */
export function upcomingRowId(b: { eventId: string; bookedDate: string }): string {
  return `up-${b.eventId}-${b.bookedDate}`;
}

/** A single row in "Upcoming schedules". */
export type UpcomingEventRow = {
  id: string;
  eventId: string;
  eventName: string;
  date: string; // YYYY-MM-DD
  place: string | null;
  category: string | null;
  inDays: number;
  /**
   * The customer card for this booking (`?tab=details`), or — only when that
   * card cannot open — a fallback. Built by `lib/upcoming-schedule-door.ts`.
   */
  href: string;
  /**
   * The conversation, kept beside the row so a supplier who wants the chat
   * still has it in one tap. Null when this booking has no thread; equal to
   * `href` only in the fallback case, where the row renders no second control.
   */
  threadHref: string | null;
  /** True when `href` is the customer card. False = a fallback was needed. */
  opensCard: boolean;
  /** The couple's guest count (`final_pax`, else `estimated_pax`) — the event-day card's "150 guests". */
  guests?: number | null;
  /** The schedule this booking holds a day on (a pool booking), when known — Today names it ("Main team", "Hall A"). */
  poolId?: string | null;
  /**
   * 🏷 A booking from OUTSIDE (the supplier's own logbook — an `external_client` calendar block), drawn among the
   * Setnayan bookings on Today's Coming up with "from outside" (simpler supplier dashboard 2026-10-14).
   */
  outside?: boolean;
  /** The booking's `event_vendors` row (null for a schedule-pool booking) — Today's call time is tagged on it. */
  eventVendorId?: string | null;
};

export type VendorOverviewData = {
  whatsNew: WhatsNewCard[];
  ongoing: OngoingTask[];
  upcoming: UpcomingEventRow[];
  /**
   * True when a booking-ask or deposit read did not reach the end (refused, or
   * short of the server's exact count). The Overview says "couldn't load" and
   * never draws the empty "all caught up" state on top of it.
   */
  deskIncomplete: boolean;
  /**
   * The booked-events read (`roomRead`, the source of `upcoming` / `nextDay`) reached its end. False = refused or
   * short: an event today or tomorrow may be missing from Today's list, so Today shows no count and never "done"
   * (Today v3 part 1). Absent = an older fixture that predates it.
   */
  bookingsComplete?: boolean;
  /**
   * New inquiries in the shop's one window (`lib/shop-count-window.ts`; the field keeps its old name) — counted off the threads this read already holds (no query of its own):
   * Today's "How is business" line ("312 looked · 14 asked").
   */
  inquiries28?: number;
  /**
   * New inquiries still waiting for an answer (`isNewInquiry`, the Clients badge's own rule) — counted off the threads
   * this read already holds. Today never lists them, but it is not "done for today" while one waits.
   */
  newAsks?: number;
  /**
   * 🏛 For each booking ask (by `eventVendorId`), the schedules already holding a booking ON the asked day — from the
   * room bookings this read already holds (no query of its own). A venue's Today says "Hall A is booked that day"
   * before Agree (prototype moment "9 · hallask").
   */
  askDayHolds?: Record<string, string[]>;
  /**
   * 📸 THE NEXT EVENT DAY (THE ONE BUILD A3, v113 Today "Next events"): EVERY booking on the earliest booked date today
   * or later — never capped at five, so two weddings on one Saturday are both on Today's carousel. Same rows, same
   * doors as `upcoming`.
   */
  nextDay?: UpcomingEventRow[];
  /**
   * 📊 Booked "this month" (THE ONE BUILD A4, owner Q2 default): distinct booked events DATED in this Manila month, from
   * the room read this loader already holds (no query of its own). `null` when that read was refused or short — the stat
   * then says "couldn't load", never a smaller number.
   */
  bookedThisMonth?: number | null;
};

/**
 * Manila civil day (midnight) as a Date, for date math.
 *
 * 🔴 THIS USED TO BE `new Date().setHours(0,0,0,0)` — the SERVER's midnight, and
 * the server runs in UTC. Between 00:00 and 08:00 in Manila the UTC day is still
 * YESTERDAY, so "today" was a day behind and an event happening that very
 * morning read as tomorrow: the Today page's "Run the day" card did not appear
 * until 8 am. The Manila calendar day comes from the one existing helper
 * (`manilaTodayIso`), then is read back as a local-midnight Date — the SAME
 * parse `daysUntil` and the upcoming filter give an event's `YYYY-MM-DD`, so the
 * two sides of every subtraction share one clock whatever zone the server is in.
 * `now` is injectable so a test can stand on a fixed instant.
 */
export function todayManila(now: Date = new Date()): Date {
  return new Date(`${manilaTodayIso(now)}T00:00:00`);
}

/** Whole days from today (Manila civil day) to an event date; null if no date. */
function daysUntil(eventDate: string | null): number | null {
  if (!eventDate) return null;
  const target = new Date(`${eventDate}T00:00:00`);
  const diffMs = target.getTime() - todayManila().getTime();
  return Math.round(diffMs / (24 * 60 * 60 * 1000));
}

/** Whole days since an ISO timestamp (for "Awaiting you N days" chips). */
function daysSince(iso: string): number {
  const then = new Date(iso).getTime();
  const diffMs = Date.now() - then;
  return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

/** A friendly "place" label — the venue name if set, else the region label. */
function placeLabel(venue: string | null, region: string | null): string | null {
  const v = venue?.trim();
  if (v) return v;
  return resolveRegion(region)?.display_label ?? null;
}

/**
 * 📋 WHAT A CARD SAYS THE CLIENT ASKED FOR (walkthrough 29 Nov, N7). The request's own name, from the one namer Clients
 * reads (`readAskedServiceNames` → `requestedServices`). It used to be the shop's FIRST listed category on every card:
 * Ana & Ben's card said "Mobile bar" while Clients said "Classic Photo Booth". With nothing to name, a one-category shop
 * can only have been asked for that one; a shop with several says nothing rather than guess. A refused read says nothing.
 */
function requestLabel(asked: ReadonlyMap<string, string> | null, eventId: string, services: string[]): string | null {
  if (asked === null) return null;
  const named = asked.get(eventId);
  if (named) return named;
  const listed = [...new Set(services.map((s) => s.trim()).filter(Boolean))];
  return listed.length === 1 ? displayServiceLabel(listed[0]!) : null;
}

/**
 * Assemble the Overview data. `profile` supplies the vendor's own service list
 * (for the inquiry-card category, which reflects what the couple inquired the
 * vendor FOR). All reads fail soft — a thrown sub-fetch degrades that one
 * stream to empty, never the whole page.
 */
export async function fetchVendorOverviewData(
  supabase: SupabaseClient,
  vendorProfileId: string,
  services: string[],
  /** May the reader confirm a later payment (`confirm_vendor_payment`)? The owner, a Shop Manager and whoever has the client. */
  ownLogin = true,
): Promise<VendorOverviewData> {

  /*
    ⚡ THREE ROUNDS, NOT FIVE (2026-10-23, the speed pass). The admin-scoped
    desk reads below (lock requests · asks · deletions · declined deposits ·
    completions · date changes) need only the shop's id, and so do the
    own-session reads, so both sets START together. Then the reply owed and the
    couple's first message (both need only the threads) run side by side, and
    the one event-meta read comes last, still covering every id — the 🔴 fix
    below is kept: the request fetches are still in hand before the meta read.
    Held by `lib/the-supplier-today-reads-together.test.ts`.
  */
  // Lock requests: the couple recorded a deposit; the vendor still needs to
  // confirm it. event_vendors is couple-RLS → admin client, filtered to this
  // vendor.
  const admin = createAdminClient();

  // --- 1. Vendor's own-session reads (RLS-scoped, fail-soft) -----------------
  const ownReads = Promise.all([
    // T-2 (supplier audit 2026-11-17): the DETAILED read, so a refused or short threads read makes the desk say
    // "couldn't load" — `.catch(() => [])` dropped every inquiry and owed reply and Today read "Nothing waiting on you".
    fetchVendorThreadsDetailed(supabase, vendorProfileId).catch(() => ({ threads: [], complete: false })),
    fetchReviewsForVendorWithCouple(supabase, vendorProfileId, { limit: 50 }).catch(
      () => [],
    ),
    fetchVendorContracts(supabase, vendorProfileId).catch(() => []),
    // SUP-8 · OFF THE POOL READ. The schedule pool has one writer, reached by
    // one booking path, so a supplier who pressed Agree (`vendor_agree_to_lock`)
    // or whose Locked QR a couple claimed held no pool row and was missing from
    // their own Upcoming list. `fetchVendorRoomEvents` is the same three-arm
    // answer every day-of screen already uses. What held it back was the row
    // id (keyed on `poolBookingId`, which those bookings lack); it is now keyed
    // on (event, date), which `dedupe` makes unique by construction.
    // 📊 THE ONE BUILD (Today's "Booked · this month" stat): the DETAILED read, so a refused or short read says
    // "couldn't load" on the stat instead of counting fewer bookings than the shop has.
    fetchVendorRoomEventsDetailed(supabase, vendorProfileId).catch(() => ({ events: [], complete: false })),
    fetchDisputedHandovers(supabase, vendorProfileId),
    // Both read under the vendor's OWN session: event_appointments carries a
    // vendor-read policy keyed on vendor_profile_id, and vendor_proposals is the
    // shop's own table (the Proposals surface reads it the same way).
    fetchCoupleMeetingProposals(supabase, vendorProfileId),
    fetchUnsentQuotes(supabase, vendorProfileId),
  ]);

  // --- 2. Admin-scoped reads (vendor's own profile only), started beside 1 ---
  const adminReads = Promise.all([
    fetchLockRequests(admin, vendorProfileId),
    // Flag-gated so the extra read does not even run while the handshake is
    // dark. This file is registered as a GATE for exactly this call.
    isLockHandshakeEnabled()
      ? fetchLockAgreementRequests(admin, vendorProfileId)
      : Promise.resolve({ rows: [] as LockAgreementRequest[], complete: true }),
    // NOT flag-gated: the deletion handshake is live, not dark.
    fetchDeletionRequests(admin, vendorProfileId),
    fetchDeclinedDepositIds(admin, vendorProfileId),
    // CTRL-B2 build 1. Runs here with the others so its event ids reach
    // `fetchEventMeta` below — the card names the celebration and its date,
    // and this is the exact hole the comment above says the deletion card
    // would otherwise have inherited.
    readBookingsAwaitingCompletion(admin, vendorProfileId),
    // 🗓 A couple's clashing date, asked of this shop (Move · Unlock). Here
    // with the others so its event ids reach `fetchEventMeta` (who is asking).
    readDateChangeAsks(admin, vendorProfileId),
    readLaterPaymentsAwaiting(admin, vendorProfileId, ownLogin),
    readChangeOrderAsks(admin, vendorProfileId),
    readOpenReports(admin, vendorProfileId),
    readOpenDeliveryReports(admin, vendorProfileId),
    readBookingEndAsks(admin, vendorProfileId),
  ]);

  const [
    [threadsRead, reviews, contracts, roomRead, disputes, meetingsRead, quotesRead],
    [lockRead, lockAgreementRead, deletionRead, declinedRead, completionAwaiting, dateChangeRead, laterPayments, changeAsks, reports, deliveryReports, endAsks],
  ] = await Promise.all([ownReads, adminReads]);

  const threads = threadsRead.threads;
  const meetingProposals = meetingsRead ?? [];
  const draftQuotes = quotesRead ?? [];
  const roomBookings = roomRead.events;
  const bookingsComplete = roomRead.complete;
  // CYC-14: a pending thread whose couple already booked this shop, or that the supplier answered, is not "new".
  const bookedHere = new Set(roomBookings.map((b) => b.eventId));
  const pendingThreads = threads.filter((t) => isNewInquiry(t, bookedHere));
  /*
    THE ACCEPTED LANE — where a reply is actually owed.
    · `accepted` only: displaced / withdrawn / expired threads are conversations
      that ended, and nagging a supplier to answer one is a door onto nothing.
    · An ARCHIVED thread is one the supplier deliberately put away, and a newer
      message auto-unarchives it (`computeArchived`), so a thread that is still
      archived has nothing newer than the moment they filed it.
  */
  const acceptedThreads = threads.filter(
    (t) => t.inquiry_status === 'accepted' && !t.archived,
  );
  /*
    WHICH EVENTS THE CUSTOMER CARD WILL ACTUALLY OPEN ON, by thread.
    This is `get_vendor_event_brief`'s own 'inquiry' rung, restated against the
    threads already in hand: accepted (archived or not), or pending and live. A
    declined or withdrawn thread is NOT one of them, and sending a supplier to
    a card that raises `not_booked` bounces them to /vendor-dashboard/clients —
    a door that looks like it worked and lands somewhere else.
    ⚠ It is a SUPPLEMENT, never the whole test: a booking admitted by its own
    `event_vendors` row needs no thread at all (see `upcomingScheduleDoor`).
  */
  const briefOpenEventIds = new Set(
    threads
      .filter(
        (t) =>
          t.inquiry_status === 'accepted' ||
          (t.inquiry_status === 'pending' && !t.archived),
      )
      .map((t) => t.event_id),
  );
  /**
   * The couple's own first message per pending thread — ONE batched read.
   *
   * Granted pre-accept by the 2026-07-15 anonymisation decision (*"a vendor
   * sees … the couple's message text"*) and already shown pre-accept on the
   * thread page. This card was withholding it, so a supplier was asked to
   * Accept or Decline without seeing what had been asked.
   *
   * ⚠ `sender_role = 'couple'` is load-bearing: a vendor auto-reply bot inserts
   * its own row into a still-pending thread (recorded 2026-07-21), so "the
   * earliest message" alone can be the SHOP'S OWN words quoted back at it.
   *
   * Fails soft — a card without an excerpt is worse than no card, but a
   * dashboard that 500s because a preview could not be read is worse than both.
   */
  const firstMessagesRead = (async () => {
    const firstMessageByThread = new Map<string, string>();
    if (pendingThreads.length > 0) {
      const { data: msgRows, error: msgErr } = await supabase
        .from('chat_messages')
        .select('thread_id, body, created_at, sender_role')
        .in('thread_id', pendingThreads.map((t) => t.thread_id))
        .eq('sender_role', 'couple')
        .order('created_at', { ascending: true });
      if (msgErr) {
        logQueryError('vendorOverview.inquiryPreview', msgErr, {}, 'graceful_degrade');
      }
      for (const row of (msgRows ?? []) as Array<{ thread_id: string; body: string | null }>) {
        if (!firstMessageByThread.has(row.thread_id) && row.body) {
          firstMessageByThread.set(row.thread_id, row.body);
        }
      }
    }
    return firstMessageByThread;
  })();
  // The reply owed, the first message and what each client asked for need only the threads and bookings — one round.
  const [owedReplies, firstMessageByThread, askedNames] = await Promise.all([
    fetchOwedThreadReplies(
      supabase,
      acceptedThreads.map((t) => t.thread_id),
    ),
    firstMessagesRead,
    readAskedServiceNames(admin, vendorProfileId, [
      ...pendingThreads.map((t) => ({ eventId: t.event_id, threadId: t.thread_id })),
      ...roomRead.events.map((b) => ({ eventId: b.eventId, threadId: b.threadId ?? null })),
    ]).catch(() => null),
  ]);

  // Event-region + venue + name for every event referenced by an inquiry or a
  // booking — one batched read.
  const inquiryEventIds = pendingThreads.map((t) => t.event_id);
  const bookingEventIds = roomBookings.map((b) => b.eventId);
  /*
    🔴 THE REQUEST FETCHES MOVED AHEAD OF `fetchEventMeta`, AND IT IS A BUG FIX.
    They used to run in the SAME `Promise.all` as the meta lookup, so their
    event ids could never be in `eventIds` — every lock-request card rendered
    with `meta?.eventDate ?? null`, i.e. a request to take a booking that never
    said WHICH DATE. The card asks a supplier to commit to a day and did not
    name the day.

    Both need only the vendor id, so they run first and the meta read then
    covers their events too. The deletion card would have inherited the
    identical hole — a supplier asked to release a celebration, not told which.
  */
  const lockRequests = lockRead.rows;
  const lockAgreementRequests = lockAgreementRead.rows;
  const deletionRequests = deletionRead.rows;
  const declinedDeposits = declinedRead.ids;
  /*
    🔑 A READ THAT DID NOT FINISH IS SAID ON THE OVERVIEW. Any of these four
    coming back short (refused, or cut off past the server's row cap) means the
    desk below may be missing a deposit to confirm or an ask on a 7-day fuse —
    and an empty desk would otherwise read "You're all caught up".
  */
  const deskIncomplete =
    !threadsRead.complete ||
    meetingsRead === null ||
    quotesRead === null ||
    !lockRead.complete ||
    !lockAgreementRead.complete ||
    !deletionRead.complete ||
    !declinedRead.complete ||
    !dateChangeRead.complete ||
    !laterPayments.complete ||
    !changeAsks.complete ||
    !reports.complete ||
    !deliveryReports.complete ||
    !endAsks.complete;

  /*
    THE ASK SPLITS BY ITS OWN MATERIALIZED DEADLINE. `fetchLockAgreementRequests`
    can only ask for `lock_request_state = 'pending'`, and expiry in this product
    is LAZY — flipped on the answer path, never by a sweeper — so a lapsed ask is
    indistinguishable from a live one at the query. The phase is decided here,
    once, from the stamped deadline.
  */
  const now = Date.now();
  const answerableAsks = lockAgreementRequests.filter(
    (r) => lockAskPhase(r.expiresAt, now) === 'answerable',
  );
  const lapsedAsks = lockAgreementRequests.filter(
    (r) => lockAskPhase(r.expiresAt, now) === 'lapsed',
  );

  const draftContracts = contracts.filter((c) => c.status === 'draft');
  const answerableMeetings = meetingProposals.filter(
    (m) => meetingAskPhase(m.scheduledAt, now) !== 'dropped',
  );

  const eventIds = [
    ...new Set([
      ...inquiryEventIds,
      ...bookingEventIds,
      ...lockAgreementRequests.map((r) => r.eventId),
      ...deletionRequests.map((r) => r.eventId),
      ...dateChangeRead.rows.map((r) => r.event_id),
      ...laterPayments.rows.map((r) => r.event_id),
      ...changeAsks.rows.map((r) => r.event_id),
      ...reports.rows.map((r) => r.event_id),
      ...deliveryReports.rows.map((r) => r.event_id),
      ...endAsks.rows.map((r) => r.event_id),
      // The four kinds added with the desk. Their event ids all come from rows
      // the vendor's OWN session returned; the meta read is admin-scoped
      // enrichment of ids already proved, never a way to reach a new event.
      ...owedReplies.map((m) => {
        const thread = acceptedThreads.find((t) => t.thread_id === m.threadId);
        return thread?.event_id ?? null;
      }).filter((id): id is string => Boolean(id)),
      ...answerableMeetings.map((m) => m.eventId),
      ...draftQuotes.map((q) => q.eventId).filter((id): id is string => Boolean(id)),
      ...draftContracts.map((c) => c.event_id),
      // CTRL-B2 build 1 — without this the completion card would render with a
      // null date and `needsCompletionMark` would read `eventDate: null` and
      // refuse EVERY row, so the card could never appear at all.
      ...completionAwaiting.rows.map((b) => b.event_id),
      // The client who wrote a review that waits for an answer.
      ...reviews.filter((r) => reviewNeedsReply(r)).map((r) => r.event_id).filter((id): id is string => Boolean(id)),
    ]),
  ];
  const [eventMeta, noCount] = await Promise.all([fetchEventMeta(admin, eventIds), eventsWithNoCountGiven(admin, inquiryEventIds)]);
  // --- Assemble WHAT'S NEW ---------------------------------------------------
  const whatsNew: WhatsNewCard[] = [];

  for (const t of pendingThreads) {
    const meta = eventMeta.get(t.event_id);
    // The inquiry card names the customer. It used to accept only
    // non-identifying inputs (type · region · date · category) and draw "A
    // couple planning a wedding in Manila", because accepting cost a token and
    // the name was what the token bought. The wallet is retired; owner ruling
    // 2026-09-08. `venue` is still not passed — nothing needs it on a card.
    whatsNew.push(
      buildInquiryCard({
        threadId: t.thread_id,
        eventId: t.event_id,
        createdAt: t.created_at,
        eventDate: meta?.eventDate ?? knownEventDate(t.event?.event_date, t.event?.event_date_precision),
        eventType: meta?.eventType ?? null,
        region: meta?.region ?? null,
        category: requestLabel(askedNames, t.event_id, services),
        // WHO IS ASKING. `fetchEventMeta` is admin-scoped and has always
        // returned this; the card threw it away and drew a placeholder.
        displayName: meta?.displayName ?? null,
        // Both permitted pre-accept by the 2026-07-15 decision; neither is
        // identity. `pax_at_inquiry` already rides the thread DTO, so it costs
        // no query.
        paxAtInquiry: askedCountOf(t.pax_at_inquiry, noCount.get(t.event_id)),
        messageExcerpt: firstMessageByThread.get(t.thread_id) ?? null,
      }),
    );
  }

  // PR-H step 2 FIRST: being ASKED outranks confirming a deposit, because it
  // carries a 7-day fuse and the other one does not.
  const askedPackages = await readAskedPackages(admin, { vendorIds: answerableAsks.map((r) => r.eventVendorId) });
  for (const ar of answerableAsks) {
    const meta = eventMeta.get(ar.eventId);
    whatsNew.push({
      kind: 'lock_request',
      id: `lockreq-${ar.eventVendorId}`,
      eventId: ar.eventId,
      eventVendorId: ar.eventVendorId,
      coupleName: meta?.displayName ?? 'A couple',
      eventDate: meta?.eventDate ?? null,
      requestedAt: ar.requestedAt,
      expiresAt: ar.expiresAt,
      askedPackage: askedPackages.get(ar.eventVendorId) ?? null,
      threadId: threads.find((t) => t.event_id === ar.eventId)?.thread_id ?? null,
    });
  }

  /*
    THE DELETION ASK SITS FIRST among the booking cards. A supplier can lose a
    whole celebration's record by ignoring it, and — unlike the lock request —
    it carries no deadline that would surface it later. Owner 2026-08-21: an
    unanswered ask stays open forever with one reminder, never auto-agreed.
  */
  /*
    🗓 THE DATE-CHANGE ASK — on a 3-day deadline, after which the couple may
    release the booking; sorted by when it was asked like the other asks.
  */
  for (const dc of dateChangeRead.rows) {
    const meta = eventMeta.get(dc.event_id);
    whatsNew.push(dateChangeCardOf(dc, meta?.displayName ?? null));
  }

  for (const dr of deletionRequests) {
    const meta = eventMeta.get(dr.eventId);
    whatsNew.push(deleteRequestCardOf(dr, { coupleName: meta?.displayName ?? null, eventDate: meta?.eventDate ?? null }));
  }

  for (const lr of lockRequests) {
    /*
      ANSWERED IS ANSWERED. A supplier who said "it never arrived" has given
      their answer, so the row leaves the desk exactly as a confirmation makes it
      leave — and it must, or the desk would ask the same question forever now
      that the refusal marks the claim instead of erasing it. The couple's own
      record stays where it is; what leaves is the QUESTION, not the money.
    */
    if (declinedDeposits.has(lr.eventVendorId)) continue;
    const meta = eventMeta.get(lr.eventId);
    whatsNew.push({
      kind: 'lock',
      id: `lock-${lr.eventVendorId}`,
      eventId: lr.eventId,
      eventVendorId: lr.eventVendorId,
      coupleName: lr.coupleName ?? meta?.displayName ?? 'A couple',
      eventDate: meta?.eventDate ?? null,
      proofUrl: lr.proofUrl,
      recordedAt: lr.recordedAt,
      amountPhp: lr.amountPhp,
      method: lr.method,
    });
  }

  for (const p of laterPayments.rows) {
    const meta = eventMeta.get(p.event_id);
    whatsNew.push({
      kind: 'later_payment',
      id: `pay-${p.payment_id}`,
      paymentId: p.payment_id,
      eventId: p.event_id,
      coupleName: meta?.displayName ?? 'A couple',
      eventDate: meta?.eventDate ?? null,
      proofUrl: await displayUrlForPrivateStoredAsset(p.proof_r2_key, budgetPaymentProofPolicy(p.event_id)).catch(() => null),
      recordedAt: p.created_at,
      amountPhp: Number(p.amount_php ?? 0),
      method: p.method?.trim() || null,
    });
  }
  for (const c of changeAsks.rows) {
    const meta = eventMeta.get(c.event_id);
    whatsNew.push({
      kind: 'change_order',
      id: `change-${c.change_order_id}`,
      changeOrderId: c.change_order_id,
      eventId: c.event_id,
      coupleName: meta?.displayName ?? 'A couple',
      eventDate: meta?.eventDate ?? null,
      title: c.title,
      description: c.description,
      deltaPhp: Number(c.delta_amount_php),
      askedAt: c.created_at,
    });
  }

  for (const a of endAsks.rows) {
    const meta = eventMeta.get(a.event_id);
    whatsNew.push({
      kind: 'booking_end',
      id: `end-${a.ask_id}`,
      eventId: a.event_id,
      coupleName: meta?.displayName ?? 'A client',
      eventDate: meta?.eventDate ?? null,
      answerUntil: a.answer_until,
      askedAt: a.asked_at,
    });
  }

  /*
    THE LAPSED ASK KEEPS ITS PLACE. Sorted on `requestedAt`, exactly like the
    answerable card it replaces, so the row does not move when the window shuts —
    it changes what it says. A row that simply vanishes reads as one you answered.
  */
  for (const ar of lapsedAsks) {
    const meta = eventMeta.get(ar.eventId);
    whatsNew.push({
      kind: 'lock_request_lapsed',
      id: `lockreq-lapsed-${ar.eventVendorId}`,
      eventId: ar.eventId,
      eventVendorId: ar.eventVendorId,
      coupleName: meta?.displayName ?? 'A couple',
      eventDate: meta?.eventDate ?? null,
      requestedAt: ar.requestedAt,
      expiresAt: ar.expiresAt,
    });
  }

  /*
    EVERY UNANSWERED REVIEW, AT EVERY RATING. The shipped filter was
    `rating_overall !== 5 || vendor_reply` — so a ONE-STAR review, the one that
    most needs an answer, could never reach this desk at all, and nothing
    anywhere reported that it had been excluded. The rating rides on the card
    because it decides both the words and the colour (see `reviewTemper`).
  */
  /*
    THE EVENT IS OVER AND NOBODY SAID SO. One row per booked celebration that
    has passed without a completion mark. `needsCompletionMark` owns the date
    test (pure, in answers-desk.ts) so "the day after, in Manila" exists once.
  */
  for (const b of completionAwaiting.rows) {
    const meta = eventMeta.get(b.event_id);
    if (
      !needsCompletionMark({
        status: b.status,
        eventDate: meta?.lastDay ?? null,
        serviceMarkedCompleteAt: b.service_marked_complete_at,
      })
    ) {
      continue;
    }
    whatsNew.push({
      kind: 'mark_complete',
      id: `done-${b.vendor_id}`,
      eventVendorId: b.vendor_id,
      eventId: b.event_id,
      eventName: meta?.displayName ?? 'An event',
      eventDate: meta?.eventDate ?? null,
      // The day after the event is when this started waiting — not now, or it
      // would sort to the top of an oldest-first desk forever.
      createdAt: meta?.lastDay
        ? new Date(new Date(`${meta.lastDay}T00:00:00+08:00`).getTime() + 86_400_000).toISOString()
        : new Date().toISOString(),
    });
  }

  for (const r of reviews) {
    if (!reviewNeedsReply(r)) continue;
    whatsNew.push({
      kind: 'review',
      id: `rev-${r.review_id}`,
      reviewId: r.review_id,
      // The shop's session can't read the event; its name is the one this desk already holds, shown as they chose.
      coupleName: r.couple_display_name ?? shownCoupleName(r.event_id ? eventMeta.get(r.event_id)?.displayName : null, r.reviewer_display) ?? 'A verified client',
      quote: r.body?.trim() ? r.body.trim() : null,
      rating: typeof r.rating_overall === 'number' ? r.rating_overall : null,
      createdAt: r.created_at,
    });
  }

  // A reply owed inside a conversation this shop already accepted.
  for (const m of owedReplies) {
    const thread = acceptedThreads.find((t) => t.thread_id === m.threadId);
    if (!thread) continue;
    const meta = eventMeta.get(thread.event_id);
    whatsNew.push({
      kind: 'message',
      id: `msg-${m.threadId}`,
      threadId: m.threadId,
      eventId: thread.event_id,
      // Post-accept, so the couple's own event name is theirs to see. The
      // `events` embed on a vendor's thread read is null (a vendor holds no
      // events RLS), which is why this comes from the scoped meta read.
      coupleName: meta?.displayName ?? thread.event?.display_name ?? 'A couple',
      excerpt: m.excerpt,
      lastMessageAt: m.lastMessageAt,
    });
  }

  // The couple proposed a time. A passed proposal stays as a closed line.
  for (const mp of answerableMeetings) {
    const meta = eventMeta.get(mp.eventId);
    const passed = meetingAskPhase(mp.scheduledAt, now) === 'passed';
    whatsNew.push({
      kind: 'meeting',
      id: `appt-${mp.appointmentId}`,
      appointmentId: mp.appointmentId,
      eventId: mp.eventId,
      vendorProfileId,
      coupleName: meta?.displayName ?? 'A couple',
      label: mp.label,
      meetingKind: mp.meetingKind,
      location: mp.location,
      scheduledAt: mp.scheduledAt,
      durationMin: mp.durationMin,
      proposedAt: mp.proposedAt,
      passed,
    });
  }

  /*
    A QUOTE, THEN A CONTRACT, THAT NEVER WENT OUT.
    ⚠ THIS LIST IS DRAFTS, AND IT SAYS SO ON THE CARD. A quote can also be
    created-and-sent in one step from a chat thread (`sendProposalCore` inserts a
    draft and flips it to `sent` in the same call), so this lane cannot see that
    one at all — and when that flip fails it deletes its own draft, best effort.
    So "you have no unsent quotes" is a true statement about drafts, not a claim
    that every quote you ever wrote reached somebody.
  */
  for (const q of draftQuotes) {
    whatsNew.push({
      kind: 'quote_draft',
      id: `qd-${q.proposalId}`,
      proposalId: q.proposalId,
      publicId: q.publicId,
      eventId: q.eventId,
      title: q.title,
      totalCentavos: q.totalCentavos,
      createdAt: q.createdAt,
    });
  }

  for (const c of draftContracts) {
    whatsNew.push({
      kind: 'contract_draft',
      id: `cd-${c.contract_id}`,
      contractId: c.contract_id,
      eventId: c.event_id,
      title: c.title,
      createdAt: c.created_at,
    });
  }

  for (const d of disputes) {
    const meta = eventMeta.get(d.eventId);
    // A flagged handover means this shop is booked, so the accepted thread is
    // all but certain — but it is READ, never assumed, and the card falls back
    // to the card's Schedule section (where the handover rows are) without it.
    const disputeThread = acceptedThreads.find((t) => t.event_id === d.eventId);
    whatsNew.push({
      kind: 'dispute',
      id: `dsp-${d.handoverId}`,
      eventId: d.eventId,
      eventName: meta?.displayName ?? 'A booked event',
      label: d.label,
      createdAt: d.deliveredAt,
      threadHref: disputeThread ? supplierChatHref(d.eventId, disputeThread.thread_id) : null,
    });
  }

  for (const r of reports.rows) {
    const thread = acceptedThreads.find((t) => t.event_id === r.event_id);
    whatsNew.push({
      kind: 'report',
      id: `rpt-${r.flag_id}`,
      eventId: r.event_id,
      eventName: eventMeta.get(r.event_id)?.displayName ?? 'A client',
      about: reportAbout(r.flag_type),
      createdAt: r.created_at,
      threadHref: thread ? supplierChatHref(r.event_id, thread.thread_id) : null,
    });
  }

  for (const r of deliveryReports.rows) {
    const thread = acceptedThreads.find((t) => t.event_id === r.event_id);
    whatsNew.push({
      kind: 'report',
      id: `rpt-${r.dispute_id}`,
      eventId: r.event_id,
      eventName: eventMeta.get(r.event_id)?.displayName ?? 'A client',
      about: reportSaid(r.category),
      createdAt: r.created_at,
      threadHref: thread ? supplierChatHref(r.event_id, thread.thread_id) : null,
      wordsHref: routes.vendorDashboard.clients.detail(r.event_id),
    });
  }

  // Newest first across every card type.
  whatsNew.sort(
    // OLDEST WAITING FIRST (design § 2.4 EXTEND 3). The shipped order was
    // newest-first and carried no recorded rationale; the frame's caption is the
    // authority — "a missed inquiry is lost income". The thing that has been
    // waiting longest is the thing most at risk, so it goes to the top.
    (a, b) => cardTimestamp(a).getTime() - cardTimestamp(b).getTime(),
  );

  // --- Assemble ONGOING ------------------------------------------------------
  const ongoing: OngoingTask[] = [];

  for (const t of pendingThreads) {
    ongoing.push({
      id: `ong-inq-${t.thread_id}`,
      label: `Reply to ${t.event?.display_name ?? 'a new inquiry'}`,
      dueChip: awaitingChip(t.created_at),
      href: supplierChatHref(t.event_id, t.thread_id),
    });
  }

  // The open-task list must report the ask too, or a supplier's own "what do I
  // owe anyone" list under-reports the one item with a deadline on it.
  for (const ar of answerableAsks) {
    ongoing.push({
      id: `ong-lockreq-${ar.eventVendorId}`,
      label: 'Agree to a booking, or turn it down',
      dueChip: awaitingChip(ar.requestedAt),
      // 🔴 WAS '/vendor-dashboard' — the page this row is already on, so the
      // tap was a no-op that reloaded the same screen. The ask IS answered
      // here, on its own card in the feed; the anchor takes them to it.
      href: '/vendor-dashboard#whats-new',
    });
  }

  for (const lr of lockRequests) {
    // Same reason as the feed above: an answered claim is not an open task.
    if (declinedDeposits.has(lr.eventVendorId)) continue;
    const meta = eventMeta.get(lr.eventId);
    ongoing.push({
      id: `ong-lock-${lr.eventVendorId}`,
      label: `Confirm the payment from ${lr.coupleName ?? meta?.displayName ?? 'a couple'}`,
      dueChip: awaitingChip(lr.recordedAt),
      // Money, so 'quote' — the Quote & Payments tab is the ONE money section
      // both shells render (`?tab=payments` is not in `normalizeTab` and would
      // silently land on Overview). A bare route would land on the chat.
      href: customerCardHref(lr.eventId, 'quote'),
    });
  }

  /*
    ⛔ THE DRAFT CONTRACTS ARE NOT LISTED TWICE. They used to live only here, as
    an open task with a hand-typed "Awaiting you" and no age; they are cards in
    the feed now, with the age every other row carries. Re-adding them here would
    put one thing in two lists with two different clocks.
  */

  // --- Assemble UPCOMING (next 5 booked events by date) ----------------------
  const today = todayManila();
  const ahead = roomBookings
    .filter((b) => new Date(`${b.bookedDate}T00:00:00`).getTime() >= today.getTime())
    .sort((a, b) => a.bookedDate.localeCompare(b.bookedDate));
  const firstDate = ahead[0]?.bookedDate ?? null;
  const shown = ahead.filter((b, i) => i < 5 || b.bookedDate === firstDate);
  const nextPlaces = await readListedPlaces(vendorProfileId, shown.map((b) => ({ eventId: b.eventId, booked: true })));
  const toRow = (b: (typeof roomBookings)[number]): UpcomingEventRow => {
      const meta = eventMeta.get(b.eventId);
      const inDays = daysUntil(b.bookedDate) ?? 0;
      /*
        🔴 THE ROW USED TO OPEN THE CHAT (owner, 2026-09-20: "pressing the
        upcoming schedules doesn't open our customer card"). It read
        `b.threadId ? messages/<thread> : clients/<event>` — the thread WINS
        whenever one exists, which on a booked event is always, so the customer
        card was unreachable from this list. And the `else` arm was a bare
        client route, which #5614 turned into a chat landing too: BOTH arms
        opened the conversation. The rule now lives in one pure module.
      */
      const door = upcomingScheduleDoor({
        eventId: b.eventId,
        eventVendorId: b.eventVendorId,
        threadId: b.threadId,
        briefOpensOnThread: briefOpenEventIds.has(b.eventId),
      });
      return {
        id: upcomingRowId(b),
        eventId: b.eventId,
        eventName: b.eventName,
        date: b.bookedDate,
        place: placeLabel(shopPlaceNames(nextPlaces.get(b.eventId) ?? []), meta?.region ?? null),
        category: requestLabel(askedNames, b.eventId, services),
        inDays,
        href: door.href,
        threadHref: door.threadHref,
        opensCard: door.opensCard,
        guests: meta?.guests ?? null,
        poolId: b.poolId ?? null,
        eventVendorId: b.eventVendorId ?? null,
      };
  };
  const upcoming: UpcomingEventRow[] = ahead.slice(0, 5).map(toRow);
  const nextDay: UpcomingEventRow[] = firstDate ? ahead.filter((b) => b.bookedDate === firstDate).map(toRow) : [];
  // 📊 "Booked · this month" — distinct events dated in this Manila month (past days of the month included). The ONE
  // definition Clients' "this month" filter reads too (`lib/booked-this-month.ts`, owner 75a46e3c item 9).
  const monthPrefix = manilaTodayIso().slice(0, 7);
  const bookedThisMonth = bookedThisMonthCount(roomRead, monthPrefix);

  // 🪟 The shop's one counting window (`lib/shop-count-window.ts`) — the days Today's Views count too.
  const since28 = shopCountSinceMs(Date.now());
  // T-2: a refused or short threads read counts FEWER inquiries than arrived — no number then ("couldn't load").
  const inquiries28 = threadsRead.complete
    ? threads.filter((t) => {
        const at = Date.parse(String((t as { created_at?: string | null }).created_at ?? ''));
        return Number.isFinite(at) && at >= since28;
      }).length
    : undefined;

  const askDayHolds: Record<string, string[]> = {};
  for (const ar of answerableAsks) {
    const day = eventMeta.get(ar.eventId)?.eventDate ?? null;
    if (!day) continue;
    // One entry per booking (a schedule booked twice that day is listed twice) — Today weighs it against the
    // schedule's own "how many a day".
    askDayHolds[ar.eventVendorId] = roomBookings
      .filter((b) => b.bookedDate === day && b.eventId !== ar.eventId && b.poolId)
      .map((b) => b.poolId as string);
  }

  return { whatsNew, ongoing, upcoming, deskIncomplete, bookingsComplete, inquiries28, newAsks: pendingThreads.length, askDayHolds, nextDay, bookedThisMonth };
}

// ---------------------------------------------------------------------------
// EARNINGS SUMMARY — the real booked-revenue figures the Overview reskin
// skipped (PR #2980 noted "no real source on this surface"; there is one, it
// just wasn't loaded here). Two independent, real sources — both fail-soft:
//
//   · earnedThisYearPhp / bookingCount — the SAME year-to-date figure the
//     /vendor-dashboard/earnings page shows: ledger payments couples logged on
//     this shop's own booking rows and the shop confirmed
//     (`fetchVendorLedgerEarnings`, scoped by marketplace_vendor_id).
//   · confirmedPhp / expectedPhp — the vendor's payday cash-flow: the
//     ownership-gated `vendor_payday_installments()` RPC (auth.uid()-scoped
//     internally), summed via buildPaydayTimeline. confirmed = installments the
//     vendor has confirmed receiving; expected = total booked installment value.
//
// Never invents a number: any sub-fetch that throws degrades to empty → ₱0.
// ---------------------------------------------------------------------------

export type VendorEarningsSummary = {
  /** Year-to-date money couples paid this shop and it confirmed (pesos). */
  earnedThisYearPhp: number;
  /** Count of confirmed ledger payments behind the earnings figure. */
  bookingCount: number;
  /** Confirmed (received) installment value across booked events (pesos). */
  confirmedPhp: number;
  /** Total booked installment value across booked events (pesos). */
  expectedPhp: number;
  /**
   * FALSE when the payday read was refused — then confirmedPhp/expectedPhp are
   * 0 because nothing was measured, NOT because nothing is booked, and the tile
   * must say "couldn't load" instead of "No booked installments yet".
   */
  paydayMeasured: boolean;
  /**
   * FALSE when the ledger read was refused or could not reach the end — then
   * earnedThisYearPhp is 0 because nothing was measured, and the tile must say
   * "couldn't load" instead of printing ₱0.
   */
  earningsMeasured: boolean;
  /**
   * 💰 WHO STILL OWES WHAT — the same payday read the "to come in" total is summed from, cut per booking (owner
   * 2026-10-28: Today's "₱ to come in" count FILTERS the list in place). Empty when payday was not read — read
   * `paydayMeasured` first; an empty list over a refused read is never "nobody owes you".
   */
  owed: OwedBooking[];
};

/** One booking with money still to come in — unconfirmed installments with an amount, summed. */
export type OwedBooking = {
  eventId: string;
  eventName: string;
  owedPhp: number;
  /** The earliest unconfirmed due date ('YYYY-MM-DD'), or null when none has one. */
  nextDue: string | null;
  /** An unconfirmed installment is past due. */
  overdue: boolean;
  /** Some of it comes from a plan nobody agreed to. */
  estimated?: true;
};

/**
 * Cut the payday installments per booking, most urgent first (overdue, then the nearest due date, undated last).
 * Pure — the Today list and its "to come in" count come from one read.
 */
export function owedBookings(
  rows: ReadonlyArray<{ event_vendor_id: string; event_id: string; event_name: string; amount_php: number | null; due_date: string | null; confirmed: boolean; estimated?: true }>,
  todayIso: string,
): OwedBooking[] {
  const by = new Map<string, OwedBooking>();
  for (const r of rows) {
    if (r.confirmed || r.amount_php == null || r.amount_php <= 0) continue;
    const b = by.get(r.event_vendor_id) ?? { eventId: r.event_id, eventName: r.event_name, owedPhp: 0, nextDue: null, overdue: false };
    b.owedPhp += r.amount_php;
    // An estimate counts in the sum; its day is nobody's, so it is neither next nor late.
    if (r.estimated) b.estimated = true;
    else if (r.due_date && (b.nextDue === null || r.due_date < b.nextDue)) b.nextDue = r.due_date;
    if (!r.estimated && r.due_date && r.due_date < todayIso) b.overdue = true;
    by.set(r.event_vendor_id, b);
  }
  return [...by.values()].sort(
    (a, b) => Number(b.overdue) - Number(a.overdue) || (a.nextDue ?? '9999').localeCompare(b.nextDue ?? '9999'),
  );
}

/**
 * Load the vendor's real earnings summary for the Overview bento. Cheap enough
 * to sit on the Overview's parallel batch: two round trips run concurrently and
 * each degrades to empty on failure, so a bad read shows an honest ₱0 rather
 * than crashing the page. `supabase` is the vendor's own session (RLS-scoped);
 * the earnings read uses the admin client filtered by the vendor's OWN
 * categories, mirroring the earnings page exactly.
 */
export async function fetchVendorEarningsSummary(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<VendorEarningsSummary> {
  const admin = createAdminClient();

  const [earnings, payday] = await Promise.all([
    // Earnings: the payments couples logged to THIS shop and it confirmed (the
    // same reader as the Earnings page). Fail-soft to [] — see #5650 for the
    // honest-failure half of this tile.
    // ⚠ A refused OR short ledger read throws; `null` = unmeasured, and the
    // tile says "couldn't load" — never ₱0, never a smaller year.
    fetchVendorLedgerEarnings(admin, vendorProfileId).catch((e: unknown) => {
      logQueryError('vendor-overview: ledger earnings', {
        message: e instanceof Error ? e.message : String(e),
      });
      return null;
    }),
    // Payday cash-flow: ownership-gated RPC (auth.uid()-scoped). Fail-soft.
    (async () => {
      // Paged to the server's exact count (`lib/vendor-payday-read.ts`): one
      // capped request made these totals silently short past 1,000 rows.
      const read = await readVendorPaydayInstallments(supabase, { ledgerAdmin: admin, shop: vendorProfileId });
      if (!read.complete) {
        logQueryError('vendor-overview: vendor_payday_installments', {
          message: read.error ?? `read ${read.rows.length} rows without reaching the server count`,
        });
        return null; // unmeasured — never a ₱0 (or a short total) that reads as real
      }
      const today = manilaTodayIso();
      return { totals: buildPaydayTimeline(read.rows, today).totals, owed: owedBookings(read.rows, today) };
    })().catch(() => null),
  ]);

  const { ytdTotal } = computeMonthlySubtotals(earnings ?? []);

  return {
    earnedThisYearPhp: ytdTotal,
    bookingCount: earnings?.filter((e) => !e.refund).length ?? 0,
    earningsMeasured: earnings !== null,
    confirmedPhp: payday?.totals.confirmedPhp ?? 0,
    expectedPhp: payday?.totals.expectedPhp ?? 0,
    paydayMeasured: payday !== null,
    owed: payday?.owed ?? [],
  };
}

/**
 * The sort key for a feed card — its creation/recorded timestamp.
 *
 * EXPORTED 2026-09-22 so the Today page can say how long the longest-waiting
 * ask has waited WITHOUT a second implementation of "when did this start
 * waiting". `oldestAskWaitDays` in `vendor-desk-disposition.ts` takes this
 * function as an argument rather than copying its switch: two mechanisms that
 * disagree about one fact each pass their own test.
 *
 * ⚠ IT STAYS IN THIS FILE, UNDER THIS NAME. `answers-desk.test.ts` locates it
 * with `indexOf('function cardTimestamp')` and asserts every card kind has a
 * `case` inside it; moving or renaming it turns that guard into a scan of
 * nothing, which it says out loud but only if you read the message.
 */
export function cardTimestamp(card: WhatsNewCard): Date {
  switch (card.kind) {
    case 'inquiry':
      return new Date(card.createdAt);
    case 'lock':
      return new Date(card.recordedAt);
    // The ASK is ordered by when it was made, so the oldest — the one closest to
    // its 7-day deadline — sorts to the top of the feed. (This switch is
    // exhaustive over the union: adding a card kind without a sort key is a
    // typecheck failure, which is how this line got written.)
    case 'lock_request':
      return new Date(card.requestedAt);
    case 'delete_request':
      return new Date(card.requestedAt);
    case 'date_change':
    case 'change_order':
    case 'booking_end':
      return new Date(card.askedAt);
    case 'later_payment':
      return new Date(card.recordedAt);
    // CTRL-B2 build 1. `createdAt` is the day AFTER the celebration, not now —
    // on an oldest-waiting-first desk, stamping it `now` would pin every
    // completion row to the bottom forever and the oldest unmarked event,
    // which is the one most likely to be forgotten, would sort last.
    case 'mark_complete':
    case 'review':
      return new Date(card.createdAt);
    case 'dispute':
    case 'report':
      return new Date(card.createdAt);
    // The lapsed ask keeps the answerable card's key on purpose — it must not
    // move when the window closes, only change what it says.
    case 'lock_request_lapsed':
      return new Date(card.requestedAt);
    case 'message':
      return new Date(card.lastMessageAt);
    /*
      A LIVE PROPOSAL IS ORDERED BY WHEN THEY ASKED; A PASSED ONE BY THE TIME
      THAT PASSED. Ordering a dead ask by how long it has been waiting would let
      a tasting that already happened claim the top of the list.
    */
    case 'meeting':
      return new Date(card.passed && card.scheduledAt ? card.scheduledAt : card.proposedAt);
    case 'quote_draft':
      return new Date(card.createdAt);
    case 'contract_draft':
      return new Date(card.createdAt);
  }
}

/** "Awaiting you Nd" chip from the moment a task first needed the vendor. */
function awaitingChip(sinceIso: string): string {
  const d = daysSince(sinceIso);
  if (d <= 0) return 'Awaiting you today';
  if (d === 1) return 'Awaiting you 1 day';
  return `Awaiting you ${d} days`;
}

// --- Event metadata (name · date · region · venue) via admin -----------------

type EventMeta = {
  displayName: string;
  /** As far as it is known: a day, or a month ("2027-08") — `knownEventDate`. */
  eventDate: string | null;
  /** The last day it can still be: the day itself, or the end of the month. */
  lastDay: string | null;
  region: string | null;
  venue: string | null;
  eventType: string | null;
  /** `final_pax`, else `estimated_pax` — same row, no read of its own. */
  guests: number | null;
};

async function fetchEventMeta(
  admin: SupabaseClient,
  eventIds: string[],
): Promise<Map<string, EventMeta>> {
  const out = new Map<string, EventMeta>();
  if (eventIds.length === 0) return out;
  // ⚠ `venue_name`, NOT `venue` — public.events has no `venue` column (it has
  // venue_name / venue_address / venue_setting / venue_latitude / …).
  // PostgREST 42703s on ONE unknown column and fails the WHOLE row, so this map
  // was permanently empty and every vendor-overview card lost its couple name,
  // event date, region, venue AND event type — not just the venue line.
  // Chunked: past ~600 ids one `in.()` is refused 400 by the gateway, and the
  // desk now reads every ask past the 1,000-row cap.
  const { rows: data, error } = await readInChunks<Record<string, unknown>>(eventIds, (part) =>
    admin
      .from('events')
      .select('event_id, display_name, event_date, event_date_precision, region, venue_name, event_type, estimated_pax, final_pax')
      .in('event_id', part),
  );
  if (error) {
    logQueryError('vendor-overview:fetchEventMeta', error, {
      eventCount: eventIds.length,
    });
  }
  for (const row of (data ?? []) as Array<{
    event_id: string;
    display_name: string | null;
    event_date: string | null;
    event_date_precision?: string | null;
    region: string | null;
    venue_name: string | null;
    event_type: string | null;
    estimated_pax?: number | null;
    final_pax?: number | null;
  }>) {
    out.set(row.event_id, {
      displayName: row.display_name ?? 'A couple',
      eventDate: knownEventDate(row.event_date, row.event_date_precision),
      lastDay: lastPossibleEventDay(row.event_date, row.event_date_precision),
      region: row.region,
      venue: row.venue_name,
      eventType: row.event_type,
      guests: row.final_pax ?? row.estimated_pax ?? null,
    });
  }
  return out;
}

// --- Lock requests (couple recorded a deposit, vendor hasn't confirmed) -------

type LockRequest = {
  eventId: string;
  eventVendorId: string;
  coupleName: string | null;
  proofUrl: string | null;
  recordedAt: string;
  amountPhp: number | null;
  method: string | null;
};

/**
 * "Which couples are waiting on ME to answer?"
 *
 * event_vendors carries couple-only RLS, so this runs on the admin client
 * scoped to the caller's own vendor_profile_id — the same shape as
 * fetchLockRequests, and the reason a vendor SELECT policy on event_vendors is
 * deliberately not opened (it would hand suppliers the couple's whole booking
 * row, budget figures included).
 */
type LockAgreementRequest = {
  eventId: string;
  eventVendorId: string;
  requestedAt: string;
  expiresAt: string | null;
};

async function fetchLockAgreementRequests(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ rows: LockAgreementRequest[]; complete: boolean }> {
  const read = await readLockAgreementRequests(admin, vendorProfileId);
  if (read.error) {
    logQueryError('vendor-overview:fetchLockAgreementRequests', { message: read.error }, {
      vendor_profile_id: vendorProfileId,
    });
  }
  return {
    rows: read.rows.map((r) => ({
      eventId: r.event_id,
      eventVendorId: r.vendor_id,
      requestedAt: r.lock_requested_at,
      expiresAt: r.lock_request_expires_at,
    })),
    complete: read.complete,
  };
}

type DeletionRequest = {
  eventId: string;
  eventVendorId: string;
  requestedAt: string;
};

/**
 * Celebrations this supplier was PAID for that the couple has asked to remove.
 *
 * ⚠ THE LOCK FETCH'S STATUS FLOOR IS DELIBERATELY *NOT* COPIED. That one
 * excludes `contracted`/`deposit_paid`/`delivered`/`complete`, because offering
 * an "agree to be booked?" card to somebody already booked is nonsense. Here the
 * ask goes PRECISELY to paid suppliers — excluding those statuses would exclude
 * every row this feature exists for.
 *
 * The other two floors DO apply: a covered cascade line carries no request of
 * its own (only the anchor is asked), and an archived row is a withdrawn
 * booking. `request_event_deletion` marks rows without those predicates, so
 * filtering here keeps a covered or archived line from ever showing a card.
 */
async function fetchDeletionRequests(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ rows: DeletionRequest[]; complete: boolean }> {
  const read = await readDeletionRequests(admin, vendorProfileId);
  if (read.error) {
    logQueryError('vendor-overview:fetchDeletionRequests', { message: read.error }, {
      vendor_profile_id: vendorProfileId,
    });
  }
  return {
    rows: read.rows.map((r) => ({
      eventId: r.event_id,
      eventVendorId: r.vendor_id,
      requestedAt: r.delete_requested_at,
    })),
    complete: read.complete,
  };
}

/**
 * Claims this supplier has already ANSWERED with "it never arrived".
 *
 * 🪤 ITS OWN GUARDED READ, ON PURPOSE — not a filter on the read below. The
 * column arrives with this change, and app code deploys in parallel with the
 * migration: naming an unknown column makes PostgREST refuse the WHOLE query,
 * which would take every deposit card off the desk for the length of the
 * deploy. A separate read degrades to "no refusals exist", which is exactly
 * TRUE while the column does not exist — nothing can have written one.
 */
async function fetchDeclinedDepositIds(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ ids: Set<string>; complete: boolean }> {
  const read = await readDeclinedDepositIds(admin, vendorProfileId);
  if (read.error) {
    logQueryError('vendor-overview:fetchDeclinedDepositIds', { message: read.error }, {
      vendor_profile_id: vendorProfileId,
    });
  }
  return { ids: read.ids, complete: read.complete };
}

async function fetchLockRequests(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ rows: LockRequest[]; complete: boolean }> {
  const read = await readDepositsAwaitingAcknowledgement(
    admin,
    vendorProfileId,
    'vendor_id, event_id, vendor_name, deposit_recorded_at, deposit_acknowledged_at, deposit_proof_url',
  );
  if (read.error) {
    logQueryError('vendor-overview:fetchLockRequests', { message: read.error }, {
      vendor_profile_id: vendorProfileId,
    });
  }
  /*
    💸 WHAT THEY SAY THEY PAID, AND HOW (supplier dashboard v13: "Payment logged = amount · method · receipt"). The
    couple's "Record deposit" writes the PAYMENT LOG (`event_vendor_payments`, its deposit row stamped
    `is_deposit_record`), never the legacy column — so it is read from the log, through the ONE deposit rule
    (`recordedDepositPhp`, `lib/paid-to-vendor.ts`). ONE read for every row on the desk. Refused → each row simply says
    less (no amount), never ₱0.
  */
  const loggedBy = new Map<string, Array<{ amount_php: number | string | null; is_deposit_record: boolean | null; method: string | null }>>();
  const lockIds = read.rows.map((r) => r.vendor_id);
  let loggedRead = true;
  if (lockIds.length > 0) {
    const { data: logged, error: loggedError } = await admin
      .from('event_vendor_payments')
      .select('vendor_id, amount_php, is_deposit_record, method')
      .in('vendor_id', lockIds)
      .eq('is_deposit_record', true);
    if (loggedError) loggedRead = false;
    if (loggedError) logQueryError('vendor-overview:lockLogged', loggedError, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    for (const l of (logged ?? []) as Array<{ vendor_id: string; amount_php: number | string | null; is_deposit_record: boolean | null; method: string | null }>) {
      loggedBy.set(l.vendor_id, [...(loggedBy.get(l.vendor_id) ?? []), l]);
    }
  }
  // 💳 A mark with no payment behind it asks nobody to confirm one. A refused read keeps the row: the yes itself asks again.
  const withPayment = loggedRead ? read.rows.filter((r) => loggedBy.has(r.vendor_id)) : read.rows;
  const rows = await Promise.all(
    withPayment.map(async (r) => ({
      eventId: r.event_id,
      eventVendorId: r.vendor_id,
      // event_vendors.vendor_name is the vendor's own business name — NOT the
      // couple. The couple label comes from the joined event (fetchEventMeta),
      // consistent with how reviews attribute to the event, not personal names.
      coupleName: null,
      // 🔒 A PRIVATE receipt: a short-lived link scoped to the row's own event
      // deposit folder, never the stored value (lib/deposit-proof.server.ts).
      proofUrl: await depositProofDisplayUrl(r.deposit_proof_url, r.event_id),
      recordedAt: r.deposit_recorded_at,
      amountPhp: recordedDepositPhp(loggedBy.get(r.vendor_id) ?? [], null),
      method: (loggedBy.get(r.vendor_id) ?? []).find((l) => l.method?.trim())?.method?.trim() ?? null,
    })),
  );
  return { rows, complete: read.complete };
}

// --- The four answers the desk gained (all vendor's-own-session reads) -------

/*
  ⛔ WHAT IS DELIBERATELY NOT HERE. Some kinds of answer a supplier is asked for
  elsewhere in this product do NOT join this desk, because the answer does not
  work yet — the waitlist pick, a paid crew shift, and "somebody says they paid
  you". A guest's song request used to be on this list too, until #5601 gave it
  a real answer surface of its own (the band's song-desk inbox on
  `on-the-day/live/[eventId]`) — that is not this desk, so it never joined here
  either. `ANSWERS_THAT_DO_NOT_JOIN` in
  `lib/answers-desk.ts` carries the reason on each, in one copy, and the guard
  reads that list rather than a hand-typed one. A row would be a door onto
  nothing: the supplier presses, something says it worked, and nobody is helped.
*/

type OwedReply = {
  threadId: string;
  excerpt: string | null;
  lastMessageAt: string;
};

/**
 * "Which conversations are waiting on ME?" — the LAST message in each accepted
 * thread, kept when the shop did not write it.
 *
 * 🔑 THE QUESTION IS AUTHORSHIP, NOT AN UNREAD MARKER. Reading a message is not
 * answering it, and `count_unread_message_threads()` answers a different
 * question (and only as a total).
 *
 * 🪤 NO SILENT CAP. One batched read, newest first, reduced to the first row per
 * thread. If it ever reaches the cap the truncation is LOGGED — an unreported
 * truncation on this desk would hide exactly the oldest owed answers, which are
 * the rows it exists to surface.
 */
const OWED_REPLY_SCAN_CAP = 2000;

async function fetchOwedThreadReplies(
  supabase: SupabaseClient,
  threadIds: string[],
): Promise<OwedReply[]> {
  if (threadIds.length === 0) return [];
  const { data, error } = await supabase
    .from('chat_messages')
    .select('thread_id, sender_role, body, created_at')
    .in('thread_id', threadIds)
    .order('created_at', { ascending: false })
    .limit(OWED_REPLY_SCAN_CAP);
  if (error) {
    logQueryError('vendor-overview:fetchOwedThreadReplies', error, {
      threadCount: threadIds.length,
    });
    return [];
  }
  const rows = (data ?? []) as Array<{
    thread_id: string;
    sender_role: string | null;
    body: string | null;
    created_at: string;
  }>;
  if (rows.length >= OWED_REPLY_SCAN_CAP) {
    console.warn(
      `[vendor-overview] owed-reply scan hit its ${OWED_REPLY_SCAN_CAP}-row cap over ` +
        `${threadIds.length} threads — the oldest owed replies may be missing from the desk.`,
    );
  }
  const newestPerThread = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    // The last word from a PERSON — an app line ("Booked ✓", "Event date set") is nobody waiting (CHAT-13).
    if (isSystemLine(row.sender_role)) continue;
    if (!newestPerThread.has(row.thread_id)) newestPerThread.set(row.thread_id, row);
  }
  const out: OwedReply[] = [];
  for (const row of newestPerThread.values()) {
    if (!threadOwesReply(row.sender_role)) continue;
    const body = row.body?.trim();
    out.push({
      threadId: row.thread_id,
      // Through the SHIPPED shortener first, never the raw body: a generated
      // message carries markdown a card renders literally. See
      // `shortenGeneratedBody` — one rule, one home.
      excerpt: body ? shortenGeneratedBody(body).slice(0, 140) : null,
      lastMessageAt: row.created_at,
    });
  }
  return out;
}

type MeetingProposal = {
  appointmentId: string;
  eventId: string;
  label: string;
  meetingKind: AppointmentKind;
  location: string | null;
  scheduledAt: string | null;
  durationMin: number | null;
  proposedAt: string;
};

/**
 * Meeting times the COUPLE proposed and this shop has not answered.
 *
 * `initiated_by = 'couple'` is the whole point: `respondAppointment` refuses an
 * answer from the side that proposed, so a vendor-initiated row is not something
 * the vendor can answer — offering it would be a control that refuses the person
 * it is shown to.
 *
 * 🔑 `proposedAt` IS `updated_at`, NOT `created_at`. A propose-new keeps the same
 * row and flips authorship, so `created_at` is the first round's instant — using
 * it would overstate how long this supplier has owed an answer, on a desk whose
 * whole order is who has waited longest.
 *
 * The label resolves without the type catalog (`resolveAppointmentLabel` with no
 * preset map): a custom meeting's own name, else the type in words. One less read
 * on the home page, and it can never render a label from a stale catalog row.
 */
async function fetchCoupleMeetingProposals(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<MeetingProposal[] | null> {
  const { data, error } = await supabase
    .from('event_appointments')
    .select(
      'appointment_id, event_id, kind, type, custom_label, location, scheduled_at, duration_min, updated_at',
    )
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'proposed')
    .eq('initiated_by', 'couple')
    .order('updated_at', { ascending: true });
  if (error) {
    logQueryError('vendor-overview:fetchCoupleMeetingProposals', error, {
      vendor_profile_id: vendorProfileId,
    });
    return null; // T-2: refused ≠ none — the desk says "couldn't load".
  }
  return ((data ?? []) as Array<{
    appointment_id: string;
    event_id: string;
    kind: AppointmentKind;
    type: string;
    custom_label: string | null;
    location: string | null;
    scheduled_at: string | null;
    duration_min: number | null;
    updated_at: string;
  }>).map((r) => ({
    appointmentId: r.appointment_id,
    eventId: r.event_id,
    label: resolveAppointmentLabel({ type: r.type, custom_label: r.custom_label }, {}),
    meetingKind: r.kind,
    location: r.location,
    scheduledAt: r.scheduled_at,
    durationMin: r.duration_min,
    proposedAt: r.updated_at,
  }));
}

type UnsentQuote = {
  proposalId: string;
  publicId: string | null;
  eventId: string | null;
  title: string;
  totalCentavos: number | null;
  createdAt: string;
};

/** Quotes saved as drafts and never sent. See the card push for what this cannot see. */
async function fetchUnsentQuotes(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<UnsentQuote[] | null> {
  const { data, error } = await supabase
    .from('vendor_proposals')
    .select('proposal_id, public_id, event_id, title, total_centavos, created_at')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'draft')
    .order('created_at', { ascending: true });
  if (error) {
    logQueryError('vendor-overview:fetchUnsentQuotes', error, {
      vendor_profile_id: vendorProfileId,
    });
    return null; // T-2: refused ≠ none — the desk says "couldn't load".
  }
  return ((data ?? []) as Array<{
    proposal_id: string;
    public_id: string | null;
    event_id: string | null;
    title: string | null;
    total_centavos: number | null;
    created_at: string;
  }>).map((r) => ({
    proposalId: r.proposal_id,
    publicId: r.public_id,
    eventId: r.event_id,
    title: r.title?.trim() || 'Untitled quote',
    totalCentavos: r.total_centavos,
    createdAt: r.created_at,
  }));
}

// --- Disputed handovers (vendor-readable) ------------------------------------

type DisputedHandover = {
  handoverId: string;
  eventId: string;
  label: string | null;
  deliveredAt: string;
};

async function fetchDisputedHandovers(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<DisputedHandover[]> {
  // booking_handovers has a vendor-read policy keyed on vendor_profile_id, so
  // the vendor's own session resolves these. Fail-soft: the table may not be
  // present pre-migration → empty list, never a thrown page.
  try {
    const { data, error } = await supabase
      .from('booking_handovers')
      .select('handover_id, event_id, label, status, delivered_at')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'disputed')
      .order('delivered_at', { ascending: false });
    if (error) console.error('[supabase-error] lib/vendor-overview.ts · from:booking_handovers.select', error);
    if (error) return [];
    return ((data ?? []) as Array<{
      handover_id: string;
      event_id: string;
      label: string | null;
      delivered_at: string;
    }>).map((r) => ({
      handoverId: r.handover_id,
      eventId: r.event_id,
      label: r.label,
      deliveredAt: r.delivered_at,
    }));
  } catch {
    return [];
  }
}

/**
 * 🗓 ONE SHAPE FOR THE TWO ANSWERS THAT LEFT TODAY (THE ONE BUILD A8) — the desk (`fetchVendorOverviewData`) and the
 * client's Details (`lib/client-day-answers.server.ts`) build the date-change and delete-request cards with these, so
 * the card a supplier answers on Details is byte-for-byte the one Today used to hold.
 */
export function dateChangeCardOf(
  dc: { request_id: string; event_id: string; event_vendor_id: string; from_date: string | null; from_precision: string | null; proposed_date: string; proposed_precision: string; asked_at: string; due_at: string },
  coupleName: string | null,
): Extract<WhatsNewCard, { kind: 'date_change' }> {
  const precisionOf = (p: string | null): 'day' | 'month' | 'year' => (p === 'month' || p === 'year' ? p : 'day');
  return {
    kind: 'date_change',
    id: `datechange-${dc.request_id}`,
    eventId: dc.event_id,
    eventVendorId: dc.event_vendor_id,
    coupleName: coupleName ?? 'A couple',
    fromDate: dc.from_date,
    fromPrecision: precisionOf(dc.from_precision),
    proposedDate: dc.proposed_date,
    proposedPrecision: precisionOf(dc.proposed_precision),
    askedAt: dc.asked_at,
    dueAt: dc.due_at,
  };
}

export function deleteRequestCardOf(
  dr: { eventId: string; eventVendorId: string; requestedAt: string },
  meta: { coupleName: string | null; eventDate: string | null },
): Extract<WhatsNewCard, { kind: 'delete_request' }> {
  return {
    kind: 'delete_request',
    id: `delreq-${dr.eventVendorId}`,
    eventId: dr.eventId,
    eventVendorId: dr.eventVendorId,
    eventDate: meta.eventDate,
    requestedAt: dr.requestedAt,
    coupleName: meta.coupleName ?? 'A couple',
  };
}
