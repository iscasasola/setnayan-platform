/**
 * 👗 gown/quality: how many pixels the stage draws, chosen per device (Carmina quality, specs PR #23, 1 Dec 2026).
 * Owner: *"so they can do a lower res? like how videos render with youtube"*, then for Sharp on phones: *"Keep it, labelled"*.
 *
 *   · Auto (the default) is exactly what the stage drew before: `canvasDpr(phone, 2)`.
 *   · Sharp draws the screen's own ratio, at most 2, so on a phone it is labelled "slower on phones".
 *   · Battery saver draws 1 pixel a point.
 *   · Kept on this device only (`gm-quality` in localStorage). Without storage the choice holds for this visit.
 *   · Nothing is added: no light, shadow or pass.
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
