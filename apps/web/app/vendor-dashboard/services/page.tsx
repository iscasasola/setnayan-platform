import { Suspense } from 'react';
import { Plus } from 'lucide-react';
import { ChatOriginMark } from '@/app/_components/chat/chat-back';
import { ActionButton } from '@/components/action-button';
import { PageMasthead } from '@/app/_components/page-masthead';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { SupplierThumbRow } from '../_components/supplier-thumb-row';
import { VendorServicesManager, type ServicesManagerSearch } from './_components/services-manager';
import { ServiceCardsGear } from './_components/service-cards-gear';
import { ServiceCardsThumb } from './_components/service-cards-thumb';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { ShopBundles } from '../shop/_components/shop-bundles';
import { readShopBundles } from '../shop/_components/shop-bundles-read.server';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

/**
 * 🏷 /vendor-dashboard/services — THE SERVICE CARDS TAB (five tabs, owner 1 Dec 2026, *"yes to all"*; drawing
 * `prototypes/supplier_five_tabs_2026-12-01` frames `cards` · `cards-empty` · `cards-gear`; brief § 4.4).
 *
 * Owner: *"ONLY the list of their service cards (plus adding one). Everything else is hidden."* So the face is:
 *   · no title row (owner 11 Dec 2026, his 21 Aug rule — the h1 is screen-reader-only); the house ⚙ (Bundles · Offers ·
 *     Card forms · Payment plans · Categories · Trade requests · Tools — doors to the shipped pages,
 *     `lib/service-cards-gear.ts`) rides the thumb row;
 *   · the list — the SHIPPED `VendorServicesManager` drawn as rows (`face="list"`): photo · name · From ₱ · the
 *     Online/Offline switch, which is the shipped `toggleVendorServiceActive` behind its go-live gate;
 *   · ONE main button in the thumb zone, "Add a service card" → the shipped Card Maker (`services/new`, which rises).
 *
 * The address had no page from 2026-07-02 (services folded into My Shop) to today — a middleware forward sent it to
 * `/shop`. That forward left (`lib/legacy-redirects.ts`), so every link already sent here, with its `?saved` ·
 * `?created` · `?add` · `?newcard`, lands on the list that answers it.
 *
 * Reads: one batched round inside the manager (`readServicesManager`, every read at once). Who sees it: the role rule
 * (`lib/vendor-role.ts` — where Shop goes); the actions re-check on their own.
 * 🔒 the-service-cards-tab-is-the-list.test.ts
 */
export const metadata = { title: 'Service cards' };

export default async function ServiceCardsPage({ searchParams }: { searchParams: Promise<ServicesManagerSearch> }) {
  const shut = await shopPageLock('Service cards');
  if (shut) return shut;

  const search = await searchParams;
  // The ⚙'s rows as plain data (the icons stay on the client side of the line).
  const gearRows = serviceCardsGearRows({ bundles: packageAuthoringEnabled() }).map(({ icon: _icon, ...row }) => row);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-2 sm:px-6" data-service-cards-tab="">
      {/* ↩ A card opened from here: its ‹ and Cancel come back here, in place (screenshot fixes, 2 Dec 2026). */}
      <ChatOriginMark />
      {/* No title row (owner 11 Dec 2026, his 21 Aug rule): the tab starts at its content; the ⚙ rides the thumb row. */}
      <PageMasthead title={metadata.title} />

      {/* 📦 THE BUNDLES, WITH THEIR SWITCHES (five tabs: "Your bundles and services + Bundles + New bundle + every card →
          MOVE TO SERVICE CARDS", brief § 4.3 row 16). The shipped `ShopBundles` — each bundle card wears the service card
          row (Edit · Share · Online/Offline, swipe to delete), the shared lock SHOWN, an unread read said — from its one
          read (`readShopBundles`). BUNDLES FIRST, above the cards (owner, verbatim: "yes, bundles first" — the 9 Nov
          ruling); with none it is the shipped small "New bundle" line, so the cards still sit near the top. Streamed, so
          the card list never waits for it. Only while bundles are on. */}
      {packageAuthoringEnabled() ? (
        <Suspense fallback={null}>
          <ServiceCardsBundles />
        </Suspense>
      ) : null}

      <VendorServicesManager search={search} face="list" />
      {/* 🔎 Said when the thumb row's search or Show leaves no card showing (`service-cards-thumb.tsx` un-hides it). */}
      <p hidden className="py-3 text-sn-base text-[color:var(--m-slate-2)]" data-shop-cards-none="">
        No cards match that search.
      </p>


      <SupplierThumbRow
        name="service-cards"
        label="Service card actions"
        row={
          <ServiceCardsThumb
            gear={<ServiceCardsGear rows={gearRows} />}
            add={
              <ActionButton
                tone="brand"
                main
                icon={<Plus aria-hidden strokeWidth={2} />}
                label="Add a service card"
                href={SERVICE_MAKER_HREF}
                data-service-cards-add=""
              />
            }
          />
        }
      />
    </div>
  );
}

/** 📦 The bundles under the card list — `readShopBundles` + a count of the shop's cards (a bundle needs two). */
async function ServiceCardsBundles() {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return null;
  const vendorId = profile.vendor_profile_id as string;
  const [{ bundles, lock }, cardsRead] = await Promise.all([
    readShopBundles(supabase, vendorId),
    supabase.from('vendor_services').select('vendor_service_id', { count: 'exact', head: true }).eq('vendor_profile_id', vendorId).is('branch_copy_of', null),
  ]);
  // An unread count stays null — the New bundle door is then never dimmed on a guess.
  if (cardsRead.error) logQueryError('ServiceCardsBundles.cards', cardsRead.error, { vendorId }, 'graceful_degrade');
  const cards = cardsRead.error ? null : (cardsRead.count ?? null);
  return (
    <section id="bundles" className="scroll-mt-24" data-service-cards-bundles="">
      <span id="packages" className="block scroll-mt-24" aria-hidden />
      <ShopBundles bundles={bundles} cards={cards} lock={lock} />
    </section>
  );
}
