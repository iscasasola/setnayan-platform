import 'server-only';

import type { HelpOpResult } from './ops';

/**
 * The view-as ops of `adminFindAndHelp` (see `./ops.ts`). Every op re-checks its own admin area and level, reads the
 * record it acts on, writes through the service role, records one `admin_audit_log` row, and answers where to land.
 */
export async function handleViewAsOp(op: string, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  void formData;
  void adminUserId;
  throw new Error(`Unknown view-as op: ${op}`);
}
