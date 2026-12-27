/**
 * /v/[slug]/booth — "Walk into my booth", the public 3D booth showcase for one
 * vendor (3D Booth Ads · Part C). A shareable link to the vendor's OWN branded
 * 3D booth (chassis + mascot staff + Pro logo sign) in a small orbitable room.
 *
 * Gates (public-facing, graceful — never a raw notFound for a real vendor unless
 * they're not publicly visible at all):
 *   · not publicly visible / unverified → notFound (same as /v/[slug]).
 *   · not Pro/Enterprise (the entitlement) OR a category with no booth →
 *     a soft "3D booth isn't set up yet" card + a link to their profile.
 * Otherwise: the Canvas showcase.
 */

import { shopPath } from '@/lib/shop-address';
import { arrivalParams, withShopArrival } from '@/lib/shop-back';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { isPubliclyVisible, type VendorPublicVisibility } from '@/lib/vendor-visibility';
import { type Lab3DBooth } from '@/lib/seating-3d';
import { boothTierCanBrand } from '@/lib/booth-branding-tier-gate';
import { effectiveSeoTier } from '@/lib/vendor-seo-tier';
import { actionButtonClass } from '@/components/action-button-class';
import { ChevronLeft } from 'lucide-react';
import { resolveVendorCategory } from '@/lib/vendor-packages';
import { boothTemplateFor } from '@/app/_components/plan3d/kit/booth-templates';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveVendorDisplayName } from '@/lib/vendors';
import { isTrueNameTier } from '@/lib/vendor-tier-caps';
import { BoothShowcaseLoader } from './booth-showcase-loader';
import { envFlagEnabled } from '@/lib/env-flag';
import { wholeSlug } from '@/lib/whole-slug';

export const dynamic = 'force-dynamic';

/** Flag-gated (off by default) — the public showcase route doesn't exist until
 *  the owner has eyeballed the WebGL booth. Exported so /v/[slug] hides its
 *  "Walk into my booth" link in lock-step. */
export const PLAN3D_BOOTH_SHOWCASE_ENABLED = envFlagEnabled(process.env.NEXT_PUBLIC_PLAN3D_BOOTH_SHOWCASE);

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ src?: string; event?: string; via?: string; utm?: string }> };

type BoothVendorRow = {
  vendor_profile_id: string;
  business_name: string | null;
  business_slug: string | null;
  services: string[] | null;
  location_city: string | null;
  logo_url: string | null;
  tier_state: string | null;
  tier_expires_at: string | null;
  public_visibility: VendorPublicVisibility;
  verification_state: string | null;
  name_revealed_at: string | null;
  screen_name: string | null;
};

async function fetchBoothVendor(
  slug: string,
): Promise<BoothVendorRow | 'unreadable' | null> {
  const admin = createAdminClient();
  // A refused read here is answered exactly like "this shop is not public" —
  // a 404 on a real, verified supplier's booth. Kept distinguishable so the
  // caller can tell "no such booth" from "we could not check".
  const { data, error } = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, business_name, business_slug, services, location_city, logo_url, tier_state, tier_expires_at, public_visibility, verification_state, name_revealed_at, screen_name',
    )
    .ilike('business_slug', wholeSlug(slug))
    .maybeSingle();
  if (error) {
    console.error('[booth] supplier read refused', error);
    return 'unreadable';
  }
  return (data as BoothVendorRow | null) ?? null;
}

/** The ANONYMITY-SAFE display name — same resolver the main profile uses, so a
 *  non-name-revealed tier (free/verified) shows its screen-name placeholder, not
 *  the real business_name. (Pro/Enterprise reveal day-1, so the Canvas path — Pro
 *  only — shows the real name unchanged.) NEVER use raw business_name here. */
function boothDisplayName(vendor: BoothVendorRow): string {
  return resolveVendorDisplayName({
    business_name: vendor.business_name,
    name_revealed_at: vendor.name_revealed_at,
    primary_canonical_service: vendor.services?.[0] ?? null,
    location_city: vendor.location_city,
    services: vendor.services ?? null,
    screen_name: vendor.screen_name ?? null,
    // Open-it-up lock: a VERIFIED vendor's name is never gated (any tier).
    isPaidTier: isTrueNameTier(vendor.tier_state ?? null),
    is_verified: vendor.verification_state === 'verified',
  });
}

/**
 * Resolves a stored asset value (which may be an `r2://bucket/key` reference,
 * NOT a URL) into something a browser can actually fetch. Same helper shape the
 * public profile page uses — see `app/v/[slug]/page.tsx`.
 *
 * Swallows presign failures on purpose: the logo only brands the booth sign, and
 * an unbranded booth is a far better outcome on a public page than a 500 because
 * an R2 signature could not be minted (e.g. R2 unset on a preview env).
 */
async function resolveDisplayUrl(value: string | null | undefined): Promise<string | null> {
  try {
    return await displayUrlForStoredAsset(value);
  } catch {
    return null;
  }
}

/** The vendor's booth category (first service that maps to a booth), or null. */
function boothCategoryFor(services: string[] | null): ReturnType<typeof resolveVendorCategory> | null {
  for (const s of services ?? []) {
    const c = resolveVendorCategory(s);
    if (c !== 'misc') return c;
  }
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const vendor = await fetchBoothVendor(slug);
  // Only title with a name when the route is actually reachable AND the vendor is
  // public + verified — otherwise a generic title (never fetch-and-name an
  // ungated vendor). Always via the anonymity-safe resolver.
  const eligible =
    PLAN3D_BOOTH_SHOWCASE_ENABLED &&
    !!vendor &&
    vendor !== 'unreadable' &&
    isPubliclyVisible(vendor.public_visibility) &&
    vendor.verification_state === 'verified';
  const name = eligible ? boothDisplayName(vendor) : 'a supplier';
  const title = eligible ? `Walk into ${name}'s booth · Setnayan` : 'Supplier booth · Setnayan';
  const description = eligible
    ? `Step inside ${name}'s 3D booth — a walk-around preview on Setnayan.`
    : 'A 3D booth showcase on Setnayan.';
  return {
    // The document title goes through the root layout's `template: '%s · Setnayan'`, so it drops the brand here
    // ("Supplier booth · Setnayan · Setnayan", logged-out crawl #20); the share cards keep the full `title`.
    title: title.replace(/ · Setnayan$/, ''),
    description,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

function SoftGate({ shopHref, name, message }: { shopHref: string; name: string; message: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#efe9dd] p-6 text-center">
      <div className="max-w-sm">
        <p className="text-lg font-medium text-[#1a1a1a]">{name}</p>
        <p className="mt-2 text-sm text-black/60">{message}</p>
        <Link
          href={shopHref}
          className="mt-5 inline-block rounded-xl bg-black/[0.06] px-4 py-2 text-sm text-[#1a1a1a] hover:bg-black/10"
        >
          Back to {name}&rsquo;s shop page
        </Link>
      </div>
    </main>
  );
}

export default async function VendorBoothShowcasePage({ params, searchParams }: Props) {
  if (!PLAN3D_BOOTH_SHOWCASE_ENABLED) notFound();
  const { slug } = await params;
  // The shop page again, carrying where the visit came from (lib/shop-back.ts) — so its back door survives the booth.
  const shopHref = withShopArrival(`${shopPath(slug)}`, arrivalParams((await searchParams) ?? {}));
  const vendor = await fetchBoothVendor(slug);

  // 🔑 A REFUSED READ IS NOT "THIS BOOTH IS NOT PUBLIC". The 404 below is the
  // right answer for an unlisted or unverified shop; giving it to a real,
  // verified supplier because a query was rejected tells every visitor their
  // booth does not exist, on a page they may be linking to from elsewhere.
  if (vendor === 'unreadable') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">We couldn&rsquo;t open this booth</h1>
        <p className="mt-3 text-sm text-ink/70">
          Something went wrong loading it — this is <strong>not</strong> a sign the shop
          has closed or gone private. Please reload in a moment.
        </p>
      </main>
    );
  }

  // Same public gate as the profile page — an unlisted/unverified vendor 404s.
  if (!vendor || !isPubliclyVisible(vendor.public_visibility) || vendor.verification_state !== 'verified') {
    notFound();
  }

  // Anonymity-safe name (never raw business_name). Pro/Enterprise reveal day-1,
  // so the Canvas path (Pro-gated below) shows the real name; a non-Pro vendor
  // that only reaches the SoftGate stays anonymized.
  const name = boothDisplayName(vendor);

  // Entitlement: the 3D booth showcase rides the same tier gate that brands a
  // booth — a Pro/Enterprise perk today, and open to EVERY tier once the tiered
  // add-on model is live (3D Plan Ads is then a buyable add-on on Free/Solo too,
  // so they get to preview what they'd be buying). A gated vendor gets a soft
  // card, not a broken canvas.
  // 🔒 A paid plan that has run out is Free here too (final check A1-136), the same rule the shop page uses.
  if (!boothTierCanBrand(effectiveSeoTier({ tier_state: vendor.tier_state, tier_expires_at: vendor.tier_expires_at }))) {
    return <SoftGate shopHref={shopHref} name={name} message="A 3D booth showcase is a Pro feature — this supplier hasn't set theirs up yet." />;
  }

  const category = boothCategoryFor(vendor.services);
  if (!category) {
    return <SoftGate shopHref={shopHref} name={name} message="This supplier's service doesn't have a 3D booth yet." />;
  }

  // Resolve the logo ONCE, before the booth object is built. `logo_url` holds an
  // `r2://bucket/key` reference, not a URL — handing the raw value to the booth
  // sign renders nothing at all, silently.
  const boothLogoUrl = await resolveDisplayUrl(vendor.logo_url);

  // Build the synthetic booth (centre-back so it faces the camera) + brand it
  // with the resolved logo. If the category has no booth template, soft-gate.
  const booth: Lab3DBooth = {
    id: vendor.vendor_profile_id,
    kind: 'custom',
    label: '',
    xPct: 50,
    yPct: 42,
    vendor: {
      name,
      category,
      // Already resolved above. A signing failure degraded to null there, so the
      // booth renders unbranded rather than 500-ing the public page.
      logoUrl: boothLogoUrl,
      tier: vendor.tier_state,
      slug: vendor.business_slug,
      bookable: true,
      // The vendor's OWN booth showcase is a PREVIEW of the perk (already
      // tier-gated by the boothTierCanBrand SoftGate above) — brand it so
      // they see what the 3D Booth add-on renders in couples' plans. Not a real
      // couple's published plan, so it does not require the paid entitlement.
      boothAddonActive: true,
    },
  };
  if (!boothTemplateFor(booth)) {
    return <SoftGate shopHref={shopHref} name={name} message="This supplier's service doesn't have a 3D booth yet." />;
  }

  return (
    <>
      <BoothShowcaseLoader booth={booth} vendorName={name} />
      {/* The way back (final check A1-126): the canvas fills the screen and had no exit, in the installed app none at all.
          The same link the not-set-up state already shows. */}
      <Link href={shopHref} className={`fixed left-[calc(var(--sn-safe-l)+1rem)] top-[calc(env(safe-area-inset-top)+1rem)] z-10 ${actionButtonClass('neutral')}`}>
        <ChevronLeft aria-hidden strokeWidth={1.9} />
        <span className="lbl">Back to {name}&rsquo;s shop page</span>
      </Link>
    </>
  );
}
