import { LoadingActivity } from '@/components/loading-activity';
import { Sk } from '@/components/skeletons';

/**
 * The Shortlist landing's Ghost (drawing gown_maker_way_in_2026-12-03, C3): the shop block and the action zone are grey
 * until read — the house `Sk`, never `animate-pulse`.
 */
export default function VendorInviteLoading() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6" aria-busy="true">
      {/* Page-shaped skeleton for instant structure; the unified brand loader
          (owner 2026-07-05) fades in over it. */}
      <LoadingActivity />
      <div className="sn-frame grid justify-items-center gap-2 p-6">
        <Sk className="h-20 w-20" />
        <Sk className="h-3 w-32" />
        <Sk className="h-6 w-48" />
      </div>
      <Sk className="mt-6 h-40 w-full" />
    </div>
  );
}
