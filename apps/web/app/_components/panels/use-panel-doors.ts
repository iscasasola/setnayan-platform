'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 🚪 A PRESSED LINK TO A PAGE THAT OPENS ON TOP OPENS IT ON TOP (no route of its own — Vercel caps a deployment at 2048
 * routes, and an intercept folder costs one; owner preview of a5fc2806b, 6 Dec). Every existing door stays as it is: a
 * `<Link>` or `<a>` to the page's address. `toPanel` says, for a pressed address, where the panel opens (the tab's
 * address with its `?panel=`), or null to let the press go as it always did.
 *
 *   · CAPTURE (before any handler): a plain press on such a link has its default stopped, so Next's `<Link>` stands
 *     down (it skips a prevented click) and a bare `<a>` does not load the page. Any OTHER handler that also stops it is
 *     noted — that door has a step of its own first (the Prints row's note).
 *   · BUBBLE (after every handler): only if nothing else claimed the press, the panel opens.
 * A modified press (new tab, download, another window) is never touched. 🔒 lib/a-pressed-door-opens-on-top.test.ts
 */
let lastOpened: string | null = null;
/** Where the screen under the panel stood at the press that opened it (see `scrollAtPress`). */
let pressedScroll: { href: string; y: number } | null = null;

/** Whether this address was opened on top by a press here (so ✕ steps back), not loaded on its own (so ✕ replaces). */
export function panelOpenedHere(href: string): boolean {
  return lastOpened === href;
}

/**
 * ↕ THE SCREEN UNDER A PANEL KEEPS ITS PLACE. The scroll the tab stood at when this address was opened by a press, or
 * null. Next 15.5's server patch after the push re-arms the layout router's scroll-into-view in the commit that mounts
 * the panel, which moves the tab (Today 273 → 195, measured; builder D saw Shop 300 → 0) before the modal lock saves
 * where it stood — so ✕ lands it in the wrong place. The frame puts it back first (`panel-frame.tsx`).
 */
export function scrollAtPress(href: string): number | null {
  return pressedScroll && pressedScroll.href === href ? pressedScroll.y : null;
}

/** The link a plain press lands on, or null (pure — the test). */
export function pressedDoor(
  target: { closest: (sel: string) => { getAttribute: (n: string) => string | null; hasAttribute: (n: string) => boolean; href?: string } | null } | null,
  press: { button: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean },
): string | null {
  if (!target || press.button !== 0 || press.metaKey || press.ctrlKey || press.shiftKey || press.altKey) return null;
  const a = target.closest('a[href]');
  if (!a || a.hasAttribute('download')) return null;
  const t = a.getAttribute('target');
  if (t && t !== '_self') return null;
  return a.href ?? a.getAttribute('href');
}

export function usePanelDoors(toPanel: (url: URL) => string | null) {
  const router = useRouter();
  useEffect(() => {
    let pending: { href: string; claimed: boolean } | null = null;
    const capture = (e: MouseEvent) => {
      pending = null;
      const raw = pressedDoor(e.target as Element | null, e);
      if (!raw || e.defaultPrevented) return;
      let url: URL;
      try {
        url = new URL(raw, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const href = toPanel(url);
      if (!href) return;
      const mine = { href, claimed: false };
      pending = mine;
      e.preventDefault();
      // A handler after this one that stops the press too has a step of its own: note it, let it run.
      e.preventDefault = () => {
        mine.claimed = true;
      };
    };
    const bubble = () => {
      const p = pending;
      pending = null;
      if (!p || p.claimed) return;
      lastOpened = p.href;
      pressedScroll = { href: p.href, y: window.scrollY };
      router.push(p.href, { scroll: false });
    };
    document.addEventListener('click', capture, true);
    document.addEventListener('click', bubble);
    return () => {
      document.removeEventListener('click', capture, true);
      document.removeEventListener('click', bubble);
    };
  }, [router, toPanel]);
}
