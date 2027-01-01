import { getCurrentUser } from '@/lib/auth';
import { ReadFailedNote } from '../../_components/set-two/read-failed';
import Link from 'next/link';
import { loadRequestTree } from '@/lib/service-requests.server';
import { TellUsHost } from '../requests/_components/tell-us-host';
import { notFound, redirect } from 'next/navigation';
import { RotateCw } from 'lucide-react';
import { BackWhenNotRisen } from '../../_components/back-when-not-risen';
import { BackButton } from '@/app/_components/back-button';
import { routes } from '@/lib/routes';
import { ErrorState } from '@/app/_components/states/error-state';
import { ActionButton } from '@/components/action-button';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { CanvasMaker } from '../_components/canvas-maker';
import { RefinementsEditor } from '../_components/refinements-editor';
import { CardRecordSection } from '@/app/_components/card-record-section';
import { cardRecordEnabled } from '@/lib/card-record-flag';
import { cardRecordHasSomethingToSayToTheShop, readCardBookedCount, readOneCardRecord } from '@/lib/service-card-record';
import { CardPortfolioSection } from '@/app/_components/card-portfolio-section';
import { cardPortfolioAlbums } from '@/lib/card-portfolio-albums.server';
import { readAlbumTags } from '@/lib/inspiration-tags.server';
import { portfolioSummary, toAlbumViews, workAlbumAnchor } from '@/lib/card-portfolio-albums';
import { loadCardForEdit, loadKindDetails, loadMakerContext } from '@/lib/service-card-maker.server';
import { loadCardMakerLibrary } from '@/lib/card-maker-library.server';
import { canonicalServiceForVendorCategory } from '@/lib/service-customization-draft';
import { HallsUsesPick } from '../_components/halls-uses-pick';
import { AddFirstSpace } from '../../spaces/_components/add-first-space';
import { SUPPLIER_FLOOR_PLAN_MIN_TIER } from '@/lib/seat-plan-engine';
import { isTierAtLeast } from '@/lib/vendor-tier-caps';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { createAdminClient } from '@/lib/supabase/admin';
import { BOOKINGS_UNREAD, cardEditLockOf, deleteWarningLines, openBookingsRefusal, readCardBookings } from '@/lib/service-open-bookings';
import { setServiceHalls } from '../../calendar/actions';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Your service' };

/**
 * /vendor-dashboard/services/[serviceId] — AN EXISTING CARD, IN THE SAME MAKER (the edit sheet; the simpler supplier
 * dashboard, step 3, 2026-10-14). A service row on Shop opens this: the card on top, the status line, the first
 * questions, every other field under More settings, and ONE Save (owner 2026-10-08 Q3) — the name editable (Q2), the
 * Live switch, Start another from this, Delete.
 *
 * Saves through `commitVendorService` with the card's id (the one write path), never through a per-field Save. Every
 * list the save replaces is read with its error checked (`loadCardForEdit`); an unread list blocks Save.
 */
export default async function EditServiceCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const shut = await shopPageLock('Service card');
  if (shut) return shut;

  const { serviceId } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const card = await loadCardForEdit(supabase, profile.vendor_profile_id, serviceId);
  if (card === 'unread') {
    // A refused read is not a deleted card: say it could not be loaded, with one Try again (final check A5-G3-01).
    return (
      <div className="mx-auto w-full tab:max-w-5xl px-4 pb-8 pt-4 sm:px-6" data-card-read="failed">
        <h1 className="sr-only">Your service</h1>
        <ErrorState
          title="Couldn’t load this card"
          broke="We couldn’t read this service card just now."
          survived="The card is still there — nothing was changed."
          todo="Try again in a moment."
          actions={
            <ActionButton
              tone="brand"
              main
              icon={<RotateCw aria-hidden className="h-4 w-4" strokeWidth={1.9} />}
              label="Try again"
              href={routes.vendorDashboard.serviceCard(serviceId)}
            />
          }
        />
      </div>
    );
  }
  if (!card) notFound();

  // 🏛 A VENUE'S HALLS (owner 2026-10-14, step 2): "Uses" — which halls this card books. Moved here from the retired
  // inline editor (step 3) by the supplier batch. Read only for a venue card — every other card pays nothing.
  const sellsVenue = card.category === 'venue' || card.category === 'religious_venue';
  // 🔒 "Couples who already booked keep their price" (Build 5 Lane C) — said on the price row of a card couples booked.
  // Its own read, so a refused read (null) is never taken for "nobody booked" (0).
  // 🔒 The delete sheet's open bookings (owner 10 Nov on PR #7464) — the card is proved this shop's own just above
  // (`loadCardForEdit`), so the admin read names only its own couples' events.
  // 🃏📸 ONE ALBUM, TWO PLACES (DECISION_LOG 2026-10-08, frames 71–78) rides the card-record flag: OFF → the Record and
  // Portfolio folds read and say exactly what they did before; ON → the record (or its refusal) and this card's albums.
  const recordOn = cardRecordEnabled();
  const [ctx, details, records, hallsRes, bookedNow, cardBookings, albums, library, tierRes, requestTree] = await Promise.all([
    loadMakerContext(supabase, profile.vendor_profile_id, { fixedCategory: card.category, withKindList: false }),
    loadKindDetails(supabase, profile.vendor_profile_id, card.category),
    // 🃏 Flag ON: a refused record read is SAID (frame 75), never folded into "nobody booked it". Flag OFF: not read.
    recordOn ? readOneCardRecord(supabase, serviceId).catch(() => null) : Promise.resolve(undefined),
    sellsVenue
      ? supabase
          .from('vendor_schedule_pools')
          .select('pool_id, pool_label, calendar_name, vendor_service_halls(vendor_service_id)')
          .eq('vendor_profile_id', profile.vendor_profile_id)
          .eq('is_hall', true)
          .or(SCHEDULE_OR_HALL_POOLS)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .then(
            (r) => {
              if (r.error) console.error('[supabase-error] service card halls read', r.error);
              return r;
            },
            (err: unknown) => ({ data: null, error: err }),
          )
      : Promise.resolve({ data: [], error: null }),
    readCardBookedCount(supabase, serviceId),
    readCardBookings(createAdminClient(), [serviceId]),
    // The card is proved this shop's own just above (`loadCardForEdit`).
    recordOn
      ? cardPortfolioAlbums(createAdminClient(), { vendorProfileId: profile.vendor_profile_id, serviceId }).catch(() => null)
      : Promise.resolve(undefined),
    // 📚 Card Maker HYBRID part 2 — saved pay plans, the shop's other cards, Setnayan's starting lists for this service.
    loadCardMakerLibrary(supabase, profile.vendor_profile_id, canonicalServiceForVendorCategory(card.category)),
    // 🏛 "Add the first" opens the Spaces sheet, whose names are Pro and up — its tier in the same batch (venue only).
    sellsVenue
      ? supabase.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle()
      : Promise.resolve({ data: null }),
    // ‹ "Tell us what you do" opens in place inside the maker (final check B9).
    loadRequestTree(),
  ]);
  // 🏷 Frame 6 (DECISION_LOG 2026-11-14): which inspirations each album's photos are in — the shop proved just above.
  const albumTags = albums
    ? await readAlbumTags(
        createAdminClient(),
        profile.vendor_profile_id,
        albums.flatMap((a) => a.photos.filter((ph) => ph.from === 'files').map((ph) => ph.key.slice('files:'.length))),
      )
    : null;
  const thisCardBookings = cardBookings?.get(serviceId) ?? null;
  const deleteGate = {
    refusal: thisCardBookings ? openBookingsRefusal(thisCardBookings.open) : BOOKINGS_UNREAD,
    lines: deleteWarningLines(thisCardBookings?.picked ?? 0),
  };
  // V-6 (supplier audit 2026-11-17): a refused halls read made the venue's "Uses" row vanish — said instead.
  const hallsUnread = Boolean((hallsRes as { error?: unknown }).error);
  const hallRows = ((hallsRes as { data: unknown }).data ?? []) as {
    pool_id: string;
    pool_label: string;
    calendar_name: string | null;
    vendor_service_halls: { vendor_service_id: string }[] | null;
  }[];
  const venueHalls = hallRows.map((h) => ({ poolId: h.pool_id, name: h.calendar_name?.trim() || h.pool_label || 'Hall' }));
  const hallUses = hallRows
    .filter((h) => (h.vendor_service_halls ?? []).some((l) => l.vendor_service_id === serviceId))
    .map((h) => h.pool_id);
  const record = records?.record ?? null;
  const here = `/vendor-dashboard/services/${serviceId}`;
  const ownPhotos = [card.initial.coverPhotoR2Key, ...card.initial.showcasePhotoR2Keys]
    .map((k) => (k ? card.initial.mediaDisplayUrls[k] : undefined))
    .filter((u): u is string => typeof u === 'string' && u.length > 0);
  const recordSlot =
    records === null ? (
      <CardRecordUnread retryHref={here} />
    ) : cardRecordHasSomethingToSayToTheShop(record) ? (
      <CardRecordSection record={record} variant="vendor" />
    ) : null;
  const kindName = ctx.kindLabel(card.category);

  return (
    // No page title: the maker's surface carries the card's name (makers prototype 7 Nov 2026 § 3).
    <div className="mx-auto w-full tab:max-w-5xl px-4 pb-8 pt-4 sm:px-6">
      {/* ‹ only on the whole page: risen over Shop, ✕ is the way out (final check B8). */}
      <BackWhenNotRisen>
      <div className="mb-2 flex min-h-11 items-center gap-2">
        <BackButton /* 🏷 ‹ Service cards — the cards' home (five tabs, owner 1 Dec 2026; `lib/page-home.ts`) */ route="/vendor-dashboard/services/[serviceId]" variant="tool" inPlace />
      </div>
      </BackWhenNotRisen>
      <TellUsHost groups={requestTree?.groups ?? null} retry={`/vendor-dashboard/services/${serviceId}`}>
      <CanvasMaker
        library={library}
        categoryValue={card.category}
        categoryLabel={kindName}
        categoryPath={ctx.kindPath(card.category)}
        otherCategories={ctx.otherCategories}
        coverages={ctx.coverages}
        vendorProfileId={profile.vendor_profile_id}
        claimToken={null}
        eventTypeOptions={ctx.eventTypeOptions}
        faithOptions={ctx.faithOptions}
        coverageAudience={ctx.coverageAudience}
        coverageAllowed={ctx.coverageAllowed}
        shopName={profile.business_name ?? ''}
        supplierType={ctx.supplierType}
        folderOfKind={ctx.folderOfKind}
        coverageAsk={{}}
        schedules={ctx.schedules}
        scheduleOfKind={ctx.scheduleOfKind}
        branches={ctx.branches}
        giftPacks={ctx.giftPacks}
        giftFree={ctx.giftFree}
        bookingsPerDate={ctx.bookingsPerDate}
        availabilityOf={ctx.availabilityOf}
        avTemplates={ctx.avTemplates}
        checkRules={ctx.checkRules}
        detailsKind={details ? card.category : null}
        detailsSlot={
          details ? (
            <RefinementsEditor canonicalService={card.category} refinements={details.refinements} initial={details.values} leafLabel={kindName} bare />
          ) : null
        }
        recordSlot={recordSlot}
        portfolioSlot={
          albums === undefined ? null : (
            <CardPortfolioSection
              work={albums ? toAlbumViews(albums, { href: (id) => `/vendor-dashboard/services/their-work#${workAlbumAnchor(id)}`, tags: albumTags }) : null}
              own={ownPhotos}
              variant="vendor"
              retryHref={here}
            />
          )
        }
        portfolioLine={albums === undefined ? null : portfolioSummary(albums)}
        initial={card.initial}
        editing={card.editing}
        bookedNow={bookedNow}
        deleteGate={deleteGate}
        editLock={cardEditLockOf(thisCardBookings)}
        unread={card.unread}
        errorLine={typeof error === 'string' && error.length > 0 ? error : null}
        returnTo={`/vendor-dashboard/services/${serviceId}`}
      />
      </TellUsHost>
      {/* Its own form, OUTSIDE the card form (a nested form would never post). */}
      {hallsUnread ? (
        <p role="status" className="text-sm font-medium" style={{ color: 'rgb(var(--color-warn))' }} data-card-halls-unread="">
          Couldn&rsquo;t load which halls this card uses. Refresh in a moment to try again.
        </p>
      ) : venueHalls.length > 0 ? (
        <HallsUsesPick serviceId={serviceId} halls={venueHalls} uses={hallUses} action={setServiceHalls} />
      ) : sellsVenue && ('error' in tierRes ? Boolean(tierRes.error) || !tierRes.data : false) && vendorPaywallApplies(false) ? (
        // 🪪 A refused plan read is SAID (final check A5-G3-02), never the Pro lock and its upgrade door to a payer.
        <ReadFailedNote mark="card-first-space-plan">We couldn&rsquo;t load your plan right now.</ReadFailedNote>
      ) : sellsVenue ? (
        // 🏛 No hall yet: "add the first" (drawing screen 8) — the way into Spaces for a new venue.
        <AddFirstSpace
          today={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}
          // A refused tier read never reaches here (said above); the server still refuses below Pro.
          proOpen={!vendorPaywallApplies(isTierAtLeast((tierRes.data as { tier_state?: string | null } | null)?.tier_state ?? null, SUPPLIER_FLOOR_PLAN_MIN_TIER))}
          firstHall={
            profile.venue_width_m != null || profile.capacity_max != null
              ? {
                  widthM: profile.venue_width_m != null ? Number(profile.venue_width_m) : null,
                  lengthM: profile.venue_length_m != null ? Number(profile.venue_length_m) : null,
                  seated: profile.capacity_max ?? null,
                }
              : null
          }
        />
      ) : null}
    </div>
  );
}

/** Frame 75: a refused record read, said in the Record row's own place — never drawn as an empty record. */
function CardRecordUnread({ retryHref }: { retryHref: string }) {
  return (
    <p className="flex min-h-11 items-center justify-between gap-3 text-[14px] text-ink/75" role="status" data-card-record="unread">
      <span>Couldn’t load this card’s record</span>
      <Link href={retryHref} className="sn-press inline-flex min-h-11 items-center font-medium text-sn-accent">
        Retry
      </Link>
    </p>
  );
}
