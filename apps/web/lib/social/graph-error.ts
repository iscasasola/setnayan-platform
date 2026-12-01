/** Pure: Meta's refusal → one readable line (no server-only import, so tests can load it). */
export type GraphErrorBody = { message?: string; error_user_title?: string; error_user_msg?: string; code?: number; error_subcode?: number };

/**
 * Meta's own words for a refusal. `message` alone is often just "Invalid parameter"; the reason lives in
 * `error_user_title` / `error_user_msg`, so both are kept (the ads screen and `meta_ads.last_error` show it).
 */
export function graphErrorText(err: GraphErrorBody | undefined, httpStatus: number): string {
  if (!err) return `Graph API HTTP ${httpStatus}`;
  const parts = [err.message, err.error_user_title, err.error_user_msg]
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter((x, i, all) => x && all.indexOf(x) === i);
  const codes = [err.code, err.error_subcode].filter((n) => typeof n === 'number');
  const text = (parts.join(' · ') || `Graph API HTTP ${httpStatus}`) + (codes.length ? ` (code ${codes.join('/')})` : '');
  return text.slice(0, 500);
}
