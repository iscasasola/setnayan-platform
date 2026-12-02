/**
 * 🧾 A REAL DTI QR CARRIES ITS NUMBER BASE64-ENCODED (owner's own certificate, 2 Dec 2026):
 * `http://bnrs.dti.gov.ph/search/search_this?keyword=&keyword2=ODI5NzUwOA` — "ODI5NzUwOA" is "8297508".
 *
 * `expandQrText` reads every query value as base64 and, when one decodes to printable text, appends it to the link as
 * a fragment (`#decoded=8297508`), so the pure check (`urlCarriesNumber` in `lib/auto-verify.ts`) finds the number by
 * its usual whole-token rule. A fragment changes neither the host nor the page fetched.
 *
 * SERVER-ONLY BY USE: it is imported by `auto-verify.server.ts` alone, NOT by `lib/auto-verify.ts`, which a supplier's
 * upload screen also ships to the phone — the Maker's first-load budget measured that file (+0.2KB) when the decoding
 * lived there.
 */

/** A query value read as base64 (standard or URL-safe, padding optional) — only when it decodes to printable text. */
export function base64Text(v: string): string | null {
  if (!/^[A-Za-z0-9+/_-]{4,}={0,2}$/.test(v)) return null;
  try {
    const std = v.replace(/-/g, '+').replace(/_/g, '/');
    const text = Buffer.from(std + '='.repeat((4 - (std.length % 4)) % 4), 'base64').toString('utf8');
    return /^[\x20-\x7e]+$/.test(text) ? text : null;
  } catch {
    return null;
  }
}

/** The QR text with any base64 query values appended, decoded, as a fragment. Anything that is not a URL is unchanged. */
export function expandQrText(text: string): string {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return text;
  }
  const decoded: string[] = [];
  for (const v of url.searchParams.values()) {
    const t = base64Text(v);
    if (t) decoded.push(t);
  }
  if (decoded.length === 0) return text;
  return `${text.replace(/#.*$/, '')}#decoded=${encodeURIComponent(decoded.join(' '))}`;
}
