import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 🔑 BACKUP CODES — Supabase Auth's MFA recovery codes (plan `auth-mfa-biometric-2026-12-08` § 2, § 3.4, § 4).
 *
 * The server has them (Auth v2.197 / v2.198, `/factors/recovery-codes` in its openapi.yaml) but supabase-js has no
 * wrapper yet, so this file calls the REST endpoints with the person's own access token — the same calls the SDK
 * would make. It is the ONLY file that does; when supabase-js grows `mfa.recoveryCodes`, it changes here alone.
 *
 * ⚠ TREATED AS BETA. Whether the project has the switch on is not something a client can ask, so every answer here
 * says which it was: `off` (the server refused because the feature is off — the enrol sheet then skips the "Save your
 * backup codes" step and recovery is the Setnayan reset), or `failed` (it could not be reached — said in words, never
 * as "no codes").
 *
 * Runs in the BROWSER (the enrol sheet, the code step): a session's token never travels through our server for this.
 */

const BASE = '/auth/v1/factors/recovery-codes';

type Fail = { ok: false; reason: 'off' | 'needs_code' | 'wrong' | 'locked' | 'busy' | 'signed_out' | 'failed' };

export type BackupCodeStatus =
  | { state: 'none' }
  | { state: 'on'; total: number; remaining: number }
  | { state: 'failed' };

/** The server's error code, from either of the shapes GoTrue answers with. */
async function errorCodeOf(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { error_code?: unknown; code?: unknown };
    if (typeof body.error_code === 'string') return body.error_code;
    if (typeof body.code === 'string') return body.code;
    return null;
  } catch {
    return null;
  }
}

/** Map a refusal to the words the screens use. Exported for the honest-states test. */
export function recoveryRefusal(status: number, code: string | null): Fail['reason'] {
  if (code === 'mfa_recovery_codes_enroll_not_enabled' || code === 'mfa_recovery_codes_verify_not_enabled') return 'off';
  if (code === 'insufficient_aal') return 'needs_code';
  if (code === 'mfa_recovery_codes_locked') return 'locked';
  if (code === 'over_request_rate_limit' || status === 429) return 'busy';
  if (code === 'mfa_verification_failed') return 'wrong';
  if (status === 401) return 'signed_out';
  return 'failed';
}

async function call(
  supabase: SupabaseClient,
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown },
): Promise<Response | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  try {
    return await fetch(`${url.replace(/\/+$/, '')}${path}`, {
      method: init.method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return null;
  }
}

/** How many backup codes are left ("9 of 10 left"). A failed read says so; it never reads as "none". */
export async function readBackupCodes(supabase: SupabaseClient): Promise<BackupCodeStatus> {
  const res = await call(supabase, BASE, { method: 'GET' });
  if (!res) return { state: 'failed' };
  if (res.status === 404) return { state: 'none' };
  if (!res.ok) return { state: 'failed' };
  try {
    const body = (await res.json()) as { total?: unknown; remaining?: unknown };
    const total = Number(body.total);
    const remaining = Number(body.remaining);
    if (!Number.isFinite(total) || !Number.isFinite(remaining)) return { state: 'failed' };
    return { state: 'on', total, remaining };
  } catch {
    return { state: 'failed' };
  }
}

/**
 * Make a set of backup codes — the first set after turning two-step on, or a new set ("New backup codes", which
 * retires the old set). Needs a session that has just taken its second step (`aal2`). The codes come back once.
 */
export async function makeBackupCodes(
  supabase: SupabaseClient,
  opts: { replace: boolean },
): Promise<{ ok: true; codes: string[] } | Fail> {
  const res = await call(supabase, opts.replace ? `${BASE}/regenerate` : BASE, { method: 'POST', body: {} });
  if (!res) return { ok: false, reason: 'failed' };
  if (!res.ok) return { ok: false, reason: recoveryRefusal(res.status, await errorCodeOf(res)) };
  try {
    const body = (await res.json()) as { codes?: unknown };
    const codes = Array.isArray(body.codes) ? body.codes.filter((c): c is string => typeof c === 'string') : [];
    return codes.length > 0 ? { ok: true, codes } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/**
 * Sign in with a backup code (the code step's "Use a backup code"). A matched code is spent, and the session the
 * server hands back — now `aal2` — replaces this one in the browser.
 */
export async function signInWithBackupCode(supabase: SupabaseClient, code: string): Promise<{ ok: true } | Fail> {
  const typed = code.trim();
  if (!typed) return { ok: false, reason: 'wrong' };
  const res = await call(supabase, `${BASE}/verify`, { method: 'POST', body: { code: typed } });
  if (!res) return { ok: false, reason: 'failed' };
  if (!res.ok) return { ok: false, reason: recoveryRefusal(res.status, await errorCodeOf(res)) };
  try {
    const body = (await res.json()) as { access_token?: unknown; refresh_token?: unknown };
    if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') return { ok: false, reason: 'failed' };
    const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
    return error ? { ok: false, reason: 'failed' } : { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** A backup code as it is shown: groups of four (`k4m9-x7qp-2ab8-ht3z`). Typing accepts it with or without dashes. */
export function showBackupCode(code: string): string {
  const plain = code.replace(/[\s-]/g, '');
  return (plain.match(/.{1,4}/g) ?? [plain]).join('-');
}
