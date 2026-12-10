import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { applyPersistentCookieDefaults, readClientType } from './cookies';
import { SESSION_CHECK_BUDGET_MS, withBudget } from './session-budget';
import {
  TWO_STEP_SEAL_COOKIE,
  TWO_STEP_SEAL_TTL_S,
  factorsFrom,
  holdsTheRequest,
  isOpenToAnOwedSession,
  isPrivatePath,
  isServerAction,
  owedResponse,
  twoStepSealSecret,
  twoStepVerdict,
  verdictWhenUnchecked,
  withoutTheSession,
  type TwoStepVerdict,
} from '@/lib/auth/two-step-gate';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';

type CookieToSet = { name: string; value: string; options?: CookieOptions };

/**
 * Who the signed-in token belongs to — the id and nothing else, because that is
 * all the middleware's two readers (`?demo=1` and the signed-in redirect) use.
 * Deliberately NOT the full supabase `User`: the check below reads the token's
 * claims, not the auth server's row, so fields like `last_sign_in_at` are not
 * here to read — and a type that promised them would hand back `undefined`.
 */
export type SessionUser = { id: string };

export type UpdateSessionResult = {
  response: NextResponse;
  user: SessionUser | null;
  /**
   * 🚧 The two-step gate's answer for THIS path (lib/auth/two-step-gate.ts): `owed` → the caller sends the request to
   * the code step (`holdsTheRequest`). Always `owed: false` on a path open to an owed session (sign-in, the code step,
   * `/auth/*`, help, files), unless the request is a server action there (review 3 › F1).
   */
  twoStep: Pick<TwoStepVerdict, 'owed' | 'unsure'>;
};

// Proactively refresh the session when the access token is within this many
// milliseconds of expiry. Native-like clients (desktop app, installed PWA)
// use the wider window so they feel "always connected"; web uses a narrower
// window to limit unnecessary work.
const PROACTIVE_REFRESH_WINDOW_MS_NATIVE = 30 * 60 * 1000;
const PROACTIVE_REFRESH_WINDOW_MS_WEB = 10 * 60 * 1000;

export async function updateSession(
  request: NextRequest,
): Promise<UpdateSessionResult> {
  let response = NextResponse.next({ request });
  // Set once the session check has run out of its budget. After that the
  // request is already on its way, so any cookie write arriving late would be
  // mutating a response nobody can still change — see setAll below.
  let bailed = false;

  const clientHint = readClientType(
    request.cookies.get('setnayan-client-type')?.value,
  );
  // 🚧 Two-step gate inputs. Paths a session owing its code may open are never checked (no cost on them), except a
  // server action posted there: its id can name any action in the app (review 3 › F1).
  const action = isServerAction(request);
  // OFF (the default) means the gate does NOTHING: no auth-server read, no seal cookie, no hold (review 4 › B3).
  const gated = twoStepSignInOn() && (!isOpenToAnOwedSession(request.nextUrl.pathname) || action);
  // When the token could not be verified (a timeout, or a getClaims() error with a live session cookie), only a
  // PRIVATE path or a server action is held; a public page renders signed-out, as it always has (review 2 › 3, 4).
  const holdUnchecked = gated && (isPrivatePath(request.nextUrl.pathname) || action);
  const unchecked = async (): Promise<TwoStepVerdict> =>
    holdUnchecked
      ? verdictWhenUnchecked({ cookies: request.cookies.getAll(), sealCookie, secret: sealSecret, nowS })
      : { owed: false, unsure: false, seal: null };
  const sealSecret = twoStepSealSecret();
  const sealCookie = request.cookies.get(TWO_STEP_SEAL_COOKIE)?.value;
  const nowS = Math.floor(Date.now() / 1000);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          // 🪤 THE LOSING SIDE OF A RACE KEEPS RUNNING. If the session check
          // timed out, this callback can still fire seconds later — rebuilding
          // `response` and rewriting session cookies on a request that has
          // already been answered. Dropping it here is the other half of the
          // budget: stop the WAITING and stop the WRITING.
          if (bailed) return;
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(
              name,
              value,
              applyPersistentCookieDefaults(options, clientHint),
            ),
          );
        },
      },
    },
  );

  // getClaims() refreshes the session if the access token has already expired
  // (it reads it through getSession()), then VERIFIES THE TOKEN'S SIGNATURE ON
  // THIS SERVER against the project's published ES256 key — no trip to the
  // auth server. The key is fetched once and cached for 10 minutes per
  // instance (auth-js JWKS_TTL). A token signed the legacy HS way has no key to
  // check against, and getClaims falls back to the old getUser() round trip on
  // its own, so nothing is refused that used to be let in.
  //
  // 🔑 WHY NOT getUser() ANY MORE (owner, 2026-09-29, "change it"). getUser()
  // asked Supabase over the network on EVERY request — public pages included —
  // for an answer this file only uses for `?demo=1` and one signed-in redirect.
  // ⚖ THE TRADE, STATED: the auth server knows about a sign-out-everywhere, a
  // ban or a deleted account the instant it happens; a still-valid token does
  // not, until it expires (up to an hour). That trade reaches ONLY those two
  // uses and the two-step gate (which asks the auth server itself when the
  // token and its seal cannot answer). Every protected surface still does its own server-side
  // `auth.getUser()` / `getCurrentUser()` and redirects (see session-budget.ts),
  // so no door that is shut there is opened here.
  //
  // We additionally check the local session and refresh proactively if the
  // token is near expiry — covers the "tab open for an hour" case where the
  // check succeeds but the very next API call would fail. Native-like clients
  // get a wider window so the boundary is essentially never hit.
  //
  // ⏱ ALL OF IT UNDER ONE DEADLINE. This runs in front of EVERY page, and on
  // 2026-08-20 an unbounded version of it turned an unreachable database into
  // 504s across the entire site — public pages included, for visitors with no
  // session at all. See ./session-budget.ts for the incident and for why the
  // safe direction is "nobody is signed in".
  //
  // 🚧 THE TWO-STEP GATE rides the same deadline: it reads the claims verified
  // here, then a seal cookie, and only then (once per 10 minutes for a person
  // without two-step sign-in) the auth server's factor list. See
  // lib/auth/two-step-gate.ts.
  const outcome = await withBudget(async (): Promise<{ user: SessionUser | null; twoStep: TwoStepVerdict }> => {
    const { data, error: claimsError } = await supabase.auth.getClaims();
    // `sub` is the user id. No claims (no session, an expired session that
    // could not refresh, a bad signature) is exactly the old "no user".
    const sub = data?.claims?.sub;
    const authedUser: SessionUser | null =
      typeof sub === 'string' && sub.length > 0 ? { id: sub } : null;

    if (authedUser) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.expires_at) {
        const msRemaining = session.expires_at * 1000 - Date.now();
        const refreshWindow = clientHint.isNativeLike
          ? PROACTIVE_REFRESH_WINDOW_MS_NATIVE
          : PROACTIVE_REFRESH_WINDOW_MS_WEB;
        if (msRemaining > 0 && msRemaining < refreshWindow) {
          await supabase.auth.refreshSession();
        }
      }
    }
    // 🔒 No verified claims but the request still carries a live session (a bad signature, a key that could not be
    // fetched, a refresh that errored rather than being refused): nothing was verified, so it fails closed.
    // (A refused refresh writes the session cookie back EMPTY onto `request` in setAll above: not live, so not held.)
    const twoStep: TwoStepVerdict = authedUser
      ? gated
        ? await twoStepVerdict({
            claims: data?.claims,
            sealCookie,
            secret: sealSecret,
            nowS,
            readFactors: factorsFrom(supabase),
          })
        : { owed: false, unsure: false, seal: null }
      : claimsError
        ? await unchecked()
        : { owed: false, unsure: false, seal: null };
    // The auth server said this session is gone (signed out on another device, revoked, deleted): signed out.
    return { user: twoStep.signedOut ? null : authedUser, twoStep };
  }, SESSION_CHECK_BUDGET_MS);

  if (!outcome.ok) {
    bailed = true;
    // 🔊 SAY IT ONCE. An outage that degrades silently is an outage nobody
    // measures: every page would quietly render signed-out and look fine. This
    // is the only line that distinguishes "the site is calm" from "the site is
    // serving strangers to everybody".
    console.warn(
      `[session] sign-in check gave up after ${SESSION_CHECK_BUDGET_MS}ms (${outcome.reason}) — ` +
        'serving this request signed-out',
    );
    // 🔒 The gate fails closed on a PRIVATE path: no verified token, so only a seal for this same account and session
    // lets a signed-in request through (lib/auth/two-step-gate.ts › verdictWhenUnchecked). A public page renders
    // signed-out, as before.
    const twoStep = await unchecked();
    return { response, user: null, twoStep: { owed: twoStep.owed, unsure: twoStep.unsure } };
  }

  const { user, twoStep } = outcome.value;
  if (twoStep.seal) {
    response.cookies.set(TWO_STEP_SEAL_COOKIE, twoStep.seal, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: TWO_STEP_SEAL_TTL_S,
    });
  }
  return { response, user, twoStep: { owed: twoStep.owed, unsure: twoStep.unsure } };
}

/**
 * 🚧 THE SESSION CHECK, AND THE TWO-STEP GATE, BEFORE ANY ROUTING (review 2 of #8896 › 1). The middleware's routing
 * rewrites and redirects a lot (`/u/…`, `/{user}/{event}`, shop pages, door hosts, custom domains) and several of
 * those branches used to return before the session was looked at, so `/u/x/dashboard` reached the dashboard at aal1.
 * Now the check runs first, once; a request that owes its code never reaches `route` at all; and whatever `route`
 * answers carries the session's cookies (a refreshed token is never dropped by an early branch).
 */
export async function sessionFirst(
  request: NextRequest,
  route: (request: NextRequest, session: UpdateSessionResult) => Promise<NextResponse>,
  check: (request: NextRequest) => Promise<UpdateSessionResult> = updateSession,
): Promise<NextResponse> {
  let session = await check(request);
  const carried = session.response.cookies.getAll();
  if (session.twoStep.owed && isServerAction(request) && isOpenToAnOwedSession(request.nextUrl.pathname)) {
    // A server action on an open path (the help form, sign-in) runs as a signed-out visitor (review 3 › F1).
    withoutTheSession(request);
    const response = NextResponse.next({ request });
    for (const c of carried) response.cookies.set(c);
    session = { response, user: null, twoStep: { owed: false, unsure: false } };
  } else if (holdsTheRequest(session.twoStep, request)) {
    return owedResponse(request, session.twoStep.unsure, carried);
  }
  const out = await route(request, session);
  if (out !== session.response) {
    for (const c of carried) if (!out.cookies.get(c.name)) out.cookies.set(c);
  }
  return out;
}
