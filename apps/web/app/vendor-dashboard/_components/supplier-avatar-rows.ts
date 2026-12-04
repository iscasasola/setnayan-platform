import type { ShopRow } from '@/app/_components/account-switcher/account-switcher';

/**
 * THE SUPPLIER'S ROWS IN THE ACCOUNT PANEL.
 *
 * ── FIVE TABS, 1 Dec 2026 (owner, on the five-tab drawing: *"yes to all"*; corpus
 * `prototypes/supplier_five_tabs_2026-12-01` frame `avatar` — "Settings · My Home · Sign out") ───────────────────────
 * Every job has ONE home (brief § 11.1), so the avatar holds **Settings alone**. The rooms it used to open each have
 * their home on a tab now: Your details and Your page → the Shop face (edited in place) and Shop › Settings › Your page;
 * Helpers → Settings › Team; Plan → the Shop's Plan tile. My Home and Sign out are the panel's own rows, which every
 * surface already carries. No page was deleted — each route still lands.
 *
 * Settings stays — the ONLY door to More tools (A1 §7 R4). Help is the sheet's Help tile (→ /vendor-dashboard/help).
 * A scoped team member sees the same one row. No counts: the panel renders on every supplier page.
 *
 * SUPERSEDES the 2026-10-14 sheet (Your details · Your page · Helpers · Plan · Settings) and THE ONE BUILD's trim.
 */

/**
 * The words each supplier room is headed by when it RISES over the page (`@rise/(.)<page>`,
 * build-sessions/RISE-AUDIT-2026-11-13.md § H). They were the avatar rows' words; the rows left (five tabs, 1 Dec) but
 * the rooms still rise from their new doors, headed by the same name and line — one copy of each, here.
 */
const SUPPLIER_ROOM_WORDS: Readonly<Record<string, { label: string; sub: string }>> = {
  details: { label: 'Your details', sub: 'Name · documents · how clients pay you' },
  page: { label: 'Your page', sub: 'See it as couples do · edit · share' },
  helpers: { label: 'Helpers', sub: 'Who can see your schedule' },
  plan: { label: 'Plan', sub: 'What you pay · what it gives you' },
  settings: { label: 'Settings', sub: 'Notifications · getting paid · help' },
};

/** The avatar's one supplier row: Settings. (`storeShell` is kept for the callers; Plan is no longer a row anywhere.) */
export function supplierAvatarRows(_opts: { storeShell?: boolean } = {}): ShopRow[] {
  return [{ key: 'settings', href: '/vendor-dashboard/settings', ...SUPPLIER_ROOM_WORDS.settings! }];
}

/** A scoped team member's sheet: Settings alone — the owner rooms are not theirs. */
export function scopedMemberAvatarRows(): ShopRow[] {
  return [{ key: 'settings', href: '/vendor-dashboard/settings', label: 'Settings', sub: 'Notifications · help' }];
}

/** ⤴ A room's own words, for the page it RISES into — never a second copy of either. */
export function avatarRowWords(key: string): { label: string; sub: string } {
  const words = SUPPLIER_ROOM_WORDS[key];
  if (!words) throw new Error(`avatarRowWords: no supplier room "${key}"`);
  return words;
}
