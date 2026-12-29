'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { recordFirstRunStepAfter } from '@/lib/first-run-steps.server';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordSignupSource } from '@/lib/signup-source.server';
import { reportToMeta } from '@/lib/meta-conversions.server';
import { sendEmail } from '@/lib/email';
import { isEmailBlacklisted } from '@/lib/blacklist';
import { safeNext } from '@/lib/auth';
import { anonOnboardingEnabled } from '@/lib/anon-onboarding';
import { applyReferralAtSignup } from '@/lib/referral-signup.server';
import { captchaOptions, captchaTokenFromForm } from '@/lib/turnstile';
import { verifyTurnstileToken } from '@/lib/turnstile-verify';
import { enforceRateLimit } from '@/lib/with-rate-limit';
import { PLAN_LINK_COOKIE } from '@/lib/pending-plan';
import { revokeAllSessions } from '@/lib/force-logout';
import { noteCarry } from '@/lib/carry-my-plan.server';
import { askPlanEmail, confirmPlanLink, planInWords, refusePlanLink } from '@/lib/pending-plan.server';
import { isPasswordLeaked } from '@/lib/leaked-password';
import { saveOnceMore } from '@/lib/save-once-more';
import { TERMS_FIELD, TERMS_VERSION, hasAgreedToTerms } from '@/lib/terms-agreement';
import { isEmailVerificationRequired } from '@/lib/email-verification';
import { isEventSignup, signupLanding } from '@/lib/signup-landing';
import { siteOrigin } from '@/lib/site-origin';

function parseAccountType(raw: FormDataEntryValue | null): 'customer' | 'vendor' {
  const value = raw ? String(raw) : '';
  return value === 'vendor' ? 'vendor' : 'customer';
}

/**
 * 🔒 A REFUSED SIGN-UP RETURNS TO THE SAME DOOR.
 *
 * `/signup` decides who is signing up from `?as=` alone (lib/signup-intent.ts).
 * Every refusal below sends the visitor back to `/signup` to try again; when
 * that redirect carried only `error` + `next`, a SUPPLIER who mistyped once (a
 * breached password, an unticked box) came back to the COUPLE sign-up, and
 * their retry made a couple account. So every retry path is built here, and
 * a supplier's keeps `as=vendor`. Held by `a-refused-supplier-signup-stays-a-supplier.test.ts`.
 */
function signupRetryPath(error: string, next: string, accountType: 'customer' | 'vendor'): string {
  const as = accountType === 'vendor' ? '&as=vendor' : '';
  return `/signup?error=${encodeURIComponent(error)}&next=${encodeURIComponent(next)}${as}`;
}

/**
 * "Stay signed in" cookie downgrade — mirror of the login/actions.ts
 * helper. See that file for the full WHY block. signUp() may set sb-*
 * session cookies when Supabase's email-confirm-required is off (the
 * auto-confirm admin path further reinforces this) — so honoring the
 * checkbox at signup time matches the contract on login.
 */
function downgradeSupabaseCookiesToSessionOnly(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
) {
  for (const c of cookieStore.getAll()) {
    if (c.name.startsWith('sb-')) {
      cookieStore.set(c.name, c.value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        // No maxAge, no expires → session cookie that clears on browser close.
      });
    }
  }
}

/** "Yes, it's mine" / "This isn't mine" on `/signup?plan=open`. Opening the link did nothing; this press does. */
async function answerPlanLink(yes: boolean): Promise<never> {
  const jar = await cookies();
  const token = jar.get(PLAN_LINK_COOKIE)?.value;
  const admin = createAdminClient();
  const back = (state: string) => {
    // Kept only for a press that failed and can be made again.
    if (state !== 'failed') jar.set(PLAN_LINK_COOKIE, '', { path: '/signup', maxAge: 0 });
    return redirect(`/signup?plan=open&answer=${state}`);
  };
  if (!yes) {
    await refusePlanLink(admin, token);
    return back('refused');
  }
  const done = await confirmPlanLink(admin, await createClient(), token, revokeAllSessions);
  if (done.state !== 'saved') return back(done.state);
  jar.set(PLAN_LINK_COOKIE, '', { path: '/signup', maxAge: 0 });
  if (done.pending.refc) await applyReferralAtSignup(done.pending.refc, done.user.id);
  recordFirstRunStepAfter(done.user, { step: 'signed_up' });
  await reportToMeta('account_made', { userId: done.user.id, email: done.pending.email });
  if (!done.signedIn) return redirect(`/login?link=expired&next=${encodeURIComponent(done.pending.next)}`);
  const plan = await planInWords(admin, done.user.id);
  // The password now, on the page every email-link account sets it on ("Skip for now" stays); then the plan.
  return redirect(`/join/${plan?.eventId ?? 'plan'}/set-password?next=${encodeURIComponent(done.pending.next)}`);
}

export async function signUp(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const accountType = parseAccountType(formData.get('account_type'));
  // Checkbox defaults CHECKED in the form — browsers submit 'on' when
  // checked, omit the field when unchecked. See login/actions.ts for the
  // canonical HTML form contract note.
  const remember = String(formData.get('remember') ?? '') === 'on';
  // Fresh VENDOR signups with no explicit destination land on the onboarding
  // wizard (shop name · primary service · location · contacts · socials) —
  // it forwards to My Shop once the shop is named (owner 2026-07-03). An
  // explicit ?next= (deep-link/QR flows) still wins.
  const rawNext = safeNext(formData.get('next'));
  const next = accountType === 'vendor' && rawNext === '/' ? '/open-shop' : rawNext;
  // `ref=guest` — set by the guest-page CTA, carried through the form as a
  // hidden input — marks a sign-up made from an invitation (below).
  const guestHostRef = String(formData.get('ref') ?? '') === 'guest' ? 'guest' : '';
  // An account made FROM AN INVITATION (owner 2026-09-25): no You card,
  // straight back to the event. lib/signup-landing.ts.
  const fromEvent = accountType === 'customer' && isEventSignup({ ref: guestHostRef, next });
  // Couple referral rewards — a new account arriving via a shared ?refc=<code>
  // link. Carried through the form as a hidden input. Only couples can be
  // referred (referrals reward event planning); ignored for vendor signups.
  const referralCode = String(formData.get('refc') ?? '').trim();
  // Public Event Summary consent — couples only. Captured at signup per
  // CLAUDE.md decision-log rows 426 + 428 (2026-05-19) + the 8 RA 10173
  // safe-harbor guardrails. Vendors don't get this field (form hides it
  // via :has(); we double-check the account type here so a forged POST
  // can't write the column for a vendor row).
  const publicSummaryConsent =
    accountType === 'customer' && String(formData.get('public_summary_consent') ?? '') === 'yes';

  // First/last name from the signup screen (both optional). Persisted to
  // users.display_name so the dashboard can greet the couple by name and they
  // don't re-type it in create-event. (Mobile/wedding-date on the signup screen
  // are visual-template decoration only — no real inputs — so nothing else to
  // carry through here.)
  const firstName = String(formData.get('first_name') ?? '').trim();
  const lastName = String(formData.get('last_name') ?? '').trim();
  const displayName = [firstName, lastName].filter(Boolean).join(' ').slice(0, 200) || null;

  // 📝 The emailed link of a plan made before its account, answered on this same page (lib/pending-plan.server.ts).
  const planAnswer = formData.get('plan_answer');
  if (planAnswer === 'carry') {
    // "Have an account? Sign in" on an open plan: the server notes whose it is before the sign-in page.
    const carry = await noteCarry(await createClient());
    return redirect(`/login?next=${encodeURIComponent(safeNext(formData.get('next')))}${carry ? '&carry=1' : ''}`);
  }
  if (planAnswer) return answerPlanLink(planAnswer === 'yes');

  const supabase = await createClient();
  const existingUser = anonOnboardingEnabled() ? (await supabase.auth.getUser()).data.user : null;
  /*
    📝 A PLAN MADE BEFORE THE ACCOUNT, where an address must be proven: the EMAIL FIRST, the password after its link.
    Setting a password ends every open session of an account, so asking for it here closed the plan on the phone it was
    made on (29 Dec 2026), for good when the address had a typing mistake; and the admin API mails nothing, so the link
    the sign-in asked for never came. The address waits as pending (lib/pending-plan.ts) and the plan stays open.
  */
  const emailFirst = Boolean(existingUser?.is_anonymous) && isEmailVerificationRequired();

  if (!email || (!password && !emailFirst)) {
    return redirect(signupRetryPath('missing', next, accountType));
  }
  /*
    🔒 THE AGREEMENT IS A GATE, NOT A HINT — CTRL-B3 build 2.

    The checkbox on `/signup` carries `required`, which stops an ordinary
    browser and stops nothing else: this is a server action reached by an HTTP
    POST, so a form built by hand, a replayed request, or a browser with
    validation off all arrive here with the field simply absent. An unticked
    checkbox posts NOTHING AT ALL, which is exactly what those look like — so
    the one state meaning "they did not agree" must be refused here, or it is
    the state that lets everyone through.
  */
  if (!hasAgreedToTerms(formData.get(TERMS_FIELD))) {
    return redirect(signupRetryPath('terms_required', next, accountType));
  }
  if (!emailFirst && password.length < 8) {
    return redirect(signupRetryPath('password_too_short', next, accountType));
  }
  // Refuse a password already published in a breach. Only the first five
  // characters of its hash leave this process — see lib/leaked-password.ts.
  // Fails OPEN if the service is unreachable, on purpose.
  if (!emailFirst && (await isPasswordLeaked(password)).leaked) {
    return redirect(signupRetryPath('password_leaked', next, accountType));
  }

  if (await isEmailBlacklisted(email)) {
    return redirect(signupRetryPath('blacklisted', next, accountType));
  }

  if (emailFirst && existingUser) {
    const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    if (!(await verifyTurnstileToken(captchaTokenFromForm(formData), ip)).ok) return redirect(signupRetryPath('captcha', next, accountType));
    // Per address (whoever asks), per plan and per connection, kept in the database: nobody floods a stranger's mailbox.
    const limits = await Promise.all([
      enforceRateLimit('plan_link_email', email.toLowerCase(), { limit: 3, windowSecs: 15 * 60 }),
      enforceRateLimit('plan_link_email_day', email.toLowerCase(), { limit: 6, windowSecs: 24 * 60 * 60 }),
      enforceRateLimit('plan_link_plan_day', existingUser.id, { limit: 10, windowSecs: 24 * 60 * 60 }),
      ...(ip ? [enforceRateLimit('plan_link_ip', ip, { limit: 10, windowSecs: 15 * 60 })] : []),
    ]);
    if (limits.some((l) => !l.ok)) return redirect(signupRetryPath('too_many', next, accountType));
    let admin: ReturnType<typeof createAdminClient>;
    try {
      admin = createAdminClient();
    } catch {
      return redirect(signupRetryPath('server_config_error', next, accountType));
    }
    // The agreement and its date, on the day it was given — as every other door keeps them.
    const { error: termsError } = await saveOnceMore(() =>
      admin
        .from('users')
        .update({
          ...(displayName ? { display_name: displayName } : {}),
          ...(publicSummaryConsent ? { public_summary_consent_at: new Date().toISOString() } : {}),
          terms_accepted_at: new Date().toISOString(),
          terms_version: TERMS_VERSION,
        })
        .eq('user_id', existingUser.id)
        .select('user_id'),
    );
    if (termsError) return redirect(signupRetryPath('server_config_error', next, accountType));
    await recordSignupSource(existingUser.id);
    const { sent, refused } = await askPlanEmail(admin, { userId: existingUser.id, email, next: next === '/' ? '/dashboard' : next, refc: referralCode || undefined });
    if (refused) return redirect(signupRetryPath('email_refused', next, accountType));
    if (!sent) return redirect(signupRetryPath('link_not_sent', next, accountType));
    // Back to the plan itself, still open here: its first notice says where the link went (SecureAccountBanner).
    return redirect(next.startsWith('/dashboard') ? next : `/signup?sent=1&next=${encodeURIComponent(next)}`);
  }

  const appUrl = siteOrigin();

  // ── Anon-draft convert-in-place (flag-gated · 2026-06-20) ────────────────
  // If the visitor already has a Supabase NATIVE anonymous session (they
  // finished onboarding without an account and we minted one in
  // commitOnboardingWedding), DON'T signUp() — that would create a brand-new
  // uid and orphan the event they already saved. Instead attach this email +
  // password to the SAME anonymous uid via the admin API, flipping it to a
  // permanent, email-confirmed account. The event_members row already points at
  // this uid, so their plan is preserved with zero claim/merge. Anon-draft
  // users are always couples (they came through wedding onboarding), so we pin
  // account_type=customer here and overwrite the trigger's placeholder email on
  // their public.users row.
  // (Only where no address has to be proven — a local build. Everywhere else the branch above has answered.)
  if (anonOnboardingEnabled()) {
    if (existingUser?.is_anonymous) {
      let admin: ReturnType<typeof createAdminClient>;
      try {
        admin = createAdminClient();
      } catch {
        return redirect(
          signupRetryPath('server_config_error', next, accountType),
        );
      }
      const userId = existingUser.id;
      // 🔒 L3. `email_confirm: true` is the documented bypass for Supabase's
      // spam-foldering auth sender — see `lib/email-verification.ts`. Gated so
      // the owner can require real verification once Supabase Auth points at
      // Resend; OFF by default, so this is byte-identical to today.
      const { error: convertError } = await admin.auth.admin.updateUserById(userId, {
        email,
        password,
        ...(isEmailVerificationRequired() ? {} : { email_confirm: true }),
        user_metadata: { account_type: 'customer' },
      });
      if (convertError) {
        return redirect(
          signupRetryPath(convertError.message, next, accountType),
        );
      }
      // Overwrite the placeholder email on the public.users row the trigger
      // created at anon sign-in (account_type already 'customer'). Best-effort:
      // the auth account is already converted, so a failure here doesn't block
      // the user — it just leaves a stale placeholder email to reconcile.
      const { error: profileError } = await saveOnceMore(() =>
        admin
          .from('users')
          .update({
            email,
            account_type: 'customer',
            ...(displayName ? { display_name: displayName } : {}),
            ...(publicSummaryConsent
              ? { public_summary_consent_at: new Date().toISOString() }
              : {}),
            // The Terms gate above passed on this door too — record it, both halves.
            terms_accepted_at: new Date().toISOString(),
            terms_version: TERMS_VERSION,
          })
          .eq('user_id', userId)
          .select('user_id'),
      );
      if (profileError) {
        console.warn('[signup/convert] public.users email update failed:', profileError.message);
      }

      void sendEmail({
        to: email,
        subject: 'Your Setnayan plan is secured',
        text: [
          `Your Setnayan account is set — your wedding plan is now saved to it.`,
          ``,
          `Sign in any time, on any device:`,
          `${appUrl}/login`,
          ``,
          `Need help? ${appUrl}/help`,
          ``,
          `—`,
          `Set na 'yan.`,
        ].join('\n'),
      }).catch(() => {
        /* welcome email is best-effort */
      });

      // 🔒 SIGNING UP BINDS NO SEAT — see the note in the auto-confirmed branch
      // below. A seat is kept only from its own page.

      // Couple referral rewards — record the OPEN redemption if this couple
      // arrived via a shared ?refc= link. Best-effort (never throws); ANONYMOUS
      // convert is always a couple, so no account-type gate needed. Awaited so
      // the DB write lands before the redirect tears down the request.
      if (referralCode) {
        await applyReferralAtSignup(referralCode, userId);
      }
      await recordSignupSource(userId);
      // 🎯 Tell Meta an ad brought an account — only a Meta-ad arrival, web only, hashed (lib/meta-conversions.ts).
      await reportToMeta('account_made', { userId, email });
      // 👣 First-run step record: the draft is an account now (the same uid). After the response, never blocking.
      recordFirstRunStepAfter(existingUser, { step: 'signed_up' });

      // Honor the "stay signed in" checkbox before sending them to re-login as
      // their now-permanent self (a fresh login issues a token with
      // is_anonymous=false, the cleanest way to drop the anonymous claim).
      if (!remember) {
        const cookieStore = await cookies();
        downgradeSupabaseCookiesToSessionOnly(cookieStore);
      }
      return redirect(
        `/login?ready=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`,
      );
    }
  }

  const captchaToken = captchaTokenFromForm(formData);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`,
      // The trigger reads raw_user_meta_data->>'account_type' to pick the
      // public.account_type enum value for the new public.users row.
      // `signup_door` is read by the Supabase "Confirm signup" template
      // (supabase/templates/confirm-signup.html), which IS the welcome email
      // since 2026-11-07 (DECISION_LOG "ONE EMAIL AT SIGN-UP"). /signup is the
      // couple door; its `?as=vendor` form is a supplier's. JSON metadata —
      // no column, no migration.
      data: {
        account_type: accountType,
        signup_door: accountType === 'vendor' ? 'supplier' : 'couple',
      },
      // Empty token → {} → identical to the pre-captcha call.
      ...captchaOptions(captchaToken),
    },
  });

  if (error) {
    return redirect(
      signupRetryPath(error.message, next, accountType),
    );
  }

  // V1 work-around: Supabase's built-in email sender drops into spam folders
  // and free-tier rate limits are tight. Auto-confirm every new signup with
  // the admin API so the user can sign in immediately without waiting on a
  // confirmation link. The ONE email a new account gets is Supabase's own
  // "Confirm signup", whose template is the per-door welcome (owner
  // 2026-11-07, DECISION_LOG "ONE EMAIL AT SIGN-UP" ·
  // supabase/templates/confirm-signup.html). This action sends no welcome of
  // its own — two emails at one sign-up was the defect.
  // Real email-based verification returns when Supabase's SMTP is pointed at
  // Resend (separate dashboard config).
  let autoConfirmed = false;
  if (data.user?.id) {
    const userId = data.user.id;
    // 🎯 Which ad brought this account (first-touch cookie → signup_sources). Best-effort, never blocks.
    await recordSignupSource(userId);
    await reportToMeta('account_made', { userId, email });
    // 👣 First-run step record (lib/first-run-steps.ts). After the response, never blocking.
    recordFirstRunStepAfter(data.user, { step: 'signed_up' });
    try {
      const admin = createAdminClient();

      // 2026-05-30 perceived-signup-lag fix (CLAUDE.md decision-log
      // row · sibling to PRs #674 + #676 OAuth button + dashboard-root
      // skeleton). Owner's "Sequential Await Bottleneck (The Silent
      // Killer)" principle applied here: the side-effects of a
      // successful auth.signUp — admin updateUserById to flip
      // email_confirm, and the profile write (name · RA 10173 public
      // summary consent · Terms) — are INDEPENDENT. (A third, the Resend
      // welcome email, was removed 2026-11-07: Supabase's confirm email
      // is the welcome now.) None reads what another writes. Pre-fix they ran
      // serially, blocking the redirect for ~400-1400ms after
      // auth.signUp returned. Parallelize via Promise.allSettled so
      // the total wait collapses to the slowest single operation
      // (~600ms worst case · ~250ms typical).
      //
      // allSettled (not .all): a failure in one operation doesn't
      // cancel the other. Matches the existing per-operation
      // error semantics:
      //   • updateUserById is load-bearing for autoConfirmed (user
      //     can't sign in immediately if email_confirm didn't land);
      //   • consent write was already explicitly "non-blocking" per
      //     the 2026-05-19 RA 10173 lock — signup still completes if
      //     it fails.
      //
      // The consent IIFE keeps poll → update sequential WITHIN itself
      // (the DB-trigger race against public.users row creation hasn't
      // gone away · we still need to wait for the row before UPDATEing
      // its column). The IIFE itself runs in parallel with the
      // confirm flip.

      // 🪤 UNCONDITIONAL since 2026-09-25. This used to run only when a name or
      // the Stories consent was posted — and on 2026-09-22 both left /signup for
      // the You card, so every email sign-up since then skipped the one write
      // that records the Terms agreement below. The agreement is a fact about
      // EVERY account created here (the gate above passed), so it is written
      // every time; name and consent stay conditional inside the patch.
      const profilePromise = (async () => {
        // The DB trigger that creates public.users runs on a
        // separate connection from this admin write. If we race
        // the trigger the UPDATE hits zero rows and the write is
        // silently dropped (losing the name and, for opted-in
        // couples, the RA 10173 consent timestamp). Poll briefly
        // for the row to exist, then write name + consent together.
        for (let attempt = 0; attempt < 5; attempt++) {
          const { data: row } = await admin
            .from('users')
            .select('user_id')
            .eq('user_id', userId)
            .maybeSingle();
          if (row) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        const { error: profileErr } = await saveOnceMore(() =>
          admin
            .from('users')
            .update({
              ...(displayName ? { display_name: displayName } : {}),
              ...(publicSummaryConsent
                ? { public_summary_consent_at: new Date().toISOString() }
                : {}),
              // Unconditional: this point is only reached because the gate
              // above passed, so the agreement is a fact about every account
              // created here. Both columns together — a timestamp alone says
              // somebody clicked, not what they agreed to — and the CHECK on
              // `users` refuses one without the other.
              terms_accepted_at: new Date().toISOString(),
              terms_version: TERMS_VERSION,
            })
            .eq('user_id', userId)
            .select('user_id'),
        );
        if (profileErr) {
          console.warn(
            '[signup] profile (name/consent) update failed:',
            profileErr.message,
          );
        }
      })();

      const [updateResult, profileResult] = await Promise.allSettled([
        // 🔒 L3 — same gate as the conversion path above. BOTH doors, or the
        // one that is missed becomes the way in: a bypass on either door
        // confirms the address just as completely.
        isEmailVerificationRequired()
          ? Promise.resolve(null)
          : admin.auth.admin.updateUserById(userId, { email_confirm: true }),
        profilePromise,
      ]);

      // Per-operation observability (best-effort — none of these
      // block the redirect since allSettled never throws).
      if (updateResult.status === 'rejected') {
        console.warn('[signup] updateUserById failed:', updateResult.reason);
      }
      if (profileResult.status === 'rejected') {
        console.warn('[signup] profile (name/consent) IIFE threw:', profileResult.reason);
      }

      // updateUserById is the load-bearing operation for autoConfirmed —
      // if it failed, the user's email isn't confirmed yet and the
      // immediate-sign-in path would 401. Fall through to the legacy
      // "check your email" redirect branch.
      // With verification required nothing was confirmed, so this is never the sign-in-now path: the person is
      // sent to "check your email" instead of a login box that would refuse them.
      autoConfirmed = !isEmailVerificationRequired() && updateResult.status === 'fulfilled';
    } catch (err) {
      // Re-throw Next.js redirect/notFound control-flow errors so the caller
      // still navigates correctly. Anything else (admin env not configured,
      // createAdminClient throw, etc.) falls through to the legacy "check
      // your email" path so the user has a way forward.
      if (isRedirectError(err)) throw err;
    }
  }

  // Defensive cookie downgrade. signUp() may have set sb-* session cookies
  // when Supabase's email-confirm-required is off — honor the checkbox
  // before redirecting. When email-confirm is on (the more common config)
  // no session cookies were set and this is a no-op.
  //
  // ⚠ ORDERING (2026-07-21): this MUST run AFTER any session write, not before
  // the branches. The autoConfirmed path below now signs the user in, which
  // re-writes persistent sb-* cookies — downgrading first would be silently
  // undone and an unchecked "Stay signed in" would leak a persistent session.
  // Both branches call it themselves, immediately before their redirect.
  async function applyRememberChoice(): Promise<void> {
    if (remember) return;
    const cookieStore = await cookies();
    downgradeSupabaseCookiesToSessionOnly(cookieStore);
  }

  if (autoConfirmed) {
    if (data.user?.id) {
      // 🔒 SIGNING UP BINDS NO SEAT (2026-09-30 — the owner's own wedding). This
      // used to run `linkGuestSessionToUser`, binding whatever guest pass this
      // browser held to the brand-new account — on a shared phone, somebody
      // else's invitation. A sign-up FROM an invitation still ends up holding
      // it: its `next` is `/join/{id}/connect`, which asks "This invitation is
      // for <name>. Save it to <email>?" and binds only on Yes.

      // Couple referral rewards — record the OPEN redemption for a couple who
      // signed up via a shared ?refc= link. Couples only (referrals reward
      // event planning). Best-effort; awaited so the write lands pre-redirect.
      if (referralCode && accountType === 'customer') {
        await applyReferralAtSignup(referralCode, data.user.id);
      }
    }
    // 2026-07-21 — sign the new account IN instead of bouncing it to /login.
    // Pre-fix, an auto-confirmed signup redirected to /login?ready=<email>,
    // asking someone to retype the password they chose seconds earlier, at
    // peak intent, on a phone whose password manager had just closed. The
    // password is still in scope from the FormData read above, so this is a
    // direct sign-in, not a re-prompt.
    //
    // STRICTLY ADDITIVE: any sign-in failure falls through to the exact
    // /login?ready= redirect that shipped before, so this path is never worse
    // than today — only better when it succeeds.
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    await applyRememberChoice();
    if (!signInError) {
      // Couples meet the You card first (display name · @account name · formal
      // name · phone · photo), carrying `next`; vendors go straight to
      // /open-shop, whose step 3 asks the name. lib/signup-landing.ts decides.
      return redirect(signupLanding({ accountType, next, fromEvent }));
    }
    return redirect(
      `/login?ready=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`,
    );
  }
  await applyRememberChoice();
  return redirect(
    `/login?check_email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`,
  );
}
