import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import {
  collectBookingFeeAtLock,
  resolveFeeAnchorRowId,
  type CollectBookingFeeResult,
} from '@/lib/booking-fee-lock.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { bookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';

/**
 * THE ONE PLACE A BOOKING FEE IS MADE.
 *
 * ⚖ OWNER, 2026-10-12 — "APPROVE ALL: THE BOOKING-FEE QUESTIONS (14)", answer 1:
 * *the fee is CREATED at the supplier's YES ("no handshake, no access"); it
 * supersedes the 2026-07-27 ruling 5 timing — at launch it is waived at that
 * same moment.* (corpus DECISION_LOG 2026-10-12, commit 81292dc.)
 *
 * Until this file the fee was made only when the supplier ACKNOWLEDGED THE
 * COUPLE'S FIRST PAYMENT (`runDepositAcknowledgedEffects`). So a booked shop
 * held the event — "no charge" counted as unlocked — from its yes until a
 * payment, and forever on the paths that never reach an acknowledgement (a
 * Locked-QR claim, an admin dispute settlement).
 *
 * ── THE HANDSHAKES — every door calls THIS, nothing else calls the collector ─
 *   · `supplier_yes`         — `vendorAgreeToLock`, the yes to a couple's ask.
 *   · `locked_qr_claim`      — `claimLockedQr`: the supplier's own printed QR IS
 *                              their yes; the couple's claim completes it.
 *   · `deposit_acknowledged` — `runDepositAcknowledgedEffects`: the supplier
 *                              confirming a payment is a yes too, and on the
 *                              paths with no ask (a direct lock while the
 *                              handshake flag is off) it is the FIRST one.
 *   · `catch_up`             — the render-time sweep below, for a handshake
 *                              made before this shipped, or whose mint failed.
 *   · `claim_approved`       — the couple's Approve on a supplier who joined from
 *                              their own link (`answer_claim_access_request`).
 *                              The approval books their hand-added row and links
 *                              the shop, and no door used to make a fee for it —
 *                              so with "no charge" locking a booked shop, the
 *                              supplier the couple had just let in was locked out
 *                              of the event (supplier gate audit G4, 2026-11-02).
 *                              The ordinary rules decide the charge: a supplier the
 *                              couple brought is `waived_import`; one Setnayan
 *                              introduced is sourced (first five waived). The
 *                              sweep below re-makes it too, through this door.
 *   · `work_credit`          — a shop the couple met on Setnayan registers its
 *                              booking after the event (owner, 26 Dec 2026). It
 *                              has no booking row until the fee is settled, so
 *                              the charge hangs on the credit. The sweep re-makes
 *                              it through this door too.
 * `lib/booking-fee-single-trigger.test.ts` keeps the collector to this file and
 * the door set to exactly these.
 *
 * 🔑 MORE THAN ONE DOOR IS NOT DOUBLE BILLING. `booking_fee_open_lock_charge`
 * opens at most ONE live primary charge per booking (a second call returns the
 * same charge, `reused:true`), and the bill is keyed on that charge by a unique
 * index. The yes makes the fee; the acknowledgement later finds it made.
 *
 * ── A WAIVER SETTLES AT THE SAME INSTANT, SO IT HOLDS THE DATE THEN ─────────
 * A paid fee holds the supplier's date (owner 2026-09-18) when the admin
 * approves the payment (`lib/sku-activation.ts`). A WAIVED one — first five,
 * a free window, a supplier's own client — is settled the moment it is made,
 * and `vendor_hold_date_on_fee_settled` already counts it settled; nothing
 * called it. It is called here. The function itself refuses an unsettled or a
 * cancelled booking, so calling it on every outcome with a charge is safe.
 *
 * ── CONTRACT ─────────────────────────────────────────────────────────────
 * • NEVER throws. The yes / the claim / the acknowledgement is already
 *   committed; nothing here may undo it.
 * • `admin` must be the service-role client. The collector writes the bill
 *   through the money writer, which refuses the dev anon-key fallback.
 */
export type BookingFeeMintDoor =
  | 'supplier_yes'
  | 'locked_qr_claim'
  | 'deposit_acknowledged'
  | 'catch_up'
  | 'claim_approved'
  | 'work_credit';

/**
 * 🚪 The doors that make NOTHING while bookings are closed (owner 2026-11-02, `lib/bookings-open.ts`) — each is a
 * booking a closed platform does not take. A door that is not a new booking (a couple approving a supplier they
 * added themselves, the founders' event) is deliberately absent and keeps minting while closed.
 */
export const CLOSES_WITH_BOOKINGS: ReadonlySet<BookingFeeMintDoor> = new Set<BookingFeeMintDoor>([
  'supplier_yes',
  'locked_qr_claim',
  'deposit_acknowledged',
  'catch_up',
  'work_credit',
]);

export type BookingFeeMintOutcome = {
  door: BookingFeeMintDoor;
  /** The booking row, or for `work_credit` the credit it is registered from. */
  eventVendorId: string;
  /** The money row; NULL ⇒ nothing is billed (covered row, archived, orphaned). */
  anchorId: string | null;
  /** Set only when `anchorId` is NULL because a read was REFUSED. */
  anchorUnreadable: string | null;
  feeEnabled: boolean;
  /** 🚪 FALSE ⇒ bookings are closed (owner 2026-11-02): nothing was minted at all. */
  bookingsOpen: boolean;
  fee: CollectBookingFeeResult | null;
  /** The date-hold answer for a waived (settled) charge, or null. */
  hold: string | null;
  thrown: string | null;
};

/** Collector outcomes whose charge is settled the instant it is made. */
const SETTLED_AT_MINT: ReadonlySet<CollectBookingFeeResult['status']> = new Set([
  'free',
  'zero_fee',
]);

export async function mintBookingFeeForBooking(
  admin: SupabaseClient,
  args: { eventVendorId: string; door: Exclude<BookingFeeMintDoor, 'work_credit'> } | { workCreditId: string; door: 'work_credit' },
): Promise<BookingFeeMintOutcome> {
  const outcome: BookingFeeMintOutcome = {
    door: args.door,
    eventVendorId: 'workCreditId' in args ? args.workCreditId : args.eventVendorId,
    anchorId: null,
    anchorUnreadable: null,
    feeEnabled: isBookingFeeEnabled(),
    bookingsOpen: true,
    fee: null,
    hold: null,
    thrown: null,
  };
  try {
    // 🚪 BOOKINGS CLOSED ⇒ NO FEE, FROM ANY DOOR (owner 2026-11-02, `lib/bookings-open.ts`). Every booking door is
    // shut while closed, so a mint reaching here is a row booked before the switch closed (or one the trigger
    // grandfathers, like a claim approval's hand-added row). Nothing is made for it until bookings open; the
    // render-time catch-up mints it then. Read first, before any money read.
    outcome.bookingsOpen = !CLOSES_WITH_BOOKINGS.has(args.door) || (await areBookingsOpen());
    if (!outcome.bookingsOpen) {
      recordMint(outcome);
      return outcome;
    }
    // The MONEY ROW first. A package's cascade rows can reach a door, and
    // billing one would freeze a ledger ordinal on a row that never carries
    // money. NULL ⇒ bill nothing.
    const credit = 'workCreditId' in args ? args.workCreditId : null;
    if ('eventVendorId' in args) {
      outcome.anchorId = await resolveFeeAnchorRowId(admin, args.eventVendorId, (why) => {
        outcome.anchorUnreadable = why;
      });
    }
    if (credit && !outcome.feeEnabled) {
      // Setnayan charges no booking fee at all: nothing will settle, so the booking is made here.
      const { error } = await admin.rpc('work_credit_book', { p_credit_id: credit, p_no_fee: true });
      if (error) logQueryError('booking-fee-mint.workCredit', error, { credit });
      return outcome;
    }
    if ((!outcome.anchorId && !credit) || !outcome.feeEnabled) return outcome;

    outcome.fee = await collectBookingFeeAtLock(
      createMoneyWriterClient(),
      credit ? { workCreditId: credit } : { eventVendorId: outcome.anchorId! },
    );

    if (SETTLED_AT_MINT.has(outcome.fee.status) && 'chargeId' in outcome.fee) {
      const { data, error } = await admin.rpc('vendor_hold_date_on_fee_settled', {
        p_charge_id: outcome.fee.chargeId,
      });
      if (error) {
        logQueryError('booking-fee-mint.hold', error, { chargeId: outcome.fee.chargeId });
        outcome.hold = `error:${error.message}`;
      } else {
        const r = (data ?? {}) as { held?: boolean; skipped?: string };
        outcome.hold = r.held ? 'held' : `skipped:${r.skipped ?? 'unknown'}`;
      }
    }
  } catch (e) {
    outcome.thrown = e instanceof Error ? e.message : String(e);
  }
  recordMint(outcome);
  return outcome;
}

/** The fee answers that need a human. Everything else is the rules working. */
const MINT_FINE: ReadonlySet<string> = new Set([
  'free',
  'zero_fee',
  'ordered',
  'order_exists',
  'already_billed',
]);

function recordMint(o: BookingFeeMintOutcome): void {
  try {
    const fee = o.fee
      ? 'reason' in o.fee && o.fee.reason
        ? `${o.fee.status}:${o.fee.reason}`
        : o.fee.status
      : !o.bookingsOpen
        ? 'bookings-closed'
        : o.feeEnabled
          ? 'not-attempted'
          : 'off';
    const line =
      `[booking-fee-mint] door=${o.door} event_vendor=${o.eventVendorId} ` +
      `anchor=${o.anchorId ?? 'none'} fee=${fee} hold=${o.hold ?? 'n/a'}`;
    const fine =
      !o.thrown && !o.anchorUnreadable && (!o.fee || MINT_FINE.has(o.fee.status) ||
        (o.fee.status === 'skipped' && o.fee.reason === 'not_verified_vendor'));
    if (fine) console.info(line);
    else console.error(`${line} — ATTENTION${o.thrown ? `: threw ${o.thrown}` : ''}${o.anchorUnreadable ? `: ${o.anchorUnreadable}` : ''}`);
  } catch {
    /* recording must never break the booking */
  }
}

/** How many handshaken bookings one render may look at, and mint for. */
const CATCH_UP_SCAN_LIMIT = 200;
const CATCH_UP_MAX_MINTS = 10;

/** Booking statuses the lock RPC will charge (`booking_fee_open_lock_charge`). */
const BOOKED_STATUSES = BOOKED_EVENT_VENDOR_STATUSES;

/** Every live charge status — a booking holding one of these is already made. */
const LIVE_CHARGE_STATUSES = [
  'pending',
  'paid',
  'waived_import',
  'waived_free5',
  'waived_promo',
  // The launch offer (migration 20271268832636) — a made, ₱0 charge.
  'waived_launch',
] as const;

/**
 * CRON-FREE CATCH-UP for the yes — the house pattern beside
 * `maybeCatchUpAcknowledgedDeposits`, fired post-response from the supplier
 * dashboard layout for the signed-in supplier's OWN bookings only.
 *
 * Finds bookings this shop has HANDSHAKEN — agreed (`lock_request_state =
 * 'agreed'`, which the couple cannot forge) or a claimed Locked QR this shop
 * issued — that are still booked and carry no live charge, and makes the fee.
 * Every booking agreed before this shipped is that shape, and so is a yes whose
 * mint failed mid-way.
 *
 * 🔒 IT NEVER MINTS ON A BOOKING NOBODY AGREED TO. A couple can still write
 * `status = 'contracted'` on their own row (audit C7); a sweep that read status
 * alone would bill a supplier for a booking they never said yes to. The two
 * handshake markers are the only entry, exactly the two `admitRoomBookings`
 * admits a shop on.
 */
export async function maybeCatchUpHandshakesWithoutFee(userId: string): Promise<void> {
  if (!isBookingFeeEnabled()) return;
  try {
    const admin = createAdminClient();
    const { data: profiles, error: pErr } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id')
      .eq('user_id', userId);
    if (pErr) {
      logQueryError('booking-fee-mint.catchUp.profiles', pErr);
      return;
    }
    const profileIds = ((profiles ?? []) as Array<{ vendor_profile_id: string }>).map(
      (p) => p.vendor_profile_id,
    );
    if (profileIds.length === 0) return;

    // 🤝 Registered after the event, and the bill was never made (`work_credit_register` said yes, the mint failed). The
    // tidy first: day 30 may have passed.
    for (const p of profileIds) {
      const { error: tErr } = await admin.rpc('work_credit_tidy', { p_vendor_profile_id: p });
      if (tErr) logQueryError('booking-fee-mint.catchUp.tidy', tErr);
    }
    const { data: registered, error: rErr } = await admin
      .from('event_work_credits')
      .select('credit_id')
      .in('vendor_profile_id', profileIds)
      .eq('status', 'waiting')
      .limit(CATCH_UP_MAX_MINTS);
    if (rErr) logQueryError('booking-fee-mint.catchUp.registered', rErr);
    const waiting = ((registered ?? []) as Array<{ credit_id: string }>).map((r) => r.credit_id);
    if (waiting.length > 0) {
      const { data: billed, error: bErr } = await admin
        .from('booking_fee_charges')
        .select('work_credit_id, charge_id')
        .in('work_credit_id', waiting)
        .in('status', [...LIVE_CHARGE_STATUSES]);
      const made = (billed ?? []) as Array<{ work_credit_id: string; charge_id: string }>;
      const { data: orders, error: oErr } = await admin
        .from('orders')
        .select('service_key')
        .in('service_key', made.map((c) => bookingFeeLockServiceKey(c.charge_id)));
      // A refused read is not "no bill": stop rather than run the mint for nothing.
      if (bErr || oErr) logQueryError('booking-fee-mint.catchUp.registeredBills', bErr ?? oErr);
      else {
        const keys = new Set(((orders ?? []) as Array<{ service_key: string | null }>).map((o) => o.service_key));
        const has = new Set(made.filter((c) => keys.has(bookingFeeLockServiceKey(c.charge_id))).map((c) => c.work_credit_id));
        for (const workCreditId of waiting) {
          if (!has.has(workCreditId)) await mintBookingFeeForBooking(admin, { workCreditId, door: 'work_credit' });
        }
      }
    }

    const { data: agreed, error: aErr } = await admin
      .from('event_vendors')
      .select('vendor_id')
      .in('marketplace_vendor_id', profileIds)
      .eq('lock_request_state', 'agreed')
      .in('status', [...BOOKED_STATUSES])
      .is('archived_at', null)
      .or('package_role.is.null,package_role.neq.covered')
      .order('created_at', { ascending: true })
      .limit(CATCH_UP_SCAN_LIMIT);
    if (aErr) {
      logQueryError('booking-fee-mint.catchUp.agreed', aErr);
      return;
    }

    const { data: claimed, error: qErr } = await admin
      .from('vendor_locked_qr_tokens')
      .select('claimed_event_vendor_id')
      .in('vendor_profile_id', profileIds)
      .eq('status', 'claimed')
      .not('claimed_event_vendor_id', 'is', null)
      .limit(CATCH_UP_SCAN_LIMIT);
    if (qErr) logQueryError('booking-fee-mint.catchUp.claimedQr', qErr);
    const claimedIds = ((claimed ?? []) as Array<{ claimed_event_vendor_id: string | null }>)
      .map((t) => t.claimed_event_vendor_id)
      .filter((id): id is string => !!id);

    // A claimed QR's row must still be booked and not archived to be billable.
    let claimedBooked: string[] = [];
    if (claimedIds.length > 0) {
      const { data: rows, error } = await admin
        .from('event_vendors')
        .select('vendor_id')
        .in('vendor_id', claimedIds)
        .in('status', [...BOOKED_STATUSES])
        .is('archived_at', null);
      if (error) logQueryError('booking-fee-mint.catchUp.claimedRows', error);
      claimedBooked = ((rows ?? []) as Array<{ vendor_id: string }>).map((r) => r.vendor_id);
    }

    // 🔗 A couple's Approve on a supplier who joined from their link (door `claim_approved`). The approval
    // stamps the booking it landed on onto the ask (`event_access_requests.event_vendor_id`); a still-booked,
    // unarchived row with no charge is one whose mint failed, or one approved before this door existed.
    const { data: asks, error: askErr } = await admin
      .from('event_access_requests')
      .select('event_vendor_id')
      .in('vendor_profile_id', profileIds)
      .eq('kind', 'claim')
      .eq('status', 'answered')
      .eq('decisions->>access', 'granted')
      .not('event_vendor_id', 'is', null)
      .limit(CATCH_UP_SCAN_LIMIT);
    if (askErr) logQueryError('booking-fee-mint.catchUp.claimAsks', askErr);
    const askIds = ((asks ?? []) as Array<{ event_vendor_id: string | null }>)
      .map((a) => a.event_vendor_id)
      .filter((id): id is string => !!id);
    let approvedBooked: string[] = [];
    if (askIds.length > 0) {
      const { data: rows, error } = await admin
        .from('event_vendors')
        .select('vendor_id')
        .in('vendor_id', askIds)
        .in('marketplace_vendor_id', profileIds)
        .in('status', [...BOOKED_STATUSES])
        .is('archived_at', null);
      if (error) logQueryError('booking-fee-mint.catchUp.claimRows', error);
      approvedBooked = ((rows ?? []) as Array<{ vendor_id: string }>).map((r) => r.vendor_id);
    }
    const approvedSet = new Set(approvedBooked);

    const candidates = Array.from(
      new Set([
        ...((agreed ?? []) as Array<{ vendor_id: string }>).map((r) => r.vendor_id),
        ...claimedBooked,
        ...approvedBooked,
      ]),
    );
    if (candidates.length === 0) return;

    const { data: charges, error: cErr } = await admin
      .from('booking_fee_charges')
      .select('event_vendor_id')
      .in('event_vendor_id', candidates)
      .in('status', [...LIVE_CHARGE_STATUSES]);
    // ⚠ A refused read is NOT "no charges" — read that way it would re-run the
    // mint for every booking. The RPC would reuse each charge, so nothing would
    // double-bill, but it is pointless work on a failing database. Stop.
    if (cErr) {
      logQueryError('booking-fee-mint.catchUp.charges', cErr);
      return;
    }
    const charged = new Set(
      ((charges ?? []) as Array<{ event_vendor_id: string | null }>)
        .map((c) => c.event_vendor_id)
        .filter((id): id is string => !!id),
    );

    let runs = 0;
    for (const eventVendorId of candidates) {
      if (charged.has(eventVendorId)) continue;
      if (runs >= CATCH_UP_MAX_MINTS) break;
      runs += 1;
      await mintBookingFeeForBooking(admin, {
        eventVendorId,
        door: approvedSet.has(eventVendorId) ? 'claim_approved' : 'catch_up',
      });
    }
  } catch (e) {
    console.error('[booking-fee-mint] catch-up sweep failed:', e);
  }
}
