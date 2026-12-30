/**
 * tab-memory.ts — 🔁 EVERY BOTTOM-BAR TAB KEEPS ITS LAST VIEW, AND A RE-TAP GOES TO ITS TOP (owner 9 Nov 2026,
 * DECISION_LOG row 44a4c660, confirmed 13 Nov: *"when you are not on that home menu, tapping home returns you to your
 * last view on home"* — widened the same day: *"this should apply to any menu"*).
 *
 *   1 · Tapping ANOTHER tab opens that tab's LAST VIEW: the last address you were on inside it AND the scroll there.
 *   2 · Tapping the tab you are ON goes to its top in ONE tap: the page may answer first (`sn:tab-reselect`, e.g. Home
 *       keeps its section, Clients drops the picked client); unanswered, the bar scrolls to the top when you are on the
 *       tab's first screen, else opens the first screen (a fresh page, at the top). Either way the tab's kept view is
 *       forgotten, so the next return starts from its top too.
 *   3 · 👆👆 THE ONE DOUBLE TAP (owner 13 Nov 2026, amending rule 2): on a tab that carries a `twin` (Home on the account
 *       bar ⇄ Today on the supplier bar) and that you are ALREADY on, the first tap is still the top at once; a second
 *       tap within `TWIN_TAP_MS` opens the twin tab's last view (Home → your shop — the last-used one, which the
 *       supplier pages already open by the `sn_shop` cookie the account switcher writes; Today → your Home). No shop =
 *       no twin = just the top. A double tap on a tab you are NOT on is two ordinary taps. No other double taps. It is a
 *       shortcut only: the single tap is the accessible behaviour, and the switch stays reachable in the account sheet.
 *
 * ONE mechanism for every bar — the account bar, the event bar, the supplier bar, the admin bar — because every one of
 * them draws the shared `BottomNav` (flat path). A tab's memory is keyed by the tab's OWN address (its root href), so a
 * twin on another bar can be found, and Home's section memory rides it: the Home tab's last address is `/dashboard?seg=…`.
 *
 * Pure over a `Storage`-shaped store (sessionStorage in the bar, a plain map in the guard). Every caller wraps it in
 * try/catch — a private window that refuses storage gets the plain tab, a correct answer.
 * 🔒 app/_components/nav/every-tab-keeps-its-last-view.test.ts
 */

import { bottomNavItemMatches } from './match-path';
import type { BottomNavItem } from './types';

export type TabStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type TabView = { href: string; y: number };

const viewKey = (tab: string) => `sn-tab-view:${tab}`;
/** Set by a tap that opens a kept view; consumed by the bar once that tab's page is drawn. */
export const TAB_RESTORE_KEY = 'sn-tab-restore';
/** The double tap's window — a second tap on the tab you are on within this many ms opens its twin. */
export const TWIN_TAP_MS = 300;

/** Only this app's own paths are ever followed — never `//host` or a full URL. */
const ownPath = (href: unknown): href is string => typeof href === 'string' && href.startsWith('/') && !href.startsWith('//');

/**
 * 🧭 A tab keeps and opens ONLY its own pages (2 Dec 2026, live fault: inside an event, Suppliers opened the supplier
 * dashboard). The kept view is written from `window.location`, which can already hold the NEXT page while the old bar
 * is still mounted (a scroll fired mid-navigation), so a tab could keep another area's address and reopen it on the
 * next tap. A view the tab does not light by the bar's own rule (`bottomNavItemMatches`) is never kept or followed.
 * 🔒 app/_components/nav/a-tab-keeps-only-its-own-pages.test.ts
 */
export function tabOwnsView(
  href: string,
  item: Pick<BottomNavItem, 'href' | 'activeMatch' | 'activeMatchExact' | 'activeMatchAlsoExact'> | null | undefined,
): boolean {
  if (!item || !ownPath(href)) return false;
  const path = href.split(/[?#]/)[0]!;
  // The tab's own address and what sits under it are its own too — My Home's tabs share `/dashboard` and light by
  // `?seg=`, which the path rule alone cannot see from another tab.
  const door = item.href.split(/[?#]/)[0]!;
  return bottomNavItemMatches(path, item) || path === door || path.startsWith(`${door}/`);
}

/** A mark that opens something ONCE, on arrival (`?addpay=1`: back from the code, the form is open). Never a tab's last view. */
const ONCE_PARAMS = ['addpay'];

/** `href` without its once-only marks (pure). */
export function withoutOnce(href: string): string {
  const [path = '', query] = href.split('?');
  if (!query) return href;
  const kept = query.split('&').filter((p) => !ONCE_PARAMS.includes(p.split('=')[0]!));
  return kept.length > 0 ? `${path}?${kept.join('&')}` : path;
}

/** Whether `href` sits under one of a tab's `forgets` prefixes (pure; a prefix matches itself or `prefix/…`). */
export function tabForgets(href: string, forgets: readonly string[] | undefined): boolean {
  if (!forgets || forgets.length === 0) return false;
  const path = href.split(/[?#]/)[0]!;
  const query = href.split('#')[0]!.split('?')[1] ?? '';
  return forgets.some((p) =>
    // 🔁 An entry ending in `?` forgets that ONE page only while it carries a query — the Hub keeps `/launch` (and
    // its scroll) but never a Maker tool address like `/launch?tool=details&item=background` (F2, 1 Dec 2026).
    p.endsWith('?') ? path === p.slice(0, -1) && query !== '' : path === p || path.startsWith(`${p}/`),
  );
}

/**
 * Keep where you are in the tab you are on (`tab` = the tab's own address). A page the tab `forgets` (Walkthrough 5 C2:
 * the event Today's service pages) is never kept — and drops what was kept, so the tab opens its own first screen.
 */
export function saveTabView(store: TabStore, tab: string, view: TabView, forgets?: readonly string[]): void {
  if (!ownPath(view.href)) return;
  if (tabForgets(view.href, forgets)) {
    store.removeItem(viewKey(tab));
    return;
  }
  store.setItem(viewKey(tab), JSON.stringify({ href: withoutOnce(view.href), y: Math.max(0, Math.round(view.y)) }));
}

export function readTabView(store: TabStore, tab: string): TabView | null {
  try {
    const v = JSON.parse(store.getItem(viewKey(tab)) ?? 'null') as Partial<TabView> | null;
    if (!v || !ownPath(v.href)) return null;
    const y = Number(v.y);
    return { href: v.href, y: Number.isFinite(y) && y > 0 ? Math.round(y) : 0 };
  } catch {
    return null;
  }
}

/** Re-tap on the tab you are on: its kept view is forgotten. */
export function forgetTabView(store: TabStore, tab: string): void {
  store.removeItem(viewKey(tab));
}

/** Where a tap on a tab goes: its kept address, else the tab's own. */
export function tabDoor(store: TabStore, tab: string): string {
  return readTabView(store, tab)?.href ?? tab;
}

/** About to open `tab`'s kept view: remember to put its scroll back once its page is drawn. */
export function markTabRestore(store: TabStore, tab: string): void {
  const v = readTabView(store, tab);
  if (v && v.y > 0) store.setItem(TAB_RESTORE_KEY, JSON.stringify({ tab, href: v.href, y: v.y }));
  else store.removeItem(TAB_RESTORE_KEY);
}

/**
 * On a drawn page: the scroll to put back, or null. Only for the tab the tap was for (`activeTab`, its own address), on
 * the address it opened — a redirect elsewhere is not "your last view". The mark is consumed either way.
 */
export function takeTabRestore(store: TabStore, activeTab: string | null, here: string): number | null {
  const raw = store.getItem(TAB_RESTORE_KEY);
  if (!raw) return null;
  store.removeItem(TAB_RESTORE_KEY);
  try {
    const m = JSON.parse(raw) as { tab?: string; href?: string; y?: number };
    if (m.tab !== activeTab || m.href !== here) return null;
    const y = Number(m.y);
    return Number.isFinite(y) && y > 0 ? y : null;
  } catch {
    return null;
  }
}

/**
 * A re-tap nobody answered: scroll in place when already on the tab's first screen, else open that first screen.
 * `anyQuery` (`BottomNavItem.firstScreenAnyQuery`, Home only): the first screen is the tab's PATH, so `/dashboard` and
 * `/dashboard?show=…` are Home's `/dashboard?hub=1` (5 Dec 2026 — the exact match reloaded Home on Home).
 * 🔒 app/_components/nav/a-tap-on-where-you-are-stays.test.ts
 */
export function reselectInPlace(here: string, tabHref: string, anyQuery = false): boolean {
  if (here === tabHref) return true;
  if (!anyQuery) return false;
  return here.split(/[?#]/)[0] === tabHref.split(/[?#]/)[0];
}

/**
 * The in-place answer to a re-tap: close an open sheet (the topmost modal peels on Escape, `use-modal-a11y.ts`), then
 * the top of the page in one move (instant under reduced motion). At the top already, nothing moves: you are here.
 */
export function retapToTop(): void {
  if (typeof document === 'undefined') return;
  for (let i = 0; i < 4 && document.querySelector('[aria-modal="true"]'); i++) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  }
  if (window.scrollY <= 0) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}

/**
 * 👆👆 A re-tap on the tab you are ON, at `now`: is it the second tap of a double tap that opens the twin? `last` is the
 * previous re-tap on the same tab (or null). Only a tab with a twin, only within `TWIN_TAP_MS`. The caller only asks on
 * a re-tap — a tap on a tab you are not on never reaches here, so it can never be half of a double tap.
 */
export function isTwinTap(last: { tab: string; at: number } | null, tab: string, twin: string | undefined, now: number): boolean {
  return !!twin && !!last && last.tab === tab && now - last.at >= 0 && now - last.at <= TWIN_TAP_MS;
}
