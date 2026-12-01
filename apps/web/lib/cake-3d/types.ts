/**
 * 🎂 The typed face of the cake studio engine (`lib/cake-3d/engine.ts`, the approved v2 prototype ported as-is).
 * The engine itself is `// @ts-nocheck`; everything the app calls goes through these types.
 */
import type { CakeFigureSpec } from '@/lib/cake-config';

/** A flowing accent's kind (the design holds one; the dev lab may stack the prototype's proof set). */
export type CakeFlowingKind = NonNullable<CakeFigureSpec['flowing']>['kind'];

export type CakeStudioOptions = {
  /** The phone budget: pixel ratio capped (PHONE_3D.dprMax), low-power GPU. */
  phone: boolean;
  /** One frame for the design card: no controls, no turn, kept drawing buffer for `capture()`. */
  still?: boolean;
  /** Reduced motion: no opening turn. */
  reduced?: boolean;
  /** The studio backdrop starts dark. */
  dark?: boolean;
  /** 0–1 while the finish's pictures arrive (honest, counted per file set). */
  onProgress?: (p: number) => void;
  /** The cake is built and drawn. */
  onReady?: () => void;
  /** A picture set failed to load: a plain reason. */
  onFail?: (message: string) => void;
  /** The browser took the WebGL context away while the canvas was on the page. */
  onLost?: () => void;
  /** A tap (not a drag) on a tier: its config index, 0 = the top. */
  onTierTap?: (index: number) => void;
};

export type CakeStudio = {
  /** Build (or rebuild) the cake for this spec; fetches any picture set it needs first. */
  show: (spec: CakeFigureSpec, monogramText?: string | null, alsoFlowing?: readonly CakeFlowingKind[]) => Promise<void>;
  setDark: (dark: boolean) => void;
  /** The maker branding's floor print, painted on a canvas (`useMakerFloorPicture`), or null for none. */
  setFloorPrint: (print: HTMLCanvasElement | null) => void;
  /** The current frame as a webp data URL (the design card's still). */
  capture: () => string;
  resize: () => void;
  dispose: () => void;
};

export type MountCakeStudio = (canvas: HTMLCanvasElement, opts: CakeStudioOptions) => CakeStudio;
