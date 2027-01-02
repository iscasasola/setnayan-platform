'use server';

import { shopRefusal } from '@/lib/shop-refusal';
import { shopSaveRefused } from '@/lib/shop-save-refused';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { settlePapersHold } from '@/lib/papers-hold.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  fetchOwnVendorProfile,
  type VendorProfileRow,
} from '@/lib/vendor-profile';
import {
  markVendorPendingReview,
  revertVendorPendingReview,
} from '@/lib/vendor-verification-state';
import { displayUrlForPrivateStoredAsset, displayUrlForStoredAsset } from '@/lib/uploads';
import {
  looksLikeStorageRef,
  parseClientRef,
  vendorOwnedMediaPolicy,
  vendorVerificationDocPolicy,
} from '@/lib/r2-client-ref';
import { notifyAdminsApplicationSubmitted } from '@/lib/vendor-status-notify';
import {
  CLIENT_REFERENCES_MAX,
  PORTFOLIO_MAX,
  SOCIAL_PLATFORM_KEYS,
  VENDOR_DOC_SLOTS,
  addBusinessDays,
  countCompleteVendorSlots,
  emptyClientReference,
  PapersAreTheOwners,
  fetchLatestApplication,
  parsePortfolioRefs,
  parseVerificationState,
  recommendedApplicationType,
  requiredDocsComplete,
  seedDraftAfterSendBack,
  resolveApplicationFeeCentavos,
  verificationSubmitMissing,
  type ApplicationStatus,
  type ClientReference,
  type DocUploadMap,
} from '@/lib/vendor-verification';
import { DOC_SLOT_KEYS, buildSlotValue } from '@/lib/vendor-verification-slots';
import { parseRegistrationNumber, UNIQUE_VIOLATION } from '@/lib/vendor-registration-number';
import { PAIR_COLUMNS } from '@/lib/verification-pairs';
import { isReadableSlotKey, slotR2Key } from '@/lib/verification-paper-read';
import { casMerge, dropWaiting, fileTypedValues, openSealedSlot, registrationNumberOnPaper, removeFiledPaper, type IntakeReport, type IntakeSlot } from '@/lib/paper-intake';
import { MAX_FILES_PER_INTAKE, deletePaperFile, intakePapers, paperSealKey } from '@/lib/paper-intake.server';
import { runAutoVerifyOnSubmit } from '@/lib/auto-verify.server';
import { REGISTRATION_CLAIM_FAILED_ACTION } from '@/lib/verification-checks';
import { haversineKm } from '@/lib/geo';
import { manilaDateKey, renewalOpenOn } from '@/lib/verified-badge';
import { seedRenewalDraft } from '@/lib/papers-renewal';
import {
  LOCKED_IDENTITY_FIELD_KEYS,
  VERIFIED_LOCK_ERROR,
  fetchVerifiedLock,
} from '@/lib/vendor-corrections';
import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidateShopPage } from '@/lib/shop-page-cache';

/**
 * Server actions behind the INLINE verification documents row on My Shop (owner
 * 2026-07-02: surface the 12-doc checklist inline instead of a deep-link). They
 * are the non-redirecting twins of `verify/actions.ts` — that page's actions
 * `redirect()` to /verify, which would navigate away from My Shop, so these
 * return values for `useActionState` instead. The redirecting /verify flow is
 * untouched; both share `buildSlotValue` + `DOC_SLOT_KEYS`.
 */

const VENDOR_TOTAL = VENDOR_DOC_SLOTS.length;
const VENDOR_SLOT_KEYS: ReadonlySet<string> = new Set(VENDOR_DOC_SLOTS.map((s) => s.key));

export type InlineDocsPayload = {
  applicationId: string | null;
  status: ApplicationStatus | null;
  /** Draft or fresh → the vendor can still upload. Submitted/approved → read-only. */
  editable: boolean;
  docMap: DocUploadMap;
  /** r2 ref → presigned display URL, for the FileUpload thumbnails. */
  seedDisplayUrls: Record<string, string>;
  /** How many of the vendor's own 8 items are in. */
  vendorComplete: number;
  vendorTotal: number;
  /** docs_complete — the 3 required papers are in (2026-11-14: the one fact the admin queue reads). */
  allComplete: boolean;
  /** Government registration number the vendor typed (raw, for the input's
   *  current value). Null when never submitted. Soft-probed so a pre-migration
   *  database degrades to null instead of crashing the read. */
  registrationNumberRaw: string | null;
  /** TRUE when the last submitted number COLLIDED with another shop's — the
   *  application is flagged for admin review (not hard-blocked). */
  registrationNumberNeedsReview: boolean;
  /**
   * The typed detail beside each paper — the six identity columns, soft-probed
   * (owner 2026-09-09). All null on both production shops today.
   */
  identityValues: Record<string, string | null>;
};

/**
 * Soft probe for the vendor's registration-number columns
 * (migration 20270925937630). Returns defaults on ANY error so a pre-migration
 * database serves the docs surface instead of crashing.
 */
async function fetchRegistrationNumberState(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ raw: string | null; needsReview: boolean }> {
  try {
    const { data, error } = await supabase
      // `vendor_profiles_self` (migration 20271217955839), never the table —
      // both columns are off `authenticated`'s allowlist and this probe returns
      // defaults on ANY error, so the table would silently read "not on file".
      .from('vendor_profiles_self')
      .select('registration_number_raw,registration_number_needs_review')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (error) {
      logQueryError('inline-docs-actions.ts: fetchRegistrationNumberState vendor_profiles_self', error, {
        vendor_profile_id: vendorProfileId,
      });
    }
    if (error || !data) return { raw: null, needsReview: false };
    const row = data as {
      registration_number_raw?: string | null;
      registration_number_needs_review?: boolean | null;
    };
    return {
      raw: row.registration_number_raw ?? null,
      needsReview: Boolean(row.registration_number_needs_review),
    };
  } catch {
    return { raw: null, needsReview: false };
  }
}

export type DocSlotSaveResult =
  | {
      ok: true;
      vendorComplete: number;
      vendorTotal: number;
      allComplete: boolean;
      /** One upload place (intent=intake): what happened to each file / page. */
      reports?: IntakeReport[];
    }
  | { ok: false; error: string };

async function requireVendorId(): Promise<{
  supabase: SupabaseClient;
  vendorProfileId: string;
  profile: VendorProfileRow;
  userId: string;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return null;
  return { supabase, vendorProfileId: profile.vendor_profile_id, profile, userId: user.id };
}

const LOCKED_STATUSES: ReadonlySet<ApplicationStatus> = new Set<ApplicationStatus>([
  'pending_review',
  'in_review',
  'approved',
]);

async function buildSeedDisplayUrls(
  docMap: DocUploadMap,
  vendorProfileId: string,
): Promise<Record<string, string>> {
  const entries: Array<[string, string]> = [];
  // 🔒 The generic signer is public-bucket-only (N4 part 3). A verification
  // paper lives in the PRIVATE vendor-verification bucket, so it is signed
  // through the dedicated signer — and only from THIS shop's own
  // `vendors/<id>/verification/` folder, the same policy its writer checks. A
  // portfolio photo in the same map is public media and keeps the public path.
  const sign = async (ref: string) =>
    (await displayUrlForStoredAsset(ref)) ??
    (await displayUrlForPrivateStoredAsset(ref, vendorVerificationDocPolicy(vendorProfileId)));
  await Promise.all(
    Object.values(docMap).flatMap((entry) => {
      if (!entry) return [];
      if (Array.isArray(entry)) {
        // Only file arrays carry r2_key refs (parsePortfolioRefs skips the
        // structured client_references rows, which have no thumbnail).
        return parsePortfolioRefs(entry).map(async (ref) => {
          const url = await sign(ref);
          if (url) entries.push([ref, url]);
        });
      }
      if (typeof entry === 'object' && 'r2_key' in entry && entry.r2_key) {
        const ref = entry.r2_key as string;
        return [
          sign(ref).then((url) => {
            if (url) entries.push([ref, url]);
          }),
        ];
      }
      return [];
    }),
  );
  return Object.fromEntries(entries);
}

/**
 * Lazy loader for the inline Documents row — called on FIRST expand only, so My
 * Shop never presigns doc thumbnails unless the vendor opens Documents.
 *
 * For an EDITABLE vendor it FIND-OR-CREATES the single draft HERE, on expand, so
 * every subsequent per-slot auto-save writes into the same row. Creating it once
 * on expand (rather than per-upload) closes the concurrent-double-insert race:
 * two back-to-back uploads (or a multi-file slot firing onChange per file) each
 * used to run their own `resolveEditableDraft`, find no draft, and INSERT their
 * own — silently splitting the documents across two drafts. At most one draft
 * per vendor: an existing draft is reused; a submitted/approved application is
 * shown read-only and never gets a new draft. (The client `!loading` guard
 * prevents a double-click from calling this twice concurrently.)
 */
export async function loadInlineDocs(): Promise<InlineDocsPayload> {
  const empty: InlineDocsPayload = {
    applicationId: null,
    status: null,
    editable: false,
    docMap: {},
    seedDisplayUrls: {},
    vendorComplete: 0,
    vendorTotal: VENDOR_TOTAL,
    allComplete: false,
    registrationNumberRaw: null,
    registrationNumberNeedsReview: false,
    identityValues: {},
  };
  const auth = await requireVendorId();
  if (!auth) return empty;

  const identity = await loadVerificationIdentityFields();

  const regNumber = await fetchRegistrationNumberState(auth.supabase, auth.vendorProfileId);

  // A read that failed throws, and the screen says it couldn't load them: "none on file" would start a second, empty draft.
  const app = await fetchLatestApplication(auth.supabase, auth.vendorProfileId);
  const status = (app?.status as ApplicationStatus | undefined) ?? null;

  // 🔁 Approved, and the renewal is open → the same upload place, with last year's good papers kept. Drawn only: the
  // renewal draft is started by the first upload (`resolveEditableDraft`), never by opening this step.
  const renewal = status === 'approved' ? await renewalIsOpen(auth.vendorProfileId) : false;
  // Not read → the screen says it couldn't load the papers, never "Setnayan checked these" over a renewal that is due.
  if (renewal === null) throw new Error('renewal day not read');
  if (renewal && app) {
    const docMap = renewalSeedOf(app);
    return {
      ...empty,
      status: 'draft',
      editable: true,
      docMap,
      seedDisplayUrls: await buildSeedDisplayUrls(docMap, auth.vendorProfileId),
      vendorComplete: countCompleteVendorSlots(docMap),
      allComplete: requiredDocsComplete(docMap),
      registrationNumberRaw: regNumber.raw,
      registrationNumberNeedsReview: regNumber.needsReview,
      identityValues: identity.values,
    };
  }

  // Submitted / approved → read-only view of that application's own docs.
  if (status != null && LOCKED_STATUSES.has(status) && app) {
    const docMap = (app.doc_uploads ?? {}) as DocUploadMap;
    return {
      applicationId: app.application_id,
      status,
      editable: false,
      docMap,
      seedDisplayUrls: await buildSeedDisplayUrls(docMap, auth.vendorProfileId),
      vendorComplete: countCompleteVendorSlots(docMap),
      vendorTotal: VENDOR_TOTAL,
      allComplete: Boolean(app.docs_complete),
      registrationNumberRaw: regNumber.raw,
      registrationNumberNeedsReview: regNumber.needsReview,
      identityValues: identity.values,
    };
  }

  // Existing draft → reuse it (we already fetched it as the latest row).
  if (status === 'draft' && app) {
    const docMap = (app.doc_uploads ?? {}) as DocUploadMap;
    return {
      applicationId: app.application_id,
      status: 'draft',
      editable: true,
      docMap,
      seedDisplayUrls: await buildSeedDisplayUrls(docMap, auth.vendorProfileId),
      vendorComplete: countCompleteVendorSlots(docMap),
      vendorTotal: VENDOR_TOTAL,
      allComplete: Boolean(app.docs_complete),
      registrationNumberRaw: regNumber.raw,
      registrationNumberNeedsReview: regNumber.needsReview,
      identityValues: identity.values,
    };
  }

  // Fresh / rejected / withdrawn → create the single draft NOW so uploads share
  // one row (empty, or — after a send-back that named its papers — seeded with
  // the kept ones). A transient insert failure degrades to an empty editable
  // view; the first upload will retry the create.
  const draft = await resolveEditableDraft(auth.supabase, auth.vendorProfileId);
  if (!draft.ok)
    return {
      ...empty,
      editable: true,
      registrationNumberRaw: regNumber.raw,
      registrationNumberNeedsReview: regNumber.needsReview,
      identityValues: identity.values,
    };
  return {
    applicationId: draft.applicationId,
    status: 'draft',
    editable: true,
    docMap: draft.docMap,
    seedDisplayUrls: await buildSeedDisplayUrls(draft.docMap, auth.vendorProfileId),
    vendorComplete: countCompleteVendorSlots(draft.docMap),
    vendorTotal: VENDOR_TOTAL,
    allComplete: requiredDocsComplete(draft.docMap),
    registrationNumberRaw: regNumber.raw,
    registrationNumberNeedsReview: regNumber.needsReview,
    identityValues: identity.values,
  };
}

/** Last year's papers as the renewal keeps them — what the page draws and what an upload starts from are the same. */
function renewalSeedOf(app: { application_id: string; doc_uploads?: unknown }): DocUploadMap {
  return seedRenewalDraft(app.doc_uploads as Record<string, unknown> | null, manilaDateKey(new Date()), app.application_id) as DocUploadMap;
}

/** Is this shop's renewal open (`renewalOpenOn`, the one rule)? `null` = not read. */
async function renewalIsOpen(vendorProfileId: string): Promise<boolean | null> {
  // Service role, scoped by the session-proved shop id: the deadline is a trust column.
  const { data, error } = await createAdminClient()
    .from('vendor_profiles')
    .select('verification_state,next_renewal_due_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) logQueryError('inline-docs-actions.ts: renewalIsOpen vendor_profiles', error, { vendor_profile_id: vendorProfileId });
  if (error || !data) return null;
  const row = data as { verification_state: string | null; next_renewal_due_at: string | null };
  return renewalOpenOn({ verified: row.verification_state === 'verified', dueAt: row.next_renewal_due_at });
}

const PAPERS_NOT_READ = 'We couldn’t load your papers just now. Try again in a moment. What you filed is still there.';
const ONLY_THE_OWNER = 'Only the shop’s owner sends its papers.';

/** The latest application, or the words to answer with: a read that failed is never "none on file". */
async function latestOrWhy(supabase: SupabaseClient, vendorProfileId: string): Promise<{ app: Awaited<ReturnType<typeof fetchLatestApplication>> } | { why: string }> {
  return fetchLatestApplication(supabase, vendorProfileId).then((app) => ({ app })).catch((err: unknown) => {
    if (err instanceof PapersAreTheOwners) return { why: ONLY_THE_OWNER };
    logQueryError('inline-docs-actions.ts: latest application', err, { vendor_profile_id: vendorProfileId });
    return { why: PAPERS_NOT_READ };
  });
}

/**
 * Find the vendor's editable draft, or create a fresh one. A submitted/approved
 * application blocks edits (they continue on /verify). rejected/withdrawn/none
 * → a new draft, typed + priced by the vendor's verification state (mirrors the
 * /verify page's ensureDraftApplication).
 */
async function resolveEditableDraft(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ ok: true; applicationId: string; docMap: DocUploadMap } | { ok: false; error: string }> {
  const latest = await latestOrWhy(supabase, vendorProfileId);
  if ('why' in latest) return { ok: false, error: latest.why };
  const app = latest.app;
  const status = (app?.status as ApplicationStatus | undefined) ?? null;
  if (status === 'draft' && app) {
    return { ok: true, applicationId: app.application_id, docMap: (app.doc_uploads ?? {}) as DocUploadMap };
  }
  // 🔁 RENEWAL (owner 2026-11-14): an APPROVED shop may start a fresh draft —
  // an `annual_renewal` — once its badge deadline is near or past, so the
  // renewed papers go into the same upload place and through the same Submit.
  const renewal = status === 'approved' ? await renewalIsOpen(vendorProfileId) : false;
  if (renewal === null) return { ok: false, error: PAPERS_NOT_READ };
  if (renewal) {
    // falls through to the new-draft insert below
  } else if (status != null && LOCKED_STATUSES.has(status)) {
    return {
      ok: false,
      error: 'Your papers are with Setnayan now. You can change them once they’re checked.',
    };
  }
  // Fresh / rejected / withdrawn → start a new draft with the right type.
  const { data: vp, error: vpErr } = await supabase
    .from('vendor_profiles')
    .select('verification_state, last_verified_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (vpErr) {
    logQueryError('inline-docs-actions.ts: draft-start vendor_profiles', vpErr, {
      vendor_profile_id: vendorProfileId,
    });
  }
  const verState = parseVerificationState(
    (vp as { verification_state?: string } | null)?.verification_state,
  );
  const recType =
    recommendedApplicationType(
      verState,
      (vp as { last_verified_at?: string | null } | null)?.last_verified_at ?? null,
    ) ?? 'initial';
  // Fee comes from service_catalog (inactive/missing SKU → ₱0), never hardcoded.
  const feeCentavos = await resolveApplicationFeeCentavos(supabase, recType);
  // 📨 A SEND-BACK NAMES ONLY THE PAPER THAT NEEDS A NEW COPY (owner 2026-11-14, "Only the named one"): after a
  // send-back the new draft keeps every paper the admin did NOT name, exactly as it was, and carries the named
  // ones as markers with no file. A send-back made before that rule names nothing and starts empty, as before.
  // 🔁 A RENEWAL KEEPS LAST YEAR'S PAPERS THAT ARE STILL GOOD (approved design "Papers renewal", §3: "The checklist
  // already knows the DTI and BIR are still good, so the button asks for the permit only") — file, sealed read and
  // all, so Submit re-runs every check on them. A paper that ran out leaves only its end date (`seedRenewalDraft`).
  const seed: DocUploadMap =
    status === 'rejected' ? seedDraftAfterSendBack((app?.doc_uploads ?? {}) as DocUploadMap)
      : status === 'approved' && app
        ? renewalSeedOf(app)
        : {};
  const { data: inserted, error } = await supabase
    .from('vendor_verification_applications')
    .insert({
      vendor_profile_id: vendorProfileId,
      application_type: recType,
      status: 'draft',
      doc_uploads: seed,
    })
    .select('application_id')
    .maybeSingle();
  if (error || !inserted) {
    return { ok: false, error: shopRefusal('startApplication', error) };
  }
  const applicationId = (inserted as { application_id: string }).application_id;
  // The shop's own session starts the application; its fee is the server's to write.
  if (feeCentavos > 0) {
    const admin = createAdminClient();
    const { error: feeErr } = await admin
      .from('vendor_verification_applications')
      .update({ fee_php_centavos: feeCentavos })
      .eq('application_id', applicationId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'draft');
    if (feeErr) {
      logQueryError('inline-docs-actions.ts: draft-start fee', feeErr, { vendor_profile_id: vendorProfileId });
      // Never a draft without its fee: take it back, so the next try starts over.
      const { error: takeBackErr } = await admin
        .from('vendor_verification_applications')
        .delete()
        .eq('application_id', applicationId)
        .eq('vendor_profile_id', vendorProfileId)
        .eq('status', 'draft');
      if (takeBackErr) logQueryError('inline-docs-actions.ts: draft-start take back', takeBackErr, { vendor_profile_id: vendorProfileId });
      return { ok: false, error: 'Could not start your application. Please try again.' };
    }
  }
  return { ok: true, applicationId, docMap: seed };
}

// ---------------------------------------------------------------------------
// Structured-field parsers (owner 2026-07-03 field redesign)
//
// The inline editor posts the structured slots as JSON blobs. Each parser is
// defensive (safe-parse → shape-coerce → clamp to the slot cap) so a malformed
// or oversized client payload degrades to a benign value instead of throwing
// inside the server action.
// ---------------------------------------------------------------------------

function coerceString(v: unknown, max = 300): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function parseReferencesField(raw: FormDataEntryValue | null): ClientReference[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, CLIENT_REFERENCES_MAX).map((row) => {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    const ref = emptyClientReference();
    ref.name = coerceString(r.name);
    ref.contact_number = coerceString(r.contact_number, 60);
    ref.event = coerceString(r.event);
    ref.date = coerceString(r.date, 10);
    return ref;
  });
}

function parseSocialField(raw: FormDataEntryValue | null): Record<string, string> {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
    if (!SOCIAL_PLATFORM_KEYS.has(key)) continue;
    const v = coerceString(val, 500);
    if (v) out[key] = v;
  }
  return out;
}

function parsePortfolioField(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((v) => coerceString(v, 1000))
    .filter((v) => v.length > 0)
    .slice(0, PORTFOLIO_MAX);
}

/**
 * 📄 ONE UPLOAD PLACE (owner 2026-11-14, "THE APP TELLS WHICH PAPER IT IS") and
 * the typed form after three tries. Two INTENTS of the existing upload action —
 * not new exports: the server-action ceiling has no headroom.
 *
 *   intent=intake · r2_refs=[…1–3 refs]   → read each file IN THE REQUEST,
 *       file it under the paper it is, delete what is not kept, and answer with
 *       one report per file / page (`lib/paper-intake.ts`).
 *   intent=intake · waiting=1             → read the files kept while the reader was away ("Read them now"); the
 *       server knows which (`waiting_to_read`), nothing comes from the form.
 *   intent=typed · slot_key · typed_json  → after the third unclear try only:
 *       store the supplier's typed details beside the kept file. The slot stays
 *       MANUAL: typed values never verify anything.
 *
 * Writes `doc_uploads` only (through the service role, AFTER this signed-in
 * supplier's own editable draft was found) — never a profile column.
 */
async function paperIntakeIntent(
  auth: NonNullable<Awaited<ReturnType<typeof requireVendorId>>>,
  intent: 'intake' | 'typed',
  formData: FormData,
): Promise<DocSlotSaveResult> {
  const draft = await resolveEditableDraft(auth.supabase, auth.vendorProfileId);
  if (!draft.ok) return { ok: false, error: draft.error };
  const admin = createAdminClient();

  if (intent === 'intake') {
    let refs: string[] = [];
    try {
      const parsed = JSON.parse(String(formData.get('r2_refs') ?? '[]'));
      if (Array.isArray(parsed)) refs = parsed.filter((r): r is string => typeof r === 'string' && r.trim().length > 0);
    } catch {
      refs = [];
    }
    const waiting = formData.get('waiting') === '1';
    // 📥 "It's my Business Permit": a waiting file is filed unread, for a person (`fileUnread`).
    const unreadRef = String(formData.get('waiting_ref') ?? '').trim();
    const unreadAs = unreadRef ? { ref: unreadRef, slot: String(formData.get('slot_key') ?? '').trim() } : undefined;
    if (refs.length === 0 && !waiting && !unreadAs) return { ok: false, error: 'Choose a paper to upload.' };
    if (refs.length > MAX_FILES_PER_INTAKE) return { ok: false, error: 'Upload up to four papers at a time.' };
    const res = await intakePapers({
      admin,
      applicationId: draft.applicationId,
      vendorProfileId: auth.vendorProfileId,
      r2Refs: refs,
      waiting,
      unreadAs,
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ...(await countsFor(admin, draft.applicationId)), ok: true, reports: res.reports };
  }

  // intent === 'typed'
  const slot = String(formData.get('slot_key') ?? '').trim();
  if (!isReadableSlotKey(slot)) return { ok: false, error: 'Unknown paper.' };
  const key = paperSealKey();
  if (!key) return { ok: false, error: 'This can’t be saved just now. Try again in a minute.' };
  let typed: Record<string, string> = {};
  try {
    const parsed = JSON.parse(String(formData.get('typed_json') ?? '{}'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) typed = parsed as Record<string, string>;
  } catch {
    typed = {};
  }
  const { data: app, error } = await admin
    .from('vendor_verification_applications')
    .select('doc_uploads,status,vendor_profile_id')
    .eq('application_id', draft.applicationId)
    .maybeSingle();
  if (error || !app || (app as { status: string }).status !== 'draft' || (app as { vendor_profile_id: string }).vendor_profile_id !== auth.vendorProfileId) {
    return { ok: false, error: 'This application can no longer be edited.' };
  }
  const next = fileTypedValues((app as { doc_uploads: unknown }).doc_uploads, slot, typed, key);
  if (!next.ok) return { ok: false, error: next.error };
  const { error: updErr } = await admin
    .from('vendor_verification_applications')
    .update({ doc_uploads: next.next, updated_at: new Date().toISOString() })
    .eq('application_id', draft.applicationId)
    .eq('status', 'draft');
  if (updErr) return { ok: false, error: 'Your details could not be saved — try again.' };
  return { ...(await countsFor(admin, draft.applicationId)), ok: true };
}

/**
 * 🗑 REMOVE A FILED PAPER (owner 2 Dec 2026, verbatim: *"if they submitted a different document, how can they delete
 * the uploaded file?"*). A third INTENT of the existing upload action, not a new export — the server-action ceiling
 * has no headroom.
 *
 *   intent=remove_paper · slot_key → empties that paper's slot (`removeFiledPaper`: the file, its sealed read, its
 *       typed details and its try count — a removal starts it over at try 1) and deletes the file from storage.
 *
 * ⛔ ONLY the signed-in supplier's OWN, still-editable DRAFT: the shop is resolved from the session
 * (`requireVendorId`), the application must be that shop's latest and in `draft` (never pending_review / in_review /
 * approved — those are locked while Setnayan reviews), and the write is a compare-and-set that re-checks both. It
 * NEVER starts a new draft (a renewal or a send-back draft is only ever started by an upload).
 *
 * 🔗 The file is deleted ONLY when no other application of this shop still names it: a send-back or a renewal draft
 * carries the earlier application's kept papers by reference, and that application's record keeps its file.
 */
async function removePaperIntent(
  auth: NonNullable<Awaited<ReturnType<typeof requireVendorId>>>,
  formData: FormData,
): Promise<DocSlotSaveResult> {
  const slot = String(formData.get('slot_key') ?? '').trim();
  // 📥 …or a file that is kept and not read yet, named by its own key.
  const waitingRef = String(formData.get('waiting_ref') ?? '').trim();
  if (!waitingRef && !isReadableSlotKey(slot)) return { ok: false, error: 'Unknown paper.' };
  const latest = await latestOrWhy(auth.supabase, auth.vendorProfileId);
  if ('why' in latest) return { ok: false, error: latest.why };
  const app = latest.app;
  if (!app || app.status !== 'draft') {
    return { ok: false, error: 'Your papers are with Setnayan now, so they can’t be removed.' };
  }
  const admin = createAdminClient();
  const applicationId = app.application_id;
  const out = await casMerge({
    load: async () => {
      const { data, error } = await admin
        .from('vendor_verification_applications')
        .select('doc_uploads,updated_at,status,vendor_profile_id')
        .eq('application_id', applicationId)
        .maybeSingle();
      if (error) logQueryError('inline-docs-actions.ts: removePaper read', error, { vendor_profile_id: auth.vendorProfileId });
      const row = data as { doc_uploads: unknown; updated_at: string | null; status: string; vendor_profile_id: string } | null;
      if (error || !row || row.status !== 'draft' || row.vendor_profile_id !== auth.vendorProfileId) return null;
      return { docUploads: row.doc_uploads ?? {}, version: row.updated_at };
    },
    save: async (next, version) => {
      let q = admin
        .from('vendor_verification_applications')
        .update({ doc_uploads: next, docs_complete: requiredDocsComplete(next as DocUploadMap), updated_at: new Date().toISOString() })
        .eq('application_id', applicationId)
        .eq('vendor_profile_id', auth.vendorProfileId)
        .eq('status', 'draft');
      q = version === null ? q.is('updated_at', null) : q.eq('updated_at', version);
      const { data, error } = await q.select('application_id');
      return !error && Array.isArray(data) && data.length === 1;
    },
    merge: (cur) => {
      if (!waitingRef) return removeFiledPaper(cur, slot as Parameters<typeof removeFiledPaper>[1]);
      const { next, gone } = dropWaiting(cur, waitingRef);
      return gone[0] ? { removed: true as const, next, r2Key: gone[0] } : { removed: false as const, next };
    },
  });
  if (!out) return { ok: false, error: 'That paper couldn’t be removed just now — try again.' };
  if (!out.removed) return { ...(await countsFor(admin, applicationId)), ok: true };

  const key = out.r2Key;
  // Is the file still named by another application of this shop (the record a send-back or renewal draft came from)?
  const { data: others, error: othersErr } = await admin
    .from('vendor_verification_applications')
    .select('application_id,doc_uploads')
    .eq('vendor_profile_id', auth.vendorProfileId)
    .neq('application_id', applicationId);
  if (othersErr) logQueryError('inline-docs-actions.ts: removePaper shared-file read', othersErr, { vendor_profile_id: auth.vendorProfileId });
  // A failed read keeps the file (fail toward keeping a record; an orphan is the lifecycle rule's).
  const stillNamed =
    Boolean(othersErr) ||
    ((others ?? []) as Array<{ doc_uploads: unknown }>).some((o) => JSON.stringify(o.doc_uploads ?? {}).includes(JSON.stringify(key)));
  if (!stillNamed) await deletePaperFile(key, auth.vendorProfileId);

  revalidatePath('/vendor-dashboard/verify');
  revalidatePath('/vendor-dashboard');
  return { ...(await countsFor(admin, applicationId)), ok: true };
}

async function countsFor(admin: SupabaseClient, applicationId: string) {
  const { data } = await admin
    .from('vendor_verification_applications')
    .select('doc_uploads')
    .eq('application_id', applicationId)
    .maybeSingle();
  const map = ((data as { doc_uploads?: DocUploadMap } | null)?.doc_uploads ?? {}) as DocUploadMap;
  revalidatePath('/vendor-dashboard/shop');
  return {
    vendorComplete: countCompleteVendorSlots(map),
    vendorTotal: VENDOR_TOTAL,
    allComplete: requiredDocsComplete(map),
  };
}

/**
 * Non-redirecting per-slot save for the inline Documents row (for `useActionState`).
 * Only vendor-actionable slots (uploads + the social URL) — the 4 Setnayan-run
 * slots are rejected server-side too. Creates the draft on the first save.
 */
export async function updateDocUploadInline(
  _prev: DocSlotSaveResult | null,
  formData: FormData,
): Promise<DocSlotSaveResult> {
  const auth = await requireVendorId();
  if (!auth) return { ok: false, error: 'Please sign in again.' };

  const intent = String(formData.get('intent') ?? '').trim();
  if (intent === 'intake' || intent === 'typed') {
    return paperIntakeIntent(auth, intent, formData);
  }
  if (intent === 'remove_paper') {
    return removePaperIntent(auth, formData);
  }

  const slotKey = String(formData.get('slot_key') ?? '').trim();
  if (!DOC_SLOT_KEYS.has(slotKey)) return { ok: false, error: 'Unknown document.' };
  if (!VENDOR_SLOT_KEYS.has(slotKey)) {
    return { ok: false, error: 'Setnayan verifies this document — no upload needed.' };
  }
  // 📄 The papers and the owner's ID go through the ONE upload place (`intent: 'intake'`), never this per-slot path:
  // only there are they sealed, counted against the ten pages a day and fingerprinted (owner 2 Dec 2026). No screen
  // posts a paper here any more; a crafted post is refused rather than read for free.
  if (isReadableSlotKey(slotKey) && String(formData.get('r2_ref') ?? '').trim()) {
    return { ok: false, error: 'Upload your papers in the one upload place above.' };
  }

  const draft = await resolveEditableDraft(auth.supabase, auth.vendorProfileId);
  if (!draft.ok) return { ok: false, error: draft.error };

  // Re-read for a clean JSONB merge + a fresh draft-gate check.
  const { data: app, error: readErr } = await auth.supabase
    .from('vendor_verification_applications')
    .select('application_id,vendor_profile_id,status,doc_uploads')
    .eq('application_id', draft.applicationId)
    .maybeSingle();
  if (readErr) {
    console.error('[supabase-error] vendor-dashboard/shop/inline-docs-actions.ts · from:vendor_verification_applications.select', readErr);
  }
  if (readErr || !app) return { ok: false, error: 'Could not load your application.' };
  if (app.vendor_profile_id !== auth.vendorProfileId || app.status !== 'draft') {
    return { ok: false, error: 'This application can no longer be edited.' };
  }

  const r2Ref = String(formData.get('r2_ref') ?? '').trim();
  const url = String(formData.get('url') ?? '').trim();
  // Structured payloads (owner 2026-07-03 field redesign). Each rides in a
  // JSON form field; parse defensively + clamp to the slot cap so a malformed
  // (or oversized) client payload can never corrupt the JSONB or blow past the
  // 5/10 limits. On any parse error we fall back to the empty set — the slot
  // simply stays incomplete rather than throwing.
  const references = parseReferencesField(formData.get('references_json'));
  const social = parseSocialField(formData.get('social_json'));
  const portfolioRefs = parsePortfolioField(formData.get('portfolio_json'));

  const currentUploads = (app.doc_uploads ?? {}) as DocUploadMap;

  // SEC-1: `r2_ref` and every portfolio entry are client-supplied r2 refs that
  // land in `doc_uploads` JSONB unvalidated and are presigned back later
  // (buildSeedDisplayUrls in this file, plus the admin review surface). This is
  // the one client-ref flow that legitimately targets a PRIVATE bucket
  // (vendor-verification), so an unpinned ref here would sign another vendor's
  // DTI / BIR 2303 / Mayor's Permit. Accept only this vendor's own folders —
  // the private verification folder or their public-media folder.
  //
  // Grandfather clause: a ref already stored on THIS slot is echoed back by the
  // edit form, so it stays acceptable even if it predates this policy.
  const vendorDocPolicy = vendorVerificationDocPolicy(auth.vendorProfileId);
  const vendorMediaPolicy = vendorOwnedMediaPolicy(auth.vendorProfileId);
  const storedSlot = currentUploads[slotKey];
  const alreadyStored = new Set<string>(
    Array.isArray(storedSlot)
      ? parsePortfolioRefs(storedSlot)
      : storedSlot && typeof storedSlot === 'object' && 'r2_key' in storedSlot && storedSlot.r2_key
        ? [storedSlot.r2_key as string]
        : [],
  );
  // Gated on `looksLikeStorageRef`, NOT a plain `startsWith('r2://')` — see its
  // docblock in lib/r2-client-ref.ts. The plain check let an `R2://…`, padded
  // or BOM-led foreign ref skip this whole check (treated as "not a ref"),
  // only to be refused by the database's own #5414 policy with a raw RLS
  // error. Normalising the same way the database does catches it here and
  // refuses it with a plain message instead.
  const refIsOwned = (ref: string): boolean =>
    !looksLikeStorageRef(ref) ||
    alreadyStored.has(ref) ||
    parseClientRef(ref, vendorDocPolicy) !== null ||
    parseClientRef(ref, vendorMediaPolicy) !== null;

  if (r2Ref && !refIsOwned(r2Ref)) {
    return { ok: false, error: 'That file reference isn’t valid — re-upload and try again.' };
  }
  const safePortfolioRefs = portfolioRefs.filter(refIsOwned);
  // buildSlotValue now stores the FULL array for portfolio/client_references
  // (the inline flow previously persisted only val[0] — silently dropping
  // every ref past the first). Single-object slots are unchanged.
  let nextSlot = buildSlotValue(slotKey, {
    r2Ref: r2Ref || null,
    url: url || null,
    scheduledAt: null,
    references,
    social,
    portfolioRefs: safePortfolioRefs,
  });
  // 📄 THE PAPER READER (owner 2026-11-14). A re-save of the SAME file keeps the
  // read already made of it; a NEW file starts with none, so a read of the old
  // paper can never be shown beside the new one.
  const storedRead =
    storedSlot && typeof storedSlot === 'object' && !Array.isArray(storedSlot) && 'read' in storedSlot
      ? (storedSlot as { read?: unknown }).read
      : undefined;
  const sameFile = Boolean(r2Ref) && slotR2Key(currentUploads, slotKey) === r2Ref;
  if (sameFile && storedRead && nextSlot && typeof nextSlot === 'object' && !Array.isArray(nextSlot)) {
    nextSlot = { ...nextSlot, read: storedRead } as unknown as typeof nextSlot;
  }
  const nextUploads: DocUploadMap = {
    ...currentUploads,
    [slotKey]: nextSlot,
  };
  // 🧾 `docs_complete` = the three required papers are in (owner 2026-11-14, DECISION_LOG "VERIFICATION IS
  // THREE PAPERS AND ONE SUBMIT"). It used to be "every DOC_SLOT", which counted the optional extras AND the
  // admin-run Google Meet, so the admin queue's "Documents complete" could not turn true off a supplier's upload.
  const requiredIn = requiredDocsComplete(nextUploads);

  const { error: updErr } = await auth.supabase
    .from('vendor_verification_applications')
    .update({
      doc_uploads: nextUploads,
      docs_complete: requiredIn,
      updated_at: new Date().toISOString(),
    })
    .eq('application_id', draft.applicationId);
  if (updErr) return { ok: false, error: shopSaveRefused('shop/inline-docs-actions.ts · paper upload', updErr) };

  // 📄 Read the paper AFTER the response — the upload above has already
  // succeeded, so a slow, failed or unconfigured read costs the supplier
  // nothing and the line simply stays "with a person at Setnayan". The reader
  // writes ONLY `doc_uploads[slot].read` (lib/verification-paper-read.server.ts).
  if (r2Ref && isReadableSlotKey(slotKey) && !(sameFile && storedRead)) {
    const applicationId = draft.applicationId;
    after(async () => {
      const { readVerificationPaper } = await import('@/lib/verification-paper-read.server');
      await readVerificationPaper({ admin: createAdminClient(), applicationId, slotKey });
    });
  }

  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/vendor-dashboard/verify');
  revalidatePath('/vendor-dashboard');
  return {
    ok: true,
    vendorComplete: countCompleteVendorSlots(nextUploads),
    vendorTotal: VENDOR_TOTAL,
    allComplete: requiredIn,
  };
}

// ---------------------------------------------------------------------------
// Government registration number capture + uniqueness enforcement
//
// 🔢 READ OFF THE PAPER, NEVER TYPED (owner 2026-11-14, DECISION_LOG 93ed7cd0
// cut 2). On Submit, the number on the DTI/SEC paper — read off a clean copy,
// or typed from that paper only after the third unclear try
// (`registrationNumberOnPaper`, sealed) — is claimed for the shop. There is no
// form field for it and no exported action: the claim is made here, once, by
// the submit. It is stored on THEIR OWN vendor_profiles row (RLS:
// vendor_profiles_owner) as:
//   • registration_number_raw        — the number on the paper (display / admin)
//   • registration_number_normalized — the canonical key the partial-UNIQUE
//     index guards (anti-farm: no two shops share one registered identity)
//
// Collision handling is RLS-SAFE BY CONSTRUCTION: a vendor's session can only
// SELECT its own row, so a pre-check "does anyone else have this number?" query
// would see nothing. We therefore rely on the DB unique constraint — the write
// that sets `normalized` fails with SQLSTATE 23505 when another vendor already
// holds it. On that failure we do NOT hard-block: we record the raw attempt +
// set `registration_number_needs_review = TRUE` (leaving `normalized` NULL so
// the index is never violated), which routes the vendor into the existing
// manual admin verification review, and return a clear message.
// ---------------------------------------------------------------------------

type RegNumberClaim =
  | { ok: true; needsReview: boolean }
  | { ok: false; error: string };

/**
 * NOT exported: a "use server" export is a public route, and the number must
 * never arrive from a request. The submit calls this with the sealed paper's
 * number. A number the parser cannot make out is not claimed — the admin's
 * check then says "read it off the certificate", which is the honest answer.
 */
async function claimRegistrationNumber(
  auth: { supabase: SupabaseClient; vendorProfileId: string },
  numberOnPaper: string,
): Promise<RegNumberClaim> {
  const parsed = parseRegistrationNumber(numberOnPaper);
  if (!parsed.ok) {
    return { ok: false, error: 'The number on the paper could not be made out.' };
  }

  const now = new Date().toISOString();

  // Happy path: claim the normalized identity on our own row. Updating our row
  // to a value it already holds is a no-op for the unique index (same row), so
  // re-submitting the same number is idempotent and clears any prior review
  // flag. A DIFFERENT vendor holding it → 23505, handled below.
  const { error: claimErr } = await auth.supabase
    .from('vendor_profiles')
    .update({
      registration_number_raw: parsed.raw,
      registration_number_normalized: parsed.normalized,
      registration_number_needs_review: false,
      registration_number_submitted_at: now,
      updated_at: now,
    })
    .eq('vendor_profile_id', auth.vendorProfileId);

  if (!claimErr) {
    revalidateShopPage(auth.vendorProfileId);
    revalidatePath('/vendor-dashboard/shop');
    revalidatePath('/vendor-dashboard/verify');
    return { ok: true, needsReview: false };
  }

  // Collision (or any unique violation) → soft-flag for admin review instead of
  // hard-blocking. Record the raw attempt WITHOUT the normalized key so the
  // index stays intact. Any OTHER error is surfaced as-is.
  const isCollision =
    (claimErr as { code?: string }).code === UNIQUE_VIOLATION ||
    /duplicate key|unique constraint/i.test(claimErr.message ?? '');
  if (!isCollision) {
    return { ok: false, error: shopSaveRefused('shop/inline-docs-actions.ts · registration number', claimErr) };
  }

  const { error: flagErr } = await auth.supabase
    .from('vendor_profiles')
    .update({
      registration_number_raw: parsed.raw,
      registration_number_normalized: null,
      registration_number_needs_review: true,
      registration_number_submitted_at: now,
      updated_at: now,
    })
    .eq('vendor_profile_id', auth.vendorProfileId);
  if (flagErr) return { ok: false, error: shopSaveRefused('shop/inline-docs-actions.ts · registration number flag', flagErr) };

  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/vendor-dashboard/verify');
  // ok:true — the number was RECORDED (not lost), just flagged: the admin's
  // check reads "Same registration number as <shop>".
  return { ok: true, needsReview: true };
}

/** `verified` — the shop was verified on the spot by clean papers; false = waiting for Setnayan. */
export type SubmitResult = { ok: true; verified?: boolean } | { ok: false; error: string };

/**
 * Submit the vendor's draft application for review, INLINE (owner 2026-07-03:
 * the whole verification flow lives on My Shop — no /verify page). The
 * non-redirecting twin of `verify/actions.ts:submitApplication`, enforcing the
 * ONE shared gate (`verificationSubmitMissing`): the 3 required documents and
 * the registration number beside them — never the business profile, a VALIDATE
 * confirmation or a Google Meet (all removed 2026-11-14, DECISION_LOG "VERIFICATION
 * IS THREE PAPERS AND ONE SUBMIT"). The admin's approval is what verifies. Flips
 * draft → pending_review, stamps submitted_at + the 5-business-day SLA, advances
 * `vendor_profiles.verification_state` (via `markVendorPendingReview` /
 * service_role — a vendor's own client is refused by the DB guard, and that
 * refusal used to be swallowed), writes the audit row, and fans out the admin
 * notification — then returns a VALUE for `useActionState`.
 */
export async function submitInlineForReview(
  _prev: SubmitResult | null,
  _formData: FormData,
): Promise<SubmitResult> {
  const auth = await requireVendorId();
  if (!auth) return { ok: false, error: 'Please sign in again.' };

  let latest = await latestOrWhy(auth.supabase, auth.vendorProfileId);
  if ('why' in latest) return { ok: false, error: latest.why };
  // 🔁 A renewal whose papers are all still good has nothing to upload: this press starts its draft and sends it.
  if (latest.app?.status === 'approved') {
    const open = await renewalIsOpen(auth.vendorProfileId);
    if (open === null) return { ok: false, error: PAPERS_NOT_READ };
    if (open) {
      const draft = await resolveEditableDraft(auth.supabase, auth.vendorProfileId);
      if (!draft.ok) return { ok: false, error: draft.error };
      latest = await latestOrWhy(auth.supabase, auth.vendorProfileId);
      if ('why' in latest) return { ok: false, error: latest.why };
    }
  }
  const app = latest.app;
  if (!app || app.status !== 'draft') {
    return { ok: false, error: 'Nothing to submit yet — upload your documents first.' };
  }

  const uploads = (app.doc_uploads ?? {}) as DocUploadMap;
  // The three papers and nothing else (owner 2026-11-14): no typed registration number. A duplicate number is
  // flagged to the admin by the reviewer check, never refused here.
  const missing = verificationSubmitMissing({ uploads });
  if (missing.length > 0) {
    return { ok: false, error: `Not quite ready: ${missing.join(' · ').toLowerCase()}.` };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // ── Step 1: the PRIVILEGED flip, first and fail-loud ──────────────────────
  // P0 2026-07-27 — identical defect to verify/actions.ts:submitApplication.
  // The comment this replaces ("owner-only RLS admits the vendor's own session")
  // was true of RLS and irrelevant to the outcome: RLS is ROW-level, and
  // `guard_vendor_profiles_entitlement` is a TRIGGER that refuses any
  // vendor-authored `verification_state` change regardless of RLS. The result
  // was discarded, so every vendor got a green "submitted" with a profile that
  // never left 'unverified'. Routed through service_role and checked.
  const flip = await markVendorPendingReview(createAdminClient(), {
    vendorProfileId: auth.vendorProfileId,
    userId: auth.userId,
    nowIso,
  });
  if (!flip.ok) return { ok: false, error: flip.error };
  const fromState = flip.fromState;

  // ── Step 2: the application row ───────────────────────────────────────────
  // 📥 Files kept and never read are not part of what is sent: they leave the row in the same write (which then holds
  // only if nothing else changed the papers meanwhile), and are deleted once it landed.
  const unread = dropWaiting(app.doc_uploads, null);
  let send = auth.supabase
    .from('vendor_verification_applications')
    .update({
      status: 'pending_review',
      submitted_at: nowIso,
      sla_due_at: addBusinessDays(now, 5).toISOString(),
      updated_at: nowIso,
      ...(unread.gone.length > 0 ? { doc_uploads: unread.next } : {}),
    })
    .eq('application_id', app.application_id);
  if (unread.gone.length > 0) send = send.eq('updated_at', app.updated_at);
  const { data: sentRows, error: updErr } = await send.select('application_id');
  const changedMeanwhile = !updErr && unread.gone.length > 0 && (sentRows ?? []).length === 0;
  if (updErr || changedMeanwhile) {
    if (flip.changed) {
      await revertVendorPendingReview(createAdminClient(), {
        vendorProfileId: auth.vendorProfileId,
        userId: auth.userId,
        toState: fromState,
        nowIso,
      });
    }
    if (!updErr) return { ok: false, error: 'Your papers changed just now. Press Submit again.' };
    return { ok: false, error: shopSaveRefused('shop/inline-docs-actions.ts · submit papers', updErr) };
  }
  await Promise.all(unread.gone.map((k) => deletePaperFile(k, auth.vendorProfileId)));
  // 🕰 A renewal sent in time keeps the badge until the team answers; near its day, that starts now.
  await settlePapersHold(auth.vendorProfileId, now);

  // Audit + admin fan-out — never blocks the submit that landed. Written with the server's access, because the log
  // takes no line from a shop's own session; the shop and the person are the ones `requireVendorId` proved.
  const { error: logErr } = await createAdminClient().from('admin_audit_log').insert({
    action: 'vendor_verification_submit',
    target_table: 'vendor_verification_applications',
    target_id: app.application_id,
    before_json: { status: 'draft', verification_state: fromState },
    after_json: {
      status: 'pending_review',
      // A renewal from an already-verified shop keeps its badge — record the
      // state the profile ACTUALLY reads now, not an assumed value.
      verification_state: flip.changed ? 'pending_review' : fromState,
    },
    actor_user_id: auth.userId,
    reason: null,
  });
  if (logErr) console.error('[submitInlineForReview] could not log the submit for the admin', logErr);
  await notifyAdminsApplicationSubmitted({
    vendorProfileId: auth.vendorProfileId,
    applicationId: app.application_id,
    applicationType: app.application_type as string | null | undefined,
  }).catch(() => undefined);

  // 🔢 The number comes off the DTI/SEC paper (sealed), never from this request.
  // Best-effort: a number that cannot be claimed never refuses a submit that
  // already landed — the admin's registration check says what is missing.
  const sealKey = paperSealKey();
  const numberOnPaper = sealKey
    ? registrationNumberOnPaper(openSealedSlot('dti_certificate', (app.doc_uploads as Record<string, unknown> | null)?.dti_certificate, sealKey))
    : null;
  if (numberOnPaper) {
    const claim = await claimRegistrationNumber(auth, numberOnPaper).catch((e: unknown) => ({
      ok: false as const,
      error: e instanceof Error ? e.message : String(e),
    }));
    if (!claim.ok) {
      console.error('[submitInlineForReview] registration-number claim failed', claim.error);
      // 🔢 …and the ADMIN is told: one audit row the registration check reads as "Claim failed"
      // (`readRegistrationClaimFailures`). Service role, scoped by the session-proved shop id.
      const { error: auditErr } = await createAdminClient().from('admin_audit_log').insert({
        action: REGISTRATION_CLAIM_FAILED_ACTION,
        target_table: 'vendor_profiles',
        target_id: auth.vendorProfileId,
        actor_user_id: null,
        metadata: { reason: claim.error, application_id: app.application_id },
      });
      if (auditErr) console.error('[submitInlineForReview] could not record the failed claim for the admin', auditErr);
    }
  }

  // ✅ CLEAN PAPERS VERIFY THE SHOP ON SUBMIT (owner, "by the time they save
  // it, they can be verified right there"). The decision is made on the SERVER
  // from sealed reads, the allowlisted registry page and the other-shop
  // lookups — nothing from this request's form reaches it. `to_admin` changes
  // nothing: the application waits for a person, as it always has.
  const auto = await runAutoVerifyOnSubmit({
    admin: createAdminClient(),
    applicationId: app.application_id,
    vendorProfileId: auth.vendorProfileId,
  }).catch(() => null);

  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/admin/verify');
  return { ok: true, verified: auto?.decision === 'verify' };
}

// ---------------------------------------------------------------------------
// THE TYPED DETAIL BESIDE THE PAPER THAT PROVES IT (owner 2026-09-09)
//
// Six `vendor_profiles` columns sit beside the three papers. They already
// existed and were never filled by anybody: measured against production
// 2026-09-10, BOTH shops carry all six NULL. They are UPDATE-granted to
// `authenticated` at COLUMN level and `anon` reaches none of them, so this
// needs no migration and no grant.
//
// 🔑 TWO OF THE SIX ARE LOCKED THE MOMENT A SHOP IS VERIFIED, and both real
// shops are verified: `business_owner_name` and `location_city` are on
// `LOCKED_IDENTITY_FIELD_KEYS`. The lock is NOT re-implemented here — this
// calls the SAME `fetchVerifiedLock` the profile editor calls, and the screen
// asks the SAME `pairFieldLockedKey`, so a box is never drawn whose save the
// server would refuse. A locked line gets the shipped correction door instead.
//
// ⛔ `registration_number_raw` is deliberately NOT writable through here. It
// carries the anti-farm uniqueness claim (partial-UNIQUE index + the soft
// review flag), and a second writer would be a second copy of that rule. Its
// one writer is `claimRegistrationNumber`, fed from the paper on Submit.
// ---------------------------------------------------------------------------

/** Length caps. The two shared with the admin correction path MIRROR it — a
 *  value an admin can approve and this screen would reject is exactly the
 *  drift `parseRequestedValue`'s own comment warns about. */
const IDENTITY_FIELD_MAX: Record<string, number> = {
  registered_business_name: 256,
  business_owner_name: 256,
  tin_number: 64,
  registered_address: 512,
  location_city: 64,
};

const IDENTITY_FIELD_WRITABLE: ReadonlySet<string> = new Set(
  PAIR_COLUMNS.filter((c) => c !== 'registration_number_raw'),
);

export type IdentityFieldSaveResult =
  | { ok: true }
  | { ok: false; error: string; locked?: boolean };

export async function saveVerificationIdentityField(
  _prev: IdentityFieldSaveResult | null,
  formData: FormData,
): Promise<IdentityFieldSaveResult> {
  const auth = await requireVendorId();
  if (!auth) return { ok: false, error: 'Please sign in again.' };

  if (String(formData.get('intent') ?? '') === 'confirm_permit_pin') {
    return confirmPermitPin(auth, formData);
  }

  const column = String(formData.get('column') ?? '').trim();
  if (!IDENTITY_FIELD_WRITABLE.has(column)) {
    return { ok: false, error: 'That detail can’t be edited here.' };
  }

  // The verified lock, read from the SAME helper the profile editor uses.
  if (
    (LOCKED_IDENTITY_FIELD_KEYS as readonly string[]).includes(column) &&
    (await fetchVerifiedLock(auth.supabase, auth.vendorProfileId))
  ) {
    return { ok: false, error: VERIFIED_LOCK_ERROR, locked: true };
  }

  const raw = String(formData.get('value') ?? '').trim();
  const max = IDENTITY_FIELD_MAX[column] ?? 256;
  const value = raw ? raw.slice(0, max) : null;

  const { error } = await auth.supabase
    .from('vendor_profiles')
    .update({ [column]: value, updated_at: new Date().toISOString() })
    .eq('vendor_profile_id', auth.vendorProfileId);
  if (error) return { ok: false, error: shopSaveRefused('shop/inline-docs-actions.ts · identity', error) };

  revalidateShopPage(auth.vendorProfileId);
  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/vendor-dashboard/verify');
  return { ok: true };
}

/**
 * What the supplier has typed so far, for the lines beside each paper.
 * Soft-probed as one select: a database missing any of these columns degrades
 * to every value null (the "not sent yet" state), never to a crashed section.
 *
 * NOT exported (2026-10-01): only this file calls it, and an export from a
 * "use server" file is a public route that counts against the 2,048-route
 * ceiling (lint:server-action-budget) — it was one route for no caller.
 */
async function loadVerificationIdentityFields(): Promise<{
  values: Record<string, string | null>;
}> {
  const empty = { values: {} as Record<string, string | null> };
  const auth = await requireVendorId();
  if (!auth) return empty;
  try {
    const { data, error } = await auth.supabase
      // `vendor_profiles_self`, never the table: five of these six columns are
      // off `authenticated`'s SELECT allowlist since 20271217955839, so the
      // table refuses the WHOLE statement (42501) and every line beside every
      // paper read "Not filled in yet" for a shop that had typed it (prod,
      // 2026-09-19). The view is the shop's own-row door, like the sibling
      // fetchRegistrationNumberState above. Guard:
      // lib/security/shop-contact-is-not-session-readable.test.ts (tax identity).
      .from('vendor_profiles_self')
      // ⚠ A LITERAL, not `PAIR_COLUMNS.join(',')` — Supabase's typed client
      // parses this string at compile time and a template literal defeats it.
      // `verification-pairs-wiring.test.ts` compares this literal against
      // PAIR_COLUMNS and fails if a seventh column is added without landing
      // here, because a column missing from the select reads as never typed.
      .select(
        'registered_business_name,business_owner_name,registration_number_raw,tin_number,registered_address,location_city',
      )
      .eq('vendor_profile_id', auth.vendorProfileId)
      .maybeSingle();
    if (error) {
      // The docstring's degrade is for a MISSING COLUMN; a genuinely refused
      // read collapses to the identical "not sent yet" state — keep the
      // reason logged so the two never get confused from the outside.
      logQueryError('inline-docs-actions.ts: loadVerificationIdentityFields vendor_profiles_self', error, {
        vendor_profile_id: auth.vendorProfileId,
      });
    }
    if (error || !data) return empty;
    const row = data as Record<string, unknown>;
    const values: Record<string, string | null> = {};
    for (const c of PAIR_COLUMNS) {
      const v = row[c];
      values[c] = typeof v === 'string' && v.trim() ? v : null;
    }
    return { values };
  } catch {
    return empty;
  }
}

/**
 * 📍 THE PERMIT LOCATES THE SHOP (owner 2026-11-14). The permit's address was
 * geocoded at upload into a PROPOSAL inside the permit's sealed slot. Only
 * here — the supplier pressing confirm, optionally after nudging the pin — are
 * `registered_address` and the shop's pin written. A nudge further than
 * {@link PIN_NUDGE_MAX_KM} from the proposal is refused: that is a different
 * place, not a nudge, and belongs to the shop's own pin editor.
 */
const PIN_NUDGE_MAX_KM = 2;

async function confirmPermitPin(
  auth: NonNullable<Awaited<ReturnType<typeof requireVendorId>>>,
  formData: FormData,
): Promise<IdentityFieldSaveResult> {
  // The shipped pin card posts `location_confirmed=yes` once "Yes, that's right" is pressed.
  if (String(formData.get('confirm') ?? formData.get('location_confirmed') ?? '') !== 'yes') {
    return { ok: false, error: 'Confirm the pin first.' };
  }
  const key = paperSealKey();
  if (!key) return { ok: false, error: 'This can’t be saved just now. Try again in a minute.' };
  const latest = await latestOrWhy(auth.supabase, auth.vendorProfileId);
  if ('why' in latest) return { ok: false, error: latest.why };
  const app = latest.app;
  const permit = app ? openSealedSlot('mayors_permit', (app.doc_uploads as Record<string, unknown> | null)?.mayors_permit, key) : null;
  const proposal = (app?.doc_uploads as Record<string, IntakeSlot | undefined> | null)?.mayors_permit?.pin_proposal ?? null;
  if (!permit || !proposal) return { ok: false, error: 'There is no address from your permit to confirm.' };

  const lat = Number(formData.get('hq_latitude') ?? formData.get('lat') ?? proposal.lat);
  const lng = Number(formData.get('hq_longitude') ?? formData.get('lng') ?? proposal.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, error: 'That pin is not a place.' };
  }
  if (haversineKm(proposal.lat, proposal.lng, lat, lng) > PIN_NUDGE_MAX_KM) {
    return { ok: false, error: 'That is far from the address on your permit — move the pin closer, or change your shop’s location instead.' };
  }
  if (await fetchVerifiedLock(auth.supabase, auth.vendorProfileId)) {
    return { ok: false, error: VERIFIED_LOCK_ERROR, locked: true };
  }
  const address = (permit.evidence?.model?.address ?? proposal.address).slice(0, IDENTITY_FIELD_MAX.registered_address ?? 512);
  const { error } = await auth.supabase
    .from('vendor_profiles')
    .update({
      registered_address: address,
      hq_address: address,
      hq_latitude: lat,
      hq_longitude: lng,
      updated_at: new Date().toISOString(),
    })
    .eq('vendor_profile_id', auth.vendorProfileId);
  if (error) return { ok: false, error: 'Your pin could not be saved — try again.' };
  revalidateShopPage(auth.vendorProfileId);
  revalidatePath('/vendor-dashboard/shop');
  return { ok: true };
}
