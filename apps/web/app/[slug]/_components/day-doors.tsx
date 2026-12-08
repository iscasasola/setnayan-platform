'use client';

import { useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Music, UtensilsCrossed } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/app/_components/sheet';
import type { MenuMoment } from '@/lib/print-pieces';
import { SongRequestCard } from './song-request-card';

/**
 * 🚪 THE DAY'S ONE-LINE DOORS ON LIVE (the day template, owner-approved 8 Dec 2026; PR #8894 PLAN §2–§3): a quiet row
 * with an icon, a word and a line under it, that opens the shipped piece in the app's one Sheet — so Live stays short.
 *
 *   SongDoor  "Ask the band for a song" → the shipped song card (`SongRequestCard`), its own words and states.
 *   MenuDoor  "Now serving · Dinner" (only while a course is on) → that course, and a door to the whole menu on Details.
 */
function DoorRow({
  icon,
  title,
  line,
  onOpen,
  id,
  door,
}: {
  icon: ReactNode;
  title: string;
  line?: string | null;
  onOpen: () => void;
  id?: string;
  door: string;
}) {
  return (
    <button
      type="button"
      id={id}
      onClick={onOpen}
      aria-haspopup="dialog"
      data-day-door={door}
      className="flex min-h-14 w-full scroll-mt-24 items-center gap-3 border-b border-ink/12 py-3 text-left transition-transform duration-sn-micro active:scale-[.99]"
    >
      <span aria-hidden className="shrink-0 text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sn-xl font-semibold text-ink">{title}</span>
        {line ? <span className="block truncate text-sn-lg text-ink/70">{line}</span> : null}
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.9} />
    </button>
  );
}

export const SONG_DOOR_WORDS = { title: 'Ask the band for a song' } as const;

/** 🎵 The song card, behind a one-line door. `#song-request` stays the door's anchor, so every old link still lands. */
export function SongDoor({ paused }: { paused: boolean }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  return (
    <>
      <DoorRow
        door="song"
        id="song-request"
        icon={<Music className="h-5 w-5" strokeWidth={1.9} />}
        title={SONG_DOOR_WORDS.title}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <div className="px-4 pb-6 pt-2">
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {SONG_DOOR_WORDS.title}
          </h2>
          <SongRequestCard paused={paused} bare />
        </div>
      </Sheet>
    </>
  );
}

/** "Lechon, kare-kare and 3 more" — the course's first two dishes and how many follow. */
export function dishesLine(dishes: readonly string[]): string | null {
  if (dishes.length === 0) return null;
  if (dishes.length <= 2) return dishes.join(dishes.length === 2 ? ' and ' : '');
  return `${dishes[0]}, ${dishes[1]} and ${dishes.length - 2} more`;
}

/** 🍽 The course being served, behind a one-line door; the whole menu stays on Details (`detailsHref`). */
export function MenuDoor({ course, detailsHref }: { course: MenuMoment; detailsHref: string }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const title = course.title ? `Now serving · ${course.title}` : 'Now serving';
  return (
    <>
      <DoorRow
        door="menu"
        icon={<UtensilsCrossed className="h-5 w-5" strokeWidth={1.9} />}
        title={title}
        line={dishesLine(course.dishes)}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <div className="space-y-3 px-4 pb-6 pt-2">
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {title}
          </h2>
          <ul className="space-y-1 text-sn-lg text-ink">
            {course.dishes.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <Link href={detailsHref} onClick={() => setOpen(false)} className="inline-flex min-h-[44px] items-center text-sn-lg font-semibold text-ink underline underline-offset-4">
            See the whole menu
          </Link>
        </div>
      </Sheet>
    </>
  );
}

/** "Try again" for a day piece whose read failed: re-runs the page's reads on the server, keeping the guest's place. */
export function DayTryAgain() {
  const router = useRouter();
  const retry = () => {
    // one-render: keep (retry) — the guest's Try again on a read that failed; no write came before it.
    router.refresh();
  };
  return (
    <button type="button" onClick={retry} className="inline-flex min-h-[44px] items-center text-sn-lg font-semibold text-ink underline underline-offset-4">
      Try again
    </button>
  );
}
