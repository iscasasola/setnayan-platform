## 2026-12-09 · fix(on the day): the supplier's Papic camera and the Hub's "today" stay open until the day ends

This follows B1 (#8929), which moved the supplier's live console onto the one event clock. Two readers beside it still kept a midnight calendar.

- **The supplier's Papic capture page** (`vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx`) opened its shutter only while `bookedDate === phToday()`. The camera shut at 00:00 mid-reception, and day 2 of a two-day event never opened it.
  - It now asks the clock exactly as the console does: `clockPartOpen(eventClockOf(row), 'supplier_today')`. That is 06:00 on the day to 06:00 the morning after the last day, venue time. No new window.
  - The album's "the event has ended" now follows the clock too: after The Day closes, not at midnight on the first day.
  - A refused read of the event's clock shows `PapicReadFailed` with Try again, never a camera that reads as "not today".
  - The look-back gallery is unchanged: it opens on any day.
- **The supplier Hub's `hasDayToday`** (`lib/vendor-day-picker.ts`) compared one booked date with "today". It ignored day 2 of a multi-day event and had no caller left.
  - It now takes event clocks and asks the same part.
  - The Hub page (`vendor-dashboard/on-the-day/page.tsx`) uses it for the picked booked event. "Today", the "live page opens on …" note, the saved strip's `liveToday` and that event's row in the Hub ▾ all follow the clock (`hubWhenOnTheClock`, `lib/hub-events.ts`).
  - A refused clock read is said ("We couldn't load this event's day right now"), never "not today".
- 🔒 `live/[eventId]/papic/the-papic-camera-stays-open-until-the-day-ends.test.ts` pins this:
  - 00:30 the next day is open and 06:00 is closed;
  - day 2 is open for both the camera and the Hub;
  - a refused read is said;
  - neither page has a midnight "today" any more.
- `lib/the-event-has-one-clock.test.ts`, `lib/the-app-says-event-in-plain-words.test.ts` and `lib/the-walk-on-the-day.test.ts` now ask `hasDayToday` and `liveToday` of the clock instead of a booked date.

Not covered: the Hub still builds its list from booked dates. Only the picked event is corrected by its clock, so on day 2 the Hub opens on that event when it is asked for (`?event=`, the console's "not yet" door), and the other rows keep their dates' answer. The guests' own Papic camera has no calendar gate, so it is untouched.

SPEC IMPACT: None. This applies the existing one-clock rule (The Day runs 06:00 to 06:00) to two more supplier readers.
