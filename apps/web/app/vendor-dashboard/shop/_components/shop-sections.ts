/**
 * SHOP'S SECTIONS — Details · Services · Page · Portfolio · Analytics, ONCE (supplier dashboard v13, APPROVED 2026-10-29;
 * prototype `pickMenu(..., {title:'Shop'})`, its words for each line). A plain module — no client boundary — so the
 * pinned row (`shop-segments.tsx`), the bar's page menu from 701 (`supplier-page-menu.tsx`), the tour router and the
 * guards all read the SAME list. Each section keeps its own address, so a bookmark, a back press and a link from
 * anywhere land on the same view.
 *
 * 🔑 THE KEY `insights` STAYS: the tour, the rail and the guards key on it. Only its word changed ("How it is going" →
 * "Analytics", v13). Details and Gallery are the screens step 5 opened from Page (Your details · Your collections),
 * now named in the menu itself.
 */
import { SHOP_TOOLS_HREF } from '../shop-tool-shelves';

export type ShopSegment = 'details' | 'services' | 'page' | 'promote' | 'gallery' | 'insights' | 'templates' | 'tools';

/**
 * 📣 + PROMOTE (owner 2026-11-05): the shop's marketing tools in ONE place — its QR codes first (moved from Customers ›
 * QR codes), then the gift stock (moved from the Plan page, part 2), then prints. It sits right after Page, "beside the website" in the owner's words.
 */
// ✂ Five tabs (owner 1 Dec 2026): Templates left the list — they share the Service cards address with Bundles and
// services (card forms · offers · payment plans sit under the cards), and one address names one section.
export const SHOP_SEGMENT_ALL: readonly ShopSegment[] = ['details', 'gallery', 'tools', 'insights', 'services', 'page', 'promote'];

/**
 * 🧭 THE MENU FOLLOWS THE PAGE (owner 19 Nov 2026, "Yes, all three"; drawing `shop_final_with_spaces_2026-11-19`, Part 8):
 * Details and Portfolio are their own screens, so they lead; the rest jump down the Shop tab in its own order —
 * Templates · Specialized tools · Analytics · Bundles and services. PAGE AND PROMOTE LEFT THE MENU: View shop and the
 * Promote button on the cover already open them, and one thing has one door. Their keys, words and addresses stay
 * (`SHOP_SEGMENT_ALL`) because their own screens still say "Shop · Page" / "Shop · Promote" on the pinned row.
 */
export const SHOP_SEGMENT_ORDER: readonly ShopSegment[] = ['details', 'gallery', 'tools', 'insights', 'services'];

export const SHOP_SEGMENT_HREF: Readonly<Record<ShopSegment, string>> = {
  details: '/vendor-dashboard/profile',
  // 🏷 Five tabs (owner 1 Dec 2026): bundles and service cards are the Service cards tab now.
  services: '/vendor-dashboard/services',
  page: '/vendor-dashboard/website',
  promote: '/vendor-dashboard/shop/promote',
  gallery: '/vendor-dashboard/collections',
  // 🎠 Analytics IS the carousel (owner 11 Nov 2026), one tap in from the Shop: its Business tile (five tabs, 1 Dec).
  insights: '/vendor-dashboard/shop/business',
  // Card forms · offers · payment plans belong to the cards: Service cards › ⚙ (five tabs, brief § 11.1).
  templates: '/vendor-dashboard/services',
  // The Specialized tools (Song bank · Papic challenge · 3D plan · Spaces) are Toolkit items now.
  tools: '/vendor-dashboard/shop/store',
};

/**
 * Where ONE Analytics lives — the carousel, as the Shop's Business screen (owner 11 Nov 2026, *"Analytics should be the
 * carousel"*; five tabs, 1 Dec 2026: "Business · the shipped analytics carousel as its own screen, Track record inside").
 */
export const ONE_ANALYTICS_HREF = '/vendor-dashboard/shop/business';

/** The Shop's six tools (five-tab drawing, frame `shop`): each tile's one home. */
export const SHOP_TOOL_HREF = {
  business: ONE_ANALYTICS_HREF,
  promote: '/vendor-dashboard/shop/promote',
  toolkit: '/vendor-dashboard/shop/store',
  badges: '/vendor-dashboard/shop/badges',
  plan: '/vendor-dashboard/subscription',
  settings: '/vendor-dashboard/settings',
} as const;

/**
 * 🚪 OLD SHOP ADDRESSES → THE JOB'S NEW HOME (five tabs, owner 1 Dec 2026: "no page is deleted" — a link already sent in
 * an email, a notification or a bookmark still lands). Read on the server from the query; null = stay on the face.
 * `#hash` anchors never reach a server — `OLD_SHOP_ANCHORS` below is their client twin.
 */
export function oldShopDoor(sp: Record<string, string | string[] | undefined>): string | null {
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const open = one('open') || one('tab');
  if (open === 'payments') {
    // HOW CLIENTS PAY YOU is Your details' fold (2026-10-14) — with any flash it carried.
    const qs = new URLSearchParams();
    for (const k of ['msg', 'error']) if (one(k)) qs.set(k, one(k));
    return `/vendor-dashboard/profile${qs.toString() ? `?${qs}` : ''}#pay`;
  }
  // 🧰 More tools left Settings for the Toolkit (19 Dec 2026): its "Shop tools".
  if (open === 'tools') return SHOP_TOOLS_HREF;
  // ⚙ The cover's settings sheet is the Settings tile now.
  if (one('gear')) return SHOP_TOOL_HREF.settings;
  const sheet = one('sheet');
  if (sheet === 'promote' || sheet === 'prints') return SHOP_TOOL_HREF.promote;
  if (sheet === 'qr') return `${SHOP_TOOL_HREF.promote}#my-qrs`;
  if (sheet === 'storage') return SHOP_TOOL_HREF.plan;
  // 📋 `?maker=` is NOT an old address: the shipped makers still rise over Shop from it (`shop-maker-over.tsx`).
  return null;
}

/** The face's old `#anchors` (they used to jump down this one scroll) → each job's home. Unknown ones stay put. */
export const OLD_SHOP_ANCHORS: Readonly<Record<string, string>> = {
  analytics: ONE_ANALYTICS_HREF,
  graphs: ONE_ANALYTICS_HREF,
  insights: ONE_ANALYTICS_HREF,
  badges: SHOP_TOOL_HREF.badges,
  makers: SHOP_SEGMENT_HREF.templates,
  templates: SHOP_SEGMENT_HREF.templates,
  services: SHOP_SEGMENT_HREF.services,
  packages: SHOP_SEGMENT_HREF.services,
  tools: SHOP_TOOL_HREF.toolkit,
  widgets: SHOP_TOOL_HREF.toolkit,
  docs: '/vendor-dashboard/profile#docs',
  'get-verified': '/vendor-dashboard/profile#docs',
  'getting-paid': '/vendor-dashboard/profile#pay',
};

export const SHOP_SEGMENT_LABEL: Readonly<Record<ShopSegment, string>> = {
  details: 'Details',
  // 🏷 Owner 2026-11-09: "Your Bundles and Services instead of Your services" — the section and its head say both.
  services: 'Bundles and services',
  page: 'Page',
  promote: 'Promote',
  // 🖼 "Portfolio", not the prototype's "Gallery": owner 2026-10-23 — no "gallery" in the UI; a supplier's own photos
  // are their Portfolio (`lib/no-gallery-word.test.ts`). The KEY stays `gallery` (the prototype's own section name).
  gallery: 'Portfolio',
  insights: 'Analytics',
  templates: 'Templates',
  tools: 'Specialized tools',
};

/** The one short line under each choice in the ▾ — the prototype's own words. */
export const SHOP_SEGMENT_HINT: Readonly<Record<ShopSegment, string>> = {
  details: 'Name · what you do · documents',
  services: 'Your bundles · your service cards',
  page: 'What couples see',
  promote: 'My QRs · prints · gifts · share your work',
  gallery: 'Photos and videos · albums',
  insights: 'How you stand · what to improve · badges',
  templates: 'Forms · offers',
  tools: 'Scanner · the tools you run on the day',
};
