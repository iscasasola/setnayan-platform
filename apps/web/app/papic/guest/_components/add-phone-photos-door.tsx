'use client';

/**
 * 📲 THE DOOR AFTER THE DAY — "Add photos from your phone", on the closed guest-camera screen.
 *
 * Owner, 20 Dec 2026: *"yes give guests 30 days for phone photos"*. The post-wedding walk (#9140, #9142) found that the
 * one door to adding from the phone sat inside the guest camera, which closes with the day — so a guest could not add
 * yesterday's photos. This is that same sheet (`AddFromPhoneSheet`: the same queue, the same route, the same price, the
 * same host check), opened from where the guest lands once the cameras have closed. The live camera stays closed.
 *
 * WHEN it is drawn is not decided here: the page asks the ONE gate (`afterTheDayAdds`, lib/after-the-day-adds.ts) and
 * draws this only while the 30 days run. The route asks the same gate at every upload.
 *
 * A guest who never opened the camera has not agreed to the photo terms (Apple 1.2 / Google Play UGC — the route
 * refuses `terms_required`), so the first press asks, with the camera's own one-press agreement.
 *
 * 👆 `pressed`: the guest already pressed this on the page before (`withAddPhonePhotos`), so it opens by itself, once.
 */

import { personInEventName } from '@/lib/person-in-event-name';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ImagePlus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ADD_PHONE_PHOTOS_LABEL, ADD_PHONE_PHOTOS_PARAM } from '@/lib/after-the-day-adds';
import type { PapicMark } from '@/lib/papic-photo-mark';

/* The sheet (and the phone's upload queue behind it) loads only once the door is pressed. */
const AddFromPhoneSheet = dynamic(() => import('./add-from-phone-sheet').then((m) => m.AddFromPhoneSheet), { ssr: false });
const PapicSendLine = dynamic(() => import('@/app/papic/_components/papic-send-line').then((m) => m.PapicSendLine), { ssr: false });

export function AddPhonePhotosDoor({
  eventId,
  eventName,
  uploadOwner,
  mark,
  termsAccepted,
  untilWords,
  creditsLeft,
  poolEmpty,
  pressed = false,
}: {
  eventId: string;
  eventName: string;
  /** The guest's owner tag — every shot carries it (lib/papic-upload/owner-tag). */
  uploadOwner: string;
  mark: PapicMark | null;
  /** Has this guest already agreed to the photo terms? */
  termsAccepted: boolean;
  /** "You can add photos you took on the day until …" — the gate's own closing day, in words. */
  untilWords: string;
  /** What this guest may still spend, when a per-guest limit binds; null = none binds. */
  creditsLeft: number | null;
  poolEmpty: boolean;
  /** The press came with the link: open now (or ask for the photo terms first). */
  pressed?: boolean;
}) {
  const [accepted, setAccepted] = useState(termsAccepted);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** The sheet has been opened once: this page now sends what it queued, and says so. */
  const [sender, setSender] = useState(false);

  // This page is the sender for what the sheet queues (there is no camera open to send it).
  useEffect(() => {
    if (!sender) return;
    let off: (() => void) | null = null;
    let gone = false;
    void import('@/lib/papic-upload/browser').then(({ papicUploader }) => {
      if (gone) return;
      const u = papicUploader();
      off = u.register({ lane: 'guest', eventId, ownerTag: uploadOwner, camera: false });
      u.wake();
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [sender, eventId, uploadOwner]);

  const openSheet = useCallback(() => {
    setSender(true);
    setOpen(true);
  }, []);

  const press = useCallback(() => {
    if (accepted) openSheet();
    else setAsking(true);
  }, [accepted, openSheet]);

  const answered = useRef(false);
  useEffect(() => {
    if (!pressed || answered.current) return;
    answered.current = true;
    // Spent: a reload, or coming Back to this screen, does not open it again.
    const url = new URL(window.location.href);
    url.searchParams.delete(ADD_PHONE_PHOTOS_PARAM);
    window.history.replaceState(window.history.state, '', url);
    press();
  }, [pressed, press]);

  const agree = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/papic/accept-terms', { method: 'POST' });
      if (!res.ok) throw new Error('accept');
      setAccepted(true);
      setAsking(false);
      openSheet();
    } catch {
      setError('Couldn’t save that — check your signal and try again.');
    } finally {
      setBusy(false);
    }
  }, [busy, openSheet]);

  return (
    <div data-add-phone-photos-door="" className="w-full space-y-2">
      {asking && !accepted ? (
        <div data-add-phone-photos-terms="" className="space-y-2">
          <p className="text-sn-base text-ink/80">
            Your photos go to {personInEventName(eventName) ?? eventName}&rsquo;s Memories. Keep it candid and kind.{' '}
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-mulberry underline underline-offset-2">
              Terms
            </a>
          </p>
          {error ? (
            <p role="alert" className="text-sn-sm text-danger-700">
              {error}
            </p>
          ) : null}
          <ActionButton tone="brand" main icon={ImagePlus} label="Agree & add photos" busy={busy ? 'Saving…' : null} onClick={() => void agree()} className="w-full" />
        </div>
      ) : (
        <ActionButton
          tone="brand"
          main
          icon={ImagePlus}
          label={ADD_PHONE_PHOTOS_LABEL}
          onClick={press}
          className="w-full"
        />
      )}
      <p className="text-sn-sm text-ink/70">{untilWords}</p>
      {open ? (
        <AddFromPhoneSheet
          open
          onClose={() => setOpen(false)}
          eventId={eventId}
          uploadOwner={uploadOwner}
          mark={mark}
          creditsLeft={creditsLeft}
          poolEmpty={poolEmpty}
        />
      ) : null}
      {sender ? <PapicSendLine eventId={eventId} /> : null}
    </div>
  );
}
