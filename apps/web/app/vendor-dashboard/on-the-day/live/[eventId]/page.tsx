import { NotYourClient } from '@/app/vendor-dashboard/clients/[eventId]/_components/not-your-client';
import { NOT_YOUR_CLIENT } from '@/lib/vendor-part-read';
import { getCurrentUser } from '@/lib/auth';
import { DAY_ONLY_LOOKS, DAY_ROLE_NOT_READ, SCANS_ARE_FOR, SCAN_ROLE_NOT_READ } from '@/lib/vendor-duties';
import { CLIENTS_CLOSED_HREF, canManageVendor, clientOfThisShop, clientsAreClosed, isEventCrewHere, readDayReach, resolveVendorRoleForProfile, shopDaysAreClosed } from '@/lib/vendor-role';
// 📷 The claim scanner opens full screen in the Papic camera's look (drawing supplier_scan_camera_2026-12-07_fable.html):
// its stylesheet rides the route, never the component (the-camera-stylesheet-rides-the-route.test.ts).
import '@/app/papic/guest/_components/papic-challenges.css';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { bookedForOf, eventTilesForBooking } from '@/lib/vendor-event-roles';
import { isCoordinatorTrade, shopCoordinatesEvent } from '@/lib/coordinator-trade';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { shopPlaceNames } from '@/lib/shop-places';
import { readShopPlaces } from '@/lib/shop-places.server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchVendorRoomEvents, fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';
import { DayReadFailed } from './_components/papic-desk-body';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchRunOfShowBlocks } from '@/app/_actions/run-of-show';
import { fetchReviewsForVendorWithCouple } from '@/lib/reviews';
import { getModule, resolveModules, type DayOfModuleId } from '@/lib/vendor-dayof-modules';
import { entryTemplateOf } from '@/lib/hub-tool-entries';
import { liveToolHref } from '@/lib/vendor-dayof-module-href';
import { readSavedDayTools } from '@/lib/vendor-dayof-config';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { resolveVendorSpecializationAccessForVendor } from '@/lib/vendor-specialization-gate.server';
import { buildDayOfFrame } from '@/lib/vendor-dayof-frame';
import { vendorDayOfFreeUntilIso, isVendorDayOfStillFree } from '@/lib/vendor-dayof-free-until';
import { LiveReviews } from '../../_components/live-reviews';
import { GuestReviewQr, IssuesLog, ShotList } from '../../_components/on-demand';
import { guestReviewQr } from '@/lib/guest-review-qr.server';
import { SpecializationSlot } from './_components/specialization-slot';
import { registeredSpecializationSets } from './_components/specialization-registry';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { EventLockedPage } from '@/app/vendor-dashboard/_components/event-locked-by-fee';
import { formatCount } from '@/lib/format-number';
import { loadMarch } from '@/app/[slug]/_lib/loaders';
import { marchSections } from '@/lib/march-sections';
import { marchWalkCount, supplierSeesMarch } from '@/lib/supplier-march';
import { MarchRead } from './_components/march-read';
import { readHubToolSuggestions } from '@/lib/hub-tool-suggestions.server';
import { entourageSheet } from '@/lib/supplier-march';
import { EventDayBody } from './_components/event-day-body';
import { StageNotesCard } from './_components/stage-notes-card';
import { readStageNotes } from '@/lib/stage-notes';
import { HubToolPanels, hubToolModules } from './_components/hub-tools/hub-tool-panels';
import { EventHubAnnounce, EventHubScanner } from './_components/event-hub-views';
import { NeedsInternetGuard } from '@/app/_components/offline-ready/needs-internet-guard';
import { eventHubViewOf } from '@/lib/event-hub-views';
import { readEventScanServices } from '@/lib/supplier-scan.server';
import { hubDayWords, hubHref } from '@/lib/hub-events';
import { readEventsYouRun } from '@/lib/events-you-run.server';
import { readMyDeskDoorParts } from '@/lib/checkin-desk.server';
import type { EventYouRun } from '@/lib/events-you-run';
import { isCoordinatorP3Enabled, fetchLatestBroadcasts } from '@/lib/coordinator-broadcasts-server';
import { deriveRunOfShow } from '@/lib/run-of-show';
import { DEFAULT_EVENT_TZ } from '@/lib/schedule';
import { programTiles } from '@/lib/day-program-tiles';
import { readOwnParts } from '@/lib/day-own-parts.server';
import { EVENT_CLOCK_COLUMNS, clockPartOpen } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';

export const metadata = { title: 'Live · Hub' };

/**
 * The launched day-of console.
 *
 * ── THE FRAME (2026-07-27) ─────────────────────────────────────────────────
 *
 * Two sections, not one flat stack: the GENERIC KIT every vendor gets, and a
 * SPECIALIZATION slot for the vendor's trade (song desk · script & cues · floor
 * command). The structure is decided by `buildDayOfFrame` in
 * `lib/vendor-dayof-frame.ts`; this page is a renderer over that model.
 *
 * To add a specialization surface you edit ONE file — the registry at
 * `_components/specialization-registry.tsx` — and add ONE line to it, pointing
 * at a component in your own new subdirectory. You do not edit this page. See
 * the registry's header for the two-step recipe.
 *
 * ── THE GATE GOVERNS THE NEW SECTION ONLY ──────────────────────────────────
 *
 * `resolveVendorSpecializationAccessForVendor` is resolved SERVER-SIDE here and
 * the entitlement is `access.unlockedSet`. It decides whether the specialization
 * section renders a desk or an upsell — and nothing else. `resolveModules` still
 * produces the generic kit exactly as it did before this frame existed, and the
 * frame passes that list through untouched on every access path. Free-during-
 * launch is active and every production vendor is on a free tier: nobody loses
 * a tool they had yesterday. Pinned by the identity tests in
 * `lib/vendor-dayof-frame.test.ts`.
 *
 * ── THE LOOK (supplier pages set two, page 8, owner-approved 21 Nov 2026) ──
 *
 * This file READS; `_components/event-day-body.tsx` DRAWS (the lab draws the
 * same body from fixtures). The Hub bar stays one row; under it the shared count
 * tiles, the obsidian FOCAL kept on `.sn-tile-dark` (a day-of clock wants to be
 * the one glare-legible thing on a venue floor, and `SupplierSavedStrip` inside
 * it draws light-on-dark), the phone's jump bar, and the tools as one list of
 * rows. On a computer the clock and the desk sit left, the tools right.
 */

export default async function VendorOnTheDayLivePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  /** `?role=` — which desk this person is running tonight. UNTRUSTED: validated
   *  against the entitlement inside `buildDayOfFrame`, never here. */
  searchParams: Promise<{ role?: string; view?: string }>;
}) {
  const { eventId } = await params;
  const { role: requestedRole, view: rawView } = await searchParams;
  const view = eventHubViewOf(rawView);
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/vendor-dashboard/on-the-day/live/${eventId}`);

  // Access resolution: the vendor owner/team-member opens their own console;
  // a GRANTED account (launcher step 3) opens the vendor's console for the one
  // event they were granted (current_vendor_dayof_grant_event_ids). We resolve
  // the effective vendor profile from whichever path the user came through.
  const ownProfile = await fetchOwnVendorProfile(supabase, user.id);
  // The page only needs the id + services from the profile — a minimal shape so
  // the grantee path (admin-loaded partial row) is assignable too.
  let profile: { vendor_profile_id: string; services: string[]; business_name?: string | null; business_slug?: string | null } | null = ownProfile;
  // 🧾 A6-22 (final check 25 Nov): the bookings read's `complete` is kept — "not booked today" is decided only on a read
  // that reached its end; one that did not is said (`DayReadFailed`), never the Hub's "opens on <date>".
  const ownRoom = ownProfile
    ? await fetchVendorRoomEventsDetailed(supabase, ownProfile.vendor_profile_id).catch(() => null)
    : null;
  let booking = ownRoom?.events.find((b) => b.eventId === eventId) ?? null;
  const ownRoomUnread = Boolean(ownProfile) && (ownRoom === null || !ownRoom.complete);
  // Which client can READ this vendor's profile row. The owner path reads under
  // their own RLS; the grantee path is already authorised by the grant and uses
  // the admin client (as the profile load below does), so the subscription read
  // behind the specialization gate resolves for grantees too instead of silently
  // degrading a paying vendor's crew to the generic kit.
  let profileClient: SupabaseClient = supabase;

  if (!booking) {
    // Not the owner (or not booked under their own profile) — check for a grant.
    const { data: grants, error: grantsError } = await supabase.rpc('current_vendor_dayof_grant_event_ids');
    // A6-22: a refused grant read is not "you have no shop" — said, not the shop-papers page.
    if (grantsError) {
      logQueryError('vendorDayConsole.crewGrants', grantsError, { eventId }, 'graceful_degrade');
      return <DayReadFailed eventId={eventId} />;
    }
    const grantedEvents = new Set((grants as string[] | null) ?? []);
    if (grantedEvents.has(eventId)) {
      // Resolve the granting vendor + booking via the admin client (the grant is
      // the authorization). One grantee → one vendor per event in practice.
      const admin = createAdminClient();
      const { data: grantRow, error: grantRowError } = await admin
        .from('vendor_event_access_grants')
        .select('vendor_profile_id')
        .eq('event_id', eventId)
        .eq('grantee_user_id', user.id)
        .is('revoked_at', null)
        .limit(1)
        .maybeSingle();
      // A refused read of the grant (or of the granting shop) is not "you have no shop": said, with Try again.
      if (grantRowError) {
        logQueryError('vendorDayConsole.grantRow', grantRowError, { eventId }, 'graceful_degrade');
        return <DayReadFailed eventId={eventId} />;
      }
      const vpid = (grantRow as { vendor_profile_id: string } | null)?.vendor_profile_id ?? null;
      if (vpid) {
        const { data: vp, error: vpError } = await admin
          .from('vendor_profiles')
          .select('vendor_profile_id, business_name, business_slug, services')
          .eq('vendor_profile_id', vpid)
          .maybeSingle();
        if (vpError) {
          logQueryError('vendorDayConsole.grantingShop', vpError, { eventId }, 'graceful_degrade');
          return <DayReadFailed eventId={eventId} />;
        }
        if (vp) {
          profile = vp as { vendor_profile_id: string; services: string[] };
          profileClient = admin;
          booking =
            (await fetchVendorRoomEvents(admin, vpid)).find((b) => b.eventId === eventId) ?? null;
        }
      }
    }
  }

  if (!profile) redirect('/vendor-dashboard/profile#docs');

  // Marketing has no event days: only somebody who also runs this event for the hosts keeps its Hub.
  if (await shopDaysAreClosed(supabase, user.id, profile.vendor_profile_id)) {
    const runs = await readEventsYouRun(supabase, user.id).catch(() => null);
    if (!runs || !runs.measured) return <DayReadFailed eventId={eventId} />;
    if (!runs.events.some((e) => e.eventId === eventId)) redirect(CLIENTS_CLOSED_HREF);
  }

  // 🔑 Their own shop's event is asked of that shop before anything of it is read. Somebody let in for this one day by
  // another shop came through that shop's permission above. Event Crew read on the Hub who switches the day on.
  if (profile === ownProfile) {
    const door = await clientOfThisShop(supabase, user.id, profile.vendor_profile_id, eventId);
    if (door === 'unread') return <DayReadFailed eventId={eventId} />;
    if (door === 'not_theirs' && !(await isEventCrewHere(supabase, user.id, profile.vendor_profile_id))) {
      return <NotYourClient eventId={eventId} vendorProfileId={profile.vendor_profile_id} />;
    }
  }

  if (!booking && ownRoomUnread) return <DayReadFailed eventId={eventId} />;

  // 🕰 THE DAY ON THE ONE CLOCK (B1, 9 Dec 2026). The console — the Scanner with it — is open exactly while the event's
  // The Day is (`clockPartOpen(…, 'supplier_today')`, lib/event-clock.ts): 06:00 on the day to 06:00 the morning after
  // the LAST day, venue time. It used to compare the booked date with a midnight-Manila "today", so a reception past
  // 00:00 lost its scanner mid-party while the guests' Hub kept The Day, and day 2 of a two-day event never opened.
  // F-W1-76 (walk 13 Nov 2026): closed, it goes back to the Hub ON THIS EVENT, which says when the live page opens.
  const notYet = `/vendor-dashboard/on-the-day?event=${encodeURIComponent(eventId)}&live=not-yet`;
  if (!booking) redirect(notYet);
  // The booking above is the proof (own room or grant), so the clock's columns are read with the service role, for
  // this one event. A refused read is said (`DayReadFailed`, Try again) — never "not yet".
  const { data: clockRow, error: clockError } = await createAdminClient()
    .from('events')
    .select(EVENT_CLOCK_COLUMNS)
    .eq('event_id', eventId)
    .maybeSingle();
  if (clockError) {
    logQueryError('vendorDayConsole.eventClock', clockError, { eventId }, 'graceful_degrade');
    return <DayReadFailed eventId={eventId} />;
  }
  if (!clockRow || !clockPartOpen(eventClockOf(clockRow), 'supplier_today')) redirect(notYet);

  // Q7 (owner 2026-09-11) — the day-of tools' dated end. Unset by default (the
  // public-launch date is not decided yet), so this never fires today. Once
  // set and past, the launcher page (not this one) renders the ended state
  // with the upgrade copy, so it lives in exactly one place.
  if (!isVendorDayOfStillFree(vendorDayOfFreeUntilIso(), Date.now())) {
    redirect(`/vendor-dashboard/on-the-day?event=${encodeURIComponent(eventId)}`);
  }

  // ── THE BOOKING FEE UNLOCKS THE EVENT (owner, 2026-09-20) ────────────────
  // Item 4 of the ruling — "the event hub access". The console is the day-of
  // room itself, so it is gated WHOLE rather than field-by-field.
  //
  // ⚠ THE GATE IS ON THE SHOP, NOT ON THE CALLER. The grantee path above
  // resolved `profile` to the GRANTING shop, so a crew member is locked by the
  // shop's unpaid fee and unlocked by its settled one — a crew member has no
  // fee of their own and must never be asked to pay one.
  //
  // Flag OFF ⇒ 'unlocked' for everyone and this is a no-op.
  const feeGate = await resolveEventFeeGate(profile.vendor_profile_id, eventId);
  if (feeGate.stage !== 'unlocked') {
    return (
      <EventLockedPage
        eventId={eventId}
        gate={feeGate}
        threadId={booking.threadId}
        backHref="/vendor-dashboard/on-the-day"
        backLabel="Back to the Hub"
      />
    );
  }

  // Brief (couple / pax / booked tiles), run-of-show, override, reviews.
  const { data: briefData, error: briefError } = await supabase.rpc('get_vendor_event_brief', {
    p_event_id: eventId,
  });
  // The brief carries the couple, the headcount and the booked tiles: refused, the day's console would draw a
  // headcount and a tile set it never read. Said, with Try again — never a quiet zero.
  if (briefError?.message === NOT_YOUR_CLIENT) return <NotYourClient eventId={eventId} vendorProfileId={profile.vendor_profile_id} />;
  if (briefError) {
    logQueryError('vendorDayConsole.brief', briefError, { eventId }, 'graceful_degrade');
    return <DayReadFailed eventId={eventId} />;
  }
  const brief = briefData as
    | {
        event: { display_name: string | null; venue_name: string | null };
        booked_categories: string[];
        pax: { invited: number; attending: number };
      }
    | null;

  const [blocksRaw, savedTools, reviews, stageNotes, ownParts] = await Promise.all([
    fetchRunOfShowBlocks(eventId),
    // What the shop switched on for this event, for everybody who works it: the row itself opens only to the owner and Shop
    // Managers, and the booking above is the proof. Under their own session the crew got the default tools instead.
    readSavedDayTools(createAdminClient(), profile.vendor_profile_id, eventId),
    fetchReviewsForVendorWithCouple(supabase, profile.vendor_profile_id, { limit: 20 }),
    // The reader's own session: the table's rule names the shop, and only its people who hold this client.
    readStageNotes(supabase, eventId, profile.vendor_profile_id),
    // Which moments name this shop: ids only, for the program above.
    readOwnParts(createAdminClient(), eventId, profile.vendor_profile_id),
  ]);
  /* 🔒 THE COUPLE'S PROGRAM IS READ OR SAID UNREAD (supplier pages set two, page 8, 21 Nov 2026: "The couple’s program
     could not be read"). `fetchRunOfShowBlocks` answers `null` for a refused read and `[]` for a program with no moment
     in it — until now both became `[]` here, so the now/next tiles read "—" and the clock read as if nothing was on.
     The measured flag rides to the body, which draws the warn note in place of everything that reads the program. */
  // The shop's own list couldn't be read: the starting tools stand in, and the page says so.
  const override = savedTools.state === 'saved' ? savedTools.ids : null;
  const programUnread = blocksRaw === null;
  const blocks = blocksRaw ?? [];

  // WHICH ROLES THEY WERE BOOKED FOR — read from what they were booked to DO,
  // not only the booking row's single summary category (owner, 2026-08-01).
  //
  // ⚠ VIA A SECURITY DEFINER RPC, NOT A DIRECT READ. A marketplace vendor
  // CANNOT read their own `event_vendors` row under RLS — verified in prod as
  // the vendor's own identity — so `requested_service_ids` is invisible to
  // them and a direct read returns an empty list with NO ERROR. That is the
  // same reason `booked_categories` comes from `get_vendor_event_brief`, which
  // is SECURITY DEFINER for exactly this.
  //
  // Best-effort and UNION-only: if this returns nothing (no booking, no
  // services authored, a failure), the answer is exactly the summary category —
  // the behaviour that shipped before any of this.
  const { data: bookedSvcCats, error: bookedSvcCatsError } = await supabase.rpc(
    'get_vendor_booked_service_categories',
    { p_event_id: eventId },
  );
  // Best-effort by design (above): refused, the tiles fall back to the summary category, which states no absence.
  if (bookedSvcCatsError) logQueryError('vendorDayConsole.bookedServiceCategories', bookedSvcCatsError, { eventId }, 'graceful_degrade');
  const bookedServiceCategories = Array.isArray(bookedSvcCats)
    ? (bookedSvcCats as unknown[]).filter((c): c is string => typeof c === 'string')
    : [];

  const eventTiles = eventTilesForBooking({
    bookedCategories: brief?.booked_categories ?? null,
    bookedServiceCategories,
  });
  /* 🚶 THE BAND AND THE COORDINATOR SEE THE WEDDING MARCH, read-only (owner, tracker 2026-10-23: YES). Asked of
     what they were booked FOR on this event — the same two lists the tiles are built from — never of the shop's
     whole service list. Read with the admin client because `march_walks` RLS admits only the couple and their
     moderators; this page has already proved the booking (or the day-of grant) above, and the read is scoped to
     this `eventId`. The SAME loader the couple's march maker reads (`loadMarch` → `marchSections`), as applied. */
  const seesMarch = supplierSeesMarch([...(brief?.booked_categories ?? []), ...bookedServiceCategories]);
  // 🧰 Read beside the march: Admin › Categories › Hub tools for this booking — which hub tools start ON (a suggestion,
  // never a gate; `readHubToolSuggestions`).
  const [march, hubSuggestions] = await Promise.all([
    seesMarch ? loadMarch(createAdminClient(), eventId) : Promise.resolve(null),
    readHubToolSuggestions(supabase, eventTiles),
  ]);
  const marchShown = march ? (march.unread ? [] : marchSections(march.walking)) : [];

  const modules = resolveModules(profile.services, eventTiles, override, hubSuggestions).filter((m) => m.enabled);
  const has = (id: DayOfModuleId) => modules.some((m) => m.id === id);

  // THE SPECIALIZATION GATE — server-side, on the vendor's live subscription
  // row. Governs the specialization section below and nothing above it.
  const bookedFor = bookedForOf({ categories: brief?.booked_categories ?? 'unread', serviceCategories: bookedSvcCatsError ? 'unread' : bookedServiceCategories });
  // 🧭 The floor opens where the database says this booking is the coordinator's: the same answer its writes get.
  const coordinator = isCoordinatorTrade(profile.services)
    ? await shopCoordinatesEvent(createAdminClient(), { eventId, vendorProfileId: profile.vendor_profile_id })
    : false;
  const access = await resolveVendorSpecializationAccessForVendor(
    profileClient,
    profile.vendor_profile_id,
    {
      services: profile.services,
      booked: bookedFor === 'unread' ? bookedFor : { ...bookedFor, coordinator },
    },
  );
  const frame = buildDayOfFrame({
    access,
    genericModuleIds: modules.map((m) => m.id),
    registeredSets: registeredSpecializationSets(),
    // A supplier can be two trades at one wedding; which one they are RUNNING
    // is a fact about the person on the floor tonight. The builder validates
    // this against `unlockedSets` and ignores anything they do not hold.
    activeSet: requestedRole ?? null,
  });

  /* 👥 The Entourage hub tool — the couple's own entourage, from the SAME read the march uses. Reuses the march's
     read when this booking already made it; else reads it (admin client, this already-proved booking, this eventId). */
  const entourageMarch = has('entourage') ? (march ?? (await loadMarch(createAdminClient(), eventId))) : null;
  const entourage = entourageMarch && !entourageMarch.unread ? entourageSheet(entourageMarch.walking, entourageMarch.out) : null;

  const coupleName = brief?.event.display_name ?? booking.eventName ?? 'Your event';
  const places = await readShopPlaces(eventId, { booked: true, gate: feeGate, brief });
  const place = (places ? shopPlaceNames(places) : brief?.event.venue_name) ?? null;
  const invited = brief?.pax.invited ?? 0;
  const attending = brief?.pax.attending ?? 0;

  // Quick-link tiles for enabled modules that route to their own surface. The
  // counsel-gated Papic capture tool only appears when its Data Privacy control
  // is approved; otherwise it stays dark (the module card shows "Needs setup").
  const papicEnabled = await isVendorPapicCaptureEnabled();
  // A role without clients, or somebody let in for the day only, has no client pages: no row or chat door leads there.
  const clientsClosed = await clientsAreClosed(supabase, user.id, profile.vendor_profile_id);
  const ownShop = ownProfile?.vendor_profile_id === profile.vendor_profile_id;
  const clientPages = !clientsClosed && ownShop;
  // Who may change the day's lists (`readDayReach`). Somebody let in for the day only has no seat to ask about.
  const dayPart = ownShop ? await readDayReach(supabase, user.id, profile.vendor_profile_id, eventId) : 'day';
  const look = dayPart === null || dayPart === 'unread';
  const reviewQr = has('review_qr') ? await guestReviewQr(profile.business_slug, eventId) : null;
  const workOnly = (id: string) => id === 'vendor_papic' || id === 'delivery_handover';
  const linkModules = modules
    .map((m) => ({ mod: m, href: liveToolHref(m.id, eventId, clientPages) }))
    .filter(
      (x): x is { mod: (typeof modules)[number]; href: string } =>
        x.href != null && !(x.mod.id === 'vendor_papic' && !papicEnabled) &&
        // Handing over and taking photos are work: not drawn for somebody who only looks.
        !(look && workOnly(x.mod.id)),
    );

  // ── THE v13 EVENT HUB ROW (owner "Approved." 2026-10-29; prototype `renderEventHub`) ────────────────────────
  // ‹ Exit · "Event Hub · <event> ▾" (The Day · Scanner · Announce) · 💬 · ⓘ, then Now · Next · Coming. Now/Next are
  // the run of show's own derivation; Coming is the RSVP headcount (a supplier cannot read arrivals yet — said, not
  // invented). "Events you run" (the Hub's read, cache()d) says whether this person coordinates THIS event: the
  // Check-in desk and Announce are theirs only then.
  const [{ events: runEvents }, announceOn, deskDoorParts] = await Promise.all([
    readEventsYouRun(supabase, user.id).catch(() => ({ events: [] as EventYouRun[], measured: false })),
    isCoordinatorP3Enabled().catch(() => false),
    // 🛂 The supplier the hosts picked for the Check-in desk's door (owner 16 Nov) — their way in, beside the coordinator's.
    readMyDeskDoorParts(eventId, user.id).catch(() => null),
  ]);
  const run = runEvents.find((e) => e.eventId === eventId) ?? null;
  const tiles = programTiles(deriveRunOfShow(blocks, new Date(), DEFAULT_EVENT_TZ));
  const dayWords = hubDayWords(booking.bookedDate);
  const counts = [
    { key: 'now', ...tiles.now, href: '#schedule', hot: true },
    { key: 'next', ...tiles.next, href: '#schedule' },
    { key: 'coming', value: brief ? `${formatCount(attending)}/${formatCount(invited)}` : '—', word: brief ? 'coming (RSVP)' : 'couldn’t load' },
  ];
  const recent =
    view === 'announce' && run?.canAnnounce && announceOn ? await fetchLatestBroadcasts(supabase, eventId) : null;
  // 🎟 The claim scanner's services (booked here, scanner ON) — asked only on the Scanner view; the database decides.
  // Turning a scanner on is the shop's page work: somebody whose role has no shop page reads who does it.
  const maySetUpAScanner = view === 'scanner' && profile
    ? resolveVendorRoleForProfile(supabase, user.id, profile.vendor_profile_id).then((r) => canManageVendor(r)).catch(() => false)
    : false;
  const scanServices = view === 'scanner' && !look ? await readEventScanServices(supabase, eventId) : [];

  return (
    <EventDayBody
      toolsUnread={savedTools.state === 'unread'}
      noTools={modules.length === 0}
      workToolsOnly={look && modules.length > 0 && modules.every((m) => workOnly(m.id))}
      eventId={eventId}
      view={view}
      bar={{
        eventId,
        name: coupleName,
        dayWords,
        view,
        exitHref: hubHref(eventId),
        chatHref: booking.threadId && !clientsClosed ? supplierChatHref(eventId, booking.threadId) : null,
        about: [place, brief ? `${formatCount(attending)} of ${formatCount(invited)} guests coming` : null, 'Your tools for the day — only this event.'].filter(Boolean).join(' · '),
      }}
      notes={<StageNotesCard eventId={eventId} notes={stageNotes} />}
      lookLine={look ? (dayPart === 'unread' ? DAY_ROLE_NOT_READ : DAY_ONLY_LOOKS) : null}
      counts={counts}
      programUnread={programUnread}
      focal={{ coupleName, place, viewer: user.id, eventDate: booking.bookedDate, checkin: run != null || (deskDoorParts?.length ?? 0) > 0 }}
      blocks={blocks}
      ownParts={ownParts}
      nav={frame.nav}
      genericDomId={frame.genericDomId}
      showRunOfShow={has('run_of_show')}
      // 🚶 The Wedding March, read-only — the band and the coordinator only; nothing drawn when nobody walks.
      march={march && (march.unread || marchWalkCount(marchShown) > 0) ? <MarchRead sections={marchShown} unread={march.unread === true} /> : null}
      headcount={has('pax_headcount') ? (brief ? { attending, invited } : 'unread') : null}
      // Enabled-module quick links — one row each; the whole row opens.
      tools={linkModules.map(({ mod, href }) => ({ id: mod.id, label: mod.label, blurb: mod.blurb, href }))}
      // 🧰 The hub tools switched on for this booking (DECISION_LOG 2026-11-23: Tech rider · Personalisation list · Dietary
      // & allergies · Quantity vs guests · Set list · Queue counter · Entourage · Paperwork checklist · Load-in & venue
      // access · Delivery & drop-off), drawn inline by their templates; every row they keep is in ONE home,
      // `vendor_hub_tool_entries`. Set list steps aside when the Song Desk is this person's desk tonight: its sets panel
      // is already on it.
      hubTools={
        <HubToolPanels
          eventId={eventId}
          vendorProfileId={profile.vendor_profile_id}
          modules={hubToolModules(modules.map((m) => m.id)).filter(
            // The rows a tool keeps are the shop's own: somebody let in for the day only reads none of them.
            (id) => (ownShop || entryTemplateOf(getModule(id).hubTool ?? '') === null) && !(id === 'set_list' && frame.specialization?.set === 'song_desk' && frame.specialization.state === 'ready'),
          )}
          attending={brief ? attending : null}
          entourage={entourage}
          look={look}
        />
      }
      // The shop's own notes of what comes up, drawn here: it lives on this phone, or in the shared inbox where that is on.
      issues={has('issues_log') ? <IssuesLog eventId={eventId} look={look} /> : null}
      // The shot list is the shop's own (its saves ask for a seat there), so somebody let in for the day only has none.
      shotListCard={has('shot_list') && ownShop ? <ShotList eventId={eventId} eventName={coupleName} look={look} /> : null}
      reviewQr={
        reviewQr ? (
          <>
            <h2 className="sn-sec">Instant reviews from guests</h2>
            <GuestReviewQr {...reviewQr} businessName={profile.business_name ?? ''} />
          </>
        ) : null
      }
      reviews={has('live_reviews') ? <LiveReviews vendorProfileId={profile.vendor_profile_id} initial={reviews} /> : null}
      // ── THE SPECIALIZATION SLOT — the only gated section on this page ───
      desk={
        frame.specialization ? (
          <SpecializationSlot
            model={frame}
            eventId={eventId}
            vendorProfileId={profile.vendor_profile_id}
            coupleName={coupleName}
            // Already read above for the floor clock + run-of-show header — passed down rather than re-queried.
            blocks={blocks}
            bookedCategories={brief?.booked_categories ?? null}
            look={look}
          />
        ) : frame.deskNote ? (
          <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]" data-desk-note="">{frame.deskNote}</p>
        ) : null
      }
      otherView={
        view === 'scanner' ? (
          <>
            {/* 📶 R15 — Ready, New shot and Done grey to "Needs internet" with no signal; scans themselves are kept. */}
            <NeedsInternetGuard />
            <EventHubScanner eventId={eventId} viewer={user.id} run={run} floorIsYours={frame.specialization?.set === 'floor_command'} maySetUp={await maySetUpAScanner} scan={scanServices} closedLine={look ? (dayPart === 'unread' ? SCAN_ROLE_NOT_READ : SCANS_ARE_FOR) : null} deskDoorParts={deskDoorParts ?? []} />
          </>
        ) : view === 'announce' ? (
          <EventHubAnnounce eventId={eventId} run={run} enabled={announceOn} recent={recent} />
        ) : null
      }
    />
  );
}
