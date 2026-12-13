## 2026-12-09 · fix(on the day): the supplier's scanner stays open until the day ends, not at midnight

Fault B1 (walk, 9 Dec). The supplier's live console, and the Scanner with it, closed at 00:00 Manila: the page compared the booked date with a midnight "today". A reception that ran past midnight lost its scanner mid-party, and day 2 of a two-day event never opened.

- `vendor-dashboard/on-the-day/live/[eventId]/page.tsx` now opens on the one event clock: `clockPartOpen(eventClockOf(row), 'supplier_today')`. That covers The Day from 06:00 on the first day to 06:00 the morning after the last day (`event_end_date`), venue time. The second clock (`phToday()`) is gone.
- A refused read of the event's clock shows `DayReadFailed` with Try again, never "not yet". Closed still goes back to the Hub on this event (F-W1-76).
- The day words and `focal.eventDate` still read the booked date, so they stay right after midnight.
- 🔒 `live/[eventId]/the-scanner-stays-open-until-the-day-ends.test.ts`: 00:30 the next day is open, 06:00 is closed, and day 2 of a two-day event is open.
- `lib/asking-is-not-a-day-of-thing.test.ts` and `lib/the-walk-on-the-day.test.ts` now pin the one-clock gate and the event-scoped `notYet` redirect instead of the midnight comparison.

SPEC IMPACT: None. This applies the existing one-clock rule (The Day runs 06:00 to 06:00) to the supplier console.
