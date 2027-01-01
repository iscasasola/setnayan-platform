import { ChevronRight, Wallet } from 'lucide-react';
import { Badge } from '@/app/_components/badge';
import { ActionButton } from '@/components/action-button';
import { RowIcon, TodayDoneRow, TodayEyebrow, TodayNoteRow, TodayRow, nextHref } from './supplier-today-first-screen';
import {
  ChangeOrderBody,
  ContractDraftBody,
  DateChangeBody,
  DeleteRequestBody,
  DisputeBody,
  BookingEndAskBody,
  ReportBody,
  InquiryBody,
  LaterPaymentBody,
  LockBody,
  LockRequestBody,
  LockRequestLapsedBody,
  MarkCompleteBody,
  MeetingBody,
  MessageBody,
  QuoteDraftBody,
  ReviewBody,
} from './overview-sections';
import { TodayAsideButton, TodayQuickGroup, TodayQuickRow, TodayTomorrowLink } from './today-v2-client';
import { PUT_OFF_WORDS } from '@/lib/today-put-off';
import { wrapUpApplies, type WrapUpFacts } from '@/lib/today-wrap-up';
import { TodayWrapUpBody } from './today-wrap-up';
import { formatCount } from '@/lib/format-number';
import {
  BILLS_UNREAD_LINE,
  DONE_UNREAD_LINE,
  EVENTS_UNREAD_LINE,
  eventRowWords,
  feeRowLine,
  newAsksLine,
  type DoneTodayRow,
  type TodayEventDay,
  type TodayExtraRow,
  type TodayListEntry,
  type TodaySplit,
  type TodayTaskRow,
  type TodayUrgency,
} from '@/lib/supplier-today-v2';
import { shortDay, type TodayNeed } from '@/lib/supplier-today';
import { feePayHref } from '@/lib/vendor-booking-fees';

import type { WhatsNewCard } from '@/lib/vendor-overview';
import { feeIntroducedLine, type DueFeeBill, type FeeDisclosure } from '@/lib/booking-fee-disclosure';
import type { AskFacts } from '@/lib/ask-facts';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { postVendorReply } from '../reviews/actions';
import {
  vendorAcknowledgeDeposit,
  vendorAgreeToDeletion,
  vendorAgreeToLock,
  vendorAnswerDateChange,
  vendorDeclineDeletion,
  vendorDeclineLock,
  vendorMarkServiceComplete,
  vendorRejectDeposit,
  vendorRespondChangeOrder,
} from '../clients/[eventId]/actions';
import { confirmVendorPayment, refuseVendorPayment } from '../messages/[threadId]/pay-confirm-actions';
import { respondAppointment } from '@/app/_components/appointments-actions';
import { acceptInquiry, declineInquiry } from '@/lib/chat-actions';

/**
 * 📋 TODAY's ROWS — "ONE TASK" (owner 18 Nov 2026: *"keep focus on one task … when i log in, ill just finish all that is
 * here and i am good for the day"*), made the WHOLE of Today by the five tabs (owner 1 Dec 2026, drawing
 * `prototypes/supplier_five_tabs_2026-12-01`, today-* frames): one list, rows open in place and are answered there with
 * the shipped forms, done rows grey out and stay. The grow stage, the recommended rows, What's trending and the Next
 * badge card left Today (Shop › Business · Shop › Badges). The bodies below still answer every desk kind (the client
 * view and labs share them); Today itself lists only its own kinds (`isTodayNeed`).
 * The answers are the SHIPPED actions — nothing here writes anything new.
 * 🔒 app/vendor-dashboard/_components/today-is-one-list.test.ts
 */

const ico = { 'aria-hidden': true, strokeWidth: 1.9 } as const;

export type TodayV2Answers = {
  payoutReadiness: PayoutReadiness;
  /** What agreeing to each booking ask costs, keyed by `event_vendors.vendor_id` (`forecastForBooking`), read before Agree. */
  feeForecasts: Record<string, FeeDisclosure | null>;
  /** The price and the gift of each yes, by the same key (`readAskFacts`). */
  askFacts?: Record<string, AskFacts>;
  /** ✓ v3 part 3 — each finished event's wrap-up facts, keyed by its desk card id; null/absent = unread → v2's quick row. */
  wrapUps?: Record<string, WrapUpFacts | null>;
};

/** The shipped form for a QUICK kind — the same one the desk's row opened to before 8 Nov. */
function QuickBody({ card, a }: { card: WhatsNewCard; a: TodayV2Answers }) {
  switch (card.kind) {
    case 'review':
      return <ReviewBody card={card} postReviewReply={postVendorReply} />;
    case 'lock':
      return <LockBody card={card} confirmLock={vendorAcknowledgeDeposit} rejectLock={vendorRejectDeposit} />;
    case 'later_payment':
      return <LaterPaymentBody card={card} confirm={confirmVendorPayment} refuse={refuseVendorPayment} />;
    case 'change_order':
      return <ChangeOrderBody card={card} answer={vendorRespondChangeOrder} />;
    case 'date_change':
      return <DateChangeBody card={card} answerDateChange={vendorAnswerDateChange} />;
    case 'mark_complete': {
      // ✓ The wrap-up card when the event has photos or reviews to check; otherwise v2's quick "I delivered" row.
      const w = a.wrapUps?.[card.id] ?? null;
      return w && wrapUpApplies(w) ? <TodayWrapUpBody facts={w} /> : <MarkCompleteBody card={card} markServiceComplete={vendorMarkServiceComplete} />;
    }
    case 'meeting':
      return <MeetingBody card={card} respondMeeting={respondAppointment} />;
    default:
      return null;
  }
}

/** The ONE focused screen for a bigger kind — the shipped body, alone, risen over Today. */
function ScreenBody({ card, a, todayIso, onDesk }: { card: WhatsNewCard; a: TodayV2Answers; todayIso: string; onDesk: readonly string[] }) {
  switch (card.kind) {
    case 'inquiry':
      return <InquiryBody card={card} acceptInquiry={acceptInquiry} declineInquiry={declineInquiry} />;
    case 'message':
      return <MessageBody card={card} />;
    case 'lock_request':
      return (
        <LockRequestBody
          card={card}
          agreeLock={vendorAgreeToLock}
          declineLock={vendorDeclineLock}
          payoutReadiness={a.payoutReadiness}
          feeForecast={a.feeForecasts[card.eventVendorId] ?? null}
          askFacts={a.askFacts?.[card.eventVendorId]}
        />
      );
    case 'delete_request':
      return <DeleteRequestBody card={card} agreeDeletion={vendorAgreeToDeletion} declineDeletion={vendorDeclineDeletion} />;
    case 'quote_draft':
      return <QuoteDraftBody card={card} />;
    case 'contract_draft':
      return <ContractDraftBody card={card} />;
    case 'lock_request_lapsed':
      return (
        <>
          <LockRequestLapsedBody card={card} />
          <div className="mt-3">
            <TodayAsideButton rowKey={card.id} how="gotIt" label="Got it" onDesk={onDesk} todayIso={todayIso} />
          </div>
        </>
      );
    case 'booking_end':
      return <BookingEndAskBody card={card} />;
    case 'report':
      return (
        <>
          <ReportBody card={card} />
          <div className="mt-3">
            <TodayAsideButton rowKey={card.id} how="gotIt" label="Got it" onDesk={onDesk} todayIso={todayIso} />
          </div>
        </>
      );
    case 'dispute':
      return <DisputeBody card={card} />;
    default:
      return null;
  }
}

/**
 * The open card's small links (drawing V3 · 0): "Open in page ›" — the same place as a drag right — and, beside it,
 * "Do it tomorrow" — the same as a drag left — except on a red card (ruled 19 Nov: the links stay, for people who do
 * not swipe).
 */
function CardFoot({ href, rowKey, level }: { href: string; rowKey: string; level: 'red' | 'amber' | null }) {
  return (
    <>
      <a href={href} data-today-open-in-page="" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-sn-accent">
        Open in page ›
      </a>
      <TodayTomorrowLink rowKey={rowKey} level={level} />
    </>
  );
}

/**
 * 📋 ONE LIST (Today v3 part 1, owner 19 Nov "all recommended"): every task is the SAME row — a tap opens it in place as
 * a card and it is answered there with the shipped form (`QuickBody` for the short kinds, `ScreenBody` for the rest —
 * no row rises as a second screen any more). A row with no desk card behind it stays a link to its page.
 */
function TaskRow({ r, a, todayIso, onDesk }: { r: TodayTaskRow; a: TodayV2Answers; todayIso: string; onDesk: readonly string[] }) {
  return r.card ? (
    <TodayQuickRow
      rowKey={r.key}
      title={r.label}
      line={r.urgency ? `${r.urgency.word} · ${r.line}` : r.line}
      lead={<RowIcon name={r.icon} />}
      urgency={r.urgency?.level ?? null}
      href={nextHref(r.target)}
      foot={<CardFoot href={nextHref(r.target)} rowKey={r.key} level={r.urgency?.level ?? null} />}
      aside={r.pill ? <Badge tone={r.pill.tone} data="today-need">{r.pill.word}</Badge> : null}
    >
      <div data-today-task-kind={r.card.kind}>
        {r.mode === 'quick' ? <QuickBody card={r.card} a={a} /> : <ScreenBody card={r.card} a={a} todayIso={todayIso} onDesk={onDesk} />}
      </div>
    </TodayQuickRow>
  ) : (
    <div className="border-t border-ink/10 first:border-t-0">
      <TodayRow href={nextHref(r.target)} label={r.label} line={r.line} rowIcon={r.icon} marker={r.key} />
    </div>
  );
}

/**
 * 💸 ONE FEE BILL, ITS OWN ROW (drawing V3 · 3 "₱ Booking fee · Cruz · Overdue · since Sat 14 Nov"): its own level —
 * tint, edge and word — and its own place in the list. Tapped, it opens as a card holding the amount and how to pay,
 * with Pay (the bill's page, where the proof is sent) and "Open in page ›" (drawing V3 · 2 "Booking fee bill").
 * Still a `data-fee-bill-today` row inside `data-today-need-bills`, so Today's search finds it as a payment.
 */
function BillRow({ bill, urgency, copy, todayIso, lockLine }: { bill: DueFeeBill; urgency: TodayUrgency; copy: FeeDisclosure; todayIso: string; lockLine: string | null }) {
  const introduced = feeIntroducedLine(bill);
  const pay = feePayHref(bill);
  return (
    <div data-today-need-bills="" data-today-need-kind="payments" className="contents">
      <TodayQuickRow
        rowKey={`fee-${bill.orderId}`}
        title={copy.headline}
        line={`${urgency.word} · ${feeRowLine(bill, todayIso, copy.detail)}`}
        lead={<RowIcon name="peso" />}
        urgency={urgency.level}
        attrs={{ 'data-fee-bill-today': '', 'data-testid': 'booking-fee-bill' }}
        href={pay}
      foot={<CardFoot href={pay} rowKey={`fee-${bill.orderId}`} level={urgency.level} />}
        aside={null}
      >
        <div data-today-task-kind="fee">
          <b className="block text-[15px] font-bold text-ink">{copy.detail}</b>
          {introduced ? <span className="block text-[13px] text-[color:var(--m-slate-2)]" data-fee-introduced="">{introduced}</span> : null}
          {lockLine ? <span className="mt-1 block text-[13px] text-[color:var(--m-slate-2)]">{lockLine}</span> : null}
          <div className="mt-2">
            <ActionButton tone="brand" icon={<Wallet {...ico} />} label={copy.payLabel ?? 'Pay'} name={`${copy.payLabel ?? 'Pay'} — ${copy.headline}`} href={pay} className="min-h-11" />
          </div>
        </div>
      </TodayQuickRow>
    </div>
  );
}

/** 📄 The business permit, when it wears a level (drawing V3 · 2 "What is due · Upload" → your documents). */
function PermitRow({ need, urgency }: { need: TodayNeed; urgency: TodayUrgency }) {
  const href = nextHref(need.target);
  return (
    <TodayQuickRow
      rowKey={need.key}
      title={need.label}
      line={`${urgency.word} · ${need.line}`}
      lead={<RowIcon name={need.icon} />}
      urgency={urgency.level}
      attrs={{ 'data-today-permit': '' }}
      href={href}
      foot={<CardFoot href={href} rowKey={need.key} level={urgency.level} />}
      aside={null}
    >
      <div data-today-task-kind="permit">
        <span className="block text-[14px] text-ink">{need.line}</span>
        <div className="mt-2">
          <ActionButton tone="brand" icon={<ChevronRight {...ico} />} label="Upload" href={href} className="min-h-11" />
        </div>
      </div>
    </TodayQuickRow>
  );
}

/** 📅 A booked event today or tomorrow (drawing V3 · 2 "The day’s line — nothing to answer"; its link is its one action). */
function EventRow({ event, urgency }: { event: TodayEventDay; urgency: TodayUrgency }) {
  const w = eventRowWords(event);
  return (
    <TodayQuickRow
      rowKey={`event-${event.id}`}
      title={w.label}
      line={`${urgency.word} · ${w.line}`}
      lineWrap="all"
      lead={<RowIcon name="calendar" />}
      urgency={urgency.level}
      attrs={{ 'data-today-event-day': event.id }}
      href={event.href}
      foot={<CardFoot href={event.href} rowKey={`event-${event.id}`} level={urgency.level} />}
      aside={null}
    >
      <div data-today-task-kind="event">
        <span className="block text-[14px] text-ink">{[shortDay(event.date), event.place].filter(Boolean).join(' · ')}</span>
      </div>
    </TodayQuickRow>
  );
}

/**
 * 📋 TODAY'S ONE LIST (five tabs, owner 1 Dec 2026; drawing `prototypes/supplier_five_tabs_2026-12-01`, frames
 * today-work · today-new · today-done): open rows first — the desk's tasks, each fee bill and the event that is today,
 * most urgent first (each opens in place, drags both ways, wears its level: the 18–19 Nov rules) — then the shop's health
 * and its setup rows, each a door to that job's one home. Then everything already done, GREY, in the same list: what
 * was answered today and every setup row already met (owner 1 Dec: "Just gray it out. Don't hide it."). A part that
 * could not be read is said on the list — never drawn as done.
 */
export function TodayV2Needs({
  split,
  list,
  tomorrowMore = [],
  billCopy,
  lockLine = null,
  answers,
  todayIso,
  onDesk,
  billsUnread = false,
  eventsUnread = false,
  doneUnread = false,
  healthUnread = [],
  open = [],
  done,
  greyDone = [],
  asksWaiting = 0,
}: {
  /** ⏭ v3 part 2 — the bills, permit and events put off with "Do it tomorrow" (`holdOffEntries`). */
  tomorrowMore?: ReadonlyArray<{ key: string; label: string; icon: Parameters<typeof RowIcon>[0]['name'] }>;
  split: TodaySplit;
  /** v3: the ONE list, already in its order (`todayOneList`) — tasks, each fee bill, the event today. */
  list: ReadonlyArray<TodayListEntry<DueFeeBill>>;
  /** Each bill's words (`feeRowCopy`). */
  billCopy: (b: DueFeeBill) => FeeDisclosure;
  /** The gate's own sentence (`feeLockLine`), said inside each open bill card. */
  lockLine?: string | null;
  answers: TodayV2Answers;
  todayIso: string;
  /** Every desk row key (for the "Got it" cookie to forget rows that left the desk). */
  onDesk: readonly string[];
  /** The fee bills could not be read: said on the list, and Today is never "done". */
  billsUnread?: boolean;
  /** The booked events could not be read: said on the list (an event today may be missing), and Today is never "done". */
  eventsUnread?: boolean;
  /** Today's finished count could not be read: said, never drawn as nothing done. */
  doneUnread?: boolean;
  /** 🩺 The shop-health parts that could not be read ("your cards" …): said once. */
  healthUnread?: readonly string[];
  /** 🩺🧰 The shop's health and setup rows still open — each a door to its one home. */
  open?: readonly TodayExtraRow[];
  /** What was answered today — drawn grey, kept. */
  done: readonly DoneTodayRow[];
  /** Setup rows already met — born grey, kept. */
  greyDone?: readonly TodayExtraRow[];
  /** 💬 New inquiries in Clients, when Today itself has nothing open: one door to them, never a row each. */
  asksWaiting?: number;
}) {
  const nothing = list.length === 0 && open.length === 0 && done.length === 0 && greyDone.length === 0;
  return (
    <>
      {list.length > 0 ? (
        <div data-today-one-list="" id="today-quick">
          <TodayQuickGroup rows={list.map((e) => ({ key: e.key, kind: e.type === 'task' ? (e.row.card?.kind ?? 'other') : e.type }))}>
            {list.map((e) =>
              e.type === 'task' ? (
                <TaskRow key={e.key} r={e.row} a={answers} todayIso={todayIso} onDesk={onDesk} />
              ) : e.type === 'bill' ? (
                <BillRow key={e.key} bill={e.bill} urgency={e.urgency} copy={billCopy(e.bill)} todayIso={todayIso} lockLine={lockLine} />
              ) : e.type === 'permit' ? (
                <PermitRow key={e.key} need={e.need} urgency={e.urgency} />
              ) : (
                <EventRow key={e.key} event={e.event} urgency={e.urgency} />
              ),
            )}
          </TodayQuickGroup>
        </div>
      ) : null}
      {open.map((x) => (
        <div key={x.key} className="border-t border-ink/10 first:border-t-0" data-today-extra={x.key}>
          <TodayRow href={x.href} label={x.label} line={x.line} rowIcon={x.icon} marker={x.key} />
        </div>
      ))}
      {split.unread ? (
        <TodayRow href={nextHref(split.unread.target)} label={split.unread.label} line={split.unread.line} lineTone="danger" rowIcon={split.unread.icon} marker="unread" />
      ) : null}
      {eventsUnread ? <TodayNoteRow label={EVENTS_UNREAD_LINE} line="Nothing was lost · try again in a moment" rowIcon="help" marker="events-unread" /> : null}
      {billsUnread ? <TodayNoteRow label={BILLS_UNREAD_LINE} line="Nothing was lost · try again in a moment" rowIcon="help" marker="bills-unread" /> : null}
      {healthUnread.length > 0 ? (
        <TodayNoteRow label={`Couldn’t read ${healthUnread.join(', ')}`} line="A name or photo to fix may be missing · try again in a moment" rowIcon="help" marker="health-unread" />
      ) : null}
      {doneUnread ? <TodayNoteRow label={DONE_UNREAD_LINE} line="Nothing was lost · your answers were saved" rowIcon="help" marker="done-unread" /> : null}
      {asksWaiting > 0 ? <TodayRow href="/vendor-dashboard/customers" label={newAsksLine(asksWaiting)} line="Open Clients to answer" rowIcon="chat" marker="asks-waiting" /> : null}
      {/* ✓ DONE ROWS GREY OUT AND STAY (owner 1 Dec: "Just gray it out. Don't hide it."). */}
      {done.map((d) => (
        <TodayDoneRow key={d.key} label={d.label} line={d.line} marker={d.key} />
      ))}
      {greyDone.map((x) => (
        <TodayDoneRow key={x.key} label={x.label} line="Done" marker={x.key} />
      ))}
      {nothing && asksWaiting === 0 && !billsUnread && !eventsUnread && !split.unread ? (
        <TodayNoteRow label="Nothing waiting on you" line="New asks wait in Clients" rowIcon="check" marker="waiting-empty" />
      ) : null}
      {/* ⏭ TOMORROW (v3 part 2): what was put off — not counted today, back by itself tomorrow. */}
      {split.tomorrow.length + tomorrowMore.length > 0 ? (
        <div data-today-tomorrow="" className="border-t border-ink/10">
          <TodayEyebrow>
            {PUT_OFF_WORDS.heading} {formatCount(split.tomorrow.length + tomorrowMore.length)}
          </TodayEyebrow>
          {[...split.tomorrow, ...tomorrowMore].map((r) => (
            <TodayNoteRow key={r.key} label={r.label} line={PUT_OFF_WORDS.back} rowIcon={r.icon} marker={`tomorrow-${r.key}`} />
          ))}
        </div>
      ) : null}
    </>
  );
}
