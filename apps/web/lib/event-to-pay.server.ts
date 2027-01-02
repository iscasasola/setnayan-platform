import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EventMoney } from '@/lib/budget-truth';
import { readBudgetLiveSummary } from '@/lib/budget-live-read';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import type { HomeMoneyRead } from '@/lib/home-facts';

/**
 * lib/event-to-pay.server.ts — "TO PAY" IS ONE NUMBER (owner 6 Dec 2026, in the controller session).
 *
 * The event's Today and its Suppliers tab both say what is still to pay. They used to answer it twice: Today from the
 * money reader (`resolveEventMoney` → `stillOwed`, through `readBudgetLiveSummary`), the Suppliers tab by counting the
 * rows whose reservation fee was due. So a balance, a second instalment or a logged payment still waiting for the
 * supplier's confirm was "to pay" on one tab and not on the other. Both now ask THIS:
 *   · who may see money is decided first (`resolveBudgetVisibility`): not shared → `'hidden'` (said by its absence);
 *   · `now: null` is a refused read: the page says "Couldn't read", never ₱0;
 *   · `owing` is `stillOwed`: every payment due, not only reservation fees;
 *   · the bookings with something still owed come from the same resolved lines (`owedVendorIdsOf`, budget-truth).
 */
export type EventToPayRead = {
  now: HomeMoneyRead;
  /** The resolved event money behind `now` (null: not shared, the flag is off, or the resolver failed). */
  money: EventMoney | null;
};

export async function readEventToPay(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
  opts: { onSnapshotError?: (err: unknown) => void } = {},
): Promise<EventToPayRead> {
  const access = await resolveBudgetVisibility(supabase, eventId, userId).catch(() => null);
  // 🔒 With Suppliers closed their payments can't be read, so "₱0 to pay" would be untrue: said by its absence, as above.
  if (!access?.mayRead) return { now: 'hidden', money: null };
  if (access.suppliersClosed) return { now: 'hidden', money: null };
  const read = await readBudgetLiveSummary(supabase, eventId, { onSnapshotError: opts.onSnapshotError });
  return {
    now: read.summary ? { paid: read.summary.paid, owing: read.summary.remaining } : null,
    money: read.money,
  };
}

