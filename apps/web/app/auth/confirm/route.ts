/**
 * /auth/confirm — completes an email link in ANY browser.
 *
 * The sibling of /auth/callback, and deliberately NOT a change to it:
 *   - /auth/callback exchanges a `?code=` (PKCE). It needs the code verifier
 *     cookie, so it only completes in the browser that started the flow. That
 *     is correct for OAuth and for a magic link the person clicks where they
 *     asked for it.
 *   - THIS route verifies a `token_hash` (`verifyOtp`). The whole proof is in
 *     the URL, nothing is read from client storage, so it completes on any
 *     device.
 *
 * 🔑 PASSWORD RECOVERY CANNOT USE THE FIRST ONE. Somebody locked out asks on
 * their laptop and opens the mail on their phone. Measured on production
 * 2026-09-18, /auth/callback answered that with
 * `?error=PKCE code verifier not found in storage…` — see lib/auth-confirm-link.ts.
 *
 * ⚠ THIS ROUTE ESTABLISHES A SESSION FROM A GET. That is inherent to email
 * links (so does /auth/callback). What keeps it safe is that the token is
 * single-use, short-lived, minted only by us, and `type` is checked against an
 * allowlist rather than passed through.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth';
import { PLAN_LINK_COOKIE } from '@/lib/pending-plan';
import { settleProvenDraft } from '@/lib/settle-proven-draft.server';
import { markJustSignedIn, stampLastLogin } from '@/lib/login-activity';
import { confirmNextFrom, deadLinkLanding, isDeadLinkError, landingForAccount, parseConfirmOtpType } from '@/lib/auth-confirm-link';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  // 📝 The emailed link of a plan made before its account. Nothing is confirmed here (a mail scanner opens links too):
  // the secret leaves the address bar for a short httpOnly cookie before any page or script loads, and `/signup` asks.
  const planLink = url.searchParams.get('plan');
  if (planLink) {
    const ask = NextResponse.redirect(new URL('/signup?plan=open', url.origin));
    ask.cookies.set(PLAN_LINK_COOKIE, planLink, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/signup', maxAge: 30 * 60 });
    ask.headers.set('Cache-Control', 'no-store');
    ask.headers.set('Referrer-Policy', 'no-referrer');
    ask.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return ask;
  }
  const tokenHash = url.searchParams.get('token_hash');
  // An UNRECOGNISED type is refused, never defaulted — see parseConfirmOtpType.
  const type = parseConfirmOtpType(url.searchParams.get('type'));
  // Same open-redirect guard every other auth door uses.
  // W1-B24: the sign-up template passes `.RedirectTo` (an absolute `…/auth/callback?next=/x`) — unwrapped to `/x`.
  const next = safeNext(confirmNextFrom(url.searchParams.get('next')));

  if (!tokenHash || !type) {
    // No proof on the link at all. Say the true thing — a link this shape is
    // either truncated by a mail client or already stripped — and send them to
    // the one control that fixes it.
    return NextResponse.redirect(
      new URL(
        `/login?error=${encodeURIComponent(
          'That link is incomplete. Request a new one and open it directly from the email.',
        )}`,
        url.origin,
      ),
    );
  }

  const supabase = await createClient();
  const { data: proven, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

  if (error && isDeadLinkError(error.message)) {
    // W1-B24: an expired or spent link gets plain words and a "Send a new link" button on the sign-in card.
    return NextResponse.redirect(new URL(deadLinkLanding(next), url.origin));
  }
  if (error) {
    // 🚨 THE RAW MESSAGE IS NOT SHOWN. humanAuthError() at the render decides
    // what a person reads; this only carries it. That gate is what stopped a
    // Supabase SDK paragraph about `@supabase/ssr` reaching the sign-in card.
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error.message)}`, url.origin),
    );
  }

  // An account made from a plan before 30 Dec 2026, its address proven by this link, is a full account from here on.
  await settleProvenDraft(supabase, proven.user);

  await stampLastLogin(supabase);
  await markJustSignedIn();
  // W1-B25: a link with no destination of its own lands a supplier on the shop, not the front door.
  let accountType: string | null = null;
  if (next === '/') {
    const { data: auth } = await supabase.auth.getUser();
    if (auth.user?.id) {
      const { data: row } = await supabase.from('users').select('account_type').eq('user_id', auth.user.id).maybeSingle();
      accountType = (row?.account_type as string | null | undefined) ?? null;
    }
  }
  return NextResponse.redirect(new URL(landingForAccount(next, accountType), url.origin));
}
