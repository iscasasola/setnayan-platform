'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DoorOpen, LogOut } from 'lucide-react';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { LeaveNoteField } from '@/app/_components/chat/leave-chat-dialogs';
import { leaveEvent } from '@/lib/account-autosurface-actions';
import { leaveNoteFrom } from '@/lib/chat-members';
import {
  LEAVE_EVENT_CHATS,
  LEAVE_EVENT_HOME,
  LEAVE_EVENT_REFUSED,
  LEAVE_EVENT_TITLE,
  homeAfterLeaving,
  leaveEventLead,
  leavingLine,
} from '@/lib/leave-event';
import { ME_PILL } from './me-pill';

/**
 * 🚪 "LEAVE THIS EVENT" — the third quiet pill at the foot of Me, after "Sign out of this invitation" (owner, 3 Dec
 * 2026; drawing `event_hub_exit_and_leave_2026-12-03_fable`, frames 2 "Me" and 4 "Leave confirm").
 *
 * The page draws it only for a signed-in member holding this seat who is not a host, before the day (`leaveIsOffered`,
 * page.tsx); the action re-checks every one of those on the server (`leaveEvent`, scope=event).
 *
 * The box is a copy of "Leave this chat?" (`leave-chat-dialogs.tsx`) on the house `ConfirmDialog` (`equalRow`): the
 * drawn words, an optional "Your note for leaving" (≤ 200; Enter = Leave), and one row at equal widths, Leave · Not
 * now. Pressed: "Leaving…" and "Leaving <event>…" under the row; it lands on Home with "You left <event>.".
 */
export function LeaveThisEvent({
  eventId,
  called,
  replyTo,
  tableLabel,
}: {
  eventId: string;
  /** "Maria & Jose’s wedding" (`eventCalled`). */
  called: string;
  /** "Maria & Jose" on a wedding, "the hosts" otherwise (`replyGoesTo`). */
  replyTo: string;
  /** Their table, when they have one ("Table 5"); null = no table to name. */
  tableLabel: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [refused, setRefused] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  const leave = (typed?: string) => {
    if (pending) return;
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('scope', 'event');
    const n = leaveNoteFrom(typeof typed === 'string' ? typed : note);
    if (n) fd.set('note', n);
    setRefused(false);
    start(async () => {
      try {
        await leaveEvent(fd);
      } catch {
        // The action throws on every refusal; it is said, and nothing moves.
        setRefused(true);
        setOpen(false);
        return;
      }
      // Every write landed: open Home with "You left <event>." (the action never redirects).
      router.push(homeAfterLeaving(eventId));
    });
  };

  return (
    <>
      <span className="m-1 inline-block align-middle" data-leave-event="">
        <button type="button" className={ME_PILL} onClick={() => setOpen(true)}>
          <DoorOpen aria-hidden className="h-4 w-4 shrink-0" />
          <span>Leave this event</span>
        </button>
      </span>
      {refused ? (
        <p role="alert" className="mt-1.5 text-sn-md text-terracotta" data-leave-event-refused="">
          {LEAVE_EVENT_REFUSED}
        </p>
      ) : null}
      <ConfirmDialog
        open={open}
        title={LEAVE_EVENT_TITLE}
        body={
          <>
            <p className="m-0">{leaveEventLead(called)}</p>
            <ul className="mt-2 divide-y divide-ink/10 text-left" data-leave-event-list="">
              <li className="relative py-2 pl-6 before:absolute before:left-2 before:top-4 before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink/45">
                Your reply to {replyTo} becomes <b className="font-semibold text-ink">Can’t make it</b>.
              </li>
              <li className="relative py-2 pl-6 before:absolute before:left-2 before:top-4 before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink/45">
                {tableLabel ? (
                  <>
                    Your seat at <b className="font-semibold text-ink">{tableLabel}</b> is freed.
                  </>
                ) : (
                  'Your seat is freed.'
                )}
              </li>
              <li className="relative py-2 pl-6 before:absolute before:left-2 before:top-4 before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink/45">
                {LEAVE_EVENT_CHATS}
              </li>
              <li className="relative py-2 pl-6 before:absolute before:left-2 before:top-4 before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink/45">
                {LEAVE_EVENT_HOME}
              </li>
            </ul>
            <LeaveNoteField value={note} onChange={setNote} onEnter={leave} />
          </>
        }
        confirmLabel="Leave"
        cancelLabel="Not now"
        destructive
        equalRow
        confirmIcon={LogOut}
        busy={pending ? 'Leaving…' : null}
        busyLine={pending ? leavingLine(called) : null}
        onConfirm={() => leave()}
        onCancel={() => {
          if (pending) return;
          setNote('');
          setOpen(false);
        }}
      />
    </>
  );
}
