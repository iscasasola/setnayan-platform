import { HeaderSkeleton, Screen, Sk } from '@/components/skeletons';
import { LastSeenFallback } from '@/app/_components/last-seen/last-seen-fallback';

/**
 * E2 — SUPPLIERS LOADING IS THE FIND, IN GREY (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02` E2): the tab
 * opens on Find, so the skeleton draws only what Find draws — the title (known words, at once), the switch, the search,
 * the category row and a grid of service cards. Never a spinner, and never the look of an empty list or a failed read.
 */
export default function VendorsLoading() {
  // 💾 Last-seen data shows at once, then refreshes (owner 2026-10-02) — the
  // skeleton stays for a first visit, a filtered view, or nothing kept.
  return (
    <LastSeenFallback page="suppliers">
      <Screen label="Loading your suppliers" className="space-y-3">
        <HeaderSkeleton title="Suppliers" />
        <Sk className="h-4 w-48 rounded" />
        <Sk className="h-11 w-full rounded-full lg:hidden" />
        <Sk className="h-11 w-full rounded-full" />
        <div className="flex items-center gap-3">
          <Sk className="h-10 w-40 rounded-full" />
          <Sk className="ml-auto h-3.5 w-36 rounded" />
        </div>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-find-ghost="">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="sn-frame overflow-hidden">
              <Sk className="aspect-square w-full" />
              <div className="space-y-2 p-2">
                <Sk className="h-3.5 w-3/4 rounded" />
                <Sk className="h-3 w-1/2 rounded" />
                <Sk className="h-3.5 w-2/3 rounded" />
                <Sk className="h-10 w-full rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      </Screen>
    </LastSeenFallback>
  );
}
