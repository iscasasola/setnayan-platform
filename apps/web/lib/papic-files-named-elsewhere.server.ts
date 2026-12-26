import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PlannedDelete } from '@/lib/cleanup-delete-scope';
import type { PapicCaptureTable } from '@/lib/event-media-sweep-core';

/**
 * 🔒 A FILE IS DELETED ONLY IF NO OTHER RECORD NAMES IT. Asked of the database (`papic_files_named_elsewhere`) right
 * before the files of ONE photo go, by both deletes: a guest's own (`lib/guest-deletes-own-shot.server.ts`, its clean-up
 * included) and the hosts' "Delete forever" (`deletePhotoForever`).
 *
 * `mine` are the files to delete. The others are kept: this photo forgets them and the delete still finishes.
 * `null` means the photo is not there any more (another press just finished it): delete nothing.
 * A question that fails THROWS, and the caller deletes nothing.
 */
export async function filesOnlyThisPhotoNames(
  admin: SupabaseClient,
  photo: { table: PapicCaptureTable; id: string },
  deletes: readonly PlannedDelete[],
): Promise<PlannedDelete[] | null> {
  const refOf = (t: PlannedDelete) => `r2://${t.bucket}/${t.key}`;
  const { data, error } = await admin.rpc('papic_files_named_elsewhere', {
    p_source_table: photo.table,
    p_source_id: photo.id,
    p_refs: deletes.map(refOf),
  });
  if (error) throw error;
  if (data === null) return null;
  if (!Array.isArray(data)) throw new Error('papic_files_named_elsewhere gave no answer');
  const keep = new Set<string>(data as string[]);
  const mine = deletes.filter((t) => !keep.has(refOf(t)));
  if (mine.length < deletes.length) {
    console.warn(`[photo-delete] kept ${deletes.length - mine.length} file(s) of ${photo.table} ${photo.id}: another record names them`);
  }
  return mine;
}
