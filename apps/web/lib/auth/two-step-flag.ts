import { envFlagEnabled } from '@/lib/env-flag';

/**
 * 🚦 IS TWO-STEP SIGN-IN ON AT ALL? Server env `TWO_STEP_SIGN_IN_ENABLED`, default OFF (reviews 2 and 4 of #8896).
 *
 * OFF means ZERO behaviour change from before two-step sign-in existed:
 *   · the middleware gate does nothing: no auth-server read, no `sn-two-step` seal cookie, no hold on any path or
 *     server action, whatever the auth server or the token says (lib/supabase/middleware.ts › updateSession);
 *   · the password sign-in makes no extra auth-server read and never sends anyone to the code step;
 *   · Profile offers no switch (an account that already has an authenticator, set up through the auth server
 *     directly, still sees its row so it can remove it).
 * With the gate off, an authenticator added straight through the auth server locks nothing in the app.
 *
 * Owner, 9 Dec: B, payment settings only. The middleware gate holds an account that turned two-step on (plan § 3.3);
 * the database holds only a supplier's payment options (M1, #8900: restrictive `aal` policies on
 * `vendor_payment_methods`). M1 refuses anyone without an authenticator, so this flag must be ON before M1 goes live,
 * or with it, so a supplier can set two-step up; M1 itself lands with PR 3's action checks.
 */
export function twoStepSignInOn(raw: string | undefined = process.env.TWO_STEP_SIGN_IN_ENABLED): boolean {
  return envFlagEnabled(raw);
}
