'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterPageArrives, fadeIn } from '@/lib/page-arrival';

/**
 * PageLayer — a layer the PAGE draws into <body> (a floating row, a pinned bar) that has no entrance of its own.
 *
 * It is drawn once the page has arrived (lib/page-arrival.ts — never on the first frame, while the page it belongs to
 * is still at opacity 0 and moving), then fades in at Quick on Settle: a pop, the house speed for a small arrival.
 * The wrapper is a plain block; the layer inside keeps its own `position: fixed`. Opacity only, `backwards`, so
 * nothing is held afterwards. Reduced motion: drawn at once, no fade (no entrance runs, so the wait is nil).
 * 🔒 app/_components/nav/a-page-arrives-in-one-piece.test.ts
 */
export function PageLayer({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => afterPageArrives(() => setHost(document.body)), []);
  useEffect(() => {
    if (host && ref.current) fadeIn(ref.current);
  }, [host]);
  return host
    ? createPortal(
        <div ref={ref} data-page-layer="">
          {children}
        </div>,
        host,
      )
    : null;
}
