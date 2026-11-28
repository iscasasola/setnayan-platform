/**
 * Remove a tile's exclusion row (`event_category_decisions`), reading its `decided_at` stamp FIRST: the stamp is
 * the only link back to the conversations the exclusion archived (`lib/category-archive.ts`), and deleting the
 * row destroys it.
 *
 * D7c (29 Nov): `restoreTileToPlan` ("＋ Add to your event") mostly runs on a tile that was never excluded, so its
 * DELETE matched zero rows and Admin › Problems filed "DELETE matched zero rows" each time. With no row there is
 * nothing to remove, so no DELETE is sent. If the read itself failed we cannot tell, so the delete still runs,
 * exactly as before. What the couple sees does not change: the tile is back on the bench either way.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type TileExclusionRemoval = { ok: true; stamp: string | null } | { ok: false; error: string };

export async function removeTileExclusion(
  supabase: SupabaseClient,
  input: { eventId: string; tile: string },
): Promise<TileExclusionRemoval> {
  const { data: decision, error: readError } = await supabase
    .from('event_category_decisions')
    .select('decided_at')
    .eq('event_id', input.eventId)
    .eq('tile', input.tile)
    .maybeSingle();
  const stamp = ((decision as { decided_at?: string } | null)?.decided_at as string | undefined) ?? null;

  if (!decision && !readError) return { ok: true, stamp: null };

  const { error } = await supabase
    .from('event_category_decisions')
    .delete()
    .eq('event_id', input.eventId)
    .eq('tile', input.tile);
  if (error) return { ok: false, error: error.message };
  return { ok: true, stamp };
}
