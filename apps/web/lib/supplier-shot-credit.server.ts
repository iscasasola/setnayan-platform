import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { scanNumberLabel } from '@/lib/supplier-scan';

/**
 * 🖼 "From the Photo Booth · #0107" (the photoman's: "From the Photographer · #0231") for the photos that came from a supplier's shot, by photo id: the credit every gallery
 * prints instead of the crew member's own name. The caller's own client: the service role over ids it
 * already read (lib/capture-credit.ts's rule), or the hosts' session (their RLS admits it). A failed read credits nobody rather than naming the crew member.
 */
export async function readShotCredits(client: SupabaseClient, eventId: string, photoIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (photoIds.length === 0) return out;
  const { data, error } = await client
    .from('supplier_shot_photos')
    .select('photo_id, supplier_scan_sessions!inner(scan_number, mode)')
    .eq('event_id', eventId)
    .in('photo_id', [...photoIds]);
  if (error) {
    logQueryError('readShotCredits', error, { eventId }, 'graceful_degrade');
    return out;
  }
  for (const r of (data ?? []) as unknown as { photo_id: string; supplier_scan_sessions: { scan_number: number; mode: string } }[]) {
    out.set(r.photo_id, `From the ${r.supplier_scan_sessions.mode === 'roaming' ? 'Photographer' : 'Photo Booth'} · ${scanNumberLabel(r.supplier_scan_sessions.scan_number)}`);
  }
  return out;
}
