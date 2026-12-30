'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { ArrowRight, Camera, Check, Minus, Plus, Send } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { clampPrints, scanNumberLabel } from '@/lib/supplier-scan';
import { formatCount } from '@/lib/format-number';
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import { nextGroup } from './next-group';
import { SavePhoto } from './save-photo';
import { CreditsLine, FrameRow } from './shot-stages';
import type { ShotPhotos } from './use-shot-photos';

/**
 * 📸 ONE SHOT, ONE NUMBER — the Group session's panel (DECISION_LOG 2026-09-25 "GROUP SESSIONS… print count = guests
 * scanned, adjustable"; prototype frame C: "#0042 · 3 guests … Done").
 *
 *   · no shot open → New shot (the number is allocated by the database when it opens, so two phones share it);
 *   · a shot open → its number and how many guests are in it, Prints −/+ (one per guest until the operator changes it),
 *     and Done. Done with nobody scanned cancels the shot and gives the number back.
 *
 * 📷 ROAMING KEEPS THE CAMERA OPEN BETWEEN GROUPS (owner 2026-12-07; drawing `supplier_scan_group_vs_roaming_2026-12-07`):
 * the camera opens with the next number already open, and its one button is Next group — this shot closes and the next
 * number opens in one press. Dimmed until somebody is scanned. If the next number could not open, New shot is there to
 * ask again. The camera's Finish closes the last shot (`supplier-scanner.tsx`). Roaming never shows Prints.
 *
 * After Done the shot waits on "Your numbers" for Ready — Ready tells each of its guests on their Event Hub.
 * A save never resets the screen: the number stays on screen until the database says the shot is closed.
 */
export function ShotPanel({
  roaming = false,
  look = 'page',
  tally = null,
  eventId,
  coverageId,
  open,
  checking = false,
  onWorking,
  photos = null,
  shoot = null,
  onOpened,
  onClosed,
}: {
  /** 📷 Roaming (slice 4): the same shot, no station — "scan the guests in frame, then shoot". */
  roaming?: boolean;
  /**
   * Where it is drawn (drawing `supplier_scan_camera_2026-12-07_fable.html`, frames `group` · `roaming`, keeping the
   * 7 Dec shape): `page` the page's band, as shipped · `group` under the scanner camera's picture, the shot in a frame and
   * the button at the thumb · `roaming` over the bottom of the camera's picture — the number, the count, the one button,
   * no Prints (one print per guest, the database's default when none is sent).
   */
  look?: 'page' | 'group' | 'roaming';
  /** The count line, drawn under the number on the Roaming camera (`tallyWords`). */
  tally?: string | null;
  eventId: string;
  coverageId: number;
  /** The open shot (from the count, and moved by each scan), or null. */
  open: { number: number; guests: number } | null;
  /** A scan is with Setnayan: Next group waits, so the guest lands in the shot they were scanned for. */
  checking?: boolean;
  /** A shot is opening or closing — the camera's Finish waits for it. */
  onWorking?: (working: boolean) => void;
  /** 📸 The shot's photos (P2), on the Group session camera: Take the photos, then Send. Null = no photos, as before. */
  photos?: ShotPhotos | null;
  /** 📷 The photoman's shutter row, over the number (Roaming camera only). */
  shoot?: ReactNode;
  onOpened: (number: number, guests: number) => void;
  onClosed: (outcome: 'done' | 'cancelled' | 'none_open') => void;
}) {
  const [prints, setPrints] = useState<number | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const guests = open?.guests ?? 0;
  const shooting = look === 'group' && photos !== null && guests > 0;
  const reviewing = shooting && photos?.stage === 'review';
  const shown = prints ?? Math.max(1, guests);

  // Until the operator touches −/+, prints follow the guests scanned.
  useEffect(() => {
    if (!open) setPrints(null);
  }, [open]);

  const newShot = () => {
    setLine(null);
    start(async () => {
      try {
        const reply = await supplierScan({ op: 'session_open', eventId, coverageId });
        if (reply.op === 'session_open' && reply.result.ok) onOpened(reply.result.number, reply.result.guests);
        else setLine(reply.op === 'session_open' && !reply.result.ok ? reply.result.error : 'Couldn’t open a shot. Try again.');
      } catch {
        setLine('No signal — no shot was opened. Try again when the signal is back.');
      }
    });
  };

  useEffect(() => {
    if (!pending) return;
    onWorking?.(true);
    return () => onWorking?.(false);
  }, [pending, onWorking]);

  // 📷 The Roaming camera opens on a number: Start scanning → the next shot is already open (once per camera).
  const asked = useRef(false);
  useEffect(() => {
    if (look !== 'roaming' || asked.current) return;
    asked.current = true;
    if (!open) newShot();
    // Only when the camera comes up — after that, a shot opens by a press.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Next group: this shot closes, the next number opens. Both land together, so the camera never blinks empty. */
  const goNext = () => {
    setLine(null);
    start(async () => {
      try {
        const r = await nextGroup(supplierScan, eventId, coverageId, photos?.roll.length ?? 0);
        if (r.closed) onClosed(r.closed);
        if (r.opened) onOpened(r.opened.number, r.opened.guests);
        setLine(r.line);
      } catch {
        setLine('No signal. Tap Next group again when the signal is back.');
      }
    });
  };

  const done = (withPhotos = false) => {
    setLine(null);
    start(async () => {
      if (withPhotos) {
        try {
          // On this phone first: from here on, no signal can lose it.
          await photos?.send();
        } catch {
          setLine('The photos couldn’t be saved on this phone. Free up some space, then tap Send again.');
          return;
        }
      }
      try {
        const reply = await supplierScan({ op: 'session_done', eventId, coverageId, prints: guests > 0 ? (prints ?? null) : null, photos: withPhotos ? 1 : (photos?.roll.length ?? 0) });
        if (reply.op !== 'session_done' || !reply.result.ok) {
          setLine(reply.op === 'session_done' && !reply.result.ok ? reply.result.error : 'Couldn’t close the shot. Try again.');
          return;
        }
        const r = reply.result;
        if (r.outcome === 'done') {
          const shut = `${scanNumberLabel(r.number)} · ${formatCount(r.guests)} ${r.guests === 1 ? 'guest' : 'guests'}`;
          setLine(roaming ? `✓ ${shut}` : `${shut} · ${formatCount(r.prints)} ${r.prints === 1 ? 'print' : 'prints'}. Tap Ready on it under Your numbers when it’s printed.`);
        } else if (r.outcome === 'cancelled') {
          setLine(`${scanNumberLabel(r.number)} had nobody in it — cancelled.`);
        }
        onClosed(r.outcome);
      } catch {
        setLine(
          withPhotos
            ? 'No signal — the photos are saved on this phone. Tap Send again when the signal is back.'
            : 'No signal — the shot is still open. Tap Done again when the signal is back.',
        );
      }
    });
  };

  const number = open ? (
    <p className={look === 'roaming' ? 'flex items-baseline gap-3' : 'flex items-baseline justify-between gap-3'}>
      <span className={`font-pahina font-light tabular-nums ${look === 'page' ? 'text-3xl text-ink' : look === 'group' ? 'text-4xl text-ink' : 'text-4xl'}`}>{scanNumberLabel(open.number)}</span>
      <span className={look === 'page' ? 'text-sm font-medium text-ink' : 'text-sn-xl font-semibold'} data-shot-guests={guests}>
        {formatCount(guests)} {guests === 1 ? 'guest' : 'guests'}
        {look === 'roaming' ? '' : ' in this shot'}
      </span>
    </p>
  ) : null;
  const printsRow =
    open && guests > 0 && !roaming ? (
      <div className={`flex items-center gap-3 ${look === 'group' ? 'mt-4 border-t border-[color:var(--m-line)] pt-3' : ''}`} data-shot-prints={shown}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">Prints</span>
          {reviewing ? <span className="block text-sn-sm text-ink-soft">{photos!.frame.size === '2x6' ? 'Strip 2×6' : 'Photo 4×6'}</span> : null}
        </span>
        <button
          type="button"
          aria-label="One print fewer"
          disabled={pending || shown <= 1}
          onClick={() => setPrints(clampPrints(shown - 1))}
          className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--m-line)] text-ink disabled:opacity-40"
        >
          <Minus aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
        <span className="w-8 text-center text-lg font-bold tabular-nums text-ink" aria-live="polite">
          {formatCount(shown)}
        </span>
        <button
          type="button"
          aria-label="One print more"
          disabled={pending || shown >= 99}
          onClick={() => setPrints(clampPrints(shown + 1))}
          className="sn-press inline-flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--m-line)] text-ink disabled:opacity-40"
        >
          <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
    ) : null;
  const empty =
    open && guests === 0 ? (
      <p className={look === 'roaming' ? 'text-sn-md font-medium' : 'text-sm text-[color:var(--m-slate-2)]'}>
        {roaming ? 'Scan the guests in frame, then take the photo' : 'Scan everyone in the photo'} — they share this number.
      </p>
    ) : null;
  const button = open && look === 'roaming' ? (
    <ActionButton tone="brand" main icon={ArrowRight} label="Next group" disabled={pending || checking || guests === 0} onClick={goNext} data-needs-internet="" />
  ) : open && reviewing ? (
    <>
      <ActionButton
        tone="brand"
        main
        icon={Send}
        label={`Send to ${formatCount(guests)} ${guests === 1 ? 'guest' : 'guests'}`}
        disabled={pending || !photos?.proofUrl}
        onClick={() => done(true)}
        data-needs-internet=""
      />
      <SavePhoto quiet photo={photos?.proofPhoto ?? null} number={open.number} disabled={pending} />
    </>
  ) : shooting ? (
    <>
      <ActionButton tone="brand" main icon={Camera} label="Take the photos" disabled={pending || checking} onClick={() => photos?.begin()} />
      <ActionButton tone="neutral" quiet icon={Check} label="Done without photos" disabled={pending} onClick={() => done()} data-needs-internet="" />
    </>
  ) : open ? (
    <ActionButton tone={roaming ? 'neutral' : 'brand'} main={!roaming} icon={Check} label={guests > 0 ? 'Done' : 'Cancel this shot'} disabled={pending} onClick={() => done()} data-needs-internet="" />
  ) : (
    <ActionButton tone="brand" main icon={Camera} label="New shot" disabled={pending} onClick={newShot} data-needs-internet="" />
  );
  const said = line ? (
    <p role="status" className={look === 'roaming' ? 'text-sn-md' : 'text-sm text-ink'}>
      {line}
    </p>
  ) : null;

  if (look === 'roaming') {
    // 📷 Over the picture: the number on the camera, the count, the one button (the 7 Dec camera).
    return (
      <div className="pc-over" data-shot-panel={open ? 'open' : 'closed'} data-shot-look="roaming">
        {shoot}
        {number}
        {tally ? <p className="-mt-1.5 text-sn-md font-medium">{tally}</p> : null}
        {photos ? <CreditsLine photos={photos} className="-mt-2 text-sn-md" /> : null}
        {/* Above the button, so Next group never moves under the thumb. */}
        {said ??
          (photos?.note ? (
            <p role="status" className="text-sn-md" data-shot-note="">
              {photos.note}
            </p>
          ) : null)}
        {button}
      </div>
    );
  }
  if (look === 'group') {
    // 📸 Under the picture: the shot in a frame, the button at the thumb (the 7 Dec station).
    return (
      <div className="pc-panel bg-page text-ink" data-shot-panel={open ? 'open' : 'closed'} data-shot-look="group">
        {open ? (
          <div className="sn-frame p-4">
            {number}
            {shooting && !reviewing ? (
              <>
                <FrameRow shots={photos!} />
                <CreditsLine photos={photos!} className="mt-3 text-sn-sm text-ink-soft" />
              </>
            ) : (
              printsRow
            )}
            {empty}
          </div>
        ) : null}
        <div className="space-y-2 pt-3">
          {button}
          {said}
          {photos?.note ? (
            <p role="status" className="text-sm text-ink-soft" data-shot-note="">
              {photos.note}
            </p>
          ) : null}
        </div>
      </div>
    );
  }
  // 📷 Roaming with no shot open: the page's one button is Start scanning — it opens the next number itself.
  if (roaming && !open && !line) return null;
  return (
    <div className="space-y-3 border-y border-[color:var(--m-line)] py-3" data-shot-panel={open ? 'open' : 'closed'}>
      {open ? (
        <>
          {number}
          {printsRow ?? empty}
          {button}
        </>
      ) : roaming ? null : (
        button
      )}
      {said}
    </div>
  );
}
