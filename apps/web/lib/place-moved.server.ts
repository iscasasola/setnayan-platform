import 'server-only';

import { createHmac } from 'node:crypto';
import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { CEREMONY_VENUE_CATEGORIES, RECEPTION_VENUE_CATEGORY } from '@/lib/event-venues';
import { EVENT_CLOCK_COLUMNS, type EventClockRow } from '@/lib/event-clock';
import { eventIsOver } from '@/lib/lifecycle-stage';
import { emitNotification } from '@/lib/notification-emit';
import { readClientHolders } from '@/lib/shop-notice.server';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { routes } from '@/lib/routes';
import { resolveGuestSessionSecret } from '@/lib/guest-session';
import { readEventPlaces, type EventPlacesRead } from '@/lib/shop-places.server';
import {
  PLACE_NOTICE_WINDOW_MS,
  PLACE_TITLES,
  placeNews,
  placeNoticeBody,
  placeStartParam,
  placeText,
  readPlaceStart,
  standingBecomes,
  type EventPlace,
  type EventPlaces,
  type PlaceNews,
  type PlaceStart,
} from '@/lib/place-moved';

const isPlaceCategory = (c: string | null | undefined) => c === RECEPTION_VENUE_CATEGORY || (CEREMONY_VENUE_CATEGORIES as readonly string[]).includes(c ?? '');

/** The rows of the client's page as the two places the words are about. One row for both is the same place twice. */
function placesOf(read: EventPlacesRead): EventPlaces {
  const event = read.rows.find((r) => r.label !== 'Ceremony') ?? null;
  const ceremony = read.rows.find((r) => r.label === 'Ceremony') ?? (read.ceremonyKnown ? event : null);
  return { ceremony, event };
}

/** The longest a door waits for the "before". Not there by then: the door goes on, and nobody is told. */
const BEFORE_WAITS_MS = 1000;

/** Is there anybody to tell? One row, and the only read where no shop is booked. */
async function aShopIsBooked(eventId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventId)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
    .is('archived_at', null)
    .not('marketplace_vendor_id', 'is', null)
    .limit(1);
  if (error) logQueryError('aShopIsBooked', error, { event_id: eventId }, 'graceful_degrade');
  return ((data ?? []) as unknown[]).length > 0;
}

/** The last piece of telling that is still under way, per event. */
const telling = new Map<string, Promise<void>>();

/**
 * ONE AT A TIME PER EVENT. `after` starts all its callbacks together, and one press can be watched twice (a contact card
 * with a new name and a new address). Side by side, both would look for a standing notice before either has written one,
 * and each person would get two. One that fails does not stop the next.
 */
function oneByOne(eventId: string, work: () => Promise<void>): Promise<void> {
  const before = telling.get(eventId) ?? Promise.resolve();
  const mine = before.then(work).catch((e) => console.error('[place-moved] not told:', e));
  telling.set(eventId, mine);
  return mine.finally(() => {
    if (telling.get(eventId) === mine) telling.delete(eventId);
  });
}

/** Reads the places as they stand, for at most a second; what changed is asked and told after the door's answer. */
async function watchFrom(where: () => Promise<string | null>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = where().then(async (eventId) => {
      const places = eventId && (await aShopIsBooked(eventId)) ? await readEventPlaces(eventId) : null;
      return eventId && places?.sure ? { eventId, places } : null;
    });
    read.catch(() => {}); // Late and failed: nobody waits for it any more.
    const before = await Promise.race([read, new Promise<null>((late) => (timer = setTimeout(late, BEFORE_WAITS_MS, null)))]);
    if (!before) return;
    after(() =>
      oneByOne(before.eventId, async () => {
        const now = await readEventPlaces(before.eventId);
        if (now?.sure) await tellBookedOfPlace({ eventId: before.eventId, before: placesOf(before.places), after: placesOf(now), shops: now.shops });
      }),
    );
  } catch (e) {
    console.error('[place-moved] not watched:', e);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * TELL EACH BOOKED SHOP WHEN THE PLACES ITS PAGE SHOWS CHANGED. One line in every door that can change them, awaited BEFORE
 * its write (started beside the door's own first read where that is easy). Comparing and telling happen after the answer
 * (`after`), however the door ended. `lib/every-door-to-a-place-asks.test.ts` finds the doors; a new one cannot be forgotten.
 *
 * News is only a difference between two reads of what the page shows (`readEventPlaces`), never what a door thinks it did:
 * a typed place behind a booked one is none. A read that failed tells nobody anything, and nothing here stops a door.
 * A door that adds or moves one supplier hands its categories over: only a place is asked about.
 */
export async function tellIfThePlacesChange(eventId: string, ...categories: Array<string | null | undefined>): Promise<void> {
  if (categories.length > 0 && !categories.some(isPlaceCategory)) return;
  await watchFrom(async () => eventId);
}

/** The same for a door that knows one booking: nothing more is read unless that booking is a place. */
export async function tellIfThisBookingIsAPlace(vendorId: string | null | undefined): Promise<void> {
  if (!vendorId) return;
  await watchFrom(async () => {
    const { data, error } = await createAdminClient().from('event_vendors').select('event_id, category').eq('vendor_id', vendorId).maybeSingle();
    if (error) logQueryError('tellIfThisBookingIsAPlace', error, { vendor_id: vendorId }, 'graceful_degrade');
    const row = data as { event_id: string; category: string | null } | null;
    return row && isPlaceCategory(row.category) ? row.event_id : null;
  });
}

/**
 * WHO: the shop's owner and whoever holds the client (`readClientHolders`), as for a changed date. In the app only.
 * WHAT: the places' names, only where the shop may read them on the client's page; the street address never. A shop that is
 * itself booked as a place is not told about that place.
 *
 * Best effort: the change is saved already, and a notice that fails never says otherwise.
 */
export async function tellBookedOfPlace(args: { eventId: string; before: EventPlaces; after: EventPlaces; shops: { ceremony: string | null; event: string | null } }): Promise<void> {
  if (!placeNews(args.before, args.after)) return;
  try {
    const admin = createAdminClient();
    const [event, booked] = await Promise.all([
      admin.from('events').select(`display_name, ${EVENT_CLOCK_COLUMNS}`).eq('event_id', args.eventId).maybeSingle(),
      admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', args.eventId)
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
        .is('archived_at', null)
        .not('marketplace_vendor_id', 'is', null),
    ]);
    const refused = event.error ?? booked.error;
    if (refused) return logQueryError('tellBookedOfPlace', refused, { event_id: args.eventId }, 'graceful_degrade');
    const e = event.data as ({ display_name: string | null } & EventClockRow) | null;
    const shops = [...new Set(((booked.data ?? []) as Array<{ marketplace_vendor_id: string }>).map((b) => b.marketplace_vendor_id))];
    if (!e || shops.length === 0 || eventIsOver(e)) return;
    const { data: owners, error } = await admin.from('vendor_profiles').select('vendor_profile_id, user_id').in('vendor_profile_id', shops);
    if (error) return logQueryError('tellBookedOfPlace.owners', error, { event_id: args.eventId }, 'graceful_degrade');
    const hosts = e.display_name?.trim() || 'A client';
    // One person, one notice: whoever has two booked shops here reads the places if either of them may.
    const readers = new Map<string, Reader>();
    for (const shop of (owners ?? []) as Array<{ vendor_profile_id: string; user_id: string | null }>) {
      const [holders, seesIt] = await Promise.all([
        readClientHolders(admin, { vendorProfileId: shop.vendor_profile_id, eventId: args.eventId }).catch((): string[] => []),
        // Not known reads as "not yet": the notice then says that it changed, never where to.
        resolveEventFeeGate(shop.vendor_profile_id, args.eventId).then((g) => g.stage === 'unlocked' && g.access.reason !== 'fee_unreadable', () => false),
      ]);
      const is = { ceremony: args.shops.ceremony === shop.vendor_profile_id, event: args.shops.event === shop.vendor_profile_id };
      for (const userId of [shop.user_id, ...holders]) {
        if (!userId) continue;
        const r = readers.get(userId);
        readers.set(userId, { seesIt: seesIt || r?.seesIt === true, is: { ceremony: is.ceremony || r?.is.ceremony === true, event: is.event || r?.is.event === true } });
      }
    }
    const mark = placeMarker(args.eventId);
    for (const [userId, reader] of readers) {
      // Their own place reads as unchanged, on both sides of the question.
      const theirs = (was: EventPlaces, now: EventPlaces): EventPlaces => ({
        ceremony: reader.is.ceremony ? now.ceremony : was.ceremony,
        event: reader.is.event ? now.event : was.event,
      });
      await sayIt(admin, {
        userId,
        eventId: args.eventId,
        news: placeNews(theirs(args.before, args.after), args.after),
        was: mark && markedPlaces(args.before, mark),
        now: mark && markedPlaces(args.after, mark),
        theirs,
        words: (n) => ({ title: PLACE_TITLES[n.which][n.change], body: placeNoticeBody(n, hosts, reader.seesIt ? args.after : null) }),
      });
    }
  } catch (e) {
    console.error('[tellBookedOfPlace] not told:', e);
  }
}

type Reader = { seesIt: boolean; is: { ceremony: boolean; event: boolean } };
type Marker = (part: string, text: string | null | undefined) => string | null;
/** Signs a place with the server's own secret, so that the mark on a link tells its reader nothing. Null without a secret. */
function placeMarker(eventId: string): Marker | null {
  const secret = resolveGuestSessionSecret();
  if (!secret.ok) return null;
  return (part, text) => {
    const said = placeText(text);
    return said ? createHmac('sha256', `setnayan-place-was:${secret.material}`).update(`${eventId}|${part}|${said}`).digest('base64url').slice(0, 16) : null;
  };
}
const markedPlace = (p: EventPlace | null, mark: Marker): EventPlace | null => p && { name: mark('name', p.name), address: mark('address', p.address) };
const markedPlaces = (p: EventPlaces, mark: Marker): EventPlaces => ({ ceremony: markedPlace(p.ceremony, mark), event: markedPlace(p.event, mark) });

/** One notice for several saves: the standing one of the last half hour takes the newest words, or goes away. */
async function sayIt(
  admin: SupabaseClient,
  n: {
    userId: string;
    eventId: string;
    news: PlaceNews | null;
    was: EventPlaces | null;
    now: EventPlaces | null;
    theirs: (was: EventPlaces, now: EventPlaces) => EventPlaces;
    words: (news: PlaceNews) => { title: string; body: string };
  },
): Promise<void> {
  const page = routes.vendorDashboard.clients.detail(n.eventId);
  const link = (s: PlaceStart) => `${page}?place_was=${placeStartParam(s)}`;
  const { data, error } = await admin
    .from('notifications')
    .select('notification_id, related_url, read_at')
    .eq('user_id', n.userId)
    .eq('event_id', n.eventId)
    .eq('type', 'supplier_where_changed')
    .like('related_url', '%place_was=%')
    .gte('created_at', new Date(Date.now() - PLACE_NOTICE_WINDOW_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) logQueryError('tellBookedOfPlace.standing', error, { event_id: n.eventId }, 'graceful_degrade');
  const standing = data as { notification_id: string; related_url: string | null; read_at: string | null } | null;
  const start = readPlaceStart(standing?.related_url);
  if (standing && start && n.now) {
    const since = { was: start.was, read: start.read || standing.read_at !== null };
    const news = standingBecomes({ ...since, was: n.theirs(since.was, n.now) }, n.now);
    const row = admin.from('notifications');
    const { error: kept } = await (news ? row.update({ ...n.words(news), related_url: link(since), read_at: null }) : row.delete()).eq('notification_id', standing.notification_id);
    if (!kept) return;
    logQueryError('tellBookedOfPlace.renew', kept, { event_id: n.eventId }, 'graceful_degrade');
  }
  if (!n.news) return;
  await emitNotification({
    userId: n.userId,
    eventId: n.eventId,
    type: 'supplier_where_changed',
    ...n.words(n.news),
    relatedUrl: n.was ? link({ was: n.was, read: false }) : page,
    inAppOnly: true,
    silent: true,
  });
}
