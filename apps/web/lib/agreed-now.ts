/**
 * 🧾 DETAILS = WHAT IS AGREED NOW (Supplier Build 3 · lane B; DECISION_LOG 📌 2026-11-08, "the chat is the record").
 *
 * Owner: the chat is the record of every change; Details is the AGREED RESULT — one row per fact, its value now, and
 * "Changed N×" that opens the history (who, when, from → to), newest first. Same rows for host, coordinator and
 * supplier. A row with no history says "No changes" — it is never hidden, and a fact nobody set says so in words.
 *
 * Pure: the reads are the page's (`_pages/details.tsx`); this turns them into rows. History comes from where each fact
 * is already kept — quote VERSIONS (`lib/quote-versions.ts`, every sent quote is a row), and `booking_changes` for the
 * facts overwritten in place (event date · guest count · meeting time — `lib/booking-changes.ts`).
 */
import { partDateWords } from './format-date';
import { onePickedDay } from './event-anchor';
import { dateMonthsWords } from './event-date-options';
import { changesFor, type BookingChange } from './booking-changes';
import { lockedCountWords } from './headcount-words';
import { formatPhp } from './php';
import { shopPerGuestNote } from './claimed-per-guest-follow';
import type { QuoteVersion } from './quote-versions';
import type { ChatTopic } from './topic-icons';

export type AgreedHistory = {
  /** ISO. */
  at: string;
  /** "You" · a first name · "Someone" (a name we could not read) · "Setnayan" (a system write). */
  who: string;
  from: string | null;
  to: string | null;
};

export type AgreedRow = {
  key: string;
  topic: ChatTopic;
  label: string;
  /** The value now, in words. Never blank, never "—". */
  value: string;
  /** Newest first. Empty = "No changes". */
  history: AgreedHistory[];
};

export type AgreedOutcome = { kind: 'won' | 'lost' | 'open'; line: string };

export type AgreedInputs = {
  viewerUserId: string;
  /** The supplier's quote versions on this event (any order) — `orderQuoteVersions` output for this pair. */
  quotes: readonly QuoteVersion[];
  event: {
    eventDate: string | null;
    estimatedPax: number | null;
    finalPax: number | null;
    /** How many said yes, as the production sheet counts them for this shop; absent = this reader has no such count. */
    saidYes?: number | null;
    /**
     * 📅 The couple's date while it is still options (walk 16 Nov 2026, EB-286). `events.event_date` is the LOCKED
     * day and stays empty until it locks, while the couple's own screens already show their picked date(s) from
     * these columns — so reading `event_date` alone told a supplier "No date set yet" on an event the couple reads
     * as June 19, 2027. Absent / null = as shipped.
     */
    dateOptions?: {
      mode: string | null;
      candidates: readonly string[] | null;
      windowStart: string | null;
      windowEnd: string | null;
      days: number | null;
      /** 🗓 "Some months" (owner 2026-11-17) — `events.date_months`, said while the mode is 'months'. */
      months?: readonly string[] | null;
    } | null;
  };
  /** `booking_changes` rows, or null when the read was refused (the rows then say they could not load). */
  changes: readonly BookingChange[] | null;
  meetings: readonly { appointmentId: string; title: string; scheduledAt: string; status: string }[];
  /** user id → first name (missing = "Someone"). */
  names: ReadonlyMap<string, string>;
  /** `event_vendors` state for this supplier. */
  booking: { isBooked: boolean; declined: boolean; ended?: boolean };
  /** Who sends a quote, as this reader says it — "You" for the supplier, the shop's name for the hosts. */
  quoteBy: string;
  /**
   * 👥 RW-108: a CLAIMED per-guest booking (`readShopPerGuest`) — the couple's own figure and count, which the supplier
   * reads here instead of "No quote sent yet" and the event's estimate. Absent / null = as shipped.
   */
  perGuest?: { totalPhp: number | null; guests: number } | null;
};

export const COULD_NOT_LOAD = "Couldn't load the history";

const dateFmt = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** "Nov 23, 2026" from yyyy-mm-dd (read as a Manila day); "Nov 2026" when only the month is known (`knownEventDate`). */
export function dayWords(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const part = partDateWords(iso, 'short');
  if (part) return part;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T12:00:00+08:00`);
  return Number.isFinite(ms) ? dateFmt.format(ms) : null;
}

/**
 * The event's date as the supplier should read it: the locked day, or the couple's ONE picked day (owner 14 Nov — it
 * IS the date); else the couple's still-open options, said as not settled ("Not settled · 2 options · Jun 19, 2027 – Jul 3, 2027", "Not settled ·
 * between …"); only when there is neither, "No date set yet". The years are kept — these dates can be a year out.
 */
export function eventDateWords(e: AgreedInputs['event']): string {
  const locked = dayWords(e.eventDate);
  if (locked) return locked;
  const o = e.dateOptions;
  if (o) {
    if (o.mode === 'months') {
      const w = dateMonthsWords(o.months ?? []);
      if (w) return `Not settled · in ${w}`;
    }
    const days = Math.max(1, Math.floor(o.days ?? 1) || 1);
    const span = days > 1 ? ` · ${days} days` : '';
    /* 💍 ONE picked day IS the date (owner 14 Nov, DECISION_LOG 16f7e76a — the rule Home reads through
       `withPickedDate`), so the supplier reads it as the date. Only 2+ options or a range are "Not settled". */
    const picked = onePickedDay({ event_type: null, date_candidates: o.candidates ?? null });
    if (picked && dayWords(picked)) return `${dayWords(picked)}${span}`;
    const c = [...new Set((o.candidates ?? []).map((x) => (/^(\d{4}-\d{2}-\d{2})/.exec(x) ?? [])[1]).filter((x): x is string => !!x && !!dayWords(x)))].sort();
    if (o.mode !== 'window' && c.length === 1) return `Not settled · ${dayWords(c[0])}${span}`;
    if (o.mode !== 'window' && c.length > 1) return `Not settled · ${c.length} options · ${dayWords(c[0])} – ${dayWords(c[c.length - 1])}${span}`;
    const a = dayWords(o.windowStart);
    const b = dayWords(o.windowEnd);
    if (a && b) return `Not settled · between ${a} and ${b}${span}`;
  }
  return 'No date set yet';
}

export function momentWords(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? timeFmt.format(ms) : null;
}

function who(changedBy: string | null, viewer: string, names: ReadonlyMap<string, string>): string {
  if (!changedBy) return 'Setnayan';
  if (changedBy === viewer) return 'You';
  return names.get(changedBy) ?? 'Someone';
}

function paxWords(n: string | number | null | undefined): string | null {
  if (n == null || n === '') return null;
  const v = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(v) ? `${v.toLocaleString('en-PH')} guests` : null;
}

function historyOf(
  rows: readonly BookingChange[],
  viewer: string,
  names: ReadonlyMap<string, string>,
  show: (v: string | null) => string | null,
): AgreedHistory[] {
  return rows.map((c) => ({ at: c.changedAt, who: who(c.changedBy, viewer, names), from: show(c.fromValue), to: show(c.toValue) }));
}

/** Won / lost is automatic (owner 8 Nov) — never a (+) row. */
export function agreedOutcome(b: AgreedInputs['booking'], quotes: readonly QuoteVersion[]): AgreedOutcome {
  if (b.isBooked) return { kind: 'won', line: 'Booked · you won this booking' };
  if (b.ended) return { kind: 'lost', line: 'This booking ended' };
  if (b.declined) return { kind: 'lost', line: 'Not booked · this booking went elsewhere' };
  const latest = [...quotes].sort((a, b2) => b2.version - a.version)[0];
  if (latest && latest.status === 'declined') return { kind: 'lost', line: 'Not booked · they turned the quote down' };
  return { kind: 'open', line: 'Not booked yet' };
}

export function agreedRows(i: AgreedInputs): AgreedRow[] {
  const rows: AgreedRow[] = [];
  const v = i.viewerUserId;
  const changes = i.changes ?? [];

  // Quote — the agreed one when accepted, else the newest sent; history = every earlier version.
  const versions = [...i.quotes].sort((a, b) => b.version - a.version);
  const accepted = versions.find((q) => q.status === 'accepted');
  const shown = accepted ?? versions[0];
  rows.push({
    key: 'quote',
    topic: 'quote',
    label: accepted ? 'Agreed quote' : !shown && i.perGuest ? 'Agreed price · per guest' : 'Quote',
    value: shown
      ? `Version ${shown.version} · ${formatPhp(shown.totalCentavos / 100)}${accepted ? '' : ` · ${shown.status === 'viewed' ? 'seen' : shown.status}`}`
      : i.perGuest
        ? shopPerGuestNote(i.perGuest)
        : 'No quote sent yet',
    history: versions
      .filter((q) => q.previous)
      .map((q) => ({
        at: q.at,
        who: i.quoteBy,
        from: q.previous ? `Version ${q.previous.version} · ${formatPhp(q.previous.totalCentavos / 100)}` : null,
        to: `Version ${q.version} · ${formatPhp(q.totalCentavos / 100)}`,
      })),
  });

  rows.push({
    key: 'event_date',
    topic: 'details',
    label: 'Event date',
    value: eventDateWords(i.event),
    history: historyOf(changesFor(changes, 'event_date'), v, i.names, dayWords),
  });

  const finalSet = i.event.finalPax != null;
  // 👥 RW-108: a claimed per-guest booking bills the guests on the couple's list — that count, never the estimate.
  const listed = !finalSet && i.perGuest && i.perGuest.guests > 0 ? i.perGuest.guests : null;
  rows.push({
    key: 'guest_count',
    topic: 'details',
    label: finalSet ? 'Guest count · locked' : listed != null ? 'Guest count · billed' : 'Guest count · estimate',
    value: finalSet ? lockedCountWords(i.event.finalPax!, i.event.saidYes ?? null) : (paxWords(listed ?? i.event.estimatedPax) ?? 'No count yet'),
    history: historyOf(
      [...changesFor(changes, 'guest_count_final'), ...changesFor(changes, 'guest_estimate')].sort(
        (a, b) => Date.parse(b.changedAt) - Date.parse(a.changedAt) || b.changeId - a.changeId,
      ),
      v,
      i.names,
      paxWords,
    ),
  });

  const live = i.meetings.filter((m) => m.status === 'confirmed' || m.status === 'proposed');
  if (live.length === 0) {
    rows.push({ key: 'meetings', topic: 'schedule', label: 'Meetings', value: 'No meeting set', history: [] });
  } else {
    for (const m of live) {
      rows.push({
        key: `meeting:${m.appointmentId}`,
        topic: 'schedule',
        label: m.title || 'Meeting',
        value: `${momentWords(m.scheduledAt) ?? 'Time not set'}${m.status === 'proposed' ? ' · not agreed yet' : ''}`,
        history: historyOf(changesFor(changes, 'meeting_time', m.appointmentId), v, i.names, momentWords),
      });
    }
  }
  return rows;
}

/** "Changed 2×" / "No changes" / the could-not-load line — the row's one quiet tail. */
export function changedLabel(history: readonly AgreedHistory[], loaded: boolean): string {
  if (!loaded) return COULD_NOT_LOAD;
  return history.length === 0 ? 'No changes' : `Changed ${history.length}×`;
}
