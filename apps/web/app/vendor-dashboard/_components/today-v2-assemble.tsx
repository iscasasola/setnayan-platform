import type { ReactNode } from 'react';
import { TodayV2Needs } from './today-v2';
import {
  doneTodayTotal,
  eventDayOnly,
  isTodayNeed,
  splitTodayNeeds,
  todayDoneRows,
  todayHeldOff,
  todayOneList,
  todayProgress,
  todayTitle,
  type TodayEventDay,
  type TodayExtraRow,
} from '@/lib/supplier-today-v2';
import { eventHubViewHref } from '@/lib/event-hub-views';
import { asideKeys, type TodayAside } from '@/lib/today-aside';
import { activePutOffs } from '@/lib/today-put-off';
import type { FeeDisclosure } from '@/lib/booking-fee-disclosure';
import type { AskFacts } from '@/lib/ask-facts';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import type { SupplierTodayView } from '@/lib/supplier-today-view';
import type { TodayV2Reads } from '@/lib/supplier-today-v2.server';
import type { WhatsNewCard } from '@/lib/vendor-overview';
import type { WrapUpFacts } from '@/lib/today-wrap-up';

/**
 * 📋 TODAY, ASSEMBLED — ONE builder, so the Today page (its reads) and the dev lab (`/dev/supplier-lab?easy=…`, its
 * fixtures) can never draw two different Todays.
 *
 * FIVE TABS (owner 1 Dec 2026, corpus `prototypes/supplier_five_tabs_2026-12-01`, frames `today-*`): Today is ONE list.
 *   · the desk rows Today may hold (`isTodayNeed`: a reservation fee to confirm · a booking to agree · a date change ·
 *     a review to reply to — NEVER a reply to a chat), each fee bill, the event that is today (→ its live console);
 *   · the shop's health (`todayHealthRows`) and, for a new shop, its setup rows (`todaySetupRows`);
 *   · what was finished today and every setup row already done — GREY, and they stay (owner 1 Dec "Just gray it out.
 *     Don't hide it.").
 * The count is the open rows; an unread desk or bookings read shows none (null) and Today is never "done" on a guess.
 * 🔒 app/vendor-dashboard/_components/today-is-one-list.test.ts · lib/supplier-today-v2.test.ts
 */
export type TodayV2Input = {
  view: SupplierTodayView;
  needsAnswer: readonly WhatsNewCard[];
  closed: readonly WhatsNewCard[];
  deskIncomplete: boolean;
  reads: TodayV2Reads | null;
  aside: TodayAside;
  feeForecasts: Record<string, FeeDisclosure | null>;
  askFacts?: Record<string, AskFacts>;
  payoutReadiness: PayoutReadiness;
  todayIso: string;
  /**
   * 💸 The booking-fee bills could NOT be read (`FEE_BILLS_UNREADABLE`). A supplier may owe a fee we cannot see, so
   * Today is never "done" and says the fees could not be loaded — never an empty list that reads as "nothing owed".
   */
  billsUnread: boolean;
  /** The clock the deadlines are read against (a date change's `dueAt`) — the page's render clock. */
  now: number;
  /** ✓ each finished event's wrap-up facts (`readWrapUpFacts`), keyed by desk card id. */
  wrapUps?: Record<string, WrapUpFacts | null>;
  /** The booked events (the page's `upcoming`). Only the one that is TODAY is a row, and it opens the live console. */
  events?: ReadonlyArray<TodayEventDay & { eventId?: string }>;
  /** 📅 The booked-events read did NOT reach its end — an event today may be missing: no count, never "done". */
  eventsUnread?: boolean;
  /** 💬 New inquiries waiting in Clients: with nothing else to do Today says so, and is not "done". */
  newAsks?: number;
  /** 🩺 The shop's health rows (`todayHealthRows`), already read. */
  health?: readonly TodayExtraRow[];
  /** 🩺 The parts of the health read that were refused ("your cards", "the word list", …) — said once on the list. */
  healthUnread?: readonly string[];
  /** 🧰 A shop not yet verified: its setup rows (`todaySetupRows`); null for a verified shop. */
  setup?: readonly TodayExtraRow[] | null;
};

export function buildTodayV2(i: TodayV2Input): {
  view: SupplierTodayView;
  v2: { needsRows: ReactNode; title: string; left: number | null; allDone: boolean };
} {
  const r = i.reads;
  const deskCards = [...i.needsAnswer, ...i.closed];
  const kindOf = new Map(deskCards.map((c) => [c.id, c.kind] as const));
  // Today may hold only its own kinds — never a reply (Clients › Unread holds those).
  const needs = i.view.needs.filter((n) => isTodayNeed(n, kindOf.get(n.key) ?? null));
  const split = splitTodayNeeds({ needs, cards: deskCards, completedToGo: null, aside: asideKeys(i.aside), now: i.now, putOff: activePutOffs(r?.putOffs ?? null, i.todayIso), soonAskHours: r?.cutoffs.soonAskHours ?? null });
  // Only the event that is today, and it opens the live console ("… is today · open the Hub").
  const events = eventDayOnly(i.events ?? []).map((e) => ({ ...e, href: e.eventId ? eventHubViewHref(e.eventId, 'day') : e.href }));
  const list = todayOneList({ split, bills: i.view.bills, events, todayIso: i.todayIso });
  const later = todayHeldOff({ split, bills: i.view.bills, events, todayIso: i.todayIso });
  const extra = [...(i.health ?? []), ...(i.setup ?? [])];
  const open = extra.filter((x) => !x.done);
  const greyDone = extra.filter((x) => x.done);
  const doneRows = todayDoneRows(r?.done ?? null);
  const left = i.deskIncomplete || i.eventsUnread ? null : list.length + open.length;
  const progress = todayProgress(left, doneTodayTotal(r?.done ?? null, 0), { billsUnread: i.billsUnread });
  // 💬 An ask in Clients is still work: Today points at it and is not "done". It never adds to the count (owner 1 Dec: no reply rows).
  const asksWaiting = left === 0 ? (i.newAsks ?? 0) : 0;
  const allDone = progress.allDone && asksWaiting === 0;
  return {
    view: { ...i.view, needsCount: left },
    v2: {
      title: todayTitle(left, allDone),
      left,
      allDone,
      needsRows: (
        <TodayV2Needs
          split={split}
          list={list}
          tomorrowMore={later}
          billCopy={i.view.billCopy}
          lockLine={i.view.lockLine}
          answers={{ payoutReadiness: i.payoutReadiness, feeForecasts: i.feeForecasts, askFacts: i.askFacts, wrapUps: i.wrapUps ?? {} }}
          todayIso={i.todayIso}
          onDesk={deskCards.map((c) => c.id)}
          billsUnread={i.billsUnread}
          eventsUnread={i.eventsUnread ?? false}
          doneUnread={r === null || r.done === null}
          healthUnread={i.healthUnread ?? []}
          open={open}
          done={doneRows}
          greyDone={greyDone}
          asksWaiting={asksWaiting}
        />
      ),
    },
  };
}
