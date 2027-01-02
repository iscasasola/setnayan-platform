import { openDateWords } from './event-date-options';

/**
 * 📅 NO DAY YET: WHAT GUESTS' CAMERAS DO NOW, AND THE DAYS THE HOSTS CONSIDER (walk 16 Nov 2026, EB-191; 2 Jan 2027).
 *
 * The line used to read "Switches on when you pick the day" on every event without a date, while Memories, which asks
 * the gate, said "Guests’ cameras are open now" on the same event. It now carries Memories' own line
 * (`papicGuestCamerasLine`, the gate's answer) and adds what the hosts have in mind, in the date sheet's own words.
 */
export function papicWaitsForTheDayWords(ev: Record<string, unknown>, guestCamerasLine: string): string {
  const open = openDateWords({
    mode: ev.date_mode,
    candidates: ev.date_candidates,
    windowStart: ev.date_window_start,
    windowEnd: ev.date_window_end,
    days: ev.event_days,
    months: ev.date_months, // 🗓 "Some months" (owner 2026-11-17)
  });
  // "in Feb · Apr 2027" reads as "considering Feb · Apr 2027" after "considering".
  const said = ev.date_mode === 'months' && open?.startsWith('in ') ? open.slice(3) : open;
  if (!said) return guestCamerasLine;
  return guestCamerasLine.endsWith('.') ? `${guestCamerasLine} You’re considering ${said}.` : `${guestCamerasLine} · you’re considering ${said}`;
}
