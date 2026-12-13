import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { buildVerificationDeleteAuditRow } from '@/lib/verification-docs';

/**
 * Write the permanent record of one verification-document delete. Passed to
 * `performVerificationDelete` as `recordDeleted`, which calls it only after the
 * object is gone and logs (never reports) a failure here.
 *
 * Its own file, not `verification-docs-server.ts`: that module's whole body is
 * pinned by `R5` in verification-docs.test.ts, and this is a write, not a read.
 */
export async function recordVerificationDocDeleted(
  key: string,
  adminUserId: string | null,
): Promise<void> {
  const { error } = await createAdminClient()
    .from('admin_audit_log')
    .insert(buildVerificationDeleteAuditRow({ key, adminUserId }));
  if (error) throw new Error(error.message);
}
