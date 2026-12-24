import 'server-only';

/**
 * THE WRITER OF A CUSTOMER PRICE.
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { CUSTOMER_PRICE_FIELDS } from '@/lib/retail-price-change';

/** Why a pending price request was closed on save (owner rule, 23 Nov 2026). */
export const PRICE_APPLIED_DIRECTLY = 'Applied directly, owner rule 23 Nov: "no need for a second admin. auto approve"';

export function revalidateCatalogSurfaces() {
  revalidatePath('/pricing');
  revalidatePath('/for-suppliers');
  revalidatePath('/admin/pricing');
}

/**
 * executeRetailPriceChange — THE writer of a customer price.
 *
 * Two callers:
 *  · `saveRetailRow`, the per-SKU editor — since 23 Nov 2026 the saving admin's change applies at once (owner: *"no
 *    need for a second admin. auto approve"*). `appliedDirectly` is set, and the audit row says so.
 *  · the approvals dispatcher, for an `approve_retail_price_change` request opened before that ruling and still
 *    pending — it has already claimed the row and enforced `decided_by <> initiated_by`.
 *
 * 🔒 THE NUMBERS COME FROM THE PAYLOAD, NEVER RE-READ FROM A FORM, and only CUSTOMER_PRICE_FIELDS may be written.
 */
export async function executeRetailPriceChange(
  admin: ReturnType<typeof createAdminClient>,
  params: {
    payload: unknown;
    initiatedByAdminId: string;
    confirmingAdminId: string;
    /** Set by `saveRetailRow`: one admin, applied at once (owner rule 23 Nov 2026). */
    appliedDirectly?: true;
  },
): Promise<void> {
  const body = (params.payload ?? {}) as {
    service_code?: string;
    fields?: Record<string, unknown>;
  };
  const code = body.service_code;
  if (!code) throw new Error('Price approval has no service code');
  const fields = body.fields ?? {};
  const keys = Object.keys(fields);
  if (keys.length === 0) throw new Error('Price approval carries no fields');

  // Only ever write columns the rule module names as customer prices. A
  // payload that names its own target column is a write primitive, and a
  // second admin must not approve a column they were never shown.
  const allowed = new Set<string>(CUSTOMER_PRICE_FIELDS);
  const bad = keys.filter((k) => !allowed.has(k));
  if (bad.length > 0) {
    throw new Error(`Price approval names non-price column(s): ${bad.join(', ')}`);
  }

  // Re-read so the audit trail carries the real before-state: the request may
  // have sat up to 72 hours, and the copy fields can have moved since.
  const { data: before, error: readErr } = await admin
    .from('platform_retail_catalog_v2')
    .select('service_code,title,retail_price_php,onboarding_price_php,billing_period,is_pax_priced,pax_floor_price_php,pax_increment_price_php')
    .eq('service_code', code)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!before) throw new Error(`SKU ${code} no longer exists — it may have been removed since the request.`);

  const { error: updErr } = await admin
    .from('platform_retail_catalog_v2')
    .update({ ...fields, updated_by_admin_id: params.confirmingAdminId })
    .eq('service_code', code);
  if (updErr) throw new Error(`Price change failed: ${updErr.message}`);

  // ⚠ The paper trail of a customer price: before → after, who, when (and whether it was applied directly). Loud
  // but non-fatal: the price is already live and must not be rolled back
  // because a log write did not land.
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'v2_retail_price_changed',
    target_id: code,
    actor_user_id: params.confirmingAdminId,
    metadata: {
      table: 'platform_retail_catalog_v2',
      service_code: code,
      before,
      after: fields,
      initiated_by: params.initiatedByAdminId,
      confirmed_by: params.confirmingAdminId,
      ...(params.appliedDirectly ? { applied_directly: PRICE_APPLIED_DIRECTLY } : {}),
    },
  });
  if (auditErr) {
    console.error(
      '[executeRetailPriceChange] audit insert FAILED — the price is live but unrecorded:',
      auditErr,
    );
  }

  revalidateCatalogSurfaces();
}
