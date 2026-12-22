/**
 * 💐 The typed face of the bouquet studio engine (`lib/bouquet-3d/engine.ts`, the approved P5 prototype ported as-is).
 * The engine itself is `// @ts-nocheck`; everything the app calls goes through these types.
 */
import type { BouquetBuiltInfo, BouquetConfig } from '@/lib/bouquet-config';

/** How the bouquet is shown: on the stand, in a hand, or every copy side by side; a fixed camera; turning. */
export type BouquetStudioView = {
  view?: 'stand' | 'hand' | 'copies';
  cam?: 'front' | 'side' | 'top' | 'back' | null;
  spin?: boolean;
};

export type BouquetStudioOptions = {
  /** The phone budget: pixel ratio capped, low-power GPU. */
  phone: boolean;
  /** One frame for a design card: kept drawing buffer for `capture()`, no floor print. */
  still?: boolean;
  /** Reduced motion: the camera jumps instead of easing. */
  reduced?: boolean;
  /** The bouquet is built and drawn. */
  onReady?: () => void;
  /** The browser took the WebGL context away while the canvas was on the page. */
  onLost?: () => void;
};

export type BouquetStudio = {
  /** Build (or rebuild) the bouquet — and, in the `copies` view, every copy beside it. Hands back the bride's own piece. */
  show: (config: BouquetConfig, view?: BouquetStudioView) => BouquetBuiltInfo;
  /** The maker branding's floor print, painted on a canvas (`useMakerFloorPicture`), or null for none. */
  setFloorPrint: (print: HTMLCanvasElement | null) => void;
  /** The current frame as a webp data URL. */
  capture: () => string;
  resize: () => void;
  dispose: () => void;
};

export type MountBouquetStudio = (canvas: HTMLCanvasElement, opts: BouquetStudioOptions) => BouquetStudio;
