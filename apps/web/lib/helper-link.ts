import { ACCESS_SEAT_KIND } from './guest-access';

/**
 * 🔗 THE LINK A HELPER JOINS BY (walk, 1 Jan 2027: a helper picked months ahead could join only after the Invitation went out). The hosts
 * send it themselves; one person, one use, seven days. `accept_event_invitation` decides; these are the words and the shape.
 */
export const HELPER_LINK_DAYS = 7;
/** `ACCESS_SEAT_KIND.limited_helper`. */
export const HELPER_SEAT_KIND = ACCESS_SEAT_KIND.limited_helper;

/** A limited helper's seat given to a guest: the one seat whose link names no email. */
export const isHelperLinkSeat = (seat: { guest_id: string | null; role_subtype: string }): boolean =>
  Boolean(seat.guest_id) && seat.role_subtype === HELPER_SEAT_KIND;

/** "Jan 8": the link's last day, as the calendar in Manila reads it. */
export const linkUntilWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });

/** May this account take the link? The database asks the same at the press; this is for the words before it. */
export type HelperLinkAnswer = 'open' | 'already' | 'someone_else';
export function helperLinkAnswer(input: {
  seatGuestId: string;
  /** This account's own row on the event. */
  own: { member_type: string; guest_id: string | null } | null;
  /** The account the guest's invitation is saved to. */
  savedTo: string | null;
  userId: string;
  inABookedShop: boolean;
}): HelperLinkAnswer {
  const { own, savedTo, seatGuestId, userId, inABookedShop } = input;
  if ((own && own.member_type !== 'guest') || inABookedShop) return 'already';
  if (own?.guest_id && own.guest_id !== seatGuestId) return 'someone_else';
  if (savedTo && savedTo !== userId) return 'someone_else';
  return 'open';
}
