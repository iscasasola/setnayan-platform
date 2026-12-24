/**
 * 🗂 THE EVENT DASHBOARD'S PANELS (owner 6 Dec 2026, *"Yes real app preview"*; consolidation audit § 9, brief
 * `NEXT_BUILD_event_dashboard_preview.md`).
 *
 * Every page behind the five tabs (Today · Guests · Suppliers · Hub · Memories) that the site map places as a `sheet`
 * or a `rise` opens ON TOP of the tab it was tapped from and closes back to it. The page is the shipped page itself:
 * `app/dashboard/[eventId]/@panel/(.)<route>/page.tsx` re-exports it, so every button, form, number and save works as
 * it does on its own address. A hard load of the address (a notification, an email, a typed URL) is not intercepted
 * and draws the whole page, as it always did.
 *
 *   · `sheet` — the shared `Sheet` (`app/_components/sheet.tsx`): half height on a phone, a drawer from 701.
 *   · `rise`  — the shared `RiseScreen` through `RiseRoute`: the full tool, full screen.
 *
 * The key is the address under `/dashboard/[eventId]/` exactly as the folder names it (`(...)` marks an address
 * outside the event, intercepted from the event's slot). The title is the page's own name (its `metadata.title` or
 * masthead), in the house words (`docs/brand.md`).
 * 🔒 app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts
 */
import { NIKAH_NAME } from '@/lib/nikah-essentials';

export type EventPanelKind = 'sheet' | 'rise';
/**
 * How a panel opens. Default `query`: the tab's own address with `?panel=<address>` (no route of its own: Vercel caps a
 * deployment at 2048 routes, and an intercept folder costs one — the preview of a5fc2806b went over, 6 Dec). `address`:
 * the five pages that write their own address (`history.replaceState`, `router.replace` with their own query) keep an
 * intercept folder, so the address they write is still theirs (`@panel/(.)<route>`).
 */
export type EventPanelVia = 'query' | 'address';
export type EventPanel = { kind: EventPanelKind; title: string; via?: EventPanelVia };

export const EVENT_PANELS = {
  // ── Today ─────────────────────────────────────────────────────────────
  // Budget and Schedule open on top from Today's facts (Fable's part 1, #8813 `host-today.mjs`: `kind: 'rise'`; the
  // controller, 6 Dec: the prototype is newer than the site map's `view` rows and wins).
  budget: { kind: 'rise', title: 'Budget' },
  schedule: { kind: 'rise', title: 'Schedule', via: 'address' },
  'find-date': { kind: 'sheet', title: 'Find your date' },
  'date-selection': { kind: 'rise', title: 'Pick your date' },
  activity: { kind: 'sheet', title: 'Activity' },
  clearance: { kind: 'sheet', title: 'Close out the day' },
  documents: { kind: 'sheet', title: 'Documents' },
  // The `merge` rows (owner D-M7): sections of Documents — its section heads open them in the same panel.
  contracts: { kind: 'sheet', title: 'Supplier contracts' },
  paperwork: { kind: 'sheet', title: 'Paperwork' },
  orders: { kind: 'sheet', title: 'Orders' },
  nikah: { kind: 'sheet', title: NIKAH_NAME },
  refer: { kind: 'sheet', title: 'Refer a couple' },
  // ── Guests ────────────────────────────────────────────────────────────
  // People ("Who is here") and Sponsors are rows of Guests that open on top (part 1 `host-guests.mjs`: `kind: 'sheet'`).
  people: { kind: 'sheet', title: 'Who is here' },
  sponsors: { kind: 'sheet', title: 'Sponsors', via: 'address' },
  'guests/invite': { kind: 'sheet', title: 'Invite guests' },
  'guests/claims': { kind: 'sheet', title: 'Requests' },
  'guests/souvenirs': { kind: 'sheet', title: 'Souvenir table' },
  'guests/tea-ceremony': { kind: 'sheet', title: 'Tea ceremony serving order' },
  'access-requests': { kind: 'sheet', title: 'Access requests' },
  'event-qr': { kind: 'sheet', title: 'Event QR' },
  'guests/checkin': { kind: 'rise', title: 'Check-in desk' },
  'guests/import': { kind: 'rise', title: 'Import guests' },
  'seating/walkthrough': { kind: 'rise', title: 'Walkthrough videos' },
  // ── Suppliers ─────────────────────────────────────────────────────────
  'vendors/categories': { kind: 'sheet', title: 'Find a supplier', via: 'address' },
  'contracts/[contractId]': { kind: 'sheet', title: 'Contract' },
  disputes: { kind: 'sheet', title: 'Disputes' },
  'vendors/[vendorId]/review': { kind: 'sheet', title: 'Leave a review' },
  'vendors/packages/[bookingId]': { kind: 'sheet', title: 'Package' },
  '(...)proposals/[publicId]': { kind: 'sheet', title: 'Quote' },
  'vendors/[vendorId]/workspace': { kind: 'rise', title: 'Supplier workspace', via: 'address' },
  // ── Chat, on the top bar ──────────────────────────────────────────────
  'studio/playlist': { kind: 'rise', title: 'Playlist' },
  // ── Hub ───────────────────────────────────────────────────────────────
  invitation: { kind: 'rise', title: 'Invitations' },
  story: { kind: 'rise', title: 'Story Maker', via: 'address' },
  'studio/save-the-date': { kind: 'rise', title: 'Save the Date' },
  'website/living-hero': { kind: 'rise', title: 'Living hero' },
  'website/stories': { kind: 'sheet', title: 'Stories about your day' },
  // ── Hub › Tools ───────────────────────────────────────────────────────
  monogram: { kind: 'rise', title: 'Logo Maker' },
  'studio/mood-board': { kind: 'rise', title: 'Mood Board' },
  'website/our-story': { kind: 'sheet', title: 'Our Love Story' },
  pabuya: { kind: 'sheet', title: 'E-Gifts' },
  'studio/website-pro': { kind: 'sheet', title: 'Event services' },
  'studio/about/[addon]': { kind: 'sheet', title: 'About this service' },
  'orders/[orderId]': { kind: 'sheet', title: 'Order' },
  'studio/live-studio-control': { kind: 'sheet', title: 'Live Watch' },
  // ── Memories ──────────────────────────────────────────────────────────
  'alaala/assignments': { kind: 'sheet', title: 'Story Assignments' },
  'memories/download-all': { kind: 'sheet', title: 'Download all' },
  'studio/photo-delivery': { kind: 'sheet', title: 'Photo Delivery' },
  'studio/papic/crew': { kind: 'sheet', title: 'One code for everyone' },
  'studio/papic/moderation': { kind: 'sheet', title: 'Photo moderation' },
  'studio/papic/recap': { kind: 'sheet', title: 'Papic recap' },
  live: { kind: 'rise', title: 'Memory lane' },
  'memories/thank-you': { kind: 'rise', title: 'Thank-You Video' },
} as const satisfies Record<string, EventPanel>;

export type EventPanelKey = keyof typeof EVENT_PANELS;

/**
 * Pages the site map places as `sheet` or `rise` that do NOT open on top, each with the reason (the brief: "if a page
 * cannot open on top without rewriting it, leave it as it is and list it"). The guard holds that every one is named
 * here or in `EVENT_PANELS`, never silently dropped.
 */
export const EVENT_PANELS_LEFT_AS_THEY_ARE: Readonly<Record<string, string>> = {
  hosts:
    "For the couple and every helper who holds the guest list, Hosts IS the guest list: the page redirects to Guests (`hosts/page.tsx`), and a redirect from inside an intercepted panel leaves an empty sheet. Only a helper without the guest list reads it, as its own page.",
  details:
    "For the couple the address already opens Event settings as a sheet on Today (the page's own redirect, the record moved there); a redirect from inside an intercepted panel leaves an empty sheet. A helper keeps the read-only record as its own page.",
  prints:
    "Prints is the Hub editor itself (`prints/page.tsx` draws `LaunchHubPage`), already full screen over the event with its own ‹; a risen screen around it is only covered by it.",
  'guests/send':
    'The send run is already its own full-screen step over the guest list (`send-run.tsx`, a fixed layer with its own ✕ and Done); inside a sheet it only covers the sheet.',
  'details/field/[row]':
    "A row's field already opens in place over the record through the record's own `@field` slot; a second slot for it inside a panel would rewrite that page.",
  'messages/[threadId]':
    'Chat is already the full-screen takeover on a phone with the list beside it from 701 (`messages/[threadId]/layout.tsx`); lifting it out of that layout would lose the list beside the thread.',
  'panood/control/[eventId]':
    "Its address is outside the event and repeats `[eventId]`; an intercept under `/dashboard/[eventId]/` cannot hold a second `[eventId]` without renaming the route.",
};

/** The `data-*` name a panel carries (RiseRoute's `data`, the Sheet body's `data-event-panel`) — one per key. */
export function eventPanelData(key: EventPanelKey): string {
  return `event-panel-${key.replace(/^\(\.\.\.\)/, '').replace(/[[\]]/g, '').replace(/\//g, '-')}`;
}

/** The search parameter that names the open panel on a tab's address. */
export const EVENT_PANEL_PARAM = 'panel';

const SEG = /^\[(\w+)\]$/;

/** The keys opened by query, with their dynamic segments (pure). */
function queryKeys(): EventPanelKey[] {
  return (Object.keys(EVENT_PANELS) as EventPanelKey[]).filter((k) => (EVENT_PANELS[k] as EventPanel).via !== 'address');
}

/** Whether `rel` (an address under the event, or an absolute one for a `(...)` key) is this key's page; its params. */
function matchKey(key: string, rel: string): Record<string, string> | null {
  const pattern = key.startsWith('(...)') ? key.slice('(...)'.length) : key;
  const want = pattern.split('/');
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

/**
 * The panel a pressed link opens, or null (pure — `every-panel-is-the-shipped-page.test.ts`). Only pages opened by
 * query: an `address` panel is caught by its own intercept. `value` is what goes in `?panel=`: the address under the
 * event (`guests/invite`, `orders/<id>?x=1`), or the absolute address for a page outside it (`/proposals/<id>`).
 */
export function eventPanelForPath(pathname: string, search: string, eventId: string): { key: EventPanelKey; value: string } | null {
  const base = `/dashboard/${eventId}/`;
  const inside = pathname.startsWith(base);
  const rel = inside ? pathname.slice(base.length) : pathname;
  for (const key of queryKeys()) {
    if (key.startsWith('(...)') === inside) continue;
    if (matchKey(key, rel)) return { key, value: `${inside ? rel : pathname}${search}` };
  }
  return null;
}

/**
 * Whether this address is one of the `address` panels' own (Schedule, Sponsors, Story Maker, Find a supplier, a supplier's
 * workspace). A soft step to such an address, a `?panel=` on it included, is caught by its intercept, which draws that page
 * again and never the panel: "Report a problem" on a paid booking did nothing (walk, 24 Dec 2026). A link pressed there
 * goes to the page itself.
 */
export function onAddressPanel(pathname: string, eventId: string): boolean {
  const base = `/dashboard/${eventId}/`;
  if (!pathname.startsWith(base)) return false;
  const rel = pathname.slice(base.length);
  return (Object.keys(EVENT_PANELS) as EventPanelKey[]).some((k) => (EVENT_PANELS[k] as EventPanel).via === 'address' && matchKey(k, rel) !== null);
}

/** The open panel named by a tab's `?panel=` (pure): its key, its page's params and its page's own search. */
export function readEventPanel(
  value: string | string[] | undefined,
  eventId: string,
): { key: EventPanelKey; params: Record<string, string>; search: Record<string, string> } | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const [path = '', query = ''] = raw.split('?');
  const inside = !path.startsWith('/');
  for (const key of queryKeys()) {
    if (key.startsWith('(...)') === inside) continue;
    const params = matchKey(key, path);
    if (params) return { key, params: { eventId, ...params }, search: Object.fromEntries(new URLSearchParams(query)) };
  }
  return null;
}

/** The tab's address with a panel open on it, keeping the tab's own query (pure). */
export function eventPanelHref(tabPath: string, tabSearch: string, value: string): string {
  const q = new URLSearchParams(tabSearch);
  q.set(EVENT_PANEL_PARAM, value);
  return `${tabPath}?${q.toString()}`;
}
