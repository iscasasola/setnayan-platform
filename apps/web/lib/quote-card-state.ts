/**
 * WHAT A QUOTE CARD MAY OFFER — the one rule the in-thread card renders from.
 *
 * ── THE DEFECT THIS CLOSES (owner, live, 2026-09-18) ────────────────────────
 * The quote card read "₱10,170 · Accepted" and STILL showed "See the quote".
 * The label was chosen by WHO was looking (couple → accept, supplier → view)
 * and never by what the quote's status was. An accepted quote must not offer
 * accept again; a superseded one must not offer anything but its history.
 *
 * ── THE RULING THIS SERVES (owner, 2026-09-18, option a) ────────────────────
 * A supplier may send a new quote at any time; it SUPERSEDES the live one, the
 * old one stays in the thread as history, and the couple's acceptance resets
 * to pending. "One thread, one live quote." So only the LATEST card carries
 * actions; every earlier card is a history marker, whatever its status says.
 *
 * ── WHY A PURE FUNCTION ─────────────────────────────────────────────────────
 * The card lives in a client component with realtime state; a guard that
 * greps its JSX for a label finds *a* button, not *the* button (the oldest bug
 * in this repo's toolkit). This decision is executed in
 * `a-revised-quote-must-be-accepted-again.test.ts` across every status ×
 * viewer × latest combination, and the card is only allowed to draw what it
 * is handed.
 *
 * ⛔ Nothing here writes. `respond_vendor_proposal` still refuses to accept a
 * quote that is not sent/viewed, and `supersede_prior_vendor_proposals`
 * refuses to retire an accepted quote once the booking is confirmed or a lock
 * is pending. This decides what to SHOW; the database decides what may happen.
 */
import type { LockRequestState } from './lock-request-state';

export type QuoteCardViewer = 'couple' | 'vendor';

export type QuoteCardInput = {
  /** `vendor_proposals.status` as the card was told it. */
  status: string;
  /** Is this the newest quote message in the thread? Only the latest is live. */
  isLatest: boolean;
  viewer: QuoteCardViewer;
  /**
   * The booking handshake behind this (event × supplier) pair, when known.
   * ABSENT MEANS UNKNOWN, never "not requested" — a mount that omits it gets
   * the honest middle ("Accepted") rather than an offer to lock a booking that
   * may already be asked for.
   */
  handshake?: LockRequestState | null;
  /**
   * 4 Nov 2026 · this quote's version within (event, supplier) — `lib/quote-versions.ts`.
   * ABSENT MEANS UNKNOWN (the history read did not arrive): the card then says
   * nothing about versions and behaves exactly as before.
   */
  version?: number | null;
  /** 25 Dec 2026 · its booking was cancelled (`quoteWasCancelled`, lib/cancelled-quote.ts). Absent = not known to be. */
  cancelled?: boolean;
  /**
   * May this reader accept or decline on the hosts' side (`mayAnswerQuotes`: the hosts alone)? Absent = yes.
   */
  mayAnswer?: boolean;
  /** May this reader press Book (a host, or anybody while a coordinator may propose a booking)? Absent = as `mayAnswer`. */
  mayBook?: boolean;
  /** May this reader send a counter for the hosts (`mayProposePrice`)? Absent = yes. */
  mayCounter?: boolean;
};

export type QuoteCardPrimary =
  /** The couple reviews the full proposal and may accept there. */
  | { kind: 'review_accept'; label: 'See the quote' }
  /** Open the full proposal — no decision is offered. */
  | { kind: 'view'; label: 'View quote' };

export type QuoteCardState = {
  /** The one button that opens `/proposals/<publicId>`. */
  primary: QuoteCardPrimary;
  /** Couple only, live quote only: the amendment builder ("Counter-offer"). */
  offerCounter: boolean;
  /** Supplier only, live quote only: "Update this quote" (a new, superseding quote). */
  offerRevise: boolean;
  /**
   * Couple only, live ACCEPTED quote, no ask waiting and nothing booked: point at the one
   * action that books — asking the supplier to lock, on the workspace page.
   * The thread does not book; the workspace's gate chain (date, impact,
   * downpayment, slots) does, and it must not be duplicated here.
   */
  offerLock: boolean;
  /**
   * Supplier only, live ACCEPTED quote, the couple HAS asked and nobody has
   * answered: the supplier's Agree / Turn it down (`vendorAgreeToLock` /
   * `vendorDeclineLock` — the same two actions the Overview and the client
   * page post). Owner, live as the supplier, 2026-09-19: the card said "the
   * couple has asked you to lock" and offered only "View quote" — "there is
   * no agree and confirm booking". A state that asks for an answer must carry
   * the control that gives it.
   */
  offerLockAnswer: boolean;
  /**
   * One short line under the price for a quote that is no longer pending:
   * "Accepted" · "Replaced by a newer quote" · the handshake state. Null when
   * the status line beside the price already says everything.
   */
  note: string | null;
  /** Draw the card muted — it is history, not the live offer. */
  history: boolean;
  /**
   * 4 Nov 2026 · the LIVE pending update (version 2+): the couple's "Updated" /
   * the supplier's "Waiting for them". Null otherwise — and always null while
   * the version is unknown.
   */
  badge: 'Updated' | 'Waiting for them' | null;
  /**
   * Couple only, the LIVE pending update (version 2+): "Accept the update",
   * posted to the same `respondToProposal` the full quote's Accept posts.
   * ⛔ Never on a superseded or earlier card — there is one live quote.
   */
  offerAcceptUpdate: boolean;
  /** The supplier's revise label: "Update again" once they have updated before. */
  reviseLabel: 'Update this quote' | 'Update again';
};

const CONFIRMED_HANDSHAKE: ReadonlySet<LockRequestState> = new Set(['locked', 'requested']);

export function quoteCardState(input: QuoteCardInput): QuoteCardState {
  const { status, isLatest, viewer, handshake = null, version = null, cancelled = false, mayAnswer = true, mayCounter = true, mayBook = mayAnswer } = input;
  const couple = viewer === 'couple';
  const updated = typeof version === 'number' && version > 1;
  const reviseLabel: QuoteCardState['reviseLabel'] = updated ? 'Update again' : 'Update this quote';
  const view: QuoteCardPrimary = { kind: 'view', label: 'View quote' };

  // ── ITS BOOKING WAS CANCELLED: both sides read "Cancelled", nothing here books. The couple's "Ask this shop again" is
  // the card's own (lib/cancelled-quote.ts); the shop answers it with a new quote.
  if (cancelled) {
    return {
      primary: view,
      offerCounter: false,
      offerRevise: false,
      offerLock: false,
      offerLockAnswer: false,
      note: 'Cancelled',
      history: true,
      badge: null,
      offerAcceptUpdate: false,
      reviseLabel,
    };
  }

  // ── HISTORY: anything that is not the live quote. A superseded row stays in
  // the thread so the trail of what changed is legible; an earlier row that
  // somehow still says 'sent' is not offered either — there is one live quote.
  if (status === 'superseded' || !isLatest) {
    return {
      primary: view,
      offerCounter: false,
      offerRevise: false,
      offerLock: false,
      offerLockAnswer: false,
      note: status === 'superseded' ? 'Replaced by a newer quote' : null,
      history: true,
      badge: null,
      offerAcceptUpdate: false,
      reviseLabel,
    };
  }

  // ── THE LIVE QUOTE, PENDING: the couple decides; the supplier may revise.
  if (status === 'sent' || status === 'viewed') {
    return {
      primary: couple && mayAnswer ? { kind: 'review_accept', label: 'See the quote' } : view,
      offerCounter: couple && mayCounter,
      offerRevise: !couple,
      offerLock: false,
      offerLockAnswer: false,
      note: null,
      history: false,
      badge: updated ? (couple ? 'Updated' : 'Waiting for them') : null,
      offerAcceptUpdate: couple && mayAnswer && updated,
      reviseLabel,
    };
  }

  // ── THE LIVE QUOTE, ACCEPTED: no accept. What comes next depends on whether
  // the couple has already asked to lock.
  if (status === 'accepted') {
    const asked = handshake != null && CONFIRMED_HANDSHAKE.has(handshake);
    const note =
      handshake === 'locked'
        ? 'Accepted · booked'
        : handshake === 'requested'
          ? couple
            ? mayAnswer
              ? 'Accepted · you asked them to confirm your booking'
              : 'Accepted · the hosts asked them to confirm the booking'
            : 'Accepted · the couple has asked you to lock'
          : couple
            ? mayAnswer
              ? 'Accepted · not booked yet'
              : 'Accepted · the hosts have not booked yet'
            : 'Accepted · waiting for the couple to lock';
    return {
      primary: view,
      offerCounter: false,
      // A supplier may still revise an accepted quote — that is the ruling —
      // until the couple has asked to lock at it or the booking is real. The
      // database refuses those two cases; the card stops offering first.
      offerRevise: !couple && !asked,
      // Only offered when we KNOW no lock stands: unknown (null) stays quiet. An ask that ended without a booking (turned
      // down, lapsed, withdrawn) may be asked again (owner 2026-09-11: "Lock stays (they may be asked again)"), as the
      // quote's own page already offers.
      // Booking is the hosts' own step, like accepting: a coordinator or helper reads that it waits for them.
      offerLock: couple && mayBook && handshake !== null && !asked,
      // Only on a request still OPEN — never on a booked, declined or expired
      // one, and never on an unknown (null) state.
      offerLockAnswer: !couple && handshake === 'requested',
      note,
      history: false,
      badge: null,
      offerAcceptUpdate: false,
      reviseLabel,
    };
  }

  // ── declined · expired · anything unexpected: read-only.
  return {
    primary: view,
    offerCounter: false,
    offerRevise: false,
    offerLock: false,
    offerLockAnswer: false,
    note: null,
    history: status === 'declined' || status === 'expired',
    badge: null,
    offerAcceptUpdate: false,
    reviseLabel,
  };
}
