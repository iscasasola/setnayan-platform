/**
 * THE NAME OF AN EVENT'S CHAT, ON THE SUPPLIER'S SIDE — "<customer first name>'s <Kind> (<Mon D>)" (owner 2026-10-28,
 * verbatim: *"So chat will be like indalecio's wedding dec 18"* → corrected: *"User's event (date)"*; DECISION_LOG
 * 84b87fe8: suppliers list customers and chats BY EVENT — *"each user can have multiple chats to the supplier"*).
 *
 *   eventChatTitle({ name: 'Indalecio Casasola', kind: 'Wedding', date: '2026-12-18', nowMs })  → "Indalecio's Wedding (Dec 18)"
 *   …two hosts ("Ana & Ben")                                                                  → "Ana & Ben's Wedding (Dec 18)" (`eventHostsWords`)
 *   …date in another year                                                                     → "Indalecio's Wedding (Dec 18, 2027)"
 *   …the event's own name already reads that way ("Ana's Debut")                              → "Ana's Debut (Mar 2)"
 *   …no name                                                                                  → "Wedding (Dec 18)"
 *   …no date                                                                                  → "Indalecio's Wedding (date not set)"
 *
 * ONE source for the three places it is read — the Customers row, the supplier's inbox row and the supplier's thread
 * head — so one event can never be called two things (`lib/one-event-one-chat-title.test.ts`). A couple with two events
 * is two titles, two rows, two chats: the date is part of the name.
 */

import { fitDateScope, type EventFitDates } from '@/lib/bench-bookable-days';
import { dateMonthsWords } from '@/lib/event-date-options';
import { partDateWords } from '@/lib/format-date';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2027-05-22" → "May 22, 2027" — fixed month names, so the server and the tests read the same words. */
function dayWithYear(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTH_SHORT[(m ?? 1) - 1]} ${d}, ${y}`;
}

/**
 * 📅 THE COUPLE'S DATE OPTIONS, BEFORE A DATE IS SET (walk 13 Nov 2026: a birthday with one candidate, 2027-05-22,
 * read "(date not set)" · DATE "Not set yet" · "no date yet" to the supplier it asked). The days come from
 * `fitDateScope` — the ONE reader of `event_date → date_candidates → date_window` that Find already judges on — so
 * the supplier is told exactly the days the couple's search was filtered by.
 *
 *   one candidate   → "May 22, 2027 · option"
 *   several         → "May 22, 2027 or Jun 5, 2027 · options"
 *   a date window   → "May 1, 2027 – May 20, 2027 · window"
 *   "Some months"   → "Feb · Apr · May 2027 · months" (`events.date_months`, passed only while the mode is months)
 *   a set day, a span, a month, or nothing → null (the caller's own date words, or "Not set yet", stand).
 */
export function eventDateOptionWords(ev: EventFitDates & { months?: readonly string[] | null }): string | null {
  const scope = fitDateScope(ev);
  // 🗓 "Some months" (owner 2026-11-17, `events.date_months`): no day, no window — say the months ("Feb · Apr 2027 ·
  // months"), never nothing. Find's filter (`fitDateScope`) is unchanged: months are words here, not a filter.
  if (!scope || scope.days.length === 0) {
    const m = ev.eventDate ? null : dateMonthsWords(ev.months ?? []);
    return m ? `${m} · months` : null;
  }
  if (scope.kind === 'dates') {
    return `${scope.days.map(dayWithYear).join(' or ')} · ${scope.days.length > 1 ? 'options' : 'option'}`;
  }
  if (scope.kind === 'range') {
    const first = scope.days[0]!;
    const last = scope.days[scope.days.length - 1]!;
    return first === last ? `${dayWithYear(first)} · window` : `${dayWithYear(first)} – ${dayWithYear(last)} · window`;
  }
  return null;
}

/**
 * What the couple is considering, for a sentence — "May 22, 2027 or Jun 5, 2027" · "May 1, 2027 – May 20, 2027" ·
 * "Feb or Apr 2027" · "July 2027" for a date known only to its month. The same words as `eventDateOptionWords`, without
 * its tail. Null with a set day, or with nothing at all. The couple's opening message says them (`dates-asked-for`).
 */
export function eventDaysConsidered(ev: EventFitDates & { months?: readonly string[] | null }): string | null {
  const options = eventDateOptionWords(ev)?.replace(/ · (?:options?|window|months)$/, '').replaceAll(' · ', ' or ');
  return options ?? (ev.eventDate && ev.precision === 'month' ? partDateWords(ev.eventDate.slice(0, 7), 'long') : null);
}

/** "Ana & Miguel" → "Ana"; "Indalecio Casasola" → "Indalecio"; "" → null. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? '').trim().split(/\s*(?:&|\+|,|\band\b)\s*|\s+/i)[0]?.trim();
  return first ? first : null;
}

/**
 * 👥 WHOSE EVENT, IN THE CHAT TITLE — every host's first name (L6 · S5, walk 27 Nov 2026: Chats said "Ana's Wedding"
 * while Clients said "Ana & Ben · Wedding", so one event read as two). A name of two hosts keeps both, each by their
 * first name ("Ana Marie & Ben Cruz" → "Ana & Ben"); one person's name stays their first name ("Indalecio Casasola" →
 * "Indalecio"), and an event title stays its first word ("TEST walk 2 birthday" → "TEST"), as before. The Clients row
 * (`eventRowTitle`) carries the same people — the whole name as the customer wrote it.
 */
export function eventHostsWords(name: string | null | undefined): string | null {
  const parts = (name ?? '')
    .trim()
    .split(/\s*(?:&|\+|,|\band\b)\s*/i)
    .map((p) => firstNameOf(p))
    .filter((p): p is string => Boolean(p));
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
}

/** "(Dec 18)" · "(Dec 18, 2027)" · "(date not set)" — Manila calendar year. */
export function eventChatDate(date: string | null | undefined, nowMs: number): string {
  const part = partDateWords(date ?? '', 'short'); // only a year or a month is known
  if (part) return `(${part})`;
  const iso = (date ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '(date not set)';
  const thisYear = new Date(nowMs + 8 * 3_600_000).toISOString().slice(0, 4);
  const words = new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(iso.slice(0, 4) === thisYear ? {} : { year: 'numeric' }),
  });
  return `(${words})`;
}

/**
 * 🏷 THE EVENT'S NAME, ONE RULE FOR THE CHAT AND THE ROW (walkthrough 29 Nov, item 21: Chats said "TEST's Birthday"
 * while Clients said "TEST walk 2 birthday · date not set" — one event, two names). A name that already says its kind
 * ("TEST walk 2 birthday", "Reyes debut") or already reads "<someone>'s <thing>" is the EVENT's title and is kept whole
 * on both screens; only a name of people ("Ana & Ben") is turned into the chat's "<hosts>'s <Kind>". `eventChatTitle`
 * and `eventRowTitle` both ask this, so they can never disagree about which kind of name it is.
 */
export function eventNameIsTitle(name: string | null | undefined, kind: string | null | undefined): boolean {
  const own = (name ?? '').trim();
  if (!own) return false;
  if (/\S['’]s\s+\S/.test(own)) return true;
  const k = (kind ?? '').trim().toLowerCase();
  return Boolean(k) && own.toLowerCase().includes(k);
}

export function eventChatTitle(args: {
  /** The customer as they named their event (`events.display_name`) — null when there is none to show. */
  name: string | null | undefined;
  /** The kind of event in words ("Wedding") — null when unknown. */
  kind: string | null | undefined;
  date: string | null | undefined;
  nowMs: number;
  /** `eventDateOptionWords` — said in place of "(date not set)" when the couple has candidate dates or a window. */
  options?: string | null;
}): string {
  const kind = args.kind?.trim() || 'Event';
  const own = (args.name ?? '').trim();
  // The event's own title already reads "<someone>'s <thing>" — keep it as the customer wrote it.
  const hosts = eventHostsWords(own);
  const base = eventNameIsTitle(own, kind) ? own : hosts ? `${hosts}'s ${kind}` : kind;
  const day = eventChatDate(args.date, args.nowMs);
  return `${base} ${day === '(date not set)' && args.options?.trim() ? `(${args.options.trim()})` : day}`;
}

/**
 * THE NAME OF AN EVENT'S ROW ON CUSTOMERS › EVENTS — "<the event's own name> · <Kind> · <Mon D>" (owner 2026-10-29,
 * DECISION_LOG "CUSTOMERS ARE EVENTS, NOT PEOPLE": *"one row per event, e.g. 'Indalecio & Claire · Wedding · Dec 18'"*;
 * the approved v13 prototype draws every Events row this way; re-reported 2026-10-30 *"Customers still show people and
 * not events"* — a row that led with one person's first name, "Indalecio's Wedding", read as a person).
 *
 *   eventRowTitle({ name: 'Indalecio & Claire', kind: 'Wedding', date: '2026-12-18', nowMs }) → "Indalecio & Claire · Wedding · Dec 18"
 *   …date in another year                                                                → "… · Wedding · Dec 18, 2027"
 *   …the name already says the kind ("Reyes debut")                                      → "Reyes debut · Oct 3"
 *   …no name                                                                             → "Wedding · Dec 18"
 *   …no date                                                                             → "Indalecio & Claire · Wedding · date not set"
 *
 * 🔑 THE SAME EVENT, THE SAME FACTS AS ITS CHAT TITLE (`eventChatTitle`): one name, one kind, one date, the year only when
 * it is not this year — read from the one date formatter (`eventChatDate`), so the row and the chat it opens can never
 * name two different days. The chat keeps its own words (owner 2026-10-28, *"User's event (date)"*); the row is the
 * EVENT, so it carries the event's whole name — both hosts — never one person's.
 */
export function eventRowTitle(args: {
  /** The event's own name (`events.display_name`) — null when there is none to show. */
  name: string | null | undefined;
  /** The kind of event in words ("Wedding") — null when unknown. */
  kind: string | null | undefined;
  date: string | null | undefined;
  nowMs: number;
  /** `eventDateOptionWords` — said in place of "date not set" when the couple has candidate dates or a window. */
  options?: string | null;
}): string {
  const own = (args.name ?? '').trim();
  const kind = args.kind?.trim() || (own ? null : 'Event');
  const saysKind = Boolean(kind) && eventNameIsTitle(own, kind) && own.toLowerCase().includes((kind ?? '').toLowerCase());
  const said = eventChatDate(args.date, args.nowMs).slice(1, -1);
  const day = said === 'date not set' && args.options?.trim() ? args.options.trim() : said;
  return [own || null, saysKind ? null : kind, day].filter(Boolean).join(' · ');
}

/**
 * 🔎 WHAT TELLS TWO SAME-TITLED CHATS APART (CHAT-11, W1 walk 16 Nov 2026).
 *
 * Measured live: a supplier's Chats list read "TEST's Birthday (date not set)" on five rows — one customer, five
 * undated birthdays — so nothing on screen said which was which. The chat title stays the owner's words ("User's event
 * (date)", above); what differs goes in the row's EVENT LINE, the shipped slot the couple's rows already use ("each row
 * says WHICH event", Frame L 2026-10-28). It says, in order: the event's own name as the customer wrote it — the words
 * Customers › Events leads with (`eventRowTitle`) — else its city. Only for a title that more than one row shares, and
 * only a word that is unique within that group: a line that repeats on every row tells nothing apart, so it is not said.
 */
export function chatRowTellApart(
  rows: { key: string; title: string; ownName: string | null | undefined; city: string | null | undefined }[],
): Map<string, string> {
  const out = new Map<string, string>();
  const byTitle = new Map<string, typeof rows>();
  for (const r of rows) byTitle.set(r.title, [...(byTitle.get(r.title) ?? []), r]);
  for (const group of byTitle.values()) {
    if (group.length < 2) continue;
    const count = (pick: (r: (typeof rows)[number]) => string) => {
      const n = new Map<string, number>();
      for (const r of group) {
        const w = pick(r);
        if (w) n.set(w, (n.get(w) ?? 0) + 1);
      }
      return n;
    };
    const own = (r: (typeof rows)[number]) => (r.ownName ?? '').trim();
    const city = (r: (typeof rows)[number]) => (r.city ?? '').trim();
    const owns = count(own);
    const cities = count(city);
    for (const r of group) {
      const word = owns.get(own(r)) === 1 ? own(r) : cities.get(city(r)) === 1 ? city(r) : '';
      if (word) out.set(r.key, word);
    }
  }
  return out;
}
