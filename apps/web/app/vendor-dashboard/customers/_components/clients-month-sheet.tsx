'use client';

import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { dayLongWords } from '@/lib/vendor-dates';
import { CLIENTS_FROM_PARAM, CLIENTS_MONTH_EVENT } from '../clients-show-sort';
import { CustomersCalendar } from './customers-calendar';
import { markLeaving } from '@/lib/use-back-closes';

/**
 * 📅 THE MONTH, ONE TAP AWAY (five tabs, owner 1 Dec 2026 — drawing `supplier_five_tabs_2026-12-01` clients-month): the
 * month left the Clients face; this round calendar button in the thumb row opens it in a `Sheet` titled "The month". It
 * is the SHIPPED `CustomersCalendar` — dots on booked days, blocked days crossed out — opened on the whole month. Tapping
 * a day draws that day's bookings and its Accept-bookings switch (the shipped day bar), and "Show clients from <date>"
 * sends the list there (`?from=`).
 *
 * ONE sheet, two doors: this button, and Show and sort's "See the month" row (`CLIENTS_MONTH_EVENT`). An old address
 * that named the month (`?seg=dates`, `?cal=month`, `?tab=calendar`) opens it on arrival (`startOpen`).
 *
 * 🔒 customers/the-month-is-one-tap-away.test.ts
 */
export function ClientsMonthSheet({
  month,
  keep,
  startOpen = false,
}: {
  /** The calendar's props, read by the page (`customersMonth`) — never a second read here. */
  month: Omit<ComponentProps<typeof CustomersCalendar>, 'between' | 'after' | 'oneScreen' | 'onPicked' | 'initialWholeMonth'>;
  /** Every other param of the address (a search, a Show and sort choice), kept when the list moves to a day. */
  keep: string;
  startOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CLIENTS_MONTH_EVENT, on);
    return () => window.removeEventListener(CLIENTS_MONTH_EVENT, on);
  }, []);
  const onPicked = useCallback((d: string | null) => setDay(d), []);
  const part = useRef<HTMLDivElement>(null);
  // On a phone the picked day is drawn under the whole month, below the fold: a tap on a day read as only a mark on it
  // (walk, 24 Dec 2026). The sheet's own body scrolls just enough to show the day.
  useEffect(() => {
    if (!open || !day) return;
    const id = requestAnimationFrame(() => {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      part.current?.querySelector('[data-dates-picked-col]')?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [open, day]);
  const showFrom = (d: string) => {
    const q = new URLSearchParams(keep);
    q.delete('page');
    q.set(CLIENTS_FROM_PARAM, d);
    // The sheet's own step back would undo the push: the list never moved to the day (walk, 24 Dec 2026).
    markLeaving();
    setOpen(false);
    router.push(`/vendor-dashboard/customers?${q.toString()}#customers`, { scroll: false });
  };

  return (
    <>
      <button
        type="button"
        aria-label="The month"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink"
        data-clients-month-button=""
      >
        <CalendarDays aria-hidden className="h-5 w-5" strokeWidth={1.9} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} labelledById="clients-month-title" title="The month">
        <h2 id="clients-month-title" className="sr-only">
          The month
        </h2>
        {/* The month is drawn for a page with 16 px at its sides (its week strip reaches out by as much). */}
        <div ref={part} className="px-4 pb-4 sm:px-6 lg:px-8" data-clients-month-sheet="">
          {open ? <CustomersCalendar {...month} initialDay={null} oneScreen initialWholeMonth onPicked={onPicked} /> : null}
          {day ? (
            <div className="mt-3 flex justify-end">
              <ActionButton
                tone="brand"
                main
                icon={<ArrowRight aria-hidden="true" strokeWidth={1.9} />}
                label={`Show clients from ${dayLongWords(day)}`}
                onClick={() => showFrom(day)}
                className="min-h-11"
                data-clients-show-from={day}
              />
            </div>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}
