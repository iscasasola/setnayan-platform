import { envFlagEnabled } from '@/lib/env-flag';

/**
 * 🚦 CAN A PERSON TURN TWO-STEP SIGN-IN ON YET? Server env `TWO_STEP_SIGN_IN_ENABLED`, default OFF (review 2 of #8896).
 *
 * The app holds an `aal1` session at the code step (the middleware's gate), but the database does not check the level
 * yet: someone with the password could still read and write through Supabase's own API with the public key. That
 * backstop is PR 1b (restrictive `aal` policies on every table and on Storage, a migration with the owner's GO). Until
 * it is live, nobody is offered the switch, so the app never promises more than the database keeps.
 *
 * Turn it on only after PR 1b is applied in production. An account that already has an authenticator (set up
 * elsewhere) still sees its row, so it can be removed.
 */
export function twoStepEnrolmentOpen(raw: string | undefined = process.env.TWO_STEP_SIGN_IN_ENABLED): boolean {
  return envFlagEnabled(raw);
}
