import { getCurrentUser } from '@/lib/auth';
import { BackButton } from '@/app/_components/back-button';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { loadRequestTree } from '@/lib/service-requests.server';
import { WhoMakesACard } from './_components/who-makes-a-card';
import { canManageVendor, readVendorStanding } from '@/lib/vendor-role';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { TellUsHost } from '../requests/_components/tell-us-host';
import { BackWhenNotRisen } from '../../_components/back-when-not-risen';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { NewServiceMaker } from './_components/new-service-maker';
import { canvasMakerEnabled } from '@/lib/canvas-maker-flag';
import { SERVICE_PICKER_HREF, hallsFromParam } from '@/lib/service-picker-anchor';
import { SCHEDULE_OR_HALL_POOLS } from '@/lib/schedule-pool-kinds';
import { loadKindDetails, loadMakerContext } from '@/lib/service-card-maker.server';
import { quoteReturnPath } from '@/lib/quote-card-return';
import { ownTradeFirst } from '@/lib/service-picker-order';
import { getServicePickerSpecialties, getServicePickerTree } from '@/lib/service-picker-tree.server';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'New service' };

/**
 * /vendor-dashboard/services/new — Shop › Add opens THE MAKER (the simpler supplier dashboard, step 3 —
 * `prototypes/supplier_easy_dashboard_2026-10-14_fable.html`, moment "2 · Putting up a service").
 *
 * 🔴 WHY THIS ROUTE EXISTS (owner 2026-08-28): *"we want it to directly go to a page to create a service card."* The
 * kind of service is asked ON the card ("What you offer"), the shop's own words first.
 *
 * ⚠ THIS IS A DOOR, NOT A SECOND MAKER. It renders the SAME `<CanvasMaker>` and posts the SAME `commitVendorService`
 * as `/services/new/[category]` and the edit sheet `/services/[serviceId]`; all three read through ONE loader
 * (`loadMakerContext`).
 *
 * 🔑 CANVAS-OFF FALLS BACK RATHER THAN HALF-WORKS — with `NEXT_PUBLIC_CANVAS_MAKER_ENABLED` off this hands the vendor
 * to My Shop's picker (the 6-step wizard needs a kind from the address).
 */
export default async function NewServiceCardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; quote?: string; tell?: string; group?: string; tile?: string; tell_error?: string; halls?: string }>;
}) {
  const shut = await shopPageLock('New service card');
  if (shut) return shut;

  if (!canvasMakerEnabled()) redirect(SERVICE_PICKER_HREF);

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  // ＋ A new card is made by the owner or a Shop Manager: said here, before the maker opens and anything is typed.
  const standing = await readVendorStanding(supabase, user.id, profile.vendor_profile_id).catch(() => 'unread' as const);
  if (standing === 'unread' || !canManageVendor(standing?.role)) return <WhoMakesACard unread={standing === 'unread'} />;
  const { error, quote, tell, group, tile, tell_error, halls } = await searchParams;
  // 📐 "Sell them joined" from Spaces (floor plan read, owner 5 Dec 2026): the halls the new card uses, kept only when
  // they are this shop's own active halls (RLS + the shop id), in the order they were asked.
  const askedHalls = hallsFromParam(halls);
  // ＋ "Make a new card" from a quote (owner 11 Nov 2026): the way back, checked — never an open redirect.
  const quoteReturn = quoteReturnPath(quote);

  // ➕ THE ONE ADD-A-SERVICE PICKER (ruling 5820): the same tree `/open-shop` draws, read beside the maker's context.
  // ‹ "Tell us what you do" opens in place inside the maker (final check B9) — its categories, read with the rest.
  const [ctx, tree, requestTree, hallRows] = await Promise.all([
    loadMakerContext(supabase, profile.vendor_profile_id),
    getServicePickerTree(),
    loadRequestTree(),
    askedHalls.length
      ? supabase.from('vendor_schedule_pools').select('pool_id, calendar_name').eq('vendor_profile_id', profile.vendor_profile_id).eq('is_hall', true).eq('is_active', true).or(SCHEDULE_OR_HALL_POOLS).in('pool_id', askedHalls)
      : Promise.resolve({ data: [] as { pool_id: string; calendar_name: string | null }[] }),
  ]);
  const hallName = new Map((((hallRows as { data: unknown }).data ?? []) as { pool_id: string; calendar_name: string | null }[]).map((r) => [r.pool_id, r.calendar_name ?? 'Hall']));
  const hallsPicked = askedHalls.filter((id) => hallName.has(id)).map((id) => ({ poolId: id, name: hallName.get(id)! }));
  // A one-trade shop's kind is pre-picked — its details can be drawn now; any other kind's open once it is made.
  // 🏷 Each service's own specialties (the sign-up's chips, ONE read) — and the shop's one kind's Details, as before.
  const [details, specialties] = await Promise.all([
    loadKindDetails(supabase, profile.vendor_profile_id, ctx.onlyKind),
    getServicePickerSpecialties(supabase, tree),
  ]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-4 sm:px-6">
      {/* ‹ only on the whole page: risen over Shop, ✕ is the way out (final check B8). */}
      <BackWhenNotRisen>
      <div className="mb-2 flex min-h-11 items-center gap-2">
        {quoteReturn ? (
          <Link href={quoteReturn} className="sn-press inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-sn-accent">
            <ChevronLeft aria-hidden className="h-5 w-5" strokeWidth={2} />
            Quote
          </Link>
        ) : (
          <BackButton /* 🏷 ‹ Service cards — the cards' home (five tabs, owner 1 Dec 2026; `lib/page-home.ts`) */ route="/vendor-dashboard/services/new" variant="tool" inPlace />
        )}
        {/* Rule 1 — the way out is the back arrow; the page's name stays for a screen reader only. */}
        <h1 className="sr-only">New service</h1>
      </div>
      </BackWhenNotRisen>
      {/* The old address /services/requests/new forwards here with ?tell=1 (and where it stood): the steps open at once. */}
      <TellUsHost
        groups={requestTree?.groups ?? null}
        retry={`${SERVICE_MAKER_HREF}?tell=1`}
        initial={{ open: tell === '1', at: { group: group || undefined, tile: tile || undefined }, error: tell_error || null }}
      >
        <NewServiceMaker vendorProfileId={profile.vendor_profile_id} shopName={profile.business_name ?? ''} ctx={ctx} details={details} error={typeof error === 'string' && error.length > 0 ? error : null} quoteReturn={quoteReturn} picker={{ tree: ownTradeFirst(tree, profile.services ?? []), specialties }} hallsPicked={hallsPicked} />
      </TellUsHost>
    </div>
  );
}
