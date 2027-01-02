'use client';

// Live message stream for an iteration-0019 chat thread.
//
// Responsibilities (replaces the previously server-rendered <ol> of messages):
//   1. Render the initial server-fetched batch immediately (SSR, no flash).
//   2. Subscribe to Postgres CHANGES events on `chat_messages` filtered by
//      thread_id so new INSERTs (and future UPDATEs for edits / read
//      receipts) flow in within ~500ms.
//   3. Maintain a presence channel so the OTHER party sees "X is typing…"
//      while the local user is composing. We debounce at 700ms idle and
//      auto-clear after 3s of inactivity to avoid spamming the channel.
//   4. Auto-scroll to the bottom when a new message arrives, but only if
//      the user is already near the bottom — never yank them out of the
//      scrollback while they're reading old messages.
//   5. Clean up channels on unmount AND when the threadId / userId changes
//      so we never leak subscriptions when the user navigates between
//      threads.
//
// The Supabase JS client auto-reconnects on network drops; on every
// resubscribe we refetch the latest messages so any inserts that happened
// while we were offline catch up without a page reload.

import { CheckFirst } from '@/app/vendor-dashboard/_components/money-check';
import { affordancePanelId } from '@/lib/chat-box-tools';
import { revealThreadTool } from '@/app/_components/chat/reveal-thread-tool';
import { shopInitials } from '@/lib/shop-initials';
import { supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import { BOOKINGS_CLOSED_COUPLE_MESSAGE, BOOKINGS_OPEN_SOON } from '@/lib/bookings-open';
import Link from 'next/link';
import { Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { ArrowDown, ChevronDown, ChevronUp, MoreHorizontal, Paperclip, Search, X } from 'lucide-react';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { BADGE_CLASS, badgeStyle } from '@/app/_components/badge';
import { PickedHeadContext, PickedNavContext } from '@/app/_components/picked/picked-nav';
import { ChatHomeTop, useChatHome } from './chat/chat-home';
import { chatKindOf, countKinds, filterLine, isTalkRow, memberLineOf, paymentLineOf, talkLine, KIND_LABEL } from '@/lib/chat-kinds';
import { patchKinds, useKinds } from '@/lib/chat-kind-store';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { holdChannel } from '@/lib/held-channel';
import {
  CHAT_PAGE,
  fetchMessages,
  fetchMessagesMasked,
  withEarlier,
  withFreshPage,
  withServerDraw,
  formatChatTimestamp,
  type ChatMessageRow,
} from '@/lib/chat';
import { formatCentavos, PROPOSAL_STATUS_LABEL } from '@/lib/vendor-proposals';
import { quoteCardState } from '@/lib/quote-card-state';
import {
  QUOTE_VERSION_SELECT,
  changesSincePrevious,
  orderQuoteVersions,
  versionsNewestFirst,
  type QuoteVersionRow,
} from '@/lib/quote-versions';
import { QuoteWhatChanged } from './quote-what-changed';
import { QuoteVersionsRow } from './quote-versions-sheet';
import { SubmitButton } from './submit-button';
import { respondToProposal } from '@/app/vendor-dashboard/proposals/actions';
import type { CoupleLockTarget } from '@/lib/lock-door';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { isCoordinatorProposeLockEnabled } from '@/lib/coordinator-propose-lock';
import { AccordionLockButton } from '@/app/dashboard/[eventId]/vendors/_components/accordion-lock';
import { useIsHost } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { LockAnswerForms } from './lock-answer-forms';
import { QuoteCardLines } from './quote-card-lines';
import type { FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { ContactShortlistVendorButton } from '@/app/dashboard/[eventId]/vendors/_components/contact-shortlist-vendor-button';
import { ASK_AGAIN_MESSAGES, ASK_THIS_SHOP_AGAIN, ASKED_AGAIN_LINE, mayAskAgain, quoteWasCancelled } from '@/lib/cancelled-quote';
import { DepositReservation } from '@/app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation';
import { moneyStepLine, type MoneyStep } from '@/lib/accepted-quote-terms';
import { PaymentHistoryList } from '@/app/_components/payment-history-list';
import type { PaymentHistory } from '@/lib/payment-history';
import { trackFailure } from '@/lib/telemetry/track-error';
import { chatNegotiationEnabled } from '@/lib/chat-negotiation-flag';
import { detectNegotiation } from '@/lib/chat-negotiation-detect';
import { ChatAppointmentCard, type ChatAppointmentData } from './chat-appointment-card';
import { ChatOfferedServiceCard } from './chat-offered-service-card';
import {
  offeredServiceCardState,
  latestQuoteAtFrom,
} from '@/lib/offered-service-card-state';
import { ScheduleSuggestChip } from './schedule-suggest-chip';
import {
  ChatAmendmentCard,
  type ChatAmendmentData,
  type AmendmentItemView,
} from './chat-amendment-card';
import type { ThreadLockHandshake } from '@/lib/lock-freeze-copy';
import { AmendmentSuggestChip } from './amendment-suggest-chip';
import type { DealEntry } from '@/lib/deal-entry';
import type { AppointmentKind } from '@/lib/appointments';
import {
  FilesPanel,
  ReplyControls,
  type ReplyContext,
  type SupplierReplyActions,
} from './chat-thread-views';
import { ChatPins } from './chat/chat-pins';
import { ChatBlocker, type ChatBlockerProps } from './chat/chat-blocker';
import { PlusDraft } from './chat/plus-draft';
import { MONEY_STEP_ANCHOR, pageAsksOf, pinsFromDecisions, type PinFact } from '@/lib/chat-pins';
import { HOSTS_ONLY } from '@/lib/money-mask';
import { PLUS_CARD_TITLE, RISING_DRAFTS, type RunningTopic } from '@/lib/chat-plus';
import { PLUS_DRAFT_ANCHOR, patchPlus, usePlus } from '@/lib/chat-plus-store';
import { TOPIC_ICON } from '@/lib/topic-icons';
import { isTalkView, legacyThreadView, parseThreadView, withThreadView, type TalkView, type ThreadKind, type ThreadView } from '@/lib/thread-view';
import { CHAT_SEARCH_HIT, clearChatSearch, findInChat, paintChatSearch, searchCountLine, seenLine, stepHit } from '@/lib/chat-search';
import { flushSync } from 'react-dom';
import { ProofImage } from '@/app/_components/proof-image';
import {
  buildThreadDecisions,
  threadDecisionFacts,
  type ChangeOrderFact,
  type GuestCountFact,
  type PaymentFact,
} from '@/lib/thread-decisions';
import { buildSharedFiles } from '@/lib/chat-shared-files';
import type { SupplierStanding } from '@/lib/supplier-standing';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { PayoutMethodNudge } from '@/app/vendor-dashboard/_components/payout-method-nudge';
import { renderPerkUnlock } from '@/lib/perk-unlock-message';
import { pauseWhileHidden } from '@/lib/tab-return';
import {
  CHAT_PENDING_EVENT,
  CHAT_SETTLED_EVENT,
  CONFIRM_WINDOW_MS,
  LAST_LINE_WORDS,
  lastOwnLine,
  runRetry,
  settlePendings,
  type PendingSend,
} from '@/lib/chat-optimistic';
import { bubbleRun, timeBreakBefore } from '@/lib/chat-bubble-runs';
import { applyHeart, HEART_SELECT, heartsFrom, tapMeansHeart, type HeartRow, type HeartsByMessage } from '@/lib/chat-hearts';
import { hostFirstName, hostForMessage, hostInitials, type ChatHost } from '@/lib/chat-hosts';
import { latestPrivateReply, privateOtherIds } from '@/lib/chat-private';
import { PRIVATE_BUBBLE_FILL, PrivateMark, PrivateTime } from '@/app/_components/chat/private-message';
import { WHISPER_TYPING_WINDOW_EVENT, privateFilterLine, seenByWhoGotIt, whisperSideOfLine, whisperStrip, whisperingLine, type PrivateFilterWho, type WhisperTyping } from '@/lib/chat-whisper';
import { readWhisper, sendWhisperTyping, subscribeWhisper } from '@/app/_components/chat/whisper-mode';
import { ChatHostStrip, type ChatHostAdd } from './chat/chat-host-strip';
import { MessageHeart } from './chat/message-heart';
import { useChatReadOnly } from './chat/chat-read-only';
import { FiledChip, FileToDecisionMenu, type FilingDone } from './chat/file-to-decision-menu';
import { attachmentTap, bubbleTap, NO_TAP, type LastTap } from '@/lib/chat-double-tap';
import { AttachmentBlock } from './chat/attachment-block';
import { VoiceNote } from './chat/voice-note';
import { MessageExtrasMenu } from './chat/message-extras-menu';
import {
  CHAT_EDITED_EVENT,
  CHAT_EDIT_START_EVENT,
  canOfferEdit,
  canOfferUnsend,
  isVoiceNote,
  unsentLine,
  type ChatEditStart,
  type ChatEdited,
} from '@/lib/chat-message-extras';
import { MaybeChatFileSwipe, routeRemoveIO, type ChatFileRemoveIO, type ChatFileRemoved } from './chat/chat-file-swipe';
import {
  CHAT_FILE_REMOVED_FOR_ME,
  CHAT_FILE_REMOVED_UNKNOWN,
  fileLeftMessage,
  removedForEveryoneLine,
} from '@/lib/chat-file-removal';
import { loadOpenFilings, type Filing, type OpenDecisionTopic } from '@/lib/chat-decisions';
import { ChatPinnedStack } from './chat/chat-pinned-stack';
import { setPrivateReply, usePrivateTo } from './chat/private-to';
import {
  CHAT_FILE_EXPIRED_LABEL,
  expiryDateFor,
  expiryWarningLine,
  isExpired,
  showsExpiryWarning,
} from '@/lib/chat-file-rules';
import { markChatViewer, rememberThread } from '@/lib/chat-last-known';
import { CHAT_READ_BROADCAST, countsAsUnreadFor, createReadDebouncer, latestRead } from '@/lib/chat-read-live';
import { markThreadRead } from '@/lib/chat-actions';
import { isCoHostMessage, ownsBubble } from '@/lib/chat-bubble-owner';
import { LIVE_LINE_REFRESH_MS, refreshesTheChat } from '@/lib/chat-live-refresh';
import { answeredBookAsks, cakeDesignAt, formLineTitle, isCakeInvite, isGownDesign, isGownInvite, isGownLook, isRingDesign, isRingInvite, isJewelInvite, isBagDesign, isBagInvite, isBouquetDesign, isBouquetInvite, isShoeDesign, isShoeInvite, streamLineKind } from '@/lib/chat-card-lines';
import { AskChangeDoor, CakeDesignCard, CakeInviteCard, DealSheet, GownDesignCard, GownInviteCard, GownLookCard, RingDesignCard, RingInviteCard, BagDesignCard, BagInviteCard, BouquetDesignCard, BouquetInviteCard, ShoeDesignCard, ShoeInviteCard, DroppedOfferCard, FormAnswerCard, InquiryCard, StreamLineCard, ToolShareCard } from './chat/cards/lazy-cards';
import { approvedToolShares, toolShareFromLine } from '@/lib/chat-tool-share';
import { StayForm } from '@/app/_components/stay-form';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/** Display data for the in-thread proposal card, fetched by proposal_id. */
type ProposalLineItem = {
  label: string | null;
  detail: string | null;
  amount_centavos: number | null;
};

type ProposalCardData = {
  publicId: string;
  title: string;
  /** Null = the server hid the amount from this reader ("₱ — hosts only"). */
  totalCentavos: number | null;
  status: string;
  /**
   * `vendor_proposals.service_card_ids` — which service cards this quote was
   * built from. `undefined` while the fetch is in flight or refused, which the
   * supersession rule reads as "never said" and falls back on. See
   * lib/offered-service-card-state.ts.
   */
  serviceCardIds?: unknown;
  /**
   * The inclusions, so the quote reads in the conversation without a round
   * trip. They used to live only in the pinned card above the list — the one
   * whose height crushed the conversation to 32px on a phone.
   */
  lineItems: ProposalLineItem[];
  /**
   * `vendor_proposals.resolved_at` — WHEN the current status was reached.
   * Decisions needs it to say "Accepted · 1 Sep" rather than dating a verdict
   * by the message that announced the quote six weeks earlier.
   */
  resolvedAt: string | null;
  /** Lane B's quotation / payment-plan locks — a locked one is not offered for "Ask for a change" (lane C). */
  locks?: { quote: boolean; plan: boolean };
};

type Props = {
  threadId: string;
  /**
   * The other side's latest read of this thread (`chat_thread_reads.last_read_at`, read by the page) — "Seen" under
   * your last message once it is at or after it (owner 2026-10-28: *"yes show seen"*). Null = unknown or never.
   */
  theirLastReadAt?: string | null;
  /**
   * Couple side: the shop team member's first name per `sender_user_id`, for a supplier message (owner 2026-10-28 —
   * any member of the shop may reply). Only names the page may show (a revealed shop); absent → no name line.
   */
  senderNames?: Record<string, string>;
  /**
   * THE ONE BUILD (8 Nov 2026) · supplier side, inside the picked client's Chat page: the event's hosts
   * (`event_chat_hosts`, keyed by auth uid). Given → the host strip is drawn on top (who is inside, a ring for
   * "in this chat now" from THIS stream's presence channel), and every incoming run is labelled with its sender's
   * initials + first name. Absent → exactly as before. NULL → the strip says it could not load.
   */
  hosts?: readonly ChatHost[] | null;
  /**
   * 🏪 THE SHOP'S FACE (12 Nov 2026). The display URL of the supplier's logo, passed ONLY by the couple's thread page
   * (`couple_thread_supplier_names` sends every shop's logo since owner ruling 2026-11-16 (15)). A message from the shop's side then wears it as its small round avatar; absent, or a picture that
   * fails to load → the initials, as before.
   */
  shopLogoUrl?: string | null;
  /**
   * 🤫 The host's side only (DECISION_LOG 2026-11-19 "MESSAGE ⇄ WHISPER APPROVED"): the OTHER hosts in this chat now
   * (`chat_thread_members`, the viewer and any shop login left out). Since Unichat part E a whisper carries its side
   * (`whisper_side`) and needs no list; this labels only a whisper written BEFORE that column (exactly the co-hosts).
   */
  whisperCoHostIds?: readonly string[] | null;
  /**
   * 🔎 Who sees this side's whispers, for the Private filter line ("Private · 3 whispers · the hosts and Liza only") —
   * the page's whisper read (`readHostsWhisper` · `readTeamWhisper`); `unread` = that read failed. Absent → the line
   * stops after the count.
   */
  privateFilterWho?: PrivateFilterWho;
  /**
   * 🏪 Supplier side: the shop's own name, for the strip — a viewer who is ALSO a host of this event sees the shop's
   * face first and "You" as the host (owner, 11 Nov). Absent → the strip as before.
   */
  shopLabel?: string | null;
  /**
   * 👥 The strip's ＋ (DECISION_LOG 2026-11-09 👥) — hosts and the coordinator only; the supplier's page never passes it.
   * `add` is a server action. Absent → no ＋.
   */
  memberAdd?: ChatHostAdd | null;
  /** 👥 Your own face → "Leave this chat?" — a host only (never the supplier, coordinator or planner). Absent → no
   *  Leave. A host leaving (the optional note is stored for them only — never in the "left" line). Lane B's write. */
  memberLeave?: ((note: string | null) => Promise<void>) | null;
  /** 💬 The strip's word — "Group chat" in an event group (owner-approved drawing, 12 Nov); absent → "Shared chat". */
  stripWord?: string;
  /**
   * 📞 The page's `BookedCallButtons`. Inside a picked shell they go to its pinned head row with the 📎 (v8.3:
   * title · 📞 · 🎥 · 📎 · ⚙ · ✕ — `PickedHeadContext`); elsewhere they sit at the end of the host strip.
   */
  headCalls?: React.ReactNode;
  /** ⓘ The privacy words a picked chat keeps one tap away on the strip's "Shared chat" line (no notice row — v8.3). */
  headNote?: React.ReactNode;
  /**
   * 📐 Lane B's pins and Waiting line — drawn INSIDE the one pinned stack (`ChatPinnedStack`, capped at 4/9 of the
   * screen, scrolling inside itself). Nothing pinned above the messages is drawn outside it.
   */
  pins?: React.ReactNode;
  /**
   * 💳 The supplier's folded payment plan (DECISION_LOG 2026-11-16 CHAT-09) — one 44 px row under the who's-here strip,
   * first in the pinned stack's scrolling part (so, opened, it scrolls inside the 4/9 cap and never pushes the strip).
   */
  planRow?: React.ReactNode;
  /**
   * The event's day, for the chat-files rule (C2, `lib/chat-file-rules.ts`): from 14 days before the ordinary files
   * go (90 days after the event) the thread shows ONE line, "These files go on <date>. Save any you need." Null /
   * absent → no line (no day → files never expire).
   */
  fileExpiry?: { eventDate: string | null; endDate?: string | null; precision?: string | null } | null;
  /**
   * `dealEntryFor(...)` for this thread, from the page. The "🧾 Send a deal"
   * chip opens the amendment builder, and a Deal amends a quote — so before
   * one exists the chip is not offered on either side (owner, 2026-09-19: it
   * rendered under the couple's own opening inquiry).
   */
  dealEntry: DealEntry;
  /**
   * May this login speak for its side on deals and meetings? The shop's owner and managers (and every host) may; other
   * staff see the cards with no button. The server asks the same (`negotiation-actions.ts` · `sideOfThread`).
   */
  canAnswer?: boolean;
  initialMessages: ChatMessageRow[];
  currentUserId: string;
  /**
   * Role of the LOCAL viewer. Used to right-align their own bubbles and to
   * label presence events ("Maria is typing…" vs. just "Vendor is typing…").
   * On the couple side this is 'couple', on the vendor side 'vendor'.
   */
  viewerRole: 'couple' | 'vendor';
  /**
   * Display label for the OTHER party. On the couple side that's the
   * vendor's business_name; on the vendor side that's the event's
   * display_name (per identity-masking — never the couple's personal name).
   */
  counterpartyLabel: string;
  /**
   * The event's date (yyyy-mm-dd) or null — bounds the meeting-request date
   * picker (today → day before the event). Negotiation Phase 1.
   */
  eventDate?: string | null;
  /** The event was read and its day isn't chosen. `eventDate` null alone may also be a refused read. */
  noDayYet?: boolean;
  /**
   * WHERE THIS SUPPLIER STANDS — derived ONCE on the server by
   * `buildSupplierStanding` (S6) and handed here to be drawn. ⛔ Never rebuilt
   * in this component: the bench card renders the same sentence from the same
   * derivation, and that is the only thing that makes showing it twice safe.
   */
  standing?: SupplierStanding | null;
  /**
   * The two Decisions sources that are NOT messages. Both are page sections
   * rendered around this stream, so they can only arrive as props.
   *
   * ⚠ `payments` must be EVERY payment on the thread, not just the unconfirmed
   * ones. `fetchPendingVendorPayments` filters `vendor_confirmed_at IS NULL`;
   * feeding Decisions from it would drop the settled money from the record of
   * what was settled.
   */
  decisionPayments?: readonly PaymentFact[];
  decisionGuestCounts?: readonly GuestCountFact[];
  /** Changes asked for on the agreed booking. Null = not read: the waiting count then says it doesn't know. */
  decisionChangeOrders?: readonly ChangeOrderFact[] | null;
  /**
   * PR-H · IS THE BOOKING BEHIND THIS THREAD BOOKED, OR MERELY ASKED?
   * Resolved on the SERVER by `fetchThreadLockHandshake` — it cannot be fetched
   * here, because a supplier cannot read `event_vendors` through their own
   * session (every policy on that table is couple- or moderator-scoped). Read
   * only by the locked-amendment line.
   *
   * ⚠ ABSENT MEANS UNKNOWN, NEVER "LOCKED". A mount site that forgets this prop
   * degrades to "Price agreed and frozen at this amount." — true everywhere —
   * rather than claiming a booking that may not exist.
   */
  lockHandshake?: ThreadLockHandshake | null;
  /**
   * Which third is showing on first paint — the page reads `?view=` on the
   * server and passes it here, so a Decisions link never flashes the chat.
   */
  initialView?: ThreadView;
  /**
   * The supplier's own reply actions (payment · guest count). Passed ONLY by
   * the supplier's page; the couple never receives those replies.
   */
  supplierReplyActions?: SupplierReplyActions;
  /**
   * 📌 SUPPLIER BUILD 3 · the automatic pins the PAGE knows and the stream cannot (a booking ask, an unset call time, a
   * payment due, an access ask). The ones the conversation's own Decisions know — a logged payment, a guest-count
   * change, an adjustment — the stream adds itself (`pinsFromDecisions`).
   */
  extraPins?: readonly PinFact[];
  /** The answer drawn under a page pin when it opens (the shipped controls). */
  pinBodies?: Readonly<Record<string, React.ReactNode>>;
  /**
   * 🧪 DEV LABS ONLY — the open decisions + message → decision map the `#` chips read, seeded because a lab has no
   * database. A refused re-read never clears a seed (it only marks the picker refused). Pages leave it unset.
   */
  labFilings?: { topics: OpenDecisionTopic[]; byMessage: Map<string, Filing> };
  /**
   * 🧪 DEV LABS ONLY — removing your own file without a database: every file is (or is not) a booking file, and one
   * message's sheet may open on arrival for a screenshot. Pages leave it unset (the real route answers).
   */
  labFileRemove?: { booking: boolean; openSheetFor?: string | null };
  /** 🚦 The full-screen blocker, when one is unanswered (its fact must also be in `extraPins`, as the red pin). */
  blocker?: (Omit<ChatBlockerProps, 'onReturn' | 'threadId'> & { pinKey: string }) | null;
  /** Where a (+) card's Send lands (`return_to`) and the event its full-page doors open. */
  plus?: { eventId: string; returnPath: string } | null;
  /**
   * 💬 THIS CHAT HOLDS EVERYTHING (owner 19 Nov 2026, DECISION_LOG "THE CLIENT PAGE IS ONE CHAT THAT HOLDS EVERYTHING";
   * drawing S9ScH2Ps v3) — passed ONLY by the supplier's thread page when it is drawn inside the picked client:
   *   · the chips in the text box filter the stream to ONE kind (`chat-kind-store`; `?view=` names it) — so the head's
   *     📎 and its Files panel are not drawn (Files is a chip);
   *   · the page's summary strip is drawn first in the pinned stack (`ChatHomeTop`);
   *   · the database's plain lines draw quiet and unframed (a payment logged, someone joined), an accepted quote
   *     leaves its line, and each version says when it was sent;
   *   · the couple's first inquiry draws as a card, and the strip's Deal box raises Every version here.
   * Absent → the chat exactly as shipped (the routed thread page, the host's side until its own build).
   */
  oneChat?: boolean;
  /** 💬 The inquiry card's last line: is their date open on the shop's calendar? null = unknown (says nothing). */
  inquiryCalendar?: 'open' | 'busy' | null;
  /** 💬 The inquiry is not answered yet: the page's own "Their ask" (Accept · Ask · Decline) carries it — no second card. */
  inquiryPending?: boolean;
  /** ⏳ The hosts' side: their first ask is not answered yet. The answer changes what the page drew, so it re-reads once. */
  waitsForAnswer?: boolean;
  /**
   * 🔒 THE SERVER SAYS THIS READER'S AMOUNTS ARE HIDDEN (`chat_money_hidden` — a coordinator without Budget &
   * payments, owner 2026-11-09 "₱ — hosts only" everywhere). The stream then reads messages, quotes and amendments
   * ONLY through the masking readers (migration 20271333348826), so the amounts never arrive from those reads, and a
   * realtime row is re-read through the reader instead of drawn from its payload. False for everyone else: the normal
   * path is unchanged.
   */
  moneyHidden?: boolean;
  /** The hosts' side only: may this reader accept or decline · send a counter (`lib/quote-answer-right.ts`)? */
  mayAnswerQuotes?: boolean;
  mayProposePrice?: boolean;
  /**
   * Where "Counter-offer" goes on a quote card. A URL rather than a callback —
   * the thread pages are server components and cannot pass functions across the
   * boundary. Omit it and the button does not render, which is what a surface
   * with no negotiation composer wants.
   */
  counterHref?: string;
  /**
   * S5 · Where "Update this quote" goes on the LIVE quote card — the supplier's
   * page passes `?compose=quote`, which opens the Build-a-quote panel seeded
   * from the quote being replaced. Same shape as `counterHref`, same reason
   * (a server component cannot pass a callback). The couple's page omits it;
   * `quoteCardState` also never offers it to a couple.
   */
  reviseHref?: string;
  /**
   * S5 · The couple's live ACCEPTED quote LOCKS IN PLACE (owner, live,
   * 2026-09-19: "the lock attempt was from the chat. it should also work
   * there."). This is the pick the bench's own `AccordionLockButton` needs —
   * the card mounts THAT component, whose `finalizeVendor` gate chain (date,
   * impact, reservation terms, downpayment, slots, conflict) is the ONE way a
   * couple books. The thread does not grow a lock action of its own. Resolved
   * on the server from `event_vendors` (couple RLS). Omit it and the card shows
   * the accepted note without a button.
   */
  lockTarget?: CoupleLockTarget | null;
  /**
   * 🚦 RW-26 (walk 13 Nov 2026): `platform_settings.bookings_open`, read on the server (`areBookingsOpen`). While
   * bookings are closed the booking button above says "Bookings open soon" BEFORE anyone presses it — it used to be a
   * live button that refused only after the press. Omitted = open (every other caller is unchanged).
   */
  bookingsOpen?: boolean;
  /**
   * Inside the chat box (One Chat Box, 2026-09-18) the frame draws the border,
   * so the three scrollers drop their own card chrome — a box in a box is the
   * old wall one row shorter. The other mounts (client brief, workspace) keep
   * the card look. Layout classes are untouched either way: the floor and the
   * scroll region are the property `a-quote-card-does-not-crush-the-
   * conversation.test.ts` counts, and they must read the same in both modes.
   */
  flush?: boolean;
  /**
   * THE NEXT MONEY STEP on a BOOKED accepted quote (owner, live, 2026-09-20: "i
   * do not see the confirmation here and the payment action?"). `moneyStep`
   * (lib/accepted-quote-terms.ts) decides it; both pages read it through
   * `readBookedMoney`. Absent = the card says nothing about money, as before.
   */
  bookedStep?: MoneyStep | null;
  /**
   * Couple only: the props of the Payments tab's own "Amount to pay" card
   * (`DepositReservation`), which the quote card MOUNTS — the same
   * `recordDeposit` (first payment, minimum enforced) and `logScheduledPayment`
   * (later installments). Never re-implemented here.
   */
  couplePay?: React.ComponentProps<typeof DepositReservation> | null;
  /**
   * Supplier only: the unconfirmed first-payment ledger row. Its "Confirm"
   * posts `supplierReplyActions.confirmPayment` — `confirmVendorPayment`, the
   * same door the payment card uses, which acknowledges the deposit through
   * `confirm_vendor_payment` and runs the acknowledge effects.
   */
  supplierFirstPaymentRowId?: string | null;
  /**
   * THE SUPPLIER'S END of "show the current payments done as well" (owner,
   * 2026-09-20). Same `readBookedMoney().history` the couple's card mounts —
   * the couple gets it inside `DepositReservation`, so it is rendered here for
   * the vendor only and the two ends read one shape.
   */
  bookedHistory?: PaymentHistory | null;
  /**
   * THE RECEIPT THE COUPLE SENT, on the one card where the supplier says the
   * money reached them (owner, live, 2026-09-20).
   *
   * "Confirm it reached the shop" was a button with NOTHING to look at: the proof
   * lived on the client page, one navigation away, so the honest answer to
   * "did it arrive?" required leaving the screen that asks. A short-lived
   * presigned link resolved by the page (`depositProofDisplayUrl`) — never the
   * stored `r2://` ref, never a public URL. Null = no receipt on file, and the
   * card says nothing rather than showing a broken picture.
   */
  paymentProofUrl?: string | null;
  /**
   * The SUPPLIER's side only: can a couple see anywhere to pay this shop?
   * On the live ACCEPTED quote card the supplier gets the same one-tap door
   * the Overview's booking card carries (2026-09-19) — the couple's next step
   * is to book and pay a deposit. A plain string (serialisable); the couple's
   * page omits it, and `unreadable` renders nothing.
   */
  payoutReadiness?: PayoutReadiness;
  /** Who adds a way to be paid, when this shop reader may not. */
  whoPays?: string | null;
  /**
   * What agreeing to THIS booking will cost the supplier. Supplier surfaces
   * only — the couple's page never passes it, and must never see it.
   */
  feeForecast?: FeeDisclosure | null;
  /** The booked price the ask was drawn with, posted with the shop's yes. */
  askBookedPhp?: number | null;
};

function statusLabelOf(status: string): string {
  return PROPOSAL_STATUS_LABEL[status as keyof typeof PROPOSAL_STATUS_LABEL] ?? status;
}

const TYPING_DEBOUNCE_MS = 700;
const TYPING_IDLE_MS = 3000;

const NO_CHANGES: readonly ChangeOrderFact[] = [];

type ReadBroadcast = { payload?: { side?: unknown; at?: unknown; by?: unknown } };
/** What one copy of the chat listens for on the shared presence channel. */
type PresenceEar = { sync: (channel: RealtimeChannel) => void; read: (msg: ReadBroadcast) => void; joined: () => void };

export function ChatMessageStream({
  dealEntry,
  canAnswer = true,
  threadId,
  initialMessages,
  currentUserId,
  viewerRole,
  counterpartyLabel,
  eventDate = null,
  noDayYet = false,
  decisionPayments = [],
  decisionGuestCounts = [],
  decisionChangeOrders = NO_CHANGES,
  lockHandshake = null,
  initialView = 'all',
  supplierReplyActions,
  counterHref,
  reviseHref,
  lockTarget = null,
  bookingsOpen = true,
  flush = false,
  bookedStep = null,
  couplePay = null,
  supplierFirstPaymentRowId = null,
  bookedHistory = null,
  paymentProofUrl = null,
  payoutReadiness = 'unreadable',
  whoPays = null,
  feeForecast = null,
  askBookedPhp,
  theirLastReadAt = null,
  senderNames = {},
  fileExpiry = null,
  hosts,
  whisperCoHostIds,
  privateFilterWho = null,
  shopLogoUrl = null,
  shopLabel = null,
  memberAdd = null,
  memberLeave = null,
  stripWord,
  headCalls = null,
  headNote = null,
  pins = null,
  planRow = null,
  extraPins = [],
  pinBodies,
  labFilings,
  labFileRemove,
  blocker = null,
  plus = null,
  moneyHidden = false,
  mayAnswerQuotes = true,
  mayProposePrice = true,
  oneChat = false,
  inquiryCalendar = null,
  inquiryPending = false,
  waitsForAnswer = false,
}: Props) {
  const isHost = useIsHost();
  // Single Supabase client instance per mount — createClient is cheap but
  // the channel objects we attach to it must outlive each render.
  const supabase = useMemo(() => createClient(), []);

  const [messages, setMessages] = useState<ChatMessageRow[]>(initialMessages);
  // The lab's stand-in for the removal options reads a message's own time from here (never during render).
  const messagesRef = useRef<ChatMessageRow[]>(initialMessages);
  /* 🔁 THE SERVER DREW THIS PAGE AGAIN (couple walk, 24 Dec 2026). The quote, meeting and change cards are read here, once
     per change of the messages: "Accept the update" landed, no message came with it, and the card still offered Accept;
     pressed again it said "That didn’t go through" of a quote already accepted. A press that saved redraws the page, which
     hands this a fresh array, so the cards are read again with it. */
  const serverDraw = initialMessages;
  // …and its MESSAGES join the ones on screen (walk, 30 Dec 2026): "Ask this shop again" was sent and drawn by the server,
  // but this list only listened to the live connection, so the couple's own line never appeared and the button stayed.
  useEffect(() => {
    setMessages((prev) => withServerDraw(prev, serverDraw));
  }, [serverDraw]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  // 🔁 A REPLY GOES TO THE SAME PEOPLE (owner, 12 Nov): the newest private line written to you names who the composer's
  // 🔒 opens ticked — its sender and its other recipients (`latestPrivateReply`). Your own newest private line clears it.
  const replyKey = latestPrivateReply(messages, currentUserId)?.join(',') ?? '';
  useEffect(() => {
    setPrivateReply(threadId, replyKey ? replyKey.split(',') : null);
  }, [threadId, replyKey]);
  // 🏪 The shop logo failed to load once → the initials for the rest of this visit (never a broken-image glyph).
  const [shopLogoBroken, setShopLogoBroken] = useState(false);
  /**
   * 👀 "Seen" is LIVE (chat gaps, 8 Nov): the server's read is the start; a "read" broadcast from the other side on this
   * stream's own presence channel moves it while you look. It only ever moves forward.
   */
  const [theirRead, setTheirRead] = useState<string | null>(theirLastReadAt);
  /** 👀 WHO has seen it (Unichat part D, 20 Nov 2026) — each reader's own latest read, as said on this chat's channel
   *  while you look. The stored marker has no names, so a "Seen" that came with the page stays plain "Seen". */
  const [seenBy, setSeenBy] = useState<ReadonlyMap<string, string>>(() => new Map());
  useEffect(() => {
    setTheirRead((prev) => latestRead(prev, theirLastReadAt));
  }, [theirLastReadAt]);
  /**
   * ⚡ A message that arrives while this chat is open — live, or in the re-read when the channel (re)joins — MARKS THE
   * THREAD READ: one debounced write per burst, only while the tab is in view (an arrival in a hidden tab is marked when
   * it comes back). The stream is mounted only where the Chat view is on screen (the full-screen route; the picked
   * client's Chat page — Details and Quotation mount no stream), so this keeps "only the Chat view marks". What the
   * server drew is not live: the page (or `MarkReadWhenShown`) already marked it. Each mark is said to the other side on
   * the presence channel below; the Messages envelope catches up on its own next ask (poll or ping).
   */
  const router = useRouter();
  const knownIdsRef = useRef<Set<string> | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sayReadRef = useRef<(at: string) => void>(() => {});
  const readDebouncerRef = useRef<ReturnType<typeof createReadDebouncer> | null>(null);
  useEffect(() => {
    let gone = false;
    const debouncer = createReadDebouncer({
      mark: () => {
        const at = new Date().toISOString();
        void markThreadRead(threadId)
          .then(() => {
            if (gone) return;
            sayReadRef.current(at);
          })
          .catch(() => undefined);
      },
      isVisible: () => document.visibilityState === 'visible',
    });
    readDebouncerRef.current = debouncer;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') debouncer.shown();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      gone = true;
      debouncer.cancel();
      readDebouncerRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [threadId]);
  useEffect(() => {
    if (knownIdsRef.current === null) {
      knownIdsRef.current = new Set(initialMessages.map((m) => m.message_id));
    }
    const known = knownIdsRef.current;
    let arrived = false;
    let refresh = false;
    for (const m of messages) {
      if (known.has(m.message_id)) continue;
      known.add(m.message_id);
      if (countsAsUnreadFor(m, currentUserId)) arrived = true;
      // 💸 A Setnayan line about money or a booking (a payment asked, logged, confirmed…) changes what the page drew
      // around the chat — the money step, the pay button, the pins. ONE revalidate, debounced, never a new socket.
      if (refreshesTheChat(m)) refresh = true;
    }
    if (arrived) readDebouncerRef.current?.arrived();
    if (refresh && !refreshTimerRef.current) {
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        // one-render: keep (realtime) — a Setnayan line arrived on the live channel; nothing was pressed here.
        if (typeof document === 'undefined' || document.visibilityState === 'visible') router.refresh();
      }, LIVE_LINE_REFRESH_MS);
    }
    // `initialMessages` seeds the known set once; later server renders do not re-seed it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, currentUserId, threadId, router]);
  useEffect(
    () => () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    },
    [],
  );
  // 🔒 One read for the whole thread: through the masking reader when the server says the amounts are hidden.
  const readThread = useCallback(
    (client: typeof supabase, id: string, before?: string) =>
      moneyHidden ? fetchMessagesMasked(client, id, before) : fetchMessages(client, id, before),
    [moneyHidden],
  );
  // 🔀 ONE TOPIC PER COPY (as `vendor-payment-live.tsx`): on a computer the chat floats over a page that draws it too, and
  // supabase-js hands both the SAME channel for a topic, so the second `.on()` threw and the page fell to its error
  // screen (sweep, 30 Dec 2026: "About this chat" › Quote).
  const instance = useId().replace(/[^A-Za-z0-9]/g, '');
  /** Who is IN this chat now — the keys of this stream's own presence channel (`chat-presence-${threadId}`). */
  const [presentIds, setPresentIds] = useState<ReadonlySet<string>>(() => new Set());
  /**
   * ♥ Hearts per message (THE ONE BUILD, v111 "tap = heart"; `lib/chat-hearts.ts`). Read once with the thread, then
   * kept live by a SECOND `.on()` on the existing `chat-${threadId}` channel — no new connection.
   */
  const [hearts, setHearts] = useState<HeartsByMessage>(() => new Map());
  // 👆👆 Double-tap files a message under a decision (owner 11 Nov 2026). The open decisions + where each message sits
  // (`null` = the read was refused → the picker says so, the chips stay as they were); the picker's message; its Undo line.
  const [filings, setFilings] = useState<{ topics: OpenDecisionTopic[]; byMessage: Map<string, Filing> } | null>(labFilings ?? null);
  const [filingsRefused, setFilingsRefused] = useState(false);
  // 👈 Files their senders removed (2026-11-13): for everyone ("… removed a file · time", both sides) or for me (hidden
  // for this viewer only). Read with the thread; a refused read keeps what is drawn and says so in the logs.
  const [removals, setRemovals] = useState<Map<string, { everyone?: { by: string; at: string }; mine?: { at: string } }>>(() => new Map());
  const refetchRemovals = useCallback(async () => {
    if (labFileRemove) return;
    const { data, error } = await supabase
      .from('chat_file_removals')
      .select('message_id,user_id,for_everyone,removed_at')
      .eq('thread_id', threadId)
      .limit(2000);
    if (error) {
      console.error('[chat] file removals read refused', error);
      return;
    }
    const next = new Map<string, { everyone?: { by: string; at: string }; mine?: { at: string } }>();
    for (const r of (data ?? []) as { message_id: string; user_id: string; for_everyone: boolean; removed_at: string }[]) {
      const cur = next.get(r.message_id) ?? {};
      if (r.for_everyone) cur.everyone = { by: r.user_id, at: r.removed_at };
      else if (r.user_id === currentUserId) cur.mine = { at: r.removed_at };
      next.set(r.message_id, cur);
    }
    setRemovals(next);
  }, [supabase, threadId, currentUserId, labFileRemove]);
  const removeIO = useMemo<ChatFileRemoveIO>(
    () =>
      labFileRemove
        ? {
            // 🧪 The lab answers as the database would, after a short wait.
            async options(id) {
              const m = messagesRef.current.find((x) => x.message_id === id);
              const ago = m ? Math.max(0, Math.floor((Date.now() - Date.parse(m.created_at)) / 1000)) : 0;
              return { booking: labFileRemove.booking, sentSecondsAgo: ago };
            },
            async remove(_id, mode) {
              await new Promise((r) => setTimeout(r, 400));
              if (labFileRemove.booking && mode !== 'me') return { ok: false, reason: 'booking' };
              return { ok: true, outcome: mode === 'me' ? 'hidden_for_me' : mode === 'everyone' ? 'removed_for_everyone' : 'file_removed', removedAt: new Date().toISOString() };
            },
          }
        : routeRemoveIO,
    [labFileRemove],
  );
  const fileRemoved = useCallback(
    (messageId: string, done: ChatFileRemoved) => {
      const strip = (m: ChatMessageRow): ChatMessageRow => ({
        ...m,
        attachment_r2_key: null,
        attachment_url: null,
        attachment_name: null,
        attachment_mime: null,
        attachment_size_bytes: null,
        file_removed_at: done.removedAt,
      });
      if (done.outcome === 'file_removed' || done.outcome === 'removed_for_everyone')
        setMessages((prev) => prev.map((m) => (m.message_id === messageId ? strip(m) : m)));
      if (done.outcome === 'removed_for_everyone' || done.outcome === 'hidden_for_me')
        setRemovals((prev) => {
          const next = new Map(prev);
          const cur = { ...(next.get(messageId) ?? {}) };
          if (done.outcome === 'removed_for_everyone') cur.everyone = { by: currentUserId, at: done.removedAt };
          else cur.mine = { at: done.removedAt };
          next.set(messageId, cur);
          return next;
        });
    },
    [currentUserId],
  );
  const [filePick, setFilePick] = useState<string | null>(null);
  // ⋯ UNICHAT H1 — Edit · Unsend · Remind me on one message (approved prototype v3, 20 Nov: "Hold your own new
  // message: Edit or Unsend."). Opened by holding a bubble (touch), a right-click, or the ⋯ beside it. A tap is still
  // a heart, and the 🔒 beside the message box is still the one private door — this menu carries neither.
  // 👀 A view-only helper reads this chat (`chat-read-only.tsx`): no ♥, no filing, no edit.
  const readOnly = useChatReadOnly();
  const [extrasFor, setExtrasFor] = useState<string | null>(null);
  const [extrasLine, setExtrasLine] = useState<{ messageId: string; text: string } | null>(null);
  const extrasTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const extrasFrom = useRef<{ x: number; y: number } | null>(null);
  // The hold opened the menu: the click that ends the same press must not also heart the bubble.
  const extrasHeld = useRef(false);
  const extrasPress = (messageId: string) => {
    const stop = () => {
      if (extrasTimer.current) clearTimeout(extrasTimer.current);
      extrasTimer.current = null;
      extrasFrom.current = null;
    };
    return {
      onPointerDown: (e: React.PointerEvent) => {
        extrasHeld.current = false;
        if (e.pointerType === 'mouse') return; // a mouse right-clicks, or uses the ⋯
        stop();
        extrasFrom.current = { x: e.clientX, y: e.clientY };
        extrasTimer.current = setTimeout(() => {
          extrasTimer.current = null;
          extrasHeld.current = true;
          setExtrasLine(null);
          setExtrasFor(messageId);
        }, 450);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const from = extrasFrom.current;
        // A scroll or a swipe is not a hold.
        if (from && (Math.abs(e.clientX - from.x) > 10 || Math.abs(e.clientY - from.y) > 10)) stop();
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onPointerLeave: stop,
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        stop();
        setExtrasLine(null);
        setExtrasFor(messageId);
      },
      // The click that ENDS a hold is swallowed here, in the capture phase, before the bubble's own tap sees it — so
      // the bubble's onClick stays exactly the heart (lib/a-bubble-is-not-a-decision.test.ts) and a hold never hearts.
      onClickCapture: (e: React.MouseEvent) => {
        if (!extrasHeld.current) return;
        extrasHeld.current = false;
        e.stopPropagation();
        e.preventDefault();
      },
    };
  };
  useEffect(
    () => () => {
      if (extrasTimer.current) clearTimeout(extrasTimer.current);
    },
    [],
  );
  // ✏️ The message box saved an edit: the bubble changes now; the row's own realtime UPDATE says the same after.
  useEffect(() => {
    const onEdited = (e: Event) => {
      const d = (e as CustomEvent<ChatEdited>).detail;
      if (!d || d.threadId !== threadId) return;
      setMessages((prev) => prev.map((m) => (m.message_id === d.messageId ? { ...m, body: d.body, edited_at: d.editedAt } : m)));
    };
    window.addEventListener(CHAT_EDITED_EVENT, onEdited);
    return () => window.removeEventListener(CHAT_EDITED_EVENT, onEdited);
  }, [threadId]);
  /** Hand a message's words to the message box. `false` = no box took them. */
  const startEdit = (m: ChatMessageRow): boolean => {
    const detail: ChatEditStart & { taken?: boolean } = { threadId, messageId: m.message_id, body: m.body ?? '' };
    window.dispatchEvent(new CustomEvent(CHAT_EDIT_START_EVENT, { detail }));
    return detail.taken === true;
  };
  const [fileLine, setFileLine] = useState<{ messageId: string; text: string; undo?: () => Promise<unknown> } | null>(null);
  const lastTap = useRef<LastTap>(NO_TAP);
  // 📎 A single tap on a file waits DOUBLE_TAP_MS to see if a second one files it instead (attachmentTap).
  const fileOpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (fileOpenTimer.current) clearTimeout(fileOpenTimer.current);
  }, []);
  const refetchFilings = useCallback(async () => {
    const got = await loadOpenFilings(supabase, threadId);
    setFilingsRefused(got === null);
    if (got) setFilings(got);
  }, [supabase, threadId]);
  useEffect(() => {
    if (!fileLine) return;
    const t = setTimeout(() => setFileLine(null), 5000);
    return () => clearTimeout(t);
  }, [fileLine]);
  const openDecisionPin = (topicId: string) => {
    const pin = document.querySelector<HTMLElement>(`[data-chat-pin-key="decision:${topicId}"]`);
    if (!pin) return;
    pin.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (pin.getAttribute('aria-expanded') !== 'true') pin.click();
  };
  const hostById = useMemo(() => new Map((hosts ?? []).map((h) => [h.userId, h])), [hosts]);
  // 🔒 The name a private message's strip says — a host by first name, else the staff name the receipts read, else the
  // other side's label.
  const personName = (userId: string): string => {
    const h = hostById.get(userId);
    if (h) return hostFirstName(h);
    return senderNames[userId] ?? counterpartyLabel;
  };
  // 🪪 A deal or a meeting request says who sent it, the way the chat lines beside it do ("Lab Photo Co. · Lito").
  const cardSender = (m: (typeof messages)[number]) => (
    <p className="px-1 text-sn-sm text-[color:var(--m-slate-2)]" data-card-sender="">
      {ownsBubble(m, viewerRole, currentUserId) ? 'You' : m.sender_user_id ? personName(m.sender_user_id) : counterpartyLabel} · {formatChatTimestamp(m.created_at)}
    </p>
  );
  // 🗣 Who wrote this line, in one word: you; another person on the hosts' side by name; else the other side. The time
  // line, the unsent line and a Maker's note all say it, so one line never carries two names.
  const authorOf = (m: { sender_role: string; sender_user_id?: string | null; vendor_profile_id?: string | null }): string =>
    ownsBubble(m, viewerRole, currentUserId)
      ? 'You'
      : isCoHostMessage(m, viewerRole, currentUserId)
        ? (senderNames[m.sender_user_id ?? ''] ??
          (hostById.has(m.sender_user_id ?? '') ? hostFirstName(hostById.get(m.sender_user_id!)!) : null) ??
          (m.sender_role === 'coordinator' ? 'The coordinator' : m.sender_role === 'couple' ? 'A co-host' : counterpartyLabel))
        : counterpartyLabel;
  // 🤫 A whispering co-host's name: a host's first name, else the name the receipts read — never the SHOP's label
  // (`personName`'s last word), which would say the supplier is whispering.
  const whisperName = (userId: string): string => {
    const h = hostById.get(userId);
    if (h) return hostFirstName(h);
    return senderNames[userId] ?? 'A co-host';
  };
  /** ⚡ Sent but not yet stored — painted at once, faded (`lib/chat-optimistic.ts`). */
  const [pendings, setPendings] = useState<PendingSend[]>([]);
  /* Remember the last messages, so the next open of this thread paints them before the server answers
     (`lib/chat-last-known.ts`, drawn by the thread's `loading.tsx`). */
  useEffect(() => {
    markChatViewer(currentUserId);
    rememberThread(threadId, messages, { viewerRole, uid: currentUserId, label: counterpartyLabel });
  }, [threadId, messages, viewerRole, currentUserId, counterpartyLabel]);
  const [counterpartyTyping, setCounterpartyTyping] = useState(false);
  // 🤫 Co-hosts typing a WHISPER here — heard on the event team's private channel (never the chat's), so only the
  // host's side ever holds one. user id → when it lapses (a lost "stopped" still clears).
  const [whisperers, setWhisperers] = useState<readonly string[]>([]);

  // Proposal cards: a message with proposal_id renders as a card. We fetch the
  // proposal's display data (RLS-scoped: couple reads sent proposals on their
  // events, vendor reads their own) once per id, for both SSR + realtime rows.
  // A quote or appointment card that never arrives is indistinguishable from
  // one that was never sent, in a thread where the other person may be waiting
  // on exactly that card. This says the difference.
  const [cardsDegraded, setCardsDegraded] = useState(false);
  const [proposalCards, setProposalCards] = useState<Record<string, ProposalCardData>>({});
  /**
   * 4 Nov 2026 · EVERY SENT VERSION of the quotes in this thread (`lib/quote-versions.ts`).
   * NULL = UNKNOWN (not read yet, or refused): the cards then say nothing about versions —
   * no "version N", no What changed — and behave exactly as they did before.
   */
  const [quoteVersionRows, setQuoteVersionRows] = useState<QuoteVersionRow[] | null>(null);
  const quoteVersions = useMemo(
    () => (quoteVersionRows ? orderQuoteVersions(quoteVersionRows) : null),
    [quoteVersionRows],
  );

  /**
   * Each quote message paired with the cards that quote was built from, so the
   * supersession rule can ask "did THIS quote cover THIS card?".
   *
   * Built once per render rather than per offered card: a thread with several
   * offers would otherwise rebuild the whole list for each one. The ids live on
   * the fetched proposal, not on the message, so they are joined here and the
   * rule in lib/offered-service-card-state.ts stays pure.
   */
  const quoteCoverage = useMemo(
    () =>
      messages.map((m) => ({
        proposal_id: m.proposal_id,
        created_at: m.created_at,
        service_card_ids: m.proposal_id ? proposalCards[m.proposal_id]?.serviceCardIds : undefined,
      })),
    [messages, proposalCards],
  );
  useEffect(() => {
    // S5 · EVERY quote id, refetched whenever the message set changes — not
    // "each id once". A new quote landing over realtime SUPERSEDES the one
    // before it, and the old card must repaint from "See the quote" to
    // history in the same moment; fetched-once, it kept offering accept on a
    // quote the database would already refuse. Same shape the appointment and
    // amendment cards use. One query per change, RLS-scoped.
    const ids = [...new Set(messages.map((m) => m.proposal_id).filter((x): x is string => !!x))];
    if (ids.length === 0) return;
    let cancelled = false;
    // 4 Nov 2026 · the version history of each (event, supplier) quote in the thread — the
    // pair's sent rows, so "version N" and What changed are read from the rows themselves.
    const pairs = [
      ...new Map(
        messages
          .filter((m) => m.proposal_id)
          .map((m) => [`${m.event_id}|${m.vendor_profile_id}`, m] as const),
      ).values(),
    ];
    void (async () => {
      const reads = await Promise.all(
        pairs.map((m) =>
          moneyHidden
            ? // 🔒 Masked reader: no version history with figures — "what changed" is a price story.
              Promise.resolve({ data: [] as QuoteVersionRow[], error: null })
            : supabase
                .from('vendor_proposals')
                .select(QUOTE_VERSION_SELECT)
                .eq('event_id', m.event_id)
                .eq('vendor_profile_id', m.vendor_profile_id)
                .neq('status', 'draft'),
        ),
      );
      if (cancelled) return;
      const refused = reads.find((r) => r.error || !r.data);
      if (refused) {
        if (refused.error) console.error('[chat] quote version read refused', refused.error);
        setQuoteVersionRows(null);
        return;
      }
      setQuoteVersionRows(reads.flatMap((r) => (r.data ?? []) as QuoteVersionRow[]));
    })();
    void (async () => {
      // A refused read here does not show an error — the QUOTE CARD simply
      // never appears in the thread, and both the couple and the supplier are
      // in that conversation waiting on it. The cost lands on whoever was
      // waiting, and neither of them can tell anything went wrong.
      const { data, error } = moneyHidden
        ? // 🔒 Through the masking reader, one per conversation pair — amounts arrive as null.
          await Promise.all(
            pairs.map((m) =>
              supabase
                .rpc('chat_quotes_read', { p_event_id: m.event_id, p_vendor_profile_id: m.vendor_profile_id })
                .select('proposal_id, public_id, title, total_centavos, status, resolved_at, line_items, changes_locked, plan_locked, service_card_ids')
                .in('proposal_id', ids),
            ),
          ).then((rs) => {
            const bad = rs.find((r) => r.error);
            return bad ? { data: null, error: bad.error } : { data: rs.flatMap((r) => r.data ?? []), error: null };
          })
        : await supabase
            .from('vendor_proposals')
            .select(
              'proposal_id, public_id, title, total_centavos, status, resolved_at, line_items, changes_locked, plan_locked, service_card_ids',
            )
            .in('proposal_id', ids);
      if (cancelled) return;
      if (error || !data) {
        if (error) console.error('[chat] proposal card read refused', error);
        setCardsDegraded(true);
        return;
      }
      setProposalCards((prev) => {
        const next = { ...prev };
        for (const p of data as {
          proposal_id: string;
          resolved_at: string | null;
          public_id: string;
          title: string;
          total_centavos: number | null;
          status: string;
          line_items: ProposalLineItem[] | null;
          service_card_ids: unknown;
          changes_locked?: boolean | null;
          plan_locked?: boolean | null;
        }[]) {
          next[p.proposal_id] = {
            resolvedAt: p.resolved_at,
            publicId: p.public_id,
            title: p.title,
            totalCentavos: p.total_centavos,
            status: p.status,
            lineItems: p.line_items ?? [],
            serviceCardIds: p.service_card_ids,
            locks: { quote: p.changes_locked === true, plan: p.plan_locked === true },
          };
        }
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [messages, supabase, moneyHidden, serverDraw]);

  // Appointment cards (negotiation auto-reader Phase 1): a message with
  // appointment_id renders as a schedule request card. Fetch the appointment's
  // live display data (RLS-scoped) once per id, refetched whenever the message
  // set changes so a status flip (accept / decline / propose-new) repaints.
  const negotiationOn = chatNegotiationEnabled();
  const [appointmentCards, setAppointmentCards] = useState<Record<string, ChatAppointmentData>>({});
  /**
   * The time each meeting moved FROM, kept beside the card data rather than
   * inside it: the appointment CARD does not draw it (a card in the stream
   * shows the live time), only the Decisions entry does.
   */
  const [apptPreviousAt, setApptPreviousAt] = useState<Record<string, string | null>>({});
  useEffect(() => {
    if (!negotiationOn) return;
    const ids = [
      ...new Set(messages.map((m) => m.appointment_id).filter((x): x is string => !!x)),
    ];
    if (ids.length === 0) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from('event_appointments')
        .select(
          'appointment_id, kind, type, custom_label, location, scheduled_at, status, initiated_by, previous_scheduled_at, room_created_at',
        )
        .in('appointment_id', ids);
      if (cancelled) return;
      if (error || !data) {
        if (error) console.error('[chat] appointment card read refused', error);
        setCardsDegraded(true);
        return;
      }
      const prev: Record<string, string | null> = {};
      setAppointmentCards(() => {
        const next: Record<string, ChatAppointmentData> = {};
        for (const a of data as Array<{
          appointment_id: string;
          kind: AppointmentKind;
          type: string;
          custom_label: string | null;
          location: string | null;
          scheduled_at: string | null;
          status: ChatAppointmentData['status'];
          initiated_by: ChatAppointmentData['initiated_by'];
          previous_scheduled_at: string | null;
          room_created_at: string | null;
        }>) {
          prev[a.appointment_id] = a.previous_scheduled_at;
          next[a.appointment_id] = {
            appointment_id: a.appointment_id,
            kind: a.kind,
            label: a.custom_label?.trim() || 'Meeting',
            location: a.location,
            scheduled_at: a.scheduled_at,
            status: a.status,
            initiated_by: a.initiated_by,
            room_created_at: a.room_created_at,
          };
        }
        return next;
      });
      setApptPreviousAt(prev);
    })();
    return () => {
      cancelled = true;
    };
  }, [messages, supabase, negotiationOn, serverDraw]);


  // Amendment cards (negotiation Phase 3): a message with amendment_id renders a
  // bundled proposal amendment. Fetch the amendment rows + their items + the base
  // proposal totals (RLS-scoped), refetched on any message-set change so a
  // status flip / delivered stamp repaints.
  const [amendmentCards, setAmendmentCards] = useState<
    Record<string, { data: ChatAmendmentData; items: AmendmentItemView[] }>
  >({});
  useEffect(() => {
    if (!negotiationOn) return;
    const ids = [...new Set(messages.map((m) => m.amendment_id).filter((x): x is string => !!x))];
    if (ids.length === 0) return;
    let cancelled = false;
    void (async () => {
      const amCols = 'amendment_id, status, raised_by, note, base_proposal_id, locked_at';
      const itemCols = 'item_id, amendment_id, item_kind, label, amount_php, delivered_at, sort_order';
      // 🔒 A masked reader reads both through the masking readers — amounts arrive as null.
      const [{ data: amRows }, { data: itemRows }] = await Promise.all([
        moneyHidden
          ? supabase.rpc('chat_amendments_read', { p_amendment_ids: ids }).select(amCols)
          : supabase.from('proposal_amendments').select(amCols).in('amendment_id', ids),
        moneyHidden
          ? supabase.rpc('chat_amendment_items_read', { p_amendment_ids: ids }).select(itemCols)
          : supabase
              .from('proposal_amendment_items')
              .select(itemCols)
              .in('amendment_id', ids)
              .order('sort_order', { ascending: true }),
      ]);
      if (cancelled || !amRows) return;
      const ams = amRows as Array<{
        amendment_id: string;
        status: ChatAmendmentData['status'];
        raised_by: ChatAmendmentData['raised_by'];
        note: string | null;
        base_proposal_id: string | null;
        locked_at: string | null;
      }>;
      // Base proposal totals for the "current → new total" line.
      const propIds = Array.from(
        new Set(ams.map((a) => a.base_proposal_id).filter((v): v is string => Boolean(v))),
      );
      const totalByProp = new Map<string, number>();
      if (propIds.length > 0 && !moneyHidden) {
        // (A masked reader is never handed a base total — the card then reads "₱ — hosts only".)
        // The amendment TOTAL is money. A refused read leaves it absent rather
        // than wrong, but absent money in a negotiation reads as "no figure
        // agreed", so the reason is captured instead of swallowed.
        const { data: props, error: propsError } = await supabase
          .from('vendor_proposals')
          .select('proposal_id, total_centavos')
          .in('proposal_id', propIds);
        if (propsError) console.error('[chat] amendment totals read refused', propsError);
        for (const p of (props ?? []) as Array<{ proposal_id: string; total_centavos: number }>)
          totalByProp.set(p.proposal_id, p.total_centavos);
      }
      const itemsByAm = new Map<string, AmendmentItemView[]>();
      for (const it of (itemRows ?? []) as Array<{
        item_id: string;
        amendment_id: string;
        item_kind: AmendmentItemView['kind'];
        label: string;
        amount_php: number | string | null;
        delivered_at: string | null;
      }>) {
        const arr = itemsByAm.get(it.amendment_id) ?? [];
        arr.push({
          item_id: it.item_id,
          kind: it.item_kind,
          label: it.label,
          amount_php: it.amount_php == null ? null : Number(it.amount_php),
          delivered_at: it.delivered_at,
        });
        itemsByAm.set(it.amendment_id, arr);
      }
      if (cancelled) return;
      setAmendmentCards(() => {
        const next: Record<string, { data: ChatAmendmentData; items: AmendmentItemView[] }> = {};
        for (const a of ams) {
          next[a.amendment_id] = {
            data: {
              amendment_id: a.amendment_id,
              status: a.status,
              raised_by: a.raised_by,
              note: a.note,
              baseTotalCentavos: a.base_proposal_id
                ? totalByProp.get(a.base_proposal_id) ?? null
                : null,
              lockedAt: a.locked_at,
            },
            items: itemsByAm.get(a.amendment_id) ?? [],
          };
        }
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [messages, supabase, negotiationOn, moneyHidden, serverDraw]);

  // ---------------------------------------------------------------------------
  // All · Decisions · Files
  // ---------------------------------------------------------------------------
  // Decisions left the stream (Build 3): open ones are pins, closed ones Details › Decisions.
  // A chat without the chips keeps its three shipped thirds: a chip-only kind in the address is the chat there.
  const [view, setViewState] = useState<ThreadView>(initialView === 'decisions' ? 'all' : legacyThreadView(initialView));
  /**
   * 📌 INSIDE A PICKED SHELL (v8.3, approved 9 Nov) there is no Chat · Decisions · Files row: the head's 📎 opens Files
   * and Decisions as ONE panel inside the pinned stack, and the conversation stays under it. A link that names
   * `?view=decisions|files` lands with that panel open.
   */
  const headSlot = useContext(PickedHeadContext);
  const inPicked = headSlot !== null;
  const [filesPanel, setFilesOpen] = useState(initialView !== 'all');
  // 💬 With the chips (`oneChat`) Files is a chip, never a panel in the pinned stack.
  const filesOpen = filesPanel && !oneChat;
  /* 💬 THE CHIPS' KIND (19 Nov 2026). The picked chip lives in the chat's own store (the chips are in the composer, a
     sibling subtree); the address names it (`?view=`), so the page hands the first one in and a reload reopens it. */
  const kinds = useKinds(threadId);
  const [kindSeeded, setKindSeeded] = useState(false);
  useEffect(() => {
    // The page inside a client hands no `view` on (only notice params cross that boundary), so the address is read here.
    let named: ThreadView = initialView;
    try {
      if (oneChat && named === 'all') named = parseThreadView(new URLSearchParams(window.location.search).get('view'));
    } catch {
      /* the chat shows everything */
    }
    if (oneChat && named !== 'all') patchKinds(threadId, { view: named });
    setKindSeeded(true);
    // Once: the address names the first chip; after that the chips do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const kindNow: ThreadView = kindSeeded ? kinds.view : initialView;
  // 💬 Chat · Private (Unichat part D, 20 Nov 2026) are not a kind of card: they show only what people typed.
  const talkView: TalkView | null = oneChat && isTalkView(kindNow) ? kindNow : null;
  const kindView: ThreadKind | null = oneChat && kindNow !== 'all' && !talkView ? (kindNow as ThreadKind) : null;
  // 💬 Back to All — typing, sending or opening a tool does it — lands at the newest line (Unichat part D).
  const lastKindRef = useRef<ThreadView>(kindNow);
  useEffect(() => {
    const was = lastKindRef.current;
    lastKindRef.current = kindNow;
    if (!oneChat || was === 'all' || kindNow !== 'all') return;
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
  }, [kindNow, oneChat]);
  const chatHome = useChatHome();
  const pickedNav = useContext(PickedNavContext);
  const privateNow = usePrivateTo(threadId);
  // 🔭 The 📎 panel is a fold like any other: a press that opens it glides it into view (app-wide reveal-on-open).
  const filesPanelRef = useRef<HTMLElement | null>(null);
  const intendFilesOpen = useRevealOnOpen(filesOpen, () => ({ head: filesPanelRef.current }));

  /**
   * Switching views rewrites the URL IN PLACE — `replaceState`, not a
   * navigation. No server round trip, no history entry per tap (Back should
   * leave the conversation, not step back through All · Decisions · All), and
   * a reload or a shared link reopens the same third.
   */
  const setView = useCallback((next: ThreadView) => {
    setViewState(next);
    try {
      const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', withThreadView(here, next));
    } catch {
      // A blocked history API costs the URL, never the view itself.
    }
  }, []);

  /**
   * THE MERGE — three sources, one timeline.
   *
   * Four of the six card markers ride on messages and are resolved above; the
   * payments and the guest-count change are page sections and arrive as props.
   * The ordering, the wording and every "now" line are decided by
   * `buildThreadDecisions` — this hook only gathers the facts.
   *
   * ⚠ `Date.now()` is read here, on the client, on purpose. "Waiting 4 days"
   * is relative to the reader's present; baking a server timestamp into it
   * would leave a tab open overnight saying yesterday's number.
   */
  const decisions = useMemo(
    () =>
      // 🔑 The merge is `threadDecisionFacts` (lib/thread-decisions.ts) — the SAME function the picked client's Details
      // page runs on the thread page's one load (Build 2 #42), so the two lists cannot disagree.
      buildThreadDecisions({
        ...threadDecisionFacts({
          viewer: viewerRole,
          messages,
          cards: {
            quotes: proposalCards,
            meetings: appointmentCards,
            meetingPreviousAt: apptPreviousAt,
            adjustments: amendmentCards,
          },
          payments: decisionPayments,
          guestCounts: decisionGuestCounts,
          changeOrders: decisionChangeOrders ?? NO_CHANGES,
        }),
        nowMs: Date.now(),
      }).map((d) =>
        // Theirs to read, not to answer: no button, and not counted as waiting on this person.
        !canAnswer && (d.reply?.kind === 'meeting' || d.reply?.kind === 'adjustment' || d.reply?.kind === 'change_order') ? { ...d, reply: null, now: { ...d.now, needsYou: false } } : d,
      ),
    [
      canAnswer,
      messages,
      proposalCards,
      appointmentCards,
      apptPreviousAt,
      amendmentCards,
      viewerRole,
      decisionPayments,
      decisionGuestCounts,
      decisionChangeOrders,
    ],
  );


  /**
   * THE FILES THIRD, from `buildSharedFiles` (PR #5362) — the same builder the
   * supplier's customer card uses, fed only this conversation's attachments.
   *
   * 🔒 The link comes from `chatAttachmentHref` inside that module and nowhere
   * else. This component never touches `attachment_url` to build a URL.
   */
  const files = useMemo(() => {
    const rows = buildSharedFiles({
      contracts: [],
      handovers: [],
      chatFiles: messages
        .filter((m) => m.attachment_name || m.attachment_r2_key || m.attachment_url)
        .map((m) => ({
          message_id: m.message_id,
          sender_role: m.sender_role,
          created_at: m.created_at,
          attachment_name: m.attachment_name ?? null,
          attachment_mime: m.attachment_mime ?? null,
          attachment_size_bytes: m.attachment_size_bytes ?? null,
          attachment_r2_key: m.attachment_r2_key ?? null, // gitleaks:allow — a column name, not a key
          attachment_url: m.attachment_url ?? null,
        })),
      coupleLabel: viewerRole === 'vendor' ? counterpartyLabel : 'You',
    });
    // That builder sorts newest-first for the customer card's Files tab; this
    // view reads oldest-to-newest like the conversation it summarises.
    return [...rows].reverse();
  }, [messages, viewerRole, counterpartyLabel]);

  // ---------------------------------------------------------------------------
  // 📌 PINS · the Running topic · the blocker (Supplier Build 3 · lane B)
  // ---------------------------------------------------------------------------
  const replyCtx: ReplyContext = useMemo(
    () => ({
      threadId,
      eventId: messages[0]?.event_id ?? plus?.eventId ?? '',
      vendorProfileId: messages[0]?.vendor_profile_id ?? '',
      returnPath:
        plus?.returnPath ??
        (viewerRole === 'couple' && messages[0]
          ? `/dashboard/${messages[0].event_id}/messages/${threadId}`
          : supplierThreadPageHref(threadId)),
      eventDate,
      supplierActions: viewerRole === 'vendor' ? supplierReplyActions : undefined,
    }),
    [threadId, messages, plus, viewerRole, eventDate, supplierReplyActions],
  );
  const pinFacts = useMemo(
    () => {
      // The server's facts win: a change the page already derived (`adjustment:<id>`, the change-approval blocker) is
      // not pinned a second time from the conversation's own Decisions.
      const fromPage = new Set(extraPins.map((p) => p.key));
      return [...extraPins, ...pinsFromDecisions(decisions, counterpartyLabel).filter((p) => !fromPage.has(p.key))];
    },
    [extraPins, decisions, counterpartyLabel],
  );
  /* 💬 WHAT THE CHIPS AND THE STRIP COUNT (19 Nov 2026) — published from the SAME rows and the SAME merge the stream
     draws, so a chip's number is the cards it shows and the strip's Decisions is the list it opens. A message filed
     under a pinned decision counts as that decision's. Cards that could not be loaded make the waiting count UNKNOWN
     (null → "Couldn't load"), never 0. */
  const kindCounts = useMemo(() => countKinds(messages, (m) => Boolean(filings?.byMessage.get((m as ChatMessageRow).message_id))), [messages, filings]);
  const waitingOnYou = useMemo(() => {
    const keys = new Set(decisions.filter((d) => d.now.needsYou).map((d) => d.key));
    for (const p of pinFacts) if (p.kind === 'decision' && p.answerer === 'you') keys.add(p.key);
    return keys.size;
  }, [decisions, pinFacts]);
  const pageAsks = useMemo(() => pageAsksOf(pinFacts), [pinFacts]);
  // 💬 The two chips that are not a kind: what people typed (Chat), and the private lines among them (Private).
  const talkCounts = useMemo(() => {
    let chat = 0;
    let priv = 0;
    for (const m of messages) {
      if (!isTalkRow(m)) continue;
      chat += 1;
      if (privateOtherIds(m, currentUserId).length > 0) priv += 1;
    }
    return { chat, private: priv };
  }, [messages, currentUserId]);
  useEffect(() => {
    if (oneChat) patchKinds(threadId, { counts: kindCounts, waiting: cardsDegraded || decisionChangeOrders === null ? null : waitingOnYou, asks: pageAsks, talk: talkCounts });
  }, [oneChat, threadId, kindCounts, waitingOnYou, pageAsks, cardsDegraded, decisionChangeOrders, talkCounts]);
  // 🤝 The strip's Deal box raises Every version here (a tick in the store — the strip is another subtree).
  const [dealOpen, setDealOpen] = useState(false);
  const dealTick = useRef(kinds.deal);
  useEffect(() => {
    if (kinds.deal !== dealTick.current) {
      dealTick.current = kinds.deal;
      setDealOpen(true);
    }
  }, [kinds.deal]);

  const allPinBodies = useMemo(() => {
    const out: Record<string, React.ReactNode> = { ...(pinBodies ?? {}) };
    for (const e of decisions) {
      // 👀 A reader opens the quote from its pin; the controls that answer are not drawn for them.
      if (readOnly && e.reply?.kind !== 'quote_review') continue;
      if (e.reply && !out[e.key]) out[e.key] = <ReplyControls reply={e.reply} ctx={replyCtx} />;
    }
    return out;
  }, [pinBodies, decisions, replyCtx, readOnly]);

  /**
   * THE RUNNING TOPIC — the newest (+) card in this chat still waiting for its answer: a meeting proposed, a quote sent
   * and not yet answered. Read from the live card rows (never the announcing message). Published to the (+)'s store,
   * so the (+) is shut for its opener ("Finish or close: …").
   */
  const sentTopic: RunningTopic | null = useMemo(() => {
    for (let k = messages.length - 1; k >= 0; k--) {
      const m = messages[k]!;
      if (m.appointment_id) {
        const a = appointmentCards[m.appointment_id];
        if (a && a.status === 'proposed') {
          return {
            key: `meeting:${m.appointment_id}`,
            card: 'meeting',
            title: `Meeting · ${a.label}`,
            by: a.initiated_by === viewerRole ? 'you' : 'them',
            byName: counterpartyLabel,
            status: 'sent',
            anchorId: `msg-${m.message_id}`,
          };
        }
      }
      if (m.proposal_id) {
        const q = proposalCards[m.proposal_id];
        if (q && (q.status === 'sent' || q.status === 'viewed')) {
          return {
            key: `quote:${m.proposal_id}`,
            card: 'quote',
            title: `Quote · ${q.title}`,
            by: viewerRole === 'vendor' ? 'you' : 'them',
            byName: counterpartyLabel,
            status: 'sent',
            anchorId: `msg-${m.message_id}`,
          };
        }
      }
    }
    return null;
  }, [messages, appointmentCards, proposalCards, viewerRole, counterpartyLabel]);
  useEffect(() => {
    patchPlus(threadId, { sent: sentTopic });
  }, [threadId, sentTopic]);
  const plusState = usePlus(threadId);
  const running: RunningTopic | null = plusState.draft
    ? {
        key: 'draft',
        card: plusState.draft.kind,
        // 🏷 CHAT-26 (walk 16 Nov 2026): the card's own title, never its kind capitalised ("Logpay").
        title: PLUS_CARD_TITLE[plusState.draft.kind],
        by: 'you',
        status: 'draft',
        anchorId: PLUS_DRAFT_ANCHOR,
      }
    : sentTopic;
  // 🧰 THE TOOL LIVES IN THE TEXT BOX (Unichat part B, 20 Nov 2026): what a (+) card needs is published for the composer
  // that draws it. Where a composer holds it (`inBox`) the draft is not pinned as a Running topic — the box IS it.
  const plusEventId = plus?.eventId ?? null;
  const plusReturnPath = plus?.returnPath ?? null;
  useEffect(() => {
    patchPlus(threadId, { host: plusEventId && plusReturnPath ? { side: viewerRole, eventId: plusEventId, eventDate, returnPath: plusReturnPath } : null });
    return () => patchPlus(threadId, { host: null });
  }, [threadId, plusEventId, plusReturnPath, viewerRole, eventDate]);
  const pinnedRunning: RunningTopic | null = plusState.draft && plusState.inBox ? sentTopic : running;
  const [blockerOpen, setBlockerOpen] = useState(true);

  /* 🔎 SEARCH INSIDE THIS CHAT (Unichat part D, 20 Nov 2026 — `lib/chat-search.ts`). An icon until tapped (owner rule
     19 Nov: "search is an icon until tapped"); one tap puts the box where the who's-here row was and the keyboard up
     (the box is focused INSIDE the tap — a phone raises its keyboard only from a gesture). It looks through the lines
     this chat is showing, under whichever chip is picked. */
  const [search, setSearch] = useState<{ q: string; i: number } | null>(null);
  const [searchHits, setSearchHits] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const openSearch = () => {
    flushSync(() => setSearch({ q: '', i: 0 }));
    searchInputRef.current?.focus();
  };
  const searchQ = search?.q ?? null;
  const searchI = search?.i ?? 0;
  useEffect(() => {
    const list = listRef.current;
    const clear = () => {
      clearChatSearch();
      list?.querySelectorAll(`[${CHAT_SEARCH_HIT}]`).forEach((el) => el.removeAttribute(CHAT_SEARCH_HIT));
    };
    if (!list || searchQ === null || !searchQ.trim()) {
      setSearchHits(0);
      return clear;
    }
    const hits = findInChat(list, searchQ);
    setSearchHits(hits.length);
    const at = stepHit(searchI, hits.length);
    const cur = hits[at];
    const tinted = paintChatSearch(hits, at);
    if (cur) {
      const line = cur.startContainer.parentElement?.closest('li') ?? null;
      // No highlight in this browser: the line holding the match is outlined instead.
      if (!tinted) line?.setAttribute(CHAT_SEARCH_HIT, 'cur');
      const box = cur.getBoundingClientRect();
      const frame = list.getBoundingClientRect();
      list.scrollTo({ top: Math.max(0, list.scrollTop + (box.top - frame.top) - list.clientHeight / 2 + box.height / 2), behavior: 'auto' });
    }
    return clear;
    // `messages` and the picked chip change what is on the page, so the matches are found again.
  }, [searchQ, searchI, messages, kindNow]);
  const stepSearch = (by: 1 | -1) => setSearch((was) => (was ? { ...was, i: stepHit(was.i + by, Math.max(searchHits, 1)) } : was));
  const SEARCH_ICON_BUTTON = 'sn-press grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-ink/[0.05] disabled:text-[color:var(--m-slate-3)]';
  const searchDoor = (
    <button type="button" onClick={openSearch} aria-label="Search in this chat" className={SEARCH_ICON_BUTTON} data-chat-search-open="">
      <Search aria-hidden className="h-5 w-5" strokeWidth={1.9} />
    </button>
  );
  const searchBar = search ? (
    <div role="search" className="flex h-12 items-center gap-0.5 border-b border-ink/10 pl-1 pr-1" data-chat-search="">
      <button type="button" onClick={() => setSearch(null)} aria-label="Close search" className={SEARCH_ICON_BUTTON} data-chat-search-close="">
        <X aria-hidden className="h-5 w-5" strokeWidth={1.9} />
      </button>
      <input
        ref={searchInputRef}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Search in this chat"
        placeholder="Search this chat"
        value={search.q}
        onChange={(e) => setSearch({ q: e.target.value, i: 0 })}
        onKeyDown={(e) => {
          // Enter steps to the next match, Shift+Enter to the one before; Escape puts the search away.
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            stepSearch(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setSearch(null);
          }
        }}
        className="h-11 min-w-0 flex-1 border-0 bg-transparent px-1 text-[16px] text-ink outline-none placeholder:text-[color:var(--m-slate-3)]"
      />
      <span aria-live="polite" className="shrink-0 px-1 text-[12.5px] tabular-nums text-[color:var(--m-slate-2)]" data-chat-search-count="">
        {searchCountLine(search.q, search.i, searchHits)}
      </span>
      <button type="button" onClick={() => stepSearch(-1)} disabled={searchHits === 0} aria-label="Previous match" className={SEARCH_ICON_BUTTON}>
        <ChevronUp aria-hidden className="h-5 w-5" strokeWidth={1.9} />
      </button>
      <button type="button" onClick={() => stepSearch(1)} disabled={searchHits === 0} aria-label="Next match" className={SEARCH_ICON_BUTTON}>
        <ChevronDown aria-hidden className="h-5 w-5" strokeWidth={1.9} />
      </button>
    </div>
  ) : null;

  // In-app path back to THIS thread page — the return target for negotiation
  // server actions (appointment create / respond redirect + revalidate here).
  const returnPathFor = useCallback(
    (m: ChatMessageRow) =>
      viewerRole === 'couple'
        ? `/dashboard/${m.event_id}/messages/${threadId}`
        : supplierThreadPageHref(threadId),
    [viewerRole, threadId],
  );

  // Scroll management: only auto-stick to bottom if the user IS near the
  // bottom. Tracking this in a ref (not state) avoids spurious re-renders
  // every time a scroll event fires.
  const listRef = useRef<HTMLOListElement | null>(null);
  const stickToBottomRef = useRef(true);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  // ⬆ A chat longer than one read opens at its newest; the earlier messages come a page at a time, at a press.
  const [earlier, setEarlier] = useState<'none' | 'more' | 'reading' | 'failed'>(initialMessages.length >= CHAT_PAGE ? 'more' : 'none');
  const fromBottomRef = useRef<number | null>(null);
  const showEarlier = async () => {
    const first = messagesRef.current[0];
    if (!first || earlier === 'reading') return;
    setEarlier('reading');
    try {
      const page = await readThread(supabase, threadId, first.created_at);
      // They are not news: no "read" is sent and nothing around the chat is drawn again for them.
      for (const m of page) knownIdsRef.current?.add(m.message_id);
      const el = listRef.current;
      fromBottomRef.current = el ? el.scrollHeight - el.scrollTop : null;
      stickToBottomRef.current = false;
      setMessages((prev) => withEarlier(page, prev));
      setEarlier(page.length >= CHAT_PAGE ? 'more' : 'none');
    } catch (err) {
      console.error('[chat] earlier messages not read', err);
      setEarlier('failed');
    }
  };
  // The line being read stays where it is when the earlier ones are drawn above it.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && fromBottomRef.current !== null) el.scrollTop = el.scrollHeight - fromBottomRef.current;
    fromBottomRef.current = null;
  }, [messages]);

  // Pin to the bottom on initial mount (no animation) so the user lands on
  // the latest message instead of the top of an old thread.
  useEffect(() => {
    scrollToBottom('auto');
  }, [scrollToBottom]);

  // 📍 AND STAY THERE WHILE THE THREAD FINISHES DRAWING (CHAT-07, W1 walk 16 Nov 2026: a notice "lands mid-thread,
  // not at the newest message"). The pin above runs once, at mount — but photos, cards and the pay plan draw their
  // height AFTER it, so the newest message slid below the fold and the reader landed in the middle. Every row's own
  // growth now re-pins, while the reader is still at the bottom (`stickToBottomRef`): a reader who scrolled up to read
  // an older message is never pulled back down.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (stickToBottomRef.current) el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
    });
    const watchRows = () => {
      for (const row of Array.from(el.children)) ro.observe(row);
    };
    watchRows();
    const mo = new MutationObserver(watchRows);
    mo.observe(el, { childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Postgres CHANGES subscription — new/updated messages on this thread.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    const refetchHearts = async () => {
      const { data, error } = await supabase
        .from('chat_message_hearts')
        .select(HEART_SELECT)
        .eq('thread_id', threadId)
        .eq('hearted', true)
        .limit(2000);
      if (cancelled) return;
      // A refused read keeps what is drawn (never wipes the hearts to "none"); the next SUBSCRIBED tries again.
      if (error) {
        console.error('[chat] hearts read refused', error);
        return;
      }
      setHearts(heartsFrom((data ?? []) as HeartRow[]));
    };

    const refetchAll = async () => {
      void refetchHearts();
      void refetchFilings();
      void refetchRemovals();
      try {
        const fresh = await readThread(supabase, threadId);
        if (cancelled) return;
        setMessages((prev) => withFreshPage(prev, fresh));
      } catch (err) {
        // Silent — Supabase auto-reconnects, the next event or refetch
        // will heal the gap. We don't want to render a scary error toast
        // for transient network blips. But we DO report so a persistent
        // fetchMessages failure (e.g. RLS / schema) is visible.
        void trackFailure({
          eventType: 'OTHER',
          elementName: 'Chat message stream refetch',
          filePath: 'app/_components/chat-message-stream.tsx',
          error: err,
          payload: { query: 'fetchMessages' },
        });
      }
    };

    // 🔌 A thread left in a background tab lets its channel go after a while
    // (`pauseWhileHidden`); coming back opens it again, and SUBSCRIBED re-reads
    // the whole thread below — nothing is missed.
    const stop = pauseWhileHidden(() => {
      const channel = supabase
        .channel(`chat-${threadId}:${instance}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'chat_messages',
            filter: `thread_id=eq.${threadId}`,
          },
          (payload) => {
            // 🔒 A masked reader never draws a payload: the row is re-read through the masking reader.
            if (moneyHidden) {
              void refetchAll();
              return;
            }
            const row = payload.new as ChatMessageRow;
            setMessages((prev) => {
              // Guard against the same INSERT echoing twice (e.g. on a
              // reconnect that replays the buffered event).
              if (prev.some((m) => m.message_id === row.message_id)) return prev;
              return [...prev, row].sort((a, b) =>
                a.created_at.localeCompare(b.created_at),
              );
            });
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'chat_messages',
            filter: `thread_id=eq.${threadId}`,
          },
          (payload) => {
            if (moneyHidden) {
              void refetchAll();
              return;
            }
            const row = payload.new as ChatMessageRow;
            // 👈 A file just left a message (its sender removed it — the undo ring and Delete for everyone are both a SOFT
            // removal, so it arrives here, filtered to this thread and checked by RLS): the bubble loses it with this row,
            // and the line saying who comes from a re-read of the removals.
            if (fileLeftMessage(messagesRef.current.find((m) => m.message_id === row.message_id), row)) void refetchRemovals();
            setMessages((prev) =>
              prev.map((m) => (m.message_id === row.message_id ? row : m)),
            );
          },
        )
        // ♥ THE SECOND .on() — hearts on this thread, on the SAME channel (THE ONE BUILD; no new connection).
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'chat_message_hearts',
            filter: `thread_id=eq.${threadId}`,
          },
          (payload) => {
            const row = payload.new as HeartRow | undefined;
            if (row && typeof row.message_id === 'string') setHearts((prev) => applyHeart(prev, row));
          },
        )
        // 👆👆 A message filed / moved / taken out on either side → re-read where each message sits (same channel).
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'chat_decision_messages', filter: `thread_id=eq.${threadId}` },
          () => void refetchFilings(),
        );
      // 🔒 A masked reader is never SENT a line with an amount (the database withholds it — migration
      // 20271333705710), so that line raises no INSERT here. Every shared line still moves the thread's own
      // `updated_at`, and that UPDATE is the cue to re-read through the masking reader.
      // ⏳ And while the shop has not answered: "you can send one follow-up" stood on the open page after its yes (walk, 1 Jan 2027).
      const watched = moneyHidden || waitsForAnswer
        ? channel.on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'chat_threads', filter: `thread_id=eq.${threadId}` },
            (payload) => {
              if (moneyHidden) void refetchAll();
              // one-render: keep (realtime) — the shop answered on its own screen; nothing was pressed here.
              if (waitsForAnswer && (payload.new as { inquiry_status?: string }).inquiry_status !== 'pending') router.refresh();
            },
          )
        : channel;
      watched.subscribe((status) => {
          // On (re)SUBSCRIBED — including reconnects after a network drop —
          // pull a fresh batch so we backfill anything missed while offline.
        if (status === 'SUBSCRIBED') {
          void refetchAll();
        }
      });
      return () => supabase.removeChannel(channel);
    });

    return () => {
      cancelled = true;
      stop();
    };
  }, [supabase, threadId, instance, readThread, moneyHidden, waitsForAnswer, router, refetchFilings, refetchRemovals]);

  // ---------------------------------------------------------------------------
  // Auto-scroll on new message (but only if the user was already at the bottom).
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom('smooth');
    }
    // A pending bubble, and its "Not sent · Try again", must come into view too.
  }, [messages, pendings, scrollToBottom]);

  /*
    Jump pills — owner, 2026-09-18: "chatbox everything inside it, and buttons
    to jump to the different latest proposals, so it can jump back on the latest
    conversation when they need to see it."

    ⚖ WHY PILLS AND NOT A PINNED BAR. The quote used to sit in a card ABOVE this
    list, and on a phone that card crushed the conversation to 32px of visible
    height against 498px of content. Anything permanently occupying the column
    costs the same rent. These are absolutely positioned over the scroller, so
    they cost NO layout height, and each only appears when its target is
    off-screen.
  */
  // 📮 A booking ask a later line answered reads its answer, never "Waiting for your answer" (owner, 17 Nov).
  /* 💬 STEP LINES THE DATABASE DOES NOT WRITE (19 Nov 2026, drawing S9ScH2Ps screen 12 — "every step leaves a line"): an
     accepted quote posts no line of its own (`respond_vendor_proposal` writes none), so the chat says it from the
     quote's own row — who, which version, at the moment it was accepted — placed in time order. Money lines: they
     follow the Money chip. Only with `oneChat`. */
  const stepLines = useMemo(() => {
    const before = new Map<string, { key: string; text: string }[]>();
    const end: { key: string; text: string }[] = [];
    if (!oneChat) return { before, end };
    for (const m of messages) {
      if (!m.proposal_id) continue;
      const card = proposalCards[m.proposal_id];
      if (!card || card.status !== 'accepted' || !card.resolvedAt) continue;
      const at = Date.parse(card.resolvedAt);
      if (!Number.isFinite(at)) continue;
      const v = quoteVersions?.find((x) => x.proposalId === m.proposal_id)?.version ?? null;
      const line = { key: `accepted:${m.proposal_id}`, text: `${viewerRole === 'vendor' ? counterpartyLabel : 'You'} accepted ${v ? `version ${v}` : 'the quote'}` };
      const next = messages.find((x) => Date.parse(x.created_at) > at);
      if (next) before.set(next.message_id, [...(before.get(next.message_id) ?? []), line]);
      else end.push(line);
    }
    return { before, end };
  }, [oneChat, messages, proposalCards, quoteVersions, viewerRole, counterpartyLabel]);
  // 💬 The couple's first inquiry: the first words in the chat, when the hosts wrote them (drawing screen 10).
  const inquiryMessageId = useMemo(() => {
    if (!oneChat || inquiryPending) return null;
    const first = messages.find((m) => m.sender_role !== 'system');
    return first && first.sender_role === 'couple' ? first.message_id : null;
  }, [oneChat, inquiryPending, messages]);

  const bookAskAnswers = useMemo(
    () => answeredBookAsks(messages.map((m) => ({ id: m.message_id, body: m.body, role: m.sender_role }))),
    [messages],
  );
  // 🧰 The shop's shared tools the hosts have approved ("✓ Approved · …", their own later line) — read, never stored.
  const approvedShares = useMemo(
    () => approvedToolShares(messages.map((m) => ({ id: m.message_id, body: m.body, senderRole: m.sender_role }))),
    [messages],
  );
  const latestProposalRef = useRef<HTMLLIElement | null>(null);
  // The newest quote in the thread — what "jump to the quote" means, and the
  // only card that gets the ref. Older quotes stay in place as the audit trail.
  const latestProposalId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const id = messages[i]?.proposal_id;
      if (id) return id;
    }
    return null;
  }, [messages]);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [quoteOffScreen, setQuoteOffScreen] = useState(false);

  const recomputePills = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAwayFromBottom(distanceFromBottom > 240);
    const q = latestProposalRef.current;
    if (!q) {
      setQuoteOffScreen(false);
      return;
    }
    const lr = el.getBoundingClientRect();
    const qr = q.getBoundingClientRect();
    // Off-screen means genuinely out of the scroller's window, in either
    // direction — a quote above you is as unreachable as one below.
    setQuoteOffScreen(qr.bottom < lr.top + 8 || qr.top > lr.bottom - 8);
  }, []);

  const scrollToLatestQuote = useCallback(() => {
    latestProposalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
    recomputePills();
  }, [recomputePills]);

  // Messages arriving (or a quote landing) changes what is on screen without a
  // scroll event, so the pills have to be recomputed then too.
  useEffect(() => {
    recomputePills();
  }, [messages, proposalCards, recomputePills]);

  // ---------------------------------------------------------------------------
  // Presence channel — broadcast & receive typing state.
  // ---------------------------------------------------------------------------
  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const typingActiveRef = useRef(false);
  const typingDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    type TypingState = {
      typing?: boolean;
      role?: 'couple' | 'vendor';
    };

    const recompute = (channel: RealtimeChannel) => {
      const state = channel.presenceState<TypingState>();
      let othersTyping = false;
      for (const [key, metas] of Object.entries(state)) {
        if (key === currentUserId) continue;
        if (metas?.some((m) => m.typing === true)) {
          othersTyping = true;
          break;
        }
      }
      setCounterpartyTyping(othersTyping);
      // The strip's ring: whoever holds a presence key on this thread right now (keys are user ids).
      setPresentIds(new Set(Object.keys(state)));
    };

    // 👀 "I have read it" — said on THIS channel (no new socket) when the chat is open (it was marked as it opened)
    // and after every live mark, so the other side's "Seen" moves while they look. Cosmetic only: the stored marker is
    // what every count reads.
    const openedAt = new Date().toISOString();
    let joined = false;
    const sayRead = (at: string) => {
      const channel = presenceChannelRef.current;
      if (!joined || !channel) return;
      void channel.send({ type: 'broadcast', event: CHAT_READ_BROADCAST, payload: { side: viewerRole, at, by: currentUserId } });
    };
    sayReadRef.current = sayRead;

    const ear: PresenceEar = {
      sync: recompute,
      read: (msg) => {
        const side = msg?.payload?.side;
        const at = msg?.payload?.at;
        const by = msg?.payload?.by;
        // Only the OTHER side's read is "Seen" — a co-host reading is not the supplier reading.
        if (side === viewerRole || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return;
        setTheirRead((prev) => latestRead(prev, at));
        if (typeof by === 'string' && by && by !== currentUserId) {
          setSeenBy((prev) => {
            const was = prev.get(by);
            if (was && Date.parse(was) >= Date.parse(at)) return prev;
            return new Map(prev).set(by, at);
          });
        }
      },
      joined: () => {
        joined = true;
        // The open's own mark (the page's, or `MarkReadWhenShown`'s) is said once the channel has joined.
        sayRead(openedAt);
      },
    };

    // 🤝 Presence is one topic by nature, so every copy of this chat on the page holds the same channel (`holdChannel`).
    const shared = holdChannel<RealtimeChannel, PresenceEar>(
      `chat-presence-${threadId}:${currentUserId}:${viewerRole}`,
      ear,
      (tell) => {
        const channel = supabase.channel(`chat-presence-${threadId}`, {
          config: { presence: { key: currentUserId } },
        });
        const sync = () => tell((e) => e.sync(channel));
        return channel
          .on('presence', { event: 'sync' }, sync)
          .on('presence', { event: 'join' }, sync)
          .on('presence', { event: 'leave' }, sync)
          .on('broadcast', { event: CHAT_READ_BROADCAST }, (msg: ReadBroadcast) => tell((e) => e.read(msg)))
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
              tell((e) => e.joined());
              // Announce our presence with typing=false so the other side knows
              // we're connected. track() returns a promise; we don't need to
              // await it but ignoring the result triggers no-floating-promise.
              await channel.track({ typing: false, role: viewerRole });
            }
          });
      },
      (channel) => void supabase.removeChannel(channel),
    );
    presenceChannelRef.current = shared.channel;
    // A second copy arrives after the channel joined: it is told what the first one heard.
    if (!shared.first && shared.channel.state === 'joined') {
      ear.joined();
      ear.sync(shared.channel);
    }

    return () => {
      sayReadRef.current = () => {};
      // The channel may outlive this copy, so its "typing…" is taken back here.
      if (typingActiveRef.current) void presenceChannelRef.current?.track({ typing: false, role: viewerRole });
      presenceChannelRef.current = null;
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
      typingActiveRef.current = false;
      shared.leave();
    };
  }, [supabase, threadId, currentUserId, viewerRole]);

  /**
   * ♥ TAP = HEART (owner v111). Optimistic, then written by THIS viewer's own browser client under the table's RLS (own
   * row only, a message they can read, never across a block). A refusal puts the heart back as it was. One upsert —
   * `hearted` true/false — never a delete, so the other side hears it as an UPDATE on the shared channel.
   */
  const toggleHeart = useCallback(
    (messageId: string) => {
      const on = !(hearts.get(messageId)?.has(currentUserId) ?? false);
      const row: HeartRow = { message_id: messageId, user_id: currentUserId, hearted: on };
      setHearts((prev) => applyHeart(prev, row));
      void supabase
        .from('chat_message_hearts')
        .upsert(row, { onConflict: 'message_id,user_id' })
        .then(({ error }) => {
          if (!error) return;
          console.error('[chat] heart refused', error);
          setHearts((prev) => applyHeart(prev, { ...row, hearted: !on }));
        });
    },
    [hearts, currentUserId, supabase],
  );

  const broadcastTyping = useCallback((typing: boolean) => {
    const channel = presenceChannelRef.current;
    if (!channel) return;
    typingActiveRef.current = typing;
    void channel.track({ typing, role: viewerRole });
  }, [viewerRole]);

  // Called by the send form on every keystroke. Debounces the "start
  // typing" broadcast so we don't burn presence updates on every letter,
  // and arms an idle timer to flip back to typing=false after 3s of no
  // input.
  // 🤫 WHILE WHISPERING THE CHAT'S CHANNEL HEARS NOTHING (owner 2026-11-19: "the supplier receives NO presence
  // event"). `chat-presence-<thread>` is the one the supplier sits on, so a whisperer's typing is never tracked there;
  // it goes to the co-hosts on the event team's private channel instead (`sendWhisperTyping`).
  const whisperTypingRef = useRef(false);
  const tellWhisperTyping = useCallback(
    (typing: boolean) => {
      if (whisperTypingRef.current === typing) return;
      whisperTypingRef.current = typing;
      sendWhisperTyping({ threadId, userId: currentUserId, typing });
    },
    [threadId, currentUserId],
  );
  const handleLocalTyping = useCallback(() => {
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    if (typingIdleRef.current) clearTimeout(typingIdleRef.current);

    if (readWhisper(threadId)) {
      if (typingActiveRef.current) broadcastTyping(false);
      typingDebounceRef.current = setTimeout(() => tellWhisperTyping(true), TYPING_DEBOUNCE_MS);
      typingIdleRef.current = setTimeout(() => tellWhisperTyping(false), TYPING_IDLE_MS);
      return;
    }
    tellWhisperTyping(false);

    typingDebounceRef.current = setTimeout(() => {
      if (!typingActiveRef.current) broadcastTyping(true);
    }, TYPING_DEBOUNCE_MS);

    typingIdleRef.current = setTimeout(() => {
      if (typingActiveRef.current) broadcastTyping(false);
    }, TYPING_IDLE_MS);
  }, [broadcastTyping, tellWhisperTyping, threadId]);

  // Called by the send form on submit — explicitly clear the typing flag
  // so the other side doesn't see a stale "still typing…" right after a
  // message lands.
  const handleSendClear = useCallback(() => {
    if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
    if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
    if (typingActiveRef.current) broadcastTyping(false);
    tellWhisperTyping(false);
  }, [broadcastTyping, tellWhisperTyping]);

  // 🤫 The moment the box changes side, whatever was being said about typing on the OTHER side stops: going to Whisper
  // takes "is typing…" off the chat's channel at once (words typed before the drag must not keep hinting to the
  // supplier), and going back to Message ends "is whispering…".
  useEffect(
    () =>
      subscribeWhisper(() => {
        if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
        if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
        if (readWhisper(threadId)) {
          if (typingActiveRef.current) broadcastTyping(false);
        } else {
          tellWhisperTyping(false);
        }
      }),
    [threadId, broadcastTyping, tellWhisperTyping],
  );

  // 🤫 "Maria is whispering…" — only on the host's side, only for this thread, and it lapses by itself.
  useEffect(() => {
    if (viewerRole !== 'couple') return;
    const lapse = new Map<string, ReturnType<typeof setTimeout>>();
    const drop = (userId: string) => {
      const t = lapse.get(userId);
      if (t) clearTimeout(t);
      lapse.delete(userId);
      setWhisperers((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : prev));
    };
    const onWhisper = (e: Event) => {
      const detail = (e as CustomEvent<WhisperTyping>).detail;
      if (!detail || detail.threadId !== threadId || detail.userId === currentUserId) return;
      if (!detail.typing) {
        drop(detail.userId);
        return;
      }
      const was = lapse.get(detail.userId);
      if (was) clearTimeout(was);
      lapse.set(detail.userId, setTimeout(() => drop(detail.userId), TYPING_IDLE_MS + TYPING_DEBOUNCE_MS));
      setWhisperers((prev) => (prev.includes(detail.userId) ? prev : [...prev, detail.userId]));
    };
    window.addEventListener(WHISPER_TYPING_WINDOW_EVENT, onWhisper);
    return () => {
      window.removeEventListener(WHISPER_TYPING_WINDOW_EVENT, onWhisper);
      for (const t of lapse.values()) clearTimeout(t);
    };
  }, [viewerRole, threadId, currentUserId]);

  // Listen for the global "chat-stream:input" / "chat-stream:sent" events
  // dispatched by the surrounding form. This keeps the form a server-action
  // <form> (we don't take over send) — the stream just observes its events.
  useEffect(() => {
    const onInput = (e: Event) => {
      const detail = (e as CustomEvent<{ threadId: string }>).detail;
      if (!detail || detail.threadId !== threadId) return;
      handleLocalTyping();
    };
    const onSent = (e: Event) => {
      const detail = (e as CustomEvent<{ threadId: string }>).detail;
      if (!detail || detail.threadId !== threadId) return;
      handleSendClear();
    };
    window.addEventListener('chat-stream:input', onInput);
    window.addEventListener('chat-stream:sent', onSent);
    return () => {
      window.removeEventListener('chat-stream:input', onInput);
      window.removeEventListener('chat-stream:sent', onSent);
    };
  }, [threadId, handleLocalTyping, handleSendClear]);

  // ---------------------------------------------------------------------------
  // ⚡ OPTIMISTIC SEND — the composer's pending bubbles (lib/chat-optimistic.ts).
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const onPending = (e: Event) => {
      const p = (e as CustomEvent<PendingSend>).detail;
      if (!p || p.threadId !== threadId) return;
      stickToBottomRef.current = true;
      // 🔑 OUT OF THE FORM'S TRANSITION. The composer dispatches this from inside its form action, and React holds a
      // state update made there until the whole action settles — measured: the "at once" bubble took ~1 s (Chromium)
      // and >2 s (WebKit). A task of its own makes it an ordinary update, painted on the next frame.
      window.setTimeout(() => setPendings((prev) => [...prev.filter((x) => x.tempId !== p.tempId), p]), 0);
    };
    const onSettled = (e: Event) => {
      const d = (e as CustomEvent<{ tempId: string; threadId: string; ok: boolean; reason?: string }>).detail;
      if (!d || d.threadId !== threadId) return;
      setPendings((prev) =>
        prev.map((x) => (x.tempId === d.tempId ? { ...x, state: d.ok ? 'sent' : 'failed', reason: d.reason } : x)),
      );
      if (!d.ok) return;
      // 🔑 A RETURN IS NOT A DELIVERY: the real row must arrive. If Realtime has not brought it within the window,
      // read the thread once; still absent → "Not sent" (an attachment the server refused returns quietly).
      window.setTimeout(() => {
        void (async () => {
          let fresh: ChatMessageRow[] | null = null;
          try {
            fresh = await readThread(supabase, threadId);
          } catch {
            fresh = null;
          }
          setPendings((prev) => {
            const still = prev.find((x) => x.tempId === d.tempId);
            if (!still) return prev;
            if (fresh && settlePendings([still], fresh, viewerRole).length === 0) {
              return prev.filter((x) => x.tempId !== d.tempId);
            }
            return prev.map((x) => (x.tempId === d.tempId ? { ...x, state: 'failed' } : x));
          });
          if (fresh) {
            const page = fresh;
            setMessages((prev) => withFreshPage(prev, page));
          }
        })();
      }, CONFIRM_WINDOW_MS);
    };
    window.addEventListener(CHAT_PENDING_EVENT, onPending);
    window.addEventListener(CHAT_SETTLED_EVENT, onSettled);
    return () => {
      window.removeEventListener(CHAT_PENDING_EVENT, onPending);
      window.removeEventListener(CHAT_SETTLED_EVENT, onSettled);
    };
  }, [threadId, supabase, viewerRole, readThread]);

  // A pending bubble leaves the moment its real row is in the thread.
  useEffect(() => {
    setPendings((prev) => (prev.length ? settlePendings(prev, messages, viewerRole) : prev));
  }, [messages, viewerRole]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  // See the `flush` prop. One string, three scrollers, so the card chrome can
  // never be dropped from one view and kept on another.
  // `relative`: each scroller is the containing block of its own `sr-only` (absolute) labels, so a label scrolled out of
  // sight stays inside the scroller instead of stretching the box around it into a second scroller (measured 9 Nov in
  // the picked chat: the hearts' sr-only labels made the in-flow chat box scroll the pinned strip away).
  const scrollerChrome = `relative ${flush ? 'px-0.5 py-3' : 'rounded-xl border border-[color:var(--m-line)] bg-cream p-4'}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 📐 ONE PINNED STACK (owner, 9 Nov): capped at 4/9 of the screen with the head; the messages + composer keep ≥ 5/9.
          📌 PINNED STAYS PINNED: the strip and the switch are `fixed` — they never scroll; over the cap only Lane B's pins
          and the expiry line below them scroll, inside the stack. */}
      <ChatPinnedStack
        fixed={
          <>
            {/* 💬 The page's summary strip — FIRST in the one pinned stack, above the who's-here strip and the pins. */}
            {oneChat ? <ChatHomeTop /> : null}
            {hosts !== undefined ? <ChatHostStrip tail={searchDoor} away={search !== null} hosts={hosts} presentIds={presentIds} youId={currentUserId} threadId={threadId} addable={memberAdd} leave={memberLeave} {...(stripWord ? { word: stripWord } : {})} viewerSide={viewerRole === 'vendor' ? 'vendor' : 'couple'} shopLabel={shopLabel} calls={inPicked ? null : headCalls} note={headNote} /> : null}
            {/* 🔎 The search box takes the who's-here row's place while it is open (the strip stays mounted, out of sight). */}
            {searchBar}
            {/*
              📌 SUPPLIER BUILD 3 — the shipped "Chat · Decisions · Files" strip resolves as the approved prototype draws it:
              open decisions fold into the PINS (they stay pinned, outside the scroller, however deep the chat is),
              closed ones live on Details › Decisions, and Files is the paperclip (one list for this booking).
              Inside a picked shell the head's 📎 carries it instead (v8.3: no second tab row under the page menu).
            */}
            {inPicked ? null : (
            <div className="flex items-center justify-end px-1" data-chat-head-tools="">
              {/* 🔎 With no who's-here row to carry it, the magnifier stands beside the paperclip. */}
              {hosts === undefined && !search ? searchDoor : null}
              <button
                type="button"
                onClick={() => setView(view === 'files' ? 'all' : 'files')}
                aria-pressed={view === 'files'}
                aria-label={`Files in this chat · ${files.length}`}
                data-chat-files-clip=""
                className="sn-press relative grid h-11 w-11 place-items-center rounded-full text-sn-accent hover:bg-ink/[0.05]"
              >
                {(() => {
                  const Clip = TOPIC_ICON.files;
                  return <Clip aria-hidden className="h-5 w-5" strokeWidth={1.9} />;
                })()}
                {files.length > 0 ? (
                  <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-sn-accent px-1 text-center text-[12px] font-bold leading-4 text-cream">
                    {files.length}
                  </span>
                ) : null}
              </button>
            </div>
            )}
          </>
        }
      >
      {planRow}
      {inPicked && filesOpen ? (
        <section ref={filesPanelRef} className="pb-2" aria-label="Files in this chat" data-picked-files-panel="">
          <div className="flex items-center justify-between gap-2 pt-2">
            <h2 className="text-[15px] font-semibold text-ink">
              Files · {files.length} · newest first
            </h2>
            <ActionButton tone="neutral" iconOnly icon={X} label="Close files" onClick={() => setFilesOpen(false)} data-testid="picked-files-close" />
          </div>
          <FilesPanel files={files} />
        </section>
      ) : null}
      {pins}
      <ChatPins
        threadId={threadId}
        facts={pinFacts}
        bodies={allPinBodies}
        onBlocker={() => setBlockerOpen(true)}
        blockerKey={blocker?.pinKey ?? null}
        running={pinnedRunning}
        talking={plusState.talking}
        onCloseTalking={() => patchPlus(threadId, { talking: null })}
        eventDate={eventDate}
      />
      {blocker && blockerOpen ? (
        <ChatBlocker
          {...blocker}
          threadId={threadId}
          onReturn={() => {
            setBlockerOpen(false);
            patchPlus(threadId, { talking: { key: blocker.pinKey, title: blocker.title } });
          }}
        />
      ) : null}
      {(() => {
        // 🗂 The chat-files rule's one line (C2) — in-app only, never an email.
        if (!fileExpiry?.eventDate) return null;
        const opts = { endDate: fileExpiry.endDate ?? null, precision: fileExpiry.precision ?? null };
        if (!showsExpiryWarning(new Date(), fileExpiry.eventDate, opts)) return null;
        const day = expiryDateFor(fileExpiry.eventDate, opts);
        return day ? (
          <p className="mb-1 px-1 text-[13px] text-[color:var(--m-slate-2)]" role="note" data-chat-files-expiry="">
            {expiryWarningLine(day)}
          </p>
        ) : null;
      })()}
      </ChatPinnedStack>

      {/* 📎 — into the picked shell's head row (v8.3). Private messages are words only: the 📎 greys while private.
          📞 🎥 are NOT here any more: the approved Unichat drawing v3 moves Call · Viber under the head's ⋯ (controller ruling
          21 Nov 2026), so inside a picked shell the booked calls are ⋯ rows (`clientMoreRows` · `hostMoreRows`). Outside a
          picked shell the strip still draws them (`calls={inPicked ? null : headCalls}`). */}
      {headSlot
        ? createPortal(
            <>
              {/* 💬 With the chips, Files is a chip in the text box — the head keeps the calls only. */}
              {oneChat ? null : (
              <ActionButton
                tone="neutral"
                iconOnly
                icon={Paperclip}
                label="Files in this chat"
                aria-expanded={filesOpen}
                disabled={privateNow !== null}
                onClick={() => {
                  if (!filesOpen) intendFilesOpen();
                  setFilesOpen((was) => !was);
                }}
                data-testid="picked-files-open"
              />
              )}
            </>,
            headSlot,
          )
        : null}
      {!inPicked && view === 'files' ? (
        <div className={`min-h-[14rem] flex-1 basis-0 overflow-y-auto ${scrollerChrome}`}>
          <FilesPanel files={files} />
        </div>
      ) : (
    <div className="relative flex min-h-0 flex-1 flex-col">
    <ol
      ref={listRef}
      onScroll={handleScroll}
      /*
        🔴 `min-h-[14rem]` — measured on production 2026-09-18, the first time a
        quote was ever sent on this platform.

        The thread column is a FIXED height (`h-[calc(100dvh-12rem)]` on the
        page) and this list is the only `flex-1` child, so it absorbs whatever
        its siblings leave. Siblings: a safety notice, the INQUIRING ABOUT chip,
        the tab row, a call row, the composer — and, once a supplier sends one,
        the CURRENT QUOTE card, which is unbounded and tall.

        With a quote present the list measured **clientHeight 32px against
        scrollHeight 498px**: the whole conversation, squeezed into a sliver the
        owner described as "the chatbox shrunk".

        🔑 IT WAS UNREACHABLE UNTIL TODAY. The card only renders when a quote
        exists, and no quote had ever been sent — so the layout was correct for
        every state anyone had been able to reach.

        A floor, not a fixed height: the list still grows into spare room and
        still scrolls internally. When the column genuinely cannot fit
        everything, the page scrolls instead of crushing the conversation to
        nothing.

        🔴 `basis-0` (2026-09-19) — the floor alone did not reach the frame:
        every wrapper above this list is `min-h-0`, so with "Send a quote" open
        the wrapper measured 0px tall and this list spilled over the quote
        builder. The frame (`chat/chat-box.tsx`) now keeps its automatic
        minimum, and `basis-0` makes that minimum count THIS FLOOR rather than
        the whole thread. Same on the Decisions and Files scrollers above.
      */
      className={`min-h-[14rem] flex-1 basis-0 space-y-0.5 overflow-y-auto ${scrollerChrome}`}
      aria-live="polite"
      aria-relevant="additions"
    >
      {cardsDegraded ? (
        // Rule 6 · a read that failed says so in amber, one line — not a tinted box in raw palette shades.
        <li role="alert" className="px-1 py-2 text-[13px]" style={{ color: 'rgb(var(--color-warn))' }}>
          Some quote or appointment cards in this conversation couldn&rsquo;t be loaded, so
          they&rsquo;re missing below. <strong>Nothing has been withdrawn or cancelled</strong>
          — reload to see them.
        </li>
      ) : null}
      {kindView ? (
        // 💬 One chip picked: only that kind's cards and lines; the chatter is hidden, and the line says so.
        <li className="pb-1 pt-1 text-center text-[13px] text-[color:var(--m-slate-2)]" role="status" data-chat-filter-line={kindView}>
          {kindCounts[kindView] > 0 ? filterLine(kindView, kindCounts[kindView]) : `Nothing under ${KIND_LABEL[kindView]} yet`}
        </li>
      ) : null}
      {talkView ? (
        // 💬 Chat or Private picked: only what people typed; the cards are hidden, and the line says so.
        <li className="pb-1 pt-1 text-center text-[13px] text-[color:var(--m-slate-2)]" role="status" data-chat-filter-line={talkView}>
          {talkView === 'private' ? privateFilterLine(talkCounts.private, privateFilterWho) : talkLine(talkView, talkCounts[talkView])}
        </li>
      ) : null}
      {earlier !== 'none' ? (
        <li className="text-center" data-chat-earlier={earlier}>
          {earlier === 'failed' ? (
            <p role="alert" className="text-sn-md text-[color:var(--m-slate-2)]">
              Earlier messages didn&rsquo;t load.
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void showEarlier()}
            disabled={earlier === 'reading'}
            className="sn-press min-h-11 px-4 text-sn-md font-semibold text-ink underline underline-offset-4 disabled:no-underline disabled:opacity-60"
          >
            {earlier === 'reading' ? 'Loading…' : earlier === 'failed' ? 'Try again' : 'Show earlier messages'}
          </button>
        </li>
      ) : null}
      {messages.length === 0 ? (
        // Rule 6 · empty is one plain line, no dashed box.
        <li className="px-1 py-6 text-center text-[14px] text-[color:var(--m-slate-2)]">
          No messages yet — say hi to break the ice.
        </li>
      ) : (
        messages.map((m, i) => {
          // 💬 The chips (`oneChat`): a row of another kind is not drawn; a step line follows the Money chip.
          if (talkView && !(isTalkRow(m) && (talkView === 'chat' || privateOtherIds(m, currentUserId).length > 0))) return null;
          const preLines = (stepLines.before.get(m.message_id) ?? []).filter(() => !talkView && (!kindView || kindView === 'money'));
          const preNodes = preLines.map((l) => (
            <li key={l.key} className={STEP_LINE} data-step-line="accepted">
              {l.text}
            </li>
          ));
          if (kindView && chatKindOf(m, Boolean(filings?.byMessage.get(m.message_id))) !== kindView) {
            return preNodes.length > 0 ? <Fragment key={m.message_id}>{preNodes}</Fragment> : null;
          }
          // 🎂 A couple's cake design (both sides see it — v6): the lead-in stays a bubble, the block is drawn as its card
          // below. The shop's "Design your cake for us" invite is drawn as its card INSTEAD of a bubble.
          const cakeAt = m.sender_role === 'couple' ? cakeDesignAt(m.body) : -1;
          const cakeInvite = m.sender_role === 'vendor' && isCakeInvite(m.body);
          // 👗 A bride's gown design (Attire Maker, plan B8): the whole message is the design, so it is drawn as its card
          // INSTEAD of a bubble (the message's own words are the card's head, estimate and ref).
          const gownDesign = m.sender_role === 'couple' && isGownDesign(m.body);
          // 👗 The way in (drawing gown_maker_way_in_2026-12-03): the shop's "Design your gown with us" invite (A1) and a look
          // it shared by QR, "From the shop" (C6), are each drawn as their card INSTEAD of a bubble.
          const gownInvite = m.sender_role === 'vendor' && isGownInvite(m.body);
          const gownLook = m.sender_role === 'vendor' && isGownLook(m.body);
          // 👟 The shop's "Design your shoes with us" invite is drawn as its card INSTEAD of a bubble.
          const shoeInvite = m.sender_role === 'vendor' && isShoeInvite(m.body);
          // 👟 A client's shoe design: the whole message is the design, so it is drawn as its card INSTEAD of a bubble.
          const shoeDesign = m.sender_role === 'couple' && isShoeDesign(m.body);
          // 💍 The Ring Maker (RING_MAKER_PLAN R2): the couple's design and the jeweller's invite, each its card INSTEAD of a bubble.
          const ringDesign = m.sender_role === 'couple' && isRingDesign(m.body);
          const ringInvite = m.sender_role === 'vendor' && isRingInvite(m.body);
          // 👜 A bride's bag design and the shop's "Design your bag with us" invite (Bag Maker, plan §3): each drawn as its
          // card INSTEAD of a bubble, the Gown Maker's way.
          const bagDesign = m.sender_role === 'couple' && isBagDesign(m.body);
          const bagInvite = m.sender_role === 'vendor' && isBagInvite(m.body);
          // 💐 A bride's bouquet design and the florist's "Design your bouquet with us" invite (Bouquet Maker B2): each its
          // card INSTEAD of a bubble, the Bag Maker's way.
          const bouquetDesign = m.sender_role === 'couple' && isBouquetDesign(m.body);
          const bouquetInvite = m.sender_role === 'vendor' && isBouquetInvite(m.body);
          // 🧰 A tool the shop shared ("Share from your widgets") is drawn as its card INSTEAD of a bubble.
          const sharedTool = m.sender_role === 'vendor' ? toolShareFromLine(m.body) : null;
          const node = (() => {
          if (cakeInvite || gownDesign || gownInvite || gownLook || shoeInvite || shoeDesign || ringDesign || ringInvite || bagDesign || bagInvite || bouquetDesign || bouquetInvite || sharedTool) return null;
          // Proposal cards — a vendor-sent structured proposal lands in the
          // thread. Render the card (title · price · status + a Review/View
          // link to the existing /proposals page) instead of a plain bubble;
          // fall back to the message body until the card data loads.
          if (m.proposal_id) {
            const card = proposalCards[m.proposal_id];
            /*
              The quote now lives HERE, in the conversation, and nowhere else.
              It used to be duplicated into a pinned card above the list, which
              on a phone crushed the whole conversation to 32px of visible
              height — the owner's "the chatbox shrunk". A negotiation reads as
              quote → counter → counter-back, so the quote belongs in that
              order, not floating above it.
            */
            const isLatestProposal = m.proposal_id === latestProposalId;
            const quoteVersion = quoteVersions?.find((v) => v.proposalId === m.proposal_id) ?? null;
            const items = (card?.lineItems ?? []).filter((li) => li.label?.trim());
            /*
              S5 · WHAT THIS CARD MAY OFFER is decided ONCE, in
              `quoteCardState`, from the quote's status, whether it is the
              latest, who is looking, and the lock handshake. Owner, live,
              2026-09-18: the card read "₱10,170 · Accepted" and still offered
              "See the quote". The label used to be chosen by the viewer
              alone. Now: pending → See the quote (couple) / Update this
              quote (supplier); accepted → no accept, a Lock pointer (couple);
              superseded or any earlier quote → history, view only.
            */
            // Its booking was cancelled: "Cancelled" to both sides, and the couple may ask again (owner, 25 Dec 2026).
            const quoteFacts = { status: card?.status ?? '', isLatest: isLatestProposal, handshake: lockHandshake };
            const cancelled = quoteWasCancelled(quoteFacts);
            const askAgain = viewerRole === 'couple' && !readOnly && mayAskAgain(quoteFacts);
            const askedAgain = askAgain && messages.some((x) => ASK_AGAIN_MESSAGES.includes(x.body ?? '') && x.created_at > m.created_at);
            const quoteState = card
              ? quoteCardState({
                  status: card.status,
                  isLatest: isLatestProposal,
                  viewer: viewerRole,
                  handshake: lockHandshake?.state ?? null,
                  version: quoteVersion?.version ?? null,
                  cancelled,
                  mayAnswer: mayAnswerQuotes,
                  mayBook: mayAnswerQuotes || isCoordinatorProposeLockEnabled(),
                  mayCounter: mayProposePrice,
                })
              : null;
            // The live card's "What changed since version N-1" — from `quoteChanges`, the one diff.
            const quoteDiff = isLatestProposal && quoteVersion ? changesSincePrevious(quoteVersion) : null;
            /*
              4 Nov 2026 · A REPLACED QUOTE IS COMPACT (approved prototype "Chat · an updated quote"):
              "Quote · version N", the total, "Replaced by a newer quote", the date. Its lines and
              its View quote live in "See every version" on the live card — never twice.
            */
            const replaced = card?.status === 'superseded';
            // 💬 Lane C · the hosts' side never edits a price — they ask, from the part (6076; a lazy chunk, live quote only).
            const askOnLines = !replaced && viewerRole === 'couple' && isLatestProposal && !!card && ['sent', 'viewed', 'accepted'].includes(card.status) && !cancelled;
            return (
              <li
                key={m.message_id}
                ref={isLatestProposal ? latestProposalRef : undefined}
                className="flex justify-center"
              >
                <div
                  className={`w-full max-w-[92%] rounded-xl border p-3 ${
                    quoteState?.history
                      ? 'border-[color:var(--m-line)] bg-[color:var(--m-paper-2)]'
                      : 'border-terracotta/40 bg-terracotta/[0.06]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="whitespace-nowrap text-[12px] font-medium text-terracotta">
                      📄 Quote{quoteVersion ? ` · version ${quoteVersion.version}` : ''}
                    </p>
                    {quoteState?.badge ? (
                      // Rule 5 · the shared status chip (Updated = information, anything else = waiting).
                      <span
                        className={BADGE_CLASS}
                        style={badgeStyle(quoteState.badge === 'Updated' ? 'quiet' : 'wait')}
                        data-quote-badge=""
                      >
                        {quoteState.badge}
                      </span>
                    ) : null}
                  </div>
                  {card && quoteState ? (
                    <>
                      <p className="mt-1 text-sm font-semibold text-ink">{card.title}</p>
                      <p className="text-sm text-[color:var(--m-slate-2)]">
                        {card.totalCentavos == null
                          ? HOSTS_ONLY
                          : card.totalCentavos > 0
                          ? formatCentavos(card.totalCentavos)
                          : 'Price on request'}
                        {/* Owner, live 2026-09-20: "₱16,750 · Accepted ·
                            Accepted · booked". When the note below already
                            opens with the status, the price line does not
                            repeat it. */}
                        {replaced || cancelled ? null : (
                          <>
                            {quoteState.note?.startsWith(statusLabelOf(card.status))
                              ? null
                              : ` · ${statusLabelOf(card.status)}`}
                          </>
                        )}
                      </p>
                      {quoteState.note ? (
                        <p className="mt-0.5 text-[13px] text-[color:var(--m-slate-2)]">{quoteState.note}</p>
                      ) : null}
                      {!quoteState.history && quoteVersion?.plan ? (
                        <p className="mt-0.5 text-[13px] text-[color:var(--m-slate-2)]">{quoteVersion.plan}</p>
                      ) : null}
                      {/* 💳 Said ONCE (owner screenshot 17 Nov): inside the picked client its Details page carries the
                          nudge, so the quote card does not repeat it; the full-screen chat has no Details beside it. */}
                      {viewerRole === 'vendor' &&
                      !inPicked &&
                      isLatestProposal &&
                      card.status === 'accepted' ? (
                        <PayoutMethodNudge readiness={payoutReadiness} context="lock" ask={whoPays} />
                      ) : null}
                      {/* The card's lines — one component with the supplier's "As they see it" preview. On the
                          hosts' live quote the lines ARE the ask's door (ruling 6076 — an ask starts from the part it
                          changes): tap a line, or the payment plan, and "Ask for a change" opens attached to it. A
                          lazy chunk, so the lines are handed to it instead of drawn here twice. */}
                      {replaced || cancelled ? null : askOnLines ? (
                        <AskChangeDoor
                          threadId={threadId}
                          supplierName={counterpartyLabel}
                          proposalId={m.proposal_id}
                          lines={items}
                          locks={card.locks ?? {}}
                          returnPath={returnPathFor(m)}
                        />
                      ) : (
                        <QuoteCardLines items={items} />
                      )}
                      {!cancelled && quoteDiff && quoteVersion?.previous ? (
                        <QuoteWhatChanged changes={quoteDiff} sinceVersion={quoteVersion.previous.version} />
                      ) : null}
                      {askedAgain ? (
                        <p role="status" className="mt-1.5 text-sn-md text-[color:var(--m-slate-2)]">{ASKED_AGAIN_LINE}</p>
                      ) : null}
                      {replaced && !cancelled ? null : (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {/* 🔁 The one ask (`contactVendorProfile`), from a cancelled booking's quote (owner, 25 Dec 2026). */}
                        {askAgain && !askedAgain ? (
                          <ContactShortlistVendorButton
                            eventId={m.event_id}
                            vendorProfileId={m.vendor_profile_id}
                            askAgain={{ serviceIds: Array.isArray(card.serviceCardIds) ? card.serviceCardIds.map(String) : null }}
                            label={ASK_THIS_SHOP_AGAIN}
                            pendingLabel="Asking…"
                            className={actionButtonClass('brand', { filled: true, extra: 'min-h-11' })}
                            wrapperClassName=""
                          />
                        ) : null}
                        {/* 🔒 Without Budget & payments the quote's own page does not open, so its door is not drawn. */}
                        {moneyHidden ? null : <Link
                          href={`/proposals/${card.publicId}`}
                          className={
                            quoteState.primary.kind === 'review_accept' && !quoteState.offerAcceptUpdate
                              ? actionButtonClass('brand', { filled: true, extra: 'min-h-11' })
                              : actionButtonClass('neutral', {
                                  extra: `min-h-11${quoteState.offerAcceptUpdate ? ' flex-1 justify-center whitespace-nowrap !px-2' : ''}`,
                                })
                          }
                        >
                          {quoteState.primary.label}
                        </Link>}
                        {/*
                          4 Nov 2026 · "Accept the update" — the couple, the LIVE pending update only
                          (`quoteState.offerAcceptUpdate`). The SAME `respondToProposal` the full
                          quote's Accept posts (and `respond_vendor_proposal` still refuses anything
                          not sent/viewed); `return_to` keeps the couple in this conversation.
                        */}
                        {quoteState.offerAcceptUpdate ? (
                          <StayForm door="svProposals.respondToProposal" action={respondToProposal} className="flex flex-1">
                            <input type="hidden" name="proposal_id" value={m.proposal_id} />
                            <input type="hidden" name="public_id" value={card.publicId} />
                            <input type="hidden" name="response" value="accepted" />
                            <input type="hidden" name="return_to" value={returnPathFor(m)} />
                            <SubmitButton
                              pendingLabel="Accepting…"
                              className={actionButtonClass('brand', { filled: true, extra: 'w-full justify-center whitespace-nowrap !px-2' })}
                            >
                              Accept the update
                            </SubmitButton>
                          </StayForm>
                        ) : null}
                        {/*
                          S5 · the couple's ONE next step on an accepted quote,
                          performed HERE (owner 2026-09-19). The same component
                          and server action as the bench, so the confirm step,
                          the lock-impact text and every error arrive intact.
                          On success the button reports what happened and
                          refreshes the page, and the rule above re-reads the
                          handshake: the card's note turns to "you have asked
                          them to lock" and this button stops being offered. On
                          failure the button's own role="alert" line renders.
                        */}
                        {quoteState.offerLock && lockTarget && !bookingsOpen ? (
                          <p role="status" data-bookings-open-soon="" className="text-sm text-ink/70">
                            <span className="inline-flex min-h-11 items-center rounded-lg bg-ink/[0.06] px-4 font-medium text-ink/60">
                              {BOOKINGS_OPEN_SOON}
                            </span>
                            <span className="mt-1.5 block">{BOOKINGS_CLOSED_COUPLE_MESSAGE}</span>
                          </p>
                        ) : quoteState.offerLock && lockTarget ? (
                          lockTarget.groupId ? (
                            <AccordionLockButton
                              eventId={lockTarget.eventId}
                              groupId={lockTarget.groupId}
                              groupLabel={lockTarget.groupLabel}
                              vendorId={lockTarget.vendorId}
                              vendorName={counterpartyLabel}
                              isVerified={lockTarget.notYetVerified ? false : undefined}
                              papersRenewing={lockTarget.papersRenewing === true}
                              label={
                                isLockHandshakeEnabled()
                                  ? `Ask ${counterpartyLabel} to confirm your booking`
                                  : `Book ${counterpartyLabel}`
                              }
                              pendingLabel={isLockHandshakeEnabled() ? 'Asking…' : 'Booking…'}
                              // A long shop name wraps inside the card, never past its edge.
                              className={actionButtonClass('brand', { filled: true, extra: '!h-auto min-h-11 max-w-full !whitespace-normal py-2 text-left !leading-snug' })}
                              wrapperClassName="flex w-full flex-col items-start"
                            />
                          ) : (
                            <Link
                              href={lockTarget.benchHref}
                              className={actionButtonClass('brand', { filled: true, extra: 'min-h-11' })}
                            >
                              Book on your Suppliers page
                            </Link>
                          )
                        ) : null}
                        {/*
                          THE OTHER END OF THE SAME CONNECTION (owner, live as
                          the supplier, 2026-09-19: "there is no agree and
                          confirm booking"). The couple's ask above has exactly
                          one answer: the supplier's Agree / Turn it down, the
                          SAME two actions the Overview posts, handed in by the
                          supplier's page. The couple's page never passes them.
                        */}
                        {quoteState.offerLockAnswer &&
                        supplierReplyActions?.agreeLock &&
                        supplierReplyActions?.declineLock &&
                        lockHandshake?.eventVendorId ? (
                          <LockAnswerForms
                            eventVendorId={lockHandshake.eventVendorId}
                            returnTo={supplierThreadPageHref(threadId)}
                            agreeLock={supplierReplyActions.agreeLock}
                            declineLock={supplierReplyActions.declineLock}
                            feeForecast={feeForecast}
                            bookedPhp={askBookedPhp}
                          />
                        ) : null}
                        {/*
                          S5 · the supplier revises by sending a NEW quote that
                          supersedes this one (owner, option a). Only on the
                          live quote, never once the couple has asked to lock.
                        */}
                        {quoteState.offerRevise && reviseHref ? (
                          <Link
                            href={reviseHref}
                            className={actionButtonClass('brand', { extra: 'min-h-11' })}
                          >
                            {quoteState.reviseLabel}
                          </Link>
                        ) : null}
                        {/*
                          🔴 A QUOTE IS NOT TAKE-IT-OR-LEAVE-IT. Owner,
                          2026-09-18: "so it should not be just review and
                          accept." The amendment builder — proposal_amendments,
                          its db tests, the whole negotiation loop — has shipped
                          for some time behind the composer's "Deal or meeting"
                          button, below the fold and named after neither
                          countering nor quoting. A couple reading ₱10,170 with
                          one button assumes those are the terms.
                        */}
                        {/*
                          A HREF, not a callback: this page is a server
                          component and cannot hand a function across the
                          boundary. The link opens the composer's existing
                          amendment builder via `?compose=deal`, so the counter
                          is also shareable and survives a reload.
                        */}
                        {counterHref ? (
                          // S5 · only on the LIVE, still-pending quote; an
                          // accepted or superseded quote is not countered.
                          quoteState.offerCounter ? (
                            <Link
                              href={counterHref}
                              // On the page that holds the panel, a second press opens it again: the address is already there.
                              onClick={counterHref.startsWith('?') ? () => void revealThreadTool(affordancePanelId('deal')) : undefined}
                              className={actionButtonClass('brand', { extra: 'min-h-11' })}
                            >
                              Counter-offer
                            </Link>
                          ) : null
                        ) : null}
                      </div>
                      )}
                      {isLatestProposal && quoteVersions && m.proposal_id ? (
                        <QuoteVersionsRow
                          versions={versionsNewestFirst(quoteVersions, m.proposal_id)}
                          counterpartyLabel={counterpartyLabel}
                        />
                      ) : null}
                      {/*
                        THE NEXT MONEY STEP — only on the live, accepted quote
                        of a BOOKED supplier. One line from `moneyStepLine`,
                        then the existing control for whoever acts next: the
                        couple's "Amount to pay" card (mounted), or the
                        supplier's Confirm (the payment card's own action).
                      */}
                      {isLatestProposal &&
                      card.status === 'accepted' &&
                      bookedStep &&
                      bookedStep.kind !== 'not_booked' ? (
                        // 💳 The money pins jump here ("Due now · Answer ›", CHAT-27).
                        <div id={MONEY_STEP_ANCHOR} className="mt-3 scroll-mt-3 space-y-2 border-t border-terracotta/20 pt-2">
                          <p className="text-sm font-medium text-ink">
                            {moneyStepLine(bookedStep, viewerRole, counterpartyLabel, { records: isHost })}
                          </p>
                          {viewerRole === 'couple' && couplePay ? (
                            <DepositReservation {...couplePay} step={bookedStep} compact />
                          ) : null}
                          {/* ⚖ LOOK BEFORE YOU CONFIRM. The receipt goes ABOVE
                              the button, because this is the moment the supplier
                              decides whether a couple's money arrived and the
                              only thing they had to go on was a sentence. */}
                          {viewerRole === 'vendor' &&
                          bookedStep.kind === 'first_payment_sent' &&
                          paymentProofUrl ? (
                            <ProofImage
                              url={paymentProofUrl}
                              alt="The payment proof the hosts sent"
                            />
                          ) : null}
                          {viewerRole === 'vendor' &&
                          bookedStep.kind === 'first_payment_sent' &&
                          supplierFirstPaymentRowId &&
                          supplierReplyActions?.confirmPayment ? (
                            <NotThroughForm action={supplierReplyActions.confirmPayment}>
                              <CheckFirst className="mb-2 text-sm text-ink/70" />
                              <input type="hidden" name="payment_id" value={supplierFirstPaymentRowId} />
                              <input type="hidden" name="thread_id" value={threadId} />
                              <button
                                type="submit"
                                className={actionButtonClass('brand', { filled: true })}
                              >
                                Confirm it reached the shop
                              </button>
                            </NotThroughForm>
                          ) : null}
                          {/* WHAT THE COUPLE HAS ALREADY PAID — the supplier's
                              end. The couple's end rides inside the mounted
                              DepositReservation above, from the same helper. */}
                          {viewerRole === 'vendor' ? (
                            <PaymentHistoryList history={bookedHistory} className="pt-1" />
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p data-selectable="" className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">
                      {m.body}
                    </p>
                  )}
                  <p className="mt-1.5 text-[12px] tabular-nums text-[color:var(--m-slate-2)]">
                    {formatChatTimestamp(m.created_at)}
                  </p>
                </div>
              </li>
            );
          }
          // Appointment cards (negotiation Phase 1): a message with
          // appointment_id renders the schedule request card with the
          // counterparty's accept / propose-new-time / decline actions. Falls
          // back to the message body until the appointment data loads. Only when
          // the flag is on — off, it degrades to a plain bubble (body is a
          // readable "📅 Meeting request: …").
          if (negotiationOn && m.appointment_id) {
            const appt = appointmentCards[m.appointment_id];
            return (
              <li key={m.message_id} className="flex flex-col items-center gap-1">
                {cardSender(m)}
                {appt ? (
                  <ChatAppointmentCard
                    data={appt}
                    viewerRole={viewerRole}
                    eventId={m.event_id}
                    vendorProfileId={m.vendor_profile_id}
                    returnPath={returnPathFor(m)}
                    eventDate={eventDate}
                    canAnswer={canAnswer}
                  />
                ) : (
                  <div className="w-full max-w-[92%] rounded-xl border border-terracotta/40 bg-terracotta/[0.06] p-3">
                    <p data-selectable="" className="whitespace-pre-wrap break-words text-sm text-ink">{m.body}</p>
                  </div>
                )}
              </li>
            );
          }
          // Amendment cards (negotiation Phase 3): a message with amendment_id
          // renders the bundled proposal amendment (current-vs-requested, accept
          // / counter / decline + checklist). Falls back to the body until data
          // loads; degrades to a plain bubble when the flag is off.
          if (negotiationOn && m.amendment_id) {
            const am = amendmentCards[m.amendment_id];
            return (
              <li key={m.message_id} className="flex flex-col items-center gap-1">
                {cardSender(m)}
                {am ? (
                  <ChatAmendmentCard
                    data={am.data}
                    items={am.items}
                    viewerRole={viewerRole}
                    threadId={threadId}
                    returnPath={returnPathFor(m)}
                    counterpartyLabel={counterpartyLabel}
                    lockHandshake={lockHandshake}
                    moneyHidden={moneyHidden}
                    canAnswer={canAnswer}
                  />
                ) : (
                  <div className="w-full max-w-[92%] rounded-xl border border-mulberry/30 bg-mulberry/[0.06] p-3">
                    <p data-selectable="" className="whitespace-pre-wrap break-words text-sm text-ink">{m.body}</p>
                  </div>
                )}
              </li>
            );
          }
          // A service the supplier OFFERED renders as the card they built —
          // cover photograph, showcase clip, price, what is included (migration
          // 20271214894972). Owner 2026-09-09: "the service card of each
          // service still needs that photo/image/video." It replaced a single
          // word in the "Inquiring about" chip row, which was the bare category
          // on every service that ships today.
          //
          // Deliberately NOT behind NEXT_PUBLIC_CHAT_NEGOTIATION_V1: the offer
          // control this serves has shipped since 2026-06-12, so gating the card
          // would leave the old chip-row behaviour live in production. The card
          // component fetches its own data and draws the message body until it
          // arrives, so a slow or refused resolve still reads as an offer.
          // 🏷 A DROPPED OFFER is the card the hosts apply with one tap (PR-4's `DroppedOfferCard`, reachable since
          // 19 Nov 2026) — on BOTH sides: the supplier sees where it stands, the hosts see Not now · Apply to my quote.
          if (m.vendor_offer_id != null || m.offer_good_until) {
            return (
              <li key={m.message_id} data-offer-drop-card="">
                <DroppedOfferCard
                  messageId={m.message_id}
                  eventDay={eventDate}
                  viewer={viewerRole === 'vendor' ? 'supplier' : 'couple'}
                  kicker={`${authorOf(m)} · ${formatChatTimestamp(m.created_at)}`}
                />
              </li>
            );
          }
          if (m.offered_service_id) {
            /* A quote REPLACES an offer (owner 2026-09-22) — and the offer is
               kept as history rather than removed. One rule, in
               lib/offered-service-card-state.ts, executed by its own test; the
               card only draws what it is handed. `latestQuoteAtFrom` is the one
               way to say which quote is newest, so the caller cannot invent a
               second. */
            /* Only a quote BUILT FROM THIS CARD replaces it. Without the
               card id this asks "the newest quote anywhere in the thread", and
               a supplier who offers photography and video, then quotes for
               photography, retires the video offer too — a view the ruling
               says must not be destroyed. `service_card_ids` is undefined
               while the proposal fetch is in flight or refused, which the rule
               reads as "never said" and falls back on, so a slow or degraded
               read can only keep TODAY's behaviour, never resurrect an offer. */
            const offerState = offeredServiceCardState({
              offeredAt: m.created_at,
              latestQuoteAt: latestQuoteAtFrom(quoteCoverage, m.offered_service_id),
            });
            return (
              <li key={m.message_id} className="flex justify-center">
                <ChatOfferedServiceCard
                  messageId={m.message_id}
                  fallbackBody={m.body}
                  superseded={offerState.kind === 'superseded'}
                  supersededNote={offerState.note}
                />
              </li>
            );
          }
          // System messages (e.g. the Build re-quote nudge) are automated
          // Setnayan notes — centered, owned by neither side, labelled
          // "Setnayan". Never "from the couple"/"from the vendor".
          if (m.sender_role === 'system') {
            // 🪜 Lane C · a booking ask, an ask for a change, a guest-count change: drawn as its card (lazy chunk).
            if (streamLineKind(m.body)) {
              return (
                <li key={m.message_id} data-stream-line-card="">
                  <StreamLineCard
                    body={m.body ?? ''}
                    createdAt={m.created_at}
                    at={formatChatTimestamp(m.created_at)}
                    threadId={threadId}
                    viewer={viewerRole}
                    supplierName={viewerRole === 'couple' ? counterpartyLabel : 'you'}
                    eventDate={eventDate}
                    returnPath={returnPathFor(m)}
                    messageId={m.message_id}
                    meId={currentUserId}
                    nameOf={personName}
                    answeredAs={bookAskAnswers.get(m.message_id) ?? null}
                    noDayYet={noDayYet}
                  />
                </li>
              );
            }
            // 💬 A STEP LEAVES A QUIET LINE (19 Nov 2026, drawing screen 12): centred, no frame — nothing here is a
            // press except a payment's Receipt. The payment trigger's long line is said short; the rest keep their words.
            if (oneChat) {
              const pay = paymentLineOf(m.body);
              const member = pay ? null : memberLineOf(m.body);
              const words = pay
                ? pay.verb === 'logged'
                  ? `Payment logged${pay.amount ? ` · ${pay.amount}` : ''}`
                  : pay.verb === 'confirmed'
                    ? viewerRole === 'vendor'
                      ? 'The shop confirmed it arrived'
                      : `Payment confirmed${pay.amount ? ` · ${pay.amount}` : ''}`
                    : (m.body ?? '').split(' · ').slice(0, 2).join(' · ')
                : member
                  ? `${member.name} ${member.verb === 'joined' ? 'joined' : 'left'}`
                  : null;
              return (
                <li key={m.message_id} className={STEP_LINE} data-step-line={pay ? 'payment' : member ? 'member' : 'line'}>
                  {words ?? renderPerkUnlock(m.body ?? '')}
                  {pay?.hasProof && pickedNav ? (
                    <>
                      {' · '}
                      <button type="button" onClick={() => pickedNav.select('payments')} className="sn-press -my-3 inline-flex min-h-11 items-center font-semibold text-sn-accent" data-step-line-receipt="">
                        Receipt ›
                      </button>
                    </>
                  ) : null}
                </li>
              );
            }
            return (
              <li key={m.message_id} className="flex justify-center">
                <div className="max-w-[90%] rounded-xl border border-mulberry/20 bg-mulberry/[0.06] px-3 py-2 text-center text-sm text-ink">
                  {/* renderPerkUnlock: an old perk line stored with markdown
                      and a raw card key reads in today's words; any other
                      system body is unchanged. */}
                  <p className="whitespace-pre-wrap break-words">{renderPerkUnlock(m.body ?? '')}</p>
                  <p className="mt-1 text-[12px] tabular-nums text-[color:var(--m-slate-2)]">
                    Setnayan · {formatChatTimestamp(m.created_at)}
                  </p>
                </div>
              </li>
            );
          }
          // 💬 MESSENGER BUBBLES (chat prototype 2026-10-28, frame B): yours right in terracotta, theirs left with a
          // small avatar beside the LAST bubble of their run; the corners join inside a run; no frame.
          const mine = ownsBubble(m, viewerRole, currentUserId);
          const run = bubbleRun(messages, i);
          // The supplier's view, inside the client (THE ONE BUILD): an incoming run carries its HOST's first name and
          // initials (`event_chat_hosts`), so a chat with four hosts says who is speaking. The couple's view is as before.
          // 🏪 The face on the message's OWN side — one login can be the shop and a host at once (owner, 11 Nov).
          const host = !mine ? hostForMessage(m, hosts) : null;
          // 👥 On the hosts' side another co-host's run carries THEIR name (chat gaps, 8 Nov) — the same way the
          // supplier's view labels each host's run. A co-host's name is never masked (they are the event's own people).
          const coHost = isCoHostMessage(m, viewerRole, currentUserId);
          const staffName =
            !mine && run.first && m.sender_user_id
              ? viewerRole === 'couple'
                ? senderNames[m.sender_user_id] ?? (coHost ? (m.sender_role === 'coordinator' ? 'The coordinator' : 'A co-host') : null)
                : host
                  ? hostFirstName(host)
                  : null
              : null;
          // 🔒 A private message (DECISION_LOG 2026-11-09 🔒): the one other person's name, as THIS viewer sees it — the
          // recipient when you sent it, the sender when it came to you. `null` = everyone's message, the usual bubble.
          // 👥 Several since 12 Nov ("Private · only you, Ana and Miguel"): every OTHER person, the viewer left out.
          const privateWithIds = privateOtherIds(m, currentUserId);
          const privateWith = privateWithIds.length === 0 ? null : privateWithIds.map((id) => personName(id));
          // 🤫 …and a private line to exactly the co-hosts in this chat is a WHISPER: its strip says so, with no lock.
          // 🏪 Unichat part E: the side is STORED with the line (`whisper_side`) — the hosts' (with their coordinator) or the
          // shop's own team — so the label never drops off; a line from before the column falls back to the 19 Nov rule.
          const whisperSide =
            privateWith !== null ? whisperSideOfLine(m, { viewerRole, coHostIds: whisperCoHostIds, viewerUserId: currentUserId }) : null;
          const whisper = whisperSide !== null;
          // 👈 A file its sender removed (2026-11-13): for everyone, both sides draw who and when; for me, only this viewer
          // stops seeing it. The words, if any, stay. A file that left with no line to say who (a refused read) still says
          // a file was removed — never an empty bubble.
          const removal = removals.get(m.message_id);
          const hiddenForMe = !!removal?.mine;
          const removedLine = removal?.everyone
            ? removedForEveryoneLine(
                removal.everyone.by === currentUserId ? 'You' : personName(removal.everyone.by),
                formatChatTimestamp(removal.everyone.at),
              )
            : removal?.mine
              ? `${CHAT_FILE_REMOVED_FOR_ME} · ${formatChatTimestamp(removal.mine.at)}`
              : null;
          // ↩ UNSENT (Unichat H1): the row stays, its words and voice note gone — everyone who could read it reads this
          // quiet line in its place (the drawing's words). Before every file rule below: nothing of it is left to draw.
          if (m.unsent_at) {
            return (
              <li key={m.message_id} className="flex justify-center py-1">
                <p className="text-center text-[13px] text-[color:var(--m-slate-2)]" data-chat-unsent="">
                  {unsentLine(mine ? 'you' : coHost ? authorOf(m) : m.sender_user_id ? personName(m.sender_user_id) : counterpartyLabel)}
                </p>
              </li>
            );
          }
          const hasWords = (m.body ?? '').trim() !== '';
          const hasFile = !hiddenForMe && !!(m.attachment_r2_key || m.attachment_url);
          // 🎤 A voice note plays in the bubble; it is unsent from the ⋯ (15 min), not swiped away like a photo.
          const voice = hasFile && isVoiceNote(m);
          const ownFile = mine && privateWith === null && hasFile && !voice;
          const extrasOpen = extrasFor === m.message_id;
          const moreButton = (
            <button
              type="button"
              aria-label="More for this message"
              aria-haspopup="dialog"
              aria-expanded={extrasOpen}
              onClick={() => {
                setExtrasLine(null);
                setExtrasFor(extrasOpen ? null : m.message_id);
              }}
              className="sn-press hidden h-11 w-11 shrink-0 place-items-center self-center rounded-full text-[color:var(--m-slate-2)] hover:bg-ink/[0.05] md:grid md:opacity-0 md:focus-visible:opacity-100 md:group-hover/msg:opacity-100 md:aria-expanded:opacity-100"
              data-chat-more=""
            >
              <MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={2} />
            </button>
          );
          // The ring's undo (marked, no for-everyone line): nothing is drawn — the approved "no line". With words, the
          // words stay as an ordinary bubble.
          if (!hasWords && m.file_removed_at && !removedLine) return null;
          if (!hasWords && (removedLine || (!m.attachment_r2_key && !m.attachment_url && !m.attachment_name))) {
            return (
              <li key={m.message_id} className="flex justify-center py-1">
                <p className="text-center text-[13px] text-[color:var(--m-slate-2)]" data-chat-file-removed="">
                  {removedLine ?? CHAT_FILE_REMOVED_UNKNOWN}
                </p>
              </li>
            );
          }
          const heartSet = hearts.get(m.message_id);
          const heartCount = heartSet?.size ?? 0;
          const corner = mine
            ? `${run.first ? '' : 'rounded-tr-md'} ${run.last ? '' : 'rounded-br-md'}`
            : `${run.first ? '' : 'rounded-tl-md'} ${run.last ? '' : 'rounded-bl-md'}`;
          return (
            <li
              key={m.message_id}
              className={`group/msg flex flex-col ${mine ? 'items-end' : 'items-start'} ${run.first ? 'pt-1.5' : ''}`}
              data-chat-bubble={mine ? 'mine' : 'theirs'}
            >
              {staffName ? (
                <span className="mb-0.5 ml-[38px] text-[12px] text-[color:var(--m-slate-2)]" data-chat-staff-name="">
                  {staffName}
                </span>
              ) : null}
              {/* 👈 2026-11-13 · YOUR file: the ↺ undo ring LEFT of the bubble for 10 s after sending, and a swipe left opens
                  Delete for everyone (first 5 min) · Delete for me. Words never swipe, and a private line is words only.
                  The database re-decides it is yours, the windows and the booking rule (`remove_my_chat_file`). */}
              <MaybeChatFileSwipe
                on={ownFile}
                messageId={m.message_id}
                name={m.attachment_name ?? null}
                createdAt={m.created_at}
                io={removeIO}
                openSheetAtStart={labFileRemove?.openSheetFor === m.message_id}
                onRemoved={(done) => fileRemoved(m.message_id, done)}
              >
              {/* 📐 `w-full` IS LOAD-BEARING (17 Nov): the <li> is a column flex with items-end/-start, so without it this
                  row shrinks to its content and the bubble's `max-w-[75%]` resolves against THAT — "Hello" drew as
                  "He / llo". Full width, the 75 % is of the thread. Your own file keeps its swipe's sizing.
                  🔒 lib/nothing-is-squeezed-by-its-own-content.test.ts */}
              <div className={`flex max-w-full ${ownFile ? '' : 'w-full'} items-end gap-1.5 ${mine ? 'justify-end' : ''}`}>
              {!mine ? (
                run.last ? (
                  shopLogoUrl && !shopLogoBroken && m.sender_role === 'vendor' ? (
                    // 🏪 A message sent as the shop wears the shop's logo — same 28px round as the initials.
                    <span aria-hidden className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-ink/[0.1]" data-chat-shop-face="">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a presigned R2 logo; next/image needs a configured loader for arbitrary R2 hosts */}
                      <img
                        src={shopLogoUrl}
                        alt=""
                        width={28}
                        height={28}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                        onError={() => setShopLogoBroken(true)}
                      />
                    </span>
                  ) : (
                    <span
                      aria-hidden
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[color:var(--m-paper-2)] text-[12px] font-semibold text-ink"
                    >
                      {host ? hostInitials(host) : coHost ? initialsOf(senderNames[m.sender_user_id ?? ''] ?? (m.sender_role === 'coordinator' ? 'Coordinator' : 'Co host')) : shopInitials(counterpartyLabel)}
                    </span>
                  )
                ) : (
                  <span aria-hidden className="w-7 shrink-0" />
                )
              ) : null}
              {mine ? moreButton : null}
              <div
                // ♥ ONE TAP on the bubble toggles your heart (v111) — never on a link, button or player inside it.
                // 🔒 The 🔒 beside the message box is the ONE door to a private message (owner-approved prototype,
                // 11 Nov 2026). ⋯ Holding a bubble opens Edit · Unsend · Remind me only (Unichat H1, 20 Nov).
                {...extrasPress(m.message_id)}
                onClick={(e) => {
                  if (tapMeansHeart(e.target as Element)) {
                    const tap = bubbleTap(lastTap.current, m.message_id, performance.now());
                    lastTap.current = tap.next;
                    if (readOnly) return;
                    toggleHeart(m.message_id);
                    if (tap.openPicker && privateWith === null) setFilePick(m.message_id);
                  }
                }}
                data-chat-heartable=""
                // Your own file bubble's 75% lives on its swipe (`OwnFileRow`), so the ↺ ring sits right beside it.
                className={`${ownFile ? 'max-w-full' : 'max-w-[75%]'} rounded-2xl px-3 py-2 text-[15px] leading-snug [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none ${corner} ${whisper ? 'overflow-hidden ' : ''}${
                  privateWith !== null
                    ? PRIVATE_BUBBLE_FILL
                    : mine
                      ? 'bg-sn-accent text-white'
                      : 'bg-ink/[0.06] text-ink'
                }`}
                {...(privateWith !== null ? { 'data-chat-private': '' } : {})}
              >
                <PrivateMark privateWith={privateWith} whisper={whisper} label={whisperSide ? whisperStrip(whisperSide, counterpartyLabel) : undefined} />
                {m.body ? (
                  <p data-selectable="" className="whitespace-pre-wrap break-words">
                    {cakeAt > 0 ? m.body.slice(0, cakeAt).trimEnd() : m.body}
                    {m.edited_at ? (
                      <span className={`ml-1.5 whitespace-nowrap text-[12px] ${mine || privateWith !== null ? 'opacity-80' : 'text-[color:var(--m-slate-2)]'}`} data-chat-edited="">
                        edited
                      </span>
                    ) : null}
                  </p>
                ) : null}
                {/* 🔒 NEVER THE STORED VALUE. Since 2026-09-09 the row carries a
                    PRIVATE stored-asset ref, not a public URL, so the file is
                    fetched through a route that re-proves this viewer is a
                    party to the thread on every request. `attachment_url` is
                    the legacy public column — no writer has set it since, and
                    prod never had a row that used it, but a stored value there
                    is still somebody's file, so it keeps a way in. */}
                {voice ? (
                  // 🎤 The same private route as every chat file; nothing is fetched until Play.
                  <VoiceNote url={`/api/chat/attachment/${m.message_id}`} seconds={m.voice_seconds ?? null} mine={mine && privateWith === null} />
                ) : hasFile ? (
                  <AttachmentBlock
                    url={`/api/chat/attachment/${m.message_id}`}
                    name={m.attachment_name ?? null}
                    mime={m.attachment_mime ?? null}
                    sizeBytes={m.attachment_size_bytes ?? null}
                    owns={ownsBubble(m, viewerRole, currentUserId)}
                    hasBody={!!m.body}
                    // 👆👆 Double-tap the photo / file itself files the message — the bubble's own rule (attachmentTap).
                    gate={(open) => {
                      const tap = attachmentTap(lastTap.current, m.message_id, performance.now(), privateWith === null);
                      lastTap.current = tap.next;
                      if (fileOpenTimer.current) clearTimeout(fileOpenTimer.current);
                      fileOpenTimer.current = null;
                      if (tap.openPicker) {
                        setFilePick(m.message_id);
                        return true;
                      }
                      if (tap.openFileAfterMs === null || tap.openFileAfterMs === 0) return false;
                      fileOpenTimer.current = setTimeout(open, tap.openFileAfterMs);
                      return true;
                    }}
                  />
                ) : !hiddenForMe && isExpired(m) ? (
                  // The file went with the 90-days-after rule (C2): its name stays, and it says so.
                  <p className={`text-[13px] ${mine ? 'text-white/85' : 'text-[color:var(--m-slate-2)]'}`} data-chat-file-expired="">
                    {CHAT_FILE_EXPIRED_LABEL} · {m.attachment_name}
                  </p>
                ) : null}
                {/* AI-disclosure label (vendor-autoreply §2B): a bot message
                    is NEVER presented as a human. The couple sees it under
                    the vendor's name with an explicit AI tag; the vendor
                    sees the same tag instead of "You" (it wasn't them).
                    The time now sits centred between runs (Messenger), so
                    only this label stays inside the bubble. */}
                {m.is_bot ? (
                  <p className={`mt-1 text-[12px] ${mine ? 'text-white/85' : 'text-[color:var(--m-slate-2)]'}`}>
                    {viewerRole === 'vendor' && mine ? '⚡ AI auto-reply' : `⚡ AI auto-reply · ${counterpartyLabel}`}
                  </p>
                ) : null}
                <span className="sr-only">
                  {authorOf(m)} · {formatChatTimestamp(m.created_at)}
                </span>
              </div>
              {!mine ? moreButton : null}
              </div>
              </MaybeChatFileSwipe>
              {extrasOpen ? (
                <MessageExtrasMenu
                  messageId={m.message_id}
                  side={viewerRole}
                  alignEnd={mine}
                  canEdit={!readOnly && mine && privateWith === null && canOfferEdit(m, currentUserId, Date.now())}
                  canUnsend={mine && canOfferUnsend(m, currentUserId, Date.now())}
                  onClose={() => setExtrasFor(null)}
                  onEdit={() => startEdit(m)}
                  onUnsent={(unsentAt) =>
                    setMessages((prev) =>
                      prev.map((x) =>
                        x.message_id === m.message_id
                          ? { ...x, body: '', unsent_at: unsentAt, attachment_r2_key: null, attachment_name: null, attachment_mime: null, attachment_size_bytes: null, voice_seconds: null }
                          : x,
                      ),
                    )
                  }
                  onLine={(text) => setExtrasLine({ messageId: m.message_id, text })}
                />
              ) : null}
              {extrasLine?.messageId === m.message_id ? (
                <p role="status" className={`mt-1 text-[13px] text-[color:var(--m-slate-2)] ${mine ? 'self-end' : 'self-start pl-[38px]'}`} data-chat-extras-line="">
                  {extrasLine.text}
                </p>
              ) : null}
              {removedLine ? (
                <p className={`mt-0.5 text-[12px] text-[color:var(--m-slate-2)] ${mine ? 'self-end' : 'self-start pl-[38px]'}`} data-chat-file-removed="">
                  {removedLine}
                </p>
              ) : null}
              {privateWith !== null ? <PrivateTime at={m.created_at} alignEnd={mine} whisper={whisper} /> : null}
              <MessageHeart
                readOnly={readOnly}
                count={heartCount}
                mine={heartSet?.has(currentUserId) ?? false}
                onToggle={() => toggleHeart(m.message_id)}
                alignEnd={mine}
              />
              {filings?.byMessage.get(m.message_id) ? (
                <FiledChip
                  title={filings.byMessage.get(m.message_id)!.title}
                  alignEnd={mine}
                  onOpen={() => openDecisionPin(filings.byMessage.get(m.message_id)!.topicId)}
                />
              ) : null}
              {filePick === m.message_id ? (
                <FileToDecisionMenu
                  threadId={threadId}
                  messageId={m.message_id}
                  body={m.body ?? null}
                  filing={filings?.byMessage.get(m.message_id) ?? null}
                  topics={filingsRefused ? null : filings ? filings.topics : undefined}
                  alignEnd={mine}
                  onClose={() => setFilePick(null)}
                  onDone={(done: FilingDone) => {
                    setFilePick(null);
                    setFileLine({ messageId: m.message_id, ...done });
                    void refetchFilings();
                    // one-render: keep (client-write) — a filing was an RPC in the browser; re-read so the pins' counts move.
                    router.refresh();
                  }}
                />
              ) : null}
              {fileLine?.messageId === m.message_id ? (
                <p role="status" className={`mt-1 flex items-center gap-2 text-[13px] text-[color:var(--m-slate-2)] ${mine ? 'self-end' : 'self-start pl-[38px]'}`} data-chat-file-line="">
                  {fileLine.text}
                  {fileLine.undo ? (
                    <button
                      type="button"
                      className="sn-press min-h-11 px-2 font-semibold text-sn-accent"
                      onClick={() => {
                        const undo = fileLine.undo;
                        setFileLine(null);
                        void undo?.().then(() => {
                          void refetchFilings();
                          // one-render: keep (client-write) — the Undo was an RPC in the browser.
                          router.refresh();
                        });
                      }}
                    >
                      Undo
                    </button>
                  ) : null}
                </p>
              ) : null}
              {/* Negotiation auto-reader (Phase 1): under the sender's OWN
                  message, if the deterministic reader flags a meeting topic,
                  offer a one-tap "set up this meeting" chip. Suggestion-grade —
                  nothing is created until they tap + confirm. Flag-gated. */}
              {negotiationOn &&
              canAnswer &&
              ownsBubble(m, viewerRole, currentUserId) &&
              !m.proposal_id &&
              !m.appointment_id &&
              !m.change_order_id &&
              !m.amendment_id &&
              m.body &&
              detectNegotiation(m.body).primary === 'schedule' ? (
                <ScheduleSuggestChip
                  threadId={threadId}
                  returnPath={returnPathFor(m)}
                  body={m.body}
                  eventDate={eventDate}
                />
              ) : null}
              {/* Phase 3: bundled "request proposal changes" chip under the
                  sender's own message (supersedes the P2 single-item chip for
                  creating new changes; existing change-order cards still
                  resolve). Opens the multi-item amendment builder. */}
              {negotiationOn &&
              canAnswer &&
              dealEntry.offerDeal &&
              ownsBubble(m, viewerRole, currentUserId) &&
              !m.proposal_id &&
              !m.appointment_id &&
              !m.change_order_id &&
              !m.amendment_id &&
              m.body ? (
                <AmendmentSuggestChip
                  threadId={threadId}
                  returnPath={returnPathFor(m)}
                  body={m.body}
                />
              ) : null}
            </li>
          );
          })();
          // 📝 Lane C · the supplier's form line, as the hosts answer it — one question at a time (lazy chunk).
          const formTitle = viewerRole === 'couple' && m.sender_role === 'vendor' ? formLineTitle(m.body) : null;
          // A centred time between runs (Messenger): first message, or a quiet gap since the one before.
          const brk = timeBreakBefore(messages, i);
          return (
            <Fragment key={m.message_id}>
              {/* The Running-topic pin's jump target (Build 3). */}
              <li id={`msg-${m.message_id}`} aria-hidden className="h-0 scroll-mt-3" />
              {preNodes}
              {brk ? (
                <li aria-hidden className="pb-1 pt-3 text-center text-[12px] tabular-nums text-[color:var(--m-slate-2)]" data-chat-time="">
                  {formatChatTimestamp(m.created_at)}
                </li>
              ) : null}
              {/* 💬 Each version says when it was sent (drawing screen 12: "Version 2 sent · ₱45,000") — above its card. */}
              {oneChat && m.proposal_id
                ? (() => {
                    const v = quoteVersions?.find((x) => x.proposalId === m.proposal_id)?.version ?? null;
                    const total = proposalCards[m.proposal_id]?.totalCentavos ?? null;
                    return (
                      <li className={STEP_LINE} data-step-line="version">
                        {v ? `Version ${v} sent` : 'Quote sent'}
                        {total != null && total > 0 ? ` · ${formatCentavos(total)}` : ''}
                      </li>
                    );
                  })()
                : null}
              {/* 💬 The first inquiry is a card: what they asked for, and one button (drawing screen 10). */}
              {inquiryMessageId === m.message_id && chatHome?.inquiry ? (
                <li data-inquiry-card="">
                  <InquiryCard
                    threadId={threadId}
                    body={m.body ?? ''}
                    from={m.sender_user_id ? personName(m.sender_user_id) : counterpartyLabel}
                    at={formatChatTimestamp(m.created_at)}
                    facts={chatHome.inquiry}
                    calendar={inquiryCalendar}
                  />
                </li>
              ) : null}
              {node}
              {cakeAt >= 0 ? (
                <li data-cake-design-card="">
                  <CakeDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    place="chat"
                    eventDate={eventDate}
                    stamp={`${viewerRole === 'vendor' ? 'Sent from the Cake Maker' : 'You · sent from the Cake Maker'} · ${formatChatTimestamp(m.created_at)}`}
                    onChanged={() => {
                      // one-render: keep (no-revalidate) — cakeAction's send revalidates nothing; the new design message must appear.
                      router.refresh();
                    }}
                  />
                </li>
              ) : null}
              {gownDesign ? (
                <li data-gown-design-card="">
                  <GownDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    eventDate={eventDate}
                    stamp={`${viewerRole === 'vendor' ? `${counterpartyLabel} · sent from the Gown Maker` : `${authorOf(m)} · sent from the Gown Maker`} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {gownInvite ? (
                <li data-gown-invite-card="">
                  <GownInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {gownLook ? (
                <li data-gown-look-card="">
                  <GownLookCard
                    threadId={threadId}
                    messageId={m.message_id}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · shared by QR · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {shoeDesign ? (
                <li data-shoe-design-card="">
                  <ShoeDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    eventDate={eventDate}
                    clientName={viewerRole === 'vendor' ? counterpartyLabel : null}
                    stamp={`${viewerRole === 'vendor' ? `${counterpartyLabel} · sent from the Shoe Maker` : `${authorOf(m)} · sent from the Shoe Maker`} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {shoeInvite ? (
                <li data-shoe-invite-card="">
                  <ShoeInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {ringDesign ? (
                <li data-ring-design-card="">
                  <RingDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    eventDate={eventDate}
                    who={counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? `${counterpartyLabel} · sent from the Ring Maker` : `${authorOf(m)} · sent from the Ring Maker`} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {ringInvite ? (
                <li data-ring-invite-card="">
                  <RingInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                    jewellery={isJewelInvite(m.body)}
                  />
                </li>
              ) : null}
              {bagDesign ? (
                <li data-bag-design-card="">
                  <BagDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    eventDate={eventDate}
                    stamp={`${viewerRole === 'vendor' ? `${counterpartyLabel} · sent from the Bag Maker` : `${authorOf(m)} · sent from the Bag Maker`} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {bagInvite ? (
                <li data-bag-invite-card="">
                  <BagInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                    onSent={() => {
                      // one-render: keep (no-revalidate) — bagAction's send revalidates nothing; the sent design must appear.
                      router.refresh();
                    }}
                  />
                </li>
              ) : null}
              {bouquetDesign ? (
                <li data-bouquet-design-card="">
                  <BouquetDesignCard
                    threadId={threadId}
                    messageId={m.message_id}
                    eventDate={eventDate}
                    stamp={`${viewerRole === 'vendor' ? `${counterpartyLabel} · sent from the Bouquet Maker` : `${authorOf(m)} · sent from the Bouquet Maker`} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {bouquetInvite ? (
                <li data-bouquet-invite-card="">
                  <BouquetInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                    onSent={() => {
                      // one-render: keep (no-revalidate) — bouquetAction's send revalidates nothing; the sent design must appear.
                      router.refresh();
                    }}
                  />
                </li>
              ) : null}
              {cakeInvite ? (
                <li data-cake-invite-card="">
                  <CakeInviteCard
                    threadId={threadId}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    shopName={viewerRole === 'vendor' ? 'Your shop' : counterpartyLabel}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                    onSent={() => {
                      // one-render: keep (no-revalidate) — cakeAction's send revalidates nothing; the sent design must appear.
                      router.refresh();
                    }}
                  />
                </li>
              ) : null}
              {sharedTool ? (
                <li data-tool-share-card="">
                  <ToolShareCard
                    tool={sharedTool}
                    viewer={viewerRole === 'vendor' ? 'vendor' : 'couple'}
                    approved={approvedShares.has(m.message_id)}
                    threadId={threadId}
                    eventId={m.event_id}
                    stamp={`${viewerRole === 'vendor' ? 'You' : counterpartyLabel} · ${formatChatTimestamp(m.created_at)}`}
                  />
                </li>
              ) : null}
              {formTitle ? (
                <li data-form-answer-card="">
                  <FormAnswerCard threadId={threadId} title={formTitle} returnPath={returnPathFor(m)} />
                </li>
              ) : null}
            </Fragment>
          );
        })
      )}
      {(!talkView && (!kindView || kindView === 'money') ? stepLines.end : []).map((l) => (
        <li key={l.key} className={STEP_LINE} data-step-line="accepted">
          {l.text}
        </li>
      ))}
      {/* ⚡ Sent, not yet stored — your words at once, faded (prototype frame B). */}
      {pendings.map((p) => (
        <li key={p.tempId} className="sn-m-chat-send flex flex-col items-end" data-chat-pending={p.state}>
          <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-[15px] leading-snug ${p.whisper ? 'overflow-hidden ' : ''}${p.privateTo || p.whisper ? PRIVATE_BUBBLE_FILL : 'bg-sn-accent text-white'} ${p.state === 'failed' ? 'opacity-50' : 'opacity-60'}`}>
            <PrivateMark privateWith={p.privateTo ?? null} whisper={p.whisper === true} label={whisperStrip(viewerRole === 'vendor' ? 'team' : 'hosts', counterpartyLabel)} />
            {p.body ? <p data-selectable="" className="whitespace-pre-wrap break-words">{p.body}</p> : null}
            {p.fileName ? <p className="truncate text-[13px] text-white/85">📎 {p.fileName}</p> : null}
          </div>
        </li>
      ))}
      {(() => {
        const lastStored = [...messages].reverse().find((m) => !m.proposal_id && !m.appointment_id && !m.change_order_id && !m.amendment_id && m.sender_role !== 'system') ?? null;
        // A co-host's last message is not yours: no "Delivered"/"Seen" under it.
        const ownLast = lastStored && ownsBubble(lastStored, viewerRole, currentUserId) ? lastStored : null;
        const line = lastOwnLine({ lastStored: ownLast, pendings, viewerRole, theirLastReadAt: theirRead });
        if (!line) return null;
        if (line.kind === 'failed') {
          return (
            <li className="flex items-center justify-end gap-2 pr-1 text-[13px]" style={{ color: 'rgb(var(--color-danger))' }} data-chat-last-line="failed" role="alert">
              <span>
                {LAST_LINE_WORDS.failed}
                {line.reason ? ` — ${line.reason}` : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (!runRetry(line.tempId)) setPendings((prev) => prev.filter((x) => x.tempId !== line.tempId));
                }}
                className="inline-flex min-h-11 items-center px-2 font-semibold underline underline-offset-2"
              >
                Try again
              </button>
            </li>
          );
        }
        return (
          <li className="pr-1 text-right text-[12px] text-[color:var(--m-slate-2)]" data-chat-last-line={line.kind}>
            {line.kind === 'seen' && ownLast
              ? seenLine(LAST_LINE_WORDS.seen, seenByWhoGotIt(ownLast, [...seenBy].filter(([, at]) => Date.parse(at) >= Date.parse(ownLast.created_at)).map(([id]) => id)).map((id) => personName(id)))
              : LAST_LINE_WORDS[line.kind]}
          </li>
        );
      })()}
      {counterpartyTyping ? (
        <li className="flex justify-start" data-testid="typing-indicator">
          <div className="inline-flex items-center gap-1 rounded-full bg-[color:var(--m-paper-2)] px-3 py-1 text-[13px] text-[color:var(--m-slate-2)]">
            <span className="sr-only">{counterpartyLabel} is typing</span>
            <span aria-hidden>{counterpartyLabel} is typing</span>
            <span aria-hidden className="ml-1 inline-flex gap-0.5">
              <span className="h-1 w-1 animate-pulse rounded-full bg-[color:var(--m-slate-3)]" />
              <span className="h-1 w-1 animate-pulse rounded-full bg-[color:var(--m-slate-3)] [animation-delay:120ms]" />
              <span className="h-1 w-1 animate-pulse rounded-full bg-[color:var(--m-slate-3)] [animation-delay:240ms]" />
            </span>
          </div>
        </li>
      ) : null}
      {/* 🤫 A co-host typing a whisper — sky blue, the host's side only (the supplier is sent no event at all). */}
      {whisperers.length > 0 ? (
        <li className="flex justify-start" data-testid="whispering-indicator">
          <div className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--color-private-tint))] px-3 py-1 text-[13px] font-medium text-[rgb(var(--color-private-text))]">
            <span>{whisperingLine(whisperers.length === 1 ? whisperName(whisperers[0]!) : 'Co-hosts are')}</span>
            <span aria-hidden className="ml-1 inline-flex gap-0.5">
              <span className="h-1 w-1 animate-pulse rounded-full bg-[rgb(var(--color-private))]" />
              <span className="h-1 w-1 animate-pulse rounded-full bg-[rgb(var(--color-private))] [animation-delay:var(--sn-m-tap)]" />
              <span className="h-1 w-1 animate-pulse rounded-full bg-[rgb(var(--color-private))] [animation-delay:var(--sn-m-quick)]" />
            </span>
          </div>
        </li>
      ) : null}
      {/* ＋ The (+) card being filled — the opener's own until Send (Build 3). */}
      {plus ? (
        <li>
          <PlusDraft
            threadId={threadId}
            side={viewerRole}
            eventId={plus.eventId}
            eventDate={eventDate}
            returnPath={plus.returnPath}
            part={plusState.inBox ? 'toast' : 'all'}
          />
        </li>
      ) : null}
    </ol>
      {/* 🤝 Every version, their ask beside it (drawing screen 7) — raised by the strip's Deal box. */}
      {oneChat && dealOpen ? (
        <DealSheet threadId={threadId} versions={quoteVersions} counterpartyLabel={counterpartyLabel} onClose={() => setDealOpen(false)} />
      ) : null}

      {/*
        ⤓ THE JUMP ROW (DECISION_LOG 2026-11-16 CHAT-09). "Jump to the quote" and "Latest messages" left the overlay over
        the messages for their OWN 44 px row directly above the message box, in the thumb zone: a pill floating over the
        first message covered words, and its press was ~26 px. The row exists ONLY while a target is off screen — at
        rest it takes 0 px — and it is gone while a poll or decision form is up (that form is the whole screen).
      */}
      {(() => {
        const quoteJump = quoteOffScreen && latestProposalId !== null;
        const formUp = plusState.draft != null && RISING_DRAFTS.has(plusState.draft.kind);
        if (formUp || !(quoteJump || awayFromBottom)) return null;
        const QuoteIcon = TOPIC_ICON.quote;
        const pill =
          "sn-press relative inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']";
        return (
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-ink/10 bg-cream px-3.5" data-chat-jump-row="">
            {quoteJump ? (
              <button type="button" onClick={scrollToLatestQuote} aria-label="Jump to the quote" className={`${pill} border-terracotta/50 text-terracotta-700`} data-chat-jump="quote">
                <QuoteIcon aria-hidden className="h-4 w-4" strokeWidth={1.9} />
                Quote
              </button>
            ) : (
              <span aria-hidden />
            )}
            {awayFromBottom ? (
              <button type="button" onClick={() => scrollToBottom('smooth')} aria-label="Latest messages" className={`${pill} border-[color:var(--m-line)] text-ink`} data-chat-jump="latest">
                <ArrowDown aria-hidden className="h-4 w-4" strokeWidth={1.9} />
                Latest
              </button>
            ) : null}
          </div>
        );
      })()}
    </div>
      )}
    </div>
  );
}

/** 💬 A step's quiet line: centred, the dark grey, no frame (drawing S9ScH2Ps screen 12). */
const STEP_LINE = 'px-3 py-1 text-center text-[13px] leading-snug text-[color:var(--m-slate-2)]';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? '';
  const b = parts.length > 1 ? parts[parts.length - 1]![0] ?? '' : '';
  return (a + b).toUpperCase() || '·';
}

