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
import { NIKAH_NAME } from '@/lib/home-first-screen';

export type EventPanelKind = 'sheet' | 'rise';
export type EventPanel = { kind: EventPanelKind; title: string };

export const EVENT_PANELS = {
  // ── Today ─────────────────────────────────────────────────────────────
  // Budget and Schedule open on top from Today's facts (Fable's part 1, #8813 `host-today.mjs`: `kind: 'rise'`; the
  // controller, 6 Dec: the prototype is newer than the site map's `view` rows and wins).
  budget: { kind: 'rise', title: 'Budget' },
  schedule: { kind: 'rise', title: 'Schedule' },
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
  sponsors: { kind: 'sheet', title: 'Sponsors' },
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
  'vendors/categories': { kind: 'sheet', title: 'Find a supplier' },
  'contracts/[contractId]': { kind: 'sheet', title: 'Contract' },
  disputes: { kind: 'sheet', title: 'Disputes' },
  'vendors/[vendorId]/review': { kind: 'sheet', title: 'Leave a review' },
  'vendors/packages/[bookingId]': { kind: 'sheet', title: 'Package' },
  '(...)proposals/[publicId]': { kind: 'sheet', title: 'Quote' },
  'vendors/[vendorId]/workspace': { kind: 'rise', title: 'Supplier workspace' },
  // ── Chat, on the top bar ──────────────────────────────────────────────
  'studio/playlist': { kind: 'rise', title: 'Playlist' },
  // ── Hub ───────────────────────────────────────────────────────────────
  invitation: { kind: 'rise', title: 'Invitations' },
  story: { kind: 'rise', title: 'Story Maker' },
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
