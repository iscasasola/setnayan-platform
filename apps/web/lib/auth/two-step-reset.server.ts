import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { revokeAllSessions } from '@/lib/force-logout';
import { sendEmail } from '@/lib/email';
import { removeEveryPasskey } from './passkey-admin.server';

/**
 * 🔑 THE ONE PLACE THAT RESETS A PERSON'S TWO-STEP SIGN-IN (plan #8879 § 4.1, PR 2b).
 *
 * Used by Admin › Accounts › the person ⋯ › Reset two-step sign-in (one admin, for a non-admin) and by the approvals
 * dispatcher (`reset_admin_two_step`, after a second admin, for an admin). Callers authorize first: both sit behind
 * `requireAdminAction` (itself a strong session, PR 2a) and refuse the caller's own account.
 *
 * Steps: remove every authenticator (Supabase removes the backup codes with them), then sign the person out on every
 * device (`revokeAllSessions`). Face ID passkeys are removed too (PR 4, #8941), through the server passkey door
 * (`lib/auth/passkey-admin.server.ts`), so a lost phone that still holds one cannot sign in.
 *
 * 🔒 HONEST: a factor list that could not be read, or a factor that could not be removed, is a failure with its reason,
 * never "reset". A person with no authenticator is `none`, said as such.
 */
export type TwoStepResetResult =
  | {
      ok: true;
      factorsRemoved: number;
      passkeysRemoved: number;
      sessionsRevoked: number | null;
      signOutError: string | null;
    }
  | { ok: false; reason: 'none' }
  | { ok: false; reason: 'failed'; error: string };

export async function resetTwoStepFor(admin: SupabaseClient, userId: string): Promise<TwoStepResetResult> {
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
  if (error || !data) return { ok: false, reason: 'failed', error: `Couldn't read their two-step sign-in: ${error?.message ?? 'no answer'}` };
  const factors = data.factors ?? [];
  let removed = 0;
  for (const f of factors) {
    const { error: delErr } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (delErr) {
      return { ok: false, reason: 'failed', error: `Removed ${removed} of ${factors.length}; then: ${delErr.message}` };
    }
    removed += 1;
  }
  const passkeys = await removeEveryPasskey(userId);
  if (!passkeys.ok) {
    const done = removed > 0 ? `Their authenticator was removed, but Face ID was not. ` : '';
    return { ok: false, reason: 'failed', error: `${done}${passkeys.error}` };
  }
  if (removed === 0 && passkeys.removed === 0) return { ok: false, reason: 'none' };
  const out = await revokeAllSessions(userId);
  return {
    ok: true,
    factorsRemoved: removed,
    passkeysRemoved: passkeys.removed,
    sessionsRevoked: out.ok ? out.sessionsRevoked : null,
    signOutError: out.ok ? null : out.error,
  };
}

export const TWO_STEP_RESET_EMAIL_KIND = 'two_step_reset_by_setnayan';

/** The email to the person (plan § 4.1 step 7). sendEmail never throws and logs every attempt. */
export async function emailTwoStepReset(to: string | null): Promise<void> {
  if (!to) return;
  await sendEmail({
    to,
    kind: TWO_STEP_RESET_EMAIL_KIND,
    subject: 'Your two-step sign-in was reset',
    text:
      'Setnayan reset the two-step sign-in on your account, as you asked.\n\n' +
      'You were signed out on every device. Sign in with your password, then set two-step sign-in up again in ' +
      'Profile › Sign-in & security.\n\n' +
      "If this wasn't you, reply to this email.",
  });
}
