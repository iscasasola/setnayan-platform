/**
 * THE MESSAGE A COUPLE SENDS ONE GUEST — one guest, one link, one builder.
 *
 * ── WHY THIS EXISTS ────────────────────────────────────────────────────────
 * Measured on a real event, 2026-09-16: **75 of 77 guests have no email AND no
 * mobile**. V1 sends no SMS and delivers no Viber message itself, so what the
 * couple actually does is open Messenger or Viber on their own phone and send.
 * This module writes what they send.
 *
 * ── THE OWNER'S WORDS (2026-09-29) ─────────────────────────────────────────
 * *"maybe we can create a copy text. Hi XXX! Here is our RSVP for our wedding!
 * To successfully lock your RSVP Please type "XXX XXXX" as your name. Here is
 * the link: XXX"* → each guest gets their PERSONAL link, so nobody types a
 * name → *"Here is the link: / Here is your QR Code for the event: (link here)
 * / Save it to access our website anytime?"* — approved. And: *"something we
 * can copy and send to them via third party apps like messenger"*.
 *
 * 🔒 UI COPY NEVER SAYS "website" — it is an **Event Hub** (owner 2026-09-24).
 * The owner's own draft said "website"; the message says "Event Hub". The
 * tests hold it.
 *
 * ── ONE BUILDER, FOUR CALLERS ──────────────────────────────────────────────
 *   · the guest card's "Send invite" / "Copy message" (guest list, phone + desktop)
 *   · "Send invites one by one" (`guests/send`)
 *   · the Invitation page's per-guest Send modal
 *   · a guest's "Send their invite" to their own plus-one (voice: 'guest')
 * plus `buildGroupInviteMessage` for the ONE shared link (Invite panel).
 *
 * 🔑 IT CARRIES THE GUEST'S OWN LINK OR IT IS NOT BUILT. A message without the
 * door is not a weaker invitation, it is a broken one — the couple only finds
 * out after pressing send. No link → `null`, and callers offer no Send button.
 *
 * ── THE COUPLE CAN REWORD IT, ONCE, FOR EVERYBODY ──────────────────────────
 * The stored template (`events.print_details.invite_message`, the Maker's
 * Details › Words jsonb — see `print-pieces.ts`) is plain text with four
 * placeholders that fill themselves: {name} · {event} · {date} · {link}. NULL
 * = our wording. Filling is ONE pass with a function replacer, so a guest named
 * "{link}" or "$&" is printed as typed and never expands into anything.
 */

import { personInEventName } from '@/lib/person-in-event-name';
import type { NameStyle } from '@/lib/name-style';
import { isPlaceholderNameWord, withoutPlaceholderWord } from '@/lib/seat-placeholder-words';

/** Who is sending: the couple/hosts ("our Event Hub"), or a guest passing a
 *  plus-one their own key ("the Event Hub"). */
export type InviteVoice = 'hosts' | 'guest';

/** The event's own facts — everything a message needs that is not the guest. */
export type InviteEventFacts = {
  /** `events.display_name` — "Indalecio & Claire". */
  hostsName?: string | null;
  /** The event type's word — 'wedding' · 'birthday' · 'debut' · 'event' · 'wake'. */
  eventWord?: string | null;
  /** The solemn register (a wake). No "!", no 💌, no "you're invited". */
  solemn?: boolean;
  /** ISO `YYYY-MM-DD`, or null. */
  eventDate?: string | null;
  /** `events.event_date_precision` — only a DAY is written as a date. */
  datePrecision?: string | null;
  /**
   * 🔤 The event's Name style (`events.print_details.name_style`, owner
   * 2026-09-30) — the caller composes `formalName` in it:
   * `guestNameAsGiven(guest, facts.nameStyle)`. A "Shown as" is still as given.
   */
  nameStyle?: NameStyle;
};

export type GuestInviteContext = InviteEventFacts & {
  /**
   * 📝 `{name}` — THE GUEST'S NAME EXACTLY AS THE COUPLE ENTERED IT on the Guest
   * list (owner 2026-09-30: *"we want the copy to indicate the name as given. to
   * them"*): `guestNameAsGiven` — the couple's own "Shown as" when they set one,
   * else the five parts composed, "Mr. Manuel Cortez Casasola Jr.". Never cut
   * to a first name. The two fields below are only the fallback for a caller
   * with no row to compose from.
   */
  formalName?: string | null;
  /** `guests.first_name` — used only when there is no formal name. */
  firstName?: string | null;
  /** The display name, used only when there is no first name. */
  guestName?: string | null;
  /** THE GUEST'S OWN invitation URL. Blank → no message at all. */
  inviteUrl: string;
  /** The couple's reworded text (placeholders {name} {event} {date} {link}); null/blank = ours. */
  template?: string | null;
  voice?: InviteVoice;
  /**
   * The share sheet is attaching the guest's DIGITAL TICKET (the pass-card PNG,
   * `PASS_CARD_ROUTE`) to this message. Default wording only.
   */
  ticketAttached?: boolean;
  /** For the "same year → no year" rule; tests pass a fixed date. */
  now?: Date;
};

/** The cap on a couple's own wording — a chat message, not a letter. */
export const INVITE_TEMPLATE_MAX = 1000;

/** The four placeholders, as the editor lists them. */
export const INVITE_PLACEHOLDERS = [
  { token: '{name}', says: 'their name, as on your Guest list' },
  { token: '{event}', says: 'your event, by name' },
  { token: '{date}', says: 'the date' },
  { token: '{link}', says: 'their own link' },
  { token: '{hosts}', says: 'your names, to sign it' },
] as const;

const APOS = '’';

function possessive(noun: string): string {
  return /s$/i.test(noun) ? `${noun}${APOS}` : `${noun}${APOS}s`;
}

/**
 * "Friday, December 18" — the year only when it is not this year. Parsed and
 * formatted in UTC so a `YYYY-MM-DD` never slides a day in any time zone.
 * Anything unreadable, or a date the couple set only to the month or year, is
 * `null` — the sentence elides cleanly rather than pasting "Invalid Date".
 */
export function formatInviteDate(
  raw: string | null | undefined,
  precision?: string | null,
  now: Date = new Date(),
): string | null {
  if (!raw) return null;
  if (precision && precision !== 'day') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.getUTCMonth() !== Number(m[2]) - 1) return null;
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear();
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/**
 * "{event}" — the event named the way a person says it.
 *
 *   hosts + word        → "Indalecio & Claire’s wedding" · "Mia’s birthday"
 *   the name has the word already → "Mia’s 7th Birthday" (never "…Birthday’s birthday")
 *   the generic word 'event'      → just the name ("Movie Night", never "Movie Night’s event")
 *   no name             → "our wedding" (hosts) · "the wedding" (a guest sending)
 *   solemn              → "the wake for Lola Nena"
 */
export function inviteEventPhrase(facts: InviteEventFacts, voice: InviteVoice = 'hosts'): string {
  const hosts = (facts.hostsName ?? '').trim();
  const word = (facts.eventWord ?? '').trim() || 'event';
  const hasWord = hosts.toLowerCase().includes(word.toLowerCase());
  if (facts.solemn) {
    if (!hosts) return `the ${word}`;
    return hasWord ? hosts : `the ${word} for ${hosts}`;
  }
  if (!hosts) return `${voice === 'guest' ? 'the' : 'our'} ${word}`;
  if (hasWord || word === 'event') return hosts;
  // "Mika Santos turns 7" is a title, not a name: the phrase is the person’s ("Mika Santos’ birthday").
  return `${possessive(personInEventName(hosts) ?? hosts)} ${word}`;
}

/**
 * OUR wording. What the couple sees in the editor before they change anything,
 * and what every guest gets until they do.
 *
 * ⚖ THE TICKET LINE IS TRUE IN BOTH PATHS. On a phone whose share sheet takes
 * a file, the guest's Digital ticket travels with the message and the line says
 * "(attached)"; everywhere else (a copy, a share sheet that refuses files)
 * nothing is attached, so the line says where the ticket IS — on the page the
 * link opens.
 *
 * 🎫 IT IS THE TICKET, NOT THE QR (owner 2026-09-30: *"so what will show is not
 * QR Code. it will be the Digital Ticket"* · *"we do not copy the QR Code, we
 * copy the Digital Ticket"*). The QR is ON the ticket; the guest is handed the
 * ticket.
 */
export function defaultInviteTemplate(opts: {
  solemn?: boolean;
  voice?: InviteVoice;
  ticketAttached?: boolean;
} = {}): string {
  const hub = opts.voice === 'guest' ? 'the Event Hub' : 'our Event Hub';
  const qr = opts.ticketAttached
    ? `Here${APOS}s your ticket for the event (attached) — it opens ${hub} anytime, and it${APOS}s your pass at the door.`
    : `Your ticket for the event is on that page too — it opens ${hub} anytime, and it${APOS}s your pass at the door.`;
  const keep = `This link is just for you, so please don${APOS}t forward it.`;
  if (opts.solemn) {
    return [
      'Hi {name}. We would be grateful to have you with us at {event} on {date}.',
      '',
      `Here are the details — tap to let us know if you can come:`,
      '{link}',
      '',
      qr,
      '',
      keep,
    ].join('\n');
  }
  if (opts.voice === 'guest') {
    return [
      `Hi {name}! 💌 You${APOS}re invited to {event} on {date}.`,
      '',
      `Here${APOS}s your invitation — tap to reply:`,
      '{link}',
      '',
      qr,
      '',
      keep,
    ].join('\n');
  }
  // 💌 THE HOSTS' WORDING — APPROVED 2026-10-30 (DECISION_LOG "THE INVITE TEXTS — GUEST AND SELF-ADDED SUPPLIER —
  // APPROVED"; owner: "this is another website's message. we want our own" · "english. but a more wow approach" →
  // "perfect"). Setnayan's own voice, signed by the couple ({hosts} on its own last line, dropped whole when empty).
  // ⚖ The ticket line stays true in both paths: "Inside is your ticket" (on the page the link opens) — or, when the
  // share sheet carries the Digital ticket, "Your ticket is attached".
  const inside = opts.ticketAttached
    ? `Your ticket is attached: it opens our Event Hub anytime, and it${APOS}s your pass at the door.`
    : `Inside is your ticket: it opens our Event Hub anytime, and it${APOS}s your pass at the door.`;
  return [
    'Hi {name}! 💌',
    '',
    `You${APOS}re invited to {event} on {date}, and it simply wouldn${APOS}t be the same without you.`,
    '',
    `Your invitation is ready. Tap to open it and let us know if you${APOS}re coming — it only takes a minute:`,
    '{link}',
    '',
    inside,
    '',
    'This link was made just for you, so please keep it to yourself.',
    '',
    `We can${APOS}t wait to see you there. ✨`,
    '',
    '{hosts}',
  ].join('\n');
}

/**
 * A couple's own wording → what may be stored. Line endings normalised, control
 * characters dropped (a paste from a PDF carries them), capped. Blank → null,
 * which means OUR wording — so improving ours later reaches every couple who
 * never changed theirs.
 */
export function sanitizeInviteTemplate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, INVITE_TEMPLATE_MAX)
    .trim();
  return s ? s : null;
}

function fill(
  template: string,
  values: { name: string; event: string; date: string | null; link: string; hosts?: string },
): string {
  let t = template;
  // No names to sign with → the sign-off goes too, never a bare "With love,".
  // A {hosts} alone on its line (ours, 2026-10-30) goes with the blank line before it.
  if (!values.hosts)
    t = t
      .replace(/\n*[ \t]*With love,[ \t]*\n[ \t]*\{hosts\}/gi, '')
      .replace(/\n+[ \t]*\{hosts\}[ \t]*(?=\n|$)/gi, '')
      .replace(/[ \t]*\{hosts\}/gi, '');
  // An absent value takes its lead-in with it: "Hi {name}!" → "Hi!",
  // "…wedding on {date}." → "…wedding." — never "Hi !" or "on .".
  if (!values.name) t = t.replace(/[ \t]*\{name\}/gi, '');
  if (!values.date) t = t.replace(/[ \t]+on[ \t]+\{date\}/gi, '').replace(/[ \t]*\{date\}/gi, '');
  // ONE pass, function replacer: a value is never re-scanned, and `$&` in a
  // name is text, not a regex back-reference.
  return t.replace(/\{(name|event|date|link|hosts)\}/gi, (_m, key: string) => {
    switch (key.toLowerCase()) {
      case 'hosts':
        return values.hosts ?? '';
      case 'name':
        return values.name;
      case 'event':
        return values.event;
      case 'date':
        return values.date ?? '';
      default:
        return values.link;
    }
  });
}

function greetingName(ctx: Pick<GuestInviteContext, 'formalName' | 'firstName' | 'guestName'>): string {
  // The name as given — whole, never shortened (owner 2026-09-30).
  // 🪪 An unnamed +1's stand-ins ("+1 · TBA", "TBA", "+1") are not a name: the greeting is "Hi!", never "Hi TBA!"
  // (owner 2026-10-21, lib/seat-placeholder-words.ts).
  const given = withoutPlaceholderWord('display', (ctx.formalName ?? '').replace(/\s+/g, ' ').trim());
  if (given) return given;
  const first = withoutPlaceholderWord('first', ctx.firstName);
  if (first) return first;
  const word = (ctx.guestName ?? '').trim().split(/\s+/)[0] ?? '';
  return isPlaceholderNameWord('first', word) || isPlaceholderNameWord('last', word) ? '' : word;
}

/**
 * Build one guest's message, or return NULL when there is no link to put in it.
 *
 * 🔑 THE LINK IS ALWAYS IN IT. A couple's wording that drops `{link}` still
 * sends the door: the link is added on its own line at the end.
 */
export function buildGuestInviteMessage(ctx: GuestInviteContext): string | null {
  const link = (ctx.inviteUrl ?? '').trim();
  if (!link) return null;
  const voice = ctx.voice ?? 'hosts';
  const own = voice === 'hosts' ? sanitizeInviteTemplate(ctx.template) : null;
  const template =
    own ?? defaultInviteTemplate({ solemn: ctx.solemn, voice, ticketAttached: ctx.ticketAttached });
  const out = fill(template, {
    name: greetingName(ctx),
    event: inviteEventPhrase(ctx, voice),
    date: formatInviteDate(ctx.eventDate, ctx.datePrecision, ctx.now),
    link,
    hosts: voice === 'hosts' ? (personInEventName(ctx.hostsName) ?? ctx.hostsName ?? '').trim() : '',
  });
  return out.includes(link) ? out : `${out}\n\n${link}`;
}

/**
 * THE GROUP-CHAT MESSAGE — for the ONE shared link, never a personal one.
 *
 * ⚖ DECISION_LOG 2026-09-26, "NOBODY WITHOUT A KEY GETS INSIDE UNTIL THE
 * COUPLE LINKS OR ACCEPTS THEM": a person who arrives by the shared link types
 * their name, fills the RSVP, and lands in the couple's Pending until they are
 * Linked or Accepted. So the message says exactly that — reply with your full
 * name, and we'll confirm you — and promises no QR (a pass comes after the
 * couple confirms, not from this link).
 */
export function buildGroupInviteMessage(
  ctx: InviteEventFacts & { joinUrl: string; now?: Date },
): string | null {
  const link = (ctx.joinUrl ?? '').trim();
  if (!link) return null;
  const opening = ctx.solemn
    ? 'Hi everyone. We would be grateful to have you with us at {event} on {date}.'
    : `Hi everyone! 💌 You${APOS}re invited to {event} on {date}.`;
  const template = [
    opening,
    '',
    `Tap the link, reply with your full name, and we${APOS}ll confirm you:`,
    '{link}',
  ].join('\n');
  return fill(template, {
    name: '',
    event: inviteEventPhrase(ctx, 'hosts'),
    date: formatInviteDate(ctx.eventDate, ctx.datePrecision, ctx.now),
    link,
  });
}

/**
 * WHICH WAY "SEND INVITE" GOES on this device — pure, so the three paths are
 * tested rather than trusted:
 *
 *   'files' — a share sheet that takes a file, and the ticket is in hand: the
 *             message AND the Digital ticket go together.
 *   'text'  — a share sheet, but no file (not supported, or the ticket is not
 *             fetched yet): the message alone; its link's page shows the ticket.
 *   'copy'  — no share sheet (most desktops): the message is copied, and
 *             Download ticket + Mark as sent are offered beside it.
 */
export type InviteSendPath = 'files' | 'text' | 'copy';
export function inviteSendPath(device: { share: boolean; filesOk: boolean }): InviteSendPath {
  if (!device.share) return 'copy';
  return device.filesOk ? 'files' : 'text';
}
