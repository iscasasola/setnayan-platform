'use server';

import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import {
  classifyPaymentLink,
  initialLinkModeration,
  isShopProActive,
  type PaymentMethodType,
} from '@/lib/vendor-payment-methods';
import { decodeQrFromR2 } from '@/lib/vendor-payment-methods.server';
import { parseClientRef, vendorPaymentQrPolicy } from '@/lib/r2-client-ref';
import { NeedsSecondStep, requireStrongSessionAction } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { routes } from '@/lib/routes';

/**
 * Where an answer lands: Your details › How clients pay you (step 5, 2026-10-14) — straight there, not through the
 * `/payment-options` forwarding stub, so the supplier sees the result on the fold they pressed in.
 */
const LANDING = '/vendor-dashboard/profile';

/**
 * ⚙ CUSTOMERS SETTINGS mounts this same editor ("Getting paid", owner 2026-10-28: "Customers ⚙ = getting paid + …").
 * A save made THERE comes back THERE — Customers with its ⚙ still open (`gear=1`) and the answer said inside the sheet
 * — never to Your details ("a save never resets the screen"). `return_to=customers` + `return_seg` say so; anything
 * else lands where it always has.
 */
function landingOf(formData: FormData): (kind: 'msg' | 'error', msg: string) => string {
  if (formData.get('return_to') === 'customers') {
    const seg = String(formData.get('return_seg') ?? '');
    const segQ = seg === 'dates' || seg === 'money' ? `seg=${seg}&` : '';
    return (kind, msg) => `/vendor-dashboard/customers?${segQ}gear=1&g${kind}=${encodeURIComponent(msg)}`;
  }
  return (kind, msg) => `${LANDING}?${kind}=${encodeURIComponent(msg)}#pay`;
}
function answers(formData: FormData): { flash: (msg: string) => never; fail: (msg: string) => never } {
  const to = landingOf(formData);
  return {
    flash: (msg) => redirect(to('msg', msg)),
    fail: (msg) => redirect(to('error', msg)),
  };
}

/** Where the code step sends the supplier back to: the screen they pressed in, without an old answer on it. */
function backOf(formData: FormData): string {
  if (formData.get('return_to') === 'customers') {
    const seg = String(formData.get('return_seg') ?? '');
    return `/vendor-dashboard/customers?${seg === 'dates' || seg === 'money' ? `seg=${seg}&` : ''}gear=1`;
  }
  return LANDING;
}

/**
 * 🔐 MONEY SETTINGS NEED THE SECOND STEP (PR 3 of #8879; owner 9 Dec, "B, payment settings only").
 *
 * Where couples pay this shop is the prize for a stolen password, so changing it needs a session that entered its
 * code (`aal2`) or signed in with a passkey: `requireStrongSessionAction`, the one reader (`lib/auth/assurance.ts`).
 * The database holds the same rule (M1, #8900: restrictive `aal` policies on `vendor_payment_methods`).
 *   · Not strong, authenticator set up → the code step (`/login/code`), then back to the screen they pressed in.
 *   · No authenticator yet → the same page's "Turn on two-step sign-in" (Q1: set it up first), then Profile.
 *   · The level could not be read → the code step, which reads again and says "Couldn't check" if that fails too.
 * It runs before anything is read or written, so nothing half-happens. Held by `money-needs-two-steps.test.ts`.
 *
 * Only while two-step sign-in is ON (`twoStepSignInOn`): off, nobody can set it up, so asking would lock every shop
 * out of its own payment options. The flag goes ON before M1, or with it.
 */
async function requireSecondStep(formData: FormData): Promise<void> {
  if (!twoStepSignInOn()) return;
  let setup: boolean | null = null;
  try {
    await requireStrongSessionAction();
  } catch (e) {
    if (!(e instanceof NeedsSecondStep)) throw e;
    setup = e.setup;
  }
  // `redirect` throws, so it stays outside the catch.
  if (setup !== null) redirect(routes.loginCode(backOf(formData), setup));
}

/** The database said no to a payment-options write (M1's rule, or the row isn't this shop's). Never its raw text. */
const NOT_CHANGED = 'That payment option was not changed. Refresh the page and try again.';
const NEEDS_TWO_STEP = 'Changing where clients pay you needs two-step sign-in. Turn it on in Profile › Sign-in & security.';
/** `42501` is Postgres "insufficient privilege": RLS refused the row. Anything else keeps the plain message. */
function writeRefused(error: { code?: string; message: string }): string {
  return error.code === '42501' ? NEEDS_TWO_STEP : error.message;
}

function str(raw: FormDataEntryValue | null, max = 200): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length ? t.slice(0, max) : null;
}

async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  return { supabase, userId: user.id, vendorProfileId: profile.vendor_profile_id };
}

export async function addPaymentMethod(formData: FormData) {
  // Typed on the NAMES so each call still narrows like the old module-level functions did.
  const answer = answers(formData);
  const flash: (msg: string) => never = answer.flash;
  const fail: (msg: string) => never = answer.fail;
  const { supabase, vendorProfileId } = await requireVendor();
  await requireSecondStep(formData);

  const methodType = str(formData.get('method_type')) as PaymentMethodType | null;
  if (methodType !== 'bank' && methodType !== 'qr' && methodType !== 'link') {
    fail('Pick a payment option type.');
  }

  const row: Record<string, unknown> = {
    vendor_profile_id: vendorProfileId,
    method_type: methodType,
    label: str(formData.get('label'), 80) ?? '',
    note: str(formData.get('note'), 200),
    is_shown: true,
  };

  // `moderation_status` is NOT part of `row` and must not be — `authenticated`
  // holds no INSERT privilege on it (migration 20271134376999), so naming it is
  // a hard permission failure rather than a silent ignore. Every row this
  // action inserts therefore lands 'pending_review'.
  //
  // The safe lanes below are still approved instantly, exactly as before — but
  // the approving write happens through the service-role client after the
  // insert, so it is a decision the server makes rather than a claim the
  // browser is trusted to send. A vendor POSTing straight to PostgREST skips
  // this code and lands in the review queue, which is the point.
  let autoApprove = false;

  if (methodType === 'bank') {
    // Bank details were auto-approved before by omitting the column and letting
    // the (then 'approved') DEFAULT fill it. That default is now
    // 'pending_review', so the intent has to be stated rather than inherited.
    autoApprove = true;
    const accountNumber = str(formData.get('account_number'), 64);
    if (!accountNumber) fail('Enter the account number or mobile.');
    row.provider = str(formData.get('provider'), 48);
    row.account_name = str(formData.get('account_name'), 96);
    row.account_number = accountNumber;
  } else if (methodType === 'qr') {
    const qrRef = str(formData.get('qr_r2_key'), 512);
    if (!qrRef) fail('Upload your QR image first.');
    // SEC-1: this ref was stored and fetched with no validation at all. Two
    // consequences: (a) decodeQrFromR2 → displayUrlForStoredAsset passes a
    // non-r2:// value through VERBATIM and then fetch()es it, which is an SSRF;
    // (b) the stored ref is presigned to COUPLES later
    // (lib/vendor-payment-methods.server.ts), so a foreign key parked here gets
    // signed for a third party. Pin it to this vendor's own payment-qr folder.
    if (!parseClientRef(qrRef, vendorPaymentQrPolicy(vendorProfileId))) {
      fail('That QR image reference isn’t valid — re-upload and try again.');
    }
    row.qr_r2_key = qrRef;
    // Server-side decode (anti-swap): store what the QR ACTUALLY encodes, not
    // what the vendor typed. If the image can't be read, keep the vendor's note
    // as a fallback and route the method to admin review.
    const decoded = await decodeQrFromR2(qrRef, vendorProfileId);
    if (decoded) {
      row.decoded_destination = decoded;
      autoApprove = true;
    } else {
      row.decoded_destination = str(formData.get('decoded_destination'), 256);
    }
  } else {
    // link — every paid size (owner 2026-11-22 "SAME FEATURES IN EVERY SIZE")
    // The final action — where a Pro-less shop is asked, and only while the
    // switch is on (vendorPaywallApplies). Off, every shop may add a link.
    if (vendorPaywallApplies(await isShopProActive(supabase, vendorProfileId)))
      fail('Payment links are part of every paid plan. Pick one on the Plans page to add this link.');
    const url = str(formData.get('link_url'), 512);
    if (!url) fail('Enter your payment link.');
    const cls = classifyPaymentLink(url);
    if (!cls.ok) fail(cls.reason ?? 'That link can’t be used.');
    const mod = initialLinkModeration(url);
    row.link_url = url;
    row.link_domain = mod.domain;
    autoApprove = mod.status === 'approved'; // allowlisted domain
  }

  const { data: inserted, error } = await supabase
    .from('vendor_payment_methods')
    .insert(row)
    .select('payment_method_id')
    .maybeSingle();
  if (error) fail(writeRefused(error));
  if (!inserted) fail(NOT_CHANGED);

  // The auto-approve lanes, performed by the server rather than asserted by the
  // client. Best-effort on purpose: if it fails the row stays 'pending_review',
  // which shows it to nobody and puts it in the admin queue — the safe
  // direction. `approved` is reported to the vendor only if the flip landed, so
  // the message can never promise a visibility the row does not have.
  let approved = false;
  if (autoApprove && inserted) {
    const admin = createAdminClient();
    const { error: modErr } = await admin
      .from('vendor_payment_methods')
      .update({ moderation_status: 'approved', updated_at: new Date().toISOString() })
      .eq('payment_method_id', (inserted as { payment_method_id: string }).payment_method_id);
    if (modErr) {
      console.error('[addPaymentMethod] auto-approve failed, left pending:', modErr.message);
    } else {
      approved = true;
    }
  }

  revalidatePath(LANDING);
  revalidatePath('/vendor-dashboard/customers');
  flash(
    approved
      ? 'Payment option saved — it’s now on your clients’ payment screen.'
      : 'Saved — it shows to clients once our team clears it (quick review).',
  );
}

export async function deletePaymentMethod(formData: FormData) {
  // Typed on the NAMES so each call still narrows like the old module-level functions did.
  const answer = answers(formData);
  const flash: (msg: string) => never = answer.flash;
  const fail: (msg: string) => never = answer.fail;
  const { supabase, vendorProfileId } = await requireVendor();
  await requireSecondStep(formData);
  const id = str(formData.get('payment_method_id'), 64);
  if (!id) fail('Missing payment option.');
  const { data, error } = await supabase
    .from('vendor_payment_methods')
    .delete()
    .eq('payment_method_id', id)
    .eq('vendor_profile_id', vendorProfileId)
    .select('payment_method_id');
  if (error) fail(writeRefused(error));
  // A refused delete matches no row and says nothing; never call that "removed".
  if (!data?.length) fail(NOT_CHANGED);
  revalidatePath(LANDING);
  revalidatePath('/vendor-dashboard/customers');
  flash('Payment option removed.');
}

export async function setPrimaryPaymentMethod(formData: FormData) {
  // Typed on the NAMES so each call still narrows like the old module-level functions did.
  const answer = answers(formData);
  const flash: (msg: string) => never = answer.flash;
  const fail: (msg: string) => never = answer.fail;
  const { supabase, vendorProfileId } = await requireVendor();
  await requireSecondStep(formData);
  const id = str(formData.get('payment_method_id'), 64);
  if (!id) fail('Missing payment option.');
  const nowIso = new Date().toISOString();
  // Clear the current primary first; the partial unique index guarantees one.
  await supabase
    .from('vendor_payment_methods')
    .update({ is_primary: false, updated_at: nowIso })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('is_primary', true);
  const { data, error } = await supabase
    .from('vendor_payment_methods')
    .update({ is_primary: true, updated_at: nowIso })
    .eq('payment_method_id', id)
    .eq('vendor_profile_id', vendorProfileId)
    .select('payment_method_id');
  if (error) fail(writeRefused(error));
  if (!data?.length) fail(NOT_CHANGED);
  revalidatePath(LANDING);
  revalidatePath('/vendor-dashboard/customers');
  flash('Primary payment option updated.');
}

export async function togglePaymentMethodShown(formData: FormData) {
  // Typed on the NAMES so each call still narrows like the old module-level functions did.
  const answer = answers(formData);
  const flash: (msg: string) => never = answer.flash;
  const fail: (msg: string) => never = answer.fail;
  const { supabase, vendorProfileId } = await requireVendor();
  await requireSecondStep(formData);
  const id = str(formData.get('payment_method_id'), 64);
  const currentlyShown = str(formData.get('is_shown')) === 'true';
  if (!id) fail('Missing payment option.');
  const { data, error } = await supabase
    .from('vendor_payment_methods')
    .update({ is_shown: !currentlyShown, updated_at: new Date().toISOString() })
    .eq('payment_method_id', id)
    .eq('vendor_profile_id', vendorProfileId)
    .select('payment_method_id');
  if (error) fail(writeRefused(error));
  if (!data?.length) fail(NOT_CHANGED);
  revalidatePath(LANDING);
  revalidatePath('/vendor-dashboard/customers');
  flash(!currentlyShown ? 'Now showing to clients.' : 'Hidden from clients.');
}
