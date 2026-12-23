'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { mayChangeClient } from '@/lib/vendor-role';
import { r2Upload, R2_BUCKETS } from '@/lib/r2';
import { validateContractFile } from '@/lib/contracts';
import { revalidateContractViews } from '@/lib/contract-views';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

async function ensureVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  return { supabase, user, profile };
}

// These actions write with the service role, so the person's role is asked here — nothing below asks it again.
const NOT_YOUR_CLIENT = 'Only a Shop Manager, or the manager who handles this client, can do this.';

function safeFileName(name: string): string {
  // Strip path traversals + collapse to a safe filename, max 80 chars.
  const base = name.split(/[\\/]/).pop() ?? 'contract.pdf';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'contract.pdf';
}

// Resolve the event_vendors booking a contract covers, by matching
// (event_id, vendor_profile_id == marketplace_vendor_id). Returns the booking's
// vendor_id (the event_vendors PK) or null when the couple hasn't booked this
// vendor. Prefers the resolve_event_vendor_for_contract() RPC; falls back to a
// direct query, then to null — so an unmigrated prod never breaks upload.
async function resolveEventVendorId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  vendorProfileId: string,
): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('resolve_event_vendor_for_contract', {
      p_event_id: eventId,
      p_vendor_profile_id: vendorProfileId,
    });
    if (error) console.error('[supabase-error] app/vendor-dashboard/contracts/actions.ts · rpc:resolve_event_vendor_for_contract', error);
    if (!error && typeof data === 'string') return data;
  } catch {
    /* RPC missing (pre-migration) — fall through to the direct query */
  }
  const { data, error } = await supabase
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId)
    .is('archived_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error('[supabase-error] app/vendor-dashboard/contracts/actions.ts · from:event_vendors.select', error);
  if (error) {
    // 42703 (column missing) / 42883 etc → graceful-degrade, link stays null.
    return null;
  }
  return (data?.vendor_id as string | undefined) ?? null;
}

// ----------------------------------------------------------------------------
// uploadVendorContract — vendor creates a draft contract row.
// FormData fields:
//   - file (File): the PDF
//   - event_id (UUID): which event/couple this is for
//   - title (string, 1..200)
//   - description (optional, ≤2000)
//   - order_id (optional UUID): link to a specific order
// ----------------------------------------------------------------------------

export async function uploadVendorContract(formData: FormData) {
  const { supabase, user, profile } = await ensureVendor();

  const file = formData.get('file');
  const eventId = String(formData.get('event_id') ?? '').trim();
  const title = String(formData.get('title') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim() || null;
  const orderId = String(formData.get('order_id') ?? '').trim() || null;

  if (!(file instanceof File)) {
    throw new Error('No contract file uploaded.');
  }
  if (!eventId) {
    throw new Error('Pick an event/couple this contract is for.');
  }
  if (title.length < 1 || title.length > 200) {
    throw new Error('Title must be 1–200 characters.');
  }
  if (description && description.length > 2000) {
    throw new Error('Description must be 2000 characters or fewer.');
  }

  const validation = validateContractFile(file);
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  // Verify vendor has a chat thread with this event (proves a relationship
  // exists). Without this, any vendor could upload contracts at any event.
  const { data: threadCheck } = await supabase
    .from('chat_threads')
    .select('thread_id')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!threadCheck) {
    throw new Error(
      'You can only upload contracts for events you are in conversation with. Start a thread with the couple first.',
    );
  }

  if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, eventId))) {
    throw new Error(NOT_YOUR_CLIENT);
  }

  // Booking↔contract linkage. Resolve the event_vendors booking this contract
  // covers — match on (event_id, marketplace_vendor_id == vendor_profile_id) —
  // so the couple's booking surface can show its contract status and a signed
  // contract can mark the booking. Best-effort: a contract may be uploaded
  // before the couple has booked the vendor, in which case there's no row to
  // link (event_vendor_id stays null and the booking simply has no contract).
  // Graceful-degrade if the column/RPC isn't present yet (pre-migration prod).
  const eventVendorId = await resolveEventVendorId(
    supabase,
    eventId,
    profile.vendor_profile_id,
  );

  const admin = createAdminClient();
  // An order id is a form value: it is linked only when it is this shop's order for this event.
  if (orderId) {
    const { data: order, error: orderError } = await admin
      .from('orders')
      .select('order_id')
      .eq('order_id', orderId)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle();
    if (orderError || !order) throw new Error('We couldn’t match that order to this event. Nothing was saved.');
  }

  // Push the PDF to R2. Key path: <vendor_profile_id>/<timestamp>_<rand>/<filename>
  const buffer = Buffer.from(await file.arrayBuffer());
  const stamp = Date.now();
  const random = Math.random().toString(36).slice(2, 10);
  const key = `${profile.vendor_profile_id}/${stamp}_${random}/${safeFileName(file.name)}`;

  let fileUrl: string;
  try {
    fileUrl = await r2Upload({
      bucket: R2_BUCKETS.vendorContracts,
      key,
      body: buffer,
      contentType: 'application/pdf',
    });
  } catch (e) {
    console.error('[contracts] r2Upload failed:', e);
    throw new Error('Could not upload the file. Try again.');
  }

  const insertRow: Record<string, unknown> = {
    vendor_profile_id: profile.vendor_profile_id,
    event_id: eventId,
    order_id: orderId,
    uploaded_by_user_id: user.id,
    title,
    description,
    file_url: fileUrl,
    file_name: file.name.slice(0, 200),
    file_size_bytes: file.size,
    mime_type: 'application/pdf',
    status: 'draft',
  };
  if (eventVendorId) insertRow.event_vendor_id = eventVendorId;

  let { data, error } = await admin
    .from('vendor_contracts')
    .insert(insertRow)
    .select('contract_id')
    .single();

  // Graceful-degrade: if event_vendor_id isn't a column yet (42703 on
  // pre-migration prod), retry without the linkage so contract upload never
  // breaks. The booking simply won't show this contract until backfilled.
  if (error && error.code === '42703' && 'event_vendor_id' in insertRow) {
    delete insertRow.event_vendor_id;
    ({ data, error } = await admin
      .from('vendor_contracts')
      .insert(insertRow)
      .select('contract_id')
      .single());
  }

  if (error || !data) {
    console.error('[contracts] insert vendor_contract failed:', error?.message);
    throw new Error(error?.message ?? 'Could not save the contract.');
  }

  revalidatePath('/vendor-dashboard/contracts');
  return redirect(`/vendor-dashboard/contracts/${data.contract_id}`);
}

// ----------------------------------------------------------------------------
// publishContractToCouple — flips a draft to 'sent_for_signature' which
// under the upload-only scope (owner lock later 2026-05-18) we treat as
// "visible to couple". The status vocabulary is kept from the original
// dual-sig schema; no signing happens, and the signature table itself
// (vendor_contract_signatures) was DROPPED on 2026-09-18 — never written to.
// Idempotent (no-ops if already published or cancelled).
// ----------------------------------------------------------------------------

export async function publishContractToCouple(formData: FormData) {
  const { supabase, user, profile } = await ensureVendor();
  const contractId = String(formData.get('contract_id') ?? '').trim();
  if (!contractId) throw new Error('Missing contract id.');

  const admin = createAdminClient();
  const { data: row } = await admin
    .from('vendor_contracts')
    .select('vendor_profile_id, status, event_id')
    .eq('contract_id', contractId)
    .maybeSingle();
  if (!row || row.vendor_profile_id !== profile.vendor_profile_id) {
    throw new Error('Contract not found.');
  }
  if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, row.event_id))) {
    throw new Error(NOT_YOUR_CLIENT);
  }
  if (row.status === 'cancelled') {
    throw new Error('Cancelled contracts cannot be re-published.');
  }
  if (row.status !== 'draft') return; // already visible — idempotent

  const { error } = await admin
    .from('vendor_contracts')
    .update({
      status: 'sent_for_signature',
      sent_for_signature_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('contract_id', contractId)
    .eq('status', 'draft');

  if (error) {
    throw new Error(error.message);
  }

  revalidateContractViews(revalidatePath, contractId, row.event_id);
}

// ----------------------------------------------------------------------------
// cancelContract — vendor pulls back a contract. Cancelled contracts no
// longer appear on the couple's view but stay in the DB for audit.
// ----------------------------------------------------------------------------

export async function cancelContract(formData: FormData) {
  const { supabase, user, profile } = await ensureVendor();
  const contractId = String(formData.get('contract_id') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 500) || null;
  if (!contractId) throw new Error('Missing contract id.');

  const admin = createAdminClient();
  const { data: row } = await admin
    .from('vendor_contracts')
    .select('vendor_profile_id, status, event_id')
    .eq('contract_id', contractId)
    .maybeSingle();
  if (!row || row.vendor_profile_id !== profile.vendor_profile_id) {
    throw new Error('Contract not found.');
  }
  if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, row.event_id))) {
    throw new Error(NOT_YOUR_CLIENT);
  }
  if (row.status === 'cancelled') return; // idempotent

  const { error } = await admin
    .from('vendor_contracts')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
      cancelled_by_user_id: user.id,
      cancelled_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq('contract_id', contractId);

  if (error) throw new Error(error.message);

  revalidateContractViews(revalidatePath, contractId, row.event_id);
}
