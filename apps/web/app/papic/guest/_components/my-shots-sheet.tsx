'use client';

/**
 * 🖼 MY SHOTS — this phone's shots, as a sheet OVER the camera.
 *
 * Owner 2026-10-24 ("Okay build it", prototype
 * `papic_camera_complete_2026-10-24_fable.html`, state 7; the owner's pick 3:
 * "this phone's shots only, as a sheet over the camera (not a new page)").
 * The thumbnail beside the shutter used to LEAVE the camera for the Event Hub's
 * Memories; it now opens this, in place — no navigation. ✕, Esc or a swipe
 * down brings the live viewfinder back.
 *
 * What it lists: the shots taken on this camera this visit (newest first, a
 * clip with its length, a shot still on the phone marked "waiting"), then the
 * guest's earlier shots already in this event's Memories (server-read). Not
 * "Photos of you" — the owner chose this phone's shots only.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { Check, CircleAlert, ImagePlus, Info, RotateCcw, Send, WifiOff, ArrowUp, X } from 'lucide-react';
import { LightboxSaveButton } from '@/app/_components/gallery/lightbox-save-button';
import { uploadDetail, usePapicUploads } from '@/app/papic/_components/upload-chip';
import { papicUploader } from '@/lib/papic-upload/browser';
import { chipLabel, type ChipState } from '@/lib/papic-upload/schedule';
import { formatCount } from '@/lib/format-number';
import { useModalA11y } from '@/lib/use-modal-a11y';
import type { UploaderSnapshot } from '@/lib/papic-upload/replayer';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { DeleteMyShot } from '@/app/[slug]/_components/delete-my-shot';
import { MORE_SHOTS_WORDS } from '@/app/[slug]/_components/use-more-of-my-shots';
import { SaveToPhotos } from './save-to-photos';

export type MyShot = {
  id: string;
  url: string;
  media: 'photo' | 'clip';
  /** 🎬 The video itself, for one already in the event (`url` is its still). */
  playUrl?: string | null;
  durationMs?: number | null;
  /** Still on this phone, not yet in the event's Memories. */
  waiting?: boolean;
  /** 📲 Added from the phone's gallery: "from your phone", or "with <hosts>" while the couple checks it first. */
  note?: string;
  /** 🗑 The shot as the event knows it. Absent until the event has it (and on a seat camera): no Delete is drawn. */
  sent?: { sourceTable: 'papic_photos' | 'papic_guest_captures'; sourceId: string } | null;
};

/** This event's guest shots still on the phone, not yet recorded by the event. */
function unsentIds(snap: UploaderSnapshot | null, eventId: string): Set<string> {
  return new Set(
    (snap?.shots ?? [])
      .filter((q) => q.lane === 'guest' && q.eventId === eventId && !q.settled.record)
      .map((q) => q.id),
  );
}

/** The chip states in which a shot is NOT SENT and the guest should know (terracotta on the thumbnail). */
const BAD = new Set<ChipState['kind']>(['credits', 'kept', 'refused', 'stuck']);
/** How long the ✓ stays on the thumbnail once everything reached the event (prototype). */
const SAVED_CHECK_MS = 2600;

function chipCount(chip: ChipState): number {
  switch (chip.kind) {
    case 'offline':
    case 'credits':
    case 'kept':
    case 'memory':
    case 'stuck':
      return chip.waiting;
    case 'refused':
      return chip.count;
    default:
      return 0;
  }
}

/** The ✓ after "All saved" shows for a beat, then the thumbnail rests (the state stays 'saved' underneath). */
function useSavedBeat(kind: ChipState['kind'] | undefined): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (kind !== 'saved') {
      setOn(false);
      return;
    }
    setOn(true);
    const t = setTimeout(() => setOn(false), SAVED_CHECK_MS);
    return () => clearTimeout(t);
  }, [kind]);
  return on;
}

/**
 * 📡 THE UPLOAD STATE ON THE THUMBNAIL (owner 2026-12-05, approved prototype v10 — the old status chip in the top bar
 * is gone): a progress ring while sending, a ✓ that pops when all is saved, an offline badge with the count, a
 * terracotta count for shots kept / stuck / refused / out of credits, "!" for a page that cannot keep them. Its own
 * component, so the uploader's progress re-renders these marks and not the whole camera. Words: `chipLabel`.
 */
export function ThumbUploadMarks() {
  const snap = usePapicUploads();
  const chip = snap?.chip;
  const savedBeat = useSavedBeat(chip?.kind);
  if (!chip) return null;
  const n = chipCount(chip);
  const pct = chip.kind === 'sending' && chip.of > 0 ? Math.round(((chip.n - 0.5) / chip.of) * 100) : 0;
  const tone = chip.kind === 'saved' ? (savedBeat ? 'ok' : null) : chip.kind === 'offline' ? 'off' : BAD.has(chip.kind) ? 'bad' : chip.kind === 'memory' ? 'warn' : null;
  return (
    <>
      <svg className="pc-upring" viewBox="0 0 56 56" aria-hidden data-up={chip.kind}>
        <rect className="pc-trk" x="1.5" y="1.5" width="53" height="53" rx="13.5" />
        <rect className="pc-val" x="1.5" y="1.5" width="53" height="53" rx="13.5" pathLength={100} style={{ strokeDashoffset: 100 - pct }} />
      </svg>
      {tone ? (
        <span className="pc-upbadge" data-tone={tone} data-camera-thumb-waiting={n > 0 ? '' : undefined} aria-hidden>
          {tone === 'ok' ? (
            <Check strokeWidth={3.4} />
          ) : tone === 'off' ? (
            <>
              <WifiOff strokeWidth={2.4} />
              {formatCount(n)}
            </>
          ) : tone === 'warn' ? (
            '!'
          ) : (
            formatCount(n)
          )}
        </span>
      ) : null}
    </>
  );
}

/** The uploader's state for the thumbnail's own `data-up` and its spoken name. */
export function useThumbUploadState(): { kind: ChipState['kind'] | 'none'; label: string } {
  const snap = usePapicUploads();
  const chip = snap?.chip;
  return { kind: chip?.kind ?? 'none', label: (chip && chipLabel(chip)) ?? 'Ready' };
}

/**
 * The line under the thumbnail: "Saved on phone" for a beat after each shot (`note`), then the state — quiet states
 * fade, anything not sent stays (prototype). `override` (a save error, a challenge that could not be saved) wins.
 */
export function UploadLine({ note, override }: { note: string | null; override?: string | null }) {
  const snap = usePapicUploads();
  const chip = snap?.chip;
  const savedBeat = useSavedBeat(chip?.kind);
  const label = chip ? chipLabel(chip) : null;
  const bad = !!chip && BAD.has(chip.kind);
  const line =
    override ?? note ?? (!chip || chip.kind === 'idle' ? '' : chip.kind === 'saved' ? (savedBeat ? label ?? '' : '') : label ?? '');
  const tone = override ? 'bad' : !note && bad ? 'bad' : !note && chip?.kind === 'memory' ? 'warn' : undefined;
  return (
    <p className="pc-uplabel" role="status" aria-live="polite" data-on={line ? '' : undefined} data-tone={tone} data-camera-upload-line="">
      {line}
    </p>
  );
}

function clipLength(ms: number | null | undefined): string {
  const s = Math.max(1, Math.round((ms ?? 0) / 1000));
  return `0:${String(s).padStart(2, '0')}`;
}

/** The My shots header's state line: the full chip words, what they mean behind ⓘ, Try again for stuck / refused. */
function UploadHeader() {
  const snap = usePapicUploads();
  const [info, setInfo] = useState(false);
  // 🎞 The shared reveal-on-open: the words behind ⓘ are scrolled into view when the guest opens them, as every fold is.
  const infoBtn = useRef<HTMLButtonElement | null>(null);
  const detail = useRef<HTMLParagraphElement | null>(null);
  const intend = useRevealOnOpen(info, () => ({ head: infoBtn.current, end: detail.current ?? infoBtn.current }));
  const chip: ChipState = snap?.chip ?? { kind: 'idle' };
  const text = chipLabel(chip) ?? 'Ready';
  const bad = BAD.has(chip.kind) || chip.kind === 'memory';
  const tone = chip.kind === 'saved' || chip.kind === 'idle' ? 'ok' : bad ? 'bad' : undefined;
  const more = chip.kind === 'idle' ? '' : uploadDetail(chip);
  const Icon = chip.kind === 'sending' ? ArrowUp : chip.kind === 'offline' ? WifiOff : bad ? CircleAlert : Check;
  return (
    <>
      <div className="pc-upline" data-tone={tone} role="status" aria-live="polite" data-papic-upload-chip={chip.kind}>
        <span className="pc-upic" aria-hidden>
          <Icon strokeWidth={2.6} />
        </span>
        <b>{text}</b>
        {more ? (
          <button
            ref={infoBtn}
            type="button"
            className="pc-upinfo"
            aria-expanded={info}
            aria-label="What this means"
            onClick={() => {
              intend();
              setInfo((v) => !v);
            }}
          >
            <i>
              <Info strokeWidth={2.6} />
            </i>
          </button>
        ) : null}
        {chip.kind === 'stuck' || chip.kind === 'refused' ? (
          <button type="button" className="pc-btn pc-uptry" data-tone="main" data-papic-upload-retry="" onClick={() => papicUploader().retryNow()}>
            <RotateCcw strokeWidth={2.4} />
            Try again
          </button>
        ) : null}
        {chip.kind === 'kept' && chip.reason === 'confirm_owner' ? (
          <button type="button" className="pc-btn pc-uptry" data-tone="main" onClick={() => void papicUploader().confirmAdopted()}>
            <Send strokeWidth={2.4} />
            Send as me
          </button>
        ) : null}
      </div>
      {more && info ? (
        <p ref={detail} className="pc-updetail">
          {more}
        </p>
      ) : null}
    </>
  );
}

export function MyShotsSheet({
  open,
  onClose,
  shots: given,
  earlierUnread = false,
  eventId,
  eventName,
  onAddFromPhone,
  onDeleted,
  older = null,
  sub,
}: {
  open: boolean;
  onClose: () => void;
  shots: MyShot[];
  /** 🔌 A4-61: the earlier shots could not be read — never drawn as "none yet". */
  earlierUnread?: boolean;
  eventId: string;
  /** The event's name — the word in each saved file's name (`setnayan-<event>-<n>.jpg`). */
  eventName?: string;
  /**
   * 📲 "Add from your phone" (guest upload v2, approved 2026-11-13) — the one button in this sheet's head. Null when
   * this guest has no camera of their own to add with (no owner tag), and the button is not drawn.
   */
  onAddFromPhone: (() => void) | null;
  /** 🗑 The guest deleted this one: it leaves the camera's own list. */
  onDeleted: (shot: MyShot) => void;
  /** 📸 There are older shots than these: the button that reads the next page. Null: this is all of them. */
  older?: { state: 'idle' | 'loading' | 'failed'; load: () => void } | null;
  /** The line under the title — how many from this phone, and the credits line the camera used to carry on top. */
  sub?: ReactNode;
}) {
  const snap = usePapicUploads();
  const waiting = unsentIds(snap, eventId);
  const shots = given.map((s) => (waiting.has(s.id) ? { ...s, waiting: true } : s));
  const [opened, setViewing] = useState<MyShot | null>(null);
  // The shot as it stands now: one opened while it was still sending gets its Delete once the event has it.
  const viewing = opened ? (shots.find((s) => s.id === opened.id) ?? opened) : null;
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // The house modal: focus in (on ✕), Tab held inside, Esc closes, focus handed back, the page behind held still.
  useModalA11y({ open, onClose, containerRef: dialogRef, initialFocusRef: closeRef });

  useEffect(() => {
    if (open) return;
    setViewing(null);
    setDrag(0);
  }, [open]);

  const n = shots.length;
  return (
    <div
      data-my-shots={open ? 'open' : 'closed'}
      // Closed = not focusable and not read, once the slide-out has finished.
      className={open ? 'pc-shots visible' : 'pc-shots pointer-events-none invisible'}
      style={{ transition: `visibility 0s linear ${open ? 0 : 300}ms` }}
    >
      <OverlayBackdrop
        onClose={onClose}
        fade={false}
        className={`z-[45] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="My shots"
        // Full width: the house rule pads it by the left and right safe areas (globals.css `[data-safe-x]`).
        data-safe-x=""
        className="fixed inset-x-0 bottom-0 z-[46] flex h-[72%] flex-col rounded-t-2xl bg-page pb-[env(safe-area-inset-bottom)] text-ink dark:bg-raised"
        style={{
          transform: open ? `translateY(${drag}px)` : 'translateY(100%)',
          transition: startY.current === null ? 'transform var(--sn-m-release) var(--sn-m-settle)' : 'none',
        }}
      >
        {/* The grab and the header take a swipe down. */}
        <div
          className="touch-none"
          onPointerDown={(e) => {
            startY.current = e.clientY;
          }}
          onPointerMove={(e) => {
            if (startY.current !== null) setDrag(Math.max(0, e.clientY - startY.current));
          }}
          onPointerUp={() => {
            const d = drag;
            startY.current = null;
            setDrag(0);
            if (d > 80) onClose();
          }}
          onPointerCancel={() => {
            startY.current = null;
            setDrag(0);
          }}
        >
          <div aria-hidden className="mx-auto mb-1 mt-2 h-[5px] w-10 rounded-full bg-ink/20" />
          <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-1">
            <div className="min-w-0">
              <h2 className="font-serif text-sn-3xl font-medium leading-tight">My shots</h2>
              <p className="mt-0.5 truncate text-sn-md text-ink/65" data-my-shots-sub="">
                {sub ?? `${formatCount(n)} from this phone`}
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close and go back to the camera"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-ink"
            >
              <X aria-hidden className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>

        <UploadHeader />

        {onAddFromPhone || n > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3">
            {/* 📲 Save to Photos (owner 14 Dec 2026): every shot on this sheet, to the phone's camera roll in one tap. */}
            <SaveToPhotos open={open} shots={shots} eventId={eventId} eventName={eventName} />
            {onAddFromPhone ? (
              <button
                type="button"
                onClick={onAddFromPhone}
                data-add-from-phone-door=""
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 text-sn-base font-semibold text-ink"
              >
                <ImagePlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />
                Add from your phone
              </button>
            ) : null}
          </div>
        ) : null}

        {earlierUnread ? (
          <p role="status" className="px-4 pt-3 text-center text-sn-base text-ink/65">
            Couldn’t read your earlier shots. Reload the page in a moment to see them.
          </p>
        ) : null}
        {n === 0 ? (
          earlierUnread ? null : (
            <p className="px-4 py-8 text-center text-sn-base text-ink/65">Your shots land here as you take them.</p>
          )
        ) : (
          <ul className="grid flex-1 grid-cols-3 content-start gap-0.5 overflow-y-auto pb-5" aria-label="Shots">
            {shots.map((s, i) => (
              <li key={s.id} className="aspect-square">
                <button
                  type="button"
                  onClick={() => setViewing(s)}
                  aria-label={`${s.media === 'clip' ? 'Clip' : 'Photo'} ${i + 1}${s.waiting ? ', waiting to send' : ''}`}
                  className="relative block h-full w-full overflow-hidden bg-ink/5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {s.media === 'clip' ? (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-ink/60 px-1.5 py-px text-sn-2xs font-semibold text-page">
                      {s.durationMs ? clipLength(s.durationMs) : 'Video'}
                    </span>
                  ) : null}
                  {s.note && !s.waiting ? (
                    <span className="absolute inset-x-0 bottom-0 truncate bg-ink/60 px-1 py-0.5 text-center text-sn-2xs text-page">
                      {s.note}
                    </span>
                  ) : null}
                  {s.waiting ? (
                    <span className="absolute inset-x-0 bottom-0 bg-terracotta-700 py-0.5 text-center text-sn-2xs text-page">
                      waiting
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
            {older ? (
              <li className="col-span-3 px-4 pt-3">
                <button
                  type="button"
                  data-my-shots-more=""
                  data-needs-internet=""
                  onClick={older.load}
                  disabled={older.state === 'loading'}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-raised px-4 text-sn-base font-semibold text-ink disabled:opacity-60"
                >
                  <span role="status">{MORE_SHOTS_WORDS[older.state]}</span>
                </button>
              </li>
            ) : null}
          </ul>
        )}

        {viewing ? (
          <div className="absolute inset-0 z-10 flex flex-col rounded-t-2xl bg-page dark:bg-raised">
            <div className="flex items-start justify-between gap-2 p-2">
              {/* 💾 Long-press save is gone (owner 27 Nov 2026, R1): the guest's own shot is saved with a button. */}
              {/* A video with no copy here yet has only its still: no button that would save a picture named as a video
                  ("Save to Photos" above takes the video the phone still holds). */}
              {viewing.media === 'clip' && !viewing.playUrl ? null : (
                <LightboxSaveButton url={viewing.playUrl ?? viewing.url} onPaper filename={viewing.media === 'clip' ? 'My Papic clip.mp4' : 'My Papic shot.jpg'} />
              )}
              {viewing.sent && !viewing.waiting ? (
                <DeleteMyShot
                  key={viewing.sent.sourceId}
                  onPaper
                  eventId={eventId}
                  sourceTable={viewing.sent.sourceTable}
                  sourceId={viewing.sent.sourceId}
                  video={viewing.media === 'clip'}
                  onDeleted={() => {
                    setViewing(null);
                    onDeleted(viewing);
                  }}
                />
              ) : null}
              <button
                type="button"
                onClick={() => setViewing(null)}
                aria-label="Back to my shots"
                className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised text-ink"
              >
                <X aria-hidden className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            {viewing.playUrl ? (
              // eslint-disable-next-line jsx-a11y/media-has-caption
              <video src={viewing.playUrl} poster={viewing.url} controls playsInline className="min-h-0 flex-1 object-contain px-2 pb-6" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={viewing.url} alt="" className="min-h-0 flex-1 object-contain px-2 pb-6" />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
