/**
 * THE HOSTS CHANGED WHERE THE EVENT IS, SO THE SUPPLIERS THEY BOOKED READ IT (31 Dec 2026; a new date was told, a new place
 * was not). Pure: what counts as a change, and the words. Who is told, and how: `lib/place-moved.server.ts`.
 *
 * Both places are the ones the client's page shows (`lib/shop-places.ts`), so the page and the notice never differ.
 * It asks for nothing and changes nothing: no booking, no price, no transport fee.
 */

export type EventPlace = { name: string | null | undefined; address: string | null | undefined };
/** The ceremony's own place (null = not known), and the event's. One place for both is the same place twice. */
export type EventPlaces = { ceremony: EventPlace | null; event: EventPlace | null };
export type PlaceChange = 'set' | 'moved' | 'address' | 'removed';
/** What a reader is told: which of the places, and what became of it. */
export type PlaceNews = { which: 'event' | 'ceremony' | 'both'; change: PlaceChange };

/** A place as a person reads it: other spaces are the same text. */
export const placeText = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();
const known = (p: EventPlace | null) => Boolean(p && (placeText(p.name) || placeText(p.address)));

/** What changed for a person who reads it, or null. The same text again, other spaces included, is no change. */
export function placeChange(before: EventPlace | null, after: EventPlace | null): PlaceChange | null {
  const [wasName, wasAddress, name, address] = [placeText(before?.name), placeText(before?.address), placeText(after?.name), placeText(after?.address)];
  if (wasName === name && wasAddress === address) return null;
  if (!name && !address) return 'removed';
  if (!wasName && !wasAddress) return 'set';
  return wasName === name ? 'address' : 'moved';
}

/** One line on the page for both: the ceremony is known to be where the event is. */
const together = (p: EventPlaces) => known(p.ceremony) && placeChange(p.ceremony, p.event) === null;

/** The news of one save, or null when the page reads as before. Two places that became one are said as the event's place. */
export function placeNews(before: EventPlaces, after: EventPlaces): PlaceNews | null {
  const event = placeChange(before.event, after.event);
  const ceremony = placeChange(before.ceremony, after.ceremony);
  // The page draws one line where the ceremony's place is not known, or is the same: no news between those two.
  const own = (p: EventPlaces) => (together(p) ? null : p.ceremony);
  if (!event && !placeChange(own(before), own(after))) return null;
  // One line before, one line now: that line is the event's place.
  if (together(before) && !known(after.ceremony)) return event && { which: 'event', change: event };
  if (together(after)) {
    if (!known(before.ceremony)) return event && { which: 'event', change: event };
    if (!event || !ceremony) return { which: 'event', change: event === 'set' ? 'set' : 'moved' };
    return { which: 'event', change: event === ceremony ? event : 'moved' };
  }
  if (!ceremony) return event && { which: 'event', change: event };
  if (!event) return { which: 'ceremony', change: ceremony };
  return { which: 'both', change: event === ceremony ? event : 'moved' };
}

export const PLACE_TITLES: Readonly<Record<PlaceNews['which'], Readonly<Record<PlaceChange, string>>>> = {
  event: { set: 'The place is set', moved: 'The place changed', address: 'The address changed', removed: 'The place was taken off' },
  ceremony: {
    set: 'The place of the ceremony is set',
    moved: 'The place of the ceremony changed',
    address: 'The address of the ceremony changed',
    removed: 'The place of the ceremony was taken off',
  },
  both: { set: 'The places are set', moved: 'The places changed', address: 'The addresses changed', removed: 'The places were taken off' },
};

/** The names a notice may say: of the places that stand now, the ceremony first. */
function namesOf(which: PlaceNews['which'], now: EventPlaces): string {
  const said = which === 'event' ? [now.event] : which === 'ceremony' ? [now.ceremony] : [now.ceremony, now.event];
  return [...new Set(said.map((p) => placeText(p?.name)).filter(Boolean))].join(' · ');
}

/**
 * The notice's one or two sentences. `now` is what the shop may read now, or null: it cannot see the place yet. The street
 * address is never in it; it is on the client's page, for who may read it there.
 */
export function placeNoticeBody({ which, change }: PlaceNews, hosts: string, now: EventPlaces | null): string {
  const at = now ? namesOf(which, now) : '';
  const what = which === 'event' ? 'the place of their event' : which === 'ceremony' ? 'the place of the ceremony' : 'the places of their event';
  const stays = 'Your booking stays as it is.';
  switch (change) {
    case 'set':
      return `${hosts} set ${what}${at ? `: ${at}` : ''}. ${stays}`;
    case 'moved':
      return `${hosts} changed ${what}${at ? `${which === 'both' ? ': ' : ' to '}${at}` : ''}. ${stays}`;
    case 'address':
      return `${hosts} changed ${which === 'both' ? 'the addresses' : 'the address'} of ${at || (which === 'ceremony' ? 'the ceremony' : 'their event')}. ${stays}`;
    case 'removed':
      return `${hosts} took ${which === 'event' ? 'the place off their event' : which === 'ceremony' ? 'the place of the ceremony off' : 'the places off their event'} for now. ${stays}`;
  }
}

/** Several saves within this time are one notice, with the newest places. */
export const PLACE_NOTICE_WINDOW_MS = 30 * 60_000;

/**
 * WHERE THE HALF HOUR STARTED, kept on the notice's own link (`?place_was=`): marks nobody can read a place from, and
 * whether the notice was ever read. With it the kind of news follows from the start, never from the last save.
 */
export type PlaceStart = { was: EventPlaces; read: boolean };
export function placeStartParam({ was, read }: PlaceStart): string {
  return `${[was.ceremony?.name, was.ceremony?.address, was.event?.name, was.event?.address].map((m) => m ?? '').join('.')}${read ? '.read' : ''}`;
}
export function readPlaceStart(url: string | null | undefined): PlaceStart | null {
  const m = /[?&]place_was=([\w-]*)\.([\w-]*)\.([\w-]*)\.([\w-]*)(\.read)?$/.exec(url ?? '');
  const place = (name?: string, address?: string) => (name || address ? { name: name || null, address: address || null } : null);
  return m ? { was: { ceremony: place(m[1], m[2]), event: place(m[3], m[4]) }, read: Boolean(m[5]) } : null;
}

/**
 * What a standing notice becomes when the places are `now`. Back where it started is no news: `null` takes the notice away,
 * unless it was read; then it says the line that is true now.
 */
export function standingBecomes(start: PlaceStart, now: EventPlaces): PlaceNews | null {
  const news = placeNews(start.was, now);
  if (news || !start.read) return news;
  if (known(now.ceremony) && !together(now)) return { which: known(now.event) ? 'both' : 'ceremony', change: 'moved' };
  return { which: 'event', change: known(now.event) ? 'moved' : 'removed' };
}
