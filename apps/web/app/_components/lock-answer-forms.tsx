import { Check, X } from 'lucide-react';
import { AskPriceSeen } from '@/app/_components/ask-facts-lines';
import { AskSubmit } from '@/app/_components/ask-submit';
import dynamic from 'next/dynamic';
import { BookingFeeNotice } from '@/app/_components/booking-fee-notice';
import type { FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * ⚡ LOADED WHEN IT IS FIRST NEEDED. The decline's Why ▾ + note are a Field-template row (`TypedRow`), and this card rides
 * every chat thread: imported statically, the whole Field template (and its ⓘ popup) joined each thread page's first
 * load for a fold that starts SHUT — and re-packed the event dashboard's shared chunks, which put the Maker 0.3 KB over
 * its first-load budget (`check-maker-js-budget.mjs`, PR #7142). Rendered on the server as before; only its code waits.
 */
const DeclineReasonFields = dynamic(() => import('@/app/_components/decline-reason-fields').then((m) => m.DeclineReasonFields));

/**
 * THE SUPPLIER'S ANSWER TO A BOOKING ASK, ON THE ACCEPTED QUOTE CARD.
 *
 * Owner, live as the supplier, 2026-09-19: the card read "Accepted · the couple
 * has asked you to lock" and offered only "View quote" — *"there is no agree
 * and confirm booking"*. The answer already existed, twice: the Overview's
 * request card (`LockRequestBody` in `vendor-dashboard/_components/
 * overview-sections.tsx`) and the client page (`LockRequestAnswer`). This is
 * the same two forms, posting the same two actions, handed in as props:
 *
 *   · `vendorAgreeToLock` — the RPC `vendor_agree_to_lock` is what books;
 *   · `vendorDeclineLock` — with the supplier's optional reason, which the
 *     couple reads.
 *
 * Plain forms carrying ONLY `vendor_id` (the actions' confused-deputy rule: the
 * event id comes off the row the RPC authorized, never off the form) plus
 * `return_to`, so the answer lands back in this thread with the RPC's status in
 * the query string — `lockAnswerReturnTo` in `lib/lock-answer-notice.ts` only
 * honours a supplier thread path, and the thread page says the sentence.
 *
 * The decline sits inside a <details>: a no is a real answer, but it should
 * not be one mis-tap away from a yes — same reasoning as the Overview card.
 */
export function LockAnswerForms({
  eventVendorId,
  returnTo,
  agreeLock,
  declineLock,
  feeForecast = null,
  bookedPhp,
}: {
  eventVendorId: string;
  /** The supplier's own thread path — where the answer lands. */
  returnTo: string;
  agreeLock: (formData: FormData) => void | Promise<void>;
  declineLock: (formData: FormData) => void | Promise<void>;
  /**
   * What agreeing will cost this shop, resolved by `forecastForBooking` on the
   * thread page. Named BEFORE the button — owner, 2026-09-20: "as a vendor i do
   * not know i have to pay." `null` renders nothing.
   */
  feeForecast?: FeeDisclosure | null;
  /** The booked price this card was drawn with (`AskPriceSeen`). */
  bookedPhp?: number | null;
}) {
  return (
    <div className="w-full">
      <BookingFeeNotice disclosure={feeForecast} />
      <NotThroughForm action={agreeLock}>
        <input type="hidden" name="vendor_id" value={eventVendorId} />
        <AskPriceSeen bookedPhp={bookedPhp} />
        <input type="hidden" name="return_to" value={returnTo} />
        {/* 2026-10-12 look calls: the main answer is terracotta, 44 px — the
            customer card's Agree (`booking-ask-panel.tsx`) is the same button. */}
        <AskSubmit tone="brand" main icon={<Check aria-hidden strokeWidth={1.9} />} label="Agree to this booking" pendingLabel="Agreeing…" />
      </NotThroughForm>
      <details className="mt-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-ink/60">
          Can&rsquo;t take this booking?
        </summary>
        <NotThroughForm action={declineLock} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="vendor_id" value={eventVendorId} />
          <input type="hidden" name="return_to" value={returnTo} />
          {/* Why ▾ + an optional line, joined into the one \`reason\` field the action reads (no Undo — the couple
              is told at once). */}
          <DeclineReasonFields />
          <AskSubmit tone="neutral" icon={<X aria-hidden strokeWidth={1.9} />} label="Turn it down" pendingLabel="Sending…" />
        </NotThroughForm>
      </details>
    </div>
  );
}
