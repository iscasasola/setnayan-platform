import { Check } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button-class';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { bookingReport } from '@/lib/booking-report.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { coupleConfirmReceived } from '../actions';
import { SomethingMissing } from './something-missing';

/**
 * The hosts and their coordinator read the same words. Where their report stands, on the review page and on the supplier's page (each has already proven they are on the
 * event). It says Setnayan has a report only when one was read; a report that never reached them can be sent from here.
 */
export async function ReportedProblem({ eventId, vendorId, vendorName }: { eventId: string; vendorId: string; vendorName: string }) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('event_vendors')
    .select('marketplace_vendor_id, completion_resolved_at')
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();
  if (error) logQueryError('ReportedProblem', error, { event_id: eventId, vendor_id: vendorId }, 'graceful_degrade');
  const booking = data as { marketplace_vendor_id: string | null; completion_resolved_at: string | null } | null;
  const shop = booking?.marketplace_vendor_id ?? null;
  const read = booking && shop ? await bookingReport(admin, { eventId, eventVendorId: vendorId, vendorProfileId: shop }) : null;

  if (!booking || (read && !read.ok)) {
    return <p className="mt-1.5 max-w-prose text-sn-md text-ink/70">We couldn&rsquo;t read where the report stands just now. Reload in a moment.</p>;
  }
  if (booking.completion_resolved_at) {
    return (
      <p className="mt-1.5 max-w-prose text-sn-md text-ink/70" data-report-stands="decided">
        Setnayan looked at the report and agreed with it. No review of {vendorName} will be asked for.
      </p>
    );
  }
  const report = read?.report ?? null;
  const stands = !shop ? 'yours' : !report ? 'unsent' : report.status === 'open' ? 'open' : 'settled';
  return (
    <div data-report-stands={stands}>
      <p className="mt-1.5 max-w-prose text-sn-md text-ink/70">
        {stands === 'open'
          ? `${vendorName} and Setnayan have the report. The review is on hold until this is sorted out.`
          : stands === 'settled'
            ? 'Setnayan has answered the report. The review is on hold until you say it’s sorted.'
            : stands === 'unsent'
              ? `Something was missing from ${vendorName}, but Setnayan doesn’t have a report about it. The review is on hold.`
              : `Something was missing from ${vendorName}. The review is on hold until this is sorted out.`}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StayForm door="vendorReview.coupleConfirmReceived" action={coupleConfirmReceived}>
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="vendor_id" value={vendorId} />
          <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Saving…">
            <Check aria-hidden strokeWidth={1.75} />
            <span className="lbl">It&rsquo;s sorted. I got everything</span>
          </SubmitButton>
        </StayForm>
        {stands === 'unsent' ? <SomethingMissing eventId={eventId} vendorId={vendorId} vendorName={vendorName} label="Send it to Setnayan" /> : null}
      </div>
      {stands === 'open' ? <p className="mt-2 text-sn-sm text-ink/70">Saying it&rsquo;s sorted closes the report and opens the review.</p> : null}
    </div>
  );
}

/** After "It's sorted", while a report about this booking is still open: said for as long as it is true, never "all closed". */
export async function ReportStillOpen({ eventId, vendorId, vendorName }: { eventId: string; vendorId: string; vendorName: string }) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('event_vendors')
    .select('marketplace_vendor_id, completion_disputed_at')
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .not('completion_disputed_at', 'is', null)
    .maybeSingle();
  if (error) logQueryError('ReportStillOpen', error, { event_id: eventId, vendor_id: vendorId }, 'graceful_degrade');
  const shop = (data as { marketplace_vendor_id: string | null } | null)?.marketplace_vendor_id;
  if (!shop) return null;
  const { report } = await bookingReport(admin, { eventId, eventVendorId: vendorId, vendorProfileId: shop });
  if (report?.status !== 'open') return null;
  return (
    <p role="status" className="mt-1.5 max-w-prose text-sn-md text-ink/70" data-report-stands="still-open">
      {vendorName} was told. The report is still open with Setnayan, and they close it.
    </p>
  );
}
