/**
 * THE SUPPLIER IS TOLD ABOUT THE BOOKING FEE — before they owe it, and then
 * where they already are. PURE (no database, no `server-only`), so every number
 * and every sentence is unit-testable and cannot be re-typed at a call site.
 *
 * ─── WHY THIS FILE EXISTS ──────────────────────────────────────────────────
 * Owner, 2026-09-20, having just driven a real booking end to end as the
 * supplier Saysay and been billed ₱837.50:
 *   · *"i never saw the payment screen to pay us."*
 *   · *"as a vendor i do not know i have to pay."*
 *
 * Both measured the same day. The bill was real (`orders`
 * 7d1a014d-54ec-4e66-b882-03a085f5f7ca, ₱837.50, charge S89F-HMS91HGPAK) and
 * `/vendor-dashboard/booking-fees` renders it correctly — but the ONLY link to
 * that page in the whole supplier product was one tile on
 * `/vendor-dashboard/subscription`, and NOTHING anywhere told a shop the fee
 * existed before the charge appeared.
 *
 * 🔑 A FEE THE SUPPLIER LEARNS ABOUT FROM THE BILL IS INDISTINGUISHABLE FROM A
 * SURPRISE CHARGE. The disclosure and the bill are two halves of one mechanism;
 * having only the second is how you lose the supplier, not the money.
 *
 * ─── THE ONE QUOTER RULE ───────────────────────────────────────────────────
 * Every number printed by every surface below comes from `bookingFeePhp` +
 * `isFreeBooking` — the same two pure primitives `decideLockFee` composes and
 * the SQL mirror `public.booking_fee_centavos` is pinned against. NOTHING here
 * re-types a rate, a band or a floor.
 *
 * ⚠ AND WHEN THE NUMBER CANNOT BE COMPUTED, IT IS NOT GUESSED. A `standing` of
 * `'unreadable'` renders a sentence that says so and names where the live
 * figure lives. Owner, 2026-08-31, on a money default that shipped labelled as
 * a guess: **"don't guess."** A label on an invention does not make it safe.
 */

import { BILL_SENT_WORDS, feeOnHoldWords, type BillSent } from '@/lib/payment-so-far';
import {
  bookingFeePhpFor,
  bookingFeeScheduleSummary,
  unverifiedBookingFeeScheduleSummary,
  type BookingFeeSchedule,
} from '@/lib/booking-fee';
import {
  BOOKING_FEE_CHARGED_WHEN,
  FREE_BOOKING_LIMIT,
  freeHeldBackSentence,
  isFreeBooking,
  OVERDUE_FEE_STOPS_NEW_BOOKINGS,
  type FreeHeldBack,
} from '@/lib/booking-fee-lock';
import { monthDay } from '@/lib/format-date';
import { feeEnforcementSentence } from '@/lib/event-access-stage';
import { freeWindowEndsLabel } from './booking-fee-free-window';
import { TOP_UP_WORDS, topUpStage } from './booking-fee-top-up';
import { FEE_FREE_RULE, FEE_FREE_RULE_IN_APP } from '@/lib/booking-fee-who-words';

/* ═══════════════════════════════════════════════════════════════════════════
   1 · WHERE A SUPPLIER STANDS WITH THE FEE, ON ONE BOOKING
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * The supplier's fee position on ONE prospective or agreed booking.
 *
 * Mirrors the arms of `booking_fee_open_lock_charge` in the order that RPC
 * takes them, so a reader can check the two side by side:
 *   · `silent`      — the fee system is dark, or this is not a billable shape
 *                     (off-platform shop, covered package row). Say NOTHING.
 *   · `not_sourced` — attribution 'import': the couple did not come from
 *                     Setnayan, so there is no fee, ever, on this booking.
 *   · `free`        — inside the free-5 (`booking_ordinal <= 5`).
 *   · `billable`    — booking 6+; the live schedule prices it.
 *   · `unreadable`  — a read was refused. NOT "free", NOT "₱0".
 */
export type BookingFeeStanding =
  | { kind: 'silent' }
  /** 🎉 An admin waived the booking fee for every shop on this event (owner 13 Dec 2026, migration 20271386054196). */
  | { kind: 'event_waived' }
  | { kind: 'not_sourced' }
  /**
   * Inside the free-5. ⚠ CARRIES THE SCHEDULE, like `billable` — owner,
   * 2026-09-20: *"still tell them that there should be a booking fee. but this
   * will be considered free."* A free booking must NAME the amount it would
   * have cost, so the first payable one is not a surprise. Without the schedule
   * here that number cannot be computed, and the copy would fall back to a bare
   * "Free" — the exact thing the owner ruled against.
   */
  | { kind: 'free'; ordinal: number; ordinalIsFrozen: boolean; schedule: BookingFeeSchedule; unverified?: boolean }
  /**
   * A free-fee WINDOW is running (2026-09-22). Distinct from `free` above, and
   * the distinction is the supplier's to see: the free-5 is THEIR courtesy and
   * spends one of five, a window is Setnayan's promotion and spends none of
   * them. Told apart, a shop can plan; merged, a shop would believe it had
   * burned a courtesy it still holds.
   *
   * ⚠ IT CARRIES THE SCHEDULE for the same reason `free` does — owner,
   * 2026-09-20: *"still tell them that there should be a booking fee. but this
   * will be considered free."* A free booking NAMES what it would have cost.
   */
  | {
      kind: 'promo_window';
      ordinal: number;
      ordinalIsFrozen: boolean;
      schedule: BookingFeeSchedule;
      /** ISO end of the window, or null when it is open-ended. */
      endsAt: string | null;
      /** Set when the shop's own free place was withheld (see `billable`). */
      freeHeldBack?: FreeHeldBack;
      /** The shop is not verified now — it pays the flat rate on the whole booking (owner 2026-11-20). */
      unverified?: boolean;
    }
  | {
      kind: 'billable';
      ordinal: number;
      ordinalIsFrozen: boolean;
      schedule: BookingFeeSchedule;
      /**
       * 🛡 ONE FREE FIRST BOOKING PER BUSINESS (owner 2026-11-06). Set when this
       * booking sits inside the shop's OWN free place but is billed because the
       * business already spent it under another account — or, frozen only, because
       * the match could not run and the charge failed closed.
       */
      freeHeldBack?: FreeHeldBack;
      /**
       * 🏅 A FREE BOOKING FEE (badge reward, owner 2026-11-05) — a badge reward from 1,000 events PAID this booking
       * ('this', the charge reads ₱0) or is WAITING for the shop's next booking with a fee ('next').
       */
      badgeReward?: 'this' | 'next';
      /** The shop is not verified now — it pays the flat rate on the whole booking (owner 2026-11-20). */
      unverified?: boolean;
      /**
       * 🎁 SETNAYAN'S EVERY-NTH BOOKING FEE (owner 2026-11-20, counted across all of Setnayan). Set when THIS
       * booking's charge was the Nth: its place in the count (`booking_fee_charges.platform_fee_number`).
       */
      platformFree?: number;
    }
  /**
   * THE LAUNCH OFFER (migration 20271268832636) — the booking is, or would be,
   * one of Setnayan's first `cap` sourced bookings, fee-free. It sits ABOVE
   * free-5 (owner 2026-10-12 #4) and spends none of the five. Carries the
   * schedule for the same reason `free` does: the amount it would have cost is
   * named. `isFrozen` = the booking already took its place (`number`).
   */
  | {
      kind: 'launch_offer';
      schedule: BookingFeeSchedule;
      cap: number;
      papicCredits: number | null;
      isFrozen: boolean;
      number: number | null;
      /** The shop is not verified now — the waived amount is the flat rate's. */
      unverified?: boolean;
    }
  | { kind: 'unreadable' };

/**
 * Two lines of supplier-facing copy plus the tone the mount renders it in.
 * `null` from any producer below means RENDER NOTHING — silence is the honest
 * rendering of "no fee here", never a "₱0" that advertises an absence.
 */
export type FeeDisclosure = {
  headline: string;
  detail: string;
  tone: 'good' | 'info' | 'due' | 'overdue';
  /**
   * The pay door's own word when it is not the plain "Pay" — a top-up before the event day reads "Settle early"
   * (owner 2026-11-12, top-up rule 2). Absent → the surface's shipped label.
   */
  payLabel?: string;
  /**
   * ⓘ THE RULE, BEHIND THE INFO TIP (plan #8939 § 8 item 3, drawing A). At the yes the fee is one sentence; where this
   * booking stands in the count, the bands and the total move here. Absent → nothing behind ⓘ.
   */
  more?: string;
};

/**
 * 💬 THE ONE SENTENCE AT THE YES (owner 9 Dec 2026, DECISION_LOG cb0e43d2; plan #8939 § 8 item 3, drawing A, word for
 * word): the amount, when, and who never pays. It names no payment route (§ 8 item 4: the words follow the route that
 * is on, and the pay page says it).
 */
export const BILLABLE_AT_THE_YES = 'You pay it once, after you agree. Your couple never pays it.';

/** The same notice for a teammate who may say yes but not pay: the shop pays it, not the reader. */
export function feeForATeammate(fee: FeeDisclosure): FeeDisclosure {
  return fee.detail === BILLABLE_AT_THE_YES ? { ...fee, detail: 'The shop pays it once, after the yes. The couple never pays it.' } : fee;
}

/** 🎉 The words on a waived event (owner 13 Dec 2026: "All suppliers for Cale-Ice will have no booking fee"). */
export const EVENT_WAIVED_WORDS = {
  headline: 'No booking fee for this event.',
  detail: 'Setnayan is not charging a booking fee on this event. Nothing to pay.',
} as const;

/** How many free bookings are left AFTER the one at `ordinal`. Pure. */
export function freeBookingsLeftAfter(ordinal: number): number {
  if (!Number.isFinite(ordinal) || ordinal < 1) return 0;
  return Math.max(0, FREE_BOOKING_LIMIT - Math.floor(ordinal));
}

/**
 * WHERE A FREE BOOKING SITS, as one sentence — used by the forecast (before the
 * booking: `'is'` / `'would'`) and by the waived receipt (after it: `'was'`), so
 * what the Agree button promises is what the receipt confirms.
 *
 * ⚖ ONE FREE BOOKING (owner 2026-10-23: *"Your first booking is on us. Not
 * 5."*). An ordinal at or below the limit is THE first booking. An ordinal
 * above it can still be free — a FROZEN booking 2…5 waived under the earlier
 * five-booking rule keeps its waiver (`booking_fee_ledger.is_free_booking`,
 * never re-derived), and it says so rather than counting a rule that is gone.
 */
export function freeBookingSentence(ordinal: number, when: 'is' | 'would' | 'was'): string {
  // ⚖ 20 NOV: no booking takes a free place now (`FREE_BOOKING_LIMIT` is 0), so this sentence is only ever said of a
  // place FROZEN free under the earlier rules. A frozen booking 1 was that shop's free first booking — history, so it
  // is named by its place, not by the (now zero) limit.
  if (Number.isFinite(ordinal) && ordinal === 1) {
    if (when === 'was') return 'This was your first booking from Setnayan, which is on us.';
    return when === 'is'
      ? 'This is your first booking from Setnayan, which is on us.'
      : 'This would be your first booking from Setnayan, which is on us.';
  }
  return 'This booking was made while your first Setnayan bookings were free, so it stays free.';
}

const PESO = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * A peso figure the supplier will be billed, to the CENTAVO.
 *
 * 🔴 NOT ROUNDED TO THE PESO. The existing in-app notification titled the
 * ₱837.50 bill "Booking fee due — ₱838" (measured in production, notification
 * 5b5882bc, 2026-09-20) because its formatter carried `maximumFractionDigits:
 * 0`. A supplier who pays the number they were shown pays the wrong number, and
 * an admin matching by amount then has a mismatch on money. Every fee figure in
 * this file goes through here.
 */
export function feePesos(amountPhp: number): string {
  if (!Number.isFinite(amountPhp)) return PESO.format(0);
  return PESO.format(amountPhp);
}

/** The effective rate as display copy ("5.0%") — derived, never typed. */
function effectiveRateText(feePhp: number, totalPhp: number): string | null {
  if (!Number.isFinite(feePhp) || !Number.isFinite(totalPhp) || totalPhp <= 0) return null;
  return new Intl.NumberFormat('en-PH', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(feePhp / totalPhp);
}

/**
 * WHERE THIS BOOKING SITS in the free-5, as one sentence.
 *
 * 🔑 `frozen` IS NOT COSMETIC. Once a booking is agreed, the ordinal is stamped
 * on `booking_fee_ledger.booking_ordinal` and never moves — that is a fact. For
 * a quote still being written there is no ledger row yet, so the position is a
 * PROJECTION of what the RPC will assign (its own `count(*)` over the vendor's
 * lock ledger rows, mirrored in `resolveBookingFeeStanding`). Another booking
 * agreed in between moves it. The two are worded differently rather than the
 * projection being presented as a fact.
 */
function feePositionSentence(
  ordinal: number,
  frozen: boolean,
  free: boolean,
  heldBack?: FreeHeldBack,
  promo = false,
): string {
  // ⚠ ONE SENTENCE, SHARED WITH THE RECEIPT. `freeBookingSentence` is what
  // `waivedFeeCopy` also reads, so what is promised before the booking is what
  // is confirmed after it — this used to be typed out twice.
  if (free) return freeBookingSentence(ordinal, frozen ? 'is' : 'would');
  // 🛡 The shop's own first booking, billed because its BUSINESS already used the
  // free one (owner 2026-11-06). "Your first booking was on us; this is number 1"
  // would contradict itself, so it says what actually happened.
  if (heldBack) return freeHeldBackSentence(heldBack, promo ? 'promo' : frozen ? 'is' : 'would');
  // ⚖ 20 NOV: there is no free first booking any more, so the position is only a count — never "your first was on us".
  return frozen
    ? `This is booking ${ordinal} that Setnayan brought you.`
    : `This would be booking ${ordinal} that Setnayan brought you.`;
}

/** The schedule line a shop is priced on: the taper when verified, the flat rate when not (owner 2026-11-20). */
function scheduleLineFor(schedule: BookingFeeSchedule, unverified: boolean | undefined): string {
  return unverified ? unverifiedBookingFeeScheduleSummary(schedule) : bookingFeeScheduleSummary(schedule);
}

/** The fee a shop pays on `total` — the one quoter, verified or not. */
function feeFor(total: number, schedule: BookingFeeSchedule, unverified: boolean | undefined): number {
  return bookingFeePhpFor(total, schedule, { verified: !unverified });
}

/** "100,000th" — an English ordinal for the every-Nth count. */
export function ordinalWord(n: number): string {
  const v = Math.floor(n);
  const two = v % 100;
  const suffix = two >= 11 && two <= 13 ? 'th' : v % 10 === 1 ? 'st' : v % 10 === 2 ? 'nd' : v % 10 === 3 ? 'rd' : 'th';
  return `${new Intl.NumberFormat('en-PH').format(v)}${suffix}`;
}

/**
 * The fee this booking WOULD incur — the line shown while the supplier is still
 * deciding (the quote composer) or about to agree (the Agree button).
 *
 * `totalPhp` is the agreed total NOW (`agreedTotalNow`), which is the figure
 * `booking_fee_open_lock_charge` itself prices: `total_cost_php` plus the
 * change deltas. A preview against anything else would quote a fee the bill
 * will not match.
 *
 * Returns `null` ONLY for `silent` — every other standing has something true
 * and useful to say, including the one where the read failed.
 */
export function bookingFeeForecast(
  standing: BookingFeeStanding,
  totalPhp: number | null,
): FeeDisclosure | null {
  switch (standing.kind) {
    case 'silent':
      return null;

    case 'event_waived':
      // 🎉 Owner 13 Dec 2026: no supplier on this event pays a booking fee. Said plainly, no amount, no rule.
      return { tone: 'good', headline: EVENT_WAIVED_WORDS.headline, detail: EVENT_WAIVED_WORDS.detail };

    case 'not_sourced':
      return {
        tone: 'good',
        headline: 'No Setnayan booking fee on this booking.',
        detail:
          // 🧾 Owner 2026-11-16 ("yes change the wording"): a client who first came THROUGH Setnayan still pays on
          // every repeat, so the old line (every returning client is free) was untrue. Say who is free, by how they found you.
          // ⟲ 16 Nov (d4899cd5 · 9fe95ebe · answer 3): a free booking is now one of the three free cases, not "found
          // outside Setnayan" — say the rule, from the one place the words live.
          // ⟲ 9 Dec 2026: a client a verified shop brings is free every time — no months to name.
          'This booking is one of your free ones. ' + FEE_FREE_RULE_IN_APP,
      };

    /*
     * ⚠ THE FREE AND BILLABLE ARMS SHARE ONE LINE SHAPE, DELIBERATELY:
     *
     *     Booking fee ₱508.50 — waived.        (inside the free-5)
     *     Booking fee ₱837.50 — payable…       (booking 6+)
     *
     * Owner, 2026-09-20: *"still tell them that there should be a booking fee.
     * but this will be considered free. or something like this."* A free
     * booking that says only "Free" teaches the supplier there is no fee, and
     * the sixth booking then arrives as a surprise charge — which is the whole
     * defect this module exists to remove, deferred by five bookings.
     *
     * 🔑 Both numbers come from the SAME `bookingFeePhp` call. The waived amount
     * is not a marketing figure: it is what `computed_fee_centavos` will hold on
     * the charge (prod's waived row carries 50850 against
     * `amount_charged_centavos` 0), so the forecast and the record agree.
     */
    /*
      A FREE-FEE WINDOW. It rides the same arm as `free` and `billable` because
      it must keep the same LINE SHAPE — the amount is named, then what happens
      to it — but it says who is paying and until when, because those are the
      two things the supplier cannot work out from a peso figure.

      ⚠ IT DOES NOT SPEND A COURTESY, AND IT SAYS SO. The SQL puts the promo
      branch BELOW the free-5 branch for exactly this reason: a booking already
      free stays `waived_free5`. So a shop inside its first five reads its own
      courtesy here, not the promotion, and no line ever claims a courtesy was
      used when it was not.
    */
    case 'free':
    case 'promo_window':
    case 'billable': {
      const promo = standing.kind === 'promo_window';
      const free = standing.kind === 'free' || promo;
      const summary = scheduleLineFor(standing.schedule, standing.unverified);
      // A promotion never decides a shop's FREE booking (it sits below it in the
      // RPC), so its position is the billed-era one, not the free sentence.
      const position = feePositionSentence(
        standing.ordinal,
        standing.ordinalIsFrozen,
        standing.kind === 'free',
        standing.kind === 'free' ? undefined : standing.freeHeldBack,
        promo,
      );
      const total = Number(totalPhp);
      // ⚠ NO AMOUNT ⇒ SAY SO, NEVER A BARE "Free". The position and the schedule
      // are still true and still worth reading; only the figure is missing.
      if (!Number.isFinite(total) || total <= 0) {
        return {
          tone: free ? 'good' : 'info',
          headline: promo
            ? 'Booking fee — free right now (we could not work out the amount yet).'
            : free
              ? 'Booking fee — waived (we could not work out the amount yet).'
              : 'Booking fee — payable when they book (we could not work out the amount yet).',
          detail: `${position} The fee is ${summary} of the agreed total; put a price on this quote and we will show you the exact figure.`,
        };
      }
      const fee = feeFor(total, standing.schedule, standing.unverified);
      const rate = effectiveRateText(fee, total);
      // 🎁 Setnayan's every-Nth booking fee (owner 2026-11-20). Named with the amount it would have cost.
      if (standing.kind === 'billable' && typeof standing.platformFree === 'number') {
        return {
          tone: 'good',
          headline: `Booking fee ${feePesos(fee)} → ${feePesos(0)} · Setnayan's ${ordinalWord(standing.platformFree)} booking fee.`,
          detail:
            `This booking was booking fee number ${new Intl.NumberFormat('en-PH').format(standing.platformFree)} on Setnayan, ` +
            `and that one is free, so you are not billed. A free booking fee ticket you hold was not used. ${position}`,
        };
      }
      // 🏅 A free booking fee ticket — the owner's own name for it (DECISION_LOG 20 Nov "FREE BOOKING FEE TICKETS ARE
      // AUTO-CLAIMED": *"booking fee tickets … auto claimed on your next event booking"*). The amount is still named.
      if (standing.kind === 'billable' && standing.badgeReward) {
        return {
          tone: 'good',
          headline: `Booking fee ${feePesos(fee)} → ${feePesos(0)} · Free booking fee ticket.`,
          detail:
            standing.badgeReward === 'this'
              ? `Your free booking fee ticket paid this one. ${position}`
              : `You have a free booking fee ticket. It is used by itself on your next booking with a fee, so if this one is agreed first it costs you nothing. ${position}`,
        };
      }
      if (promo) {
        const ends = freeWindowEndsLabel(standing.endsAt);
        return {
          tone: 'good',
          headline: `Booking fee ${feePesos(fee)} — free right now.`,
          detail:
            `Setnayan is not charging booking fees${ends ? ` until ${ends}` : ' at the moment'}, ` +
            `so this one costs you nothing. ${position}`,
        };
      }
      if (free) {
        return {
          tone: 'good',
          headline: `Booking fee ${feePesos(fee)} — waived.`,
          detail: `${position} ${summary} of the agreed total of ${feePesos(total)} — you are not billed for this one.`,
        };
      }
      // 💬 Drawing A: one line — the amount, when, who never pays. The rule moves behind ⓘ; no route is named.
      return {
        tone: 'info',
        headline: `Booking fee ${feePesos(fee)}`,
        detail: BILLABLE_AT_THE_YES,
        more: `${position} ${summary}${rate ? ` (${rate} here)` : ''}, on the agreed total of ${feePesos(total)}.`,
      };
    }

    case 'launch_offer': {
      // The launch offer. Named as a FEE that is waived — never "commission
      // while we launch" (BANNED_LAUNCH_WINDOW_SHAPE) — with the amount it
      // would have cost, like every other waiver here.
      const total = Number(totalPhp);
      const cap = new Intl.NumberFormat('en-PH').format(standing.cap);
      const credits =
        typeof standing.papicCredits === 'number' && standing.papicCredits > 0
          ? ` It also adds ${new Intl.NumberFormat('en-PH').format(standing.papicCredits)} Papic credits for this event.`
          : '';
      const which = standing.isFrozen
        ? `This booking is one of Setnayan's first ${cap} bookings${standing.number ? ` (number ${new Intl.NumberFormat('en-PH').format(standing.number)})` : ''}, which are free — the launch offer.`
        : `Setnayan's first ${cap} bookings are free — the launch offer — and it is still open, so if this booking is agreed now it costs you nothing.`;
      const tail = ` It does not use a free booking fee ticket you hold.${credits}`;
      if (!Number.isFinite(total) || total <= 0) {
        return {
          tone: 'good',
          headline: 'Booking fee — free with the launch offer (we could not work out the amount yet).',
          detail: `${which}${tail}`,
        };
      }
      const fee = feeFor(total, standing.schedule, standing.unverified);
      return {
        tone: 'good',
        headline: `Booking fee ${feePesos(fee)} — free with the launch offer.`,
        detail: `${which}${tail}`,
      };
    }

    case 'unreadable':
      return {
        tone: 'info',
        headline: 'We could not work out your booking fee just now.',
        detail:
          'Rather than show you a rate we have not checked, we would rather say so. ' +
          'Your Booking fees page always carries the live amount.',
      };
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   1b · A WAIVED CHARGE THAT ALREADY EXISTS
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * One `booking_fee_charges` row with `status = 'waived_free5'`.
 *
 * 🔴 THESE WERE INVISIBLE. `/vendor-dashboard/booking-fees` lists ORDERS, and a
 * waived charge mints NO order (`collectBookingFeeAtLock` returns `'free'`
 * before the insert) — so a supplier's free bookings appeared on no supplier
 * surface at all. The fee they did not pay was as hidden as the fee they did.
 *
 * ⚠ `computedPhp` is `computed_fee_centavos` off the row — a REAL recorded
 * number (prod's waived charge carries 50850 = ₱508.50), not a figure this
 * module works out. Null when the column could not be read, and the copy then
 * prints no number at all.
 *
 * ⚠ `ordinal` is `booking_fee_ledger.booking_ordinal`, the position the RPC
 * stamped — never a count derived on this side (owner's instruction, and the
 * reason the fetch joins the ledger rather than counting rows).
 */
/**
 * EVERY WAIVER THAT GETS A RECEIPT — owner 2026-09-20 (*"add the email receipt
 * for waived bookings"*) and the 2026-10-12 audit item 4: a promo-waived
 * booking used to leave the supplier no word at all. One list, read by the
 * collector (who sends), by the fee hub and by the receipt (who show), so a
 * waiver cannot be shown on one and missing from the other.
 *
 * ⛔ `waived_import` IS NOT HERE, ON PURPOSE. A supplier's own client never had
 * a fee to waive — the RPC records `computed_fee_centavos = 0` for it, and the
 * standing for it (`not_sourced`) already says nothing on every surface. A
 * receipt reading "Booking fee — waived" for the shop's own client would invent
 * a fee that was never owed.
 */
export const WAIVED_FEE_RECEIPT_STATUSES: ReadonlySet<string> = new Set([
  'waived_free5',
  'waived_promo',
  // The launch offer (migration 20271268832636) — during it, EVERY sourced
  // booking is one of these, so without a receipt the supplier hears nothing.
  'waived_launch',
]);

/** Why a waived charge was waived, from its status. */
export type WaivedFeeReason = 'free5' | 'promo' | 'launch' | 'platform' | 'carry';

/**
 * Why a waived charge was waived. `freeByPlatformCount` is `booking_fee_charges.free_by_platform_count`: Setnayan's
 * every-Nth booking fee is a ₱0 `paid` charge (the badge reward's shape), so its status alone cannot say it.
 */
export function waivedFeeReasonOf(status: string | null | undefined, freeByPlatformCount = false, coveredByCarry = false): WaivedFeeReason {
  if (freeByPlatformCount) return 'platform';
  // Paid in full by an earlier fee that carried over (owner 2026-12-09, 6): also a ₱0 `paid` charge, but never waived.
  if (coveredByCarry) return 'carry';
  if (status === 'waived_promo') return 'promo';
  if (status === 'waived_launch') return 'launch';
  return 'free5';
}

export type WaivedFeeCharge = {
  chargeId: string;
  /** Why it was waived. Absent on rows read before 2026-10-12 ⇒ the free-5. */
  reason?: WaivedFeeReason;
  eventId: string | null;
  coupleName: string | null;
  /** `computed_fee_centavos` ÷ 100 — what it WOULD have cost. Null ⇒ print none. */
  computedPhp: number | null;
  /** `booking_fee_ledger.booking_ordinal`. Null ⇒ the position is not claimed. */
  ordinal: number | null;
  /** `YYYY-MM-DD` the charge was opened, or null. */
  waivedOn: string | null;
  /** Launch offer only: `booking_fee_ledger.launch_offer_number`, the place it took. */
  launchNumber?: number | null;
  /** Launch offer only: the Papic credits its grant row actually carries (null = none read). */
  launchCredits?: number | null;
  /** Every-Nth only: `booking_fee_charges.platform_fee_number`, its place among Setnayan's booking fees. */
  platformNumber?: number | null;
};

/**
 * THE WAIVED LINE, wherever a waived charge is shown after the fact.
 *
 * Same rule as the forecast and for the same reason: name the amount, then say
 * it was waived and why. A row that reads only "Free" is refused by the guard.
 */
export function waivedFeeCopy(charge: WaivedFeeCharge): FeeDisclosure {
  const who = charge.coupleName?.trim() ? ` for ${charge.coupleName.trim()}` : '';
  // NOT A WAIVER: the shop paid this money, on a booking that was cancelled. The words must not call it free.
  if (charge.reason === 'carry') {
    const paid = typeof charge.computedPhp === 'number' && Number.isFinite(charge.computedPhp) ? ` ${feePesos(charge.computedPhp)}` : '';
    return {
      tone: 'good',
      headline: `Booking fee${paid}${who} — already paid`,
      detail: 'The fee you paid on a cancelled booking carried over and covered this one. Nothing is owed on it.',
    };
  }
  // ⚠ HOW MANY ARE LEFT IS PART OF THE POSITION, not a separate sentence bolted
  // on by one caller. The in-app row and the emailed receipt read this SAME
  // function, so "4 more free bookings after this one" cannot say one thing on
  // the fee hub and another in the supplier's inbox. Only claimed when the
  // ledger gave a real ordinal — `freeBookingsLeftAfter(null)` is not a number
  // anyone measured.
  //
  // ⚠ A PROMOTION SPENDS NONE OF THE FIVE, and the receipt must not say it did:
  // the window sits below free-5 in the RPC, so a promo-waived booking is the
  // shop's sixth or later and its ordinal is not a position among the five.
  const credits =
    typeof charge.launchCredits === 'number' && charge.launchCredits > 0
      ? ` It also added ${new Intl.NumberFormat('en-PH').format(charge.launchCredits)} Papic credits for this event.`
      : '';
  const position =
    charge.reason === 'platform'
      ? `${
          typeof charge.platformNumber === 'number' && Number.isFinite(charge.platformNumber)
            ? `This was booking fee number ${new Intl.NumberFormat('en-PH').format(charge.platformNumber)} on Setnayan — Setnayan's ${ordinalWord(charge.platformNumber)}`
            : 'This was one of Setnayan’s every-Nth booking fees'
        }, and that one is free, so its fee is waived. It did not use a free booking fee ticket you hold.`
      : charge.reason === 'launch'
      ? `${
          typeof charge.launchNumber === 'number' && Number.isFinite(charge.launchNumber)
            ? `This was booking ${new Intl.NumberFormat('en-PH').format(charge.launchNumber)} of the Setnayan launch offer`
            : 'This booking was part of the Setnayan launch offer'
        }, so its fee is waived. It did not use a free booking fee ticket you hold.${credits}`
      : charge.reason === 'promo'
      ? 'A Setnayan free-fee promotion was running when this booking was made, so its fee is waived. It did not use a free booking fee ticket you hold.'
      : typeof charge.ordinal === 'number' && Number.isFinite(charge.ordinal)
        ? freeBookingSentence(charge.ordinal, 'was')
        : 'It was one of your free bookings from Setnayan.';
  // ⚠ NO NUMBER ⇒ NO NUMBER. An unreadable computed amount must not degrade to
  // "₱0" — that would state the fee was nothing rather than that it was waived.
  const amount =
    typeof charge.computedPhp === 'number' && Number.isFinite(charge.computedPhp)
      ? feePesos(charge.computedPhp)
      : null;
  return {
    tone: 'good',
    headline: amount
      ? `Booking fee ${amount} — waived${who}`
      : `Booking fee — waived${who} (we could not read the amount)`,
    detail: amount
      ? `${position} You were not billed the ${amount}, and nothing is owed on it.`
      : `${position} Nothing is owed on it.`,
  };
}

/**
 * THE RECEIPT — the in-app notification and the email for a waived charge.
 * Owner, 2026-09-20: *"yes, add the email receipt for waived bookings."*
 *
 * 🔑 IT COMPOSES {@link waivedFeeCopy}; IT DOES NOT RE-WRITE IT. The fee hub's
 * "Waived — your first 5" row and the sentence that lands in the supplier's
 * inbox come out of ONE function, so the amount, the position and the count of
 * free bookings left cannot say different things in the two places. The email
 * SUBJECT is `title` verbatim (emitNotification passes it straight to Resend),
 * so the subject line carries the real centavo figure — not the rounded one
 * that titled a ₱837.50 bill "₱838" in production.
 *
 * ⛔ IT IS A RECEIPT, NOT A BILL. No "pay", no "due", no "owed" in the
 * asking direction — the only mention of owing is the sentence saying nothing
 * is. The supplier has no action to take and the copy must never imply one;
 * `the-waived-fee-sends-a-receipt.test.ts` scans for the bill vocabulary.
 *
 * ⚠ AND AN UNREADABLE AMOUNT PRINTS NO NUMBER. That branch is inherited whole
 * from `waivedFeeCopy` for exactly this reason: a receipt that says "₱0 waived"
 * tells a shop their booking was worthless, and it is the shape the free-5
 * disclosure lane exists to remove.
 */
export function waivedFeeReceiptCopy(charge: WaivedFeeCharge): {
  title: string;
  body: string;
} {
  const copy = waivedFeeCopy(charge);
  return {
    title: copy.headline,
    body:
      `${copy.detail} This is your receipt — there is nothing to pay. ` +
      'Your Booking fees page lists every Setnayan booking fee you have had, waived and billed.',
  };
}

/**
 * The line a shop reads when it OPENS — the disclosure the owner asked for
 * first: *"as a vendor i do not know i have to pay."*
 *
 * `schedule` null means the live settings read failed. The sentence then names
 * the two facts that are CONSTANTS in code (joining is free; the first five
 * sourced bookings are free) and says plainly that it cannot quote today's
 * rate. It does not fall back to a printed 5%.
 */
export function bookingFeeJoinDisclosure(
  schedule: BookingFeeSchedule | null,
): FeeDisclosure {
  return {
    tone: 'info',
    headline: 'Opening your shop is free, and running it stays free.',
    detail: schedule
      ? `You only pay Setnayan a booking fee when a couple books you — ${bookingFeeScheduleSummary(schedule)} of the agreed total. ${FEE_FREE_RULE}`
      : `You only pay Setnayan a booking fee when a couple books you. We could not load today's booking-fee rate on this page; it is shown in full before you agree to any booking. ${FEE_FREE_RULE}`,
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
   2 · THE BILL, ONCE IT EXISTS — WHICH SURFACES SHOW IT
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * THE SURFACES A DUE BOOKING FEE MUST REACH.
 *
 * 🔴 BEFORE THIS, THERE WAS ONE: `/vendor-dashboard/subscription`. The Today
 * page, the client page for the booking being billed, and the money pages all
 * said nothing — so a supplier who never opened the subscription tab never
 * learned they owed Setnayan anything.
 *
 * This array is the decision AND the checklist: `the-fee-finds-the-supplier`
 * counts one mount per entry, so deleting a mount fails rather than going
 * quietly back to one doorway.
 *
 * ⚠ EVERY ENTRY IS A SUPPLIER SURFACE. There is deliberately no couple entry —
 * the supplier's fee is not the couple's business and must never appear on a
 * `app/dashboard/**` screen. `bothEndsOfTheFee` below is the executable half of
 * that sentence.
 */
export const BOOKING_FEE_BILL_SURFACES = ['today', 'client', 'earnings'] as const;
export type BookingFeeBillSurface = (typeof BOOKING_FEE_BILL_SURFACES)[number];

/** One unpaid booking-fee bill, in the shape every surface renders. */
export type DueFeeBill = {
  /** `orders.order_id` — the pay page is keyed on it. */
  orderId: string;
  /** What is owed, to the centavo. */
  amountPhp: number;
  /** The couple's event, so the client page can show only its own. */
  eventId: string | null;
  /** Who it is for, as the supplier knows them. Null when unresolved. */
  coupleName: string | null;
  /** `booking_fee_charges.expires_at` as `YYYY-MM-DD`, or null when unknown. */
  dueOn: string | null;
  /**
   * When the booking is the couple's hand-typed record of this shop, the day
   * Setnayan first showed the couple the shop (`booking_fee_introduced_on`,
   * `YYYY-MM-DD`) — WHY the manual add is billable (owner 2026-10-12, answer 11:
   * the supplier is told, on their bill only). Null/absent otherwise.
   */
  introducedOn?: string | null;
  /**
   * 💸 A TOP-UP (owner 2026-11-12, `lib/booking-fee-top-up.ts`): the bill is an `amendment_delta` — the fee grew
   * because a booked quote rose. It is due on the event day and HELD before it. Absent/false → an ordinary bill.
   */
  topUp?: boolean;
  /**
   * 🤝 A booking registered after the event (`lib/work-credits.ts`): `dueOn` is the LAST DAY to pay. Paying is what
   * lists the shop; unpaid by that day it closes and nothing is owed, so it is never "overdue". Absent/false → ordinary.
   */
  afterEvent?: boolean;
  /**
   * 💸 `orders.reference_code` — the settle sheet reads the bill the way /pay does (`readSettlePay`), so it can show
   * WHERE to pay (owner 13 Nov). Absent → the shipped door to the pay page.
   */
  referenceCode?: string | null;
  /** What was already sent for this bill (`billSent`). Absent → nothing was, and the bill asks to be paid. */
  sent?: BillSent | null;
  /** The last payment was not confirmed, and why (`paymentRefusedWords`): said beside the bill, which is to pay again. */
  refused?: string | null;
};

/** A bill something was already sent for: the same headline, what we wait for, and no word that asks for the money. */
function sentCopy(bill: DueFeeBill, headline: string): FeeDisclosure | null {
  if (!bill.sent) return null;
  if (bill.sent === 'held')
    return { tone: 'due', headline: bill.coupleName?.trim() ? `Booking fee for ${bill.coupleName.trim()}` : 'Booking fee', detail: feeOnHoldWords(bill.amountPhp), payLabel: BILL_SENT_WORDS.held.button };
  const w = BILL_SENT_WORDS[bill.sent];
  return { tone: 'due', headline, detail: w.line, payLabel: w.button };
}

/** The same for Today's row, whose title carries no amount. */
export function sentRowCopy(bill: DueFeeBill, headline: string): FeeDisclosure | null {
  const copy = sentCopy(bill, headline);
  if (!copy || bill.sent === 'held') return copy;
  return { ...copy, detail: `${feePesos(bill.amountPhp)} · ${copy.detail}` };
}

/** The one line that tells a supplier why a booking the couple typed in carries a fee. Null = nothing to say. */
export function feeIntroducedLine(bill: Pick<DueFeeBill, 'introducedOn'>): string | null {
  const d = bill.introducedOn;
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return `Setnayan introduced this couple to you on ${formatDueDate(d)}.`;
}

/**
 * THE DECISION: which of a supplier's due bills does `surface` show?
 *
 * PURE and total — the page passes what it read and gets back what to render,
 * so "a supplier with no pending fee sees none of it" is one assertion over
 * this function rather than three page reads.
 *
 * · `today` / `earnings` — every due bill this shop holds.
 * · `client`             — only the bill for THAT couple's event. A bill with
 *                          no `eventId` appears on neither client page: it
 *                          belongs to no couple, and guessing which would put
 *                          one couple's money on another's page.
 */
export function billsForSurface(
  bills: readonly DueFeeBill[],
  surface: BookingFeeBillSurface,
  ctx: { eventId?: string | null } = {},
): DueFeeBill[] {
  const list = bills.filter((b) => Number.isFinite(b.amountPhp) && b.amountPhp > 0);
  if (surface !== 'client') return list;
  const eventId = ctx.eventId ?? null;
  if (!eventId) return [];
  return list.filter((b) => b.eventId === eventId);
}

/** Sum of what a shop owes Setnayan right now, to the centavo. */
export function totalDuePhp(bills: readonly DueFeeBill[]): number {
  const sum = bills.reduce(
    (acc, b) => acc + (Number.isFinite(b.amountPhp) && b.amountPhp > 0 ? b.amountPhp : 0),
    0,
  );
  return Math.round(sum * 100) / 100;
}

/* ═══════════════════════════════════════════════════════════════════════════
   3 · OVERDUE — WHAT IS ACTUALLY TRUE WHEN THE DATE PASSES
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * How close a bill is to its due date. Day-precision, compared as STRINGS
 * (`YYYY-MM-DD` against `phToday()`) — never via `new Date('2026-09-27')`,
 * which is midnight UTC and therefore the 26th in Manila.
 */
export type FeeDueStage = 'due' | 'soon' | 'last_day' | 'overdue';

/** Days between two `YYYY-MM-DD` strings, `to - from`. Null if either is unparseable. */
function daysBetween(fromYmd: string, toYmd: string): number | null {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/** The escalation stage for one bill. Unknown due date → the plain 'due'. */
export function feeDueStage(dueOn: string | null, todayPh: string): FeeDueStage {
  if (!dueOn) return 'due';
  const days = daysBetween(todayPh, dueOn);
  if (days === null) return 'due';
  if (days < 0) return 'overdue';
  if (days === 0) return 'last_day';
  if (days <= 3) return 'soon';
  return 'due';
}

/**
 * THE OVERDUE SENTENCE — and why it promises what is actually true.
 *
 * ⏳ SINCE 9 DEC 2026 (owner, DECISION_LOG cb0e43d2 #4 + d6c0c64f; migration 20271384044129) the due date is REAL:
 * `booking_fee_due_at` writes `expires_at` = 7 days after the couple's first payment (null until then — "not due
 * yet"), and `booking_fee_shop_overdue` reads it: while any fee is overdue the shop's next yes is refused
 * (`vendorAgreeToLock`, trigger `event_vendors_refuse_yes_while_fee_overdue`). The paragraph below is the 20 Sep
 * measurement, kept as history.
 *
 * 🔑 MEASURED 2026-09-20, NOT ASSUMED. `booking_fee_charges.expires_at` is
 * WRITTEN (`NOW() + INTERVAL '7 days'`) and READ BY NOTHING:
 *   · `cron.job` on production is EMPTY — this repo has no scheduler, by design;
 *   · no TypeScript reads the column (`grep expires_at` over lib/ and app/);
 *   · the only writer of `status = 'expired'` is the AMENDMENT re-derive path
 *     (`booking_fee_rederive_on_amendment`), which supersedes a charge when the
 *     price changes — it is not a deadline;
 *   · access to the BOOKING (is this shop booked at all) comes from
 *     `lock_request_state = 'agreed'` (`lib/vendor-room-access-rule.ts`) and
 *     does not consult the fee at all, ever — that surface is unrelated to
 *     the fee by design (folding it in would punish the couple for their
 *     supplier's unpaid bill).
 *
 * ⇒ RECONCILED 2026-09-20 with `claude/fee-unlocks-the-event`: a SEPARATE
 * question — can this shop reach an unsettled booking's DETAILS and day-of
 * tools — now has a real, flag-gated answer in `eventAccessUnlocked`
 * (`lib/event-access-stage.ts`). `feeEnforcementSentence` there is the ONE
 * place that reads `NEXT_PUBLIC_FEE_UNLOCKS_EVENT` and states the consequence
 * that is true for the CURRENT flag state — off ⇒ "not affected"; on ⇒ the
 * event stays locked until the fee is settled. This module calls it rather
 * than hand-writing the sentence a second time, so the promise here and the
 * gate there cannot drift apart — see `the-fee-finds-the-supplier.test.ts`'s
 * cross-lane tripwire, which fails loudly the day they do.
 */
export function feeDueCopy(
  bill: DueFeeBill,
  todayPh: string,
  /**
   * Is the fee lock enforced? The GATE's own answer — `resolveFeeEnforcement()` (env flag OR
   * `platform_settings.fee_unlocks_event_enforced`), never the env flag alone. Required: no caller may forget it.
   */
  enforced: boolean,
): FeeDisclosure {
  const sent = sentCopy(bill, `Booking fee${bill.sent ? ` · ${BILL_SENT_WORDS[bill.sent].pill.toLowerCase()}` : ''} — ${feePesos(bill.amountPhp)}${bill.coupleName?.trim() ? ` for ${bill.coupleName.trim()}` : ''}`);
  if (sent) return sent;
  if (bill.refused) {
    const copy = feeDueCopy({ ...bill, refused: null }, todayPh, enforced);
    return { ...copy, detail: `${bill.refused} ${copy.detail}` };
  }
  // 💸 A TOP-UP speaks its own three stages (held · due today · overdue — `lib/booking-fee-top-up.ts`).
  if (bill.topUp) return topUpDueCopy(bill, todayPh, enforced);
  if (bill.afterEvent) {
    return {
      tone: 'due',
      headline: `Booking fee — ${feePesos(bill.amountPhp)}${bill.coupleName?.trim() ? ` for ${bill.coupleName.trim()}` : ''}`,
      detail: afterEventLastDay(bill.dueOn),
    };
  }
  const stage = feeDueStage(bill.dueOn, todayPh);
  const who = bill.coupleName?.trim() ? ` for ${bill.coupleName.trim()}` : '';
  const amount = feePesos(bill.amountPhp);
  const by = bill.dueOn ? ` by ${formatDueDate(bill.dueOn)}` : '';
  switch (stage) {
    case 'overdue':
      return {
        tone: 'overdue',
        headline: `Booking fee overdue — ${amount}${who}`,
        // The consequence clause is `feeEnforcementSentence`, handed the SAME
        // answer the lock gate uses (`resolveFeeEnforcement`), so this promise
        // and the actual lock cannot disagree (batch-5 walk F).
        // ⛔ The stop (owner 9 Dec 2026, d6c0c64f (b)) is said beside the lock: an overdue fee refuses the next yes.
        detail:
          `This was due${by ? by.replace(' by ', ' on ') : ''}. ${feeEnforcementSentence({ enforced })} ${OVERDUE_FEE_STOPS_NEW_BOOKINGS} ` +
          'Pay it the same way your couples pay; it clears within 24 hours of our team confirming it.',
      };
    case 'last_day':
      return {
        tone: 'overdue',
        headline: `Booking fee due today — ${amount}${who}`,
        detail:
          'Today is the due date. Pay it the same way your couples pay — it clears within 24 hours of our team confirming it.',
      };
    case 'soon':
      return {
        tone: 'due',
        headline: `Booking fee due${by} — ${amount}${who}`,
        detail:
          'Due in the next few days. Pay it the same way your couples pay — it clears within 24 hours of our team confirming it.',
      };
    case 'due':
      return {
        tone: 'due',
        // ⏳ No due date yet = the couple has not paid yet (owner 9 Dec 2026: due 7 days after their first payment), so
        // the headline does not say "due"; the detail says when it will be.
        headline: bill.dueOn ? `Booking fee due${by} — ${amount}${who}` : `Booking fee — ${amount}${who}`,
        detail:
          `${BOOKING_FEE_CHARGED_WHEN} Pay it the same way your couples pay — it clears within 24 hours of our team confirming it.`,
      };
  }
}

/** 🤝 What the last day means on a booking registered after the event — said before the yes and again on the bill. */
export function afterEventLastDay(dueOn: string | null): string {
  return `${dueOn ? `Last day to pay: ${formatDueDate(dueOn)}. ` : ''}Your shop is listed on the event once this is paid. If it is not paid by then, it closes and you owe nothing.`;
}

/**
 * 💸 THE TOP-UP'S WORDS (owner 2026-11-12). Before the event day it is HELD — said as the fee growing, with the day it
 * is due and "Settle early" on the door (rule 2); on the event day "Due today", still nothing locked (rule 1); from
 * the day after it is overdue, and the consequence clause is the SAME `feeEnforcementSentence` every overdue bill uses.
 */
function topUpDueCopy(bill: DueFeeBill, todayPh: string, enforced: boolean): FeeDisclosure {
  const stage = topUpStage(bill.dueOn, todayPh);
  const who = bill.coupleName?.trim() ? ` for ${bill.coupleName.trim()}` : '';
  switch (stage) {
    case 'held':
      return {
        tone: 'due',
        headline: `${TOP_UP_WORDS.grows(bill.amountPhp, bill.dueOn)}${who}`,
        detail: TOP_UP_WORDS.heldDetail,
        payLabel: TOP_UP_WORDS.settleEarly,
      };
    case 'due_today':
      return {
        tone: 'due',
        headline: `${TOP_UP_WORDS.dueTodayHeadline(bill.amountPhp)}${who}`,
        detail: TOP_UP_WORDS.dueTodayDetail,
        payLabel: TOP_UP_WORDS.settle,
      };
    case 'overdue':
      return {
        tone: 'overdue',
        headline: `${TOP_UP_WORDS.overdueHeadline(bill.amountPhp)}${who}`,
        detail:
          `This was due${bill.dueOn ? ` on ${formatDueDate(bill.dueOn)}` : ''}, the event day. ${feeEnforcementSentence({ enforced })} ` +
          'Pay it the same way your couples pay; it clears within 24 hours of our team confirming it.',
        payLabel: TOP_UP_WORDS.settle,
      };
  }
}

/**
 * `2026-09-27` → `Sep 27, 2026`. Unparseable input comes back untouched.
 *
 * ⚠ ICU-FREE ON PURPOSE. `lib/format-date.ts` documents at length why `en-PH`
 * through `Intl` is not a fixed point — its short-date pattern depends on the
 * CLDR data compiled into the running Node, so the same due date can render
 * differently on this Mac and on the CI runner. `monthDay` is that file's
 * hand-built, measured replacement; the year is appended here.
 */
export function formatDueDate(ymd: string): string {
  const md = monthDay(ymd);
  const year = /^(\d{4})-\d{2}-\d{2}$/.exec(ymd)?.[1];
  return md && year ? `${md}, ${year}` : ymd;
}

/**
 * The in-app + email notification copy for one due bill.
 *
 * Replaces `bookingFeeNotificationCopy`'s peso-rounded title (see `feePesos`)
 * and carries the due date, which the old copy never named.
 */
export function bookingFeeNoticeCopy(bill: DueFeeBill): { title: string; body: string } {
  const who = bill.coupleName?.trim() ? ` for ${bill.coupleName.trim()}` : '';
  const by = bill.afterEvent ? ` ${afterEventLastDay(bill.dueOn)}` : bill.dueOn ? ` It is due ${formatDueDate(bill.dueOn)}.` : '';
  return {
    title: `${bill.afterEvent ? 'Booking fee' : 'Booking fee due'} — ${feePesos(bill.amountPhp)}`,
    body:
      `Your ${feePesos(bill.amountPhp)} Setnayan booking fee${who} is ready to pay.${by} ` +
      'Pay it by QR or transfer to our receiving accounts — it clears once our team confirms your payment (within 24 hours).',
  };
}

/**
 * 💳 RW-43 (walk 13 Nov 2026): the forecast beside Agree, with the Setnayan gift the accepted quote carries — the fee,
 * the gift and the one bill they make, said BEFORE the press. Pure; the amounts are whole centavos.
 */
export function withGiftOnTheBill(forecast: FeeDisclosure, feeCentavos: number, giftCentavos: number): FeeDisclosure {
  const php = (c: number) => feePesos(c / 100);
  return {
    ...forecast,
    detail:
      `${forecast.detail} This quote includes your Setnayan gift for your couple, so agreeing bills you ` +
      `${php(feeCentavos)} booking fee + ${php(giftCentavos)} gift = ${php(feeCentavos + giftCentavos)}.`,
  };
}
