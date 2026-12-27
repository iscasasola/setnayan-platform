'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 🔙 Mounted once in `Providers`: a Back while a save is out reads the page again (lib/back-during-a-save.ts).
 * The guard itself is fetched after the page has drawn (a dynamic import), so it adds nothing to any page's first-load
 * JavaScript (the Maker's budget, `check-maker-js-budget.mjs`). A save started in that first moment is not watched —
 * nothing can close a layer through Back before the page has drawn.
 */
export function BackDuringASave() {
  const router = useRouter();
  useEffect(() => {
    let off: (() => void) | null = null;
    let gone = false;
    void import('@/lib/back-during-a-save').then(({ watchBackDuringASave }) => {
      if (gone) return;
      off = watchBackDuringASave(window, () => {
        // one-render: keep (navigation) — a Back landed while a save was out and Next dropped that save's render; this reads the page once, after every save has answered.
        router.refresh();
      });
    }).catch(() => {
      // The file did not arrive (no signal): this page goes without the guard, as one that has just drawn does.
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [router]);
  return null;
}
