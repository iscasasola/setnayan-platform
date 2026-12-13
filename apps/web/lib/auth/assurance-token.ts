/**
 * 🔐 THE TOKEN HALF OF "HOW STRONG IS THIS SIGN-IN" (two-step sign-in, plan #8879 § 3.2): pure and edge-safe.
 *
 * `lib/auth/assurance.ts` is the reader every page and action asks. It imports the request's cookies (`next/headers`),
 * so the middleware cannot load it; the middleware's gate (`lib/auth/two-step-gate.ts`) needs the same answer from a
 * token it has already VERIFIED (`getClaims()`). This file is that shared half, so the two can never disagree:
 *   · the level (`aal`) and the sign-in methods (`amr`) are read from a verified token's claims, here and nowhere else;
 *   · "this account has an authenticator" is one rule (`hasVerifiedAuthenticator`), used by both.
 * 🛡 lib/auth/the-level-has-one-reader.test.ts allows exactly this file and assurance.ts to read `aal` / `amr`.
 *
 * The claims passed in must come from `getClaims()` (signature checked) or from the auth server. Never from
 * `getSession()`: that is the cookie as the browser sent it.
 */

export type AssuranceLevel = 'aal1' | 'aal2';

/** The claims of a VERIFIED access token (the fields read here; Supabase's `JwtPayload` fits). */
export type VerifiedClaims = {
  sub?: unknown;
  session_id?: unknown;
  aal?: unknown;
  amr?: unknown;
  is_anonymous?: unknown;
};

/** Supabase's answer shape for the level, built from a token and a factor list (see `levelsFromToken`). */
export type LevelsData = {
  currentLevel: string | null;
  nextLevel: string | null;
  /** Supabase types it as `AMREntry[]` or `string[]` (older tokens): both are read. */
  currentAuthenticationMethods?: ReadonlyArray<unknown> | null;
};

/** The level the token carries, or null when it carries none we know. */
export function levelOfToken(claims: VerifiedClaims): AssuranceLevel | null {
  return claims.aal === 'aal1' || claims.aal === 'aal2' ? claims.aal : null;
}

/** The token's sign-in methods (`amr`), as a list. */
export function methodsOfToken(claims: VerifiedClaims): ReadonlyArray<unknown> {
  return Array.isArray(claims.amr) ? claims.amr : [];
}

/** Signed in with a passkey (Face ID / fingerprint): counts as the second step (owner, Q4). Wired by PR 4. */
export function signedInWithPasskey(methods: ReadonlyArray<unknown>): boolean {
  return methods.some(
    (m) => m === 'passkey' || (typeof m === 'object' && m !== null && (m as { method?: unknown }).method === 'passkey'),
  );
}

/** The token already carries the second step: a code was entered (`aal2`), or the sign-in was a passkey. */
export function tokenIsStrong(claims: VerifiedClaims): boolean {
  return levelOfToken(claims) === 'aal2' || signedInWithPasskey(methodsOfToken(claims));
}

/**
 * Does this account have an authenticator the code step can ask for? A VERIFIED app authenticator (TOTP), the only
 * kind Setnayan sets up. The code step reads the same thing from the browser (`two-step-client.ts` → `totp`), so the
 * gate never sends a person to a step that finds nothing to ask (that would bounce them back and forth).
 */
export function hasVerifiedAuthenticator(factors: unknown): boolean {
  if (!Array.isArray(factors)) return false;
  return factors.some(
    (f) =>
      typeof f === 'object' &&
      f !== null &&
      (f as { status?: unknown }).status === 'verified' &&
      (f as { factor_type?: unknown }).factor_type === 'totp',
  );
}

/** A verified token plus the auth server's factor list → the level answer `assuranceFromLevels` reads. */
export function levelsFromToken(claims: VerifiedClaims, factors: unknown): LevelsData {
  const currentLevel = levelOfToken(claims);
  return {
    currentLevel,
    nextLevel: hasVerifiedAuthenticator(factors) ? 'aal2' : currentLevel,
    currentAuthenticationMethods: methodsOfToken(claims),
  };
}

/**
 * The auth server refused because this sign-in has not entered its code (`insufficient_aal`): e.g. changing the
 * password of an account with two-step sign-in from an `aal1` session. The gate normally asks for the code first;
 * this is the backstop, so the person is sent to the code step rather than told "couldn't save".
 */
export function refusedUntilTheCode(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'insufficient_aal';
}
