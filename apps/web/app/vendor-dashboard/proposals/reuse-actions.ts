'use server';

/**
 * Reusable Locked Bookings — VENDOR-side server actions. Ships DARK behind
 * NEXT_PUBLIC_REUSABLE_BOOKINGS_ENABLED.
 *
 * The vendor OWNS the template and SETS the new price. A vendor is never forced
 * to re-offer — they can decline (e.g. a retired package).
 *
 * 🔒 The acting shop is the caller's OWN shop, where they hold a managing role
 * (lib/reusable-bookings-vendor-gate.ts). Being able to read a request row is not
 * proof of running its shop — the couple who asked reads the same row — so the
 * row's vendor_profile_id is only ever compared against the caller's shop, never
 * taken as the actor.
 */

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isReusableBookingsEnabled, type ReuseRequestStatus, type ScopeLine } from '@/lib/reusable-bookings';
import { quoteReuseRequest, declineReuseRequest, type ReuseActionResult } from '@/lib/reusable-bookings.server';
import { resolveManagedOwnShop, resolveReuseActingShop, reuseShopGateDeps } from '@/lib/reusable-bookings-vendor-gate';

const DISABLED: ReuseActionResult = { status: 'disabled' };
const REVALIDATE = '/vendor-dashboard/customers'; // the quotes fold's page (the `/proposals` stub only forwards)

export type VendorReuseRow = {
  requestId: string;
  status: ReuseRequestStatus;
  scope: ScopeLine[];
  quotedTotalPhp: number | null;
  category: string | null;
};

/** List the live reuse requests addressed to the caller's own shop (only when they manage it). */
export async function listVendorReuseRequests(): Promise<{ enabled: boolean; rows: VendorReuseRow[] }> {
  if (!isReusableBookingsEnabled()) return { enabled: false, rows: [] };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { enabled: true, rows: [] };
  const shop = await resolveManagedOwnShop(reuseShopGateDeps(supabase, createAdminClient(), user.id));
  if (!shop) return { enabled: true, rows: [] };
  const { data } = await supabase
    .from('vendor_reuse_requests')
    .select('request_id, status, scope_snapshot, quoted_total_php, category')
    .eq('vendor_profile_id', shop)
    .in('status', ['pending', 'quoted'])
    .order('created_at', { ascending: false })
    .limit(50);
  const rows: VendorReuseRow[] = ((data ?? []) as Array<{
    request_id: string;
    status: ReuseRequestStatus;
    scope_snapshot: ScopeLine[] | null;
    quoted_total_php: number | null;
    category: string | null;
  }>).map((r) => ({
    requestId: r.request_id,
    status: r.status,
    scope: Array.isArray(r.scope_snapshot) ? r.scope_snapshot : [],
    quotedTotalPhp: r.quoted_total_php,
    category: r.category,
  }));
  return { enabled: true, rows };
}

/**
 * The caller's own managed shop, when the request is addressed to it; otherwise null.
 * See lib/reusable-bookings-vendor-gate.ts.
 */
async function actingShopForRequest(requestId: string): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const gate = await resolveReuseActingShop(reuseShopGateDeps(supabase, createAdminClient(), user.id), requestId);
  return gate.ok ? gate.vendorProfileId : null;
}

/** VENDOR RE-PRICES — set the new point-in-time price. */
async function vendorQuoteReuse(formData: FormData): Promise<ReuseActionResult> {
  if (!isReusableBookingsEnabled()) return DISABLED;
  const requestId = String(formData.get('request_id') ?? '');
  const newTotalPhp = Number(formData.get('new_total_php'));
  if (!requestId) return { status: 'error', reason: 'missing_ids' };
  if (!Number.isFinite(newTotalPhp) || newTotalPhp < 0) return { status: 'error', reason: 'bad_price' };
  const vendorProfileId = await actingShopForRequest(requestId);
  if (!vendorProfileId) return { status: 'error', reason: 'not_your_request' };
  const res = await quoteReuseRequest(createAdminClient(), { requestId, vendorProfileId, newTotalPhp });
  revalidatePath(REVALIDATE);
  return res;
}

/** VENDOR DECLINES — never forced to re-offer (retired package, no slot, …). */
async function vendorDeclineReuse(formData: FormData): Promise<ReuseActionResult> {
  if (!isReusableBookingsEnabled()) return DISABLED;
  const requestId = String(formData.get('request_id') ?? '');
  const reason = String(formData.get('reason') ?? '') || null;
  if (!requestId) return { status: 'error', reason: 'missing_ids' };
  const vendorProfileId = await actingShopForRequest(requestId);
  if (!vendorProfileId) return { status: 'error', reason: 'not_your_request' };
  const res = await declineReuseRequest(createAdminClient(), { requestId, vendorProfileId, reason });
  revalidatePath(REVALIDATE);
  return res;
}

// ── void-returning <form action> adapters (React form actions must be void) ──
export async function vendorQuoteReuseForm(formData: FormData): Promise<void> {
  await vendorQuoteReuse(formData);
}
export async function vendorDeclineReuseForm(formData: FormData): Promise<void> {
  await vendorDeclineReuse(formData);
}
