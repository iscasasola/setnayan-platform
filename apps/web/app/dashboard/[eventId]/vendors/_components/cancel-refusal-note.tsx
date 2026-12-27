import Link from 'next/link';
import { actionButtonClass } from '@/components/action-button-class';
import type { CancelRefusal } from '@/lib/booking-cancel-refusal';
import { routes } from '@/lib/routes';
import { DisputeLinkButton } from './cancel-booking-button';
import { ContactShortlistVendorButton } from './contact-shortlist-vendor-button';

/** Stands where a take-back button is not offered: why, and the way on. */
export function CancelRefusalNote({ eventId, vendorId, refusal }: { eventId: string; vendorId: string; refusal: CancelRefusal }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink/70">{refusal.message}</p>
      {refusal.way === 'answer' ? (
        <ContactShortlistVendorButton eventId={eventId} vendorId={vendorId} openOnly label="Open chat" pendingLabel="Opening…" className={actionButtonClass('neutral', { quiet: true })} />
      ) : null}
      {refusal.way === 'dispute' || refusal.way === 'answer' ? <DisputeLinkButton eventId={eventId} vendorId={vendorId} /> : null}
      {refusal.way === 'package' && refusal.packageBookingId ? (
        <Link href={routes.dashboard.vendors.packages.detail(eventId, refusal.packageBookingId)} className={actionButtonClass('neutral', { quiet: true })}>
          <span className="lbl">See the package</span>
        </Link>
      ) : null}
      {refusal.way === 'budget' ? (
        <Link href={routes.dashboard.budget(eventId)} className={actionButtonClass('neutral', { quiet: true })}>
          <span className="lbl">Open Budget</span>
        </Link>
      ) : null}
    </div>
  );
}
