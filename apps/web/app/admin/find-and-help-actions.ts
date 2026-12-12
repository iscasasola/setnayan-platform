'use server';

import { redirect } from 'next/navigation';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { helpOpArea } from '@/lib/admin-help/ops';
import { handlePersonOp } from '@/lib/admin-help/person.server';
import { handleSupplierOp } from '@/lib/admin-help/supplier.server';
import { handleEventOp } from '@/lib/admin-help/event.server';
import { handleViewAsOp } from '@/lib/admin-help/view-as.server';

/**
 * 🧰 ONE action for every planned control of the admin "find and help anyone" build (owner 11 Dec 2026; drawing
 * PR #8983; specs DECISION_LOG rows "ADMIN FIND AND HELP ANYONE" and "VIEW-AS LASTS 30 MINUTES").
 *
 * ONE export, not twenty: every exported "use server" function is a Vercel route and the budget
 * (`scripts/lint-server-action-budget.mjs`) had room for two. The posted `op` names its record (`person.*`,
 * `supplier.*`, `event.*`, `viewas.*`, see `lib/admin-help/ops.ts`) and its handler re-checks the admin area and
 * level that op needs. This first gate only asks "is this an admin at all".
 *
 * Every handler answers a path built from a record id it READ — never a posted URL — so this cannot be turned into
 * an open redirect.
 */
export async function adminFindAndHelp(formData: FormData): Promise<void> {
  const { userId } = await requireAdminAction();
  const op = formData.get('op');
  const area = helpOpArea(op);
  if (!area) redirect('/admin/accounts?error=help_unknown_op');
  const name = op as string;
  const result =
    area === 'person'
      ? await handlePersonOp(name, formData, userId)
      : area === 'supplier'
        ? await handleSupplierOp(name, formData, userId)
        : area === 'event'
          ? await handleEventOp(name, formData, userId)
          : await handleViewAsOp(name, formData, userId);
  redirect(result.to);
}
