import type { SupabaseClient } from '@supabase/supabase-js';

import { SHOP_BOOKABLE_COLUMNS, shopBookingRefusal, type ShopBookingRefusal } from '@/lib/vendor-visibility';

/**
 * Vendor Verification flow — shared types + helpers.
 *
 * Anchors the data model from migration
 * `20260516050000_iteration_0006_vendor_verification_flow.sql`:
 *
 *   • vendor_profiles.verification_state ENUM('unverified','pending_review',
 *     'verified','demoted','rejected')
 *   • vendor_verification_applications — per-intake row tracking the 12-doc
 *     checklist, SLA, decision, reviewer
 *   • vendor_tier_history — state-transition audit timeline
 *
 * See spec corpus 0006 § "Vendor Verification flow" (locked 2026-05-16) +
 * 0023 § 3.2a (verification queue refinement).
 */

// ---------------------------------------------------------------------------
// Verification state
// ---------------------------------------------------------------------------

export const VERIFICATION_STATES = [
  'unverified',
  'pending_review',
  'verified',
  'demoted',
  'rejected',
] as const;

export type VerificationState = (typeof VERIFICATION_STATES)[number];

export const VERIFICATION_STATE_LABEL: Record<VerificationState, string> = {
  unverified: 'Unverified',
  pending_review: 'Pending review',
  verified: 'Verified',
  demoted: 'Demoted',
  rejected: 'Rejected',
};

/**
 * What each state MEANS, for the person hovering the badge.
 *
 * 🔑 The badge's tooltip used to read `Vendor verification_state = pending_review`
 * — the column name and its stored value, shown to a human and read aloud by a
 * screen reader. A label answers "what is this called"; a tooltip should answer
 * "what does that mean for this shop", or it should not exist.
 */
export const VERIFICATION_STATE_MEANING: Record<VerificationState, string> = {
  unverified: 'This shop has not sent its documents yet.',
  pending_review: 'Documents are in and waiting for someone to check them.',
  verified: 'Setnayan has checked this shop.',
  demoted: 'This shop was verified and has lost the badge.',
  rejected: 'The documents were checked and turned down.',
};

export function parseVerificationState(raw: unknown): VerificationState {
  return typeof raw === 'string' &&
    (VERIFICATION_STATES as readonly string[]).includes(raw)
    ? (raw as VerificationState)
    : 'unverified';
}

/**
 * The ONE predicate for "can this marketplace vendor be BOOKED / LOCKED by a
 * couple?" (owner 2026-07-24: "they can only book customers if they are
 * verified"). Only `verified` qualifies — `unverified` / `pending_review` /
 * `demoted` / `rejected` do NOT. Kept in code (not the DB) so the app-side
 * friendly gate and the `enforce_booking_requires_verified_vendor` DB trigger
 * read the SAME rule.
 */
export function isBookableVerificationState(
  state: VerificationState,
): boolean {
  return state === 'verified';
}

/**
 * The booking gate: WHY a marketplace vendor cannot be booked right now, or
 * `null` when it can. Reads the four columns of `isShopBookable`
 * (`lib/vendor-visibility.ts`) — verified, listed, not fraud-suspended, not
 * fraud-banned. Before Lane G item 1 (audit C1, 2026-11-10) this read only
 * `verification_state`, so an admin-hidden, suspended or banned shop stayed
 * bookable by any couple who had it shortlisted.
 *
 * A missing row or a refused read resolves to a refusal (fail-closed — the
 * couple's lock is a commitment, so an unreadable state must not silently
 * pass); a refused read is `'unreadable'` and leaves a `[supabase-error]` line.
 *
 * Pass a client that can read the row even for a NON-verified profile — public
 * RLS on `vendor_profiles` is verified-only, so callers use the admin/service
 * client (or the shop's own session, which reads its own row), having already
 * proven who is asking. Off-platform / manual vendors (no `vendor_profile_id`)
 * carry no verification concept and are never passed here — callers skip the
 * check when `marketplace_vendor_id` is NULL.
 *
 * The database half is the trigger `enforce_booking_requires_verified_vendor`;
 * it asks the same four columns.
 */
export async function marketplaceVendorBookingRefusal(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<ShopBookingRefusal | 'unreadable' | null> {
  try {
    const { data, error } = await supabase
      .from('vendor_profiles')
      .select(SHOP_BOOKABLE_COLUMNS)
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (error) {
      console.error('[supabase-error] lib/vendor-verification.ts · from:vendor_profiles.select', error);
      return 'unreadable';
    }
    return shopBookingRefusal(data as Parameters<typeof shopBookingRefusal>[0]);
  } catch {
    return 'unreadable';
  }
}

/**
 * True when a MARKETPLACE vendor can be booked right now — the boolean form of
 * `marketplaceVendorBookingRefusal`. Every booking door calls this (held by
 * `lib/bookings-closed-doors.test.ts`).
 */
export async function isMarketplaceVendorBookable(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<boolean> {
  return (await marketplaceVendorBookingRefusal(supabase, vendorProfileId)) === null;
}

/**
 * The couple-facing copy when a lock is blocked because the vendor isn't
 * verified yet. Single source so every surface reads identically.
 */
/**
 * ✅ The supplier's own line when a Locked QR cannot be made (audit G8, 2026-11-02): the couple's scan books the shop,
 * and only a verified shop can be booked.
 */
export const LOCKED_QR_NEEDS_VERIFIED =
  'A Locked QR books the couple who scans it, and Setnayan books only verified shops. Send your papers in Your details › Your documents — once we approve them, you can make this code.';

/** The couple's line when they scan a Locked QR from a shop that is not verified (audit G8). */
export const LOCKED_QR_SHOP_NOT_VERIFIED =
  'This supplier is still being verified by Setnayan, so this code cannot book them yet. Nothing was charged or changed — ask them to send it again once they are verified.';

export const VENDOR_NOT_VERIFIED_COUPLE_MESSAGE =
  "This supplier is completing verification and can't be booked just yet. Keep them shortlisted — you'll be able to book them once they're verified.";

// ---------------------------------------------------------------------------
// Application type + status
// ---------------------------------------------------------------------------

export const APPLICATION_TYPES = [
  'initial',
  'annual_renewal',
  'post_demotion',
] as const;
export type ApplicationType = (typeof APPLICATION_TYPES)[number];

/**
 * Short human name per application type, with NO price baked in. The price is
 * resolved separately from `service_catalog` at runtime (see
 * `resolveApplicationFeeCentavos` / `applicationTypeLabel`) so a repricing —
 * e.g. the 20260702 migration that made verification FREE — can never leave a
 * stale ₱ amount stranded in code.
 */
export const APPLICATION_TYPE_NAME: Record<ApplicationType, string> = {
  initial: 'Initial',
  annual_renewal: 'Annual renewal',
  post_demotion: 'Post-demotion',
};

/**
 * Canonical `service_catalog.sku_code` per application type. Locked to the SKUs
 * seeded in `20260516000000_v1_sku_lock_service_catalog.sql` + the alias rows
 * in `20260516050000_iteration_0006_vendor_verification_flow.sql`:
 *
 *   initial        → vendor_verification_initial   (active · price_centavos 0)
 *   annual_renewal → verification_annual_renewal   (retired inactive by 20260702)
 *   post_demotion  → verification_reverification    (retired inactive by 20260702)
 *
 * The keys are CHECK-bound to `application_type` in the DB, so this map stays in
 * code (lock-step key space). Only the *fee* is DB-resolved — never the keys.
 */
export const APPLICATION_TYPE_SKU: Record<ApplicationType, string> = {
  initial: 'vendor_verification_initial',
  annual_renewal: 'verification_annual_renewal',
  post_demotion: 'verification_reverification',
};

/**
 * Renders a verification fee for display: ₱0 → "Free", anything else → the
 * peso string. Pure — the single place the "0 means Free" rule lives, so every
 * fee label reads the same. Negative inputs are clamped to Free (a fee can
 * never be negative — the catalog CHECK enforces `price_centavos >= 0`).
 */
export function feeLabelForCentavos(centavos: number): string {
  if (!Number.isFinite(centavos) || centavos <= 0) return 'Free';
  return formatPhpCentavos(centavos);
}

/**
 * Builds the "<name> — <fee>" label for an application type from a resolved
 * fee (in centavos). Pure. Callers pass the fee they resolved from
 * `service_catalog` (via `resolveApplicationFeeCentavos`); this never invents a
 * price. Example: `applicationTypeLabel('annual_renewal', 0)` →
 * `'Annual renewal — Free'`.
 */
export function applicationTypeLabel(
  type: ApplicationType,
  feeCentavos: number,
): string {
  return `${APPLICATION_TYPE_NAME[type]} — ${feeLabelForCentavos(feeCentavos)}`;
}

export const APPLICATION_STATUSES = [
  'draft',
  'pending_review',
  'in_review',
  'approved',
  'rejected',
  'withdrawn',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export function parseApplicationStatus(raw: unknown): ApplicationStatus {
  return typeof raw === 'string' &&
    (APPLICATION_STATUSES as readonly string[]).includes(raw)
    ? (raw as ApplicationStatus)
    : 'draft';
}

// ---------------------------------------------------------------------------
// 12-document checklist
//
// One-to-one with 0006 § "Required documents (all 12 — no exceptions)".
// Each slot has a `key` (stable JSON key in doc_uploads), a `label`, and a
// hint that surfaces under the upload widget. Three slot kinds:
//
//   • upload   — vendor uploads a file (DTI, BIR 2303, Mayor's Permit, …)
//   • external — third-party check (Persona ID liveness, AMLC sanctions)
//   • manual   — admin-side step (none since the Google Meet slot retired 2026-11-14)
// ---------------------------------------------------------------------------

export type DocSlotKind = 'upload' | 'external' | 'manual';

export type DocSlot = {
  key: string;
  number: number;
  label: string;
  kind: DocSlotKind;
  hint: string;
  /**
   * Optional Help Center article slug (`/help/{guideSlug}`) explaining how to
   * obtain / prepare this document. Set on the legal + financial slots that
   * vendors often don't know how to source (DTI/SEC, BIR 2303, Mayor's Permit);
   * the card renders a "How to get this →" link when present.
   */
  guideSlug?: string;
};

// PRUNED 2026-07-03 (owner: "we do not need this … what we have, that is it"):
// government_id (⚠ REINSTATED 2 Dec 2026 as the owner's ID, the fourth document — see DOC_SLOTS), live_selfie, phone_email_otp, and amlc_screening are RETIRED.
// Identity confirmation is the 15-min Google Meet; the OTP slot is superseded by
// the VALIDATE contact-confirmation (the vendor emails + texts Setnayan the
// token "VALIDATE <shop name>" from their own email/number — stamped on
// vendor_verification_applications.contact_*_confirmed_at). Any value already
// stored under a retired key in doc_uploads JSONB is simply ignored (extra keys
// never count toward completion), so in-flight applications keep working.
//
// RETIRED 2026-11-14 (owner, DECISION_LOG f69ec167: "delete bank account proof.
// we do not need that. just the 3. DTI/SEC, BIR, Mayor's/Business Permit"):
// `bank_account_proof` is no longer a slot. A bank proof a shop uploaded earlier
// stays in doc_uploads untouched (never deleted here) and is simply not read —
// the same rule as the 2026-07-03 prune above. A payout account (GCash / bank for
// receiving couple payments) is a separate setting and is unchanged.
//
// RETIRED 2026-11-14 (owner, DECISION_LOG "VERIFICATION IS THREE PAPERS AND ONE
// SUBMIT": "verification process is simple. submit the 3 documents and press
// submit. that's it. no other steps needed. we wait for admin cofirmation
// first."): the `google_meet` slot (the 15-min identity call) is no longer a
// step. A `scheduled_at` already stored under it stays in doc_uploads untouched
// and is simply not read. The admin's approval is the only thing that verifies.
export const DOC_SLOTS: readonly DocSlot[] = [
  {
    key: 'dti_certificate',
    number: 1,
    // Labels match the owner-approved supplier papers demo (DECISION_LOG 7e4de291, 14 Nov 2026).
    label: 'DTI or SEC registration',
    kind: 'upload',
    hint: 'DTI Business Name Certificate (sole proprietor) or SEC Registration (corporation / partnership). PDF / JPG / PNG up to 15 MB.',
    guideSlug: 'how-to-get-dti-sec-registration',
  },
  {
    key: 'bir_2303',
    number: 2,
    label: 'BIR 2303',
    kind: 'upload',
    hint: 'PDF / JPG / PNG up to 15 MB.',
    guideSlug: 'how-to-get-bir-2303',
  },
  {
    key: 'mayors_permit',
    number: 3,
    label: 'Business Permit',
    kind: 'upload',
    hint: 'PDF / JPG / PNG up to 15 MB.',
    guideSlug: 'how-to-get-mayors-permit',
  },
  // 🪪 THE OWNER'S ID IS THE FOURTH DOCUMENT (owner 2 Dec 2026: "but we still need the ID" · "National ID,
  // Driver's License and Passport" · "ID+ Live selfie is too expensive" → no selfie · "it is now 4 documents"). It
  // re-uses the retired `government_id` key on purpose: the 90-day identity sweep (`IDENTITY_DOC_SLOTS`) already
  // deletes it after the decision. A manager may upload it; it must be the OWNER's (`lib/owner-id.ts`, check 8).
  {
    key: 'government_id',
    number: 4,
    label: 'Owner’s ID',
    kind: 'upload',
    hint: 'The owner’s National ID, Driver’s License or Passport. Kept private, and deleted 90 days after we decide.',
  },
  {
    key: 'portfolio_samples',
    number: 5,
    label: '5–10 portfolio samples',
    kind: 'upload',
    hint: 'Add 5–10 photos of your work — a new slot opens as you add each one, up to 10. JPG / PNG / WEBP. We run a reverse image search to flag stolen portfolios.',
  },
  {
    key: 'client_references',
    number: 6,
    label: '3–5 past client references',
    kind: 'upload',
    hint: 'Add 3–5 past clients — each with a name, contact number, event, and date. A new blank reference appears as you fill each one, up to 5. Setnayan will randomly call 1–2.',
  },
  {
    key: 'social_media',
    number: 7,
    label: 'Social media presence',
    kind: 'upload',
    hint: 'Add any of your public links — website, Facebook, Instagram, TikTok, X, YouTube, Vimeo, Snapchat, WhatsApp, Telegram. All optional; even one helps.',
    guideSlug: 'build-your-online-presence',
  },
] as const;

/**
 * The documents a vendor MUST upload before submitting for review — THREE since
 * the owner's 2026-11-14 ruling (DECISION_LOG f69ec167: DTI/SEC · BIR 2303 ·
 * Mayor's/Business Permit; bank proof removed). The remaining vendor uploads (portfolio, references, social)
 * strengthen the application but don't block submission.
 */
export const REQUIRED_DOC_SLOT_KEYS: ReadonlySet<string> = new Set([
  'dti_certificate',
  'bir_2303',
  'mayors_permit',
  // 🪪 owner 2 Dec 2026 — "it is now 4 documents": the owner's ID (National ID · Driver's License · Passport).
  'government_id',
]);

// ---------------------------------------------------------------------------
// Structured slot shapes (owner 2026-07-03 field redesign)
//
// Three vendor slots outgrew the "one file / one URL" model:
//   • portfolio_samples  → an ARRAY of R2 refs (add photos one at a time up to
//     10). The old inline flow only persisted the first ref — this makes the
//     whole set the source of truth.
//   • client_references  → an ARRAY of structured entries (name · contact
//     number · event · date), not a single uploaded PDF. Add up to 5.
//   • social_media       → a MAP of platform → link, not a single URL. Legacy
//     `{ url }` values still read (mapped onto their detected platform).
//
// All three ride in the existing `doc_uploads` JSONB — no migration. Extra /
// legacy keys are ignored, so in-flight applications keep working.
// ---------------------------------------------------------------------------

export const PORTFOLIO_MIN = 5;
export const PORTFOLIO_MAX = 10;
export const CLIENT_REFERENCES_MIN = 3;
export const CLIENT_REFERENCES_MAX = 5;

/** One past-client reference the vendor fills in (Setnayan may spot-call). */
export type ClientReference = {
  name: string;
  contact_number: string;
  event: string;
  /** Event date as an ISO `yyyy-mm-dd` string (empty when not provided). */
  date: string;
};

export function emptyClientReference(): ClientReference {
  return { name: '', contact_number: '', event: '', date: '' };
}

/** A reference "counts" once it carries at least a name and a contact number. */
export function isFilledReference(r: ClientReference | null | undefined): boolean {
  return Boolean(r && r.name.trim() && r.contact_number.trim());
}

export type SocialPlatform = {
  /** Stored key inside the `social_media` object. */
  key: string;
  label: string;
  placeholder: string;
  /** Input affordance — `url` renders a url field, others a text field. */
  kind: 'url' | 'handle' | 'phone';
};

/**
 * The public links a vendor can list, in display order. `website` leads; the
 * rest are socials + messaging handles. Owner list 2026-07-03 (the duplicate
 * "Website" in the brief is deduped here). All optional.
 */
export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = [
  { key: 'website', label: 'Website', placeholder: 'https://your-brand.com', kind: 'url' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/your-brand', kind: 'url' },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/your-brand', kind: 'url' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@your-brand', kind: 'url' },
  { key: 'x', label: 'X (Twitter)', placeholder: 'https://x.com/your-brand', kind: 'url' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@your-brand', kind: 'url' },
  { key: 'vimeo', label: 'Vimeo', placeholder: 'https://vimeo.com/your-channel', kind: 'url' },
  { key: 'snapchat', label: 'Snapchat', placeholder: 'https://snapchat.com/add/your-brand', kind: 'url' },
  { key: 'whatsapp', label: 'WhatsApp', placeholder: '+63 9XX XXX XXXX or wa.me/…', kind: 'phone' },
  { key: 'telegram', label: 'Telegram', placeholder: '@your-brand or t.me/…', kind: 'handle' },
] as const;

export const SOCIAL_PLATFORM_KEYS: ReadonlySet<string> = new Set(
  SOCIAL_PLATFORMS.map((p) => p.key),
);

export const SOCIAL_PLATFORM_LABEL: Record<string, string> = Object.fromEntries(
  SOCIAL_PLATFORMS.map((p) => [p.key, p.label]),
);

/** Best-effort platform detection from a link's host — used to place legacy
 * single-URL social values (and open-shop's seeded link) onto a labeled field. */
export function detectSocialPlatform(rawUrl: string): string | null {
  let host: string;
  try {
    const u = new URL(rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`);
    host = u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  if (host.includes('facebook.') || host === 'fb.com' || host.includes('fb.me')) return 'facebook';
  if (host.includes('instagram.')) return 'instagram';
  if (host.includes('tiktok.')) return 'tiktok';
  if (host === 'x.com' || host.includes('twitter.')) return 'x';
  if (host.includes('youtube.') || host === 'youtu.be') return 'youtube';
  if (host.includes('vimeo.')) return 'vimeo';
  if (host.includes('snapchat.')) return 'snapchat';
  if (host.includes('whatsapp.') || host === 'wa.me') return 'whatsapp';
  if (host.includes('telegram.') || host === 't.me') return 'telegram';
  return null;
}

/** Extract the ordered list of R2 refs for a file/portfolio slot value. */
export function parsePortfolioRefs(entry: DocUpload | null | undefined): string[] {
  if (!entry) return [];
  if (Array.isArray(entry)) {
    return entry
      .map((e) => (e as { r2_key?: unknown })?.r2_key)
      .filter((k): k is string => typeof k === 'string' && k.length > 0);
  }
  if (typeof entry === 'object' && 'r2_key' in entry && typeof entry.r2_key === 'string') {
    return entry.r2_key ? [entry.r2_key] : [];
  }
  return [];
}

/** Parse the `client_references` value into structured entries. Legacy file
 * uploads (`{ r2_key }` / arrays of them) return `[]` here — they still count
 * as complete via {@link isSlotComplete}, but carry no structured fields. */
export function parseClientReferences(
  entry: DocUpload | null | undefined,
): ClientReference[] {
  if (!Array.isArray(entry)) return [];
  const out: ClientReference[] = [];
  for (const raw of entry) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    // A structured reference has name/contact fields; skip legacy file rows.
    if (!('name' in r) && !('contact_number' in r)) continue;
    out.push({
      name: typeof r.name === 'string' ? r.name : '',
      contact_number: typeof r.contact_number === 'string' ? r.contact_number : '',
      event: typeof r.event === 'string' ? r.event : '',
      date: typeof r.date === 'string' ? r.date : '',
    });
  }
  return out;
}

/** Parse the `social_media` value into a platform→link map. Merges the modern
 * per-platform keys with a legacy single `url` (placed on its detected
 * platform, else Website) so both shapes render in the editor. */
export function parseSocialLinks(
  entry: DocUpload | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return out;
  const obj = entry as Record<string, unknown>;
  for (const platform of SOCIAL_PLATFORMS) {
    const v = obj[platform.key];
    if (typeof v === 'string' && v.trim()) out[platform.key] = v.trim();
  }
  const legacy = obj.url;
  if (typeof legacy === 'string' && legacy.trim()) {
    const target = detectSocialPlatform(legacy) ?? 'website';
    if (!out[target]) out[target] = legacy.trim();
  }
  return out;
}

// ---------------------------------------------------------------------------
// Application row + helpers
// ---------------------------------------------------------------------------

export type DocUpload =
  | {
      r2_key?: string;
      uploaded_at?: string;
      notes?: string;
      /** Set by the admin on a NAMED paper when the application is sent back (2026-11-14) — see `sentBackOf`. */
      sent_back?: { reason: string; at?: string | null };
    }
  | Array<{ r2_key: string; uploaded_at?: string }>
  // client_references — structured entries (name · contact · event · date).
  | ClientReference[]
  | { scheduled_at?: string; meet_url?: string }
  // social_media — legacy single `url` OR the modern platform→link map
  // (index signature keeps `website`, `instagram`, … typed without listing all).
  | { url?: string; updated_at?: string; [platform: string]: string | undefined }
  | { result?: 'clear' | 'flag' | 'pending'; screened_at?: string }
  | { phone_verified?: boolean; email_verified?: boolean }
  | null
  | undefined;

export type DocUploadMap = Record<string, DocUpload>;

export type VendorVerificationApplicationRow = {
  application_id: string;
  public_id: string;
  vendor_profile_id: string;
  application_type: ApplicationType;
  fee_php_centavos: number;
  status: ApplicationStatus;
  doc_uploads: DocUploadMap;
  docs_complete: boolean;
  submitted_at: string | null;
  sla_due_at: string | null;
  admin_user_id: string | null;
  decision: 'approved' | 'rejected' | null;
  decision_reason: string | null;
  decided_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // ── Contact confirmation (migration 20270503417266) ──────────────────────
  // Stamped by an admin when the vendor's "VALIDATE <shop name>" email/text
  // lands. Selected via a separate soft probe in fetchLatestApplication so a
  // pre-migration database degrades to null instead of crashing the read.
  contact_email_confirmed_at: string | null;
  contact_email_confirmed_by: string | null;
  contact_phone_confirmed_at: string | null;
  contact_phone_confirmed_by: string | null;
};

/** The four contact-confirmation stamp columns (migration 20270503417266). */
export type ContactConfirmation = Pick<
  VendorVerificationApplicationRow,
  | 'contact_email_confirmed_at'
  | 'contact_email_confirmed_by'
  | 'contact_phone_confirmed_at'
  | 'contact_phone_confirmed_by'
>;

export const EMPTY_CONTACT_CONFIRMATION: ContactConfirmation = {
  contact_email_confirmed_at: null,
  contact_email_confirmed_by: null,
  contact_phone_confirmed_at: null,
  contact_phone_confirmed_by: null,
};

/** The literal token the vendor must send by email AND text to Setnayan. */
export function expectedValidateToken(businessName: string | null): string {
  return `VALIDATE ${businessName?.trim() || 'your shop name'}`;
}

/**
 * Soft probe for the contact-confirmation stamps of a set of applications.
 * Returns a map keyed by application_id; on ANY error (e.g. 42703 on a
 * pre-migration database) returns an empty map so callers render the
 * unconfirmed state instead of crashing.
 */
export async function fetchContactConfirmations(
  supabase: SupabaseClient,
  applicationIds: string[],
): Promise<Record<string, ContactConfirmation>> {
  if (applicationIds.length === 0) return {};
  try {
    const { data, error } = await supabase
      .from('vendor_verification_applications')
      .select(
        'application_id,contact_email_confirmed_at,contact_email_confirmed_by,contact_phone_confirmed_at,contact_phone_confirmed_by',
      )
      .in('application_id', applicationIds);
    if (error) {
      console.error('[supabase-error] lib/vendor-verification.ts · from:vendor_verification_applications.select', error);
      return {};
    }
    if (!data) return {};
    const out: Record<string, ContactConfirmation> = {};
    for (const row of data as Array<
      { application_id: string } & Partial<ContactConfirmation>
    >) {
      out[row.application_id] = {
        contact_email_confirmed_at: row.contact_email_confirmed_at ?? null,
        contact_email_confirmed_by: row.contact_email_confirmed_by ?? null,
        contact_phone_confirmed_at: row.contact_phone_confirmed_at ?? null,
        contact_phone_confirmed_by: row.contact_phone_confirmed_by ?? null,
      };
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Returns the count of completed slots in a doc_uploads map.
 * A slot is considered complete when it has either an `r2_key` (or non-empty
 * array for portfolio_samples) OR a confirmation boolean (`phone_verified`,
 * `email_verified`) OR a `scheduled_at` (Google Meet) OR a `url` (social).
 *
 * Strict V1 behavior: the four non-upload slots (`google_meet`, `phone_email_otp`,
 * `amlc_screening`, `government_id` Persona side) require an admin-side flip
 * before they count, so until external integrations ship the vendor's
 * "completeness" is everything-except-those-four.
 */
export function countCompleteSlots(uploads: DocUploadMap): number {
  let count = 0;
  for (const slot of DOC_SLOTS) {
    const v = uploads?.[slot.key];
    if (isSlotComplete(slot.key, v)) count++;
  }
  return count;
}

export function isSlotComplete(slotKey: string, v: DocUpload): boolean {
  if (v == null) return false;
  // Structured slots are checked BEFORE the generic array branch: a
  // client_references array holds name/contact objects (no r2_key), so the
  // r2_key `.every()` test below would wrongly reject it.
  if (slotKey === 'client_references') {
    // Structured entries (≥1 with name + contact) OR a legacy uploaded file.
    if (parseClientReferences(v).some(isFilledReference)) return true;
    return parsePortfolioRefs(v).length > 0;
  }
  if (slotKey === 'social_media') {
    return Object.keys(parseSocialLinks(v)).length > 0;
  }
  if (Array.isArray(v)) {
    return (
      v.length >= 1 &&
      v.every((it) => typeof (it as { r2_key?: unknown })?.r2_key === 'string')
    );
  }
  if (typeof v !== 'object') return false;
  if (slotKey === 'google_meet') {
    return typeof (v as { scheduled_at?: string }).scheduled_at === 'string';
  }
  if (slotKey === 'phone_email_otp') {
    const t = v as { phone_verified?: boolean; email_verified?: boolean };
    return !!t.phone_verified && !!t.email_verified;
  }
  if (slotKey === 'amlc_screening') {
    return (v as { result?: string }).result === 'clear';
  }
  return typeof (v as { r2_key?: string }).r2_key === 'string';
}

// The slots the VENDOR fills themselves. Since the Google Meet slot was retired
// (2026-11-14) every slot is an upload; the filter stays so a future non-upload
// slot can never be counted as the vendor's. The vendor's progress + submit gate
// count against VENDOR_DOC_SLOTS only.
export const VENDOR_DOC_SLOTS: readonly DocSlot[] = DOC_SLOTS.filter(
  (s) => s.kind === 'upload',
);

/** How many of the vendor's own items (VENDOR_DOC_SLOTS) are complete. */
export function countCompleteVendorSlots(uploads: DocUploadMap): number {
  let count = 0;
  for (const slot of VENDOR_DOC_SLOTS) {
    if (isSlotComplete(slot.key, uploads?.[slot.key])) count++;
  }
  return count;
}

/**
 * 🔢 ONE DOCUMENT COUNT, EVERYWHERE (owner "Yes to all", 2026-10-22 — journey_fixes Supplier 2): the
 * supplier is counted against the REQUIRED papers only — THREE since 2026-11-14 (DECISION_LOG f69ec167) —
 * "n of 3 required" on the stepper, on Today, on Your details, and "Required · n of 3" on a card. Never
 * every upload. The optional three say "Optional" and carry no count.
 */
export const REQUIRED_DOC_COUNT: number = REQUIRED_DOC_SLOT_KEYS.size;

/** How many of the REQUIRED papers are in — the only document count a supplier is shown. */
export function countCompleteRequiredSlots(uploads: DocUploadMap): number {
  let n = 0;
  for (const key of REQUIRED_DOC_SLOT_KEYS) if (isSlotComplete(key, uploads?.[key])) n += 1;
  return n;
}

/** A required paper's place among the three (1-based, DOC_SLOTS order) — null for an optional item. */
export function requiredDocPosition(key: string): number | null {
  if (!REQUIRED_DOC_SLOT_KEYS.has(key)) return null;
  return DOC_SLOTS.filter((s) => REQUIRED_DOC_SLOT_KEYS.has(s.key)).findIndex((s) => s.key === key) + 1;
}

/** Whether every REQUIRED upload (REQUIRED_DOC_SLOT_KEYS) is in. */
export function requiredDocsComplete(uploads: DocUploadMap): boolean {
  for (const key of REQUIRED_DOC_SLOT_KEYS) {
    if (!isSlotComplete(key, uploads?.[key])) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// A SEND-BACK NAMES ONLY THE PAPER THAT NEEDS A NEW COPY
//
// Owner 2026-11-14 (DECISION_LOG "A SEND-BACK NAMES ONLY THE PAPER THAT NEEDS A
// NEW COPY": "Only the named one"). The admin picks one or more papers and gives
// a reason. ONLY those papers read "Needs a new copy" with the reason; the other
// papers keep their state and are not re-uploaded. On re-Submit the whole
// application is decided again.
//
// Where it lives — no migration: the marker rides in `doc_uploads[slot].sent_back`
// beside the `r2_key` the slot already stores (the same place, and the same
// reasoning, as the paper `read` block in `lib/verification-pairs.ts`). Extra keys
// never count toward completion. The sent-back application keeps every file for
// the record; the supplier's NEXT draft is seeded from it (`seedDraftAfterSendBack`)
// with the kept papers as they were and each named paper carrying only its
// marker — no file, so it is not complete until a new copy is uploaded, which
// replaces the slot value and with it the marker.
//
// An application sent back BEFORE this rule carries no marker at all: it reads
// exactly as before (every paper needs a new copy, the next draft starts empty).
// ---------------------------------------------------------------------------

export type SentBack = { reason: string; at: string | null };

/** The send-back marker on one stored paper, or null. Defensive: a malformed marker is null, never a throw. */
export function sentBackOf(v: DocUpload): SentBack | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const raw = (v as { sent_back?: unknown }).sent_back;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const reason = (raw as { reason?: unknown }).reason;
  if (typeof reason !== 'string' || !reason.trim()) return null;
  const at = (raw as { at?: unknown }).at;
  return { reason: reason.trim(), at: typeof at === 'string' ? at : null };
}

/** The REQUIRED papers named by a send-back, in slot order. Empty for a send-back made before 2026-11-14. */
export function sentBackSlotKeys(uploads: DocUploadMap | null | undefined): string[] {
  const out: string[] = [];
  for (const slot of DOC_SLOTS) {
    if (REQUIRED_DOC_SLOT_KEYS.has(slot.key) && sentBackOf(uploads?.[slot.key])) out.push(slot.key);
  }
  return out;
}

/**
 * The admin's half: mark ONLY the named papers on the application being sent back. Every other slot — and every
 * file, the named ones included — is returned untouched. Refuses (null) an empty pick, an unknown slot or a blank
 * reason, so a send-back can never name nothing or everything by accident.
 */
export function markSentBack(
  uploads: DocUploadMap | null | undefined,
  slots: readonly string[],
  reason: string,
  at: string,
): DocUploadMap | null {
  const picked = Array.from(new Set(slots));
  if (picked.length === 0 || !reason.trim()) return null;
  if (picked.some((k) => !REQUIRED_DOC_SLOT_KEYS.has(k))) return null;
  const next: DocUploadMap = { ...(uploads ?? {}) };
  for (const key of picked) {
    const cur = next[key];
    const base = cur && typeof cur === 'object' && !Array.isArray(cur) ? cur : {};
    next[key] = { ...base, sent_back: { reason: reason.trim(), at } } as DocUpload;
  }
  return next;
}

/**
 * The supplier's half: what the NEXT draft starts with after a send-back. Named papers carry their marker and no
 * file; every other slot is carried over exactly as it was, so it is not re-uploaded. A send-back with no marker (made
 * before 2026-11-14) starts empty, as it always did.
 */
export function seedDraftAfterSendBack(rejectedUploads: DocUploadMap | null | undefined): DocUploadMap {
  const uploads = rejectedUploads ?? {};
  if (sentBackSlotKeys(uploads).length === 0) return {};
  const seed: DocUploadMap = {};
  for (const [key, value] of Object.entries(uploads)) {
    const mark = REQUIRED_DOC_SLOT_KEYS.has(key) ? sentBackOf(value) : null;
    if (mark) {
      // A renewal's ask ("Ended …") stays too: the paper before it still doesn't answer.
      const ask = (value as { renewal?: { ended_on?: string | null } }).renewal;
      seed[key] = { sent_back: mark, ...(ask && 'ended_on' in ask ? { renewal: { ended_on: ask.ended_on ?? null } } : {}) } as DocUpload;
      continue;
    }
    // A paper `read` block belongs to the file it read; it stays with the file, as before.
    seed[key] = value;
  }
  return seed;
}

/**
 * The ONE submit gate for verification. Owner 2026-11-14 (DECISION_LOG "VERIFICATION
 * IS THREE PAPERS AND ONE SUBMIT"): *"submit the 3 documents and press submit. that's
 * it. no other steps needed. we wait for admin cofirmation first."* — and, on the
 * profile gate, *"Yes, remove it"*. So submitting asks for the 3 required papers and
 * NOTHING else. It does NOT ask for a complete business profile, a VALIDATE contact
 * confirmation, a Google Meet, or a typed registration number — all four were removed
 * from this gate on 2026-11-14. The number is READ off the DTI/SEC paper (DECISION_LOG
 * "ONE UPLOAD PLACE"), never typed as a step; a duplicate number is the admin's call
 * ("CLEAN PAPERS VERIFY THE SHOP ON SUBMIT": any doubt goes to the admin), raised by
 * the reviewer check `registration_number` in `lib/verification-checks.ts`. The
 * admin's approval is the only thing that verifies. Shared by the Get-verified section (renders
 * the reasons) and `submitInlineForReview` (enforces them) so client copy and
 * server validation can never drift. Empty = ready to submit.
 */
export function verificationSubmitMissing(input: { uploads: DocUploadMap }): string[] {
  const left = SUBMIT_PAPER_NAMES.filter(([key]) => !isSlotComplete(key, input.uploads?.[key])).map(([, name]) => name);
  if (left.length === 0) return [];
  if (!left[0]!.startsWith('the ')) left[0] = `your ${left[0]}`;
  const last = left.pop()!;
  return [`Upload ${left.length > 0 ? `${left.join(', ')} and ${last}` : last}`];
}

/** The papers in the order the page shows them, as the sentence says them: only the ones not in yet are named. */
const SUBMIT_PAPER_NAMES: readonly (readonly [key: string, name: string])[] = [
  ['dti_certificate', 'DTI/SEC'],
  ['bir_2303', 'BIR 2303'],
  ['mayors_permit', 'Business Permit'],
  ['government_id', 'the owner’s ID'],
];

// ---------------------------------------------------------------------------
// SLA helpers
//
// SLA = 5 business days from submitted_at per 0006 § "Setnayan SLA: 3-5 BD".
// 3 BD = warning (orange) · 5 BD = red. The migration stores sla_due_at as
// the 5-BD endpoint; the UI computes a "3 BD threshold" by subtracting 2 BD
// from sla_due_at. We use calendar days as a V1 approximation (BD = MON–FRI
// with no PH holiday calendar — close enough for the badge and a TODO in
// the PR body covers the upgrade).
// ---------------------------------------------------------------------------

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Adds `n` business days (MON–FRI) to a Date. SAT/SUN don't count. Uses UTC
 * day-of-week so server timezone drift doesn't shift the SLA by a day.
 */
export function addBusinessDays(start: Date, n: number): Date {
  const d = new Date(start.getTime());
  let added = 0;
  while (added < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay(); // 0 = Sun … 6 = Sat
    if (dow !== 0 && dow !== 6) added++;
  }
  return d;
}

export type SlaTone = 'on_track' | 'warning' | 'overdue' | 'closed';

export function computeSlaTone(
  submittedAt: string | null,
  decidedAt: string | null,
  now: Date = new Date(),
): SlaTone {
  if (decidedAt) return 'closed';
  if (!submittedAt) return 'on_track';
  const submitted = new Date(submittedAt);
  if (Number.isNaN(submitted.getTime())) return 'on_track';
  const threeBd = addBusinessDays(submitted, 3);
  const fiveBd = addBusinessDays(submitted, 5);
  if (now.getTime() >= fiveBd.getTime()) return 'overdue';
  if (now.getTime() >= threeBd.getTime()) return 'warning';
  return 'on_track';
}

export function formatSlaCountdown(
  submittedAt: string | null,
  decidedAt: string | null,
  now: Date = new Date(),
): string {
  if (decidedAt) return 'Decided';
  if (!submittedAt) return 'Not submitted';
  const submitted = new Date(submittedAt);
  if (Number.isNaN(submitted.getTime())) return 'Not submitted';
  const sla = addBusinessDays(submitted, 5);
  const remainingMs = sla.getTime() - now.getTime();
  const remainingDays = Math.ceil(remainingMs / ONE_DAY_MS);
  if (remainingDays < 0) return `${Math.abs(remainingDays)}d overdue`;
  if (remainingDays === 0) return 'Due today';
  return `${remainingDays}d remaining`;
}

// ---------------------------------------------------------------------------
// Data access
// ---------------------------------------------------------------------------

/** The papers are the owner's: the table answers nobody else on the team, which is not the same as "none sent". */
export class PapersAreTheOwners extends Error {
  constructor() {
    super('fetchLatestApplication: only the owner of the shop reads its papers');
  }
}

/** Is this login somebody else than the shop's owner? Asked only when no application came back. */
async function readBySomebodyElse(supabase: SupabaseClient, vendorProfileId: string, whoAsks?: () => Promise<string | null>): Promise<boolean> {
  const userId = whoAsks ? await whoAsks() : ((await supabase.auth.getUser()).data.user?.id ?? null);
  if (!userId) return false; // the server's own client: it reads every row, so none is none
  const { data: shop, error } = await supabase
    .from('vendor_profiles')
    .select('user_id')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) throw new Error(`fetchLatestApplication · owner: ${error.message}`);
  return Boolean(shop) && (shop as { user_id: string | null }).user_id !== userId;
}

/**
 * Returns the most recent application row for a vendor (in any status).
 * Used by the vendor-dashboard surface to resume a draft or show status.
 * Null = none was ever started. Throws when it couldn't be read, and `PapersAreTheOwners` for a teammate.
 * `whoAsks`: a page that already knows who is signed in says so, instead of the auth server being asked again.
 */
export async function fetchLatestApplication(
  supabase: SupabaseClient,
  vendorProfileId: string,
  whoAsks?: () => Promise<string | null>,
): Promise<VendorVerificationApplicationRow | null> {
  const { data, error } = await supabase
    .from('vendor_verification_applications')
    .select(
      'application_id,public_id,vendor_profile_id,application_type,fee_php_centavos,status,doc_uploads,docs_complete,submitted_at,sla_due_at,admin_user_id,decision,decision_reason,decided_at,notes,created_at,updated_at',
    )
    .eq('vendor_profile_id', vendorProfileId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`fetchLatestApplication: ${error.message}`);
  if (!data) {
    if (await readBySomebodyElse(supabase, vendorProfileId, whoAsks)) throw new PapersAreTheOwners();
    return null;
  }
  // The contact-confirmation columns are newer (20270503417266) than this
  // table's original select — merged via a soft probe so a pre-migration
  // database still serves the row (stamps degrade to null).
  const base = data as Omit<
    VendorVerificationApplicationRow,
    keyof ContactConfirmation
  >;
  const confirmations = await fetchContactConfirmations(supabase, [
    base.application_id,
  ]);
  return {
    ...base,
    ...(confirmations[base.application_id] ?? EMPTY_CONTACT_CONFIRMATION),
  };
}

/**
 * Returns the full per-vendor tier-history timeline (newest first).
 */
export async function fetchTierHistory(
  supabase: SupabaseClient,
  vendorProfileId: string,
  limit = 50,
): Promise<
  Array<{
    tier_history_id: string;
    from_state: VerificationState | null;
    to_state: VerificationState;
    application_id: string | null;
    admin_user_id: string | null;
    reason: string | null;
    created_at: string;
  }>
> {
  const { data, error } = await supabase
    .from('vendor_tier_history')
    .select(
      'tier_history_id,from_state,to_state,application_id,admin_user_id,reason,created_at',
    )
    .eq('vendor_profile_id', vendorProfileId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`fetchTierHistory: ${error.message}`);
  return (data ?? []) as Array<{
    tier_history_id: string;
    from_state: VerificationState | null;
    to_state: VerificationState;
    application_id: string | null;
    admin_user_id: string | null;
    reason: string | null;
    created_at: string;
  }>;
}

/**
 * Recommends the application type for a vendor's NEXT submission based on
 * their current state + last verification date.
 *
 * This only picks the TYPE. The fee is resolved separately from
 * `service_catalog` (see `resolveApplicationFeeCentavos`); post-20260702 every
 * type resolves to ₱0, so no peso amount is annotated here anymore.
 *
 * Logic:
 *   • unverified / rejected      → 'initial'
 *   • demoted                    → 'post_demotion'
 *   • verified, ≥ 11 months ago  → 'annual_renewal' — renewal window
 *   • verified, < 11 months ago  → 'annual_renewal' (renewal still allowed
 *                                 early; vendor may prepay to extend)
 *   • pending_review              → null (already in flight)
 */
export function recommendedApplicationType(
  verificationState: VerificationState,
  lastVerifiedAt: string | null,
): ApplicationType | null {
  if (verificationState === 'pending_review') return null;
  if (verificationState === 'demoted') return 'post_demotion';
  if (verificationState === 'verified' || lastVerifiedAt) {
    return 'annual_renewal';
  }
  return 'initial';
}

export function formatPhpCentavos(centavos: number): string {
  return `₱${(centavos / 100).toLocaleString('en-PH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Resolves the fee (PHP centavos) an application of the given type should be
 * STAMPED with at draft-insert time, reading the live `service_catalog` row.
 *
 * The rule (Entity Map & Hardcode Audit 2026-07-04, Violation #1): the fee is
 * whatever the catalog says — and an inactive OR missing SKU row resolves to
 * ₱0. Verification went free via the 20260702 migration, which set the
 * renewal / re-verification SKU rows `is_active = FALSE` while keeping
 * `vendor_verification_initial` active at `price_centavos = 0`. Both shapes of
 * "free" (inactive row · active-at-zero · row absent) therefore resolve to 0
 * here, so no draft is ever born with a retired ₱1,500 / ₱2,500 fee again.
 *
 * NB: this makes `annual_renewal` and `post_demotion` drafts stamp ₱0 while
 * their SKUs stay retired — an intentional, owner-flagged behaviour change from
 * the old hardcoded fees.
 *
 * Fail-open to 0 on any read error: the catalog is public-read, but a transient
 * failure must not birth a draft carrying a stale fee. 0 is the safe default
 * post-retirement.
 */
export async function resolveApplicationFeeCentavos(
  supabase: SupabaseClient,
  type: ApplicationType,
): Promise<number> {
  const skuCode = APPLICATION_TYPE_SKU[type];
  try {
    const { data, error } = await supabase
      .from('service_catalog')
      .select('price_centavos, is_active')
      .eq('sku_code', skuCode)
      .maybeSingle();
    // Missing row (null data) or read error → free.
    if (error) {
      console.error('[supabase-error] vendor-verification: application fee (charging 0)', error);
      return 0;
    }
    if (!data) return 0;
    const row = data as { price_centavos?: number | null; is_active?: boolean | null };
    // Inactive (retired) row → free, regardless of the stored price_centavos.
    if (row.is_active !== true) return 0;
    const price = typeof row.price_centavos === 'number' ? row.price_centavos : 0;
    return price > 0 ? price : 0;
  } catch {
    return 0;
  }
}
