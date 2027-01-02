/**
 * 🔢 THE THREE NUMBERS AT THE TOP OF DETAILS (THE ONE BUILD, 8 Nov 2026 · v113 `pgExtra` `three` · slice plan 3 D2/D3).
 *
 *   BOOKED      Paid (received) · Balance (to collect / all paid) · Event day (today · tomorrow · in N days · done)
 *   NOT BOOKED  Quote (the sent quote's total / "not sent") · Schedules (meetings to come, else "—") · Event day ("they asked")
 *
 * 🛑 NEVER "all paid" WITHOUT A BOOKING (spec §4 / §9 #22): a client who owes nothing because nothing is booked is a
 * false green. And never "all paid" when no amount was ever set — nothing owed is not everything paid.
 * READS ARE HONEST: an unread ledger, plan or quote list says "couldn't load", never ₱0; a booking whose money lives on
 * a frozen plan reads that plan's own figures (received · left · the next payment, overdue once its day passed).
 *
 * Pure: every input is a fact the client page already read (no new request).
 */
import type { PickedClientPage } from '@/lib/upcoming-schedule-door';
import { monthDay } from '@/lib/format-date';
import { planNextWords } from '@/lib/chat-plan-fold';
import type { PlanRollup } from '@/lib/vendor-service-payment-schedules';

export type DetailsNumber = {
  key: 'paid' | 'balance' | 'quote' | 'schedules' | 'event';
  label: string;
  value: string;
  sub: string;
  /** The page a tap opens. */
  page: PickedClientPage;
};

export type DetailsNumbersInput = {
  isBooked: boolean;
  /** Manila civil today, YYYY-MM-DD. */
  todayIso: string;
  eventDate: string | null;
  /** Booked only. `null` = the ledger could not be read. */
  ledger: { receivedPhp: number; expectedPhp: number } | null;
  /**
   * Booked only: the booking's frozen plan, rolled up (`computePlanRollup`) — its money is the plan's, not the ledger's.
   * `'unread'` = the plan read was refused or cut short (never drawn as ₱0); null = no frozen plan (the ledger speaks).
   */
  plan: { rollup: PlanRollup; cleared: boolean } | 'unread' | null;
  /** Not booked only. `null` = the quotes could not be read; `undefined` = no quote sent. */
  sentQuotePhp: number | null | undefined;
  /** 👥 RW-108: a claimed per-guest booking's figure and count (`readShopPerGuest`), when no quote was sent. */
  perGuest?: { totalPhp: number | null; guests: number } | null;
  /**
   * 🗓 W1-B29: this client's meetings still to come — counted from the SAME read and rule the Clients list's Schedules
   * tile and its list use (`openMeetingsWindow`, `clients-tiles.ts`). `null` = the read was refused ("couldn't load",
   * never "none yet"); absent = not read (a lab).
   */
  meetings?: number | null;
  /** 🤝 Booked only: registered after the event (`lib/registered-after.ts`). Nothing is to collect, nothing says paid. */
  notTracked?: boolean;
  peso: (php: number) => string;
};

/** Not booked: the Schedules cell — this client's meetings to come, never a hard-coded "none yet" over a real one. */
function schedulesCell(meetings: number | null | undefined): DetailsNumber {
  const base = { key: 'schedules' as const, label: 'Meetings', page: 'schedule' as const };
  if (meetings === null) return { ...base, value: '—', sub: 'couldn’t load' };
  if (!meetings) return { ...base, value: '—', sub: 'none yet' };
  return { ...base, value: meetings.toLocaleString('en-PH'), sub: 'coming up' };
}

const DAY_MS = 86_400_000;

function eventCell(i: DetailsNumbersInput): DetailsNumber {
  const base = { key: 'event' as const, label: 'Event day', page: 'schedule' as const };
  if (!i.eventDate) return { ...base, value: '—', sub: 'no date yet' };
  // Only a year or a month is known: no day is made up and nothing is counted down to.
  if (i.eventDate.length < 10) return { ...base, value: monthDay(i.eventDate) ?? '—', sub: 'no day yet' };
  const d = new Date(`${i.eventDate.slice(0, 10)}T00:00:00Z`);
  // The app's own short date ("Nov 8", `monthDay`) — one way to say a date across the supplier app.
  const value = monthDay(i.eventDate.slice(0, 10)) ?? '—';
  if (!i.isBooked) return { ...base, value, sub: 'they asked' };
  const days = Math.round((d.getTime() - new Date(`${i.todayIso}T00:00:00Z`).getTime()) / DAY_MS);
  const sub = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days > 1 ? `in ${days} days` : 'done';
  return { ...base, value, sub };
}

const BALANCE_UNREAD = 'couldn’t load';

/** What the Balance cell still has to collect ("₱32,500"); null when it is all paid or has no amount; 'unread' as the cell says. */
export function balanceStillOpen(cells: readonly DetailsNumber[]): string | 'unread' | null {
  const b = cells.find((c) => c.key === 'balance');
  if (b?.sub === BALANCE_UNREAD) return 'unread';
  return b && b.value !== '—' && b.sub !== 'all paid' ? b.value : null;
}

export function detailsNumbers(i: DetailsNumbersInput): DetailsNumber[] {
  if (!i.isBooked) {
    const quote: DetailsNumber =
      i.sentQuotePhp === null
        ? { key: 'quote', label: 'Quote', value: '—', sub: 'couldn’t load', page: 'quote' }
        : i.sentQuotePhp === undefined && i.perGuest
          ? {
              key: 'quote',
              label: 'Agreed',
              // Never ₱0: an unreadable total says the count alone.
              value: i.perGuest.totalPhp != null && i.perGuest.totalPhp > 0 ? i.peso(i.perGuest.totalPhp) : '—',
              sub: `${i.perGuest.guests.toLocaleString('en-PH')} guest${i.perGuest.guests === 1 ? '' : 's'}`,
              page: 'quote',
            }
          : i.sentQuotePhp === undefined
          ? { key: 'quote', label: 'Quote', value: '—', sub: 'not sent', page: 'quote' }
          : { key: 'quote', label: 'Quote', value: i.peso(i.sentQuotePhp), sub: 'sent', page: 'quote' };
    return [quote, schedulesCell(i.meetings), eventCell(i)];
  }
  let paid: DetailsNumber;
  let balance: DetailsNumber;
  if (i.notTracked) {
    // One cell, not "Paid —" beside "Balance —".
    return [{ key: 'paid', label: 'Payments', value: '—', sub: 'not tracked here', page: 'payments' }, eventCell(i)];
  }
  if (i.ledger === null) {
    paid = { key: 'paid', label: 'Paid', value: '—', sub: 'couldn’t load', page: 'payments' };
    balance = { key: 'balance', label: 'Balance', value: '—', sub: BALANCE_UNREAD, page: 'payments' };
  } else if (i.plan === 'unread') {
    paid = { key: 'paid', label: 'Paid', value: '—', sub: 'couldn’t load', page: 'payments' };
    balance = { key: 'balance', label: 'Balance', value: '—', sub: BALANCE_UNREAD, page: 'payments' };
  } else if (i.plan) {
    // 💳 The plan's own figures (owner screenshot 17 Nov: "Paid — · Balance — · on Payment" on a booked ₱26,750 plan).
    const { rollup, cleared } = i.plan;
    const left = cleared ? 0 : Math.max(0, rollup.total - rollup.received);
    paid = {
      key: 'paid',
      label: 'Paid',
      value: i.peso(rollup.received),
      sub: rollup.pending > 0 ? `${i.peso(rollup.pending)} to confirm` : 'received',
      page: 'payments',
    };
    balance =
      rollup.total <= 0
        ? { key: 'balance', label: 'Balance', value: '—', sub: 'no amount set', page: 'payments' }
        : left === 0
          ? { key: 'balance', label: 'Balance', value: i.peso(0), sub: 'all paid', page: 'payments' }
          : { key: 'balance', label: 'Balance', value: i.peso(left), sub: planNextWords(rollup, i.todayIso) ?? 'to collect', page: 'payments' };
  } else {
    const left = Math.max(0, i.ledger.expectedPhp - i.ledger.receivedPhp);
    paid = { key: 'paid', label: 'Paid', value: i.peso(i.ledger.receivedPhp), sub: 'received', page: 'payments' };
    balance =
      i.ledger.expectedPhp <= 0
        ? { key: 'balance', label: 'Balance', value: '—', sub: 'no amount set', page: 'payments' }
        : { key: 'balance', label: 'Balance', value: i.peso(left), sub: left > 0 ? 'to collect' : 'all paid', page: 'payments' };
  }
  return [paid, balance, eventCell(i)];
}
