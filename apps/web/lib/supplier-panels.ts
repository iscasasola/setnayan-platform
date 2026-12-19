/**
 * 🗂 THE SUPPLIER CONSOLE'S PANELS (owner 6 Dec 2026, "build the supplier panels too"; the event dashboard's twin is
 * `lib/event-panels.ts`, PR #8833).
 *
 * Every page behind the five tabs (Today · Clients · Service cards · Shop · Portfolio) that Fable's part 2 prototype
 * (#8813, `_src/proto/sup-*.mjs`) draws as a `sheet` or a `rise` opens ON TOP of the tab it was tapped from and closes
 * back to it at the same scroll. The page is the shipped page itself: the tab's own address carries it as
 * `?panel=<address>` and the console's `@rise` slot mounts the page's own module (`supplier-panel-pages.ts`, a static
 * import map), so every button, form, number and save works as it does on its own address and no route is added
 * (Vercel caps a deployment at 2048 routes; the event preview of a5fc2806b went over, 6 Dec). A press on any existing
 * link to such a page opens it on top (`SupplierPanelDoors`). A hard load of the page's own address (a notification,
 * an email, a typed URL) draws the whole page, as it always did. The few pages that write their own address
 * (`via: 'address'`) keep an intercept folder, `@rise/(.)<route>`.
 *
 *   · `sheet` — the shared `Sheet` (`app/_components/sheet.tsx`): half height on a phone, a drawer from 701.
 *   · `rise`  — the shared `RiseScreen` through `RiseRoute`: the full tool, full screen.
 *
 * The key is the address under `/vendor-dashboard/` exactly as the folder names it. The title is the page's own name
 * (its `metadata.title`), in the house words (`docs/brand.md`). No door, row or switcher is added: a panel opens from
 * the doors the console already draws.
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
export type SupplierPanelKind = 'sheet' | 'rise';
/** `query` (default): opened by the tab's `?panel=`. `address`: the page writes its own address (a GET form to its own
 *  path, a `router.replace` to itself), so it keeps an intercept folder and the address it writes stays its own. */
export type SupplierPanelVia = 'query' | 'address';
export type SupplierPanel = { kind: SupplierPanelKind; title: string; via?: SupplierPanelVia };

export const SUPPLIER_PANELS = {
  // ── Today (the top bar's bell) ─────────────────────────────────────────
  notifications: { kind: 'sheet', title: 'Notifications' },
  // ── Clients (⚙ › Money; a client's record) ─────────────────────────────
  'booking-fees': { kind: 'sheet', title: 'Booking fees' },
  'booking-fees/[orderId]': { kind: 'sheet', title: 'Booking fee' },
  'contracts/new': { kind: 'sheet', title: 'Upload a contract' },
  'contracts/[contractId]': { kind: 'sheet', title: 'Contract' },
  disputes: { kind: 'sheet', title: 'Disputes' },
  // ── Service cards (⚙ and the card maker) ───────────────────────────────
  attributes: { kind: 'sheet', title: 'Attributes' },
  // A new bundle's first save writes the bundle's own address (`package-editor.tsx` `router.replace`).
  packages: { kind: 'sheet', title: 'Bundles', via: 'address' },
  'packages/[packageId]': { kind: 'rise', title: 'Bundle', via: 'address' },
  // ── Shop ───────────────────────────────────────────────────────────────
  // 🖥 FULL SCREEN, LIKE SETTINGS (owner 15 Dec 2026: *"Toolkit going as a pop up. does not give the right interface for
  // the toolkit."* · *"Business, Promote, Toolkit, Badges should be like settings with a full screen interface"* ·
  // *"with an exit on the upper left"*). The Shop's four tiles beside Plan and Settings open the way those two do: the
  // whole screen (`rise`, RiseScreen — its exit is the first thing in its head, the upper left), never the half sheet /
  // the 440 px drawer they were given on 6 Dec (#8833's twin, c431ed968a). The Toolkit's shelves and widget pages are the
  // same screen one step in. 🔒 app/vendor-dashboard/shop/the-shop-tiles-open-full-screen.test.ts
  'shop/business': { kind: 'rise', title: 'Business' },
  'shop/promote': { kind: 'rise', title: 'Promote' },
  'shop/store': { kind: 'rise', title: 'Toolkit' },
  'shop/store/[shelf]': { kind: 'rise', title: 'Toolkit' },
  'shop/store/[shelf]/[item]': { kind: 'rise', title: 'Toolkit' },
  'shop/badges': { kind: 'rise', title: 'Badges' },
  'shop/qrs/[code]': { kind: 'rise', title: 'Your shop’s QR' },
  'deep-search': { kind: 'sheet', title: 'Deep Search' },
  // Shop › More tools
  spaces: { kind: 'sheet', title: 'Spaces' },
  // Its reach filter is a GET form to its own path (`creators-tools.tsx`).
  creators: { kind: 'sheet', title: 'Creators', via: 'address' },
  partnerships: { kind: 'sheet', title: 'Partnerships' },
  recommendations: { kind: 'sheet', title: 'Recommend' },
  repertoire: { kind: 'sheet', title: 'Repertoire' },
  activities: { kind: 'sheet', title: 'Your segments' },
  lines: { kind: 'sheet', title: 'Lines you say' },
  // ── Portfolio ──────────────────────────────────────────────────────────
  'collections/albums': { kind: 'rise', title: 'All albums' },
  'moodboard-library': { kind: 'sheet', title: 'Moodboard library' },
} as const satisfies Record<string, SupplierPanel>;

export type SupplierPanelKey = keyof typeof SUPPLIER_PANELS;

/**
 * Pages that already rose over the console before this table (build-sessions/RISE-AUDIT-2026-11-13.md § H and final
 * check B8), each with its own risen layout and its own guard. They are reused as they are, never framed twice. Where
 * the part 2 prototype draws one as a sheet (Settings, Team, Plan, Track record, Theft Watch, Your details) the owner's
 * walk decides; until then each keeps the screen it was approved with.
 */
export const SUPPLIER_PANELS_ALREADY_RISEN: Readonly<Record<string, string>> = {
  profile: 'Your details · the avatar sheet’s row (`@rise/(.)profile/layout.tsx`).',
  settings: 'Settings · the avatar sheet’s row (`@rise/(.)settings/layout.tsx`).',
  subscription: 'Plan · the Shop’s Plan row (`@rise/(.)subscription/layout.tsx`).',
  team: 'Team · the avatar sheet’s row (`@rise/(.)team/layout.tsx`).',
  'theft-watch': 'Theft Watch · a Shop tool (`@rise/(.)theft-watch/layout.tsx`).',
  'track-record': 'Track record · a Shop row (`@rise/(.)track-record/layout.tsx`).',
  website: 'Your page · the Shop’s page editor (`@rise/(.)website/layout.tsx`).',
  'services/[serviceId]': 'A service card’s maker · a Service cards row (`the-maker-rises.test.ts`).',
  'services/new': 'A new service card · Service cards’ Add (`the-maker-rises.test.ts`).',
};

/**
 * Pages the prototype draws as a `sheet` or a `rise` that do NOT open on top, each with the reason. The guard holds
 * that every one is named here, never silently dropped.
 */
export const SUPPLIER_PANELS_LEFT_AS_THEY_ARE: Readonly<Record<string, string>> = {
  messages:
    'Chats carries its own `@client` slot (the picked client drawn over the list, `messages/layout.tsx`); inside a panel that slot is lost and a client row would load a whole page instead of opening over the list.',
  'messages/[threadId]': 'The prototype draws an open chat as a page of its own (`kind: page`), the full-screen thread.',
  'clients/[eventId]':
    'A client’s record already opens over the Clients list and over Chats through their own `@client` slots (`customers/layout.tsx`, `messages/layout.tsx`); a second frame would draw it twice.',
  'clients/[eventId]/their-event/[part]':
    'Each part of a client’s event draws its own whose-event line that closes back to the chat (`their-event-line.tsx`); inside a panel it would carry two ways out. The same holds for the seat plan, mood board, cocktail area, production sheet, challenge photos and From your camera beside it.',
  'on-the-day':
    'The Hub is drawn inside a client’s record already (`clients/[eventId]/_pages/hub.tsx`); its own address is the whole Hub, a page of its own.',
  'open-shop':
    'Opening a second shop is a sign-up flow outside the console (`app/open-shop`), and the shipped photo menu has no door to it; the prototype asks whether to add one (notes, question 4), so no door is added.',
  contracts: 'A forwarding address (to Clients › Contracts); a redirect inside a panel leaves an empty sheet.',
  'payment-options': 'A forwarding address (to Your details › Getting paid); a redirect inside a panel leaves an empty sheet.',
  verify: 'A forwarding address (to Your details › Papers); a redirect inside a panel leaves an empty sheet.',
  help: 'A forwarding address (to Settings › Help); a redirect inside a panel leaves an empty sheet.',
  proposals: 'A forwarding address (to Clients › Quotes); a redirect inside a panel leaves an empty sheet.',
  earnings: 'A forwarding address (to Clients › Money); a redirect inside a panel leaves an empty sheet.',
  'shop/qrs': 'A forwarding address (to My QRs on Promote); a redirect inside a panel leaves an empty sheet.',
  'on-the-day/live/[eventId]':
    'The day’s live Hub forwards back to the Hub on every day but the event’s own (`?live=not-yet`); a redirect inside a panel leaves an empty screen. Its Papic capture beside it forwards the same way.',
  'services/their-work':
    'The controller ruled on 25 Nov that only the card maker rises and the services pages beside it load as their own (`services/the-maker-rises.test.ts`). The part 2 prototype draws Their work as a sheet; the controller decides which wins.',
  'services/requests':
    'Your requests and one request, the same 25 Nov ruling as Their work (`services/the-maker-rises.test.ts`); the prototype draws them as sheets, the controller decides.',
};

/** The search parameter that names the open panel on a tab's address. */
export const SUPPLIER_PANEL_PARAM = 'panel';
const BASE = '/vendor-dashboard/';
const SEG = /^\[(\w+)\]$/;

/** The keys opened by query (pure). */
export function supplierQueryKeys(): SupplierPanelKey[] {
  return (Object.keys(SUPPLIER_PANELS) as SupplierPanelKey[]).filter((k) => (SUPPLIER_PANELS[k] as SupplierPanel).via !== 'address');
}

/** Whether `rel` (an address under the console) is this key's page; its params (pure). */
function matchKey(key: string, rel: string): Record<string, string> | null {
  const want = key.split('/');
  const have = rel.replace(/^\/+|\/+$/g, '').split('/');
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (const [i, w] of want.entries()) {
    const h = have[i] ?? '';
    const name = SEG.exec(w)?.[1];
    if (name) {
      if (!h) return null;
      params[name] = decodeURIComponent(h);
    } else if (w !== h) return null;
  }
  return params;
}

/** The panel a pressed link opens, or null (pure). `value` is what goes in `?panel=`: the address under the console. */
export function supplierPanelForPath(pathname: string, search: string): { key: SupplierPanelKey; value: string } | null {
  if (!pathname.startsWith(BASE)) return null;
  const rel = pathname.slice(BASE.length);
  for (const key of supplierQueryKeys()) if (matchKey(key, rel)) return { key, value: `${rel}${search}` };
  return null;
}

/** The open panel named by a tab's `?panel=` (pure): its key, its page's params and its page's own search. */
export function readSupplierPanel(
  value: string | string[] | undefined,
): { key: SupplierPanelKey; params: Record<string, string>; search: Record<string, string> } | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const [path = '', query = ''] = raw.split('?');
  for (const key of supplierQueryKeys()) {
    const params = matchKey(key, path);
    if (params) return { key, params, search: Object.fromEntries(new URLSearchParams(query)) };
  }
  return null;
}

/** The tab's address with a panel open on it, keeping the tab's own query (pure). */
export function supplierPanelHref(tabPath: string, tabSearch: string, value: string): string {
  const q = new URLSearchParams(tabSearch);
  q.set(SUPPLIER_PANEL_PARAM, value);
  return `${tabPath}?${q.toString()}`;
}

/** The `data-*` name a panel carries (RiseRoute's `data`, the Sheet body's `data-event-panel`) — one per key. */
export function supplierPanelData(key: SupplierPanelKey): string {
  return `supplier-panel-${key.replace(/[[\]]/g, '').replace(/\//g, '-')}`;
}

/**
 * 🖥 The Shop's four tiles that open full screen, like Settings (owner 15 Dec 2026, *"Business, Promote, Toolkit, Badges
 * should be like settings with a full screen interface"*) — each tile's own panel.
 */
export const SHOP_FULL_SCREEN_TILES = {
  business: 'shop/business',
  promote: 'shop/promote',
  toolkit: 'shop/store',
  badges: 'shop/badges',
} as const satisfies Record<string, SupplierPanelKey>;

/** Whether this panel is one of the four full-screen tiles or a page inside one (pure). */
export function supplierPanelIsShopFullScreen(key: SupplierPanelKey): boolean {
  const tiles: readonly string[] = Object.values(SHOP_FULL_SCREEN_TILES);
  return SUPPLIER_PANELS[key].kind === 'rise' && tiles.some((tile) => key === tile || key.startsWith(`${tile}/`));
}

/**
 * 🧰 The name a panel's head wears (pure). A Toolkit shelf that lives on another tile (19 Dec 2026, the six-tile audit:
 * graphs are Business's, QR designs Promote's) is named for THAT tile — "Graphs" over "Business", never over "Toolkit".
 */
const SHELF_PANEL_TITLE: Readonly<Record<string, string>> = { graphs: 'Business', qr: 'Promote' };
export function supplierPanelTitle(key: SupplierPanelKey, params: Readonly<Record<string, string>> = {}): string {
  const shelf = key === 'shop/store/[shelf]' || key === 'shop/store/[shelf]/[item]' ? params.shelf : undefined;
  return (shelf && SHELF_PANEL_TITLE[shelf]) || SUPPLIER_PANELS[key].title;
}

/** Whether this panel is a page one step INSIDE a full-screen tile (a Toolkit shelf, a widget's page): its head wears the
 *  page's own name and ‹ in ✕'s place (pure). */
export function supplierPanelStepsIn(key: SupplierPanelKey): boolean {
  const tiles: readonly string[] = Object.values(SHOP_FULL_SCREEN_TILES);
  return supplierPanelIsShopFullScreen(key) && !tiles.includes(key);
}
