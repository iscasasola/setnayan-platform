'use client';

import { useEffect } from 'react';
import { finishBar } from '@/components/sd-loader/finish-bar';
import { LOADER_WORDS } from '@/components/sd-loader/loader-steps';
import { MOVE_MS, QUICK_MS } from '@/lib/motion-table';

/**
 * AppInitSplash — finishes and cross-fades out the app cold-start splash.
 *
 * The splash markup + show-gate live in app/layout.tsx: an inline head script
 * sets `data-sn-boot` on <html> on the FIRST app-route (or native shell) load
 * of a session, and globals.css shows `#sn-init-splash` (THE loading screen,
 * owner 2026-12-08 — the same face as <SDLoader>) while that attribute is
 * present. This component runs once hydrated — the app is READY, the splash's
 * one real milestone after "the page arrived" — so it fills the bar, says
 * "Ready", and cross-fades the splash away (Move 320, no slide, no hard cut).
 *
 * Never held longer than the work, except that the entrance (the mark drawing
 * in, the name, the tagline, the bar: ~1 s, `ENTRANCE_MS`) may finish first.
 *
 * Surfaces (owner 2026-06-07 — "initialization loading", Both):
 *   · Web — first entry into the app (dashboard / vendor-dashboard / admin) per
 *     session. Marketing/legal pages are excluded by the gate, so SSR content +
 *     Lighthouse/LCP on the public site are untouched.
 *   · Native (Capacitor shell) — the static native OS splash bridges launch →
 *     WebView paint, NativeBridge hides it, then THIS splash shows. A slightly
 *     longer hold gives that handoff room.
 *
 * Robustness: the splash is `pointer-events: none`, and globals.css carries a
 * CSS-only failsafe fade so it can never get stuck even if this never runs.
 */

/** The splash's entrance, from the first paint: the mark's last part filled (see `.sd-*` in globals.css). */
const ENTRANCE_MS = 1040;
/** Native: the native-splash → web-splash handoff gets at least this long on screen. */
const NATIVE_HOLD_MS = 750;

export function AppInitSplash() {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.hasAttribute('data-sn-boot')) return; // splash not active → no-op
    const el = document.getElementById('sn-init-splash');
    if (!el) return;

    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    const isNative = Boolean(cap?.isNativePlatform?.());
    // The splash painted with the page, so `performance.now()` is how long it has been up.
    const entranceLeft = Math.max(0, ENTRANCE_MS - performance.now());
    const hold = isNative ? Math.max(entranceLeft, NATIVE_HOLD_MS) : entranceLeft;

    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    let removeTimer: ReturnType<typeof setTimeout> | undefined;
    const readyTimer = setTimeout(() => {
      // Ready: the bar fills from where its creep had reached, and the words say so.
      el.querySelector('.sd-loader')?.setAttribute('data-done', '');
      finishBar(el.querySelector<HTMLElement>('.sd-fill'));
      const word = el.querySelector('.sd-word');
      if (word) word.textContent = LOADER_WORDS.ready;
      fadeTimer = setTimeout(() => {
        el.classList.add('sn-boot-done'); // CSS cross-fades opacity → 0 (Move 320)
        removeTimer = setTimeout(() => {
          root.removeAttribute('data-sn-boot'); // fully out of the paint tree
        }, MOVE_MS);
      }, QUICK_MS);
    }, hold);

    return () => {
      clearTimeout(readyTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (removeTimer) clearTimeout(removeTimer);
    };
  }, []);

  return null;
}
