import 'server-only';
import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMarketplaceVendorBookable } from '@/lib/vendor-verification';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { planChatLockBooking } from '@/lib/chat-lock-booking';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { closedDayRefusal } from '@/lib/closed-day.server';
import { isDateHeldRefusal } from '@/lib/closed-day';
import { bookingWindowRefusal } from '@/lib/booking-window.server';

/**
 * `bookVendorAtChatLock` — the SHARED lock primitive behind the couple's chat
 * "🔒 Lock this deal" (Option A, owner 2026-07-24). It advances an EXISTING
 * `event_vendors` row into 'contracted' at the couple-negotiated total and
 * collects the Booking Fee, reusing the EXACT same two pieces the vendor-page
 * `finalizeVendor` uses — `isMarketplaceVendorBookable` (verified-gate) and
 * `collectBookingFeeAtLock` (the 5% / free-5 / idempotent QR-order path). Because
 * both entry points converge on the one `event_vendors.total_cost_php` and the
 * one `booking_fee_open_lock_charge` RPC, the chat price and the charged base are
 * identical by construction, and a second lock (either entry point) is a no-op.
 *
 * NOT a second booking path: the write here is the SAME status→'contracted' flip
 * finalizeVendor's generic write performs (same money-status precondition, same
 * selection_match_rank / linked_vendor_profile_id stamps), guarded by the SAME
 * `event_vendors_require_verified_before_lock` DB trigger and the SAME hard-single
 * partial-unique index.
 *
 * `authed` MUST be the caller's OWN (couple) session client — RLS + the DB trigger
 * are the write boundary. `admin` is the service-role client for the verified read
 * (public RLS on vendor_profiles is verified-only) and for the one write a browser
 * session may not make: recording a post-lock Deal as an agreed CHANGE
 * (`record_agreed_price_change`, service-role only — see the reprice branch).
 */
export type ChatLockBookingOutcome =
  // Off-platform / no marketplace `event_vendors` link → caller records the
  // agreed price on the thread only; NO fee, NO crash.
  | { status: 'no_marketplace_link' }
  // Marketplace vendor is not verified → the lock is refused (friendly message).
  | { status: 'not_verified' }
  // 🚪 Bookings are closed on Setnayan (owner 2026-11-02, `lib/bookings-open.ts`, door 4) → nothing asked, booked or billed.
  | { status: 'bookings_closed' }
  // ⬜ The event's day is one the supplier CLOSED (owner 2026-11-14, "Grey: no ask, no book" —
  // `lib/closed-day.server.ts`) → nothing asked, booked or billed.
  | { status: 'date_closed' }
  // 📅 The event's day is outside the shop's At least · At most (owner 2026-11-19, `lib/booking-window.server.ts`) →
  // nothing asked, booked or billed. `message` is the couple's words, naming the shop's window.
  | { status: 'outside_window'; message: string }
  // First lock committed at the negotiated total; fee attempted (`feeCharged` =
  // a 6th+ paid order was minted, vs free-5 / flag-off / off-platform).
  // `priceLanded` — did `total_cost_php` ACTUALLY receive the negotiated total?
  // Every outcome that claims to have recorded a price now says whether the row
  // matched, because the couple is told "price frozen" on the strength of it and
  // the budget reads that column. A write that matched zero rows used to be
  // indistinguishable from one that landed.
  | { status: 'booked'; feeCharged: boolean; priceLanded: boolean }
  // PR-H · the press ASKED. The negotiated total is recorded and the supplier
  // has been asked; nobody is booked. A distinct value, not a flavour of
  // 'booked', so a caller cannot render the booked copy by forgetting a branch.
  | { status: 'requested'; priceLanded: boolean }
  // PR-H · an ask was already outstanding on this row. Nothing written.
  | { status: 'already_requested' }
  // Already booked (re-lock / the other entry point won): no rewrite; the fee was
  // (idempotently) re-checked.
  | { status: 'already_booked'; feeCharged: boolean; priceLanded: boolean }
  // Another vendor already holds the single hard-single slot in this category —
  // surfaced friendly (the couple switches from the vendor page).
  | { status: 'hard_single_blocked' }
  | { status: 'error'; message: string };

export async function bookVendorAtChatLock(
  authed: SupabaseClient,
  admin: SupabaseClient,
  args: {
    eventId: string;
    eventVendorId: string;
    /** The vendor_profiles id the thread + the resolved event_vendors row share. */
    marketplaceVendorId: string | null;
    /** The couple-negotiated total in PESOS (the thread's frozen agreed price). */
    agreedTotalPhp: number;
  },
  /** 🚪 The bookings switch — injectable so a test can run both sides; production reads the one switch. */
  deps: { bookingsOpen: () => Promise<boolean> } = { bookingsOpen: areBookingsOpen },
  /** ⬜ The closed-day read — injectable for the same reason; production reads the date sheet's own source. */
  closedDay: typeof closedDayRefusal = closedDayRefusal,
  /** 📅 The booking-window read — injectable for the same reason; production asks the one helper every door asks. */
  windowRefusal: typeof bookingWindowRefusal = bookingWindowRefusal,
): Promise<ChatLockBookingOutcome> {
  const { eventId, eventVendorId, marketplaceVendorId, agreedTotalPhp } = args;

  // Off-platform / no marketplace link → nothing to verify or charge.
  if (!marketplaceVendorId) return { status: 'no_marketplace_link' };

  // 🚪 DOOR 4 · BOOKINGS CLOSED (owner 2026-11-02). Read before the verified read; ACTED ON once the press is planned
  // (below): a closed platform neither books nor asks, but a new price on a supplier ALREADY booked (`refresh_fee_only`,
  // recorded beside the agreed total) is not a booking and stays open. The trigger is the backstop.
  const placesRead = tellIfThisBookingIsAPlace(eventVendorId);
  const bookingsOpen = await deps.bookingsOpen();

  // Friendly verified pre-check (the DB trigger is the hard backstop below).
  const verified = await isMarketplaceVendorBookable(admin, marketplaceVendorId);

  // Read the current status (RLS-scoped) to tell a FIRST lock from a re-lock, so
  // we never overwrite the frozen price on an already-booked row.
  const { data: cur } = await authed
    .from('event_vendors')
    .select('status, lock_request_state, service_id, service_time_slot_id')
    .eq('vendor_id', eventVendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  const curRow = (cur ?? null) as {
    status?: string | null;
    lock_request_state?: string | null;
    service_id?: string | null;
    service_time_slot_id?: string | null;
  } | null;
  const currentStatus = curRow?.status ?? null;

  await placesRead;
  const action = planChatLockBooking({
    marketplaceVendorId,
    verified,
    currentStatus,
    handshakeEnabled: isLockHandshakeEnabled(),
    lockRequestState: curRow?.lock_request_state ?? null,
  });

  if (action === 'skip_no_link') return { status: 'no_marketplace_link' };
  if (!bookingsOpen && (action === 'book' || action === 'request')) return { status: 'bookings_closed' };
  if (action === 'blocked_not_verified') return { status: 'not_verified' };
  if (action === 'already_requested') return { status: 'already_requested' };

  // ⬜ A DAY THE SUPPLIER CLOSED: NO ASK, NO BOOK (owner 2026-11-14, `lib/closed-day.server.ts`). Only a press that
  // asks or books; a new price on a supplier already booked is not a booking. Day-precise events only; fails open.
  if (action === 'book' || action === 'request') {
    const { data: dayRow } = await authed
      .from('events')
      .select('event_date, event_date_precision')
      .eq('event_id', eventId)
      .maybeSingle();
    const d = dayRow as { event_date?: string | null; event_date_precision?: string | null } | null;
    if (
      d?.event_date_precision === 'day' &&
      (await closedDay({
        vendorProfileId: marketplaceVendorId,
        serviceId: curRow?.service_id ?? null,
        day: d.event_date,
        slotted: !!curRow?.service_time_slot_id,
        admin,
      })) === 'closed'
    ) {
      return { status: 'date_closed' };
    }
    // 📅 A day outside the shop's At least · At most: no ask, no book — the day Check a date showed as Not bookable.
    if (d?.event_date_precision === 'day') {
      const windowWords = await windowRefusal({ vendorProfileId: marketplaceVendorId, day: d.event_date, admin });
      if (windowWords) return { status: 'outside_window', message: windowWords };
    }
  }

  // ── PR-H · THE THIRD LOCK PATH, AND THE EASIEST ONE TO WALK PAST ─────────
  // This site bills and books from a CHAT MESSAGE, not a lock screen — the same
  // reason the booking-fee move nearly missed it, recorded in this file's own
  // note below. Slice A converted `finalizeVendor` and left this one flipping
  // straight to 'contracted', so the SAME supplier was "asked" from the vendor
  // page and "booked" from the chat thread, decided purely by which screen the
  // couple happened to be on.
  //
  // The negotiated total is still written — it is the number the couple and the
  // supplier agreed in the thread, and losing it would make them re-agree it —
  // but the status stays 'considering' and the row carries the request. The
  // supplier's yes is what books them, in `vendor_agree_to_lock`.
  //
  // NO `selection_match_rank` / `linked_vendor_profile_id` HERE, for the exact
  // reason `finalizeVendor` withholds them on an ask: they mean "this is our
  // chosen supplier", the public editorial reader keys `isFirstPick` off them
  // with NO status filter, and the only thing that clears them refuses unless
  // the row is already confirmed. On an ask later declined they would be
  // permanent. The agree RPC stamps both.
  if (action === 'request') {
    const { data: askRows, error } = await authed
      .from('event_vendors')
      .update({
        total_cost_php: agreedTotalPhp,
        lock_request_state: 'pending',
        lock_requested_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('vendor_id', eventVendorId)
      .eq('event_id', eventId)
      .not('status', 'in', '("deposit_paid","delivered","complete")')
      // `.select()` so a ZERO-ROW match is visible. The money-status filter above
      // can exclude the row, and PostgREST reports that as success with no error.
      .select('vendor_id');
    if (error) {
      // 23505 here is the one-pending-request index: another ask is already out
      // in this hard-single category. Same couple-facing outcome as losing the
      // confirmed race — they switch from the vendor page, which owns the modal.
      if (error.code === '23505') return { status: 'hard_single_blocked' };
      if (error.code === '23514' && /vendor_not_verified/.test(error.message ?? '')) {
        return { status: 'not_verified' };
      }
      return { status: 'error', message: error.message };
    }
    return { status: 'requested', priceLanded: (askRows ?? []).length > 0 };
  }

  let bookedPriceLanded = false;

  if (action === 'book') {
    // Write the NEGOTIATED total + flip to 'contracted' in one update. The
    // money-status precondition mirrors finalizeVendor's generic lock write: a
    // concurrent finalize that already advanced this row past 'contracted'
    // (deposit_paid/delivered/complete) matches 0 rows here → we fall through to
    // the idempotent fee below (no downgrade, no double charge).
    const { data: bookRows, error } = await authed
      .from('event_vendors')
      .update({
        status: 'contracted',
        total_cost_php: agreedTotalPhp,
        selection_match_rank: 1,
        linked_vendor_profile_id: marketplaceVendorId,
        updated_at: new Date().toISOString(),
      })
      .eq('vendor_id', eventVendorId)
      .eq('event_id', eventId)
      .not('status', 'in', '("deposit_paid","delivered","complete")')
      // See the note on the ask above: a zero-row match is not an error.
      .select('vendor_id');
    bookedPriceLanded = (bookRows ?? []).length > 0;
    if (error) {
      // The verified DB trigger raises check_violation (23514) when a demotion
      // races our pre-check — map to the friendly not_verified outcome.
      if (error.code === '23514' && /vendor_not_verified/.test(error.message ?? '')) {
        return { status: 'not_verified' };
      }
      // Hard-single partial-unique index (23505): another vendor already holds
      // the one slot in this category. Chat has no Switch modal → surface
      // friendly and let the couple switch from the vendor page.
      if (error.code === '23505' && /hard_single/.test(`${error.message ?? ''} ${(error as { details?: string }).details ?? ''}`)) {
        return { status: 'hard_single_blocked' };
      }
      // 📶 A day one of the supplier's team holds for expo mode: to the couple, a closed day (never who or why).
      if (isDateHeldRefusal(error.message)) return { status: 'date_closed' };
      return { status: 'error', message: error.message };
    }
  }

  // NO FEE HERE ANY MORE — see the note in
  // `app/dashboard/[eventId]/vendors/actions.ts`. A couple's lock is a REQUEST;
  // the fee is billed when the VENDOR ACCEPTS THE PAYMENT
  // (`vendorAcknowledgeDeposit`), the one and only caller of
  // `collectBookingFeeAtLock`, enforced by
  // `lib/booking-fee-single-trigger.test.ts`.
  //
  // ⚠ THIS SITE IS THE EASY ONE TO MISS: it bills from a CHAT message, not a
  // lock screen, so a sweep of the vendors surface walks straight past it.
  // Leaving it behind would have billed at the lock AND again at acknowledge —
  // the same booking charged twice, depending only on which route the couple
  // happened to take.
  //
  // `feeCharged` stays in the return shape and is now always false from here.
  // That is CORRECT, not a stub: nothing is charged at lock any more.
  //
  // ⚠ THE LINE THAT USED TO FOLLOW THIS ONE IS NOW FALSE, AND IS DELETED RATHER
  // THAN LEFT TO ROT: it said the 'refresh_fee_only' branch "is consequently
  // inert", which was true only while its sole job was re-attempting a fee that
  // no longer fires here. As of 2026-09-09 that branch does the already-booked
  // REPRICE below, so it is the opposite of inert — it is the only path by which
  // a mid-plan deal reaches the couple's budget.
  const feeCharged = false;

  // ── THE ALREADY-BOOKED REPRICE ───────────────────────────────────────────
  // Until 2026-09-09 this branch wrote NOTHING, on the rule directly above: an
  // already-booked row's price is frozen because the fee was charged against it.
  // That rule protects a *generic re-lock* from overwriting an agreed price. It
  // was never meant to cover THIS: the couple and the supplier have just agreed a
  // NEW number in the thread, and a mid-plan change on a booked supplier is the
  // likeliest reason to strike a deal at all.
  //
  // The cost of not writing it was a screen that lied. `lockDeal` still stamped
  // the Deal, still froze `chat_threads.agreed_price_centavos` at the new total,
  // and still told the couple "🔒 Deal locked — price frozen" — while
  // `total_cost_php`, the column `/budget` reads, kept the old figure. Two live
  // numbers, disagreeing, with the reassuring one on screen.
  //
  // PRICE ONLY. No status flip, no `selection_match_rank`, no
  // `linked_vendor_profile_id`, no fee call — this row is already booked and none
  // of those may move.
  //
  // ── AND THE NEW PRICE IS A CHANGE BESIDE THE AGREED TOTAL, NOT OVER IT ────
  // (owner 2026-09-09, "Both, shown separately"). From #5355 until 2026-09-11
  // this branch wrote `total_cost_php := <new total>` — an absolute overwrite,
  // so the ₱100,000 they agreed at the lock vanished and nothing on the budget
  // said the price had moved. `record_agreed_price_change` now leaves the agreed
  // total where it is and records the difference as a CHANGE line
  // (`is_change_delta`), the same row shape an accepted change order writes, so
  // `lib/agreed-total-and-its-changes.ts` shows the total AND the change and
  // adds them up. Measured against the price as it stands after every earlier
  // change, so a second press of the same Deal records nothing.
  //
  // 🔒 WHY THE SERVICE ROLE, AND WHY THAT IS SAFE HERE. The database refuses a
  // browser session that tries to author a change line (the heading says the
  // SUPPLIER agreed), so the write is made by the one server function allowed
  // to, which a browser cannot call. Its inputs are proved, never taken from
  // the form: `lockDeal` checked this is the couple of this thread and computed
  // `agreedTotalPhp` from the accepted amendment on the server, and the status
  // read just above found THIS booking row through the couple's own RLS.
  //
  // ⚠ THE FEE BASE STILL MOVES WITH THE PRICE — THE OWNER'S 2026-09-09 RULING.
  // `booking_fee_open_lock_charge` and `booking_fee_rederive_lock_fee` now read
  // `total_cost_php` + the change lines, and a change line fires the same
  // re-derive a `total_cost_php` move always fired. So a fee not yet charged is
  // charged on the renegotiated price (what they booked at), and one already
  // charged is re-derived exactly as before — pending updated in place, paid
  // topped up or credited, never rewritten. (The line that used to stand here
  // said a minted fee "does not move at all"; the re-derive trigger of
  // 20270930120000 made that false long before this change.)
  if (action === 'refresh_fee_only') {
    const { data: changed, error: repriceErr } = await admin.rpc('record_agreed_price_change', {
      p_event_id: eventId,
      p_event_vendor_id: eventVendorId,
      p_new_total_php: agreedTotalPhp,
    });
    if (repriceErr) {
      if (repriceErr.code === '23514' && /vendor_not_verified/.test(repriceErr.message ?? '')) {
        return { status: 'not_verified' };
      }
      return { status: 'error', message: repriceErr.message };
    }
    // 'changed' (a change line landed) · 'unchanged' (the agreed total already
    // IS this number) · 'priced' (no agreed total yet, so this became it) all
    // mean the couple's budget now reads the agreed total. 'not_found' — or an
    // unrecognised answer — must never read as a landing.
    const status = (changed as { status?: string } | null)?.status;
    return {
      status: 'already_booked',
      feeCharged,
      priceLanded: status === 'changed' || status === 'unchanged' || status === 'priced',
    };
  }

  return { status: 'booked', feeCharged, priceLanded: bookedPriceLanded };
}
