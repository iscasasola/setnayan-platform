'use client';

import { useId, useState } from 'react';
import { CircleHelp, Send } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { Sheet } from '@/app/_components/sheet';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { REPORT_IS_READ_BY, REPORT_KINDS, REPORT_WORDS_MAX, type ReportKind } from '@/lib/booking-report';
import { coupleReportNonDelivery } from '../actions';

/** "Something’s missing": what happened first (nothing is chosen for them), then their own words, then who reads them. */
export function SomethingMissing({ eventId, vendorId, vendorName, label = 'Something’s missing' }: { eventId: string; vendorId: string; vendorName: string; label?: string }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState('');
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
            {/* Sent as typed, also while the box is still open. */}
            <input type="hidden" name="words" value={words} />
            <FormRows width="auto">
              <TypedRow name="Tell them more" value={words} empty="Optional" long boxed counts countsAt="name" maxLength={REPORT_WORDS_MAX} onType={setWords} onKeep={(t) => setWords(t)} />
            </FormRows>
            <p className="text-sn-sm leading-snug text-ink/70" data-report-is-read-by="">
              {REPORT_IS_READ_BY}
            </p>
            <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Sending…">
              <Send aria-hidden strokeWidth={1.75} />
              <span className="lbl">Send report</span>
            </SubmitButton>
          </StayForm>
        </div>
      </Sheet>
    </>
  );
}
