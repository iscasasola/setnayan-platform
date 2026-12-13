'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { InfoTip } from '@/app/_components/info-tip';
import { ActionButton } from '@/components/action-button';
import { TERMS_FIELD, TERMS_SAVE_FAILED_MESSAGE, TERMS_VERSION } from '@/lib/terms-agreement';
import { acceptTermsNow, type TermsAgreementResult } from './actions';
import { sendFirstRunStep } from '@/app/_components/first-run-beacon';

/**
 * 🔁 THE ONE-TIME TERMS RE-ASK (owner 2026-10-25, verbatim "Yes" to: *"after the no-refunds change, should everyone
 * re-agree to the Terms once on next login?"*). Who sees it is `needsTermsAgreement` (`lib/terms-agreement.ts`); the
 * couple, supplier and admin layouts mount it — and ONLY they do: a guest is not an account, so no guest page
 * (`app/[slug]/**`, `/invite/*`) ever mounts it (`lib/terms-reaccept.test.ts`).
 *
 *   · ONE sheet over the page (the house `Sheet` + `OverlayBackdrop`), never a redirect — a redirect can loop, and the
 *     page stays drawn underneath, so it is never a blank screen.
 *   · Title + one short line; the detail sits in the ⓘ. A link to /terms (outside every layout that mounts this, so
 *     the Terms can always be read). ONE "I agree".
 *   · 🔒 AFFIRMATIVE. The agreement is built INSIDE the press handler — nothing on the page pre-sets it, no hidden
 *     field, no pre-ticked box. The server action fails closed without it.
 *   · A failed save is SAID, with Retry, and the sheet stays. It closes only on a save that came back ok.
 *   · Closing it (×, Back, Esc, the dimmed space) puts it away for this visit only; it returns on the next one until
 *     they agree. It never traps anyone on a page they cannot leave.
 *   · 🔁 "THIS VISIT" MEANS THE BROWSER SESSION, NOT THE PAGE (walk 13 Nov 2026, F-W1-10). The closed state used to live
 *     only in this component, so every page load drew the sheet again over every screen. Closing it now writes
 *     `TERMS_SHEET_CLOSED_KEY` (this version) to sessionStorage, read on mount; a new visit (a new tab / session) asks
 *     again. "I agree" is the server's record (`users.terms_version`, re-read by every layout), so it ends the ask for
 *     good — no storage involved.
 */
export const TERMS_SHEET_CLOSED_KEY = 'sn_terms_sheet_closed';

function closedThisVisit(): boolean {
  try {
    return window.sessionStorage.getItem(TERMS_SHEET_CLOSED_KEY) === TERMS_VERSION;
  } catch {
    return false;
  }
}

/**
 * 🧭 `neverAgreed` (guided first login, drawing `guided_first_login_2026-12-07` § Terms): a brand-new account that
 * skipped the tick at sign-up has never agreed to anything, so it is not told the Terms "have changed". It reads
 * "One quick thing · Agree to the Terms to start." and the no-refund line moves into the ⓘ. Everything else — the
 * one affirmative "I agree", Retry, close-for-this-visit — is the same sheet. The run waits under it: it is not a
 * counted step.
 */
export function TermsReacceptSheet({ neverAgreed = false }: { neverAgreed?: boolean } = {}) {
  const titleId = useId();
  // Opened on mount, never in the initial state: the server render has no sessionStorage, and opening first then
  // closing would flash a sheet the person already closed this visit.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!closedThisVisit()) {
      setOpen(true);
      // 👣 First-run step record (lib/first-run-steps.ts): a fire-and-forget beacon, never in the sheet's way.
      sendFirstRunStep({ step: 'terms_sheet_seen' });
    }
  }, []);
  const close = () => {
    setOpen(false);
    try {
      window.sessionStorage.setItem(TERMS_SHEET_CLOSED_KEY, TERMS_VERSION);
    } catch {
      // Storage refused (private mode): it closes for this page, as before.
    }
  };
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function agree() {
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set(TERMS_FIELD, 'yes');
      let res: TermsAgreementResult;
      try {
        res = await acceptTermsNow(fd);
      } catch {
        res = { ok: false, message: TERMS_SAVE_FAILED_MESSAGE };
      }
      if (res.ok) {
        setOpen(false);
      } else {
        setError(res.message);
      }
    });
  }

  return (
    <Sheet open={open} onClose={close} labelledById={titleId} rise>
      <div className="px-5 pb-4 pt-7" data-terms-reaccept="">
        <InfoTip
          label={neverAgreed ? 'One quick thing' : 'Our Terms have changed'}
          labelAs="h2"
          labelId={titleId}
          labelClassName="font-serif text-2xl leading-tight text-ink"
          align="start"
        >
          {neverAgreed ? <>What you buy from Setnayan is not refunded. </> : <>From 23 October 2026. </>}
          If you paid for a service and can&rsquo;t use it, we turn what you paid into Papic credits for your event.
          Supplier bookings keep each supplier&rsquo;s own terms.
        </InfoTip>
        <p className="mt-2 text-base text-ink/70">
          {neverAgreed ? 'Agree to the Terms to start.' : 'What you buy from Setnayan is no longer refunded.'}
        </p>
        <Link
          href="/terms"
          className="mt-3 inline-flex min-h-[44px] items-center text-sm font-medium text-link underline underline-offset-2"
        >
          Read the Terms
        </Link>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-[rgb(var(--color-danger))]">
            {error}
          </p>
        ) : null}
        <div className="mt-5 [&>.ab]:w-full [&>.ab]:justify-center">
          <ActionButton
            tone="brand"
            main
            icon={Check}
            label={pending ? 'Saving…' : error ? 'Retry' : 'I agree'}
            name={error && !pending ? 'Retry — I agree to the Terms' : undefined}
            waiting={pending}
            onClick={agree}
            data-testid="terms-reaccept-agree"
          />
        </div>
      </div>
    </Sheet>
  );
}
