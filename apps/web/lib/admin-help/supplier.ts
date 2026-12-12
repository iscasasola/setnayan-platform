/**
 * 🧰 THE SUPPLIER RECORD'S HELP ACTS — the pure half (op names, gates, the fields admin may edit, the words, the
 * outcome sentences). The writes are `./supplier.server.ts`; the controls are on `/admin/vendors/[vendorProfileId]`.
 *
 * Owner, 11 Dec 2026 (specs DECISION_LOG "ADMIN FIND AND HELP ANYONE", supplier rulings 15–18; drawing PR #8983,
 * board 3 `record-supplier.html`, the "Shop actions" fold and two rows in Verification):
 *   (15) admin may edit a CLAIMED shop's name, city, contact details and categories only — never prices or service
 *        cards — and the owner is emailed per change (what changed, old → new, the reason);
 *   (16) a manual shop suspend = Help & messages · ESCALATED, a required reason, the owner told by email;
 *   (17) a badge set by hand is allowed with a reason and an END DATE;
 *   (18) "Run the checks again" never approves by itself — the result lands on the verify desk for a person.
 *
 * Pure: no I/O, no `server-only`, so `supplier.test.ts` drives it directly.
 */
import { SHOP_NAME_MAX, SHOP_NAME_TOO_LONG } from '@/lib/business-slug';
import { parsePhPhone } from '@/lib/ph-phone';
import { VENDOR_CATEGORIES, VENDOR_CATEGORY_LABEL, displayServiceLabel } from '@/lib/vendors';
import { SEAL_LABEL, type StoredSeal } from '@/lib/shop-seals';
import type { AdminArea, AdminLevel } from '@/lib/admin/areas';

// ── The ops ────────────────────────────────────────────────────────────────────────────────────────────────────

export const SUPPLIER_OPS = [
  'supplier.edit_details',
  'supplier.suspend',
  'supplier.unsuspend',
  'supplier.badge_set',
  'supplier.badge_end',
  'supplier.rerun_checks',
  'supplier.reread_papers',
] as const;
export type SupplierOp = (typeof SUPPLIER_OPS)[number];

export function isSupplierOp(v: unknown): v is SupplierOp {
  return typeof v === 'string' && (SUPPLIER_OPS as readonly string[]).includes(v);
}

/**
 * The area and level each op needs (re-checked by the handler; the page hides nothing it cannot explain).
 *   · edit details  — help · basic: reversible, gives nothing (the correction desk's own door is plain admin).
 *   · suspend / put back — help · ESCALATED (ruling 16; the escalated level of Help is added by the person builder).
 *   · a badge by hand — verification · escalated: it GIVES something, and seals are a verification-desk fact.
 *   · run the checks / read the papers again — verification · basic ("check documents"): they decide nothing.
 */
export const SUPPLIER_OP_GATE: Readonly<Record<SupplierOp, { area: AdminArea; level: AdminLevel }>> = {
  'supplier.edit_details': { area: 'help', level: 'basic' },
  'supplier.suspend': { area: 'help', level: 'escalated' },
  'supplier.unsuspend': { area: 'help', level: 'escalated' },
  'supplier.badge_set': { area: 'verification', level: 'escalated' },
  'supplier.badge_end': { area: 'verification', level: 'escalated' },
  'supplier.rerun_checks': { area: 'verification', level: 'basic' },
  'supplier.reread_papers': { area: 'verification', level: 'basic' },
};

/** The `admin_audit_log.action` each op writes. */
export const SUPPLIER_AUDIT_ACTION: Readonly<Record<SupplierOp, string>> = {
  'supplier.edit_details': 'supplier_help_edit_details',
  'supplier.suspend': 'supplier_help_suspend',
  'supplier.unsuspend': 'supplier_help_unsuspend',
  'supplier.badge_set': 'supplier_help_badge_set',
  'supplier.badge_end': 'supplier_help_badge_end',
  'supplier.rerun_checks': 'supplier_help_rerun_checks',
  'supplier.reread_papers': 'supplier_help_reread_papers',
};

// ── (15) Edit shop details ────────────────────────────────────────────────────────────────────────────────────

/**
 * The ONLY fields admin may change on a claimed shop. Every one is a `LOCKED_IDENTITY_FIELD_KEYS` field
 * (lib/vendor-corrections.ts), so each change is also recorded as an APPLIED correction — the shipped admin door for a
 * verified shop's identity (`/admin/corrections`), never a way around it.
 */
export const EDITABLE_SHOP_FIELDS = ['business_name', 'location_city', 'contact_email', 'contact_phone', 'services'] as const;
export type EditableShopField = (typeof EDITABLE_SHOP_FIELDS)[number];

export const EDITABLE_FIELD_LABEL: Readonly<Record<EditableShopField, string>> = {
  business_name: 'Shop name',
  location_city: 'City',
  contact_email: 'Contact email',
  contact_phone: 'Contact phone',
  services: 'Categories',
};

export type ShopDetails = {
  business_name: string | null;
  location_city: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  services: readonly string[] | null;
};

export type DetailChange = {
  field: EditableShopField;
  label: string;
  /** Words, for the email and the audit row. */
  from: string;
  to: string;
  /** The column value to write. */
  value: string | string[] | null;
};

/** The coarse categories admin may tick — the shop's other entries (leaf services, its own words) are kept as they are. */
export const CATEGORY_CHOICES: ReadonlyArray<{ key: string; label: string }> = VENDOR_CATEGORIES.map((k) => ({
  key: k,
  label: VENDOR_CATEGORY_LABEL[k],
}));
const CATEGORY_KEYS = new Set<string>(VENDOR_CATEGORIES);

/** The categories after the edit: the ticked coarse ones (in the list's order), then every entry that is not one. */
export function mergeCategories(current: readonly string[] | null, ticked: readonly string[]): string[] {
  const keep = (current ?? []).filter((s) => !CATEGORY_KEYS.has(s));
  const picked = VENDOR_CATEGORIES.filter((k) => ticked.includes(k));
  return [...picked, ...keep];
}

function wordsOf(field: EditableShopField, v: string | readonly string[] | null): string {
  if (field === 'services') {
    const list = (v as readonly string[] | null) ?? [];
    return list.length ? list.map(displayServiceLabel).join(', ') : 'None';
  }
  const s = typeof v === 'string' ? v.trim() : '';
  return s || 'Blank';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DetailsParse =
  | { ok: true; changes: DetailChange[] }
  | { ok: false; code: 'help_name_blank' | 'help_name_too_long' | 'help_email_bad' | 'help_phone_bad' | 'help_city_too_long' };

/**
 * What the posted form changes, against the shop as read. Only real differences come back; nothing else is written.
 * `posted.services` is the ticked category keys (anything not in the list is ignored).
 */
export function diffShopDetails(
  before: ShopDetails,
  posted: { business_name: string; location_city: string; contact_email: string; contact_phone: string; services: readonly string[] },
): DetailsParse {
  const name = posted.business_name.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, code: 'help_name_blank' };
  if (name.length > SHOP_NAME_MAX) return { ok: false, code: 'help_name_too_long' };
  const city = posted.location_city.replace(/\s+/g, ' ').trim();
  if (city.length > 64) return { ok: false, code: 'help_city_too_long' };
  const email = posted.contact_email.trim();
  if (email && (!EMAIL_RE.test(email) || email.length > 256)) return { ok: false, code: 'help_email_bad' };
  const phoneRaw = posted.contact_phone.trim();
  let phone: string | null = null;
  if (phoneRaw) {
    const p = parsePhPhone(phoneRaw);
    if (!p.ok) return { ok: false, code: 'help_phone_bad' };
    phone = p.e164;
  }
  const services = mergeCategories(before.services, posted.services);

  const next: Record<EditableShopField, string | string[] | null> = {
    business_name: name,
    location_city: city || null,
    contact_email: email || null,
    contact_phone: phone,
    services,
  };
  const changes: DetailChange[] = [];
  for (const f of EDITABLE_SHOP_FIELDS) {
    const was = before[f];
    const now = next[f];
    const same =
      f === 'services'
        ? JSON.stringify([...((was as readonly string[] | null) ?? [])]) === JSON.stringify(now)
        : ((was as string | null)?.trim() || null) === (now as string | null);
    if (same) continue;
    changes.push({ field: f, label: EDITABLE_FIELD_LABEL[f], from: wordsOf(f, was), to: wordsOf(f, now), value: now });
  }
  return { ok: true, changes };
}

/** The owner's email for ONE change (ruling 15: "the owner is emailed per change"). */
export function detailChangeEmail(shopName: string, change: DetailChange, reason: string): { subject: string; text: string } {
  return {
    subject: `Setnayan changed your shop's ${change.label.toLowerCase()}`,
    text: [
      `Setnayan support changed a detail of ${shopName}.`,
      '',
      `${change.label}: ${change.from} → ${change.to}`,
      '',
      `Why: ${reason}`,
      '',
      'Prices and service cards were not touched.',
      'If this is wrong, reply to this email or message Setnayan from your shop.',
    ].join('\n'),
  };
}

// ── (16) Suspend · put back ────────────────────────────────────────────────────────────────────────────────────

/** Tapped reasons (the 6 Dec confirm: "Choose", required). "Another reason" asks for words. */
export const SUSPEND_REASONS = [
  'Reports from couples',
  'Papers look false',
  'Asking for payment outside Setnayan',
  'The owner asked us to',
] as const;
export const SUSPEND_OTHER = 'Another reason';

/** The reason to store: a tapped one, or the typed words behind "Another reason". null = none given. */
export function pickedSuspendReason(picked: unknown, other: unknown): string | null {
  if (typeof picked !== 'string') return null;
  if ((SUSPEND_REASONS as readonly string[]).includes(picked)) return picked;
  if (picked !== SUSPEND_OTHER || typeof other !== 'string') return null;
  const s = other.replace(/\s+/g, ' ').trim();
  return s.length >= 3 && s.length <= 300 ? s : null;
}

export function suspendEmail(shopName: string, reason: string): { subject: string; text: string } {
  return {
    subject: `${shopName} is suspended on Setnayan`,
    text: [
      `Setnayan suspended ${shopName}.`,
      '',
      `Why: ${reason}`,
      '',
      'Your shop page is down and you take no new bookings for now.',
      'Couples who already booked you keep their bookings and can still message you.',
      '',
      'If you think this is a mistake, reply to this email.',
    ].join('\n'),
  };
}

export function unsuspendEmail(shopName: string, reason: string): { subject: string; text: string } {
  return {
    subject: `${shopName} is back on Setnayan`,
    text: [`Setnayan lifted the suspension of ${shopName}.`, '', `Why: ${reason}`, '', 'Your shop is as it was before.'].join('\n'),
  };
}

/** The visibility a put-back restores: the one stored before the suspend, never a guessed 'verified'. */
export function visibilityToRestore(before: unknown): 'hidden' | 'verified' | 'archived' {
  return before === 'verified' || before === 'archived' ? before : 'hidden';
}

// ── (17) A badge set by hand ───────────────────────────────────────────────────────────────────────────────────

/**
 * The seals admin may set by hand (migration 20271385482513's CHECK): not "one shop a year" and no rank to print.
 * No. 1, Top 10 and Clients' Choice stay computed.
 */
export const HAND_SET_SEALS = ['verified_partner', 'most_in_demand'] as const satisfies readonly StoredSeal[];
export type HandSetSeal = (typeof HAND_SET_SEALS)[number];

export const HAND_SET_SEAL_CHOICES: ReadonlyArray<{ key: HandSetSeal; label: string }> = HAND_SET_SEALS.map((k) => ({
  key: k,
  label: SEAL_LABEL[k],
}));

export function isHandSetSeal(v: unknown): v is HandSetSeal {
  return typeof v === 'string' && (HAND_SET_SEALS as readonly string[]).includes(v);
}

/** The longest a hand-set seal may run: one year from today. */
export const HAND_SET_MAX_DAYS = 366;

/**
 * The end date posted as `YYYY-MM-DD` → the instant it ends: the END of that day, Manila time. null when it is not a
 * real date, not after today (Manila), or more than a year away.
 */
export function parseBadgeEnd(raw: unknown, now: Date): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const end = new Date(`${raw}T23:59:59+08:00`);
  if (Number.isNaN(end.getTime())) return null;
  // A rolled date (Feb 30 → Mar 2) is refused: the day must read back the same.
  if (end.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) !== raw) return null;
  const todayManila = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  if (raw <= todayManila) return null;
  if (end.getTime() - now.getTime() > HAND_SET_MAX_DAYS * 86_400_000) return null;
  return end.toISOString();
}

/** One running override as `readShopSeals` reads it. */
export type HandSetSealRow = { seal: string; starts_at: string; ends_at: string; ended_at: string | null };

/** Manila calendar year of an instant (the seal's `award_year` for a hand-set row). */
function manilaYearOf(iso: string): number {
  return Number(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }).slice(0, 4));
}

/**
 * The seals a shop wears: its stored rows plus every hand-set seal still running at `now` (not ended, `ends_at` after
 * now). A seal it already holds is not doubled. Used by `readShopSeals` — the ONE seals reader.
 */
export function withHandSetSeals<R extends { seal: StoredSeal; award_year: number; awarded_at: string }>(
  stored: readonly R[],
  overrides: readonly HandSetSealRow[],
  now: Date,
): Array<R | { seal: StoredSeal; award_year: number; awarded_at: string }> {
  const out: Array<R | { seal: StoredSeal; award_year: number; awarded_at: string }> = [...stored];
  const have = new Set<string>(stored.map((r) => r.seal));
  for (const o of overrides) {
    if (!isHandSetSeal(o.seal) || o.ended_at) continue;
    const ends = new Date(o.ends_at).getTime();
    const starts = new Date(o.starts_at).getTime();
    if (!Number.isFinite(ends) || ends <= now.getTime() || !(starts <= now.getTime())) continue;
    if (have.has(o.seal)) continue;
    have.add(o.seal);
    out.push({ seal: o.seal, award_year: manilaYearOf(o.starts_at), awarded_at: o.starts_at });
  }
  return out;
}

export function badgeSetEmail(shopName: string, sealLabel: string, endsOn: string, reason: string): { subject: string; text: string } {
  return {
    subject: `${shopName} wears ${sealLabel} on Setnayan`,
    text: [`Setnayan gave ${shopName} the ${sealLabel} seal until ${endsOn}.`, '', `Why: ${reason}`].join('\n'),
  };
}

// ── (18) The verify desk's re-runs ─────────────────────────────────────────────────────────────────────────────

/** The papers a re-read goes through, in the desk's order. */
export const REREAD_SLOTS = ['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'] as const;

// ── What the page says ─────────────────────────────────────────────────────────────────────────────────────────

export const SUPPLIER_NOTICE: Readonly<Record<string, string>> = {
  help_details_saved: 'Shop details changed. The owner was emailed about each change.',
  help_details_same: 'Nothing was different, so nothing changed.',
  help_shop_suspended: 'Shop suspended. Its page is down, it takes no new bookings, and the owner was emailed why.',
  help_shop_unsuspended: 'Suspension lifted. The shop is as it was before, and the owner was emailed.',
  help_badge_set: 'Badge set. The shop wears it until its end date.',
  help_badge_ended: 'Badge taken off. The shop no longer wears it.',
  help_checks_rerun: 'The checks ran again. The result is on the verification desk for a person to decide.',
  help_papers_rereading: 'Reading the papers again. The new reads show on the verification desk in a minute.',
};

export const SUPPLIER_ERROR: Readonly<Record<string, string>> = {
  help_not_allowed: 'Your admin areas do not include this. Nothing changed.',
  help_bad_input: 'That did not come through whole. Nothing changed.',
  help_reason_required: 'Say why first. Nothing changed.',
  help_shop_unread: 'Couldn’t read this shop just now. Nothing changed.',
  help_shop_missing: 'That shop no longer exists.',
  help_not_claimed: 'Nobody has claimed this shop yet. Use “Edit this unclaimed shop”.',
  help_name_blank: 'A shop needs a name. Nothing changed.',
  help_name_too_long: `${SHOP_NAME_TOO_LONG} Nothing changed.`,
  help_city_too_long: 'Keep the city to 64 characters. Nothing changed.',
  help_email_bad: 'That contact email is not a valid address. Nothing changed.',
  help_phone_bad: 'That contact number is not a Philippine number. Use 09XX XXX XXXX, or a landline with its area code.',
  help_write_failed: 'The change did not save. Nothing changed. Try again.',
  help_already_suspended: 'This shop is already suspended. Nothing changed.',
  help_banned: 'This shop was banned by the fraud desk. Nothing changed.',
  help_not_suspended: 'This shop is not suspended. Nothing changed.',
  help_suspended_by_fraud: 'This suspension came from the fraud desk. Lift it there, where its signals are.',
  help_badge_pick: 'Pick a badge. Nothing changed.',
  help_badge_end_bad: 'Pick an end date after today and within a year. Nothing changed.',
  help_badge_running: 'The shop already wears that badge by hand. End it first. Nothing changed.',
  help_badge_not_running: 'That badge is not running any more. Nothing changed.',
  help_no_application: 'This shop has not sent its papers yet, so there is nothing to check.',
};
