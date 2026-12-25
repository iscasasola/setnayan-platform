'use client';

import { notePointerDown, notePress } from '@/lib/panel-place';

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
/* Every address opened by a press since this document loaded, not only the last: a panel that steps to another inside
   it (the Toolkit → a shelf) and comes back still has its tab under it, so ✕ steps back there instead of replacing the
   address and leaving a dead entry behind (owner 15 Dec 2026, the Shop's full-screen tiles). A load of the address on its
   own starts a new document, so the set is empty then. */
const openedHere = new Set<string>();

/** Whether this address was opened on top by a press here (so ✕ steps back), not loaded on its own (so ✕ replaces). */
export function panelOpenedHere(href: string): boolean {
  return openedHere.has(href);
}

/** A pop-up holds the page (`lib/overlay-lock.ts`): its scroll reads 0 and the lock already keeps the true place. */
const locked = () => document.documentElement.dataset.overlayLocked !== undefined;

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

/**
 * Starts listening; returns the stop. Not a hook: an area's doors load this module by `import()` once the page has
 * drawn (`event-panel-doors.tsx`), so it is never in the first load of the pages under them (the Maker's ceiling,
 * `scripts/check-maker-js-budget.mjs`, #8833).
 */
export function listenForPanelDoors(
  router: { push: (href: string, options: { scroll: boolean }) => void },
  toPanel: (url: URL) => string | null,
): () => void {
  let pending: { href: string; hash: string; claimed: boolean } | null = null;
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
    const mine = { href, hash: url.hash, claimed: false };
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
    openedHere.add(p.href);
    // ↕ Where the tab stood: at this press's pointer-down, before anything in the press could move it
    // (`lib/panel-place.ts`); the frame it opens takes it, whether or not the address is written yet.
    notePress(window.scrollY, performance.now(), locked());
    // The link's own `#part` goes along: the page inside opens on it ("150 gift credits" → Promote's Gifts). It is not
    // part of the panel's address (`panelOpenedHere` is asked without it).
    router.push(`${p.href}${p.hash}`, { scroll: false });
  };
  const down = () => notePointerDown(window.scrollY, performance.now(), locked());
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('click', capture, true);
  document.addEventListener('click', bubble);
  return () => {
    document.removeEventListener('pointerdown', down, true);
    document.removeEventListener('click', capture, true);
    document.removeEventListener('click', bubble);
  };
}
