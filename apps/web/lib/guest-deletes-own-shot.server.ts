import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import { EVENT_MEDIA_KEY_SETS, planPapicRowDeletes, type PapicCaptureTable } from '@/lib/event-media-sweep-core';
import { guestScopeForPhoto } from '@/lib/guest-wall-unpost';
import { GUEST_DELETED_SHOT_SWEEP_GAP_MS } from '@/lib/periodic-job-registry';
import { runClaimedJob } from '@/lib/periodic-jobs';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * 🗑 A GUEST DELETES A PHOTO OR VIDEO THEY SENT — owner 25 Dec 2026, "Yes to all three": "let guests delete photos they
 * sent themselves". The deletion matrix of 2026-08-07 already said it ("guests can delete photos they take"), and
 * "delete" means everywhere, the files included (2026-08-10, ruling 7).
 *
 * 🔒 ONLY THEIR OWN, ASKED TWICE. `guestScopeForPhoto` must answer 'shot' — a photo they are only TAGGED in is somebody
 * else's, and "Ask to take this down" stays its door. Then the database asks again, under a lock
 * (`papic_guest_delete_own_shot`), and only its answer deletes anything. `guestId` is the signed session's, never a
 * form field.
 *
 * GONE FIRST, FILES SECOND. The database takes it out of every gallery in one write; only then are the files deleted,
 * through the same planner and executor the host's "Delete forever" uses. A file that could not be deleted keeps its
 * key on a row nobody can show, and `maybeRunGuestDeletedShotSweep` tries again. So the guest is never told "try
 * again" about a photo that is already gone, and no file is forgotten.
 *
 * A FILE ANOTHER RECORD NAMES IS KEPT (`papic_files_named_elsewhere`): this photo forgets it and the delete finishes.
 *
 * WHAT IT DOES NOT REACH: a printed page, a copy somebody already saved, and a copy already in the couple's own Google
 * Drive. The host's delete does not reach those either.
 */
export type DeleteOwnShotResult = { ok: true } | { ok: false; reason: 'not_yours' | 'held' | 'unreadable' };

type Target = { eventId: string; guestId: string; sourceTable: PapicCaptureTable; sourceId: string };

export async function deleteOwnShot(admin: SupabaseClient, target: Target): Promise<DeleteOwnShotResult> {
  const scope = await guestScopeForPhoto(admin, target);
  if (scope === 'unreadable') return { ok: false, reason: 'unreadable' };
  if (scope !== 'shot') return { ok: false, reason: 'not_yours' };

  const { data, error } = await admin.rpc('papic_guest_delete_own_shot', {
    p_event_id: target.eventId,
    p_guest_id: target.guestId,
    p_source_table: target.sourceTable,
    p_source_id: target.sourceId,
  });
  if (error) {
    console.error('[supabase-error] lib/guest-deletes-own-shot.server.ts · rpc:papic_guest_delete_own_shot', error);
    return { ok: false, reason: 'unreadable' };
  }
  if (data === 'held') return { ok: false, reason: 'held' };
  if (data !== 'deleted' && data !== 'already') return { ok: false, reason: 'not_yours' };

  // It is gone from every gallery now. The files: here, and by the clean-up if one of them would not go.
  await eraseFilesOfDeletedShot(admin, target.sourceTable, target.sourceId).catch((err) =>
    console.error('[guest-delete] the files are left for the clean-up', target.sourceTable, target.sourceId, err),
  );
  return { ok: true };
}

const ID_COLUMN = { papic_photos: 'photo_id', papic_guest_captures: 'capture_id' } as const;

/** Delete every stored file of one shot a guest has deleted. TRUE once none is left. */
async function eraseFilesOfDeletedShot(admin: SupabaseClient, table: PapicCaptureTable, id: string): Promise<boolean> {
  const idColumn = ID_COLUMN[table];
  const { data, error } = await admin
    .from(table)
    .select([idColumn, 'event_id', ...(table === 'papic_guest_captures' ? ['guest_id'] : []), ...EVENT_MEDIA_KEY_SETS.papic].join(','))
    .eq(idColumn, id)
    // 🔒 Never a photo nobody deleted: this function destroys files.
    .not('guest_deleted_at', 'is', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return true; // a second press already finished it
  const row = data as unknown as Record<string, unknown>;

  const plan = planPapicRowDeletes({ table, eventId: String(row.event_id), guestId: row.guest_id, row });
  let failed = plan.refused;
  if (plan.refused > 0) {
    console.error(`[guest-delete] REFUSED ${plan.refused} ref(s) on ${table} ${id} that are not this photograph’s own; those files are kept`);
  }
  // 🔒 A file another record names is not this photo's to delete. Asked for every file, here, so the press and the
  // clean-up both ask. A failed question throws: nothing is deleted and the clean-up asks again.
  const refOf = (t: { bucket: string; key: string }) => `r2://${t.bucket}/${t.key}`;
  const { data: named, error: namedError } = await admin.rpc('papic_files_named_elsewhere', {
    p_source_table: table,
    p_source_id: id,
    p_refs: plan.deletes.map(refOf),
  });
  if (namedError) throw namedError;
  if (!Array.isArray(named)) throw new Error('papic_files_named_elsewhere gave no answer');
  const keep = new Set<string>(named as string[]);
  if (keep.size > 0) {
    console.warn(`[guest-delete] kept ${keep.size} file(s) of ${table} ${id}: another record names them`);
  }
  for (const target of plan.deletes) {
    if (keep.has(refOf(target))) continue;
    try {
      await executeCleanupDelete(target);
    } catch (err) {
      failed += 1;
      console.error('[guest-delete] could not delete', target.key, err);
    }
  }
  if (failed > 0) return false;

  const keys = EVENT_MEDIA_KEY_SETS.papic.map((c) => row[c]).filter((k): k is string => typeof k === 'string');
  const { data: done, error: doneError } = await admin.rpc('papic_guest_deleted_shot_files_gone', {
    p_source_table: table,
    p_source_id: id,
    p_keys: keys,
  });
  if (doneError) throw doneError;
  return done === true;
}

/** Shots per lane in one run. */
const SWEEP_BATCH = 100;

/**
 * 🧹 THE CLEAN-UP: shots a guest deleted that still name a file — a delete storage refused, or a copy that was still
 * being made (or still coming from the phone) when they pressed. Newest first, so a row whose file is refused for good
 * can never hold up the ones after it. Returns how many were finished.
 */
export async function runGuestDeletedShotSweep(admin: SupabaseClient = createAdminClient()): Promise<number> {
  const namesAFile = EVENT_MEDIA_KEY_SETS.papic.map((c) => `${c}.not.is.null`).join(',');
  let finished = 0;
  for (const table of ['papic_guest_captures', 'papic_photos'] as const) {
    const idColumn = ID_COLUMN[table];
    const { data, error } = await admin
      .from(table)
      .select(idColumn)
      .not('guest_deleted_at', 'is', null)
      .or(namesAFile)
      .order('guest_deleted_at', { ascending: false })
      .limit(SWEEP_BATCH);
    if (error) throw new Error(`${table} deleted by guests: ${error.message}`);
    for (const r of (data ?? []) as unknown as Array<Record<string, string>>) {
      try {
        if (await eraseFilesOfDeletedShot(admin, table, r[idColumn]!)) finished += 1;
      } catch (err) {
        console.error('[guest-delete] clean-up could not finish', table, r[idColumn], err);
      }
    }
  }
  return finished;
}

/** Fired from admin traffic (cron-free), at most once an hour. */
export async function maybeRunGuestDeletedShotSweep(): Promise<void> {
  await runClaimedJob('guest-deleted-shot-sweep', GUEST_DELETED_SHOT_SWEEP_GAP_MS, () => runGuestDeletedShotSweep());
}
