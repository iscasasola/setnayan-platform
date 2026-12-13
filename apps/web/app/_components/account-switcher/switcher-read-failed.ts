import type { User } from '@supabase/supabase-js';
import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import type { SwitcherData } from './get-switcher-data';

/**
 * switcher-read-failed.ts — what the account menu holds when its read FAILED (walk of 8 Dec 2026, fault F1).
 *
 * It used to be a literal: `isAnonymous: false, email: ''`. A draft plan (an anonymous host) was then offered
 * "Sign out" instead of "Secure your plan", and could lose the plan; a real account was named "Guest — draft plan".
 * Nothing said the read had failed.
 *
 * Built from the VERIFIED user instead (`getCurrentUser`, cache()d: the layout already asked it this render), and it
 * says it measured nothing (`accountMeasured: false`), which the menu draws as "We couldn’t load your account".
 *   · No verified user, or another person's: the safe side is the one that cannot lose a plan — "Secure your plan"
 *     (a real account pressing it reaches sign-up and loses nothing; a draft pressing Sign out loses everything).
 *
 * 🔒 app/dashboard/(account)/my-home-reads-are-honest.test.ts (F1)
 */
export function switcherReadFailed(userId: string, verified: Pick<User, 'id' | 'email' | 'is_anonymous'> | null): SwitcherData {
  const me = verified && verified.id === userId ? verified : null;
  const email = me?.email ?? '';
  return {
    userId,
    displayName: null,
    email: isPlaceholderEmail(email) ? '' : email,
    isAnonymous: me ? Boolean(me.is_anonymous) || isPlaceholderEmail(email) : true,
    photoUrl: null,
    events: [],
    eventsMeasured: false,
    shopsMeasured: false,
    accountMeasured: false,
    context: { hasVendor: false, vendorName: null, isAdmin: false, canOpenShop: false, shops: [] },
  };
}
