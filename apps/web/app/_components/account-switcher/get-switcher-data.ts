import { getUserRow } from '@/lib/user-row';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { switcherReadFailed } from './switcher-read-failed';
import { shopPath } from '@/lib/shop-address';
import 'server-only';

import { realNameOrNull } from '@/lib/no-name';
import { cache } from 'react';
import { chromeSnapshot } from '@/lib/chrome-snapshot';
import { createClient } from '@/lib/supabase/server';
import { fetchUserRoleSummary } from '@/lib/roles';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { readProfilePhotoFrame, type PictureFrame } from '@/lib/picture-frame';
import { logQueryError } from '@/lib/supabase/error-detect';
import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { getPrimaryColor, sanitizeRolePalette } from '@/lib/mood-board';
import { reachableShops } from '@/lib/active-shop';
import { cookies } from 'next/headers';
import { ACCOUNTS_LIST_COOKIE, canAddAnother, decodeParkedList, otherAccounts, type ParkedAccount } from '@/lib/account-jars';

/**
 * Data shape returned by `getSwitcherData` — everything the AccountSwitcher
 * panel needs in one server-side fetch.
 */
export type SwitcherEvent = {
  event_id: string;
  display_name: string;
  event_type: string;
  event_date: string | null;
  is_primary: boolean;
  /** 'couple' when the user owns the event; 'guest' when attending */
  role: 'couple' | 'guest';
  // Monogram design columns — so the switcher rows render the couple's REAL
  // mark (EventMonogram) instead of a generic first-initial (owner-locked
  // "show the custom mark everywhere" 2026-06-15).
  monogram_text: string | null;
  monogram_color: string | null;
  monogram_font_key: string | null;
  monogram_style: string | null;
  monogram_frame_key: string | null;
  monogram_custom_svg: string | null;
};

export type SwitcherContext = {
  hasVendor: boolean;
  /** Business name of the first vendor profile (for sub-label in context rail) */
  vendorName: string | null;
  isAdmin: boolean;
  /**
   * May this person open a shop of their own? Reads `roles.canOpenShop`, which
   * counts only shops they OWN against MAX_SHOPS_PER_USER.
   *
   * ⚠ NOT the same as `!hasVendor`, and that difference is a real defect this
   * field exists to fix. `hasVendor` is true for a TEAM MEMBER of someone
   * else's shop, who owns nothing — so gating the "Create your shop" door on
   * `!hasVendor` hides it from exactly the people most likely to want one
   * (a second shooter, an assistant), even though the cap allows them one.
   */
  canOpenShop: boolean;
  /**
   * EVERY shop this login can open — one avatar-sheet row each (Direction 2, owner 2026-10-22). It used to be
   * `vendorName` alone (`vendorProfiles[0]`), so a helper in two shops saw one. `reachableShops` decides the list
   * (every shop this login owns AND every shop it helps in — owner 2026-10-22; lib/active-shop.ts).
   */
  shops: SwitcherShop[];
};

export type SwitcherShop = {
  id: string;
  name: string;
  /** Display URL of the shop's logo (presigned), or null → the sheet draws its initials. */
  logoUrl: string | null;
  /** Public page address `/<slug>` — the "View page ↗" row. Null → no row. */
  publicHref: string | null;
  owned: boolean;
};

export type SwitcherData = {
  userId: string;
  displayName: string | null;
  email: string;
  /**
   * Anon-draft: true when this principal hasn't secured an account yet (carries
   * the placeholder email). The switcher swaps "Sign out" — which would lose
   * their only key to the plan — for a "Secure your plan" CTA.
   */
  isAnonymous: boolean;
  photoUrl: string | null;
  /**
   * The photo's align + zoom (`users.profile_focal_x` / `profile_focal_y` / `profile_zoom`) — the ONE picture frame the shop
   * logo also wears (owner 2026-11-06: "yes, use the same control"). Optional: a fallback with no photo has none.
   */
  photoFrame?: PictureFrame | null;
  events: SwitcherEvent[];
  /**
   * False when the EVENT-MEMBERSHIP read was refused. `events` is then empty
   * and means nothing — and the library turns an empty `events` into
   * "You're not hosting an event yet", which is a statement about somebody's
   * life, not a missing list.
   */
  eventsMeasured: boolean;
  /**
   * A2-B2: false when the whole read threw and `context.shops` is the empty fallback — it then means nothing, and Home's
   * Shop part must not tell an owner they have no shop. Absent = read normally.
   */
  shopsMeasured?: boolean;
  context: SwitcherContext;
  /** Other logins parked on this device (avatar sheet PR2) — display only, never a credential; never this one. */
  otherAccounts?: ParkedAccount[];
  /** May one more login be added on this device (MAX_ACCOUNTS_PER_DEVICE)? */
  canAddAccount?: boolean;
  /**
   * `users.theme_preference` — the account's Appearance, so the menu's Appearance row can bring THIS browser in
   * line with a choice made on another device. `undefined` = not read (the users read failed, or a fallback
   * literal): the row then reconciles nothing and shows what the browser paints. Never a guessed Light.
   */
  themePreference?: string | null;
  /**
   * False when the account read itself FAILED and every field above is the fallback (`switcher-read-failed.ts`): the
   * menu then says "We couldn’t load your account" (walk 8 Dec 2026, F1). Absent = read normally.
   */
  accountMeasured?: boolean;
};

/**
 * Server-only data fetch for the AccountSwitcher panel. Designed to be called
 * from a server component (a layout or header server component), with the
 * result passed as a prop to the `<AccountSwitcher>` client component.
 *
 * Accepts `userId` explicitly so the caller (layout) can pass the already-
 * resolved user ID without a second `getCurrentUser()` call inside this
 * function.
 *
 * Wrapped in React `cache()` (keyed by userId) so a render that touches the
 * switcher from more than one place — e.g. the (account) layout AND the Library
 * page's `photos-albums` loader both call this in the same request — pays for
 * exactly ONE fetch, not two (2026-07-01 perf).
 *
 * The panel was slimmed to events-first (owner 2026-06-22): the gallery
 * (`papic_photos` per-event count) and favorites (`vendor_favorites`) sections
 * were removed from the UI, so their fetches are gone from here too — they were
 * pure work on the chrome's critical path with zero consumers. (This supersedes
 * the 2026-07-01 `current_user_gallery_counts` RPC swap from PR #2542: an
 * optimized count is still wasted work when nothing renders the count. That RPC
 * is now unused by the switcher and can be dropped in a later migration.) Only
 * the data the panel actually renders is fetched now.
 *
 * Every sub-query is wrapped in try/catch so a missing table (pre-migration)
 * or RLS error degrades to an empty array rather than crashing the chrome.
 */
export const getSwitcherData = cache(async (userId: string): Promise<SwitcherData> => {
  /* ⚡ A prefetch reuses the switcher this person's last page read (≤ 20 s, same verified
     user, only a measured answer) — `lib/chrome-snapshot.ts`. A page they open reads fresh. */
  const base = await chromeSnapshot('switcher', userId, () => loadSwitcherData(userId), (v) => v.eventsMeasured === true);
  // The parked logins are THIS DEVICE's, read from its cookie every time — never from the per-user snapshot.
  const parked = await readParkedAccounts();
  return { ...base, otherAccounts: otherAccounts(parked, userId), canAddAccount: canAddAnother(otherAccounts(parked, userId)) };
});

async function readParkedAccounts(): Promise<ParkedAccount[]> {
  try {
    return decodeParkedList((await cookies()).get(ACCOUNTS_LIST_COOKIE)?.value);
  } catch {
    return [];
  }
}

async function loadSwitcherData(userId: string): Promise<SwitcherData> {
  try {
  const supabase = await createClient();

  // Parallel: user profile + role summary + events the user belongs to
  const [userRes, roles, membershipRes] = await Promise.all([
    // ⚡ The render's one read of this row (`lib/user-row.ts`) — the layout above asked the same promise.
    getUserRow(userId),
    fetchUserRoleSummary(supabase, userId),
    supabase
      .from('event_members')
      .select('event_id, member_type')
      .eq('user_id', userId),
  ]);

  if (userRes.error) {
    logQueryError(
      'getSwitcherData (users)',
      userRes.error,
      { user_id: userId },
      'graceful_degrade',
    );
  }
  if (membershipRes.error) {
    logQueryError(
      'getSwitcherData (event_members)',
      membershipRes.error,
      { user_id: userId },
      'graceful_degrade',
    );
  }

  const profile = userRes.data as {
    display_name: string | null;
    email: string;
    profile_photo_url: string | null;
    profile_focal_x: number | null;
    profile_focal_y: number | null;
    profile_zoom: number | null;
    is_internal: boolean;
    is_team_member: boolean;
    theme_preference: string | null;
  } | null;

  const memberships = (membershipRes.data ?? []) as Array<{
    event_id: string;
    member_type: string;
  }>;

  // Kick off the profile-photo presign now — it only needs the profile row from
  // batch 1 and is independent of the events chain below, so it overlaps that
  // query instead of running as a tail await (2026-07-01 perf).
  const photoUrlPromise = displayUrlForStoredAsset(
    profile?.profile_photo_url ?? null,
  ).catch(() => null);

  // Fetch event metadata for all events the user is a member of
  let events: SwitcherEvent[] = [];
  if (memberships.length > 0) {
    const eventIds = memberships.map((m) => m.event_id);
    // The ids are this person's own seats (read above on their session); invited ones are readable only here.
    const { data: eventRows, error: eventsErr } = await createAdminClient()
      .from('events')
      .select(
        'event_id, display_name, event_type, event_date, is_primary, archived, monogram_text, monogram_color, monogram_font_key, monogram_style, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, role_palette',
      )
      .in('event_id', eventIds)
      .eq('archived', false)
      .order('is_primary', { ascending: false })
      .order('event_date', { ascending: true });

    if (eventsErr) {
      logQueryError(
        'getSwitcherData (events)',
        eventsErr,
        { user_id: userId },
        'graceful_degrade',
      );
    }

    const membershipMap = new Map(memberships.map((m) => [m.event_id, m.member_type]));
    events = (eventRows ?? []).map((ev) => ({
      event_id: ev.event_id as string,
      display_name: ev.display_name as string,
      event_type: (ev.event_type as string) ?? 'wedding',
      event_date: ev.event_date as string | null,
      is_primary: (ev.is_primary as boolean) ?? false,
      role: membershipMap.get(ev.event_id as string) === 'couple' ? 'couple' : 'guest',
      monogram_text: (ev.monogram_text as string | null) ?? null,
      monogram_color: (ev.monogram_color as string | null) ?? null,
      monogram_font_key: (ev.monogram_font_key as string | null) ?? null,
      monogram_style: (ev.monogram_style as string | null) ?? null,
      monogram_frame_key: (ev.monogram_frame_key as string | null) ?? null,
      /* SEC-3: gated on read — the column is host-writable via PostgREST, and
       * the switcher renders every event the viewer belongs to (cross-tenant).
       * The RESOLVED mark goes into this field (uploaded outranks studio, and
       * the ink policy is applied): the select below did not even FETCH
       * monogram_uploaded_svg, so an uploaded logo was invisible here — the
       * switcher kept drawing the designed mark the couple had replaced. */
      /* WITH the couple's ink: this chip renders through a data-URI <img>,
       * which inherits nothing, so a palette-stamped mark MUST arrive already
       * painted. Measured before the fix: rgb(0,0,0) where the reception colour
       * was rgb(79,107,74). */
      monogram_custom_svg: resolveEventMonogramSvg(ev, {
        ink: getPrimaryColor(sanitizeRolePalette((ev as { role_palette?: unknown }).role_palette), 'reception') ?? null,
      }),
    }));
  }

  // Presign profile photo (kicked off in parallel above) and each listed shop's logo, together.
  const listed = reachableShops(roles.vendorProfiles);
  const [photoUrl, logoUrls] = await Promise.all([
    photoUrlPromise,
    Promise.all(listed.map((v) => displayUrlForStoredAsset(v.logo_url ?? null).catch(() => null))),
  ]);

  const context: SwitcherContext = {
    hasVendor: roles.hasVendorAccess,
    vendorName: roles.vendorProfiles[0]?.business_name ?? null,
    isAdmin: roles.hasAdminAccess,
    canOpenShop: roles.canOpenShop,
    shops: listed.map((v, i) => ({
      id: v.vendor_profile_id,
      name: v.business_name,
      logoUrl: logoUrls[i] ?? null,
      publicHref: v.business_slug ? `${shopPath(encodeURIComponent(v.business_slug))}` : null,
      owned: v.owned,
    })),
  };

  return {
    userId,
    // RW-64: a stand-in ("Someone —") is no name — the switcher then shows its own no-name words, never the stand-in.
    displayName: realNameOrNull(profile?.display_name),
    // Anon-draft: hide the non-routable placeholder email from the switcher
    // (it would read "anon+<uuid>@…"); the dashboard banner carries the secure CTA.
    email: isPlaceholderEmail(profile?.email) ? '' : (profile?.email ?? ''),
    isAnonymous: isPlaceholderEmail(profile?.email),
    photoUrl: photoUrl ?? null,
    photoFrame: profile ? readProfilePhotoFrame(profile) : null,
    events,
    eventsMeasured: !membershipRes.error,
    // A2-B2: a refused owned-shops read reaches Home as "couldn't read", never "you have no shop".
    shopsMeasured: roles.shopsMeasured,
    context,
    // A refused users read is NOT "never chosen": undefined, so the menu reconciles nothing.
    themePreference: userRes.error ? undefined : (profile?.theme_preference ?? null),
  };
  } catch (err) {
    console.error('[AccountSwitcher] getSwitcherData threw unexpectedly:', err);
    // F1 (walk 8 Dec 2026): built from the VERIFIED user, never a hard-coded "not anonymous" — a draft plan offered
    // Sign out loses the plan. It says it measured nothing (`switcher-read-failed.ts`).
    return switcherReadFailed(userId, await getCurrentUser().catch(() => null));
  }
}
