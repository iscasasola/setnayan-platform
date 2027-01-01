/**
 * THE BOOKING FEE UNLOCKS THE EVENT — the one pure rule, with no database and
 * no `server-only`, so it can be executed by a test instead of described.
 *
 * ── THE OWNER'S RULING (verbatim, 2026-09-20) ───────────────────────────────
 * "when they pay the booking fee, that is when we unlock the rest of the
 *  controls for that event.
 *   1. the access to full details and actual updates of the event
 *   2. the request to access features
 *   3. their papic service for that event
 *   4. the event hub access
 *   5. the portfolio for that event
 *   6. the being part of the story for that event
 *   7. and whatever functions should only work after the booking fee has been
 *      made."
 *
 * and, the same day, narrowing what "before" means:
 *
 * "initially, they get information they only need to create a quotation for
 *  free. but the rest of access only begins after the booking fee."
 *
 * ── THREE STAGES PER (SHOP × EVENT) ─────────────────────────────────────────
 *   1 · `quoting`        — everything a supplier needs to PRICE the job and
 *                          nothing else: event type, date, the AREA, guest
 *                          count, the service asked for, the couple's
 *                          preferences, the budget band.
 *   2 · `booked_fee_due` — the shop said yes and the fee is not settled. The
 *                          same FIELDS as stage 1, plus three surfaces that
 *                          are ALWAYS open (see `ALWAYS_OPEN_SURFACES`).
 *   3 · `unlocked`       — the fee is settled (PAID **or** WAIVED). Everything.
 *
 * 🔑 "SETTLED" IS PAID **OR** WAIVED. A free-5 booking mints a
 * `booking_fee_charges` row with `status = 'waived_free5'` and NO order — the
 * supplier owes nothing and must unlock exactly like a supplier who paid.
 * Reading "settled" as `status = 'paid'` alone would lock every supplier's
 * first five bookings out of their own weddings, which is the opposite of the
 * ruling. `waived_import` (a booking the supplier brought themselves) is the
 * same: nothing owed, nothing withheld.
 *
 * ── PER EVENT VENDOR, NEVER PER SHOP ────────────────────────────────────────
 * `booking_fee_charges` is keyed on (vendor_profile_id, event_id) through its
 * ledger. An unsettled fee on event A says NOTHING about event B, and this
 * module never sees a shop-wide input — only one event's charge at a time.
 *
 * ── FAIL OPEN, ALWAYS ───────────────────────────────────────────────────────
 * 🚨 A read that FAILED is not a fee that is owed. `{ kind: 'unreadable' }`
 * unlocks, and the caller logs it. The whole class this repo keeps paying for
 * is a failure that renders identically to a real state; locking a supplier
 * out of a wedding they are shooting tomorrow because one SELECT was refused
 * would be that class with money on top.
 * For the same reason the LOCK is an allowlist, not a denylist: only the three
 * statuses that provably mean "money is owed" (`pending` · `failed` ·
 * `expired`) lock. A status nobody has seen before unlocks.
 *
 * ── WHAT THIS MODULE IS NOT ─────────────────────────────────────────────────
 * ⛔ It never decides WHETHER a shop is booked. That answer is
 * `admitRoomBookings` in `lib/vendor-room-access-rule.ts` and it is unchanged —
 * its three arms (schedule pool · lock agreed · claimed Locked QR) still say
 * who is booked. This is a FOURTH question asked of an already-booked shop,
 * and it is deliberately NOT folded into that function because
 * `fetchVendorRoomEvents` also answers COUPLE-side and GUEST-side questions
 * (`lib/guest-song-request.ts` asks it whether the band is booked before a
 * guest may request a song). Folding a supplier's unpaid bill into "is this
 * band booked" would punish the couple for their supplier's debt — the one
 * thing the ruling must never do.
 * ⛔ It never decides WHEN a charge opens, or how much it is. That is
 * `booking_fee_open_lock_charge` + `collectBookingFeeAtLock`, untouched.
 */

import { BILL_SENT_WORDS, type BillSent } from '@/lib/payment-so-far';
import { PLACE_CATEGORIES } from '@/lib/event-venues';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import { TOP_UP_CHARGE_KIND, TOP_UP_WORDS, topUpIsHeld } from '@/lib/booking-fee-top-up';
import { formatPhp } from './php';

/** The flag. OFF by default: with it off, every stage resolves to `unlocked`. */
export function isFeeUnlocksEventEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_FEE_UNLOCKS_EVENT;
  return v === 'true' || v === '1' || v === 'TRUE';
}

/**
 * IS THE GATE ENFORCED? — the whole rule, as one expression, with no `process`
 * and no database, so a test can execute every state instead of describing it.
 *
 * Two switches, and they are NOT symmetric:
 *
 *   • `envFlag`        — `NEXT_PUBLIC_FEE_UNLOCKS_EVENT`. Narrows the SCREEN.
 *                        SQL cannot read it (#5738 shipped it OFF).
 *   • `platformSwitch` — `platform_settings.fee_unlocks_event_enforced`, read by
 *                        the app AND by `public.vendor_event_fee_gate_stage`
 *                        (migration 20271236283573). Narrows BOTH.
 *
 * 🔑 THE INVARIANT: `platformSwitch === true` ⇒ this returns TRUE. That is what
 * makes DATABASE-ENFORCING ⇒ APP-ENFORCING, and it is the only direction that
 * matters. The reverse asymmetry (env on, column off) is safe: the page hides a
 * field the RPC would still answer with, which is exactly the state #5738
 * shipped. The forbidden state — the database withholding a field the page
 * believes it is drawing — cannot be produced by any pair of inputs here.
 *
 * An UNREADABLE switch is `null`: not enforced, the same fail-open direction the
 * rest of this module takes.
 */
export function feeEnforcementFromSources(args: {
  envFlag: boolean;
  platformSwitch: boolean | null;
}): boolean {
  return args.envFlag || args.platformSwitch === true;
}

/**
 * What the fee read found for ONE (shop × event).
 *
 * `none` and `unreadable` are deliberately DIFFERENT values. Both unlock, but
 * they are not the same fact and a caller that cannot tell them apart cannot
 * log the one that matters.
 */
export type BookingFeeChargeFacts =
  | { kind: 'none' }
  | { kind: 'unreadable' }
  | {
      kind: 'charge';
      status: string;
      /** What the supplier owes, in pesos. 0 for a waived charge. */
      amountPhp: number;
      /** `booking_fee_charges.expires_at` — the due date, or null. */
      dueAt: string | null;
      /** The `orders` row that bills it, when one exists (waived charges have none). */
      orderId: string | null;
      /** That order's `reference_code`, so the lock's Pay opens the fee's own pay page (plan #8939 § 8 item 1). */
      referenceCode?: string | null;
      /** What was already sent for that order (`billSent`): the lock then asks for no money. */
      sent?: BillSent | null;
      /**
       * `booking_fee_charges.kind` — `amendment_delta` is a TOP-UP (owner 2026-11-12): HELD, not owed, through its
       * due day (the event day). Absent → read as an ordinary charge, exactly as before.
       */
      chargeKind?: string | null;
    };

/**
 * The only three statuses that LOCK. Everything else — including a status this
 * code has never seen — unlocks. See "fail open" in the header.
 *
 * `pending`  = billed, not yet paid.
 * `failed`   = a payment attempt that did not clear; still owed.
 * `expired`  = the window closed unpaid; still owed.
 */
export const FEE_UNSETTLED_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'failed',
  'expired',
]);

/**
 * The statuses that mean nothing is owed. Kept as an exported set so a test can
 * assert `waived_free5` is in it — the single most load-bearing member, because
 * it is EVERY supplier's first five bookings.
 */
export const FEE_SETTLED_STATUSES: ReadonlySet<string> = new Set([
  'paid',
  'waived_free5',
  'waived_import',
  // A free-fee window waived it (2026-09-22). It belongs here for the same
  // reason the two above do: nothing is owed, so nothing may be locked. This is
  // the whole point of the window — the owner asked for it in one breath with
  // the lock: "if we make booking fee for free for a specific time … they can
  // access what the booking fee locks."
  'waived_promo',
  // The launch offer waived it (owner 2026-10-08 / 2026-10-12 #3–#6). Settled
  // at the instant it is made — nothing is owed, so nothing may be locked.
  'waived_launch',
]);

/**
 * Statuses that belong to a booking that ENDED — `cancelled_unbilled` (owner
 * 2026-10-12 #9: a booking cancelled before its event lets its unpaid fee
 * expire unbilled). Such a row says nothing about the booking in front of us:
 * it is read as NO charge, never as a settled one — a couple who cancels and
 * re-books the same shop must not hand it the event on the old row.
 * `carried_over` (owner 2026-12-09, 6) is the same booking-that-ended, with its paid fee moved to the shop's next one.
 */
export const FEE_VOID_STATUSES: ReadonlySet<string> = new Set(['cancelled_unbilled', 'carried_over']);

export type EventAccessReason =
  | 'flag_off'
  | 'settled'
  /**
   * No charge exists. Since 2026-10-12 (owner #1, "no handshake, no access")
   * this LOCKS a booked shop while minting is on — the fee is made at the yes,
   * so a booked shop with no charge has had no handshake.
   */
  | 'no_charge'
  | 'fee_unreadable'
  /**
   * 💸 A TOP-UP that is HELD (owner 2026-11-12 rules 1 + 4): the booked quote rose, the fee grew, and the top-up is
   * due on the event day — before the day after, it locks nothing. SQL twin: `booking_fee_top_up_is_held`.
   */
  | 'top_up_held'
  | 'fee_due';

export type EventAccessDecision = {
  unlocked: boolean;
  reason: EventAccessReason;
  /** Present only when `unlocked === false` — what the locked screen must say. */
  owed: {
    amountPhp: number;
    dueAt: string | null;
    orderId: string | null;
    referenceCode?: string | null;
    sent?: BillSent | null;
    topUp?: boolean;
  } | null;
};

/**
 * THE RULE. Given one event's fee charge, is the rest of that event unlocked
 * for this shop?
 *
 * `enforced` is the flag, passed in rather than read here so a test can execute
 * both sides of it without touching `process.env`. It defaults to the live flag
 * for callers that just want the answer.
 */
export function eventAccessUnlocked(args: {
  charge: BookingFeeChargeFacts;
  enforced?: boolean;
  /**
   * Is the fee being MADE at all (`NEXT_PUBLIC_BOOKING_FEE_ENABLED`)? Passed in
   * for the same reason `enforced` is. With minting off no charge can ever
   * exist, so "no charge" cannot mean "no handshake" — it unlocks, exactly as
   * before 2026-10-12, rather than locking every booked shop with nothing to
   * pay.
   */
  feeMinting?: boolean;
  /** Manila's `YYYY-MM-DD` — when a top-up stops being held. Passed in so a test pins the day; defaults to now. */
  todayPh?: string;
}): EventAccessDecision {
  const enforced = args.enforced ?? isFeeUnlocksEventEnabled();
  // Flag off ⇒ byte-identical to today. Nothing below this line runs.
  if (!enforced) return { unlocked: true, reason: 'flag_off', owed: null };

  const charge = args.charge;
  // 🚨 A refused read unlocks. See the header.
  if (charge.kind === 'unreadable') {
    return { unlocked: true, reason: 'fee_unreadable', owed: null };
  }
  // ⚖ NO HANDSHAKE, NO ACCESS (owner 2026-10-07; 2026-10-12 #1 — the fee is
  // made at the supplier's yes). A booked shop holding no charge never said a
  // yes that made one, so the event waits. `owed` is null: there is no bill to
  // pay, and the locked screen says what is actually missing instead.
  // (A void row — a former booking's — is the same as none.)
  if (charge.kind === 'none' || FEE_VOID_STATUSES.has(charge.status)) {
    const minting = args.feeMinting ?? isBookingFeeEnabled();
    return minting
      ? { unlocked: false, reason: 'no_charge', owed: null }
      : { unlocked: true, reason: 'no_charge', owed: null };
  }
  if (!FEE_UNSETTLED_STATUSES.has(charge.status)) {
    return { unlocked: true, reason: 'settled', owed: null };
  }
  // 💸 HELD, NOT OWED (owner 2026-11-12): a top-up locks nothing through the event day.
  const topUp = charge.chargeKind === TOP_UP_CHARGE_KIND;
  if (
    topUp &&
    topUpIsHeld({ kind: charge.chargeKind, status: charge.status, dueAt: charge.dueAt }, args.todayPh ?? manilaYmdNow())
  ) {
    return { unlocked: true, reason: 'top_up_held', owed: null };
  }
  return {
    unlocked: false,
    reason: 'fee_due',
    owed: {
      amountPhp: charge.amountPhp,
      dueAt: charge.dueAt,
      orderId: charge.orderId,
      ...(charge.referenceCode ? { referenceCode: charge.referenceCode } : {}),
      ...(charge.sent ? { sent: charge.sent } : {}),
      ...(topUp ? { topUp: true } : {}),
    },
  };
}

export type EventAccessStage = 'quoting' | 'booked_fee_due' | 'unlocked';

/**
 * The stage this (shop × event) is at.
 *
 * `booked` is TODAY'S answer, unchanged — `admitRoomBookings`' three arms, or
 * the brief's `stage === 'booked'`. This function only adds the fee question on
 * top of it.
 */
export function resolveEventAccessStage(args: {
  booked: boolean;
  charge: BookingFeeChargeFacts;
  enforced?: boolean;
  feeMinting?: boolean;
}): { stage: EventAccessStage; access: EventAccessDecision } {
  const enforced = args.enforced ?? isFeeUnlocksEventEnabled();
  const access = eventAccessUnlocked({
    charge: args.charge,
    enforced,
    feeMinting: args.feeMinting,
  });
  // Flag off ⇒ 'unlocked' for everyone, so `redactBriefForStage` is a no-op and
  // behaviour is byte-identical to today. This is the ONLY place that decides
  // it; no caller re-reads the flag to second-guess the stage.
  if (!enforced) return { stage: 'unlocked', access };
  // A shop that is not booked and holds no charge is only QUOTING — nothing is
  // owed and nothing beyond a quote is theirs (the SQL twin answers the same).
  if (!access.unlocked && access.reason === 'no_charge' && !args.booked) {
    return { stage: 'quoting', access };
  }
  if (!access.unlocked) return { stage: 'booked_fee_due', access };
  // Unlocked while enforced: settled, no charge, or unreadable. A shop that is
  // not booked at all is still only quoting — nothing is owed yet, and nothing
  // beyond a quote is theirs yet either.
  return { stage: args.booked ? 'unlocked' : 'quoting', access };
}

// ───────────────────────────────────────────────────────────────────────────
// THE FIELD POLICY — which brief fields each stage may see
// ───────────────────────────────────────────────────────────────────────────

/**
 * ⚖ OWNER-OPEN #1 — the budget band while quoting.
 *
 * RECOMMENDATION: `true` (shown). A supplier who cannot see the band quotes
 * blind, which is how a ₱40,000 couple gets a ₱120,000 quote and neither side
 * hears from the other again. The band is already a ₱5,000-quantized RANGE
 * behind the couple's own `share_budget_band` opt-in — the exact figure is
 * never recoverable from it — so showing it discloses a preference, not a
 * number.
 *
 * FLIP THIS ONE LINE to `false` to hold it back to stage 3.
 */
export const SHOW_BUDGET_BAND_WHILE_QUOTING = true;

/**
 * ⚖ OWNER-OPEN #2 — the venue while quoting.
 *
 * RECOMMENDATION: `'area_only'`. A supplier prices travel, call time and crew
 * from the AREA (`events.region`), which they keep at every stage. The exact
 * venue name and street address are what a supplier would need to contact the
 * venue directly and take the booking off-platform — the one disclosure that
 * costs us the booking fee the ruling exists to collect.
 *
 * FLIP THIS ONE LINE to `'full'` to hand the exact venue over while quoting.
 */
export const VENUE_WHILE_QUOTING: 'area_only' | 'full' = 'area_only';

/**
 * The three surfaces that stay open at EVERY stage, owner-framed: a locked
 * supplier must always be able to TALK and to PAY.
 *
 *   • the conversation with the couple            — /vendor-dashboard/messages/*
 *   • that booking's own money page               — the Quote & Payments tab
 *   • the booking-fee payment screen              — /vendor-dashboard/booking-fees/*
 *
 * Exported as strings so a guard can assert each one is never wrapped in the
 * gate, rather than a reviewer having to remember.
 */
export const ALWAYS_OPEN_SURFACES = {
  conversation: '/vendor-dashboard/messages',
  bookingMoney: 'tab=quote',
  feePayment: '/vendor-dashboard/booking-fees',
} as const;

/**
 * The brief keys stage 3 alone may see. Every one of them is an operating
 * detail — where to be, when, for how many plates, in which seat — not a
 * pricing input.
 */
export const STAGE_THREE_ONLY_BRIEF_FIELDS = [
  'venue', // event.venue_name + event.venue_address (see VENUE_WHILE_QUOTING)
  'dietary',
  'timeline',
  'seat_plan',
  'monogram',
] as const;

export type WithheldBriefField = (typeof STAGE_THREE_ONLY_BRIEF_FIELDS)[number];

/** The subset of the brief this module touches. Structural, so every caller fits. */
export type RedactableBrief = {
  event?: {
    venue_name?: string | null;
    venue_address?: string | null;
    [k: string]: unknown;
  } | null;
  dietary?: unknown;
  timeline?: unknown;
  seat_plan?: unknown;
  monogram?: unknown;
  /** The other suppliers booked here, `{ vendor_name, category }`; the key is absent before this shop is booked. */
  vendor_roster?: unknown;
  budget_band?: unknown;
  /**
   * WHAT THE DATABASE ALREADY TOOK. Since migration 20271236283573
   * `get_vendor_event_brief` enforces this same field rule itself — a supplier
   * calling the RPC straight from their own session no longer reads what the
   * page hides — and names what it withheld in this key. ABSENT whenever SQL
   * narrowed nothing, so an unenforced payload is byte-identical to before.
   */
  withheld?: unknown;
  [k: string]: unknown;
};

/**
 * THE FIELDS THE DATABASE SAYS IT TOOK, read back off the payload.
 *
 * 🔑 THIS IS NOT DECORATION, IT IS THE MEASUREMENT REACHING THE RENDER. By the
 * time a SQL-narrowed payload arrives here its venue, dietary, timeline, seat
 * plan and monogram are ALREADY null — so recomputing `withheld` from their
 * presence finds nothing missing, hands the screen an empty list, and
 * `feeLockCopy` falls back to "the rest of this event" instead of naming the
 * exact venue, the meal counts and the day-of timeline. The narrowing must
 * announce itself, and this is where the announcement is heard.
 *
 * Unknown strings are dropped rather than trusted: the list is intersected with
 * `STAGE_THREE_ONLY_BRIEF_FIELDS`, which also fixes the ORDER, so the two
 * sources cannot produce two different sentences for one redaction.
 */
export function withheldFromPayload(brief: RedactableBrief): WithheldBriefField[] {
  const raw = brief.withheld;
  if (!Array.isArray(raw)) return [];
  return STAGE_THREE_ONLY_BRIEF_FIELDS.filter((f) => raw.includes(f));
}

/**
 * THE PAYLOAD OVERRIDES THE FLAG READ.
 *
 * 🚨 The one state that must never render: the database narrowed the brief while
 * this process thinks the stage is `'unlocked'`. The page would draw the booked
 * layout over NULLs — a wedding with no venue, no meals and no timeline, shown
 * to a supplier as if that were the truth. The same
 * failure-that-looks-like-emptiness class this repo keeps paying for, with the
 * twist that the emptiness is OUR OWN redaction.
 *
 * `platform_settings.fee_unlocks_event_enforced` is read by BOTH halves
 * (`resolveFeeEnforcement` in `lib/vendor-event-fee-access.server.ts` ORs it
 * with the env flag), so database-enforcing already implies app-enforcing and
 * this should be unreachable. It exists because "should be unreachable" is a
 * belief and `withheld` is evidence: if the payload says fields were taken, the
 * screen says so too, whatever the flag read returned.
 */
export function reconcileStageWithPayload(
  stage: EventAccessStage,
  brief: RedactableBrief,
): EventAccessStage {
  if (stage !== 'unlocked') return stage;
  return withheldFromPayload(brief).length > 0 ? 'booked_fee_due' : 'unlocked';
}

/**
 * Narrow a brief to what its stage may see, and SAY WHAT WAS TAKEN.
 *
 * 🔑 `withheld` IS NOT OPTIONAL DECORATION. Every redaction here is
 * shape-preserving — an empty timeline, a null dietary, a zeroed seat plan —
 * because the render must not crash. That means a withheld field looks EXACTLY
 * like a wedding with nothing planned yet, which is the failure this repo keeps
 * paying for. The caller MUST render `withheld` (see `EventLockedByFee`); a
 * screen that redacts silently is a screen that lies.
 */
export function redactBriefForStage<T extends RedactableBrief>(
  brief: T,
  stage: EventAccessStage,
): { brief: T; withheld: WithheldBriefField[] } {
  // What SQL already took (empty unless migration 20271236283573's switch is on).
  const fromSql = withheldFromPayload(brief);
  if (stage === 'unlocked') return { brief, withheld: fromSql };

  const withheld: WithheldBriefField[] = [];
  const out: RedactableBrief = { ...brief };

  if (VENUE_WHILE_QUOTING === 'area_only') {
    const ev = (brief.event ?? null) as RedactableBrief['event'];
    if (ev && (ev.venue_name != null || ev.venue_address != null)) withheld.push('venue');
    // `region` and `ceremony_type` survive — the AREA is a stage-1 field.
    out.event = ev ? { ...ev, venue_name: null, venue_address: null } : ev;
    // The supplier list follows the same stage: a supplier booked as the event's place keeps its row, without its name.
    if (Array.isArray(out.vendor_roster)) {
      const isPlace = (r: unknown) => (PLACE_CATEGORIES as readonly unknown[]).includes((r as { category?: unknown } | null)?.category) && (r as { vendor_name?: unknown }).vendor_name != null;
      if (out.vendor_roster.some(isPlace) && !withheld.includes('venue')) withheld.push('venue');
      out.vendor_roster = out.vendor_roster.map((r) => (isPlace(r) ? { ...(r as object), vendor_name: null } : r));
    }
  }

  if (out.dietary != null) withheld.push('dietary');
  out.dietary = null;

  if (Array.isArray(out.timeline) && out.timeline.length > 0) withheld.push('timeline');
  out.timeline = [];

  const seat = out.seat_plan as { table_count?: number; assigned_guests?: number } | null;
  if (seat && ((seat.table_count ?? 0) > 0 || (seat.assigned_guests ?? 0) > 0)) {
    withheld.push('seat_plan');
  }
  out.seat_plan = { published: false, published_at: null, table_count: 0, assigned_guests: 0 };

  const mono = out.monogram as Record<string, unknown> | null;
  if (mono && Object.values(mono).some((v) => v != null && v !== '')) withheld.push('monogram');
  out.monogram = {
    text: null,
    color: null,
    font_key: null,
    frame_key: null,
    custom_svg: null,
  };

  if (!SHOW_BUDGET_BAND_WHILE_QUOTING) out.budget_band = null;

  // The UNION of what this function took and what SQL had already taken, in
  // `STAGE_THREE_ONLY_BRIEF_FIELDS` order. Either half alone is a screen that
  // under-reports: SQL narrowed first, so the checks above see nulls and find
  // nothing; and SQL narrows nothing at all while the switch is off.
  const seen = new Set<WithheldBriefField>([...fromSql, ...withheld]);
  return { brief: out as T, withheld: STAGE_THREE_ONLY_BRIEF_FIELDS.filter((f) => seen.has(f)) };
}

/**
 * The mount marker for the locked panel. A STRING, not a line number, so the
 * mount guard counts occurrences of something greppable that cannot drift.
 */
export const VENDOR_FEE_LOCK_TESTID = 'vendor-fee-lock';

/** What each withheld field is CALLED on screen. One place, so two screens agree. */
export const WITHHELD_FIELD_LABEL: Record<WithheldBriefField, string> = {
  venue: 'the exact venue and address',
  dietary: 'meal counts',
  timeline: 'the day-of timeline',
  seat_plan: 'the seat plan',
  monogram: 'the couple’s monogram',
};


/**
 * WHAT AN UNPAID BOOKING FEE ACTUALLY COSTS THE SUPPLIER — ONE SENTENCE,
 * DERIVED FROM THE FLAG, NEVER HAND-WRITTEN TWICE.
 *
 * ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
 * PR #5737 (`lib/booking-fee-disclosure.ts`) ships escalating due/overdue copy
 * whose overdue line currently reads *"Your booking is not affected and your
 * couple sees nothing about it"*, and a guard that FORBIDS the words `cancel`,
 * `suspend`, `lose access`, `hidden from`… Both were correct when written and
 * were MEASURED: nothing read `expires_at`, `cron.job` is empty, and access came
 * from `lock_request_state = 'agreed'` alone.
 *
 * This PR makes that premise conditional. With `NEXT_PUBLIC_FEE_UNLOCKS_EVENT`
 * on, an unsettled fee DOES withhold the event's details and day-of tools — so
 * "your booking is not affected" becomes a sentence that is technically true
 * (the booking is not cancelled) and misleading (the tools are locked).
 *
 * 🔑 TWO STATES, ONE SOURCE. The sentence is COMPUTED from the same flag the
 * gate reads, so the copy cannot disagree with the behaviour. A hand-written
 * pair would need somebody to remember to switch both on the day the flag is
 * flipped, and that is the day nobody is reading this file.
 *
 * 🔑 AND THE GUARD MUST ASSERT THE PROPERTY, NOT BAN A PHRASING. A word ban
 * fails in both directions — it misses a reword ("your event closes up") and it
 * convicts the honest sentence below the moment enforcement is real. The
 * replacement assertion is: *the copy states the consequence that is true for
 * the CURRENT flag state, and never asserts its opposite.* Both states are
 * executed in `event-access-stage.test.ts`.
 *
 * ✏️ RECONCILED 2026-09-20. #5737's guard used to pin the absence of
 * `booking_fee` in `lib/vendor-room-access-rule.ts` as its proof that access
 * ignores the fee — the wrong cell, since that file is deliberately untouched
 * (folding the fee into `admitRoomBookings` would reach the COUPLE — see this
 * module's header) while the real, flag-gated consequence lives HERE. That
 * assertion in `lib/the-fee-finds-the-supplier.test.ts` now calls
 * `eventAccessUnlocked` directly instead, and `feeDueCopy`
 * (`lib/booking-fee-disclosure.ts`) calls THIS function rather than
 * hand-writing the sentence — one cross-lane tripwire in that same file checks
 * the two can never drift apart again.
 */
export function feeEnforcementSentence(opts: { enforced: boolean }): string {
  // 🔴 REQUIRED, NO DEFAULT (batch-5 walk F, 2026-10-14). The default used to be the env flag ALONE — unset in
  // production while `platform_settings.fee_unlocks_event_enforced` = TRUE locks the event — so suppliers read
  // "not affected" while locked. The caller passes the GATE's own answer (`resolveFeeEnforcement`).
  const enforced = opts.enforced;
  if (!enforced) {
    // Measured, not assumed: nothing reads `expires_at`, there is no scheduler,
    // and access is `lock_request_state = 'agreed'` alone. Nothing happens.
    return (
      'Your booking is not affected and your couple sees nothing about it — but it is money ' +
      'Setnayan is still waiting on.'
    );
  }
  return (
    'Your booking stands and your couple sees nothing about it — but this event’s details and ' +
    'day-of tools stay locked until the fee is settled. Your conversation with the couple, this ' +
    'booking’s money page and this fee screen stay open.'
  );
}

/**
 * 🔒 THE LOCK'S WORDS AS ROWS (owner 9 Dec 2026, DECISION_LOG cb0e43d2; plan #8939 § 8 item 5, drawing E). A billed lock
 * leads with what is LEFT ("One step left"), one amount and one button straight to the fee's pay page, then a plain list
 * of what opens when it is paid, then one line of what is open now. `detail` keeps the whole sentence (with the one
 * consequence sentence, `feeEnforcementSentence`) for the screens that draw a single line.
 */
export type FeeLockCopy = {
  headline: string;
  detail: string;
  cta: string | null;
  /** The one line under the headline on a billed lock (drawing E). */
  lead?: string;
  /** The fee, as the bill says it (formatted by `lib/php.ts`). */
  amountLine?: string;
  /** What opens when it is paid — the withheld fields, one per row, then the day-of screen. */
  opens?: readonly string[];
  /** What is open now (`ALWAYS_OPEN_SURFACES`, in words). */
  openNow?: string;
};

/** Drawing E, word for word, after the 9 Dec ruling (decision 4: the couple hears the yes at once). */
export const FEE_LOCK_WORDS = {
  headline: 'One step left',
  lead: 'You took this booking. Your couple has been told.',
  opensTitle: 'Opens when paid',
  dayOf: 'Your day-of screen',
  openNow: 'Open now: your chat with the couple and this booking’s money page.',
} as const;

/**
 * The words on a locked screen. Never a blank page, never a 404, never a silent
 * empty state — the amount, the due date, and the way to pay it.
 */
export function feeLockCopy(args: {
  stage: EventAccessStage;
  owed: EventAccessDecision['owed'];
  withheld: readonly WithheldBriefField[];
  /** Why it is locked. `no_charge` has no bill, so it asks for no payment. */
  reason?: EventAccessReason;
}): FeeLockCopy {
  const list = args.withheld.map((f) => WITHHELD_FIELD_LABEL[f]);
  const listed =
    list.length === 0
      ? 'the rest of this event'
      : list.length === 1
        ? list[0]!
        : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]!}`;

  if (args.stage === 'quoting') {
    return {
      headline: 'Quote first — the rest opens when the booking fee is settled',
      detail: `You have everything you need to price this job. ${
        listed.charAt(0).toUpperCase() + listed.slice(1)
      } opens once this booking is confirmed and the Setnayan booking fee is settled.`,
      cta: null,
    };
  }

  // ⚖ NO HANDSHAKE YET (2026-10-12). There is no bill to pay, so "Pay ₱X"
  // would be a button to nowhere — and "your booking fee" a fee that does not
  // exist yet. Say what is actually missing: the yes on Setnayan that makes it.
  if (args.reason === 'no_charge' && !args.owed) {
    return {
      headline: 'This booking is not confirmed on Setnayan yet',
      detail: `${
        listed.charAt(0).toUpperCase() + listed.slice(1)
      } — and this event’s day-of tools — open once you accept this booking on Setnayan and its booking fee is settled. Your conversation with the couple stays open.`,
      cta: null,
    };
  }

  // Something was already sent: the lock stays until it is checked, and it says so instead of asking to pay.
  if (args.owed?.sent) {
    const w = BILL_SENT_WORDS[args.owed.sent];
    return {
      headline: args.owed.sent === 'checking' ? 'We’re checking your payment' : FEE_LOCK_WORDS.headline,
      lead: w.line,
      amountLine: `Booking fee ${formatPhp(args.owed.amountPhp)}`,
      opens: [...list.map((l) => l.charAt(0).toUpperCase() + l.slice(1)), FEE_LOCK_WORDS.dayOf],
      openNow: FEE_LOCK_WORDS.openNow,
      detail: w.line,
      cta: w.button,
    };
  }

  // 💸 An OVERDUE TOP-UP (owner 2026-11-12): the prototype's words — "Settle ₱X booking fee to open this".
  if (args.owed?.topUp) {
    return {
      headline: TOP_UP_WORDS.pageGated(args.owed.amountPhp),
      detail: `Your quote rose, and the booking fee top-up was due on the event day${
        args.owed.dueAt ? ` (${formatDue(args.owed.dueAt)})` : ''
      }. ${listed.charAt(0).toUpperCase() + listed.slice(1)} — and this event’s day-of tools — open the moment it is settled. ${feeEnforcementSentence(
        { enforced: true },
      )}`,
      cta: 'Settle the top-up',
    };
  }

  const amount = args.owed ? formatPhp(args.owed.amountPhp) : null;
  const due = args.owed?.dueAt ? ` Due ${formatDue(args.owed.dueAt)}.` : '';
  const opens = [...list.map((l) => l.charAt(0).toUpperCase() + l.slice(1)), FEE_LOCK_WORDS.dayOf];
  return {
    headline: FEE_LOCK_WORDS.headline,
    lead: `${FEE_LOCK_WORDS.lead}${due}`,
    amountLine: amount ? `Booking fee ${amount}` : undefined,
    opens,
    openNow: FEE_LOCK_WORDS.openNow,
    // 🔑 THE SAME SENTENCE THE DUE/OVERDUE COPY USES. This screen only renders
    // when the gate is enforced, so it asks for that state explicitly — the
    // function is the one source, not a second hand-written version of it.
    detail: `${
      listed.charAt(0).toUpperCase() + listed.slice(1)
    } — and this event’s day-of tools — open the moment your Setnayan booking fee is settled.${due} ${feeEnforcementSentence(
      { enforced: true },
    )}`,
    cta: amount ? `Pay ${amount}` : 'Pay the booking fee',
  };
}

/** `YYYY-MM-DD` or an ISO timestamp → "5 October 2026", in Manila. */
function formatDue(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(d);
}

/** Manila's calendar day now, `YYYY-MM-DD` ('en-CA' formats ISO; the zone pins the day boundary). */
function manilaYmdNow(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}
