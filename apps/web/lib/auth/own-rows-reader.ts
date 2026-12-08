import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * The client a sign-in route uses to read the person's OWN rows, right after it has verified who they are
 * (two-step sign-in, follow-up 2 of #8900).
 *
 * A sign-in that still owes its two-step code is `aal1`. The database's `two_step_required` policy (#8900) answers
 * that session with NO rows, never an error. So on its own client, `/auth/door` would read "no shop" and send a
 * supplier to the shop set-up, and `/auth/callback` would read no account type for a real account.
 *
 * Callers must have verified the user (`auth.getUser()`) and must filter every read by that user's id. Then the
 * server's key returns exactly the rows the person's own session returns once the code is entered. Nothing more:
 * the filters are the same ones the RLS policies apply (`users.user_id`, `vendor_profiles.user_id`,
 * `vendor_team_members.user_id`).
 *
 * Without the key (`createAdminClient` throws), it falls back to the session's own client, which is today's
 * behaviour. Writes do not belong here.
 */
export function ownRowsReader(sessionClient: SupabaseClient): SupabaseClient {
  try {
    return createAdminClient() as unknown as SupabaseClient;
  } catch {
    return sessionClient;
  }
}
