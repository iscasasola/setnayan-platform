/**
 * WHY THE EVENT'S SUPPLIER CHATS ARE CLOSED TO SOMEBODY, IN WORDS (25 Dec 2026). The database decides
 * (`seat_is_out_of_the_chats`, `seat_is_a_suppliers`); this says the same, so a closed list never reads as an empty one.
 */
import { coordinatorSwitchedOff, type ModeratorPermissions } from './delegate-areas';
import { COORDINATOR_SEAT_ROLE } from './events-you-run';
import { SUPPLIER_SEAT_CHATS, type SupplierSeatKind } from './supplier-seat';

export const CHATS_SWITCHED_OFF = 'The hosts turned your access off, so the chats with their suppliers are closed to you.';
export const CHATS_NOT_SHARED = 'The hosts have not opened Suppliers to you, so the chats with them are closed to you.';

export function closedChatsWords(input: {
  supplierSeat: SupplierSeatKind | null;
  roleSubtype: string | null;
  permissions: ModeratorPermissions | null;
}): string | null {
  if (input.supplierSeat) return SUPPLIER_SEAT_CHATS[input.supplierSeat];
  if (input.roleSubtype === null) return null;
  if (input.roleSubtype === COORDINATOR_SEAT_ROLE) return coordinatorSwitchedOff(input.permissions) ? CHATS_SWITCHED_OFF : null;
  const areas = input.permissions?.areas;
  return areas && 'vendors' in areas && !areas.vendors ? CHATS_NOT_SHARED : null;
}
