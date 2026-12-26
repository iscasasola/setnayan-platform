'use client';

/**
 * 🎟 THE SCANNER'S SHARED LINES — drawn on the Scanner page (camera down) AND in the full-screen camera
 * (`supplier-scan-camera.tsx`), so each is written once (drawing `supplier_scan_camera_2026-12-07_fable.html`, "Where
 * each shipped function lives now"): the queue line, Needs a look, and the ⓘ words. The words are the shipped ones.
 */
import { useMemo } from 'react';
import { AlertTriangle, Check, CircleCheck, CircleDot } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import { scanAnswerWords, type ScanAnswer, type ScanWords } from '@/lib/supplier-scan';
import type { SupplierScanNote } from '@/lib/offline/supplier-scan-queue';

/**
 * The answer's words, ONE object per answer (review of PR #8869). The camera pulses its window and drops its ✓ chip in
 * again whenever `words` is a new object, so a re-render with the same answer — the queue sending, going online, a
 * refresh — must hand it the same one, or the supplier sees a phantom second claim and a screen reader hears it twice.
 * 🔒 the-scanner-is-the-camera.test.ts
 */
export function useScanWords(answer: ScanAnswer | null): ScanWords | null {
  return useMemo(() => (answer ? scanAnswerWords(answer) : null), [answer]);
}

/** What the queue line says, or nothing — the Check-in desk's words (shipped 7 Dec). */
export type QueueState = { kind: 'offline'; waiting: number } | { kind: 'waiting'; waiting: number } | { kind: 'sent'; sent: number } | null;

export function queueState({ viewer, online, queued, sent }: { viewer: string | null; online: boolean; queued: number; sent: number | null }): QueueState {
  if (viewer && !online) return { kind: 'offline', waiting: queued };
  if (viewer && queued > 0) return { kind: 'waiting', waiting: queued };
  if (sent !== null) return { kind: 'sent', sent };
  return null;
}

const scans = (n: number) => `${formatCount(n)} scan${n === 1 ? '' : 's'}`;

/**
 * 📶 THE QUEUE LINE — "● No signal · N scans saved on this phone" → "✓ Back online · N sent". Shown only when there is
 * something to say. `cam`: the row above Done, in the camera's cream and soft warn.
 */
export function QueueLine({ state, cam = false }: { state: QueueState; cam?: boolean }) {
  if (!state) return null;
  const ok = state.kind === 'sent';
  const Icon = ok ? CircleCheck : CircleDot;
  const words =
    state.kind === 'offline'
      ? `No signal · ${state.waiting === 0 ? 'scans will be saved on this phone' : `${scans(state.waiting)} saved on this phone`}`
      : state.kind === 'waiting'
        ? `${scans(state.waiting)} saved on this phone · sending when Setnayan answers`
        : `Back online · ${formatCount(state.sent)} sent`;
  return (
    <p
      role="status"
      data-supplier-scan-queue={state.kind}
      data-tone={ok ? 'ok' : 'warn'}
      className={cam ? 'pc-qline' : `flex items-center gap-1.5 text-sn-md font-semibold ${ok ? 'text-success-700' : 'text-warn-800'}`}
    >
      <Icon aria-hidden className={cam ? undefined : 'h-4 w-4 shrink-0'} strokeWidth={2} />
      <span>{words}</span>
    </p>
  );
}

/**
 * 🔎 NEEDS A LOOK — what came back when the saved scans were sent: a guest already claimed (by another phone, or before
 * the signal went), not a guest of this event, or refused by the live check. Never dropped silently; OK clears a row.
 * `sheet`: the tinted block on top of the camera's Your numbers sheet (frame `needs-a-look`).
 */
export function NeedsALook({ notes, onOk, sheet = false }: { notes: SupplierScanNote[]; onOk: (itemId: string) => void; sheet?: boolean }) {
  if (notes.length === 0) return null;
  return (
    <section
      aria-label="Needs a look"
      data-supplier-scan-notes=""
      className={sheet ? 'mb-3 mt-1 rounded-xl bg-warn-50 px-3 pb-1 pt-3' : 'space-y-1'}
    >
      <h3 className="flex items-center gap-1.5 text-sn-md font-semibold text-warn-800">
        {sheet ? <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} /> : null}
        Needs a look
      </h3>
      <ul className="divide-y divide-[color:var(--m-line)]">
        {notes.map((n) => (
          <li key={n.itemId} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sn-base font-semibold text-ink">{n.service}</span>
              <span className="block text-sn-md text-ink-soft">{n.detail}</span>
            </span>
            <ActionButton tone="neutral" icon={Check} label="OK" name={`OK — ${n.service}: ${n.detail}`} onClick={() => onOk(n.itemId)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The ⓘ "Scanner" words — the page's ⓘ and the camera's About sheet say the same thing, from here. */
export function ScannerAboutWords() {
  return (
    <>
      Each guest you scan gets the next number — the same number shows on the guests’ page. In Once, a guest is counted
      one time; a second scan says “Already claimed”. In Ordered → Received, the first scan orders, Ready on the number
      tells the guest it is waiting, and the second scan hands it over. In Unlimited, every scan counts with a new number.
      In Group session, tap New shot, scan everyone in the photo — they share one number — then Done with the prints;
      Ready tells each of them, and each pickup scan counts “3 of 5 claimed”. Roaming is the same with no station: scan
      the guests in frame, take the photo, then Next group; Finish closes the last one. You see the number and the guest’s first name. The mode is set
      once per service, under Shop › Services.
    </>
  );
}
