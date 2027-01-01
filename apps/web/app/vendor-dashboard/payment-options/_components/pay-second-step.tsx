'use client';

import { useEffect, useRef } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';

/** What this sign-in still owes before it may change how clients pay the shop, and the door that comes back here. */
export type SecondStep = { kind: 'code' | 'setup'; href: string };

/** 🔐 Said before the form: why a code, what is needed for it, and what a lost phone means. */
export function PaySecondStep({ kind, href, onNotNow }: SecondStep & { onNotNow?: () => void }) {
  // It takes the place of the button that was pressed, lower on the page: brought into view, or the press seems to do nothing.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A block, never a bare arrow: newer browsers hand back a promise here, and React would call it on the way out.
    box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, []);
  return (
    <div ref={box} className="scroll-mt-24 space-y-3 border-t border-[color:var(--m-line)] pt-4" data-pay-second-step={kind}>
      <h3 className="text-sn-xl font-semibold text-ink">{W.payTitle}</h3>
      <p className="text-sm text-ink/70">{W.payLead}</p>
      {kind === 'setup' ? (
        <>
          <p className="text-sm text-ink/70">{W.whichApp}</p>
          <p className="text-sm text-ink/70">{W.onlyPhone}</p>
        </>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton tone="brand" main icon={ShieldCheck} href={href} label={kind === 'setup' ? W.setupButton : W.codeTitle} />
        <ActionButton tone="neutral" quiet icon={X} label={W.notNow} onClick={onNotNow} />
      </div>
      <p className="text-sn-md text-[color:var(--m-slate-2)]">{W.payBack}</p>
    </div>
  );
}
