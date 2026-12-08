import Link from 'next/link';
import type { ReactNode } from 'react';
import { Armchair, ChevronRight, Gift } from 'lucide-react';
import { DirectionsMenu } from '@/app/_components/nav-links';
import { DAY_ROW_TILE } from '@/app/_components/get-directions';
import { venueSearchQuery, type EventVenue } from '@/lib/event-venues';
import { routes } from '@/lib/routes';
import { DaySeatRetry } from './day-seat-retry';

/**
 * 🧭 MY SEAT · DIRECTIONS · E-GIFTS — one row of three equal tiles, straight under the ticket on Live, at every
 * moment of the day (owner, 8 Dec 2026: *"E Gifts and Where am i seated and get directions are something they need
 * to interact with immediately. so this is something we want them easy to find."*; the day template, PR #8894 PLAN
 * §2). It does not move and it does not drop.
 *
 *   My seat     → the find-seat room (`routes.guest.findSeat`) — only when this guest has a table, or the seat read
 *                 failed (then the tile says so and retries: "Seat didn't load · tap to retry").
 *   Directions  → the one Get directions sheet, for the venue where things are happening now (`dayVenuesNow`).
 *   E-Gifts     → the gift page (`doorways.pabuya`), only when the couple accepts gifts — or, when the ways to give
 *                 could not be read, "E-Gifts didn't load · tap to retry" (#8907 review 1).
 *
 * A tile whose data is not set is absent and the rest share the row; none of the three → no row. Every end is a
 * shipped page or sheet: nothing here reads anything (the page's one batched read hands every fact in).
 */
export type DayQuickRowFacts = {
  slug: string;
  /** The guest's table as the ticket prints it, or null. */
  table: string | null;
  /** The seat read failed (never "no table"). */
  seatUnreadable: boolean;
  /** The venue where things are happening now, or null. */
  venue: EventVenue | null;
  /** The E-Gifts page, or null when the couple takes none. */
  eGiftsHref: string | null;
  /** The ways to give could not be read (never "no gifts") — #8907 review 1. */
  eGiftsUnreadable?: boolean;
};

/** Which tiles the row draws, in order — pure, so the guard reads the decision. */
export function dayQuickRowTiles(f: Omit<DayQuickRowFacts, 'slug'>): Array<'seat' | 'seat-failed' | 'directions' | 'gifts' | 'gifts-failed'> {
  const out: Array<'seat' | 'seat-failed' | 'directions' | 'gifts' | 'gifts-failed'> = [];
  if (f.table?.trim()) out.push('seat');
  else if (f.seatUnreadable) out.push('seat-failed');
  const v = f.venue;
  if (v && (venueSearchQuery(v) || (v.latitude != null && v.longitude != null))) out.push('directions');
  if (f.eGiftsHref) out.push('gifts');
  else if (f.eGiftsUnreadable) out.push('gifts-failed');
  return out;
}

export function DayQuickRow(facts: DayQuickRowFacts) {
  const tiles = dayQuickRowTiles(facts);
  if (tiles.length === 0) return null;
  return (
    <nav aria-label="My seat, directions and E-Gifts" data-day-quick-row="" className="grid auto-cols-fr grid-flow-col gap-2">
      {tiles.map((t) =>
        t === 'seat' ? (
          <Link key={t} href={routes.guest.findSeat(facts.slug)} data-day-row="seat" className={DAY_ROW_TILE}>
            <Armchair aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.9} />
            <span className="truncate">My seat</span>
          </Link>
        ) : t === 'seat-failed' ? (
          <DaySeatRetry key={t} />
        ) : t === 'directions' && facts.venue ? (
          <div key={t} data-day-row="directions" className="flex min-w-0 flex-1 basis-0 [&>div]:flex [&>div]:min-w-0 [&>div]:flex-1">
            <DirectionsMenu venue={facts.venue} look="tile" />
          </div>
        ) : t === 'gifts' && facts.eGiftsHref ? (
          <Link key={t} href={facts.eGiftsHref} data-day-row="gifts" className={DAY_ROW_TILE}>
            <Gift aria-hidden className="h-5 w-5 shrink-0" strokeWidth={1.9} />
            <span className="truncate">E-Gifts</span>
          </Link>
        ) : t === 'gifts-failed' ? (
          <DaySeatRetry key={t} which="gifts" />
        ) : null,
      )}
    </nav>
  );
}

/**
 * 🚪 A ONE-LINE DOOR TO A SHIPPED PAGE (the day template): an icon, a word, a line under it and a chevron — the link
 * twin of Live's Sheet doors (`day-doors.tsx`). Used for Details' "Make your avatar" beside What to wear, and Live's
 * "What to wear" before the start.
 */
export function DayLinkDoor({
  href,
  icon,
  title,
  line = null,
  door,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  line?: string | null;
  door: string;
}) {
  return (
    <Link
      href={href}
      data-day-door={door}
      className="flex min-h-14 w-full items-center gap-3 border-b border-ink/12 py-3 text-left transition-transform duration-sn-micro active:scale-[.99]"
    >
      <span aria-hidden className="shrink-0 text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sn-xl font-semibold text-ink">{title}</span>
        {line ? <span className="block truncate text-sn-lg text-ink/70">{line}</span> : null}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.9} />
    </Link>
  );
}
