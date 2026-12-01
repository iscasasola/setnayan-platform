/**
 * home-gear.ts — ⚙ MY HOME: THE ONE SETTINGS PLACE ON MY HOME (owner 2 Dec 2026, DECISION_LOG "MY HOME SIMPLER: YES
 * TO ALL 10" answer 6 and "MY HOME SIMPLER DRAWING APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 4).
 *
 * My Home's ⚙ opens ONE sheet: Profile · Public page · Shops · Your story (Untold · Told). The old ⚙ beside the name —
 * a near-copy of the account sheet — leaves; Billing, Appearance, Help, Show me around, Switch accounts and Sign out
 * stay behind the top-right photo (frame 5, unchanged), so nothing lives in two places (26 Oct ruling).
 *
 * This module is the sheet's ROW MODEL — plain data, no React — so the sheet draws exactly what it says and the guard
 * reads it without a browser. Each row names where it lands; a row whose read failed says so (`unread`), never an
 * empty list that reads as "you have none".
 *
 * Neutral module (no `'use client'`): the server-drawn `HomeProfile` and the client `HomeGearSheet` both read it.
 * 🔒 app/dashboard/(launcher)/_components/home-gear-sheet.test.ts
 */
import type { SwitcherData, SwitcherShop } from '@/app/_components/account-switcher/get-switcher-data';
import type { HomeSeg } from '@/lib/home-segments';
import { HOME_PATH } from '@/lib/home-segments';
import { personPath } from '@/lib/public-event-url';
import { routes } from '@/lib/routes';

/** The profile editor's own addresses (the two pens the tall head carried, and the @handle chooser). */
export const HOME_GEAR_PROFILE_HREF = `${routes.dashboard.profile.index()}?tab=profile`;
export const HOME_GEAR_HANDLE_HREF = `${routes.dashboard.profile.index()}#url-slug`;
/** Create your own shop — the photo sheet's own door (`data-sheet-place="open-shop"`), the same address. */
export const HOME_GEAR_OPEN_SHOP_HREF = '/open-shop';

/**
 * Untold · Told — the two shelves of the shipped full Events page (`?seg=events`, `#finished` and `#published`). The
 * caller may hand other doors (`HomeProfile storyDoors`) once the list that replaces that page carries them.
 */
export const HOME_STORY_DOORS = {
  untold: `${HOME_PATH}?seg=events#finished`,
  told: `${HOME_PATH}?seg=events#published`,
} as const;
export type HomeStoryDoors = { untold: string; told: string };

/** The name line's title, per section (frame 1: "Yours" — the one list). */
export const HOME_TITLE: Record<HomeSeg, string> = {
  events: 'Yours',
  people: 'People',
  shop: 'Shop',
  memories: 'Memories',
};

/** What the sheet's Shops section reads — the switcher's own read, handed down (never a second read). */
export type HomeGearShops = Pick<SwitcherData, 'context' | 'shopsMeasured' | 'isAnonymous'>;

export type HomeGearRow = {
  key: string;
  title: string;
  line: string;
  href: string;
  /** The row's right-hand sign: a pen (an editor), a chevron (a page), ↗ (a public page). */
  end: 'pen' | 'chevron' | 'external';
  /** The round mark at the left: the person's photo, a shop's logo, or an icon. */
  lead: { kind: 'me' } | { kind: 'shop'; logoUrl: string | null; name: string } | { kind: 'icon'; icon: 'link' | 'plus' | 'untold' | 'told' };
};
export type HomeGearSection = {
  key: 'profile' | 'shops' | 'story';
  title: string;
  rows: HomeGearRow[];
  /** The read behind this section failed: the sheet says so instead of drawing no rows. */
  unread?: string;
};

export function homeGearSections({
  handle,
  publicAddress,
  shops,
  storyDoors = HOME_STORY_DOORS,
}: {
  handle: { slug: string | null; publicOn: boolean | null };
  /** The host the app is served from (`setnayan.com`), as a person would type it. */
  publicAddress: string;
  /** Undefined = the caller did not hand the shops (the section is not drawn). */
  shops?: HomeGearShops | null;
  storyDoors?: HomeStoryDoors;
}): HomeGearSection[] {
  const profile: HomeGearSection = {
    key: 'profile',
    title: 'Profile',
    rows: [
      {
        key: 'me',
        title: '', // the person's name — the sheet fills it from `me`
        line: handle.slug ? `@${handle.slug} · photo, frame, name` : 'Photo, frame, name',
        href: HOME_GEAR_PROFILE_HREF,
        end: 'pen',
        lead: { kind: 'me' },
      },
      handle.slug
        ? {
            key: 'public-page',
            title: 'Public page',
            line: `${publicAddress}${personPath(handle.slug)}${handle.publicOn === false ? ' · off' : ''}`,
            href: personPath(handle.slug),
            end: 'chevron',
            lead: { kind: 'icon', icon: 'link' },
          }
        : {
            key: 'public-page',
            title: 'Public page',
            line: 'Choose your @handle',
            href: HOME_GEAR_HANDLE_HREF,
            end: 'chevron',
            lead: { kind: 'icon', icon: 'link' },
          },
    ],
  };

  const sections: HomeGearSection[] = [profile];

  if (shops !== undefined) {
    if (!shops || shops.shopsMeasured === false) {
      sections.push({ key: 'shops', title: 'Shops', rows: [], unread: 'Your shops couldn’t be read just now.' });
    } else {
      const rows: HomeGearRow[] = shops.context.shops
        .filter((s): s is SwitcherShop & { publicHref: string } => Boolean(s.publicHref))
        .map((s) => ({
          key: `shop:${s.id}`,
          title: 'View your shop page',
          line: s.name,
          href: s.publicHref,
          end: 'external' as const,
          lead: { kind: 'shop' as const, logoUrl: s.logoUrl, name: s.name },
        }));
      // The photo sheet's own gate, word for word: shops they OWN against the cap, never `!hasVendor`; never a draft.
      if (!shops.isAnonymous && shops.context.canOpenShop) {
        rows.push({
          key: 'open-shop',
          title: 'Create your own shop',
          line: 'Sell your services on Setnayan',
          href: HOME_GEAR_OPEN_SHOP_HREF,
          end: 'chevron',
          lead: { kind: 'icon', icon: 'plus' },
        });
      }
      if (rows.length > 0) sections.push({ key: 'shops', title: 'Shops', rows });
    }
  }

  sections.push({
    key: 'story',
    title: 'Your story',
    rows: [
      { key: 'untold', title: 'Untold', line: 'Celebrated events with no story yet', href: storyDoors.untold, end: 'chevron', lead: { kind: 'icon', icon: 'untold' } },
      { key: 'told', title: 'Told', line: 'Stories you published', href: storyDoors.told, end: 'chevron', lead: { kind: 'icon', icon: 'told' } },
    ],
  });
  return sections;
}

/**
 * The name line's counts — "3 planning · 1 invited" (frame 1). A number not handed is not drawn; a number that could
 * not be read says "couldn’t count", never 0.
 */
export function homeNameCounts({ planning, invited }: { planning?: number | null; invited?: number | null }): string[] {
  const out: string[] = [];
  if (planning !== undefined) out.push(planning === null ? 'planning couldn’t be counted' : `${planning} planning`);
  if (invited !== undefined) out.push(invited === null ? 'invited couldn’t be counted' : `${invited} invited`);
  return out;
}
