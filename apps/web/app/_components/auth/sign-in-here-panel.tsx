'use client';

/**
 * sign-in-here-panel.tsx — the sign-in panel itself.
 *
 * ─── WHY THIS IS A SEPARATE FILE FROM THE PROVIDER ───────────────────────
 * 🚨 THE PROVIDER IS MOUNTED IN THE ROOT LAYOUT, SO ANYTHING IT IMPORTS
 * STATICALLY SHIPS ON EVERY PAGE IN THE PRODUCT. The first cut of this change
 * imported <SignInCard> — plus the OAuth row, the Turnstile field and two
 * stylesheets — straight into the provider, which put the entire login form in
 * the first-load JS of every marketing page, every article and the front door,
 * for every visitor who never presses Sign in.
 *
 * That is EXACTLY the defect this repo's own 2026-07-02 perf sweep already
 * fixed once (finding #7, `HomeReskin` → `dynamic(() => import('./HomeOverlays'))`:
 * *"CLOSED on first paint … yet their code was statically imported into the
 * homepage's first-load JS bundle"*) — reintroduced at a strictly larger blast
 * radius, because the root layout is every route rather than one.
 *
 * So the provider now `dynamic()`-imports this module. Rendering nothing and
 * COSTING nothing are different claims, and only the second one needed a code
 * change to be true.
 *
 * `ssr: false` is safe and correct: there is nothing to server-render while the
 * panel is closed, and it only ever opens from a click.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { choiceIsDark, signInCardChoice } from '@/lib/appearance';
import { SidePanel } from '@/app/_components/side-panel';
import { SignInCard } from '@/app/login/_components/sign-in-card';
import { detectSignInOAuth, type SignInOAuth } from './detect-oauth-shell';
import type { OpenSignInOptions } from './sign-in-here-types';
import '@/app/_components/home/home-reskin.css';
import { markLeaving } from '@/lib/use-back-closes';

/**
 * The panel. Mounted only while open, so nothing about it — not the card, not
 * the overlay styles' effect on the page — exists for a visitor who never
 * presses Sign in.
 */
export function SignInHerePanel({
  options,
  onClose,
}: {
  options: OpenSignInOptions;
  onClose: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [oauth] = useState<SignInOAuth>(detectSignInOAuth);
  /*
    ⚠ READ FROM `window`, NOT `useSearchParams()` — and this is not a style
    choice. This provider is mounted in the ROOT LAYOUT, so a `useSearchParams`
    anywhere in it opts EVERY page in the app out of static rendering (or fails
    `next build` outright with the missing-Suspense error). The marketing pages
    and the front door are ISR/edge-cached; quietly making them dynamic to
    build one URL would be a site-wide performance regression shipped as a
    sign-in tweak. This panel only ever mounts from a click, so `window` is
    always there by the time it is read.
    🪤 `tsc` cannot see this class of break — only a real `next build` can.
  */
  const [here, setHere] = useState('/');

  useEffect(() => {
    setHere(`${window.location.pathname}${window.location.search}`);
  }, []);
  /*
    🚨 THERE IS NO `mounted` GATE HERE, AND ADDING ONE BREAKS THE DIALOG
    SILENTLY. `useModalA11y` reads `containerRef.current` inside an effect that
    runs ONCE — its deps are `open` (a constant `true` here), the ref OBJECT and
    the id, none of which change when a mount flag flips. So with an
    `if (!mounted) return null` in front of the portal, the first render has no
    DOM, the effect early-returns on a null ref, and it NEVER RUNS AGAIN:
    Escape stops closing the panel, Tab wanders into the page behind it, and
    the body never locks. Nothing throws and it looks completely fine.

    The gate is also unnecessary. This component is rendered only from a click,
    so `document` always exists by then — the panel is never part of the
    server-rendered tree (the provider holds `null` until somebody presses Sign
    in). The `typeof document` line below is a RENDER-TIME safety net, not a
    state gate: it cannot delay the first real render the way state does, so
    the ref is attached before the effect fires.

    `app/login/_components/sign-in-card-modal.tsx` is the shape that works and
    has always worked: no gate, `open: true`, ref attached on first commit.
  */
  // 🌗 Does the card's choice mean dark (no choice = follow the phone), and is the page itself not already dark? Read live (a flip while the card is open
  // follows). Client-only: the panel only ever mounts from a click, so there is no server render to disagree with.
  const phoneDark = useSyncExternalStore(subscribePhoneDark, phoneDarkNow, () => false);
  // The third pane brings its own dialog (SidePanel runs the same hook on its own container) — one trap, not two.
  useModalA11y({ open: !options.pane, onClose, containerRef: ref });

  /*
    WHERE OAUTH COMES BACK TO.
    OAuth genuinely leaves — it is Google's page, not ours — so `next` is the
    only thing that can bring somebody back to the shop they were reading. It
    carries the CURRENT url, query and all.
    (The password path never navigates at all; `next` is threaded so both
    halves of the card agree about where "here" is.)
  */
  const next = here;

  const handleSignedIn = useCallback(
    (landing: string | null) => {
      // Signed in: a push or a refresh follows — the panel drops its Back entry rather than step back over it.
      markLeaving();
      onClose();
      if (options.onSignedIn) {
        options.onSignedIn(landing);
      } else if (landing) {
        /*
          🏠 OWNER 22 NOV 2026 — "when i log in. don't start on discovery. start on their profile page". `landing` is
          set ONLY when this panel was opened from `/` (Discover): there is no half-written anything to keep, so the
          person goes to their profile page, Home (`landingForAccount`). Every other page only refreshes, below. The
          refresh still runs after the push — the same order as the front door's — so the page is read with the session.
        */
        router.push(landing);
      }
      /*
        🔑 REFRESH, NOT PUSH — this is the whole seam in one call.
        `router.refresh()` re-renders the server components with the new
        session while leaving every CLIENT component mounted. That is what
        keeps a half-written enquiry in its box. `router.push(here)` would look
        identical in the address bar and throw the typing away.
      */
      // one-render: keep (auth) — the session changed in this browser; the server components must be read with it.
      router.refresh();
    },
    [onClose, options, router],
  );

  if (typeof document === 'undefined') return null;

  const card = (
    <SignInCard
      next={next}
      signupHref={`/signup?next=${encodeURIComponent(next)}`}
      showOAuth={oauth.show}
      desktopOAuth={oauth.desktop}
      nativeOAuth={oauth.native}
      onNavigate={onClose}
      onSignedIn={handleSignedIn}
    />
  );

  // 🪟 THE THIRD PANE (owner 2026-11-06): the shipped SidePanel — wide on the right from 768px, the bottom sheet on a
  // phone. The card keeps its own styles: they are scoped under `.home-reskin-ov`, so the pane's body wears that
  // class with the overlay's backdrop, position and card chrome switched off.
  if (options.pane) {
    return (
      <SidePanel
        open
        onClose={onClose}
        title="Sign in to keep going"
        info="Pick up where you left off — what you typed stays."
        size="wide"
        phone="sheet"
      >
        <div className="home-reskin-ov sn-signin-simple" style={PANE_HOST} data-sign-in-pane="">
          <div className="hr-ov-card sn-signin-terra" style={PANE_CARD}>
            {card}
          </div>
        </div>
      </SidePanel>
    );
  }

  return createPortal(
    <div
      // 🌗 `sn-dark-scope` (owner 24 Nov 2026: the sign-in card follows the phone's dark setting, signed out too; "the
      // page behind a pop-up keeps its own appearance"). The class carries the app's own dark token set
      // (globals.css: `html.dark, .sn-dark-scope { … }`) onto THIS overlay only, so the card and the one scrim go dark
      // while the page behind stays as it is. Already dark (`html.dark`) → nothing to add.
      className={`home-reskin-ov sn-signin-here sn-signin-simple${phoneDark ? ' sn-dark-scope' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in"
      ref={ref}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }}>
        <button type="button" className="hr-ov-x" onClick={onClose} aria-label="Close">
          <X aria-hidden size={18} strokeWidth={1.8} />
        </button>
        {card}
      </div>
    </div>,
    document.body,
  );
}

const PHONE_DARK = '(prefers-color-scheme: dark)';
function subscribePhoneDark(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(PHONE_DARK);
  mq.addEventListener?.('change', onChange);
  return () => mq.removeEventListener?.('change', onChange);
}
/**
 * The card's own choice means dark — what this device chose, else Automatic (`signInCardChoice`, the rule the two
 * sign-in pages follow) — and the page has not painted dark itself (then `html.dark` already carries the card).
 */
function phoneDarkNow(): boolean {
  const prefersDark = typeof window.matchMedia === 'function' && window.matchMedia(PHONE_DARK).matches;
  return choiceIsDark(signInCardChoice(document.cookie), prefersDark) && !document.documentElement.classList.contains('dark');
}

/** `.home-reskin-ov` is a fixed full-screen backdrop; inside the pane it is only the scope its card's styles need. */
const PANE_HOST: CSSProperties = {
  position: 'static',
  inset: 'auto',
  zIndex: 'auto',
  display: 'block',
  padding: 0,
  overflow: 'visible',
  background: 'transparent',
  backdropFilter: 'none',
  WebkitBackdropFilter: 'none',
  animation: 'none',
};
/** The pane is the frame; the card inside it draws none of its own. */
const PANE_CARD: CSSProperties = {
  background: 'transparent',
  border: 0,
  boxShadow: 'none',
  padding: 0,
  margin: 0,
  maxWidth: 'none',
  animation: 'none',
};
