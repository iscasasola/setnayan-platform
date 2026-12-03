import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { InlineNotice } from '@/app/_components/notices/inline-notice';
import { eventCalled, leftEventLine } from '@/lib/leave-event';

/**
 * "You left <event>." — Home's one closable line after "Leave this event" (owner 3 Dec 2026; drawing
 * `event_hub_exit_and_leave_2026-12-03_fable`, frame 5 "After leaving"). The house notice (`InlineNotice`, news,
 * closable): its close is remembered like every other notice's.
 *
 * 🔒 The address carries only the event's id (`?left_event=`). The name is read from the person's OWN membership of
 * that event, and only one they hid (`hidden_at` set) — so the address can never make Home name an event that is not
 * theirs, or say "You left" about one they are still in. Nothing to read → no line.
 */
export async function LeftEventLine({ userId, eventId }: { userId: string; eventId: string | undefined }) {
  if (!eventId || !/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const { data, error } = await createAdminClient()
    .from('event_members')
    .select('events:event_id ( display_name, event_type )')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .not('hidden_at', 'is', null)
    .maybeSingle();
  if (error) {
    logQueryError('LeftEventLine (event_members)', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const ev = (data as { events: { display_name: string | null; event_type: string | null } | null } | null)?.events;
  if (!ev) return null;
  return <LeftEventNotice eventId={eventId} called={eventCalled(ev.display_name, ev.event_type)} />;
}

/** The line itself — the view the reader above draws, and the dev lab draws with sample words. */
export function LeftEventNotice({ eventId, called }: { eventId: string; called: string }) {
  return <InlineNotice kind="news" noticeKey={`left-event:${eventId}`} title={leftEventLine(called)} className="mb-4" />;
}
