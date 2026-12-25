import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * 👤 IS THE PERSON AT THIS SCREEN A FULL ADMIN? (walk, 24 Dec 2026)
 *
 * Team members open the admin console (`isAdminProfile`), and some of the database's own functions accept only a full
 * admin (`public.is_admin()`): the payment and first-payment settlements, a booking-fee decision. A member used to be
 * given the form and then an error page. This asks the database's own question, in the person's own session, so the
 * screen offers what the database would accept. It decides nothing: the function still checks.
 *
 * `null` = it could not be read. Callers keep the form then; a refusal is answered in words.
 */
export async function isFullAdmin(): Promise<boolean | null> {
  const db = await createClient();
  const { data, error } = await db.rpc('is_admin');
  if (error) {
    logQueryError('isFullAdmin', error);
    return null;
  }
  return data === true;
}
