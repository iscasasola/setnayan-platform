'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatCount } from '@/lib/format-number';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';

/** How many of the guest's own shots the Home row shows before "See all" (owner-approved drawing, 1 Dec 2026: "one
 *  row of four"). */
export const SHOTS_IN_THE_ROW = 4;

/**
 * 📸 "YOUR SHOTS" AS ONE ROW, WITH "SEE ALL" (owner 1 Dec 2026, "Build all" on walkthrough 5 · item 1: *"The guest's
 * shots become one row of four, with 'See all 14', under the countdown"*). Before the day the shots sit on the guest's
 * Home, and fourteen selfies used to fill the whole first screen. Now one row; "See all" opens the rest in place, and
 * "Show fewer" folds them back. A press that only changes this section, so no address and no sheet.
 *
 * "See all N" says N only when every shot is here (`tiles.length >= total`); a read that holds fewer says how many it
 * shows instead — the button never promises photos it cannot open. With `older` (26 Dec 2026) every shot can be opened
 * from here, a page at a time, so it says the whole number again. Fewer than five shots: no button, the count.
 * The tiles are the server's (`YourShotsGallery`), each the shipped `YourShotTile`.
 */
export function YourShotsStrip({ tiles, total, older = null }: { tiles: { id: string; node: ReactNode }[]; total: number; older?: ReactNode }) {
  const [all, setAll] = useState(false);
  const row = useRef<HTMLUListElement>(null);
  // The house reveal-on-open: the rest of the row glides into view when "See all" opens it.
  const intend = useRevealOnOpen(all, () => ({ head: row.current }));
  const more = tiles.length > SHOTS_IN_THE_ROW;
  const shown = all ? tiles : tiles.slice(0, SHOTS_IN_THE_ROW);
  const seeAll = older || tiles.length >= total ? `See all ${formatCount(total)}` : `See your newest ${formatCount(tiles.length)}`;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="sn-eye text-ink/70">Your shots</p>
        {more ? (
          <button
            type="button"
            data-your-shots-all=""
            aria-expanded={all}
            onClick={() => {
              intend();
              setAll((v) => !v);
            }}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4"
          >
            {all ? 'Show fewer' : seeAll}
            <ChevronRight aria-hidden className={all ? 'h-4 w-4 -rotate-90' : 'h-4 w-4'} strokeWidth={1.75} />
          </button>
        ) : (
          <p className="text-sm text-ink/70">{formatCount(total)}</p>
        )}
      </div>
      <ul ref={row} data-your-shots-row="" className="grid grid-cols-4 gap-1.5">
        {shown.map((t) => (
          <li key={t.id} className="aspect-square overflow-hidden rounded-lg bg-ink/5">
            {t.node}
          </li>
        ))}
        {all ? older : null}
      </ul>
    </>
  );
}
