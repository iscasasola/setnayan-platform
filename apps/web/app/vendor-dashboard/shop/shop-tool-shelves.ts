/**
 * Pure data for the shop-tools shelves — split out of `page.tsx` so this
 * logic unit-tests without dragging in that file's server-component import
 * chain (Supabase clients, other dashboard surfaces, etc).
 */

export type ShopTool = { href: string; label: string; sub: string };
export type ShopToolShelf = { key: string; label: string; tools: ShopTool[] };

export const TOOLS_COUPLES_SEE: ShopTool[] = [
  // 💬 Reviews left this shelf 2026-11-06 (owner, "ONE HOME FOR EVERY PROMOTE TOOL"): read + reply in place on Shop ›
  // Page › Reviews and stories; `/vendor-dashboard/reviews` forwards there.
  { href: '/vendor-dashboard/track-record', label: 'Track record', sub: 'Completed events and the public proof they build.' },
  // 📣 Stories + Recaps left this shelf 2026-11-06 (owner, "ONE HOME FOR EVERY PROMOTE TOOL"): they live in Shop ›
  // Promote › Share your work, and their old routes forward there.
  { href: '/vendor-dashboard/attributes', label: 'Attributes', sub: 'Traits and tags that sharpen your matching.' },
  // 🔴 ADDED 2026-08-06 — /vendor-dashboard/activities shipped 2026-07-28 with
  // NO doorway anywhere in the repo: no <Link>, no router.push, no redirect, no
  // nav-config entry, no route-builder, no registry key. Its deliberately-
  // identical sibling /vendor-dashboard/repertoire (the line above) had five.
  // A host wrote his segments into a page he could only reach by typing the URL.
  { href: '/vendor-dashboard/activities', label: 'Your segments', sub: 'The parts of the night you run — couples tick these onto their timeline.' },
  // ❓ EVERY SUPPLIER ASKS (owner 2026-11-04, "Yes, every supplier"). The question set is authored where it always
  // was — the `#questions` section of the segments page — and this is its own doorway for every trade, so a caterer
  // or a photographer does not have to guess that "Your segments" holds it. `questions-for-every-supplier.test.ts`.
  { href: '/vendor-dashboard/activities#questions', label: 'Questions for the couple', sub: 'Write them once — every couple you work with answers them in their event.' },
];

export const TOOLS_WITH_OTHERS: ShopTool[] = [
  { href: '/vendor-dashboard/recommendations', label: 'Recommend', sub: 'Add-ons you’d recommend to your couples.' }, // controller 21 Nov (tools redraw v3): the old line described Partnerships
  { href: '/vendor-dashboard/partnerships', label: 'Partnerships', sub: 'Your trusted partners — the shops you work with.' },
  { href: '/vendor-dashboard/creators', label: 'Creators', sub: 'Offer discounts to creators for a credited feature in their story.' },
  // Branches removed 2026-07-16 — the Branch tile above (ManageTiles, inline
  // BranchManager) is the canonical branch surface; the standalone /branches
  // route now redirects here. Team stays: /team hosts the extra-seat purchase
  // flow the inline Team tile doesn't.
  { href: '/vendor-dashboard/team', label: 'Team & Setnayan', sub: 'Seats, roles, and your Setnayan relationship.' },
];

export const TOOLS_PROTECTION: ShopTool[] = [
  { href: '/vendor-dashboard/disputes', label: 'Disputes', sub: 'Open cases and their timelines.' },
  { href: '/vendor-dashboard/theft-watch', label: 'Theft Watch', sub: 'Portfolio-theft reports and takedowns.' },
];

// Moodboard library card — MB10/MB11 widened this to every supplying trade
// (lib/moodboard-library-access.ts), not stylist/decorators alone. It sits on
// the couples-see shelf because that is what it feeds.
export const MOODBOARD_LIBRARY_TOOL: ShopTool = { href: '/vendor-dashboard/moodboard-library', label: 'Moodboard library', sub: 'Photos couples browse when picking their look — pulled from your own work.' };

// D2 (2026-09-11): was a fixed row in TOOLS_COUPLES_SEE, listed for every
// shop regardless of category — a caterer got a "Song bank & setlist" card
// that led to a page they could never use (repertoire/page.tsx's own access
// gate would just redirect them back out). Same conditional-card pattern as
// MOODBOARD_LIBRARY_TOOL above, gated on the shared music rule
// (isMusicToolCategory, lib/songs.ts) instead of always included.
export const REPERTOIRE_TOOL: ShopTool = { href: '/vendor-dashboard/repertoire', label: 'Repertoire', sub: 'Your set list / portfolio pieces for couples to browse.' };

export function shopToolShelves(
  hasMoodboardLibraryAccess: boolean,
  hasMusicRepertoireAccess: boolean,
): ShopToolShelf[] {
  const couplesSee = hasMusicRepertoireAccess
    ? [...TOOLS_COUPLES_SEE, REPERTOIRE_TOOL]
    : TOOLS_COUPLES_SEE;
  return [
    {
      key: 'couples-see',
      label: 'What couples see',
      tools: hasMoodboardLibraryAccess ? [MOODBOARD_LIBRARY_TOOL, ...couplesSee] : couplesSee,
    },
    { key: 'with-others', label: 'Working with others', tools: TOOLS_WITH_OTHERS },
    { key: 'protection', label: 'Protection', tools: TOOLS_PROTECTION },
  ];
}

/**
 * 🧰 THE TOOLKIT'S "SHOP TOOLS" (19 Dec 2026 — the six-tile audit: *"Settings › More tools hides about 12 real tools"*
 * → those tools belong in the Toolkit; Settings keeps settings). The same shelves, the same grant gates (the Moodboard
 * library only with access, Repertoire only for music trades), MOVED from Settings › More tools — never a second list:
 * "Team & Setnayan" is left out (Team is its own Settings row), and Deep Search — a door Plan used to hold — joins
 * Protection on the web (the store shell refuses its route, lib/store-shell.ts). A tool added to the shelves appears in
 * the Toolkit with no edit. 🔒 app/vendor-dashboard/shop/each-shop-tile-holds-one-kind.test.ts
 */
const TEAM_HREF = '/vendor-dashboard/team';
// ✂ MANPOWER has no door (owner 2026-11-09, Build 3 Lane E: "Remove manpower gigs lets not deal with this first").
export const DEEP_SEARCH_TOOL: ShopTool = { href: '/vendor-dashboard/deep-search', label: 'Deep Search', sub: 'We read the web about your business and fill your details.' };

/** Where the Toolkit front draws them — the address every old "More tools" door lands on. */
export const SHOP_TOOLS_ANCHOR = 'shop-tools';
export const SHOP_TOOLS_HREF = `/vendor-dashboard/shop/store#${SHOP_TOOLS_ANCHOR}`;

export function toolkitShopTools(opts: {
  hasMoodboardLibraryAccess: boolean;
  hasMusicRepertoireAccess: boolean;
  storeShell: boolean;
}): ShopToolShelf[] {
  return shopToolShelves(opts.hasMoodboardLibraryAccess, opts.hasMusicRepertoireAccess).map((shelf) => {
    const tools = shelf.tools.filter((t) => t.href !== TEAM_HREF);
    if (shelf.key === 'protection') return { ...shelf, tools: opts.storeShell ? tools : [...tools, DEEP_SEARCH_TOOL] };
    return { ...shelf, tools };
  });
}
