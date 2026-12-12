/**
 * 📱 TWO-STEP SIGN-IN, IN THE BROWSER (plan #8879 § 3.4: "Everything runs on the browser Supabase client. No new
 * server action").
 *
 * Enrol, verify, remove and the backup codes all go through the browser Supabase client (or, for backup codes, its
 * token: `lib/auth/recovery-codes.ts`). The screens take a `TwoStepApi`, so the dev lab can walk every state with a
 * stand-in and the real one is this file. It never reads the level (`aal` / `amr`): that is `lib/auth/assurance.ts`.
 */
import { createClient } from '@/lib/supabase/client';
import { codeOutcome, factorName, type CodeOutcome } from './two-step-words';
import {
  makeRecoveryCodes,
  recoveryCodesStatus,
  signInWithRecoveryCode,
  type RecoveryCodesMade,
  type RecoveryCodesStatus,
} from './recovery-codes';

export type TotpFactor = { id: string; createdAt: string };
export type Enrolment = { factorId: string; qrSvg: string; secret: string; uri: string };
export type FactorsRead = { ok: true; totp: TotpFactor[] } | { ok: false };
export type RemoveOutcome = 'ok' | 'needs-code' | 'failed';
export type BackupSignIn = 'ok' | 'wrong' | 'locked' | 'off' | 'failed';

export type TwoStepApi = {
  /** The account's verified authenticators. A failed read is `{ ok: false }`, never an empty list. */
  factors: () => Promise<FactorsRead>;
  /** Start an authenticator: the QR, the key and the `otpauth://` link. Clears any half-finished one first. */
  enrol: (email: string | null) => Promise<{ ok: true; enrolment: Enrolment } | { ok: false }>;
  /** Check six digits against a factor. `ok` makes this session `aal2` (and signs out the person's other devices). */
  verify: (factorId: string, code: string) => Promise<CodeOutcome>;
  /** Throw away a factor that was started and never verified (the sheet was closed). */
  abandon: (factorId: string) => Promise<void>;
  /** Remove a verified factor. Supabase asks for `aal2` first: `needs-code` then. */
  remove: (factorId: string) => Promise<RemoveOutcome>;
  backupStatus: () => Promise<RecoveryCodesStatus>;
  makeBackups: (again: boolean) => Promise<RecoveryCodesMade>;
  signInWithBackup: (code: string) => Promise<BackupSignIn>;
};

async function token(): Promise<string | null> {
  const { data } = await createClient().auth.getSession();
  return data.session?.access_token ?? null;
}

export const supabaseTwoStep: TwoStepApi = {
  async factors() {
    try {
      const { data, error } = await createClient().auth.mfa.listFactors();
      if (error || !data) return { ok: false };
      return { ok: true, totp: data.totp.map((f) => ({ id: f.id, createdAt: f.created_at })) };
    } catch {
      return { ok: false };
    }
  },

  async enrol(email) {
    try {
      const auth = createClient().auth;
      // A sheet closed half-way leaves an unverified factor with the same name, which Supabase would refuse.
      const listed = await auth.mfa.listFactors();
      for (const f of listed.data?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await auth.mfa.enroll({ factorType: 'totp', issuer: 'Setnayan', friendlyName: factorName(email) });
      if (error || !data || data.type !== 'totp') return { ok: false };
      return { ok: true, enrolment: { factorId: data.id, qrSvg: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri } };
    } catch {
      return { ok: false };
    }
  },

  async verify(factorId, code) {
    try {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
      return codeOutcome(error);
    } catch (e) {
      return codeOutcome(e ?? new Error('verify threw'));
    }
  },

  async abandon(factorId) {
    try {
      await createClient().auth.mfa.unenroll({ factorId });
    } catch {
      /* An unverified factor left behind is cleared by the next enrol. */
    }
  },

  async remove(factorId) {
    try {
      const auth = createClient().auth;
      const { error } = await auth.mfa.unenroll({ factorId });
      if (error) return (error as { code?: string }).code === 'insufficient_aal' ? 'needs-code' : 'failed';
      await auth.refreshSession();
      return 'ok';
    } catch {
      return 'failed';
    }
  },

  async backupStatus() {
    const t = await token().catch(() => null);
    return t ? recoveryCodesStatus(t) : { kind: 'failed' };
  },

  async makeBackups(again) {
    const t = await token().catch(() => null);
    return t ? makeRecoveryCodes(t, again) : { kind: 'failed' };
  },

  async signInWithBackup(code) {
    const t = await token().catch(() => null);
    if (!t) return 'failed';
    const r = await signInWithRecoveryCode(t, code);
    if (r.kind !== 'ok') return r.kind;
    const { error } = await createClient().auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
    return error ? 'failed' : 'ok';
  },
};
