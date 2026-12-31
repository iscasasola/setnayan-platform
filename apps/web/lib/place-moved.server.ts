import 'server-only';

import { createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { EVENT_CLOCK_COLUMNS, type EventClockRow } from '@/lib/event-clock';
import { eventIsOver } from '@/lib/lifecycle-stage';
import { emitNotification } from '@/lib/notification-emit';
import { readClientHolders } from '@/lib/shop-notice.server';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { routes } from '@/lib/routes';
import { resolveGuestSessionSecret } from '@/lib/guest-session';
import {
  PLACE_NOTICE_WINDOW_MS,
  PLACE_TITLES,
  placeChange,
  placeNoticeBody,
  placeStartParam,
  placeText,
  readPlaceStart,
  standingBecomes,
  type EventPlace,
  type PlaceChange,
  type PlaceStart,
} from '@/lib/place-moved';

/**
 * TELL EACH BOOKED SHOP THAT THE PLACE CHANGED. The two doors that save the place call it, right after the write landed,
 * with what the row held before (`saveAllStdContent`, `applyHubDraft`).
 *
 * WHO: the shop's owner and whoever holds the client (`readClientHolders`), as for a changed date. In the app only.
 * WHAT: the place's name, only where the shop may read the place on the client's page; the street address never.
 *
 * Best effort: the place is saved already, and a notice that fails never says otherwise.
 */
export async function tellBookedOfPlace(args: { eventId: string; before: EventPlace; after: EventPlace }): Promise<void> {
  const change = placeChange(args.before, args.after);
  if (!change) return;
  try {
    const admin = createAdminClient();
    const [event, booked] = await Promise.all([
      admin.from('events').select(`display_name, ${EVENT_CLOCK_COLUMNS}`).eq('event_id', args.eventId).maybeSingle(),
      admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('event_id', args.eventId)
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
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
    // One person, one notice: whoever has two booked shops here reads the place if either of them may.
    const readers = new Map<string, boolean>();
    for (const shop of (owners ?? []) as Array<{ vendor_profile_id: string; user_id: string | null }>) {
      const [holders, seesIt] = await Promise.all([
        readClientHolders(admin, { vendorProfileId: shop.vendor_profile_id, eventId: args.eventId }).catch((): string[] => []),
        // Not known reads as "not yet": the notice then says that it changed, never where to.
        resolveEventFeeGate(shop.vendor_profile_id, args.eventId).then((g) => g.stage === 'unlocked' && g.access.reason !== 'fee_unreadable', () => false),
      ]);
      for (const userId of [shop.user_id, ...holders]) if (userId) readers.set(userId, seesIt || readers.get(userId) === true);
    }
    const mark = placeMarker(args.eventId);
    for (const [userId, seesIt] of readers) {
      await sayIt(admin, {
        userId,
        eventId: args.eventId,
        change,
        was: mark && markedPlace(args.before, mark),
        now: mark && markedPlace(args.after, mark),
        words: (c) => ({ title: PLACE_TITLES[c], body: placeNoticeBody(c, hosts, seesIt ? args.after.name : null) }),
      });
    }
  } catch (e) {
    console.error('[tellBookedOfPlace] not told:', e);
  }
}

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
const markedPlace = (p: EventPlace, mark: Marker): EventPlace => ({ name: mark('name', p.name), address: mark('address', p.address) });

/** One notice for several saves: the standing one of the last half hour takes the newest words, or goes away. */
async function sayIt(
  admin: SupabaseClient,
  n: { userId: string; eventId: string; change: PlaceChange; was: EventPlace | null; now: EventPlace | null; words: (c: PlaceChange) => { title: string; body: string } },
): Promise<void> {
  const page = routes.vendorDashboard.clients.detail(n.eventId);
  const link = (s: PlaceStart) => `${page}?place_was=${placeStartParam(s)}`;
  const { data, error } = await admin
    .from('notifications')
    .select('notification_id, related_url, read_at')
    .eq('user_id', n.userId)
    .eq('event_id', n.eventId)
    .eq('type', 'supplier_where_changed')
    .in('title', Object.values(PLACE_TITLES))
    .gte('created_at', new Date(Date.now() - PLACE_NOTICE_WINDOW_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) logQueryError('tellBookedOfPlace.standing', error, { event_id: n.eventId }, 'graceful_degrade');
  const standing = data as { notification_id: string; related_url: string | null; read_at: string | null } | null;
  const start = readPlaceStart(standing?.related_url);
  if (standing && start && n.now) {
    const since = { ...start, read: start.read || standing.read_at !== null };
    const change = standingBecomes(since, n.now);
    const row = admin.from('notifications');
    const { error: kept } = await (change ? row.update({ ...n.words(change), related_url: link(since), read_at: null }) : row.delete()).eq('notification_id', standing.notification_id);
    if (!kept) return;
    logQueryError('tellBookedOfPlace.renew', kept, { event_id: n.eventId }, 'graceful_degrade');
  }
  await emitNotification({
    userId: n.userId,
    eventId: n.eventId,
    type: 'supplier_where_changed',
    ...n.words(n.change),
    relatedUrl: n.was ? link({ was: n.was, read: false }) : page,
    inAppOnly: true,
    silent: true,
  });
}
