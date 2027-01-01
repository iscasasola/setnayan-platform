import type { createAdminClient } from '@/lib/supabase/admin';
import { withoutBackstage } from '@/lib/chapter-section';
import { dayMomentOf, dayNowNext, liveOrder } from '@/lib/day-moment';
import type { EventClockRow } from '@/lib/event-clock';
import { eventClockNow, venueTimezone } from '@/lib/event-clock.server';
import { asDayMessageTo, type DayMessageTo } from '@/lib/guest-day-message-rule';
import { isGuestNowTriggerEnabled } from '@/lib/guest-now-trigger';
import { readGuestSession } from '@/lib/guest-session';
import type { readPublicSchedule } from './loaders';

export type DayMessageEvent = EventClockRow & { event_id: string; venue_latitude: number | null; venue_longitude: number | null };

type On = { schedule: typeof readPublicSchedule; now?: () => number; pass?: typeof readGuestSession };

/**
 * 💬 IS "MESSAGE THE HOSTS" REALLY OPEN FOR THIS GUEST, NOW? For a page that is not the Event Hub (the closed reply page).
 * The Hub's own rule — The Day is open, and the program's last moment is not over (`liveOrder`) — and the route's
 * (`/api/guest/day-message`): this browser's pass is this guest's, and messages are not turned off for them. Anything
 * unread is no door: a door that then refuses is worse than none.
 */
export async function dayMessageDoorFor(admin: ReturnType<typeof createAdminClient>, event: DayMessageEvent, guestId: string, on: On): Promise<DayMessageTo | null> {
  const nowMs = (on.now ?? Date.now)();
  const clock = eventClockNow(event, { nowMs });
  if (!event.event_date || !clock.theDayOpen) return null;
  try {
    const [session, schedule, to, off] = await Promise.all([
      (on.pass ?? readGuestSession)({ eventId: event.event_id }),
      on.schedule(admin, event.event_id),
      admin.rpc('guest_day_message_goes_to', { p_event_id: event.event_id }),
      admin.from('event_blocked_users').select('id').eq('event_id', event.event_id).eq('blocked_guest_id', guestId).limit(1),
    ]);
    if (session?.event_id !== event.event_id || session.guest_id !== guestId || schedule.scheduleUnreadable || to.error || off.error) return null;
    if ((off.data ?? []).length > 0) return null;
    const nn = dayNowNext({ blocks: withoutBackstage(schedule.scheduleBlocks), eventTz: venueTimezone(event), nowMs, nowTrigger: isGuestNowTriggerEnabled(), closesMs: clock.closesMs });
    return liveOrder({ moment: dayMomentOf(nn), ticketHolder: true }).includes('message') ? asDayMessageTo(to.data) : null;
  } catch {
    return null;
  }
}
