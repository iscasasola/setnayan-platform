import { Suspense } from 'react';
import { BarChart3, Images, ShieldCheck, TrendingUp } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { routes } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readBusinessRows } from '@/lib/shop-business-rows.server';
import { bookedLine, portfolioLine } from '@/lib/shop-business-rows';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { readStoreLayout } from '@/lib/supplier-store.server';
import { Sk } from '@/components/skeletons';
import { DatesRow } from '../../customers/_components/dates-row';
import { RowIcon } from '../../_components/row-icon';
import { ToolFail, ToolPage, ToolPin } from '../../_components/tool-page';
import { OneAnalyticsSection, preloadOneAnalytics } from '../../performance/_components/one-analytics-section';
import { ONE_ANALYTICS_HREF } from '../_components/shop-sections';

export const metadata = { title: 'Business · Shop · Supplier' };
export const dynamic = 'force-dynamic';

/**
 * 📊 SHOP › BUSINESS — the shipped analytics carousel as its own screen, with Track record inside (five-tab supplier
 * dashboard, owner 1 Dec 2026; drawing `supplier_five_tabs_2026-12-01` frame `shop-business`; brief § 11.1 "Analytics →
 * Shop grid › Business"). It MOVED here from the Shop face — the same `OneAnalyticsSection`, its reads, its 30 days /
 * 12 months switch and the shop's own graph pick (`readStoreLayout`), unchanged. `/performance` and `/demand` land here.
 *
 * Reads: the shop, then (at once) its Toolkit layout; the carousel streams in its own Suspense. A refused shop read is
 * said with Try again — never an empty screen.
 */
export default async function ShopBusinessPage() {
  // Decides without a redirect: this page streams under the dashboard's loading boundary, so a 307 would land after a
  // 200 (a-route-decides-before-it-streams). The dashboard layout already sends a signed-out visitor to sign in.
  const user = await getCurrentUser();
  const supabase = await createClient();
  const profile = user ? await fetchOwnVendorProfile(supabase, user.id).catch(() => 'unread' as const) : null;
  if (!user || profile === null) {
    return (
      <ToolPage name="business">
        <ToolPin route="/vendor-dashboard/shop/business" title="Business" />
        <ToolFail title="No shop on this account yet" line="Open your shop first, then its numbers show here." retryHref={routes.vendorDashboard.shop.index()} data="business-no-shop" />
      </ToolPage>
    );
  }

  if (profile === 'unread') {
    return (
      <ToolPage name="business">
        <ToolPin route="/vendor-dashboard/shop/business" title="Business" />
        <ToolFail title="Couldn’t read your shop just now" line="Nothing was changed." retryHref={ONE_ANALYTICS_HREF} data="business" />
      </ToolPage>
    );
  }

  preloadOneAnalytics(supabase, user.id, profile);
  // ─── EVERY READ BELOW STARTS AT ONCE ───── the Toolkit layout (the graph pick) and the two drawn rows' numbers.
  const [layout, rows] = await Promise.all([
    readStoreLayout(supabase, profile.vendor_profile_id).catch(() => null),
    readBusinessRows(createAdminClient(), profile.vendor_profile_id, (profile.portfolio_r2_keys ?? []) as string[], Date.now()),
  ]);

  return (
    <ToolPage name="business">
      <ToolPin route="/vendor-dashboard/shop/business" title="Business" />
      <div className="-mx-4 sm:-mx-6" id="analytics" data-shop-business="">
        <Suspense fallback={<AnalyticsPlaceholder />}>
          <OneAnalyticsSection
            supabase={supabase}
            userId={user.id}
            profile={profile}
            store={{ graphs: layout?.graphs ?? null, addHref: routes.vendorDashboard.shop.store.shelf('graphs') }}
          />
        </Suspense>
      </div>
      <div className="sn-frame sn-frame-flush mt-4 px-4" data-business-rows="">
        {/* 📈 GRAPHS LIVE ON BUSINESS (19 Dec 2026 — the six-tile audit: the Toolkit keeps tools; graphs go where the
            business numbers live). The shelf of every graph — which are on this page, which a badge opens — moved here
            from the Toolkit front; its page keeps its address. 🔒 shop/each-shop-tile-holds-one-kind.test.ts */}
        <DatesRow
          data="business-graphs"
          wrap
          lead={<RowIcon icon={BarChart3} />}
          title="Graphs"
          line="Every graph — add one to this page or take one off"
          href={routes.vendorDashboard.shop.store.shelf('graphs')}
        />
        {/* 📊 The drawn rows (frame `shop-business`): facts, not doors — no chevron. "Couldn’t read" when refused. */}
        <DatesRow data="business-booked" lead={<RowIcon icon={TrendingUp} />} title="Booked this month" line={bookedLine(rows.bookedThisMonth)} />
        <DatesRow data="business-portfolio" lead={<RowIcon icon={Images} />} title="Portfolio" line={portfolioLine(rows.photosOpenedThisWeek)} />
        <DatesRow
          data="business-track-record"
          wrap
          lead={<RowIcon icon={ShieldCheck} />}
          title="Track record"
          line="Your events, reviews and replies, as couples weigh them"
          href={routes.vendorDashboard.trackRecord()}
        />
      </div>
    </ToolPage>
  );
}

/** ⏳ While the carousel streams: the known word at once, the card a grey block (moved with the carousel from the face). */
function AnalyticsPlaceholder() {
  return (
    <section aria-busy="true" aria-label="Analytics, loading" data-shop-analytics-loading="" className="scroll-mt-24">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-5">
        {/* The page's head already says "Business": the loading card names what it is loading — the graphs. */}
        <span className="sn-eye">Graphs</span>
      </div>
      <div className="px-4">
        <Sk className="h-[260px] rounded-2xl" />
      </div>
    </section>
  );
}
