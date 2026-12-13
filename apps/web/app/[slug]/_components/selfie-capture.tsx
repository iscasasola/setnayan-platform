'use client';

import { useEventWords, WORDS_AS_SHIPPED } from './event-words-provider';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, X } from 'lucide-react';
import type { FaceGateReason, FaceGateResult } from '@/lib/face-gate';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import { isFaceModelConfigured } from '@/lib/face-embed-core';
import {
  FACE_STEP_SUB,
  FACE_STEP_TICK,
  FACE_STEP_TICK_HINT,
  FACE_STEP_TITLE,
  faceStepFailureWords,
} from '@/lib/face-enroll-refusal';
import { FaceReceiptCard } from './face-receipt-card';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { PAPIC_CAPTURE_GRACE_HOURS } from '@/lib/papic-window';
import { useCameraThatComesBack } from '@/lib/use-camera-that-comes-back';

/**
 * THE FACE SCREEN — built from the approved design
 * `prototypes/face_registration_2026-09-30_fable.html` (frames A, B, C, E).
 *
 * ⚖ Owner 2026-09-30, testing with a real guest: *"we don't want it scrolling.
 * we want 1 step at a time"* → *"too many texts again"* → *"keep everything
 * very simple and fluid and easy to use. too much confirmation is a hassle"*.
 *
 *   A · the whole screen is the camera's place with a soft oval to stand in —
 *       🔒 the camera itself starts only once the box is ticked (owner
 *       2026-10-11; until then the still ground and the oval);
 *       "Find you in photos?" on top, × (not now) top-left; a bottom sheet
 *       with ONE tick — "I'm 18+ and agree to face tagging", never pre-ticked —
 *       and "Take selfie", grey with "Tick to continue" under it until ticked,
 *       so a tap is never a silent nothing;
 *   B · ticked → the button fills; one tap takes AND saves — no preview, no
 *       "use this photo?", no second confirm;
 *   C · ⓘ opens the consent in plain words over the camera; "Got it" only
 *       closes it — it never ticks the box for them;
 *   E · a failure keeps them here, tick kept, with the reason in the toast
 *       (drawn by the parent into `toast`).
 *
 * 🔒 THE EMBEDDER RUNS ONLY ON A mode_a EVENT (One-Pool spec §3.4); the server
 * nulls any vector off mode_a regardless — this is the first line.
 */

/** ⚡ The long side of the photo the press works on and uploads (owner 2026-10-30, "almost 2 minutes"). */
export const SELFIE_MAX_SIDE = 720;

/**
 * MAY THE CAMERA BE ASKED FOR? Only once the guest has ticked "I'm 18+ and
 * agree to face tagging" — the one fact, as a rule a test can run.
 */
export function cameraMayStart(agreed: boolean): boolean {
  return agreed === true;
}

/** What a successful shot hands the parent — the parent saves it. */
export type SelfieShot = {
  ref: string;
  vector: number[] | null;
  quality: Record<string, unknown> | null;
};

/**
 * A quality-gate code → the few words the toast carries (frame E). 🔑
 * `lib/face-gate.ts` returns a CODE and nothing else; the resolved words are
 * already here, so the words are here. `null` = advisory only, save anyway.
 */
function faceGateHint(code: FaceGateReason | undefined): string | null {
  switch (code) {
    case 'no_face':
      return 'no face found';
    case 'many_faces':
      return 'more than one face';
    case 'too_dark':
      return 'too dark';
    default:
      // too_far · not_frontal · too_bright — advisory: the selfie still saves.
      return null;
  }
}

export function SelfieCapture({
  faceMode = 'mode_b',
  onShot,
  onFail,
  onClose,
  saving = false,
  toast = null,
}: {
  /** Server-resolved effective face-tag mode; only mode_a computes a descriptor. */
  faceMode?: PapicFaceMode;
  /** A consented, uploaded selfie — the parent saves it. */
  onShot: (shot: SelfieShot) => Promise<void> | void;
  /** The few words of a failure (frame E) — never swallowed. */
  onFail: (words: string) => void;
  /** × — not now. */
  onClose: () => void;
  /** The parent is saving — the button waits. */
  saving?: boolean;
  /** The parent's toast, drawn just above the sheet (frame E). */
  toast?: ReactNode;
}) {
  const w = useEventWords() ?? WORDS_AS_SHIPPED;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [details, setDetails] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // Bumped when the camera must come back — re-runs the open effect below with
  // the same front camera (see useCameraThatComesBack).
  const [revival, setRevival] = useState(0);
  // The whole screen is a modal over the page (Escape = ×, the page behind it
  // cannot scroll); the ⓘ sheet is a modal over the screen.
  const screenRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useModalA11y({ open: true, onClose, containerRef: screenRef });
  useModalA11y({ open: details, onClose: () => setDetails(false), containerRef: sheetRef });

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLive(false);
  }, []);

  // 🔒 THE CAMERA STARTS ONLY WHEN THE BOX IS TICKED (owner 2026-10-11, on a
  // guest's walk: the phone asked for the camera BEFORE "I'm 18+ and agree to
  // face tagging" — a permission asked for ahead of the consent it is for).
  // This CHANGES the screen approved on 2026-09-30 ("Camera first", frame A),
  // by the owner's word: it is the same one screen, but until the tick the
  // camera area is the still ground and the oval — no stream, no prompt.
  // Unticking stops the stream and releases the camera; so does leaving.
  useEffect(() => {
    if (!cameraMayStart(agreed)) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          // 📷 THE WHOLE FRONT CAMERA, NOT A CROP (owner, 13 Dec 2026, at the bridal shower: *"the zoom of the camera
          // is too near. It is difficult to register"*). A square or 16:9 ask makes iOS hand over a cropped mode; 4:3
          // is the sensor's own shape, so the guest's face sits smaller at arm's length.
          video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 960 }, aspectRatio: { ideal: 4 / 3 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          // The button opens as soon as the first frame has a size — never held on play(), which a web view can leave
          // pending (the press then read as "not working", 13 Dec 2026).
          if (!video.videoWidth) {
            await Promise.race([
              new Promise<void>((resolve) => video.addEventListener('loadedmetadata', () => resolve(), { once: true })),
              video.play().then(() => undefined, () => undefined),
              new Promise<void>((resolve) => setTimeout(resolve, 2500)),
            ]);
          }
          void video.play().catch(() => {});
        }
        if (cancelled) return;
        setLive(true);
      } catch {
        if (!cancelled) {
          setBlocked(true);
          onFail('camera blocked');
        }
      }
    })();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [agreed, onFail, stopStream, revival]);

  // THE CAMERA COMES BACK (Duo + iPad audit 2026-10-19, W4): iOS ends capture
  // when the app goes to the background; reopen the same front camera instead of
  // leaving a frozen oval. Held while a selfie is being taken and saved — a
  // reopen is never a shot.
  useCameraThatComesBack({
    streamRef,
    live,
    restart: () => setRevival((n) => n + 1),
    holdWhile: busy || saving,
  });

  // ⚡ THE MODELS LOAD WHILE THE GUEST READS (owner 2026-10-30: *"registering the selfie is taking too long … almost 2
  // minutes"*). They used to start downloading only on the press — the face detector, and on a mode_a event face-api.js
  // with ~12 MB of weights — so the guest stood in the oval while they arrived. Fetching a model reads no face; the
  // photo is only taken, checked and read on the press, after the tick, exactly as before.
  useEffect(() => {
    void import('@/lib/face-gate').then((m) => m.warmFaceGate()).catch(() => {});
    if (faceMode === 'mode_a') void import('@/lib/face-embed').then((m) => m.warmFaceEmbed()).catch(() => {});
  }, [faceMode]);

  // The frame → the quality gate → the descriptor (mode_a only) → the upload
  // to this guest's own folder → the parent saves. Taken AND saved in one go.
  const takeSelfie = useCallback(async () => {
    if (!agreed || busy || saving) return; // the button says why (frame A)
    const video = videoRef.current;
    if (!video || !live || !video.videoWidth) {
      onFail('camera blocked');
      return;
    }
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      // ⚡ The working copy is at most SELFIE_MAX_SIDE on its long side: the checks and the face reading run on it in
      // a fraction of the time a full 1280 frame takes on a phone, and the upload is a fraction of the size. A face
      // filling the oval is still hundreds of pixels across — the recognition net reads it at 150.
      const scale = Math.min(1, SELFIE_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      // Mirror, so the saved photo matches the preview the guest just saw.
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      let gate: FaceGateResult | null = null;
      try {
        const { runFaceGate } = await import('@/lib/face-gate');
        gate = await runFaceGate(canvas);
      } catch {
        gate = null;
      }
      const refused = gate?.available && !gate.ok ? faceGateHint(gate.reasonCode) : null;
      if (refused) {
        onFail(refused);
        return;
      }

      let vector: number[] | null = null;
      if (faceMode === 'mode_a') {
        // The reader itself did not arrive (script or weights failed to download) — not the guest's face.
        let unloaded = false;
        try {
          const { embedSingleFace, faceEmbedDidNotLoad } = await import('@/lib/face-embed');
          let r = await embedSingleFace(canvas);
          unloaded = faceEmbedDidNotLoad();
          // Not found on the small copy (a face held further off) → read the camera's full frame once more. Not when
          // the reader never loaded: a second read would only wait for the same download again.
          if (faceMode === 'mode_a' && !r && scale < 1 && !unloaded) {
            const full = document.createElement('canvas');
            full.width = video.videoWidth;
            full.height = video.videoHeight;
            const fctx = full.getContext('2d');
            if (fctx) {
              fctx.translate(full.width, 0);
              fctx.scale(-1, 1);
              fctx.drawImage(video, 0, 0, full.width, full.height);
              r = await embedSingleFace(full);
            }
          }
          vector = r ? r.vector : null;
        } catch {
          vector = null;
          unloaded = true;
        }
        // 🔒 NO FINGERPRINT, NO SAVE (owner 2026-10-30): a mode_a selfie the phone could not read matches nobody —
        // saving it told Indalecia she was set while every photo of her went to somebody else. Say so; she stays here.
        // The words are honest about WHICH failed: a reader that never downloaded is "connection lost", not her face.
        if (!vector && isFaceModelConfigured()) {
          onFail(faceStepFailureWords(unloaded ? 'save' : 'face_unread'));
          return;
        }
      }

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (!blob) throw new Error('blob');
      const presign = await fetch('/api/guest-selfie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: 'image/jpeg', sizeBytes: blob.size }),
      });
      const data = (await presign.json()) as { uploadUrl?: string; r2Ref?: string };
      if (!presign.ok || !data.uploadUrl || !data.r2Ref) throw new Error('presign');
      const put = await fetch(data.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!put.ok) throw new Error('put');
      await onShot({ ref: data.r2Ref, vector, quality: gate ? { score: gate.score, ...gate.meta } : null });
    } catch {
      onFail('connection lost');
    } finally {
      setBusy(false);
    }
  }, [agreed, busy, saving, live, onFail, onShot, faceMode]);

  const working = busy || saving;
  // Ticked, and the camera has answered — live, or refused (the press then says
  // "camera blocked", as before). While it is still starting the button waits:
  // a press in that second used to be told the camera was blocked.
  const ready = agreed && !working && (live || blocked);

  return (
    <div
      ref={screenRef}
      role="dialog"
      aria-modal="true"
      aria-label={FACE_STEP_TITLE}
      tabIndex={-1}
      data-face-screen
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#1d1719] text-cream">
      {/* THE CAMERA — the whole screen (frame A). */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 h-full w-full -scale-x-100 object-contain" /* the whole frame that is saved, uncropped (13 Dec 2026) */
      />
      {/* Starting — only once ticked; before the tick there is nothing to wait for. */}
      {agreed && !live && !blocked ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-cream/50" strokeWidth={2} />
        </div>
      ) : null}
      {/* The soft oval to stand in. Decorative. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center pb-40">
        <div className="aspect-[3/4] w-[78%] max-w-[18rem] rounded-[50%] border border-cream/70 shadow-[0_0_0_9999px_rgba(29,23,25,0.45)]" />
      </div>

      {/* Top: × and the title (frame A). */}
      <header className="relative z-10 flex items-start gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Not now"
          className="mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/30"
        >
          <X aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
        <div className="min-w-0 pr-10 text-center">
          <h2 className="font-serif text-[1.75rem] leading-tight">{FACE_STEP_TITLE}</h2>
          <p className="mt-0.5 text-xs text-cream/80">{FACE_STEP_SUB}</p>
        </div>
      </header>

      {/* Bottom: the toast (frame E), then the sheet (frames A/B). */}
      <div className="relative z-10 mt-auto">
        {toast}
        <div className="rounded-t-3xl bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 text-ink">
          <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-ink/15" />
          <div className="flex items-center gap-3">
            <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                name="face_step_agree"
                checked={agreed}
                onChange={(e) => {
                  // A fresh tick is a fresh ask of the camera: a refusal from before is not carried over.
                  if (e.target.checked) setBlocked(false);
                  setAgreed(e.target.checked);
                }}
                className="h-5 w-5 shrink-0 rounded border-ink/40 text-ink focus:ring-ink"
              />
              <span>{FACE_STEP_TICK}</span>
            </label>
            <button
              type="button"
              onClick={() => setDetails(true)}
              aria-label="Details"
              className="sn-press group/info -m-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              {/* The house ⓘ, class for class (`<InfoTip>`'s drawn circle — owner 2026-10-25: "the (i) is not
                  consistent across the app"), inside this 44-px button, which opens the details sheet. Its hover
                  colour is InfoTip's `terracotta` — on a guest page, the couple's own colour. */}
              <span
                aria-hidden="true"
                className="sn-press-ring inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink/25 text-[10px] font-semibold leading-none text-ink/55 transition-all duration-sn-control ease-sn group-hover/info:border-terracotta group-hover/info:text-terracotta" /* legibility-ok — the aria-hidden "i" of the house ⓘ (16 px dot, InfoTip's size); the button is named "Details" */
              >
                i
              </span>
            </button>
          </div>
          {/* Both inputs the enrolment reads, posted only with the tick. */}
          {agreed ? (
            <>
              <input type="hidden" name="biometric_consent" value="1" />
              <input type="hidden" name="age_affirmation" value="1" />
            </>
          ) : null}
          <button
            type="button"
            disabled={!ready}
            aria-describedby={agreed ? undefined : 'face-step-hint'}
            onClick={() => void takeSelfie()}
            className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-base font-medium text-cream transition disabled:bg-ink/10 disabled:text-ink/45"
          >
            {working ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" strokeWidth={2} /> : null}
            Take selfie
          </button>
          {agreed ? null : (
            <p id="face-step-hint" className="mt-2 text-center text-xs text-ink/70">
              {FACE_STEP_TICK_HINT}
            </p>
          )}
        </div>
      </div>

      {/* ⓘ — THE DETAILS, OVER THE CAMERA (frame C). "Got it" only closes. */}
      {details ? (
        <div
          ref={sheetRef}
          tabIndex={-1}
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="Face tagging"
        >
          <div className="max-h-[85%] overflow-y-auto rounded-t-3xl bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 text-ink">
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-ink/15" />
            <p className="text-center text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-ink/70">Face tagging</p>
            <p className="mt-1 text-center font-serif text-lg leading-snug">
              One selfie, so Papic can spot you in {w.theOrganizerPossessive} photos.
            </p>
            <ul className="mt-3 divide-y divide-ink/10 text-sm text-ink/80">
              <li className="py-2"><b className="text-ink">This event only.</b> Your face data is never used anywhere else.</li>
              <li className="py-2"><b className="text-ink">Erased</b> when you sign out, or when Papic closes — {PAPIC_CAPTURE_GRACE_HOURS} hours after the event.</li>
              <li className="py-2"><b className="text-ink">Tags already made stay</b> on those photos.</li>
              <li className="py-2">Photo helpers for {w.theOrganizerPossessive} event see your tags, not your face data.</li>
              <li className="py-2"><b className="text-ink">Say no anytime</b> — untick here, or turn it off in Me → Face tagging.</li>
            </ul>
            <details className="mt-2 text-xs text-ink/65">
              <summary className="cursor-pointer py-1 font-medium">Full wording</summary>
              <div className="space-y-2 pt-1">
                {faceMode === 'mode_a' ? (
                  <p>
                    I consent to facial-recognition photo matching for this event. My selfie is used
                    only to find me in photos taken at this event — including photos other guests take
                    on their own phones — so those photos can be delivered to me. I confirm I am 18 or
                    older. This event only; I can withdraw anytime on my invitation. (Philippine Data
                    Privacy Act, RA 10173.)
                  </p>
                ) : (
                  <p>
                    I agree to add my photo to this event&rsquo;s guest list, so {w.theOrganizer} and
                    their team can recognize me. No facial recognition runs at this event. I confirm I
                    am 18 or older. (Philippine Data Privacy Act, RA 10173.)
                  </p>
                )}
                <FaceReceiptCard
                  heading="What this saves, and for how long"
                  faceMode={faceMode}
                  eventWord={w.eventWord}
                  theOrganizer={w.theOrganizer}
                />
              </div>
            </details>
            <button
              type="button"
              onClick={() => setDetails(false)}
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-base font-medium text-cream"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
