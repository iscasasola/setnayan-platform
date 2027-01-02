/**
 * NEXT_PUBLIC_GUEST_NOW_TRIGGER: guests' "Happening now" follows the part the hosts or the coordinator STARTED.
 *
 * ON by default (owner, 2 Jan 2027: "Follow the started part"). Only 'false' or '0' turns it off, and then guests read
 * the planned times alone. Until the first part is started the planned times decide either way
 * (`pickTriggerNowNext`, lib/run-of-show.ts). Before the day the program also says that its times may shift.
 *
 * Read on the server only; what it answers is handed to client components as a prop.
 */
export function isGuestNowTriggerEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_GUEST_NOW_TRIGGER;
  return v !== 'false' && v !== '0';
}
