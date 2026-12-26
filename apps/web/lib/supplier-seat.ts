/**
 * A SUPPLIER'S SEAT ON THE EVENT, IN WORDS (25 Dec 2026).
 *
 * "They only see these specific parts" (owner, 8 Nov 2026): a supplier the hosts opened a part to has a seat that opens
 * that part. A coordination shop has the rest once it is booked. The database decides who that is (`supplier_seats`,
 * migration 20271403505218); this file only says it, the same to the hosts and to the supplier.
 */
import { DELEGATE_AREA_LABEL, DELEGATE_AREAS, resolveAreaLevel, type DelegateArea, type ModeratorPermissions } from './delegate-areas';

/** `supplier` proposes changes; `coordination` = a coordination shop not booked for it yet. */
export type SupplierSeatKind = 'supplier' | 'coordination';

export type SupplierSeat = { kind: SupplierSeatKind; vendorProfileId: string; shopName: string | null };

/** Parts a booked supplier's seat never opens, whatever is stored (`moderator_area_level`). */
const NEVER_A_SUPPLIERS: readonly DelegateArea[] = ['payments', 'photos'];

export function openedParts(permissions: ModeratorPermissions | null, kind: SupplierSeatKind): DelegateArea[] {
  return DELEGATE_AREAS.filter(
    (a) => !(kind === 'supplier' && NEVER_A_SUPPLIERS.includes(a)) && resolveAreaLevel(permissions, a) !== null,
  );
}

/** The seat plan is drawn with the guests' names, so Seats alone opens nothing to look at — said wherever it is so. */
export const SEATS_WAIT_LINE = 'Seats opens together with Guests.';
export const seatsWaitOnGuests = (parts: readonly DelegateArea[]): boolean => parts.includes('seat_plan') && !parts.includes('guest_list');

/** Every booked supplier has the board on their own client page; Off closes the event's own Mood Board to them. */
export const BOARD_ON_THEIR_PAGE_LINE = 'They still see the board on their own client page, as every booked supplier does.';

/** The one line the supplier reads on every page of the event. */
export function openedPartsWords(parts: readonly DelegateArea[], kind: SupplierSeatKind): string {
  const opened = `Opened to you: ${parts.map((a) => DELEGATE_AREA_LABEL[a]).join(', ') || 'nothing yet'}.${seatsWaitOnGuests(parts) ? ` ${SEATS_WAIT_LINE}` : ''}`;
  return kind === 'coordination'
    ? `${opened} The rest opens once the hosts book you.`
    : `${opened} To change something, propose it from your client page.`;
}

/** What the hosts read under that seat, so the switch or the parts promise what they give. */
export const SUPPLIER_SEAT_NOTE: Readonly<Record<SupplierSeatKind, string>> = {
  coordination: 'Not booked yet: On opens Guests, Seats, Schedule, Suppliers, the Hub and the Mood Board. The rest opens once you book them.',
  supplier: 'They see only the parts you open. They propose changes; you decide.',
};

/** What the hosts read as this person's role. */
export const SUPPLIER_SEAT_ROLE: Readonly<Record<SupplierSeatKind, string>> = {
  coordination: 'Coordinator · not booked yet',
  supplier: 'Supplier',
};

/** The event's Chats page for that seat: the other suppliers' chats are the hosts' and their team's. */
export const SUPPLIER_SEAT_CHATS: Readonly<Record<SupplierSeatKind, string>> = {
  coordination: 'The chats with the event’s suppliers open once the hosts book you. Your own chat with the hosts is in your shop’s Chats.',
  supplier: 'The chats with the event’s suppliers are for the hosts and their team. Your own chat with the hosts is in your shop’s Chats.',
};
