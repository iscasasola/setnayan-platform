import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { ClaimLetIn, ClaimWait, ClaimWaitsRead } from '@/lib/claim-access-wait';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { basicSetupHoldOf, type BasicSetupHold } from '@/lib/basic-setup-gate';
import { businessProfileChecklist, type VendorProfileRow } from '@/lib/vendor-profile';

/**
 * The supplier's OWN pending claim asks (`lib/claim-access-wait.ts`). Read with the service role because the event
 * is not theirs to read yet — that is the point of the wait — and scoped here to `requester_user_id = userId`, so a
 * supplier only ever sees their own asks and the event's display name, nothing else of it.
 */
export async function readClaimWaits(userId: string): Promise<ClaimWaitsRead> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('event_access_requests')
    .select('request_id, event_id, created_at, status, decisions, event_vendors(status)')
    .eq('requester_user_id', userId)
    .eq('kind', 'claim')
    .in('status', ['pending', 'answered'])
    // The asks still waiting come first ("pending" after "answered"), so an old answer never pushes one off the page.
    .order('status', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) {
    logQueryError('claim-access-wait.asks', error);
    return { ok: false };
  }
  const all = (data ?? []) as unknown as Array<{
    request_id: string;
    event_id: string;
    created_at: string | null;
    status: string;
    decisions: { access?: string } | null;
    event_vendors: { status: string | null } | null;
  }>;
  const isLetIn = (r: (typeof all)[number]) =>
    r.status === 'answered' &&
    r.decisions?.access === 'granted' &&
    (BOOKED_EVENT_VENDOR_STATUSES as readonly string[]).includes(r.event_vendors?.status ?? '');
  const rows = all.filter((r) => r.status === 'pending' || isLetIn(r));
  if (rows.length === 0) return { ok: true, waits: [] };
  const { data: events, error: evErr } = await admin
    .from('events')
    .select('event_id, display_name')
    .in('event_id', [...new Set(rows.map((r) => r.event_id))]);
  // A missing name is not a missing wait: the line falls back to "the couple".
  if (evErr) logQueryError('claim-access-wait.events', evErr);
  const names = new Map(
    ((events ?? []) as Array<{ event_id: string; display_name: string | null }>).map((e) => [e.event_id, e.display_name]),
  );
  const waits: ClaimWait[] = rows.filter((r) => r.status === 'pending').map((r) => ({
    requestId: r.request_id,
    eventId: r.event_id,
    eventName: names.get(r.event_id) ?? null,
    askedAt: r.created_at,
  }));
  const letIn: ClaimLetIn[] = rows
    .filter((r) => r.status !== 'pending')
    .map((r) => ({ requestId: r.request_id, eventId: r.event_id, eventName: names.get(r.event_id) ?? null }));
  return { ok: true, waits, letIn };
}

/**
 * What a shop still has to fill in before its pages open (`lib/basic-setup-gate.ts`), for the notice that says it was
 * let in. Null when nothing is left — and when it could not be read: the page itself says what is left.
 */
export async function readSetupHoldOfShop(shopId: string): Promise<BasicSetupHold | null> {
  const { data, error } = await createAdminClient()
    .from('vendor_profiles')
    .select(
      'logo_url, business_name, business_owner_name, hq_address, contact_phone, contact_email, in_business_since_year, services, venue_width_m, venue_length_m, capacity_min, capacity_max, verification_state, public_visibility',
    )
    .eq('vendor_profile_id', shopId)
    .maybeSingle();
  if (error) logQueryError('claim-access-wait.setup', error);
  if (error || !data) return null;
  const shop = data as unknown as VendorProfileRow & { verification_state?: string | null };
  return basicSetupHoldOf({
    measured: true,
    canManage: true,
    verified: shop.verification_state === 'verified' || shop.public_visibility === 'verified',
    checklist: businessProfileChecklist(shop),
  });
}
