'use server';

/**
 * OAuth sign-in server actions for Google + Apple + Facebook.
 *
 * WHY a shared module instead of duplicating in /login/actions.ts and
 * /signup/actions.ts: the OAuth flow is identical regardless of whether
 * the user enters via "Sign in" or "Create account" — Supabase auto-
 * creates the `auth.users` row on first OAuth callback if it doesn't
 * exist, and signs the existing one in otherwise. So one signInWithOAuth
 * server action handles both surfaces. The page-level actions.ts files
 * stay focused on the email + password variant.
 *
 * 2026-06-15 provider-set change (owner directive): the V1 OAuth set was
 * Google + Apple. Facebook OAuth login was removed and Apple was promoted
 * out of the V1.1 deferral.
 *
 * 2026-07-21 (owner directive "i also want to add facebook login"):
 * Facebook is RE-ADDED as a third provider, gated by its own
 * NEXT_PUBLIC_OAUTH_FACEBOOK_ENABLED flag which ships OFF — so nothing
 * changes on the live site until the owner pastes the Meta app's
 * credentials into Supabase Studio and flips the flag in Vercel.
 * (Facebook *sharing* — lib/social/facebook.ts et al. — is a separate
 * feature on a separate credential and is untouched by this.)
 *
 * Flow:
 *   1. User clicks "Continue with Google" form button on /login or /signup
 *   2. This action calls supabase.auth.signInWithOAuth({ provider }) which
 *      returns a URL pointing at Google's OAuth consent screen
 *   3. We redirect the browser to that URL
 *   4. User completes consent on Google's side
 *   5. Google redirects to {NEXT_PUBLIC_APP_URL}/auth/callback?code=...&next=...
 *   6. The EXISTING /auth/callback/route.ts (unchanged) calls
 *      exchangeCodeForSession and redirects to `next`
 *
 * Provider config (owner-side, NOT in code):
 *   - Google: Supabase Studio → Auth → Providers → Google → toggle ON +
 *     paste Client ID + Client Secret from Google Cloud Console.
 *     Existing OAuth client from YouTube work can be reused — just need
 *     to add this app's /auth/callback URL to the Authorized redirect
 *     URIs list. See OWNER_ACTIONS.md.
 *   - Apple: Supabase Studio → Auth → Providers → Apple → toggle ON +
 *     paste Services ID (client id) + the generated client secret JWT
 *     from the Apple Developer portal. Gates on Apple Developer Program
 *     enrollment ($99/yr). Add this app's /auth/callback URL to the
 *     Return URLs for the Services ID. See OWNER_ACTIONS.md.
 *   - Facebook: Supabase Studio → Auth → Providers → Facebook → toggle ON
 *     + paste App ID + App Secret from the Meta for Developers app (the
 *     app needs the "Facebook Login" product added, with the Supabase
 *     callback URL in Valid OAuth Redirect URIs). Basic `email` +
 *     `public_profile` scope is auto-granted — no Meta App Review. NOTE
 *     the app must ALSO be switched from Development to Live mode, or
 *     only people with a role on the app can complete the login.
 */

import { signInHrefKeepingIntent } from '@/lib/signup-intent';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth';
import { parseOAuthAccountType, buildOAuthCallbackUrl } from '@/lib/oauth-signup';
import { googleLoginHint, googleQueryParams } from '@/lib/google-address';
import { CARRY_FIELD, dropCarry, noteCarry } from '@/lib/carry-my-plan.server';
import { siteOrigin } from '@/lib/site-origin';
import { cookies } from 'next/headers';
import { OAUTH_PROVIDER_COOKIE, OAUTH_PROVIDER_COOKIE_MAX_AGE_S, OAUTH_PROVIDER_COOKIE_PATH } from '@/lib/oauth-failure';

type SupabaseOAuthProvider = 'google' | 'apple' | 'facebook';

async function signInWithProvider(
  provider: SupabaseOAuthProvider,
  formData: FormData,
) {
  const rawNext = safeNext(formData.get('next'));
  // The /signup Couple/Vendor selection, mirrored into the OAuth form (login has
  // no selector → 'customer'). signInWithOAuth can't seed user metadata, so we
  // round-trip the intent as ?as=vendor and the callback reconciles it.
  const accountType = parseOAuthAccountType(formData.get('account_type'));
  const supabase = await createClient();
  // 🧳 Only a start from "Secure my plan" takes the open plan along; any other one throws an old note away.
  if (formData.get(CARRY_FIELD) === '1') await noteCarry(supabase);
  else await dropCarry();
  const appUrl = siteOrigin();
  const { next, url: redirectTo } = buildOAuthCallbackUrl({ appUrl, rawNext, accountType });

  // Supabase returns { url } on success; the user's browser needs to
  // navigate to that URL to start the provider's consent flow. Supabase
  // forwards arbitrary query params on the redirectTo URL all the way
  // through to /auth/callback (the standard Supabase OAuth + Next.js App
  // Router cookbook), so `next` + `as` round-trip intact.
  // A TYPED Google address (lib/google-address.ts, owner 2026-10-18) arrives
  // with `login_hint` so Google opens on that account. Google only; a missing
  // or malformed hint is simply the plain button — never an error. With no
  // hint, Google is asked to show its account chooser (googleQueryParams).
  const loginHint = provider === 'google' ? googleLoginHint(formData.get('login_hint')) : null;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, ...(provider === 'google' ? { queryParams: googleQueryParams(loginHint) } : {}) },
  });

  if (error) {
    // The shop intent rides the error back to the card (A1-059, Add 33).
    return redirect(signInHrefKeepingIntent(next, accountType, error.message));
  }

  if (data?.url) {
    // 🍎 Which door this was, so a failure comes back as "Apple sign-in didn't go through", never as a password
    // problem (lib/oauth-failure.ts). httpOnly, read only by the callback, gone in 15 minutes.
    (await cookies()).set(OAUTH_PROVIDER_COOKIE, provider, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: OAUTH_PROVIDER_COOKIE_PATH,
      maxAge: OAUTH_PROVIDER_COOKIE_MAX_AGE_S,
    });
    return redirect(data.url);
  }

  // Defensive fallback — should be unreachable because supabase-js
  // always returns either { url } or { error }, never both null. If we
  // hit this path it's likely a misconfigured provider in Supabase
  // Studio (provider toggled OFF or missing credentials).
  return redirect(
    signInHrefKeepingIntent(
      next,
      accountType,
      `${provider} sign-in is not configured. Please use email + password or contact support.`,
    ),
  );
}

export async function signInWithGoogle(formData: FormData) {
  return signInWithProvider('google', formData);
}

export async function signInWithApple(formData: FormData) {
  return signInWithProvider('apple', formData);
}

export async function signInWithFacebook(formData: FormData) {
  return signInWithProvider('facebook', formData);
}
