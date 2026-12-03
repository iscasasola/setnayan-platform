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
      if (!gone) off = watchBackDuringASave(window, () => router.refresh());
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [router]);
  return null;
}
