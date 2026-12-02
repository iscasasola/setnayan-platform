'use client';

/**
 * VendorBottomNav — the supplier's phone bar: **Today · Clients · Service cards · Shop · Portfolio**.
 *
 * ── FIVE TABS, 1 Dec 2026 (owner, on the five-tab drawing: *"yes to all"*; corpus
 * `prototypes/supplier_five_tabs_2026-12-01`) ─────────────────────────────────────────────────────────────────────
 * **Service cards** is the third tab (`services`, `/vendor-dashboard/services`: the list of cards + Add; Bundles and the
 * makers behind its ⚙, so `/packages` lights it). Today wears **ListChecks** — a list to finish, not the shop. The
 * card routes left Shop's `activeMatch` for it. Owner/admin, Shop Manager and Marketing see it (where Shop goes); a
 * helper keeps Today · Clients. Five cells, the house bar's limit. SUPERSEDES THE ONE BUILD's four (below).
 *
 * ── THE ONE BUILD, 8 Nov 2026 (owner, BARS LOCKED 7 Nov: *"remove hub"*; v110 THE ONE BUILD items 1–2) ──────────────
 * The bar is Today · Clients · Shop · Portfolio. The tab word "Customers" became **Clients** (the KEY stays `customers`:
 * the registry slot, the badge and every guard hold on to it; the URL `/vendor-dashboard/customers` is kept). The Hub
 * LEFT the bar: the Event Hub room (`/vendor-dashboard/on-the-day`) is kept and reached from a picked client's Hub page,
 * Today's next-event card and "Events you run" — and while it is open it lights **Clients**, where it now lives.
 * **Portfolio** is the new fourth tab: Your collections (`/vendor-dashboard/collections`) and the inspiration library,
 * which used to light Shop. SUPERSEDES the 2026-10-21 re-cut (Today · Customers · Shop · Hub).
 *
 * 🧑‍🔧 A HELPER (agent / viewer) gets Today · Clients on EVERY day (the Hub tab on an event day is gone with the tab; a
 * helper's door to the scanner is Today's next-event card and their client's Hub page, both scoped by the per-event
 * grant). Shop and Portfolio stay owner/admin only. `lib/vendor-role.ts`.
 *
 * The SAME four on every phone surface — the web below 1024 px and the iPhone app (the store shell): nothing on the
 * bar is a web-only route. The laptop rail draws the same four words (`vendor-nav-destinations.ts`).
 * 🔒 supplier-bar-is-today-clients-shop-portfolio.test.ts · vendor-bar-is-four.test.ts
 *
 * activeMatch: Today is EXACT (every supplier route shares its prefix); each other tab claims its own routes and the
 * rooms filed under it. The BottomNav primitive hides itself at lg+.
 *
 * CLIENT BOUNDARY: 'use client' because the items carry LucideIcon refs, which do not serialize from a server
 * component (same as admin-bottom-nav.tsx).
 */

import { BottomNav } from '@/app/_components/nav/bottom-nav';
import { navIconComponent } from '@/app/_components/nav/nav-icon-component';
import type { BottomNavItem } from '@/app/_components/nav/types';
import type { VendorTeamRole } from '@/lib/vendor-team';
import { canManageVendor, navKeyVisibleTo, VENDOR_SCOPED_BOTTOM_NAV_KEYS } from '@/lib/vendor-role';
import type { VendorDuty } from '@/lib/vendor-duties';
import type { NavSlotLite } from '@/lib/nav-registry-types';
import { vendorCustomersBadge } from '@/lib/nav-badges';
import { HOME_HREF } from '@/lib/home-segments';
import { VENDOR_DESTINATIONS, VENDOR_TAB_CLAIMS, vendorTabSlot } from './vendor-nav-destinations';

export const VENDOR_BOTTOM_NAV_ITEMS: BottomNavItem[] = VENDOR_DESTINATIONS.map((d): BottomNavItem => {
  if (d.key === 'overview') {
    return {
      // `key: 'profile'` preserved so per-tab localStorage state (tab memory) from existing users doesn't reset.
      key: 'profile',
      label: d.label,
      href: d.href,
      icon: d.icon,
      // Exact — every other supplier route also begins with `/vendor-dashboard/`.
      activeMatch: d.href,
      activeMatchExact: true,
      // 👆👆 THE ONE DOUBLE TAP (owner 13 Nov 2026): already on Today, a second quick tap goes back to your Home, at its
      // last view (`tab-memory.ts`). The first tap is still Today's top; the account sheet still holds the way home.
      twin: HOME_HREF,
    };
  }
  return {
    key: d.key,
    label: d.label,
    href: d.href,
    icon: d.icon,
    activeMatch: [d.matchPrefix ?? d.href, ...(VENDOR_TAB_CLAIMS[d.key] ?? [])],
  };
});

/**
 * The tabs THIS person gets, named as THIS deployment names them, with the live
 * count — pure, so the lab and the guards ask the same function the bar does.
 * Order: role filter → registry labels → badge (a renamed tab keeps its count).
 */
export function vendorBarItems({
  role,
  duty = null,
  navSlots,
  bookingsBadge,
  threadsBadge,
}: {
  role: VendorTeamRole | null;
  /** The person's supplier role (six roles, owner 19 Nov 2026). Null = the rank rule below. */
  duty?: VendorDuty | null;
  navSlots?: Record<string, NavSlotLite>;
  bookingsBadge?: number | null;
  threadsBadge?: number | null;
}): BottomNavItem[] {
  // Role-aware: owner/admin get the five; agent/viewer get Today · Clients, every day. FAILS CLOSED — a role that
  // could not be read is not an owner.
  // 🧑‍🤝‍🧑 With the six roles read, each role's own destinations (the same rule as the rail, `navKeyVisibleTo`).
  const base = duty
    ? VENDOR_BOTTOM_NAV_ITEMS.filter((i) => navKeyVisibleTo(i.key, role, duty))
    : canManageVendor(role)
      ? VENDOR_BOTTOM_NAV_ITEMS
      : VENDOR_BOTTOM_NAV_ITEMS.filter((i) => VENDOR_SCOPED_BOTTOM_NAV_KEYS.has(i.key));
  // Nav registry overlay: label + icon per tab from its vendor.bottom-nav.<key>
  // slot (Today keeps key 'profile' for localStorage continuity but maps to the
  // 'home' slot). Fallback = the word in the code; a hidden slot drops the tab;
  // href/activeMatch stay in code. No-op when navSlots is absent.
  const labelled = navSlots
    ? base.flatMap((item) => {
        const slot = navSlots[vendorTabSlot(item.key)];
        if (!slot) return [item];
        if (slot.isHidden) return [];
        return [{ ...item, label: slot.label, icon: navIconComponent(slot.icon) }];
      })
    : base;
  // Live badge, AFTER the overlay so a relabelled tab keeps its count. Same
  // helper as the laptop rail — one rule for what the number means.
  const customersBadge = vendorCustomersBadge(bookingsBadge, threadsBadge);
  return customersBadge
    ? labelled.map((item) => (item.key === 'customers' ? { ...item, badge: customersBadge } : item))
    : labelled;
}

/** The supplier's phone bar. Renders nothing on lg+ (the rail takes over). */
export function VendorBottomNav({
  role,
  duty = null,
  navSlots,
  bookingsBadge,
  threadsBadge,
}: {
  role: VendorTeamRole | null;
  duty?: VendorDuty | null;
  navSlots?: Record<string, NavSlotLite>;
  /**
   * Inquiries still awaiting Accept/Decline, and unread chat threads. Both are
   * already fetched in layout.tsx for the rail; passed here so the phone shows
   * the SAME badge. Fail-soft to 0 upstream, so 0 means "none or could not
   * tell" and the shared helper renders nothing — never a dot claiming zero.
   */
  bookingsBadge?: number | null;
  threadsBadge?: number | null;
}) {
  return <BottomNav items={vendorBarItems({ role, duty, navSlots, bookingsBadge, threadsBadge })} />;
}
