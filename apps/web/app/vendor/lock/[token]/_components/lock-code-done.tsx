/**
 * A Booked (Locked) QR that is no longer waiting — the shipped terminal block, moved here unchanged so the way-in lab
 * (`/dev/gown-maker-lab?view=wayin&fx=lock-used`, drawing gown_maker_way_in_2026-12-03 C5) draws the same thing the page
 * does. Used: "Already locked in" (her own claim links back to her suppliers). Cancelled: "no longer valid".
 */
import { CheckCircle2, Store } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { TEMPLATE_SUBLINE } from '@/app/_components/template-rows';

export function LockCodeDone({ claimed, shopName, ownEventId }: { claimed: boolean; shopName: string; ownEventId: string | null }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6 text-center" data-lock-done={claimed ? 'claimed' : 'cancelled'}>
      <CheckCircle2 aria-hidden className="mx-auto h-10 w-10" style={{ color: 'rgb(var(--color-ok))' }} strokeWidth={1.5} />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{claimed ? 'Already locked in' : 'This QR is no longer valid'}</h1>
      <p className={`mt-2 ${TEMPLATE_SUBLINE}`}>
        {claimed ? `${shopName} has already been locked to an event with this QR.` : 'This Locked QR was cancelled by the supplier.'}
      </p>
      {ownEventId ? (
        <span className="mt-5 inline-flex">
          <ActionButton tone="brand" main href={`/dashboard/${ownEventId}/vendors`} icon={<Store aria-hidden />} label="Go to your suppliers" />
        </span>
      ) : null}
    </div>
  );
}
