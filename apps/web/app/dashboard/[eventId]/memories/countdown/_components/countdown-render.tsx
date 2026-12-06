'use client';

/**
 * ⏳ MAKE THE COUNTDOWN VIDEO — the last block of the maker (Event Ultra; owner, planning session 7 Dec 2026, final):
 *
 *   · the MP4 is made HERE, in the couple's browser, by the same painter the still uses (`renderPaintedVideo`, WebCodecs
 *     H.264, silent). A browser that cannot write H.264 is told "Open this on a laptop in Chrome" before anything
 *     starts; there is no webm fallback. A laptop is recommended: a 5-minute file takes about a minute there;
 *   · the finished file goes up to the private bucket through one signed PUT (`op: presign`), and is recorded only once
 *     the server has checked the object itself (`op: finalize`);
 *   · then: download it (a short signed link, opened by `OpenFileLink`), and send it to the booked lights-and-sounds supplier
 *     (`op: send` — a message in the couple's chat with that shop). The file is kept until the event day ends.
 *
 * Every step that can fail says so in words, with Try again — never a silent stop, never a blank.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clapperboard, RotateCcw, Send, Share, X } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { UploadRing } from '@/app/_components/upload-ring';
import { OpenFileLink } from '@/app/_components/open-file-link';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatCount } from '@/lib/format-number';
import { formatLongDate } from '@/lib/format-date';
import { formatFileSize } from '@/lib/chat-shared-files';
import { canPaintMp4, PaintedVideoUnsupportedError, renderPaintedVideo } from '@/lib/reel-render';
import { createCountdownPainter, loadCountdownFonts, CountdownPhotoError } from '@/lib/countdown-video-painter';
import {
  COUNTDOWN_PHOTOS_MIN,
  COUNTDOWN_SHAPES,
  COUNTDOWN_VIDEO_BITRATE,
  COUNTDOWN_VIDEO_FPS,
  COUNTDOWN_VIDEO_SEC,
  type CountdownShape,
} from '@/lib/countdown-video';
import { countdownDownloadPath, type CountdownFile, type CountdownSupplier } from '@/lib/countdown-video-file';

const NOT_HERE = 'Open this on a laptop in Chrome to make the video. This browser cannot write the video file.';

type Phase =
  | { kind: 'idle' }
  | { kind: 'making'; progress: number }
  | { kind: 'uploading' }
  | { kind: 'failed'; reason: string };

type Refusal = { ok?: boolean; reason?: string } | null;

async function post<T extends object>(eventId: string, body: object): Promise<(T & { ok: true }) | { ok: false; reason: string }> {
  try {
    const res = await fetch(countdownDownloadPath(eventId), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const out = (await res.json().catch(() => null)) as (T & Refusal) | null;
    if (out?.ok) return out as T & { ok: true };
    return { ok: false, reason: out?.reason ?? "We couldn't do that just now. Try again." };
  } catch {
    return { ok: false, reason: "We couldn't reach Setnayan. Check your connection, then try again." };
  }
}

export type CountdownRenderProps = {
  eventId: string;
  shape: CountdownShape;
  /** The photos' display URLs, in the couple's order. */
  photoUrls: readonly string[];
  /** How many photos are on the list (a photo that failed to load still counts; the make then says which). */
  photoCount: number;
  ground: string;
  caption: string | null;
  names: readonly string[];
  file: CountdownFile;
  suppliers: { rows: CountdownSupplier[]; ok: boolean };
  /** The event's last day (Manila): the file is deleted after it. */
  lastDay: string;
};

export function CountdownRender({
  eventId,
  shape,
  photoUrls,
  photoCount,
  ground,
  caption,
  names,
  file,
  suppliers,
  lastDay,
}: CountdownRenderProps) {
  const router = useRouter();
  const toast = useToast();
  const spec = COUNTDOWN_SHAPES[shape];
  const [able, setAble] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [sending, setSending] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Ask the browser up front, for the shape picked: can it write an H.264 MP4 this size?
  useEffect(() => {
    let live = true;
    setAble(null);
    canPaintMp4(spec.width, spec.height, COUNTDOWN_VIDEO_BITRATE, COUNTDOWN_VIDEO_FPS)
      .then((ok) => live && setAble(ok))
      .catch(() => live && setAble(false));
    return () => {
      live = false;
    };
  }, [spec.width, spec.height]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const short = Math.max(0, COUNTDOWN_PHOTOS_MIN - photoCount);
  const busy = phase.kind === 'making' || phase.kind === 'uploading';

  const make = async () => {
    const abort = new AbortController();
    abortRef.current = abort;
    setPhase({ kind: 'making', progress: 0 });
    let blob: Blob;
    try {
      const painter = createCountdownPainter({
        shape,
        photoUrls: [...photoUrls],
        ground,
        caption,
        names: [...names],
        family: await loadCountdownFonts(),
      });
      try {
        const out = await renderPaintedVideo({
          width: painter.width,
          height: painter.height,
          durationSec: COUNTDOWN_VIDEO_SEC,
          maxDurationSec: COUNTDOWN_VIDEO_SEC,
          fps: COUNTDOWN_VIDEO_FPS,
          bitrate: COUNTDOWN_VIDEO_BITRATE,
          prepareFrame: (t) => painter.prepare(t),
          paintFrame: (ctx, t) => painter.paint(ctx, t),
          onProgress: (p) => setPhase({ kind: 'making', progress: p }),
          signal: abort.signal,
        });
        blob = out.blob;
      } finally {
        painter.dispose();
      }
    } catch (err) {
      if (abort.signal.aborted) {
        setPhase({ kind: 'idle' });
        return;
      }
      const reason =
        err instanceof PaintedVideoUnsupportedError
          ? NOT_HERE
          : err instanceof CountdownPhotoError
            ? err.message
            : "We couldn't make the video. Try again; if it stops again, try on a laptop in Chrome.";
      setPhase({ kind: 'failed', reason });
      toast.error(reason);
      return;
    }

    setPhase({ kind: 'uploading' });
    const signed = await post<{ uploadUrl: string; key: string }>(eventId, { op: 'presign', sizeBytes: blob.size, shape });
    if (!signed.ok) {
      setPhase({ kind: 'failed', reason: signed.reason });
      toast.error(signed.reason);
      return;
    }
    try {
      const put = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: blob, signal: abort.signal });
      if (!put.ok) throw new Error(`upload ${put.status}`);
    } catch {
      if (abort.signal.aborted) {
        setPhase({ kind: 'idle' });
        return;
      }
      const reason = "The video was made, but it didn't upload. Check your connection, then try again.";
      setPhase({ kind: 'failed', reason });
      toast.error(reason);
      return;
    }
    const done = await post(eventId, { op: 'finalize', key: signed.key, shape });
    if (!done.ok) {
      setPhase({ kind: 'failed', reason: done.reason });
      toast.error(done.reason);
      return;
    }
    setPhase({ kind: 'idle' });
    toast.success('Your countdown video is ready');
    // one-render: keep (fetch) — it follows a `fetch()` to the countdown route; no server action answered with a render.
    router.refresh();
  };

  const cancel = () => abortRef.current?.abort();

  const sendTo = async (s: CountdownSupplier) => {
    setSending(s.vendorProfileId);
    const out = await post(eventId, { op: 'send', vendorProfileId: s.vendorProfileId });
    setSending(null);
    if (!out.ok) {
      toast.error(out.reason);
      return;
    }
    toast.success(`Sent to ${s.name}`);
    // one-render: keep (fetch) — it follows a `fetch()` to the countdown route; no server action answered with a render.
    router.refresh();
  };

  const held = file.kind === 'held' ? file : null;
  const makeLine =
    short > 0
      ? `Add ${formatCount(short)} more photos to make it.`
      : `Made on this device, ${spec.label}. Best on a laptop in Chrome.`;
  const pct = phase.kind === 'making' ? Math.round(phase.progress * 100) : null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="countdown-make-title" data-countdown-render="">
      <h2 id="countdown-make-title" className="text-sn-xl font-semibold text-ink">
        {held ? 'Your video' : 'Make the video'}
      </h2>

      {held ? (
        <div className="sn-frame flex flex-col gap-3 p-4" data-countdown-file="held">
          <p className="text-sn-md text-ink">
            {held.shape ? COUNTDOWN_SHAPES[held.shape].label : 'Countdown video'}
            {held.bytes ? ` · ${formatFileSize(held.bytes)}` : ''} · 5 minutes, silent
          </p>
          <p className="text-sn-md text-ink/70" data-countdown-keep="">
            Kept until the end of {formatLongDate(lastDay)}, then deleted. Download your copy before then.
          </p>
          <div className="flex flex-wrap gap-2">
            {held.downloadUrl ? (
              // The private file behind a short signed link: the app opens it in its in-app sheet (Done + Share / Save).
              <OpenFileLink href={held.downloadUrl} className={actionButtonClass('brand', { main: true })} data-countdown-download="">
                <Share aria-hidden className="h-4 w-4" />
                <span>Download</span>
              </OpenFileLink>
            ) : (
              <p role="status" className="text-sn-md text-ink" data-countdown-download-unsigned="">
                We couldn’t open the download just now. Refresh to try again.
              </p>
            )}
          </div>
        </div>
      ) : file.kind === 'deleted' ? (
        <p className="text-sn-md text-ink/70" data-countdown-file="deleted">
          Your last video was deleted after its event day, as planned. Make it again for your new date.
        </p>
      ) : null}

      {held ? (
        <div className="flex flex-col gap-2" data-countdown-suppliers={suppliers.ok ? String(suppliers.rows.length) : 'unread'}>
          <h3 className="text-sn-lg font-semibold text-ink">Send it to your lights and sounds supplier</h3>
          {!suppliers.ok ? (
            <p role="status" className="text-sn-md text-ink/70">
              We couldn’t read your suppliers just now. Refresh to try again.
            </p>
          ) : suppliers.rows.length === 0 ? (
            <>
              <p className="text-sn-md text-ink/70">Book your lights and sounds supplier on Setnayan to send it here.</p>
              <p className="text-sn-md text-ink/70">Until then, download it and hand it over.</p>
            </>
          ) : (
            <ul className="sn-frame flex flex-col p-0">
              {suppliers.rows.map((s) => (
                <li key={s.vendorProfileId} className="sn-row flex flex-wrap items-center justify-between gap-2 px-4 py-3" data-countdown-supplier={s.vendorProfileId}>
                  <span className="text-sn-md text-ink">
                    {s.name}
                    {s.sent ? <span className="text-ink/60"> · sent</span> : null}
                  </span>
                  <ActionButton
                    tone={s.sent ? 'neutral' : 'brand'}
                    icon={Send}
                    label={s.sent ? 'Send again' : 'Send'}
                    name={`${s.sent ? 'Send again' : 'Send'} to ${s.name}`}
                    disabled={sending !== null || busy}
                    onClick={() => void sendTo(s)}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-sn-sm text-ink/60">They get a link in your chat with them. It stops working when the video is deleted.</p>
        </div>
      ) : null}

      {able === false ? (
        <p role="status" className="text-sn-md text-ink" data-countdown-unsupported="">
          {NOT_HERE}
        </p>
      ) : (
        <>
          {!busy ? (
            <p className="text-sn-md text-ink/70">{makeLine}</p>
          ) : null}
          {phase.kind === 'making' || phase.kind === 'uploading' ? (
            <div className="flex items-center gap-3" data-countdown-progress={phase.kind}>
              <UploadRing pct={pct} showPct label={phase.kind === 'making' ? 'Making your video' : 'Uploading your video'} />
              <p role="status" aria-live="polite" className="text-sn-md text-ink">
                {phase.kind === 'making' ? 'Making your video… keep this page open.' : 'Saving your video…'}
              </p>
              <ActionButton tone="neutral" quiet icon={X} label="Stop" onClick={cancel} data-countdown-cancel="" />
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <ActionButton
                tone={held ? 'neutral' : 'brand'}
                main={!held}
                icon={Clapperboard}
                label={held ? 'Make it again' : 'Make the video'}
                disabled={short > 0 || able !== true}
                onClick={() => void make()}
                data-countdown-make=""
              />
            </div>
          )}
          {held && !busy ? (
            <p className="text-sn-sm text-ink/60">Making it again replaces this file, and the link your supplier has.</p>
          ) : null}
        </>
      )}

      {phase.kind === 'failed' ? (
        <div role="alert" className="flex flex-wrap items-center gap-3" data-countdown-make-failed="">
          <p className="text-sn-md text-ink">{phase.reason}</p>
          {phase.reason !== NOT_HERE ? (
            <ActionButton tone="warn" icon={RotateCcw} label="Try again" onClick={() => void make()} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
