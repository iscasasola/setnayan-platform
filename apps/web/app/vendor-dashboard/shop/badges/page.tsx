import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { readStoreLayout } from '@/lib/supplier-store.server';
import { readShopAwards } from '@/lib/shop-awards.server';
import { isAwardId } from '@/lib/shop-awards';
import { ToolPage, ToolPin } from '@/app/vendor-dashboard/_components/tool-page';
import { BadgesShelf } from '@/app/vendor-dashboard/shop/store/_components/store-screens';
import { AwardsList } from '../_components/badges-list';
import { BadgeRewards } from '../_components/badges/badge-rewards';
import { readGrantedRewards, readRewardNames } from '@/lib/badge-rewards.server';
import { loadBadgeUpgradesSection } from '@/app/vendor-dashboard/subscription/_components/badge-upgrades-data';

export const metadata = { title: 'Badges · Shop · Supplier' };
export const dynamic = 'force-dynamic';

/**
 * 🏆 SHOP › YOUR AWARDS — the badges AND the seals, one simple look (owner 14 Dec 2026: *"Dark stage, build the awards
 * now"*; drawing `build-sessions/2026-12-14-awards/awards.html`). Earned = lit, not yet = the same art unlit; Next to
 * earn on top; Badges · Seals; a tap opens the dark stage; "Choose what shows on your Shop" is the Toolkit's picker.
 * The screen is named "Badges", as its tile is (15 Dec 2026).
 *
 * ONE batched read (house rule 16): the awards (`readShopAwards` — the Shop shelf's read, the seals reader, Verified
 * Partner's rules) beside the Shop's layout (the picker's "On your Shop") and what the badges gave — the rewards and
 * the upgrades (`BadgeRewards`: badge rewards live ONLY here since 19 Dec 2026; Promote › Gifts and Plan link here).
 * Nothing is re-counted here.
 * `?award=<id>[&tier=<n>]` opens one award's stage on arrival (Today's "See it", the Toolkit's badge rows).
 * Honest: a read that failed says so — never "0 earned", never "Not yet".
 */
export default async function ShopAwardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const supabase = await createClient();
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  const admin = createAdminClient();
  const id = profile.vendor_profile_id as string;
  const [sp, awards, layout, granted, names, upgrades] = await Promise.all([
    searchParams,
    readShopAwards(admin, id),
    readStoreLayout(admin, id),
    readGrantedRewards(admin, id),
    readRewardNames(admin),
    loadBadgeUpgradesSection(id),
  ]);
  const award = typeof sp.award === 'string' && isAwardId(sp.award) ? sp.award : null;
  const tier = typeof sp.tier === 'string' && /^[1-7]$/.test(sp.tier) ? Number(sp.tier) : null;
  return (
    <ToolPage name="badges">
      <ToolPin route="/vendor-dashboard/shop/badges" title="Badges" sub="Your badges and seals, and what is next." />
      <AwardsList
        model={awards.model}
        shopName={profile.business_name?.trim() || 'Your shop'}
        open={award ? { id: award, tier } : null}
        picker={<BadgesShelf d={{ badges: awards.tiles, layout }} />}
      />
      <BadgeRewards granted={granted} names={names} upgrades={upgrades} />
    </ToolPage>
  );
}
