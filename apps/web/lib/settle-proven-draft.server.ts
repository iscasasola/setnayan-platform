import 'server-only';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * A PLAN MADE WITHOUT AN ACCOUNT BECOMES A FULL ACCOUNT ONCE ITS ADDRESS IS PROVEN.
 *
 * "Secure my plan" puts an email and a password on the SAME anonymous account (app/signup/actions.ts), and the link in
 * the email proves the address. The sign-in service then marks the address confirmed but leaves `is_anonymous` on, and
 * the app would go on treating the person as somebody without an account (no inquiry, no payment, "Your plan isn't
 * saved"). Naming the same address again with `email_confirm` clears that mark.
 *
 * 🔒 It proves nothing by itself: it runs only for an address the service ALREADY shows as confirmed, and only repeats
 * that same address. The session is renewed after it, so the person's own token says it too.
 */
export async function settleProvenDraft(
  supabase: SupabaseClient,
  user: Pick<User, 'id' | 'email' | 'is_anonymous' | 'email_confirmed_at'> | null | undefined,
  admin: () => Pick<SupabaseClient, 'auth'> = createAdminClient,
): Promise<'settled' | 'nothing' | 'failed'> {
  if (!user?.is_anonymous || !user.email || !user.email_confirmed_at) return 'nothing';
  try {
    const { error } = await admin().auth.admin.updateUserById(user.id, { email: user.email, email_confirm: true });
    if (error) {
      console.error('[settle-proven-draft] the account kept its anonymous mark:', error.message);
      return 'failed';
    }
    await supabase.auth.refreshSession();
    return 'settled';
  } catch (err) {
    console.error('[settle-proven-draft] could not run:', err instanceof Error ? err.message : err);
    return 'failed';
  }
}
