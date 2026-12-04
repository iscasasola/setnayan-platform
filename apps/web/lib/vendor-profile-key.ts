/**
 * vendor-profile-key.ts — which `vendor_profiles` column a shop reference names, or null when it names none.
 *
 * Live fault (Problems list, Dec 2026): `DB READ REFUSED · GET vendor_profiles` — "invalid input syntax for type
 * uuid". A slug, a public id, an empty string or the word "undefined" went straight into
 * `.eq('vendor_profile_id', …)`, and PostgREST refuses the whole query (22P02) instead of answering "no row".
 * A reference is now read first: a uuid is the id, an `S89V-…` is the public id, a lower-case slug is the
 * `business_slug`, and anything else is an honest "no such shop" without asking the database.
 * Held by `vendor-profile-key.test.ts` (which also lists every caller that must use this or `isUuid`).
 */
import { isUuid } from './is-uuid';

export type VendorProfileKey =
  | { column: 'vendor_profile_id'; value: string }
  | { column: 'public_id'; value: string }
  | { column: 'business_slug'; value: string };

const PUBLIC_ID_RE = /^S89V-[0-9A-Za-z]{10}$/;
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/;
/** What a template literal makes of a missing value. Never a real slug. */
const NOT_A_VALUE = new Set(['undefined', 'null', 'nan']);

export function vendorProfileKey(raw: unknown): VendorProfileKey | null {
  if (typeof raw !== 'string') return null;
  let s = raw;
  try {
    s = decodeURIComponent(raw);
  } catch {
    /* keep the raw text */
  }
  s = s.trim();
  if (!s || NOT_A_VALUE.has(s.toLowerCase())) return null;
  if (isUuid(s)) return { column: 'vendor_profile_id', value: s.toLowerCase() };
  if (PUBLIC_ID_RE.test(s)) return { column: 'public_id', value: s };
  if (SLUG_RE.test(s)) return { column: 'business_slug', value: s };
  return null;
}
