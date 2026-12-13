'use client';

/**
 * Step-3 "Video / Gallery Photo" picker (controlled). The film's closing beat is
 * either the couple's existing PHOTO GALLERY (default) or an uploaded VIDEO.
 *
 * An uploaded video is NSFW-screened before it goes live (platform lock); it
 * plays as a locked real-time island in the film once approved (PR-B). Because
 * nsfwjs is image-only and the lambda has no ffmpeg, the screen runs on a POSTER
 * FRAME this picker grabs from the local File in the browser (canvas), uploads
 * to R2, and hands up as `posterKey` — exactly how Papic clips screen.
 */

import { isNearBlack, stillTryTimes } from '@/lib/still-frame';
import { useRef } from 'react';
import { Check, Images, Film, Maximize2, Minimize2 } from 'lucide-react';
import { FileUpload } from '@/app/_components/file-upload';
import type { StdMedia, StdNsfwStatus } from '@/lib/std-media';
import { formatCount } from '@/lib/format-number';
import { PILL_TRACK_CLASS, PILL_TRACK_GROUND, PillThumb, pillSegClass } from '@/app/_components/pill-selector';

/** What the picker hands up when a video is uploaded (or null on clear). */
export type StdVideoUpload = {
  /** r2:// ref of the uploaded video. */
  videoKey: string;
  /** r2:// ref of the extracted poster frame (null if extraction failed). */
  posterKey: string | null;
  /** Local object URL of the just-picked file, for an instant preview. */
  previewUrl: string | null;
};

type Props = {
  value: StdMedia;
  onChange: (m: StdMedia) => void;
  eventId: string;
  /**
   * The screening status of the SAVED video, resolved server-side from
   * events.std_media_nsfw (SEC-6). Display-only — it is deliberately NOT part of
   * `value`, because `value` round-trips through the client and the verdict must
   * never be something a client can hand back. A verdict that no longer binds to
   * the saved media already reads as 'pending' upstream.
   */
  nsfwStatus?: StdNsfwStatus;
  /** How many photos the couple already has (the gallery option's content). */
  galleryCount?: number;
  /** Presigned URL for the currently-uploaded video, for the thumbnail. */
  videoUrl?: string | null;
  /** Fires with the upload payload (or null on clear) when a video is uploaded. */
  onUploadVideo: (payload: StdVideoUpload | null) => void;
  /** When set, shown IN PLACE of the video uploader — the couple's own film is
   *  Event Pro (owner 2026-09-24). A video they already have stays, with
   *  its play-mode toggle; the gallery ending stays free. */
  uploadLock?: React.ReactNode;
};

/**
 * Grab a representative frame from a local video File via a hidden <video> +
 * canvas. Uses the local object URL (same-origin → no canvas taint). Returns a
 * JPEG blob, or null on any failure (the caller then leaves the video without a
 * poster, so it is never screenable and never goes live).
 *
 * EXPORTED (Event Hub Maker Phase 10) — the Maker's Main background grabs the
 * same frame to measure a couple's own clip for the adaptive theme and to keep
 * as its still. One frame grab, two readers; do not copy it.
 */
export function extractPosterFrame(file: File, opts: { refuseBlack?: boolean } = {}): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const done = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(blob);
    };
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    /* 🎞 NEVER A BLACK STILL (`lib/still-frame.ts`; cale-ice's came out pure black, 13 Dec 2026): try ~1 s in, then later
       moments, and keep the first frame that is not near-black. None is? A cover or scene background (`refuseBlack`) keeps
       NO still — no poster beats a black one; any other caller keeps the first frame it drew, as before (a Save the Date
       film needs a poster to be screened at all). */
    let times: number[] = [];
    let at = 0;
    let firstDark: HTMLCanvasElement | null = null;
    const next = () => {
      if (at >= times.length) {
        if (!opts.refuseBlack && firstDark) return firstDark.toBlob((blob) => done(blob), 'image/jpeg', 0.82);
        return done(null);
      }
      try {
        video.currentTime = times[at++]!;
      } catch {
        done(null);
      }
    };
    video.onloadedmetadata = () => {
      times = stillTryTimes(video.duration);
      next();
    };
    const grab = () => {
      try {
        const w = video.videoWidth || 640;
        const h = video.videoHeight || 360;
        const scale = Math.min(1, 1280 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return done(null);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        // Judge the frame on a small copy (fast, and the file is local — the canvas is never tainted).
        const probe = document.createElement('canvas');
        probe.width = 32;
        probe.height = 18;
        const pctx = probe.getContext('2d');
        if (pctx) {
          pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
          if (isNearBlack(pctx.getImageData(0, 0, probe.width, probe.height).data)) {
            firstDark ??= canvas;
            return next();
          }
        }
        canvas.toBlob((blob) => done(blob), 'image/jpeg', 0.82);
      } catch {
        done(null);
      }
    };
    /* 📱 Draw only once the seeked frame is PAINTED: WebKit can hand a canvas an empty frame right at `seeked`.
       `requestVideoFrameCallback` waits for it; without it, two animation frames do. */
    video.onseeked = () => {
      const rvfc = (video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
      if (typeof rvfc === 'function') {
        let drawn = false;
        const once = () => {
          if (drawn) return;
          drawn = true;
          grab();
        };
        rvfc.call(video, once);
        // A paused element may never present again after a seek in some engines: don't wait on it for long.
        setTimeout(once, 400);
      } else requestAnimationFrame(() => requestAnimationFrame(grab));
    };
    video.onerror = () => done(null);
    // Safety net: never hang the upload flow on a stuck decode.
    setTimeout(() => done(null), 12000);
  });
}

/** Upload one blob to R2 via the same /api/upload presign route FileUpload uses. */
async function uploadBlob(
  blob: Blob,
  eventId: string,
): Promise<string | null> {
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bucket: 'media',
        pathPrefix: `events/${eventId}/std-video-poster`,
        filename: 'poster.jpg',
        contentType: 'image/jpeg',
        sizeBytes: blob.size,
      }),
    });
    const data = (await res.json()) as
      | { uploadUrl: string; r2Ref: string }
      | { error: string };
    if (!res.ok || 'error' in data) return null;
    const put = await fetch(data.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: blob,
    });
    if (!put.ok) return null;
    return data.r2Ref;
  } catch {
    return null;
  }
}

export function StdMediaPicker({
  value,
  onChange,
  eventId,
  nsfwStatus = 'pending',
  galleryCount = 0,
  videoUrl,
  onUploadVideo,
  uploadLock,
}: Props) {
  const isGallery = value.type === 'gallery';
  const isVideo = value.type === 'video';

  // Cross-callback state: onFilePicked (raw File) fires BEFORE FileUpload's
  // onChange (the r2 ref), and the poster upload finishes whenever it finishes.
  // We stash each piece as it arrives and (re-)emit the combined payload.
  const videoKeyRef = useRef<string | null>(null);
  const posterKeyRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const emit = () => {
    if (!videoKeyRef.current) return;
    onUploadVideo({
      videoKey: videoKeyRef.current,
      posterKey: posterKeyRef.current,
      previewUrl: previewUrlRef.current,
    });
  };

  const handleFilePicked = (file: File) => {
    // Fresh local preview (revoke the previous to avoid leaks).
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(file);
    posterKeyRef.current = null;
    // Extract + upload the poster frame in the background; re-emit when ready.
    void (async () => {
      const blob = await extractPosterFrame(file);
      const ref = blob ? await uploadBlob(blob, eventId) : null;
      posterKeyRef.current = ref;
      emit();
    })();
  };

  const handleVideoChange = (ref: string | null) => {
    if (!ref) {
      // Cleared — drop the local preview and revert to gallery.
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      videoKeyRef.current = null;
      posterKeyRef.current = null;
      previewUrlRef.current = null;
      onUploadVideo(null);
      return;
    }
    videoKeyRef.current = ref;
    emit();
  };

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-terracotta">
          <Film aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Step 3 · Video / Photos
        </p>
        <h2 className="font-serif text-xl italic">How your film ends</h2>
        <p className="text-sm text-ink/65">
          Close on your photos, or upload a short video that plays right in your film.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          aria-pressed={isGallery}
          onClick={() => onChange({ type: 'gallery' })}
          className={`relative flex flex-col items-center gap-1.5 rounded-xl border p-4 text-center transition-colors ${
            isGallery ? 'border-terracotta bg-terracotta/5 ring-2 ring-terracotta/15' : 'border-ink/15 bg-cream hover:border-ink/30'
          }`}
        >
          {isGallery ? (
            <Check aria-hidden className="absolute right-2 top-2 h-4 w-4 text-terracotta" strokeWidth={2.5} />
          ) : null}
          <Images aria-hidden className="h-6 w-6 text-ink/60" strokeWidth={1.5} />
          <span className="text-sm font-medium text-ink">Photos</span>
          <span className="text-[11px] text-ink/50">
            {galleryCount > 0 ? `${formatCount(galleryCount)} photo${galleryCount === 1 ? '' : 's'}` : 'Your engagement / pre-wedding photos'}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={isVideo}
          onClick={() =>
            onChange({
              type: 'video',
              videoKey: value.videoKey ?? null,
              posterKey: value.posterKey ?? null,
              fit: value.fit ?? 'fill',
            })
          }
          className={`relative flex flex-col items-center gap-1.5 rounded-xl border p-4 text-center transition-colors ${
            isVideo ? 'border-terracotta bg-terracotta/5 ring-2 ring-terracotta/15' : 'border-ink/15 bg-cream hover:border-ink/30'
          }`}
        >
          {isVideo ? (
            <Check aria-hidden className="absolute right-2 top-2 h-4 w-4 text-terracotta" strokeWidth={2.5} />
          ) : null}
          <Film aria-hidden className="h-6 w-6 text-ink/60" strokeWidth={1.5} />
          <span className="text-sm font-medium text-ink">Upload a video</span>
          <span className="text-[11px] text-ink/50">Plays right in your film</span>
        </button>
      </div>

      {isVideo ? (
        <div className="space-y-2">
          {uploadLock ?? (
            <FileUpload
              bucket="media"
              pathPrefix={`events/${eventId}/std-video`}
              acceptedTypes={['video/mp4', 'video/quicktime', 'video/webm']}
              maxSizeMB={300}
              variant="wide"
              compressVideo
              currentValue={value.videoKey ?? null}
              initialDisplayUrls={value.videoKey && videoUrl ? { [value.videoKey]: videoUrl } : {}}
              onFilePicked={handleFilePicked}
              onChange={(v) => handleVideoChange(typeof v === 'string' ? v : null)}
              help="MP4/MOV/WebM. Big files are fine — we optimize your video for smooth playback while keeping its full resolution (up to 4K). Large/4K clips take a little longer to process."
            />
          )}
          {/* Play mode — fill (default) vs fit-to-screen — owner 2026-06-21
              "give them an option how the video plays … place a toggle next to
              upload video". Shows once a video exists. Writes std_media.fit. */}
          {value.videoKey ? (
            <div className="space-y-1.5 rounded-xl border border-ink/10 bg-raised/60 p-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] font-medium text-ink/70">How the video plays</span>
                {/* The app's ONE pill selector (owner 2026-10-08). Worn straight from `pill-selector.tsx` — which the
                    Maker already loads — because this picker is also drawn inside the Maker (its first-load budget). */}
                <div className={`${PILL_TRACK_CLASS} ${PILL_TRACK_GROUND} inline-flex`} data-std-video-fit="">
                  <PillThumb />
                  {(
                    [
                      { id: 'fill', label: 'Fill', Icon: Maximize2 },
                      { id: 'fit', label: 'Fit to screen', Icon: Minimize2 },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = (value.fit ?? 'fill') === id;
                    return (
                      <button key={id} type="button" aria-pressed={active} onClick={() => onChange({ ...value, fit: id })} className={pillSegClass(active)}>
                        <Icon aria-hidden className="h-3 w-3" strokeWidth={2} />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-ink/45">
                {(value.fit ?? 'fill') === 'fill'
                  ? 'Fills the screen edge-to-edge — the sides or top/bottom may be trimmed.'
                  : 'Shows your whole frame, with a soft blurred fill around it.'}
              </p>
            </div>
          ) : null}
          {value.videoKey ? (
            <p className="text-[11px] font-medium">
              {nsfwStatus === 'approved' ? (
                <span className="text-success-700">Reviewed — your video is live in the film.</span>
              ) : nsfwStatus === 'rejected' ? (
                <span className="text-danger-700">
                  This video didn&rsquo;t pass review, so your film closes on your photos instead. Try a different clip.
                </span>
              ) : (
                <span className="text-ink/60">Your video is being reviewed — it appears on your page once it&rsquo;s cleared.</span>
              )}
            </p>
          ) : null}
          <p className="text-[11px] text-ink/45">
            Every uploaded video is screened automatically before it appears on your page (it can&rsquo;t be turned off).
            It then plays in full, with sound, as the heart of your film.
          </p>
        </div>
      ) : null}
    </section>
  );
}
