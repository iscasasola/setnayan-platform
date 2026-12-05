import type { PapicOneTier } from './papic-one';
import type { PapicPassTier } from './papic-pass-tiers';

/**
 * apps/web/lib/papic-guest-buy.ts
 *
 * GUESTS CAN BUY PAPIC — the pure half (owner-locked 2026-07-29).
 *
 * Everything in this file is a total function over plain data: no Supabase, no
 * `server-only`, no I/O. The I/O half lives in app/papic/buy/actions.ts. The
 * split is the point — every refusal that matters here (a foreign camera, a
 * rung that is not on sale, a second pending order) is a decision a unit test
 * can pin, rather than something you have to stand up a database to believe.
 *
 * ── WHAT A GUEST MAY BUY (owner, 1 Dec 2026 — supersedes the two-ladder shape) ──
 * ONE ladder — the active PAPIC_GUEST rungs — and the guest says WHO it is for:
 *   • "Just me" (the DEFAULT) → `one_reload`: the credits land on THEIR OWN
 *     camera. Owner, verbatim: *"when they are guests, they can always buy"* ·
 *     *"but what they buy is only for their own credits."* Their camera spends
 *     them first (papic_reserve_capture_split), nobody else can, and unused
 *     ones expire with the event (owner: *"expire with the event"*).
 *   • "Everyone here" → `pool_topup`: the same pack into the event's SHARED
 *     pool, a gift to the whole party (owner: *"yes a"*).
 *   The legacy Papic One ladder (`papic_one_tiers`) still resolves as
 *   `one_reload`, so an order minted before this ruling keeps meaning what it
 *   meant; every one of its rungs is retired today.
 *   Never another camera. See `resolveGuestReloadTarget` for why that is a hard
 *   refusal and not a silent redirect.
 *
 * No new rungs and no new prices: both ladders are READ from the same
 * admin-editable tables the host's own pickers read (`papic_pass_tiers`,
 * `papic_one_tiers`), and the peso figure always comes from
 * `platform_retail_catalog_v2`. This module never contains a price.
 *
 * ── WHAT A GUEST MAY NOT DO ───────────────────────────────────────────────
 * Choose the amount. The client sends a `service_code` — a CHOICE — and the
 * server resolves the points and the price from the catalog. That is the SEC-4
 * invariant ("the browser may choose WHAT; the server decides the peso
 * figure"), and it is the reason `resolveGuestRung` returns points but never
 * touches money.
 */

/** The two shapes a guest purchase can take. Mirrors the DB CHECK. */
export type PapicGuestPurchaseKind = 'pool_topup' | 'one_reload';

/**
 * Who the buyer is. Exactly one of these is resolved server-side per request:
 * a claimed camera seat (the seat-QR surface) or a guest-QR identity (the guest
 * camera). Never both from the client, and never either FROM the client — both
 * are derived from a credential the browser already holds for another purpose.
 */
export type PapicGuestBuyer =
  | { kind: 'seat'; eventId: string; seatId: string }
  | { kind: 'guest'; eventId: string; guestId: string };

/** Minimum length the DB CHECK enforces on `papic_guest_orders.access_token`. */
export const PAPIC_GUEST_ACCESS_TOKEN_MIN_LENGTH = 24;

/** How long a payer name may be before it is a payload rather than a name. */
export const PAPIC_GUEST_PAYER_NAME_MAX = 120;

/**
 * The bearer capability that lets an account-less buyer reach their own order.
 *
 * 32 Crockford-base32 characters from `crypto.getRandomValues` — the same
 * alphabet as `mintPapicReferenceCode`, deliberately FOUR times longer, because
 * the two do opposite jobs. A reference code is a HUMAN-TYPED label that the
 * admin matches against a bank message; it is printed, read aloud and pasted
 * into GCash, so it is short on purpose and must be assumed public. This token
 * is the only thing standing between a stranger and someone else's payment
 * screenshot, so it is never derived from the reference code, the seat token or
 * the event id, and nothing about one order's token says anything about
 * another's.
 */
export function mintPapicGuestAccessToken(): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/**
 * PURE. Clean a free-text payer name ("Name for your receipt — optional").
 *
 * Blank → null, and null is a legitimate answer: the whole product promise is
 * that a guest can buy without telling us who they are. Collapsing whitespace
 * and capping the length keeps a receipt line a receipt line; control
 * characters are dropped so a name cannot smuggle a newline into a rendered
 * receipt or an admin table cell.
 */
export function normalisePayerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    // Control characters go first, so a name cannot smuggle a newline into a
    // rendered receipt or an admin table cell.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PAPIC_GUEST_PAYER_NAME_MAX);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * PURE. Clean a short free-text field the buyer typed (their GCash/BDO
 * reference number). Same cleaning as a payer name — trim, collapse, strip
 * control characters, cap — but named for what it is, because a field called
 * `normalisePayerName` doing double duty is how the wrong cap ends up on the
 * wrong field the next time one of them changes.
 */
export function normaliseShortEntry(raw: unknown): string | null {
  return normalisePayerName(raw);
}

/**
 * The receipt name for an order with no account behind it.
 *
 * Falls back to "Guest of <event>" rather than to the empty string or to
 * "unknown", because a BIR receipt has to say who it was issued to and
 * "someone at the Reyes wedding" is both true and the most specific thing we
 * honestly know. ⚠ Flagged to the accountant for sign-off — documented, not
 * blocked, per the standing interim-payments default.
 */
export function guestReceiptName(
  payerName: string | null,
  eventLabel: string | null,
): string {
  if (payerName && payerName.trim().length > 0) return payerName.trim();
  const label = (eventLabel ?? '').trim();
  return label.length > 0 ? `Guest of ${label}` : 'Guest';
}

// ── the rung ───────────────────────────────────────────────────────────────

export type PapicGuestRung = {
  kind: PapicGuestPurchaseKind;
  serviceCode: string;
  points: number;
};

/**
 * A pack as the buyer sees it: the rung plus its live catalog price — credits
 * and price only (owner-approved drawing, 1 Dec 2026: no "% off", no phrase).
 * WHO it is for is not part of the pack: the guest picks that once, on the
 * sheet, and the server re-decides it from `buy_for` (see resolveGuestRung).
 *
 * Lives HERE, not in the client component that renders it, because a `'use
 * client'` module must never be the home of shared data or the shapes the
 * server builds — the server component composes these, the client only paints
 * them.
 */
export type PapicGuestOffer = {
  serviceCode: string;
  points: number;
  pricePhp: number;
};

/**
 * PURE. The POOL rungs a guest may buy.
 *
 * `is_topup` rungs are deliberately EXCLUDED. `PAPIC_GUEST_TOPUP` was the
 * repeatable rung from before every rung became repeatable; it is retired, and
 * the threshold this docblock used to cite (`PAPIC_TOPUP_UNLOCK_POINTS`) was an
 * exported constant with ZERO readers, deleted 2026-08-26. The filter stays
 * because the flag still exists and a future rung could set it.
 *
 * The sixteen rungs the owner set (2026-08-26) are exactly the non-topup set,
 * so this reproduces his list WITHOUT hardcoding it — an admin who retires a
 * rung retires it here too, in the same breath, which a literal array would
 * not do.
 */
export function guestPoolRungs(tiers: readonly PapicPassTier[]): PapicGuestRung[] {
  return tiers
    .filter((t) => !t.isTopup && t.points > 0)
    .map((t) => ({ kind: 'pool_topup' as const, serviceCode: t.serviceCode, points: t.points }));
}

/** PURE. The ONE rungs a guest may reload their own camera with. */
export function guestOneRungs(tiers: readonly PapicOneTier[]): PapicGuestRung[] {
  return tiers
    .filter((t) => t.points > 0)
    .map((t) => ({ kind: 'one_reload' as const, serviceCode: t.serviceCode, points: t.points }));
}

export type GuestRungResolution =
  | { ok: true; rung: PapicGuestRung }
  | { ok: false; reason: 'unknown_rung' };

/** Who a guest's pack is for. "me" is the default (owner, 1 Dec 2026). */
export type PapicGuestBuyFor = 'me' | 'everyone';

/**
 * PURE. Read the "For" choice off the form. ONLY the exact word `everyone`
 * means the shared pool; anything else — absent, blank, misspelled, a File —
 * is "me", because the owner's rule is that a guest's purchase is their own,
 * and a malformed form must never quietly turn somebody's own credits into a
 * gift to the room.
 */
export function parseGuestBuyFor(raw: unknown): PapicGuestBuyFor {
  return typeof raw === 'string' && raw.trim() === 'everyone' ? 'everyone' : 'me';
}

/**
 * PURE. Turn the client's `service_code` CHOICE (+ who it is for) into a rung,
 * or refuse.
 *
 * The refusal is the interesting half. A code that is not on a live ladder is
 * rejected outright — never defaulted to the cheapest rung. A PAPIC_GUEST rung
 * becomes `one_reload` (their own camera) unless the guest chose "everyone";
 * a legacy Papic One rung is always `one_reload` — it can never be steered
 * into the shared pool, and a pool rung can never land on another camera
 * (the camera is resolved from the buyer's credential, never from here).
 */
export function resolveGuestRung(
  serviceCode: string,
  poolTiers: readonly PapicPassTier[],
  oneTiers: readonly PapicOneTier[],
  forWhom: PapicGuestBuyFor = 'me',
): GuestRungResolution {
  const wanted = (serviceCode ?? '').trim();
  if (!wanted) return { ok: false, reason: 'unknown_rung' };
  const ladder = guestPoolRungs(poolTiers).find((r) => r.serviceCode === wanted);
  if (ladder) {
    return {
      ok: true,
      rung: { ...ladder, kind: forWhom === 'everyone' ? 'pool_topup' : 'one_reload' },
    };
  }
  const one = guestOneRungs(oneTiers).find((r) => r.serviceCode === wanted);
  return one ? { ok: true, rung: one } : { ok: false, reason: 'unknown_rung' };
}

// ── "their own camera only" ────────────────────────────────────────────────

export type GuestReloadTarget =
  | { ok: true; seatId: string }
  | { ok: false; reason: 'not_your_camera' | 'no_camera' };

/**
 * PURE. Which camera a guest's One reload lands on.
 *
 * THE WHOLE SECURITY PROPERTY OF THE ONE RELOAD IS THIS FUNCTION. A guest holds
 * exactly one credential — the seat they claimed by scanning its QR — and the
 * only camera they may top up is that one.
 *
 * `requestedSeatId` therefore is not a lookup key and must never be used as
 * one: it is a CLAIM to be checked against the seat the server already
 * resolved from the credential. When they disagree we refuse, rather than
 * honouring the resolved seat, because a request that names a different camera
 * is not a request we understood — silently charging them for the right camera
 * would be indistinguishable, to the buyer, from us having done what they
 * asked.
 *
 * Absent/blank `requestedSeatId` means "the camera I am holding", which is the
 * only camera on offer, so it resolves to the holder's seat.
 *
 * Note what is NOT delegated here: whether that seat is a Papic One camera at
 * all, and whether it is still live. Both are DB facts the action checks; this
 * function owns only the identity match, so that the identity match has exactly
 * one implementation.
 */
export function resolveGuestReloadTarget(
  requestedSeatId: string | null | undefined,
  holderSeatId: string | null | undefined,
): GuestReloadTarget {
  const holder = (holderSeatId ?? '').trim();
  if (!holder) return { ok: false, reason: 'no_camera' };
  const wanted = (requestedSeatId ?? '').trim();
  if (!wanted) return { ok: true, seatId: holder };
  return wanted === holder
    ? { ok: true, seatId: holder }
    : { ok: false, reason: 'not_your_camera' };
}

// ── "keep them, or give them to the room" (spec § 7b) ──────────────────────
//
// The LATER half of 7b: a guest who chose "keep them for me" at the till gives
// the part she has not shot back to the celebration. Owner asked for it
// 2026-08-31, after being shown what it was.
//
// 🔑 THIS FILE DELIBERATELY DOES NOT COMPUTE HOW MANY CREDITS CAN MOVE. That
// arithmetic lives in ONE place, `papic_seat_releasable_grants` (migration
// 20271185813837), which the buy panel displays and `papic_release_seat_grants`
// re-evaluates under its row lock. PR #5028 is why: it computed
// `dedicated - spent` HERE, the RPC computed something else, nothing forced
// them to agree, and the button that said "give 96" moved 41 the wrong way.
// A number shown by one implementation and moved by another is not one number.

/** What one camera holds, and what its guest could still give back. */
export type DedicatedShotsStanding = {
  /** Credits dedicated to this camera right now (bought + handed out − given back). */
  dedicated: number;
  /** Of those, how many it has already shot. Can never come back. */
  spent: number;
  /**
   * How many she could still give back — READ from
   * `papic_seat_releasable_grants`, never derived from the two fields above.
   * It is NOT `dedicated - spent`: credits the HOST handed her camera are the
   * couple's money and are not hers to give away, so this is usually smaller.
   */
  releasable: number;
};

/**
 * PURE. Normalise the three numbers a caller read into the shape the panel
 * renders. Floors and clamps only — deliberately no arithmetic that could
 * disagree with the database.
 */
export function papicGuestStanding(
  dedicated: number,
  spent: number,
  releasable: number,
): DedicatedShotsStanding {
  const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  const d = whole(dedicated);
  const s = whole(spent);
  // Never offer more than the camera actually holds, whatever the caller passed.
  return { dedicated: d, spent: s, releasable: Math.min(whole(releasable), d) };
}

export type GuestReleaseResolution =
  | { ok: true }
  | { ok: false; reason: 'nothing_to_release' };

/**
 * PURE. Whether to offer the button at all.
 *
 * There is nothing to resolve INTO — the RPC takes no amount, so this is the
 * whole decision. `nothing_to_release` when releasable is 0: a camera that
 * never held bought credits, or one that has shot everything it bought, has
 * nothing to hand over, and a button that can only do nothing must not be
 * shown.
 *
 * ⚠ An OFFER, not a permission. The action re-resolves the camera from the
 * caller's credential and the RPC re-derives the amount under a lock; a guest
 * who fires the shutter between page-load and submit simply gives back less.
 */
export function resolveGuestRelease(
  standing: DedicatedShotsStanding,
): GuestReleaseResolution {
  return standing.releasable > 0 ? { ok: true } : { ok: false, reason: 'nothing_to_release' };
}

// ── one pending order at a time ────────────────────────────────────────────

/**
 * Order statuses that mean "this order is still waiting for money". Mirrors the
 * set `/admin/payments` treats as open. `paid`/`fulfilled`/`cancelled` are
 * settled and must NOT block a fresh purchase — a guest who bought 3,000 shots
 * an hour ago is allowed to buy 3,000 more.
 */
export const PAPIC_GUEST_OPEN_ORDER_STATUSES: readonly string[] = Object.freeze([
  'draft',
  'submitted',
  'awaiting_payment',
]);

/**
 * PURE. Is there already an open order for this buyer at this rung?
 *
 * The anti-flood rule, deliberately the narrowest one that works: ONE open
 * order per (buyer, rung). Narrow, because the alternatives are all worse — a
 * global per-event limit would let one guest lock everybody else out, and a
 * time window would refuse a guest who genuinely mistyped their reference and
 * wants to start over. One-per-rung stops a script minting a thousand rows
 * while leaving every honest sequence (buy 50, then buy 100; buy, abandon, buy
 * the other rung) working.
 */
export function hasOpenGuestOrder(
  rows: readonly { service_code?: string | null; status?: string | null }[],
  serviceCode: string,
): boolean {
  return rows.some(
    (r) =>
      (r.service_code ?? '') === serviceCode &&
      PAPIC_GUEST_OPEN_ORDER_STATUSES.includes(r.status ?? ''),
  );
}

// ── the row + the copy ─────────────────────────────────────────────────────

export type PapicGuestOrderRow = {
  order_id: string;
  event_id: string;
  seat_id: string | null;
  guest_id: string | null;
  purchase_kind: PapicGuestPurchaseKind;
  service_code: string;
  points: number;
  payer_name: string | null;
  access_token: string;
};

/**
 * PURE. The `papic_guest_orders` payload. Mirrors `papicOneOrderRow` in
 * lib/papic-one.ts, and for the same reason: the row an order writes is worth
 * unit-testing without a database, because getting `seat_id` wrong here is how
 * shots land on the wrong camera.
 *
 * Points are SNAPSHOTTED, not looked up later — an admin editing a rung
 * tomorrow must not silently reprice an order already in reconciliation today.
 */
export function papicGuestOrderRow(input: {
  orderId: string;
  buyer: PapicGuestBuyer;
  seatId: string | null;
  kind: PapicGuestPurchaseKind;
  serviceCode: string;
  points: number;
  payerName: string | null;
  accessToken: string;
}): PapicGuestOrderRow {
  return {
    order_id: input.orderId,
    event_id: input.buyer.eventId,
    seat_id: input.seatId,
    guest_id: input.buyer.kind === 'guest' ? input.buyer.guestId : null,
    purchase_kind: input.kind,
    service_code: input.serviceCode,
    points: input.points,
    payer_name: input.payerName,
    access_token: input.accessToken,
  };
}

/**
 * PURE. The order description the admin queue and the buyer both read.
 *
 * Says GUEST out loud. The admin reconciling a ₱1,000 transfer needs to know at
 * a glance that this order has no account behind it — that is why the buyer
 * column is blank, and a description that read like every other Papic order
 * would make the blank look like a bug.
 */
export function guestOrderDescription(rung: PapicGuestRung): string {
  const shots = rung.points.toLocaleString('en-PH');
  return rung.kind === 'pool_topup'
    ? `Papic — guest top-up, ${shots} credits into the event's shared pot`
    : `Papic — guest's own credits, ${shots} credits for their camera`;
}

// ── what the sheet shows (owner-approved drawing, 1 Dec 2026) ─────────────

/**
 * PURE. The guest's own credits LEFT — the number on top of the sheet.
 *
 * Mirrors `v_ded_left` in `papic_capture_points_available` (the capture gate's
 * own figure: dedicated minus what this camera has used, floored at 0), so the
 * balance a guest reads is the balance their shutter spends from. DISPLAY
 * ONLY: the capture re-reads it under its lock.
 *
 * `null` in → `null` out: an unreadable standing is "Couldn't read", never 0
 * (a failed read never renders as zero — house law 7).
 */
export function papicOwnCreditsLeft(standing: DedicatedShotsStanding | null): number | null {
  if (!standing) return null;
  return Math.max(0, standing.dedicated - standing.spent);
}

/** Order statuses that mean the money was matched and the credits granted. */
export const PAPIC_GUEST_SETTLED_ORDER_STATUSES: readonly string[] = Object.freeze([
  'paid',
  'fulfilled',
]);

export type PapicGuestSheetOrder = {
  orderId: string;
  kind: PapicGuestPurchaseKind;
  points: number;
  pricePhp: number | null;
};

export type PapicGuestSheetOrders = {
  /** Still waiting for a person to match the payment, newest first. */
  pending: PapicGuestSheetOrder[];
  /** The newest order settled within the window — the sheet's "✓ added" view. */
  justSettled: PapicGuestSheetOrder | null;
};

/** How long a settled order still shows as "just added" on the sheet. */
export const PAPIC_GUEST_JUST_SETTLED_MS = 24 * 60 * 60 * 1000;

/**
 * PURE. Sort a buyer's guest orders into what the sheet says about them:
 * the ones still being checked, and the newest one that landed recently.
 * Cancelled orders say nothing. Rows that are not shaped like an order are
 * skipped rather than guessed at.
 */
export function papicGuestSheetOrders(
  rows: readonly {
    order_id?: unknown;
    purchase_kind?: unknown;
    points?: unknown;
    order?: { status?: unknown; updated_at?: unknown; requested_total_php?: unknown } | null;
  }[],
  now: number,
): PapicGuestSheetOrders {
  const pending: { o: PapicGuestSheetOrder; at: number }[] = [];
  let justSettled: { o: PapicGuestSheetOrder; at: number } | null = null;
  for (const r of rows) {
    const kind = r.purchase_kind === 'pool_topup' || r.purchase_kind === 'one_reload' ? r.purchase_kind : null;
    const points = Number(r.points);
    const orderId = typeof r.order_id === 'string' ? r.order_id : '';
    if (!kind || !orderId || !Number.isFinite(points) || points <= 0) continue;
    const price = Number(r.order?.requested_total_php);
    const at = Date.parse(String(r.order?.updated_at ?? ''));
    const o: PapicGuestSheetOrder = {
      orderId,
      kind,
      points: Math.floor(points),
      pricePhp: Number.isFinite(price) && price > 0 ? price : null,
    };
    const status = String(r.order?.status ?? '');
    if (PAPIC_GUEST_OPEN_ORDER_STATUSES.includes(status)) {
      pending.push({ o, at: Number.isFinite(at) ? at : 0 });
    } else if (
      PAPIC_GUEST_SETTLED_ORDER_STATUSES.includes(status) &&
      Number.isFinite(at) &&
      now - at >= 0 &&
      now - at <= PAPIC_GUEST_JUST_SETTLED_MS &&
      (!justSettled || at > justSettled.at)
    ) {
      justSettled = { o, at };
    }
  }
  pending.sort((a, b) => b.at - a.at);
  return { pending: pending.map((p) => p.o), justSettled: justSettled?.o ?? null };
}
