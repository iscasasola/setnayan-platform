import { Ghost, Sk } from '@/components/skeletons';
import { ToolPageGhost, ToolPinGhost, ToolRowsGhost } from '../../_components/tool-page-ghost';

/**
 * /vendor-dashboard/shop/business — Shop › Business while it reads (Phase 8 · Supplier 1, board
 * `layout-home-dashboard.html` § "Supplier · Shop tab": "Each gets its own Ghost: the page frame with grey words").
 *
 * Draws what `page.tsx` draws, in its order: the pinned row titled "Business" (known), the Analytics card (the word
 * known, the card grey — the same shape as the page's own `AnalyticsPlaceholder` while the carousel streams, so
 * nothing jumps when the page lands), then the four drawn rows: Graphs (a door — its line never changes), Booked and Portfolio (their numbers are read, so their
 * lines are grey) and Track record (its line never changes, so it shows).
 */
export default function ShopBusinessLoading() {
  return (
    <ToolPageGhost name="business" label="Loading Business">
      <ToolPinGhost title="Business" />
      <div className="-mx-4 sm:-mx-6">
        <div className="flex items-baseline justify-between px-4 pb-2 pt-5">
          {/* "Graphs", never "Business" a second time under the pinned "Business" (19 Dec 2026): the loaded page reads
              "N graphs" here, and its own heading is for a screen reader only. */}
          <Ghost known="Graphs" textClassName="sn-eye" />
        </div>
        <div className="px-4">
          <Sk className="h-[260px] rounded-2xl" />
        </div>
      </div>
      <ToolRowsGhost
        rows={[
          { title: 'Graphs', line: 'Every graph — add one to this page or take one off' },
          { title: 'Booked this month' },
          { title: 'Portfolio' },
          { title: 'Track record', line: 'Your events, reviews and replies, as couples weigh them' },
        ]}
      />
    </ToolPageGhost>
  );
}
