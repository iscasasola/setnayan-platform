import Link from 'next/link';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { RotateCw } from 'lucide-react';

import { getCurrentUser } from '@/lib/auth';
import { routes } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopAwards } from '@/lib/shop-awards.server';
import { readStoreLayout } from '@/lib/supplier-store.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readLogoFrame } from '@/lib/open-shop-logo';
import { businessProfileChecklist, fetchOwnVendorProfile, type VendorProfileRow } from '@/lib/vendor-profile';
import { readShopPageSeat } from '@/lib/shop-page-edit.server';
import { fetchCorrectionRequests, identityLockOf } from '@/lib/vendor-corrections';
import { isPubliclyVisible } from '@/lib/vendor-visibility';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { deriveVendorInitials as deriveInitials } from '@/app/_components/vendor-avatar';
import { resolveCoverageLabels } from '@/lib/vendor-coverages';
import { liveCardCount, shopServiceRows, type ShopCardLite, type ShopCoverageLite, type ShopServiceRow } from '@/lib/shop-services-summary';
import { fetchVendorFunnelTotalsResult } from '@/lib/vendor-funnel';
import { siteOrigin } from '@/lib/site-origin';
import { ownPageUrl } from '@/lib/supplier-qr-codes';
import { loadClaimWordsFor } from '@/lib/service-card-checks.server';
import { readPortfolioUploadFacts } from '@/lib/portfolio-upload-facts.server';
import { shopCoverKey } from '@/lib/supplier-hero';
import { actionButtonClass } from '@/components/action-button-class';

import { CouldNotLoad } from './_components/could-not-load';
import type { ProfileFieldData } from './_components/editable-row';
import { ShopFace, type FaceData } from './_components/shop-cover';
import { CouplePhotosToAnswer } from './_components/couple-photos';
import { oldShopDoor } from './_components/shop-sections';
import { ShopMakerOver, shopMakerAsked } from './_components/shop-maker-over';
import { BadgeRewardSweep } from '../_components/badge-reward-sweep';
import { ChatOriginMark } from '@/app/_components/chat/chat-back';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Shop' };

/**
 * /vendor-dashboard/shop — THE SHOP TAB, five-tab supplier dashboard (owner 1 Dec 2026; drawing
 * `prototypes/supplier_five_tabs_2026-12-01/` frames shop · shop-new · shop-fail, specs bd61aa71; brief
 * `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.3 and § 11).
 *
 * THE FACE IS THE SHOP'S PUBLIC PAGE, EDITED IN PLACE (the owner rejected a settings-list Shop as generic):
 *   cover (Change cover) · logo · name ✎ · Setnayan Verified (status, not a button) · category · city · Since ✎ · About ✎
 *   · a dashed "Add …" slot wherever a couple would see a blank (`businessProfileChecklist`) · three live numbers
 *   (views this week · inquiries this week · cards live) · View my page (the one main button) · Share (quiet) · the
 *   six-tool grid: Business · Promote · Toolkit · Badges · Plan · Settings.
 *
 * EVERY JOB HAS ONE HOME — what this face used to carry now lives one tap in (brief § 11.1): the analytics carousel
 * and Track record → Business (`/shop/business`); the badge row and next badge → Badges; storage and the plan chip →
 * Plan (`/subscription`); Toolkit · Promote · QR → their tiles; "Your widgets" → Toolkit; Templates and every service
 * card, bundle and "Add a service" → the Service cards tab; the cover ⚙ → Settings; couple photos to answer and the
 * fair-name sweep → Today rows. No page was deleted: old anchors and `?gear` / `?open` / `?sheet` links land on the
 * new home (`oldShopDoor` here, `ShopOldAnchors` for the `#hash` ones a server never sees).
 *
 * 🔓 The Shop tab always opens, even for a shop still filling its basics (DECISION_LOG 080ed37c,
 * `lib/basic-setup-gate.ts`); going public still waits.
 *
 * DATA — one batched read (house rule 16). Every number is honest: a refused read is "Couldn't read", never 0.
 *   · views + inquiries: `fetchVendorFunnelTotalsResult` — the SAME reader the Business carousel counts with, over 7 days;
 *   · cards live: `shopServiceRows` (the Service cards list’s own reader), counted by `liveCardCount` — the one live-cards count.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** "This week" — the last 7 days, the same rolling window the carousel's own 30-day count uses, shortened. */
const WEEK_DAYS = 7;

async function loadFace(): Promise<FaceData | 'no-vendor'> {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return 'no-vendor';
  const vendorId = profile.vendor_profile_id;

  // ─── EVERY READ BELOW STARTS AT ONCE ─────────────────────────────────────
  const ownRead = (async () => {
    try {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('microsite_hero_photo_key, microsite_about')
        .eq('vendor_profile_id', vendorId)
        .maybeSingle();
      if (error) logQueryError('VendorShopFace.ownRow', error, { vendorId }, 'graceful_degrade');
      return error ? null : ((data as { microsite_hero_photo_key?: string | null; microsite_about?: string | null } | null) ?? null);
    } catch (err) {
      logQueryError('VendorShopFace.ownRow', err, { vendorId });
      return null;
    }
  })();

  const logoRead = (async () => {
    try {
      const stored = profile.logo_url;
      return { logoUrl: stored ? await displayUrlForStoredAsset(stored) : null, logoUnavailable: false };
    } catch (err) {
      logQueryError('VendorShopFace.logoDisplayUrl', err, { vendorId, hasLogo: !!profile.logo_url });
      return { logoUrl: null, logoUnavailable: !!profile.logo_url };
    }
  })();

  const portfolio = (profile.portfolio_r2_keys ?? []) as string[];
  const coverRead = (async (): Promise<string | null> => {
    const key = shopCoverKey(portfolio, (await ownRead)?.microsite_hero_photo_key);
    if (!key) return null;
    try {
      return await displayUrlForStoredAsset(key);
    } catch (err) {
      logQueryError('VendorShopFace.coverDisplayUrl', err, { vendorId });
      return null;
    }
  })();

  // 🧰 The service rows — the Service cards list's own reader (`shopServiceRows`): category words + cards live.
  const rowsRead = (async (): Promise<ShopServiceRow[] | null> => {
    try {
      const [cov, cards, labels] = await Promise.all([
        supabase.from('vendor_coverages').select('id,canonical_service').eq('vendor_profile_id', vendorId).order('created_at', { ascending: true }),
        supabase
          .from('vendor_services')
          .select('vendor_service_id,coverage_id,category,is_active,starting_price_php,added_pax_price_php,pricing_basis,per_pax_price_php,min_pax,base_pax,hour_base_php,min_hours,extra_hour_php')
          .eq('vendor_profile_id', vendorId)
          .order('created_at', { ascending: true }),
        resolveCoverageLabels(),
      ]);
      if (cov.error || cards.error) {
        logQueryError('VendorShopFace.serviceRows', cov.error ?? cards.error, { vendorId }, 'graceful_degrade');
        return null;
      }
      return shopServiceRows((cov.data ?? []) as ShopCoverageLite[], (cards.data ?? []) as ShopCardLite[], (cs) => labels.leafLabel(cs));
    } catch (err) {
      logQueryError('VendorShopFace.serviceRows', err, { vendorId });
      return null;
    }
  })();

  // 📊 Views + inquiries this week — the carousel's own funnel reader, on the same admin client it reads with.
  const weekRead = fetchVendorFunnelTotalsResult(createAdminClient(), vendorId, new Date(Date.now() - WEEK_DAYS * DAY_MS).toISOString()).catch(
    (err: unknown) => {
      logQueryError('VendorShopFace.weekTotals', err, { vendorId });
      return { totals: null, error: null };
    },
  );

  // ✎ Which pens this login gets — the same answer the saves ask for.
  const seatRead = readShopPageSeat(supabase, user.id);

  // 🏷 Rows that change only by request, and the asks already waiting — the /profile editor's own inputs.
  const correctionsRead = fetchCorrectionRequests(supabase, { status: 'open', vendorProfileId: vendorId }).catch((err: unknown) => {
    logQueryError('VendorShopFace.openAsks', err, { vendorId }, 'graceful_degrade');
    return [];
  });

  // ⚖️ The shop's fair-presentation words — the About editor's live note asks them (never throws; unread is null).
  const fairWordsRead = loadClaimWordsFor(vendorId);

  const uploadFactsRead = readPortfolioUploadFacts(supabase, vendorId, portfolio);

  // 🏅 The Awards card (owner 14 Dec, board 0): the Your awards screen's own read — badges, seals, next to earn.
  const awardsRead = readShopAwards(createAdminClient(), vendorId)
    .then((r) => r.model)
    .catch((err: unknown) => {
      logQueryError('VendorShopFace.awards', err, { vendorId }, 'graceful_degrade');
      return null;
    });

  // 🏅 The badges the shop picked for that card (Badges › "Choose what shows on your Shop"). A refused read = null =
  // every earned badge, as before the pick was read here (15 Dec 2026) — never an empty card.
  const awardPicksRead = readStoreLayout(supabase, vendorId)
    .then((l) => l?.badges ?? null)
    .catch((err: unknown) => {
      logQueryError('VendorShopFace.awardPicks', err, { vendorId }, 'graceful_degrade');
      return null;
    });

  // ─── THE ONE WAIT ────────────────────────────────────────────────────────
  const [own, { logoUrl, logoUnavailable }, coverUrl, rows, week, corrections, uploadFacts, fairWords, awards, awardPicks, seat] = await Promise.all([
    ownRead,
    logoRead,
    coverRead,
    rowsRead,
    weekRead,
    correctionsRead,
    uploadFactsRead,
    fairWordsRead,
    awardsRead,
    awardPicksRead,
    seatRead,
  ]);

  const checklist = businessProfileChecklist(profile);
  const businessName = profile.business_name?.trim() || 'Your shop';
  const slug = profile.business_slug ?? null;
  const totals = week.totals;
  const isVerified = profile.public_visibility === 'verified';

  return {
    name: businessName,
    initials: deriveInitials(businessName),
    logoUrl,
    logoFrame: readLogoFrame(profile),
    logoUnavailable,
    coverUrl,
    isVerified,
    categories: rows === null ? null : [...new Set(rows.map((r) => r.label).filter(Boolean))],
    city: profile.location_city?.trim() || null,
    since: profile.in_business_since_year && profile.in_business_since_year > 1900 ? profile.in_business_since_year : null,
    // null = the own row was refused: the About line says so, never an "Add" slot over words that exist.
    about: own === null ? null : (own.microsite_about ?? '').trim(),
    numbers: {
      views: totals ? totals.views : null,
      inquiries: totals ? totals.inquiries : null,
      cardsLive: liveCardCount(rows),
    },
    checklist: checklist.items,
    checklistComplete: checklist.complete,
    fields: fieldData(profile, logoUrl),
    asks: { requestOnly: identityLockOf(profile).requestOnly, pending: corrections.map((r) => r.field_key) },
    publicPath: slug ? `/${slug}` : null,
    shareUrl: slug ? ownPageUrl(siteOrigin(), slug, 'link') : null, // 💳 shared BY the supplier: ?src=own · 🏷 via=link
    slug,
    websiteLive: Boolean(slug) && isPubliclyVisible(profile.public_visibility),
    uploadFacts,
    seat,
    fairWords,
    awards,
    awardPicks,
  };
}

/** The /profile editor's data — the same shape Your details builds (`details-data.ts`). */
function fieldData(profile: VendorProfileRow, logoUrl: string | null): ProfileFieldData {
  return {
    business_name: profile.business_name ?? '',
    business_owner_name: profile.business_owner_name ?? '',
    hq_address: profile.hq_address ?? '',
    location_city: profile.location_city ?? '',
    hq_latitude: profile.hq_latitude ?? null,
    hq_longitude: profile.hq_longitude ?? null,
    contact_phone: profile.contact_phone ?? '',
    contact_email: profile.contact_email ?? '',
    in_business_since_year: profile.in_business_since_year ? String(profile.in_business_since_year) : '',
    venue_width_m: profile.venue_width_m != null ? String(profile.venue_width_m) : '',
    venue_length_m: profile.venue_length_m != null ? String(profile.venue_length_m) : '',
    capacity_min: profile.capacity_min != null ? String(profile.capacity_min) : '',
    capacity_max: profile.capacity_max != null ? String(profile.capacity_max) : '',
    logo_url: profile.logo_url ?? null,
    logoFrame: readLogoFrame(profile),
    logoDisplayMap: profile.logo_url && logoUrl ? { [profile.logo_url]: logoUrl } : {},
    services: (profile.services ?? []) as string[],
    serviceCategoryCount: 0,
    extraServiceLeaves: [],
    vendorProfileId: profile.vendor_profile_id,
  };
}

async function ShopHome() {
  let data: FaceData | 'no-vendor' | null;
  try {
    data = await loadFace();
  } catch (err) {
    const digest = (err as { digest?: unknown } | null)?.digest;
    if (typeof digest === 'string' && digest.startsWith('NEXT_')) throw err;
    // eslint-disable-next-line no-console
    console.error('[/vendor-dashboard/shop] loader failed', err);
    data = null;
  }
  if (data === 'no-vendor') redirect('/open-shop');

  if (!data) {
    // 🔎 null ONLY when the loader threw — "we could not read your shop", never "set one up" (audit 2026-11-17).
    return (
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6" data-shop-unread="">
        <CouldNotLoad what="your shop" />
        <Link href={routes.vendorDashboard.shop.index()} className={actionButtonClass('neutral')} data-tour="shop-details">
          <RotateCw aria-hidden strokeWidth={2} />
          <span className="lbl">Try again</span>
        </Link>
      </section>
    );
  }

  return (
    <>
      <ShopFace
        d={data}
        answers={
          <Suspense fallback={null}>
            <CouplePhotosToAnswer />
          </Suspense>
        }
      />
      {/* 🎁 Pays a newly earned badge's reward AFTER this page has drawn — the render itself only reads. */}
      <BadgeRewardSweep />
    </>
  );
}

export default async function VendorShopHub({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const shut = await shopPageLock('Shop');
  if (shut) return shut;

  const sp = await searchParams;
  // 🚪 Old addresses (`?open=`, `?tab=`, `?gear=1`, `?sheet=`) land on the job's new home. `?maker=` stays: it opens the maker over Shop.
  const door = oldShopDoor(sp);
  if (door) redirect(door);

  return (
    <>
      {/* ↩ A card opened from here: its ‹ and Cancel come back here, in place (screenshot fixes, 2 Dec 2026). */}
      <ChatOriginMark />
      <ShopHome />
      {/* 🧩 `?maker=offers|forms|templates` (Service cards ⚙) — the shipped maker rises over the face, nothing else. */}
      {shopMakerAsked(sp) ? (
        <Suspense fallback={null}>
          <ShopMakerOver sp={sp} />
        </Suspense>
      ) : null}
    </>
  );
}
