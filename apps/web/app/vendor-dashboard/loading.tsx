import { Screen, Sk, SkCircle } from '@/components/skeletons';

/**
 * Skeleton for /vendor-dashboard — Today, in Today's own shape.
 *
 * FIVE TABS (owner 1 Dec 2026, drawing `prototypes/supplier_five_tabs_2026-12-01`, frame today-work): Today is the date,
 * ONE title and ONE list in one frame — so the skeleton draws exactly that and nothing else (the cover, the five stats
 * and the pinned "Needs you today" heading are gone from the page, so they are gone from here).
 *
 * 👻 Ghost (motion standard 18 Nov 2026, § 9): nothing on Today is known before the read — the date line, the title and
 * every row are grey blocks under the Sheen, each the size of what lands, so nothing moves when it does.
 */
export default function VendorLoading() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-4 sm:px-6 sm:py-10">
      <Screen label="Loading Today" className="space-y-0">
        {/* The date · the title ("5 things to do"). */}
        <div className="space-y-2 pt-1">
          <Sk className="h-3 w-20 rounded" />
          <Sk className="h-7 w-48 max-w-full rounded-md" />
        </div>
        {/* The one list, in its one frame: icon · two lines · the chevron, per row. */}
        <div className="sn-frame mt-3 px-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="grid min-h-16 grid-cols-[36px_minmax(0,1fr)] items-center gap-3 border-t border-ink/10 py-3 first:border-t-0">
              <SkCircle size="h-9 w-9" />
              <div className="min-w-0 space-y-2">
                <Sk className="h-4 w-3/4 rounded" />
                <Sk className="h-3 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      </Screen>
    </div>
  );
}
