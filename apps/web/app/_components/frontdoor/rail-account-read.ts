import type { User } from '@supabase/supabase-js';
import type { FrontDoorAccount } from './front-door-shell';

/**
 * rail-account-read.ts — what the rail's account slot holds when its read did not finish, kept apart from the reads
 * (`rail-data.ts`, server-only) so it is one pure answer the rail and its guard can both ask.
 *
 * ── The defect (walk 8 Dec 2026, F7) ─────────────────────────────────────────────────────────────────────────────────
 * The hub layout draws the app chrome when `hubDrawsTheShell()` finds the verified user; `FrontDoor` drew its CONTENT
 * from `resolveRailAccount().signedIn`, whose catch answered "signed out". When that read threw for a verified person,
 * they got the marketing landing inside the app chrome, and `?q=` sent them to sign in — the split `lib/hub-shell.ts`
 * exists to prevent.
 *
 * ── The rule ─────────────────────────────────────────────────────────────────────────────────────────────────────────
 * Signed in = the VERIFIED user, the same cache()d `getCurrentUser` the shell asks (`hubDrawsTheShell`). A rail read
 * that failed for a verified person is a signed-in slot whose counts were not read (`null` = "couldn't load", never
 * 0) — never the signed-out slot. So `resolveRailAccount().signedIn` and `hubDrawsTheShell()` cannot disagree.
 *
 * 🔒 app/dashboard/(account)/my-home-reads-are-honest.test.ts (F7)
 */

/** The stranger's slot. Only for somebody nobody verified. */
export const RAIL_SIGNED_OUT: FrontDoorAccount = {
  signedIn: false,
  initials: '··',
  shopName: null,
  isAdmin: false,
};

export function initialsFrom(email: string | null, name: string | null): string {
  const src = (name ?? '').trim() || (email ?? '').trim();
  if (!src) return '··';
  const parts = src.replace(/@.*$/, '').split(/[\s._-]+/).filter(Boolean);
  return (
    parts
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '··'
  );
}

/**
 * A verified person whose rail read failed: signed in, their initials from the session, every count unread (`null`),
 * and no door the read would have had to grant (shop, HQ, open a shop) — a failed read never grants a row.
 */
export function railAccountUnread(user: Pick<User, 'email' | 'user_metadata'>): FrontDoorAccount {
  return {
    signedIn: true,
    initials: initialsFrom(user.email ?? null, (user.user_metadata?.full_name as string | undefined) ?? null),
    eventCount: null,
    storyChapterCount: null,
    shopName: null,
    canOpenShop: false,
    isAdmin: false,
  };
}
