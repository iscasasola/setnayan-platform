import { WhoMakesACard } from '../_components/who-makes-a-card';
import { canManageVendor, readVendorStanding } from '@/lib/vendor-role';
import { getCurrentUser } from '@/lib/auth';
import { BackButton } from '@/app/_components/back-button';
import { loadRequestTree } from '@/lib/service-requests.server';
import { TellUsHost } from '../../requests/_components/tell-us-host';
import { BackWhenNotRisen } from '../../../_components/back-when-not-risen';
import { notFound, redirect } from 'next/navigation';
import { Heart } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { VENDOR_CATEGORIES, type VendorCategory } from '@/lib/vendors';
import { resolveClaimContextForService } from '@/lib/vendor-claim-link.server';
import { buildCanvasInitialFromCoupleCard } from '@/lib/vendor-card-from-couple';
import { createAdminClient } from '@/lib/supabase/admin';
import { getGiftLimitPct } from '@/lib/gift-limit-settings.server';
import { ServiceWizard } from '../../_components/service-wizard';
import { CanvasMaker } from '../../_components/canvas-maker';
import { getCoverageTaxonomy } from '@/lib/vendor-coverages';
import { loadKindDetails, loadMakerContext } from '@/lib/service-card-maker.server';
import { loadCardMakerLibrary } from '@/lib/card-maker-library.server';
import { canonicalServiceForVendorCategory } from '@/lib/service-customization-draft';
import { RefinementsEditor } from '../../_components/refinements-editor';
import { canvasMakerEnabled } from '@/lib/canvas-maker-flag';
import { cardKindLabeller } from '@/lib/card-kind-labeller';
import { buildLeafIndex, isCoverageLeafKind } from '@/lib/service-card-kind';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { buildCanvasInitialFromCard } from '@/lib/vendor-card-copy';
import { cardQueueLine, encodeCardSpecialties, parseCardQueue, parseCardSpecialties, specialtiesAsInitial } from '@/lib/card-queue';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Add a service' };

const CATEGORY_SET = new Set<string>(VENDOR_CATEGORIES);

/**
 * The THIRD legal vocabulary for a card kind: a wedding TILE id.
 *
 * ── MEASURED IN PRODUCTION, 2026-09-08 ────────────────────────────────────
 * A shop's two cards held `live_band` and `host_mc`. `/services/new/live_band`
 * rendered; `/services/new/host_mc` returned "This page doesn't exist on
 * Setnayan" — so the "start a new card from this one" button worked on one card
 * and 404'd on the other, for no reason the vendor could see.
 *
 * Neither is a `VENDOR_CATEGORIES` member. Measured:
 *
 *   live_band  VENDOR_CATEGORY false  WEDDING_TILE true   → passed on the LEAF arm
 *   host_mc    VENDOR_CATEGORY false  WEDDING_TILE true   → matched neither → 404
 *   dj, choir  VENDOR_CATEGORY false  WEDDING_TILE true   → passed on the LEAF arm
 *
 * The three that worked did so only because they also happen to be coverage
 * leaves on that shop's live tree. `host_mc` is not, so the route refused a kind
 * the product had already saved on a real card.
 *
 * 🔑 THE ROUTE'S OWN COMMENT PREDICTED THIS AND NAMED THE WRONG SECOND ARM:
 * *"a leaf card would simply have no copy button that works."* True, and it is
 * not only leaf cards — `lib/card-kind-labeller.ts` says it outright: *"cards in
 * production hold `live_band` / `host_mc`, which are tile ids"*. The vocabulary
 * a card is SAVED with has to be a vocabulary this door ACCEPTS, and tile ids
 * were saved for a year before this door learned them.
 *
 * ⚠ Membership only — this does not make a tile id a `VendorCategory`. It says
 * the door may open for a kind the product itself stores.
 *
 * 🔑 READ FROM THE LIVE TAXONOMY (③0-d one source, 2026-10-26). This was
 * a Set over the tile list in `lib/taxonomy.ts` — the code's copy — so a card kind on a
 * category an admin created in /admin/categories 404'd here exactly the way
 * `host_mc` once did. The door now asks `getTaxonomy().tileOrder`, the same
 * tier-2 rows the admin page edits (fallback-safe: an unreadable database
 * answers with the code list, never with nothing).
 */
async function liveTileIds(): Promise<ReadonlySet<string>> {
  return new Set<string>((await getTaxonomy()).tileOrder);
}

/**
 * /vendor-dashboard/services/new/[category] — the guided "create a service"
 * flow (vendor Services builder redesign, owner 2026-06-20). Replaces the
 * inline ?add=<category> form. The category is chosen on the Services page
 * (left-rail picker) and is fixed for this flow; the wizard ends in ONE atomic
 * save (commitVendorService → save_vendor_service RPC).
 */
export default async function NewServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ claim?: string; from?: string; error?: string; then?: string; sp?: string }>;
}) {
  const shut = await shopPageLock('New service card');
  if (shut) return shut;

  const { category } = await params;
  const { claim, from, error, then, sp } = await searchParams;
  // ➕ MAKE N CARDS (ruling 5820): the services still to make after this one — checked, never this one again.
  const cardQueue = parseCardQueue(then).filter((k) => k !== category);
  // 🏷 The specialties picked for each service in the picker — THIS card's are pre-ticked below, the queued ones ride on.
  const carried = parseCardSpecialties(sp, [category, ...cardQueue]);
  const queuedSpecialties = encodeCardSpecialties(carried, cardQueue);
  // ⚖ TWO VOCABULARIES ARE LEGAL HERE (owner 2026-08-28, *"yes their own
  // words"*): a legacy kind, or one of the shop's own COVERAGE LEAVES. Without
  // the second arm this route 404s on a card the new door legitimately created —
  // and it is reached by "start from one of your cards" (`?from=`), so a leaf
  // card would simply have no copy button that works.
  //
  // 🔑 Checked against the LIVE TREE, exactly as the save's gate is, so the two
  // cannot disagree about what a valid kind is.
  const kindLabel = await cardKindLabeller();
  const leafKinds = buildLeafIndex(await getCoverageTaxonomy().catch(() => []));
  if (
    !CATEGORY_SET.has(category) &&
    !isCoverageLeafKind(category, leafKinds) &&
    !(await liveTileIds()).has(category)
  ) {
    notFound();
  }
  const cat = category as VendorCategory;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  // ＋ A new card is made by the owner or a Shop Manager: said here, before the maker opens and anything is typed.
  const standing = await readVendorStanding(supabase, user.id, profile.vendor_profile_id).catch(() => 'unread' as const);
  if (standing === 'unread' || !canManageVendor(standing?.role)) return <WhoMakesACard unread={standing === 'unread'} />;

  // PR-C — claim context. When the vendor arrived here from a couple's claim
  // QR (?claim=<token>), resolve the claim so we can (a) show the "set up your
  // service for {couple}" banner and (b) thread the token through the wizard
  // so commitVendorService registers the new service to the couple's plan.
  // Only honor the banner/registration when the claim genuinely resolves to
  // THIS user + THIS profile and isn't already registered — a stale/foreign
  // token degrades to a plain "add a service" flow (never crashes).
  const claimToken =
    typeof claim === 'string' && claim.length > 0 ? claim : null;
  const claimContext = claimToken
    ? await resolveClaimContextForService(claimToken)
    : null;
  const showClaimBanner =
    !!claimContext &&
    !claimContext.alreadyRegistered &&
    claimContext.claimedByUserId === user.id &&
    claimContext.claimedVendorProfileId === profile.vendor_profile_id &&
    // Category-match guard — the banner + threaded claim_token only apply when
    // THIS [category] route matches the category the couple invited the vendor
    // for. A vendor who hand-navigates to /services/new/<other-category>?claim=
    // <token> gets a plain "add a service" flow (no banner, no registration),
    // mirroring the same guard the cross-actor write enforces server-side.
    claimContext.serviceCategory === category;

  // The vendor's OTHER offered categories → the "comes with" link options.
  // ONE loader for every door into the maker (lib/service-card-maker.server.ts). The kind is fixed by the address,
  // so the kind list is not read.
  const [ctx, library, requestTree] = await Promise.all([
    loadMakerContext(supabase, profile.vendor_profile_id, {
      fixedCategory: category,
      withKindList: false,
      kindListWithoutRoom: true,
    }),
    // 📚 Card Maker HYBRID part 2 — saved pay plans, the shop's other cards, Setnayan's starting lists for this service.
    loadCardMakerLibrary(supabase, profile.vendor_profile_id, canonicalServiceForVendorCategory(category)),
    // ‹ "Tell us what you do" opens in place inside the maker (final check B9) — its categories, read with the rest.
    loadRequestTree(),
  ]);
  const otherCategories = ctx.otherCategories;
  const coverageOptions = ctx.coverages;

  const canvas = canvasMakerEnabled();

  const fromCard =
    canvas && typeof from === 'string' && from.length > 0
      ? await buildCanvasInitialFromCard(supabase, profile.vendor_profile_id, from, category)
      : null;
  const initial =
    fromCard ??
    (canvas && showClaimBanner && claimContext
      ? await buildCanvasInitialFromCoupleCard(
          createAdminClient(),
          claimContext.eventVendorId,
          category,
        )
      : null);
  const details = canvas ? await loadKindDetails(supabase, profile.vendor_profile_id, category) : null;
  // 🎁 The wizard's "capped at N%" reads the admin setting (C2 → C4), never a typed 40.
  const giftLimitPct = canvas ? null : await getGiftLimitPct(createAdminClient());

  return (
    // The card maker fills the screen (split evenly from 820 up) and carries its own title on its surface — no page
    // title above it (makers prototype 7 Nov 2026 § 3). The retiring wizard keeps its shipped frame.
    <div className={canvas ? 'mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6' : 'mx-auto w-full max-w-2xl px-4 py-8 sm:px-6'}>
      {/* ‹ only on the whole page: risen over Shop, ✕ is the way out (final check B8). */}
      <BackWhenNotRisen>
      <div className="mb-2 flex min-h-11 items-center gap-2">
        <BackButton /* 🏷 ‹ Service cards — the tab's own name, and back where you came from (screenshot fixes, 2 Dec 2026) */ route="/vendor-dashboard/services/new/[category]" variant="tool" inPlace />
      </div>
      </BackWhenNotRisen>
      {canvas ? null : (
        <>
          {/* Rule 1 — the pinned row names the page; the heading stays for a screen reader only. */}
          <h1 className="sr-only">
            {initial ? 'Start from one of your cards' : 'Add a service'}
          </h1>
          <p className="mb-4 text-[13px] text-[color:var(--m-slate-2)]">
            A few quick answers — three to publish, the rest optional. Everything saves together at the end.
          </p>
        </>
      )}
      {canvas && cardQueue.length > 0 ? (
        <p className="mb-3 text-[13.5px] text-[color:var(--m-slate-2)]" data-card-queue={cardQueue.join(',')}>
          {cardQueueLine(cardQueue, kindLabel)}
        </p>
      ) : null}
      {showClaimBanner && claimContext ? (
        <div className="mb-4 flex items-start gap-3 rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] px-4 py-3">
          <Heart
            aria-hidden
            className="mt-0.5 h-5 w-5 shrink-0 text-terracotta"
            strokeWidth={1.75}
          />
          <p className="text-[14px] text-ink">
            Set up your service for{' '}
            <span className="font-semibold text-ink">
              {claimContext.coupleDisplayName}
            </span>{' '}
            — they added you to their{' '}
            <span className="font-semibold text-ink">{kindLabel(cat)}</span>{' '}
            plan. Saving links it straight to their wedding.
          </p>
        </div>
      ) : null}
      <TellUsHost groups={requestTree?.groups ?? null} retry={`/vendor-dashboard/services/new/${category}`}>
      {canvas ? (
        <CanvasMaker
          // 🚪 No room in the plan for this kind: another can be picked here, and what is typed stays. Its starting lines
          // then follow the pick, as on the blank card.
          library={ctx.categoryOptions.length > 0 && !initial ? undefined : library}
          categoryOptions={ctx.categoryOptions}
          tradeOptions={ctx.tradeOptions}
          coverageNames={ctx.coverageNames}
          categoryValue={cat}
          categoryLabel={kindLabel(cat)}
          categoryPath={ctx.kindPath(cat)}
          otherCategories={otherCategories}
          coverages={coverageOptions}
          vendorProfileId={profile.vendor_profile_id}
          claimToken={showClaimBanner ? claimToken : null}
          eventTypeOptions={ctx.eventTypeOptions}
          faithOptions={ctx.faithOptions}
          coverageAudience={ctx.coverageAudience}
          coverageAllowed={ctx.coverageAllowed}
          shopName={profile.business_name ?? ''}
          supplierType={ctx.supplierType}
          folderOfKind={ctx.folderOfKind}
          coverageAsk={ctx.coverageAsk}
          planRoom={ctx.planRoom}
          schedules={ctx.schedules}
          scheduleOfKind={ctx.scheduleOfKind}
          branches={ctx.branches}
          giftPacks={ctx.giftPacks}
          giftFree={ctx.giftFree}
          bookingsPerDate={ctx.bookingsPerDate}
          availabilityOf={ctx.availabilityOf}
          avTemplates={ctx.avTemplates}
          checkRules={ctx.checkRules}
          detailsKind={details ? category : null}
          detailsSlot={
            details ? (
              <RefinementsEditor
                canonicalService={category}
                refinements={details.refinements}
                initial={specialtiesAsInitial(details.refinements.fields, details.values, carried[category])}
                leafLabel={kindLabel(cat)}
                bare
              />
            ) : null
          }
          errorLine={typeof error === 'string' && error.length > 0 ? error : null}
          returnTo={`/vendor-dashboard/services/new/${category}`}
          cardQueue={cardQueue}
          cardSpecialties={queuedSpecialties}
          initial={initial}
        />
      ) : (
        <ServiceWizard
          categoryValue={cat}
          categoryLabel={kindLabel(cat)}
          otherCategories={otherCategories}
          coverages={coverageOptions}
          vendorProfileId={profile.vendor_profile_id}
          claimToken={showClaimBanner ? claimToken : null}
          giftLimitPct={giftLimitPct}
        />
      )}
      </TellUsHost>
    </div>
  );
}
