/**
 * 👗 gown/quality: how many pixels the stage draws, chosen per device (Carmina quality, specs PR #23, 1 Dec 2026).
 * Owner: *"so they can do a lower res? like how videos render with youtube"*, then for Sharp on phones: *"Keep it, labelled"*.
 *
 *   · Auto (the default) is exactly what the stage drew before: `canvasDpr(phone, 2)`.
 *   · Sharp draws the screen's own ratio, at most 2, so on a phone it is labelled "slower on phones".
 *   · Battery saver draws 1 pixel a point.
 *   · Kept on this device only (`gm-quality` in localStorage). Without storage the choice holds for this visit.
 *   · Nothing is added: no light, shadow or pass.
 *   · Battery saver also caps the cloth's surface detail (Gown Maker part 3): at most the lighter surface (one projection,
 *     one plain look-up), even in the weave close-up, and the design card's still is not supersampled.
 *
 * Pure apart from the two storage calls, which never throw.
 * 🔒 lib/gown/quality.test.ts
 */
import { canvasDpr } from '@/lib/phone-gpu-budget';

export const GOWN_QUALITIES = [
  { id: 'auto', label: 'Auto', help: 'Picks for this device', done: 'Auto: picked for this device.' },
  { id: 'sharp', label: 'Sharp', help: 'Every pixel the screen has · slower on phones', done: 'Sharp: every pixel your screen has.' },
  { id: 'saver', label: 'Battery saver', help: 'Lighter, cooler, lasts longer', done: 'Battery saver: lighter drawing, the phone stays cooler.' },
] as const;

export type GownQuality = (typeof GOWN_QUALITIES)[number]['id'];
export const GOWN_QUALITY_KEY = 'gm-quality';

const isQuality = (v: unknown): v is GownQuality => GOWN_QUALITIES.some((q) => q.id === v);

/** The `dpr` range the Canvas draws at for this choice. `screen` is `window.devicePixelRatio`. */
export function gownQualityDpr(q: GownQuality, phone: boolean, screen: number): [number, number] {
  const d = Number.isFinite(screen) && screen > 0 ? screen : 1;
  if (q === 'sharp') { const r = Math.min(d, 2); return [r, r]; }
  if (q === 'saver') return [1, 1];
  return canvasDpr(phone, 2);
}

/** The most surface detail the stage draws for this choice (lib/gown/fabric/surf levels: 2 full · 1 lighter · 0 none). */
export function gownSurfMaxLevel(q: GownQuality): 0 | 1 | 2 {
  return q === 'saver' ? 1 : 2;
}

/**
 * The design card's still (`GownStill`, Carmina B1 "studio photo", prototype `surfStill.hi`): drawn once, so it is drawn
 * sharper than the live stage, at up to 2 pixels a point (a computer always 2, so its edges are supersampled; a phone its
 * own screen's ratio). `pxK` is that over the stage's own ratio: the surface measures its fade and level in the stage's
 * pixels, so no detail pops in or out. Battery saver keeps the stage's own ratio.
 */
export function gownStillDpr(q: GownQuality, phone: boolean, screen: number): { dpr: number; pxK: number } {
  const d = Number.isFinite(screen) && screen > 0 ? screen : 1, [lo, up] = gownQualityDpr(q, phone, d), base = Math.min(up, Math.max(lo, d));   // the ratio the stage really draws at (the Canvas clamps the screen's into its range)
  if (q === 'saver') return { dpr: base, pxK: 1 };
  const hi = Math.min(2, Math.max(d, phone ? 0 : 2));
  return hi > base + 0.01 ? { dpr: hi, pxK: hi / base } : { dpr: base, pxK: 1 };
}

/** The choice kept on this device, or Auto (no storage, a blocked read or an unknown value). */
export function readGownQuality(store: Pick<Storage, 'getItem'> | null | undefined): GownQuality {
  try {
    const v = store?.getItem(GOWN_QUALITY_KEY);
    return isQuality(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** Keep the choice on this device; false when storage refused it (it still applies for this visit). */
export function keepGownQuality(store: Pick<Storage, 'setItem'> | null | undefined, q: GownQuality): boolean {
  try {
    if (!store) return false;
    store.setItem(GOWN_QUALITY_KEY, q);
    return true;
  } catch {
    return false;
  }
}

/** localStorage, or null where reading it throws (a private window, blocked site data). */
export function gownQualityStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
