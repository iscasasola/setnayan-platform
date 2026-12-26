'use server';

/**
 * apps/web/lib/referral-actions.ts — couple-facing referral server actions.
 *
 *   • getMyReferral()            — mint-or-return the caller's referral code +
 *                                  share link + their redemption status list.
 *   • applyReferralAtSignup()    — record an OPEN redemption for a brand-new
 *                                  account that arrived via ?refc=<code>.
 *
 * The QUALIFYING side-effect (first paid order → mint reward vouchers) lives in
 * lib/referrals.ts, wired into the paid-order handler. This file is only the
 * couple-facing mint + signup-capture path.
 */

import { createClient } from '@/lib/supabase/server';
import { referralShareLink } from '@/lib/referrals';
import { logQueryError } from '@/lib/supabase/error-detect';

export type ReferralRedemptionSummary = {
  referred_user_id: string;
  status: 'open' | 'qualified' | 'rewarded';
  created_at: string;
};

export type MyReferral = {
  code: string;
  shareLink: string;
  redemptions: ReferralRedemptionSummary[];
  /** How many referred couples reached a paid order (qualified or rewarded). */
  qualifiedCount: number;
  /** The referred-couples read was refused: `redemptions` is empty because it could not be read, not because nobody
   *  signed up (final check A2-F10 — the page says so, never "No referrals yet"). */
  redemptionsRefused: boolean;
};

/**
 * Mint-or-return the signed-in couple's referral code. Idempotent: the
 * referral_codes.owner_user_id UNIQUE means a second call returns the existing
 * row. Runs as the couple (their INSERT policy scopes owner_user_id = auth.uid).
 * Returns null only if unauthenticated.
 */
export async function getMyReferral(): Promise<MyReferral | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Try to read an existing code first.
  let code: string | null = null;
  const { data: existing } = await supabase
    .from('referral_codes')
    .select('code')
    .eq('owner_user_id', user.id)
    .maybeSingle();
  code = (existing?.code as string | undefined) ?? null;

  // Mint if absent. The `code` defaults DB-side via generate_public_id('R').
  if (!code) {
    const { data: inserted, error } = await supabase
      .from('referral_codes')
      .insert({ owner_user_id: user.id })
      .select('code')
      .maybeSingle();
    if (error) {
      // A concurrent mint may have won the UNIQUE race — re-read.
      const { data: reread } = await supabase
        .from('referral_codes')
        .select('code')
        .eq('owner_user_id', user.id)
        .maybeSingle();
      code = (reread?.code as string | undefined) ?? null;
    } else {
      code = (inserted?.code as string | undefined) ?? null;
    }
  }

  if (!code) return null;

  // Their referred-couple statuses (RLS: referrer_user_id = auth.uid()).
  const { data: rows, error: rowsError } = await supabase
    .from('referral_redemptions')
    .select('referred_user_id, status, created_at')
    .eq('referrer_user_id', user.id)
    .order('created_at', { ascending: false });
  if (rowsError) logQueryError('getMyReferral (referral_redemptions)', rowsError);

  const redemptions: ReferralRedemptionSummary[] = (rows ?? []).map((r) => ({
    referred_user_id: r.referred_user_id as string,
    status: r.status as ReferralRedemptionSummary['status'],
    created_at: r.created_at as string,
  }));
  const qualifiedCount = redemptions.filter(
    (r) => r.status === 'qualified' || r.status === 'rewarded',
  ).length;

  return { code, shareLink: referralShareLink(code), redemptions, qualifiedCount, redemptionsRefused: Boolean(rowsError) };
}
