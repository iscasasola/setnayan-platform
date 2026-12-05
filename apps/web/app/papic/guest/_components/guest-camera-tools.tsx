'use client';

/**
 * 📷 THE GUEST CAMERA'S VIEWFINDER TOOLS — the grid lines · .5 / 1 / 2× · the focus square.
 *
 * Since 2026-12-05 (approved prototype `papic_challenges_fun_2026-12-05_fable.html`) the grid's switch lives in the
 * camera settings and the flip is the round button right of the shutter; the drawing below is the 24 Oct one.
 *
 * Owner 2026-10-24 ("Okay build it") on
 * `prototypes/papic_camera_complete_2026-10-24_fable.html`. Drawn exactly there:
 *   · GRID (top-left) — rule-of-thirds lines on/off, remembered on the device;
 *   · FLIP (top-right, only where a second camera exists) — one pill reading
 *     "Selfie Main", the camera in use bright;
 *   · ZOOM (bottom-centre) — `zoomSteps()`: always 1× and 2× (a crop where the
 *     phone has no 2× of its own), 0.5× only on the main camera where an
 *     ultra-wide is reachable. One step per tap.
 *
 * Every seat camera wears these too since 2026-11-22 (one camera — the seat screen and its
 * `PapicCameraControls` are retired). The supplier's capture controller keeps its own tools.
 *
 * 👆 Every control presses at ≥ 44 px: the drawings are the prototype's 36 px,
 * and an invisible `after:` halo reaches the floor without growing the drawing.
 *
 */

import { zoomLabel, type ZoomStep } from '@/lib/papic-camera-steps';


export function GuestGridLines() {
  return (
    <div aria-hidden data-camera-grid="" className="pointer-events-none absolute inset-0">
      <span className="absolute inset-y-0 left-1/3 w-px bg-cream/55" />
      <span className="absolute inset-y-0 left-2/3 w-px bg-cream/55" />
      <span className="absolute inset-x-0 top-1/3 h-px bg-cream/55" />
      <span className="absolute inset-x-0 top-2/3 h-px bg-cream/55" />
    </div>
  );
}

/**
 * 🔍 THE ZOOM PILLS on the bottom edge of the viewfinder (owner 2026-12-05, approved prototype v10). The grid moved
 * into the camera's settings, and Selfie ⇄ Main became the round flip button right of the shutter; zoom stays here,
 * and stays while tagging.
 */
export function GuestZoomPills({
  steps,
  lens,
  onSelectLens,
  disabled,
}: {
  steps: ZoomStep[];
  lens: number;
  onSelectLens: (step: ZoomStep) => void;
  disabled?: boolean;
}) {
  if (steps.length < 2) return null;
  return (
    <div className="pc-lens" role="group" aria-label="Zoom" data-camera-zoom="">
      {steps.map((step) => {
        const active = step === lens;
        return (
          <button
            key={step}
            type="button"
            aria-pressed={active}
            aria-label={`${zoomLabel(step)} times zoom`}
            disabled={disabled}
            onClick={() => onSelectLens(step)}
          >
            {zoomLabel(step)}
            <small aria-hidden>×</small>
          </button>
        );
      })}
    </div>
  );
}

export function GuestFocusSquare({ x, y }: { x: number; y: number }) {
  return (
    <>
      <style>{FOCUS_KEYFRAMES}</style>
      <span
        aria-hidden
        data-camera-focus=""
        className="pointer-events-none absolute z-[4] h-[72px] w-[72px] rounded-md border-[1.5px] border-[#ffd978]"
        style={{ left: x, top: y, transform: 'translate(-50%,-50%)' }}
      />
    </>
  );
}
