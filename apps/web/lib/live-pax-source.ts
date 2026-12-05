/**
 * 👥 WHERE THE LIVE PAX CAME FROM (walkthrough 3, 30 Nov 2026).
 *
 * The live pax is `max(events.estimated_pax, the guest list's count on its basis)` until the hosts Finalize
 * (Adaptive Pax Pricing — `resolveLivePax` in `lib/pax.ts`). That is deliberate: it is the count a supplier prices
 * against, and Finalize freezes that same number. But a couple with 6 on the list read "~150 guests" in their chat
 * header beside a quote that said "Now 5 pax", with nothing saying the 150 was their own estimate.
 *
 * The number does not change here. This says WHICH count won, so the header can name the estimate in the words the
 * Details page already uses for it ("Your estimate"). PURE.
 */
export type LivePaxInputs = {
  unread?: boolean;
  locked: boolean;
  finalPax: number | null;
  estimatedPax: number | null;
};

/** The answer `resolveLivePax` gives, and whether the event's estimate is what set it (the list counted fewer). */
export function livePaxOf(
  fin: LivePaxInputs,
  headcount: number | null,
): { pax: number | null | 'unread'; fromEstimate: boolean } {
  if (fin.unread) return { pax: 'unread', fromEstimate: false };
  if (fin.locked) return { pax: fin.finalPax, fromEstimate: false };
  if (headcount === null) return { pax: 'unread', fromEstimate: false };
  if (fin.estimatedPax == null && headcount === 0) return { pax: null, fromEstimate: false };
  const estimate = fin.estimatedPax ?? 0;
  return { pax: Math.max(estimate, headcount), fromEstimate: estimate > headcount };
}

/** The Details page's own label for `events.estimated_pax` ("Your estimate · About 150"). */
export const YOUR_ESTIMATE = 'Your estimate';
