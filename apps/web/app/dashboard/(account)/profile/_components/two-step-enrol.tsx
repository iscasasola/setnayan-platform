'use client';

/**
 * P2 · P2k — "Add Setnayan to your authenticator" (plan #8879 § 3.4). The body of the enrol sheet.
 *
 * Phone first: Open authenticator app (the `otpauth://` link) and Copy key, then the QR for scanning from another
 * device. On a wide screen the QR leads. Then the six digits, which send themselves at the sixth, and the one line
 * the drawing puts above the button: "Your other devices will sign out" (Supabase signs them out when a new factor
 * is verified).
 */
import { useId, useState } from 'react';
import { Copy, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react';
import { CodeBoxes } from '@/app/_components/auth/code-boxes';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { useToast } from '@/app/_components/toast/toast-provider';
import type { Enrolment } from '@/lib/auth/two-step-client';
import { codeWords, groupKey, isSixDigits, TWO_STEP_WORDS as W, type CodeOutcome } from '@/lib/auth/two-step-words';

export function TwoStepEnrol({
  titleId,
  enrolment,
  onVerify,
  onRetry,
  submitLabel = W.turnOn,
}: {
  titleId: string;
  /** `null` while it starts; `'failed'` when Supabase would not start it. */
  enrolment: Enrolment | null | 'failed';
  onVerify: (code: string) => Promise<CodeOutcome>;
  onRetry: () => void;
  /** "Turn on" for the first authenticator; "Add it" for another one. */
  submitLabel?: string;
}) {
  const ids = useId();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [outcome, setOutcome] = useState<Exclude<CodeOutcome, 'ok'> | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(digits: string) {
    if (busy || !isSixDigits(digits) || !enrolment || enrolment === 'failed') return;
    setBusy(true);
    setOutcome(null);
    const r = await onVerify(digits);
    setBusy(false);
    if (r !== 'ok') setOutcome(r);
  }

  return (
    <div className="space-y-sn-4 p-sn-4" data-two-step-enrol="">
      <div>
        <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
          {W.enrolTitle}
        </h2>
        <p className="mt-sn-1 text-sn-md text-ink/70">{W.enrolLead}</p>
      </div>

      {enrolment === 'failed' ? (
        <div className="space-y-sn-3">
          <p role="alert" className="text-sn-md text-danger-700">
            {W.enrolFailed}
          </p>
          <ActionButton type="button" tone="neutral" icon={ShieldCheck} label="Try again" onClick={onRetry} />
        </div>
      ) : enrolment === null ? (
        <div className="space-y-sn-3" aria-busy="true">
          <Sk className="h-11 w-full rounded-full" />
          <Sk className="h-12 w-full rounded-md" />
          <Sk className="h-20 w-20 rounded-md lg:h-40 lg:w-40" />
        </div>
      ) : (
        <div className="flex flex-col gap-sn-3">
          <a
            href={enrolment.uri}
            className={actionButtonClass('neutral', { extra: 'w-full justify-center' })}
            aria-label={W.openApp}
            data-two-step-open-app=""
          >
            <Smartphone aria-hidden="true" strokeWidth={1.9} />
            <span className="lbl">{W.openApp}</span>
          </a>
          <div className="flex items-center justify-between gap-sn-3 rounded-md border border-ink/15 px-sn-3 py-sn-2">
            <span className="min-w-0">
              <small className="block text-sn-sm text-ink/60">{W.typeKey}</small>
              <code className="break-all font-mono text-sn-base text-ink" data-two-step-key="">
                {groupKey(enrolment.secret)}
              </code>
            </span>
            <ActionButton
              type="button"
              tone="neutral"
              icon={Copy}
              label={W.copy}
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(enrolment.secret)
                  .then(() => toast.success(W.copied))
                  .catch(() => toast.error("Couldn't copy. Select the key and copy it."));
              }}
            />
          </div>
          {/* On a wide screen the QR leads (§ 3.4); on a phone it is for scanning from another device. */}
          <figure className="flex items-center gap-sn-3 lg:order-first lg:flex-col">
            <span className="qr-slot block shrink-0 rounded-md bg-frame p-sn-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase's QR is an inline SVG data URL, nothing to optimise */}
              <img src={enrolment.qrSvg} alt="QR code to add Setnayan to an authenticator app" className="h-20 w-20 lg:h-40 lg:w-40" />
            </span>
            <figcaption className="text-sn-sm text-ink/60">{W.scanHere}</figcaption>
          </figure>
        </div>
      )}

      {enrolment && enrolment !== 'failed' ? (
        <form
          className="space-y-sn-3 border-t border-ink/10 pt-sn-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(code);
          }}
        >
          <div>
            <label htmlFor={`${ids}-code`} className="block text-sn-md font-medium text-ink">
              {W.enterCode}
            </label>
            <p className="text-sn-sm text-ink/60">{W.enterCodeLead}</p>
          </div>
          <CodeBoxes
            id={`${ids}-code`}
            label={W.enterCode}
            value={code}
            onChange={(v) => {
              setCode(v);
              if (outcome) setOutcome(null);
            }}
            onComplete={(v) => void send(v)}
            invalid={outcome === 'wrong'}
            disabled={busy}
            describedBy={outcome ? `${ids}-said` : undefined}
          />
          {outcome ? (
            <p role="alert" id={`${ids}-said`} className="text-sn-md text-danger-700" data-code-says={outcome}>
              {codeWords(outcome)}
            </p>
          ) : null}
          <p className="flex items-center gap-sn-2 text-sn-sm text-warn-700">
            <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.9} />
            {W.othersSignOut}
          </p>
          <ActionButton
            type="submit"
            tone="brand"
            main
            icon={ShieldCheck}
            label={submitLabel}
            waiting={!isSixDigits(code)}
            busy={busy ? W.checking : null}
            className="w-full"
          />
        </form>
      ) : null}
    </div>
  );
}
