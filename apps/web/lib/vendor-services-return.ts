import { headers } from 'next/headers';

/**
 * Where a Services-editing server action should send the vendor back.
 *
 * The Services editor lives inside the "Your services" collapsible on
 * `/vendor-dashboard/shop` (owner 2026-07-02: "My Services" fully folded into My
 * Shop). It's rendered by the shared `VendorServicesManager`. A server action
 * can't see which surface it was submitted from except via the request Referer,
 * so we read it and return the vendor to the same surface.
 *
 * Allowlisted to known vendor paths → never an open redirect. The default is the
 * Service cards tab (`/vendor-dashboard/services`, a page again since 1 Dec 2026),
 * so every services edit (including the guided-wizard save, whose Referer is the
 * wizard route) comes back to the cards' list.
 */
export async function servicesReturnBase(): Promise<string> {
  try {
    const ref = (await headers()).get('referer');
    if (ref) {
      const { pathname } = new URL(ref);
      // 🧰 A new shop's "What you offer" step opens the maker as a SHEET over Today (owner 2026-10-28) — the card
      // made, the supplier is back on Today with the step's count moved, never sent to My Shop.
      if (pathname === '/vendor-dashboard') return '/vendor-dashboard';
      if (
        pathname === '/vendor-dashboard/shop' ||
        pathname.startsWith('/vendor-dashboard/shop/')
      ) {
        return '/vendor-dashboard/shop';
      }
    }
  } catch {
    /* fall through to the default */
  }
  // 🏷 The Service cards tab is the cards' home (five tabs, owner 1 Dec 2026): a save made anywhere else — the maker's
  // own route included — comes back to the list, where the congratulations and "Services updated." are drawn.
  return '/vendor-dashboard/services';
}
