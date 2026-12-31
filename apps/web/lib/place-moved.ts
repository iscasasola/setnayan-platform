/**
 * THE HOSTS CHANGED THE PLACE OF THE EVENT, SO THE SUPPLIERS THEY BOOKED READ IT (31 Dec 2026; a new date was told, a new
 * place was not). Pure: what counts as a change, and the words. Who is told, and how: `lib/place-moved.server.ts`.
 *
 * It asks for nothing and changes nothing: no booking, no price, no transport fee.
 */

export type EventPlace = { name: string | null | undefined; address: string | null | undefined };
export type PlaceChange = 'set' | 'moved' | 'address' | 'removed';

/** The place on an `events` row. The name is kept in two columns, one in step with the other (`events_place_is_one_name`). */
export function placeOf(row: Record<string, unknown>): EventPlace {
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  return { name: text(row.std_film_venue_name), address: text(row.venue_address) };
}

/** A place as a person reads it: other spaces are the same text. */
export const placeText = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();

/** What changed for a person who reads it, or null. The same text again, other spaces included, is no change. */
export function placeChange(before: EventPlace, after: EventPlace): PlaceChange | null {
  const [wasName, wasAddress, name, address] = [placeText(before.name), placeText(before.address), placeText(after.name), placeText(after.address)];
  if (wasName === name && wasAddress === address) return null;
  if (!name && !address) return 'removed';
  if (!wasName && !wasAddress) return 'set';
  return wasName === name ? 'address' : 'moved';
}

export const PLACE_TITLES: Readonly<Record<PlaceChange, string>> = {
  set: 'The place is set',
  moved: 'The place changed',
  address: 'The address changed',
  removed: 'The place was taken off',
};

/**
 * The notice's one or two sentences. `place` is the name the shop may read now, or null: the shop cannot see the place yet,
 * or only an address was given. The street address is never in it; it is on the client's page, for who may read it there.
 */
export function placeNoticeBody(change: PlaceChange, hosts: string, place: string | null | undefined): string {
  const at = placeText(place);
  const stays = 'Your booking stays as it is.';
  switch (change) {
    case 'set':
      return `${hosts} set the place of their event${at ? `: ${at}` : ''}. ${stays}`;
    case 'moved':
      return `${hosts} changed the place of their event${at ? ` to ${at}` : ''}. ${stays}`;
    case 'address':
      return `${hosts} changed the address of ${at || 'their event'}. ${stays}`;
    case 'removed':
      return `${hosts} took the place off their event for now. ${stays}`;
  }
}

/** Several saves within this time are one notice, with the newest place. */
export const PLACE_NOTICE_WINDOW_MS = 30 * 60_000;

/**
 * WHERE THE HALF HOUR STARTED, kept on the notice's own link (`?place_was=`): two marks nobody can read a place from, and
 * whether the notice was ever read. With it the kind of news follows from the start, never from the last save.
 */
export type PlaceStart = { was: EventPlace; read: boolean };
export function placeStartParam(s: PlaceStart): string {
  return `${s.was.name ?? ''}.${s.was.address ?? ''}${s.read ? '.read' : ''}`;
}
export function readPlaceStart(url: string | null | undefined): PlaceStart | null {
  const m = /[?&]place_was=([\w-]*)\.([\w-]*)(\.read)?$/.exec(url ?? '');
  return m ? { was: { name: m[1] || null, address: m[2] || null }, read: Boolean(m[3]) } : null;
}

/**
 * What a standing notice becomes when the place is `now`. Back where it started is no news: `null` takes the notice away,
 * unless it was read; then it says the line that is true now.
 */
export function standingBecomes(start: PlaceStart, now: EventPlace): PlaceChange | null {
  const change = placeChange(start.was, now);
  if (change || !start.read) return change;
  return placeText(now.name) || placeText(now.address) ? 'moved' : 'removed';
}
