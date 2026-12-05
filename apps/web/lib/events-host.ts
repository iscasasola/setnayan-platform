import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * SEC-2b — reading an event that has BOTH public and private columns on it.
 *
 * Migration 20271008731642 revoked eleven columns of `public.events` from the
 * `authenticated` role (birth data · budget · wizard_state · Drive folder
 * identity) because a wedding GUEST holds that same role and could read them
 * straight off PostgREST. Hosts get them back through `public.events_host`, a
 * definer view restricted to member_type='couple' or an accepted moderator.
 *
 * That view projects ONLY event_id + those eleven columns — deliberately narrow,
 * because a view PINS every column it projects and `ALTER TABLE public.events
 * DROP COLUMN` then starts failing (eight existing migrations do exactly that).
 * So a surface that wants, say, `display_name` AND `estimated_budget_centavos`
 * genuinely needs two reads.
 *
 * This helper is that pair, done once and correctly, so eleven call sites do not
 * each re-invent the error handling:
 *
 *   • the two reads are issued CONCURRENTLY — no added latency;
 *   • EITHER read failing returns the error, never a partial row. Silently
 *     dropping the private half would show a host "budget: not set" when the
 *     truth is "we failed to look", which is the same fail-open shape SEC-2b
 *     exists to close;
 *   • the private half being ABSENT (zero rows) is not an error — that is a
 *     non-host caller, and the public half is returned with the private keys
 *     simply missing. Every consumer already null-guards those fields.
 *
 * Pass a `client` that carries the caller's session. A service-role client also
 * works (the view has an explicit service_role arm) but prefer reading
 * `public.events` directly with that one — service_role never lost these
 * columns.
 */
export type EventWithPrivateResult<T> = {
  data: T | null;
  error: { message: string } | null;
};

export async function fetchEventWithPrivate<T extends Record<string, unknown> = Record<string, unknown>>(
  client: SupabaseClient,
  eventId: string,
  columns: { publicColumns: string; privateColumns: string },
): Promise<EventWithPrivateResult<T>> {
  const [pub, priv] = await Promise.all([
    client.from('events').select(columns.publicColumns).eq('event_id', eventId).maybeSingle(),
    client.from('events_host').select(columns.privateColumns).eq('event_id', eventId).maybeSingle(),
  ]);

  if (pub.error) return { data: null, error: pub.error };
  // Fail LOUD, not partial: a denied/failed private read must not masquerade as
  // "this couple has no budget".
  if (priv.error) return { data: null, error: priv.error };
  if (!pub.data) return { data: null, error: null };

  const privateRow = (priv.data ?? {}) as unknown as Record<string, unknown>;
  return {
    data: { ...(pub.data as unknown as Record<string, unknown>), ...privateRow } as T,
    error: null,
  };
}

/**
 * List form of the same pair, for the RA 10173 export: N events, merged by
 * event_id. Same error contract — either side failing returns the error, so the
 * export discloses an incomplete section instead of asserting the subject has no
 * birth data on record.
 */
export async function fetchEventsWithPrivate<T extends Record<string, unknown> = Record<string, unknown>>(
  client: SupabaseClient,
  eventIds: readonly string[],
  columns: { publicColumns: string; privateColumns: string },
): Promise<{ data: T[]; error: { message: string } | null }> {
  if (eventIds.length === 0) return { data: [], error: null };

  const ids = [...eventIds];
  const [pub, priv] = await Promise.all([
    client.from('events').select(columns.publicColumns).in('event_id', ids),
    client.from('events_host').select(columns.privateColumns).in('event_id', ids),
  ]);

  if (pub.error) return { data: [], error: pub.error };
  if (priv.error) return { data: [], error: priv.error };

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of (priv.data ?? []) as unknown as Record<string, unknown>[]) {
    const id = row.event_id;
    if (typeof id === 'string') byId.set(id, row);
  }
  const merged = ((pub.data ?? []) as unknown as Record<string, unknown>[]).map((row) => {
    const id = typeof row.event_id === 'string' ? row.event_id : null;
    return { ...row, ...(id ? (byId.get(id) ?? {}) : {}) } as T;
  });
  return { data: merged, error: null };
}
