/** Meta Graph API errors, turned into one line a person can act on. Pure — no server-only imports, so tests can load it. */
export type GraphErrorBody = {
  message?: string;
  error_user_title?: string;
  error_user_msg?: string;
  code?: number;
  error_subcode?: number;
};

/**
 * Meta's error as one readable line. `message` alone is often just "Invalid parameter"; the real reason is in
 * `error_user_title` / `error_user_msg`, and the code + subcode identify it in Meta's error reference. Capped at
 * 500 characters so it fits the rows that store it (`meta_ads.last_error`, the post queue's error).
 */
export function describeGraphError(err: GraphErrorBody | undefined | null, httpStatus: number): string {
  if (!err) return `Graph API HTTP ${httpStatus}`;
  const parts: string[] = [];
  const push = (v: unknown) => {
    if (typeof v !== 'string') return;
    const t = v.trim();
    if (t && !parts.some((p) => p === t)) parts.push(t);
  };
  push(err.message);
  push(err.error_user_title);
  push(err.error_user_msg);
  let line = parts.join(' — ') || `Graph API HTTP ${httpStatus}`;
  const codes = [typeof err.code === 'number' ? `code ${err.code}` : null, typeof err.error_subcode === 'number' ? `subcode ${err.error_subcode}` : null].filter(Boolean);
  if (codes.length) line += ` (${codes.join(', ')})`;
  return line.slice(0, 500);
}
