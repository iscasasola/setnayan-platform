/** The rail's one level more for an event — the rule and its guard are in `lib/rail-sub-rows.ts`. */
import { routes } from '@/lib/routes';
import { guestsViewHref } from '@/lib/guests-views';
import type { EventStudioRow } from '@/lib/customer-menu';
import { RAIL_SUB_MAX, type RailSubRow } from '@/lib/rail-sub-rows';
import { SUPPLIERS_MODE_LABEL, SUPPLIERS_MODE_TAB } from '@/lib/suppliers-shell';

// ── An event ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EventSubCtx = {
  /** Only an explicit false drops the seat plan (the bar's own gate). */
  seatingEnabled?: boolean;
  /** The event's products — Mood Board and Logo Maker are Hub rows only when the event has them. */
  studioRows?: ReadonlyArray<EventStudioRow>;
  /** After the day the Suppliers tab itself opens Build (`customer-menu.ts`), so Build is not a row under it. */
  phase?: string | null;
};

export function eventRailSubRows(eventId: string, ctx: EventSubCtx = {}): Record<string, RailSubRow[]> {
  const d = routes.dashboard;
  const has = (key: string) => (ctx.studioRows ?? []).some((r) => r.key === key);
  const guests: RailSubRow[] = [
    { key: 'invite', label: 'Invite', href: `${d.guests.index(eventId)}/invite`, icon: 'Send' },
    { key: 'confirm', label: 'Confirm', href: d.guests.claims(eventId), icon: 'CircleCheck' },
    ...(ctx.seatingEnabled === false ? [] : [{ key: 'seats', label: 'Seat plan', href: guestsViewHref(eventId, 'seats'), icon: 'LayoutGrid' } satisfies RailSubRow]),
    { key: 'dayof', label: 'Day-of check-in', href: d.guests.checkin(eventId), icon: 'QrCode' },
    { key: 'qr', label: 'Event QR', href: d.eventQr(eventId), icon: 'QrCode' },
  ];
  const hub: RailSubRow[] = [
    { key: 'eventhub', label: 'Event Hub', href: routes.siteEditor.detail(eventId), icon: 'Globe' },
    ...(has('mood-board') ? [{ key: 'mood', label: 'Mood Board', href: d.addOns.moodBoard.index(eventId), icon: 'Palette' } satisfies RailSubRow] : []),
    ...(has('palogo') ? [{ key: 'logo', label: 'Logo Maker', href: d.monogram(eventId), icon: 'Type' } satisfies RailSubRow] : []),
  ];
  return {
    home: [
      { key: 'schedule', label: 'Schedule', href: d.schedule(eventId), icon: 'CalendarClock' },
      { key: 'budget', label: 'Budget', href: d.budget(eventId), icon: 'Wallet' },
    ],
    guests: guests.slice(0, RAIL_SUB_MAX),
    // 🛒 Suppliers = the Suppliers page's own steps (owner 2 Dec 2026: *"it should the be the find build and book"*):
    // Find · Build (where picks are compared) · Book — its `?tab=` modes (`SUPPLIERS_MODE_TAB`, words from
    // `SUPPLIERS_MODE_LABEL`) — then Chats with each supplier. Build is not a row after the day: the tab opens it.
    // The Budget and the Schedule stay Today's (owner: *"budget planner and scheduler is already safely separated"*).
    explore: [
      { key: 'find', label: SUPPLIERS_MODE_LABEL.find, href: `${d.vendors.index(eventId)}?tab=${SUPPLIERS_MODE_TAB.find}`, icon: 'Search' },
      ...(ctx.phase === 'after' ? [] : [{ key: 'build', label: SUPPLIERS_MODE_LABEL.build, href: `${d.vendors.index(eventId)}?tab=${SUPPLIERS_MODE_TAB.build}`, icon: 'ShoppingCart' } satisfies RailSubRow]),
      { key: 'book', label: SUPPLIERS_MODE_LABEL.booked, href: `${d.vendors.index(eventId)}?tab=${SUPPLIERS_MODE_TAB.booked}`, icon: 'CircleCheck' },
      { key: 'chats', label: 'Chats', href: d.messages.index(eventId), icon: 'MessageSquare' },
    ],
    launch: hub,
    // Memories' albums are one page; its own picker chooses.
    memories: [],
  };
}
