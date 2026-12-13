'use client';

/**
 * 🧾 WHAT BOOKING HERE GETS YOU (owner 2026-12-09, plan #8939 § 8 item 6; drawing B, and "A on a computer").
 *
 *   phone     one row on the ask — "What booking here gets you · See what opens with this booking" — that opens the
 *             shared `Sheet` at half (K3 backdrop, a backdrop tap closes it);
 *   computer  with `beside`, the same panel drawn open in the card's right column: no sheet and no row.
 *
 * The words are data (`lib/what-booking-here-gets-you.ts`); this file only lays them out with the house pieces: one
 * hairline list, `text-sn-*` sizes, `ActionButton` to close. No icon tiles, no promise. It reads nothing.
 */
import { useId, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { BOOKING_VALUE_NO_FEE, BOOKING_VALUE_WORDS as W, bookingValueRows } from '@/lib/what-booking-here-gets-you';

/** The panel's body — shared by the sheet and the open column. */
export function BookingValueList({ free, headingId }: { free: boolean; headingId: string }) {
  const rows = bookingValueRows({ free });
  return (
    <div data-booking-value={free ? 'free' : 'paid'}>
      <h3 id={headingId} className="text-sn-xl font-semibold text-ink">
        {W.heading}
      </h3>
      {free ? null : <p className="mt-sn-3 text-sn-sm text-ink/60">{W.paidKicker}</p>}
      <p className={`${free ? 'mt-sn-3 ' : ''}text-sn-base font-semibold text-ink`}>{free ? W.freeHeading : W.paidHeading}</p>
      <ol className="mt-sn-2 divide-y divide-ink/10 border-y border-ink/10">
        {rows.map((r) => (
          <li key={r.point} className="py-sn-3" data-booking-value-row={r.point}>
            <p className="flex items-baseline justify-between gap-sn-2 text-sn-base font-semibold text-ink">
              <span>
                <span className="tabular-nums">{r.point}</span> · {r.title}
              </span>
              {r.byPlan ? <span className="shrink-0 text-sn-sm font-normal text-ink/60">{W.byPlan}</span> : null}
            </p>
            <p className="mt-0.5 text-sn-md text-ink/70">{r.opens}</p>
          </li>
        ))}
      </ol>
      <p className="mt-sn-4 text-sn-sm text-ink/60">{W.noFeeKicker}</p>
      <p className="text-sn-base font-semibold text-ink">{W.noFeeHeading}</p>
      <ul className="mt-sn-2 divide-y divide-ink/10 border-y border-ink/10">
        {BOOKING_VALUE_NO_FEE.map((r) => (
          <li key={r.title} className="py-sn-3">
            <p className="text-sn-base font-semibold text-ink">{r.title}</p>
            <p className="mt-0.5 text-sn-md text-ink/70">{r.opens}</p>
          </li>
        ))}
      </ul>
      <p className="mt-sn-4 text-sn-md text-ink/70" data-booking-value-free-rule="">
        {W.freeRule}
      </p>
    </div>
  );
}

/**
 * The row and its sheet. `beside` (the customer card on a computer): from `lg` up the row hides and the caller draws
 * `BookingValueList` open in its right column instead.
 */
export function BookingValueRow({ free, beside = false }: { free: boolean; beside?: boolean }) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`mt-3 flex min-h-11 w-full items-center justify-between gap-sn-2 border-y border-ink/10 py-sn-2 text-left ${
          beside ? 'lg:hidden' : ''
        }`}
        data-booking-value-door=""
      >
        <span>
          <span className="block text-sn-base font-semibold text-ink">{W.rowTitle}</span>
          <span className="block text-sn-md text-ink/70">{W.rowLine}</span>
        </span>
        <ChevronRight aria-hidden strokeWidth={1.9} className="h-4 w-4 shrink-0 text-ink/60" />
      </button>
      {open ? (
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          labelledById={headingId}
          rise
          foot={
            <div className="px-sn-4 py-sn-3">
              <ActionButton tone="neutral" icon={<X aria-hidden strokeWidth={1.9} />} label={W.close} onClick={() => setOpen(false)} />
            </div>
          }
        >
          <div className="px-sn-4 pb-sn-4">
            <BookingValueList free={free} headingId={headingId} />
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
