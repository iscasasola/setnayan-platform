import 'server-only';

import { getCurrentUser } from '@/lib/auth';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { EGIFT_METHODS_NEED_BUDGET } from '@/lib/egift-methods-words';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { createClient } from '@/lib/supabase/server';

/**
 * WHO MAY CHANGE THE WAYS TO GIVE — one answer for the page and for every action behind it. The hosts, and a working
 * coordinator, unless the hosts turned Budget & payments off for them. A limited helper only reads: the database
 * refuses their write (`is_limited_helper`), so nothing is drawn that would fail.
 */
export async function egiftBudgetRefusal(eventId: string): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return null; // the action's own sign-in check answers this
  const { mayRead } = await resolveBudgetVisibility(await createClient(), eventId, user.id);
  return mayRead ? null : EGIFT_METHODS_NEED_BUDGET;
}

/** The sentence to show in place of the buttons, or null when this reader may change the methods. */
export async function egiftMethodsRefusal(eventId: string): Promise<string | null> {
  return (await limitedHelperRefusal(eventId, null)) ?? (await egiftBudgetRefusal(eventId));
}
