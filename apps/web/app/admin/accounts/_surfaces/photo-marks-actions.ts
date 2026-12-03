'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { runPendingRemarks, type RemarkRun } from '@/lib/supplier-photo-remark-run.server';

/**
 * "Refresh photo marks" (owner 2026-12-04) — the ONE write, and only from an admin's press. The Suppliers tab has
 * already shown how many photos still wear an old mark (`countPendingRemarks`); each press re-marks a few from their
 * private clean copies at the same address and says how many remain (`lib/supplier-photo-remark-run.server.ts`).
 */
export async function refreshPhotoMarksAction(): Promise<RemarkRun> {
  await requireAdminAction();
  try {
    const run = await runPendingRemarks(createAdminClient());
    revalidatePath('/admin/accounts');
    return run;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
