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
 * ON only together with PR 1b (#8900, restrictive `aal` policies on every table): the app never promises more than
 * the database keeps, and the database never holds what the app does not ask for.
 */
export function twoStepSignInOn(raw: string | undefined = process.env.TWO_STEP_SIGN_IN_ENABLED): boolean {
  return envFlagEnabled(raw);
}
