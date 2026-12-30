'use client';

import { useId, useState } from 'react';
import { CircleHelp, Send } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { REPORT_IS_READ_BY, REPORT_KINDS, REPORT_WORDS_MAX, type ReportKind } from '@/lib/booking-report';
import { coupleReportNonDelivery } from '../actions';

/** "Something’s missing": what happened first (nothing is chosen for them), then their own words, then who reads them. */
export function SomethingMissing({ eventId, vendorId, vendorName, label = 'Something’s missing' }: { eventId: string; vendorId: string; vendorName: string; label?: string }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind | null>(null);
  return (
    <>
      <ActionButton tone="neutral" icon={<CircleHelp aria-hidden strokeWidth={1.75} />} label={label} onClick={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} title="Report a problem">
        <div className="space-y-4 px-5 pb-6 pt-4">
          <h2 id={titleId} className="text-sn-lg font-semibold text-ink">
            What happened with {vendorName}?
          </h2>
          <StayForm door="vendorReview.coupleReportNonDelivery" action={coupleReportNonDelivery} resetOnSaved={false} onSaved={() => setOpen(false)} className="space-y-4">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="vendor_id" value={vendorId} />
            <fieldset>
              <legend className="sr-only">What happened</legend>
              {REPORT_KINDS.map((k) => (
                <label key={k.value} className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-ink/10 py-2 text-sn-md text-ink first-of-type:border-t-0">
                  <input type="radio" name="what" value={k.value} required checked={kind === k.value} onChange={() => setKind(k.value)} className="h-5 w-5 shrink-0 accent-mulberry" />
                  {k.label}
                </label>
              ))}
            </fieldset>
            <label className="block space-y-1.5">
              <span className="text-sn-sm font-medium text-ink">Tell them more (optional)</span>
              <textarea name="words" rows={4} maxLength={REPORT_WORDS_MAX} className="input-field h-28 w-full py-2" />
            </label>
            <p className="text-sn-sm leading-snug text-ink/70" data-report-is-read-by="">
              {REPORT_IS_READ_BY}
            </p>
            <SubmitButton className="button-primary inline-flex min-h-11 w-full items-center justify-center gap-2" pendingLabel="Sending…">
              <Send aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Send report
            </SubmitButton>
          </StayForm>
        </div>
      </Sheet>
    </>
  );
}
