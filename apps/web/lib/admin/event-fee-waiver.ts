/**
 * 🎉 THE BOOKING FEE FOR ONE EVENT — the admin switch (owner 13 Dec 2026: "All suppliers for Cale-Ice will have no
 * booking fee for that event"; migration 20271386054196). An intent on `setEventFaceMode` (the event page's action
 * budget is at its ceiling), gated like every other booking-fee setting: Prices & promos · Escalated.
 *
 * Waive: no supplier on the event is charged from now on, and every unpaid fee on it becomes ₱0
 * (`booking_fee_event_waive`). Charge again: new bookings on the event are charged; a fee already waived stays waived
 * (`booking_fee_event_unwaive`). Pure: the words and the intents, read by the action and the page.
 */
export const EVENT_FEE_WAIVE_INTENT = 'booking_fee_waive';
export const EVENT_FEE_CHARGE_INTENT = 'booking_fee_charge';
/** Who may flip it — the same area and level as the other booking-fee switches (`saveFeeReviewMin`). */
export const EVENT_FEE_WAIVER_AREA = 'prices_promos' as const;
export const EVENT_FEE_WAIVER_LEVEL = 'escalated' as const;

export function isEventFeeWaiverIntent(raw: unknown): raw is typeof EVENT_FEE_WAIVE_INTENT | typeof EVENT_FEE_CHARGE_INTENT {
  return raw === EVENT_FEE_WAIVE_INTENT || raw === EVENT_FEE_CHARGE_INTENT;
}

export const EVENT_FEE_WAIVER_NOTICE: Record<string, string> = {
  fee_waived: 'No supplier on this event pays a booking fee now. Any unpaid fee on it was waived to ₱0.',
  fee_charged: 'New bookings on this event carry the booking fee again. Fees already waived stay waived.',
};
export const EVENT_FEE_WAIVER_ERROR: Record<string, string> = {
  fee_waiver_not_allowed: 'Only an admin with Prices & promos (escalated) can change the booking fee for an event. Nothing changed.',
  fee_waiver_failed: 'The database refused the change. Nothing changed.',
};

/** The one line the event record shows. `null` = the read failed: say so, never "charged". */
export function eventFeeWaiverLine(state: { waived: boolean; since: string | null } | null): string {
  if (state === null) return "Couldn't read whether this event carries the booking fee.";
  return state.waived
    ? 'No booking fee for this event. No supplier on it pays one.'
    : 'Suppliers on this event pay the booking fee as usual.';
}
