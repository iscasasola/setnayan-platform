/**
 * 🙈 A PRINT MADE BY SOMEBODY THE HOST DID NOT GIVE THE GUEST LIST — it still prints, and it says why it has no names.
 *
 * The seating pack (`seating/print`), the entrance chart (`seating/print?chart=…`) and the caterer's sheet
 * (`seating/caterer`) are reached by every accepted helper: `events_moderator_read` admits them all. What the guest read
 * gives back depends on whether the host shared the guest list, and an RLS refusal arrives as ZERO ROWS WITH NO ERROR. So a
 * helper the host gave the seat plan alone downloaded a complete-looking, empty document — table signs saying "0 seated",
 * a directory of "— no one seated —", a chart saying "No one is seated yet", a caterer's sheet of "0 confirmed" — which
 * reads exactly like a wedding nobody was invited to. The disease the repo names first: a refusal that renders identically
 * to emptiness.
 *
 * Refusing the file would be wrong the other way: it would strip the table signs and their QR codes from somebody the host
 * DID give the seat plan to. So the file is made, without names, and carries ONE line saying why.
 *
 * 🔑 WHO IS "NOT GIVEN" is the question the Seat plan page itself asks before it draws (`isDelegateWithoutArea(viewer,
 * 'guest_list')`, lib/event-viewer.ts — the TS mirror of `moderator_area_level`, the function the guests read policy
 * asks). Never a second copy of the rule: the couple and a stranger are never "not given"; a helper the host granted the
 * guest list (View or Edit) is never "not given".
 *
 * PURE — the routes read the viewer; the layouts take a boolean.
 */
import { isDelegateWithoutArea, type EventViewer } from './event-viewer';

/** The line on place cards printed by somebody who is not handed the guests' codes (`mayHandOutGuestCodes`). */
export const CARDS_WITHOUT_CODES = 'These cards are without the guests’ codes. A host can print them with the codes.';

/** The line a print carries in place of the names it was not given. */
export const GUEST_NAMES_NOT_GIVEN = 'Guest names not shown — you were not given the guest list.';

/** The same reason where one part of the sheet would otherwise say "no one seated" or "none recorded". */
export const NOT_GIVEN_HERE = 'Not shown — you were not given the guest list.';

/** A table's names cell, in place of "— no one seated —". */
export const NAMES_NOT_SHOWN_CELL = '— names not shown —';

/** True when this viewer is a helper the host did NOT share the guest list with — the one case a print withholds names. */
export function guestNamesWithheld(viewer: EventViewer): boolean {
  return isDelegateWithoutArea(viewer, 'guest_list');
}

/**
 * 🪑 THE SIBLING: A HELPER GIVEN THE GUEST LIST BUT NOT THE SEAT PLAN. The tables and seats are the seat plan's
 * (`event_tables`, `event_seat_assignments` — `moderator_area_level(…, 'seat_plan')`), and that refusal is zero rows
 * too: the caterer's sheet put every guest under "Not seated yet", a wedding nobody had been seated at. The sheet still
 * prints — the meals are the guest list's, which WAS given — and says why it has no tables.
 */
export const SEAT_PLAN_NOT_GIVEN = 'Tables not shown — you were not given the seat plan.';

/** The same reason where one part of the sheet would otherwise say "No one seated yet" or name a guest's table. */
export const SEATS_NOT_GIVEN_HERE = 'Not shown — you were not given the seat plan.';

/** True when this viewer is a helper the host did NOT share the seat plan with (the same question, its own area). */
export function seatPlanWithheld(viewer: EventViewer): boolean {
  return isDelegateWithoutArea(viewer, 'seat_plan');
}
