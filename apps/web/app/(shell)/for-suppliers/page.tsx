/**
 * /for-suppliers — "Run the business you already have."
 *
 * 🆕 REBUILT 2026-11-20 to the owner-approved drawing `prototypes/for_suppliers_2026-11-20/` (spec corpus), which
 * replaced the 6 Nov page ("Not just a place to sell. A place to stay."). Every line of the drawing ships only once
 * its build is live — see the header of `SupplierFrontPage` (`app/for-suppliers/_components/supplier-front-page.tsx`)
 * for what it shows instead. This file READS what it shows:
 *
 *   · the plan prices, year prices and the branch + seat add-ons → `getVendorPrices()` (the live catalog — never typed);
 *   · the booking fee → `getLiveBookingFeeSchedule()` + `isBookingFeeEnabled()` — the live schedule, never the code
 *     default (`fee-copy-reads-the-live-rate.test.ts`);
 *   (the 20 Nov drawing shows no sample-shop QR codes, so the page no longer draws them).
 *
 * 🧭 In the shell since 2026-11-04 (owner: *"the page is on the wrong shell"*): the front-door bar + rail come from
 * `app/(shell)/layout.tsx`, which also owns `force-dynamic` (`one-shell-mount.test.ts` forbids a page re-declaring
 * it). Full-bleed via `DOORWAY_BLEED_PATHS`. `/vendors` and `/for-vendors` still 308 here. Held by
 * `for-suppliers-wears-the-shell.test.ts` beside this file.
 */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { SupplierFrontPage } from '@/app/for-suppliers/_components/supplier-front-page';
import { growSpec } from '@/app/for-suppliers/_components/supplier-front-data';
import { isVendorFeatureGateEnabled } from '@/lib/vendor-feature-gate';
import { fetchV2CustomerCatalog, getVendorPrices } from '@/lib/v2-catalog';
import { fetchShopGiftBundles, fetchShopGiftPacks } from '@/lib/shop-gifts.server';
import { planCreditsFrom } from '@/lib/event-plans';
import { getLiveBookingFeeSchedule } from '@/lib/booking-fee-settings.server';
import type { BookingFeeSchedule } from '@/lib/booking-fee';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import { supplierCommissionPromise, supplierCommissionShort } from '@/lib/commission-promise';
import { BRAND_OG_IMAGES, BRAND_TWITTER_IMAGES } from '@/lib/brand-og';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLAN_PERIOD } from '@/lib/vendor-plan-change-words';
import { requestDoor } from '@/lib/door-request';
import { readCardTemplateCount } from '@/lib/supplier-toolkit-count';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { readViewerHasShop } from '@/lib/viewer-has-shop';
import { jsonLdText } from '@/lib/json-ld';

/** The service-role client, or null where it cannot be made (a build with no key): every read then says "couldn't read". */
function createAdminClientOrNull() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

type VendorPrices = Awaited<ReturnType<typeof getVendorPrices>>;

const HEADLINE = 'Run the business you already have.';

/**
 * "Supplier Plus ₱… · Supplier Pro ₱…" — only the tiers whose price was READ. A tier whose
 * catalog row came back empty is left out of the copy entirely; it is never
 * priced from a typed fallback. `''` when nothing was readable.
 */
function tierPriceCopy(
  p: VendorPrices,
  tiers: readonly ('solo' | 'pro' | 'enterprise')[],
  perEach = '',
): string {
  const price = {
    solo: p.soloMonthly,
    pro: p.proMonthly,
    enterprise: p.enterpriseMonthly,
  } as const;
  const name = { solo: 'Plus', pro: 'Pro', enterprise: 'Ultra' } as const;
  return tiers
    .filter((t) => price[t] !== null)
    .map((t) => `${name[t]} ${price[t]}${perEach}`)
    .join(' · ');
}

// DB-driven metadata — the tier prices come from getVendorPrices().
export async function generateMetadata() {
  // The LIVE booking-fee schedule, never the code default (audit 2026-10-12, item 5).
  const [p, fee] = await Promise.all([getVendorPrices(), getLiveBookingFeeSchedule()]);
  const all = ['solo', 'pro', 'enterprise'] as const;
  const allLine = tierPriceCopy(p, all);
  const title = `Setnayan for Suppliers · ${HEADLINE}${allLine ? ` · ${allLine} ${PLAN_PERIOD.slash}` : ''}`;
  // ONE plan list for every description (re-walk 24 Nov 2026: og:description named Plus and Pro only, so Ultra
  // dropped out of every link preview). Title, meta, og and twitter all read `all`. 🔒 lib/for-suppliers-previews-name-every-plan.test.ts
  const perBlock = tierPriceCopy(p, all, PLAN_PERIOD.slash);
  return {
    title,
    description: `Your clients, quotes and dates. One free place. No card needed. ${supplierCommissionShort(fee)} — your booking is free when you bring the event first.${perBlock ? ` ${perBlock}.` : ''}`,
    alternates: { canonical: '/for-suppliers' },
    openGraph: {
      images: BRAND_OG_IMAGES,
      title,
      description: `Your clients, quotes and dates. One free place · ${supplierCommissionShort(fee)} · free when you bring the event first.${perBlock ? ` ${perBlock}.` : ''}`,
      url: '/for-suppliers',
      type: 'website',
      siteName: 'Setnayan',
    },
    twitter: {
      images: BRAND_TWITTER_IMAGES,
      card: 'summary_large_image',
      title,
      description: `${HEADLINE} ${supplierCommissionShort(fee)}.${allLine ? ` ${allLine} ${PLAN_PERIOD.slash}.` : ''}`,
    },
  };
}

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(
  /\/$/,
  '',
);

// Schema.org pricing — supplier plan Offers (Supplier Plus / Supplier Pro / Supplier Ultra · prices
// from the live catalog, never hardcoded).
function forVendorsJsonLd(p: VendorPrices, fee: BookingFeeSchedule | null) {
  // An Offer is emitted only for a tier whose price was actually read.
  const offer = (
    id: string,
    name: string,
    description: string,
    price: number | null,
  ) =>
    price === null
      ? null
      : {
          '@type': 'Offer',
          '@id': `${SITE_URL}/for-suppliers#${id}`,
          name,
          description,
          price: String(price),
          priceCurrency: 'PHP',
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: String(price),
            priceCurrency: 'PHP',
            billingDuration: PLAN_PERIOD.isoDuration,
            unitText: PLAN_PERIOD.unitText,
          },
          availability: 'https://schema.org/InStock',
          seller: { '@id': `${SITE_URL}/#organization` },
          url: `${SITE_URL}/open-shop`,
        };
  const allLine = tierPriceCopy(p, ['solo', 'pro', 'enterprise']);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'Setnayan',
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icon-512.svg`,
        areaServed: { '@type': 'Country', name: 'Philippines' },
      },
      {
        '@type': 'WebPage',
        '@id': `${SITE_URL}/for-suppliers#webpage`,
        url: `${SITE_URL}/for-suppliers`,
        name: `Setnayan for suppliers · ${HEADLINE}${allLine ? ` · ${allLine} ${PLAN_PERIOD.slash}` : ''}`,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#organization` },
        audience: {
          '@type': 'BusinessAudience',
          audienceType: 'Wedding & event service suppliers in the Philippines',
          geographicArea: { '@type': 'Country', name: 'Philippines' },
        },
      },
      offer(
        'solo-vendor-subscription',
        'Plus (monthly plan)',
        // Lane J: the plan's caps, read (this said "1 marketplace category · solo operator" — Supplier Plus is 2 · 1 seat since 4 Nov).
        `${growSpec('solo')}. ${supplierCommissionPromise(fee)}`,
        p.num.soloMonthly,
      ),
      offer(
        'pro-vendor-subscription',
        'Pro (monthly plan)',
        // Lane J: was "3 marketplace categories · 3 team accounts" — Pro is 8 · 5 since 4 Nov.
        `${growSpec('pro')}. Plans are ${PLAN_PERIOD.billed}.`,
        p.num.proMonthly,
      ),
      offer(
        'enterprise-subscription',
        'Ultra (monthly plan)',
        // Lane J: was "All marketplace categories · reach up to 100 km" — Ultra is 15 categories, nationwide, since 4 Nov.
        `${growSpec('enterprise')}. Plans are ${PLAN_PERIOD.billed}.`,
        p.num.enterpriseMonthly,
      ),
      {
        '@type': 'BreadcrumbList',
        '@id': `${SITE_URL}/for-suppliers#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'For Suppliers', item: `${SITE_URL}/for-suppliers` },
        ],
      },
    ].filter((node) => node !== null),
  };
}

export default async function ForSuppliersPage() {
  // ONE batched read (house G2). 🎁 The gifts a shop can hand a couple — the shop-gift packs on sale (title + LIST price,
  // `platform_retail_catalog_v2`), then their 10+1 bundles — chained inside the batch; the plans' included Papic
  // credits from the customer catalogue. A refused read is null and the gift part says so, never ₱0.
  // 🧰 No special-tools start date any more (owner a02673ac, 23 Nov): a paid widget is bought once in the Toolkit and
  // works only on a paid plan, so the Toolkit's tags are the one paid list (`PAID_STORE_TOOLS`), with nothing to read.
  const admin = createAdminClientOrNull();
  // 🚪 On the supplier door (supplier.setnayan.com — lib/doors.ts) the page draws no way to the couple side.
  const door = await requestDoor();
  const [p, fee, giftRead, catalog, papicCapture, cardTemplates, hasShop] = await Promise.all([
    getVendorPrices(),
    getLiveBookingFeeSchedule(),
    admin
      ? fetchShopGiftPacks(admin)
          .then(async (packs) => ({ packs, bundles: packs ? await fetchShopGiftBundles(admin, packs) : null }))
          .catch(() => ({ packs: null, bundles: null }))
      : Promise.resolve({ packs: null, bundles: null }),
    fetchV2CustomerCatalog(),
    // 📷 The Toolkit lists the Papic camera only while its privacy switch is on; a refused read keeps it off.
    isVendorPapicCaptureEnabled().catch(() => false),
    // 🧰 The starting card templates the admin keeps — the one live part of the Toolkit's count (`toolkitTotal`); a
    // refused read is null and the page draws no number, never 0+.
    admin ? readCardTemplateCount(admin).catch(() => null) : Promise.resolve(null),
    // 🏪 A signed-in owner of a named shop is pointed at it, not pitched a new one (owner, 8 Dec 2026). The viewer is the
    // shell's own cached `getCurrentUser`; the one extra read is the shop's own row (`vendor_profiles_self`, the read
    // `/open-shop` decides on). Anything but a named shop seen — signed out, none, refused — is false: the page as drawn.
    getCurrentUser()
      .then(async (u) => (u ? readViewerHasShop(await createClient(), u.id) : false))
      .catch(() => false),
  ]);
  const credits = planCreditsFrom(catalog);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText(forVendorsJsonLd(p, fee)) }}
      />
      <main className="min-h-dvh">
        <SupplierFrontPage
          prices={{
            soloMonthly: p.soloMonthly,
            proMonthly: p.proMonthly,
            enterpriseMonthly: p.enterpriseMonthly,
            branch: p.branch,
            seat: p.seat,
            bySku: p.bySku,
          }}
          gifts={{ packs: giftRead.packs, bundles: giftRead.bundles, credits: { plusCredits: credits.plusCredits, proCredits: credits.proCredits } }}
          paywallOn={isVendorFeatureGateEnabled()}
          papicCapture={papicCapture}
          cardTemplates={cardTemplates}
          hasShop={hasShop}
          fee={{ schedule: fee, enabled: isBookingFeeEnabled() }}
          afterPlans={
            door ? undefined : (
            /*
              THE RETURN LEG (owner, 2026-09-22): /pricing points here, and this points back — named for WHOSE prices
              are on the other side, so it never reads as "see my pricing" on the page that is the supplier's pricing.
            */
            <div className="flex flex-wrap items-center gap-3" style={{ paddingTop: 8 }}>
              <p style={{ fontSize: 15, color: 'var(--m-slate-2)', margin: 0 }}>
                Planning your own event, or want to see what couples pay?
              </p>
              <Link href="/pricing" className="m-btn m-btn-ghost inline-flex shrink-0 items-center justify-center gap-2 text-sm">
                Couple pricing
                <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>
            )
          }
        />
      </main>
    </>
  );
}
