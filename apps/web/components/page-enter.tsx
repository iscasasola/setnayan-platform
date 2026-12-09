'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clearPush, fadeIn, takeEntrance, type Entrance } from '@/lib/page-arrival';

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
 *
 * Fill is `backwards`, never `both` (globals.css `.sn-page-enter`). 🔒 app/_components/nav/a-page-arrives-in-one-piece.test.ts
 */
export function PageEnter({ children, ...rest }: { children: ReactNode } & Record<`data-${string}`, string>) {
  const [entrance] = useState<Entrance>(takeEntrance);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    clearPush();
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new Set(Array.from(el.children));
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of Array.from(r.addedNodes)) {
          if (!(n instanceof HTMLElement) || seen.has(n)) continue;
          seen.add(n);
          fadeIn(n);
        }
      }
    });
    mo.observe(el, { childList: true });
    return () => mo.disconnect();
  }, []);
  return (
    <div ref={ref} className="sn-page-enter" data-enter={entrance} {...rest}>
      {children}
    </div>
  );
}
