/**
 * apps/web/app/[slug]/_lib/invitation-card.ts
 *
 * THE INVITATION CARD'S WORDS (owner 2026-09-21 — canvas "1 · Arrival").
 *
 * Pure: every word comes from `EventWords`, never from a literal wedding. A
 * wedding reads "Together with their families · … invite you to celebrate
 * their wedding"; a birthday "their birthday"; one person at the centre
 * "invites you to celebrate". The solemn register (a funeral) gets NO card —
 * `null` — and keeps the quiet masthead it has today (the-wake-never-celebrates).
 */
import { isEventTitle } from '@/lib/person-in-event-name';
import type { EventWords } from './event-words';
import { formatBlockTimeRange } from '@/lib/schedule';
import { SITE_MENU_ANCHORS } from './site-menu';
import { HUB_LINK_DEFAULT_WORDS } from '@/lib/element-style';
import { HUB_CARD_EYEBROWS } from '@/lib/hub-part-words';

export type InvitationCard = {
  eyebrow: string;
  line: string | null;
  timeLabel: string | null;
  /** 🗓 The first moment's start as stored and its own title — what Format ▾
   *  writes the time from (`formatHubTime`); `timeLabel` is today's words. */
  timeAt: string | null;
  timeTitle: string | null;
  hubHref: string;
  hubLabel: string;
};

/**
 * THE PLAIN MASTHEAD'S EYEBROW — the words the masthead shows when there is no
 * card (every hero-photo/video masthead, and the solemn register's text
 * masthead). Since owner 2026-09-25 "drop the numbers" this eyebrow carries no
 * chapter numeral, so `null` now renders no eyebrow row at all.
 *
 * 🔴 A WAKE WAS TOLD "You are invited". `invitationCard` withholds the card for
 * the solemn register so the funeral "keeps the quiet masthead it has today" —
 * but that quiet masthead's eyebrow was `PahinaMasthead`'s DEFAULT, 'You are
 * invited', and no call site passed one. Measured by rendering it (2026-09-24):
 * a wake's first screen read "№ 01 · You are invited" (before the numeral was
 * removed). `null` renders no words at all — the same answer `invitationCard`
 * gives, and the same answer the story gives for Relive
 * (the-wake-never-celebrates): the solemn arm withholds, it does not invent
 * new copy.
 *
 * 🔒 Every other register is byte-identical: 'You are invited' is the default
 * the masthead has always rendered.
 */
export function mastheadEyebrow(words: Pick<EventWords, 'solemn'>, onTheDay = false): string | null {
  if (words.solemn) return null;
  return onTheDay ? DAY_EYEBROW : HUB_CARD_EYEBROWS.one;
}

/**
 * ☀ ON THE DAY THE COVER READS "TODAY" (owner 8 Dec 2026, day template PLAN §6: *"'You are invited' over the names on
 * the day. It reads 'Today'"*). A guest at the event is not being invited any more.
 */
export const DAY_EYEBROW = 'Today';

/**
 * The cover's card on The Day: "Today", and its link down opens the Details page (`detailsHref`, `?tab=home`) — on
 * the day's tabbed Live there is no `#site-details` to scroll to (walk fault F4, 8 Dec 2026). Null stays null.
 */
export function dayCoverCard(card: InvitationCard | null, detailsHref: string | null): InvitationCard | null {
  if (!card) return null;
  return { ...card, eyebrow: DAY_EYEBROW, hubHref: detailsHref ?? card.hubHref };
}

/**
 * 🎴 THE LINE UNDER THE NAME (walk 13 Nov 2026, F-W3-24 — "the hero still uses the event name as the host").
 *
 * "<name> invites you to celebrate" is true only when the name on the card IS a person: the couple (two names) or the
 * celebrant the event is about (a birthday's "Ate Joy at 30", a debut). On a type whose word is a HOST or an ORGANIZER
 * (`organizerIsHonoree === false` — a Get-together, a reunion, a corporate night), the name on the card is the EVENT'S
 * OWN TITLE: "Barkada lunch invites you to celebrate" made the event its own host. Those read "join us to celebrate" —
 * nobody named who was not named. Absent (an older caller) keeps the shipped words.
 *
 * 🎂 2 Jan 2027: a birthday's name is often a title too, and one Setnayan writes itself ("Lola Rosa turns 80", "Mika’s
 * 7th Birthday"). With the name handed in, those read "join us to celebrate" (`isEventTitle`).
 */
export function invitationLine(
  words: Pick<EventWords, 'twoPeople' | 'eventWord'> & Partial<Pick<EventWords, 'organizerIsHonoree'>>,
  eventName?: string | null,
): string {
  if (words.twoPeople) return `invite you to celebrate their ${words.eventWord}`;
  return words.organizerIsHonoree === false || isEventTitle(eventName) ? 'join us to celebrate' : 'invites you to celebrate';
}

export function invitationCard(input: {
  words: Pick<EventWords, 'solemn' | 'twoPeople' | 'eventWord'> & Partial<Pick<EventWords, 'organizerIsHonoree'>>;
  /** The programme's first moment, as stored (the event's own wall-clock). */
  firstStartAt: string | null | undefined;
  /** That moment's own title ("Guests arrive") — the time never stands alone. */
  firstLabel?: string | null;
  /** The name printed above the line (`events.display_name`) — a title never invites. */
  eventName?: string | null;
}): InvitationCard | null {
  const { words } = input;
  if (words.solemn) return null;
  return {
    eyebrow: words.twoPeople ? HUB_CARD_EYEBROWS.twoPeople : HUB_CARD_EYEBROWS.one,
    line: invitationLine(words, input.eventName),
    // The programme's own formatter, so the card, the pass and the run of show
    // read one clock (the pass once added eight hours by converting twice).
    // 🏷 NEVER AN UNLABELED TIME (guest text audit 2026-09-30): a bare "2:30 PM"
    // under the date reads as the ceremony. It is the programme's FIRST moment,
    // so it wears that moment's own title — "Guests arrive 2:30 PM" — from the
    // data, never a word we invent. No title → "Starts 2:30 PM".
    timeLabel: firstMomentLine(input.firstStartAt, input.firstLabel),
    timeAt: input.firstStartAt ?? null,
    timeTitle: input.firstLabel ?? null,
    hubHref: `#${SITE_MENU_ANCHORS.details}`,
    // The couple may put their own words in its place (the `link` part).
    hubLabel: HUB_LINK_DEFAULT_WORDS,
  };
}

/**
 * 🔗 THE LINK DOWN NAMES ONLY WHAT IT OPENS — for THIS viewer.
 *
 * The card's link has always read "the day, the place, the story ↓". Measured
 * on the live sample event as a stranger (2026-10-11): it opens Details, which
 * for that visitor held the date, the programme, the dress code and the
 * entourage — no venue (withheld from a stranger on purpose) and no story. The
 * page withheld the place and the link went on promising it.
 *
 * So the words follow what the page it opens actually draws for the viewer:
 * the place only when a venue is on it, the story only when there is one to
 * land on. Everything there → the words the card has always worn, byte for byte
 * (`HUB_LINK_DEFAULT_WORDS`). The couple's OWN words for the link (the `link`
 * part, Studio) are theirs and are never rewritten — `site-body.tsx` hands this
 * to `card.hubLabel`, which `PahinaMasthead` draws only when they wrote none.
 */
export function hubLinkWords(holds: { place: boolean; story: boolean }): string {
  if (holds.place && holds.story) return HUB_LINK_DEFAULT_WORDS;
  if (holds.place) return 'the day, the place';
  if (holds.story) return 'the day, the story';
  return 'the day, the details';
}

/** "Guests arrive 2:30 PM" — the first moment's title and its time; null with no time. */
export function firstMomentLine(
  startAt: string | null | undefined,
  label: string | null | undefined,
): string | null {
  const time = startAt ? formatBlockTimeRange(startAt, null) : '';
  if (!time) return null;
  const title = (label ?? '').trim();
  return `${title || 'Starts'} ${time}`;
}
