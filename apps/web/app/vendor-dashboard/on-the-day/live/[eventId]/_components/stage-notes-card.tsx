import { MessageSquare } from 'lucide-react';

import { SubmitButton } from '@/app/_components/submit-button';
import { Badge } from '@/app/_components/badge';
import { unreadCount, type StageNote } from '@/lib/stage-notes';
import { StageNoteSaid } from './stage-note-said';
import { markStageNoteSeen } from './stage-notes-actions';
import { ReadFailedNote } from '@/app/vendor-dashboard/_components/set-two/read-failed';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * "Notes from the control room" — on top of the booked supplier's event day page, in whichever role they opened it.
 *
 * ── ABOVE THE SCRIPT, ON PURPOSE ────────────────────────────────────────────
 * A note from the coordinator is almost always a change to what happens next —
 * "skip the toast, the father is still parking". Below the script it is
 * something you find afterwards.
 *
 * The card renders only when there is something to read. An always-present
 * empty inbox on a live console is furniture, and furniture gets ignored.
 */
export function StageNotesCard({
  eventId,
  notes,
}: {
  eventId: string;
  /** `null` = they could not be read, which is said: never an empty card, never silence. */
  notes: StageNote[] | null;
}) {
  if (notes === null) return <ReadFailedNote mark="stage-notes">We couldn&rsquo;t load your notes from the control room right now.</ReadFailedNote>;
  if (notes.length === 0) return null;
  const unread = unreadCount(notes);
  return (
    <section className="mx-4 mt-2 border-l-2 border-gild pl-3 tab:mx-0">
      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
        <MessageSquare aria-hidden className="h-3.5 w-3.5 shrink-0 text-gild" strokeWidth={1.75} />
        Notes from the control room
        {unread > 0 ? (
          <span className="normal-case tracking-normal">
            <Badge tone="wait">{unread} new</Badge>
          </span>
        ) : null}
      </h4>

      <StageNoteSaid only={['seen_error']} />
      <ul className="mt-1 divide-y divide-[color:var(--m-line)]">
        {notes.map((n) => (
          <li key={n.noteId} className="py-2.5">
            <p className={`text-sm leading-relaxed ${n.readAt ? 'text-[color:var(--m-slate-2)]' : 'text-ink'}`}>{n.body}</p>
            {n.readAt === null ? (
              <NotThroughForm action={markStageNoteSeen} className="mt-1">
                <input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="note_id" value={n.noteId} />
                <SubmitButton
                  pendingLabel="…"
                  className="ab ab-neutral quiet inline-flex min-h-11 items-center justify-center"
                >
                  Got it
                </SubmitButton>
              </NotThroughForm>
            ) : (
              <p className="mt-0.5 text-sm text-[color:var(--m-slate-2)]">Seen</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
