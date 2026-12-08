'use client';

/**
 * The /login/code card: the SAME sign-in card shell as /login (`SignInCardModal`: the greige dim over the
 * celebration photo, the terracotta card) holding the code step, so the step looks the same whether the card turned
 * into it in place or a redirect brought the person here. No ✕: the step is the way through (P4 draws none).
 */
import { ShieldCheck } from 'lucide-react';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { ActionButton } from '@/components/action-button';
import { TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';
import { CodeStep } from '../_components/code-step';
import '@/app/_components/home/home-reskin.css';

export function CodeStepCard({
  mode,
  next,
  unread = false,
  setupHref,
}: {
  mode: 'code' | 'setup';
  next: string;
  unread?: boolean;
  setupHref: string;
}) {
  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <div className="home-reskin-ov sn-signin-simple sn-signin-scene" data-login-code={mode}>
        <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }}>
          {mode === 'code' ? (
            // A whole-page load: the new `aal2` cookie is read by the next page's server render.
            <CodeStep unread={unread} onDone={() => window.location.assign(next)} />
          ) : (
            <>
              <div className="hr-si-head">
                <FormingMark />
                <h1 className="hr-ov-title">{W.setupTitle}</h1>
              </div>
              <p className="hr-ov-sub text-center">{W.setupLead}</p>
              <ActionButton
                href={setupHref}
                tone="brand"
                main
                icon={ShieldCheck}
                label={W.setupButton}
                className="w-full"
              />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
