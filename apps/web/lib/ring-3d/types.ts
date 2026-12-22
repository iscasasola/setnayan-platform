/**
 * 💍 The typed face of the ring studio engine (`lib/ring-3d/engine.ts`, the approved prototype ported as-is).
 * The engine itself is `// @ts-nocheck`; everything the app calls goes through these types.
 */
import type { RingConfig, RingHand } from '@/lib/ring-config';
import type { JewelConfig } from '@/lib/jewel-config';

export type RingStudioOptions = {
  /** The design to draw first: a ring set, or (💎 V2) another piece the jeweller makes. */
  config: RingConfig | JewelConfig;
  /** The phone budget: pixel ratio capped, low-power GPU. */
  phone: boolean;
  /** The first frame is drawn. */
  onReady?: () => void;
  /** The browser took the WebGL context away while the canvas was on the page. */
  onLost?: () => void;
};

/** What the page is looking at: the set on the table (front / side), on the hand, the inside, or a close look. */
export type RingLook = {
  view?: 'front' | 'side' | 'hand';
  cam?: 'inside' | 'close' | null;
  who?: RingHand;
  alone?: boolean;
  sel?: string;
  spin?: boolean;
};

/** How one band sits against its setting (measured by the 3D from the setting's own outline — plan §5). */
export type RingFit = { pid: string; side: 1 | -1; mode: 'flush' | 'curve' | 'gap'; under: boolean; gap: number; depth: number };
export type RingHandFits = { circ: number; engLen: number; raisedTo: number | null; fits: RingFit[] };

export type RingStill = { url: string; w: number; h: number; ms: number };

export type RingStudio = {
  show: (config: RingConfig | JewelConfig) => void;
  look: (look: RingLook) => void;
  fits: () => Partial<Record<RingHand, RingHandFits>>;
  /** "See it real": a finer still (24 frames a hair apart, averaged). Null when cancelled or the device could not. */
  seeReal: (onProgress?: (p: number) => void, cancelled?: () => boolean) => Promise<RingStill | null>;
  capture: () => string;
  /** The maker branding's floor print, painted on a canvas (`useMakerFloorPicture`), or null for none. */
  setFloorPrint: (print: HTMLCanvasElement | null) => void;
  resize: () => void;
  dispose: () => void;
};

export type MountRingStudio = (canvas: HTMLCanvasElement, opts: RingStudioOptions) => RingStudio;
