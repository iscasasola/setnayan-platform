import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { routes } from '@/lib/routes';
import { readRecoveryCodes, type RecoveryCodesRead } from '@/lib/auth/recovery-codes';

/**
 * 🔐 THE ONE READER OF "IS THIS SESSION STRONG ENOUGH" (two-step sign-in, plan
 * `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.2, owner Q1–Q8 approved 8 Dec 2026).
 *
 * Supabase writes the level into the session's JWT: `aal` (`aal1` after a password, Google or Apple; `aal2` after a
 * code from an authenticator app or a backup code) and `amr` (how it got there). This file is the ONLY place that asks
 * for it (`getAuthenticatorAssuranceLevel`) or reads `aal` / `amr` — every gate, row and sign-in door imports from here.
 * 🛡 `lib/auth/the-level-has-one-reader.test.ts`.
 *
 * It FAILS CLOSED (Hard rule 4): a factor list that could not be read is `factors: 'failed'`, never "no factor", and
 * `requireStrongSession*` treat it as not strong.
 *
 * SERVER ONLY, held by the guard rather than an `import 'server-only'` line (so the node tests can run its pure rules):
 * a `'use client'` file may import its TYPES only (`the-level-has-one-reader.test.ts`).
 *
 * PR 1 ENFORCES NOTHING. The sign-in doors ask for the code of a person who turned it on (`afterFirstStep`); no page
 * and no action refuses a session yet. PR 2 (admins) and PR 3 (supplier money) call `requireStrongSession*`.
 */

export type Level = 'aal1' | 'aal2';

/** One verified authenticator, as the Profile row lists it. */
export type TotpFactor = { id: string; friendlyName: string | null; createdAt: string };

export type Assurance = {
  /** False for no session at all (signed out). */
  signedIn: boolean;
  /** The session's level now. */
  level: Level;
  /** The level this person can reach: `aal2` once they have a verified second factor. */
  next: Level;
  /** Signed in with Face ID / fingerprint (a passkey, amr `passkey`) — counts as the second step (owner Q4). */
  viaPasskey: boolean;
  /** Whether the factor list was read. `failed` is never "no factor". */
  factors: 'read' | 'failed';
  /** The person's verified authenticators (empty when `factors` is `failed`). */
  totp: TotpFactor[];
};

type AmrEntry = { method?: string } | string;
type RawFactor = { id: string; factor_type?: string; status?: string; friendly_name?: string | null; created_at?: string };

/**
 * PURE: the assurance from what Supabase handed back. `currentLevel` / `amr` come from the session's JWT; the factor
 * list from a fresh read of the person (or `null` when that read failed).
 */
export function assuranceFrom(input: {
  currentLevel: string | null | undefined;
  amr: readonly AmrEntry[] | null | undefined;
  factors: readonly RawFactor[] | null;
}): Assurance {
  const signedIn = input.currentLevel === 'aal1' || input.currentLevel === 'aal2';
  const level: Level = input.currentLevel === 'aal2' ? 'aal2' : 'aal1';
  const viaPasskey = (input.amr ?? []).some((m) => (typeof m === 'string' ? m : m?.method) === 'passkey');
  if (input.factors === null) {
    return { signedIn, level, next: level, viaPasskey, factors: 'failed', totp: [] };
  }
  const verified = input.factors.filter((f) => f.status === 'verified');
  const totp = verified
    .filter((f) => f.factor_type === 'totp')
    .map((f) => ({ id: f.id, friendlyName: f.friendly_name ?? null, createdAt: f.created_at ?? '' }));
  // Any verified second factor lifts the reachable level (recovery codes never stand alone: Supabase refuses them
  // without another factor).
  const next: Level = level === 'aal2' || verified.length > 0 ? 'aal2' : 'aal1';
  return { signedIn, level, next, viaPasskey, factors: 'read', totp };
}

/** Strong = a code was entered this session (`aal2`), or the sign-in was Face ID / fingerprint (a passkey, Q4). */
export function isStrongSession(a: Pick<Assurance, 'level' | 'viaPasskey'>): boolean {
  return a.level === 'aal2' || a.viaPasskey;
}

/** The session still owes its code: the person has a second factor and this session has not used it. */
export function owesSecondStep(a: Pick<Assurance, 'signedIn' | 'level' | 'next' | 'viaPasskey'>): boolean {
  return a.signedIn && a.next === 'aal2' && !isStrongSession(a);
}

/** Read the assurance through a given client (the sign-in doors pass the one that just signed in). */
export async function readAssuranceWith(supabase: SupabaseClient): Promise<Assurance> {
  const [lvl, who] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.getUser(),
  ]);
  const currentLevel = lvl.error ? null : lvl.data?.currentLevel;
  const user = who.error ? null : who.data.user;
  // Signed out: nothing to read, so an empty list. Signed in and the person could not be read: `failed`, never empty.
  const factors = user ? ((user.factors ?? []) as RawFactor[]) : currentLevel ? null : [];
  return assuranceFrom({
    currentLevel,
    amr: lvl.error ? null : (lvl.data?.currentAuthenticationMethods as AmrEntry[] | undefined),
    factors,
  });
}

/** This request's assurance — read once per request, like `getCurrentUser`. */
export const readAssurance = cache(async (): Promise<Assurance> => readAssuranceWith(await createClient()));

/** The person's backup codes (Supabase MFA recovery codes), read with this request's session. */
export const readBackupCodes = cache(async (): Promise<RecoveryCodesRead> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) return { state: 'failed' };
  return readRecoveryCodes(token);
});

/** What the sign-in's code step needs (`app/login/_components/code-step.tsx`). */
export type SecondStep = {
  /** The authenticator to check the code against; null when the factor list could not be read. */
  factorId: string | null;
  /** The person has unused backup codes (read first: none, or off, and that screen is not drawn). */
  backupCodes: boolean;
};

/** PURE: the code step's inputs from the assurance and the backup-codes read. */
export function secondStepFrom(a: Pick<Assurance, 'factors' | 'totp'>, codes: RecoveryCodesRead): SecondStep {
  return {
    factorId: a.factors === 'read' ? (a.totp[0]?.id ?? null) : null,
    backupCodes: codes.state === 'some' && codes.remaining > 0,
  };
}

/**
 * Does the session a sign-in just set owe its code? Read from that session alone — no network: the level and the
 * factor list both ride on the session Supabase just minted. `unknown` when it could not be read.
 */
async function owesAfterSignIn(supabase: SupabaseClient): Promise<'yes' | 'no' | 'unknown'> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => ({ data: null, error: true }));
  if (error || !data) return 'unknown';
  const a = assuranceFrom({
    currentLevel: data.currentLevel,
    amr: data.currentAuthenticationMethods as AmrEntry[] | undefined,
    factors: [],
  });
  return owesSecondStep({ ...a, next: data.nextLevel === 'aal2' ? 'aal2' : 'aal1' }) ? 'yes' : 'no';
}

/**
 * AFTER ANY FIRST STEP (password, Google, Apple, the phone app's sheets, an email link): where the person goes next.
 * Someone who turned two-step sign-in on is sent to the code step first, carrying where they were going; everyone else
 * goes straight on, exactly as before. A read that fails sends them to the code step, which reads again and decides
 * (it sends anyone who owes nothing straight on).
 */
export async function afterFirstStep(supabase: SupabaseClient, destination: string): Promise<string> {
  return (await owesCodeAfterSignIn(supabase)) ? routes.loginCode(destination) : destination;
}

/** The same question as a yes/no, for a door that builds its own redirect (`/auth/confirm`). Unknown counts as yes. */
export async function owesCodeAfterSignIn(supabase: SupabaseClient): Promise<boolean> {
  return (await owesAfterSignIn(supabase)) !== 'no';
}

/** Thrown by `requireStrongSessionAction` — the caller turns it into the code sheet (or the set-up sheet). */
export class NeedsSecondStep extends Error {
  readonly setup: boolean;
  constructor(setup: boolean) {
    super(setup ? 'needs_two_step_setup' : 'needs_second_step');
    this.name = 'NeedsSecondStep';
    this.setup = setup;
  }
}

/**
 * For a PAGE that needs a strong session (PR 2: every /admin page). Not strong → the code step, carrying `next`; no
 * factor yet → set it up first. A factor list that could not be read is not a pass: the code step says it could not
 * check and offers Try again.
 */
export async function requireStrongSession(next: string): Promise<Assurance> {
  const a = await readAssurance();
  if (a.factors === 'read' && isStrongSession(a)) return a;
  const setup = a.factors === 'read' && a.next === 'aal1';
  redirect(routes.loginCode(safeNext(next), setup ? { setup: true } : undefined));
}

/** For an ACTION that needs a strong session (PR 3: the supplier money actions). Throws `NeedsSecondStep`. */
export async function requireStrongSessionAction(): Promise<Assurance> {
  const a = await readAssurance();
  if (a.factors === 'read' && isStrongSession(a)) return a;
  throw new NeedsSecondStep(a.factors === 'read' && a.next === 'aal1');
}
