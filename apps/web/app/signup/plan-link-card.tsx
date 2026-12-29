import Link from 'next/link';
import { cookies } from 'next/headers';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { actionButtonClass } from '@/components/action-button-class';
import { SubmitButton } from '@/app/_components/submit-button';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLAN_LINK_COOKIE, PLAN_LINK_WORDS } from '@/lib/pending-plan';
import { planInWords, readPlanLink } from '@/lib/pending-plan.server';
import { answerPlanLink } from './plan-answer';

/**
 * `/signup?plan=open` — the emailed link of a plan made before its account. It names the plan, says what a Yes does,
 * and waits: a mail scanner opens links too, so opening this page changes nothing. The reader may be a stranger whose
 * address was mistyped; "This isn't mine" is as near as "Yes".
 */
export async function PlanLinkCard({ answer }: { answer: string | null }) {
  const admin = createAdminClient();
  const token = (await cookies()).get(PLAN_LINK_COOKIE)?.value;
  const link = answer === 'refused' ? null : await readPlanLink(admin, token);
  const [plan, here] = link ? await Promise.all([planInWords(admin, link.user.id), getCurrentUser()]) : [null, null];
  const said =
    answer === 'refused'
      ? PLAN_LINK_WORDS.refused
      : answer === 'held'
        ? PLAN_LINK_WORDS.held
        : answer === 'failed' && link
          ? 'That didn’t save. Your plan is untouched. Please try again.'
          : link
            ? null
            : PLAN_LINK_WORDS.gone;
  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <div className="home-reskin-ov sn-signin-simple sn-signin-scene">
        <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }} data-plan-link={link && answer !== 'held' ? 'ask' : 'said'}>
          <div className="hr-si-head">
            <FormingMark />
            <h1 className="hr-ov-title">{link && answer !== 'held' ? PLAN_LINK_WORDS.title : 'Your plan'}</h1>
          </div>
          {said ? (
            <p role={answer === 'failed' ? 'alert' : 'status'} className="hr-si-banner">
              {said}
            </p>
          ) : null}
          {link && answer !== 'held' ? (
            <>
              <p className="hr-si-banner">
                <span className="hr-si-banner-em">{plan?.name ?? 'Your plan'}</span>
                {plan?.when ? ` · ${plan.when}` : ''}
              </p>
              <p className="hr-si-hint">
                {PLAN_LINK_WORDS.becomes} {link.pending.email}. {here?.id === link.user.id ? '' : PLAN_LINK_WORDS.elsewhere}
              </p>
              {(['yes', 'no'] as const).map((a) => (
                <form key={a} action={answerPlanLink} className="hr-si-form">
                  <input type="hidden" name="plan_answer" value={a} />
                  <SubmitButton className={actionButtonClass('brand', { main: a === 'yes', quiet: a === 'no', extra: 'w-full justify-center' })} overlay={false} pendingLabel="One moment…">
                    {PLAN_LINK_WORDS[a]}
                  </SubmitButton>
                </form>
              ))}
            </>
          ) : (
            <div className="hr-si-foot">
              <Link href="/login" className="hr-si-link">
                Sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
