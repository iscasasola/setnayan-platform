import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { Check } from 'lucide-react';
import { InlineNotice } from '@/app/_components/notices/inline-notice';
import { eventCalled, leftEventLine, leftNoteLine } from '@/lib/leave-event';

/**
 * "You left <event>." — Home's one closable line after "Leave this event" (owner 3 Dec 2026; drawing
 * `event_hub_exit_and_leave_2026-12-03_fable`, frame 5 "After leaving"). The house notice (`InlineNotice`, news,
 * closable): its close is remembered like every other notice's.
 *
 * 🔒 The address carries only the event's id (`?left_event=`). The name is read from the person's OWN membership of
 * that event, and only one they hid (`hidden_at` set) — so the address can never make Home name an event that is not
 * theirs, or say "You left" about one they are still in. Nothing to read → no line.
 *
 * Their leave note ("kept for you only") comes from `event_leave_notes`, which no API role can reach (RLS on, no
 * policy, no grant); this server read is pinned to the session's own account, so the couple can never read it. A
 * failed note read drops the note, never the line.
 */
export async function LeftEventLine({ userId, eventId }: { userId: string; eventId: string | undefined }) {
  if (!eventId || !/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const admin = createAdminClient();
  const [{ data, error }, noteRes] = await Promise.all([
    admin
      .from('event_members')
      .select('events:event_id ( display_name, event_type )')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .not('hidden_at', 'is', null)
      .maybeSingle(),
    admin.from('event_leave_notes').select('note').eq('event_id', eventId).eq('user_id', userId).maybeSingle(),
  ]);
  if (noteRes.error) logQueryError('LeftEventLine (event_leave_notes)', noteRes.error, { event_id: eventId }, 'graceful_degrade');
  if (error) {
    logQueryError('LeftEventLine (event_members)', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const ev = (data as { events: { display_name: string | null; event_type: string | null } | null } | null)?.events;
  if (!ev) return null;
  const note = noteRes.error ? null : ((noteRes.data as { note: string } | null)?.note ?? null);
  return <LeftEventNotice eventId={eventId} called={eventCalled(ev.display_name, ev.event_type)} note={note} />;
}

/**
 * The line itself — the view the reader above draws, and the dev lab draws with sample words. The drawing's ✓ is the
 * notice's own `mark` slot (the token green, `--color-ok`). Its close is the house news close, "Got it": `NoticeLine`
 * (`app/_components/notices/notices.tsx`) draws every closable news line's close as the kind's word (`closeWord`,
 * `lib/notices.ts`) — the drawing's × is that same close.
 */
export function LeftEventNotice({ eventId, called, note = null }: { eventId: string; called: string; note?: string | null }) {
  return (
    <InlineNotice
      kind="news"
      noticeKey={`left-event:${eventId}`}
      title={leftEventLine(called)}
      mark={<Check aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-ok))]" strokeWidth={2.4} data-left-event-mark="" />}
      detail={note ? leftNoteLine(note) : undefined}
      className="mb-4"
    />
  );
}
