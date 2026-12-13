'use client';

// V2 Cutover Phase G — client-side mount for the offline daemon.
//
// CLAUDE.md 2026-05-28 third row "V1 → V2 ARCHITECTURAL PIVOT LOCK" —
// scaffolds the IndexedDB + service-worker daemon that holds offline
// captures for the 7 media services. This component:
//
//   1. Waits for the ONE service worker, `/sw.js` (registered in layout.tsx).
//      📶 `sw-offline.js` is RETIRED (controller review #2 item 5, 25 Nov
//      2026): registered at the same scope `/`, it REPLACED `/sw.js`, and it
//      only messaged open windows. `/sw.js` now owns the Background Sync
//      listener and sends the supplier queue itself with the app closed.
//   2. Calls `registerSyncDaemon()` to wire up Background Sync.
//   3. Listens for `TRIGGER_SYNC` messages from the SW (fired when
//      Background Sync wakes the worker) and runs `triggerSyncNow()`
//      to drain the queues.
//
// Renders nothing (returns null). Mounted in `app/layout.tsx` behind
// the `NEXT_PUBLIC_OFFLINE_DAEMON_ENABLED` env feature flag — default
// OFF for pilot per CLAUDE.md 2026-05-28 third row so the 5-20 family
// cohort doesn't get surprised by a second SW or background-sync
// permission prompt.
//
// Idempotent: re-mount (e.g., on hot reload in dev) is safe because the
// SW registration check + Background Sync registration both no-op on
// repeated calls per their respective specs.

import { useEffect } from 'react';

// 📦 The daemon (its queues, its IndexedDB and every service's handler) is loaded by import() AFTER the page has drawn,
// never in the first load: this mount sits in the ROOT layout, so a static import put the whole offline engine in every
// page's first JavaScript — the Event Hub Maker's included (`scripts/check-maker-js-budget.mjs`). Nothing waits on it:
// Background Sync is armed a moment later, and a `TRIGGER_SYNC` that arrives first simply waits for the same load.
const loadSyncDaemon = () => import('@/lib/offline/sync-daemon');

export function OfflineDaemonMount() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;

    // Arm Background Sync on the one worker (`registerSyncDaemon` waits for
    // `navigator.serviceWorker.ready`). Best-effort — it no-ops on browsers
    // that don't support the Background Sync API (Safari, Firefox).
    const setupPromise = (async () => {
      const { registerSyncDaemon } = await loadSyncDaemon();
      if (cancelled) return;
      await registerSyncDaemon();
    })().catch(() => {
      // The chunk could not load (offline on a first visit, a deploy swapped it): best-effort, as the sync itself is —
      // the next page open arms it again.
    });

    // Listen for `TRIGGER_SYNC` from the SW when Background Sync wakes
    // it up. Each tab gets the message; whichever tab runs it first
    // drains the queue (IDB transactions serialize cross-tab so this
    // is safe — at-most-once delivery per item even if every tab
    // tries to run the sync).
    const onMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'TRIGGER_SYNC') {
        // Fire-and-forget — `triggerSyncNow()` is itself best-effort
        // and never throws on bad input. Errors get surfaced in the
        // admin diagnostic, not via uncaught promise rejections.
        void loadSyncDaemon()
          .then(({ triggerSyncNow }) => triggerSyncNow())
          .catch(() => undefined);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('message', onMessage);
      // The setup promise is intentionally not cancelled — once SW
      // registration starts, letting it finish is safer than racing
      // a cleanup (and re-mounting later would just no-op anyway).
      void setupPromise;
    };
  }, []);

  return null;
}
