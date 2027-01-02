import { readShopsMainLine } from '@/lib/shops-main-line';
import Link from 'next/link';
import { CopyButton } from '@/app/_components/copy-button';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { actionButtonClass } from '@/components/action-button-class';
import { after } from 'next/server';
import { ArrowLeft, ArrowRight, CheckCircle2, Send, Share, Trash2, XCircle } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchQuoteShopGifts } from '@/lib/shop-gifts.server';
import { QuoteShopGiftNote } from '@/app/_components/quote-shop-gift-note';
import { markProposalViewed } from '@/lib/proposal-send';
import { ONLY_A_HOST_BOOKS } from '@/lib/coordinator-money-scope';
import { NO_NEW_QUOTE } from '@/lib/no-new-quote-words';
import { mayAnswerQuotes, packageRefusalWords, QUOTE_IS_THE_HOSTS, QUOTE_IS_THE_HOSTS_NOTICE } from '@/lib/quote-answer-right';
import { PLUS_GATE_UNKNOWN, PLUS_NEEDS_VERIFIED } from '@/lib/shop-plus-gate';
import { PLUS_TRAY_UNVERIFIED_CTA, PLUS_TRAY_VERIFY_HREF } from '@/lib/chat-plus';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchProposalPaymentMethods, quoteShowsPayDetails } from '@/lib/vendor-payment-methods.server';
import { QUOTE_PAY_DETAILS_LATER, type CoupleFacingMethod } from '@/lib/vendor-payment-methods';
import { PrintButton } from '@/components/print-button';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  PROPOSAL_STATUS_LABEL,
  PROPOSAL_STATUS_TONE,
  proposalStatusWord,
  formatCentavos,
  proposalPaperStatus,
  quoteStatusNow,
  type ProposalLineItem,
  type ProposalStatus,
} from '@/lib/vendor-proposals';
import { manilaTodayIsoFor } from '@/lib/quote-valid-until';
import {
  isResolvedSchedule,
  dueLabel,
  type ResolvedSchedule,
} from '@/lib/proposal-payment-schedule';
import {
  deleteDraftProposal,
  respondToProposal,
  sendProposal,
} from '@/app/vendor-dashboard/proposals/actions';
import { quoteSetnayanGift } from '@/lib/setnayan-gift.server';
import { giftQuoteCopy } from '@/lib/setnayan-gift';
import { coupleLockTarget, type CoupleLockTarget } from '@/lib/lock-door';
import { readThreadShopVerifiedNote } from '@/lib/not-yet-verified.server';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { isCoordinatorProposeLockEnabled } from '@/lib/coordinator-propose-lock';
import { AccordionLockButton } from '@/app/dashboard/[eventId]/vendors/_components/accordion-lock';
import { proposalBackDoor } from '@/lib/proposal-back';
import { fetchThreadLockHandshake } from '@/lib/thread-lock-handshake.server';
import { ASK_THIS_SHOP_AGAIN, mayAskAgain, quoteWasCancelled } from '@/lib/cancelled-quote';
import { ContactShortlistVendorButton } from '@/app/dashboard/[eventId]/vendors/_components/contact-shortlist-vendor-button';
import { readBookedMoney, type BookedMoney } from '@/lib/booked-money-step.server';
import { moneyStepLine, quoteNoteShown } from '@/lib/accepted-quote-terms';
import { depositStepHref } from '@/lib/deposit-pay-step';
import { readQuoteWhere } from '@/lib/booked-call-times.server';
import { BookedWhere, QuoteWhereFact } from '@/app/dashboard/[eventId]/vendors/_components/booked-where';
import { StayForm } from '@/app/_components/stay-form';
import { formatRecordedAt } from '@/lib/recorded-at';
import { getHostUserId, limitedHelperRefusal } from '@/lib/host-gate';
import { ProposalRefused, gateProposal } from './gate';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

export const metadata = { title: 'Quote' };

/**
 * Shared proposal detail + print view — data-link program ③ (corpus
 * 03_Strategy/Vendor_Portal_Event_Data_Link_2026-06-13.md § 3.5).
 *
 * ONE page for both parties; RLS decides who gets in (vendor org sees its
 * own rows incl. drafts; couple/delegates see sent+ rows on their events).
 * The vendor side gets Send/Delete on drafts; the couple side gets
 * Accept/Decline on sent proposals. Print is plain @media-print CSS — same
 * zero-dependency pattern as the seat-plan print pack.
 *
 * Accepting is a SIGNAL, not a booking or a payment — money stays
 * off-platform, and the footer says so (standing payment disclosure).
 */

type ProposalRow = {
  proposal_id: string;
  public_id: string;
  vendor_profile_id: string;
  event_id: string | null;
  title: string;
  merge_snapshot: {
    values?: Record<string, string | null>;
    confirmed_guests?: number;
    resolved_at?: string;
  };
  rendered_body: string;
  rendered_terms: string;
  line_items: ProposalLineItem[];
  total_centavos: number;
  payment_schedule: unknown;
  payment_method_ids: string[] | null;
  status: ProposalStatus;
  valid_until: string | null;
  sent_at: string | null;
  resolved_at: string | null;
  created_at: string;
  /**
   * This quote's own Setnayan-gift switch (owner 2026-09-22). NULL = the quote
   * says nothing and the booking's own answer stands. Read here so the couple
   * is told what the supplier promised WHILE DECIDING rather than only after
   * they accept — see the defect note on `quoteSetnayanGift`.
   */
  includes_setnayan_gift: boolean | null;
  service_card_ids: unknown;
};

function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  // "14 Nov 2026" in Manila — day first. A bare DATE (valid_until) keeps its day;
  // a timestamp (resolved_at, created_at) lands on the Manila day it happened.
  return formatRecordedAt(iso);
}

/**
 * 🪤 `logo_url` DOES NOT ALWAYS HOLD A URL. It holds `r2://bucket/key` for
 * anything uploaded through the shop editor, and a browser cannot fetch that —
 * it renders a broken-image glyph, throws nothing, logs nothing. A proposal is
 * a document a couple prints and keeps, so the letterhead was the one place the
 * vendor's identity had to be right and it was the one place it was raw.
 *
 * Same shape as `app/v/[slug]/page.tsx`. Swallows presign failures on purpose:
 * the letterhead already renders with no logo for a vendor who never uploaded
 * one, and the business name below it carries the identity either way.
 */
async function resolveDisplayUrl(value: string | null | undefined): Promise<string | null> {
  try {
    return await displayUrlForStoredAsset(value);
  } catch {
    return null;
  }
}

type Props = {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{ notice?: string }>;
};

export default async function ProposalDetailPage({ params, searchParams }: Props) {
  const { publicId } = await params;
  const search = await searchParams;
  // Sign-in and "not yours" were decided by ./layout.tsx before streaming (same request, same answer — ./gate.tsx).
  const gate = await gateProposal(publicId);
  if (gate.refused) return <ProposalRefused why={gate.refused} />;
  const { supabase, user } = gate;
  // ⏳ Expiry wins (N9): the quote page says "Expired" past its date, as the chat and the Quotes panel do.
  const raw = gate.data as ProposalRow & { valid_until_legacy: boolean | null };
  const proposal: ProposalRow = { ...raw, status: quoteStatusNow(raw, manilaTodayIsoFor(Date.now())) };

  // Which side is looking? Org membership decides.
  const ownProfile = await fetchOwnVendorProfile(supabase, user.id);
  const isVendorSide = ownProfile?.vendor_profile_id === proposal.vendor_profile_id;

  // Mark-on-VIEW: the couple opening a delivered quote flips it sent→viewed so the
  // vendor sees "your quote was opened". Fire off the request path; the RPC
  // re-verifies customer-side membership + only transitions sent→viewed. No-op for
  // the vendor's own preview or an already-viewed proposal. "Opened" is the hosts' word to the shop: a host's look, or
  // that of the coordinator who works for them, never a helper's. (The token-settle side
  // of this was retired with the lead-token HOLD path.)
  if (!isVendorSide && proposal.status === 'sent' && proposal.event_id && (await getHostUserId(proposal.event_id)) !== null) {
    after(() => markProposalViewed(proposal.public_id, user.id));
  }

  // Accept / Decline are drawn only for the hosts.
  const pending = !isVendorSide && (proposal.status === 'sent' || proposal.status === 'viewed');
  const settles = pending || (!isVendorSide && proposal.status === 'accepted');
  const mayAnswer = settles && proposal.event_id ? await mayAnswerQuotes(supabase, proposal.event_id) : true;
  // Booking an accepted quote is a host's too; anybody else reads that it waits for them.
  const mayBook = mayAnswer || isCoordinatorProposeLockEnabled();

  // Letterhead — vendor business identity (falls back to the frozen snapshot).
  // ⚠ `location_city`, NOT `city` — public.vendor_profiles has no `city`.
  // PostgREST 42703s on ONE unknown column and fails the WHOLE row, so this
  // letterhead silently lost `business_name` AND `logo_url` too and every
  // proposal fell back to the frozen snapshot (or the "Your vendor" placeholder).
  const { data: vendorProfile, error: vendorProfileError } = await supabase
    .from('vendor_profiles')
    .select('business_name, logo_url, location_city')
    .eq('vendor_profile_id', proposal.vendor_profile_id)
    .maybeSingle();
  if (vendorProfileError) {
    logQueryError('proposals/[publicId]:letterhead', vendorProfileError, {
      vendorProfileId: proposal.vendor_profile_id,
    });
  }
  const businessName =
    vendorProfile?.business_name ??
    proposal.merge_snapshot.values?.business_name ??
    'Your supplier';
  // Resolved ONCE for this render — see resolveDisplayUrl: the stored value is
  // an `r2://` reference, not something an <img> can load.
  const logoDisplayUrl = await resolveDisplayUrl(vendorProfile?.logo_url ?? null);

  const snapshotAt = fmtDate(proposal.merge_snapshot.resolved_at ?? proposal.created_at);
  const confirmed = proposal.merge_snapshot.confirmed_guests;
  const lineItems = proposal.line_items ?? [];

  // Payment schedule (§ 8) — frozen-on-send snapshot; {} on older proposals.
  const schedule: ResolvedSchedule | null = isResolvedSchedule(proposal.payment_schedule)
    ? (proposal.payment_schedule as ResolvedSchedule)
    : null;

  // Accepted payment methods (§ 9) — the vendor_proposals RLS read above already
  // gated access (vendor org, or couple/moderator on their event), so resolve
  // the vendor's picked (or all-approved) methods via the admin client. Empty
  // method_ids = show all approved. Fail-soft to [].
  const methodIds = Array.isArray(proposal.payment_method_ids) ? proposal.payment_method_ids : [];
  // Names only until the booking is confirmed: the account never leaves the server before that.
  const payDetailsOpen = await quoteShowsPayDetails(createAdminClient(), {
    eventId: proposal.event_id,
    vendorProfileId: proposal.vendor_profile_id,
  });
  const paymentMethods: CoupleFacingMethod[] = await fetchProposalPaymentMethods({
    adminClient: createAdminClient(),
    vendorProfileId: proposal.vendor_profile_id,
    methodIds,
    detailsOpen: payDetailsOpen,
  });

  /**
   * THE SETNAYAN GIFT, IN PHOTOGRAPHS (C1 · owner 2026-09-09). When this
   * supplier's card said yes to the gift, the quote is where the couple first
   * learns how many free Papic photos it means — "a gift named at the moment of
   * decision closes; a gift revealed after booking is only a thank-you".
   *
   * Counted from THIS quote's total through the same fee and the same live
   * ladder that will price the supplier's bill, and shown only when that bill
   * will really carry it (the card's yes, a Setnayan-sourced client, outside
   * the first five free bookings). Otherwise nothing is said — never "0".
   * The couple is told PHOTOS, never pesos; the supplier also sees what it
   * adds to their booking-fee bill, because they are the one paying it.
   *
   * Runs after the RLS read above proved this viewer may see the quote.
   */
  const gift =
    proposal.event_id &&
    proposal.total_centavos > 0 &&
    !['declined', 'expired', 'superseded'].includes(proposal.status)
      ? await quoteSetnayanGift(createAdminClient(), {
          eventId: proposal.event_id,
          vendorProfileId: proposal.vendor_profile_id,
          amountCentavos: proposal.total_centavos,
          /*
            THIS QUOTE'S OWN SWITCH (owner 2026-09-22). Without it this page
            asked only what the BOOKING carries, which reads the switch only
            once the quote is accepted — so a sent quote with the gift switched
            on showed the couple nothing while the supplier had been shown the
            photo count. The gift is named at the moment of decision, not after.
          */
          quoteSwitch: proposal.includes_setnayan_gift ?? null,
        })
      : null;

  /*
    🎁 THE SHOP'S OWN GIFT on this quote (owner 2026-11-04) — Papic credits from the supplier's gift stock, promised on
    the quote and given when the couple's first payment clears. Read after the RLS read above proved this viewer may
    see the quote; a failed read says nothing rather than invent a gift (and the supplier's composer said it first).
  */
  const shopGifts =
    !['declined', 'expired', 'superseded'].includes(proposal.status)
      ? await fetchQuoteShopGifts(createAdminClient(), {
          proposalId: proposal.proposal_id,
          vendorProfileId: proposal.vendor_profile_id,
          eventId: proposal.event_id ?? null,
        })
      : null;

  /** The gift block's two lines, from the ONE shared copy (see giftQuoteCopy). */
  const giftCopy = giftQuoteCopy(gift, isVendorSide ? 'supplier' : 'couple', {
    businessName,
    // 🏅 A free booking fee (badge reward) covers the gift — the supplier is billed nothing for it (owner 2026-11-05).
    freeWithBadge: gift?.freeWithBadge === true,
  });

  /**
   * Accepting only shortlists the shop at a price (respond_vendor_proposal
   * upserts an event_vendors row, status 'shortlisted') — it does not book
   * anything. The couple's own next action is pressing Lock on that shop's
   * workspace page, which asks the supplier and only THEN books. Without this,
   * the accepted page just says "Accepted on <date>" and stops — the exact
   * dead end the owner's live test would hit on day one (build plan, step 9).
   *
   * Resolve the shop's `event_vendors.vendor_id` (the workspace route's own
   * [vendorId] param — see that page's header comment) the same way accept
   * wrote it: by (event_id, marketplace_vendor_id). Couple/moderator RLS on
   * event_vendors already admits this reader (same membership the proposal
   * row itself required to reach this page).
   */
  /*
    ⚠ THE DOOR IS THE BENCH, NOT THE WORKSPACE (AREA-CHAT, 2026-09-19). This
    used to link `/vendors/${pick.vendor_id}/workspace`, a page that holds no
    Lock control at all (the one lock path mounts on the Vendors page — see
    `lib/lock-door.ts`), and since #5614 a bare workspace landing redirects to
    the conversation. The pick row is still what gates the block: no row, no
    "ask them to lock" — and the row's own category opens the bench on the
    right tile.
  */
  /*
    ONCE BOOKED, THE PAGE SAYS SO (owner, live, 2026-09-20). A booked quote's
    page still read "nothing is booked or paid until you Lock" and offered "Go
    ask … to lock". The one rule (`readBookedMoney` → `moneyStep`) decides: a
    booked pick replaces the lock prompt with the next money step and a link to
    "Amount to pay"; an unbooked pick keeps the lock prompt.
  */
  let bookedMoney: BookedMoney | null = null;
  if (proposal.status === 'accepted' && proposal.event_id) {
    const read = await readBookedMoney(isVendorSide ? createAdminClient() : supabase, {
      eventId: proposal.event_id,
      vendorProfileId: proposal.vendor_profile_id,
      viewer: isVendorSide ? 'vendor' : 'couple',
    });
    if (read.step.kind !== 'not_booked') bookedMoney = read;
  }
  const noteShown = quoteNoteShown(proposal.rendered_body, proposal.status === 'accepted');

  /**
   * THE WAY BACK (owner, live, 2026-09-20: *"when i click view proposal, it
   * opens the proposal, but when i press back, it doesn't go back."*).
   *
   * Every door into this page is a thread door — the chat's quote card, the
   * Decisions view's "See the quote", the Payments tab the chat links to —
   * and the control in the corner walked off to the Vendors bench instead. The
   * thread is resolved from the quote itself, on the same (event_id,
   * vendor_profile_id) pair the workspace uses for its chat deep-link, so the
   * way back is right even for an arrival nobody linked: an email, a bookmark,
   * a refresh. See lib/proposal-back.ts for why this is RESOLVED and not a
   * `?from=` the caller supplies.
   *
   * The supplier's own copy goes through the admin client for the same reason
   * `readBookedMoney` above does — a vendor org holds no `chat_threads` row
   * under the couple's policies.
   */
  let backThreadId: string | null = null;
  if (proposal.event_id) {
    const { data: threadRow, error: threadError } = await (isVendorSide
      ? createAdminClient()
      : supabase)
      .from('chat_threads')
      .select('thread_id')
      .eq('event_id', proposal.event_id)
      .eq('vendor_profile_id', proposal.vendor_profile_id)
      .maybeSingle();
    if (threadError) {
      // A refused read costs the WORDS, never the control — proposalBackDoor
      // falls back to the destination this page has always had.
      logQueryError('proposals/[publicId]:backThread', threadError, {
        eventId: proposal.event_id,
        vendorProfileId: proposal.vendor_profile_id,
      });
    } else if (threadRow) {
      backThreadId = (threadRow as { thread_id: string }).thread_id;
    }
  }
  const backDoor = proposalBackDoor({
    isVendorSide,
    eventId: proposal.event_id,
    threadId: backThreadId,
  });

  let lockTarget: CoupleLockTarget | null = null;
  if (!isVendorSide && proposal.status === 'accepted' && proposal.event_id && !bookedMoney) {
    const { row: pick, error: pickError } = await readShopsMainLine<{ vendor_id: string; category: string | null }>(
      supabase,
      { eventId: proposal.event_id, vendorProfileId: proposal.vendor_profile_id },
      'vendor_id, category',
    );
    if (pickError) {
      logQueryError('proposals/[publicId]:acceptedPick', pickError, {
        eventId: proposal.event_id,
        vendorProfileId: proposal.vendor_profile_id,
      });
    } else if (pick) {
      lockTarget = coupleLockTarget(
        proposal.event_id,
        pick.vendor_id,
        pick.category,
      );
      // The Book confirm tells the couple when this shop is not yet verified (owner 16 Nov) — the chat's own read.
      const note = await readThreadShopVerifiedNote(createAdminClient(), proposal.vendor_profile_id);
      lockTarget.notYetVerified = note !== null;
      lockTarget.papersRenewing = note === 'renewing';
    }
  }

  /*
    ITS BOOKING WAS CANCELLED (owner, 25 Dec 2026): the page says "Cancelled" to both sides, and the couple can ask the
    shop again from here. A refused read leaves the page as it was — never a guessed "Cancelled".
  */
  let cancelled = false;
  let askAgain = false;
  if (proposal.event_id && !bookedMoney && (proposal.status === 'accepted' || proposal.status === 'superseded')) {
    const reader = isVendorSide ? createAdminClient() : supabase;
    const [handshake, newer] = await Promise.all([
      fetchThreadLockHandshake(reader, { eventId: proposal.event_id, vendorProfileId: proposal.vendor_profile_id }),
      reader
        .from('vendor_proposals')
        .select('proposal_id')
        .eq('event_id', proposal.event_id)
        .eq('vendor_profile_id', proposal.vendor_profile_id)
        .neq('status', 'draft')
        .gt('created_at', proposal.created_at)
        .limit(1),
    ]);
    if (newer.error) {
      logQueryError('proposals/[publicId]:newerQuote', newer.error, { eventId: proposal.event_id });
    } else {
      const facts = { status: proposal.status, isLatest: (newer.data ?? []).length === 0, handshake };
      cancelled = quoteWasCancelled(facts);
      // Asking a shop is a change to Suppliers, as the button's own action says.
      askAgain = !isVendorSide && mayAskAgain(facts) && (await limitedHelperRefusal(proposal.event_id, 'vendors')) === null;
    }
    if (cancelled) lockTarget = null;
  }

  const cancelledLine = isVendorSide
    ? 'This price no longer stands. If the couple asks again, send a new quote.'
    : `This price no longer stands. Ask ${businessName} for a new quote.`;
  const paperStatus = proposalPaperStatus(proposal.status, cancelled);

  /*
    📍 WHERE, ON THE QUOTE (owner 2026-11-01: *"The can set it even on quotation"* — DECISION_LOG "MANY VENUES PER
    EVENT; SUPPLIERS PICK THEIR CHAPTERS; COORDINATORS ARE EVERYWHERE"; plan: best set on the quote, since it changes
    the price). The couple picks the chapters this supplier works, right here; the supplier who sent it reads what was
    picked (through the admin client, as the rest of their copy of this page reads the couple's side). A shop not on the
    couple's list for the event yet has nothing to pick on — no row is drawn.
  */
  // The database keeps picking them to the hosts: anybody else on the event reads what was picked.
  const picksWhere = !isVendorSide && proposal.event_id ? await mayAnswerQuotes(supabase, proposal.event_id) : false;
  const quoteWhere = proposal.event_id
    ? await readQuoteWhere(isVendorSide ? createAdminClient() : supabase, proposal.event_id, proposal.vendor_profile_id)
    : null;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10 sm:px-6 print:max-w-none print:space-y-4 print:py-2">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {/* ⚖ THE CONTROL NAMES WHERE IT GOES. It said "Back" and went to the
            bench; a word that describes the destination is the difference
            between a control that lost your place and one that offers a
            different screen on purpose. `event_id` being NULL (the couple
            deleted the celebration) and a refused thread read both land on the
            pre-existing destinations — see lib/proposal-back.ts. */}
        <Link
          href={backDoor.href}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink/60 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" /> {backDoor.label}
        </Link>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PROPOSAL_STATUS_TONE[cancelled ? 'superseded' : proposal.status]}`}
            data-quote-cancelled={cancelled ? '' : undefined}
          >
            {proposalStatusWord(proposal.status, cancelled)}
          </span>
          <PrintButton label="Print" />
        </div>
      </div>

      {search.notice === 'send_failed' || search.notice === 'respond_failed' ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          That didn&rsquo;t go through — refresh and try again.
        </p>
      ) : null}
      {search.notice === QUOTE_IS_THE_HOSTS_NOTICE && mayAnswer ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {QUOTE_IS_THE_HOSTS}
        </p>
      ) : null}
      {mayAnswer && packageRefusalWords(search.notice) ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {packageRefusalWords(search.notice)}
        </p>
      ) : null}
      {/* ⏳ Accept refused: its Valid until passed (QUOTE_EXPIRED). */}
      {search.notice === 'quote_expired' ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          This quotation expired before it was accepted. The supplier is sending a new one.
        </p>
      ) : null}
      {/* S5 · sending this would supersede an ACCEPTED quote the booking rests on. */}
      {search.notice === 'send_deal_locked' ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {NO_NEW_QUOTE.deal_locked} Your draft was kept.
        </p>
      ) : null}
      {/* 📅 No lifetime quotation (2026-11-09). */}
      {search.notice === 'send_needs_valid_until' ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          Pick how long this quote is valid before you send it. Your draft was kept.
        </p>
      ) : null}
      {/* 🪪 A quote needs a verified shop (sendProposal asks `shopPlusGate`) — the chat door's words and its Get verified door. */}
      {search.notice === 'send_plus_unverified' ? (
        <p role="alert" data-send-plus="unverified" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {PLUS_NEEDS_VERIFIED} Nothing was sent; your draft was kept.{' '}
          <Link href={PLUS_TRAY_VERIFY_HREF} className="font-semibold underline">
            {PLUS_TRAY_UNVERIFIED_CTA}
          </Link>
        </p>
      ) : null}
      {search.notice === 'send_plus_unknown' ? (
        <p role="alert" data-send-plus="unknown" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {PLUS_GATE_UNKNOWN} Nothing was sent; your draft was kept.
        </p>
      ) : null}
      {search.notice === 'send_lock_requested' ? (
        <p role="alert" className="rounded-lg bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          {NO_NEW_QUOTE.lock_requested} Your draft was kept.
        </p>
      ) : null}

      {/* Letterhead */}
      <header className="border-b border-ink/15 pb-4">
        {paperStatus ? (
          <p className="mb-3 hidden text-sm font-semibold uppercase tracking-wide text-ink print:block" data-paper-status="">
            {paperStatus}
          </p>
        ) : null}
        <div className="flex items-center gap-3">
          {logoDisplayUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoDisplayUrl}
              alt=""
              className="h-12 w-12 shrink-0 rounded-lg border border-ink/10 object-cover"
            />
          ) : null}
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold">{businessName}</p>
            {vendorProfile?.location_city ? (
              <p className="text-xs text-ink/55">{vendorProfile.location_city}</p>
            ) : null}
          </div>
        </div>
        <h1 className="mt-4 break-words text-2xl font-semibold tracking-tight">{proposal.title}</h1>
        <p className="mt-1 text-xs text-ink/50">
          {proposal.public_id}
          {snapshotAt ? ` · details as of ${snapshotAt}` : ''}
          {typeof confirmed === 'number' ? ` · ${confirmed} confirmed guests at that time` : ''}
          {proposal.valid_until ? ` · valid until ${fmtDate(proposal.valid_until)}` : ''}
        </p>
      </header>

      {/* An event with no chapters has nothing to pick here yet: no Where row until there is one. */}
      {quoteWhere && quoteWhere.kind !== 'none' && !(quoteWhere.kind !== 'unread' && quoteWhere.where.kind === 'no_chapters') && proposal.event_id ? (
        <section data-quote-where={quoteWhere.kind} aria-label="Where">
          {quoteWhere.kind === 'unread' ? (
            <QuoteWhereFact where={{ kind: 'unread' }} />
          ) : !picksWhere ? (
            <QuoteWhereFact where={quoteWhere.where} />
          ) : (
            <BookedWhere eventId={proposal.event_id} vendorId={quoteWhere.vendorId} where={quoteWhere.where} booked={quoteWhere.booked} />
          )}
        </section>
      ) : null}

      {/* Body */}
      <section className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink/85">
        {noteShown || 'No quote text.'}
      </section>

      {/* Line items */}
      {lineItems.length > 0 || proposal.total_centavos > 0 ? (
        <section className="rounded-xl border border-ink/10 bg-cream/60 p-4 print:rounded-none print:border-x-0 print:bg-transparent print:px-0">
          {lineItems.length > 0 ? (
            <ul className="divide-y divide-ink/10">
              {lineItems.map((item, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3 py-2 print:break-inside-avoid">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{item.label}</p>
                    {item.detail ? <p className="break-words text-xs text-ink/50">{item.detail}</p> : null}
                  </div>
                  {item.amount_centavos ? (
                    <span className="shrink-0 text-sm tabular-nums text-ink/70">
                      {formatCentavos(item.amount_centavos)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {proposal.total_centavos > 0 ? (
            <p className="mt-2 flex items-baseline justify-between border-t border-ink/15 pt-3 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatCentavos(proposal.total_centavos)}</span>
            </p>
          ) : null}
          {gift ? (
            <div
              data-testid="quote-setnayan-gift"
              className="mt-3 rounded-lg border border-mulberry-600/25 bg-mulberry-600/5 px-3 py-2.5"
            >
              {/* ONE copy of this sentence, shared with the COMPOSER — see
                  giftQuoteCopy. These four strings used to live here inline
                  while lib/setnayan-gift.ts held a second, unmounted pair that
                  the guard faced instead. */}
              <p className="text-sm font-semibold text-mulberry-600">
                {giftCopy?.headline}
              </p>
              <p className="mt-0.5 text-xs text-ink/60">{giftCopy?.detail}</p>
            </div>
          ) : null}
          {shopGifts ? (
            <QuoteShopGiftNote
              credits={shopGifts.credits}
              given={shopGifts.given}
              unlocks={shopGifts.unlocks}
              unlocksGiven={shopGifts.unlocksGiven}
              items={shopGifts.items}
              shopName={businessName}
              side={isVendorSide ? 'supplier' : 'couple'}
            />
          ) : null}
        </section>
      ) : null}

      {/* Payment schedule (§ 8) */}
      {schedule ? (
        <section className="rounded-xl border border-ink/10 p-4 print:rounded-none print:border-x-0 print:px-0">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/55">Payment schedule</h2>
          <ul className="mt-2 divide-y divide-ink/10">
            {schedule.installments.map((inst) => (
              <li key={inst.seq} className="flex items-baseline justify-between gap-3 py-2 print:break-inside-avoid">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {inst.label}
                    {inst.is_downpayment ? (
                      <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-[10px] font-medium text-terracotta-700">
                        books the date
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-ink/50">
                    {dueLabel(inst.due, inst.offset_days)}
                    {inst.credit_applied_centavos > 0
                      ? ` · crew-meal credit −${formatCentavos(inst.credit_applied_centavos)}`
                      : ''}
                  </p>
                </div>
                <span className="text-sm font-medium tabular-nums text-ink/80">
                  {formatCentavos(inst.amount_centavos)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-baseline justify-between border-t border-ink/15 pt-3 text-sm font-semibold">
            <span>Total across payments</span>
            <span className="tabular-nums">{formatCentavos(schedule.total_centavos)}</span>
          </p>
          {schedule.credit_centavos > 0 ? (
            <p className="mt-1 text-xs text-success-700">
              A crew-meal credit of {formatCentavos(schedule.credit_centavos)} is applied to your final
              payment — your first payment is unaffected.
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Accepted payment methods (§ 9) — how to pay */}
      {paymentMethods.length > 0 ? (
        <section className="rounded-xl border border-ink/10 p-4 print:rounded-none print:border-x-0 print:px-0">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/55">How to pay</h2>
          {payDetailsOpen ? null : (
            <div className="mt-2 space-y-1">
              <p className="text-sn-md font-medium text-ink">{[...new Set(paymentMethods.map((m) => m.label))].join(' · ')}</p>
              <p className="text-sn-sm text-ink/70">{QUOTE_PAY_DETAILS_LATER[isVendorSide ? 'shop' : 'client']}</p>
            </div>
          )}
          {payDetailsOpen ? (
          <ul className="mt-2 space-y-3">
            {paymentMethods.map((m) => (
              <li key={m.payment_method_id} className="rounded-lg border border-ink/10 bg-cream/50 p-3 print:break-inside-avoid">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {m.label}
                    {m.provider && m.provider !== m.label ? <span className="text-ink/50"> · {m.provider}</span> : null}
                  </p>
                  {m.is_primary ? (
                    <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-[10px] font-medium text-terracotta-700">
                      preferred
                    </span>
                  ) : null}
                </div>
                {m.account_name ? (
                  <p className="mt-1 text-xs text-ink/70">
                    {m.account_name}
                    {m.account_number ? ` · ${m.account_number}` : ''}
                  </p>
                ) : m.account_number ? (
                  <p className="mt-1 text-xs text-ink/70">{m.account_number}</p>
                ) : null}
                {/* 📋 Text is not selectable (owner 27 Nov 2026, R1): the account number is copied with a button. */}
                {m.account_number ? (
                  <div className="mt-1.5">
                    <CopyButton value={m.account_number} label="Copy account no." />
                  </div>
                ) : null}
                {m.method_type === 'link' && m.link_url ? (
                  <a
                    href={m.link_url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="mt-1 inline-block break-all text-xs font-medium text-terracotta-700 underline"
                  >
                    {m.link_domain ?? m.link_url}
                  </a>
                ) : null}
                {m.method_type === 'qr' && m.qr_display_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.qr_display_url}
                    alt={`${m.label} QR code`}
                    className="mt-2 h-40 w-40 rounded-lg border border-ink/10 object-contain"
                  />
                ) : null}
                {/* 💾 Long-press save is gone (owner 27 Nov 2026, R1): the QR is saved with a button. */}
                {m.method_type === 'qr' && m.qr_display_url ? (
                  <div className="mt-1.5">
                    <SaveFileLink href={m.qr_display_url} filename={`${m.label} QR.png`} className={actionButtonClass('neutral')}>
                      <Share aria-hidden className="h-4 w-4" strokeWidth={1.9} />
                      Save QR
                    </SaveFileLink>
                  </div>
                ) : null}
                {m.note ? <p className="mt-1 text-xs text-ink/50">{m.note}</p> : null}
              </li>
            ))}
          </ul>
          ) : null}
        </section>
      ) : null}

      {/* Terms */}
      {proposal.rendered_terms ? (
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/55">Terms</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink/75">
            {proposal.rendered_terms}
          </p>
        </section>
      ) : null}

      {/* Actions */}
      {isVendorSide && proposal.status === 'draft' ? (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <NotThroughForm action={sendProposal}>
            <input type="hidden" name="proposal_id" value={proposal.proposal_id} />
            <input type="hidden" name="public_id" value={proposal.public_id} />
            <SubmitButton
              pendingLabel="Sending…"
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-cream"
            >
              <Send aria-hidden className="h-4 w-4" /> Send to couple
            </SubmitButton>
          </NotThroughForm>
          <NotThroughForm action={deleteDraftProposal}>
            <input type="hidden" name="proposal_id" value={proposal.proposal_id} />
            <SubmitButton
              pendingLabel="Removing…"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink/20 px-4 py-2 text-sm font-medium text-ink/70 hover:text-red-700"
            >
              <Trash2 aria-hidden className="h-4 w-4" /> Delete draft
            </SubmitButton>
          </NotThroughForm>
          <p className="w-full text-xs text-ink/45">
            Sending freezes these numbers — RSVP changes after today won&rsquo;t alter this
            quote.
          </p>
        </div>
      ) : null}

      {pending && !mayAnswer ? (
        <p className="rounded-lg bg-ink/[0.05] px-3 py-2 text-sm text-ink/70 print:hidden" data-quote-hosts-answer="">
          {QUOTE_IS_THE_HOSTS}
        </p>
      ) : null}

      {pending && mayAnswer ? (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <StayForm door="svProposals.respondToProposal" action={respondToProposal}>
            <input type="hidden" name="proposal_id" value={proposal.proposal_id} />
            <input type="hidden" name="public_id" value={proposal.public_id} />
            <input type="hidden" name="response" value="accepted" />
            <SubmitButton
              pendingLabel="Accepting…"
              className="inline-flex items-center gap-1.5 rounded-lg bg-success-700 px-4 py-2 text-sm font-medium text-white"
            >
              <CheckCircle2 aria-hidden className="h-4 w-4" /> Accept quote
            </SubmitButton>
          </StayForm>
          <StayForm door="svProposals.respondToProposal" action={respondToProposal}>
            <input type="hidden" name="proposal_id" value={proposal.proposal_id} />
            <input type="hidden" name="public_id" value={proposal.public_id} />
            <input type="hidden" name="response" value="declined" />
            <SubmitButton
              pendingLabel="Declining…"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink/20 px-4 py-2 text-sm font-medium text-ink/70"
            >
              <XCircle aria-hidden className="h-4 w-4" /> Decline
            </SubmitButton>
          </StayForm>
          <p className="w-full text-xs text-ink/45">
            Accepting tells {businessName} you accept this price. Nothing is booked, and it doesn&rsquo;t
            charge you anything.
          </p>
          {/* 📜 Terms at Accept (Unichat part H2, 20 Nov 2026): said beside the press, only when this quote states terms. */}
          {proposal.rendered_terms.trim() ? (
            <p className="w-full text-xs font-medium text-ink/70" data-quote-terms-at-accept="">
              Accepting means you agree to {businessName}&rsquo;s terms above.
            </p>
          ) : null}
        </div>
      ) : null}

      {proposal.resolved_at && !cancelled ? (
        <p className="text-xs text-ink/50 print:hidden">
          {PROPOSAL_STATUS_LABEL[proposal.status]} on {fmtDate(proposal.resolved_at)}.
        </p>
      ) : null}

      {/* The next-step block. Accepting only shortlists {businessName} at this
          price — it is not a booking. Say so, and point at the one action that
          books them: asking the shop to Lock. */}
      {bookedMoney ? (
        <section className="rounded-xl border border-success-300 bg-success-50 p-4 print:hidden">
          <p className="text-sm font-semibold text-success-800">
            {isVendorSide
              ? 'Booked — this quote is your agreement with the couple.'
              : `Booked — this quote is your agreement with ${businessName.replace(/\.$/, '')}.`}
          </p>
          <p className="mt-1 text-sm text-ink/80">
            {moneyStepLine(bookedMoney.step, isVendorSide ? 'vendor' : 'couple', businessName, { records: mayAnswer })}
          </p>
          {!isVendorSide && mayAnswer && bookedMoney.step.kind !== 'not_tracked' && bookedMoney.eventVendorId && proposal.event_id ? (
            <Link
              href={depositStepHref(proposal.event_id, bookedMoney.eventVendorId)}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-mulberry px-4 text-sm font-medium text-cream hover:bg-mulberry-600"
            >
              Amount to pay <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          ) : null}
        </section>
      ) : cancelled ? (
        <section className="rounded-xl bg-frame p-4 shadow-sn-frame print:hidden">
          <p className="text-sm font-semibold">This booking was cancelled.</p>
          <p className="mt-1 text-sm text-ink/80">{cancelledLine}</p>
          {askAgain && proposal.event_id ? (
            <ContactShortlistVendorButton
              eventId={proposal.event_id}
              vendorProfileId={proposal.vendor_profile_id}
              askAgain={{ serviceIds: Array.isArray(proposal.service_card_ids) ? proposal.service_card_ids.map(String) : null }}
              label={ASK_THIS_SHOP_AGAIN}
              pendingLabel="Asking…"
              className={actionButtonClass('brand', { filled: true, extra: 'min-h-11' })}
              wrapperClassName="mt-3"
            />
          ) : null}
        </section>
      ) : lockTarget && !mayBook ? (
        <p className="rounded-lg bg-ink/[0.05] px-3 py-2 text-sm text-ink/70 print:hidden" data-quote-hosts-book="">
          {ONLY_A_HOST_BOOKS}
        </p>
      ) : lockTarget ? (
        <section className="rounded-xl border border-terracotta/30 bg-terracotta/[0.06] p-4 print:hidden">
          {/* The confirm button itself — the same control and server action the chat
              card and the Suppliers page mount — not a sentence sending them off to find it. */}
          {lockTarget.groupId ? (
            <AccordionLockButton
              eventId={lockTarget.eventId}
              groupId={lockTarget.groupId}
              groupLabel={lockTarget.groupLabel}
              vendorId={lockTarget.vendorId}
              vendorName={businessName}
              isVerified={lockTarget.notYetVerified ? false : undefined}
              papersRenewing={lockTarget.papersRenewing === true}
              label={
                isLockHandshakeEnabled()
                  ? `Ask ${businessName} to confirm your booking`
                  : `Book ${businessName}`
              }
              pendingLabel={isLockHandshakeEnabled() ? 'Asking…' : 'Booking…'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-mulberry px-4 text-sm font-medium text-cream hover:bg-mulberry-600 disabled:opacity-60"
              wrapperClassName="flex w-full flex-col items-start"
            />
          ) : (
            <Link
              href={lockTarget.benchHref}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-mulberry px-4 text-sm font-medium text-cream hover:bg-mulberry-600"
            >
              Book on your Suppliers page <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          )}
        </section>
      ) : null}

      {/* Standing payment disclosure — every payment-adjacent surface. */}
      <footer className="border-t border-ink/10 pt-3 text-[11px] leading-relaxed text-ink/45">
        Prices on this quote are set by {businessName.replace(/\.$/, '')}. You pay the supplier directly —
        Setnayan never holds this money. Verify account details with your supplier through a
        channel you trust before paying.
      </footer>
    </main>
  );
}
