/**
 * YOUR TEAM, AS ROWS — the phone screen's top half (owner-APPROVED 2026-10-01,
 * `prototypes/phone_app_simple_2026-10-01_fable.html` frame 4, DECISION_LOG row
 * "THE SIMPLE PHONE APP — APPROVED").
 *
 *     Lumina Studio   Photo & video   [Booked]    Next: pay your deposit   Pay ›
 *     Kusina ni Tita  Catering        [Quote in]  Next: lock the price     Lock ›
 *     Flores de Mayo  Flowers         [Booked]    Next: nothing — all set
 *     DJ Marco        Music           [Waiting]   Next: they send a quote  Nudge ›
 *
 * ── NOTHING HERE IS A NEW STATE ─────────────────────────────────────────────
 * Every row is read off a derivation that already ships, and this module only
 * PICKS which one answers "what happens next":
 *
 *   booked or not      → `lockRequestStateOf` (lib/lock-request-state.ts) — the
 *                        one place the handshake is derived; couple asks,
 *                        supplier agrees.
 *   the deposit        → `DepositStep` from `depositStepOf` (lib/deposit-pay-step.ts)
 *                        — `unknown` is a refused read and is NEVER `due`.
 *   can they lock      → the bench card's own verdict (`resolveBenchCardActions`
 *                        → `lockGroupId`), resolved on the page, so this row and
 *                        the card can never disagree about the same supplier.
 *   the review window  → the page's `reviewState()` map ('open' | 'submitted').
 *   a quote waiting    → `SupplierStanding.needsYou` (lib/supplier-standing.ts).
 *
 * ── ONE ACTION, AT MOST ─────────────────────────────────────────────────────
 * A row carries AT MOST one action — the one-tap step the prototype names
 * (Pay · Lock · Nudge, plus Review after the day). "Nothing — all set" carries
 * none, and saying so is the point: a button on a finished row is a chore
 * invented for the couple. `your-team-rows.test.ts` executes every branch.
 *
 * ⚠ NUDGE IS THE CONVERSATION. There is no "send a nudge" server action and
 * this build may not add one (the 1,225-action ceiling). The Nudge link opens
 * the supplier's thread, where the couple writes the nudge themselves — the
 * same destination the "Waiting for quotes" strip already links to.
 *
 * Pure: no React, no I/O, no env. The flag arrives as a parameter.
 */
import { WORKED_YOUR_EVENT } from './registered-after';
import { shopInitials } from '@/lib/shop-initials';
import { lockRequestStateOf, lockRequestFuseLabel } from '@/lib/lock-request-state';
import { depositStepHref, type DepositStep } from '@/lib/deposit-pay-step';
import { partOfPackageLabel, type PackagePart } from '@/lib/package-part';
import { formatPhpRounded } from '@/lib/php';
import type { BlockedLockReason } from '@/lib/bench-card-actions';
import { BLOCKED_LOCK_ROW } from '@/lib/explore-info-copy';

/** Everything one row is derived from — all of it already read by the page. */
export type TeamRowFacts = {
  /** `event_vendors.vendor_id`. */
  vendorId: string;
  /** Resolved (hybrid-anonymity) name — never re-resolved here. */
  name: string;
  /** The category's label ("Photo & video"). Null when it has none. */
  service: string | null;
  /** The logo, already masked until the name is revealed. Null → initials. */
  logoUrl: string | null;
  /** Raw `event_vendors.status`. */
  status: string | null;
  /** Raw `event_vendors.lock_request_state`. */
  lockRequestState: string | null;
  /** Materialized deadline of an outstanding ask. */
  lockRequestExpiresAt: string | null;
  /** Pinned to the couple's build (`event_build_picks`). */
  inBuild: boolean;
  /**
   * The group the bench card would lock this supplier in — non-null ONLY when
   * the card's own resolver offers Lock (`resolveBenchCardActions().lockGroupId`).
   */
  lockGroupId: string | null;
  /** Why a build pick cannot be locked right now (`blockedLockReason`). */
  lockBlocked: BlockedLockReason | null;
  /** `chat_threads.inquiry_status` for this supplier, when a thread exists. */
  inquiryStatus: string | null;
  threadId: string | null;
  /** The agreed/quoted price NOW, in pesos. Null = no price recorded. */
  pricePhp: number | null;
  /** The hosts may see prices, and none is written for this supplier — so no payment is asked for. */
  noPrice?: boolean;
  /** Present only for a `contracted` supplier (the page's `depositStepOf` map). */
  depositStep: DepositStep | null;
  /** 📦 The booked package this row is a line of: its payment is the main line's. */
  partOf?: PackagePart | null;
  /** The page's review map: 'open' may be written now; 'submitted' already was; 'confirm' — the supplier marked the
   *  job done and waits for the couple to say they got everything (`reviewState` → `awaiting_confirm`). */
  reviewStatus: 'open' | 'submitted' | 'confirm' | null;
  /** A quote is out and the answer is the couple's (`SupplierStanding.needsYou`). */
  quoteWaitingOnCouple: boolean;
  /** Marketplace verification, for the Lock button's own "Verifying" gate. */
  isVerified?: boolean;
  /** 🛡 Owner 2026-11-16 (36d74d48): a marketplace shop whose state was READ and is not verified — the row says so. */
  notYetVerified?: boolean;
  /** 📄 Papers lapsed — the not-verified line reads the renewing words (owner 16 Nov). */
  papersRenewing?: boolean;
};

export type TeamRowAction =
  | { kind: 'pay'; label: 'Pay'; href: string }
  | { kind: 'lock'; label: 'Ask to book'; groupId: string }
  | { kind: 'nudge'; label: 'Nudge'; href: string }
  | { kind: 'review'; label: 'Review'; href: string }
  /** A refused deposit read: a doorway that claims nothing either way. */
  | { kind: 'check'; label: 'Check'; href: string };

export type TeamRowTone = 'ok' | 'warn' | 'soft' | 'no';

export type TeamRowGroup =
  /** A real booking. Always listed first. */
  | 'booked'
  /** The couple asked to lock; the supplier has not answered. */
  | 'asked'
  /** A price is in (or the supplier is in the build) and the couple can lock. */
  | 'deciding'
  /** The couple reached out; no reply or quote yet. */
  | 'waiting';

export type TeamRow = {
  vendorId: string;
  name: string;
  service: string | null;
  logoUrl: string | null;
  initials: string;
  group: TeamRowGroup;
  pill: { text: string; tone: TeamRowTone };
  /** The sentence after "Next:" — always present, never blank. */
  next: string;
  action: TeamRowAction | null;
  /** The couple has something to DO on this row (counted as "need you"). */
  needsYou: boolean;
  isVerified?: boolean;
  notYetVerified: boolean;
  papersRenewing: boolean;
  /** 🤝 Registered after the event: no payment step, and nothing here is called paid. */
  registeredAfter?: boolean;
  /** 📦 A line of a booked package: its price and its payment are the main line's. */
  inPackage?: boolean;
  /** Booked with no price written yet. */
  noPrice?: boolean;
};

/**
 * 📦 BOOK'S THREE STATUSES (owner 2026-11-17, Q10: *"A supplier reads 'Booked ✓' only after the first payment; their yes
 * shows 'Waiting for your first payment'; booking fee stays on that payment."*). Words only — the states exist:
 *   asked, no answer           → "Waiting for their answer"
 *   their yes, first payment   → "Waiting for your first payment" (with Pay)
 *   first payment confirmed    → "Booked ✓"
 */
export const BOOK_STATUS_ASKED = 'Waiting for their answer';
export const BOOK_STATUS_PAY = 'Waiting for your first payment';
export const BOOK_STATUS_BOOKED = 'Booked ✓';
/** Booked (a yes on somebody the hosts brought), and nobody wrote a price: nothing can be asked for yet. */
export const BOOK_STATUS_NO_PRICE = 'Booked · no price yet';
/** 🤝 Registered after the event (`lib/registered-after.ts`). */
export const BOOK_STATUS_WORKED = WORKED_YOUR_EVENT;
/** The supplier said the first payment never arrived — send it again. */
export const BOOK_PAYMENT_REFUSED = 'Payment not received';

const GROUP_ORDER: Record<TeamRowGroup, number> = { booked: 0, asked: 1, deciding: 2, waiting: 3 };

/** Two letters for the logo square when there is no logo — the one shared rule, so a shop is the same two letters here, in its
 *  chapter and in Chats ("Lumina Studio" → "LS"). */
export function initialsOf(name: string): string {
  return shopInitials(name);
}

function threadHref(eventId: string, threadId: string | null): string | null {
  return threadId ? `/dashboard/${eventId}/messages/${threadId}` : null;
}

/**
 * One supplier → one row, or `null` when they are not on the team yet (a name
 * on the bench nobody has written to). Those live inside "Find a supplier".
 */
export function teamRowOf(
  f: TeamRowFacts,
  ctx: { eventId: string; lockHandshakeEnabled: boolean; now?: Date },
): TeamRow | null {
  const base = {
    vendorId: f.vendorId,
    name: f.name,
    service: f.service,
    logoUrl: f.logoUrl,
    initials: initialsOf(f.name),
    isVerified: f.isVerified,
    notYetVerified: f.notYetVerified === true,
    papersRenewing: f.papersRenewing === true,
  };
  const state = lockRequestStateOf(
    { status: f.status, lock_request_state: f.lockRequestState },
    ctx.lockHandshakeEnabled,
  );
  const nudge = threadHref(ctx.eventId, f.threadId);

  // ── 1 · Booked ───────────────────────────────────────────────────────────
  if (state === 'locked') {
    const registeredAfter = f.depositStep === 'none';
    const booked = {
      ...base,
      group: 'booked' as const,
      pill: { text: registeredAfter ? BOOK_STATUS_WORKED : BOOK_STATUS_BOOKED, tone: 'ok' as const },
      ...(registeredAfter ? { registeredAfter } : {}),
      ...(f.partOf ? { inPackage: true } : {}),
    };
    // Their yes, before the first payment is confirmed, is not "Booked ✓" yet (Q10).
    const owed = { ...booked, pill: { text: BOOK_STATUS_PAY, tone: 'warn' as const } };
    // After the day: the review window, when (and only when) it is open.
    if (f.reviewStatus === 'open') {
      return {
        ...booked,
        next: 'leave a review',
        action: { kind: 'review', label: 'Review', href: `/dashboard/${ctx.eventId}/vendors/${f.vendorId}/review` },
        needsYou: true,
      };
    }
    /*
      🤝 THEY SAID THEY ARE DONE — THE ANSWER IS THE COUPLE'S (post-wedding walk, 19 Dec 2026; owner: *"start the
      post-wedding walkthrough first"*). The supplier is told "the couple has been asked to confirm", and this row
      read "nothing — all set": the one step that opens the review had no door on the couple's own list, so it sat
      until the 7-day auto-confirm. The door is the shipped review page, which draws its confirm step for this state.
    */
    if (f.reviewStatus === 'confirm') {
      return {
        ...booked,
        next: 'say you got everything, then review',
        action: { kind: 'review', label: 'Review', href: `/dashboard/${ctx.eventId}/vendors/${f.vendorId}/review` },
        needsYou: true,
      };
    }
    // 📦 Paid on the package's main line. Money that was logged here and waits for an answer still says so below.
    if (f.partOf && !registeredAfter && f.depositStep !== 'sent') {
      return { ...booked, next: partOfPackageLabel(f.partOf), action: null, needsYou: false };
    }
    // The deposit — read ONLY for `contracted`, exactly as the page reads it.
    if (f.status === 'contracted' && f.depositStep) {
      const href = depositStepHref(ctx.eventId, f.vendorId);
      switch (f.depositStep) {
        case 'due':
          if (f.noPrice) return { ...booked, pill: { text: BOOK_STATUS_NO_PRICE, tone: 'soft' }, next: 'write the price you agreed', action: null, needsYou: false, noPrice: true };
          return { ...owed, next: 'make your first payment', action: { kind: 'pay', label: 'Pay', href }, needsYou: true };
        case 'refused':
          return {
            ...booked,
            pill: { text: BOOK_PAYMENT_REFUSED, tone: 'warn' },
            next: 'send your payment again',
            action: { kind: 'pay', label: 'Pay', href },
            needsYou: true,
          };
        case 'sent':
          // Paid, not yet confirmed — not "Booked ✓" until it is, and not "waiting for you" either.
          return {
            ...booked,
            pill: { text: 'First payment sent', tone: 'soft' },
            next: 'they confirm your first payment',
            action: null,
            needsYou: false,
          };
        case 'unknown':
          // A refused read is NOT "due" — telling a couple who paid to pay again
          // is the failure this whole codebase keeps fencing. Say what is true.
          return {
            ...booked,
            pill: { text: 'Couldn’t check payment', tone: 'warn' },
            next: 'we couldn’t check your payment',
            action: { kind: 'check', label: 'Check', href },
            needsYou: false,
          };
        case 'confirmed':
        case 'none':
          break;
      }
    }
    return { ...booked, next: 'nothing — all set', action: null, needsYou: false };
  }

  // ── 2 · Asked to lock — the supplier's turn (couple asks, supplier agrees) ─
  if (state === 'requested') {
    const fuse = lockRequestFuseLabel(f.lockRequestExpiresAt, ctx.now);
    return {
      ...base,
      group: 'asked',
      pill: { text: BOOK_STATUS_ASKED, tone: 'soft' },
      next: fuse ? `they confirm your booking · ${fuse}` : 'they confirm your booking',
      action: nudge ? { kind: 'nudge', label: 'Nudge', href: nudge } : null,
      needsYou: false,
    };
  }

  // ── 3 · In the build, but the card withholds Lock — say why, offer nothing ─
  if (f.inBuild && f.lockBlocked) {
    return {
      ...base,
      group: 'deciding',
      pill: { text: 'Can’t book', tone: 'no' },
      next: `${BLOCKED_LOCK_ROW[f.lockBlocked]} — pick someone else`,
      action: null,
      needsYou: false,
    };
  }

  // ── 4 · The couple can lock: in their build, or a quote is waiting on them ─
  if (f.lockGroupId && (f.inBuild || f.quoteWaitingOnCouple)) {
    const priced = f.pricePhp != null;
    return {
      ...base,
      group: 'deciding',
      pill: priced ? { text: 'Quote in', tone: 'warn' } : { text: 'In your build', tone: 'soft' },
      next: priced ? `book at ${formatPhpRounded(f.pricePhp)}` : 'book them',
      action: { kind: 'lock', label: 'Ask to book', groupId: f.lockGroupId },
      needsYou: true,
    };
  }

  // ── 5 · Reached out; no answer yet ────────────────────────────────────────
  if (f.inquiryStatus === 'pending') {
    return {
      ...base,
      group: 'waiting',
      pill: { text: 'Waiting', tone: 'soft' },
      next: 'they send a quote',
      action: nudge ? { kind: 'nudge', label: 'Nudge', href: nudge } : null,
      needsYou: false,
    };
  }

  // Everyone else is a name on the bench — inside "Find a supplier".
  return null;
}

/** The team, booked first, then the order the couple acts in. Stable within a group. */
export function teamRows(
  facts: readonly TeamRowFacts[],
  ctx: { eventId: string; lockHandshakeEnabled: boolean; now?: Date },
): TeamRow[] {
  const seen = new Set<string>();
  const rows: TeamRow[] = [];
  for (const f of facts) {
    if (seen.has(f.vendorId)) continue;
    seen.add(f.vendorId);
    const r = teamRowOf(f, ctx);
    if (r) rows.push(r);
  }
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => GROUP_ORDER[a.r.group] - GROUP_ORDER[b.r.group] || a.i - b.i)
    .map(({ r }) => r);
}

/** "4 booked · 2 need you" — counted from the same rows the screen draws. */
export function teamCountsLine(rows: readonly TeamRow[]): { booked: number; needYou: number } {
  return {
    // 📌 Booked is one set (walkthrough 29 Nov, item 4): every row in the booked group, the rows `isBookedStatus` put
    // there — the same count Home and Build make. A yes still owed its first payment keeps its "Pay" pill (Q10).
    booked: rows.filter((r) => r.group === 'booked').length,
    needYou: rows.filter((r) => r.needsYou).length,
  };
}
