import type { ComponentType } from 'react';

import { onSignalBack } from '@/lib/signal-back';
import { isStaleBundleError, noSignalNow } from '@/lib/stale-bundle';

/**
 * 🧩 A SMALL PIECE THAT DOES NOT ARRIVE NEVER TAKES THE PAGE WITH IT (27 Dec 2026).
 *
 * The app-wide extras (the clear button, the offline bar) load after the page, each in its own file. With no signal that
 * file may not be on the phone, and `next/dynamic` throws the failed load into the nearest error screen — so a saved page
 * that had drawn perfectly was replaced over a button nobody had asked for. Wrapped in this, the piece waits: with no
 * signal it is asked for again when the signal is back; if it still does not come, the page simply goes without it.
 *
 * Only for a piece the page is whole without. A failure that is not a missing file (a real bug) is thrown as before.
 *
 *     const Extra = dynamic(() => whenItLoads(() => import('./extra').then((m) => m.Extra)), { ssr: false });
 *
 * `instead` — for a piece the page has a place for (the 3D room): it is drawn at once in that place, and nothing waits.
 */
export async function whenItLoads<P>(
  load: () => Promise<ComponentType<P>>,
  { instead = null, signalBack = nextSignal }: { instead?: ComponentType<P> | null; signalBack?: () => Promise<void> } = {},
): Promise<ComponentType<P>> {
  try {
    return await load();
  } catch (error) {
    if (!isStaleBundleError(error)) throw error;
    if (instead) return instead;
    if (!noSignalNow()) return Nothing;
  }
  await signalBack();
  try {
    return await load();
  } catch (error) {
    if (!isStaleBundleError(error)) throw error;
    return Nothing;
  }
}

function Nothing(): null {
  return null;
}

function nextSignal(): Promise<void> {
  return new Promise((resolve) => void onSignalBack(resolve));
}
