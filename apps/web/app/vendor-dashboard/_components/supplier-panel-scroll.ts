'use client';

import { useLayoutEffect } from 'react';

/**
 * 🩹 THE TAB KEEPS ITS SCROLL UNDER A PANEL OPENED BY QUERY (measured 6 Dec 2026, Shop at 375 px: 300 → 0).
 *
 * Opening a panel by `?panel=` is a navigation to the tab's own path with a new search. Next 15.5 follows it with a
 * server patch whose scroll is not the push's `scroll: false`, so the layout router puts the page back at its top in
 * the same commit that mounts the panel, before the Sheet's lock (a passive effect, `use-modal-a11y.ts`) saves where
 * the page stood. The lock then saves 0 and closing lands at the top. The press notes where the tab stood; the panel,
 * once mounted, puts it back after the commit's layout phase and before the lock reads it.
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
let pressed: { href: string; y: number; at: number } | null = null;

/** Called by the doors at the press, with the panel address it opens. */
export function notePanelPress(href: string): void {
  pressed = { href, y: window.scrollY, at: Date.now() };
}

/** In a panel opened by query: put the tab back where it stood when the door was pressed. */
export function useKeepsTheTabsScroll(byQuery: boolean): void {
  useLayoutEffect(() => {
    if (!byQuery) return;
    const p = pressed;
    pressed = null;
    if (!p || Date.now() - p.at > 10_000) return;
    const here = window.location.pathname + window.location.search;
    if (new URL(p.href, window.location.href).search !== new URL(here, window.location.href).search) return;
    queueMicrotask(() => {
      if (window.scrollY !== p.y) window.scrollTo({ top: p.y, behavior: 'instant' as ScrollBehavior });
    });
  }, [byQuery]);
}
