import { singletonRoleDuplicateMessage, type GuestRole } from '@/lib/guests';

/** Add a guest's refusals, by the fixed key `createGuest` puts in its redirect. Read by the page's banner and by the
 *  door that answers in place (`app/_actions/stay-registry/guests.ts`). */
const ERROR_COPY: Record<string, string> = {
  missing_name: 'Please enter both first and last name.',
  missing_side: 'Choose which side this guest is on.',
  missing_group: 'Choose a group category for this guest.',
  invalid_role: 'Invalid role selection.',
  invalid_rsvp: 'Invalid RSVP status.',
  invalid_meal: 'Invalid meal preference.',
  finalized: 'Your guest list is finalized — the guest count is locked and can no longer be changed.',
  save_failed: 'Couldn’t add this guest — nothing was saved. Try again.',
  plus_one_failed: 'The guest was added, but their plus-one couldn’t be saved. Add the plus-one from their card.',
};

/** A2-D7 (SW-RAWDB): fixed words for a known key; `dup_<role>` names the role; anything else is the fallback. The
 *  address bar's own text is never printed. */
export function newGuestErrorWords(raw: string): string {
  const known = ERROR_COPY[raw];
  if (known) return known;
  const dup = /^dup_(bride|groom|wali|imam|wakil)$/.exec(raw);
  if (dup) return singletonRoleDuplicateMessage(dup[1] as GuestRole);
  return 'Couldn’t add this guest — nothing was saved. Try again.';
}
