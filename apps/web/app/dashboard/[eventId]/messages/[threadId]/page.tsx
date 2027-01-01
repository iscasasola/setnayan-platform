import { knownEventDay } from '@/lib/event-date-words';
import { threadAsItStands } from '@/lib/withdrawn-ask';
import { ContactShortlistVendorButton } from '@/app/dashboard/[eventId]/vendors/_components/contact-shortlist-vendor-button';
import { readChatLastLines } from '@/lib/chat-last-lines';
import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { ChatHost } from '@/lib/chat-hosts';
import { readCoupleChatStripPeople } from '@/lib/chat-strip-people.server';
import { WHISPER_AUDIENCE_UNREAD, readHostsWhisper, type WhisperAudience } from '@/lib/chat-whisper.server';
import { fetchCoupleThreads, fetchMessages, fetchMessagesMasked, fetchThreadById, formatChatTimestamp } from '@/lib/chat';
import { ConversationColumn } from '@/app/_components/chat/conversation-column';
import { buildCoupleConversationRows, readStandingExtras } from '@/lib/conversation-list';
import { interestLabeller } from '@/lib/thread-interest-labels.server';
import { sendChatMessage, markThreadRead } from '@/lib/chat-actions';
import { getThreadBlockState } from '@/lib/chat-block';
import { withdrawInquiry } from '@/app/dashboard/[eventId]/messages/actions';
import { nameForThread, readCoupleThreadSupplierNames } from '@/lib/chat-supplier-names';
import { canonicalServiceToPlanGroupId } from '@/lib/wedding-plan-groups';
import { closingCopy } from '@/lib/thread-closing-copy';
import { PAX_UNREAD, PAX_UNREAD_WORDS, resolveLivePaxWithSource } from '@/lib/pax';
import { pricedCounts } from '@/lib/guest-count-given';
import { eventsWithNoCountGiven } from '@/lib/guest-count-given.server';
import { YOUR_ESTIMATE } from '@/lib/live-pax-source';
import { parseThreadView } from '@/lib/thread-view';
import { CHAT_IS_YOUR_SHOPS } from '@/lib/closed-chats';
import { readClosedChatsWords } from '@/lib/closed-chats.server';
import { CoupleChatsEmpty } from '../_components/couple-chats-empty';
import { createAdminClient } from '@/lib/supabase/admin';
import { deriveThreadStage } from '@/lib/vendor-thread-stage';
import { THREAD_STAGE_HAS_AGREEMENT } from '@/lib/vendor-thread-tools';
import { buildSupplierStanding } from '@/lib/supplier-standing';
import {
  fetchThreadChangeOrders,
  fetchThreadPayments,
  fetchLiveQuoteTotalPhp,
} from '@/lib/thread-decision-sources.server';
import { ChatMessageStream } from '@/app/_components/chat-message-stream';
import { fetchThreadLockHandshake } from '@/lib/thread-lock-handshake.server';
import { ChatSendForm } from '@/app/_components/chat-send-form';
import { CHAT_IS_READ_ONLY } from '@/lib/chat-write-right';
import { NegotiationComposerMenu } from '@/app/_components/negotiation-composer-menu';
import { ChatThreadMenu } from '@/app/_components/chat-thread-menu';
import { ChatPrivacyTip, ChatSafetyBanner } from '@/app/_components/chat-privacy-notice';
import { ThreadInterestChips } from '@/app/_components/thread-interest-chips';
import { SubmitButton } from '@/app/_components/submit-button';
import { ChatBox } from '@/app/_components/chat/chat-box';
import { ChatThreadHead } from '@/app/_components/chat/chat-thread-head';
import { NotYetVerifiedThreadLine } from '@/app/_components/chat/not-yet-verified-line';
import { readThreadShopVerifiedNote } from '@/lib/not-yet-verified.server';
import { BookedCallButtons } from '@/app/_components/chat/booked-call-buttons';
import { bookedCounterpartyPhone, shopIsBookedOnEvent } from '@/lib/shop-booking.server';
import { BackButton } from '@/app/_components/back-button';
import { ThreadToolPanel } from '@/app/_components/chat/thread-tool-panel';
import { CoupleThreadToolsSheet } from '@/app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet';
import { CHAT_ATTACH_INPUT_ID } from '@/lib/chat-attach-input-id';
import { readHostsSideWriters, readThreadReceipts } from '@/lib/chat-thread-receipts.server';
import { isHostsSideLine } from '@/lib/chat-bubble-owner';
import { ChatThreadFrame } from '@/app/_components/chat/chat-thread-frame';
import { ThreadToolHashReveal } from '@/app/_components/chat/reveal-thread-tool';
import { COUPLE_THREAD_PANELS, affordancePanelId } from '@/lib/chat-box-tools';
import { dealEntryFor, threadHasQuote } from '@/lib/deal-entry';
import { chatNegotiationEnabled } from '@/lib/chat-negotiation-flag';
import { formatLongDate } from '@/lib/format-date';
import { initialsForSupplierName } from '@/lib/conversation-list';
import { coupleLockTarget, type CoupleLockTarget } from '@/lib/lock-door';
import { readBookedMoney } from '@/lib/booked-money-step.server';
import { readChatPinFacts, type ChatPinRead } from '@/lib/chat-pin-facts.server';
import { BLOCKER_OF, firstBlocker } from '@/lib/chat-pin-facts';
import { decisionPinBodies } from '@/app/_components/chat/decision-pin-bodies';
import { CoordinatorAgreeButton } from '@/app/_components/chat/coordinator-agree-button';
import { BlockerChangeRow } from '@/app/_components/chat/blocker-change-row';
import { maskPesos } from '@/lib/money-mask';
import { firstPaymentSentence } from '@/lib/accepted-quote-terms';
import { readPublishedMethodsForCouple } from '@/lib/vendor-payment-methods.server';
import type { CouplePayMethodsState } from '@/lib/deposit-pay-step';
import type { CoupleFacingMethod } from '@/lib/vendor-payment-methods';
import { formatCount } from '@/lib/format-number';
import { MarkReadWhenShown } from '@/app/vendor-dashboard/messages/[threadId]/_components/mark-read-when-shown';
import { displayLogoUrl } from '@/lib/uploads';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

export const metadata = { title: 'Thread' };

type Props = {
  params: Promise<{ eventId: string; threadId: string }>;
  /** `?view=decisions|files` — see lib/thread-view.ts. */
  searchParams?: Promise<{
    view?: string | string[];
    compose?: string;
    /**
     * 🪞 Supplier Build 3 · Lane A (9 Nov 2026) — INTERNAL, set only by `CoupleThreadBody`
     * (`./_components/couple-thread-body.tsx`): `chat` = the SAME conversation drawn inside the host's picked supplier
     * (no conversation column, no full-screen head — the picked page's pinned row is the head). One body, one read path.
     */
    __embed?: string;
  }>;
};

export default async function CoupleThreadPage({ params, searchParams }: Props) {
  // Read on the server so a Decisions link paints Decisions, not the chat.
  const sp = await searchParams;
  const initialView = parseThreadView(sp?.view);
  // `?compose=deal` — the Counter-offer button on a quote card links here, so
  // the amendment builder opens where the composer already lives. A URL rather
  // than shared state: this page is a server component and cannot hand a
  // callback to the client stream.
  const composeMode = sp?.compose === 'deal' ? 'deal' : null;
  // 🪞 Inside the host's picked supplier (Build 3 · Lane A): the conversation alone, marked read only while shown.
  const embedded = sp?.__embed === 'chat';
  const { eventId, threadId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const found = await fetchThreadById(supabase, threadId);
  if (!found || found.event_id !== eventId) {
    // 🔒 A link to a supplier chat the hosts closed to this person says so; anything else is not found.
    const closed = await readClosedChatsWords(supabase, eventId, user.id).catch(() => null);
    if (!closed) notFound();
    return <CoupleChatsEmpty eventId={eventId} closed={closed} />;
  }
  const thread = threadAsItStands(found);
  // A2-H3: only a host books or pays (owner 21 Nov "no booking, no paying"). Who the viewer is, started now and read
  // where Book and the pay card are worked out — the same reader and rule as the Suppliers page (`fetchEventViewer` → `isCouple`).
  // A failed read fails CLOSED: no Book and no Pay drawn (the server refuses a non-host anyway).
  const viewerRead = fetchEventViewer(supabase, eventId, user.id).catch(() => null);

  // ═══ EVERY READ BELOW STARTS AT ONCE (perf, 2026-09-29) ══════════════════
  // This page used to make its database trips ONE AFTER ANOTHER — event date,
  // block state, calls gate, vendor, messages, handshake, pick, decisions,
  // live pax, standing, booked money, then the whole conversation column —
  // although most of them needed nothing but the thread above. Each is now
  // STARTED here as a promise, with its own graceful-degrade exactly as it was,
  // and they are awaited together in the one `Promise.all` at the end of the run.
  // A read that needs another's answer awaits that one promise INSIDE its own
  // started block (booked money waits for the event date and the vendor label).
  //
  // ⚠ THE TWO WRITES KEEP THEIR PLACE. `markThreadRead` (the read marker) and
  // `resolveLivePax` (which can take the lazy guest-count lock) each start only
  // once every read that preceded them before this change has succeeded, and
  // every read of the row a write touches (the conversation column reads
  // `chat_thread_reads`) waits for that write. Nothing writes earlier than it did.
  // ⚠ ADD A NEW READ AS ANOTHER STARTED PROMISE, NOT AS ANOTHER `await` IN THIS
  // RUN — one stray `await` puts a full database trip back in front of the page.

  // The CHOSEN day only: a payment "30 days before the event" has no date while only a month is known.
  // Event date bounds the meeting-request picker (today → day before the event).
  const eventDateRead = (async () => {
    const { data: eventRow, error: eventRowError } = await eventRowOnce(supabase, eventId, 'event_date, event_date_precision', () =>
      supabase
      .from('events')
      .select('event_date, event_date_precision')
      .eq('event_id', eventId)
      .maybeSingle());
    if (eventRowError) {
      logQueryError(
        'CoupleThreadPage.event',
        eventRowError,
        { event_id: eventId },
        'graceful_degrade',
      );
    }
    const row = eventRow as { event_date?: string | null; event_date_precision?: string | null } | null;
    return knownEventDay(row?.event_date, row?.event_date_precision);
  })();

  // 🗂 The chat-files rule (C2) counts from the event's LAST day and only from a real day — its precision and end.
  const eventDayRead = (async () => {
    const { data, error } = await eventRowOnce(supabase, eventId, 'event_date_precision, event_end_date', () =>
      supabase
      .from('events')
      .select('event_date_precision, event_end_date')
      .eq('event_id', eventId)
      .maybeSingle());
    if (error) logQueryError('CoupleThreadPage.eventDay', error, { event_id: eventId }, 'graceful_degrade');
    return (data ?? null) as { event_date_precision?: string | null; event_end_date?: string | null } | null;
  })();

  // UGC block state (Apple 1.2) — drives the thread menu label + composer gating.
  const blockStateRead = getThreadBlockState(thread, user.id, 'couple');

  // 📵 No calls in the chat (owner 2026-10-28, "remove both voice and video call") — the calls-gate read is gone
  // from this page; `lib/thread-calls-gate.ts` stays, unused here, for the owner to decide on.

  // Mark this thread read for the couple viewer so the Messages-icon unread
  // badge clears (migration 20260728000000_chat_thread_reads.sql). No-op +
  // logged if the read-marker table isn't pushed yet — opening the thread is
  // never blocked by this.
  // ⚠ A WRITE: it starts only after the three reads that preceded it succeed,
  // exactly as before (a page that failed on one of them never marked the
  // thread read), and the conversation column below waits for it.
  const markedRead = (async () => {
    await Promise.all([eventDateRead, blockStateRead]);
    // 🪞 The picked supplier builds every page body at once and shows one, so a mark HERE would mark the chat read
    // while the host looks at Details. Its Chat node mounts `MarkReadWhenShown` instead (the supplier side's rule).
    if (embedded) return;
    await markThreadRead(threadId);
  })();

  // Anonymity surface per CLAUDE.md 2026-05-30 row — the header label, the
  // <ChatMessageStream> counterpartyLabel, the receipts and the left column all
  // read ONE answer: `couple_thread_supplier_names` (lib/chat-supplier-names.ts),
  // run through the canonical `resolveVendorDisplayName`. NOT a `vendor_profiles`
  // read: under the couple's RLS that refuses every shop that is not public +
  // verified, and this page then titled the conversation "Supplier" (owner, live,
  // 2026-10-28). The label is the shop's real name and logo for every shop (owner
  // ruling 2026-11-16 (15)). A failed read says so — never a generic word.
  const supplierNamesRead = readCoupleThreadSupplierNames(supabase, thread.event_id);
  const vendorRead = supplierNamesRead.then((names) => nameForThread(names, threadId));

  // Server-render the first batch so the page is useful on first paint and
  // remains SEO-friendly. The <ChatMessageStream> client component takes
  // over from here, subscribing to Supabase Realtime for new inserts/updates.
  const messagesRead = fetchMessages(supabase, threadId);

  // PR-H · the frozen-price line in this thread must not claim a booking that
  // does not exist yet. The COUPLE reads `event_vendors` through their own
  // session — RLS is the boundary here, and it is sufficient.
  const lockHandshakeRead = fetchThreadLockHandshake(supabase, {
    eventId: thread.event_id,
    vendorProfileId: thread.vendor_profile_id,
    // S10 · "Book both?" — this side only: is this supplier's category already booked?
    withCategoryBooked: true,
  });

  /**
   * S5 · THE ACCEPTED QUOTE'S LOCK. Accepting only shortlists the shop at a
   * price; the couple's one booking action is Lock, and the pick is resolved
   * the way accept wrote the row — (event_id, marketplace_vendor_id), the anchor
   * row the handshake read above also reads — under the couple's own RLS. Null
   * when there is no row yet or the read fails: the card then shows the
   * accepted note and no button, never a guessed target.
   *
   * ⚠ THE CARD LOCKS IN PLACE (owner, live, 2026-09-19: "the lock attempt was
   * from the chat. it should also work there."). `quoteLockTarget` carries what
   * the bench's own `AccordionLockButton` needs, so the card mounts THAT button
   * and its `finalizeVendor` — one lock mechanism, now reachable from two
   * rooms. Before this it was a link: first to the workspace (no Lock; after
   * #5614 a loop back here), then to the bench (#5677), which moved the couple
   * away from the conversation they pressed it in. `benchHref` survives only
   * as the fallback for a category no plan group claims.
   *
   * `workspaceHref` is the shop's workspace — the ⋮ menu's sections, each
   * reached WITH a `?tab=`, because a bare workspace landing redirects
   * straight back to this frame (#5614).
   */
  const pickRead = (async () => {
    let workspaceHref: string | null = null;
    let quoteLockTarget: CoupleLockTarget | null = null;
    if (thread.vendor_profile_id) {
      const { data: pick, error: pickErr } = await supabase
        .from('event_vendors')
        .select('vendor_id, category')
        .eq('event_id', thread.event_id)
        .eq('marketplace_vendor_id', thread.vendor_profile_id)
        .or('package_role.is.null,package_role.eq.anchor')
        .is('archived_at', null)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pickErr) {
        console.error('[couple thread] lock workspace read refused', pickErr);
      } else if (pick?.vendor_id) {
        workspaceHref = `/dashboard/${eventId}/vendors/${pick.vendor_id}/workspace`;
        quoteLockTarget = coupleLockTarget(
          eventId,
          pick.vendor_id,
          (pick as { category?: string | null }).category ?? null,
        );
      }
    }
    // A2-H3: only a host books — a non-host is handed no lock target, so the stream draws no Book.
    if (!((await viewerRead)?.isCouple ?? false)) quoteLockTarget = null;
    return { workspaceHref, quoteLockTarget };
  })();

  /**
   * ── DECISIONS · the couple's side of "where are we with this supplier?" ────
   *
   * The same view the supplier has, from this side. The standing sentence is
   * the S6 derivation verbatim, read in the couple's voice (the default); the
   * bench card draws the same string, which is what makes showing it twice
   * safe. The supplier's page calls the same function with `viewer: 'vendor'`
   * (since 2026-09-10), so the two sides are told one set of facts, each
   * with the subject turned the right way round.
   *
   * ⚠ There is no guest-count source on this side. The surcharge proposal is
   * the SUPPLIER's to act on (`fetchVendorPaxProposals` is scoped to their
   * bookings and their pricing), so the couple's Decisions list carries the
   * payments and the message cards. Showing the couple a decision only the
   * supplier can take would be a to-do they cannot do.
   */
  const decisionAdmin = createAdminClient();
  const decisionsRead = Promise.all([
    deriveThreadStage({
      supabase,
      adminClient: decisionAdmin,
      eventId,
      vendorProfileId: thread.vendor_profile_id,
      inquiryStatus: thread.inquiry_status,
    }),
    fetchLiveQuoteTotalPhp({
      supabase,
      eventId,
      vendorProfileId: thread.vendor_profile_id,
    }),
    fetchThreadPayments({
      adminClient: decisionAdmin,
      eventId,
      vendorProfileId: thread.vendor_profile_id,
    }),
    fetchThreadChangeOrders({ adminClient: decisionAdmin, eventId, vendorProfileId: thread.vendor_profile_id }),
  ]);

  // Fresh live pax (Phase 5) — the couple's own client can read their guests,
  // so show the current count, matching what the vendor now sees. Read before
  // the standing, which says when it has moved since the inquiry (SUP-2).
  // `resolveLivePax` used to WRITE (a lazy date-based guest-count lock). Since
  // 2026-09-30 only the host's Finalize writes that lock, so it is a pure read
  // now; the ordering below is kept as it was, costing nothing.
  const livePaxRead = (async () => {
    await Promise.all([markedRead, vendorRead, messagesRead, lockHandshakeRead, pickRead, decisionsRead]);
    const [sourced, noCount] = await Promise.all([resolveLivePaxWithSource(supabase, thread.event_id), eventsWithNoCountGiven(decisionAdmin, [thread.event_id])]);
    return { ...sourced, hostNames: noCount.get(thread.event_id) };
  })();

  // The facts beside the rung — the SAME reader the bench card uses, so the
  // card and the thread it opens cannot disagree about a deposit or a meeting.
  const standingNowMs = Date.now();
  const standingExtrasRead = readStandingExtras(
    supabase,
    thread.event_id,
    [thread.vendor_profile_id],
    standingNowMs,
  ).then((extras) => extras.get(thread.vendor_profile_id));

  const vendorLabelRead = vendorRead.then((v) => v.name);
  // 🏪 The shop's face in the stream: its logo, presigned (every shop's, since ruling 2026-11-16 (15); null when it
  // has none). A failed presign is the initials, never a broken picture.
  const shopLogoRead = vendorRead.then((v) => (v.logoUrl ? displayLogoUrl({ logo_url: v.logoUrl }).catch(() => null) : null));

  // THE NEXT MONEY STEP ON THE BOOKED QUOTE (owner, live, 2026-09-20: "i do
  // not see the confirmation here and the payment action?"). Read through the
  // one helper (`readBookedMoney` → `moneyStep`) under the couple's own RLS;
  // the card then MOUNTS the Payments tab's "Amount to pay" card with these
  // props, so the thread records through the same `recordDeposit` (minimum
  // enforced) and `logScheduledPayment`.
  const bookedRead = (async () => {
    const [eventDate, vendorLabel] = await Promise.all([eventDateRead, vendorLabelRead]);
    const bookedMoney = await readBookedMoney(supabase, {
      eventId: thread.event_id,
      vendorProfileId: thread.vendor_profile_id,
      eventDate,
      viewer: 'couple',
      otherName: vendorLabel,
    });
    let couplePay: React.ComponentProps<typeof ChatMessageStream>['couplePay'] = null;
    // A2-H3: only a host pays — a non-host is handed no pay card ("Amount to pay").
    if (
      bookedMoney.step.kind !== 'not_booked' &&
      bookedMoney.step.kind !== 'not_tracked' &&
      bookedMoney.eventVendorId &&
      bookedMoney.deposit &&
      ((await viewerRead)?.isCouple ?? false)
    ) {
      let payMethods: CoupleFacingMethod[] = [];
      let payMethodsState: CouplePayMethodsState = 'unreadable';
      try {
        const read = await readPublishedMethodsForCouple({
          authedClient: supabase,
          adminClient: createAdminClient(),
          eventId: thread.event_id,
          eventVendorId: bookedMoney.eventVendorId,
        });
        payMethods = read.methods;
        payMethodsState = read.state;
      } catch {
        payMethodsState = 'unreadable';
      }
      couplePay = {
        eventId: thread.event_id,
        vendorId: bookedMoney.eventVendorId,
        vendorName: vendorLabel,
        depositRecordedAt: bookedMoney.deposit.recordedAt,
        depositAcknowledgedAt: bookedMoney.deposit.acknowledgedAt,
        dayHeld: bookedMoney.deposit.dayHeld,
        dayChosen: bookedMoney.deposit.dayChosen,
        mayPay: true, // a host, asked above
        /*
          THE RECEIPT THEY SENT, IN THE PLACE THEY SENT IT FROM (owner, live,
          2026-09-20: "when i upload a photo, i cannot see it"). This was a
          hard-coded `null`, so a couple could record a payment from the chat and
          the chat would then show them nothing of what they had attached — the
          Payments tab held the only copy. Signed HERE, through the scoped private
          signer, because `readBookedMoney` hands on the stored `r2://` ref and
          never a URL. A ref that fails its own folder policy signs to null and
          the card shows no picture: the fail-soft contract
          `depositProofDisplayUrl` already has.
        */
        depositProofUrl: bookedMoney.deposit.proofUrl,
        depositDeclinedAt: bookedMoney.deposit.declinedAt,
        depositDeclineReason: bookedMoney.deposit.declineReason,
        depositDisputeNote: null,
        payMethods,
        payMethodsState,
        requestedFirstPaymentCentavos: bookedMoney.terms?.firstPaymentCentavos ?? null,
        requestedFirstPaymentSentence: firstPaymentSentence(bookedMoney.terms),
        requestedTermsUnreadable: bookedMoney.termsUnreadable,
        asked: bookedMoney.asked,
        step: bookedMoney.step,
        history: bookedMoney.history,
      };
    }
    return { bookedMoney, couplePay };
  })();

  /* ── THE LEFT COLUMN: every supplier they are talking to, beside this one ──
     Owner 2026-09-08: "list · conversation · context". The couple's chips are
     their own words — All · Has a quote · Booked · Waiting · Closed.

     ⚡ FOUR BATCHED READS FOR THE WHOLE COLUMN, plus the three stage probes
     inside the builder. Never one per row.

     ⚠ EVERY ONE FAILS QUIET. This column is navigation, not the page — a
     refused read must leave the conversation itself readable. */
  const conversationRowsRead = (async () => {
    // The column reads `chat_thread_reads` (the unread dots, and the archived
    // embed on the thread list) — the row `markThreadRead` just wrote. It waits
    // for that write, as it did when every step ran in turn.
    await markedRead;
    // 🪞 Inside the picked supplier there is no column — read nothing for it.
    if (embedded) return [] as Awaited<ReturnType<typeof buildCoupleConversationRows>>;
    const listThreads = await fetchCoupleThreads(supabase, eventId).catch((caught: unknown) => {
      logQueryError(
        'CoupleThreadPage.conversationList',
        caught instanceof Error ? caught : new Error(String(caught)),
        { event_id: eventId },
        'graceful_degrade',
      );
      return [] as Awaited<ReturnType<typeof fetchCoupleThreads>>;
    });
    /* A removed or displaced conversation is folded away on the couple's own
       Messages page; the column beside a thread keeps the same shape rather than
       inventing a second idea of which conversations exist. The one being READ
       always survives the filter — a column that omits the open thread is a
       column that cannot show you where you are. */
    const listVisible = listThreads.filter(
      (t) => t.thread_id === threadId || (!t.archived && t.archived_at == null),
    );
    const listThreadIds = listVisible.map((t) => t.thread_id);

    const [listLastRes, listInterestRes, listReadRes] = await Promise.all([
      readChatLastLines(supabase, listThreadIds),
      listThreadIds.length > 0
        ? supabase
            .from('thread_service_interests')
            .select('thread_id, category_key, vendor_service_id, created_at')
            .in('thread_id', listThreadIds)
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      listThreadIds.length > 0
        ? supabase
            .from('chat_thread_reads')
            .select('thread_id, last_read_at')
            .eq('user_id', user.id)
            .in('thread_id', listThreadIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (listLastRes.error) {
      logQueryError('CoupleThreadPage.lastMessages', listLastRes.error, { event_id: eventId }, 'graceful_degrade');
    }
    const listLast = new Map<string, { sender_role: string; sender_user_id: string | null; body: string | null; by?: string | null }>();
    const listLastAt = new Map<string, string>();
    for (const m of (listLastRes.data ?? []) as Array<{
      thread_id: string;
      sender_role: string;
      sender_user_id: string | null;
      body: string | null;
      created_at: string;
    }>) {
      if (!listLast.has(m.thread_id)) {
        listLast.set(m.thread_id, { sender_role: m.sender_role, sender_user_id: m.sender_user_id, body: m.body });
        listLastAt.set(m.thread_id, m.created_at);
      }
    }

    if (listInterestRes.error) {
      logQueryError('CoupleThreadPage.listInterests', listInterestRes.error, { event_id: eventId }, 'graceful_degrade');
    }
    /* ⚠ ONE TAG, AND IT IS THE SERVICE — NOT THE DATE. The supplier's column tags
       each row with a date because every row there is a different wedding. Here
       every row is the SAME wedding, so a date would print the couple's own date
       six times and say nothing. */
    const listLabels = new Map<string, string[]>();
    const listInterests = (listInterestRes.data ?? []) as Array<{
      thread_id: string;
      category_key: string | null;
      vendor_service_id: string | null;
    }>;
    const labelListInterest = await interestLabeller(decisionAdmin, listInterests);
    for (const i of listInterests) {
      if (!listLabels.has(i.thread_id) && (i.category_key || i.vendor_service_id)) {
        listLabels.set(i.thread_id, [labelListInterest(i)]);
      }
    }

    if (listReadRes.error) {
      logQueryError('CoupleThreadPage.listReads', listReadRes.error, { event_id: eventId }, 'graceful_degrade');
    }
    const listUnread = new Set<string>();
    for (const r of (listReadRes.data ?? []) as Array<{ thread_id: string; last_read_at: string | null }>) {
      const said = listLastAt.get(r.thread_id);
      if (said && r.last_read_at && new Date(said) > new Date(r.last_read_at)) {
        listUnread.add(r.thread_id);
      }
    }

    /* 🔒 THE NAME IS RESOLVED HERE, NOT IN THE COLUMN. A free or unverified
       supplier's real business name stays behind their screen name until the
       reveal predicate says otherwise — the same `resolveVendorDisplayName` the
       header above and the Messages list already run. The column receives a name
       that is already safe to print, and the avatar is its INITIALS, never the
       logo: a logo is exactly as identifying as the name it stands for. */
    const listNames = await supplierNamesRead;
    const listDisplayNames = new Map<string, string>();
    for (const t of listVisible) {
      listDisplayNames.set(t.vendor_profile_id, nameForThread(listNames, t.thread_id).name);
    }

    const writerOf = await readHostsSideWriters(createAdminClient(), [...listLast.values()], user.id);
    for (const last of listLast.values()) last.by = writerOf(last);
    const conversationRows = await buildCoupleConversationRows({
      supabase,
      eventId,
      threads: listVisible.map((t) => ({
        thread_id: t.thread_id,
        vendor_profile_id: t.vendor_profile_id,
        inquiry_status: t.inquiry_status ?? null,
        updated_at: t.updated_at,
      })),
      displayNames: listDisplayNames,
      labels: listLabels,
      lastMessages: listLast,
      unreadThreadIds: listUnread,
      formatTime: formatChatTimestamp,
    });
    return conversationRows;
  })();

  // ✓✓ "Seen" under your last message, and the shop member's name on theirs (owner 2026-10-28) — one started read,
  // like every other (`lib/chat-thread-receipts.server.ts` says why it needs the service client and what it shows).
  const receiptsRead = (async () => {
    const [msgs, v] = await Promise.all([messagesRead, vendorRead]);
    return readThreadReceipts(createAdminClient(), {
      threadId,
      viewerRole: 'couple',
      viewerUserId: user.id,
      vendorProfileId: thread.vendor_profile_id,
      messages: msgs,
      revealed: v.revealed,
      shopName: v.name,
    });
  })();

  // BOOKED → Call · Video call in the head (owner 2026-11-04, "Viber and phone call booked suppliers"). The one booking
  // check; the shop's number is read only once it says yes (bookedCounterpartyPhone returns null without it).
  const shopBookedRead = shopIsBookedOnEvent(thread.event_id, thread.vendor_profile_id);
  const shopPhoneRead = shopBookedRead.then((booked) =>
    bookedCounterpartyPhone({ booked, viewer: 'couple', eventId: thread.event_id, vendorProfileId: thread.vendor_profile_id }),
  );

  // 💬 "This shop is not yet verified by Setnayan" — DECISION_LOG 2026-11-07 ruling (4), the chat half. In-app only,
  // never an email. The state and demo flag only (never the name), on the admin client; an unreadable row draws
  // nothing (lib/not-yet-verified.server.ts). 📄 A shop whose papers lapsed reads "Renewing their papers with Setnayan"
  // instead (owner 16 Nov "11.yes").
  const shopVerifiedNoteRead = readThreadShopVerifiedNote(decisionAdmin, thread.vendor_profile_id);

  // 👥 WHO IS IN THIS CHAT — the picked supplier's Chat (Build 3 · Lane A) draws the SAME shipped `ChatHostStrip` the
  // supplier's picked client does, under the pinned row: one source (`event_chat_hosts`, service_role only, so the admin
  // client), the ring from the stream's existing presence channel. Only when embedded (the full thread keeps its head).
  // The SHOP joins the list under the label this page already shows for it (role `supplier`), so the strip can stand it
  // first (owner, 9 Nov: Supplier · coordinator(s) · You · the other hosts — `stripOrder`) and a host can tap it for
  // 🔒 Message privately. The viewer stays in the list: the strip reads their own slot as "You", never twice.
  // NULL = the read was refused: the strip says "Couldn't load".
  // TODO(Build 3 · Lane B): the strip shows the THREAD's members (👥) — swap `event_chat_hosts` for Lane B's
  // thread-scoped hosts read, and pass `memberAdd` / `memberLeave` (its writes) to the stream; `lib/chat-members.ts`
  // holds who may add, leave and be added.
  const hostsRead: Promise<ChatHost[] | null | undefined> = embedded
    ? readCoupleChatStripPeople(decisionAdmin, {
        eventId: thread.event_id,
        vendorProfileId: thread.vendor_profile_id,
        viewerId: user.id,
        shopLabel: vendorLabelRead,
      })
    : Promise.resolve(undefined);

  // 🤫 MESSAGE ⇄ WHISPER (DECISION_LOG 2026-11-19): who a whisper would reach — the OTHER hosts in this chat now AND the
  // event's coordinators (Unichat part E, owner 20 Nov: "host and coordinator can whisper to each other"); a coordinator
  // whispers too. NULL = this viewer is on no side here (a host who left) → no whisper is offered. A FAILED read is
  // `unread`, and the box says it could not load — never "no co-host is in this chat" (a failure is not emptiness).
  // Only what is drawn: the send core reads the list again at Send, and the database decides who can read the line.
  const whisperCoHostsRead: Promise<WhisperAudience> = readHostsWhisper(decisionAdmin, {
    threadId,
    eventId: thread.event_id,
    vendorProfileId: thread.vendor_profile_id,
    viewerId: user.id,
  }).catch((e: unknown) => {
    console.error('[couple thread] whisper co-hosts read failed', e);
    return WHISPER_AUDIENCE_UNREAD('hosts');
  });

  // 📌 THE PINS' OWN FACTS (Build 3 round 2), read as this host / coordinator: payment due · call time · access ask ·
  // coordinator Agree · quote expired · open decisions. Money is "₱ — hosts only" for a coordinator without Budget &
  // payments = View, stripped on the server (`readChatPinFacts`). A failure drops the pins, never the page.
  const chatPinsRead: Promise<ChatPinRead> = (async () => {
    const [label, booked, date, day] = await Promise.all([vendorLabelRead, bookedRead, eventDateRead, eventDayRead]);
    return readChatPinFacts(supabase, {
      side: 'couple',
      eventId: thread.event_id,
      vendorProfileId: thread.vendor_profile_id,
      threadId,
      userId: user.id,
      themName: label,
      supplierName: label,
      bookedMoney: booked.bookedMoney,
      eventDay: knownEventDay(date, day?.event_date_precision),
    });
  })().catch((e: unknown): ChatPinRead => {
    console.error('[couple thread] pin facts read failed', e);
    return { facts: [], masked: false, streamMasked: false, mayAnswerQuotes: true, mayProposePrice: true, mayWrite: true, expiredQuoteId: null };
  });

  // ═══ THE ONE WAIT ═══════════════════════════════════════════════════════════
  const [
    eventDate,
    blockState,
    ,
    vendor,
    initialMessages,
    lockHandshake,
    { workspaceHref, quoteLockTarget },
    [threadStage, liveQuoteTotalPhp, decisionPayments, decisionChangeOrders],
    livePaxSourced,
    standingExtras,
    vendorLabel,
    { bookedMoney, couplePay },
    conversationRows,
    receipts,
    eventDay,
    shopBooked,
    shopPhone,
    hosts,
    shopVerifiedNote,
  ] = await Promise.all([
    eventDateRead,
    blockStateRead,
    markedRead,
    vendorRead,
    messagesRead,
    lockHandshakeRead,
    pickRead,
    decisionsRead,
    livePaxRead,
    standingExtrasRead,
    vendorLabelRead,
    bookedRead,
    conversationRowsRead,
    receiptsRead,
    eventDayRead,
    shopBookedRead,
    shopPhoneRead,
    hostsRead,
    shopVerifiedNoteRead,
  ]);
  // 🏪 A person of the shop itself, whose seat on the event opens none of the supplier chats: they read this chat as the
  // shop, on their client page. The name list answers for everybody on the hosts' side and for the shop's own managers, so
  // a list that was read and doesn't hold this chat is exactly that person.
  if (!vendor.readable && !(await supplierNamesRead).failed && (await viewerRead)?.isCouple === false) {
    return <CoupleChatsEmpty eventId={eventId} closed={CHAT_IS_YOUR_SHOPS} shopHref={`/vendor-dashboard/clients/${eventId}?tab=chat`} />;
  }
  const shopNotYetVerified = shopVerifiedNote !== null;
  const shopPapersRenewing = shopVerifiedNote === 'renewing';
  // Owner 16 Nov: the Book confirm on the quote card tells the couple, never blocks (`AccordionLockButton`).
  if (quoteLockTarget) {
    quoteLockTarget.notYetVerified = shopNotYetVerified;
    quoteLockTarget.papersRenewing = shopPapersRenewing;
  }
  const chatPins = await chatPinsRead;
  const whisperCoHosts = await whisperCoHostsRead;
  // The stream labels whispers only from a list that was really read.
  const whisperCoHostIds = whisperCoHosts && !whisperCoHosts.unread ? whisperCoHosts.legacyCoHostIds : null;
  const shopLogoUrl = await shopLogoRead;
  // 🚦 The host's one blocker this page answers: a coordinator / planner's Agree, once a payment is on record without it;
  // or a change the supplier asked for, within a week of the day (its key `adjustment:<id>` is the server's, so its
  // shows count per blocker like every other).
  const blockFact = firstBlocker(chatPins.facts, { nowMs: Date.now(), eventDate }, ['coordinator_agree', 'change_approval']);
  const blockKind = blockFact ? BLOCKER_OF[blockFact.kind] : undefined;
  const threadPath = `/dashboard/${eventId}/messages/${threadId}`;
  const chatBlocker =
    blockFact && blockKind
      ? blockFact.kind === 'change_approval'
        ? {
            pinKey: blockFact.key,
            kind: blockKind,
            subjectKey: blockFact.key,
            topic: 'quote' as const,
            title: blockFact.title,
            why: 'Your day is a week away or less. Answer it here, or return to the chat to counter.',
            action: <BlockerChangeRow threadId={threadId} amendmentId={blockFact.key.slice('adjustment:'.length)} returnTo={threadPath} />,
          }
        : {
            pinKey: blockFact.key,
            kind: blockKind,
            subjectKey: blockFact.key,
            topic: 'access' as const,
            title: blockFact.title,
            why: `${vendorLabel} will be able to access your event to help you build it. The final say stays with you.`,
            action: <CoordinatorAgreeButton eventId={thread.event_id} vendorProfileId={thread.vendor_profile_id} />,
          }
      : null;
  // 🔒 A reader whose amounts the database hides: the session read above was WITHHELD every line that names an amount
  // (migration 20271333705710), so the first paint re-reads through the masking reader — every line, its figures
  // "₱ — hosts only". If that read fails, the lines we do hold are masked here anyway, never shown raw.
  // ＋ The price rows wait for a reader who sees the amounts and may send one.
  const priceShut = chatPins.streamMasked || !chatPins.mayProposePrice;
  const streamMessages = chatPins.streamMasked
    ? await fetchMessagesMasked(supabase, threadId).catch((e: unknown) => {
        console.error('[supabase-error] chat thread · chat_thread_messages_read', e);
        return initialMessages.map((m) => ({ ...m, body: maskPesos(m.body) }));
      })
    : initialMessages;

  // WHAT THE 🧾 ENTRY OFFERS (owner, 2026-09-19). No new read: the rung and the
  // live quote total above already say whether there is a quote to amend.
  // Before one arrives the couple has no "Send a deal" anywhere — menu or chip.
  const dealEntry = dealEntryFor({
    side: 'couple',
    hasQuote: threadHasQuote({ stage: threadStage, liveQuoteTotalPhp }),
  });

  // ⚖ OWNER ADD 35: an unread count is said, never replaced by the inquiry's snapshot or the estimate.
  const livePax = livePaxSourced.pax;
  const livePaxUnread = livePax === PAX_UNREAD;
  // 👥 Only the hosts' own names on the list is no count: the line says so, never "~2 guests" (the supplier reads the same).
  const guestCounts = pricedCounts({ live: livePaxUnread ? null : (livePax ?? thread.pax_current), atInquiry: thread.pax_at_inquiry }, livePaxSourced.hostNames);
  const headerPax = livePaxUnread ? null : guestCounts.live;
  // 👥 Walkthrough 3 (30 Nov): the count is the binding one, max(estimate, list) — when the ESTIMATE set it, the header
  // says so in the Details page's words, so "~150 guests" beside a 6-guest list is not read as the list.
  const headerPaxIsEstimate = livePax != null && livePax !== PAX_UNREAD && livePaxSourced.fromEstimate;
  const lastThreadMessage = initialMessages[initialMessages.length - 1];
  const threadStanding = buildSupplierStanding({
    stage: threadStage,
    // The couple is reading the conversation, so there is one by definition —
    // this is the branch that keeps an invented grievance off a stranger's
    // bench card, and it cannot apply here.
    hasThread: true,
    quotedAmountPhp: liveQuoteTotalPhp,
    lastSpeaker:
      lastThreadMessage == null
        ? null
        : lastThreadMessage.sender_role === 'vendor'
          ? 'vendor'
          : isHostsSideLine(lastThreadMessage)
            ? 'couple'
            : null,
    lastSaidAtMs: lastThreadMessage
      ? Date.parse(lastThreadMessage.created_at) || null
      : null,
    nowMs: standingNowMs,
    depositPaid: standingExtras?.depositPaid ?? false,
    meeting: standingExtras?.meeting ?? null,
    guestCounts,
  });

  // One-follow-up gate (inquiry-followthrough 2026-06-16). Count only
  // COUPLE-authored rows. A `pending` thread is NOT couple-only: the Vendor
  // Auto-Reply Assistant posts into it as `sender_role='vendor', is_bot=true`
  // (lib/vendor-autoreply/inbox-hook.ts) and `'system'` notes exist in the enum
  // too — so `couple count == total messages` is FALSE, and counting every row
  // let the bot's own reply eat one of the couple's two allowed pre-accept
  // messages. Allow the composer for the inquiry itself (0 couple messages) and
  // exactly ONE follow-up nudge (1); past that the form re-disables until the
  // vendor accepts. Mirrors `countCoupleMessages` (lib/chat.ts) behind the
  // server gate in sendChatMessage so the UI and the no-JS form path agree.
  // 🗣 The hosts' side shares one allowance — the couple's lines and the coordinator's (Unichat part E, 20 Nov), as the
  // send core counts them (countCoupleMessages + countCoordinatorMessages).
  const coupleMsgCount = initialMessages.filter(
    (m) => m.sender_role === 'couple' || m.sender_role === 'coordinator',
  ).length;
  const canFollowUpWhilePending = coupleMsgCount <= 1;

  // Decline reason (already on the thread row) — surfaced verbatim in the
  // declined-state copy when the vendor left one. Anonymity is preserved: the
  // resolved label is the vendor's screen_name pre-reveal, never a name leak.
  const declineReason = thread.decline_reason?.trim() || null;

  /*
    WHO CLOSED THIS, AND THEREFORE WHAT IT SAYS (owner 2026-09-22). The branch
    below used to end in a bare `else`, so a couple who WITHDREW their own
    inquiry was told "{vendor} declined" and offered
    alternatives. One module decides for both sides — see lib/thread-closing-copy.ts,
    executed by lib/thread-closing-copy.test.ts.
    ⚠ `archived_at` is REQUIRED here: withdrawInquiry writes only that column and
    never touches inquiry_status, so a withdrawal is invisible to a status read.
  */
  const closing = closingCopy(
    thread,
    'couple',
    { counterpartyLabel: vendorLabel, declineReason },
  );

  // "See similar vendors" hand-off (inquiry-followthrough 2026-06-16): deep-link
  // to the matching plan group on the Services surface so the couple lands in
  // the right category, not a generic list. The accordion already opens the
  // folder + leaf for a `#group-<id>` hash (plan-budget-accordion useEffect).
  // Fail-soft: unknown / unmappable canonical service → plain link, never a
  // broken anchor.
  const primaryCanonicalService = vendor.primaryService;
  const similarGroupId = primaryCanonicalService
    ? canonicalServiceToPlanGroupId(primaryCanonicalService)
    : null;
  const similarVendorsHref = `/dashboard/${eventId}/vendors${
    similarGroupId ? `#group-${similarGroupId}` : ''
  }`;

  /*
    ── ONE CHAT BOX (owner-approved layout, 2026-09-18) ─────────────────────
    Seven separate cards used to stack down this column — header tile, safety
    panel, pinned quote, "Inquiring about" row, the conversation, the call row,
    the "+ Deal or meeting" pill, then the composer — and the conversation got
    whatever the others left: measured on production at 32px of visible height
    against 498px of content on a 390px phone.

    Now there is ONE bordered frame (`ChatBox`): header · one-line safety note
    · Chat / Decisions / Files · the conversation (the only thing that scrolls)
    · the composer row with the deal and call icons on it · and, below, the two
    closed tool panels those icons open. Every component that rendered before
    still renders here — as a slot of the frame, not a card of its own.

    🔴 THE COLUMN IS BOUNDED AGAIN, AND THIS TIME THAT IS SAFE. `h-[calc(100dvh
    -12rem)]` is what pins the composer and lets the conversation scroll inside
    the frame (the thing the page-scrolling `min-h` column could not do: the
    list's own scroll-to-bottom scrolled nothing). It could crush the list when
    six siblings shared the height; now the siblings are a ~60px header, a
    ~40px note, a 44px switch and a ~60px composer, and TWO floors stand under
    the conversation — the list's own `min-h-[14rem]`, and `min-h-[27rem]` on
    this row, so on a 320px phone the row outgrows the viewport and the PAGE
    scrolls rather than the frame clipping its own composer. Measured with a quote in the thread (the real
    frame components, the repo's Tailwind, a real browser): 320 → 224px of
    conversation (the list's floor; the page scrolls 56px), 360 → 224px,
    390 → 391px, 1440 → 453px — against 32px at every width before #5584.
  */
  const blocked = blockState.blockedByMe || blockState.blockedByThem;
  // 👀 A view-only helper reads: no box, plain words in its place (the database refuses the same writes).
  const readOnly = !chatPins.mayWrite;
  const withdrawControl = (
    <SafeForm action={withdrawInquiry} className="shrink-0">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="thread_id" value={threadId} />
      <SubmitButton pendingLabel="Withdrawing…" className="min-h-11 text-[12px] uppercase tracking-[0.15em] text-ink/70 underline-offset-2 hover:text-terracotta hover:underline">Withdraw inquiry</SubmitButton>
    </SafeForm>
  );
  const composerOpen =
    !blocked &&
    !readOnly &&
    (thread.inquiry_status === 'accepted' ||
      (thread.inquiry_status === 'pending' && canFollowUpWhilePending));
  // The one tool panel this box carries (📵 no call panel since 2026-10-28). It is not mounted when it would open
  // onto nothing: the deal menu renders null while the negotiation flag is off.
  const dealOpen = composerOpen && chatNegotiationEnabled();
  const openPanelIds = new Set<string>(dealOpen ? [affordancePanelId('deal')] : []);
  const couplePanels = COUPLE_THREAD_PANELS.filter((p) => openPanelIds.has(p.id));
  const toolNodes: Record<string, React.ReactNode> = {
    'deal-or-meeting': (
      <NegotiationComposerMenu
        embedded
        key={composeMode ?? 'none'}
        entry={dealEntry}
        initialMode={composeMode}
        threadId={threadId}
        returnPath={`/dashboard/${eventId}/messages/${threadId}`}
        eventDate={eventDate}
      />
    ),
  };

  const chatBox = (
        <ChatBox
          readOnly={readOnly}
          // 🪞 Inside the picked supplier its pinned row IS the head, so the full-screen head is drawn only on the route.
          header={
            embedded ? null : (
            <ChatThreadHead
              back={<BackButton route="/dashboard/[eventId]/messages/[threadId]" params={{ eventId, threadId }} label="Chats" variant="chat" />}
              name={vendorLabel}
              initials={initialsForSupplierName(vendorLabel)}
              // ONE muted line: what they asked about · the date · the count this supplier quotes against (Adaptive
              // Pax Pricing, fresh on view — the couple sees what the supplier sees).
              line={
                <>
                  <ThreadInterestChips supabase={supabase} threadId={threadId} compact />
                  {eventDate ? <span>{formatLongDate(eventDate)}</span> : null}
                  {livePaxUnread ? <span className="whitespace-nowrap">{PAX_UNREAD_WORDS}</span> : null}
                  {!livePaxUnread && livePaxSourced.hostNames !== undefined ? <span className="whitespace-nowrap">No guest count yet</span> : null}
                  {headerPax ? (
                    <span className="whitespace-nowrap">
                      ~{formatCount(headerPax)} guests
                      {headerPaxIsEstimate ? <span data-header-pax="estimate"> · {YOUR_ESTIMATE.toLowerCase()}</span> : null}
                      {guestCounts.atInquiry && guestCounts.atInquiry < headerPax
                        ? ` · was ${formatCount(guestCounts.atInquiry)} at inquiry`
                        : ''}
                    </span>
                  ) : null}
                </>
              }
              // 💬 DECISION_LOG 2026-11-07 (4): one quiet line, the details in its ⓘ — an unverified shop only.
              below={shopNotYetVerified ? <NotYetVerifiedThreadLine renewing={shopPapersRenewing} /> : null}
              actions={
                <>
                <BookedCallButtons booked={shopBooked} phone={shopPhone} who={vendorLabel} />
                <ChatThreadMenu
                  threadId={threadId}
                  returnTo={`/dashboard/${eventId}/messages/${threadId}`}
                  blockedByMe={blockState.blockedByMe}
                  mayBlock={chatPins.mayAnswerQuotes}
                  // The workspace's sections, behind ⋮ (One Chat Box, 2026-09-18).
                  // That page used to embed its own copy of this conversation and
                  // now sends a chat landing HERE; these are the way back to what
                  // it still holds. Only once the workspace route is known — it is
                  // keyed by `event_vendors.vendor_id`, resolved above for the
                  // Lock button, and null on a thread with no row yet.
                  links={
                    workspaceHref
                      ? [
                          { href: `${workspaceHref}?tab=quote`, label: 'Quote', icon: 'quote' },
                          { href: `${workspaceHref}?tab=payments`, label: 'Payments', icon: 'payments' },
                          { href: `${workspaceHref}?tab=files`, label: 'Files', icon: 'files' },
                          { href: `${workspaceHref}?tab=schedule`, label: 'Schedule', icon: 'schedule' },
                          { href: `${workspaceHref}?tab=details`, label: 'Booking details', icon: 'details' },
                          // 🚩 Report a problem left the host's (+) for ⋯ (Unichat part G): the workspace's Report page.
                          // It opens a complaint about the booking, which only a host files.
                          ...(chatPins.mayAnswerQuotes
                            ? [{ href: `${workspaceHref}?tab=report`, label: 'Report a problem', icon: 'problem' } as const]
                            : []),
                        ]
                      : []
                  }
                />
                </>
              }
            />
            )
          }
          notice={embedded ? null : <ChatSafetyBanner inBox />}
          composer={
            blocked ? (
              <div className="px-2 py-1 text-sm text-ink/70">
                {blockState.blockedByMe
                  ? 'You blocked this person. Unblock from the ⋯ menu to message again.'
                  : 'You can no longer message in this conversation.'}
              </div>
            ) : readOnly ? (
              <p className="px-2 py-1 text-sm text-ink/70" data-chat-read-only="">{CHAT_IS_READ_ONLY}</p>
            ) : composerOpen ? (
              <div className="space-y-1.5">
                {thread.inquiry_status === 'pending' && coupleMsgCount > 0 ? (
                  <div className="flex items-center justify-between gap-3 px-1">
                    <p className="text-xs text-ink/70">
                      You can send one follow-up while you wait for {vendorLabel} to
                      accept.
                    </p>
                    {/* A first ask can be taken back too: it was offered only after the follow-up (walk 30 Dec 2026). */}
                    {withdrawControl}
                  </div>
                ) : null}
                {/* ＋ · 📷 · 🖼 · message · send (chat prototype 2026-10-28, frame B). ONE ＋ opens the couple's tools —
                    Deal or meeting, and the ONE Share a file (frame C); 📵 no call. */}
                <ChatSendForm
                  threadId={threadId}
                  sendAction={sendChatMessage}
                  lead={<CoupleThreadToolsSheet dealReveal={dealOpen ? dealEntry.composer.reveal : null} eventId={eventId} threadId={threadId} booked={THREAD_STAGE_HAS_AGREEMENT[threadStage]} moneyHidden={priceShut} />}
                  attachInputId={CHAT_ATTACH_INPUT_ID}
                  userId={user.id}
                  // 🤫 Drag the box right to whisper to the co-hosts and the coordinator — a host in this chat or the coordinator (19–20 Nov).
                  whisper={whisperCoHosts ? { supplierName: vendorLabel, coHosts: whisperCoHosts.ids.length, unread: whisperCoHosts.unread, side: 'hosts', reach: whisperCoHosts.reach } : null}
                  // 🎤 An empty box: Send is a mic — hold to record a voice note (Unichat H1, 20 Nov).
                  voice
                  redrawOnSend={thread.inquiry_status === 'pending'}
                />
              </div>
            ) : thread.inquiry_status === 'pending' ? (
              <div className="space-y-3 rounded-xl border border-terracotta/30 bg-terracotta/5 p-4">
                <p className="text-sm text-ink">
                  <span className="font-semibold">Follow-up sent.</span> Waiting for{' '}
                  {vendorLabel} to accept before your chat opens. We&rsquo;ll notify you
                  the moment they reply.
                </p>
                {withdrawControl}
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-ink/10 bg-ink/[0.03] p-4">
                <p className="text-sm text-ink">{closing.sentence}</p>
                {closing.kind === 'withdrawn' && thread.vendor_profile_id ? (
                  <ContactShortlistVendorButton
                    eventId={eventId}
                    vendorProfileId={thread.vendor_profile_id}
                    label="Ask again"
                    className="ab ab-brand ab-main"
                    wrapperClassName=""
                  />
                ) : null}
                {closing.showSimilarVendors ? (
                  <Link href={similarVendorsHref} className="ab ab-brand ab-main">
                    See similar suppliers
                  </Link>
                ) : null}
              </div>
            )
          }
          tray={
            couplePanels.length > 0 ? (
              <div>
                {couplePanels.map((t) => (
                  <ThreadToolPanel
                    key={t.id}
                    id={t.id}
                    label={t.label}
                    hint={t.hint}
                    // `?compose=deal` (the Counter-offer link on a quote card)
                    // paints the amendment builder open, on the server.
                    open={t.id === affordancePanelId('deal') && composeMode === 'deal'}
                  >
                    {toolNodes[t.id]}
                  </ThreadToolPanel>
                ))}
              </div>
            ) : null
          }
        >
          {/*
            The quote lives HERE, in the conversation (owner, 2026-09-18: "i
            think it is better to place the quotation inside the chat box"),
            with its line items, See the quote and Counter-offer; the two jump
            pills sit OVER the scroller and cost no height. The pinned
            `ThreadQuotationsCard` that used to sit above the stream was deleted
            on 2026-09-18 (S36) — unmounted since #5584, an orphan in the
            both-ends baseline; lib/a-quote-card-does-not-crush-the-conversation
            still asserts it is never mounted again.
          */}
          <ChatMessageStream
            flush
            // ＋ Build 3 — a (+) card's Send lands back here; its full-page doors open this event's pages.
            plus={{ eventId, returnPath: `/dashboard/${eventId}/messages/${threadId}` }}
            // 📌🚦 Round 2 — the pins' real facts, and the one blocker the host answers here.
            extraPins={chatPins.facts}
            blocker={chatBlocker}
            pinBodies={decisionPinBodies(chatPins.facts)}
            dealEntry={dealEntry}
            counterHref={`?compose=deal`}
            // S5 · an accepted quote mounts the ONE action that books.
            // The Book confirm tells the couple when this shop is not yet verified (owner 16 Nov) — the same read as the head's line.
            lockTarget={quoteLockTarget}
            // 🚦 RW-26: the live switch, so a closed booking door says so before the press.
            bookingsOpen={quoteLockTarget ? await areBookingsOpen() : true}
            threadId={threadId}
            initialMessages={streamMessages}
            moneyHidden={chatPins.streamMasked}
            waitsForAnswer={thread.inquiry_status === 'pending'}
            mayAnswerQuotes={chatPins.mayAnswerQuotes}
            mayProposePrice={chatPins.mayProposePrice}
            currentUserId={user.id}
            viewerRole="couple"
            {...(hosts !== undefined ? { hosts } : {})}
            whisperCoHostIds={whisperCoHostIds}
            privateFilterWho={whisperCoHosts ? { who: whisperCoHosts.filterWho, unread: whisperCoHosts.unread } : null}
            counterpartyLabel={vendorLabel}
            shopLogoUrl={shopLogoUrl}
            eventDate={eventDate}
            noDayYet={eventDay !== null && eventDate === null}
            standing={threadStanding}
            // A2-H2: a viewer whose amounts the database hides gets no payment facts at all — they were read with the
            // admin client, past the per-column close (lib/event-vendor-money.ts), so they never reach that viewer.
            decisionPayments={chatPins.streamMasked ? [] : decisionPayments}
            decisionChangeOrders={chatPins.streamMasked ? [] : decisionChangeOrders}
            initialView={initialView}
            lockHandshake={lockHandshake}
            bookedStep={bookedMoney.step}
            couplePay={couplePay}
            theirLastReadAt={receipts.theirLastReadAt}
            senderNames={receipts.senderNames}
            fileExpiry={{
              eventDate,
              endDate: eventDay?.event_end_date ?? null,
              precision: eventDay?.event_date_precision ?? null,
            }}
            // 📞 Inside the picked supplier the routed head is not drawn — its Call · Video call stand in the picked head row
            // (title · 📞 · 🎥 · 📎 · ⚙ · ✕, v8.3), and the privacy words sit behind the strip's ⓘ instead of a notice row.
            // (Kept LAST: its JSX value closes with `/>`, and the guards that read this tag walk to the first `>`.)
            {...(embedded ? { headCalls: <BookedCallButtons booked={shopBooked} phone={shopPhone} who={vendorLabel} />, headNote: <ChatPrivacyTip viewer="couple" /> } : {})}
          />
        </ChatBox>
  );

  if (embedded) {
    return (
      <div data-picked-supplier-page="chat" className="flex min-h-0 flex-1 flex-col">
        {/* The ONE place the picked supplier marks the conversation read — mounted only while Chat is shown. */}
        <MarkReadWhenShown threadId={threadId} />
        <ThreadToolHashReveal />
        {chatBox}
      </div>
    );
  }

  return (
    // THE ONE THREAD PAGE (`ChatThreadFrame`) — the supplier's thread returns the same frame, holding one ChatBox.
    <ChatThreadFrame
      openTool={composeMode === 'deal' ? affordancePanelId('deal') : null}
      // LIST · CONVERSATION (owner 2026-09-08). The list appears at xl, where there is room for it without squeezing the
      // conversation — giving the conversation back its space was the whole point.
      list={
        <ConversationColumn
          rows={conversationRows}
          activeThreadId={threadId}
          side="couple"
          hrefBase={`/dashboard/${eventId}/messages`}
          heading="Suppliers you’re talking to"
          backHref={`/dashboard/${eventId}/vendors`}
          backLabel="‹ Saved"
        />
      }
    >
        {chatBox}
    </ChatThreadFrame>
  );
}
