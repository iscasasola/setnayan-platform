/** The rail's one level more for a shop — the rule and its guard are in `lib/rail-sub-rows.ts`. */
import { routes } from '@/lib/routes';
import type { VendorDuty } from '@/lib/vendor-duties';
import type { VendorTeamRole } from '@/lib/vendor-team';
import { CUSTOMER_SEGMENTS, CUSTOMER_SEGMENT_LABEL, customersSegmentHref } from '@/app/vendor-dashboard/customers/segments';
import { SHOP_SEGMENT_HREF, SHOP_SEGMENT_LABEL } from '@/app/vendor-dashboard/shop/_components/shop-sections';
import { RAIL_SUB_MAX, type RailSubRow } from '@/lib/rail-sub-rows';

// ── A shop ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type VendorSubCtx = { role: VendorTeamRole | null; duty?: VendorDuty | null };

/**
 * Which TABS a person gets is `resolveVendorDestinations` (role and duty); a row here opens only under a tab they have,
 * and each page still checks its own capability. `role`/`duty` stay on the signature for a row that needs them.
 */
export function vendorRailSubRows(_who: VendorSubCtx): Record<string, RailSubRow[]> {
  const v = routes.vendorDashboard;
  return {
    overview: [],
    // Clients' own sections after Events (the hub itself): Dates · Money (`customers/segments.ts`).
    customers: CUSTOMER_SEGMENTS.filter((s) => s !== 'events').map((s) => ({
      key: s,
      label: CUSTOMER_SEGMENT_LABEL[s],
      href: customersSegmentHref(s),
      icon: s === 'dates' ? 'CalendarDays' : 'Wallet',
    })),
    // One page of cards.
    services: [],
    // Shop's own sections (`shop-sections.ts`) that are not another tab (Portfolio, Bundles and services). ✂ No Plan row:
    // owner 1 Dec 2026 removed the rail's Plan door ("Plan → Shop grid › Plan").
    shop: [
      { key: 'details', label: SHOP_SEGMENT_LABEL.details, href: SHOP_SEGMENT_HREF.details, icon: 'User' },
      { key: 'page', label: SHOP_SEGMENT_LABEL.page, href: SHOP_SEGMENT_HREF.page, icon: 'Globe' },
      { key: 'promote', label: SHOP_SEGMENT_LABEL.promote, href: SHOP_SEGMENT_HREF.promote, icon: 'Megaphone' },
      { key: 'tools', label: SHOP_SEGMENT_LABEL.tools, href: SHOP_SEGMENT_HREF.tools, icon: 'Wrench' },
      { key: 'insights', label: SHOP_SEGMENT_LABEL.insights, href: SHOP_SEGMENT_HREF.insights, icon: 'BarChart2' },
    ],
    portfolio: [{ key: 'moodboard', label: 'Moodboard library', href: v.moodboardLibrary(), icon: 'Palette' }],
  };
}
