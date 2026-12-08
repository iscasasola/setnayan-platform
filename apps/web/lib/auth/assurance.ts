import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { routes } from '@/lib/routes';

/**
 * 🔐 THE ONE READER OF "HOW STRONG IS THIS SIGN-IN" (two-step sign-in, plan #8879 § 3.2).
 *
 * Supabase marks a session `aal1` (a password, Google, Apple, a link) or `aal2` (a six-digit code from an authenticator
 * was entered). This file is the only place in the app that asks Supabase for the level or reads the token's `aal` /
 * `amr`; every page, action and component asks here. 🛡 lib/auth/the-level-has-one-reader.test.ts holds that.
 *
 * Two-step sign-in belongs to the ACCOUNT, not the role (owner, 8 Dec 2026): one session has one level, and a code
 * entered for one role's page covers every role the account holds on that device.
 *
 * 🔒 FAILS CLOSED (Hard rule 4). When the level or the factor list cannot be read, the answer is `factors: 'failed'`:
 * never a pass, and never "this account has no authenticator". The code step then says "Couldn't check your sign-in".
 *
 * Server code only (it reads the request's cookies through `lib/supabase/server`). It carries no `import 'server-only'`
 * so its pure half (`assuranceFromLevels`, `isStrongSession`, `owesCode`) runs in the unit tests, which cannot load that
 * package; a client file importing it still fails the build on `next/headers`.
 *
 * PR 1 ENFORCES NOTHING. `requireStrongSession*` exist for PR 2 (admins) and PR 3 (supplier money settings); nothing
 * calls them yet, so nobody is asked for a code unless they turned two-step sign-in on themselves.
 */

export type AssuranceLevel = 'aal1' | 'aal2';

export type Assurance = {
  /** False when nobody is signed in (no session to judge). */
  signedIn: boolean;
  /** The level this session has now. */
  level: AssuranceLevel;
  /** The level this account can reach: `aal2` when it has a verified authenticator. */
  next: AssuranceLevel;
  /** Signed in with a passkey (Face ID / fingerprint). Counts as the second step (owner, Q4); wired by PR 4. */
  viaPasskey: boolean;
  /** `failed` = the level or the factors could not be read. Never read as a pass, never as "no authenticator". */
  factors: 'read' | 'failed';
};

/** The answer when the read failed: not strong, and an authenticator is assumed (so nobody is told "you have none"). */
export const ASSURANCE_UNREAD: Assurance = { signedIn: true, level: 'aal1', next: 'aal2', viaPasskey: false, factors: 'failed' };
const SIGNED_OUT: Assurance = { signedIn: false, level: 'aal1', next: 'aal1', viaPasskey: false, factors: 'read' };

type LevelsData = {
  currentLevel: string | null;
  nextLevel: string | null;
  /** Supabase types it as `AMREntry[]` or `string[]` (older tokens): both are read. */
  currentAuthenticationMethods?: ReadonlyArray<unknown> | null;
};

/** Pure: Supabase's answer → our shape. Anything unexpected is a failed read, never a pass. */
export function assuranceFromLevels(data: LevelsData | null, error: unknown): Assurance {
  if (error || !data) return ASSURANCE_UNREAD;
  const { currentLevel, nextLevel } = data;
  if (currentLevel === null && nextLevel === null) return SIGNED_OUT;
  if ((currentLevel !== 'aal1' && currentLevel !== 'aal2') || (nextLevel !== 'aal1' && nextLevel !== 'aal2')) {
    return ASSURANCE_UNREAD;
  }
  const methods = Array.isArray(data.currentAuthenticationMethods) ? data.currentAuthenticationMethods : [];
  return {
    signedIn: true,
    level: currentLevel,
    next: nextLevel,
    viaPasskey: methods.some((m) => m === 'passkey' || (typeof m === 'object' && m !== null && (m as { method?: unknown }).method === 'passkey')),
    factors: 'read',
  };
}

/**
 * Read the level for a given client, uncached. The login action uses it right after the password was accepted (the
 * session it just made is on that client, not yet in the request's cookies); everything else uses `readAssurance()`.
 * The token is checked by Supabase (`getAuthenticatorAssuranceLevel(jwt)` asks the auth server for the user), so a
 * forged cookie cannot claim `aal2`.
 */
export async function assuranceOf(supabase: SupabaseClient): Promise<Assurance> {
  try {
    const { data: s, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) return ASSURANCE_UNREAD;
    const token = s.session?.access_token;
    if (!token) return SIGNED_OUT;
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(token);
    return assuranceFromLevels(data, error);
  } catch {
    return ASSURANCE_UNREAD;
  }
}

/** This request's level, read once per request (like `getCurrentUser`). */
export const readAssurance = cache(async (): Promise<Assurance> => assuranceOf(await createClient()));

/** Strong enough for admin pages and money settings: a code was entered (`aal2`), or a passkey sign-in (Q4). */
export function isStrongSession(a: Assurance): boolean {
  return a.signedIn && a.factors === 'read' && (a.level === 'aal2' || a.viaPasskey);
}

/**
 * Does this sign-in still owe its code? True when the account has an authenticator and the session is not strong yet,
 * and also when the read failed (fail closed: the code step then says it couldn't check).
 */
export function owesCode(a: Assurance): boolean {
  if (!a.signedIn) return false;
  if (a.factors === 'failed') return true;
  return a.next === 'aal2' && !isStrongSession(a);
}

/**
 * For a page that needs a strong session (PR 2's admin gate, PR 3's money settings). Not strong → the code step, or
 * the set-up step when the account has no authenticator. A failed read goes to the code step, which says so.
 */
export async function requireStrongSession(next: string): Promise<Assurance> {
  const a = await readAssurance();
  if (isStrongSession(a)) return a;
  const back = safeNext(next);
  if (!a.signedIn) redirect(`/login?next=${encodeURIComponent(back)}`);
  const setup = a.factors === 'read' && a.next === 'aal1';
  redirect(routes.loginCode(back, setup));
}

/** Thrown by `requireStrongSessionAction`; the caller's UI turns it into the code sheet (PR 3). */
export class NeedsSecondStep extends Error {
  readonly setup: boolean;
  constructor(setup: boolean) {
    super(setup ? 'Set up two-step sign-in first.' : 'Enter your code first.');
    this.name = 'NeedsSecondStep';
    this.setup = setup;
  }
}

/** For a server action that needs a strong session. Throws `NeedsSecondStep`; a failed read throws too (fail closed). */
export async function requireStrongSessionAction(): Promise<Assurance> {
  const a = await readAssurance();
  if (isStrongSession(a)) return a;
  throw new NeedsSecondStep(a.factors === 'read' && a.next === 'aal1');
}
