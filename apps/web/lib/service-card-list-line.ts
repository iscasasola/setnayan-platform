/**
 * 🏷 THE ONE LINE UNDER A CARD'S NAME ON THE SERVICE CARDS LIST (five tabs, owner 1 Dec 2026; drawing
 * `prototypes/supplier_five_tabs_2026-12-01` frame `cards`: "From ₱…" · "Add a photo to go online").
 *
 * The from-price is handed in from the SEARCH's own pricing function (`serviceReach(svc).startsAtPhp`) and formatted by
 * `formatPhp` — never re-computed here. An OFFLINE card that lacks what going online needs says the first thing it
 * needs (the switch's own gate, `publishRefusalFor`, still names every missing thing at once when pressed). A live card
 * with no price says so plainly — never "From ₱0".
 * 🔒 app/vendor-dashboard/services/the-service-cards-tab-is-the-list.test.ts
 */
import { formatPhp } from '@/lib/php';

export function serviceCardListLine({ isActive, hasPhoto, fromPhp }: { isActive: boolean; hasPhoto: boolean; fromPhp: number | null }): string {
  if (!isActive && !hasPhoto) return 'Add a photo to go online';
  if (fromPhp != null) return `From ${formatPhp(fromPhp)}`;
  return isActive ? 'No price set' : 'Add a price to go online';
}
