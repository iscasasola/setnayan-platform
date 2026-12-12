/**
 * 🔑 BACKUP CODES (Supabase MFA recovery codes) over REST — plan #8879 § 2 and § 4.
 *
 * supabase-js has no wrapper for these yet, so this file calls the auth server's own endpoints (Auth v2.197+,
 * `internal/api/recovery_codes.go`), with the signed-in person's token:
 *   GET    /auth/v1/factors/recovery-codes             how many are left ({ total, remaining }); 404 `mfa_factor_not_found` = none
 *   POST   /auth/v1/factors/recovery-codes             make the first set (needs aal2 + one other verified factor)
 *   POST   /auth/v1/factors/recovery-codes/regenerate  a new set; the old codes stop working (needs aal2)
 *   POST   /auth/v1/factors/recovery-codes/verify      sign in with one ({ code }) → new tokens at aal2
 *
 * 🔒 HONEST WHEN SWITCHED OFF. The project switch is off by default (`MFA_RECOVERY_CODES_ENROLL_ENABLED` /
 * `_VERIFY_ENABLED`). Then the server answers 422 `mfa_recovery_codes_enroll_not_enabled` (or `_verify_not_enabled`),
 * which comes back as `{ kind: 'off' }`: the backup-codes screen is skipped and nobody is shown a code that would not
 * work. Codes are never made up here; every code shown came from the server, once.
 *
 * Browser only: the token comes from the browser Supabase client. Nothing here reads the level (`aal`); that is
 * `lib/auth/assurance.ts`'s job.
 */

export type RecoveryCodesStatus =
  | { kind: 'some'; total: number; remaining: number }
  | { kind: 'none' }
  | { kind: 'off' }
  | { kind: 'failed' };

export type RecoveryCodesMade = { kind: 'made'; codes: string[] } | { kind: 'off' } | { kind: 'failed' };

export type RecoveryCodeSignIn =
  | { kind: 'ok'; access_token: string; refresh_token: string }
  | { kind: 'wrong' }
  | { kind: 'locked' }
  | { kind: 'off' }
  | { kind: 'failed' };

type Fetcher = typeof fetch;

function base(): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/auth/v1/factors/recovery-codes`;
}

function headers(token: string): HeadersInit {
  return {
    apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function errorCode(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error_code?: unknown; code?: unknown };
    const c = body.error_code ?? body.code;
    return typeof c === 'string' ? c : '';
  } catch {
    return '';
  }
}

/** The project switch is off: the server's own words for it, on make and on sign-in. */
export function isSwitchedOff(code: string): boolean {
  return code === 'mfa_recovery_codes_enroll_not_enabled' || code === 'mfa_recovery_codes_verify_not_enabled';
}

function codesFrom(body: unknown): string[] | null {
  const codes = (body as { codes?: unknown } | null)?.codes;
  if (!Array.isArray(codes) || codes.length === 0 || !codes.every((c) => typeof c === 'string' && c.length > 0)) return null;
  return codes as string[];
}

/** The auth server's own words for "this person has no backup codes" (`ErrorCodeMFAFactorNotFound`, recovery_codes.go). */
export const NO_RECOVERY_CODES = 'mfa_factor_not_found';

/**
 * How many backup codes are left. A 404 means "none" ONLY with the auth server's own error code for it; a 404 without
 * it is a route this auth server does not have (an older version): backup codes are not available, so `off`.
 */
export async function recoveryCodesStatus(token: string, f: Fetcher = fetch): Promise<RecoveryCodesStatus> {
  try {
    const res = await f(base(), { method: 'GET', headers: headers(token), cache: 'no-store' });
    if (res.status === 404) return (await errorCode(res)) === NO_RECOVERY_CODES ? { kind: 'none' } : { kind: 'off' };
    if (!res.ok) return isSwitchedOff(await errorCode(res)) ? { kind: 'off' } : { kind: 'failed' };
    const body = (await res.json()) as { total?: unknown; remaining?: unknown };
    if (typeof body.total !== 'number' || typeof body.remaining !== 'number') return { kind: 'failed' };
    return { kind: 'some', total: body.total, remaining: body.remaining };
  } catch {
    return { kind: 'failed' };
  }
}

/** First set (after the authenticator is verified), or a new set (`again`): old codes stop working. */
export async function makeRecoveryCodes(token: string, again: boolean, f: Fetcher = fetch): Promise<RecoveryCodesMade> {
  try {
    const res = await f(again ? `${base()}/regenerate` : base(), {
      method: 'POST',
      headers: headers(token),
      body: again ? undefined : JSON.stringify({ friendly_name: 'Backup codes' }),
    });
    if (!res.ok) return isSwitchedOff(await errorCode(res)) ? { kind: 'off' } : { kind: 'failed' };
    const codes = codesFrom(await res.json());
    return codes ? { kind: 'made', codes } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export async function signInWithRecoveryCode(token: string, code: string, f: Fetcher = fetch): Promise<RecoveryCodeSignIn> {
  try {
    const res = await f(`${base()}/verify`, { method: 'POST', headers: headers(token), body: JSON.stringify({ code }) });
    if (!res.ok) {
      const c = await errorCode(res);
      if (isSwitchedOff(c)) return { kind: 'off' };
      if (c === 'mfa_verification_failed' || c === 'validation_failed') return { kind: 'wrong' };
      if (res.status === 429) return { kind: 'locked' };
      return { kind: 'failed' };
    }
    const body = (await res.json()) as { access_token?: unknown; refresh_token?: unknown };
    if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') return { kind: 'failed' };
    return { kind: 'ok', access_token: body.access_token, refresh_token: body.refresh_token };
  } catch {
    return { kind: 'failed' };
  }
}
