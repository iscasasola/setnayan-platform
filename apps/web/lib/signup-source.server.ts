import 'server-only';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { FIRST_TOUCH_COOKIE, decodeFirstTouch } from '@/lib/signup-source';

/**
 * Writes the ONE `signup_sources` row of a just-made account from the first-touch cookie.
 * Best-effort: never throws, never blocks a sign-up. Called once per door that makes an account (email, the
 * anon-convert path, the Google / Apple callback for a brand-new account). Safe to call twice (upsert, ignore dupes).
 */
export async function recordSignupSource(userId: string): Promise<void> {
  try {
    const jar = await cookies();
    const touch = decodeFirstTouch(jar.get(FIRST_TOUCH_COOKIE)?.value);
    if (!touch) return;
    const { error } = await createAdminClient()
      .from('signup_sources')
      .upsert(
        {
          user_id: userId,
          utm_source: touch.utmSource,
          utm_medium: touch.utmMedium,
          utm_campaign: touch.utmCampaign,
          fbclid_present: touch.fbclidPresent,
        },
        { onConflict: 'user_id', ignoreDuplicates: true },
      );
    if (error) console.warn('[signup-source] write failed:', error.message);
  } catch (err) {
    console.warn('[signup-source] write threw:', err instanceof Error ? err.message : err);
  }
}
