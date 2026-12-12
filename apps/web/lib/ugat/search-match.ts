/**
 * lib/ugat/search-match.ts — WHICH FIELD found a record, decided without ever showing the field.
 *
 * Owner rulings 2026-12-11 ("FIND AND HELP ANYONE", board 1 · One search on People):
 *  (1) "tag name" is the USERNAME (`users.slug`).
 *  (2) A result row never prints the email or number that matched. It says "Matched email", "Matched mobile number",
 *      "Matched username", "Matched name", "Matched ID", "Matched host’s email" or "Matched contact email".
 *  (3) A guest may be found by email (and mobile). Matched, NEVER shown.
 *  (4) New ways to find: a person's mobile (`users.phone`), username (`users.slug`), a shop's contact email
 *      (`vendor_profiles.contact_email`), a host's email for an event (users → `event_members` 'couple' → events).
 *
 * The search (`ugatSearchInner` in `data.ts`) selects a contact column ONLY to run this test on it. What leaves the
 * search is the WORD for the field (`UgatSearchHit.matched`), never the value. Pure and DB-free, so a unit test can
 * drive every decision (`search-match.test.ts`), and safe for a client module to import.
 */
import { sanitizeIlikeTerm } from './data-pure';

/** The word a row prints after "Matched". The order of this list is not a ranking. */
export const MATCH_FIELDS = [
  'name',
  'email',
  'mobile number',
  'username',
  'ID',
  'host’s email',
  'contact email',
  /** ⌘K only (ruling 6): a person found through a payment they logged. The People page drops it. */
  'payment reference',
] as const;
export type MatchField = (typeof MATCH_FIELDS)[number];

/** Lower case, the filter-splitting characters gone, spaces collapsed — the same cleaning the ILIKE term gets. */
export function normalizeForMatch(raw: string | null | undefined): string {
  return (raw ?? '')
    .toLowerCase()
    .replace(/[(),"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Only digits and phone punctuation, with at least seven digits: the words ARE a phone number. */
export function looksLikePhoneQuery(raw: string): boolean {
  const s = raw.trim();
  return /^[\d\s()+.-]+$/.test(s) && s.replace(/\D/g, '').length >= 7;
}

/**
 * The digits that identify a PH mobile however it was written: `0917…`, `+63 917…` and `917…` are one number.
 * A leading country code (63) or trunk zero is dropped.
 */
export function phoneCore(raw: string | null | undefined): string {
  const d = (raw ?? '').replace(/\D/g, '');
  if (d.startsWith('63') && d.length >= 11) return d.slice(2);
  if (d.startsWith('0')) return d.slice(1);
  return d;
}

/**
 * The ILIKE pattern for a phone column: a wildcard between every digit, so `+63 917 123 4567` is found by
 * `09171234567`. Digits and `%` only — nothing in it can re-parse a PostgREST `.or()` filter. `null` when the words
 * are not a phone number (a name search never reads a phone column).
 */
export function phoneIlikePattern(raw: string): string | null {
  if (!looksLikePhoneQuery(raw)) return null;
  const core = phoneCore(raw);
  return core.length >= 7 ? `%${core.split('').join('%')}%` : null;
}

/** Does this text field hold the words? The whole phrase, or every word of it in any order (a name split in two). */
export function textMatches(query: string, value: string | null | undefined): boolean {
  const q = normalizeForMatch(query);
  const v = normalizeForMatch(value);
  if (!q || !v) return false;
  if (v.includes(q)) return true;
  const words = q.split(' ').filter(Boolean);
  return words.length > 1 && words.every((w) => v.includes(w));
}

/** Does this phone field hold the number typed? */
export function phoneMatches(query: string, value: string | null | undefined): boolean {
  if (!looksLikePhoneQuery(query)) return false;
  const q = phoneCore(query);
  const v = phoneCore(value);
  return q.length >= 7 && v.length > 0 && v.includes(q);
}

export type MatchCandidate = {
  field: MatchField;
  value: string | null | undefined;
  /** Compared as a phone number (digits), not as text. */
  phone?: boolean;
};

/**
 * The first candidate field that holds the words, in the order given (name first, so "maria" on Maria with
 * maria@… says "name"). `undefined` when none does — the row then says nothing rather than a guess.
 */
export function decideMatched(query: string, candidates: readonly MatchCandidate[]): MatchField | undefined {
  for (const c of candidates) {
    if (c.phone ? phoneMatches(query, c.value) : textMatches(query, c.value)) return c.field;
  }
  return undefined;
}

/**
 * The guest read's CONTACT clauses (ruling 3), added beside `guestNameOrFilter`'s name clauses: email by the shared
 * sanitised term, mobile by the digit pattern. `''` when there is nothing to add.
 */
export function guestContactOrClauses(query: string): string {
  const term = sanitizeIlikeTerm(query);
  const clauses: string[] = [];
  if (term.length >= 2) clauses.push(`email.ilike.%${term}%`);
  const mobile = phoneIlikePattern(query);
  if (mobile) clauses.push(`mobile.ilike.${mobile}`);
  return clauses.join(',');
}
