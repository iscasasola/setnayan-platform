import { manilaDay } from './manila-clock';
import { formatPhp } from './php';
import type { PolicySnapshot } from './vendor-service-payment-schedules';

/**
 * A BOOKING WITH A CONFIRMED PAYMENT ENDS BY TWO PEOPLE (migration 20271417500482): the hosts or the shop ask, the other side
 * agrees, or Setnayan decides after 3 days or a no. The database decides everything; this file holds the words both sides
 * read. No sentence here says that money comes back: what was paid is settled between the two of them.
 *
 * Pure: safe in a client file. The reads and the presses are in `booking-end.server.ts`.
 */
export type BookingEndSide = 'couple' | 'shop';

export type BookingEndState = 'open' | 'taken_back' | 'agreed' | 'ended_by_setnayan' | 'stands' | 'day_came' | 'booking_gone';

export type BookingEndAsk = {
  ask_id: string;
  event_id: string;
  event_vendor_id: string;
  vendor_profile_id: string;
  asked_side: BookingEndSide;
  asked_by: string | null;
  reason: string;
  asked_at: string;
  answer_until: string;
  state: BookingEndState;
  refused_by: string | null;
  refused_reason: string | null;
  refused_at: string | null;
  with_setnayan_at: string | null;
  closed_at: string | null;
  decision_reason: string | null;
  day_is_free: boolean | null;
};

/** What a person may read of an ask (the amounts are not a column they can select: `booking_end_facts`). */
export const BOOKING_END_COLUMNS =
  'ask_id, event_id, event_vendor_id, vendor_profile_id, asked_side, asked_by, reason, asked_at, answer_until, state, refused_by, refused_reason, refused_at, with_setnayan_at, closed_at, decision_reason, day_is_free';

/** Where one booking stands for the person who looks at it. */
export type BookingEndRead = {
  /** The booking's own line: a package's main line. */
  mainLine: string;
  /** The last ask, open or closed. */
  ask: BookingEndAsk | null;
  /** The database would take an ask now, and this person may make it. */
  mayAsk: boolean;
  /** The terms agreed when they booked; empty = none on this booking. */
  terms: string[];
  /** Everything paid was given back and nobody said yet whether the booking is over (owner and Shop Manager). */
  refundQuestion: boolean;
  /** Is it booked now? */
  booked: boolean;
  /** The shop's gift to the couple was given: it stays theirs, whatever happens to the booking. */
  giftGiven?: boolean;
  /** What was paid when it ended, for whoever may read the amounts. */
  ended?: { paidPhp: number; backPhp: number } | null;
};

/** Who reads it: a host or the shop with a say, or somebody who only reads. */
export type BookingEndReader = {
  side: BookingEndSide;
  /** The other side's name. */
  other: string;
  userId: string | null;
  /** May agree or refuse for this side. */
  mayAnswer: boolean;
  /** May ask, and take back what they asked. */
  mayAsk: boolean;
  /** "Ana" — who answers when the reader doesn't. */
  answers?: string | null;
};

export type BookingEndPress = 'ask' | 'take_back' | 'agree' | 'refuse' | 'refund_stands';

export type BookingEndView = {
  tone: 'wait' | 'answer' | 'done';
  title: string;
  lines: string[];
  /** What the two sides wrote, each under who wrote it. */
  words: Array<{ who: string; text: string }>;
  terms: string[] | null;
  presses: BookingEndPress[];
};

export const BOOKING_END_WORDS = {
  door: 'End this booking',
  why: 'Why do you want to end it?',
  send: 'Ask to end it',
  settled: 'What was paid is settled between you.',
  noTerms: 'No cancellation terms were agreed on this booking.',
  unread: 'We couldn’t check this booking. Refresh to try again.',
  refundTitle: 'You gave everything back. Is this booking over?',
  refundYes: 'Ask to end it',
  refundNo: 'No, it stands',
  takeBack: 'Take it back',
  agree: 'Agree, end it',
  refuse: 'Don’t agree',
  refuseWhy: 'Why don’t you agree?',
} as const;

/** Beside the question, before the press. PURE. */
export function endAskFormLines(side: BookingEndSide, other: string, giftGiven = false): string[] {
  const one = isOne(side, other);
  return [
    `Nothing changes until ${other} agree${one ? 's' : ''}.`,
    `${other} read${one ? 's' : ''} what you write.`,
    `What was paid is settled between you and ${other.replace(/\.$/, '')}.`,
    ...(giftGiven ? [giftStays(side)] : []),
  ];
}

/** A gift is for joining, not for the booking (owner). PURE. */
const giftStays = (side: BookingEndSide): string => (side === 'shop' ? 'The gift you gave them stays theirs.' : 'The gift you got from them stays yours.');

/** The other side of `side`: "Bea & Diego" are two; a shop, or an event with one name, is one. */
const isOne = (side: BookingEndSide, name: string): boolean => side === 'couple' || !/ (&|and) /i.test(name);

/** What agreeing does, for the side that is asked. PURE. */
export function agreeWords(r: Pick<BookingEndReader, 'side' | 'other'>): string {
  return r.side === 'shop'
    ? `If you agree, the booking ends and the day is no longer held for them. ${BOOKING_END_WORDS.settled}`
    : `If you agree, the booking ends and ${r.other} no longer hold${isOne(r.side, r.other) ? 's' : ''} your day. ${BOOKING_END_WORDS.settled}`;
}

/** Did the last ask end this booking? PURE. */
export function bookingHasEnded(read: Pick<BookingEndRead, 'ask' | 'booked'>): boolean {
  return !read.booked && (read.ask?.state === 'agreed' || read.ask?.state === 'ended_by_setnayan');
}

const DAY_MS = 86_400_000;
const since = (at: string | null, now: number): number => (at ? now - new Date(at).getTime() : Infinity);

/**
 * What the last ask on a booking reads as, and what the reader may press. Null = there is nothing to show: no ask, an old one,
 * or a booking that ended another way. PURE.
 */
export function bookingEndView(read: Pick<BookingEndRead, 'ask' | 'terms' | 'booked' | 'giftGiven' | 'ended'>, r: BookingEndReader, now: number): BookingEndView | null {
  const a = read.ask;
  if (!a) return null;
  const mine = a.asked_side === r.side;
  // Who has a say reads "you"; a coordinator, or a seat that only reads, is told whose words these are.
  const says = r.mayAsk || r.mayAnswer;
  const we = says ? 'You' : r.side === 'couple' ? 'The hosts' : 'Your shop';
  const asker = mine ? we : r.other;
  const askerIsMany = mine ? we !== 'Your shop' : !isOne(r.side, r.other);
  const settled = says ? BOOKING_END_WORDS.settled : 'What was paid is settled between the two sides.';
  const words = [{ who: mine ? `${we} wrote` : `${r.other} wrote`, text: a.reason }];
  if (a.refused_reason) words.push({ who: mine ? `${r.other} wrote` : `${we} wrote`, text: a.refused_reason });
  if (a.decision_reason) words.push({ who: 'Setnayan wrote', text: a.decision_reason });
  const done = (title: string, lines: string[]): BookingEndView => ({ tone: 'done', title, lines, words, terms: null, presses: [] });
  const freed = r.side === 'shop' ? (a.day_is_free ? ['The day is free again.'] : []) : says ? ['You can look for another supplier, or ask this one again.'] : [];

  const amounts = read.ended ? [`${formatPhp(read.ended.paidPhp)} was paid${read.ended.backPhp > 0 ? `, ${formatPhp(read.ended.backPhp)} given back` : ' when it ended'}.`] : [];

  switch (a.state) {
    case 'open': {
      const withUs = a.with_setnayan_at !== null || since(a.answer_until, now) >= 0;
      if (mine) {
        const lines = a.refused_at ? [`${r.other} ${isOne(r.side, r.other) ? 'doesn’t' : 'don’t'} agree.`] : [];
        if (withUs) lines.push('Setnayan looks at it now. The booking stands until then.');
        else lines.push(`Waiting for ${r.other} · until ${manilaDay(a.answer_until)}`);
        // Any host takes the hosts' ask back; in a shop the person who asked, the owner or a Shop Manager.
        const may = r.side === 'couple' ? r.mayAsk : r.mayAnswer || (r.mayAsk && a.asked_by === r.userId);
        return { tone: 'wait', title: `${we} asked to end this booking`, lines, words, terms: null, presses: may ? ['take_back'] : [] };
      }
      // Two people end a booking: whoever asked doesn't answer it too.
      const mayAnswer = r.mayAnswer && a.asked_by !== r.userId;
      const lines = [
        ...(a.refused_at ? [`${we} didn’t agree.`] : []),
        ...(withUs ? ['Setnayan looks at it now. The booking stands until then.'] : mayAnswer ? [`Answer by ${manilaDay(a.answer_until)}.`] : []),
        ...(mayAnswer ? [agreeWords(r), ...(read.giftGiven ? [giftStays(r.side)] : [])] : r.answers ? [`${r.answers} answers this.`] : r.side === 'couple' && !says ? ['The hosts answer this.'] : []),
      ];
      return {
        tone: mayAnswer && !withUs ? 'answer' : 'wait',
        title: `${asker} ask${askerIsMany ? '' : 's'} to end this booking`,
        lines,
        words,
        terms: mayAnswer ? read.terms : null,
        presses: mayAnswer ? (withUs ? ['agree'] : ['agree', 'refuse']) : [],
      };
    }
    case 'taken_back':
      if (!read.booked || since(a.closed_at, now) > 7 * DAY_MS) return null;
      return done(`${asker} took it back. The booking stands.`, []);
    case 'stands':
      if (!read.booked) return null;
      return done('Setnayan looked at it. The booking stands.', []);
    case 'day_came':
      if (since(a.closed_at, now) > 14 * DAY_MS) return null;
      return done('The day has come, so this ask is closed.', r.side === 'couple' ? ['If something went wrong, report a problem.'] : []);
    case 'agreed':
      if (read.booked) return null;
      return done(`This booking ended on ${manilaDay(a.closed_at)}. ${says ? 'You both agreed' : 'Both sides agreed'}.`, [...freed, ...amounts, settled]);
    case 'ended_by_setnayan':
      if (read.booked) return null;
      return done(`Setnayan ended this booking on ${manilaDay(a.closed_at)}.`, [...freed, ...amounts, settled]);
    case 'booking_gone':
      return null;
  }
}

/** Does this ask wait for the reader's own yes or no? For Today. PURE. */
export function waitsForAnswer(a: Pick<BookingEndAsk, 'state' | 'asked_side' | 'with_setnayan_at' | 'answer_until'>, side: BookingEndSide, now: number): boolean {
  return a.state === 'open' && a.asked_side !== side && a.with_setnayan_at === null && since(a.answer_until, now) < 0;
}

/** The terms of the first payment they agreed to when they booked, as plain lines, without the amount. PURE. */
export function policyTermLines(p: PolicySnapshot | null | undefined): string[] {
  if (!p) return [];
  return [
    ...(p.downpayment_non_refundable ? ['The first payment is non-refundable.'] : []),
    ...(p.no_show_forfeit ? ['A no-show forfeits the first payment.'] : []),
    ...(p.refund_window_days != null ? [`Refundable if cancelled within ${p.refund_window_days} day${p.refund_window_days === 1 ? '' : 's'} of booking.`] : []),
    ...(p.cancellation_terms?.trim() ? [p.cancellation_terms.trim()] : []),
  ];
}

export type BookingEndOutcome = { ok: boolean; said: string };

/** What a press came to, in words. `other` = the other side's name. PURE. */
export function bookingEndSaid(result: string | null | undefined, other: string, freed = false): BookingEndOutcome {
  const no = (said: string): BookingEndOutcome => ({ ok: false, said });
  const yes = (said: string): BookingEndOutcome => ({ ok: true, said });
  switch (result) {
    case 'asked':
      return yes(`Sent. ${other} can answer it for 3 days. The booking stands until then.`);
    case 'taken_back':
      return yes('Taken back. The booking stands.');
    case 'ended':
      return yes(freed ? 'The booking ended. The day is free again.' : 'The booking ended.');
    case 'with_setnayan':
      return yes('Sent. Setnayan looks at it now. The booking stands until then.');
    case 'refund_stands':
      return yes('Saved. The booking stands.');
    case 'already_asked':
      return no('There is an open ask on this booking already.');
    case 'reason_needed':
      return no('Write why, in a few words.');
    case 'new_reason_needed':
      return no('Setnayan looked at this and the booking stands. To ask again, write a new reason.');
    case 'day_came':
      return no('The day has come. If something went wrong, report a problem.');
    case 'not_booked':
    case 'no_shop_here':
      return no('This booking is not open any more.');
    case 'no_confirmed_payment':
      return no('No payment is confirmed on this booking, so it can be cancelled without asking.');
    case 'you_asked':
      return no('You asked this yourself. Somebody else has to answer it.');
    case 'already_answered':
      return no('This was answered already.');
    case 'already_closed':
      return no('This ask is closed already.');
    case 'not_yours':
      return no('You can’t answer this one.');
    default:
      return no('That didn’t go through. Nothing changed. Please try again.');
  }
}

/** Setnayan's line in the two sides' chat. No reason and no amount in it. PURE. */
export const BOOKING_END_CHAT = {
  asked: 'Asked to end this booking',
  taken_back: 'The ask to end this booking was taken back. The booking stands',
  refused: 'The ask to end this booking was not agreed. Setnayan looks at it now',
  with_setnayan: 'No answer in 3 days on the ask to end this booking. Setnayan looks at it now',
  agreed: 'Booking ended · agreed by both',
  ended_by_setnayan: 'Booking ended · decided by Setnayan',
  stands: 'Setnayan looked at it. The booking stands',
} as const;
