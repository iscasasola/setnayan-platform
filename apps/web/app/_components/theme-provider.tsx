'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_APPEARANCE,
  appearanceCookieAssignment,
  appearanceFromCookie,
  isAppearance,
  PANEL_OVER_ATTR,
  PANEL_OVER_EVENT,
  themeAddress,
  type Appearance,
} from '@/lib/appearance';

/**
 * Theme Provider — Appearance = Light · Dark · Automatic, the person's choice (dark mode PR 3, 2026-10-13;
 * Automatic added and made the default by the owner 2026-10-23 — it follows the phone, live).
 *
 * WHY THIS CHANGED. The app was LIGHT-LOCKED from 2026-06-04 (owner: "just always keep it light
 * theme"): `mode` was frozen at 'light', `setMode` did nothing and `.dark` was stripped on mount.
 * The owner lifted it — "dark mode should work" (2026-10-11) — and approved how it is turned on
 * (DECISION_LOG 2026-10-13, "approve all"): one setting, Light · Dark, no "follow the phone",
 * per person, the same everywhere; dark appears area by area through a READY-LIST of routes; the
 * couple's guest pages and signed-out visitors stay Light.
 *
 * WHAT IT HOLDS. `mode` = what the person chose (from the `sn-theme` cookie). `resolvedTheme` =
 * what THIS screen paints, which is `dark` only where `lib/appearance.ts` `darkApplies` says so —
 * a screen not on the ready-list (`DARK_READY`, grown area by area) is still light.
 *
 * ONE RULE, TWO TIMES. The inline <head> script (`theme-bootstrap-script.ts`) paints the class
 * before the first frame and leaves its rule on `window.__snTheme`. This provider asks that SAME
 * function again after a client navigation and after the person changes their choice, so the
 * route list is not shipped twice and the two cannot disagree.
 *
 * PRINT IS ALWAYS LIGHT (owner call 9): `.dark` comes off for `beforeprint` and goes back after.
 *
 * `useTheme()` keeps its shape (`mode`, `resolvedTheme`, `setMode`). `setMode` records the choice in
 * the cookie and repaints at once — no server round trip; the Appearance control saves the column
 * (`updateThemePreference`) as the cross-device record.
 */

export type ThemeMode = Appearance;

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'auto'];

export function isThemeMode(value: unknown): value is ThemeMode {
  return isAppearance(value);
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
}

type SnTheme = { decide: (pathname: string, cookie?: string) => boolean; paint: (dark: boolean) => void };

function snTheme(): SnTheme | null {
  if (typeof window === 'undefined') return null;
  const t = (window as unknown as { __snTheme?: SnTheme }).__snTheme;
  return t && typeof t.decide === 'function' && typeof t.paint === 'function' ? t : null;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
  /** Retained for call-site compatibility. The choice is read from the cookie the <head> script reads. */
  initialMode?: ThemeMode;
}) {
  const pathname = usePathname() ?? '/';
  // Light on the server and on the first client render (the markup never depends on the choice);
  // the cookie is read after mount.
  const [mode, setModeState] = useState<ThemeMode>(DEFAULT_APPEARANCE);
  const [resolvedTheme, setResolved] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    setModeState(appearanceFromCookie(document.cookie));
  }, []);

  // Re-apply the head script's rule whenever the screen or the choice changes. 🗂 While a page is open ON TOP of a
  // tab (`PANEL_OVER_ATTR`), the tab's address decides — the screen keeps the tab's look (`themeAddress`).
  const before = useRef<string | null>(null);
  const now = useRef<string | null>(null);
  const held = useRef<string | null>(null);
  const apply = useCallback(() => {
    const panelOver = document.documentElement.hasAttribute(PANEL_OVER_ATTR);
    // 🩹 A panel that lands in the same commit as its address tells us before the screen-change effect below has moved
    // `now` to `before` (its layout effect runs first): the screen being left is then still `now` (measured on the
    // supplier console's Shop panels, 6 Dec 2026 — the panel's own light address was held instead of the dark tab).
    const here = window.location.pathname;
    const left = now.current !== null && now.current !== here ? now.current : before.current;
    const overAt = document.documentElement.getAttribute(PANEL_OVER_ATTR) || null;
    const next = themeAddress(here, left, held.current, panelOver, overAt);
    held.current = next.held;
    const t = snTheme();
    const dark = t ? t.decide(next.at) : false;
    if (t) t.paint(dark);
    else document.documentElement.classList.remove('dark');
    setResolved(dark ? 'dark' : 'light');
  }, []);
  useEffect(() => {
    if (now.current !== pathname) {
      before.current = now.current;
      now.current = pathname;
    }
    apply();
  }, [pathname, mode, apply]);
  // A panel that lands after its address (it streams in) re-asks once it is up, and once it is gone.
  useEffect(() => {
    window.addEventListener(PANEL_OVER_EVENT, apply);
    return () => window.removeEventListener(PANEL_OVER_EVENT, apply);
  }, [apply]);

  // 🌗 Automatic follows the phone LIVE (owner 2026-10-23): when the OS flips light ↔ dark while the app is
  // open, the head script's same rule is asked again. Its `decide` reads the media query itself, so a person
  // on Light or Dark is untouched by a flip; only Automatic moves. The native clock follows `html.dark`
  // (native-bridge.tsx `clockFollowsTheme`), so it moves with it.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onFlip = () => {
      const t = snTheme();
      if (!t) return;
      const dark = t.decide(held.current ?? window.location.pathname);
      t.paint(dark);
      setResolved(dark ? 'dark' : 'light');
    };
    mq.addEventListener?.('change', onFlip);
    return () => mq.removeEventListener?.('change', onFlip);
  }, []);

  // Paper is always light.
  useEffect(() => {
    const before = () => document.documentElement.classList.remove('dark');
    const after = () => {
      const t = snTheme();
      if (t) t.paint(t.decide(window.location.pathname));
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    if (!isThemeMode(next)) return;
    document.cookie = appearanceCookieAssignment(next, window.location.protocol === 'https:');
    setModeState(next);
  }, []);

  const value = useMemo(() => ({ mode, resolvedTheme, setMode }), [mode, resolvedTheme, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside <ThemeProvider />');
  }
  return ctx;
}
