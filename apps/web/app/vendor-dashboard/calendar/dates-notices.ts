import { DAILY_CAPACITY_MAX } from '@/lib/vendor-tier-caps';
import type { SupplierOutcomeTone } from '../_components/supplier-toast';

/**
 * Every calendar action's outcome (`calendar/actions.ts` — `?notice=`, and `?gnotice=` inside the Customers ⚙), said once
 * by Customers' toast and kept as the status line. Moved here from `customers/page.tsx` unchanged, so the page and the
 * stay door (`app/_actions/stay-registry/supCalendar.ts`, which says a refusal on the row it was pressed on — owner
 * 2026-10-26 "a save never resets the screen") read ONE set of words.
 */
export const DATES_NOTICES: Readonly<Record<string, { tone: SupplierOutcomeTone; text: string; retry?: boolean }>> = {
  block_added: { tone: 'ok', text: 'Marked not available. Clients see only “unavailable”.' },
  block_gone: { tone: 'note', text: 'That was already taken off. This is your calendar now.' },
  block_removed: { tone: 'ok', text: 'Open again — bookable on Setnayan.' },
  client_imported: { tone: 'ok', text: 'Booking from outside added. It holds that date on your schedule now.' },
  capacity_saved: { tone: 'ok', text: 'How many a day — saved.' },
  capacity_clamped: { tone: 'note', text: `Saved at ${DAILY_CAPACITY_MAX} a day — the most a calendar takes.` },
  pool_saved: { tone: 'ok', text: 'Saved — those services share that schedule now.' },
  waitlist_notified: { tone: 'ok', text: 'Told them — the clients waiting know the date is open.' },
  waitlist_settings_saved: { tone: 'ok', text: 'Waiting list saved.' },
  waitlist_picked: { tone: 'ok', text: 'Picked — they hold their place for that date.' },
  waitlist_picked_untold: { tone: 'note', text: 'Picked — they hold their place for that date. We couldn’t send them the notice, so please tell them.' },
  waitlist_taken: { tone: 'note', text: 'Someone in your shop just picked that client. Nothing else changed.' },
  waitlist_full: { tone: 'note', text: 'That date’s waiting list is full. Raise how many a date to pick more.' },
  waitlist_not_in_plan: { tone: 'note', text: 'A waiting list comes with the paid plans. Nothing changed.' },
  waitlist_none: { tone: 'note', text: 'No one is waiting on that date yet.' },
  day_state_saved: { tone: 'ok', text: 'Day updated. Clients see only “unavailable”.' },
  day_state_cleared: { tone: 'ok', text: 'Day reopened — it’s bookable again.' },
  calendar_created: { tone: 'ok', text: 'Schedule made.' },
  calendar_saved: { tone: 'ok', text: 'Schedule saved.' },
  booking_window_saved: { tone: 'ok', text: 'How far away you take bookings — saved.' },
  bad_dates: { tone: 'bad', text: 'Those dates don’t work. Check the first and last day.', retry: true },
  bad_name: { tone: 'bad', text: 'It needs a name. Nothing was saved.', retry: true },
  bad_pool: { tone: 'bad', text: 'Pick which schedule it belongs to. Nothing was saved.', retry: true },
  bad_capacity: { tone: 'bad', text: 'How many a day must be 1 or more. Nothing was saved.', retry: true },
  bad_booking_window: { tone: 'bad', text: 'Pick At least and At most from the list. Nothing was saved.', retry: true },
  save_failed: { tone: 'bad', text: 'That did not go through. Nothing changed — please try again.', retry: true },
  // Who may: the row rules (the schedules and the settings are the owner's; the days and the waiting list also a Shop Manager's).
  owner_only: { tone: 'bad', text: 'Only the shop’s owner can change this. Nothing was saved.' },
  managers_only: { tone: 'bad', text: 'The shop’s owner or a Shop Manager does this. Nothing was saved.' },
  // 📅 Expo mode (owner 2026-11-24): a teammate holds these dates; only they can book them until they let them go.
  date_held: { tone: 'bad', text: 'Held by a teammate for expo mode — only they can book these dates until they let them go.' },
};

/**
 * The outcomes that are NOT a save — every `bad` one, and the five `note`s that say nothing happened (a client just picked, a full waiting
 * list, a plan without one, nobody waiting, a closure already taken off). `capacity_clamped` is a note too, but it DID save (at the most a day).
 */
const NOTHING_HAPPENED = new Set(['waitlist_full', 'waitlist_taken', 'waitlist_not_in_plan', 'waitlist_none', 'block_gone']);

/** The sentence for a calendar outcome that did not save, or null when it saved (or is not a calendar outcome). */
export function datesRefusal(notice: string | null): string | null {
  if (!notice) return null;
  const n = DATES_NOTICES[notice];
  return n && (n.tone === 'bad' || NOTHING_HAPPENED.has(notice)) ? n.text : null;
}
