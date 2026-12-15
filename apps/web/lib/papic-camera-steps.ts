/**
 * 📷 THE GUEST CAMERA'S ZOOM STEPS AND TAP-TO-FOCUS POINT — pure, so the rules
 * are executed by a test rather than re-read from JSX.
 *
 * Owner, 24 Oct 2026, on `prototypes/papic_camera_complete_2026-10-24_fable.html`
 * ("Okay build it"), the three picks:
 *   1. **2× shows on every phone** — a real 2× where the camera's own zoom
 *      reaches it, otherwise a digital crop of the main camera.
 *   2. "Tag who's in it" sits beside the shutter (the component, not here).
 *   3. "My shots" is this phone's shots, as a sheet over the camera (the
 *      component, not here).
 * And, in the same prototype: **on the selfie camera the pill drops to the
 * steps that camera has — no 0.5×.**
 *
 * `hardware` is what `usePapicCamera` found for the CURRENT facing (`[1]`, or
 * `[0.5, 1]` where an ultra-wide is reachable). The seat and supplier cameras
 * keep reading `lensOptions` directly and are unchanged.
 */

export type ZoomStep = 0.5 | 1 | 2;
export type CameraFacing = 'environment' | 'user';

const ORDER: readonly ZoomStep[] = [0.5, 1, 2];

/** The steps the guest camera's zoom pill draws, in order. Always 1× and 2×. */
export function zoomSteps(hardware: readonly number[], facing: CameraFacing): ZoomStep[] {
  return ORDER.filter((s) => {
    if (s === 0.5) return facing === 'environment' && hardware.includes(0.5);
    return true;
  });
}

/** ".5", "1", "2" — the × is drawn beside it, smaller. */
export function zoomLabel(step: number): string {
  return step === 0.5 ? '.5' : String(step);
}

/** The grid's remembered on/off, per device (owner prototype: "Remembered on the device"). */
export const PAPIC_GRID_STORAGE_KEY = 'papic:camera-grid';

/**
 * Where on the camera's own frame a tap landed, as 0–1 (the shape of the
 * `pointsOfInterest` constraint) — or null when the tap missed the picture.
 *
 * The preview is `object-cover` (a centre crop of the frame), may be scaled by
 * a digital 2× crop about its centre, and is mirrored on the selfie camera;
 * the frame itself is none of those.
 */
export function focusPointFromTap(input: {
  tapX: number;
  tapY: number;
  boxW: number;
  boxH: number;
  videoW: number;
  videoH: number;
  crop: number;
  mirrored: boolean;
  /** How the video is fitted in the box: `cover` for photos, `contain` while Snippet / a recording shows the whole frame. */
  fit?: 'cover' | 'contain';
}): { x: number; y: number } | null {
  const { boxW, boxH, videoW, videoH } = input;
  if (!(boxW > 0 && boxH > 0 && videoW > 0 && videoH > 0)) return null;
  const crop = input.crop > 0 ? input.crop : 1;
  // Undo the centre scale of a digital crop.
  let x = boxW / 2 + (input.tapX - boxW / 2) / crop;
  const y = boxH / 2 + (input.tapY - boxH / 2) / crop;
  // Undo the selfie mirror.
  if (input.mirrored) x = boxW - x;
  // Undo object-cover (or object-contain — the tap may then land on the bars, which are no picture → null).
  const scale = input.fit === 'contain' ? Math.min(boxW / videoW, boxH / videoH) : Math.max(boxW / videoW, boxH / videoH);
  const dw = videoW * scale;
  const dh = videoH * scale;
  const fx = (x - (boxW - dw) / 2) / dw;
  const fy = (y - (boxH - dh) / 2) / dh;
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  return { x: fx, y: fy };
}

/**
 * 🎯 TAP-TO-FOCUS, ONLY WHERE A TAP CAN CHANGE THE FOCUS (owner 14 Dec 2026: "No tap to focus").
 *
 * What the browser lets a page do, read from the live track (`getCapabilities`) and the browser
 * (`getSupportedConstraints`):
 *   · `focusModes` — Chrome on Android reports `single-shot` / `continuous` / `manual` where the camera has them. A tap
 *     asks for `single-shot` (focus once, there) where offered, else re-triggers `continuous`. A camera that offers
 *     only `manual` (a distance, not a point) cannot be focused by a tap: no square.
 *   · `pointsOfInterest` — the point itself, where the browser takes one; otherwise the mode alone is re-applied (the
 *     camera refocuses on its own centre-weighted pick — still a real refocus, so the square is honest).
 *   · `exposureModes` — exposure follows the same point where the browser reports exposure modes and takes a point.
 *
 * iPhone (every iOS browser is WebKit): the track reports NO focusMode, NO exposureMode and takes NO pointsOfInterest —
 * WebKit's capabilities are width/height/aspect/frame rate/facing, a read-only minimum `focusDistance`, white
 * balance, zoom, torch (`RealtimeMediaSourceCapabilities.h`, `AVVideoCaptureSource.mm`). The iPhone's camera runs its
 * own continuous autofocus and a web page cannot move it. So there `focusPlan` is null: no square, nothing promised.
 */
export type FocusSupport = {
  focusModes: readonly string[];
  exposureModes: readonly string[];
  pointsOfInterest: boolean;
};

export type FocusConstraints = {
  focusMode: 'single-shot' | 'continuous';
  exposureMode?: 'single-shot' | 'continuous';
  pointsOfInterest?: Array<{ x: number; y: number }>;
};

/** Can a tap change the focus on this camera at all? (The square is drawn only then.) */
export function canTapToFocus(s: FocusSupport): boolean {
  return s.focusModes.includes('single-shot') || s.focusModes.includes('continuous');
}

/** The constraint set a tap at `point` (0–1 of the camera's frame) asks for — null where a tap can change nothing. */
export function focusPlan(s: FocusSupport, point: { x: number; y: number }): FocusConstraints | null {
  if (!canTapToFocus(s)) return null;
  const plan: FocusConstraints = { focusMode: s.focusModes.includes('single-shot') ? 'single-shot' : 'continuous' };
  if (s.pointsOfInterest) {
    plan.pointsOfInterest = [{ x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) }];
    const ex = s.exposureModes.includes('single-shot') ? 'single-shot' : s.exposureModes.includes('continuous') ? 'continuous' : null;
    if (ex) plan.exposureMode = ex;
  }
  return plan;
}
