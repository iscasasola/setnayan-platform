import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { routes } from '@/lib/routes';
import { loginRedirectPath } from '@/lib/auth';
import { secondStepFromFactors, type AssuranceLevel, type SecondStep, type TwoStepFactor } from './assurance-shape';

/**
 * 🔐 THE ONE READER OF "IS THIS SESSION STRONG ENOUGH" (plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md`
 * § 3.2, owner 8 Dec 2026). Two-step sign-in belongs to the ACCOUNT, not the role: one email can be a host, a
 * supplier and a Setnayan admin at once. This file is the only place that reads the session's `aal` / `amr`
 * claims or asks Supabase for the assurance level — `lib/auth/the-level-has-one-reader.test.ts` holds it. A second
 * reader is a second answer to one question.
 *
 * HOW IT READS (and why it does not trust the cookie on its own): the access token comes from the session cookie,
 * and `getUser(token)` asks Supabase to vouch for that exact token. Only a token Supabase accepted is decoded for its
 * `aal` / `amr`, and the factor list comes from the same answer, so the level and the factors can never disagree.
 *
 * ⚠ FAILS CLOSED (Hard rule 4). When the factor list can't be read, the answer is `factors: 'failed'`, the level is
 * `aal1` and the next level is `aal2`: never "no factor", never strong. Every caller then shows "Couldn't check your
 * sign-in. Try again", not the page it guards.
 *
 * PR 1 enforces nothing: it is read by the Profile security pane, the sign-in code step and `/login/code`. PR 2
 * (admins) and PR 3 (supplier money settings) call `requireStrongSession*` from their gates.
 */

export type Assurance = {
  /** False for no session or an anonymous (not yet saved) account — neither has a second step to take. */
  signedIn: boolean;
  /** The session's level now. `aal1` when it could not be read. */
  level: AssuranceLevel;
  /** The level this account can reach: `aal2` once a factor is verified. `aal2` when it could not be read. */
  next: AssuranceLevel;
  /** A Face ID / fingerprint (passkey) sign-in (amr `passkey`). Counted as strong from PR 4 (Q4). */
  viaPasskey: boolean;
  /** Whether the factor list was read. `failed` is never a pass. */
  factors: 'read' | 'failed';
  /** The verified authenticator apps on the account, oldest first. */
  totp: TwoStepFactor[];
  /** A set of backup codes is on the account (a verified `recovery_code` factor). */
  hasBackupCodes: boolean;
};

const SIGNED_OUT: Assurance = {
  signedIn: false,
  level: 'aal1',
  next: 'aal1',
  viaPasskey: false,
  factors: 'read',
  totp: [],
  hasBackupCodes: false,
};

const UNREAD: Assurance = {
  signedIn: true,
  level: 'aal1',
  next: 'aal2',
  viaPasskey: false,
  factors: 'failed',
  totp: [],
  hasBackupCodes: false,
};

/** The claims of a token Supabase has just vouched for. Never called on a token that was not checked. */
function claimsOf(token: string): { aal?: unknown; amr?: unknown } | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as { aal?: unknown; amr?: unknown }) : null;
  } catch {
    return null;
  }
}

/** The amr methods, in either shape Supabase writes (`['password']` or `[{ method: 'password' }]`). */
function methodsOf(amr: unknown): string[] {
  if (!Array.isArray(amr)) return [];
  return amr
    .map((m) => (typeof m === 'string' ? m : m && typeof m === 'object' ? (m as { method?: unknown }).method : null))
    .filter((m): m is string => typeof m === 'string');
}

/**
 * The same read with the caller's own client — for a sign-in that has JUST set its session on that client (the login
 * action, `/auth/callback`, `/auth/confirm`). Pages and actions call the cached `readAssurance()` below.
 */
export async function readAssuranceWith(supabase: SupabaseClient, accessToken?: string | null): Promise<Assurance> {
  // A sign-in that has its new session in hand passes the token; everyone else reads it from the session cookie.
  let token: string | null = accessToken ?? null;
  if (!token) {
    try {
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token ?? null;
    } catch {
      return UNREAD;
    }
  }
  if (!token) return SIGNED_OUT;

  let user: { is_anonymous?: boolean; factors?: unknown } | null = null;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error) {
      // A token Supabase refuses is a signed-out visitor, not a failed read: the session is gone.
      if (error.status === 401 || error.status === 403) return SIGNED_OUT;
      return UNREAD;
    }
    user = data.user;
  } catch {
    return UNREAD;
  }
  if (!user) return SIGNED_OUT;
  if (user.is_anonymous) return SIGNED_OUT;

  const claims = claimsOf(token);
  if (!claims) return UNREAD;
  const methods = methodsOf(claims.amr);
  const { totp, hasBackupCodes, hasVerified } = secondStepFromFactors(user.factors);
  const level: AssuranceLevel = claims.aal === 'aal2' ? 'aal2' : 'aal1';
  return {
    signedIn: true,
    level,
    next: hasVerified || level === 'aal2' ? 'aal2' : 'aal1',
    viaPasskey: methods.includes('passkey'),
    factors: 'read',
    totp,
    hasBackupCodes,
  };
}

/** Per request, like `getCurrentUser`: every reader in one render shares one answer. */
export const readAssurance = cache(async (): Promise<Assurance> => readAssuranceWith(await createClient()));

/**
 * Strong enough for the places that ask (admin pages from PR 2, supplier money settings from PR 3): a session that
 * took its second step. A failed read is never strong. PR 4 adds the Face ID line (`|| a.viaPasskey`, Q4).
 */
export function isStrongSession(a: Assurance): boolean {
  return a.signedIn && a.factors === 'read' && a.level === 'aal2';
}

/** Whether this session still owes its second step: an account with a factor, signed in with one step only. */
export function owesSecondStep(a: Assurance): boolean {
  if (!a.signedIn) return false;
  if (a.factors === 'failed') return true;
  return a.next === 'aal2' && a.level !== 'aal2';
}

/**
 * Where a FINISHED first step goes (password, Google, Apple, the phone and desktop apps, an email link): straight on
 * to `destination`, or — when the account has two-step sign-in on and this session has not taken it yet, or the
 * factor list could not be read — to the code step first, carrying `destination` as `next`.
 */
export async function secondStepLanding(
  supabase: SupabaseClient,
  destination: string,
  accessToken?: string | null,
): Promise<string> {
  const a = await readAssuranceWith(supabase, accessToken);
  return owesSecondStep(a) ? routes.loginCode(safeNext(destination)) : destination;
}

/**
 * The same question for the IN-PLACE sign-in (the card over a page, which never redirects): null when nothing is
 * owed, else what the card's code step needs — the authenticator to ask (null when the list could not be read: the
 * step then says so and reads it again) and whether "Use a backup code" can work.
 */
export async function secondStepOwed(supabase: SupabaseClient, accessToken?: string | null): Promise<SecondStep | null> {
  const a = await readAssuranceWith(supabase, accessToken);
  return owesSecondStep(a) ? secondStepOf(a) : null;
}

/** What the code step is handed, from one read. */
export function secondStepOf(a: Assurance): SecondStep {
  return { factorId: a.factors === 'read' ? (a.totp[0]?.id ?? null) : null, hasBackupCodes: a.hasBackupCodes };
}

/**
 * For a PAGE that needs a strong session (PR 2's admin pages): signed out → sign in; no factor → set it up; a factor
 * but one step → the code step; a failed read → the code step, which says it couldn't check and offers Try again.
 */
export async function requireStrongSession(next: string): Promise<Assurance> {
  const a = await readAssurance();
  if (!a.signedIn) redirect(loginRedirectPath(next));
  if (isStrongSession(a)) return a;
  const back = safeNext(next);
  if (a.factors === 'read' && a.next !== 'aal2') redirect(routes.loginCode(back, { setup: true }));
  redirect(routes.loginCode(back));
}

/** What an action that needs a strong session was missing. The UI turns it into the code sheet or the enrol sheet. */
export type SecondStepNeed = 'code' | 'setup' | 'unread' | 'signed_out';

export class NeedsSecondStep extends Error {
  readonly need: SecondStepNeed;
  constructor(need: SecondStepNeed) {
    super(
      need === 'unread'
        ? "Couldn't check your sign-in. Try again."
        : need === 'setup'
          ? 'Set up two-step sign-in first.'
          : need === 'signed_out'
            ? 'Sign in again to do this.'
            : 'Enter your code to do this.',
    );
    this.name = 'NeedsSecondStep';
    this.need = need;
  }
}

/** For an ACTION that needs a strong session (PR 3's payment options): throws `NeedsSecondStep` unless it is. */
export async function requireStrongSessionAction(): Promise<Assurance> {
  const a = await readAssurance();
  if (!a.signedIn) throw new NeedsSecondStep('signed_out');
  if (isStrongSession(a)) return a;
  if (a.factors === 'failed') throw new NeedsSecondStep('unread');
  throw new NeedsSecondStep(a.next === 'aal2' ? 'code' : 'setup');
}
