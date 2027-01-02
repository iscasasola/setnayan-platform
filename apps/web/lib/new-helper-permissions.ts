import { withArea, type ModeratorPermissions } from './delegate-areas';

/**
 * WHAT A NEW HELPER STARTS WITH (owner, 2 Jan 2027: "New helpers start with Budget closed until the host opens it").
 *
 * View on every part, edit on none, and Budget Off: saved exactly as the host's own switch saves it (`withArea` names it in
 * `hosts_off`, which is what the database asks), so the host opens it with the same switch. Only a seat that is being made
 * starts here. A helper who is already on an event keeps what they have, and so does a coordinator.
 */
export const NEW_HELPER_PERMISSIONS: ModeratorPermissions = withArea(
  {
    edit_all: false,
    checkout: false,
    invite_hosts: false,
    remove_hosts: false,
    areas: {
      guest_list: 'view',
      seat_plan: 'view',
      schedule: 'view',
      vendors: 'view',
      invitations: 'view',
      mood_board: 'view',
      photos: 'view',
    },
  },
  'budget',
  null,
);

/** The roles a helper's seat is written with. */
export function isHelperRole(role: string): boolean {
  return role === 'viewer' || role === 'family_helper';
}
