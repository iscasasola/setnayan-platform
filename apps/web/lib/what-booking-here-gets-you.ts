/**
 * 🧾 WHAT BOOKING HERE GETS YOU — the panel's words, as data (owner 2026-12-09, DECISION_LOG "BOOKING FEE — ALL NINE
 * RECOMMENDATIONS APPROVED", plan #8939 § 4 "The panel" and § 8 item 6; drawing B in
 * `build-sessions/booking-fee-simpler-2026-12-09/`).
 *
 * The seven rows are the owner's seven points of 20 Sep, in his order — the ruling kept word for word at the top of
 * `lib/event-access-stage.ts` ("when they pay the booking fee, that is when we unlock the rest of the controls for that
 * event"). Under each title, what opens TODAY, traced from the callers of the fee gate (`resolveEventFeeGate`,
 * `eventFeeBlocksAction`, the SQL twin `vendor_event_fee_gate_stage`). Then one short group for what the booking itself
 * brings with no fee, and the shipped free rule, word for word (`FEE_FREE_RULE`, never retyped here).
 *
 * Honest by construction (plan § 4, "Found while mapping"):
 *   · Row 5 on a FREE booking leaves out "Add your finished work": a free booking opens the album but the credits that
 *     would let it add anything are not granted (the 24 Nov ruling is not built).
 *   · Row 6 says "your album and your work" — never "you are named in their story": being named does not wait for the
 *     fee today, so the panel does not sell it as something the fee opens.
 *   · The lift in Find is left out: it would read as a promise about rank.
 *
 * It reads nothing. The surface decides only whether the booking is free (`feeForecast.tone === 'good'`, the shipped
 * forecast's free arms), which turns the heading into "Open now".
 */
import { FEE_FREE_RULE } from './booking-fee-who-words';

export type BookingValueRow = {
  /** The owner's point, 1–7, in his order. */
  point: number;
  title: string;
  /** What opens today, in one or two short sentences. */
  opens: string;
  /** The shop's plan sizes this row (Papic, the story). */
  byPlan: boolean;
};

/** The seven points. `opens` for row 5 on a free booking comes from `bookingValueRows({ free: true })`. */
export const BOOKING_VALUE_ROWS: readonly BookingValueRow[] = [
  {
    point: 1,
    title: 'Full details and live updates',
    opens: "Exact venue, the day's timeline, the seat plan, dietary notes. Your trade's pages. Guest numbers as they change.",
    byPlan: false,
  },
  {
    point: 2,
    title: 'Requests to access features',
    opens: 'Ask the host to open parts of their event to you. Suggest changes.',
    byPlan: false,
  },
  {
    point: 3,
    title: 'Your Papic service for this event',
    opens: 'Your camera on the day. Your plan sets how much you shoot.',
    byPlan: true,
  },
  {
    point: 4,
    title: 'Event Hub access',
    opens: "Your day-of screen and your trade's tools. Your crew joins by QR.",
    byPlan: false,
  },
  {
    point: 5,
    title: 'The portfolio for this event',
    opens: 'Its photos count in your portfolio. Add your finished work. Put photos on your shop page.',
    byPlan: false,
  },
  {
    point: 6,
    title: 'Being part of their story',
    opens: "Your album and your work, in the couple's story.",
    byPlan: true,
  },
  {
    point: 7,
    title: 'Everything else that waits for the fee',
    opens: 'Your couple hears "confirmed". Your date is held. Their answers to your forms open.',
    byPlan: false,
  },
];

/** Row 5 on a free booking: the album opens, but nothing can be added to it yet (plan § 4, point 5). */
const PORTFOLIO_FREE = 'Its photos count in your portfolio. Put photos on your shop page.';

/** What the booking itself brings, with no fee needed. */
export const BOOKING_VALUE_NO_FEE: readonly { title: string; opens: string }[] = [
  { title: 'A review that counts', opens: 'Their review moves your stars.' },
  { title: 'The event joins your record', opens: 'Events done, medals and "Trusted by".' },
];

export const BOOKING_VALUE_WORDS = {
  /** The row on the customer's card that opens the panel. */
  rowTitle: 'What booking here gets you',
  rowLine: 'See what opens with this booking',
  heading: 'What booking here gets you',
  /** The group heading over the seven rows: a billed booking, then a free one. */
  paidKicker: 'When the fee is paid',
  paidHeading: 'All of this opens',
  freeHeading: 'Open now',
  noFeeKicker: 'With the booking itself',
  noFeeHeading: 'No fee needed',
  byPlan: 'By plan',
  /** The shipped free rule, word for word — the one home of who books free (`booking-fee-who-words.ts`). */
  freeRule: FEE_FREE_RULE,
  close: 'Close',
} as const;

/** The seven rows for this booking: on a free one, row 5 drops "Add your finished work". */
export function bookingValueRows({ free }: { free: boolean }): readonly BookingValueRow[] {
  if (!free) return BOOKING_VALUE_ROWS;
  return BOOKING_VALUE_ROWS.map((r) => (r.point === 5 ? { ...r, opens: PORTFOLIO_FREE } : r));
}
