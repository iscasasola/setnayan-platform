'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { useCameraThatComesBack } from '@/lib/use-camera-that-comes-back';
import { openClipSoundTrack, openPapicStream, restWhileHidden } from '@/lib/papic-camera-stream';
import { canTapToFocus, focusPlan, type FocusSupport } from '@/lib/papic-camera-steps';

// Papic · shared camera controls (client)
//
// One hook owns the live capture stream for BOTH Papic capture surfaces (the
// claimed-seat paparazzo + the per-guest disposable camera) so flip + lens
// switching behave identically. It manages a SINGLE getUserMedia stream (the
// iOS-safe shape — a second getUserMedia while the camera is live can interrupt
// it) and re-acquires it only when the physical camera must change (a flip, or
// an ultra-wide lens that lives on a separate device).
//
// LENS CONTROL is gated by what the platform actually exposes (owner 2026-06-27
// "build all, gate by device" — no dead buttons, no synthetic 0.5×):
//   1. ZOOM-CAPABLE track (modern Chrome/Android logical cameras report a `zoom`
//      capability whose min dips below 1×) → 0.5/1 apply live via applyConstraints,
//      no re-acquire, perfectly smooth.
//   2. MULTI-CAMERA fallback (a distinct ULTRA-WIDE videoinput device is
//      enumerable for this facing) → 0.5 switches deviceId, 1 returns to the main.
//   3. NEITHER (iPhone Safari/PWA only ever hands a web app one back camera;
//      most front cameras) → the 0.5/1 toggle is simply not offered for that
//      facing. Full lens parity arrives with native Papic (Phase 2).
//
// Front ↔ back flip works everywhere a second camera is enumerable.
//
// 2× (owner 2026-10-24, "2× shows on every phone"): `selectLens(2)` zooms the
// live track where its own `zoom` capability reaches 2, and otherwise sets
// `crop` to 2 — a DIGITAL crop the surface applies to its preview and its
// stills (lib/papic-camera-steps.ts). Only the guest camera offers 2×; the seat
// and supplier cameras keep reading `lensOptions` (0.5 / 1), unchanged.
//
// TAP-TO-FOCUS is offered (`canFocus`) only where a tap can change the focus —
// the track reports a `single-shot` or `continuous` focus mode
// (lib/papic-camera-steps.ts `focusPlan`); `focusAt` asks for that mode, the
// point (where the browser takes `pointsOfInterest`) and exposure at the same
// point (where it reports exposure modes). iPhone (WebKit) reports none of them:
// there nothing is offered — no square that promises a focus it cannot change.
//
// KEEPS COOL (owner 2026-12-04, "the phone is overheating when camera is open"):
// the live view asks for ≤30 fps, and the camera RESTS while the page is hidden
// and wakes when it returns — a recording clip is stopped and saved first, and
// the lens, zoom and facing come back as they were. The rules live in
// lib/papic-camera-stream.ts.

export type Facing = 'environment' | 'user';
export type LensFactor = 0.5 | 1 | 2;

/** TS DOM libs don't model the `zoom` capability/constraint yet — narrow casts. */
type ZoomCapabilities = MediaTrackCapabilities & {
  zoom?: { min: number; max: number; step?: number };
  focusMode?: string[];
  exposureMode?: string[];
};
type ZoomConstraintSet = MediaTrackConstraintSet & { zoom?: number };

/** Below this the track can render an ultra-wide (~0.5×) field of view. */
const ULTRAWIDE_ZOOM_CEILING = 0.7;

/** Classify a videoinput device by its label. Labels are only populated after
 *  camera permission is granted; returns null when the label gives no hint. */
function labelFacing(label: string): Facing | null {
  const l = label.toLowerCase();
  if (/front|user|face|self/.test(l)) return 'user';
  if (/back|rear|environment|world/.test(l)) return 'environment';
  return null;
}

/** Is this label an ULTRA-wide lens (the 0.5× candidate)? Deliberately strict —
 *  plain "wide"/"camera" is the MAIN lens, so it never gets mistaken for 0.5×
 *  (a wrong-lens button is worse than no button). */
function isUltraWideLabel(label: string): boolean {
  return /ultra[\s-]?wide|0[.,]5/i.test(label) && !/tele|zoom/i.test(label);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

function applyZoom(track: MediaStreamTrack, factor: LensFactor): void {
  const caps = track.getCapabilities?.() as ZoomCapabilities | undefined;
  if (!caps?.zoom) return;
  const target = clamp(factor, caps.zoom.min, caps.zoom.max);
  void track
    .applyConstraints({ advanced: [{ zoom: target } as ZoomConstraintSet] })
    .catch(() => {
      /* zoom rejected — preview simply stays at its current factor */
    });
}

/** Does the browser take a `pointsOfInterest` constraint at all? */
function takesPointsOfInterest(): boolean {
  try {
    const sc = navigator.mediaDevices?.getSupportedConstraints?.() as Record<string, unknown> | undefined;
    return sc?.pointsOfInterest === true;
  } catch {
    return false;
  }
}

/** Ask the track to focus (and expose) at a 0–1 point of its own frame — only what it reports it can. */
function applyFocus(track: MediaStreamTrack, support: FocusSupport, point: { x: number; y: number }): void {
  const plan = focusPlan(support, point);
  if (!plan) return;
  void track.applyConstraints({ advanced: [plan as MediaTrackConstraintSet] }).catch(() => {
    /* refused — the camera keeps its own auto-focus */
  });
}

export type PapicCamera = {
  videoRef: RefObject<HTMLVideoElement | null>;
  streamRef: MutableRefObject<MediaStream | null>;
  ready: boolean;
  camError: boolean;
  /** Current facing — drives the selfie mirror + which lens set is offered. */
  facing: Facing;
  /** A second camera is enumerable → the flip control is meaningful. */
  canFlip: boolean;
  /** Flip front ↔ back. Resets the lens to 1× for the new facing. */
  flip: () => void;
  /** Lens factors available for the CURRENT facing — `[1]` means hide the toggle.
   *  Hardware only (0.5 / 1): the guest camera adds its 2× step on top. */
  lensOptions: LensFactor[];
  lens: LensFactor;
  selectLens: (factor: LensFactor) => void;
  /** 2 while 2× is a DIGITAL crop (no track zoom reaches it) — the surface
   *  scales its preview and crops its stills by this. 1 otherwise. */
  crop: 1 | 2;
  /** A tap can change this camera's focus (a `single-shot` / `continuous` focus mode) → tap-to-focus is offered. */
  canFocus: boolean;
  /** Ask the camera to focus/expose at a 0–1 point of its own frame. */
  focusAt: (point: { x: number; y: number }) => void;
  /** True while facing 'user' → mirror the preview (selfie convention). */
  mirrored: boolean;
  /** True while re-acquiring the stream (flip / deviceId lens swap) → freeze the shutter. */
  switching: boolean;
  /** Open the mic for ONE clip (only with `soundForClipsOnly`): the audio
   *  track, or null when refused (the clip records without sound). The caller
   *  stops the track when the clip ends. */
  openClipSound: () => Promise<MediaStreamTrack | null>;
};

/**
 * Own the Papic capture stream + its flip/lens controls.
 *
 * @param enabled  Acquire (and hold) the camera only while true. The guest
 *   surface flips this false behind its UGC gate and while the front-camera
 *   face-enroll panel owns the camera; the seat surface passes a constant true.
 * @param holdRestart  True while a clip is recording (or closing). The camera
 *   that comes back (iOS background, a Duo opening, a dead track) waits for the
 *   take to finish — a reopen is never a shot, so it must never cut, post or
 *   spend one. The rest while hidden waits for it too.
 * @param onRest  The page is being hidden: stop a recording clip the way its
 *   10 s cap does, so it is saved. The camera rests once `holdRestart` clears.
 */
export function usePapicCamera({
  enabled,
  holdRestart = false,
  onRest,
  soundForClipsOnly = false,
}: {
  enabled: boolean;
  holdRestart?: boolean | (() => boolean);
  onRest: () => void;
  /** The stream opens with NO mic; a clip asks for it with `openClipSound`
   *  (owner 5 Dec 2026: an idle viewfinder holds no microphone). */
  soundForClipsOnly?: boolean;
}): PapicCamera {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facing, setFacing] = useState<Facing>('environment');
  const [lens, setLens] = useState<LensFactor>(1);
  const [lensOptions, setLensOptions] = useState<LensFactor[]>([1]);
  const [crop, setCrop] = useState<1 | 2>(1);
  const [canFocus, setCanFocus] = useState(false);
  const [canFlip, setCanFlip] = useState(false);
  const [ready, setReady] = useState(false);
  const [camError, setCamError] = useState(false);
  const [switching, setSwitching] = useState(false);

  // When set, open THIS device (the ultra-wide multi-camera path) instead of the
  // facingMode default. Cleared on flip / when returning to the 1× main lens.
  const [targetDeviceId, setTargetDeviceId] = useState<string | null>(null);
  const wideDeviceInUseRef = useRef(false);
  wideDeviceInUseRef.current = targetDeviceId !== null;
  // Bumped when the camera must come back (see useCameraThatComesBack below):
  // re-runs the acquire effect with the SAME facing + device, behind the
  // shipped `switching` state, so the preview never sits frozen or black.
  const [revival, setRevival] = useState(0);
  // True while the page is hidden and the camera is resting (no live stream).
  const [resting, setResting] = useState(false);
  const holdRef = useRef(holdRestart);
  const onRestRef = useRef(onRest);
  useEffect(() => {
    holdRef.current = holdRestart;
    onRestRef.current = onRest;
  });

  // Probe results for the active facing (refs so selectLens reads them without
  // re-rendering): can the live track zoom below 1×, and the ultra-wide deviceId.
  const zoomCapableRef = useRef(false);
  // The live track's own zoom range (any range — a 1–8× main camera reaches 2×
  // without reaching 0.5×). Null when the track has no zoom capability.
  const trackZoomRef = useRef<{ min: number; max: number } | null>(null);
  const focusRef = useRef<FocusSupport>({ focusModes: [], exposureModes: [], pointsOfInterest: false });
  const wideDeviceIdRef = useRef<string | null>(null);
  // The lens the user wants — applied after a fresh facingMode acquire so a 0.5×
  // request survives a flip-then-zoom on zoom-capable hardware.
  const lensWantedRef = useRef<LensFactor>(1);
  // The last point the user tapped to focus — asked for again when the SAME
  // camera reopens (a wake after the page was hidden, or a camera that came
  // back). A flip or a lens-device swap is a different camera: it clears.
  const focusPointRef = useRef<{ x: number; y: number } | null>(null);

  // Figure out which lenses this facing can actually offer, and whether a flip
  // target exists. Runs after every successful acquire.
  const probeLenses = useCallback(async (stream: MediaStream, forFacing: Facing) => {
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    const settings = track.getSettings?.() ?? {};
    const caps = track.getCapabilities?.() as ZoomCapabilities | undefined;

    let zoomCapable = false;
    let factors: LensFactor[] = [1];
    let wideDeviceId: string | null = null;

    trackZoomRef.current =
      caps?.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number'
        ? { min: caps.zoom.min, max: caps.zoom.max }
        : null;
    focusRef.current = {
      focusModes: Array.isArray(caps?.focusMode) ? caps.focusMode : [],
      exposureModes: Array.isArray(caps?.exposureMode) ? caps.exposureMode : [],
      pointsOfInterest: takesPointsOfInterest(),
    };
    setCanFocus(canTapToFocus(focusRef.current));

    // The flip target is enumerated on EVERY path. It used to be read only when
    // the track had no sub-1× zoom, so a zoom-capable phone never got a flip.
    let cams: MediaDeviceInfo[] = [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      cams = devices.filter((d) => d.kind === 'videoinput');
      const hasFront = cams.some((c) => labelFacing(c.label) === 'user');
      const hasBack = cams.some((c) => labelFacing(c.label) === 'environment');
      setCanFlip((hasFront && hasBack) || cams.length > 1);
    } catch {
      /* enumerateDevices unavailable — fall back to a 1× camera, no flip */
    }

    if (
      caps?.zoom &&
      typeof caps.zoom.min === 'number' &&
      caps.zoom.min <= ULTRAWIDE_ZOOM_CEILING &&
      caps.zoom.max >= 1
    ) {
      zoomCapable = true;
      factors = [0.5, 1];
    } else {
      // No sub-1× zoom on the track — look for a distinct ultra-wide device.
      const wide = cams.find(
        (c) =>
          (labelFacing(c.label) === forFacing || labelFacing(c.label) === null) &&
          isUltraWideLabel(c.label) &&
          c.deviceId &&
          c.deviceId !== settings.deviceId,
      );
      if (wide) {
        factors = [0.5, 1];
        wideDeviceId = wide.deviceId;
      }
    }

    zoomCapableRef.current = zoomCapable;
    wideDeviceIdRef.current = wideDeviceId;
    setLensOptions(factors);
  }, []);

  // Acquire (and re-acquire) the stream. Fires on enable, flip (facing), and the
  // ultra-wide deviceId swap. Zoom-based lens changes do NOT re-acquire — they
  // applyConstraints on the live track (see selectLens), so the stream is stable.
  useEffect(() => {
    let cancelled = false;
    if (!enabled || resting) {
      setReady(false);
      return;
    }
    setSwitching(true);

    (async () => {
      try {
        // Request a HIGH-RES stream (owner 2026-07-14): Papic stills are grabbed by
        // canvas-drawing this video (papic-guest-capture / papic-seat-capture at
        // `video.videoWidth × videoHeight`), so an unconstrained stream shipped
        // ~VGA photos — far below the camera's capability, bad for a candid-PHOTO
        // product. `ideal` 1440p targets QHD (≈3.7 MP stills, ~4–10× the old
        // default) and degrades gracefully on weaker cameras, and 10s clips off
        // the same stream stay manageable (the clip encode is bitrate-bounded in
        // papic-adaptive-quality, so a 10s 1440p clip targets ~12.5 MB). Applies
        // to BOTH capture surfaces via this shared hook.
        // The frame rate is capped at 30 (owner 2026-12-04, the phone ran hot);
        // a camera that refuses the `max` is asked once more with the `ideal`
        // alone, so the cap never costs an OverconstrainedError. Sound rides the
        // stream (a denied mic falls back to video only) — except with
        // `soundForClipsOnly`, where the stream holds no mic and a clip opens it
        // for its own length (openClipSound). (lib/papic-camera-stream.ts)
        // (True full-sensor stills would need ImageCapture.takePhoto(), which iOS
        //  Safari doesn't support — deferred; this lifts every platform uniformly.)
        const stream = await openPapicStream((c) => navigator.mediaDevices.getUserMedia(c), {
          facing,
          deviceId: targetDeviceId,
          audio: !soundForClipsOnly,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true; // never echo the shooter's own mic
          await video.play().catch(() => {});
        }
        setReady(true);
        setCamError(false);
        // A 0.5× request that rides a zoom-capable track needs re-applying after
        // a fresh facingMode acquire (the new track starts at 1×).
        if (lensWantedRef.current === 0.5 && !targetDeviceId) {
          const track = stream.getVideoTracks()[0];
          const caps = track?.getCapabilities?.() as ZoomCapabilities | undefined;
          if (track && caps?.zoom && caps.zoom.min <= ULTRAWIDE_ZOOM_CEILING) {
            applyZoom(track, 0.5);
          }
        }
        // …and a 2× request: the track's own zoom where it reaches 2, else the crop stays.
        if (lensWantedRef.current === 2 && !targetDeviceId) {
          const track = stream.getVideoTracks()[0];
          const caps = track?.getCapabilities?.() as ZoomCapabilities | undefined;
          if (track && caps?.zoom && caps.zoom.max >= 2) {
            applyZoom(track, 2);
            setCrop(1);
          }
        }
        void probeLenses(stream, facing).then(() => {
          const point = focusPointRef.current;
          const track = stream.getVideoTracks()[0];
          if (!cancelled && point && track) applyFocus(track, focusRef.current, point);
        });
      } catch {
        setCamError(true);
      } finally {
        if (!cancelled) setSwitching(false);
      }
    })();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [enabled, resting, facing, targetDeviceId, probeLenses, revival, soundForClipsOnly]);

  // 🎙 THE MIC FOR ONE CLIP — sound only; the camera stream above is untouched.
  const openClipSound = useCallback(
    () => openClipSoundTrack((c) => navigator.mediaDevices.getUserMedia(c)),
    [],
  );

  // REST WHILE HIDDEN (owner 2026-12-04): a hidden page stops its camera — the
  // acquire effect above sees `resting` and stops the tracks (its cleanup) —
  // and wakes it through that same effect when the page is visible again, with
  // the same facing, device and wanted lens. A recording clip is stopped first
  // (`onRest`) and the rest waits for the take to close (`holdRestart`).
  useEffect(() => {
    if (!enabled) {
      setResting(false);
      return;
    }
    const dispose = restWhileHidden({
      isHeld: () => {
        const h = holdRef.current;
        return typeof h === 'function' ? h() : h;
      },
      stopTake: () => onRestRef.current(),
      rest: () => setResting(true),
      wake: () => setResting(false),
    });
    return () => {
      dispose();
      setResting(false);
    };
  }, [enabled]);

  // THE CAMERA COMES BACK (Duo + iPad audit 2026-10-19, W4). iOS ends capture
  // when the app goes to the background and a Duo can move the page to the
  // other camera; without this the viewfinder stayed frozen or black.
  useCameraThatComesBack({
    streamRef,
    live: enabled && ready && !switching && !camError,
    restart: () => setRevival((n) => n + 1),
    holdWhile: holdRestart,
  });

  const flip = useCallback(() => {
    focusPointRef.current = null;
    setLens(1);
    setCrop(1);
    lensWantedRef.current = 1;
    setTargetDeviceId(null);
    setFacing((f) => (f === 'environment' ? 'user' : 'environment'));
  }, []);

  const selectLens = useCallback(
    (factor: LensFactor) => {
      lensWantedRef.current = factor;
      if (factor === 2) {
        // 2× — the live track's own zoom where it reaches 2, else a digital crop.
        // From the ultra-wide device, go back to the main camera first (the
        // re-acquire re-applies the wanted 2×).
        const zoom = trackZoomRef.current;
        const track = streamRef.current?.getVideoTracks()[0];
        setLens(2);
        if (zoom && zoom.max >= 2 && track && !wideDeviceInUseRef.current) {
          applyZoom(track, 2);
          setCrop(1);
        } else {
          setCrop(2);
        }
        if (wideDeviceInUseRef.current) focusPointRef.current = null;
        setTargetDeviceId(null);
        return;
      }
      setCrop(1);
      if (trackZoomRef.current && !zoomCapableRef.current && factor === 1) {
        // A 2× that rode the track's zoom comes back to 1× on the same track.
        const track = streamRef.current?.getVideoTracks()[0];
        if (track) applyZoom(track, 1);
      }
      if (zoomCapableRef.current) {
        // Smooth path — zoom the live track, no re-acquire.
        const track = streamRef.current?.getVideoTracks()[0];
        if (track) {
          applyZoom(track, factor);
          setLens(factor);
        }
        return;
      }
      // Multi-camera path — swap to/from the ultra-wide device (re-acquires).
      if (factor === 0.5 && wideDeviceIdRef.current) {
        focusPointRef.current = null;
        setLens(0.5);
        setTargetDeviceId(wideDeviceIdRef.current);
      } else if (factor === 1) {
        if (wideDeviceInUseRef.current) focusPointRef.current = null;
        setLens(1);
        setTargetDeviceId(null);
      }
    },
    [],
  );

  const focusAt = useCallback((point: { x: number; y: number }) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !canTapToFocus(focusRef.current)) return;
    focusPointRef.current = point;
    applyFocus(track, focusRef.current, point);
  }, []);

  return {
    videoRef,
    streamRef,
    ready,
    camError,
    facing,
    canFlip,
    flip,
    lensOptions,
    lens,
    selectLens,
    crop,
    canFocus,
    focusAt,
    mirrored: facing === 'user',
    switching,
    openClipSound,
  };
}
