/**
 * planner-seats.ts — which hired-planner seats belong on ONE planner's
 * supplier workspace.
 *
 * ⚖ Owner 2026-09-30 (DECISION_LOG "GUEST LIST: ACCESS + CHECK-IN BECOME
 * COLUMNS…", item 6): "Promote your booked coordinator" leaves the Hosts page
 * for Your Team — the planner's own supplier workspace. The seat it creates
 * (`event_moderators.role_subtype = 'wedding_planner_external'`) names no
 * vendor, so the workspace has to decide which seats are this supplier's.
 *
 * 🔑 THE SAME MATCH BOTH INVITE DOORS ALREADY USE: the seat's
 * `invitation_email` against the booking's `contact_email`, trimmed and
 * case-folded — `autoInviteCoordinator` (lib/coordinator-grant.ts) dedupes on
 * it, and the Hosts page hid an already-invited planner on it.
 *
 * ⚠ AND A SEAT NO BOOKING CLAIMS IS SHOWN ON EVERY PLANNER'S WORKSPACE, never on
 * none. Measured on prod 2026-09-30: the one live planner seat has NO
 * invitation email at all (it predates the email being stored), so an
 * email-only match would have left the one hired planner on the platform with
 * no screen where the couple can see or remove them. Homeless is the failure;
 * shown twice is recoverable.
 *
 * PURE, so `planner-seats.test.ts` runs it.
 */

import { isBookedStatus } from './booked-status';
import { withEmbeddedPayments, type BookedByPaymentRow } from './booked-by-payment';

/** The seat kind a hired planner holds — never a guest-list Access level. */
export const PLANNER_SEAT_ROLE = 'wedding_planner_external';

function fold(email: string | null | undefined): string | null {
  const t = email?.trim().toLowerCase();
  return t ? t : null;
}

export function plannerSeatsForVendor<T extends { role_subtype: string; invitation_email: string | null }>(
  seats: readonly T[],
  vendorEmail: string | null,
  /** `contact_email` of EVERY planner booking on the event, this one included. */
  plannerVendorEmails: readonly (string | null)[],
): T[] {
  const mine = fold(vendorEmail);
  const claimed = new Set(plannerVendorEmails.map(fold).filter((e): e is string => e !== null));
  return seats.filter((s) => {
    if (s.role_subtype !== PLANNER_SEAT_ROLE) return false;
    const email = fold(s.invitation_email);
    if (email === null || !claimed.has(email)) return true;
    return email === mine;
  });
}

type InviteSeat = { user_id: string | null; display_label: string | null; invitation_email: string | null; invitation_expires_at: string | null };

/**
 * MAY THE HOSTS INVITE THIS PLANNER NOW? Booked ("booked" as every list says it, a logged payment included), and nobody
 * holds or waits on an invitation for them. An invitation that ran out is not one: it can be sent again.
 *
 * ✍️ A planner added by hand has no email on the booking, so the hosts type it on the card, and the seat is known by
 * the name the invitation carries (`display_label`). A seat with neither email nor name may be theirs: no second one.
 */
export function plannerMayBeInvited(
  planner: { booked: boolean; name: string; email: string | null; offPlatform: boolean },
  seats: readonly InviteSeat[],
  now: number,
): boolean {
  if (!planner.booked) return false;
  const email = fold(planner.email);
  if (email === null && !planner.offPlatform) return false;
  const name = plannerInviteLabel(planner.name);
  return !seats.some((s) => {
    const live = Boolean(s.user_id) || !s.invitation_expires_at || new Date(s.invitation_expires_at).getTime() > now;
    if (!live) return false;
    if (email !== null) return fold(s.invitation_email) === email;
    return s.display_label ? plannerInviteLabel(s.display_label) === name : fold(s.invitation_email) === null;
  });
}

/** The name an invitation carries, as `inviteHost` stores it. */
export const plannerInviteLabel = (name: string): string => name.trim().slice(0, 80).trim();

type PlannerBooking = BookedByPaymentRow & { category: string | null; vendor_payments?: { payment_refused_at: string | null }[] | null };

/**
 * WHY THE HOSTS' INVITATION IS REFUSED, asked where the seat is written: the same "booked" as the card's (its status, or a
 * payment logged to a planner added by hand). `null` = it may go. An unread booking is never a yes.
 */
export function plannerInviteRefusal(booking: PlannerBooking | null | 'unread'): string | null {
  if (booking === 'unread') return 'We couldn’t check this booking just now. Try again in a moment.';
  if (!booking || booking.category !== 'planner_coordinator') return 'Open your coordinator’s own page to invite them.';
  return isBookedStatus(withEmbeddedPayments([booking])[0]!.status) ? null : 'Book your coordinator first. Then you can invite them.';
}

type StandingSeat = { user_id: string | null; display_label: string | null; invitation_email: string | null };
type PlannerRow = { vendor_name: string | null; contact_email: string | null };

/**
 * 🚪 WHO CAN STILL OPEN THE EVENT once a coordinator is booked no more: a seat added by hand is never taken away by itself, so the
 * page says it stands. `theirs` = the seats that carry this booking's email or name. With none, and the booking ENDED, `these` =
 * the coordinator seats that no other booking's email or name claims: named, never said to be this coordinator's.
 */
export function seatsStillStanding<T extends StandingSeat>(
  seats: readonly T[],
  booking: PlannerRow,
  otherPlanners: readonly PlannerRow[],
  ended: boolean,
): { whose: 'theirs' | 'these'; seats: T[] } | null {
  const carries = (s: T, b: PlannerRow) =>
    (fold(s.invitation_email) !== null && fold(s.invitation_email) === fold(b.contact_email)) ||
    (fold(s.display_label) !== null && fold(s.display_label) === fold(b.vendor_name));
  // A seat is live by its person, never by `accepted_at`.
  const live = seats.filter((s) => s.user_id);
  const theirs = live.filter((s) => carries(s, booking));
  if (theirs.length > 0) return { whose: 'theirs', seats: theirs };
  const unclaimed = ended ? live.filter((s) => !otherPlanners.some((b) => carries(s, b))) : [];
  return unclaimed.length > 0 ? { whose: 'these', seats: unclaimed } : null;
}
