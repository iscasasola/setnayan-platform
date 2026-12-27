import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { guestDisplayName } from '@/lib/guests';
import { LET_IN_CHECK_FAILED, letInFirstWords, someoneStillAsks } from '@/lib/let-in-first';

/**
 * Before a host's action gives somebody something (a role, a chair, a group, access, an invitation …): is everyone it
 * names on the guest list, or is one of them still asking to join? The sentence to show, or null when it may go on.
 *
 * 🔑 ASKED IN THE ACTION, not only left out of the pickers: an old tab or a hand-made post names whoever it likes.
 * 🔑 A READ THAT FAILED IS A NO, said as "could not check" and never as "still asking".
 * An id this event does not hold is not this question's: each action has its own answer for that.
 * Accept, Link, Decline and their Undo (guests/claims/actions.ts) are the doors that DO work on somebody asking.
 */
export async function letInFirstRefusal(
  db: SupabaseClient,
  eventId: string,
  guestIds: readonly (string | null | undefined)[],
  thing?: string,
): Promise<string | null> {
  const picked = await whoStillAsks(db, eventId, guestIds);
  if (!picked.ok) return picked.error;
  if (picked.asking.length === 0) return null;
  // Two people, one of them asking: say which.
  if (picked.may.length > 0) return `${picked.asking[0]!.name} is still asking to join. Let them in first — nothing was changed.`;
  return letInFirstWords(picked.asking.length, thing);
}

export type PickOfMany = { ok: true; may: string[]; asking: { id: string; name: string }[] } | { ok: false; error: string };

/** A pick of many, in two: whoever may be given it, and whoever still asks (named, so the host is told who was left out). */
export async function whoStillAsks(db: SupabaseClient, eventId: string, guestIds: readonly (string | null | undefined)[]): Promise<PickOfMany> {
  const ids = [...new Set(guestIds.filter((x): x is string => typeof x === 'string' && x.length > 0))];
  const asking: { id: string; name: string }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from('guests')
      .select('guest_id, entry_source, display_name, first_name, last_name')
      .eq('event_id', eventId)
      .in('guest_id', ids.slice(i, i + 200));
    if (error) {
      console.error('[supabase-error] lib/let-in-first.server.ts · from:guests.select', error);
      return { ok: false, error: LET_IN_CHECK_FAILED };
    }
    for (const g of data ?? []) {
      if (someoneStillAsks([g])) asking.push({ id: g.guest_id as string, name: guestDisplayName({ display_name: g.display_name, first_name: g.first_name ?? '', last_name: g.last_name ?? '' }) || 'Somebody' });
    }
  }
  const out = new Set(asking.map((a) => a.id));
  return { ok: true, may: ids.filter((id) => !out.has(id)), asking };
}
