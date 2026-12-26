import 'server-only';

/** The signup action's own step: the new account's id comes from the signup itself, so this is never an action. */

import { createAdminClient } from '@/lib/supabase/admin';
import { isReferralProgramEnabled } from '@/lib/platform-settings';


/**
 * Record an OPEN redemption for a brand-new account that signed up with
 * ?refc=<code>. Called from the signup action with the freshly-created
 * userId. Best-effort — NEVER throws (a referral hiccup must not break signup).
 *
 * Guards (belt + suspenders with the DB CHECK/UNIQUE/trigger):
 *   • unknown / malformed code           → ignore
 *   • self-referral (owner === referred) → ignore
 *   • account already referred (UNIQUE)  → ignore
 *
 * Runs through the admin client because the just-created user's session isn't
 * established in the signup request context; the referred_user_id we write is
 * the trusted server-side userId, not client input.
 */
export async function applyReferralAtSignup(
  rawCode: string,
  referredUserId: string,
): Promise<void> {
  try {
    const code = (rawCode ?? '').trim();
    if (!code || !referredUserId) return;

    // Master toggle: only track a referral while the program is active. Off →
    // the new couple still signs up; we simply record no redemption.
    if (!(await isReferralProgramEnabled())) return;

    const admin = createAdminClient();

    const { data: referral } = await admin
      .from('referral_codes')
      .select('referral_code_id, owner_user_id')
      .eq('code', code)
      .maybeSingle();
    if (!referral) return; // unknown code.

    const referrerUserId = referral.owner_user_id as string;
    if (referrerUserId === referredUserId) return; // self-referral → ignore.

    // Insert an OPEN redemption. UNIQUE(referred_user_id) + the BEFORE-INSERT
    // guard trigger make a dupe/self insert a no-op error we swallow.
    const { error } = await admin.from('referral_redemptions').insert({
      referral_code_id: referral.referral_code_id,
      referrer_user_id: referrerUserId,
      referred_user_id: referredUserId,
      status: 'open',
    });
    if (error && error.code !== '23505') {
      // 23505 = already referred (UNIQUE) → expected/ignored. Anything else is
      // logged but never surfaced (best-effort contract).
      console.warn('[referrals] applyReferralAtSignup insert failed:', error.message);
    }
  } catch (e) {
    console.warn('[referrals] applyReferralAtSignup failed (non-fatal):', e);
  }
}
