import { getCurrentUser } from '@/lib/auth';
import { readStoreLayout, readStoreToolFacts } from '@/lib/supplier-store.server';
import { followedBadges, noCardWords, storageMeter, yourTools, type StorageMeter, type StoreLayout } from '@/lib/supplier-store';
import { readStoredBytesWithoutMeasuring } from '@/lib/supplier-storage.server';
import { shopRatingCountWords, shopRatingFigure, shopRatingOf } from '@/lib/shop-rating';
import { nextStoragePlan } from '@/lib/supplier-storage';
import { readPayPlanTemplates } from '@/lib/pay-plan-templates.server';
import { routes } from '@/lib/routes';
import Link from 'next/link';
import { readLogoFrame, type LogoFrame } from '@/lib/open-shop-logo';
import { redirect } from 'next/navigation';
import { ArrowRight, Plus } from 'lucide-react';

import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchOwnVendorProfile, businessProfileChecklist, profileGaps, type BusinessProfileItem, type VendorProfileRow } from '@/lib/vendor-profile';
import { countCompleteRequiredSlots, fetchLatestApplication, REQUIRED_DOC_COUNT, REQUIRED_DOC_SLOT_KEYS, requiredDocsComplete, type DocUploadMap } from '@/lib/vendor-verification';
import { countActiveBookings } from '@/lib/package-draft-loader';
import { readLockShop } from '@/lib/bundle-cards.server';
import { gatherInclusions } from '@/lib/bundle-sums';
import { canUse, papersProgress } from '@/lib/locks';
import type { LockNeed } from '@/app/_components/lock/locked-feature';
import { isPubliclyVisible } from '@/lib/vendor-visibility';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { interleaveServicePhotos } from '@/lib/service-cover-show';
import { deriveVendorInitials as deriveInitials } from '@/app/_components/vendor-avatar';

import {
  VendorServicesManager,
  preloadServicesManager,
  type ServicesManagerSearch,
} from '@/app/vendor-dashboard/services/_components/services-manager';

import { CouldNotLoad } from './_components/could-not-load';
import { SoftReadLog } from '@/lib/soft-read';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import { CouplePhotosToAnswer } from './_components/couple-photos';
import { FairSweepNotice } from './_components/fair-sweep-notice';
import { readShopScanSettings, type ScanSetting } from '@/lib/supplier-scan.server';
import { scannerChoiceOf } from '@/lib/supplier-scan';
import { ShopServicesThumb } from './_components/shop-services-thumb';
import { ShopServicesHead } from './_components/shop-services-head';
import { ShopBundles, type ShopBundle } from './_components/shop-bundles';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { resolveCoverageLabels } from '@/lib/vendor-coverages';
import { cardsLiveBits, shopServiceRows, type ShopCardLite, type ShopCoverageLite, type ShopServiceRow } from '@/lib/shop-services-summary';
import { planWord } from '@/lib/vendor-plan-change-words';
import { siteOrigin } from '@/lib/site-origin';
import { ownPageUrl } from '@/lib/supplier-qr-codes';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopTrackerFacts } from '@/lib/shop-badges.server';
import { shopBadges, type ShopBadge, type TrackerFacts } from '@/lib/shop-badges';
import { readBadgeRewardTracker } from '@/lib/badge-rewards.server';
import { type TrackerRewardInput } from '@/lib/badge-rewards';
import { shelfNextBadgeLine, shopBadgeShelf, type ShelfTile } from '@/lib/shop-badge-shelf';
import type { SupabaseClient } from '@supabase/supabase-js';
import { formatCount } from '@/lib/format-number';
import type { ProfileFieldData } from './_components/editable-row';
import { CoverPhotoMenu, LogoPhotoMenu } from './_components/photo-menus';
import { readPortfolioUploadFacts } from '@/lib/portfolio-upload-facts.server';
import type { PortfolioUploadFacts } from '@/lib/portfolio-upload-facts';
import { ShopCover, type CoverData } from './_components/shop-cover';
import { ShopBadgeRow } from './_components/shop-badge-row';
import { ShopMakers, type BookedDay, type MyTool, type OfferTileFacts, type ScannerLine } from './_components/shop-makers';
import { shopTemplatesBody } from './_components/shop-templates-body';
import { blankOffer, offerStatus, type OfferWho } from '@/lib/offers';
import { heroPlaceholderUrl } from '@/lib/supplier-hero.server';
import { coverIsYourPagePick, shopCoverKey } from '@/lib/supplier-hero';
import { VENDOR_PACKAGE_SELECT } from '@/lib/vendor-packages';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';
import { collapseToPickerDays, phTodayIso } from '@/lib/vendor-day-picker';
import { OneAnalyticsSection, preloadOneAnalytics } from '../performance/_components/one-analytics-section';
import { PromoteBody } from './promote/_components/promote-body';

const PAGE_HREF = '/vendor-dashboard/website';

/**
 * /vendor-dashboard/shop — THE SHOP TAB (THE ONE BUILD, lane C4; owner-approved prototype v113/v114 `V.shop`).
 *
 * ONE scroll (v110 item 11): the cover (logo · name · Verified · ★ · events · plan · View shop ↗ · Share · Promote · QR ·
 * ⚙) → Analytics (THE carousel — the one Analytics, owner 11 Nov) → Badges (ONE row, each in its progress ring) → Makers (one row of tiles: Forms Maker ·
 * Scanner, each opening into the body) → Services → the thumb row (＋ Add a service). Build 2 (§10 #31): no loose rows
 * under the cover — Your page is the Shop ⚙'s first row, Your details the account sheet's; the cover's "★ · N reviews"
 * opens Your page › Reviews and stories. The `Shop ▾` section picker left this page: Analytics is in this scroll, Portfolio
 * is its own tab (`/vendor-dashboard/collections`), Promote and the QR codes are sheets from the cover, Details and the
 * papers are Your details and Shop ⚙. Their own addresses still work (`/performance`, `/shop/promote`, `/profile`).
 *
 * DATA — every number is LIVE and every read is HONEST: an unread one is "—" / "Couldn't load", never 0. Every read
 * starts at once and is awaited once (the 2026-09-29 rule below); the sheets' bodies (Promote, QR, ⚙, logo, cover)
 * are drawn only while the URL opens them — and the Forms Maker's (`?maker=forms`). Request count: see the C4 + B2-B
 * build notes (Build 2 drops the inspiration-parts read from this page: its door moved to Portfolio).
 */

export const metadata = { title: 'Shop' };

type ShopData = {
  businessName: string;
  initials: string;
  /** Presigned display URL of the uploaded logo, or null → initials. */
  logoUrl: string | null;
  /** The logo's align + zoom (owner 2026-11-06, A2). */
  logoFrame: LogoFrame;
  /** The cover band: Your page's cover pick, else the first portfolio photo (the page's own rule). */
  coverUrl: string | null;
  slug: string | null;
  city: string | null;
  /** The plan word for the cover — `null` = the shop's own row was REFUSED, said as "Couldn't load", never "Free". */
  planLabel: string | null;
  isVerified: boolean;
  websiteLive: boolean;
  /* Set when the read FAILED, as opposed to legitimately returning nothing. */
  logoUnavailable: boolean;
  verify: {
    /** True when the latest application read was REFUSED — the cover never reads "Get verified · 0 of 3" then. */
    unread: boolean;
    status: VerifyStatus;
    requiredDocsIn: boolean;
    /** How many of the required papers are in (the cover's "n of 3 papers"). */
    requiredIn: number;
  };
  /** 🧰 One row per service — `null` = the read failed, said as such, never "no services". */
  serviceRows: ShopServiceRow[] | null;
  /** 🎟 Each service's claim scanner (coverage id → setting) — `null` = unread. */
  scanSettings: Map<number, ScanSetting> | null;
  /** 🏅 The one badge row (`shopBadgeRow`) — null = unread. */
  badges: ShelfTile[] | null;
  /** 🏅 The cover's earned circles (milestone + award, as the public shop hero draws them); null = facts unread. */
  earned: ShopBadge[] | null;
  /** The cover's honest next step when nothing is earned yet; null = unread or every step reached. */
  nextBadge: string | null;
  /** The cover's "★ 4.8 · 120 events" — null = unread. */
  rating: string | null;
  /** "38 reviews" beside the ★ — the cover's link into Your page › Reviews and stories (§10 #31). */
  reviews: string | null;
  events: string | null;
  /**
   * 📊🎠 What ONE Analytics (the carousel) reads with — the shop's own session, user and row. The carousel STREAMS in
   * its own <Suspense> (`OneAnalyticsSection`), so the cover never waits for its batch.
   */
  analytics: { supabase: SupabaseClient; userId: string; profile: VendorProfileRow };
  /** 🖼 The hero (Lane E 11–12): the cover photo, else the category placeholder — and its caption. */
  hero: { url: string; kind: 'photo' | 'placeholder' };
  heroCaption: string | null;
  /** 🧰 Booked days today and ahead — where the per-event Specialized tools run (null = unread). */
  booked: BookedDay[] | null;
  /** `vendor_profiles.services` — the Song bank's music rule. */
  services: string[];
  /** 📦 The shop's bundles (Lane E item 7: bundles FIRST) — null = unread; [] with `bundlesOn` false = the flag is off. */
  bundles: ShopBundle[] | null;
  /** 🔒 The Bundle Maker's lock for this shop, or null when it may make bundles. */
  bundleLock: LockNeed | null;
  /** Fields of the business profile still empty (Your details' row) — the logo is its own first step (`profileGaps`). */
  fieldsLeft: number;
  /** The logo row's editor data (Your details' own close-save row). */
  logoItem: BusinessProfileItem | null;
  logoFields: ProfileFieldData;
  /** 🚫 What the "Edit your name" sweep reads from the shop's own row (the cards and bundles it reads itself). */
  fairSweep: { vendorId: string; shopName: string | null; tagline: string | null };
  /** 📂 What the Upload doors' uploader needs (the stored list · free room · wallet) — Portfolio's own three reads. */
  uploadFacts: PortfolioUploadFacts;
  /** 📋 How many live forms the shop has saved (the Forms Maker tile) — null = unread, said as "Couldn't load". */
  formsSaved: number | null;
  /** 🏛 How many spaces the shop has — the Spaces tile shows only once there is one. null = unread. */
  spacesCount: number | null;
  /** 🏷 The Offer Maker tile: Verified (the lock), how many offers run, and the papers line for the lock. */
  offerTile: OfferTileFacts;
  /** 🛍 The shop's layout of its three Store rows (graphs · badges · tools); null = unread (the defaults are drawn). */
  layout: StoreLayout | null;
  /** 🧰 Your tools, in order (`yourTools`): the free tools added and the paid ones held. */
  mine: MyTool[];
  /** 💾 The cover's Storage row: the meter and the next plan that holds more. */
  storage: { meter: StorageMeter; next: string | null };
  /** 💳 Saved payment plans (the Payment plan tile) — null = unread. */
  plansSaved: number | null;
};

/** The badge facts were unread — the reward lines are then simply absent (a sentinel, never logged twice). */
const FACTS_UNREAD = Symbol('badge facts unread');

type VerifyStatus = 'draft' | 'pending_review' | 'in_review' | 'approved' | 'rejected' | 'withdrawn' | null;

async function loadShopData(): Promise<ShopData | 'no-vendor'> {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return 'no-vendor';

  const vendorId = profile.vendor_profile_id;
  const businessName = profile.business_name ?? 'Your shop';

  // ─── EVERY READ BELOW STARTS AT ONCE ─────────────────────────────────────
  // 🔑 The gate above runs first (who is signed in, which shop is theirs). Every read below is scoped to THAT
  // `vendorId`, started here as a promise with its own graceful-degrade, and awaited together in the ONE
  // `Promise.all` below (measured 2026-09-29: one-after-another took 1.7 s). Analytics waits only for the plan.
  // ⚠ ADD A NEW READ AS ANOTHER STARTED PROMISE, NOT AS ANOTHER `await` IN THIS RUN.

  // ⚡ THE TWO STREAMED PARTS START HERE TOO (supplier walk 24 Nov: the stream ended 1.5–2.4 s in, because the service
  // list and the Analytics carousel only began their reads once this whole batch was back). Both are drawn below the
  // cover in their own place; each reads through a per-request cache, so starting them now costs no second read —
  // they pick up these same promises when they render.
  preloadServicesManager(supabase, profile);
  preloadOneAnalytics(supabase, user.id, profile);

  // The shop's own row, the columns the profile select does not carry: the plan, Your page's cover pick, the
  // founding mark and when the shop opened — ONE select.
  // 📋 …and the Forms Maker tile's "N saved" (Build 2 leftover, owner 9 Nov "finish it"): the shop's LIVE forms ride
  // this SAME request as an embed (ids only, retired ones filtered out) — no new request on any Shop load.
  // 🏷 …and the Offer Maker tile (Build 6 Lane D): Verified (the lock) and the offers' status columns, same request.
  const ownRead = (async () => {
    try {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('tier_state, verification_state, microsite_hero_photo_key, is_founder, created_at, vendor_forms!vendor_forms_vendor_profile_id_fkey(form_id), vendor_offers!vendor_offers_vendor_profile_id_fkey(is_on, until_date, who, first_n_cap, first_n_taken), vendor_schedule_pools!vendor_schedule_pools_vendor_profile_id_fkey(pool_id)')
        .is('vendor_forms.retired_at', null)
        // 🏛 Spaces (owner 19 Nov): the tile shows only once the shop has one — counted in this same read.
        .eq('vendor_schedule_pools.is_active', true)
        .not('vendor_schedule_pools.space_kind', 'is', null)
        .eq('vendor_profile_id', vendorId)
        .maybeSingle();
      if (error) logQueryError('VendorShopPage.ownRow', error, { vendorId }, 'graceful_degrade');
      return error
        ? null
        : ((data as {
            tier_state?: string | null;
            microsite_hero_photo_key?: string | null;
            is_founder?: boolean | null;
            created_at?: string | null;
            vendor_forms?: { form_id: string }[] | null;
            vendor_schedule_pools?: { pool_id: string }[] | null;
            verification_state?: string | null;
            vendor_offers?: { is_on: boolean; until_date: string | null; who: string; first_n_cap: number | null; first_n_taken: number | null }[] | null;
          } | null) ?? null);
    } catch {
      return null;
    }
  })();

  const soft = new SoftReadLog('VendorShopPage');
  const verifyAppRead = soft.read('latestApplication', () => fetchLatestApplication(supabase, vendorId), null);
  const logoRead = (async () => {
    try {
      const url = profile.logo_url ? await displayUrlForStoredAsset(profile.logo_url) : null;
      return { logoUrl: url, logoUnavailable: false };
    } catch (err) {
      logQueryError('VendorShopPage.logoDisplayUrl', err, { vendorId, hasLogo: !!profile.logo_url });
      return { logoUrl: null, logoUnavailable: !!profile.logo_url };
    }
  })();

  // 🧰 Services (coverage rows) and the few columns of their cards the rows count.
  const serviceRowsRead = (async (): Promise<ShopServiceRow[] | null> => {
    try {
      const [cov, cards, labels] = await Promise.all([
        supabase.from('vendor_coverages').select('id,canonical_service').eq('vendor_profile_id', vendorId).order('created_at', { ascending: true }),
        supabase
          .from('vendor_services')
          .select(
            'vendor_service_id,coverage_id,category,is_active,starting_price_php,added_pax_price_php,pricing_basis,per_pax_price_php,min_pax,base_pax,hour_base_php,min_hours,extra_hour_php',
          )
          .eq('vendor_profile_id', vendorId)
          .order('created_at', { ascending: true }),
        resolveCoverageLabels(),
      ]);
      if (cov.error || cards.error) {
        logQueryError('VendorShopPage.serviceRows', cov.error ?? cards.error, { vendorId }, 'graceful_degrade');
        return null;
      }
      return shopServiceRows((cov.data ?? []) as ShopCoverageLite[], (cards.data ?? []) as ShopCardLite[], (cs) => labels.leafLabel(cs));
    } catch (err) {
      logQueryError('VendorShopPage.serviceRows', err, { vendorId });
      return null;
    }
  })();

  const scanSettingsRead = readShopScanSettings(supabase, vendorId).catch((err) => {
    logQueryError('VendorShopPage.scanSettings', err, { vendorId });
    return null;
  });

  // 🏅 THE BADGES — the shipped tracker's facts, and #7298's reward engine READ beside them (its reads start now; only
  // the final merge waits for the facts). 🛑 READ ONLY: this render never pays a reward — `<BadgeRewardSweep />` asks
  // the paying door after the page has drawn (`lib/badge-rewards.server.ts` header; guard: the-shop-render-never-writes).
  const factsRead: Promise<TrackerFacts | null> = readShopTrackerFacts(vendorId).catch((err: unknown) => {
    logQueryError('VendorShopPage.badgeFacts', err, { vendorId });
    return null;
  });
  const rewardsRead: Promise<TrackerRewardInput | null> = (async () => {
    try {
      return await readBadgeRewardTracker(
        createAdminClient(),
        vendorId,
        factsRead.then((f) => (f ? f : Promise.reject(FACTS_UNREAD))),
      );
    } catch (err) {
      // Unread facts were already logged above — no reward lines then, as before.
      if (err !== FACTS_UNREAD) logQueryError('VendorShopPage.badgeRewards', err, { vendorId });
      return null;
    }
  })();

  // The cover: Your page's pick (when it is still on the page), else the first portfolio photo — `page-parts.tsx`'s
  // rule. Chained on the shop's own row only, so the presign rides beside the batch.
  const portfolio = (profile.portfolio_r2_keys ?? []) as string[];
  const coverRead = (async (): Promise<string | null> => {
    const own = await ownRead;
    const heroKey = shopCoverKey(portfolio, own?.microsite_hero_photo_key);
    if (!heroKey) return null;
    try {
      return await displayUrlForStoredAsset(heroKey);
    } catch (err) {
      logQueryError('VendorShopPage.coverDisplayUrl', err, { vendorId });
      return null;
    }
  })();

  // 🖼 The hero's placeholder (Lane E item 12) — read only when there is no cover photo to wear.
  const heroRead = (async (): Promise<{ url: string; kind: 'photo' | 'placeholder' }> => {
    const url = await coverRead;
    return url ? { url, kind: 'photo' } : { url: await heroPlaceholderUrl(profile.services as string[] | null), kind: 'placeholder' };
  })();

  // 🔒 The Bundle Maker's lock facts, started now and awaited with the bundles (one round of reads, never one after another).
  const lockRead = packageAuthoringEnabled() ? readLockShop(supabase, vendorId) : Promise.resolve(null);

  // 📦 Bundles — the shipped packages (flag-dark until NEXT_PUBLIC_PACKAGE_AUTHORING), listed FIRST (Lane E item 7).
  const bundlesRead: Promise<ShopBundle[] | null> = packageAuthoringEnabled()
    ? (async () => {
        try {
          const { data, error } = await supabase
            .from('vendor_packages')
            .select(`${VENDOR_PACKAGE_SELECT}, vendor_package_items(vendor_service_id, display_order, vendor_services(title, starting_price_php, primary_photo_r2_key, showcase_photo_r2_keys, vendor_service_inclusions(label, sort_order)))`)
            .eq('vendor_profile_id', vendorId)
            .order('updated_at', { ascending: false });
          if (error) {
            logQueryError('VendorShopPage.bundles', error, { vendorId }, 'graceful_degrade');
            return null;
          }
          type Line = { vendor_service_id: string | null; display_order: number | null; vendor_services: { title: string | null; starting_price_php: number | string | null; primary_photo_r2_key?: string | null; showcase_photo_r2_keys?: string[] | null; vendor_service_inclusions?: { label: string; sort_order: number | null }[] | null } | null };
          const rows = (data ?? []) as unknown as Array<{ package_id: string; package_name: string | null; total_price_centavos: number | null; is_active: boolean | null; vendor_package_items?: Line[] | null }>;
          // 🔒 Open bookings per bundle — the card row refuses Offline and Delete while any is open (11 Nov). One count
          // each (bundles are few); an unread count stays null and the row says so, never reads as "none".
          const open = await Promise.all(rows.map((p) => countActiveBookings(supabase, p.package_id)));
          // 🎞 A bundle's cover plays its services' photos (owner 12 Nov) — each card's cover + showcase, resolved the way
          // this page resolves every photo, all at once; one bad ref only drops that photo.
          const photosOf = await Promise.all(
            rows.map((p) =>
              Promise.all(
                (p.vendor_package_items ?? [])
                  .filter((l) => l.vendor_service_id)
                  .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
                  .map(async (l) => ({
                    name: l.vendor_services?.title?.trim() || 'Service card',
                    urls: await Promise.all(
                      [l.vendor_services?.primary_photo_r2_key ?? null, ...(l.vendor_services?.showcase_photo_r2_keys ?? []).slice(0, 5)].map((k) =>
                        k
                          ? displayUrlForStoredAsset(k).catch((err) => {
                              // One photo that will not resolve drops out of the bundle's slideshow; the rest still play.
                              logQueryError('VendorShopPage.bundlePhoto', err, { vendorId, packageId: p.package_id }, 'graceful_degrade');
                              return null;
                            })
                          : Promise.resolve(null),
                      ),
                    ),
                  })),
              ),
            ),
          );
          return rows.map((p, i) => {
            const cardLines = (p.vendor_package_items ?? []).filter((l) => l.vendor_service_id).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
            const prices = cardLines.map((l) => (l.vendor_services?.starting_price_php == null ? null : Number(l.vendor_services.starting_price_php)));
            return {
              id: p.package_id,
              name: p.package_name?.trim() || 'Untitled bundle',
              priceCentavos: p.total_price_centavos ?? null,
              live: p.is_active === true,
              cardNames: cardLines.map((l) => l.vendor_services?.title?.trim() || 'Service card'),
              // What the couple gets, as the Bundle Maker gathers it: every card's inclusions, merged (lib/bundle-sums.ts).
              includes: gatherInclusions(
                cardLines.map((l) => ({
                  id: l.vendor_service_id ?? '',
                  name: l.vendor_services?.title?.trim() || 'Service card',
                  pricePhp: null,
                  discounts: [],
                  inclusions: [...(l.vendor_services?.vendor_service_inclusions ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((i) => ({ label: i.label })),
                })),
              ).map((g) => g.label),
              cardsAlonePhp: prices.length > 0 && prices.every((x) => x != null && Number.isFinite(x)) ? prices.reduce((a: number, x) => a + (x as number), 0) : null,
              openBookings: open[i] ?? null,
              photos: interleaveServicePhotos(photosOf[i] ?? []),
            };
          });
        } catch (err) {
          logQueryError('VendorShopPage.bundles', err, { vendorId });
          return null;
        }
      })()
    : Promise.resolve([]);

  // 🧰 The booked days the per-event Specialized tools run on — the same days the Hub picks from (`on-the-day/page.tsx`).
  const bookedRead: Promise<BookedDay[] | null> = (async () => {
    try {
      const rows = await fetchVendorRoomEvents(supabase, vendorId);
      return collapseToPickerDays(rows, phTodayIso())
        .filter((b) => b.when !== 'past')
        .map((b) => ({ eventId: b.eventId, eventName: b.eventName, bookedDate: b.bookedDate }));
    } catch (err) {
      logQueryError('VendorShopPage.bookedDays', err, { vendorId });
      return null;
    }
  })();

  // 📂 The Upload doors (hero · Cover · Logo menus): the uploader's free room and wallet, beside the batch.
  const uploadFactsRead = readPortfolioUploadFacts(supabase, vendorId, portfolio, ownRead.then((own) => own?.tier_state ?? null));

  // 🛍 THE STORE'S LAYOUT (Store drawing v12, owner 23 Nov 2026): the Shop's three rows in one column (which graphs,
  // badges and tools, in the shop's order) — and each paid tool's state (bought · plan · price), the storage
  // meter and the saved payment plans. Started here, awaited in the one wait below.
  const storeAdmin = createAdminClient();
  const layoutRead = readStoreLayout(supabase, vendorId);
  // ⚡ The tool facts start NOW, beside the layout read (they take its promise and wait for it only at the end).
  const toolFactsRead = readStoreToolFacts(supabase, storeAdmin, vendorId, (profile.services ?? []) as string[], layoutRead);
  const storedRead = readStoredBytesWithoutMeasuring(storeAdmin, vendorId);
  const plansRead = readPayPlanTemplates(supabase, vendorId).catch((err: unknown) => {
    logQueryError('shop.readPayPlanTemplates', err, { vendor_profile_id: vendorId });
    return { status: 'unread' as const };
  });

  // ─── THE ONE WAIT ────────────────────────────────────────────────────────
  const [own, verifyApp, { logoUrl, logoUnavailable }, serviceRows, scanSettings, facts, rewards, coverUrl, hero, booked, uploadFacts, layout, toolFacts, stored, plans] = await Promise.all([
    ownRead,
    verifyAppRead,
    logoRead,
    serviceRowsRead,
    scanSettingsRead,
    factsRead,
    rewardsRead,
    coverRead,
    heroRead,
    bookedRead,
    uploadFactsRead,
    layoutRead,
    toolFactsRead,
    storedRead,
    plansRead,
  ]);
  const bundles = await bundlesRead;
  // 🔒 THE BUNDLE MAKER'S LOCK — the same `canUse` the save asks (lib/locks.ts). Unread: no lock row is drawn and the
  // save still refuses on the server, which reads it again.
  const lockShop = await lockRead;
  const bundleLock: LockNeed | null =
    lockShop && !canUse('bundleMaker', lockShop).ok
      ? { kind: 'verify', progress: papersProgress(verifyApp ? { done: countCompleteRequiredSlots((verifyApp.doc_uploads ?? {}) as DocUploadMap), of: REQUIRED_DOC_COUNT } : null) }
      : null;

  const completion = businessProfileChecklist(profile);
  // S-3: a REFUSED application read and "no application" both arrive as null — only the log tells them apart.
  const verifyUnread = soft.broke('latestApplication');
  const verifyUploads = (verifyApp?.doc_uploads ?? {}) as DocUploadMap;
  // ⭐ THE SHOP'S ONE RATING (L6 · S2, `lib/shop-rating.ts`) — the trusted aggregate, said by the one rule Analytics and
  // Your page use too.
  const shopRating = shopRatingOf(facts?.trusted ?? null);

  // 🏅 The approved shelf (lib/shop-badge-shelf.ts): Verified + the five v84 badges, from the reward engine's own counts.
  // Nothing read at all = the row says "Couldn't load your badges", never a shelf of unread tiles.
  const badges = !facts && !rewards ? null : shopBadgeShelf({
    counts: rewards?.facts ?? null,
    verified: facts ? facts.verified : (rewards?.facts.verified ?? null),
    granted: rewards?.granted ?? null,
    names: rewards?.names,
  });

  return {
    businessName,
    initials: deriveInitials(businessName),
    logoUrl,
    logoFrame: readLogoFrame(profile),
    coverUrl,
    slug: profile.business_slug ?? null,
    city: profile.location_city ?? null,
    // 💳 S-2 (supplier audit 2026-11-17): `own` is null ONLY when the shop's own row was refused (the profile above
    // was read, so the row exists). `planWord(null)` is "Free" — a refused read must never tell a paying shop that.
    planLabel: own ? planWord(own.tier_state ?? null) : null,
    isVerified: profile.public_visibility === 'verified',
    websiteLive: Boolean(profile.business_slug) && isPubliclyVisible(profile.public_visibility),
    logoUnavailable,
    verify: {
      unread: verifyUnread,
      status: (verifyApp?.status as VerifyStatus) ?? null,
      requiredDocsIn: requiredDocsComplete(verifyUploads),
      requiredIn: countCompleteRequiredSlots(verifyUploads),
    },
    serviceRows,
    scanSettings,
    badges,
    // Honest zero: no trusted review → no rating word; unread → "—" (null).
    rating: shopRatingFigure(shopRating),
    reviews: shopRatingCountWords(shopRating),
    // RW-311: this counts events FINISHED on Setnayan (the Events badge's own number) — said so, so "0 events done"
    // next to the shop's open bookings never reads as a contradiction (a booked event is not done until its day).
    events: facts?.completedEvents == null ? null : `${formatCount(facts.completedEvents)} ${facts.completedEvents === 1 ? 'event' : 'events'} done`,
    // 🏅 The SAME filter the public shop hero applies to `shopBadges` (milestone + award circles; Verified is the seal).
    earned: facts
      ? shopBadges({ ...facts, verified: false }).filter((b) => b.kind === 'milestone' || b.kind === 'award')
      : null,
    // 🔒 The header's next step IS the Completed bookings tile's goal (one ladder, one goal — lib/shop-badge-shelf.ts).
    nextBadge: shelfNextBadgeLine(badges),
    analytics: { supabase, userId: user.id, profile },
    hero,
    heroCaption:
      hero.kind === 'photo'
        ? coverIsYourPagePick(portfolio, own?.microsite_hero_photo_key)
          ? 'Cover · Your page'
          : 'Cover · first photo'
        : null,
    booked,
    services: (profile.services ?? []) as string[],
    bundles,
    bundleLock,
    // The logo is its own first step on Today, not a hidden 'field left' (`profileGaps`, owner 2026-10-22).
    fieldsLeft: profileGaps(completion).fieldsLeft,
    logoItem: completion.items.find((i) => i.key === 'logo') ?? null,
    logoFields: logoFieldData(profile, logoUrl),
    uploadFacts,
    formsSaved: own && Array.isArray(own.vendor_forms) ? own.vendor_forms.length : null,
    spacesCount: own && Array.isArray(own.vendor_schedule_pools) ? own.vendor_schedule_pools.length : null,
    layout,
    // 🟢 A widget no online card serves stays on the row, greyed with its line (DECISION_LOG 3a2419fd).
    mine: yourTools(toolFacts).map((r) => ({ key: r.tool.key, off: r.status.kind === 'no_card' ? noCardWords(r.status.category) : undefined })),
    // The plan is the shop's own row's; unread → the meter says "Couldn't load" (never a 0 against a guessed plan).
    storage: {
      meter: own ? storageMeter(own.tier_state ?? null, stored) : { kind: 'unread' },
      next: own ? (nextStoragePlan(own.tier_state ?? null) ? planWord(nextStoragePlan(own.tier_state ?? null)) : null) : null,
    },
    plansSaved: plans.status === 'ok' ? plans.plans.length : null,
    offerTile: {
      // S-4: an unread own row falls back to the profile's measured visibility — never a lock on a verified shop.
      verified: own ? own.verification_state === 'verified' : profile.public_visibility === 'verified',
      total: own && Array.isArray(own.vendor_offers) ? own.vendor_offers.length : null,
      running:
        own && Array.isArray(own.vendor_offers)
          ? own.vendor_offers.filter((o) => offerStatus({ ...blankOffer(), isOn: o.is_on, untilDate: o.until_date, who: (o.who as OfferWho) ?? 'everyone', firstNCap: o.first_n_cap, firstNTaken: o.first_n_taken ?? 0 }, phTodayIso()).k === 'run').length
          : null,
      papers: papersProgress(verifyUnread ? null : { done: countCompleteRequiredSlots(verifyUploads), of: REQUIRED_DOC_SLOT_KEYS.size }),
    },
    fairSweep: { vendorId, shopName: profile.business_name ?? null, tagline: profile.tagline ?? null },
  };
}

/** The logo row's data — the same shape Your details builds (`details-data.ts`); only the logo row reads it here. */
function logoFieldData(profile: VendorProfileRow, logoUrl: string | null): ProfileFieldData {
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
    // Only the logo row reads this data here — the "Services covered" row is never drawn from it.
    serviceCategoryCount: 0,
    extraServiceLeaves: [],
    vendorProfileId: profile.vendor_profile_id,
  };
}

/** A sheet opened before its streamed body landed — the same words the sheet says for a body still on its way. */
function SheetOpening({ line = 'Opening…' }: { line?: string }) {
  return (
    <p role="status" className="py-4 text-[13.5px] text-ink/60">
      {line}
    </p>
  );
}

/** The streaming stand-in: the section's own heading and one card's height, so nothing jumps when the carousel lands. */
function AnalyticsPlaceholder() {
  return (
    <section aria-busy="true" aria-label="Analytics, loading" data-shop-analytics-loading="" className="scroll-mt-24">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-5">
        <span className="sn-eye">Analytics</span>
      </div>
      <div className="px-4">
        <Sk className="h-[260px] rounded-2xl" />
      </div>
    </section>
  );
}

/** 🏅 The badges on the Shop: the ones the shop chose, in its order (any number), else the three closest (`followedBadges`). */
function followedTiles(tiles: ShelfTile[], layout: StoreLayout | null): ShelfTile[] {
  const { keys } = followedBadges(layout?.badges ?? null, tiles);
  return keys.map((k) => tiles.find((t) => t.key === k)).filter((t): t is ShelfTile => !!t);
}

/** The services head's line — one plain sentence; the counts live in the pinned row. */
const SERVICES_LINE = 'Your bundles first, then each service you offer.';
/** "1 bundle · 2 cards · 1 live" — what the compressed row keeps. Unread and zero counts are left out, never "0 bundles". */
function servicesCompact(d: ShopData): string {
  const n = (x: number, one: string, many: string) => `${formatCount(x)} ${x === 1 ? one : many}`;
  const bits: string[] = [];
  if (packageAuthoringEnabled() && d.bundles && d.bundles.length > 0) bits.push(n(d.bundles.length, 'bundle', 'bundles'));
  // Cards and live CARDS — one unit (lib/shop-services-summary.ts `cardsLiveBits`).
  bits.push(...cardsLiveBits(d.serviceRows));
  return bits.join(' · ');
}
/** How many service cards the shop has — null when the rows were unread. */
function cardsOf(d: ShopData): number | null {
  return d.serviceRows === null ? null : d.serviceRows.reduce((t, r) => t + r.cards, 0);
}
/** Each service's "Tools on every event" line (the Event Hub's own tools), keyed by its coverage id. */
function toolsByCoverage(d: ShopData): Record<number, string> {
  const out: Record<number, string> = {};
  for (const r of d.serviceRows ?? []) {
    if (r.coverageId == null) continue;
    const t = [...r.tools, ...(r.scanner ? [r.scanner] : [])].join(' · ');
    if (t) out[r.coverageId] = t;
  }
  return out;
}

async function ShopHome({
  searchParams,
}: {
  searchParams: Promise<ServicesManagerSearch & Record<string, string | string[] | undefined>>;
}) {
  let data: ShopData | 'no-vendor' | null;
  try {
    data = await loadShopData();
  } catch (err) {
    const digest = (err as { digest?: unknown } | null)?.digest;
    if (typeof digest === 'string' && digest.startsWith('NEXT_')) {
      throw err;
    }
    // eslint-disable-next-line no-console
    console.error('[/vendor-dashboard/shop] loader failed', err);
    data = null;
  }

  if (data === 'no-vendor') redirect('/open-shop');

  if (!data) {
    return (
      <section className="mx-auto w-full max-w-6xl tab:max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">My Shop</h1>
          <p className="max-w-prose text-base text-ink/65">Everything that defines your shop and your reach.</p>
        </header>
        {/* 🔎 `data` is null ONLY when the loader threw — a shop with no profile already left for /open-shop above.
            So this is "we could not read your shop", never "set one up": that door invited a supplier who HAS a
            shop to make a second one (supplier dashboard audit, 2026-11-17). */}
        <div className="space-y-4" data-shop-unread="">
          <CouldNotLoad what="your shop" />
          <Link href="/vendor-dashboard/shop" className="button-primary inline-flex min-h-11 items-center gap-2" data-tour="shop-details">
            Try again
            <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </section>
    );
  }

  // Canonical vendor URL is the bare-root alias (www.setnayan.com/{slug}).
  const publicPath = data.slug ? `/${data.slug}` : null;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  const shareUrl = data.slug ? ownPageUrl(siteOrigin(), data.slug, 'link') : null; // 💳 shared BY the supplier: ?src=own · 🏷 via=link
  const cover: CoverData = {
    name: data.businessName,
    initials: data.initials,
    logoUrl: data.logoUrl,
    logoFrame: data.logoFrame,
    logoUnavailable: data.logoUnavailable,
    coverUrl: data.coverUrl,
    city: data.city,
    verified: {
      isVerified: data.isVerified,
      inReview: data.verify.status === 'pending_review' || data.verify.status === 'in_review',
      papersIn: data.verify.requiredIn,
      unread: data.verify.unread,
      papersOf: REQUIRED_DOC_COUNT,
    },
    rating: data.rating,
    reviews: data.reviews,
    events: data.events,
    earned: data.earned,
    nextBadge: data.nextBadge,
    planLabel: data.planLabel,
    publicPath,
    websiteLive: data.websiteLive,
    slug: data.slug,
    shareUrl,
    hero: data.hero,
    heroCaption: data.heroCaption,
    uploadFacts: data.uploadFacts,
    storage: data.storage,
  };
  const qrSearch = { et: one('et'), cat: one('cat'), mode: one('mode') };
  const scanners: ScannerLine[] | null =
    data.serviceRows === null || data.scanSettings === null
      ? null
      : data.serviceRows.filter((r) => r.coverageId != null).map((r) => ({ coverageId: r.coverageId!, label: r.label, choice: scannerChoiceOf(data.scanSettings!.get(r.coverageId!)) }));

  return (
    <>
      {/* From 1280 the tab takes the body's width (final check B11): 320 side column + the cards beside it. */}
      <div className="mx-auto w-full max-w-3xl pb-32 xl:max-w-none" data-shop-tab="">
        {/* 🗂 Every cover sheet's body comes WITH the page (the picked client's pattern, `clients/[eventId]/_pages/switch.tsx`):
            Promote · QR · ⚙ stream in their own <Suspense> (the cover never waits for them), Logo · Cover are drawn from
            what the page already read. Opening or closing one is client state + `history.replaceState` — no request
            (guard: the-shop-sheets-open-without-a-request). The address still opens a sheet on arrival. */}
        <ShopCover
          d={cover}
          gearBody={<Suspense fallback={<SheetOpening line="Opening your settings…" />}>{shopGearBodyAlways(sp)}</Suspense>}
          promoteBody={
            <Suspense fallback={<SheetOpening />}>
              <PromoteBody search={qrSearch} part="promote" />
            </Suspense>
          }
          qrBody={
            <Suspense fallback={<SheetOpening />}>
              <PromoteBody search={qrSearch} part="qr" />
            </Suspense>
          }
          logoBody={
            <div className="space-y-3" data-shop-logo-view="">
                {data.logoUnavailable ? <CouldNotLoad what="your logo" /> : null}
                {/* 📷 One short menu (owner 9 Nov, Facebook's profile photo): See · Upload (the picker, then the shipped
                    framer) · Adjust. */}
                <LogoPhotoMenu logoUrl={data.logoUrl} logoItem={data.logoItem} logoFields={data.logoFields} isVerified={data.isVerified} />
              </div>
          }
          coverBody={
            <div className="space-y-3" data-shop-cover-view="">
                {/* 📷 One short menu (owner 9 Nov, Facebook's cover photo): See · Upload (the picker, in place) · Choose
                    (Your page's Pick from Portfolio). It still goes live with Your page's Apply. */}
                <CoverPhotoMenu coverUrl={data.coverUrl} facts={data.uploadFacts} chooseHref={`${PAGE_HREF}#cover`} />
              </div>
          }
        />
        {/* 🎁 Pays a newly earned badge's reward AFTER this page has drawn — the render itself only reads. */}
        <BadgeRewardSweep />
        {/* The old anchors still land here, once each (links already sent: notifications, bookmarks). */}
        <span id="d1" className="block scroll-mt-24" aria-hidden />
        <span id="get-verified" className="block scroll-mt-24" aria-hidden />
        <span id="manage-shop" className="block scroll-mt-24" aria-hidden />
        <span id="getting-paid" className="block scroll-mt-24" aria-hidden />

        {/* 🧭 No loose rows under the cover (Build 2 §10 #31): Your page is the Shop ⚙'s first row, Your details is the
            top-right account sheet's, and the inspiration library's door is Portfolio's (its tab, `pageHome`). */}

        {/* 📸 Photos couples shared for a service card, waiting for Approve — draws nothing when none. */}
        <div className="px-4">
          <Suspense fallback={null}>
            <CouplePhotosToAnswer />
          </Suspense>
          {/* 🚫 "Edit your name" — the fair-presentation sweep of this shop's live names (owner 2026-11-08). Streamed:
              the cover never waits; draws nothing when every name is fine; never takes anything down. */}
          <Suspense fallback={null}>
            <FairSweepNotice vendorProfileId={data.fairSweep.vendorId} shopName={data.fairSweep.shopName} tagline={data.fairSweep.tagline} />
          </Suspense>
        </div>

        {/* 🖥 SHOP ON A COMPUTER — layout A (owner 16 Nov, DECISION_LOG "SUPPLIER DESKTOP MAIN PAGES APPROVED", picks 3–5):
            from 1280 the analytics, badges and Makers are one side column beside the service cards; the analytics
            carousel lays out as a grid and the cards go 2 across (3 from 1600). Below 1280 both wrappers draw nothing
            (`display: contents`) — the phone is unchanged. The grid lives in `_components/supplier-frame.css`. */}
        <div data-shop-desk="">
        {/* 🧰 SERVICES COME STRAIGHT AFTER THE HERO (walkthrough 5 § 2a, owner 1 Dec 2026 "Build all"): the reason for this
            page used to start ~1.6 screens down, under Analytics, Badges and the Makers. On a computer the side column
            still sits LEFT of the cards — `supplier-frame.css` pins each to its column, so DOM order is the phone's. */}
        {/* 🧰 YOUR SERVICES — ONE list (Build 3 Lane E items 5–7; owner: *"Bundles should be first and the services grouped
            in categories under. They are all services"*): the head (compresses into one sticky row; its ＋ = New bundle ·
            New service) → BUNDLES → every service card, grouped Group › Category (the one taxonomy). No Coverage · Service
            cards · Tools picker, no "Add a service or coverage" dropdown, no second "+ Add a service" link. */}
        <section className="px-4 pt-3" id="services" aria-labelledby="shop-services-h" data-shop-services="" data-tour="shop-services">
          <ShopServicesHead
            line={SERVICES_LINE}
            compact={servicesCompact(data)}
            serviceHref={SERVICE_MAKER_HREF}
            bundlesOn={packageAuthoringEnabled()}
          />
          {/* 📦 BUNDLES FIRST — the shipped packages; the old Bundles card's anchor still lands here. */}
          <span id="packages" className="block scroll-mt-24" aria-hidden />
          {packageAuthoringEnabled() ? <ShopBundles bundles={data.bundles} cards={cardsOf(data)} lock={data.bundleLock} /> : null}
          <p hidden className="py-3 text-[14px] text-ink/65" data-shop-cards-none="">
            No services match that search.
          </p>
          <VendorServicesManager search={sp} basePath="/vendor-dashboard/shop" toolsByCoverage={toolsByCoverage(data)} />
          {/* ＋ Services end in their own tile (Store drawing v10, F0): the Card Maker, as the head's ＋ › New service. */}
          <NewThingTile
            layout="ghost"
            href={SERVICE_MAKER_HREF}
            label="Add a service"
            className="mt-3 flex min-h-16 items-center justify-center gap-2 text-sn-lg font-semibold text-ink"
            data-shop-service-add=""
          >
            <Plus aria-hidden className="h-5 w-5 text-[color:var(--m-slate-2)]" strokeWidth={2} />
            Add a service
          </NewThingTile>
        </section>
        <div data-shop-desk-side="">
        {/* 📊🎠 ANALYTICS — THE CAROUSEL, AND THE ONLY ANALYTICS (owner 11 Nov 2026: "Analytics should be the carousel" ·
            "one long carousel" · the window "inside each card"). Every graph once, each card with its own 30 days / 12
            months switch; tap = it rises with ONE recommendation. Owners and admins only. Streamed: the cover draws
            first, the carousel arrives in place of a same-height placeholder; the badge row stays directly under it. */}
        <Suspense fallback={<AnalyticsPlaceholder />}>
          <OneAnalyticsSection {...data.analytics} store={{ graphs: data.layout?.graphs ?? null, addHref: routes.vendorDashboard.shop.store.shelf('graphs') }} />
        </Suspense>

        {/* 🏅 BADGES — the three the shop follows (or the three closest to their next step), each with what is left;
            "See all" opens the Badges page, "Add a badge" the Store’s Badges shelf, "Edit" arranges them (Store drawing v12). */}
        <ShopBadgeRow
          tiles={data.badges ? followedTiles(data.badges, data.layout) : null}
          shopName={data.businessName}
          seeAllHref={routes.vendorDashboard.shop.badges()}
          addHref={routes.vendorDashboard.shop.store.shelf('badges')}
        />

        {/* 🧰📋 YOUR TOOLS, THEN TEMPLATES (Store drawing v10, owner 23 Nov 2026 — after the numbers and the badges): the
            tools this shop uses with "Add a tool" into the Store, then Chat forms · Card forms · Offer maker · Payment plan. */}
        <ShopMakers
          scanners={scanners}
          formsBody={shopFormsBody(sp)}
          templatesBody={shopTemplatesBody(sp)}
          formsSaved={data.formsSaved}
          spacesCount={data.spacesCount}
          categories={(data.serviceRows ?? []).map((r) => r.label)}
          services={data.services}
          booked={data.booked}
          offers={data.offerTile}
          mine={data.mine}
          addToolHref={routes.vendorDashboard.shop.store.shelf('tools')}
          plansSaved={data.plansSaved}
        />
        </div>

        </div>
      </div>
      {/* 👍 Tools in the lower third — Search services · Show & sort (the ＋ is the "Add a service" tile now). */}
      <ShopServicesThumb />
    </>
  );
}

/* ── My Shop hub ─────────────────────────────────────────────────────────────
 * Contracts and Proposals left this page 2026-08-26 (they live beside the customer); More tools went to Settings
 * 2026-10-21; and the LAST fold, Manpower, left on 2026-11-09 (Build 3 Lane E, owner: *"Remove manpower gigs lets not
 * deal with this first"* — no door anywhere for now; `/vendor-dashboard/manpower` and its data are untouched). So Shop
 * has no folds. Old `?open=…` links still land here; `#shop-folds` keeps its anchor. */
import { Suspense } from 'react';
import { shopGearBodyAlways } from './_components/shop-settings-body';
import { BadgeRewardSweep } from '../_components/badge-reward-sweep';
import { shopFormsBody } from './_components/shop-forms-body';
import { NewThingTile } from '@/app/_components/collection-card';
import { Sk } from '@/components/skeletons';

export default async function VendorShopHub({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // `open` is canonical; `tab` is the legacy alias the old redirect stubs emit.
  const openRaw =
    (typeof sp.open === 'string' && sp.open) ||
    (typeof sp.tab === 'string' && sp.tab) ||
    null;
  // HOW CLIENTS PAY YOU left these folds for Your details (step 5, 2026-10-14). An
  // old `?open=payments` / `?tab=payments` link — the payout nudge's, a bookmark —
  // lands on that fold, with any flash it carried.
  if (openRaw === 'payments') {
    const qs = new URLSearchParams();
    for (const k of ['msg', 'error'] as const) {
      const v = sp[k];
      if (typeof v === 'string' && v) qs.set(k, v);
    }
    const query = qs.toString();
    redirect(`/vendor-dashboard/profile${query ? `?${query}` : ''}#pay`);
  }
  // MORE TOOLS is Settings' fold now (2026-10-21, item 3) — one door, not two.
  if (openRaw === 'tools') redirect('/vendor-dashboard/settings#more-tools');

  return (
    <>
      {/* Home stays on top: identity · the door rows · services. */}
      <ShopHome searchParams={Promise.resolve(sp) as never} />

      {/* The folds' old anchor — links already sent still land at the foot of Shop. */}
      <span id="shop-folds" className="block scroll-mt-24" aria-hidden />
    </>
  );
}
