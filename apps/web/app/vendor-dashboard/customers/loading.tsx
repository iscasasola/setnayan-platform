import { RowSkeleton, Screen, Sk } from '@/components/skeletons';
import { CALENDAR_ANCHOR } from './anchors';

/**
 * Skeleton for /vendor-dashboard/customers — Clients, in Clients' own shape (`CustomersPin`).
 *
 * 🔑 IT EXISTS FOR TWO REASONS (walkthrough 29 Nov 2026, N6):
 *   1 · Without this file the nearest boundary is `vendor-dashboard/loading.tsx`, which draws TODAY (its cover, five
 *       tiles, "Needs you today"). A tap from Today to Clients showed Today again while Clients loaded.
 *   2 · Today's "All dates" opens `customers?cal=month#calendar` (`routes.vendorDashboard.customersWholeMonth`). While the
 *       borrowed Today shimmer stood in, nothing on the screen carried `id="calendar"`, so the browser had no place to
 *       land and Problems logged "a section that is not on the page". The month's ghost below carries the SAME anchor
 *       (`CALENDAR_ANCHOR`), where the page draws the month, so the landing exists from the first frame.
 *
 * 👻 What is known shows as itself — the pinned row's word "Clients". Everything else is grey: the tiles row, the month
 * (a head and six weeks of seven days), then the list's rows. 🛡 `lib/the-w3c-polish-holds.test.ts`.
 */
export default function CustomersLoading() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6 lg:px-8 tab:max-w-none tab:pt-3">
      <Screen label="Loading Clients" className="space-y-0">
        {/* The pinned row — "Clients" on a phone (from 701 the app bar says it). */}
        <div className="flex min-h-11 items-center tab:hidden">
          <span className="min-w-0 flex-1 text-sn-xl font-bold text-ink">Clients</span>
        </div>

        {/* The tiles row. */}
        <div aria-hidden className="mb-4 mt-2 flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Sk key={i} className="h-16 w-24 shrink-0 rounded-2xl" />
          ))}
        </div>

        {/* The month — the anchor "All dates" lands on. */}
        <div id={CALENDAR_ANCHOR.slice(1)} className="scroll-mt-24" data-customers-loading-month="">
          <Sk className="mb-3 h-5 w-36 rounded" />
          <div aria-hidden className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 42 }).map((_, i) => (
              <Sk key={i} className="aspect-square w-full rounded-lg" />
            ))}
          </div>
        </div>

        {/* The list under the month. */}
        <div className="mt-5 space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <RowSkeleton key={i} />
          ))}
        </div>
      </Screen>
    </div>
  );
}
