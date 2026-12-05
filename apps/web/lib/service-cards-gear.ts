import { CreditCard, Handshake, LayoutTemplate, ListTree, Package, TicketPercent, Wrench, type LucideIcon } from 'lucide-react';
import { routes } from '@/lib/routes';
import { SERVICE_REQUESTS_HREF } from '@/lib/service-requests';

/**
 * 🏷 THE SERVICE CARDS ⚙ — ITS ROWS, ONCE (five tabs, owner 1 Dec 2026: *"ONLY the list of their service cards (plus
 * adding one). Everything else is hidden"*; drawing `prototypes/supplier_five_tabs_2026-12-01` frame `cards-gear`;
 * brief § 11.1 "Card makers: card forms · offer maker · payment plans; categories; trade requests; per-category tools →
 * Service cards › ⚙").
 *
 * Every row is a DOOR to a shipped page or maker — nothing here is re-coded:
 *   · Bundles        → the Bundle list (`/vendor-dashboard/packages`). Drawn only while bundles are on
 *                      (`packageAuthoringEnabled()` — the page answers 404 otherwise), never a door to nothing.
 *   · Offers         → the Offer Maker, which rises over Shop on arrival (`shop-makers.tsx` reads `?maker=offers`).
 *   · Card forms     → the Forms Maker, the same way (`?maker=forms`).
 *   · Payment plans  → the Toolkit's Payment plans shelf (`shop/store/payment_plans`).
 *   · Categories     → the shipped categories panel (`CoveragePanel`), opened under this list (`?show=categories`).
 *   · Trade requests → "Your requests" (`/vendor-dashboard/services/requests`).
 *   · Tools          → the Toolkit's tools shelf: what each service brings to an event.
 * 🔒 app/vendor-dashboard/services/the-service-cards-tab-is-the-list.test.ts
 */
export type ServiceCardsGearRow = {
  key: 'bundles' | 'offers' | 'forms' | 'payment_plans' | 'categories' | 'requests' | 'tools';
  label: string;
  sub?: string;
  href: string;
  icon: LucideIcon;
};

export function serviceCardsGearRows({ bundles }: { bundles: boolean }): ServiceCardsGearRow[] {
  const rows: ServiceCardsGearRow[] = [
    { key: 'bundles', label: 'Bundles', href: '/vendor-dashboard/packages', icon: Package },
    { key: 'offers', label: 'Offers', href: routes.vendorDashboard.shop.maker('offers'), icon: TicketPercent },
    { key: 'forms', label: 'Card forms', href: routes.vendorDashboard.shop.maker('forms'), icon: LayoutTemplate },
    { key: 'payment_plans', label: 'Payment plans', href: routes.vendorDashboard.shop.store.shelf('payment_plans'), icon: CreditCard },
    { key: 'categories', label: 'Categories', href: `${routes.vendorDashboard.services()}?show=categories#categories`, icon: ListTree },
    { key: 'requests', label: 'Trade requests', href: SERVICE_REQUESTS_HREF, icon: Handshake },
    {
      key: 'tools',
      label: 'Tools',
      sub: 'What each service brings to an event',
      href: routes.vendorDashboard.shop.store.shelf('tools'),
      icon: Wrench,
    },
  ];
  return bundles ? rows : rows.filter((r) => r.key !== 'bundles');
}
