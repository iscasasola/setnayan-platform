/**
 * 👜 The typed face of the bag studio engine (`lib/bag-3d/engine.ts`, the approved B4 prototype ported as-is).
 * The engine itself is `// @ts-nocheck`; everything the app calls goes through these types.
 */
import type { BagFigureSpec } from '@/lib/bag-config';

/** How the bag is shown: on the stand, in a hand, or every copy side by side; open or closed; a fixed camera. */
export type BagStudioView = {
  view?: 'stand' | 'hand' | 'copies';
  open?: boolean;
  cam?: 'front' | 'side' | 'back' | null;
  spin?: boolean;
  /** A phone and a lipstick beside the bag at their real sizes (the Size step). */
  things?: boolean;
};

export type BagStudioOptions = {
  /** The phone budget: pixel ratio capped, low-power GPU. */
  phone: boolean;
  /** One frame for the design card: kept drawing buffer for `capture()`, no floor print. */
  still?: boolean;
  /** Reduced motion: the camera jumps instead of easing. */
  reduced?: boolean;
  /** The bag is built and drawn. */
  onReady?: () => void;
  /** The browser took the WebGL context away while the canvas was on the page. */
  onLost?: () => void;
};

export type BagStudio = {
  /** Build (or rebuild) the bag — the first spec is the bride's own; the rest are her copies (drawn in `copies` view). */
  show: (specs: readonly BagFigureSpec[], view?: BagStudioView) => void;
  /** The maker branding's floor print, painted on a canvas (`useMakerFloorPicture`), or null for none. */
  setFloorPrint: (print: HTMLCanvasElement | null) => void;
  /** The shop's logo on the label sewn inside (a picture loaded CORS-safe), or null for the placeholder. */
  setLabelLogo: (logo: HTMLImageElement | null) => void;
  /** The current frame as a webp data URL. */
  capture: () => string;
  resize: () => void;
  dispose: () => void;
};

export type MountBagStudio = (canvas: HTMLCanvasElement, opts: BagStudioOptions) => BagStudio;
