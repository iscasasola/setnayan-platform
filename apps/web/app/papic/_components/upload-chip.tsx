'use client';

// The save-first status chip — corpus 0012_papic/0012_papic_offline_note.md §6
// ("✓ Online · synced · 📡 Offline · X items queued · 🔄 Syncing X of Y"), in the
// house's words: one short line, the detail behind the ⓘ.
//
// 🔑 A FAILURE NEVER READS LIKE SUCCESS OR LIKE NOTHING (repo rule: the
// measurement must reach the render). "All saved" shows only when the queue is
// genuinely empty after this visit sent something; shots kept for credits, or
// refused, say so — with a number.

import { useEffect, useState } from 'react';
import { Check, Circle, CircleAlert, CloudUpload, RotateCcw, Send, WifiOff } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { EVENT_PUT_AWAY_CAPTURE_COPY } from '@/lib/event-accepts-captures-rule';
import { chipLabel, ORIGINAL_EXPIRED, stuckWords, type ChipState } from '@/lib/papic-upload/schedule';
import { papicUploader } from '@/lib/papic-upload/browser';
import type { UploaderSnapshot } from '@/lib/papic-upload/replayer';

/** The page's uploader, as React state. Starts the uploader on first use. */
export function usePapicUploads(): UploaderSnapshot | null {
  const [snap, setSnap] = useState<UploaderSnapshot | null>(null);
  useEffect(() => papicUploader().subscribe(setSnap), []);
  // ⏱ "Sending" is a claim about NOW (live fault 1 Dec 2026): while shots wait, the chip is re-read on a beat, so a
  // send that stopped moving turns into "Not sent" with its reason even when no event fires to say so.
  const waiting = (snap?.shots.length ?? 0) > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => setSnap(papicUploader().snapshot()), STUCK_RECHECK_MS);
    return () => window.clearInterval(t);
  }, [waiting]);
  return snap;
}

/** How often a waiting chip re-reads the uploader. */
const STUCK_RECHECK_MS = 4000;

function refusedDetail(reason: string): string {
  switch (reason) {
    case 'guest_capture_closed':
    case 'guest_capture_not_open_yet':
    case 'event_over':
      return 'Couldn’t save these — the event’s cameras were closed when they tried to send.';
    case 'event_put_away':
      return EVENT_PUT_AWAY_CAPTURE_COPY;
    case 'expired':
      return 'Couldn’t save these — they couldn’t be sent for more than a week and were removed from this phone.';
    case ORIGINAL_EXPIRED:
      return 'These photos are saved at the event. Only their full-quality originals weren’t sent within a week, so this phone cleared them.';
    case 'lost_on_phone':
      return 'Couldn’t save these — this phone cleared its storage before they could send.';
    default:
      return 'Couldn’t save these — the event did not accept them.';
  }
}

function keptDetail(reason: string | null): string {
  switch (reason) {
    case 'guest_capture_closed':
    case 'guest_capture_not_open_yet':
    case 'event_over':
      return 'Not sent yet — the event’s cameras were closed when these tried to send. They stay on this phone and send if the cameras open again.';
    case 'event_put_away':
      return 'Not sent yet — the hosts put this event away. These stay on this phone and send if it comes back.';
    case 'terms_required':
      return 'Not sent yet — the photo terms haven’t been accepted on this camera. Accept them and these send. They stay on this phone until then.';
    case 'confirm_owner':
      return 'These were saved on this phone before an update, and the phone didn’t note who took them. If they’re yours, tap Send as me. If not, leave them — they stay here.';
    case null:
      return 'These belong to another event or another person on this phone. They stay here and send when that camera is open again.';
    default:
      return 'Not sent yet — the event didn’t accept these today. They stay on this phone and are tried again.';
  }
}

/** What a state means, in full — the ⓘ under the chip, and the camera's My shots header (owner 2026-12-05). */
export function uploadDetail(state: ChipState): string {
  switch (state.kind) {
    case 'saved':
      return 'Every shot from this phone reached the event. Nothing is waiting here.';
    case 'sending':
      return 'Shots save on this phone first and send in the background — small copies first, so they appear quickly. Keep this page open until it says All saved.';
    case 'offline':
      return 'No signal. Your shots are safe on this phone and send by themselves when the signal comes back. Keep this page open.';
    case 'credits':
      return 'The event’s credits ran out, so these shots are kept on this phone. They send as soon as the hosts add more.';
    case 'kept':
      return keptDetail(state.reason);
    case 'memory':
      return 'This browser won’t keep photos on the phone (a private window). Keep this page open until it says All saved, or these shots are lost.';
    case 'refused':
      return refusedDetail(state.reason);
    case 'stuck':
      return stuckWords(state.reason);
    case 'idle':
      return '';
  }
}

/** What "Ready" means — the guest camera's resting state (owner prototype 2026-10-24). */
export const PAPIC_READY_DETAIL =
  'Your camera is ready. Every shot is kept on this phone first, then sent — you can keep shooting while it sends.';

/**
 * `surface` — the pill's colours over this camera (default: the guest camera's).
 * `readyWhenIdle` — the guest camera (owner 2026-10-24, prototype
 * `papic_camera_complete_2026-10-24_fable.html`) says "Ready ⓘ" while nothing
 * is waiting, instead of drawing no chip; the supplier camera keeps no chip.
 */
export function PapicUploadChip({
  surface = 'bg-cream/10 text-cream',
  readyWhenIdle = false,
}: {
  surface?: string;
  readyWhenIdle?: boolean;
}) {
  const snap = usePapicUploads();
  if (!snap) return null;
  const label = chipLabel(snap.chip);
  if (!label && readyWhenIdle && snap.chip.kind === 'idle') {
    return (
      <span
        role="status"
        aria-live="polite"
        data-papic-upload-chip="ready"
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${surface} [&_button]:border-cream/50 [&_button]:text-cream/80`}
      >
        <Circle aria-hidden className="h-3 w-3 shrink-0" strokeWidth={2.4} />
        <InfoTip label="Ready" align="center">
          {PAPIC_READY_DETAIL}
        </InfoTip>
      </span>
    );
  }
  if (!label) return null;
  const kind = snap.chip.kind;
  const Icon =
    kind === 'saved' ? Check : kind === 'sending' ? CloudUpload : kind === 'offline' ? WifiOff : CircleAlert;
  // ⓘ for 'kept' explains the reason; a context wait has none (it is not a refusal).
  return (
    <span
      role="status"
      aria-live="polite"
      data-papic-upload-chip={kind}
      // The ⓘ is drawn for a light ground; over the camera it wears cream.
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${surface} [&_button]:border-cream/50 [&_button]:text-cream/80`}
    >
      {/* "All saved": the ✓ pops in Quick on Spring — the Upload motion's end (MOTION_STANDARD § 4 #25, `.sn-m-done`). */}
      <Icon aria-hidden className={`h-3.5 w-3.5 shrink-0${kind === 'saved' ? ' sn-m-done' : ''}`} strokeWidth={2} />
      <InfoTip label={label} align="center">
        {uploadDetail(snap.chip)}
      </InfoTip>
      {snap.chip.kind === 'kept' && snap.chip.reason === 'confirm_owner' ? (
        <button
          type="button"
          onClick={() => void papicUploader().confirmAdopted()}
          className="ml-1 inline-flex items-center gap-1 rounded-full border border-cream/50 px-2 py-0.5 text-xs font-medium"
        >
          <Send aria-hidden className="h-3 w-3" strokeWidth={2} />
          Send as me
        </button>
      ) : null}
      {snap.chip.kind === 'stuck' ? (
        <button
          type="button"
          data-papic-upload-retry=""
          onClick={() => papicUploader().retryNow()}
          className="ml-1 inline-flex items-center gap-1 rounded-full border border-cream/50 px-2 py-0.5 text-xs font-medium"
        >
          <RotateCcw aria-hidden className="h-3 w-3" strokeWidth={2} />
          Try again
        </button>
      ) : null}
    </span>
  );
}
