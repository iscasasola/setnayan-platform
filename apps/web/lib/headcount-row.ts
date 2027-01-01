/**
 * headcount-row.ts — the words of Guests › Setup's FINALIZE GUEST LIST row and
 * its confirm (owner 2026-10-07, DECISION_LOG "GUESTS › SETUP"; HOME_AND_GUESTS_CHECK
 * G31 · G37). Finalize closes replies; the event's HOSTS can reopen it (owner, the
 * same day: *"the host of the event not the supplier and coordinator always have
 * the power to unfinalize it as needed"*) — this replaced the earlier one-way ruling.
 *
 * ⚖ *"finalize should be inside the Setup. not on its current location"*
 * (owner, 2026-10-07): the roster's Finalize — which sat above the List · Map ·
 * Setup switcher for every list — moved into Setup as ONE row next to Reply by,
 * for every list, as it was. (This replaces the earlier per-head gate, which
 * hid the row unless a booked supplier priced per head.)
 *
 * 🔒 THE WORDS ARE LOCK · UNLOCK (owner 11 Dec 2026, Guests settings redesign: *"The Primary button here is the lock
 * Guestlist"*). Only the words a host reads changed: the action, the stored stamp and these names still say finalize.
 *
 * Pure: no I/O.
 */

/* ── THE WORDS (HOME_AND_GUESTS_CHECK G31 · G37, verbatim except where the
   prototype promised a date lock: since 2026-09-30 NO date locks the list —
   `lib/guest-list-closed.ts` — so the row never says it locks by itself). ── */
export const FINALIZE_LOCKED_TITLE = 'Guest list locked';
export function headcountOpenLine(): string {
  return 'It stays open until you lock it.';
}
export function headcountLockedLine(heads: number | null): string {
  return heads
    ? `Locked at ${heads} heads. Your suppliers price for it; guests can no longer reply.`
    : 'Locked. Guests can no longer reply.';
}
/**
 * 🔢 WHY THE NUMBER IS BIGGER THAN WHO SAID YES. The list locks at the bigger of the two: the guest count the hosts planned,
 * or who is coming (`finalizeGuestList`, lib/pax.ts). When the plan set it, the card and the confirm say so in one line —
 * "Lock at 40 heads?" over 15 yeses gave no reason. Null when the list itself set the number, or the yeses were not read.
 */
export function plannedCountLine(v: { heads: number | null; attending: number | null; planned: number | null }): string | null {
  if (v.heads === null || v.attending === null || v.heads !== v.planned || v.heads <= v.attending) return null;
  return `${v.attending} said yes. You planned ${v.heads}, and the list locks at the bigger number.`;
}
export const FINALIZE_NOW_LABEL = 'Lock guest list';

/** The one confirmation (owner: *"a confirmation Finalize | Not Now"*). It never says "cannot be undone":
 *  the hosts can reopen (owner 2026-10-07, *"…always have the power to unfinalize it as needed"*). */
export const FINALIZE_SHEET = {
  eyebrow: 'Lock the guest list',
  title: (heads: number) => `Lock at ${heads} heads?`,
  body: () => 'Guests can’t reply after this. You can unlock it any time.',
  confirm: 'Lock',
  cancel: 'Not now',
} as const;

/** The hosts' way back (owner 2026-10-07) — on the locked row, for the event's hosts only. */
export const REOPEN_LABEL = 'Unlock guest list';

/** Under that line, when a booked supplier is priced by the head: the lock itself moves no price (a change does, agreed). */
export const LOCK_MOVES_NO_PRICE = 'Locking doesn’t change any price.';
