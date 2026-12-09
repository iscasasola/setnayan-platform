'use client';

/**
 * "Enter your code" before Remove or New codes (plan #8879 § 3.6): Supabase asks for an `aal2` session for both, so a
 * session that signed in with a password alone types one code here first. Same six boxes, same words.
 */
import { useId, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { CodeBoxes } from '@/app/_components/auth/code-boxes';
import { ActionButton } from '@/components/action-button';
import { codeWords, isSixDigits, TWO_STEP_WORDS as W, type CodeOutcome } from '@/lib/auth/two-step-words';

export function TwoStepConfirm({
  titleId,
  lead,
  onVerify,
}: {
  titleId: string;
  lead: string;
  onVerify: (code: string) => Promise<CodeOutcome>;
}) {
  const ids = useId();
  const [code, setCode] = useState('');
  const [outcome, setOutcome] = useState<Exclude<CodeOutcome, 'ok'> | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(digits: string) {
    if (busy || !isSixDigits(digits)) return;
    setBusy(true);
    setOutcome(null);
    const r = await onVerify(digits);
    setBusy(false);
    if (r !== 'ok') setOutcome(r);
  }

  return (
    <form
      className="space-y-sn-4 p-sn-4"
      data-two-step-confirm=""
      onSubmit={(e) => {
        e.preventDefault();
        void send(code);
      }}
    >
      <div>
        <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
          {W.confirmTitle}
        </h2>
        <p className="mt-sn-1 text-sn-md text-ink/70">{lead}</p>
      </div>
      <CodeBoxes
        id={`${ids}-code`}
        label={W.confirmTitle}
        value={code}
        onChange={(v) => {
          setCode(v);
          if (outcome) setOutcome(null);
        }}
        onComplete={(v) => void send(v)}
        invalid={outcome === 'wrong'}
        disabled={busy}
        autoFocus
        describedBy={outcome ? `${ids}-said` : undefined}
      />
      {outcome ? (
        <p role="alert" id={`${ids}-said`} className="text-sn-md text-danger-700" data-code-says={outcome}>
          {codeWords(outcome)}
        </p>
      ) : null}
      <ActionButton
        type="submit"
        tone="brand"
        main
        icon={ShieldCheck}
        label={W.continue}
        waiting={!isSixDigits(code)}
        busy={busy ? W.checking : null}
        className="w-full"
      />
    </form>
  );
}
