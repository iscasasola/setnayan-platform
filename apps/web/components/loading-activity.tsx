'use client';

/**
 * LoadingActivity — the branded route-navigation loader.
 *
 * WHAT IT IS (owner 2026-07-05 — "unify on the brand loader"): the gold-particle
 * Setnayan mark (<SDLoader>) fading in over a page skeleton while a route's
 * server work runs. It is the SAME signature loading moment as the cold-start
 * splash (#sn-init-splash) and the blocking-action overlay (useLoader) — ONE
 * mark, everywhere, per the premium "one signature moment" doctrine.
 *
 * HOW IT WIRES IN: the shared `<Screen>` wrapper in components/skeletons/index.tsx
 * renders <LoadingActivity/> above every route skeleton, so all ~167 route
 * `loading.tsx` files pick this up with no per-file change. A few custom
 * loading.tsx (which don't use <Screen>) render it directly.
 *
 * SEQUENCE: on the first paint of a route transition only the (SSR) skeleton
 * shows — instant page-shaped structure. Once this client island hydrates, the
 * branded overlay fades in (`.sd-overlay`, reused from the blocking loader) and
 * <SDLoader> narrates the section-specific work. It waits 150 ms first (the load
 * rule, `lib/load-rules.ts`), so quick loads never flash a heavy loader.
 *
 * REPLACES: the prior interactive "play while you wait" overlay (Tap Burst /
 * Wedding Wisdom / Quick Pick), retired 2026-07-05 in favour of the unified
 * brand loader. Narration copy now lives in sd-loader/loader-steps.ts.
 */

import { useEffect, useState } from 'react';
import { SDLoader } from '@/components/sd-loader/sd-loader';
import { ROUTE_STEPS } from '@/components/sd-loader/loader-steps';
import { createLoadGate } from '@/lib/load-rules';

/**
 * Resolve the current URL to a ROUTE_STEPS key. Order matters — more specific
 * segments are tested before their parents (e.g. a vendor workspace is under
 * /vendors/ but gets its own copy). Unknown routes fall back to `route`.
 */
function detectRouteKey(pathname: string): keyof typeof ROUTE_STEPS {
  const p = pathname;
  if (p.startsWith('/admin')) return 'admin';
  if (p.startsWith('/vendor-dashboard')) return 'vendorDashboard';
  if (p.startsWith('/explore')) return 'explore';
  if (p.includes('/workspace')) return 'workspace';
  if (p.includes('/guests')) return 'guests';
  if (p.includes('/vendors')) return 'vendors';
  if (p.includes('/budget')) return 'budget';
  if (p.includes('/schedule')) return 'schedule';
  if (p.includes('/seating')) return 'seating';
  if (p.includes('/messages')) return 'messages';
  if (p.includes('/orders')) return 'orders';
  if (p.includes('/studio')) return 'studio';
  if (p.includes('/site-editor') || p.includes('/website')) return 'website';
  return 'route';
}

/** The event dashboard's tabs whose own skeleton is the loading state — no veil over them. */
export function eventTabShowsItsGhost(pathname: string): boolean {
  // An event's id is a uuid — so `/dashboard/profile`, `/dashboard/samahan` and the other My Home pages keep theirs.
  return /^\/dashboard\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/(guests|vendors))?\/?$/i.test(pathname);
}

export function LoadingActivity() {
  // Gate on mount: during SSR + the first client paint we render nothing, so the
  // route skeleton shows alone (instant structure); the branded overlay fades in
  // only after hydration. Also lets us read the live pathname for narration.
  const [ctx, setCtx] = useState<{ steps: readonly string[]; hint: string } | null>(null);

  useEffect(() => {
    // ⏱ LOAD RULE 1 (motion standard 18 Nov 2026, `lib/load-rules.ts`): the veil waits 150 ms before it shows, so
    // a route that answers sooner never flashes it. It is never held up afterwards — React takes this whole
    // loading screen away the moment the page is ready, and nothing here delays that.
    const gate = createLoadGate({
      show: () => {
        // 👻 THE SUPPLIER CONSOLE SHOWS ITS GHOST, NOT A VEIL (Walkthrough 5 S2, 1 Dec 2026): every tab change washed the
        // page white with "Opening your dashboard ••• DASHBOARD" over the destination's own skeleton — the wrong words
        // for Shop or Chats, and it hid the Ghost the page already draws. In the console the skeleton IS the loading state.
        if (window.location.pathname.startsWith('/vendor-dashboard')) return;
        // 👻 …AND SO DO THE EVENT'S TODAY, GUESTS AND SUPPLIERS (owner's phone, 2 Dec 2026: Suppliers opened on the full-
        // screen mark with "Checking your bookings" in dark gold on dark — unreadable). Each tab draws its own Ghost
        // skeleton (`loading.tsx`), which IS the loading state (house standard Part F).
        if (eventTabShowsItsGhost(window.location.pathname)) return;
        const key = detectRouteKey(window.location.pathname);
        setCtx(ROUTE_STEPS[key] ?? ROUTE_STEPS.route);
      },
      hide: () => setCtx(null),
    });
    gate.start();
    return () => gate.cancel();
  }, []);

  if (!ctx) return null;

  return (
    <div className="sd-overlay" aria-hidden="true">
      <SDLoader steps={ctx.steps} hint={ctx.hint} />
    </div>
  );
}
