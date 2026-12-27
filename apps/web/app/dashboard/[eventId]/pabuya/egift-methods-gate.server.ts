import 'server-only';

import { getCurrentUser } from '@/lib/auth';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { EGIFT_METHODS_NEED_BUDGET, EGIFT_METHODS_READ_ONLY, WISH_LIST_READ_ONLY } from '@/lib/egift-methods-words';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createClient } from '@/lib/supabase/server';

/**
 * WHO MAY CHANGE THE WAYS TO GIVE — one answer for the page and for every action behind it. The hosts, and a working
 * coordinator, unless the hosts turned Budget & payments off for them. The database holds the same rule on the write
 * itself (migration 20271408397215); its own list is asked last, so nothing is drawn that it would refuse.
 */
export async function egiftBudgetRefusal(eventId: string): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return null; // the action's own sign-in check answers this
  const supabase = await createClient();
  const [{ mayRead }, closed] = await Promise.all([
    resolveBudgetVisibility(supabase, eventId, user.id),
    supabase.rpc('egift_methods_closed_event_ids'),
  ]);
  if (!mayRead) return EGIFT_METHODS_NEED_BUDGET;
  // An unanswered check widens nothing: the write is still the database's to refuse.
  if (closed.error) logQueryError('egiftBudgetRefusal.closed', closed.error, { event_id: eventId }, 'graceful_degrade');
  return ((closed.data ?? []) as string[]).includes(eventId) ? EGIFT_METHODS_READ_ONLY : null;
}

/**
 * WHO MAY CHANGE THE WISH LIST: the hosts and a coordinator (migration 20271408419736). Its screen, the Maker's E-Gifts, is
 * drawn for the hosts only (`makerHasWork`); the action behind it asks here.
 */
export async function wishListRefusal(eventId: string): Promise<string | null> {
  if (!(await getCurrentUser())) return null; // the action's own sign-in check answers this
  const { data, error } = await (await createClient()).rpc('helper_seat_event_ids');
  // An unanswered check widens nothing: the write is still the database's to refuse.
  if (error) logQueryError('wishListRefusal', error, { event_id: eventId }, 'graceful_degrade');
  return ((data ?? []) as string[]).includes(eventId) ? WISH_LIST_READ_ONLY : null;
}

/** The sentence to show in place of the buttons, or null when this reader may change the methods. */
export async function egiftMethodsRefusal(eventId: string): Promise<string | null> {
  return (await limitedHelperRefusal(eventId, null)) ?? (await egiftBudgetRefusal(eventId));
}
