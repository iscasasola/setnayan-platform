/**
 * 🚧 THE TWO-STEP GATE: one check, in the middleware, in front of every page (review of #8896, controller 8 Dec 2026).
 *
 * A sign-in that has not entered its code is `aal1`. Before this gate nothing held it: a password sign-in could type
 * `/dashboard` and skip `/login/code`, and Google, Apple, a magic link, the phone app's sign-in and the sign-up sign-in
 * were never asked at all, while the profile told the person the code "covers your whole account". Now:
 *
 *   A SIGNED-IN SESSION THAT OWES THE CODE (the account has a verified authenticator, the token is `aal1` and not a
 *   passkey sign-in) is sent to `/login/code?next=…`. Only the paths in `OPEN_TO_AN_OWED_SESSION` (the code step, the
 *   `/auth/*` routes including sign-out, help, the health probe) and static files go through.
 *
 * HOW IT READS, CHEAPEST FIRST, ALL FROM VERIFIED SOURCES:
 *   1. The token the middleware already verified (`getClaims()`: the signature is checked on this server). `aal2`, a
 *      passkey sign-in, or a guest's anonymous session owe nothing. No network.
 *   2. A SEAL this gate gave the browser in the last 10 minutes, saying "this account had no authenticator", bound with
 *      an HMAC to the account, the session and its expiry. A browser cannot write one: it is signed with the server's
 *      secret. No network.
 *   3. Otherwise the auth server's own answer (`getUser()`): the account's factor list. A verified authenticator → owed.
 *      None → not owed, and a new seal is set, so a person without two-step sign-in costs one auth call per 10 minutes,
 *      not one per page (the middleware's rule since 29 Sep: no round trip in front of every page).
 *
 * 🧷 WHY THE SEAL NEVER LETS AN OWED SESSION THROUGH. It is only ever made when the auth server has just said "this
 * account has no verified authenticator", and it is bound to ONE session (`session_id`). A session that owes the code
 * can never hold one: (1) a session created after the account has an authenticator is asked at its first gated request
 * (no seal for its new session id) and is owed, so no seal is made; (2) every session that existed before is DELETED
 * by the auth server the moment the authenticator is verified (`InvalidateSessionsWithAALLessThan(aal2)` in GoTrue's
 * `verifyTOTPFactor`), so it can no longer refresh, and every page's own `getUser()` refuses it as `session_not_found`.
 * Its seal may wave its still-unexpired token past this middleware for the rest of its 10 minutes, but that token was
 * already usable straight against Supabase until it expires; the seal adds nothing to it. Removing the authenticator
 * needs no seal: an owed session never had one, so it is asked again and goes on.
 *
 * 🔒 FAILS CLOSED. The factor list cannot be read → owed. The session check ran out of its time budget → the token
 * cannot be verified, so only a seal for that same account and session lets it through; anything else → owed. The
 * code step then says "Couldn't check your sign-in" and offers Try again; it never auto-forwards from that state, so
 * a slow auth server makes a person press a button, never a redirect loop.
 *
 * Edge-safe: WebCrypto and plain functions only. The level itself (`aal` / `amr`) is read by `./assurance-token`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { requestPathOf } from '@/lib/shop-console-path';
import { sameMac } from '@/lib/hub-view-key';
import { routes } from '@/lib/routes';
import { isLiveSessionCookie, isSessionCookieName } from '@/lib/appearance';
import { hasVerifiedAuthenticator, tokenIsStrong, type VerifiedClaims } from './assurance-token';

/** The paths a session that owes its code may still open. Each one is a path and everything below it. */
export const OPEN_TO_AN_OWED_SESSION: readonly string[] = [
  '/login/code', // the code step itself (it verifies in the browser; it has no server actions)
  '/login', // sign in again (review 3 › B1: a session signed out elsewhere must never loop between /login and the code step)
  '/auth', // sign-out, the OAuth callback, email confirm, the phone app's doors: they finish a sign-in or end it
  '/help', // "Lost your phone?" → Message us lands here
  '/api/health', // the deploy probe (the matcher already skips `/health`)
];

/** Files, not pages: robots, sitemaps, the service worker and manifest, fonts and sounds. Never under `/api/`. */
const STATIC_FILE = /\.(?:txt|xml|ico|webmanifest|js|mjs|css|map|json|woff2?|ttf|otf|mp3|mp4|webm|pdf|avif)$/i;

/** May a session that owes its code open this path? */
export function isOpenToAnOwedSession(pathname: string): boolean {
  if (pathname.startsWith('/_next/')) return true;
  // A file name opens nothing private: `/dashboard/x.json` would render the dashboard's layouts (review 4 › F2).
  if (STATIC_FILE.test(pathname) && !isPrivatePath(pathname)) return true;
  return OPEN_TO_AN_OWED_SESSION.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * PRIVATE PATHS: what a signed-in person's account opens (a segment ANYWHERE in the path, so `/u/x/dashboard` counts).
 * Used only when the check could NOT run (the session check timed out, or the token could not be verified): then a
 * private path is held (fail closed) and a public page renders signed-out, as it always has (review 2 of #8896 › 4).
 * A VERIFIED session that owes its code is held on every path not open to it, public or private.
 */
export const PRIVATE_SEGMENTS: readonly string[] = [
  'admin',
  'api',
  'claim',
  'dashboard',
  'host',
  'join',
  'onboarding',
  'open-shop',
  'pay',
  'proposals',
  'receipts',
  'reset-password',
  'samahan',
  'site-editor',
  'vendor-dashboard',
  'vendor-invite',
  // the signed-in tools in the (shell) group (review 3 › F2)
  'budget',
  'guest-list',
  'seat-plan',
];

/** Two-segment places that are private where their first segment alone is a public page (reviews 3 and 4 › F2). */
export const PRIVATE_SEGMENT_PAIRS: readonly (readonly [string, string])[] = [
  ['panood', 'control'],
  ['panood', 'program'],
  ['papic', 'seat'],
  ['articles', 'write'],
  ['signup', 'you'],
];

/**
 * Host-only pages of an event, after its slug: `/{slug}/everyone` (the full guest list) and `/{slug}/print`. Private
 * wherever they follow another segment (so `/u/x/{slug}/everyone` counts too), never as a first segment.
 */
export const PRIVATE_AFTER_A_SLUG: readonly string[] = ['everyone', 'print'];

function segmentsOf(pathname: string): string[] {
  return pathname.split('/').filter(Boolean).map((s) => s.toLowerCase());
}

/** Does this path open something of a signed-in account? (Any segment, so a rewrite's source path counts too.) */
export function isPrivatePath(pathname: string): boolean {
  const segs = segmentsOf(pathname);
  if (segs.some((s) => PRIVATE_SEGMENTS.includes(s))) return true;
  if (segs.some((s, i) => i > 0 && PRIVATE_AFTER_A_SLUG.includes(s))) return true;
  return segs.some((s, i) => PRIVATE_SEGMENT_PAIRS.some(([a, b]) => s === a && segs[i + 1] === b));
}

/**
 * A Next.js server action: a POST carrying `next-action`. Its id names ANY action in the app, not one that belongs to
 * the path it was posted to, so an action is treated as private wherever it is posted (review 3 › F1).
 */
export function isServerAction(request: Pick<NextRequest, 'method' | 'headers'>): boolean {
  return request.method === 'POST' && request.headers.has('next-action');
}

/**
 * Should a session the gate could not clear be stopped here? A session that owes its code: always. A session we could
 * not CHECK (`unsure`: the auth server timed out, errored or was busy): only on a private path or a server action, so
 * a public page renders as it always has (review 3 › B1). The slow and the fast failure answer the same.
 */
export function holdsTheRequest(
  verdict: Pick<TwoStepVerdict, 'owed' | 'unsure'>,
  request: Pick<NextRequest, 'method' | 'headers'> & { nextUrl: { pathname: string } },
): boolean {
  if (!verdict.owed) return false;
  if (!verdict.unsure) return true;
  return isPrivatePath(request.nextUrl.pathname) || isServerAction(request);
}

/**
 * A server action posted to a path OPEN to an owed session (the help form, sign-in) runs as a signed-out visitor: the
 * session's cookies are taken off the request before it goes on. Whatever action id it names can then do only what
 * anyone on the internet can do (review 3 › F1), and the help form still reaches us for someone who lost their phone.
 */
export function withoutTheSession(request: NextRequest): void {
  for (const c of request.cookies.getAll()) if (isSessionCookieName(c.name)) request.cookies.delete(c.name);
}

/** An API path (any `api` segment): a fetch gets a plain 401, never a page it cannot use. */
export function isApiPath(pathname: string): boolean {
  return segmentsOf(pathname).includes('api');
}

/**
 * The answer for a request that owes its code: `/login/code?next=…` (307 for a read, 303 for a write), or a 401 for an
 * API path. The session check's cookies ride along (a refreshed token must not be lost).
 */
export function owedResponse(
  request: NextRequest,
  unsure: boolean,
  carry: ReturnType<NextResponse['cookies']['getAll']> = [],
): NextResponse {
  const { pathname } = request.nextUrl;
  const to = isApiPath(pathname) || isServerAction(request)
    ? NextResponse.json({ error: 'two_step_required' }, { status: 401 })
    : NextResponse.redirect(
        new URL(codeStepAddress(requestPathOf(request.nextUrl), unsure), request.url),
        request.method === 'GET' || request.method === 'HEAD' ? 307 : 303,
      );
  for (const c of carry) to.cookies.set(c);
  return to;
}

/** The seal cookie: "no authenticator on this account", for this session, for 10 minutes. */
export const TWO_STEP_SEAL_COOKIE = 'sn-two-step';
export const TWO_STEP_SEAL_TTL_S = 10 * 60;

/**
 * 🔑 The seal's key is DERIVED, never the secret itself: HKDF-SHA256 over the server's `GUEST_SESSION_SECRET` (Vercel
 * env) with its own label (`SEAL_KEY_LABEL`), so the seal's key and the guest pass's key are different keys and
 * neither can stand for the other (review 2 of #8896). NEVER A FALLBACK: missing, blank, whitespace or shorter than 32 characters (the guest pass's own floor) → no key →
 * no seal is made or accepted, and every check asks the auth server (correct, only slower). Never a constant, never
 * another secret.
 */
export function twoStepSealSecret(env: { readonly [key: string]: string | undefined } = process.env): string | undefined {
  const s = env.GUEST_SESSION_SECRET;
  return typeof s === 'string' && s.trim().length >= 32 ? s : undefined;
}

/** HKDF `info`: this key's own label. Changing it retires every seal (each is only 10 minutes long). */
export const SEAL_KEY_LABEL = 'setnayan/two-step-seal/v1';

/** One derived key per secret, per instance (deriving is cheap, but it runs in front of every gated page). */
const derived = new Map<string, Promise<CryptoKey>>();

/** HKDF-SHA256(secret, salt = none, info = SEAL_KEY_LABEL) → an HMAC-SHA256 signing key. */
export function sealKeyFrom(secret: string): Promise<CryptoKey> {
  let key = derived.get(secret);
  if (!key) {
    const enc = new TextEncoder();
    key = crypto.subtle
      .importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey'])
      .then((base) =>
        crypto.subtle.deriveKey(
          { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(SEAL_KEY_LABEL) },
          base,
          { name: 'HMAC', hash: 'SHA-256', length: 256 },
          false,
          ['sign'],
        ),
      );
    derived.set(secret, key);
  }
  return key;
}

async function macOf(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await sealKeyFrom(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
  let bin = '';
  for (const b of sig.slice(0, 16)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sealText(sub: string, sessionId: string, exp: number): string {
  return `two-step-v1|none|${sub.toLowerCase()}|${sessionId}|${exp}`;
}

/** Seal "no authenticator" for this account and session until `nowS + TTL`. Cookie value: `<exp>.<mac>`. */
export async function makeSeal(secret: string, sub: string, sessionId: string, nowS: number): Promise<string> {
  const exp = nowS + TWO_STEP_SEAL_TTL_S;
  return `${exp}.${await macOf(secret, sealText(sub, sessionId, exp))}`;
}

/** Is this cookie a live seal for exactly this account and session? Anything malformed or late is no seal. */
export async function sealHolds(
  value: string | undefined,
  secret: string | undefined,
  sub: string,
  sessionId: string,
  nowS: number,
): Promise<boolean> {
  if (!value || !secret || !sub || !sessionId) return false;
  const m = /^(\d{9,12})\.([A-Za-z0-9_-]{22})$/.exec(value);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!(exp > nowS) || exp > nowS + TWO_STEP_SEAL_TTL_S) return false;
  return sameMac(m[2]!, await macOf(secret, sealText(sub, sessionId, exp)));
}

/**
 * The auth server's factor list for the signed-in user; `'signed-out'` when the auth server says this session or
 * account is gone (signed out on another device, revoked, deleted, banned); null when it could not be read at all.
 */
export type FactorsRead = { userId: string; factors: unknown } | 'signed-out' | null;

/**
 * Auth-server answers that mean "there is no such session any more". `signOut()` is global by default, so signing out
 * on the phone ends the laptop's session too, while its access token still verifies locally for up to an hour. That
 * person is SIGNED OUT, not unsure (review 3 › B1).
 */
export const SIGNED_OUT_CODES: readonly string[] = [
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
  'bad_jwt',
  'refresh_token_not_found',
  'refresh_token_already_used',
];

/** Does this getUser() error say the session or account is gone (as opposed to "could not ask")? */
export function meansSignedOut(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; name?: unknown };
  if (e.name === 'AuthSessionMissingError') return true;
  return typeof e.code === 'string' && SIGNED_OUT_CODES.includes(e.code);
}

/** Reads the factor list over the network (the auth server). Only reached when the token and the seal cannot answer. */
export function factorsFrom(client: SupabaseClient): () => Promise<FactorsRead> {
  return async () => {
    try {
      const { data, error } = await client.auth.getUser();
      if (error) return meansSignedOut(error) ? 'signed-out' : null;
      if (!data.user) return 'signed-out';
      // `factors` is left out of the row when the account has none: a read list, and it is empty.
      return { userId: data.user.id, factors: data.user.factors ?? [] };
    } catch {
      return null;
    }
  };
}

/**
 * `owed`: send to the code step. `unsure`: owed only because the check could not be done (fail closed); the code step
 * then opens on "Couldn't check your sign-in" with Try again instead of forwarding on its own (no redirect loop).
 * `seal`: a new seal cookie value to set, when the auth server just said "no authenticator".
 */
export type TwoStepVerdict = { owed: boolean; unsure: boolean; seal: string | null; signedOut?: boolean };

const CLEAR: TwoStepVerdict = { owed: false, unsure: false, seal: null };
const OWED: TwoStepVerdict = { owed: true, unsure: false, seal: null };
const UNSURE: TwoStepVerdict = { owed: true, unsure: true, seal: null };
/** The auth server says the session is gone: nothing is owed, and the request is served signed-out. */
const SIGNED_OUT: TwoStepVerdict = { owed: false, unsure: false, seal: null, signedOut: true };

/**
 * The verdict for a session whose token the middleware VERIFIED. `claims` must come from `getClaims()`.
 * No `sub` → nobody signed in → nothing owed.
 */
export async function twoStepVerdict(input: {
  claims: VerifiedClaims | null | undefined;
  sealCookie: string | undefined;
  secret: string | undefined;
  nowS: number;
  readFactors: () => Promise<FactorsRead>;
}): Promise<TwoStepVerdict> {
  const { claims, sealCookie, secret, nowS, readFactors } = input;
  const sub = typeof claims?.sub === 'string' ? claims.sub : '';
  if (!claims || !sub) return CLEAR;
  if (claims.is_anonymous === true) return CLEAR;
  if (tokenIsStrong(claims)) return CLEAR;
  const sessionId = typeof claims.session_id === 'string' ? claims.session_id : '';
  if (await sealHolds(sealCookie, secret, sub, sessionId, nowS)) return CLEAR;

  const read = await readFactors();
  if (read === 'signed-out') return SIGNED_OUT;
  if (!read || read.userId !== sub) return UNSURE; // could not read, or not this token's owner: fail closed
  if (hasVerifiedAuthenticator(read.factors)) return OWED;
  return { ...CLEAR, seal: secret && sessionId ? await makeSeal(secret, sub, sessionId, nowS) : null };
}

/** Base64url (or plain base64) → text. Throws on garbage; callers catch. */
function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/**
 * The account and session a session cookie NAMES, read without verifying it: only to look up a seal when the
 * session check ran out of time. A forged cookie can name anyone, but it can only match a seal this server signed
 * for that same account and session, and every page still verifies the token itself before showing anything.
 */
export function sessionNamedByCookies(cookies: ReadonlyArray<{ name: string; value?: string | null }>): {
  sub: string;
  sessionId: string;
  /** An anonymous sign-in (a Papic / Panood guest): it can never owe a code (review 4 › B2). */
  anonymous: boolean;
} | null {
  try {
    const parts = cookies
      .filter((c) => isSessionCookieName(c.name) && (c.value ?? '') !== '')
      .map((c) => ({ i: Number(/\.(\d+)$/.exec(c.name)?.[1] ?? -1), v: c.value ?? '' }))
      .sort((a, b) => a.i - b.i);
    if (parts.length === 0) return null;
    let raw = parts.map((p) => p.v).join('');
    if (raw.startsWith('base64-')) raw = fromBase64Url(raw.slice('base64-'.length));
    const stored = JSON.parse(raw) as unknown;
    const token = Array.isArray(stored) ? stored[0] : (stored as { access_token?: unknown } | null)?.access_token;
    if (typeof token !== 'string') return null;
    const payload = JSON.parse(fromBase64Url(token.split('.')[1] ?? '')) as {
      sub?: unknown;
      session_id?: unknown;
      is_anonymous?: unknown;
    };
    if (typeof payload.sub !== 'string' || typeof payload.session_id !== 'string') return null;
    return { sub: payload.sub, sessionId: payload.session_id, anonymous: payload.is_anonymous === true };
  } catch {
    return null;
  }
}

/**
 * The verdict when the session check ran out of its time budget, so no token was verified. A request carrying a live
 * session cookie owes the code unless it also carries a seal for the same account and session (fail closed).
 */
export async function verdictWhenUnchecked(input: {
  cookies: ReadonlyArray<{ name: string; value?: string | null }>;
  sealCookie: string | undefined;
  secret: string | undefined;
  nowS: number;
}): Promise<TwoStepVerdict> {
  if (!input.cookies.some(isLiveSessionCookie)) return CLEAR;
  const named = sessionNamedByCookies(input.cookies);
  if (!named) return UNSURE;
  // A guest's anonymous sign-in owes nothing, verified or not (as the checked path: `claims.is_anonymous`). Trusting
  // the unverified flag is safe for the reason trusting `sub` is: every page still verifies the token itself, and an
  // anonymous session has no account to reach (review 4 › B2).
  if (named.anonymous) return CLEAR;
  return (await sealHolds(input.sealCookie, input.secret, named.sub, named.sessionId, input.nowS)) ? CLEAR : UNSURE;
}

/** Where an owed request goes: the code step, keeping where it was going. `check=1` marks a check that could not run. */
export function codeStepAddress(next: string, unsure: boolean): string {
  return routes.loginCode(next || '/', false, unsure);
}
