'use client';

import { useEffect, useState } from 'react';
import { CircleAlert, CloudUpload, RotateCcw, WifiOff } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import {
  PEEK_TOAST_ACTION_PILL,
  PEEK_TOAST_MARK,
  PEEK_TOAST_MOTION,
  PEEK_TOAST_PILL,
  PEEK_TOAST_PLACE,
  PEEK_TOAST_TONE,
  PEEK_TOAST_WORDS_ALL,
  PeekToast,
} from '@/app/_components/toast/peek-toast';
import { uploadDetail, usePapicUploads } from '@/app/papic/_components/upload-chip';
import { papicUploader } from '@/lib/papic-upload/browser';
import { ORIGINAL_EXPIRED, chipLabel, shotLandedForTheChip } from '@/lib/papic-upload/schedule';
import { notAdded, notAddedTitle, onlyHere, waitingWhere } from '@/lib/papic-upload/waiting';
import { PapicNotAdded } from './papic-not-added';

/**
 * 📤 THE ONE SENDING LINE OFF THE CAMERA (the Event Hub, the couple's dashboard) (live fault 6 Dec 2026) — shown only while this phone's shots wait: "Sending 2 of
 * 4", then "All saved", which leaves by itself. The camera's own chip words (`chipLabel`, its ⓘ `uploadDetail`) and its
 * Try again (`retryNow`) — no words of its own. The house toast's place, pill and motion (`peek-toast.tsx`): bottom
 * centre above the thumb row, in on Move, out on Quick. A camera drawn on the page (the hub's inline camera) shows its
 * own chip, so this line steps aside.
 */
export function PapicSendLine({ eventId }: { eventId: string }) {
  const snap = usePapicUploads();
  const [savedGone, setSavedGone] = useState(false);
  const kind = snap?.chip.kind ?? 'idle';
  useEffect(() => {
    if (kind !== 'saved') setSavedGone(false);
  }, [kind]);
  if (!snap || snap.camera) return null;
  const label = chipLabel(snap.chip);
  if (!label) return null;
  // Shots of another event wait for their own hub or camera; this line speaks for this event only.
  const mine = snap.shots.some((s) => s.eventId === eventId);
  // A photo that was lost is said by its own note, once and until it is read (`papic-waiting.tsx`).
  if (kind === 'refused' && snap.chip.kind === 'refused' && snap.chip.reason !== ORIGINAL_EXPIRED) return null;
  const waiting = snap.shots.filter((s) => s.eventId === eventId && !shotLandedForTheChip(s));
  // Ones the event refused do not "wait": alone they get their own words, Save and Remove; beside others, a line. Only
  // where this page speaks for whoever took them — someone else's photos on a shared phone are never offered.
  const refused = waiting.filter((s) => notAdded(s) && papicUploader().canSend(s));
  if (refused.length > 0 && refused.length === waiting.length) return <PapicNotAdded shots={refused} />;
  // None of them is for this page to send: the count and the place, with no word on whose they are or why.
  const notOurs = waiting.length > 0 && kind === 'kept' && !waiting.some((s) => s.adopted || papicUploader().canSend(s)) ? onlyHere(waiting) : null;
  const going = waiting.filter((s) => !notAdded(s));
  const where = going.length > 0 ? waitingWhere(going, Date.now()) : null;
  if (kind === 'saved') {
    if (savedGone) return null;
    return (
      <PeekToast tone="ok" data="papic-sent" onGone={() => setSavedGone(true)}>
        {label}
      </PeekToast>
    );
  }
  if (!mine && kind !== 'refused') return null;
  const quiet = kind === 'sending' || kind === 'offline';
  const Icon = kind === 'sending' ? CloudUpload : kind === 'offline' ? WifiOff : CircleAlert;
  return (
    <div data-papic-send={kind} className={PEEK_TOAST_PLACE}>
      <div
        role="status"
        aria-live="polite"
        className={`${PEEK_TOAST_MOTION} ${PEEK_TOAST_PILL} ${PEEK_TOAST_TONE[quiet ? 'note' : 'bad']} pointer-events-auto`}
      >
        <Icon aria-hidden className={PEEK_TOAST_MARK} strokeWidth={2.4} />
        {/* The ⓘ is drawn for a light ground; on the failure's dark red it wears the pill's own words colour (as the
            camera's chip does over the camera). */}
        <span className={`${PEEK_TOAST_WORDS_ALL}${quiet ? '' : ' [&_button]:border-current [&_button]:text-current'}`}>
          {notOurs ? (
            notOurs.head
          ) : (
            <InfoTip label={label} align="center">
              {uploadDetail(snap.chip)}
            </InfoTip>
          )}
          {/* While it is really sending, only a day that is near is worth the line. */}
          {notOurs && !where?.day ? <span className="block text-xs font-normal">{notOurs.line}</span> : null}
          {where && (where.day || (kind !== 'sending' && !notOurs)) ? (
            <span data-papic-only-here="" className="block text-xs font-normal">
              {where.words}
            </span>
          ) : null}
          {refused.length > 0 ? <span className="block text-xs font-normal">{notAddedTitle(refused)}</span> : null}
        </span>
        {kind === 'stuck' ? (
          <button
            type="button"
            data-papic-upload-retry=""
            onClick={() => papicUploader().retryNow()}
            className={`${PEEK_TOAST_ACTION_PILL} gap-1`}
          >
            <RotateCcw aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}
