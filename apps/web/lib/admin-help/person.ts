/**
 * 👤 THE PERSON RECORD'S HELP ACTS — the pure half (owner 11 Dec 2026, specs DECISION_LOG "ADMIN FIND AND HELP
 * ANYONE", rulings 9–13; drawing PR #8983, board 2 `record-person.html`). The server half is `./person.server.ts`;
 * the record page (`app/admin/users/[userId]/page.tsx`) prints the sentences below, never a raw code.
 *
 *   person.change_email      ruling 9  — the NEW address confirms first; the OLD address is told (no link).
 *   person.send_sign_in_link ruling 10 — a sign-in link to the person's OWN inbox, beside the temporary password.
 *   person.reset_two_step    ruling 11 — removes every two-step sign-in method (Help & messages · escalated).
 *   person.request_merge     ruling 11 — files a merge for a SECOND admin (`approve_account_merge`); grants nothing.
 *
 * Delete account keeps its shipped action (`deleteUser`), with the typed word below added (ERASE).
 *
 * Pure: no imports with side effects, so the page, the client sheet and the tests can read it.
 */

import { cleanHelpReason } from './ops';

export const PERSON_OPS = [
  'person.change_email',
  'person.send_sign_in_link',
  'person.reset_two_step',
  'person.request_merge',
] as const;
export type PersonOp = (typeof PERSON_OPS)[number];

export function isPersonOp(v: unknown): v is PersonOp {
  return typeof v === 'string' && (PERSON_OPS as readonly string[]).includes(v);
}

/** The one choice that needs words of its own. */
export const OTHER_REASON = 'Other';

/** Tapped reasons, per act (the drawing's reason row). `Other` asks for a few words. */
export const PERSON_REASONS: Record<PersonOp, readonly string[]> = {
  'person.change_email': ['Lost the old inbox', 'Typo in the email', 'Asked by the person', OTHER_REASON],
  'person.send_sign_in_link': ['Can’t sign in', 'Asked by the person', OTHER_REASON],
  'person.reset_two_step': ['Lost their phone', 'Asked by the person', OTHER_REASON],
  'person.request_merge': ['Two accounts, one person', 'Asked by the person', OTHER_REASON],
};

/**
 * The reason to record, or null. A tapped reason from the act's own list; `Other` only with a few words of its own
 * (`cleanHelpReason`: 3–300 characters), recorded as "Other: <words>".
 */
export function personReason(op: PersonOp, picked: unknown, note: unknown): string | null {
  if (typeof picked !== 'string' || !PERSON_REASONS[op].includes(picked)) return null;
  if (picked !== OTHER_REASON) return picked;
  const words = cleanHelpReason(note);
  return words ? `${OTHER_REASON}: ${words}` : null;
}

/** A new sign-in address: trimmed, lower-cased, one @, a dot in the domain, at most 254 characters. */
export function cleanNewEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (s.length < 6 || s.length > 254) return null;
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s) ? s : null;
}

/** Delete account (erase) asks for this word — the only typed word on the record (it cannot be undone). */
export const ERASE_WORD = 'ERASE';

export function eraseWordMatches(raw: unknown): boolean {
  return typeof raw === 'string' && raw.trim() === ERASE_WORD;
}

// ── Merge a duplicate account (two admins) ─────────────────────────────────────────────────────────────────────────

export const MERGE_ACTION_TYPE = 'approve_account_merge' as const;

/** The hold reason the database writes on the duplicate (`admin_merge_duplicate_account`). */
export function mergeHoldReason(keeperPublicId: string): string {
  return `Merged into ${keeperPublicId.trim()}`;
}

/** A person's public ID: `S89U-` + ten Crockford characters (`public.generate_public_id('U')`). */
const USER_PUBLIC_ID = /^S89U-[0-9A-HJKMNP-TV-Z]{10}$/;

/** The other account, as typed on the merge sheet: its public ID or its email. */
export function parseMergeTarget(raw: unknown): { by: 'public_id' | 'email'; value: string } | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (USER_PUBLIC_ID.test(s.toUpperCase())) return { by: 'public_id', value: s.toUpperCase() };
  const email = cleanNewEmail(s);
  return email ? { by: 'email', value: email } : null;
}

/** What the approval carries, so the second admin approves exactly what the first one asked. */
export type MergePayload = {
  keeper_user_id: string;
  keeper_public_id: string;
  duplicate_public_id: string | null;
  reason: string;
};

export function readMergePayload(raw: unknown): MergePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const ok =
    typeof p.keeper_user_id === 'string' &&
    typeof p.keeper_public_id === 'string' &&
    p.keeper_public_id.length > 0 &&
    typeof p.reason === 'string' &&
    p.reason.length > 0;
  if (!ok) return null;
  return {
    keeper_user_id: p.keeper_user_id as string,
    keeper_public_id: p.keeper_public_id as string,
    duplicate_public_id: typeof p.duplicate_public_id === 'string' ? p.duplicate_public_id : null,
    reason: p.reason as string,
  };
}

/** The merge function's refusals (`RAISE EXCEPTION 'merge_…'`) in words, for the approver. */
const MERGE_REFUSAL: Record<string, string> = {
  merge_same_account: 'Both sides are the same account.',
  merge_no_duplicate: 'The duplicate account no longer exists.',
  merge_no_keeper: 'The account to keep no longer exists.',
  merge_internal_account: 'An internal account (§ 10a) is never merged.',
  merge_deleted_account: 'One of the two accounts was erased.',
  merge_keeper_suspended: 'The account to keep is on hold. Lift its hold first.',
  merge_keeper_has_no_id: 'The account to keep has no public ID.',
};

export function mergeRefusalWords(message: string | null | undefined): string {
  const m = /merge_[a-z_]+/.exec(message ?? '');
  return (m && MERGE_REFUSAL[m[0]]) ?? 'The merge did not run. Nothing was moved.';
}

// ── Comps that wait for a second admin (ruling 13) ─────────────────────────────────────────────────────────────────

/** A customer comp's request carries this kind, so the dispatcher's comp arm tells it from a supplier SKU comp. */
export const CUSTOMER_COMP_KIND = 'customer_comp' as const;

export type CustomerCompPayload = {
  kind: typeof CUSTOMER_COMP_KIND;
  user_id: string;
  event_id: string | null;
  scope: 'all_services' | 'specific_skus';
  scoped_skus: string[] | null;
  expiry: string | null;
  retail_value_centavos: number | null;
  rationale: string;
};

export function readCustomerCompPayload(raw: unknown): CustomerCompPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (p.kind !== CUSTOMER_COMP_KIND) return null;
  if (typeof p.user_id !== 'string' || !p.user_id) return null;
  if (p.scope !== 'all_services' && p.scope !== 'specific_skus') return null;
  if (typeof p.rationale !== 'string' || !p.rationale.trim()) return null;
  const skus = Array.isArray(p.scoped_skus) ? p.scoped_skus.filter((s): s is string => typeof s === 'string') : null;
  if (p.scope === 'specific_skus' && (!skus || skus.length === 0)) return null;
  const value = p.retail_value_centavos;
  return {
    kind: CUSTOMER_COMP_KIND,
    user_id: p.user_id,
    event_id: typeof p.event_id === 'string' && p.event_id ? p.event_id : null,
    scope: p.scope,
    scoped_skus: p.scope === 'specific_skus' ? skus : null,
    expiry: typeof p.expiry === 'string' && p.expiry ? p.expiry : null,
    retail_value_centavos: typeof value === 'number' && Number.isFinite(value) ? value : null,
    rationale: p.rationale.trim(),
  };
}

// ── What the record says afterwards ────────────────────────────────────────────────────────────────────────────────

/** `?saved=<code>` → the one toast line. */
export const PERSON_SAVED: Record<string, string> = {
  email_confirmation_sent: 'Confirmation sent',
  sign_in_link_sent: 'Sign-in link sent',
  two_step_reset: 'Two-step sign-in reset',
  two_step_none: 'No two-step sign-in was set',
  merge_requested: 'Merge waits for a second admin',
};

/** `?error=<code>` → a plain reason. Every code a handler can land on has a sentence (the test holds it). */
export const PERSON_ERROR: Record<string, string> = {
  not_allowed: 'Your admin areas don’t include this. It needs Help & messages · Escalated.',
  areas_unread: 'Couldn’t read your admin areas, so nothing was done. Try again.',
  reason_missing: 'Pick a reason. For Other, say why in a few words.',
  account_unread: 'Couldn’t read this account just now. Nothing was changed.',
  account_internal: 'This is an internal account (§ 10a). It can’t be changed here.',
  account_deleted: 'This account was erased. Nothing was changed.',
  no_email: 'This account has no email to send to.',
  email_invalid: 'Type a whole email address.',
  email_same: 'That is already their email.',
  email_taken: 'Another account already uses that email. Nothing was changed.',
  email_link_failed: 'Couldn’t make the confirmation link. Nothing was changed.',
  email_send_failed: 'The confirmation email didn’t send. Their email is unchanged. Try again.',
  link_failed: 'Couldn’t make a sign-in link. Nothing was sent.',
  link_send_failed: 'The sign-in link didn’t send. Try again.',
  two_step_unread: 'Couldn’t read their two-step sign-in. Nothing was changed.',
  two_step_partial: 'Some two-step sign-in methods were not removed. Try again.',
  merge_target_invalid: 'Type the other account’s email or its ID (S89U-…).',
  merge_target_missing: 'No account has that email or ID.',
  merge_same: 'That is this same account.',
  merge_target_locked: 'That account is internal, erased or on hold, so it can’t be merged.',
  merge_already_waiting: 'A merge of that account is already waiting for a second admin.',
  merge_keeper_on_hold: 'This account is on hold. Lift its hold before merging into it.',
  merge_file_failed: 'Couldn’t file the merge. Nothing was changed.',
};

export function personSavedWords(code: string | null | undefined): string | null {
  return code ? (PERSON_SAVED[code] ?? null) : null;
}

export function personErrorWords(code: string | null | undefined): string | null {
  return code ? (PERSON_ERROR[code] ?? null) : null;
}

/** The anchor each act lands on (the fold that holds its row). */
export const PERSON_OP_ANCHOR: Record<PersonOp, 'access' | 'flags'> = {
  'person.change_email': 'access',
  'person.send_sign_in_link': 'access',
  'person.reset_two_step': 'access',
  'person.request_merge': 'flags',
};

/**
 * The admin level each act needs, in Help & messages. A sign-in link to the person's own inbox is Basic (it gives
 * nothing a stranger could use — the temporary password beside it is Basic too). Changing the sign-in address,
 * removing two-step sign-in and asking to merge are Escalated (owner 11 Dec 2026, rulings 11 + 12).
 */
export const PERSON_OP_LEVEL: Record<PersonOp, 'basic' | 'escalated'> = {
  'person.change_email': 'escalated',
  'person.send_sign_in_link': 'basic',
  'person.reset_two_step': 'escalated',
  'person.request_merge': 'escalated',
};
