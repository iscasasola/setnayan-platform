'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { adminRetryStrandedDriveCopies } from '@/lib/papic-drive-copy-admin-retry.server';
import {
  ADMIN_DRIVE_RETRY_AREA,
  ADMIN_DRIVE_RETRY_LEVEL,
  type DriveRetryRun,
} from '@/lib/papic-drive-copy-admin-retry';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "Retry now" on one event's stranded Drive copies (/admin/papic-storage). */
export async function retryStrandedDriveCopiesAction(eventId: string): Promise<DriveRetryRun> {
  const { userId } = await requireAdminAction();
  const refused = await adminCanRefusal(ADMIN_DRIVE_RETRY_AREA, ADMIN_DRIVE_RETRY_LEVEL);
  if (refused) return { ok: false, error: refused };
  if (!UUID.test(eventId)) return { ok: false, error: 'That event id is not valid.' };
  const run = await adminRetryStrandedDriveCopies(eventId, userId);
  revalidatePath('/admin/papic-storage');
  return run;
}
