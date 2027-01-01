import { eventRowTitle } from '@/lib/event-chat-title';
import { InfoTip } from '@/app/_components/info-tip';
import { ChatOriginMark } from '@/app/_components/chat/chat-back';
import type { ReactNode } from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { RememberPickedOrigin } from './remember-picked-origin';
import { ActionButton } from '@/components/action-button';
import { SupplierOpenRow } from '../../_components/supplier-open-row';
import { EventLinesBody } from '../../_components/event-lines';
import type { EventLines } from '@/lib/supplier-event-lines';
import {
  CUSTOMER_LANES,
  waitingDays,
  type CustomerLane,
  type PipelineCustomer,
} from '@/lib/vendor-customer-pipeline';
import { lockRequestFuseLabel } from '@/lib/lock-request-state';
import { askEndedBadgeWord } from '@/lib/booking-ask-words';
import { normalizeSearchText } from '@/lib/paginate';
import { Badge, type BadgeTone } from '@/app/_components/badge';
// Type only: the page draws the Keep/Give/“Handled by ▾” slot itself, so this module never loads the stay-door form.
import type { ClientHandlingView } from './client-handling';
import { ListPager } from '../../_components/list-pager';
import type { Paged } from '@/lib/paginate';
import { formatCount } from '@/lib/format-number';
import { dayHeadWords } from '@/lib/vendor-dates';
import { clientLandingPage, customerCardHref, openClientHref, type ClientDoorFacts, type PickedClientPage } from '@/lib/upcoming-schedule-door';
import { CLIENT_STATUS_WORD, type ClientStatus } from '../clients-show-sort';

/**
 * CUSTOMERS › EVENTS (People until 2026-10-30 — owner: *"Customers still show people and not events"*) — one row per
 * EVENT, opening on who is waiting (S-PR2, corpus
 * `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md` § 3 "People: one row per
 * customer (avatar · name · event line · stage pill · one-line next step),
 * Filter ▾, thumb row = search (≥60 %) + Add"; prototype frame 03).
 *
 * 🔑 THE LANES COME FROM ONE PURE DERIVATION (`lib/vendor-customer-pipeline.ts`)
 * so this file decides nothing about who is booked. It draws.
 *
 * ── THE LOOK (owner 2026-10-12, "APPROVE ALL" look calls 7 + 8) ──────────────
 * A list is HAIRLINE ROWS with a terracotta arrow — no tile around it, no box
 * around a row. The stage is the shared `Badge` (soft fill, no border). The
 * row's right column is ONE line: the next step or the money — never a choice
 * of columns (Show ▾ is gone, plan § 2: "the right column shows the next step;
 * money and days live in the other two segments"). No button inside the row:
 * the whole row is the one tap, and it goes where the step is taken.
 *
 * ── FILTER ▾ — ONE DROPDOWN (owner-APPROVED 2026-10-01, kept by the plan) ────
 * It sits in the "Waiting first" eyebrow (frame 03). A SLOT handed in by the
 * page, so this file stays a server component a unit test can render.
 *
 * Search and Add are NOT here: they float in the thumb row (kind 30 + the brand
 * Add), drawn by the page. The ⋯ menu is gone — its doors are the two other
 * segments and the customer card (plan § 2).
 */

/** The stage, as the badge says it — one word or two. */
const LANE_BADGE: Record<CustomerLane, { word: string; tone: BadgeTone }> = {
  // "Asking" — the prototype's word and its count's (v13; controller call 2026-10-30). It was "Asked".
  waiting: { word: 'Asking', tone: 'wait' },
  holding: { word: 'Holding', tone: 'wait' },
  talking: { word: 'Talking', tone: 'quiet' },
  booked: { word: 'Booked', tone: 'ok' },
  finished: { word: 'Done', tone: 'quiet' },
};

export type RosterRow = PipelineCustomer & {
  /**
   * The right-hand line under the badge for a booked or finished row — the
   * money, already worded by the page (`moneyNote`). Null on every other lane:
   * those rows say their next step instead.
   */
  note: { text: string; tone: 'quiet' | 'ok' | 'warn' } | null;
  /** The kind of event, in words ("Wedding"), or null when the event has none. */
  kind: string | null;
  /** A quote is out with them (sent or viewed) — "Quoted", not "Talking". */
  quoted: boolean;
  /** 👥 RW-08: a claimed per-guest booking's own figure ("₱4,000 · 4 guests") — said instead of "no quote yet". */
  perGuestNote?: string | null;
  /** They booked this shop before (`chat_threads.is_returning`). */
  returning: boolean;
  /** No day set yet → the couple's candidate date(s) / window (`eventDateOptionWords`), else null. */
  dateOptions?: string | null;
  /**
   * 🗂 FIVE TABS (owner 1 Dec 2026): the row's one status word (Asked · Booked · To collect · Overdue · Done) and the
   * service it is about — set by the page; absent = the row as it shipped.
   */
  status?: ClientStatus;
  service?: string | null;
};

/** The status word's colour, by job (drawing clients: Asked accent · Booked ok · To collect warn · Overdue danger). */
const STATUS_STYLE: Readonly<Record<ClientStatus, { color: string }>> = {
  asked: { color: 'rgb(var(--sn-accent-word, var(--sn-accent)))' },
  booked: { color: 'rgb(var(--color-ok))' },
  collect: { color: 'rgb(var(--color-warn))' },
  overdue: { color: 'rgb(var(--color-danger))' },
  done: { color: 'var(--m-slate-2)' },
  ended: { color: 'var(--m-slate-2)' },
};

/** "19 / DEC" — the client's day, big, over its month (drawing clients `.dt`). No day yet → a dash. */
export function ClientDateLead({ date }: { date: string | null }) {
  return (
    <span aria-hidden className="grid w-11 shrink-0 justify-items-center leading-tight" data-client-date={date ?? ''}>
      {/* Only a month or a year known: no day is made up. */}
      <b className="text-sn-2xl font-bold tabular-nums text-ink">{date && date.length >= 10 ? Number(date.slice(8, 10)) : '—'}</b>
      <em className="text-sn-xs font-semibold uppercase not-italic tracking-wide text-[color:var(--m-slate-2)]">
        {date?.length === 4 ? date : date ? new Date(`${date.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) : ''}
      </em>
    </span>
  );
}

/** The status word, with the unread dot before it while the client has a message waiting. */
export function ClientStatusWord({ status, unread = false }: { status: ClientStatus; unread?: boolean }) {
  return (
    <span className="inline-flex flex-none items-center gap-1.5 text-sn-sm font-bold" style={STATUS_STYLE[status]} data-client-status={status}>
      {unread ? <i aria-hidden className="block h-2 w-2 rounded-full bg-sn-accent" data-client-unread-dot="" /> : null}
      {CLIENT_STATUS_WORD[status]}
    </span>
  );
}

/** The badge for a row — a booking ask is "Booking", a sent quote "Quoted". */
export function rosterBadge(r: RosterRow): { word: string; tone: BadgeTone } {
  if (r.waitingKind === 'booking_ask') return { word: 'Booking', tone: 'wait' };
  // 📌 An ask that ENDED is named by its pill too, from the same fact as the line and the couple's chat (`askEnded`) —
  // an expired ask never reads "Holding" (walkthrough 3, 30 Nov). A booking made since outranks it.
  if (r.askEnded && r.lane !== 'booked' && r.lane !== 'finished') return { word: askEndedBadgeWord(r.askEnded.state), tone: 'quiet' };
  if (r.lane === 'talking' && r.quoted) return { word: 'Quoted', tone: 'quiet' };
  return LANE_BADGE[r.lane];
}

/**
 * The words of a row's next step — what pressing it is FOR. It goes where the
 * row goes (`hrefFor`); it opens the page the step is taken on, it never takes
 * it: a booking ask is answered on the client's Details, with the fee shown
 * before Agree.
 */
export function nextStepLabel(r: RosterRow): string {
  if (r.waitingKind === 'inquiry') return 'Reply';
  if (r.waitingKind === 'booking_ask') return 'Agree';
  if (r.lane === 'holding') return 'Follow up';
  if (r.lane === 'talking') return r.quoted ? 'See the quote' : 'Send a quote';
  // Booked and Done open the client's Details (#38) — the words say so ("See the day" opened the day before).
  if (r.lane === 'booked') return 'See details';
  return 'Open';
}

function fmtDate(iso: string | null, nowMs?: number): string {
  if (!iso) return 'Date not set';
  // This year's dates without the year (frame 03: "Oct 10"); any other year keeps it ("Mar 13, 2027").
  const thisYear = nowMs === undefined ? null : new Date(nowMs + 8 * 3_600_000).toISOString().slice(0, 4);
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    ...(thisYear !== null && iso.slice(0, 4) === thisYear ? {} : { year: 'numeric' }),
  });
}

function initialsOf(name: string): string {
  const words = name.trim().split(/[\s&]+/).filter(Boolean);
  if (words.length === 0) return 'SN';
  if (words.length === 1) return (words[0]!.slice(0, 2) || 'SN').toUpperCase();
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

/**
 * 🚪 Where pressing the row takes the shop — that client's dashboard, through THE ONE OPEN PATH (Build 2 row #38,
 * prototype v116 `openClient`): `clientLandingPage` picks the page by the row's kind, `customerCardHref` builds it.
 *   Asking (an inquiry, a hold) → Chat · a booking ask → Details · Talking / Quoted → Quotation · Booked / Done → Details
 *   (Hub on the event day) · no chat (booked by hand) → Details.
 * It used to open the full-screen chat (2026-10-28); since v111 the chat lives IN the client (`?tab=chat`), so a row
 * opens the client and its Chat page in one move — the full-screen route stays for the envelope's inbox (6 Nov).
 *
 * ⚠ The destination is still bound to a local named `href` (`lint-port-no-lost-controls` looks for that token).
 */
export function rosterLandingFacts(r: RosterRow, today?: string): ClientDoorFacts {
  const booked = r.lane === 'booked' || r.lane === 'finished';
  return {
    booked,
    hasChat: r.threadId !== null,
    // A booking ask is answered on Details, where Today's "Agree" lands too (v116: "Booking" falls to Details).
    asking: r.waitingKind !== 'booking_ask' && (r.lane === 'waiting' || r.lane === 'holding' || r.waitingKind === 'inquiry'),
    quoted: r.lane === 'talking',
    eventToday: today !== undefined && r.eventDate === today,
  };
}

export function hrefFor(r: RosterRow, today?: string): string | null {
  const href = openClientHref(r.eventId, rosterLandingFacts(r, today));
  return href;
}

/** The door's words, by the page it lands on — the button never says "chat" over a Details landing. */
const DOOR_WORDS: Partial<Record<PickedClientPage, string>> = {
  chat: 'Open the chat',
  quote: 'Open the quotation',
  hub: 'Open their Hub',
  payments: 'Open the payment',
};
export function doorWordsFor(r: RosterRow, today?: string): { page: PickedClientPage; label: string } {
  const page = clientLandingPage(rosterLandingFacts(r, today));
  return { page, label: DOOR_WORDS[page] ?? 'Open their details' };
}

/**
 * The row's ONE right-hand line: what is waiting, or the money.
 * "waiting 3 days" · "2 days left to answer" · "quiet 9 days" · "quote pending"
 * · "Balance ₱42,000" — never an unmeasured number.
 */
export function rowLine(r: RosterRow, nowMs: number): { text: string; tone: 'quiet' | 'ok' | 'warn' } | null {
  if (r.waitingKind === 'booking_ask') {
    // The fuse from the MATERIALIZED deadline the trigger stamped — the number
    // shown is the number enforced, in the ONE shared phrasing.
    const fuse = lockRequestFuseLabel(r.expiresAt, new Date(nowMs));
    return { text: fuse ?? 'asked to book', tone: 'warn' };
  }
  // 📌 C5 (29 Nov): a booking ask that ENDED without a booking is named — "Asked to book · you did not answer in …" —
  // the same state and words the couple's side reads (`askEnded`, `askLine(ended, 'supplier')`), never a bare
  // "quiet 9 days" / "no quote yet" beside the couple's "Booking ask expired".
  if (r.askEnded && r.lane !== 'booked' && r.lane !== 'finished') return { text: r.askEnded.line, tone: 'quiet' };
  if (r.lane === 'waiting') {
    const days = waitingDays(r.waitingSince, nowMs);
    if (days === null) return { text: 'asked', tone: 'warn' };
    return { text: days === 0 ? 'asked today' : `waiting ${formatCount(days)} day${days === 1 ? '' : 's'}`, tone: 'warn' };
  }
  if (r.lane === 'holding') {
    // `quietDays` is what PUT this customer here, so it is never null on a
    // holding row — but it is read defensively: a row is worth showing without
    // its age and is not worth crashing a page over.
    return r.quietDays === null ? null : { text: `quiet ${formatCount(r.quietDays)} days`, tone: 'quiet' };
  }
  // 👥 RW-08: a claimed per-guest booking HAS a figure — the couple's own, following their guest list.
  if (r.lane === 'talking' && r.perGuestNote) return { text: r.perGuestNote, tone: 'quiet' };
  if (r.lane === 'talking') return { text: r.quoted ? 'quote pending' : 'no quote yet', tone: 'quiet' };
  return r.note;
}

/**
 * "EVENTS ⓘ" — the list's one heading (supplier dashboard v13, approved 2026-10-29: the Events view is headed EVENTS with
 * its ⓘ). What a row IS lives in the ⓘ: one row per event, never per person.
 */
export function EventsHeading() {
  return (
    <p className="home-k2 flex items-center gap-1.5 pb-1" data-customers-heading="events">
      <InfoTip label="Events" align="start">
        One row per event — the same hosts with two events are two rows. Open an event to see everyone hosting it.
      </InfoTip>
    </p>
  );
}

/**
 * THE ROW'S ONE LINE — what the event wants from this shop, then where it stands (supplier dashboard v13, approved
 * 2026-10-29): an inquiry says "Asks for <service> · ~N guests · waiting 2 days"; every other row "<service> · <its
 * money or its next step>". Never a person's name: the title already names the event, both hosts in it.
 *
 * The service comes from the event's fixed lines (one batched read for the rows on screen). Not read → the line says only
 * what IS known, never a guessed service.
 */
export function eventRowLine(r: RosterRow, nowMs: number, lines: EventLines | null): string {
  const asked = lines?.requested && lines.requested.length > 0 ? lines.requested.map((s) => s.name).join(' + ') : null;
  const step = rowLine(r, nowMs)?.text ?? null;
  if (r.waitingKind === 'inquiry') {
    const pax = lines?.pax ? `~${formatCount(lines.pax)} guests` : null;
    return [asked ? `Asks for ${asked}` : null, pax, step].filter(Boolean).join(' · ');
  }
  return [asked, step, r.returning ? 'returning' : null].filter(Boolean).join(' · ');
}

/** The name, with the searched letters terracotta (kind 30: "matching letters terracotta"). */
function Marked({ text, query }: { text: string; query: string }): ReactNode {
  const q = normalizeSearchText(query);
  if (!q) return text;
  // Accents and case are ignored by the search, so match on the same folded
  // text — one character of the folded string is one of the original.
  const folded = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const word = q.split(' ').find((w) => w && folded.includes(w));
  if (!word || folded.length !== text.length) return text;
  const at = folded.indexOf(word);
  return (
    <>
      {text.slice(0, at)}
      <mark data-search-hit="" className="bg-transparent font-bold text-sn-accent">
        {text.slice(at, at + word.length)}
      </mark>
      {text.slice(at + word.length)}
    </>
  );
}

/**
 * One EVENT — avatar · its chat title · who + its one line · the stage · ▾ (supplier dashboard v13, APPROVED 2026-10-29:
 * "Customers ▾ — Events · Dates · Money · QR. One row per event; opened = the fixed lines + For your service"). No box.
 *
 * 🔁 IT OPENS NOW, it no longer jumps (the 2026-10-28 "jump to chat full screen" row, superseded by the approved v13):
 * the row is the shared `SupplierOpenRow` — ⤴ RISEN FULL SCREEN on a phone (Build 5 · Lane A slice 2, owner 10 Nov), in
 * the right column from 701 — and opened it shows the
 * event's fixed lines (`EventLinesBody`) and its door into the client, worded by the page it lands on (#38: Open the
 * chat · Open the quotation · Open their details · Open their Hub).
 *
 * 🚪 EVERY ROW OPENS THE PICKED CLIENT (owner 11 Nov, live as SetnaProd, on an Asking row risen to a facts card with no
 * page menu: *"Why do i see it this way? The chatbox is not yet done?"* · *"Accepted it and still did not show the
 * chatbox"* · *"When that is pressed it jump to the supplie-client card that was already planned with the
 * details-chat-form-quote-files-report and more menus that would grow to full screen"*). On a phone the row is a door
 * (`opensTo={href}`) that rises into the ONE picked client shell (`clients/[eventId]`, its nine-page menu) on the page
 * `hrefFor` picks — an ask on its Chat, where the facts and Decline · Ask a question · Accept are the chat's own top band
 * (`data-chat-inquiry-card` in `messages/[threadId]/page.tsx`), never a second, chatless copy here. The body below is
 * what the right column draws from 701 (Lane R's owner pick), its door worded by the page it lands on.
 */
export function RosterRowView({
  r,
  nowMs,
  query,
  lines = null,
  list = null,
  handling = null,
}: {
  /**
   * Which of the page's lists draws this row (`asking` · `booked` · `done`) — null on the every-event list. The same
   * event is drawn in two lists (All and its count), so the row's handle carries the list: one opened row, one copy
   * beside the list, never the hidden list's twin as well.
   */
  list?: string | null;
  r: RosterRow;
  nowMs: number;
  query: string;
  /** The event's fixed lines, from the page's one batched read. Null → said, never blank. */
  lines?: EventLines | null;
  /** 👤 Who handles this client (d–h (f)) — the Hand over mark and "Handled by ▾". Absent = drawn as before. */
  handling?: { view: ClientHandlingView; slot: ReactNode } | null;
}) {
  const today = new Date(nowMs + 8 * 3_600_000).toISOString().slice(0, 10);
  const href = hrefFor(r, today);
  const door = doorWordsFor(r, today);
  const badge = rosterBadge(r);
  // 🗂 THE ROW IS THE EVENT (owner 2026-10-29, "Customers are events, not people"): its title is the event's whole name ·
  // kind · day ("Indalecio & Claire · Wedding · Dec 18") — a couple with two events is two rows — and its line is what
  // the event wants from this shop and where it stands. The people are INSIDE: the opened row's "Hosted by".
  const fullTitle = eventRowTitle({ name: r.identityRevealed ? r.title : null, kind: r.kind, date: r.eventDate, nowMs, options: r.dateOptions ?? null });
  // 🗂 FIVE TABS (1 Dec): the face row is date · name · event · service · status — the day sits in the lead, so the title
  // is the name alone.
  const face = r.status !== undefined;
  const title = face && r.identityRevealed ? r.title : fullTitle;
  const service = r.service ?? (lines?.requested && lines.requested.length > 0 ? lines.requested.map((x) => x.name).join(' + ') : null);
  const rowWords = face ? [r.kind, service].filter(Boolean).join(' · ') || (r.dateOptions ?? '') : eventRowLine(r, nowMs, lines);
  const avatar = (
    <span
      aria-hidden
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-[13px] font-semibold text-ink/70"
    >
      {/* Only a genuinely NAMELESS event wears the neutral mark — initials of the fallback word would read like a name. */}
      {r.identityRevealed ? initialsOf(r.title) : '·'}
    </span>
  );
  return (
    <div className="border-t border-ink/10" data-customer-row={r.lane}>
      <SupplierOpenRow
        id={list ? `customer-${list}-${r.eventId}` : `customer-${r.eventId}`}
        data="customer-row"
        // 🔦 The supplier tour's "Open an event" stop — the first row drawn is the one lit.
        tour="customers-event"
        title={title}
        titleNode={<Marked text={title} query={query} />}
        line={rowWords}
        lineWrap
        // ⤴ On a phone the event RISES FULL SCREEN (owner 10 Nov: "The event did not grow fullscreen as planned") —
        rise
        // 🚪 …INTO THE PICKED CLIENT (owner 11 Nov): the one shell with its page menu, on the page the row's step is taken
        // on — never a separate facts card. From 701 the right column still draws the body below.
        opensTo={href}
        lead={face ? <ClientDateLead date={r.eventDate ?? r.onlyCandidateDate ?? null} /> : avatar}
        aside={
          face ? (
            <>
              {handling?.view.handOver ? (
                <Badge tone="wait" data="customer-hand-over">
                  Hand over
                </Badge>
              ) : null}
              <ClientStatusWord status={r.status!} />
            </>
          ) : (
            <>
              {handling?.view.handOver ? (
                <Badge tone="wait" data="customer-hand-over">
                  Hand over
                </Badge>
              ) : null}
              <Badge tone={badge.tone} data="customer-stage">
                {badge.word}
              </Badge>
            </>
          )
        }
      >
        <div className="pb-3" data-customer-opened={r.lane}>
          {lines ? (
            <EventLinesBody lines={lines} />
          ) : (
            <p role="status" className="py-2 text-[13.5px]" style={{ color: 'rgb(var(--color-warn))' }}>
              This event&rsquo;s details couldn&rsquo;t load. Refresh to try again — the chat still opens.
            </p>
          )}
          {handling ? handling.slot : null}
          {href ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink/10 pt-3">
              {/* 💬 The chat is always one press away (CHAT-15, W1 walk 16 Nov 2026: a booked card offered "Open their Hub"
                  and no chat, while a pending card's door IS the chat). Beside the main door when that door is not Chat. */}
              {door.page !== 'chat' ? (
                <RememberPickedOrigin to={customerCardHref(r.eventId, 'chat')}>
                  <ActionButton
                    tone="neutral"
                    icon={<MessageSquare aria-hidden="true" strokeWidth={1.9} />}
                    label={DOOR_WORDS.chat!}
                    name={`${title} — ${DOOR_WORDS.chat!}`}
                    href={customerCardHref(r.eventId, 'chat')}
                    className="min-h-11"
                    data-customer-chat-door=""
                  />
                </RememberPickedOrigin>
              ) : null}
              <RememberPickedOrigin to={href}>
                <ActionButton
                  tone="brand"
                  main
                  icon={door.page === 'chat' ? <MessageSquare aria-hidden="true" strokeWidth={1.9} /> : <FileText aria-hidden="true" strokeWidth={1.9} />}
                  label={door.label}
                  name={`${title} — ${nextStepLabel(r)}`}
                  href={href}
                  className="min-h-11"
                />
              </RememberPickedOrigin>
            </div>
          ) : null}
        </div>
      </SupplierOpenRow>
    </div>
  );
}

/** The rows, cut where their heading changes (the rows arrive already in heading order). */
function framedGroups(rows: readonly RosterRow[], groupOf: (r: RosterRow) => string): { head: string; members: RosterRow[] }[] {
  const out: { head: string; members: RosterRow[] }[] = [];
  for (const r of rows) {
    const head = groupOf(r);
    const last = out[out.length - 1];
    if (last && last.head === head) last.members.push(r);
    else out.push({ head, members: [r] });
  }
  return out;
}

export function CustomersRoster({
  rows,
  paged,
  query,
  incomplete,
  pagerKeepParams,
  counts,
  nowMs,
  /**
   * How many people the shop is holding on each date — computed across ALL
   * customers, not just the ones on screen, so filtering to a lane cannot make
   * a clash disappear.
   */
  holdingPerDate,
  filter = null,
  /** True while Filter ▾ shows only outside clients — the Setnayan rows step aside. */
  hidden = false,
  /** Outside clients that match the search — so "No one named …" is said only when NOBODY matched. */
  otherMatches = 0,
  /** Every outside client — the found line counts against everyone the Filter's "Everyone" counts. */
  otherTotal = 0,
  anchor = 'customers',
  emptyLine,
  lines = {},
  list = null,
  groupOf = null,
  handling = null,
  framed = false,
}: {
  /**
   * 🗂 FIVE TABS (drawing clients, 1 Dec 2026): each heading's rows sit in ONE house frame (`.sn-frame`) under a quiet
   * heading — This week · December · Earlier. Off = the shipped hairline list with sticky day headings.
   */
  framed?: boolean;
  /** 👤 d–h (f): each client's Hand over / Handled by view and its drawn controls (the page's), keyed by event id. */
  handling?: { views: Readonly<Record<string, ClientHandlingView>>; slots: Readonly<Record<string, ReactNode>> } | null;
  /**
   * ⇅ Show & sort's Group by (Day · Handled by) — each row's heading; a new heading is drawn where it changes, and it
   * PINS under the row while its rows scroll (v113 sticky day headings). Null = the shipped list, no headings.
   */
  groupOf?: ((r: RosterRow) => string) | null;
  /** Which list this is (a count's key), null for every event — the rows' handles carry it (`RosterRowView`). */
  list?: string | null;
  /** 📋 Each event's fixed lines, keyed by event id — an opened row shows them (supplier dashboard v13). */
  lines?: Readonly<Record<string, EventLines>>;
  /**
   * The list's own `id` (and its chat-origin mark). Null when the page draws the list once PER DOOR (Customers'
   * pinned counts, 2026-10-28) — the page then owns the one `#customers` and the one mark around all four.
   */
  anchor?: string | null;
  /** What an empty door says — "Nobody is waiting on you." — when the door holds nobody at all. */
  emptyLine?: string;
  rows: RosterRow[];
  counts: Record<CustomerLane, number>;
  nowMs: number;
  holdingPerDate: Map<string, number>;
  /**
   * The page being shown. `rows` IS `paged.items` — the page slices, the
   * counts never do (owner 2026-09-19: "if they have 1000 inquiries, they can
   * still manage all and still be able to see the lower parts of the page").
   */
  paged: Paged<RosterRow>;
  /** The name search as typed (`?q=`) — its letters are marked on the rows. */
  query: string;
  /** The reads behind the roster could not prove they reached every customer. */
  incomplete: boolean;
  /** Every param but `page`, so paging keeps the lane, segment and search. */
  pagerKeepParams: string;
  /** The page's Filter ▾ (a `PickMenu`) — a slot, so this file stays server-rendered. */
  filter?: ReactNode;
  hidden?: boolean;
  otherMatches?: number;
  otherTotal?: number;
}) {
  const total = CUSTOMER_LANES.reduce((n, l) => n + counts[l], 0);
  const q = query.trim();
  /** ONE row look for both layouts (date-framed and the flat list) — the rows are mapped once (`the-roster-pages`). */
  const rowView = (r: RosterRow) => (
    <RosterRowView r={r} nowMs={nowMs} query={q} lines={lines[r.eventId] ?? null} list={list} handling={handling?.views[r.eventId] ? { view: handling.views[r.eventId]!, slot: handling.slots[r.eventId] ?? null } : null} />
  );
  /*
    Sorted soonest-date-first, so the date a shop has to resolve NEXT is the one
    it reads first — and capped, because a warning that becomes a wall of dates
    stops being a warning.
  */
  const clashes = [...holdingPerDate.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 4);

  return (
    <div id={anchor ?? undefined} className={anchor ? 'scroll-mt-24' : undefined} data-customers-roster="">
      {/* This list opens chats full screen; ‹ there comes back here, in place. */}
      {anchor ? <ChatOriginMark /> : null}
      {/* "WAITING FIRST · Everyone ▾" — the order is said, and the one dropdown narrows it (frame 03). Drawn only for a
          caller that hands a Filter; Customers' doors filter in place instead (2026-10-28). */}
      {filter ? (
        <div className="flex min-h-11 items-center gap-3" data-customers-eyebrow="" data-tour="customers-filter">
          <span className="home-k2">Waiting first</span>
          {filter}
        </div>
      ) : null}

      {/*
        THE EXPOSURE LINE — one warn ROW above the list (plan § 2: "Date-clash
        banner — Keep, as one warn row above the list"), not a box.

        "A shop holding four couples for one date is exposed and nothing shows
        them that." ⛔ It renders ONLY when a date genuinely has more than one,
        and it names the dates rather than giving a total — "14 Feb · 3" is
        something a person can act on this morning.
      */}
      {clashes.length > 0 ? (
        <p
          role="status"
          className="border-t border-ink/10 py-2.5 text-[13.5px]"
          style={{ color: 'rgb(var(--color-warn))' }}
          data-customers-clash=""
        >
          <span className="font-semibold">
            {clashes.length === 1
              ? 'One date has more than one customer holding it.'
              : `${clashes.length} dates have more than one customer holding them.`}
          </span>{' '}
          {clashes.map(([date, n]) => `${fmtDate(date, nowMs)} · ${n}`).join(' · ')}. You can only take one.
        </p>
      ) : null}

      {/* Kind 30's one line under a search: how many it found, of how many. */}
      {q && !hidden ? (
        <p className="py-1.5 text-[12.5px] text-ink/60" data-customers-found="">
          {formatCount(paged.total + otherMatches)} of {formatCount(total + otherTotal)} events
        </p>
      ) : null}

      {hidden ? null : rows.length === 0 ? (
        q ? (
          otherMatches > 0 ? null : (
            <p className="border-t border-ink/10 py-4 text-[14px] text-ink/70" data-customers-none="" data-tour="customers-list">
              No event named &ldquo;{q}&rdquo;. Check the spelling, or add an outside booking with <b>Add</b>.
            </p>
          )
        ) : (
          otherTotal > 0 && total === 0 ? null : (
            <p className="border-t border-ink/10 py-4 text-[14px] text-ink/70" data-customers-none="" data-tour="customers-list">
              {emptyLine ??
                (total === 0
                  ? 'No events yet. When somebody asks about a date, or books you, their event shows up here — the ones waiting on an answer first.'
                  : 'Nobody in this list right now. Pick Everyone in Filter to see the rest.')}
            </p>
          )
        )
      ) : (
        framed && groupOf ? (
          <div data-customers-list="" data-tour="customers-list">
            {framedGroups(rows, groupOf).map((g) => (
              <section key={g.head} data-customers-group={g.head}>
                <p className="px-1 pb-2 pt-4 text-sn-md font-semibold text-[color:var(--m-slate-2)]" data-customers-group-heading={g.head}>
                  {g.head}
                </p>
                <ul className="sn-frame px-4">
                  {g.members.map((r) => (
                    <li key={`${r.lane}:${r.eventId}`} className="[&:first-child>*]:border-t-0">
                      {rowView(r)}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
        <ul data-customers-list="" data-tour="customers-list">
          {rows.map((r, i) => {
            const head = groupOf ? groupOf(r) : null;
            const newHead = head !== null && (i === 0 || groupOf!(rows[i - 1]!) !== head);
            return (
              <li key={`${r.lane}:${r.eventId}`} className="[&:first-child>*]:border-t-0">
                {newHead ? (
                  <p
                    className="sticky z-[3] -mx-4 my-0 flex min-h-10 items-center px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/60 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
                    style={{ top: 'var(--sn-pin-h)', background: 'var(--sn-canvas)' }}
                    data-customers-group-heading={head}
                  >
                    {/* v113 "SUN 8 NOV" (Build 2 #43e) — the one wording every Clients day heading uses. */}
                    {/^\d{4}-\d{2}-\d{2}$/.test(head) ? dayHeadWords(head, new Date(nowMs + 8 * 3_600_000).toISOString().slice(0, 10)) : head}
                  </p>
                ) : null}
                {rowView(r)}
              </li>
            );
          })}
        </ul>
        )
      )}

      {/* The pager: "1–20 of 1,000 · ‹ Prev · 1 2 … 50 · Next ›" — the shared
          one, so this list pages exactly like every other supplier list. */}
      {hidden ? null : (
        <ListPager paged={paged} param="page" keepParams={pagerKeepParams} hash="customers" noun="events" incomplete={incomplete} />
      )}
    </div>
  );
}
