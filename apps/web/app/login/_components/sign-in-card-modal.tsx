'use client';

/**
 * SignInCardModal — the greige sign-in card as a full-route surface: the dimmed
 * `.home-reskin-ov` backdrop + `.hr-ov-card` shell around <SignInCard>. Renders
 * the /login route (app/login/page.tsx) so a redirect / refresh / deep-link
 * shows the exact same popup the marketing nav does — one login everywhere
 * (owner 2026-07-18 "1 login … dimming the background anywhere").
 *
 * Rendered INLINE (not portaled) and without a mount gate so the form is
 * server-rendered and works even before/without JS (the server action posts via
 * progressive enhancement). `.home-reskin-ov` is position:fixed, so it overlays
 * the viewport from the page root regardless. The greige tokens + fonts are
 * re-declared on `.home-reskin-ov` itself (see home-reskin.css), so the card
 * styles correctly outside the marketing `.home-reskin` tree.
 *
 * DISMISS (close button · backdrop click · Escape via useModalA11y):
 *   • dismissHref set — the /login page passes "/" → router.push("/"). It must
 *     NOT be router.back(), which would return to the protected page that
 *     redirected here and bounce straight back to /login — a close loop.
 *   • dismissHref omitted → router.back() (kept as the generic default for any
 *     future overlay-over-a-page caller; the /login route never relies on it).
 *   • dismissHref null → there is NOWHERE to dismiss to: no ✕ is drawn, and
 *     Escape and the backdrop do nothing. The /login page passes it inside the
 *     phone and desktop apps, which open ON /login and whose middleware sends
 *     "/" straight back here — so a ✕ there was a dead button on the first
 *     screen App Review sees (Apple check 2026-10-19, row #3 — guideline 2.1).
 *     /signup already draws no ✕ for the same reason.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { SignInCard, type SignInCardProps } from './sign-in-card';
import { OtherAccountRow, type OtherAccount } from '@/app/_components/account-switcher/other-account-row';
import { landedPart, nextWithPart } from '@/lib/next-with-part';
import '@/app/_components/home/home-reskin.css';

export function SignInCardModal({
  dismissHref,
  parked = [],
  ...card
}: SignInCardProps & { dismissHref?: string | null; parked?: readonly OtherAccount[] }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const dismissible = dismissHref !== null;
  // A link to a PART of a page ("your papers", `/vendor-dashboard/profile#docs`) opened signed out: the part never
  // reaches the server, so `next` arrives without it. It is still in this page's own address; hand it on.
  const [next, setNext] = useState(card.next);
  useEffect(() => setNext(nextWithPart(card.next, window.location.hash)), [card.next]);
  // …and when the sign-in lands there, this page closes: write the part back and say so, as a press on the link would.
  useEffect(
    () => () => {
      const to = landedPart(next, window.location);
      if (!to) return;
      window.history.replaceState(null, '', to);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    },
    [next],
  );
  /*
    🚪 A DISMISS WITH SOMEWHERE TO GO IS A REAL NAVIGATION (final check A1-172). On a /login opened directly the ✕ ran a
    client `router.push`, and the card stayed — same address, same card. Escape and the backdrop now load the page
    outright, and the ✕ is a real link, so it lands even before (or without) the page's script.
  */
  const dismiss = () => {
    if (dismissHref === null) return;
    if (dismissHref) window.location.assign(dismissHref);
    else router.back();
  };
  // open is constant true — the modal IS the route. onClose dismisses per above.
  useModalA11y({ open: true, onClose: dismiss, containerRef: ref, back: false });

  return (
    <div
      // `sn-signin-simple` — the 24 Nov 2026 card (concentric corners, 48 px doors, the rise); `sn-signin-scene` — the
      // celebration photo behind it, on the two sign-in PAGES only (the pop-up keeps the page behind it).
      className="home-reskin-ov sn-signin-simple sn-signin-scene"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in"
      ref={ref}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      {/*
        `sn-signin-terra` — SWITCHED ON HERE 2026-08-21 (owner: "switch it on").
        The seam panel (`sign-in-here-panel.tsx`) has worn this since 2026-08-13,
        so signing in from anywhere on the public site showed the terracotta
        card while /login — where you land from a redirect, a refresh, a
        bookmark or a deep link — showed the plain greige one. Same <SignInCard>
        inside, two different doors. "One login everywhere" is owner-locked
        (2026-07-18) and this is the half of it that had not been done.

        What it was wearing instead: `--hr-pop1` #9a7bc9, described in this
        file's own token block as "a la ELN's purple" — the accent of the
        cinematic homepage the owner RETIRED COMPLETELY on 2026-08-13. The last
        two links on the sign-in page were the last thing still painted in it.
      */}
      <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }}>
        {dismissible && dismissHref ? (
          <a href={dismissHref} className="hr-ov-x" aria-label="Close">
            <X aria-hidden size={18} strokeWidth={1.8} />
          </a>
        ) : dismissible ? (
          <button type="button" className="hr-ov-x" onClick={dismiss} aria-label="Close">
            <X aria-hidden size={18} strokeWidth={1.8} />
          </button>
        ) : null}
        <SignInCard {...card} next={next} />
        {/* 🔁 THE ACCOUNTS PARKED ON THIS PHONE (Batch 0 · L5, walk 27 Nov 12a). "Add another account" parks the
            session and opens this page; without these rows the parked account was unreachable until someone signed
            in. One tap switches back, no password: the avatar sheet's own row (`OtherAccountRow`), same switch route. */}
        {parked.length > 0 ? (
          <section aria-label="Switch to" data-login-parked="" className="mt-6">
            <span className="sn-sheet-k pb-1.5">Switch to</span>
            <div className="divide-y divide-[var(--m-line)] overflow-hidden rounded-lg bg-[var(--m-paper)]">
              {parked.map((acct) => (
                <OtherAccountRow
                  key={acct.uid}
                  acct={acct}
                  next={card.next}
                  className="flex min-h-[62px] w-full items-center gap-3 py-2 pl-3 pr-3.5 text-left transition-colors hover:bg-[var(--m-paper-2)]"
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
