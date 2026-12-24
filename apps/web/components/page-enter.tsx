'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clearPush, notePageMounted, settleStreamedSwap, takeEntrance, type Entrance } from '@/lib/page-arrival';

/**
 * PageEnter — the ONE wrapper a shell's `template.tsx` puts around its page (App Router remounts a template on every
 * pathname change, so this mounts once per arriving page; search-param changes do not remount it).
 *
 * It decides the page's entrance ONCE, on its first render (`takeEntrance`, lib/page-arrival.ts), and writes it on
 * ITSELF as `data-enter`: `rise` (Enter), `push-fwd` / `push-back` (Push, motion standard § 5 #30) or `slide` (a tab's
 * View Transition is the entrance, so the wrapper plays none). Nothing on <html> re-times it afterwards — that is what
 * made the leaving page replay the entrance at the tap and the landed page fade in twice.
 *
 * Content that arrives AFTER the wrapper mounted — a `loading.tsx` skeleton giving way to the page, which streams in
 * as a direct child — fades in at Quick on Settle instead of popping (house F1: a skeleton "finishes Quick 200").
 * Opacity only, `backwards`: no held transform, so no `position: fixed` child is ever unpinned. Reduced motion: none.
 * ONLY for that (10 Dec 2026, `streamedSwap`): a swap while the page is still arriving rides the entrance, and a swap
 * from the page's own kept copy (`data-page-copy`) happens in place — each used to fade the page in again.
 *
 * Mounted INSIDE a page too, keyed by section, where a tab keeps the path: the account home's `HomeSegBody` (10 Dec 2026).
 *
 * Fill is `backwards`, never `both` (globals.css `.sn-page-enter`). 🔒 app/_components/nav/a-page-arrives-in-one-piece.test.ts
 */
export function PageEnter({ children, ...rest }: { children: ReactNode } & Record<`data-${string}`, string>) {
  const [entrance] = useState<Entrance>(takeEntrance);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    clearPush();
    // A tab that keeps the path (Home's `?seg=`) waits for this, not for a pathname (lib/page-arrival.ts § 2b).
    notePageMounted();
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new Set(Array.from(el.children));
    // One commit is one batch: what it took out decides how what it put in arrives (lib/page-arrival.ts § 3).
    const mo = new MutationObserver((records) => void settleStreamedSwap(el, records, seen));
    mo.observe(el, { childList: true });
    return () => mo.disconnect();
  }, []);
  return (
    <div ref={ref} className="sn-page-enter" data-enter={entrance} {...rest}>
      <Arriving>{children}</Arriving>
    </div>
  );
}

/**
 * ⚠ KEEP THIS STEP between the <div> and the page. The page is a late child on a first load; a late child DIRECTLY in an
 * element makes React begin that element again, by then holding its own first child, so it takes the child for itself:
 * error #418, and the whole screen is thrown away and drawn again (walk, 24 Dec 2026: 3 loads in 13 of a supplier
 * page). A component in between is what is begun again, and it holds nothing. A layout that draws a slot directly in an
 * element wraps it the same way (`app/vendor-dashboard/layout.tsx`).
 */
export function Arriving({ children }: { children: ReactNode }) {
  return children;
}
