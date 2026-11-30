import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/** One line of "Sign-ups by source": a campaign and an account type, with how many accounts. */
export type SignupSourceRow = {
  utmSource: string | null;
  utmCampaign: string | null;
  accountType: string;
  signups: number;
};

/**
 * THE ONE reader of `signup_sources` for admin (RPC `admin_signup_sources`, service role). A failed read is
 * `{ ok: false }` — the screen draws "Couldn't read", never a zero.
 */
export async function readSignupSources(
  days = 30,
): Promise<{ ok: true; rows: SignupSourceRow[] } | { ok: false; error: { message: string } }> {
  try {
    const { data, error } = await createAdminClient().rpc('admin_signup_sources', { p_days: days });
    if (error) {
      console.error('[supabase-error] lib/admin/signup-sources.ts · rpc:admin_signup_sources', error);
      return { ok: false, error: { message: error.message } };
    }
    if (!Array.isArray(data)) return { ok: false, error: { message: 'unexpected shape' } };
    return {
      ok: true,
      rows: data.map((r: { utm_source: string | null; utm_campaign: string | null; account_type: string; signups: number | string }) => ({
        utmSource: r.utm_source,
        utmCampaign: r.utm_campaign,
        accountType: r.account_type,
        signups: Number(r.signups),
      })),
    };
  } catch (err) {
    return { ok: false, error: { message: err instanceof Error ? err.message : 'read threw' } };
  }
}
