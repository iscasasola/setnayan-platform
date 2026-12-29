'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { applyReferralAtSignup } from '@/lib/referral-signup.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { recordFirstRunStepAfter } from '@/lib/first-run-steps.server';
import { reportToMeta } from '@/lib/meta-conversions.server';
import { revokeAllSessions } from '@/lib/force-logout';
import { safeNext } from '@/lib/auth';
import { noteCarry } from '@/lib/carry-my-plan.server';
import { PLAN_LINK_COOKIE } from '@/lib/pending-plan';
import { confirmPlanLink, planInWords, refusePlanLink } from '@/lib/pending-plan.server';

/**
 * "Yes, it's mine" / "This isn't mine" on `/signup?plan=open`. Opening the link did nothing; this press does.
 *
 * An action of its own, not a branch of `signUp`: nobody signs up here. The Terms were agreed to and the bot check
 * passed when the address was given; what lets this press through is the secret in the cookie, and nothing in the form.
 */
export async function answerPlanLink(formData: FormData): Promise<never> {
  const answer = formData.get('plan_answer');
  // Neither of the two: nothing is confirmed and nothing is refused.
  if (answer !== 'yes' && answer !== 'no') return redirect('/signup?plan=open');
  const jar = await cookies();
  const token = jar.get(PLAN_LINK_COOKIE)?.value;
  const admin = createAdminClient();
  const back = (state: string) => {
    // Kept only for a press that failed and can be made again.
    if (state !== 'failed') jar.set(PLAN_LINK_COOKIE, '', { path: '/signup', maxAge: 0 });
    return redirect(`/signup?plan=open&answer=${state}`);
  };
  if (answer === 'no') {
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

/**
 * "Have an account? Sign in" on "Secure my plan": the server notes whose plan is open here (never the form's word),
 * then the sign-in page. Without a plan here it is the plain way to that page.
 */
export async function signInWithMyPlan(formData: FormData): Promise<never> {
  const carry = await noteCarry(await createClient());
  return redirect(`/login?next=${encodeURIComponent(safeNext(formData.get('next')))}${carry ? '&carry=1' : ''}`);
}
