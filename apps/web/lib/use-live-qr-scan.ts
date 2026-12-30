'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCameraThatComesBack } from '@/lib/use-camera-that-comes-back';
import { openPapicStream } from '@/lib/papic-camera-stream';
import { openChosenCamera } from '@/lib/camera-choice';

/** The one line a scanner says when the browser refuses the camera. */
export const NO_CAMERA_ACCESS = 'No camera access. Check the browser’s permission for this site.';

type TrackHolder = { getTracks(): { stop(): void }[] };
type CameraRefs<S extends TrackHolder> = { stream: { current: S | null }; generation: { current: number } };

/**
 * Release the camera this scanner holds — and make any open still in flight stale (review of PR #8869): the full-screen
 * scanner's Done · ✕ · Finish · Back are live while `getUserMedia` is still waiting, and a close there must win.
 */
export function closeCamera<S extends TrackHolder>(refs: CameraRefs<S>): void {
  refs.generation.current += 1;
  refs.stream.current?.getTracks().forEach((t) => t.stop());
  refs.stream.current = null;
}

/**
 * Open the camera: the stream, then the detector, then live. Any stream already held is stopped first (never two), and
 * after each wait the open checks it is still the latest: a close (or a newer open) in that wait stops this stream,
 * leaves the held one alone, and never turns scanning on — no camera light left on with nothing on screen.
 * 🔒 use-live-qr-scan.test.ts
 */
export async function openCamera<S extends TrackHolder>({
  refs,
  getStream,
  loadDetector,
  onLive,
  onFailed,
}: {
  refs: CameraRefs<S>;
  getStream: () => Promise<S>;
  loadDetector: () => Promise<void>;
  onLive: () => void;
  onFailed: () => void;
}): Promise<void> {
  closeCamera(refs);
  const mine = refs.generation.current;
  const stale = () => refs.generation.current !== mine;
  let stream: S | null = null;
  const release = () => {
    stream?.getTracks().forEach((t) => t.stop());
    if (stream && refs.stream.current === stream) refs.stream.current = null;
  };
  try {
    stream = await getStream();
    if (stale()) return release();
    refs.stream.current = stream;
    await loadDetector();
    if (stale()) return release();
    onLive();
  } catch {
    release();
    // A camera closed on purpose in the wait is not "No camera access".
    if (!stale()) onFailed();
  }
}

type LastCode = { code: { current: string }; at: { current: number } };

/**
 * Should this frame's code be answered? Once per DIFFERENT code in view; with `repeatAfterMs`, the SAME code again once
 * it has been out of view that long ("out of mind" = not SEEN for `repeatAfterMs`: a code held in view keeps refreshing
 * its time, so it is answered once, and again only when it comes back after a pause). Updates what was last seen.
 * 🔒 use-live-qr-scan.test.ts
 */
export function answerCode(last: LastCode, raw: string | null, now: number, repeatAfterMs: number | null): boolean {
  if (!raw) return false;
  const again = repeatAfterMs !== null && raw === last.code.current && now - last.at.current > repeatAfterMs;
  if (raw !== last.code.current || again) {
    last.code.current = raw;
    last.at.current = now;
    return true;
  }
  last.at.current = now;
  return false;
}

/**
 * Forget the last code seen, so the code in view now is answered on the next frame. The supplier scanner calls it when
 * its service changes with the camera open (review of PR #8869): the guest still in frame is read again, for the
 * service now on screen, instead of being held as "already answered" for the old one. The camera itself is untouched.
 */
export function forgetLastCode(last: LastCode): void {
  last.code.current = '';
  last.at.current = 0;
}

/**
 * 📷 ONE LIVE QR SCAN — the camera half every "scan a code" button shares.
 *
 * EXTRACTED (2026-11-03, owner: the guest door's "Scan QR") from the Find-a-seat
 * scanner (`floor-command/seat-scanner.tsx`), whose lifecycle already copied
 * `patiktok/_components/tag-sheet.tsx` — so the guest door does not grow a third copy:
 *
 *   · the detector is `makeQrDetector` (lib/qr-scan.ts — native BarcodeDetector,
 *     else jsqr), loaded on the first press;
 *   · the stream is acquired BEFORE `scanning` flips true (the <video> is not
 *     mounted until then), and released on unmount — iOS allows one camera at a
 *     time, and a stream left running blocks every other capture in the app;
 *   · the camera comes back when iOS or a Duo takes it (`useCameraThatComesBack`).
 *
 * `onCode` is called once per DIFFERENT code in view. It decides: call `stop()`
 * when the code is the one it wanted; return to keep looking.
 *
 * `repeatAfterMs` (the supplier claim scanner, 2026-11-04): a desk that keeps the camera open across a queue of
 * guests must answer the SAME code again once it has been out of mind for a moment — a guest who comes back is told
 * "Already claimed", not met with silence. Absent = once per different code, as before.
 *
 * `photos` (Photobooth / Photoman, 27 Dec 2026): the same picture is also photographed, so the camera is asked for the
 * Papic camera's still size instead of the browser's default. Read when the camera opens.
 *
 * `camera` (Choose camera, 30 Dec 2026): the camera somebody picked on a computer, read at every open; `onGone` when it is
 * no longer there and the browser's own pick took over. Absent = the back camera, as before.
 *
 * `forget()` drops the last code seen (`forgetLastCode`) without touching the camera — the code in view is answered on
 * the next frame.
 */
export function useLiveQrScan(
  onCode: (raw: string) => void | Promise<void>,
  opts: { repeatAfterMs?: number; photos?: boolean; camera?: { wantedId: () => string | null; onGone: () => void } } = {},
) {
  const repeatAfterMs = opts.repeatAfterMs ?? null;
  const photosRef = useRef(false);
  photosRef.current = opts.photos === true;
  const cameraRef = useRef(opts.camera);
  cameraRef.current = opts.camera;
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectRef = useRef<((v: HTMLVideoElement) => Promise<string | null>) | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<string>('');
  const lastAtRef = useRef<number>(0);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  const generationRef = useRef(0);

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    closeCamera({ stream: streamRef, generation: generationRef });
    setScanning(false);
  }, []);

  useEffect(() => stop, [stop]);

  const forget = useCallback(() => forgetLastCode({ code: lastRef, at: lastAtRef }), []);

  const start = useCallback(async () => {
    stop();
    setCameraError(null);
    forgetLastCode({ code: lastRef, at: lastAtRef });
    // Stream first — the <video> does not exist until `scanning` is true.
    await openCamera({
      refs: { stream: streamRef, generation: generationRef },
      getStream: () =>
        openChosenCamera(
          cameraRef.current?.wantedId() ?? null,
          (deviceId) =>
            photosRef.current
              ? openPapicStream((c) => navigator.mediaDevices.getUserMedia(c), { facing: 'environment', deviceId, audio: false })
              : navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' } }),
          () => cameraRef.current?.onGone(),
        ),
      loadDetector: async () => {
        detectRef.current = detectRef.current ?? (await (await import('@/lib/qr-scan')).makeQrDetector());
      },
      onLive: () => setScanning(true),
      onFailed: () => setCameraError(NO_CAMERA_ACCESS),
    });
  }, [stop]);

  // THE CAMERA COMES BACK (Duo + iPad audit 2026-10-19, W4): reopen through the
  // same start path (same rear camera) instead of leaving a frozen viewfinder.
  useCameraThatComesBack({
    streamRef,
    live: scanning,
    restart: () => {
      stop();
      void start();
    },
  });

  // Attach the stream and run the decode loop once the video is mounted.
  useEffect(() => {
    if (!scanning) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    const detect = detectRef.current;
    if (!video || !stream || !detect) return;

    video.srcObject = stream;
    void video.play().catch(() => undefined);

    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      try {
        const raw = await detect(video);
        if (raw && answerCode({ code: lastRef, at: lastAtRef }, raw, Date.now(), repeatAfterMs)) await onCodeRef.current(raw);
      } catch {
        // A single bad frame is not a failure — keep scanning.
      }
      if (!cancelled) rafRef.current = requestAnimationFrame(() => void tick());
    };
    void tick();

    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [scanning, repeatAfterMs]);

  return { scanning, cameraError, videoRef, start, stop, forget };
}
