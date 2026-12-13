import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { runDriveCopyBatch } from '@/lib/drive-copy';
import {
  ADMIN_DRIVE_RETRY_ACTION,
  ADMIN_DRIVE_RETRY_AREA,
  ADMIN_DRIVE_RETRY_BATCH,
  driveRetryKind,
  type DriveRetryRun,
} from '@/lib/papic-drive-copy-admin-retry';

/**
 * Re-drive one event's Drive copies now, past the sweep's ceiling, because a
 * person pressed for it. No back-off gate: the press IS the decision. A copy
 * that fails again only gains one more attempt; nothing is deleted or reset.
 */
export async function adminRetryStrandedDriveCopies(
  eventId: string,
  adminUserId: string,
): Promise<DriveRetryRun> {
  let result: { uploaded: number; failed: number; remaining: number };
  try {
    result = await runDriveCopyBatch({
      eventId,
      batchSize: ADMIN_DRIVE_RETRY_BATCH,
      // Past the sweep's DRIVE_COPY_RETRY_CEILING on purpose: those are the rows this press exists for.
      attemptCap: Number.MAX_SAFE_INTEGER,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  const kind = driveRetryKind(result);

  // Append-only record of the press. Non-fatal: the uploads already happened.
  try {
    const { error } = await createAdminClient()
      .from('admin_audit_log')
      .insert({
        action: ADMIN_DRIVE_RETRY_ACTION,
        target_table: 'drive_copy_artifacts',
        target_id: eventId,
        actor_user_id: adminUserId,
        area: ADMIN_DRIVE_RETRY_AREA,
        metadata: { event_id: eventId, kind, ...result },
      });
    if (error) console.error(`[admin-drive-retry] audit write failed for ${eventId}: ${error.message}`);
  } catch (e) {
    console.error(`[admin-drive-retry] audit write threw for ${eventId}:`, e);
  }

  return { ok: true, kind, ...result };
}
