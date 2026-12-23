/**
 * admin-tabs.ts — every admin route, and the ONE tab it belongs to.
 *
 * ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
 * Owner, 2026-10-28 (DECISION_LOG "ADMIN DESIGN APPROVED — FIVE TABS, EACH ONE
 * PAGE"): the admin becomes five tabs — Work · Money · People · Catalogue ·
 * Insights — plus the avatar menu for running admin itself (Team & permissions ·
 * Admin log · Secrets & integrations · Email delivery). The decision names its
 * own first build step: "a reviewed map of all admin routes → tab (redirect
 * stubs marked) + a CI guard failing any new admin page without a tab." This is
 * that map. It changes NO navigation and NO screen — the five-tab shell reads it
 * in the next step.
 *
 * ── WHAT IS AND IS NOT HAND-WRITTEN ─────────────────────────────────────────
 * The INVENTORY of admin pages is a fact of the filesystem and is never typed
 * here as a source of truth: `every-admin-page-has-a-tab.test.ts` walks
 * `app/admin/**\/page.tsx` and refuses any page this list does not name, any
 * entry naming a page that does not exist, and any stub whose recorded target
 * disagrees with the file or lands somewhere that is not a live page. Only the
 * TAB is hand-written, because which tab a page lives under is a product
 * decision, not a fact. (The same split `lib/admin-map/scan-admin-routes.ts`
 * makes for the ⌘K palette: the existence of a page is scanned; the words for it
 * are curated.)
 *
 * ── HOW TO READ AN ENTRY ────────────────────────────────────────────────────
 *   route   the folder's URL, dynamic segments kept as written on disk
 *           (`/admin/users/[userId]`) — a detail page has a home tab too.
 *   tab     where it lives in the five-tab admin.
 *   stubTo  set ONLY for a redirect stub (a page that renders nothing and just
 *           forwards). The value is exactly what the file forwards to. A stub's
 *           tab is the tab of the CONTENT it names, which can differ from the tab
 *           of the page it forwards to: `/admin/referrals` forwards into Studio
 *           (Catalogue) but referrals are Money.
 *   note    why, where the placement is not obvious or moved from the planning
 *           chat's first guess.
 *
 * `retire` is a holding tab, not a destination: the route keeps working today
 * (`/admin/more` IS the live More tab) and is removed only after the five tabs
 * have replaced what it does. Nothing here deletes anything.
 */

export const ADMIN_TABS = [
  'work',
  'money',
  'people',
  'catalogue',
  'insights',
  'avatar',
  'retire',
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number];

export type AdminTabEntry = {
  route: string;
  tab: AdminTab;
  /** Redirect stubs only: the exact address the file forwards to. */
  stubTo?: string;
  /** `retire` entries only: when it goes. Today: after the five-tab shell ships. */
  retire?: 'later';
  note?: string;
};

export const ADMIN_TAB_MAP: readonly AdminTabEntry[] = [
  // 📋 Consolidation Phase 3 (8 Dec 2026): the 36 admin redirect stubs (/admin/users, /admin/settings, /admin/insights …)
  // left with their pages — `lib/legacy-redirects.ts` (or a merged page's `adminMergedForward`) answers each old address
  // now, so a page that is no page has no tab (the same as `/admin/more`, 6 Dec 2026).
  // ── WORK — things waiting on an admin: confirm, review, reply, decide ──────
  { route: '/admin', tab: 'work', note: 'Today — the admin home; becomes the Work tab.' },
  { route: '/admin/work', tab: 'work' },
  { route: '/admin/approvals', tab: 'work' },
  { route: '/admin/disputes', tab: 'work' },
  { route: '/admin/completions', tab: 'work' },
  { route: '/admin/pax-changes', tab: 'work' },
  { route: '/admin/force-majeure', tab: 'work' },
  { route: '/admin/force-majeure/[flagId]', tab: 'work' },
  { route: '/admin/reviews', tab: 'work' },
  { route: '/admin/fraud', tab: 'work' },
  { route: '/admin/integrity-watch', tab: 'work' },
  { route: '/admin/user-reports', tab: 'work', note: 'Reports.' },
  { route: '/admin/chat-flags', tab: 'work', note: 'Flagged chats.' },
  { route: '/admin/repost-watch', tab: 'work' },
  { route: '/admin/account-deletions', tab: 'work', note: 'A queue of deletion requests.' },
  { route: '/admin/event-deletions', tab: 'work', note: 'A queue of event removals.' },
  { route: '/admin/help', tab: 'work', note: 'Help inbox.' },
  { route: '/admin/help/guides', tab: 'work', note: 'The team’s Help: team guides, and the No answer yet list (13 Nov 2026).' },
  { route: '/admin/editorial-review', tab: 'work' },
  { route: '/admin/editorial-review/[editorialId]', tab: 'work' },
  { route: '/admin/verify', tab: 'work', note: 'From suppliers: documents to check.' },
  { route: '/admin/verification-docs', tab: 'work', note: 'From suppliers: documents to check.' },
  { route: '/admin/vendor-partnerships', tab: 'work', note: 'From suppliers: partnership checks.' },
  { route: '/admin/corrections', tab: 'work', note: 'From suppliers: profile change requests.' },
  {
    route: '/admin/demo-vendors/inquiries',
    tab: 'work',
    note: 'Messages: couples wrote to a demo supplier and the team replies as it.',
  },
  { route: '/admin/demo-vendors/inquiries/[threadId]', tab: 'work' },
  {
    route: '/admin/pakanta',
    tab: 'work',
    note: 'MOVED from Catalogue: it is the songwriting + delivery queue for paid orders, not catalogue set-up.',
  },

  // ── MONEY — what came in, what is owed, what goes out ──────────────────────
  { route: '/admin/money', tab: 'money', note: 'Today the Money landing.' },
  {
    route: '/admin/payments',
    tab: 'money',
    note: 'To confirm + received. Work surfaces its to-confirm rows; the ledger itself is Money.',
  },
  { route: '/admin/payments/supplier-refunds', tab: 'money', note: 'Read only — refunds suppliers recorded giving their clients (Build 2).' },
  { route: '/admin/receipts', tab: 'money' },
  { route: '/admin/subscriptions', tab: 'money' },
  { route: '/admin/booking-fees', tab: 'money' },
  { route: '/admin/payouts', tab: 'money' },
  { route: '/admin/payment-options', tab: 'money', note: 'Money ⚙ — our receiving accounts.' },
  { route: '/admin/settings/payment-methods', tab: 'money' },
  { route: '/admin/launch-offer', tab: 'money', note: 'Money ⚙.' },
  { route: '/admin/discount-codes/new', tab: 'money' },
  { route: '/admin/discount-codes/[id]/edit', tab: 'money' },

  // ── PEOPLE — one search of people, shops and events ───────────────────────
  { route: '/admin/accounts', tab: 'people', note: 'People & shops — users · suppliers · events · venues · demo suppliers.' },
  { route: '/admin/users/[userId]', tab: 'people' },
  { route: '/admin/vendors/[vendorProfileId]', tab: 'people', note: 'A shop — opens over the page.' },
  { route: '/admin/vendors/[vendorProfileId]/edit', tab: 'people' },
  { route: '/admin/vendors/[vendorProfileId]/plan', tab: 'people' },
  { route: '/admin/vendors/[vendorProfileId]/team', tab: 'people' },
  { route: '/admin/events/[eventId]', tab: 'people' },
  { route: '/admin/venues/new', tab: 'people' },
  { route: '/admin/venues/[id]', tab: 'people' },
  { route: '/admin/founder-seats', tab: 'people', note: 'People ⚙.' },
  { route: '/admin/gifts', tab: 'people', note: 'Gifts & comps to people and shops.' },

  // ── CATALOGUE — what the app offers, and how it looks ─────────────────────
  { route: '/admin/catalogue', tab: 'catalogue', note: 'The Catalogue tab’s Home — the shared tab landing (admin reorg v7).' },
  { route: '/admin/colours', tab: 'catalogue', note: 'How the app looks — its colours by job (owner 2026-11-12).' },
  {
    route: '/admin/categories',
    tab: 'catalogue',
    note: 'The four-level taxonomy, event types and Hub tools all live on this one page.',
  },
  {
    route: '/admin/categories/requests',
    tab: 'catalogue',
    note: 'Service requests — what suppliers asked us to add, and the one Decision that moves their cards (2026-11-13).',
  },
  { route: '/admin/categories/requests/[requestId]', tab: 'catalogue' },
  { route: '/admin/pricing', tab: 'catalogue', note: 'The price list.' },
  { route: '/admin/budget-planner', tab: 'catalogue' },
  {
    route: '/admin/vendor-recommendations',
    tab: 'catalogue',
    note: 'What each kind of supplier is offered to recommend — a catalogue map, not money.',
  },
  { route: '/admin/articles', tab: 'catalogue', note: 'The Articles desk: held comments, reports and every article (owner 8 Dec 2026).' },
  { route: '/admin/studio', tab: 'catalogue', note: 'Templates & media; several of its tabs are mapped elsewhere by content.' },
  { route: '/admin/hub-music', tab: 'catalogue' },
  { route: '/admin/background-videos', tab: 'catalogue', note: 'Design kit › Backgrounds extends this.' },
  { route: '/admin/website-media', tab: 'catalogue' },

  // ── INSIGHTS — numbers, read-only ─────────────────────────────────────────
  { route: '/admin/app-performance', tab: 'insights' },
  { route: '/admin/demand', tab: 'insights' },
  { route: '/admin/papic-storage', tab: 'insights', note: 'Costs — a read-only storage readout.' },
  { route: '/admin/ugat', tab: 'insights' },
  { route: '/admin/ugat/map', tab: 'insights' },

  // ── AVATAR — running admin itself ─────────────────────────────────────────
  { route: '/admin/team', tab: 'avatar', note: 'Team & permissions — areas × levels (2026-11-13).' },
  { route: '/admin/admin-log', tab: 'avatar', note: 'Admin log — every act, by person · area · day (2026-11-13).' },
  { route: '/admin/secrets', tab: 'avatar', note: 'Maintenance & integrations.' },
  { route: '/admin/ask', tab: 'avatar', note: 'What can I ask? — the ask box cheat sheet + its A4 download (Focus | Full, 14 Nov).' },
  { route: '/admin/integrations', tab: 'avatar', note: 'Maintenance & integrations.' },
  {
    route: '/admin/live-studio-channels',
    tab: 'avatar',
    note: 'Maintenance & integrations — the Setnayan-owned YouTube channel pool and its Google grants.',
  },
  {
    route: '/admin/email-delivery',
    tab: 'avatar',
    note: 'Email delivery — the Resend facts, the delivery log, the digest, push and the bell (2026-11-14).',
  },
  {
    route: '/admin/switches',
    tab: 'avatar',
    note: 'Switches — every for-everyone setting, each flip behind a confirm (2026-11-14).',
  },
  {
    route: '/admin/business',
    tab: 'avatar',
    note: 'Business & compliance — identity, brand icon, loader, Sentry, the RA 10173 facts (2026-11-14).',
  },
  { route: '/admin/data-privacy', tab: 'avatar', note: 'Follows npc-readiness, which forwards here.' },
  { route: '/admin/compliance/data-sheet', tab: 'avatar' },
  {
    route: '/admin/search-memory',
    tab: 'avatar',
    note: "What the admin's own search box has learned — it teaches admin, it is not catalogue search.",
  },

  // ── RETIRE — keeps working until the five tabs replace it ────────────────
  // (`/admin/more` left 6 Dec 2026: its page is gone; the middleware forwards it to Work · All — lib/admin/admin-pages.ts.)
  {
    route: '/admin/directory',
    tab: 'retire',
    retire: 'later',
    note: 'A phone-only card landing mirroring the People & shops menu group — the same job as /admin/more; People becomes one page.',
  },
];

/** The tab for a route, or `null` when the map does not name it. */
export function adminTabFor(route: string): AdminTab | null {
  return ADMIN_TAB_MAP.find((e) => e.route === route)?.tab ?? null;
}
