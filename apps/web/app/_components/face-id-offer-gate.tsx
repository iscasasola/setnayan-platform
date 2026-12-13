'use client';

/**
 * 🫆 The gate for "Sign in faster next time with Face ID?" (lib/auth/face-id-offer.ts). Mounted once in the root
 * layout, so it is TINY: it reads one cookie and, only when a sign-in just happened and the cheap checks pass, fetches
 * the sheet (`face-id-offer-sheet.tsx`, its own chunk). Everyone else pays nothing.
 *
 * Once per sign-in: the marker is deleted the moment it is read here, whatever happens next. Never blocks anything:
 * the page has already rendered; the sheet rises over it.
 */
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { passkeysOn } from '@/lib/auth/passkey-flag';
import {
  FACE_ID_OFFER_SNOOZE_KEY,
  hasJustSignedIn,
  inEmbeddedWebView,
  isSignInPath,
  JUST_SIGNED_IN_COOKIE,
  mayOffer,
} from '@/lib/auth/face-id-offer';

const FaceIdOfferSheet = dynamic(() => import('./face-id-offer-sheet').then((m) => m.FaceIdOfferSheet), { ssr: false });

function readSnooze(): number | null {
  try {
    const v = Number(window.localStorage.getItem(FACE_ID_OFFER_SNOOZE_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function FaceIdOfferGate() {
  const pathname = usePathname() ?? '/';
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show || !passkeysOn()) return;
    if (!hasJustSignedIn(document.cookie)) return;
    // The code step and the sign-in pages leave the marker for the page after them.
    if (isSignInPath(pathname)) return;
    // Read once: delete it now, so this sign-in asks at most once.
    document.cookie = `${JUST_SIGNED_IN_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
    const ok = mayOffer({
      switchOn: true,
      justSignedIn: true,
      pathname,
      // The desktop app (Tauri) is checked in the sheet's own chunk, to keep this gate off the shared bundle's budget.
      embedded: inEmbeddedWebView(navigator.userAgent),
      snoozedUntilMs: readSnooze(),
      nowMs: Date.now(),
    });
    if (ok) setShow(true);
  }, [pathname, show]);

  return show ? <FaceIdOfferSheet onDone={() => setShow(false)} /> : null;
}
