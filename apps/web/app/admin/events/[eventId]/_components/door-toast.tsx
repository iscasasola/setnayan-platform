'use client';

/**
 * ⚡ The Door's toast: "<name> checked in" with Undo (owner ruling 19, 2026-12-11 — lib/admin-guest-door.ts ·
 * DOOR_TOAST). The approved toast from the top (PeekToast), drawn on <body>.
 *
 * Undo posts the reverse intent through the SAME action the row's button uses (setEventFaceMode), so its gate, its
 * confirmed-request rule and its audit row are the row's own. The action answers with the next `?door=` outcome, so
 * an undone check-in toasts again, with its own Undo.
 *
 * The flag leaves the address at once, so a refresh does not toast twice.
 */
import { useEffect, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { usePageArrived } from '@/lib/page-arrival';
import { setEventFaceMode } from '../../actions';
import { DOOR_RESTORE_PARAM, DOOR_TOAST, DOOR_TOAST_PARAM, type DoorToastOutcome } from '@/lib/admin-guest-door';

export function DoorToast({
  outcome,
  name,
  eventId,
  guestId,
  find,
}: {
  outcome: DoorToastOutcome;
  name: string;
  eventId: string;
  guestId: string;
  find: string;
}) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [gone, setGone] = useState(false);
  const [undoing, startUndo] = useTransition();
  // It rides in on a redirect: wait for the page to arrive, so it never draws over a page still coming in.
  const arrived = usePageArrived();

  useEffect(() => {
    setBody(document.body);
    const url = new URL(window.location.href);
    url.searchParams.delete(DOOR_TOAST_PARAM);
    url.searchParams.delete('guest');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);

  const say = DOOR_TOAST[outcome];
  if (!body || gone || !arrived) return null;

  const undoIntent = say.undo;
  const action = undoIntent
    ? {
        label: undoing ? 'Undoing…' : 'Undo',
        onPress: () => {
          if (undoing) return;
          const fd = new FormData();
          fd.set('event_id', eventId);
          fd.set('intent', undoIntent);
          fd.set('guest_id', guestId);
          if (find) fd.set('find', find);
          // ↩ Undoing an undo puts the check-in back as it was, not a new time (checkInToRestore).
          if (outcome === 'guest_check_in_undone') fd.set(DOOR_RESTORE_PARAM, '1');
          startUndo(() => setEventFaceMode(fd));
        },
      }
    : undefined;

  return createPortal(
    <PeekToast key={`${outcome}:${guestId}`} tone={undoIntent ? 'ok' : 'note'} data="door" action={action} onGone={() => setGone(true)}>
      {say.words(name)}
    </PeekToast>,
    body,
  );
}
