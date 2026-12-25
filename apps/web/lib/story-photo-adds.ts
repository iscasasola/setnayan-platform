/**
 * lib/story-photo-adds.ts — 📅 WHEN A BOOKED SUPPLIER MAY ADD TO THE STORY ("From your camera").
 *
 * Owner, 20 Dec 2026, verbatim: *"adding a supplier to be registered for the event. and adding photos will work for 30
 * days after the event"*. The days are counted by the one gate the guests' phone photos use (`afterTheDayAdds`:
 * Manila's calendar, the event's last day), so the two can never answer differently.
 *
 *   · the event is over, the 30 days are running → open to the booked recommended pick
 *   · the 30 days have passed, or the event was put away → closed. What was added stays, and the shop may still remove it
 *   · before that, or with no date → as it was: once the service is confirmed complete
 *   · a reported delivery problem freezes it, whatever the day
 *
 * The page, the client page's card and the save all ask this. PURE — no I/O.
 */
import { addsStillTaken, AFTER_THE_DAY_ADD_DAYS, type AfterTheDayAdds } from './after-the-day-adds';
import { formatPapicDayInWords } from './papic-window';

export type StoryAdds = 'open' | 'early' | 'frozen' | 'closed';

export function storyAdds(o: { gate: AfterTheDayAdds; booked: boolean; confirmed: boolean; disputed: boolean }): StoryAdds {
  if (!addsStillTaken(o.gate)) return 'closed';
  if (o.disputed) return 'frozen';
  if (o.confirmed) return 'open';
  return o.gate.state === 'open' && o.booked ? 'open' : 'early';
}

/** "You can add until Sunday, 17 January." — nothing when the event has no date to count from. */
export function storyAddsUntilWords(gate: AfterTheDayAdds, nowMs?: number): string | null {
  const day = formatPapicDayInWords(gate.closesDay, nowMs);
  return day ? `You can add until ${day}.` : null;
}

/** "Adding closed on Sunday, 17 January." An event put away early has no such day to name. */
export function storyAddsClosedWords(gate: AfterTheDayAdds, nowMs?: number): string {
  const day = gate.state === 'over' ? formatPapicDayInWords(gate.closesDay, nowMs) : null;
  return day ? `Adding closed on ${day}.` : 'Photos and clips can no longer be added.';
}

/** Before the event is over: when it opens. Null when there is no date to say. */
export function storyAddsOpensWords(gate: AfterTheDayAdds, nowMs?: number): string | null {
  const day = gate.state === 'not_yet' ? formatPapicDayInWords(gate.lastDay, nowMs) : null;
  return day ? `You can add your photos and clips once the event is over, for ${AFTER_THE_DAY_ADD_DAYS} days after ${day}.` : null;
}

/** The save's own answer when adding is not open. */
export function storyAddsRefusal(adds: Exclude<StoryAdds, 'open'>, gate: AfterTheDayAdds): string {
  if (adds === 'closed') return storyAddsClosedWords(gate);
  if (adds === 'frozen') return 'On hold until the reported delivery problem is sorted out.';
  return storyAddsOpensWords(gate) ?? 'You can add once your service is marked complete.';
}
