/**
 * The plain shapes `lib/auth/assurance.ts` hands out — no server import, so a client component can take the type and
 * a test can run the factor sorting without a session. Nothing here reads a session's level: that is
 * `assurance.ts` alone (`lib/auth/the-level-has-one-reader.test.ts`).
 */

export type AssuranceLevel = 'aal1' | 'aal2';

/** One verified authenticator app on the account. */
export type TwoStepFactor = {
  id: string;
  /** The name it was added under (`Setnayan · <email>`), or null when Supabase has none. */
  name: string | null;
  /** When it was added (ISO). */
  addedAt: string;
};

/** What the sign-in's code step is handed: the authenticator to ask (null = the list could not be read) and whether
 *  the account has backup codes. */
export type SecondStep = { factorId: string | null; hasBackupCodes: boolean };

type RawFactor = { id?: unknown; friendly_name?: unknown; factor_type?: unknown; status?: unknown; created_at?: unknown };

/**
 * The account's factors, sorted into what two-step sign-in shows: the verified authenticator apps (oldest first),
 * whether a set of backup codes is on (a verified `recovery_code` factor), and whether any factor is verified at all
 * (which is what makes the account's next level `aal2`). Unverified factors — an enrolment left half-way — count for
 * nothing.
 */
export function secondStepFromFactors(raw: unknown): { totp: TwoStepFactor[]; hasBackupCodes: boolean; hasVerified: boolean } {
  const list = Array.isArray(raw) ? (raw as RawFactor[]) : [];
  const verified = list.filter((f) => f && f.status === 'verified');
  const totp = verified
    .filter((f) => f.factor_type === 'totp' && typeof f.id === 'string')
    .map((f) => ({
      id: f.id as string,
      name: typeof f.friendly_name === 'string' && f.friendly_name.trim() ? f.friendly_name.trim() : null,
      addedAt: typeof f.created_at === 'string' ? f.created_at : '',
    }))
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  return {
    totp,
    hasBackupCodes: verified.some((f) => f.factor_type === 'recovery_code'),
    hasVerified: verified.length > 0,
  };
}

/** The name a new authenticator is added under: `Setnayan · <email>` (plan § 3.4), so the app's list says whose it is. */
export function twoStepFactorName(email: string | null | undefined): string {
  const e = (email ?? '').trim();
  return e ? `Setnayan · ${e}` : 'Setnayan';
}
