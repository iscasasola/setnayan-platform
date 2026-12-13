'use client';

/**
 * ⏳ THE COUNTDOWN VIDEO MAKER — the open state of `/dashboard/[eventId]/memories/countdown` (Event Ultra; owner,
 * planning session 7 Dec 2026, every rule final):
 *
 *   · 60 photos are asked for (60 × 5 s = 5 minutes, each shown once); the grid STARTS with the photos already on
 *     Setnayan (the Event Hub's and the Story gallery's);
 *   · more are added through `CountdownUpload`, many at once — each NEW photo costs Papic credits and lands in the
 *     event's Papic library (owner 8 Dec 2026, "1 credit"; the spend is said before anything is sent), shrunk on the
 *     device to about 1600 px, its date taken read from the photo itself first; each pick is checked first against
 *     the 60 and the library (lib/countdown-video-dupes.ts): a photo already in is not added twice, one already in
 *     the library is used for free, a look-alike is the couple's call;
 *   · order = date taken, oldest first; the couple drags a photo to move it (and the list is theirs from then on);
 *   · one screen shape per video (`PickMenu`: Wide 16:9 · Classic 4:3 · Tall 9:16); an optional line above the clock
 *     (no default words);
 *   · every change saves itself (`POST /api/countdown-video/[eventId]`, op `save`); a refusal is said, with Try again;
 *   · the video is made, kept, downloaded and sent below (`CountdownRender`).
 *
 * The still is painted by the SAME painter the MP4 is made with (`CountdownStill`).
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { GripVertical, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { FormRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { PillSelector } from '@/app/_components/pill-selector';
import { useToast } from '@/app/_components/toast/toast-provider';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { formatCount } from '@/lib/format-number';
import {
  COUNTDOWN_CAPTION_MAX,
  COUNTDOWN_PHOTOS_ASKED,
  COUNTDOWN_PHOTOS_MIN,
  COUNTDOWN_SECONDS,
  COUNTDOWN_SHAPES,
  COUNTDOWN_SHAPE_ORDER,
  FINAL_COUNT_SEC,
  isCountdownShape,
  type CountdownShape,
} from '@/lib/countdown-video';
import {
  addCountdownPhotos,
  moveCountdownPhoto,
  sortByTakenAt,
  type CountdownPhoto,
} from '@/lib/countdown-video-photos';
import { countdownDownloadPath, type CountdownFile, type CountdownSupplier } from '@/lib/countdown-video-file';
import { CountdownStill } from './countdown-still';
import { CountdownRender } from './countdown-render';
import { CountdownUpload, type CountdownAdded } from './countdown-upload';
import type { CountdownLibraryRead } from '@/lib/countdown-video-dupes';

type Moment = 'clock' | 'final' | 'names';
/** The instant each preview shows: the full board under the clock · the big numeral · the names after 0:00. */
const MOMENT_AT: Record<Moment, number> = {
  clock: 30,
  final: COUNTDOWN_SECONDS - FINAL_COUNT_SEC / 2,
  names: COUNTDOWN_SECONDS + 1,
};

type Save = 'idle' | 'saving' | 'saved' | { failed: string };

export type CountdownMakerProps = {
  eventId: string;
  initial: { photos: CountdownPhoto[]; orderedByHand: boolean; caption: string | null; shape: CountdownShape; saved: boolean };
  photoUrls: Record<string, string>;
  galleryRead: boolean;
  ground: string;
  names: string[];
  /** The finished file and who can be sent it (the make, the download and the send live in `CountdownRender`). */
  file: CountdownFile;
  suppliers: { rows: CountdownSupplier[]; ok: boolean };
  lastDay: string;
  /** This host's camera for new photos, and what it can still spend (null = couldn't read). */
  upload: { token: string | null; pot: number | null };
  /** The event's Papic library photos a new pick is checked against before it is uploaded (one already there is free). */
  library: CountdownLibraryRead;
  /** The shipped Get more credits door, or null where none is offered. */
  buy: ReactNode;
  /** In the store app build, where Papic is not named (`the-app-names-no-paid-service.test.ts`). */
  storeShell: boolean;
};

export function CountdownMaker({
  eventId,
  initial,
  photoUrls,
  galleryRead,
  ground,
  names,
  file,
  suppliers,
  lastDay,
  upload,
  library,
  buy,
  storeShell,
}: CountdownMakerProps) {
  const toast = useToast();
  const [photos, setPhotos] = useState<CountdownPhoto[]>(initial.photos);
  const [byHand, setByHand] = useState(initial.orderedByHand);
  const [caption, setCaption] = useState(initial.caption ?? '');
  const [shape, setShape] = useState<CountdownShape>(initial.shape);
  const [urls, setUrls] = useState<Record<string, string>>(photoUrls);
  const [save, setSave] = useState<Save>(initial.saved ? 'saved' : 'idle');
  const [moment, setMoment] = useState<Moment>('clock');
  const [dragging, setDragging] = useState<string | null>(null);
  const gridRef = useRef<HTMLUListElement | null>(null);
  const changed = useRef(false);
  const latest = useRef({ photos, byHand, caption, shape });
  latest.current = { photos, byHand, caption, shape };

  const send = useCallback(async () => {
    const s = latest.current;
    setSave('saving');
    try {
      const res = await fetch(countdownDownloadPath(eventId), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          op: 'save',
          setup: { photos: s.photos, orderedByHand: s.byHand, caption: s.caption, shape: s.shape },
        }),
      });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
      if (out?.ok) {
        setSave('saved');
        return;
      }
      const reason = out?.reason ?? "We couldn't save that. Try again.";
      setSave({ failed: reason });
      toast.error(reason);
    } catch {
      setSave({ failed: "We couldn't reach Setnayan. Check your connection, then try again." });
      toast.error("We couldn't save that. Try again.");
    }
  }, [eventId, toast]);

  // Every change saves itself, once the couple stops for a moment (a drag or typing is one save, not many).
  useEffect(() => {
    if (!changed.current) return;
    const t = window.setTimeout(() => void send(), 800);
    return () => window.clearTimeout(t);
  }, [photos, byHand, caption, shape, send]);

  const change = (fn: () => void) => {
    changed.current = true;
    fn();
  };

  // ── adding: each photo lands in the Papic library and is recorded (its credit spent) before it is handed here ──
  const added = ({ ref, takenAt, localUrl }: CountdownAdded) => {
    setUrls((u) => ({ ...u, [ref]: localUrl }));
    change(() => setPhotos((list) => addCountdownPhotos(list, [{ ref, takenAt }], latest.current.byHand)));
  };

  const remove = (ref: string) => change(() => setPhotos((list) => list.filter((p) => p.ref !== ref)));

  const move = (from: number, to: number) =>
    change(() => {
      setPhotos((list) => moveCountdownPhoto(list, from, to));
      setByHand(true);
    });

  const sortByDate = () =>
    change(() => {
      setPhotos((list) => sortByTakenAt(list));
      setByHand(false);
    });

  // ── dragging: the grip is pressed, the photo follows the finger over the grid (the Story list's pointer pattern) ──
  const onGripDown = (e: ReactPointerEvent<HTMLButtonElement>, ref: string) => {
    if (e.button > 0) return;
    const grid = gridRef.current;
    if (!grid) return;
    e.preventDefault();
    try {
      grid.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer already gone — the listeners below still end the press */
    }
    setDragging(ref);
    const mv = (ev: PointerEvent) => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-countdown-photo]');
      const target = over?.dataset.countdownPhoto;
      if (!target || target === ref) return;
      const list = latest.current.photos;
      const from = list.findIndex((p) => p.ref === ref);
      const to = list.findIndex((p) => p.ref === target);
      if (from >= 0 && to >= 0) move(from, to);
    };
    const up = () => {
      grid.removeEventListener('pointermove', mv);
      grid.removeEventListener('pointerup', up);
      grid.removeEventListener('pointercancel', up);
      setDragging(null);
    };
    grid.addEventListener('pointermove', mv);
    grid.addEventListener('pointerup', up);
    grid.addEventListener('pointercancel', up);
  };

  // The keyboard moves a photo too: the arrows take it one place earlier or later.
  const onGripKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = at + step;
    if (to < 0 || to >= photos.length) return;
    move(at, to);
    window.requestAnimationFrame(() =>
      gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-countdown-grip]')[to]?.focus(),
    );
  };

  const room = COUNTDOWN_PHOTOS_ASKED - photos.length;
  const short = Math.max(0, COUNTDOWN_PHOTOS_MIN - photos.length);
  const spec = COUNTDOWN_SHAPES[shape];
  const stillUrls = photos.map((p) => urls[p.ref]).filter((u): u is string => typeof u === 'string');
  const failed = typeof save === 'object' ? save.failed : null;
  const countLine =
    short > 0
      ? `Add ${formatCount(short)} more to make the video.`
      : room > 0
        ? `Add ${formatCount(room)} more and none repeats.`
        : 'All in. Each photo shows once.';

  return (
    <div className="flex flex-col gap-6" data-countdown-maker="">
      <section className="flex flex-col gap-3" aria-labelledby="countdown-photos-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="countdown-photos-title" className="text-sn-xl font-semibold text-ink">
            Your photos · {formatCount(photos.length)} of {formatCount(COUNTDOWN_PHOTOS_ASKED)}
          </h2>
          {byHand ? (
            <ActionButton tone="neutral" icon={SlidersHorizontal} label="Sort by date taken" onClick={sortByDate} data-countdown-sort="" />
          ) : null}
        </div>
        <p className="text-sn-md text-ink/70" data-countdown-count="">
          {countLine} {byHand ? 'Your order.' : 'Oldest first. Drag a photo to move it.'}
        </p>
        <p className="text-sn-sm text-ink/60">
          Each photo shows for 5 seconds. With fewer than {formatCount(COUNTDOWN_PHOTOS_ASKED)}, they play again in order.
        </p>
        {!initial.saved && photos.length > 0 ? (
          <p className="text-sn-sm text-ink/60">We started you with the photos already on your Event Hub.</p>
        ) : null}
        {!galleryRead ? (
          <p role="status" className="text-sn-sm text-ink/70" data-countdown-gallery-unread="">
            We couldn’t read your Story photos just now. Refresh to try again.
          </p>
        ) : null}

        {photos.length > 0 ? (
          <ul ref={gridRef} className="grid grid-cols-4 gap-2 sm:grid-cols-6" data-countdown-grid="">
            {photos.map((p, i) => {
              const url = urls[p.ref];
              return (
                <li
                  key={p.ref}
                  data-countdown-photo={p.ref}
                  className={`relative aspect-square overflow-hidden rounded-md bg-ink/5 ${dragging === p.ref ? 'opacity-60' : ''}`}
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" draggable={false} loading="lazy" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center p-1 text-center text-sn-xs text-ink/60">
                      Couldn’t load
                    </span>
                  )}
                  <span className="absolute left-1 top-1 rounded-full bg-frame px-1.5 text-sn-xs font-semibold text-ink shadow-sn-frame">
                    {i + 1}
                  </span>
                  <button
                    type="button"
                    data-countdown-grip=""
                    aria-label={`Move photo ${i + 1}. Drag, or use the arrow keys.`}
                    className="absolute bottom-0 left-0 flex h-11 w-11 touch-none items-center justify-center"
                    onPointerDown={(e) => onGripDown(e, p.ref)}
                    onKeyDown={(e) => onGripKey(e, i)}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-frame text-ink shadow-sn-frame">
                      <GripVertical aria-hidden className="h-4 w-4" />
                    </span>
                  </button>
                  <button
                    type="button"
                    data-countdown-remove=""
                    aria-label={`Remove photo ${i + 1}`}
                    className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center"
                    onClick={() => remove(p.ref)}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-frame text-ink shadow-sn-frame">
                      <X aria-hidden className="h-4 w-4" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sn-md text-ink/70" data-countdown-empty="">
            No photos yet. Add the ones you love most, from your first photo together to now.
          </p>
        )}

        {room > 0 ? (
          <CountdownUpload
            eventId={eventId}
            token={upload.token}
            pot={upload.pot}
            buy={buy}
            storeShell={storeShell}
            room={room}
            list={photos.map((p) => ({ ref: p.ref, url: urls[p.ref] ?? null }))}
            library={library}
            onAdded={added}
          />
        ) : null}
      </section>

      <FormRows data="countdown-setup">
        <FormRow name="Screen" note={spec.hint}>
          <PickMenu
            label="Screen"
            value={shape}
            options={COUNTDOWN_SHAPE_ORDER.map((k) => ({ key: k, label: COUNTDOWN_SHAPES[k].label }))}
            onPick={(k) => {
              if (isCountdownShape(k)) change(() => setShape(k));
            }}
            dataAttr="data-countdown-shape"
          />
        </FormRow>
        <TypedRow
          name="Line above the clock"
          value={caption}
          empty="Add a line"
          maxLength={COUNTDOWN_CAPTION_MAX}
          note={`Optional · up to ${formatCount(COUNTDOWN_CAPTION_MAX)} letters`}
          onType={setCaption}
          onKeep={(t) => change(() => setCaption(t.trim()))}
          data="countdown-caption"
        />
      </FormRows>

      <section className="flex flex-col gap-3" aria-labelledby="countdown-still-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="countdown-still-title" className="text-sn-xl font-semibold text-ink">
            How it looks
          </h2>
          <PillSelector<Moment>
            label="Moment shown"
            grow={false}
            value={moment}
            onPick={setMoment}
            options={[
              { key: 'clock', label: 'The clock' },
              { key: 'final', label: 'Last 10 s' },
              { key: 'names', label: 'Your names' },
            ]}
            data="countdown-moment"
          />
        </div>
        <CountdownStill
          shape={shape}
          photoUrls={stillUrls}
          ground={ground}
          caption={caption.trim() ? caption.trim() : null}
          names={names}
          at={MOMENT_AT[moment]}
        />
      </section>

      <p role="status" aria-live="polite" className="text-sn-sm text-ink/60" data-countdown-save={typeof save === 'string' ? save : 'failed'}>
        {save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved' : null}
      </p>
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3" data-countdown-save-failed="">
          <p className="text-sn-md text-ink">{failed}</p>
          <ActionButton tone="warn" icon={RotateCcw} label="Try again" onClick={() => void send()} />
        </div>
      ) : null}

      <CountdownRender
        eventId={eventId}
        shape={shape}
        photoUrls={stillUrls}
        photoCount={photos.length}
        ground={ground}
        caption={caption.trim() ? caption.trim() : null}
        names={names}
        file={file}
        suppliers={suppliers}
        lastDay={lastDay}
      />
    </div>
  );
}
