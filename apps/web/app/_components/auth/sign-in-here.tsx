'use client';

/**
 * sign-in-here.tsx — opening the sign-in panel from wherever you already are.
 *
 * Redesign Session 6, "the seam". Binding sources:
 * `FRONT_DOOR_AND_SEAM_FINAL_2026-08-12.md` §3 and
 * `prototypes/front_door_and_seam_2026-08-12.html`.
 *
 * ─── WHAT WAS WRONG ───────────────────────────────────────────────────────
 * Every public sign-in was a DEPARTURE. The front door's two Sign-in controls
 * were `<Link href="/login">`; the shop page's "Sign in to customize" was too;
 * the shop-save button did `window.location.href = '/login?next=…'`. All of
 * them take the page away. And the marketing nav's popup — the one surface
 * that already opened OVER the page — hardcoded `next='/'`, so it always
 * dropped you on the account board and never back on the shop you were
 * reading. On a WRONG PASSWORD every one of them redirected to
 * `/login?error=…`: one typo and the page, plus anything typed into it, gone.
 *
 * ─── WHY THIS IS A HOOK, NOT A PROVIDER — AND WHY THE PANEL IS LAZY ───────
 * A context PROVIDER in the ROOT LAYOUT puts everything its client tree
 * touches in the shared chunk, on every page, for every visitor including the
 * ones who never sign in (measured 2026-08: +0.6 KB on a full shared bundle).
 * So each surface calls this hook, and nothing renders until it is opened.
 *
 * 📦 THE PANEL IS ITS OWN CHUNK (headroom, 2026-12-08). It used to be a STATIC
 * import, on purpose: the shared bundle then sat at 199.8 KB against a 200 KB
 * ceiling, and the lazy `import()`'s one new chunk-manifest entry in the
 * every-page webpack runtime (3.2 → 3.8 KB gz then) was itself the overage.
 * That no longer binds — the shared bundle measures ~105 KB against 202.3 KB
 * (`scripts/check-bundle-size.mjs`) — while the static import made the panel
 * and the whole sign-in card (password field, strength meter, Turnstile, the
 * forming mark: ~10 KB gz) ride in the MAKER's first load through the
 * front-door shell, ~0.4 KB under its 509 KB ceiling
 * (`scripts/check-maker-js-budget.mjs`). One NAMED chunk (`sign-in-panel`)
 * keeps the runtime cost to one entry. Measured with the uploader's own door
 * (`file-upload-lazy.tsx`): the Maker 508.6 → 483.7 KB, the shared bundle
 * 105.2 → 105.3 KB. The Maker warms it while the phone is
 * idle (`maker-tools.tsx`), and so may any screen (`LazySignInHerePanel`); until
 * it arrives the press draws nothing, and the caller's link still reaches
 * `/login` before hydration.
 */

import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import type { OpenSignInOptions } from './sign-in-here-types';

/** The panel, its own chunk — exported so a screen can warm it while idle (`warmDynamicExports`, `maker-tools.tsx`). */
export const LazySignInHerePanel = lazy(() =>
  import(/* webpackChunkName: "sign-in-panel" */ './sign-in-here-panel').then((m) => ({ default: m.SignInHerePanel })),
);

export type { OpenSignInOptions };

/**
 * useSignInPanel — `openSignIn()` to open it, `panel` to render it.
 *
 * Usage:
 *   const { openSignIn, panel } = useSignInPanel();
 *   …
 *   <Link href="/login" onClick={(e) => { e.preventDefault(); openSignIn(); }}>Sign in</Link>
 *   {panel}
 *
 * ⚠ THE CALLER KEEPS A REAL `href`. The press is intercepted, but the control
 * stays a genuine link so it works before hydration and with JavaScript off,
 * and so middle-click / open-in-new-tab still reach `/login`. A `<button>`
 * pressed before hydration does nothing at all — a dead control, which is the
 * one thing the front door forbids.
 */
export function useSignInPanel(): {
  openSignIn: (options?: OpenSignInOptions) => void;
  panel: ReactNode;
} {
  const [options, setOptions] = useState<OpenSignInOptions | null>(null);

  const openSignIn = useCallback((next?: OpenSignInOptions) => {
    setOptions(next ?? {});
  }, []);

  const close = useCallback(() => setOptions(null), []);

  /*
    Nothing renders until it is opened — no portal, no backdrop, no effect —
    so a visitor who never presses Sign in sees, runs and downloads none of it.
  */
  return {
    openSignIn,
    panel: options ? (
      <Suspense fallback={null}>
        <LazySignInHerePanel options={options} onClose={close} />
      </Suspense>
    ) : null,
  };
}
