import { PROGRAM_UNREADABLE_LINE } from '@/lib/day-moment';
import { SeatReloadButton } from './seat-reload-button';

/**
 * 📋 THE PROGRAM COULD NOT BE READ (#8907 reviews 1 and 2) — said where the program stands, with a Reload that re-runs
 * the page's reads and keeps the reader where they are. ONE line for every place the program is drawn: the day's
 * first screen (where Now · Next stands), the Invitation's Details › Schedule, and the anonymous day page. A failed
 * read never reads as "nothing planned".
 */
export function ProgramUnreadableLine() {
  return (
    <p
      data-program-unreadable=""
      className="flex flex-wrap items-center justify-center gap-x-2 rounded-2xl bg-ink/5 px-4 py-3 text-center text-sn-lg text-ink/70"
    >
      <span>{PROGRAM_UNREADABLE_LINE}</span>
      <SeatReloadButton />
    </p>
  );
}
