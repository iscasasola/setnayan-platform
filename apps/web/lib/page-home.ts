/**
 * page-home.ts — THE ONE "PAGE → ITS HOME" MAP. Where every page's back link goes, or that it draws none.
 *
 * Owner, 28 Oct 2026 (DECISION_LOG "EVERY PAGE GOES BACK TO THE RIGHT HOME AND FOLLOWS THE DESIGN RULES"),
 * verbatim: *"so many of the pages has or might have wrong back links. it should be fixed. some also does
 * not need back links."* · *"the goal of fixing all design rules is that when we decide to change its look
 * to make the app feel new everytime, we want everything mapped and following rules and templates"*.
 *
 * 🔑 WHY THIS EXISTS. The audit (`audits/back_links_design_rules_2026-10-28/` in the corpus) found 25 wrong
 * back links and 11 sideways ones, and one root cause: there was no CURRENT list of where each page lives.
 * `lib/nav-registry-defaults.ts` (June) names menu SLOTS, not pages' homes, and is superseded here for that
 * question — it is left in place for what it does do (the admin /admin/menus label + icon overrides). The
 * Ugat screens map counts an old page as fine while anything still links to it — which is exactly how the
 * Groups page kept sending people to the retired `/dashboard/samahan`. So: one map, read by `BackButton`
 * itself (`<BackButton route="/dashboard/[eventId]/story" params={{ eventId }} />`), held by
 * `lib/every-back-goes-home.test.ts` against every page on disk and against today's bars.
 *
 * ── HOW A ROUTE FINDS ITS HOME ─────────────────────────────────────────────────────────────────────────
 * Routes are Next route PATTERNS as written on disk (`/dashboard/[eventId]/guests/new`, route groups
 * dropped). In order:
 *   1. a BAR ROOT draws no back — the bar IS its way around (`BAR_ROOTS`, held equal to the shipped bars);
 *   2. an EXACT entry in `HOMES`;
 *   3. the most specific PATTERN entry in `HOMES` (`/x/*` = one more segment, `/x/**` = any depth);
 *   4. a one-time `[token]` page draws no back (a link that works once has nowhere to go back to);
 *   5. otherwise the page it sits under — its URL parent.
 * The guard proves every page on disk lands on a real, live page (never a redirect stub, never a retired
 * page) or on an honest "no back".
 *
 * ── THE BARS (today's, 28 Oct 2026) ────────────────────────────────────────────────────────────────────
 *   account  Home `/dashboard` · Discover `/` (owner 11 Nov 2026, "HOME IS THE PROFILE" — Events · People · Shop ·
 *            Memories are Home's sections, `/dashboard?seg=…`; the old `/dashboard/library|people` forward there)
 *            (`app/dashboard/(launcher)/_components/account-bottom-nav.tsx`)
 *   event    Home · Guests · Suppliers · Hub · Memories (`lib/customer-menu.ts` `buildEventMenuSections`)
 *   supplier Today · Clients · Service cards · Shop · Portfolio (`app/vendor-dashboard/_components/vendor-nav-destinations.ts`,
 *            five tabs, owner 1 Dec 2026)
 *   admin    Work · Money · People · Catalogue · Insights (`lib/admin/admin-tabs.ts`, drawn by `admin-bottom-nav.tsx`)
 *
 * Pure and dependency-free: a server page, a client component and the guard all ask the same function.
 */

export type NoBackReason =
  /** A tab of a bar — the bar is the way around. */
  | 'bar-root'
  /** A one-time / one-link token page: a link that works once has nowhere to go back to. */
  | 'token'
  /** A full-screen flow that carries its own exit ✕ (a broadcast output, a wall display). */
  | 'own-exit'
  /** A developer lab (`/dev/*`) — production 404s it. */
  | 'lab'
  /** The page works its back out per visit (who sent you here) in a named module — never a fixed home. */
  | 'computed';

export type PageHome =
  | { kind: 'home'; home: string; label: string }
  | { kind: 'none'; reason: NoBackReason; by?: string };

type Entry = { home: string; label?: string } | { none: NoBackReason; by?: string };

/** Every tab of every bar. No back on any of them. Held equal to the shipped bars by the guard. */
export const BAR_ROOTS = {
  account: ['/', '/dashboard'],
  event: [
    '/dashboard/[eventId]',
    '/dashboard/[eventId]/guests',
    '/dashboard/[eventId]/vendors',
    '/dashboard/[eventId]/memories',
    '/dashboard/[eventId]/launch',
  ],
  supplier: [
    '/vendor-dashboard',
    '/vendor-dashboard/customers',
    '/vendor-dashboard/services',
    '/vendor-dashboard/shop',
    '/vendor-dashboard/collections',
  ],
  // The five tabs' landings (owner 13 Nov 2026 — `lib/admin/admin-tabs.ts`).
  admin: ['/admin', '/admin/payments', '/admin/accounts', '/admin/catalogue', '/admin/app-performance'],
} as const;

const ROOTS = new Set<string>(Object.values(BAR_ROOTS).flat());

/**
 * 🫥 A BAR TAB THAT HIDES ITS BAR CARRIES ITS OWN BACK (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR,
 * FULL SCREEN, APPROVED" (6)): the Hub tab (the Maker) steps the app's top bar and bottom nav away while it is open, so
 * the bar is no longer its way around — ‹ on its own bar goes to the bar's first tab, the event's Today. Still a tab of
 * the event bar (`BAR_ROOTS`); only its back is answered here, before the bar-root rule.
 */
export const FULL_SCREEN_TABS: Readonly<Record<string, string>> = {
  '/dashboard/[eventId]/launch': '/dashboard/[eventId]',
};

/** A home's own name, for a back link that is not given one. */
const LABELS: Record<string, string> = {
  '/': 'Discover',
  '/articles': 'Articles',
  '/dashboard': 'Home',
  '/dashboard?hub=1': 'Home',
  '/dashboard?seg=memories': 'Memories',
  '/dashboard?seg=people': 'People',
  '/dashboard?seg=people&view=samahan': 'Groups',
  '/dashboard?seg=people&view=alaga': 'Loved ones',
  '/dashboard/profile': 'Settings',
  '/dashboard/create-event': 'New event',
  '/dashboard/[eventId]': 'Today',
  '/dashboard/[eventId]/guests': 'Guests',
  '/dashboard/[eventId]/vendors': 'Suppliers',
  '/dashboard/[eventId]/launch': 'Hub',
  '/dashboard/[eventId]/memories': 'Memories',
  '/dashboard/[eventId]/galleries': 'Memories',
  '/[slug]': 'Event Hub',
  '/vendor-dashboard': 'Today',
  '/vendor-dashboard/customers': 'Clients',
  '/vendor-dashboard/shop': 'Shop',
  // 🛍 The Store (owner 23 Nov 2026): a shelf's ‹ is the Store.
  '/vendor-dashboard/shop/store': 'Toolkit',
  '/vendor-dashboard/collections': 'Portfolio',
  // Team › Roles (six supplier roles, owner 19 Nov 2026) goes back to the Team page.
  '/vendor-dashboard/team': 'Team',
  // The supplier's Hub room is no tab any more (THE ONE BUILD) — its own heading's word ("Hub", never the couple's
  // "Event Hub" — owner 2026-11-05), for the live console's ‹.
  '/vendor-dashboard/on-the-day': 'Hub',
  // 🔳 My QRs (owner 23 Nov 2026): one opened code's ‹ is the list.
  '/vendor-dashboard/shop/qrs': 'My QRs',
  // 📊 Business (five tabs, owner 1 Dec 2026): Track record's ‹ is the screen it sits inside.
  '/vendor-dashboard/shop/business': 'Business',
  '/admin': 'Work',
  '/admin/payments': 'Money',
  '/admin/accounts': 'People',
  '/admin/catalogue': 'Catalogue',
  '/admin/categories': 'Catalogue',
  '/admin/app-performance': 'Insights',
  '/admin/more': 'All surfaces',
  '/admin/ugat': 'Root map',
  '/explore': 'Suppliers',
  '/login': 'Sign in',
};

/**
 * ‹ A PAGE'S OWN NAME, from a real address (`/dashboard/abc/guests`, `?seg=memories`) — the map's `LABELS`, matched
 * with each `[param]` as one segment. For a back that names the page it sits over (the profile menu's full-screen
 * sheet, owner-approved 16 Nov 2026: "‹ Budget"). Null where the map has no name for that page — the caller decides.
 */
export function pageOwnLabel(pathname: string, search = ''): string | null {
  const q = new URLSearchParams(search);
  const path = segs(pathname);
  let best: { label: string; score: number } | null = null;
  for (const [key, label] of Object.entries(LABELS)) {
    const [kPath, kQuery] = key.split('?') as [string, string | undefined];
    const k = segs(kPath);
    if (k.length !== path.length) continue;
    if (!k.every((s, i) => /^\[[^\]]+\]$/.test(s) || s === path[i])) continue;
    const want = kQuery ? [...new URLSearchParams(kQuery)] : [];
    if (!want.every(([n, v]) => q.get(n) === v)) continue;
    const score = want.length * 100 + k.filter((s) => !s.startsWith('[')).length;
    if (!best || score > best.score) best = { label, score };
  }
  return best?.label ?? null;
}

const E = '/dashboard/[eventId]';
const ADMIN_ACCOUNTS = (tab: string) => `/admin/accounts?tab=${tab}`;
/** `customerLandingHref` (app/vendor-dashboard/customers/anchors.ts) — the folds the old supplier rooms became. */
const CUSTOMERS_CONTRACTS = '/vendor-dashboard/customers?seg=money&open=contracts#customer-tools';

/**
 * The homes that are NOT simply the URL parent. Every line is a decision; the 28 Oct audit rows it settles
 * are named. A page missing here falls back to rule 4 / 5 above.
 */
export const HOMES: Readonly<Record<string, Entry>> = {
  // Compare's home is Discover's supplier view since /explore folded into Discover (2026-11-12, DECISION_LOG
  // "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED"): its old parent `/explore` now only redirects.
  '/explore/compare': { home: '/?browse=1', label: 'Suppliers' },
  // Articles Stage 4: a posting name's page and a shop's page both come back to the feed.
  '/articles/by/[name]': { home: '/articles', label: 'Articles' },
  '/articles/shop/[slug]': { home: '/articles', label: 'Articles' },
  /* ── account ─────────────────────────────────────────────────────────────────────────────────────── */
  // L6 (R8): API keys retired at launch — the address forwards to the dashboard, so its home is the dashboard.
  // Groups live in People since the People & Groups merge — `/dashboard/samahan` is the retired index (no page since
  // consolidation Phase 3, 8 Dec 2026: `lib/legacy-redirects.ts` forwards it), so only the group pages under it need a home.
  '/dashboard/samahan/**': { home: '/dashboard?seg=people&view=samahan' },
  // 🏠 An alaga's page belongs to Home › People › Loved ones (its URL parent only forwards there).
  '/dashboard/people/[dependentId]': { home: '/dashboard?seg=people&view=alaga' },
  // A person's public profile goes back WHERE THE VISIT CAME FROM, in place — Discover, People, anywhere (2026-11-12,
  // DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED"; was a fixed Home › People, drawn signed in only). Cold:
  // People signed in, Discover signed out — per visit, so computed (`app/u/_components/profile-back.tsx`).
  '/u/[userSlug]': { none: 'computed', by: 'app/u/_components/profile-back.tsx' },
  '/u/[userSlug]/c/[chapterId]': { home: '/u/[userSlug]', label: 'Profile' },
  // The claim link is made and shared from People; the issuer who opens it lands back there (audit ⚠, kept).
  '/claim/[token]': { home: '/dashboard?seg=people' },
  // 🤝 A shop's team invite: a door reached from an email or a notice — its way out is signing in, like the other doors.
  '/claim/team/[inviteId]': { home: '/login' },
  // 🤝 Another supplier's invite link (Invite a supplier v3): a door reached from a shared link or QR — like the
  // supplier claim door, its way out is signing in.
  '/i/[slug]': { home: '/login' },
  // 📘 Help's topic and guide pages (Guide & Help drawing, approved 21 Nov 2026) go back to Help — in place, so a guide
  // opened from a topic or a page's ⓘ returns there; cold, to Help.
  '/help/topics': { home: '/help', label: 'Help' },
  '/help/topics/[key]': { home: '/help', label: 'Help' },
  '/help/guides/[key]': { home: '/help', label: 'Help' },

  /* ── sign in ──────────────────────────────────────────────────────────────────────────────────────── */
  // A password reset belongs to signing in (audit ✅).
  '/forgot-password': { home: '/login' },
  '/reset-password': { home: '/login' },
  // Its docblock: signing in is the step that un-sticks a stalled claim (audit ⚠, kept).
  '/vendor/claim/[token]/finalize': { home: '/login' },

  /* ── first run ────────────────────────────────────────────────────────────────────────────────────── */
  // The create-event picker opens each onboarding (`event_type_vocab.onboarding_href`) (audit ⚠, kept).
  '/onboarding/simple': { home: '/dashboard/create-event' },
  '/onboarding/[type]': { home: '/dashboard/create-event' },
  // The wedding flow's "you already have a wedding" screen leaves to the Events tab — the account bar's own
  // Events href (audit ⚠, kept).
  '/onboarding/wedding': { home: '/dashboard?hub=1' },

  /* ── an event (the couple) ────────────────────────────────────────────────────────────────────────── */
  // HOME holds every service page since More left the bar (`customer-menu.ts`: Home `alsoMatch` /studio).
  [`${E}/studio/*`]: { home: E },
  [`${E}/studio/papic/*`]: { home: E },
  [`${E}/studio/panood/*`]: { home: E },
  [`${E}/studio/about/[addon]`]: { home: E },
  // The after-day Papic recap belongs with the event's photos (audit ⚠, kept).
  [`${E}/studio/papic/recap`]: { home: `${E}/memories` },
  // Its doorway is Galleries (2026-09-30), which the Memories tab lights (audit ⚠, kept).
  [`${E}/studio/photo-delivery`]: { home: `${E}/galleries` },
  // HUB holds the old /website family and Post Event (`customer-menu.ts`: Hub `matchPrefix` /website,
  // `alsoMatch` /story). `/website` itself is a redirect to the Hub (audit ❌ ×4, fixed).
  [`${E}/website/*`]: { home: `${E}/launch` },
  [`${E}/story`]: { home: `${E}/launch` },
  [`${E}/studio/guest-columns`]: { home: `${E}/launch` },
  // The living hero is opened from the hero photo page — its real door (audit ⚠, kept).
  [`${E}/website/living-hero`]: { home: `${E}/website/hero-photo`, label: 'Hero photo' },
  // SUPPLIERS lights every /vendors page; `/vendors/[vendorId]` is a redirect stub.
  [`${E}/vendors/[vendorId]/*`]: { home: `${E}/vendors` },
  [`${E}/vendors/packages/[bookingId]`]: { home: `${E}/vendors` },
  [`${E}/details/field/[row]`]: { home: `${E}/details`, label: 'Event details' },
  // 🗂 R4 (owner 2026-10-27/28, "GUESTS = LIST · MAP · SEATS · MARCH"): the seat plan is Guests › Seats — `/seating`
  // forwards there, so its pages (the entrance chart, the walkthrough videos, the 3D room's own page) go back to it.
  [`${E}/seating/*`]: { home: `${E}/guests?gview=seats`, label: 'Seats' },

  /* ── a guest of an event — back to THAT event's hub, never the marketing front page ─────────────── */
  '/[slug]/**': { home: '/[slug]' },
  '/papic/guest': { home: '/[slug]' },
  '/papic/decorate': { home: '/[slug]' },
  '/join/[eventId]': { home: '/[slug]' },
  '/join/[eventId]/connect/confirm': { home: '/join/[eventId]', label: 'Join' },
  // Everyone's photos is opened from the guest's own camera page (audit ⚠, kept).
  '/papic/pool': { home: '/papic/me/[token]', label: 'My photos' },

  /* ── public ──────────────────────────────────────────────────────────────────────────────────────── */
  // A supplier's shop page goes back to WHERE THE VISIT CAME FROM — Discover, the marketplace, an event's Suppliers, a
  // saved supplier — read from the arrival (`?src=` / a checked `?event=`). Was a fixed `/explore` (the 28 Oct audit ❌
  // "goes to the front page" fixed one arrival and broke the rest — owner 2026-11-07: "back to suppliers? it went to a
  // wrong shell"). With no arrival it says "See more suppliers" → /explore, never "Back".
  // 2026-11-12 ("DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED"): that door is now ALSO the top-left ‹ for everyone,
  // returning in place; cold, it is "home" — Discover signed out, Home signed in (`shopTopBack`).
  '/v/[slug]': { none: 'computed', by: 'lib/shop-back.ts' },
  // 📖 An Ultra shop's own page for one event (2026-11-14, SIMPLER SUPPLIER PLANS item 8) goes back to that shop.
  '/v/[slug]/story/[eventSlug]': { home: '/v/[slug]', label: 'the shop' },
  // 🎟 The host's own event page draws NO back — an invited guest sees nothing from Setnayan — EXCEPT for a visitor
  // Discover's event card sent (`?via=discover`, read in the browser only): one ‹ Discover (2026-11-12, "DISCOVER WITH
  // SUPPLIERS — PROTOTYPE APPROVED", answer 3). Per visit, so computed. (Its sub-pages keep `/[slug]/**` below.)
  '/[slug]': { none: 'computed', by: 'lib/discover-way-back.ts' },
  '/suppliers/[event]/[category]': { home: '/suppliers' },
  '/tl/*': { home: '/' },
  // L6 (R8): the API reference retired with API keys — the address forwards to the dashboard.
  // Each works out its back per visit — who sent you (`lib/pay-back-link.ts`, `lib/proposal-back.ts`).
  '/pay/[reference]': { none: 'computed', by: 'lib/pay-back-link.ts' },
  '/proposals/[publicId]': { none: 'computed', by: 'lib/proposal-back.ts' },
  // 💬 An event group chat is opened by a host, the coordinator, a guest and a supplier alike — its ‹ goes to THAT
  // person's Chats (or a guest's events), worked out per visit (`groupChatBack`); "+ New group" back to the event's Chats.
  '/samahan/chat/[threadId]': { none: 'computed', by: 'lib/chat-groups.ts' },
  '/samahan/chat/new': { none: 'computed', by: 'lib/chat-groups.ts' },
  // One-link pages sent by email or QR — nothing behind them.
  '/receipts/[receiptId]': { none: 'token' },
  '/receipts/order/[orderId]': { none: 'token' },
  // The supplier-payment receipt is opened from the hosts' chat with that supplier: its ‹ goes back to THAT chat,
  // which only the payment's own row names — worked out per visit by the page.
  '/receipts/payment/[paymentId]': { none: 'computed', by: 'app/receipts/payment/[paymentId]/page.tsx' },
  '/vendor-invite/[slug]': { none: 'token' },
  '/vendor/fit/[ref]': { none: 'token' },
  '/demo-capture/[slug]': { none: 'token' },
  // Full-screen outputs with their own exit.
  '/panood/control/[eventId]': { none: 'own-exit' },
  '/panood/program/[eventId]': { none: 'own-exit' },
  '/wall/[eventId]': { none: 'own-exit' },
  '/dev/**': { none: 'lab' },
  // A sample guest's Hub is opened from the sample event's own page (owner 2026-11-02, the sample event).
  '/sample/hub/[guestKey]': { home: '/sample', label: 'The sample' },

  /* ── the supplier ────────────────────────────────────────────────────────────────────────────────── */
  // A booking fee is paid from the plan page (audit ✅).
  '/vendor-dashboard/booking-fees': { home: '/vendor-dashboard/subscription', label: 'Plan' },
  // One fee goes back to the list of fees (supplier pages set two, 21 Nov 2026: "Back to booking fees").
  '/vendor-dashboard/booking-fees/[orderId]': { home: '/vendor-dashboard/booking-fees', label: 'Booking fees' },
  // Clients and Messages became folds of Customers; both old rooms are redirect stubs (audit ❌ ×2, fixed).
  '/vendor-dashboard/clients/[eventId]': { home: '/vendor-dashboard/customers' },
  // 🚪 One part of "Their event" (2026-11-21) — its ✕ Close goes back to the supplier's chat with the hosts.
  '/vendor-dashboard/clients/[eventId]/their-event/[part]': { home: '/vendor-dashboard/clients/[eventId]' },
  // A supplier's chat is ONE EVENT's chat. ‹ returns IN PLACE to whichever list opened it (Chats or Customers › Events —
  // `ReturnInPlace`, chat-back.tsx); a deep link with nothing behind it goes to Chats, the supplier's full-screen inbox
  // (owner 2026-11-06: "Why is it still jumping to customer events"). `/vendor-dashboard/messages` itself needs no line:
  // its URL parent is Today.
  '/vendor-dashboard/messages/[threadId]': { home: '/vendor-dashboard/messages', label: 'Chats' },
  '/vendor-dashboard/contracts/*': { home: CUSTOMERS_CONTRACTS, label: 'Contracts' },
  // 🏷 A card's maker and editor go back to the Service cards tab (five tabs, owner 1 Dec 2026 — `/services` is a page
  // again, no longer a redirect into the Shop).
  '/vendor-dashboard/services/*': { home: '/vendor-dashboard/services', label: 'Service cards' },
  // …and a new card of a kind named in the address (`/services/new/[category]`), two steps down (screenshot fixes, 2 Dec 2026).
  '/vendor-dashboard/services/new/[category]': { home: '/vendor-dashboard/services', label: 'Service cards' },
  // A request's ‹ is the list it sits in (final check B18 — the pinned row kept the old "‹ Your requests" link's place).
  '/vendor-dashboard/services/requests/[requestId]': { home: '/vendor-dashboard/services/requests', label: 'Your requests' },
  '/vendor-dashboard/on-the-day/live/[eventId]': { home: '/vendor-dashboard/on-the-day' },
  // THE ONE BUILD (8 Nov 2026): the Event Hub room left the bar — it lives under a picked client, so ‹ goes to Clients;
  // the inspiration library is Portfolio's (spec A1 F-registry: it lights Portfolio, so ‹ goes there too).
  '/vendor-dashboard/on-the-day': { home: '/vendor-dashboard/customers' },
  '/vendor-dashboard/moodboard-library': { home: '/vendor-dashboard/collections' },
  // 🧰 THE TOOL PAGES (owner-approved redraw v3, 21 Nov 2026 — `supplier_tools_redraw_v3_fable.html`): each pinned row's
  // ‹ is the drawing's "‹ Shop" — their doors are Shop ⚙'s shelves (What couples see · Working with others · Protection).
  // My lines' only door is an opened client's Script tab, so its ‹ is Clients'.
  '/vendor-dashboard/attributes': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/repertoire': { home: '/vendor-dashboard/shop' },
  // 🛍 A Store item's ‹ is the Store (its shelf is one more link under the pinned row).
  '/vendor-dashboard/shop/store/[shelf]/[item]': { home: '/vendor-dashboard/shop/store' },
  '/vendor-dashboard/recommendations': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/creators': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/theft-watch': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/disputes': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/track-record': { home: '/vendor-dashboard/shop/business' },
  // 🔳 My QRs is Promote's first part now (five tabs, 1 Dec 2026); `/shop/qrs` itself only forwards there.
  '/vendor-dashboard/shop/qrs/[code]': { home: '/vendor-dashboard/shop/promote' },
  '/vendor-dashboard/activities': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/manpower': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/lines': { home: '/vendor-dashboard/customers' },
  // 🛏 Rooms & seating opens from Shop › Makers › Specialized tools (owner 2026-11-18), so ‹ goes back to the Shop.
  '/vendor-dashboard/spaces': { home: '/vendor-dashboard/shop' },
  // Partnerships opens from Shop ⚙'s Working with others shelf: ‹ goes to the Shop (final check B18 — the pinned row
  // it gained). 🏷 Bundles (Packages) open from the Service cards ⚙ (five tabs, 1 Dec 2026): ‹ goes to Service cards.
  '/vendor-dashboard/partnerships': { home: '/vendor-dashboard/shop' },
  '/vendor-dashboard/packages': { home: '/vendor-dashboard/services', label: 'Service cards' },

  /* ── admin ───────────────────────────────────────────────────────────────────────────────────────── */
  // Both sit in the Root map menu (`admin-nav-groups.tsx` key `ugat`, hub `/admin/ugat`) (audit ❌ ×2).
  '/admin/integrations': { home: '/admin/ugat' },
  '/admin/secrets': { home: '/admin/ugat' },
  // The old lists are tabs now; their routes are redirect stubs (audit ✅ for the first three).
  '/admin/compliance/data-sheet': { home: '/admin/business#compliance', label: 'Business & compliance' },
  // Its URL parent `/admin/settings` is no page since consolidation Phase 3 (8 Dec 2026); the list forwards it here.
  '/admin/settings/payment-methods': { home: '/admin/business', label: 'Business & compliance' },
  '/admin/events/[eventId]': { home: ADMIN_ACCOUNTS('events'), label: 'Events' },
  '/admin/vendors/[vendorProfileId]': { home: ADMIN_ACCOUNTS('vendors'), label: 'Shops' },
  '/admin/users/[userId]': { home: ADMIN_ACCOUNTS('users'), label: 'Users' },
  '/admin/venues/*': { home: ADMIN_ACCOUNTS('venues'), label: 'Venues' },
  '/admin/demo-vendors/inquiries': { home: ADMIN_ACCOUNTS('demo-vendors'), label: 'Demo shops' },
  '/admin/discount-codes/**': { home: '/admin/studio?tab=discount-codes', label: 'Discount codes' },
};

/**
 * Pages whose back link points at THEMSELVES on purpose: an in-page step back from a sub-view to the list,
 * same URL, client state (the press is `preventDefault`-ed; the href is the no-JS fallback).
 */
export const IN_PAGE_BACKS: Readonly<Record<string, string>> = {
  '/dashboard/profile':
    'Phone Settings: "‹ Settings" closes the open group and shows the list again (settings-shell.tsx)',
};

/**
 * Pages that still render but that today's menus no longer use — never a home. (Redirect stubs are found by
 * the guard itself; these are the ones that still draw a page.)
 */
export const RETIRED_PAGES: Readonly<Record<string, string>> = {
  '/dashboard/samahan': 'Groups moved into People (Home › People › Groups, `/dashboard?seg=people&view=samahan`)',
};

const segs = (p: string) => p.split('/').filter(Boolean);

/** How well a `HOMES` key matches a route: -1 = no match, higher = more specific. */
function matchScore(key: string, route: string): number {
  if (key === route) return 10_000;
  const k = segs(key);
  const r = segs(route);
  const last = k[k.length - 1];
  if (last !== '*' && last !== '**') return -1;
  const base = k.slice(0, -1);
  if (last === '*' ? r.length !== base.length + 1 : r.length <= base.length) return -1;
  for (let i = 0; i < base.length; i += 1) if (base[i] !== r[i]) return -1;
  return base.length * 10 + (last === '*' ? 1 : 0);
}

function toHome(e: Entry): PageHome {
  if ('none' in e) return { kind: 'none', reason: e.none, ...(e.by ? { by: e.by } : {}) };
  return { kind: 'home', home: e.home, label: e.label ?? LABELS[e.home] ?? 'Back' };
}

/** The URL parent of a route pattern (`/a/b` → `/a`, `/a` → `/`). */
export function parentRoute(route: string): string {
  const s = segs(route);
  return s.length <= 1 ? '/' : `/${s.slice(0, -1).join('/')}`;
}

/** Where a page's back link goes — or why it draws none. */
export function pageHome(route: string): PageHome {
  const full = FULL_SCREEN_TABS[route];
  if (full) return { kind: 'home', home: full, label: LABELS[full] ?? 'Back' };
  if (ROOTS.has(route)) return { kind: 'none', reason: 'bar-root' };
  let best: Entry | null = null;
  let bestScore = -1;
  for (const [key, entry] of Object.entries(HOMES)) {
    const s = matchScore(key, route);
    if (s > bestScore) {
      bestScore = s;
      best = entry;
    }
  }
  if (best) return toHome(best);
  if (segs(route).at(-1) === '[token]') return { kind: 'none', reason: 'token' };
  const parent = parentRoute(route);
  return { kind: 'home', home: parent, label: LABELS[parent] ?? 'Back' };
}

/**
 * A home pattern with its `[params]` filled in. Throws on a missing param — a back link that cannot be
 * built is a bug in the page, never a link to `/undefined`.
 */
export function fillRoute(pattern: string, params: Readonly<Record<string, string>> = {}): string {
  return pattern.replace(/\[([^\]]+)\]/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined || v === '') throw new Error(`page-home: no value for [${name}] in ${pattern}`);
    return encodeURIComponent(v);
  });
}

/** The back link's href and label for a page, or null where the map says it draws none. */
export function pageBackLink(
  route: string,
  params: Readonly<Record<string, string>> = {},
): { href: string; label: string } | null {
  const h = pageHome(route);
  if (h.kind === 'none') return null;
  return { href: fillRoute(h.home, params), label: h.label };
}
