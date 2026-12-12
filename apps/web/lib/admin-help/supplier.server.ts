import 'server-only';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { sendEmail } from '@/lib/email';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { ensureBusinessAlaga } from '@/lib/business-alaga-ensure';
import { runAutoVerifyOnSubmit } from '@/lib/auto-verify.server';
import { slotR2Key } from '@/lib/verification-paper-read';
import { SEAL_LABEL } from '@/lib/shop-seals';
import { UUID_RE, cleanHelpReason, landOn, type HelpOpResult } from './ops';
import {
  REREAD_SLOTS,
  SUPPLIER_AUDIT_ACTION,
  SUPPLIER_NOTICE,
  SUPPLIER_OP_GATE,
  badgeSetEmail,
  detailChangeEmail,
  diffShopDetails,
  isHandSetSeal,
  isSupplierOp,
  parseBadgeEnd,
  pickedSuspendReason,
  suspendEmail,
  unsuspendEmail,
  visibilityToRestore,
  type ShopDetails,
  type SupplierOp,
} from './supplier';

/**
 * The supplier ops of `adminFindAndHelp` (see `./ops.ts`; the pure half is `./supplier.ts`). Every op re-checks its
 * own admin area and level, reads the shop it acts on, writes through the service role, `.select()`s the row back,
 * records one `admin_audit_log` row, and answers where to land on `/admin/vendors/<id>`.
 *
 *   supplier.edit_details   ruling 15 — name · city · contact email · contact phone · categories, on a CLAIMED shop.
 *                           Each changed field is ALSO recorded as an applied `vendor_correction_requests` row: these
 *                           are the shop's locked identity fields (`LOCKED_IDENTITY_FIELD_KEYS`), and the corrections
 *                           desk's apply path (`applyCorrectionRequest`) is the shipped admin door for them — a plain
 *                           service-role update, with the shop-name rename carried to the business record
 *                           (`ensureBusinessAlaga`). No trigger guards these columns (only the web address has one,
 *                           and it is not editable here). The owner gets one email per change.
 *   supplier.suspend        ruling 16 — the shop's suspended state is the one every gate already reads:
 *   supplier.unsuspend      `fraud_suspended_at` (booking trigger, `is_findable`, `shopBookingRefusal`) with
 *                           `public_visibility = 'hidden'` (the page comes down — `isShopLive` / `shopPageGate`), exactly
 *                           as the fraud desk's freeze writes them. No new column. A put-back lifts only a suspension
 *                           THIS door made (matched to its audit row) and restores the visibility stored there; a
 *                           fraud-desk suspension is lifted on the fraud desk.
 *   supplier.badge_set      ruling 17 — a seal by hand with a reason and an end date (`shop_seal_overrides`, worn by
 *   supplier.badge_end      `readShopSeals` until `ends_at`); "End now" takes it off early.
 *   supplier.rerun_checks   ruling 18 — the shipped automatic check (`runAutoVerifyOnSubmit`) with `rerunByAdminUserId`:
 *                           always held for a person, never approves; its log row is what the verify desk shows.
 *   supplier.reread_papers  the verify desk's own "Read it again" (`readVerificationPaper`), for every paper on the
 *                           latest application, after the response. It writes only `doc_uploads[slot].read`.
 */

type Admin = ReturnType<typeof createAdminClient>;

type ShopRow = ShopDetails & {
  vendor_profile_id: string;
  user_id: string | null;
  business_slug: string | null;
  public_visibility: string | null;
  fraud_suspended_at: string | null;
  fraud_banned_at: string | null;
};

const SHOP_COLUMNS =
  'vendor_profile_id, user_id, business_name, business_slug, location_city, contact_email, contact_phone, services, public_visibility, fraud_suspended_at, fraud_banned_at';

const recordPath = (shopId: string) => `/admin/vendors/${shopId}`;
const ANCHOR_ACTIONS = 'shop-actions';
const ANCHOR_VERIFY = 'verification';

/** A saved landing carries the sentence as `msg`, so the app-wide toast says it in words (never the raw code). */
function saved(shopId: string, code: string, anchor: string): HelpOpResult {
  return landOn(recordPath(shopId), 'saved', code, { msg: SUPPLIER_NOTICE[code] ?? null }, anchor);
}
function refused(shopId: string, code: string, anchor: string): HelpOpResult {
  return landOn(recordPath(shopId), 'error', code, {}, anchor);
}

async function audit(
  admin: Admin,
  op: SupplierOp,
  row: { targetTable: string; targetId: string; adminUserId: string; before?: unknown; after?: unknown; reason?: string | null; metadata?: Record<string, unknown> },
): Promise<void> {
  const { error } = await admin.from('admin_audit_log').insert({
    action: SUPPLIER_AUDIT_ACTION[op],
    area: SUPPLIER_OP_GATE[op].area,
    target_table: row.targetTable,
    target_id: row.targetId,
    actor_user_id: row.adminUserId,
    before_json: (row.before ?? null) as never,
    after_json: (row.after ?? null) as never,
    reason: row.reason ?? null,
    metadata: (row.metadata ?? {}) as never,
  });
  if (error) {
    console.error(`[admin-help/supplier] AUDIT WRITE FAILED (${op}) for ${row.targetId} — it happened and is unrecorded: ${error.message}`);
  }
}

/** Best-effort, after the response: one email to the shop owner's account address. Never affects the write. */
function emailOwner(ownerUserId: string | null, mails: Array<{ subject: string; text: string }>): void {
  if (!ownerUserId || mails.length === 0) return;
  after(async () => {
    try {
      const admin = createAdminClient();
      const { data } = await admin.from('users').select('email').eq('user_id', ownerUserId).maybeSingle();
      const to = (data as { email?: string | null } | null)?.email;
      if (!to) return;
      for (const m of mails) await sendEmail({ to, subject: m.subject, text: m.text });
    } catch (e) {
      console.error('[admin-help/supplier] owner email failed', e instanceof Error ? e.message : String(e));
    }
  });
}

function revalidateShop(shop: ShopRow): void {
  revalidateShopPage(shop.vendor_profile_id, shop.business_slug);
  revalidatePath(recordPath(shop.vendor_profile_id));
  revalidatePath('/admin/vendors');
}

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === 'string' ? v : '';
}

export async function handleSupplierOp(op: string, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const shopId = str(formData, 'vendor_profile_id').trim();
  if (!UUID_RE.test(shopId)) return landOn('/admin/accounts', 'error', 'help_bad_input', { tab: 'vendors' });
  if (!isSupplierOp(op)) return refused(shopId, 'help_bad_input', ANCHOR_ACTIONS);
  const anchor = op === 'supplier.rerun_checks' || op === 'supplier.reread_papers' ? ANCHOR_VERIFY : ANCHOR_ACTIONS;

  // 1 · the admin area and level this op needs.
  const gate = SUPPLIER_OP_GATE[op];
  if (await adminCanRefusal(gate.area, gate.level)) return refused(shopId, 'help_not_allowed', anchor);

  // 2 · the shop, read on the service role. Unread is not "missing".
  const admin = createAdminClient();
  const { data, error } = await admin.from('vendor_profiles').select(SHOP_COLUMNS).eq('vendor_profile_id', shopId).maybeSingle();
  if (error) {
    logQueryError('admin-help/supplier:shop', error, { shopId });
    return refused(shopId, 'help_shop_unread', anchor);
  }
  if (!data) return refused(shopId, 'help_shop_missing', anchor);
  const shop = data as unknown as ShopRow;

  switch (op) {
    case 'supplier.edit_details':
      return editDetails(admin, shop, formData, adminUserId);
    case 'supplier.suspend':
      return suspend(admin, shop, formData, adminUserId);
    case 'supplier.unsuspend':
      return unsuspend(admin, shop, formData, adminUserId);
    case 'supplier.badge_set':
      return badgeSet(admin, shop, formData, adminUserId);
    case 'supplier.badge_end':
      return badgeEnd(admin, shop, formData, adminUserId);
    case 'supplier.rerun_checks':
      return rerunChecks(admin, shop, adminUserId);
    case 'supplier.reread_papers':
      return rereadPapers(admin, shop, adminUserId);
  }
}

// ── (15) ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function editDetails(admin: Admin, shop: ShopRow, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  // A shop nobody has claimed keeps its own door ("Edit this unclaimed shop", `saveUnclaimedVendorProfile`).
  if (!shop.user_id) return refused(id, 'help_not_claimed', ANCHOR_ACTIONS);
  const reason = cleanHelpReason(formData.get('reason'));
  if (!reason) return refused(id, 'help_reason_required', ANCHOR_ACTIONS);

  const parsed = diffShopDetails(shop, {
    business_name: str(formData, 'business_name'),
    location_city: str(formData, 'location_city'),
    contact_email: str(formData, 'contact_email'),
    contact_phone: str(formData, 'contact_phone'),
    services: formData.getAll('services').filter((v): v is string => typeof v === 'string'),
  });
  if (!parsed.ok) return refused(id, parsed.code, ANCHOR_ACTIONS);
  if (parsed.changes.length === 0) return saved(id, 'help_details_same', ANCHOR_ACTIONS);

  // The five fields are written by NAME (the unchanged ones keep their own value), so the home-shelf guard can read
  // which columns this write touches instead of counting an unreadable patch.
  const next = new Map<string, unknown>(parsed.changes.map((c) => [c.field, c.value]));
  const keep = (field: keyof ShopRow) => (next.has(field) ? next.get(field) : shop[field]);
  const { data: written, error } = await admin
    .from('vendor_profiles')
    .update({
      updated_at: new Date().toISOString(),
      business_name: keep('business_name'),
      location_city: keep('location_city'),
      contact_email: keep('contact_email'),
      contact_phone: keep('contact_phone'),
      services: keep('services'),
    })
    .eq('vendor_profile_id', id)
    .not('user_id', 'is', null)
    .select('vendor_profile_id, business_name, location_city, contact_email, contact_phone, services');
  if (error) {
    logQueryError('admin-help/supplier:edit_details', error, { shopId: id });
    return refused(id, 'help_write_failed', ANCHOR_ACTIONS);
  }
  if (!written || written.length === 0) return refused(id, 'help_write_failed', ANCHOR_ACTIONS);

  // A new shop name renames the business record too — the corrections desk's apply does the same.
  const nameChange = parsed.changes.find((c) => c.field === 'business_name');
  if (nameChange) {
    await ensureBusinessAlaga(admin, { ownerUserId: shop.user_id, vendorProfileId: id, shopName: String(nameChange.value) });
  }

  // The durable per-field record, on the corrections ledger (as `correctShopAddress` writes it). Best-effort: the
  // change has landed; a ledger hiccup must not read as a failed save.
  const nowIso = new Date().toISOString();
  const rawOf = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : null);
  const { error: ledgerErr } = await admin.from('vendor_correction_requests').insert(
    parsed.changes.map((c) => ({
      vendor_profile_id: id,
      field_key: c.field,
      current_value: rawOf(shop[c.field]),
      requested_value: rawOf(c.value),
      note: reason,
      status: 'applied',
      resolved_at: nowIso,
      resolved_by: adminUserId,
    })),
  );
  if (ledgerErr) console.error('[admin-help/supplier] corrections ledger write failed', ledgerErr.message);

  await audit(admin, 'supplier.edit_details', {
    targetTable: 'vendor_profiles',
    targetId: id,
    adminUserId,
    reason,
    before: Object.fromEntries(parsed.changes.map((c) => [c.field, shop[c.field]])),
    after: Object.fromEntries(parsed.changes.map((c) => [c.field, c.value])),
    metadata: { fields: parsed.changes.map((c) => c.field) },
  });

  revalidateShop(shop);
  revalidatePath('/admin/corrections');
  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/vendor-dashboard/profile');
  const shopName = (nameChange ? String(nameChange.value) : shop.business_name?.trim()) || 'Your shop';
  emailOwner(shop.user_id, parsed.changes.map((c) => detailChangeEmail(shopName, c, reason)));
  return saved(id, 'help_details_saved', ANCHOR_ACTIONS);
}

// ── (16) ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function suspend(admin: Admin, shop: ShopRow, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const reason = pickedSuspendReason(formData.get('reason_pick'), formData.get('reason_other'));
  if (!reason) return refused(id, 'help_reason_required', ANCHOR_ACTIONS);
  if (shop.fraud_banned_at) return refused(id, 'help_banned', ANCHOR_ACTIONS);
  if (shop.fraud_suspended_at) return refused(id, 'help_already_suspended', ANCHOR_ACTIONS);

  const nowIso = new Date().toISOString();
  const { data: written, error } = await admin
    .from('vendor_profiles')
    .update({ fraud_suspended_at: nowIso, public_visibility: 'hidden' })
    .eq('vendor_profile_id', id)
    .is('fraud_suspended_at', null)
    .is('fraud_banned_at', null)
    .select('vendor_profile_id, fraud_suspended_at, public_visibility');
  if (error) {
    logQueryError('admin-help/supplier:suspend', error, { shopId: id });
    return refused(id, 'help_write_failed', ANCHOR_ACTIONS);
  }
  const row = (written ?? [])[0] as { fraud_suspended_at: string; public_visibility: string } | undefined;
  if (!row) return refused(id, 'help_already_suspended', ANCHOR_ACTIONS);

  await audit(admin, 'supplier.suspend', {
    targetTable: 'vendor_profiles',
    targetId: id,
    adminUserId,
    reason,
    before: { public_visibility: shop.public_visibility, fraud_suspended_at: null },
    after: { public_visibility: row.public_visibility, fraud_suspended_at: row.fraud_suspended_at },
    // The put-back matches THIS stamp, so it can never lift a fraud-desk freeze by mistake.
    metadata: { manual: true, suspended_at: row.fraud_suspended_at },
  });

  revalidateShop(shop);
  clearHomeShelf('shops');
  revalidatePath('/');
  revalidatePath('/admin/fraud');
  emailOwner(shop.user_id, [suspendEmail(shop.business_name?.trim() || 'Your shop', reason)]);
  return saved(id, 'help_shop_suspended', ANCHOR_ACTIONS);
}

async function unsuspend(admin: Admin, shop: ShopRow, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const reason = cleanHelpReason(formData.get('reason'));
  if (!reason) return refused(id, 'help_reason_required', ANCHOR_ACTIONS);
  if (shop.fraud_banned_at) return refused(id, 'help_banned', ANCHOR_ACTIONS);
  if (!shop.fraud_suspended_at) return refused(id, 'help_not_suspended', ANCHOR_ACTIONS);

  // Was it THIS door's suspension? The newest manual suspend row must carry the very stamp on the shop now.
  const { data: rows, error: readErr } = await admin
    .from('admin_audit_log')
    .select('before_json, metadata')
    .eq('action', SUPPLIER_AUDIT_ACTION['supplier.suspend'])
    .eq('target_id', id)
    .order('created_at', { ascending: false })
    .limit(1);
  if (readErr) {
    logQueryError('admin-help/supplier:unsuspend-audit', readErr, { shopId: id });
    return refused(id, 'help_shop_unread', ANCHOR_ACTIONS);
  }
  const last = (rows ?? [])[0] as { before_json: { public_visibility?: unknown } | null; metadata: { suspended_at?: unknown } | null } | undefined;
  const stamp = typeof last?.metadata?.suspended_at === 'string' ? new Date(last.metadata.suspended_at).getTime() : NaN;
  if (!last || stamp !== new Date(shop.fraud_suspended_at).getTime()) return refused(id, 'help_suspended_by_fraud', ANCHOR_ACTIONS);
  const restore = visibilityToRestore(last.before_json?.public_visibility);

  const { data: written, error } = await admin
    .from('vendor_profiles')
    .update({ fraud_suspended_at: null, public_visibility: restore })
    .eq('vendor_profile_id', id)
    .eq('fraud_suspended_at', shop.fraud_suspended_at)
    .is('fraud_banned_at', null)
    .select('vendor_profile_id, fraud_suspended_at, public_visibility');
  if (error) {
    logQueryError('admin-help/supplier:unsuspend', error, { shopId: id });
    return refused(id, 'help_write_failed', ANCHOR_ACTIONS);
  }
  const row = (written ?? [])[0] as { public_visibility: string } | undefined;
  if (!row) return refused(id, 'help_not_suspended', ANCHOR_ACTIONS);

  await audit(admin, 'supplier.unsuspend', {
    targetTable: 'vendor_profiles',
    targetId: id,
    adminUserId,
    reason,
    before: { public_visibility: shop.public_visibility, fraud_suspended_at: shop.fraud_suspended_at },
    after: { public_visibility: row.public_visibility, fraud_suspended_at: null },
    metadata: { manual: true },
  });

  revalidateShop(shop);
  clearHomeShelf('shops');
  revalidatePath('/');
  revalidatePath('/admin/fraud');
  emailOwner(shop.user_id, [unsuspendEmail(shop.business_name?.trim() || 'Your shop', reason)]);
  return saved(id, 'help_shop_unsuspended', ANCHOR_ACTIONS);
}

// ── (17) ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function badgeSet(admin: Admin, shop: ShopRow, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const seal = formData.get('seal');
  if (!isHandSetSeal(seal)) return refused(id, 'help_badge_pick', ANCHOR_ACTIONS);
  const now = new Date();
  const endsAt = parseBadgeEnd(formData.get('ends_on'), now);
  if (!endsAt) return refused(id, 'help_badge_end_bad', ANCHOR_ACTIONS);
  const reason = cleanHelpReason(formData.get('reason'));
  if (!reason) return refused(id, 'help_reason_required', ANCHOR_ACTIONS);

  const { data: running, error: runErr } = await admin
    .from('shop_seal_overrides')
    .select('seal_override_id')
    .eq('vendor_profile_id', id)
    .eq('seal', seal)
    .is('ended_at', null)
    .gt('ends_at', now.toISOString())
    .limit(1);
  if (runErr) {
    logQueryError('admin-help/supplier:badge-running', runErr, { shopId: id });
    return refused(id, 'help_shop_unread', ANCHOR_ACTIONS);
  }
  if ((running ?? []).length > 0) return refused(id, 'help_badge_running', ANCHOR_ACTIONS);

  const { data: inserted, error } = await admin
    .from('shop_seal_overrides')
    .insert({ vendor_profile_id: id, seal, reason, set_by: adminUserId, ends_at: endsAt } as never)
    .select('seal_override_id, seal, starts_at, ends_at')
    .maybeSingle();
  if (error || !inserted) {
    if (error) logQueryError('admin-help/supplier:badge-set', error, { shopId: id });
    return refused(id, 'help_write_failed', ANCHOR_ACTIONS);
  }
  const row = inserted as { seal_override_id: string; seal: string; starts_at: string; ends_at: string };

  await audit(admin, 'supplier.badge_set', {
    targetTable: 'shop_seal_overrides',
    targetId: row.seal_override_id,
    adminUserId,
    reason,
    after: row,
    metadata: { vendor_profile_id: id },
  });

  revalidateShop(shop);
  revalidatePath('/vendor-dashboard/services');
  const endsOn = new Date(row.ends_at).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
  emailOwner(shop.user_id, [badgeSetEmail(shop.business_name?.trim() || 'Your shop', SEAL_LABEL[seal], endsOn, reason)]);
  return saved(id, 'help_badge_set', ANCHOR_ACTIONS);
}

async function badgeEnd(admin: Admin, shop: ShopRow, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const overrideId = str(formData, 'seal_override_id');
  if (!UUID_RE.test(overrideId)) return refused(id, 'help_bad_input', ANCHOR_ACTIONS);
  const reason = cleanHelpReason(formData.get('reason'));
  if (!reason) return refused(id, 'help_reason_required', ANCHOR_ACTIONS);

  const nowIso = new Date().toISOString();
  const { data: written, error } = await admin
    .from('shop_seal_overrides')
    .update({ ended_at: nowIso, ended_by: adminUserId, ended_reason: reason } as never)
    .eq('seal_override_id', overrideId)
    .eq('vendor_profile_id', id)
    .is('ended_at', null)
    .gt('ends_at', nowIso)
    .select('seal_override_id, seal, ends_at, ended_at');
  if (error) {
    logQueryError('admin-help/supplier:badge-end', error, { shopId: id });
    return refused(id, 'help_write_failed', ANCHOR_ACTIONS);
  }
  const row = (written ?? [])[0];
  if (!row) return refused(id, 'help_badge_not_running', ANCHOR_ACTIONS);

  await audit(admin, 'supplier.badge_end', {
    targetTable: 'shop_seal_overrides',
    targetId: overrideId,
    adminUserId,
    reason,
    after: row,
    metadata: { vendor_profile_id: id },
  });
  revalidateShop(shop);
  revalidatePath('/vendor-dashboard/services');
  return saved(id, 'help_badge_ended', ANCHOR_ACTIONS);
}

// ── (18) ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function latestApplication(admin: Admin, shopId: string): Promise<{ application_id: string; doc_uploads: unknown } | null | 'unread'> {
  const { data, error } = await admin
    .from('vendor_verification_applications')
    .select('application_id, doc_uploads')
    .eq('vendor_profile_id', shopId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logQueryError('admin-help/supplier:application', error, { shopId });
    return 'unread';
  }
  return (data as { application_id: string; doc_uploads: unknown } | null) ?? null;
}

async function rerunChecks(admin: Admin, shop: ShopRow, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const app = await latestApplication(admin, id);
  if (app === 'unread') return refused(id, 'help_shop_unread', ANCHOR_VERIFY);
  if (!app) return refused(id, 'help_no_application', ANCHOR_VERIFY);

  // The shipped check, held for a person whatever it finds (ruling 18). Its own `vendor_verification_auto_check`
  // row — actor this admin, `rerun_by_admin` — is this op's one audit row AND what the verify desk shows.
  await runAutoVerifyOnSubmit({ admin, applicationId: app.application_id, vendorProfileId: id, rerunByAdminUserId: adminUserId });

  revalidatePath('/admin/verify');
  revalidatePath(recordPath(id));
  return saved(id, 'help_checks_rerun', ANCHOR_VERIFY);
}

async function rereadPapers(admin: Admin, shop: ShopRow, adminUserId: string): Promise<HelpOpResult> {
  const id = shop.vendor_profile_id;
  const app = await latestApplication(admin, id);
  if (app === 'unread') return refused(id, 'help_shop_unread', ANCHOR_VERIFY);
  const slots = app ? REREAD_SLOTS.filter((k) => slotR2Key(app.doc_uploads, k)) : [];
  if (!app || slots.length === 0) return refused(id, 'help_no_application', ANCHOR_VERIFY);

  await audit(admin, 'supplier.reread_papers', {
    targetTable: 'vendor_verification_applications',
    targetId: app.application_id,
    adminUserId,
    metadata: { vendor_profile_id: id, slots },
  });

  // The verify desk's own "Read it again", after the response: a model read takes seconds per paper.
  const applicationId = app.application_id;
  after(async () => {
    const { readVerificationPaper } = await import('@/lib/verification-paper-read.server');
    for (const slotKey of slots) await readVerificationPaper({ admin: createAdminClient(), applicationId, slotKey });
    revalidatePath('/admin/verify');
  });
  return saved(id, 'help_papers_rereading', ANCHOR_VERIFY);
}
