import { getCurrentUser } from '@/lib/auth';
import { loadClaimWordsFor } from '@/lib/service-card-checks.server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { micrositeCan } from '@/lib/vendor-microsite';
import { tierCaps, asVendorTier, firstPlanWith, FIRST_PAID_SIZE, TIER_LABEL } from '@/lib/vendor-tier-caps';
import { TemplateFail } from '@/app/_components/template-rows';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { DomainManager } from './_domain-manager';
import { loadPageData } from './page-data';
import { PageParts } from './_components/page-parts';
import { readShopPageSeat } from '@/lib/shop-page-edit.server';
import { ReviewReplies } from './_components/review-replies';
import { ShopSegments } from '../shop/_components/shop-segments';
import { pageFigures } from '@/lib/shop-section-figures';
import { shopGearBodyAlways } from '../shop/_components/shop-settings-body';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your page' };

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');
const DISPLAY_HOST = SITE_URL.replace(/^https?:\/\//, '');

/**
 * /vendor-dashboard/website — YOUR PAGE, Shop › Page (simpler supplier dashboard step 5, 2026-10-14).
 *
 * Was: a viewer (the public page in an iframe, "Edit page" sending the supplier back to My Shop's Website tile) plus
 * the custom-domain manager. Now the page is edited HERE, in the order couples scroll it, as a draft that ONE Apply
 * publishes (`_components/page-parts.tsx`). Plan § "`/website` retires into Shop › Page": this address IS Shop › Page,
 * so every old link to it lands on the editor. The domain manager is the "Your web address" part, unchanged.
 */
export default async function YourPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const shut = await shopPageLock('Your page');
  if (shut) return shut;

  const sp = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  // No shop resolved (or the read failed): back to the dashboard, whose layout tells the two apart — never to
  // /open-shop on a read that might simply have failed (`the-open-shop-redirect-is-a-proven-absence`).
  if (!profile) redirect('/vendor-dashboard');

  // 🚫 The claim-word list for About's live note (2 requests), started beside the page's own reads.
  const fairWordsRead = loadClaimWordsFor(profile.vendor_profile_id); // never throws — unread is `null`, logged where read
  const roleRead = resolveVendorRoleForProfile(supabase, user.id, profile.vendor_profile_id).then(canManageVendor, () => false);
  const seatRead = readShopPageSeat(supabase, user.id); // who answers a review: never throws, unread is nobody
  const d = await loadPageData(supabase, profile);
  const seat = await seatRead;
  const managesAddress = await roleRead;
  const fairWords = await fairWordsRead;
  // 💳 ◆ is information, asked through the ONE flag-aware question (lib/vendor-feature-gate.ts): false for every plan
  // while VENDOR_TIER_FEATURE_GATE is off; never in the App Store shell (lib/store-shell.ts). Your own web address
  // (owner 2026-10-15; Solo+ since 2026-11-04) reads `customWebsiteName`; the Pro page parts read `premiumPage` — two
  // caps since the address moved down to Solo. The domain card reads the address one, so it never also says "free".
  // 🪪 A refused plan read draws NO ask (final check A5-G5-03): a paying shop is never asked for the plan it has.
  const ownAddressAsks = !d.planUnread && vendorPaywallApplies(tierCaps(asVendorTier(d.tier)).customWebsiteName) && !d.storeShell;
  const proPartsAsk = !d.planUnread && vendorPaywallApplies(tierCaps(asVendorTier(d.tier)).premiumPage) && !d.storeShell;
  const addressPlan = TIER_LABEL[firstPlanWith((c) => c.customWebsiteName) ?? 'pro'];
  // The plans the ◆ parts name, from the plan table — never a typed "Pro" / "Plus" (final check A5-G5-10).
  const proPartsPlan = TIER_LABEL[firstPlanWith((c) => c.premiumPage) ?? 'pro'];
  const personalizePlan = TIER_LABEL[FIRST_PAID_SIZE];
  const whereLine = d.city
    ? d.outerRadiusKm
      ? `${d.city} · travels up to ${d.outerRadiusKm} km`
      : d.city
    : 'Not set yet';

  return (
    <section className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-4 sm:px-6" data-supplier-page="">
      <ShopSegments on="page" figures={pageFigures({ views30: d.views30, reviewCount: d.reviewCount, rating: d.rating, reviews: d.reviewTotals })} gearBody={shopGearBodyAlways(sp)} />
      <h1 className="sr-only">Your page</h1>
      {d.planUnread ? (
        <TemplateFail data="page-plan">
          We couldn&rsquo;t load your plan right now — not the same as Free. Nothing here asks for a plan until it loads.
        </TemplateFail>
      ) : null}
      <PageParts
        d={{
          vendorId: d.vendorId,
          businessName: d.businessName,
          publicPath: d.publicPath,
          displayHost: DISPLAY_HOST,
          live: d.live,
          isDemo: d.isDemo,
          showBeforeVerified: d.showBeforeVerified,
          visible: d.visible,
          isVerified: d.isVerified,
          kindWord: d.kindWord,
          whereLine,
          yearsLabel: d.yearsLabel,
          rating: d.rating,
          reviewCount: d.reviewCount,
          reviewTotals: d.reviewTotals,
          saved: d.saved,
          services: d.services,
          portfolio: d.portfolio,
          photoCount: d.photoCount,
          videoCount: d.videoCount,
          reviews: d.reviews,
          stories: d.stories,
          // 💳 ◆ is information, asked through the ONE flag-aware question (lib/vendor-feature-gate.ts): false for
          // every plan while VENDOR_TIER_FEATURE_GATE is off; never in the App Store shell (lib/store-shell.ts).
          personalizeAsks: !d.planUnread && vendorPaywallApplies(micrositeCan(d.tier).canPersonalize) && !d.storeShell,
          proAsks: proPartsAsk,
          addressAsks: ownAddressAsks,
          addressPlan,
          proPartsPlan,
          personalizePlan,
          storeShell: d.storeShell,
          plans: d.plans,
          fairWords,
        }}
        domainBody={
          <>
            {!d.domainsMeasured ? (
              <div className="mb-3">
                <TemplateFail data="web-addresses">
                  We couldn&rsquo;t load your web addresses — not the same as none. Any domain you already connected still
                  points at your page; reload before adding it again.
                </TemplateFail>
              </div>
            ) : null}
            {!managesAddress ? <p className="text-sm text-[color:var(--m-slate-2)]">Only the shop&rsquo;s owner or a Shop Manager can change the web address.</p> : d.slug ? <DomainManager initial={d.domains} proAsks={ownAddressAsks} /> : <p className="text-sm text-[color:var(--m-slate-2)]">Name your shop first — your address is made from it.</p>}
          </>
        }
        reviewsBody={<ReviewReplies reviews={d.replyRows} vendorName={d.businessName || 'Your business'} capped={d.replyCapped} guestReviews={d.guestReviews} owned={seat.owned} manages={seat.manages} />}
      />
    </section>
  );
}
