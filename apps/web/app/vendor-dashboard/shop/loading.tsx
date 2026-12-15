import { Award, BarChart3, Crown, Megaphone, Puzzle, Settings } from 'lucide-react';
import { Ghost, Screen, Sk, SkCircle } from '@/components/skeletons';

/**
 * /vendor-dashboard/shop — the Shop tab's face, while it reads (Phase 8 · Supplier 1, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html` § "Supplier · Shop tab", Loading frame:
 * "NEW (look): its own Ghost. Today it flashes Today's list.").
 *
 * Before this file the nearest boundary was `vendor-dashboard/loading.tsx`, so a tap on Shop drew Today's date, title
 * and five rows, then jumped to the face. It draws exactly what `ShopFace` (`_components/shop-cover.tsx`) draws, in its
 * column, and nothing else:
 *   · the one frame: the cover band, the round logo over its edge, the name, the seal, "what · where · since", About;
 *   · the three numbers in their frame — the WORDS are known (they never change), the numbers are grey;
 *   · the View my page + Share row, as grey buttons (a loading screen has nothing to press);
 *   · the six tools — their icons and words are fixed, so they show at once (👻 Ghost: the known shows as itself).
 *
 * The sub-pages under Shop (Business · My QRs › a code · Badges · Promote · Toolkit) each carry their own loading file,
 * so none of them inherits this face. 🔒 app/vendor-dashboard/shop/the-shop-tab-waits-on-its-own-ghost.test.ts
 */
const NUMBER_WORDS = ['Views this week', 'Inquiries this week', 'Cards live'] as const;
const TOOLS = [
  { icon: BarChart3, word: 'Business' },
  { icon: Megaphone, word: 'Promote' },
  { icon: Puzzle, word: 'Toolkit' },
  { icon: Award, word: 'Badges' },
  { icon: Crown, word: 'Plan' },
  { icon: Settings, word: 'Settings' },
] as const;

export default function ShopTabLoading() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-32 pt-3" data-shop-ghost="">
      <Screen label="Loading your shop" className="space-y-3">
        {/* 🖼 The page, as couples see it. */}
        <div className="sn-frame sn-frame-flush" data-shop-ghost-page="">
          <Sk className="h-36 w-full !rounded-none" />
          <div className="space-y-2 px-4 pb-4">
            <div className="-mt-10 flex">
              <SkCircle size="h-20 w-20 ring-4 ring-[color:var(--m-paper)]" />
            </div>
            <Sk className="h-8 w-56 max-w-full rounded-md" />
            <Sk className="h-4 w-32 rounded" />
            <Sk className="h-4 w-48 max-w-full rounded" />
            <Sk className="h-4 w-11/12 rounded" />
          </div>
        </div>

        {/* 🔢 The three numbers: the words are known, the numbers are not. */}
        <div className="sn-frame sn-frame-flush grid grid-cols-3 divide-x divide-[color:var(--m-line)]" data-shop-ghost-numbers="">
          {NUMBER_WORDS.map((word) => (
            <div key={word} className="space-y-1 px-3 py-3">
              <Sk className="h-8 w-10 rounded" />
              <Ghost known={word} textClassName="text-sn-sm text-[color:var(--m-slate-2)]" />
            </div>
          ))}
        </div>

        {/* 👀 View my page (the one main button) · Share. */}
        <div className="flex items-center gap-2">
          <Sk className="h-11 min-w-0 flex-1 rounded-full" />
          <Sk className="h-11 w-24 rounded-full" />
        </div>

        {/* 🧰 The six tools — fixed words, shown at once. */}
        <div className="grid grid-cols-3 gap-3" aria-hidden data-shop-ghost-tools="">
          {TOOLS.map(({ icon: Icon, word }) => (
            <div key={word} className="sn-frame flex flex-col items-center gap-2 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-lg bg-[color:var(--surface-soft)] text-[rgb(var(--color-link))]">
                <Icon aria-hidden className="h-6 w-6" strokeWidth={1.75} />
              </span>
              <Ghost known={word} textClassName="text-sn-base font-semibold text-ink" />
            </div>
          ))}
        </div>
      </Screen>
    </div>
  );
}
