import { Ghost, Screen, Sk } from '@/components/skeletons';

/**
 * Memories' own boundary, so a tap on the fifth tab does not borrow the event Home's loading screen.
 *
 * 👻 MEMORIES WHILE IT READS (Phase 8 · Host 2, board `build-sessions/phase8-layouts-2026-12-08/layout-photo-gallery.html`,
 * "Memories · Loading" at 375 and 1440, light and dark: "Ghost: “Papic”, “credits left” and the button words show at
 * once. The grid is grey tiles, 3 across. Today the skeleton draws list rows." Rule F1: "the loading state mirrors the
 * loaded page: a grid of grey tiles where a grid loads.")
 *
 * It draws the page's own order (`event-memories-gallery.tsx`) in its stage (`data-memories-stage`'s column):
 *   · the Papic block on top: "Papic" and "credits left" at once, the figure and the state line grey, the two buttons
 *     as outlined pills carrying their words ("Add photos", "Get more credits"), nothing pressable;
 *   · the top row: the album pick's "All", the count grey, the ⚙ place grey;
 *   · the grid, edge to edge like `MemoriesGridFrame` (it cancels the layout's gutter): square grey tiles, 3 across on a
 *     phone and 6 from 1024 (`lib/gallery-zoom.ts` PHONE_DEFAULT · DESK_DEFAULT).
 * 🔒 app/dashboard/[eventId]/memories/memories-waits-on-its-own-ghost.test.ts
 */
const BUTTON_WORDS = ['Add photos', 'Get more credits'] as const;

export default function Loading() {
  return (
    <div className="tab:mx-auto tab:w-full tab:max-w-3xl lg:max-w-none" data-memories-ghost="">
      <Screen label="Loading your memories" className="space-y-3 pb-24">
        {/* 📷 The Papic block. */}
        <div className="sn-frame space-y-3" data-memories-ghost-papic="">
          <Ghost known="Papic" textClassName="text-sn-xl font-semibold text-ink" />
          <Sk className="h-3.5 w-48 max-w-full rounded" />
          <div className="flex items-baseline gap-2">
            <Sk className="h-6 w-14 rounded" />
            <Ghost known="credits left" textClassName="text-sn-md text-ink/70" />
          </div>
          <div className="flex flex-wrap gap-2" aria-hidden>
            {BUTTON_WORDS.map((word) => (
              <span
                key={word}
                className="inline-flex h-10 items-center rounded-full border border-[color:var(--sn-line)] px-4 text-sn-base font-medium text-ink/60"
              >
                {word}
              </span>
            ))}
          </div>
        </div>

        {/* The top row: Albums ▾ (it opens on All) · the count · ⚙. */}
        <div className="flex min-h-12 items-center gap-2" data-memories-ghost-top="">
          <Ghost known="All" textClassName="min-w-0 text-sn-base font-medium text-ink" />
          <span className="flex min-w-0 flex-1 justify-center">
            <Sk className="h-3.5 w-24 rounded" />
          </span>
          <Sk className="h-10 w-10 shrink-0 rounded-full" />
        </div>

        {/* The grid, edge to edge: square tiles, 3 across, 6 from 1024. */}
        <div className="-mx-4 grid grid-cols-3 gap-0.5 sm:-mx-6 lg:-mx-8 lg:grid-cols-6" aria-hidden data-memories-ghost-grid="">
          {Array.from({ length: 12 }).map((_, i) => (
            <Sk key={i} className="aspect-square w-full !rounded-none" />
          ))}
        </div>
      </Screen>
    </div>
  );
}
