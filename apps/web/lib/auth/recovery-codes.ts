/**
 * 🔑 BACKUP CODES — Supabase MFA recovery codes, over REST (plan `auth-mfa-biometric-2026-12-08` § 2, § 3.4, § 4).
 *
 * Supabase Auth has them (server v2.197+, `/factors/recovery-codes` in its openapi.yaml) but supabase-js has no
 * wrapper yet, and the Supabase guides do not list them: TREAT AS BETA. Every call here goes to the Auth REST API with
 * the person's own access token, so it runs in the browser (enrol, regenerate, redeem) and on the server (the Profile
 * row's "9 of 10 left") alike. Plain module: no `server-only`, no client.
 *
 * 🚦 THE PROJECT SETTING IS CHECKED FIRST. Auth exposes no read of the setting, so the server's answer IS the check:
 * a generate refused with `mfa_recovery_codes_enroll_not_enabled` means backup codes are off, and the caller does not
 * draw the backup-codes screen (`off`). A redeem refused with `mfa_recovery_codes_verify_not_enabled` says so too.
 *
 * Words a person reads are in `lib/auth/two-step-words.ts`; this file returns kinds, never sentences.
 */

type FetchLike = typeof fetch;

export type RecoveryCodesRead =
  | { state: 'none' }
  | { state: 'some'; total: number; remaining: number }
  | { state: 'failed' };

export type RecoveryCodesMade =
  | { state: 'made'; codes: string[] }
  | { state: 'off' }
  | { state: 'failed' };

export type RecoveryCodeRedeemed =
  | { state: 'ok'; accessToken: string; refreshToken: string }
  | { state: 'wrong' }
  | { state: 'limit' }
  | { state: 'off' }
  | { state: 'failed' };

function endpoint(path: string): string | null {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
  return base ? `${base}/auth/v1/factors/recovery-codes${path}` : null;
}

async function call(
  path: string,
  method: 'GET' | 'POST',
  accessToken: string,
  body: unknown,
  doFetch: FetchLike,
): Promise<{ status: number; json: Record<string, unknown> } | null> {
  const url = endpoint(path);
  if (!url || !accessToken) return null;
  try {
    const res = await doFetch(url, {
      method,
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
        Authorization: `Bearer ${accessToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json };
  } catch {
    return null;
  }
}

const codeOf = (json: Record<string, unknown>) => String(json.error_code ?? json.code ?? '');

/** How many backup codes the person has. 404 = none made (or none left to list); anything unexpected = failed. */
export async function readRecoveryCodes(accessToken: string, doFetch: FetchLike = fetch): Promise<RecoveryCodesRead> {
  const r = await call('', 'GET', accessToken, undefined, doFetch);
  if (!r) return { state: 'failed' };
  if (r.status === 404) return { state: 'none' };
  if (r.status !== 200) return { state: 'failed' };
  const total = Number(r.json.total);
  const remaining = Number(r.json.remaining);
  if (!Number.isFinite(total) || !Number.isFinite(remaining)) return { state: 'failed' };
  return { state: 'some', total, remaining };
}

function madeFrom(r: { status: number; json: Record<string, unknown> } | null): RecoveryCodesMade {
  if (!r) return { state: 'failed' };
  if (r.status === 422 && codeOf(r.json) === 'mfa_recovery_codes_enroll_not_enabled') return { state: 'off' };
  const codes = Array.isArray(r.json.codes) ? r.json.codes.filter((c): c is string => typeof c === 'string') : [];
  if (r.status !== 200 || codes.length === 0) return { state: 'failed' };
  return { state: 'made', codes };
}

/**
 * Make the person's first set (needs the `aal2` session the authenticator code just gave). Codes already made →
 * replace them (`regenerate`), so a second Turn on never leaves the person without a set they have seen.
 */
export async function makeRecoveryCodes(accessToken: string, doFetch: FetchLike = fetch): Promise<RecoveryCodesMade> {
  const r = await call('', 'POST', accessToken, {}, doFetch);
  if (r && r.status === 422 && codeOf(r.json) === 'mfa_verified_factor_exists') return remakeRecoveryCodes(accessToken, doFetch);
  return madeFrom(r);
}

/** "New codes": a fresh set; the old ones stop working (needs `aal2`). */
export async function remakeRecoveryCodes(accessToken: string, doFetch: FetchLike = fetch): Promise<RecoveryCodesMade> {
  return madeFrom(await call('/regenerate', 'POST', accessToken, undefined, doFetch));
}

/** Redeem one backup code at sign-in. On success the caller sets the returned session (now `aal2`). */
export async function redeemRecoveryCode(
  accessToken: string,
  code: string,
  doFetch: FetchLike = fetch,
): Promise<RecoveryCodeRedeemed> {
  const r = await call('/verify', 'POST', accessToken, { code: code.trim() }, doFetch);
  if (!r) return { state: 'failed' };
  const kind = codeOf(r.json);
  if (r.status === 200) {
    const accessTokenNext = typeof r.json.access_token === 'string' ? r.json.access_token : '';
    const refreshToken = typeof r.json.refresh_token === 'string' ? r.json.refresh_token : '';
    return accessTokenNext && refreshToken ? { state: 'ok', accessToken: accessTokenNext, refreshToken } : { state: 'failed' };
  }
  if (r.status === 429) return { state: 'limit' };
  if (kind === 'mfa_recovery_codes_verify_not_enabled') return { state: 'off' };
  if (r.status === 422 && kind === 'mfa_verification_failed') return { state: 'wrong' };
  if (r.status === 400) return { state: 'wrong' };
  return { state: 'failed' };
}
