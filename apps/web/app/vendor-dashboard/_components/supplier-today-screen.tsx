import type { ReactNode } from 'react';
import { BookingFeeBills } from '@/app/_components/booking-fee-notice';
import type { SupplierTodayView } from '@/lib/supplier-today-view';
import { todayTitle } from '@/lib/supplier-today-v2';
import { SupplierTodayFirstScreen, TodayNoteRow, TodayRow, nextHref, type TodayOutcome } from './supplier-today-first-screen';

type Act = (formData: FormData) => void | Promise<void>;

/**
 * The shipped answers — no longer mounted by Today (THE ONE BUILD, rows jump), still the shape the supplier labs hand
 * their own answer rows (`coord-lab.tsx`). Kept as a type so those labs compile unchanged.
 */
export type TodayActions = {
  acceptInquiry: Act;
  declineInquiry: Act;
  /** The two payment answers bring their words back when there is nothing to answer. */
  confirmLock: (formData: FormData) => void | Promise<unknown>;
  rejectLock: (formData: FormData) => void | Promise<unknown>;
  agreeLock: Act;
  declineLock: Act;
  agreeDeletion: Act;
  declineDeletion: Act;
  answerDateChange: Act;
  postReviewReply: (formData: FormData) => void | Promise<unknown>;
  respondMeeting: (formData: FormData) => void | Promise<unknown>;
  markServiceComplete: Act;
};

/**
 * 📱 TODAY, DRAWN — the one place the assembled list meets the screen. The Today page renders it with its reads;
 * `/dev/supplier-lab?easy=…` renders it with fixtures — so the lab shows exactly what ships.
 *
 * FIVE TABS (owner 1 Dec 2026): the date, one title and ONE list (`buildTodayV2`). With no assembled list (a lab
 * without `&v2=1`) it draws the shipped `view.needs` as jumping rows, the same list's older shape. The booking-fee bills
 * are rows of the list (`BillRow`), so nothing else is drawn here.
 */
export function SupplierTodayScreen({
  view,
  outcome,
  todayIso,
  v2 = null,
}: {
  view: SupplierTodayView;
  outcome: TodayOutcome | null;
  todayIso: string;
  /** 📋 The one list, assembled (`buildTodayV2`): its rows and its title. */
  v2?: { needsRows: ReactNode; title: string } | null;
}) {
  const fallbackRows = (
    <>
      {view.needs.map((n) => (
        <TodayRow key={n.key} href={nextHref(n.target)} label={n.label} line={n.line} lineTone={n.lineTone ?? null} rowIcon={n.icon} marker={n.key} />
      ))}
      {/* 💸 Every unpaid booking fee, each with its own Pay (owner 2026-09-20: "i never saw the payment screen to pay
          us"). The assembled list draws each bill as its own row (`BillRow`); this is the same bills' shipped rows. */}
      <BookingFeeBills today bills={view.bills} copyFor={view.billCopy} />
      {view.needs.length === 0 && view.bills.length === 0 ? <TodayNoteRow label="Nothing waiting on you" line="New asks wait in Clients" rowIcon="check" marker="waiting-empty" /> : null}
    </>
  );
  return (
    <SupplierTodayFirstScreen
      title={v2?.title ?? todayTitle(view.needsCount, view.needsCount === 0)}
      todayIso={todayIso}
      rows={v2?.needsRows ?? fallbackRows}
      outcome={outcome}
    />
  );
}
