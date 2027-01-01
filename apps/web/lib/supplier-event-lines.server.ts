import 'server-only';
import { readListedPlaces } from '@/lib/shop-places.server';
import { shopPlaceNames } from '@/lib/shop-places';

import type { createAdminClient } from '@/lib/supabase/admin';
import { pricedCounts } from '@/lib/guest-count-given';
import { eventsWithNoCountGiven } from '@/lib/guest-count-given.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { readShopPerGuest } from '@/lib/claimed-per-guest-shop.server';
import { readInChunks } from '@/lib/read-all-pages';
import { ENTOURAGE_COLUMNS } from '@/lib/entourage';
import { eventTypeLabel } from '@/lib/demand-radar';
import { regionLabel } from '@/lib/region-source';
import { displayServiceLabel } from '@/lib/vendors';
import { tilesForVendorCategories } from '@/lib/vendor-category-taxonomy';
import { sanitizeRoleNames } from '@/lib/role-names';
import { eventDateOptionWords } from '@/lib/event-chat-title';
import {
  alsoOfferFrom,
  eventCelebrantWords,
  forYourServicePages,
  requestedServices,
  shopPeopleIdsOf,
  type AskedInterest,
  eventDayWords,
  hostRoleWord,
  hostsInOrder,
  hostNameOf,
  type EventLineHost,
  type EventLines,
  type EventStage,
  type ShopPeopleSource,
  nthEventWithShop,
  typeNamesNobody,
} from '@/lib/supplier-event-lines';

type Admin = ReturnType<typeof createAdminClient>;

/**
 * THE ONE BATCHED READ BEHIND EVERY OPENED EVENT ROW (supplier dashboard v13 — the pure half and the ruling are in
 * `supplier-event-lines.ts`). A page hands in the events on screen and gets every row's lines back in ONE round of
 * parallel reads (+ one for the names): the shop's threads · the events · their hosts · their supplier plan (what they
 * asked this shop for, the categories they added, who they booked) · this shop's services. Opening a row reads nothing.
 *
 * 🔐 ADMIN CLIENT, SCOPED TO THIS SHOP. `event_vendors`, `event_members` and `users` admit no supplier policy (the same
 * reason the Customers page reads `event_vendors` this way). An event is answered for ONLY when this shop holds a chat
 * thread on it or a supplier-plan row naming it — an id that is neither is dropped, whatever the caller passed.
 *
 * 🔴 A REFUSED READ IS SAID, NEVER EMPTY: hosts / requested / also booked go `null` ("couldn't load") on their own
 * refusal; a refused events read marks every row `read: false`.
 */
export async function readSupplierEventLines(
  admin: Admin,
  input: {
    vendorProfileId: string;
    /** `vendor_profiles.services` — which of the event's pages are this shop's ("For your service"). */
    shopServices: readonly string[] | null;
    events: ReadonlyArray<{ eventId: string; stage: EventStage }>;
    /**
     * Event ids the caller has ALREADY proven are this shop's by a read of its own that this one cannot repeat (a live
     * reservation in the shop's own schedule — `fetchVendorPoolBookings`). Never a list from the address bar.
     */
    vouched?: ReadonlySet<string>;
    /**
     * The shop's owner and team as the caller ALREADY read them (Clients holds both — its profile and `teamRead`), so
     * the shop's people cost no second request. Absent → read here, beside the first round.
     */
    shopPeople?: ShopPeopleSource;
  },
): Promise<Map<string, EventLines>> {
  const out = new Map<string, EventLines>();
  const ids = [...new Set(input.events.map((e) => e.eventId).filter(Boolean))];
  if (ids.length === 0) return out;
  const me = input.vendorProfileId;

  const [threadsRead, eventsRead, membersRead, planRead, servicesRead, seatsRead, honoreesRead, perGuest, shopPeople, noCount] = await Promise.all([
    readInChunks<{
      thread_id: string;
      event_id: string;
      created_by_user_id: string | null;
      pax_at_inquiry: number | null;
      pax_current: number | null;
      is_returning: boolean | null;
      updated_at: string | null;
    }>(ids, (part) =>
      admin
        .from('chat_threads')
        .select('thread_id, event_id, created_by_user_id, pax_at_inquiry, pax_current, is_returning, updated_at')
        .eq('vendor_profile_id', me)
        .in('event_id', part),
    ),
    readInChunks<{
      event_id: string;
      display_name: string | null;
      event_type: string | null;
      venue_name: string | null;
      region: string | null;
      event_date: string | null;
      event_date_precision: string | null;
      estimated_pax: number | null;
      role_names: unknown;
      honoree_label: string | null;
      signature_details: unknown;
      date_candidates: unknown;
      date_window_start: string | null;
      date_window_end: string | null;
      date_mode: string | null;
      date_months: string[] | null;
    }>(ids, (part) =>
      admin
        .from('events')
        .select('event_id, display_name, event_type, venue_name, region, event_date, event_date_precision, estimated_pax, role_names, honoree_label, signature_details, date_candidates, date_window_start, date_window_end, date_mode, date_months')
        .in('event_id', part),
    ),
    // Every HOST of the event — the couple and every co-host (a live co-host seat makes a `couple` member,
    // `cohosts_come_from_the_guest_list`). `guest_id` + `joined_via` say who each one is to the event (Hosted by's roles).
    readInChunks<{ event_id: string; user_id: string | null; guest_id: string | null; joined_via: string | null }>(ids, (part) =>
      admin.from('event_members').select('event_id, user_id, guest_id, joined_via').eq('member_type', 'couple').in('event_id', part),
    ),
    readInChunks<{
      event_id: string;
      marketplace_vendor_id: string | null;
      category: string | null;
      service_id: string | null;
      requested_service_ids: string[] | null;
      status: string | null;
      vendor_name: string | null;
    }>(ids, (part) =>
      admin
        .from('event_vendors')
        .select('event_id, marketplace_vendor_id, category, service_id, requested_service_ids, status, vendor_name')
        .is('archived_at', null)
        .in('event_id', part),
    ),
    admin
      .from('vendor_services')
      .select('vendor_service_id, title, category, starting_price_php, is_active')
      .eq('vendor_profile_id', me),
    /*
      The hosts' co-host seats (Hosted by's roles). ⚡ IN THIS FIRST ROUND, NOT THE SECOND: it needs only the event ids,
      and in the second round it was the one read that made Today one trip deeper (9 > 8,
      `the-supplier-today-reads-together.test.ts`). Rows for an event outside this shop's scope are read and never used —
      the scope is applied where the lines are built, as for every other read here.
    */
    readInChunks<{ event_id: string; user_id: string | null; role_subtype: string | null }>(ids, (part) =>
      admin.from('event_moderators').select('event_id, user_id, role_subtype').is('removed_at', null).in('event_id', part),
    ),
    /*
      🎂 WHO EACH EVENT IS FOR — the guest-list honorees (main role celebrant · bride · groom; the one product-wide rule,
      `lib/event-celebrants.server.ts`). Needs only the event ids, so it rides this first round (Today's depth holds).
    */
    readInChunks<{
      event_id: string;
      display_name: string | null;
      first_name: string | null;
      last_name: string | null;
      role: string | null;
    }>(ids, (part) =>
      admin
        .from('guests')
        .select(`${ENTOURAGE_COLUMNS}, event_id`)
        .is('deleted_at', null)
        .in('role', ['bride', 'groom', 'celebrant'])
        .in('event_id', part),
    ),
    // 👥 RW-08: this shop's claimed per-guest bookings (null = refused → the shipped count).
    readShopPerGuest(admin, me, ids).catch(() => null),
    // 🏪 THE SHOP'S OWN PEOPLE (L6 · S10): needs only the shop id, so it rides this first round (Today's depth holds).
    input.shopPeople ? Promise.resolve(shopPeopleIdsOf(input.shopPeople)) : readShopPeopleIds(admin, me),
    eventsWithNoCountGiven(admin, ids),
  ]);
  for (const [site, r] of [
    ['threads', threadsRead],
    ['events', eventsRead],
    ['members', membersRead],
    ['plan', planRead],
    ['services', servicesRead],
    ['honorees', honoreesRead],
  ] as const) {
    if (r.error) logQueryError(`readSupplierEventLines.${site}`, r.error, { vendorProfileId: me }, 'graceful_degrade');
  }

  // 🔐 THE SCOPE: this shop's own thread or own plan row on the event — nothing else is answered for.
  const threadOf = new Map<string, (typeof threadsRead.rows)[number]>();
  for (const t of [...threadsRead.rows].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))) {
    if (!threadOf.has(t.event_id)) threadOf.set(t.event_id, t);
  }
  const planOf = new Map<string, typeof planRead.rows>();
  for (const r of planRead.rows) planOf.set(r.event_id, [...(planOf.get(r.event_id) ?? []), r]);
  const inScope = (id: string) =>
    threadOf.has(id) || (planOf.get(id) ?? []).some((r) => r.marketplace_vendor_id === me) || Boolean(input.vouched?.has(id));

  /*
    🏪 A SHOP NEVER HOSTS ITS OWN CLIENT'S EVENT (L6 · S10, walk 27 Nov 2026: Clients listed the shop's own owner under
    "Hosted by" on a client's event — the owner had made the event for the client, and stayed on it). "Hosted by" names
    the CUSTOMER's people; the shop's owner and its team are left out of it. A refused people read leaves the list as read.
  */
  const isShopPerson = (userId: string | null | undefined) => Boolean(userId && shopPeople?.has(userId));
  const memberIds = new Map<string, string[]>();
  for (const m of membersRead.rows) {
    if (m.user_id && !isShopPerson(m.user_id)) memberIds.set(m.event_id, [...(memberIds.get(m.event_id) ?? []), m.user_id]);
  }

  // Round two: the hosts' names, and a returning customer's first event with this shop — both need round one.
  const people = [
    ...new Set([
      ...[...memberIds.entries()].filter(([id]) => inScope(id)).flatMap(([, us]) => us),
      ...[...threadOf.values()].map((t) => t.created_by_user_id).filter((u): u is string => Boolean(u)),
    ]),
  ];
  const returningAskers = [
    ...new Set([...threadOf.values()].filter((t) => t.is_returning && t.created_by_user_id).map((t) => t.created_by_user_id as string)),
  ];
  // Who each host is to the event: their guest-list role (Bride, Groom) — read with the names, never a round of its own
  // (no hosts → no read).
  const hostGuestIds = [
    ...new Set(membersRead.rows.filter((m) => m.guest_id && inScope(m.event_id)).map((m) => m.guest_id as string)),
  ];
  // 📋 Every service the couple asked on the shop's thread (Build 5 F3) — needs the thread ids, so round two, beside the
  // names (no deeper).
  const askedThreadIds = [...new Set([...threadOf.entries()].filter(([id]) => inScope(id)).map(([, t]) => t.thread_id))];
  const [places, usersRead, earlierRead, hostGuestsRead, interestsRead] = await Promise.all([
    readListedPlaces(me, input.events.map((e) => ({ eventId: e.eventId, booked: e.stage === 'booked' || e.stage === 'done', typed: eventsRead.rows.find((r) => r.event_id === e.eventId)?.venue_name }))),
    readInChunks<{ user_id: string; display_name: string | null; first_name: string | null }>(people, (part) =>
      admin.from('users').select('user_id, display_name, first_name').in('user_id', part),
    ),
    returningAskers.length > 0
      ? admin
          .from('chat_threads')
          .select('thread_id, event_id, created_by_user_id, created_at, event:events(display_name, event_type, event_date, event_date_precision)')
          .eq('vendor_profile_id', me)
          .in('created_by_user_id', returningAskers)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [] as unknown[], error: null }),
    readInChunks<{ guest_id: string; role: string | null }>(hostGuestIds, (part) =>
      admin.from('guests').select('guest_id, role').in('guest_id', part),
    ),
    readInChunks<AskedInterest & { thread_id: string; created_at: string | null }>(askedThreadIds, (part) =>
      admin
        .from('thread_service_interests')
        .select('thread_id, vendor_service_id, category_key, source, status, created_at')
        .in('thread_id', part),
    ),
  ]);
  if (interestsRead.error) logQueryError('readSupplierEventLines.interests', interestsRead.error, { vendorProfileId: me }, 'graceful_degrade');
  const interestsOf = new Map<string, AskedInterest[]>();
  for (const i of [...interestsRead.rows].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))) {
    interestsOf.set(i.thread_id, [...(interestsOf.get(i.thread_id) ?? []), i]);
  }
  const honoreesOf = new Map<string, Array<{ name: string | null }>>();
  for (const g of honoreesRead.rows) {
    const name = (g.display_name ?? '').trim() || `${g.first_name ?? ''} ${g.last_name ?? ''}`.trim() || null;
    honoreesOf.set(g.event_id, [...(honoreesOf.get(g.event_id) ?? []), { name }]);
  }
  if (hostGuestsRead.error) logQueryError('readSupplierEventLines.hostGuests', hostGuestsRead.error, { vendorProfileId: me }, 'graceful_degrade');
  if (seatsRead.error) logQueryError('readSupplierEventLines.seats', seatsRead.error, { vendorProfileId: me }, 'graceful_degrade');
  const guestRoleOf = new Map(hostGuestsRead.rows.map((g) => [g.guest_id, g.role]));
  // A seat still waiting for its guest to join has no user yet — it is nobody's role.
  const seatOf = new Map(seatsRead.rows.filter((r) => r.user_id).map((r) => [`${r.event_id}:${r.user_id}`, r.role_subtype]));
  /*
    🎭 EACH HOST'S ROLE, PER EVENT (owner 2026-10-29: "Hosted by: (all hosts + coordinator if there is booked already)").
    One person can be the Bride at one event and a Co-host at another, so the map is per event. A role read that was
    refused leaves the word OUT (null) — the names still list; a missing word claims nothing.
  */
  const rolesReadable = !hostGuestsRead.error && !seatsRead.error;
  const rolesOf = (eventId: string, names: ReturnType<typeof sanitizeRoleNames> | null): Map<string, string | null> => {
    const m = new Map<string, string | null>();
    if (!rolesReadable) return m;
    for (const row of membersRead.rows) {
      if (row.event_id !== eventId || !row.user_id) continue;
      m.set(
        row.user_id,
        hostRoleWord({
          guestRole: row.guest_id ? (guestRoleOf.get(row.guest_id) ?? null) : null,
          seatKind: seatOf.get(`${eventId}:${row.user_id}`) ?? null,
          madeIt: row.joined_via === 'created_event',
          names,
        }),
      );
    }
    return m;
  };
  if (usersRead.error) logQueryError('readSupplierEventLines.users', usersRead.error, { vendorProfileId: me }, 'graceful_degrade');
  if (earlierRead.error) logQueryError('readSupplierEventLines.earlier', earlierRead.error, { vendorProfileId: me }, 'graceful_degrade');

  const nameOf = new Map<string, string>();
  for (const u of usersRead.rows) {
    // 🪪 S4b: a stand-in ("Someone —") is never a name — the host falls to `UNNAMED_HOST` (`hostNameOf`).
    const n = hostNameOf(u);
    if (n) nameOf.set(u.user_id, n);
  }
  const eventOf = new Map(eventsRead.rows.map((e) => [e.event_id, e]));
  const services = ((servicesRead.data ?? []) as Array<{
    vendor_service_id: string;
    title: string | null;
    category: string | null;
    starting_price_php: number | null;
    is_active: boolean | null;
  }>).map((s) => ({
    id: s.vendor_service_id,
    name: (s.title ?? '').trim() || (s.category ? displayServiceLabel(s.category) : 'Service'),
    category: s.category,
    fromPhp: s.starting_price_php,
    live: s.is_active !== false,
  }));
  const earlier = (earlierRead.data ?? []) as Array<{
    thread_id: string;
    event_id: string;
    created_by_user_id: string | null;
    event: { display_name: string | null; event_type: string | null; event_date: string | null; event_date_precision: string | null } | null;
  }>;

  /*
    🧭 THE BOOKED COORDINATOR joins Hosted by (owner 2026-10-29: "all hosts + coordinator if there is booked already") —
    this shop as "You" when it is the event's booked coordinator, another shop by its name. Booked only (the same
    "locked" rule as Also booked); a coordinator still being asked is not listed.
  */
  const isCoordinatorRow = (r: { category: string | null }) =>
    Boolean(r.category && (tilesForVendorCategories([r.category]) ?? []).includes('coordinator'));
  const bookedCoordinators = (eventId: string): EventLineHost[] => {
    if (planRead.error) return [];
    const stageOf = input.events.find((e) => e.eventId === eventId)?.stage;
    const out: EventLineHost[] = [];
    for (const r of planOf.get(eventId) ?? []) {
      if (!isCoordinatorRow(r)) continue;
      if (r.marketplace_vendor_id === me) {
        if ((stageOf === 'booked' || stageOf === 'done') && !out.some((h) => h.name === 'You')) out.push({ name: 'You', askedYou: false, role: 'Coordinator' });
      } else if (r.status === 'locked' && (r.vendor_name ?? '').trim()) {
        out.push({ name: (r.vendor_name ?? '').trim(), askedYou: false, role: 'Coordinator' });
      }
    }
    return out;
  };

  for (const { eventId, stage } of input.events) {
    if (!inScope(eventId) || out.has(eventId)) continue;
    const ev = eventOf.get(eventId) ?? null;
    const t = threadOf.get(eventId) ?? null;
    const counts = pricedCounts({ live: t?.pax_current, atInquiry: t?.pax_at_inquiry }, noCount.get(eventId));
    const askedPax = counts.live ?? counts.atInquiry;
    const mine = (planOf.get(eventId) ?? []).filter((r) => r.marketplace_vendor_id === me);
    // The plan row's anchor ∪ every service the couple asked on the thread (a refused read of either is said, never empty).
    const asked = requestedServices({
      plan: mine,
      interests: t ? (interestsOf.get(t.thread_id) ?? []) : [],
      services,
      labelOf: displayServiceLabel,
    });
    const requestedIds = asked.askedIds;
    const requested = planRead.error || interestsRead.error ? null : asked.requested;
    // 🧾 OWN-03 (live 14 Nov): "their plan" is what the COUPLE added — never this shop's own row, which the inquiry
    // itself wrote under the first pick's category. Counting it said "They added this to their plan" beside every other
    // service the shop has in that category, none of which the couple picked.
    const eventCategories = (planOf.get(eventId) ?? [])
      .filter((r) => r.marketplace_vendor_id !== me)
      .map((r) => r.category)
      .filter((c): c is string => Boolean(c));
    const eventTiles = tilesForVendorCategories(mine.map((r) => r.category).filter((c): c is string => Boolean(c)));
    const first = t?.is_returning && t.created_by_user_id
      ? earlier.find((e) => e.created_by_user_id === t.created_by_user_id && e.event_id !== eventId) ?? null
      : null;
    out.set(eventId, {
      eventId,
      threadId: t?.thread_id ?? null,
      stage,
      read: !eventsRead.error && ev !== null,
      type: ev?.event_type && ev.event_type !== 'unspecified' ? eventTypeLabel(ev.event_type) : null,
      namesNobody: typeNamesNobody(ev?.event_type),
      celebrant: ev
        ? eventCelebrantWords({
            honorees: honoreesOf.get(eventId) ?? [],
            signatureDetails: ev.signature_details,
            honoreeLabel: ev.honoree_label,
          })
        : null,
      // No venue yet → the area the couple gave, as the chat's own summary already says it.
      location: shopPlaceNames(places.get(eventId) ?? []) ?? regionLabel(ev?.region),
      // 📅 No day yet → the couple's candidate date(s) / window ("May 22, 2027 · option"), never "Not set yet" over them.
      date:
        eventDayWords(ev?.event_date ?? null, ev?.event_date_precision ?? null) ??
        (ev && !ev.event_date
          ? eventDateOptionWords({
              eventDate: null,
              precision: null,
              candidates: ev.date_candidates,
              windowStart: ev.date_window_start,
              windowEnd: ev.date_window_end,
              months: ev.date_mode === 'months' ? ev.date_months : null, // 🗓 "Some months"
            })
          : null),
      // 👥 RW-08: a claimed per-guest booking counts the couple's guests (the figure it bills) — never the event's
      // estimate, which on Wanda & Indigo read 150 against 4 counted.
      perGuest: perGuest?.get(eventId) ?? null,
      pax: perGuest?.get(eventId)?.guests ?? askedPax ?? ev?.estimated_pax ?? null,
      hosts: membersRead.error || usersRead.error
        ? null
        : [
            ...hostsInOrder(
              memberIds.get(eventId) ?? [],
              isShopPerson(t?.created_by_user_id) ? null : (t?.created_by_user_id ?? null),
              nameOf,
              rolesOf(eventId, ev ? sanitizeRoleNames(ev.role_names) : null),
            ),
            ...bookedCoordinators(eventId),
          ],
      requested,
      alsoOffer: servicesRead.error || planRead.error
        ? []
        : alsoOfferFrom({ stage, services: services.filter((s) => s.live), requestedIds, eventCategories }),
      alsoBooked: planRead.error
        ? null
        : (planOf.get(eventId) ?? [])
            .filter((r) => r.status === 'locked' && r.marketplace_vendor_id !== me && (r.vendor_name ?? '').trim())
            .map((r) => ({ name: (r.vendor_name ?? '').trim(), service: r.category ? displayServiceLabel(r.category) : 'Supplier' })),
      forYou: forYourServicePages({ eventId, stage, shopServices: input.shopServices, eventTiles }),
      firstEvent: first
        ? {
            title: [first.event?.display_name?.trim(), first.event?.event_type && first.event.event_type !== 'unspecified' ? eventTypeLabel(first.event.event_type) : null, eventDayWords(first.event?.event_date ?? null, first.event?.event_date_precision ?? null)]
              .filter(Boolean)
              .join(' · ') || 'Their first event',
            // The same chat address every supplier chat door uses (CHAT-07/15) — the picked client on Chat.
            href: supplierChatHref(first.event_id, first.thread_id),
            nth: nthEventWithShop(earlier, first.created_by_user_id as string, eventId),
          }
        : null,
    });
  }
  return out;
}

/**
 * 🏪 Who works for this shop — its owner (`vendor_profiles.user_id`) and every ACTIVE team seat
 * (`vendor_team_members.user_id`, `deactivated_at` null; the rule is `shopPeopleIdsOf`).
 * Null when either read is refused (the caller then filters nothing — a person left in is said; a host left out is not).
 */
async function readShopPeopleIds(admin: Admin, vendorProfileId: string): Promise<Set<string> | null> {
  try {
    const [own, team] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
      admin.from('vendor_team_members').select('user_id, deactivated_at').eq('vendor_profile_id', vendorProfileId).is('deactivated_at', null),
    ]);
    if (own.error || team.error) {
      logQueryError('readSupplierEventLines.shopPeople', (own.error ?? team.error)!, { vendorProfileId }, 'graceful_degrade');
      return null;
    }
    return shopPeopleIdsOf({
      ownerUserId: (own.data as { user_id?: string | null } | null)?.user_id,
      team: (team.data ?? []) as ShopPeopleSource['team'],
    });
  } catch {
    return null;
  }
}

/**
 * 📋 WHAT EACH CLIENT ASKED THIS SHOP FOR — the request's NAME, read lean (walkthrough 29 Nov, N7: for Ana & Ben, Today's
 * card said "Mobile bar" — the shop's FIRST listed category, on every card — while Clients said "Classic Photo Booth",
 * what they asked). The same namer Clients and the chat draw (`requestedServices`: the plan row's cards ∪ the couple's
 * own picks on the thread, else the row's category), over just the three reads it needs, in ONE round — so Today can
 * run it beside its replies-owed read without a round of its own.
 *
 * Answers `eventId → "Classic Photo Booth"` (several asked → joined with " · "); an event with nothing to name is left
 * out. `null` = a read was refused: the caller draws no service name rather than a guess.
 */
export async function readAskedServiceNames(
  admin: Admin,
  vendorProfileId: string,
  asks: ReadonlyArray<{ eventId: string; threadId: string | null }>,
): Promise<Map<string, string> | null> {
  const out = new Map<string, string>();
  const eventIds = [...new Set(asks.map((a) => a.eventId).filter(Boolean))];
  if (eventIds.length === 0) return out;
  const threadIds = [...new Set(asks.map((a) => a.threadId).filter((t): t is string => Boolean(t)))];
  const [planRead, interestsRead, servicesRead] = await Promise.all([
    readInChunks<{ event_id: string; category: string | null; service_id: string | null; requested_service_ids: string[] | null }>(eventIds, (part) =>
      admin
        .from('event_vendors')
        .select('event_id, category, service_id, requested_service_ids')
        .eq('marketplace_vendor_id', vendorProfileId)
        .is('archived_at', null)
        .in('event_id', part),
    ),
    readInChunks<AskedInterest & { thread_id: string; created_at: string | null }>(threadIds, (part) =>
      admin
        .from('thread_service_interests')
        .select('thread_id, vendor_service_id, category_key, source, status, created_at')
        .in('thread_id', part),
    ),
    admin.from('vendor_services').select('vendor_service_id, title, category').eq('vendor_profile_id', vendorProfileId),
  ]);
  const refused = planRead.error ?? interestsRead.error ?? servicesRead.error;
  if (refused) {
    logQueryError('readAskedServiceNames', refused, { vendorProfileId }, 'graceful_degrade');
    return null;
  }
  const services = ((servicesRead.data ?? []) as Array<{ vendor_service_id: string; title: string | null; category: string | null }>).map((s) => ({
    id: s.vendor_service_id,
    name: (s.title ?? '').trim() || (s.category ? displayServiceLabel(s.category) : 'Service'),
    category: s.category,
  }));
  const interestsOf = new Map<string, AskedInterest[]>();
  for (const i of [...interestsRead.rows].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))) {
    interestsOf.set(i.thread_id, [...(interestsOf.get(i.thread_id) ?? []), i]);
  }
  for (const { eventId, threadId } of asks) {
    if (out.has(eventId)) continue;
    const plan = planRead.rows.filter((r) => r.event_id === eventId);
    const interests = threadId ? (interestsOf.get(threadId) ?? []) : [];
    if (plan.length === 0 && interests.length === 0) continue;
    const { requested } = requestedServices({ plan, interests, services, labelOf: displayServiceLabel });
    const words = requested.map((s) => s.name).filter(Boolean).join(' · ');
    if (words) out.set(eventId, words);
  }
  return out;
}
