import { routes } from '@/lib/routes';
import { manilaDay } from '@/lib/manila-clock';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { CheckFirst } from './money-check';
import { didItReachTheShop } from '@/lib/shop-money-people';
import { newDayHoldsWords } from '@/lib/new-day-holds';
import type { ReactNode } from 'react';
import { WhyRow } from './why-row';
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  FileText,
  LogOut,
  MessageSquare,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { customerLandingHref } from '../customers/anchors';
import { ActionButton } from '@/components/action-button';
import { Badge } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';
import { Fold } from '@/app/_components/fold';
import { SupplierSubmit } from './supplier-submit';
import { waitingAge } from '@/lib/waiting-age';
import { wantsToBookWords } from '@/lib/client-words';
import { formatLongDate, formatLongTimestamp, monthDay } from '@/lib/format-date';
import { lockRequestFuseLabel } from '@/lib/lock-request-state';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { PayoutMethodNudge } from './payout-method-nudge';
import type { FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { BookingFeeNotice } from '@/app/_components/booking-fee-notice';
import { AskGiftLine, AskPriceLine, AskPriceSeen } from '@/app/_components/ask-facts-lines';
import type { AskFacts } from '@/lib/ask-facts';
import { BookedDayNotSetLine } from '@/app/_components/booked-day-not-set-line';
import { reviewTemper, CLOSED_WINDOW_GRACE_DAYS } from '@/lib/answers-desk';
import { VENDOR_REPLY_MAX_CHARS } from '@/lib/reviews';
import { APPOINTMENT_KIND_LABEL } from '@/lib/appointments';
import { parseVirtualLocation, virtualSummary } from '@/lib/virtual-meeting';
import { formatPhp } from '@/lib/orders';
import { formatCentavosPhp } from '@/lib/php';
import type { WhatsNewCard } from '@/lib/vendor-overview';
import { formatCount } from '@/lib/format-number';
import { changeOrderAmountPhrase } from '@/lib/change-order-notice';
import { dateChangeShort, todayRowTarget, type TodayRowWords } from '@/lib/supplier-today';
import { RowIcon, TodayRow, nextHref } from './supplier-today-first-screen';
import { SupplierOpenRow } from './supplier-open-row';
import { EventLinesBody, InquiryAnswers } from './event-lines';
import type { EventLines } from '@/lib/supplier-event-lines';
import { SHEET_LABEL } from '@/app/_components/sheet-groups';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/*
  🔘 THE ANSWERS WEAR THE BUTTON RULE (2026-10-12, owner "APPROVE ALL" look calls 1–3): every press here is an
  `ActionButton` (a door) or a `SupplierSubmit` (a form's submit — the shipped `SubmitButton`, its pending word and
  its no-touch veil, in ActionButton's class list). The row's MAIN verb is terracotta (`brand`), whatever it does —
  the meaning colours (green Agree, blue Reply) ended for main buttons; the word says what it does. Taking something
  back (remove a celebration · "it never arrived") is `danger`; the rest is `neutral`. 44 px tall, every one: a door
  is an `<a>`, which the house button floor does not reach, so it carries `TAP`.
  A server component hands each an ELEMENT for its icon, never a component.
*/
const TAP = 'min-h-11';
const ico = { 'aria-hidden': true, strokeWidth: 1.9 } as const;

/**
 * overview-sections.tsx — the presentational sections of the vendor Overview.
 *
 * RECOMPOSED in Glass PR-6 (2026-07-15 · Atelier-Glass rollout § 3.3) from the
 * editorial `--m-*` white-card layout to the glass language: the KPI cluster is
 * a `.sn-tile` glass bento (ring sweeps + Space-Mono numerals + `.sn-eye` gold
 * eyebrows), the What's-new feed is `.sn-card`s with warm-semantic tone chips,
 * and Ongoing / Upcoming are `.sn-tile` panels of opaque `.sn-row` items with
 * mono date blocks.
 *
 * 📋 ROWS, NOT CARDS (2026-10-08, supplier dashboard redesign S-PR1 — corpus
 * `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md` § 2 "Today"). The desk is
 * the "Also waiting" list now: one hairline row per ask, opening its answer in
 * place. The answers themselves — every form, every action, every sentence
 * said before a press — are the ones below, unchanged. "Ongoing" and "Upcoming
 * schedules" are gone from this file: both repeated the queue and Coming up.
 *
 * ⏹ THE FOCAL TILE AND THE KPI BENTO ARE RETIRED (2026-10-01, DECISION_LOG "THE
 * SUPPLIER PHONE APP — APPROVED, WITH THE THREE RECOMMENDED ANSWERS"). Today's
 * first screen is now ONE Next card + three numbers + Coming up
 * (`supplier-today-first-screen.tsx`); the feed, Ongoing and Upcoming below are
 * unchanged and still render under it. Every
 * numeral is real (feed-derived counts + real earnings); `m-serif` / `m-label-mono`
 * and all residual `--v-blue` accents are retired here (gold-700 eyebrows;
 * gold rings). Data sources are unchanged — only the expression.
 *
 * COLOR IS ONE SOURCE OF TRUTH. Each card kind maps to a single palette entry
 * ({ accent, eye, eyebrow }) in `CARD_KIND` — the left accent bar and the
 * eyebrow tint both read from it, so a kind can never be one colour in one place
 * and a contradictory colour in another. Per the Atelier-Glass kit, decorative
 * accents are the gold family; only genuine status uses a warm semantic:
 *   · inquiry  → gold (--sn-gold)       — a new lead, money-adjacent (decorative)
 *   · review   → gold when it is praise; WARNING when it is criticism, which is
 *                genuine status (the one kind whose tone is read off the row —
 *                see `cardTone`)
 *   · lock     → success (--sn-success) — a positive commit to confirm (semantic)
 *   · dispute  → danger (--sn-danger)   — needs attention (semantic)
 *   · lapsed ask → ink, and NO control at all — a closed window is not an action
 * The accent uses the -500 shade (a fill), the eyebrow the -700 shade (text on
 * light) of the SAME family — one colour identity per kind, two legible weights.
 */

type CardTone = { accent: string; eye: string; eyebrow: string };

/*
  🪤 `--sn-warn` IS NOT A TOKEN AND NEVER WAS — the amber lock-request accent
  below named it and therefore never rendered. An undefined `var()` is not an
  error: the accent bar's `background` resolves to nothing and the eyebrow's
  `color` falls back to the inherited ink, so a card the comment describes at
  length as deliberately amber has been drawing in the default text colour with a
  blank accent bar. The real tokens are `--sn-warning` (#B77E2E, a FILL — 2.92:1
  as text, so never text) and `--sn-warning-deep` (#7A5119, the text weight,
  5.84:1). Same family as the undefined `--font-serif` that had a whole overlay
  rendering in the phone's default serif: rejected, not thrown, and the only
  symptom is that it looks ordinary.
*/
const CARD_KIND: Record<
  Exclude<WhatsNewCard['kind'], 'review'>,
  CardTone
> = {
  // CTRL-B2 build 1. Neutral ink, deliberately: this row is an ASK, not news
  // and not a problem. A gold accent would make it compete with a live inquiry,
  // and a warm semantic is reserved for genuine status (the repo's colour rule).
  mark_complete: { accent: 'var(--m-ink)', eye: 'var(--m-ink)', eyebrow: 'Your event has finished' },
  inquiry: { accent: 'var(--sn-gold-500)', eye: 'var(--sn-gold-700)', eyebrow: 'New inquiry' },
  lock: { accent: 'var(--sn-success)', eye: 'var(--sn-success)', eyebrow: 'Lock request' },
  // Amber, not green: this one is a QUESTION with a deadline, not good news to
  // acknowledge. (The Record is exhaustive over the union — a missing kind is a
  // typecheck failure, which is why this line is not optional.)
  lock_request: {
    accent: 'var(--sn-warning)',
    eye: 'var(--sn-warning-deep)',
    eyebrow: 'Booking request — agree?',
  },
  /*
    THE ASK WHOSE WINDOW CLOSED. Deliberately the quietest row on the desk: grey,
    and the only card kind with no control at all. Painting "act on me" on a
    question that can no longer be answered is a lie told to somebody who has
    just lost a booking. (`--sn-ink-400` is 3.67:1 — fine for a bar, never for
    text, so the words use `--sn-ink-500`.)
  */
  lock_request_lapsed: {
    accent: 'var(--sn-ink-400)',
    eye: 'var(--sn-ink-500)',
    eyebrow: 'Booking request — the window closed',
  },
  message: {
    accent: 'var(--sn-gold-500)',
    eye: 'var(--sn-gold-700)',
    eyebrow: 'Waiting on your reply',
  },
  meeting: {
    accent: 'var(--sn-gold-500)',
    eye: 'var(--sn-gold-700)',
    eyebrow: 'A time to confirm',
  },
  quote_draft: {
    accent: 'var(--sn-gold-500)',
    eye: 'var(--sn-gold-700)',
    eyebrow: 'A quote you never sent',
  },
  contract_draft: {
    accent: 'var(--sn-gold-500)',
    eye: 'var(--sn-gold-700)',
    eyebrow: 'A contract you never sent',
  },
  /*
    Danger red, not amber. The lock_request card above is a question with a
    deadline; this one is a question whose "yes" is irreversible for the
    celebration and whose "no" holds somebody's wedding in place. It should not
    look like the others.
  */
  delete_request: {
    accent: 'var(--sn-danger)',
    eye: 'var(--sn-danger)',
    eyebrow: 'A client wants to remove an event',
  },
  dispute: { accent: 'var(--sn-danger)', eye: 'var(--sn-danger)', eyebrow: 'Delivery delay flagged' },
  report: { accent: 'var(--sn-danger)', eye: 'var(--sn-danger)', eyebrow: 'A problem was reported' },
  /*
    Amber — a question on a deadline (3 days), like the booking ask; the real
    tokens (`--sn-warning` fill, `--sn-warning-deep` text), never `--sn-warn`.
  */
  later_payment: { accent: 'var(--sn-success)', eye: 'var(--sn-success)', eyebrow: 'A payment to confirm' },
  change_order: { accent: 'var(--sn-warning)', eye: 'var(--sn-warning-deep)', eyebrow: 'A change to answer' },
  booking_end: { accent: 'var(--sn-warning)', eye: 'var(--sn-warning-deep)', eyebrow: 'Asked to end a booking' },
  date_change: {
    accent: 'var(--sn-warning)',
    eye: 'var(--sn-warning-deep)',
    eyebrow: 'Date change request',
  },
};

/**
 * ONE SOURCE, STILL. A review is the only kind whose tone depends on the row
 * itself: praise is decorative gold, and a review at or below 3 stars — or one
 * whose rating we could not read — is genuine status and wears the warm
 * semantic. The accent bar, the eyebrow tint and the eyebrow WORDS all come out
 * of this one call, so a card can never be amber and congratulatory at once.
 * `reviewTemper` is the pure rule; this function is only its expression.
 */
function cardTone(card: WhatsNewCard): CardTone {
  if (card.kind !== 'review') return CARD_KIND[card.kind];
  if (reviewTemper(card.rating) === 'praise') {
    return {
      accent: 'var(--sn-gold-500)',
      eye: 'var(--sn-gold-700)',
      eyebrow: card.rating
        ? `New ${card.rating}-star review — no reply yet`
        : 'New review — no reply yet',
    };
  }
  return {
    accent: 'var(--sn-warning)',
    eye: 'var(--sn-warning-deep)',
    eyebrow: 'A review needs your answer',
  };
}

/** Meta line joined with " · ", dropping empties. */
function metaLine(parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(' · ');
}

// ---------------------------------------------------------------------------
// 1 · ALSO WAITING — the answers desk, as rows that open in place.
//     Every open-task link anchors here (id="whats-new").
// ---------------------------------------------------------------------------

export function WhatsNewFeed({
  cards,
  acceptInquiry,
  declineInquiry,
  confirmLock,
  rejectLock,
  agreeLock,
  declineLock,
  agreeDeletion,
  declineDeletion,
  answerDateChange,
  postReviewReply,
  respondMeeting,
  markServiceComplete,
  payoutReadiness = 'unreadable',
  feeForecasts = {},
  incomplete = false,
  statusLine = '',
  asks,
  eventLines = {},
}: {
  cards: WhatsNewCard[];
  /**
   * 📋 The event's fixed lines, keyed by event id — an inquiry row opens to them (supplier dashboard v13, owner
   * 2026-10-29). Read once by the page (`readSupplierEventLines`); absent → the row opens to the shipped answer alone.
   */
  eventLines?: Readonly<Record<string, EventLines>>;
  /**
   * 📋 ALSO WAITING (supplier redesign S-PR1, 2026-10-08). Which of `cards` are
   * rows here, with the words and the "2 of 3" each one wears —
   * `supplierWaiting().asks` (`lib/supplier-today.ts`). The Next card's own ask
   * is left out by that rule, not by this component. Absent → every card is a
   * row, numbered in the order given (a caller with no Next card).
   */
  asks?: ReadonlyArray<{ card: WhatsNewCard; label: string; line: string; position: number; open: boolean; words?: TodayRowWords }>;
  /**
   * A booking-ask or deposit read did not reach the end. Said above the list,
   * and the "all caught up" empty state is never drawn on top of it — an empty
   * desk that could not be read must not look like a desk with nothing waiting.
   */
  incomplete?: boolean;
  acceptInquiry: (formData: FormData) => void | Promise<void>;
  declineInquiry: (formData: FormData) => void | Promise<void>;
  confirmLock: (formData: FormData) => void | Promise<void>;
  /** "It never arrived" — the shipped reject action, reachable from the row at last. */
  rejectLock: (formData: FormData) => void | Promise<void>;
  agreeLock: (formData: FormData) => void | Promise<void>;
  declineLock: (formData: FormData) => void | Promise<void>;
  agreeDeletion: (formData: FormData) => void | Promise<void>;
  declineDeletion: (formData: FormData) => void | Promise<void>;
  /** 🗓 Move to <date> · Unlock my service — `vendorAnswerDateChange` (owner 2026-10-01). */
  answerDateChange: (formData: FormData) => void | Promise<void>;
  /** The review reply is TAKEN HERE — the desk could name an unanswered review and not accept the answer. */
  postReviewReply: (formData: FormData) => void | Promise<unknown>;
  respondMeeting: (formData: FormData) => void | Promise<unknown>;
  /** The completion mark is TAKEN HERE — CTRL-B2 build 1. A desk that names
   *  an unmarked celebration and cannot accept the mark is the same defect as
   *  naming a review it cannot accept an answer to. */
  markServiceComplete: (formData: FormData) => void | Promise<void>;
  /**
   * S19 — can a couple see anywhere to pay this supplier? Shown on the booking
   * ask, where agreeing makes the deposit the couple's next step. Defaults to
   * `unreadable`, which renders nothing.
   */
  payoutReadiness?: PayoutReadiness;
  /**
   * What agreeing to each booking ask will cost this shop, keyed by
   * `event_vendors.vendor_id`. Resolved ONCE on the Today page so a feed with
   * two asks prices both without either card doing its own arithmetic.
   */
  feeForecasts?: Record<string, FeeDisclosure | null>;
  /**
   * "3 waiting · oldest 4 days", built by `deskStatusLine` on the page.
   * Passed in rather than derived here so the phrasing lives in exactly one
   * place and a guard can execute it.
   */
  statusLine?: string;
}) {
  const rows =
    asks ??
    cards.map((card, i) => ({ card, label: cardTone(card).eyebrow, line: '', position: i + 1, open: false, words: undefined as TodayRowWords | undefined }));
  // Nothing waits and everything was read: the Next card says "all caught up".
  // An empty list here would be furniture — and an empty list that could NOT be
  // read is not empty, so that case still speaks, below.
  if (rows.length === 0 && !incomplete) return null;
  return (
    /*
      🔒 THE ID STAYS `whats-new`. Shipped doors point at this fragment — every
      open-task link (`/vendor-dashboard#whats-new`), older notifications, and
      the Next card's own button when its answer is given on this page — and a
      fragment link to an id that does not exist scrolls nowhere and throws
      nothing.

      📋 ROWS, NOT CARDS (redesign S-PR1). One hairline row per ask — its words,
      one line, "2 of 3" — and the row OPENS THE ANSWER IN PLACE: the same forms
      and the same actions that were the desk's cards, unchanged. The plan drew
      each row as a door to the customer card "where the shipped inline forms
      already live"; two of them do not live there (a date change and a delete
      request are answered on this page and nowhere else), so the row is a fold
      and the answer stays where it works. One open at a time (`name`).
    */
    <section id="whats-new" data-also-waiting="" className="scroll-mt-24" aria-label="Also waiting">
      <p className="home-k2">
        Also waiting
        {statusLine ? <span className="sr-only"> — {statusLine}</span> : null}
      </p>
      {incomplete ? (
        <div role="status" className="pb-2 text-[13px] font-semibold text-warn-800">
          <InfoTip label="Some booking asks and payments couldn’t load" align="start">
            So this list may be missing some. Refresh the page to try again.
          </InfoTip>
        </div>
      ) : null}
      <div className="[&>div:first-child]:border-t-0">
        {rows.map(({ card, label, line, open, words }) =>
          /* 🚪 A ROW THAT IS ONLY A DOOR (simpler Today 2026-10-14: "Finish quote draft", "Contract draft", "Dispute
             open") — nothing is answered on Today, so the row opens the place it is answered. */
          words?.door ? (
            <div key={card.id} id={`ask-${card.id}`} data-today-ask={card.kind} className="scroll-mt-24 [&>a]:border-t-0 border-t border-ink/10">
              <TodayRow
                href={nextHref(words.door)}
                label={words.label}
                line={words.line}
                lineTone={words.lineTone ?? null}
                rowIcon={words.icon}
                pill={words.pill ? <Badge tone={words.pill.tone} data="today-ask">{words.pill.word}</Badge> : undefined}
              />
            </div>
          ) : (
          /* 🗂 THE SHARED FOLD (kind 19), as a supplier row that OPENS (`SupplierOpenRow`, supplier dashboard v13 — owner
             2026-10-29 "where is the expand look of these rows?"): in place on a phone, in the right column from 701. Its
             ONE action ("Reply" · "Confirm") sits beside the head and acts directly; the rest of the row opens the
             answer — the same forms and the same actions. `#ask-<id>` is the address older links name. The row wears
             its icon and its state ("2 d" · "Lapsed"), never a queue number. */
          <div key={card.id} id={`ask-${card.id}`} data-today-ask={card.kind} className="scroll-mt-24 border-t border-ink/10">
            <SupplierOpenRow
              id={`ask-${card.id}`}
              data="today-ask"
              title={words?.label ?? label}
              line={words?.line ?? line}
              defaultOpen={open}
              lead={words ? <RowIcon name={words.icon} /> : undefined}
              aside={words?.pill ? <Badge tone={words.pill.tone} data="today-ask">{words.pill.word}</Badge> : null}
              endPress={rowAct(card, confirmLock)}
            >
            <div className="pb-3 pl-3">
              <FeedCard
                card={card}
                acceptInquiry={acceptInquiry}
                declineInquiry={declineInquiry}
                confirmLock={confirmLock}
                rejectLock={rejectLock}
                agreeLock={agreeLock}
                declineLock={declineLock}
                agreeDeletion={agreeDeletion}
                declineDeletion={declineDeletion}
                answerDateChange={answerDateChange}
                postReviewReply={postReviewReply}
                respondMeeting={respondMeeting}
                markServiceComplete={markServiceComplete}
                payoutReadiness={payoutReadiness}
                feeForecasts={feeForecasts}
                lines={card.kind === 'inquiry' && card.eventId ? (eventLines[card.eventId] ?? null) : null}
              />
            </div>
            </SupplierOpenRow>
          </div>
          ),
        )}
      </div>
    </section>
  );
}

/**
 * THE ROW'S ONE ACTION, BESIDE ITS HEAD (prototype v13 `.sbtn`): it acts directly — the rest of the row opens. Only where
 * one tap is the whole answer: a reply opens the chat, a logged payment is confirmed (the shipped
 * `vendorAcknowledgeDeposit`, the same form as "Yes, it arrived" inside). A booking ask, a date change, a removal and a
 * review are answered inside the opened row, where the fee, the dates and the reply box are read first.
 */
function rowAct(card: WhatsNewCard, confirmLock: (formData: FormData) => void | Promise<void>): ReactNode {
  if (card.kind === 'inquiry' || card.kind === 'message') {
    const href = supplierChatHref(card.eventId, card.threadId);
    return <ActionButton tone="neutral" icon={<MessageSquare {...ico} />} label="Reply" name={`Reply — ${card.kind === 'message' ? card.coupleName : card.descriptor}`} href={href} className={TAP} />;
  }
  if (card.kind === 'lock') {
    return (
      <NotThroughForm action={confirmLock} className="contents">
        <input type="hidden" name="event_id" value={card.eventId} />
        <input type="hidden" name="vendor_id" value={card.eventVendorId} />
        <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Confirm" pendingLabel="Confirming…" />
      </NotThroughForm>
    );
  }
  return null;
}

/**
 * NOTHING TO ANSWER — the closed lines, under their own heading.
 *
 * Owner, on the shipped desk (2026-08-26 drawing, approved): it "mixes five
 * things waiting on you with a 5-star review that needs nothing". These are the
 * kinds `deskDisposition` calls `news`: a booking window that shut, a proposed
 * time that passed, and an open dispute — every one of which renders no control.
 *
 * ⚠ IT RENDERS THE SAME `<FeedCard>`, not a lighter copy of it. A second card
 * component would be a second place for a card kind to be drawn wrong, and the
 * dispatch guard in `answers-desk.test.ts` only watches one of them.
 *
 * ⚠ AND IT RENDERS NOTHING WHEN EMPTY — no "nothing here" tile. An empty second
 * list on a page whose first list is the point is furniture, not information.
 */
export function NothingToAnswerFeed({
  cards,
  ...actions
}: {
  cards: WhatsNewCard[];
  acceptInquiry: (formData: FormData) => void | Promise<void>;
  declineInquiry: (formData: FormData) => void | Promise<void>;
  confirmLock: (formData: FormData) => void | Promise<void>;
  rejectLock: (formData: FormData) => void | Promise<void>;
  agreeLock: (formData: FormData) => void | Promise<void>;
  declineLock: (formData: FormData) => void | Promise<void>;
  agreeDeletion: (formData: FormData) => void | Promise<void>;
  declineDeletion: (formData: FormData) => void | Promise<void>;
  /** 🗓 Move to <date> · Unlock my service — `vendorAnswerDateChange` (owner 2026-10-01). */
  answerDateChange: (formData: FormData) => void | Promise<void>;
  postReviewReply: (formData: FormData) => void | Promise<unknown>;
  respondMeeting: (formData: FormData) => void | Promise<unknown>;
  /**
   * Forwarded because this list renders the SAME `<FeedCard>` — see the docblock
   * above. A `mark_complete` card is an ASK and so never reaches this list, but
   * the component's props are shared, and leaving it out here would mean the
   * day somebody changes that disposition the card renders with no button and
   * no error. `vendor-desk-disposition.ts` is what decides; this just cannot be
   * the reason it breaks.
   */
  markServiceComplete: (formData: FormData) => void | Promise<void>;
}) {
  if (cards.length === 0) return null;
  return (
    /* The same hairline rows as "Also waiting" above, with no number: nothing
       here is waiting on the shop. Each opens the note it carries. */
    <section id="nothing-to-answer" data-nothing-to-answer="" className="scroll-mt-24" aria-label="Nothing to answer">
      <p className="home-k2">Nothing to answer</p>
      <div className="[&>div:first-child]:border-t-0">
        {cards.map((card) => (
          <div key={card.id} data-today-news={card.kind} className="border-t border-ink/10">
            <Fold data="today-news" title={cardTone(card).eyebrow} line="">
              <div className="pb-3 pl-3">
                <FeedCard
                  card={card}
                  {...actions}
                  payoutReadiness="unreadable"
                  feeForecasts={{}}
                />
              </div>
            </Fold>
          </div>
        ))}
      </div>
    </section>
  );
}

function FeedCard({
  card,
  acceptInquiry,
  declineInquiry,
  confirmLock,
  rejectLock,
  agreeLock,
  declineLock,
  agreeDeletion,
  declineDeletion,
  answerDateChange,
  postReviewReply,
  respondMeeting,
  markServiceComplete,
  payoutReadiness,
  feeForecasts,
  lines = null,
}: {
  card: WhatsNewCard;
  /** 📋 An inquiry's event lines (supplier dashboard v13) — null → the shipped answer alone. */
  lines?: EventLines | null;
  acceptInquiry: (formData: FormData) => void | Promise<void>;
  declineInquiry: (formData: FormData) => void | Promise<void>;
  confirmLock: (formData: FormData) => void | Promise<void>;
  /** "It never arrived" — the shipped reject action, reachable from the row at last. */
  rejectLock: (formData: FormData) => void | Promise<void>;
  agreeLock: (formData: FormData) => void | Promise<void>;
  declineLock: (formData: FormData) => void | Promise<void>;
  agreeDeletion: (formData: FormData) => void | Promise<void>;
  declineDeletion: (formData: FormData) => void | Promise<void>;
  /** 🗓 Move to <date> · Unlock my service — `vendorAnswerDateChange` (owner 2026-10-01). */
  answerDateChange: (formData: FormData) => void | Promise<void>;
  /** Forwarded to MarkCompleteBody — CTRL-B2 build 1. */
  markServiceComplete: (formData: FormData) => void | Promise<void>;
  postReviewReply: (formData: FormData) => void | Promise<unknown>;
  respondMeeting: (formData: FormData) => void | Promise<unknown>;
  payoutReadiness: PayoutReadiness;
  feeForecasts: Record<string, FeeDisclosure | null>;
}) {
  const tone = cardTone(card);
  return (
    /* No box (redesign S-PR1): the answer sits inside its row's fold, on the
       page's own ground. The eyebrow keeps the kind's one colour. */
    <div data-feed-card={card.kind}>
      <p className="sn-eye mb-1" style={{ color: tone.eye }}>
        {tone.eyebrow}
      </p>

      {card.kind === 'inquiry' && lines ? (
        /* 📋 The opened inquiry = the event's fixed lines (Event type · Celebrant · Hosted by "Asked you" · Location ·
           Date · Est. pax · Service requested · You also offer · For your service), their words, then Decline · Ask a
           question · Accept (supplier dashboard v13, owner 2026-10-29). */
        <>
          {card.messageExcerpt ? (
            <p className="mb-2 border-l-2 border-ink/15 pl-3 text-sm italic text-ink/75">“{card.messageExcerpt}”</p>
          ) : null}
          <EventLinesBody lines={lines} />
          <InquiryAnswers threadId={card.threadId} returnTo="/vendor-dashboard" acceptInquiry={acceptInquiry} declineInquiry={declineInquiry} />
        </>
      ) : card.kind === 'inquiry' ? (
        <InquiryBody
          card={card}
          acceptInquiry={acceptInquiry}
          declineInquiry={declineInquiry}
        />
      ) : card.kind === 'lock_request' ? (
        <LockRequestBody
          card={card}
          agreeLock={agreeLock}
          declineLock={declineLock}
          payoutReadiness={payoutReadiness}
          feeForecast={feeForecasts[card.eventVendorId] ?? null}
        />
      ) : card.kind === 'lock_request_lapsed' ? (
        <LockRequestLapsedBody card={card} />
      ) : card.kind === 'delete_request' ? (
        <DeleteRequestBody
          card={card}
          agreeDeletion={agreeDeletion}
          declineDeletion={declineDeletion}
        />
      ) : card.kind === 'date_change' ? (
        <DateChangeBody card={card} answerDateChange={answerDateChange} />
      ) : card.kind === 'lock' ? (
        <LockBody card={card} confirmLock={confirmLock} rejectLock={rejectLock} />
      ) : card.kind === 'mark_complete' ? (
        <MarkCompleteBody card={card} markServiceComplete={markServiceComplete} />
      ) : card.kind === 'review' ? (
        <ReviewBody card={card} postReviewReply={postReviewReply} />
      ) : card.kind === 'message' ? (
        <MessageBody card={card} />
      ) : card.kind === 'meeting' ? (
        <MeetingBody card={card} respondMeeting={respondMeeting} />
      ) : card.kind === 'quote_draft' ? (
        <QuoteDraftBody card={card} />
      ) : card.kind === 'contract_draft' ? (
        <ContractDraftBody card={card} />
      ) : card.kind === 'later_payment' || card.kind === 'change_order' ? (
        <ActionButton tone="brand" icon={<ArrowRight {...ico} />} label="Open" name={`Open ${card.coupleName}`} href={nextHref(todayRowTarget(card, Date.now()))} className={TAP} />
      ) : card.kind === 'booking_end' ? (
        <BookingEndAskBody card={card} />
      ) : card.kind === 'report' ? (
        <ReportBody card={card} />
      ) : (
        <DisputeBody card={card} />
      )}
    </div>
  );
}

/**
 * HOW LONG THIS HAS BEEN WAITING — on every row that is a question, which is
 * every row on this desk.
 *
 * ⚠ The old rule here was "enquiry cards ONLY … putting an age on those would
 * invent an SLA nobody agreed to", written when the feed sorted newest-first.
 * The feed sorts OLDEST-WAITING-FIRST now, so the age is not a promise of a
 * reply time — it is the reason the row is where it is. Hiding it left a
 * supplier unable to see why one card sat above another.
 */
function AgeLine({ since }: { since: string }) {
  const waited = waitingAge(since, Date.now());
  if (!waited) return null;
  return (
    <span style={waited.overdue ? { color: 'var(--m-mulberry)' } : undefined}>
      {waited.label}
    </span>
  );
}

export function MarkCompleteBody({
  card,
  markServiceComplete,
}: {
  card: Extract<WhatsNewCard, { kind: 'mark_complete' }>;
  markServiceComplete: (formData: FormData) => void | Promise<void>;
}) {
  /*
    THE ROW THAT STARTS THE WHOLE AFTER-THE-EVENT CHAIN (CTRL-B2 build 1).
    Measured 2026-09-22: `service_marked_complete_at` set on 0 of 51 bookings,
    `vendor_reviews` empty. The couple's confirm is gated on this mark and
    nothing ever asked a supplier for it.

    🔑 THE COPY SAYS WHAT IT UNLOCKS, not just what it does. "Mark it complete"
    alone reads like filing; a supplier presses it for the review, which is the
    thing that wins them their next booking.
  */
  return (
    <div className="space-y-3">
      <div className="text-[15px] text-ink">
        <InfoTip label={`${card.eventName} has finished. Confirm you delivered your service`} align="start">
          That lets the hosts confirm they received it, which is what opens your review.
        </InfoTip>
      </div>
      <p className="text-xs text-ink/70">{metaLine([card.eventDate ? formatLongDate(card.eventDate) : null])}</p>
      {/* 🔑 `event_id` ONLY. The shipped `vendorMarkServiceComplete` resolves the
          booking from (event, this shop's own profile) and ignores any vendor id
          — passing one would look like it scoped the write when it did not. */}
      <NotThroughForm action={markServiceComplete}>
        <input type="hidden" name="event_id" value={card.eventId} />
        {/* 📋 Today v2: answered on the row → back to Today, ticked (the action compares this literal exactly). */}
        <input type="hidden" name="return_to" value="/vendor-dashboard" />
        <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="I delivered this service" pendingLabel="Saving…" />
      </NotThroughForm>
    </div>
  );
}

export function InquiryBody({
  card,
  acceptInquiry,
  declineInquiry,
}: {
  card: Extract<WhatsNewCard, { kind: 'inquiry' }>;
  acceptInquiry: (formData: FormData) => void | Promise<void>;
  declineInquiry: (formData: FormData) => void | Promise<void>;
}) {
  // `card.descriptor` is WHO IS ASKING — the event's name ("Cale & Ice"), or
  // "New customer" only when the event has none. Anonymisation was retired
  // 2026-09-08 ("we do not need to hide anything, since no more tokens"), so it is
  // the card's heading now (it was the hard-coded words "New customer" over the
  // top of the real name), not a meta-line word.
  const meta = metaLine([
    formatLongDate(card.eventDate),
    card.category,
    card.paxAtInquiry ? `~${formatCount(card.paxAtInquiry)} guests` : null,
  ]);
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.descriptor}</p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {meta}
        {/* § 2.4 EXTEND 1 — how long this couple has been waiting for a reply.
          *  ⚠ IT USED TO BE A SECOND COPY OF THIS, inline, with a docblock saying
          *  enquiry cards were the only place an age belonged. Every row on the
          *  desk carries one now, so it is ONE component (`AgeLine`) — two copies
          *  of the same clock is how two surfaces come to disagree about it. */}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      {/* WHAT THEY ASKED. Granted pre-accept by the 2026-07-15 anonymisation
          decision — *"a vendor sees the JOB (… guest/budget bands · category ·
          couple's message text)"* — and already shown pre-accept on the thread
          page. This card withheld it, so a supplier chose Accept or Decline
          without seeing the question. Quoted, never summarised: a paraphrase is
          a second author's version of what somebody asked. */}
      {card.messageExcerpt ? (
        <p className="mt-2 border-l-2 border-ink/15 pl-3 text-sm italic text-ink/75">
          “{card.messageExcerpt}”
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NotThroughForm action={acceptInquiry} className="contents">
          <input type="hidden" name="thread_id" value={card.threadId} />
          <input type="hidden" name="return_to" value="/vendor-dashboard" />
          <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Accept" pendingLabel="Accepting…" />
        </NotThroughForm>
        <NotThroughForm action={declineInquiry} className="contents">
          <input type="hidden" name="thread_id" value={card.threadId} />
          <input type="hidden" name="return_to" value="/vendor-dashboard" />
          <SupplierSubmit tone="neutral" icon={<X {...ico} />} label="Decline" pendingLabel="Declining…" />
        </NotThroughForm>
      </div>
    </>
  );
}

/**
 * PR-H step 2 — the supplier's answer, on the surface they actually open.
 *
 * Plain forms with a hidden booking id, no client JS, mirroring LockBody. The
 * form carries ONLY `vendor_id`: every side effect keys on the event id the
 * DEFINER RPC read off the row it authorized, never on anything posted here.
 *
 * The decline sits inside a fold (the shared `Fold`) rather than beside Agree — a no is a real
 * answer the couple needs, but it should not be one mis-tap away from a yes.
 */
export function LockRequestBody({
  card,
  agreeLock,
  declineLock,
  payoutReadiness,
  feeForecast,
  askFacts,
  onCard = false,
}: {
  card: Extract<WhatsNewCard, { kind: 'lock_request' }>;
  agreeLock: (formData: FormData) => void | Promise<void>;
  declineLock: (formData: FormData) => void | Promise<void>;
  payoutReadiness: PayoutReadiness;
  /** What this booking will cost them, named BEFORE the Agree button. */
  feeForecast: FeeDisclosure | null;
  /** The price and the gift of the yes (`readAskFacts`): this card has no picker, so both are named above Agree. */
  askFacts?: AskFacts;
  /**
   * ✅ ON THE NEXT CARD (simpler Today, 2026-10-14 — prototype moment "The couple asks to book"): the card's own
   * title and line already say who and when, so the answer starts at the fee. The SAME forms, the SAME fee notice
   * above Agree — one answer, drawn in two places, never two answers.
   */
  onCard?: boolean;
}) {
  // Rendered on the server, so "now" is the render instant.
  // ONE phrasing, shared with the customer card and the Customers roster — three
  // surfaces wording the same deadline three ways is how they come to disagree
  // about it. The window is 48 hours (owner 2026-08-28), so this now counts in
  // HOURS below a day: "Last day to answer" spent half a two-day fuse saying the
  // same thing at 23 hours and at 3 minutes.
  const fuse = lockRequestFuseLabel(card.expiresAt, new Date());
  // The package they asked for, in the notice's own words, with its total.
  const asked = card.askedPackage ?? null;
  const asks = wantsToBookWords(card.coupleName, asked?.name ?? null);
  const total = asked?.totalPhp != null ? `Total ${formatPhp(asked.totalPhp)}` : null;
  const detail = metaLine([
    card.eventDate ? monthDay(card.eventDate) : null,
    // waitingAge returns { label, overdue } — metaLine wants strings.
    waitingAge(card.requestedAt, Date.now())?.label ?? null,
    fuse,
  ]);
  return (
    <>
      {onCard ? (
        <>
          {asked ? <p className="text-sm font-semibold text-ink">{asks}</p> : null}
          {total ? <p className="mb-1 text-sm text-ink/70">{total}</p> : null}
          {fuse ? <p className="mb-1 text-[13px] text-ink/70">{fuse}</p> : null}
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-ink">{asks}</p>
          {total ? <p className="mt-0.5 text-sm text-ink/70">{total}</p> : null}
          <p className="mt-0.5 text-sm text-ink/70">{detail}</p>
        </>
      )}
      {askFacts && !total ? <AskPriceLine totalPhp={askFacts.totalPhp} /> : null}
      <PayoutMethodNudge readiness={payoutReadiness} context="lock" />
      {/* ⚠ ABOVE THE BUTTON. A fee named after the press is a receipt. */}
      <BookingFeeNotice disclosure={feeForecast} />
      {askFacts ? <AskGiftLine basis={askFacts.giftBasis} /> : null}
      <BookedDayNotSetLine names={askFacts?.dayNotSet} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NotThroughForm action={agreeLock}>
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          <AskPriceSeen bookedPhp={askFacts?.bookedPhp} />
          <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Agree to this booking" pendingLabel="Agreeing…" />
        </NotThroughForm>
      </div>
      <Fold data="answer-no" title={onCard ? 'Turn it down' : 'Can’t take this booking?'} className="mt-1">
        <NotThroughForm action={declineLock} className="mb-1 flex flex-wrap items-center gap-2">
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          <WhyRow />
          <SupplierSubmit tone="neutral" icon={<X {...ico} />} label="Turn it down" pendingLabel="Sending…" />
        </NotThroughForm>
      </Fold>
    </>
  );
}

/**
 * 🗓 A COUPLE ASKS TO MOVE THEIR DATE, AND IT CLASHES WITH YOUR CALENDAR (owner
 * 2026-10-01, "A CLASHING DATE GOES TO THE SUPPLIER IN CONFLICT"; approved with
 * the controller's three safeguards). Two answers, nothing else:
 *
 *   · **Move to <date>** — you confirm you can do the new date. Your booking
 *     stays; your held day moves with the date when the couple applies it.
 *   · **Unlock my service** — you release the booking. Money logged with it is
 *     settled by the cancellation terms ON THE BOOKING (Setnayan support takes
 *     the case) — Setnayan never decides a refund, and the card says so before
 *     the press.
 *
 * ⏳ The deadline is said: after 3 days without an answer the couple may keep
 * waiting, release the booking themselves, or cancel the change.
 */
export function DateChangeBody({
  card,
  answerDateChange,
  returnTo,
  decides = null,
}: {
  card: Extract<WhatsNewCard, { kind: 'date_change' }>;
  answerDateChange: (formData: FormData) => void | Promise<void>;
  /** The client card path when answered on Details — the answer lands back there (`dayAnswerBack`). Absent → Today. */
  returnTo?: string;
  /** Who releases a booking, when the reader may not: they still say yes to the new date. Null = the reader may. */
  decides?: string | null;
}) {
  // The short words the Next card says ("Move to Sun 25 Oct") — one way to say the date on one screen.
  const to = dateChangeShort(card.proposedDate, card.proposedPrecision);
  const from = card.fromDate ? dateChangeShort(card.fromDate, card.fromPrecision) : 'their current date';
  const overdue = new Date(card.dueAt).getTime() <= Date.now();
  const holds = newDayHoldsWords(card.newDayHolds, to);
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.coupleName} asks to move their date</p>
      <p className="mt-0.5 text-sm text-ink/70">
        {from} &rarr; {to}
      </p>
      <div className="mt-2 text-[13px] font-semibold text-ink">
        <InfoTip
          label={
            overdue
              ? 'Your 3 days are up — they may now release the booking themselves.'
              : `Answer by ${formatLongTimestamp(card.dueAt)} — after that they may release the booking themselves.`
          }
          align="start"
        >
          The new date clashes with your calendar. Tell them whether you can move with them.
        </InfoTip>
      </div>
      {holds ? (
        <p className="mt-2 text-sm font-semibold text-ink" data-new-day-holds="">
          {holds}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2" data-date-change-answer={card.eventVendorId}>
        <NotThroughForm action={answerDateChange}>
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          <input type="hidden" name="answer" value="moved" />
          <SupplierSubmit tone="brand" main icon={<CalendarClock {...ico} />} label={`Move to ${to}`} pendingLabel="Saving…" />
        </NotThroughForm>
        {decides ? null : (
        <NotThroughForm action={answerDateChange}>
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          <input type="hidden" name="answer" value="unlocked" />
          <SupplierSubmit tone="neutral" icon={<LogOut {...ico} />} label="Unlock my service" pendingLabel="Releasing…" />
        </NotThroughForm>
        )}
      </div>
      <div className="mt-2 text-[13px] text-ink/70">
        {decides ? (
          `Can’t do the new date? Ask ${decides} to answer.`
        ) : (
        <InfoTip label="What unlocking does" align="start">
          Unlocking releases this booking. Any payment is settled by the cancellation terms on the booking — Setnayan
          never decides a refund.
        </InfoTip>
        )}
      </div>
    </>
  );
}

/**
 * The couple wants to remove a celebration this supplier was PAID for, and only
 * the supplier can release it (owner 2026-08-21).
 *
 * ── WHAT IT SAYS, AND WHY ──────────────────────────────────────────────────
 * This is somebody being told a wedding they were paid for is being erased. It
 * may have been cancelled, or called off, or something sad may have happened.
 * The card does not speculate and does not apologise on the couple's behalf —
 * it states the fact, the date, and the two things the supplier actually needs
 * to decide: their own record is kept either way, and nothing is removed until
 * they answer.
 *
 * 🔒 NO AMOUNT (owner ruling, D1). The figure we hold is the COUPLE'S ledger
 * entry and may not match what the supplier banked; a wrong number on this card
 * starts a dispute. It says "a payment" and stops there.
 *
 * ⏳ NO DEADLINE, deliberately (owner ruling, D3). An unanswered ask stays open
 * forever with one reminder. There is no fuse to display because there is no
 * fuse — anything that auto-agreed would manufacture a consent nobody gave.
 * The card therefore says what silence means: nothing happens.
 */
export function DeleteRequestBody({
  card,
  agreeDeletion,
  declineDeletion,
  returnTo,
}: {
  card: Extract<WhatsNewCard, { kind: 'delete_request' }>;
  agreeDeletion: (formData: FormData) => void | Promise<void>;
  declineDeletion: (formData: FormData) => void | Promise<void>;
  /** The client card path when answered on Details — the answer lands back there (`dayAnswerBack`). Absent → Today. */
  returnTo?: string;
}) {
  const detail = metaLine([
    card.eventDate ? monthDay(card.eventDate) : null,
    waitingAge(card.requestedAt, Date.now())?.label ?? null,
  ]);
  return (
    <>
      <p className="text-sm font-semibold text-ink">
        An event you were paid for is being removed
      </p>
      <p className="mt-0.5 text-sm text-ink/70">{detail}</p>
      <div className="mt-2 text-[13px] font-semibold text-ink">
        <InfoTip label="Your booking record, your reviews and your figures stay with your shop" align="start">
          Their records show a payment to you. If you agree, the hosts&rsquo; event is removed — your booking record,
          your reviews and your figures stay with your shop. Nothing is removed until you answer, and there is no time limit.
        </InfoTip>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NotThroughForm action={agreeDeletion}>
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          {/* Taking something away for good is the delete look — never the accent. */}
          <SupplierSubmit tone="danger" main icon={<Trash2 {...ico} />} label="Agree to remove it" pendingLabel="Agreeing…" />
        </NotThroughForm>
      </div>
      <Fold data="answer-no" title="Not yet — say why" className="mt-1">
        <NotThroughForm action={declineDeletion} className="mb-1 flex flex-wrap items-center gap-2">
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          <WhyRow />
          <SupplierSubmit tone="neutral" icon={<X {...ico} />} label="Keep it for now" pendingLabel="Sending…" />
        </NotThroughForm>
      </Fold>
    </>
  );
}

/** What the couple says they paid, how, and their receipt: the first payment and a later one read the same. */
function LoggedPayment({ amountPhp, method, receiptUrl }: { amountPhp: number | null; method: string | null; receiptUrl: string | null }) {
  return (
    <>
      {/* 💸 AMOUNT · METHOD (supplier dashboard v13, "Payment logged = amount · method · receipt"): their own words,
          drawn only when they said them — never a ₱0 standing in for an amount nobody wrote. */}
      {amountPhp || method ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-4" data-lock-logged="">
          {amountPhp ? (
            <div>
              <dt className={SHEET_LABEL}>Amount</dt>
              <dd className="text-[15px] tabular-nums text-ink">{formatPhp(amountPhp)}</dd>
            </div>
          ) : null}
          {method ? (
            <div>
              <dt className={SHEET_LABEL}>How</dt>
              <dd className="text-[15px] text-ink">{method}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {receiptUrl ? (
        <a
          href={receiptUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-sn-accent underline-offset-2 hover:underline"
          data-lock-receipt=""
        >
          {/* The receipt itself, small — tap for full size (a PDF shows its mark instead). */}
          {/\.pdf(\?|$)/i.test(receiptUrl) ? (
            <FileText aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={receiptUrl} alt="" className="h-14 w-14 flex-none rounded-lg object-cover" />
          )}
          See what they sent
        </a>
      ) : (
        <p className="mt-2 text-sm text-ink/70">They attached no receipt.</p>
      )}
    </>
  );
}

const YES_TO_TODAY = <input type="hidden" name="return_to" value="/vendor-dashboard" />;

/** A payment after the first one: the shop says it arrived, or that it did not. */
export function LaterPaymentBody({
  card,
  confirm,
  refuse,
}: {
  card: Extract<WhatsNewCard, { kind: 'later_payment' }>;
  confirm: (formData: FormData) => Promise<unknown>;
  refuse: (formData: FormData) => Promise<unknown>;
}) {
  const id = (
    <>
      <input type="hidden" name="payment_id" value={card.paymentId} />
      {YES_TO_TODAY}
    </>
  );
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.coupleName}</p>
      <p className="mt-0.5 text-sm text-ink/70">
        {metaLine(['They say they have paid you', card.eventDate ? monthDay(card.eventDate) : null])}
        {' · '}
        <AgeLine since={card.recordedAt} />
      </p>
      <LoggedPayment amountPhp={card.amountPhp} method={card.method} receiptUrl={card.proofUrl} />
      <p className="mt-3 text-sm font-medium text-ink">{didItReachTheShop(card.amountPhp ? formatPhp(card.amountPhp) : null)}</p>
      <CheckFirst className="mt-0.5 text-sm text-ink/70" />
      <NotThroughForm action={confirm} className="mt-3">
        {id}
        <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Yes, it arrived" pendingLabel="Confirming…" />
      </NotThroughForm>
      <Fold data="answer-no" title="It hasn’t arrived?" className="mt-1">
        <NotThroughForm action={refuse} className="mb-1 flex flex-wrap items-center gap-2">
          {id}
          <WhyRow />
          <SupplierSubmit tone="danger" icon={<X {...ico} />} label="It never arrived" pendingLabel="Sending…" />
        </NotThroughForm>
      </Fold>
    </>
  );
}

/** The couple proposed a change to the agreed booking: what it is, what it does to the total, and the two answers. */
export function ChangeOrderBody({
  card,
  answer,
}: {
  card: Extract<WhatsNewCard, { kind: 'change_order' }>;
  answer: (formData: FormData) => void | Promise<void>;
}) {
  const money = changeOrderAmountPhrase(card.deltaPhp);
  const form = (decision: 'accept' | 'decline', submit: ReactNode) => (
    <NotThroughForm action={answer} className="contents">
      <input type="hidden" name="event_id" value={card.eventId} />
      <input type="hidden" name="change_order_id" value={card.changeOrderId} />
      <input type="hidden" name="decision" value={decision} />
      {YES_TO_TODAY}
      {submit}
    </NotThroughForm>
  );
  return (
    <div data-change-order-ask="">
      <p className="text-sm font-semibold text-ink">{card.title?.trim() || 'A change to the booking'}</p>
      <p className="mt-0.5 text-sm text-ink/70">
        {metaLine([card.coupleName, card.eventDate ? monthDay(card.eventDate) : null])}
        {' · '}
        <AgeLine since={card.askedAt} />
      </p>
      {money ? <p className="mt-2 text-sn-lg tabular-nums text-ink">{`It ${money}.`}</p> : null}
      {card.description?.trim() ? <p className="mt-1 whitespace-pre-line text-sm text-ink/75">{card.description.trim()}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {form('accept', <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Accept" pendingLabel="Accepting…" />)}
        {form('decline', <SupplierSubmit tone="neutral" icon={<X {...ico} />} label="Decline" pendingLabel="Declining…" />)}
      </div>
    </div>
  );
}

/**
 * SOMEBODY SAYS THEY PAID YOU — and now the row can say NO.
 *
 * ⚖ OWNER RULING 2026-08-27, asked directly: *"yes. they can declare it."*
 *
 * 🔑 RULE 0: THE "NO" WAS ALREADY BUILT — it is `vendorRejectDeposit` and the
 * `reject_vendor_deposit` RPC behind it, shipped with an ownership gate, a
 * single-winner UPDATE and a reason that reaches the couple. What did not exist
 * was a way to reach it from HERE: the desk asked a money question and offered
 * one answer, with the other one screen away on the customer's own card. So this
 * mirrors that card's control exactly rather than inventing a second way to say
 * no — two mechanisms for one answer is how they come to disagree.
 *
 * 🧾 AND THE RECEIPT WAS ALREADY IN THE CARD'S HAND. `proofUrl` has been fetched
 * into this card since it was written and never rendered once, so a supplier was
 * asked to confirm a payment without being shown the proof of it — the answer the
 * whole row exists for, decided blind.
 *
 * 🗣 THE COPY IS A CLAIM NOW, NOT A FACT. It read "Downpayment received", which
 * states as settled the very thing the supplier is being asked to judge.
 *
 * ⛔ The refusal stays behind a fold with its own reason box. A "no" is a real
 * answer the couple needs and must not be one mis-tap from the "yes" — the same
 * restraint the booking-ask and deletion cards keep.
 */
export function LockBody({
  card,
  confirmLock,
  rejectLock,
}: {
  card: Extract<WhatsNewCard, { kind: 'lock' }>;
  confirmLock: (formData: FormData) => void | Promise<unknown>;
  rejectLock: (formData: FormData) => void | Promise<unknown>;
}) {
  const detail = metaLine([
    'They say they have made your first payment',
    card.eventDate ? monthDay(card.eventDate) : null,
  ]);
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.coupleName}</p>
      <p className="mt-0.5 text-sm text-ink/70">
        {detail}
        {' · '}
        <AgeLine since={card.recordedAt} />
      </p>
      <LoggedPayment amountPhp={card.amountPhp ?? null} method={card.method ?? null} receiptUrl={card.proofUrl} />
      <p className="mt-3 text-sm font-medium text-ink">{didItReachTheShop(card.amountPhp ? formatPhp(card.amountPhp) : null)}</p>
      <CheckFirst className="mt-0.5 text-sm text-ink/70" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NotThroughForm action={confirmLock} className="contents">
          <input type="hidden" name="event_id" value={card.eventId} />
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {/* 📋 Today v2: confirmed on the row → back to Today (`depositAnswerReturnTo`'s one exact literal). */}
          <input type="hidden" name="return_to" value="/vendor-dashboard" />
          <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Yes, it arrived" pendingLabel="Confirming…" />
        </NotThroughForm>
        {/* 📋 Today v2 (drawing part 5, "What v2 removes"): one main button — "View the payment" left the row. */}
      </div>
      <Fold data="answer-no" title="It hasn’t arrived?" className="mt-1">
        <NotThroughForm action={rejectLock} className="mb-1 flex flex-wrap items-center gap-2">
          <input type="hidden" name="event_id" value={card.eventId} />
          <input type="hidden" name="vendor_id" value={card.eventVendorId} />
          {/* Comes back HERE with the outcome, instead of moving the supplier to
              another screen the moment they answer. The action selects from a
              fixed pair — the posted value is never used as a path. */}
          <input type="hidden" name="return_to" value="/vendor-dashboard" />
          <input
            type="text"
            name="reason"
            maxLength={200}
            placeholder="Why? (optional — they see this)"
            className="h-11 min-w-0 flex-1 rounded-full border px-4 text-sm"
            style={{ borderColor: 'var(--sn-line)' }}
          />
          <SupplierSubmit tone="danger" icon={<X {...ico} />} label="It never arrived" pendingLabel="Sending…" />
        </NotThroughForm>
        <div className="mb-2 mt-2 text-[13px] text-ink/70">
          <InfoTip label="What this does" align="start">
            Their record stays, marked as not received, and they can send it again. It does not cancel the booking, and
            nothing about your date changes.
          </InfoTip>
        </div>
      </Fold>
    </>
  );
}

/**
 * THE ANSWER IS TAKEN HERE.
 *
 * The feed could say a review was unanswered and could not accept the answer —
 * it linked away to the Reviews page, which is the one thing a list of answers
 * you owe must not do with the answer it is asking for. The box is on the row.
 *
 * 🔒 ONE PUBLIC REPLY, FINAL ONCE POSTED (owner 2026-06-29; the `lock_vendor_reply`
 * trigger refuses any change). So the card says so BEFORE the button, not after,
 * and the reply is never a one-tap send of pre-written words.
 *
 * ⚠ AND IT IS NOT ONLY PRAISE ANY MORE. This body is now reached by a one-star
 * review, so nothing here may assume the words above it were kind: the fallback
 * line states the rating instead of thanking anybody, and the placeholder does
 * not tell a shop how to feel about what was said.
 */
export function ReviewBody({
  card,
  postReviewReply,
}: {
  card: Extract<WhatsNewCard, { kind: 'review' }>;
  postReviewReply: (formData: FormData) => void | Promise<unknown>;
}) {
  const stars = typeof card.rating === 'number' ? `${card.rating} of 5` : 'Rating unavailable';
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.coupleName}</p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {stars}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      {card.quote ? (
        <p className="mt-1 max-w-prose text-sm italic text-ink/70">
          &ldquo;{card.quote}&rdquo;
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink/70">They left a rating with no words.</p>
      )}
      <NotThroughForm action={postReviewReply} className="mt-3 space-y-2">
        <input type="hidden" name="review_id" value={card.reviewId} />
        {/* Brings the vendor back to the desk instead of the Reviews page. */}
        <input type="hidden" name="return_to" value="/vendor-dashboard" />
        <label htmlFor={`desk_reply_${card.reviewId}`} className="sr-only">
          Your public reply
        </label>
        <textarea
          id={`desk_reply_${card.reviewId}`}
          name="reply"
          required
          rows={2}
          maxLength={VENDOR_REPLY_MAX_CHARS}
          placeholder="Write your public reply — clients reading your shop will see it."
          className="input-field min-h-[64px] w-full py-2 text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink/70">
            One public reply, and it&rsquo;s final once posted.
          </p>
          <div className="flex items-center gap-2">
            <SupplierSubmit tone="brand" main icon={<Reply {...ico} />} label="Post reply" pendingLabel="Posting…" />
          </div>
        </div>
      </NotThroughForm>
    </>
  );
}

/** They asked to end a booking with a confirmed payment. Why, the terms and the answer are on the client's page. */
export function BookingEndAskBody({ card }: { card: Extract<WhatsNewCard, { kind: 'booking_end' }> }) {
  return (
    <>
      <p className="text-sm font-semibold text-ink">{`${card.coupleName} asked to end the booking`}</p>
      <p className="mt-0.5 text-sn-md tabular-nums text-ink/70">
        {metaLine([card.eventDate ? monthDay(card.eventDate) : null, `Answer by ${manilaDay(card.answerUntil)}`])}
      </p>
      <p className="mt-2 text-sn-md text-ink">Read why they asked, then agree or not. The booking stands until then.</p>
      <div className="mt-3">
        <ActionButton tone="brand" main icon={<ArrowRight {...ico} />} label="Read and answer" href={`${routes.vendorDashboard.clients.detail(card.eventId)}?tab=details`} className={TAP} />
      </div>
    </>
  );
}

/**
 * The hosts reported a problem with this booking to Setnayan. The card says so, what it is about and who has it; what they
 * wrote is between them and Setnayan (the hosts were told that before they sent it). Its one door is the conversation.
 * A report about the delivery is the shop's to read too (the hosts were told so): `wordsHref` opens it on the client's page.
 */
export function ReportBody({ card }: { card: Extract<WhatsNewCard, { kind: 'report' }> }) {
  return (
    <>
      <p className="text-sm font-semibold text-ink">They reported a problem to Setnayan</p>
      <p className="mt-0.5 text-sn-md tabular-nums text-ink/70">
        {metaLine([card.eventName, card.about])}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      <p className="mt-2 text-sn-md text-ink">
        Setnayan looks at it and writes to you if anything is needed. Nothing is decided yet and no money moves.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ActionButton
          tone="brand"
          main
          icon={card.threadHref ? <MessageSquare {...ico} /> : <ArrowRight {...ico} />}
          label={card.threadHref ? 'Talk to them' : 'Open the client'}
          href={card.threadHref ?? routes.vendorDashboard.clients.detail(card.eventId)}
          className={TAP}
        />
        {card.wordsHref && card.threadHref ? (
          <ActionButton tone="neutral" icon={<ArrowRight {...ico} />} label="Read what they wrote" href={card.wordsHref} className={TAP} />
        ) : null}
      </div>
    </>
  );
}

/**
 * A JUDGEMENT, SO A SENTENCE AND A WAY IN — NEVER A FAST BUTTON.
 *
 * A couple has said a delivery was late. There is no answer to that which can be
 * given in one tap from a list without reading what they actually said, so this
 * card gets the one thing it was missing: a sentence telling the supplier what
 * the flag means and what happens next.
 */
export function DisputeBody({ card }: { card: Extract<WhatsNewCard, { kind: 'dispute' }> }) {
  return (
    <>
      <p className="text-sm font-semibold text-ink">
        A client flagged a delivery delay
      </p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {metaLine([card.eventName, card.label])}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      <div className="mt-2 text-[13px] font-semibold text-ink">
        <InfoTip label="Read what they said and answer them in your own words" align="start">
          They marked something you handed over as late. Nothing is decided by us and no money moves. A flag they raised by mistake comes down when they clear it.
        </InfoTip>
      </div>
      <div className="mt-3">
        {/*
          THE DESTINATION MATCHES THE SENTENCE ABOVE IT. "Read what they said
          and answer them in your own words" is the CONVERSATION — the customer
          card's handover list carries the status chip and no reply box. It used
          to be a bare client route, which only reached the chat by accident
          (the #5614 redirect) and landed on Overview whenever there was no
          thread or the shell flag was off. Named, not inferred.
        */}
        <ActionButton
          tone="brand"
          main
          icon={card.threadHref ? <MessageSquare {...ico} /> : <ArrowRight {...ico} />}
          label={card.threadHref ? 'Answer them' : 'Open the handover'}
          href={card.threadHref ?? `/vendor-dashboard/clients/${card.eventId}?tab=schedule`}
          className={TAP}
        />
      </div>
    </>
  );
}

/**
 * THE BOOKING ASK WHOSE SEVEN DAYS RAN OUT.
 *
 * 🔑 IT DOES NOT VANISH — a row that simply disappears reads as one you
 * answered. It keeps the answerable card's place in the feed for a week and then
 * clears itself, and it carries NO control: `vendor_agree_to_lock` refuses a
 * lapsed request, so any button here would be one that refuses the person it is
 * shown to. (Until now the answerable card kept rendering forever — expiry in
 * this product is lazy — telling a supplier it was their "Last day to answer"
 * long after it stopped being any day at all.)
 */
export function LockRequestLapsedBody({
  card,
}: {
  card: Extract<WhatsNewCard, { kind: 'lock_request_lapsed' }>;
}) {
  /* 🔴 A TIMESTAMP, NOT A DATE — and it used to be rendered in whatever zone the
     RUNTIME happened to be in. Vercel runs UTC and Manila is UTC+8, so a lock
     that lapsed at 07:00 Manila was stamped 23:00 the PREVIOUS day and this card
     named the wrong day to the supplier. `meetingWhen` twenty lines below
     already zones to Asia/Manila; this is the same page agreeing with itself.
     The locale is pinned for the reason given on `monthDay`. */
  const closed = card.expiresAt
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'Asia/Manila',
      }).format(new Date(card.expiresAt))
    : null;
  return (
    <>
      <p className="text-sm font-semibold text-ink">
        {card.coupleName} asked to book you, and nobody answered in time
      </p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {metaLine([
          card.eventDate ? monthDay(card.eventDate) : null,
          closed ? `closed ${closed}` : null,
        ])}
      </p>
      <div className="mt-2 text-[13px] text-ink/70">
        <InfoTip label="Nothing was booked" align="start">
          The date was never held for you. If they still want you, they can ask again — this note clears itself in about{' '}
          {CLOSED_WINDOW_GRACE_DAYS} days.
        </InfoTip>
      </div>
    </>
  );
}

/**
 * A REPLY OWED IN A CONVERSATION THIS SHOP ALREADY ACCEPTED — probably the
 * commonest row on this desk, and it appeared NOWHERE until now: the enquiry
 * lane above is pre-accept only.
 *
 * 🔑 THIS IS THE THING WE MEASURE AND PUBLISH. A shop's public card carries how
 * fast it replies; a list called "every answer you owe" that omitted the replies
 * was not that list.
 */
export function MessageBody({ card }: { card: Extract<WhatsNewCard, { kind: 'message' }> }) {
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.coupleName}</p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        <AgeLine since={card.lastMessageAt} />
      </p>
      {card.excerpt ? (
        <p className="mt-1 max-w-prose truncate text-sm text-ink/70">
          &ldquo;{card.excerpt}&rdquo;
        </p>
      ) : null}
      <div className="mt-3">
        <ActionButton
          tone="brand"
          main
          icon={<MessageSquare {...ico} />}
          label="Open the conversation"
          href={supplierChatHref(card.eventId, card.threadId)}
          className={TAP}
        />
      </div>
    </>
  );
}

/** "Sat, Sep 5, 2:00 PM" — a real instant, so it is zoned, never split into digits. */
function meetingWhen(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  }).format(d);
}

/**
 * THE COUPLE PROPOSED A TIME.
 *
 * Confirming is a FACT — you can be there or you cannot — so Confirm sits on the
 * row. Declining is a real answer the couple needs, so it is here too, but
 * behind a fold: a no should not be one mis-tap from a yes. Offering a different
 * time needs a calendar, so that is a way in, not a control on a feed card.
 *
 * 🪤 A PROPOSAL WITH NO TIME ON IT gets no Confirm button — there is nothing to
 * confirm — and a proposal whose time has PASSED gets none either: the same
 * closed-line treatment as the lapsed booking ask, out of the waited-longest
 * order so a tasting that already happened cannot claim the top of the list.
 */
export function MeetingBody({
  card,
  respondMeeting,
}: {
  card: Extract<WhatsNewCard, { kind: 'meeting' }>;
  respondMeeting: (formData: FormData) => void | Promise<unknown>;
}) {
  const when = meetingWhen(card.scheduledAt);
  const hidden = (
    <>
      <input type="hidden" name="appointment_id" value={card.appointmentId} />
      <input type="hidden" name="event_id" value={card.eventId} />
      <input type="hidden" name="vendor_profile_id" value={card.vendorProfileId} />
      <input type="hidden" name="return_path" value="/vendor-dashboard" />
      <input type="hidden" name="label" value={card.label} />
    </>
  );
  return (
    <>
      <p className="text-sm font-semibold text-ink">
        {card.coupleName} — {card.label}
      </p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {metaLine([
          when,
          card.meetingKind === 'in_person' ? APPOINTMENT_KIND_LABEL.in_person : virtualSummary(parseVirtualLocation(card.location)),
          card.meetingKind === 'in_person' ? card.location : null,
          card.durationMin ? `${card.durationMin} min` : null,
        ])}
        {' · '}
        <AgeLine since={card.passed && card.scheduledAt ? card.scheduledAt : card.proposedAt} />
      </p>
      {card.passed ? (
        <div className="mt-2 text-[13px] font-semibold text-warn-800">
          <InfoTip label="That time has passed with no answer from you" align="start">
            Nothing is booked — open the customer to offer them another one.
          </InfoTip>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!card.passed && card.scheduledAt ? (
          <NotThroughForm action={respondMeeting} className="contents">
            {hidden}
            <input type="hidden" name="decision" value="confirm" />
            <SupplierSubmit tone="brand" main icon={<Check {...ico} />} label="Confirm this time" pendingLabel="Confirming…" />
          </NotThroughForm>
        ) : null}
        {/* "Offering a different time needs a calendar" — that calendar is
            AppointmentsSection, and it is mounted on `?tab=schedule`. A bare
            client route lands on the chat, which has no calendar in it. */}
        <ActionButton
          tone="neutral"
          icon={<CalendarDays {...ico} />}
          label={card.passed || !card.scheduledAt ? 'Open the customer' : 'Offer another time'}
          href={`/vendor-dashboard/clients/${card.eventId}?tab=schedule`}
          className={TAP}
        />
      </div>
      {!card.passed ? (
        <Fold data="answer-no" title="Can’t make it at all?" className="mt-1">
          <NotThroughForm action={respondMeeting} className="mb-1">
            {hidden}
            <input type="hidden" name="decision" value="decline" />
            <SupplierSubmit tone="neutral" icon={<X {...ico} />} label="Turn down this meeting" pendingLabel="Sending…" />
          </NotThroughForm>
        </Fold>
      ) : null}
    </>
  );
}

/**
 * A QUOTE THIS SHOP WROTE AND NEVER SENT.
 *
 * ⛔ NO SEND BUTTON, DELIBERATELY. Sending retires every other live quote this
 * shop has out with that couple, so it is not a decision to make in one tap from
 * a list you are skimming. The card opens the quote where the consequence is
 * visible.
 */
export function QuoteDraftBody({ card }: { card: Extract<WhatsNewCard, { kind: 'quote_draft' }> }) {
  // Centavo-exact. A draft is not yet an ask, but it becomes one on Send
  // without being re-entered, so the supplier must read the figure they will
  // actually put in front of the couple.
  //
  // 🔴 PR #5756 (MERGED) WROTE THIS LINE AS `formatPhp(Math.round(c) / 100)` AND
  // THAT FIX WAS INERT ON `main`. The arithmetic was right, but `formatPhp` in
  // this file came from `@/lib/vendors`, which did
  // `maximumFractionDigits: 0` — so a ₱837.50 draft still read ₱838 after the
  // fix landed. Measured on `main` at 30e6baab5, not inferred.
  //
  // 🔑 THAT IS THE WHOLE CASE FOR THIS PR. Removing the caller's rounding
  // cannot help while the formatter it calls also rounds, and a name collision
  // is what hid the second one. Now there is one definition (`lib/php.ts`) and
  // the centavos are entered directly.
  const amount =
    typeof card.totalCentavos === 'number'
      ? formatCentavosPhp(card.totalCentavos)
      : null;
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.title}</p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {metaLine([amount, 'saved, never sent'])}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      <div className="mt-3">
        <ActionButton tone="brand" main icon={<Send {...ico} />} label="Open the quote" href={customerLandingHref('proposals')} className={TAP} />
      </div>
    </>
  );
}

/** A contract drafted and never sent. Same shape, same restraint — open it, never send it from here. */
export function ContractDraftBody({
  card,
}: {
  card: Extract<WhatsNewCard, { kind: 'contract_draft' }>;
}) {
  return (
    <>
      <p className="text-sm font-semibold text-ink">{card.title}</p>
      <p className="mt-0.5 text-[13px] tabular-nums text-ink/70">
        {'drafted, never sent'}
        {' · '}
        <AgeLine since={card.createdAt} />
      </p>
      <div className="mt-3">
        <ActionButton tone="brand" main icon={<FileText {...ico} />} label="Open the contract" href={customerLandingHref('contracts')} className={TAP} />
      </div>
    </>
  );
}
