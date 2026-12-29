'use client';

/**
 * The /login/code card: the SAME sign-in card shell as /login (`SignInCardModal`: the greige dim over the
 * celebration photo, the terracotta card) holding the code step, so the step looks the same whether the card turned
 * into it in place or a redirect brought the person here. No ✕: the step is the way through (P4 draws none).
 */
import { LogIn, ShieldCheck, X } from 'lucide-react';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { ActionButton } from '@/components/action-button';
import { TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';
import { routes } from '@/lib/routes';
import { PLAN_SAVED_PARAM } from '@/lib/pending-plan';
import { CodeStep } from '../_components/code-step';
import '@/app/_components/home/home-reskin.css';

export function CodeStepCard({
  mode,
  next,
  unread = false,
  setupHref,
  signInHref,
}: {
  mode: 'code' | 'setup' | 'signed-out';
  next: string;
  unread?: boolean;
  setupHref: string;
  /** `signed-out`: the sign-in page, keeping `next`. */
  signInHref?: string;
}) {
  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <div className="home-reskin-ov sn-signin-simple sn-signin-scene" data-login-code={mode}>
        <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }}>
          {mode === 'code' ? (
            // A whole-page load: the new `aal2` cookie is read by the next page's server render.
            <CodeStep pageHeading unread={unread} planWaits={next.includes(`${PLAN_SAVED_PARAM}=1`)} onDone={() => window.location.assign(next)} />
          ) : mode === 'signed-out' ? (
            <>
              <div className="hr-si-head">
                <FormingMark />
                <h1 className="hr-ov-title">{W.checkSignedOutTitle}</h1>
              </div>
              <p className="hr-ov-sub text-center">{W.checkSignedOutLead}</p>
              <ActionButton
                href={signInHref ?? routes.login()}
                tone="brand"
                main
                icon={LogIn}
                label={W.signInAgain}
                className="w-full"
              />
            </>
          ) : (
            <>
              <div className="hr-si-head">
                <FormingMark />
                <h1 className="hr-ov-title">{W.setupTitle}</h1>
              </div>
              <p className="hr-ov-sub text-center">{W.setupLead}</p>
              <p className="hr-ov-sub text-center">{W.whichApp}</p>
              <ActionButton
                href={setupHref}
                tone="brand"
                main
                icon={ShieldCheck}
                label={W.setupButton}
                className="w-full"
              />
              {/* An admin page opens only with the code: no way past it, so no button that would lead back here. */}
              {next.startsWith('/admin') ? null : <ActionButton href={next} tone="neutral" quiet icon={X} label={W.notNow} className="w-full" />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
