/** The rail's one level more for an event — the rule and its guard are in `lib/rail-sub-rows.ts`. */
import { routes } from '@/lib/routes';
import { guestsViewHref } from '@/lib/guests-views';
import type { EventStudioRow } from '@/lib/customer-menu';
import { RAIL_SUB_MAX, type RailSubRow } from '@/lib/rail-sub-rows';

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
    // 🛒 NO ROWS UNDER SUPPLIERS (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02` D1: "The rail shows no rows
    // under Suppliers" — it replaces 2 Dec's Find · Build · Book · Chats). The page is Find and My list side by side on a
    // computer; Chats is the top bar's own door. The Budget and the Schedule stay Today's.
    explore: [],
    launch: hub,
    // Memories' albums are one page; its own picker chooses.
    memories: [],
  };
}
