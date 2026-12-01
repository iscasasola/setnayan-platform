import { Plus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ThumbRow } from '@/components/thumb-row';
import { PageMasthead } from '@/app/_components/page-masthead';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { SupplierThumbRow } from '../_components/supplier-thumb-row';
import { VendorServicesManager, type ServicesManagerSearch } from './_components/services-manager';
import { ServiceCardsGear } from './_components/service-cards-gear';

/**
 * 🏷 /vendor-dashboard/services — THE SERVICE CARDS TAB (five tabs, owner 1 Dec 2026, *"yes to all"*; drawing
 * `prototypes/supplier_five_tabs_2026-12-01` frames `cards` · `cards-empty` · `cards-gear`; brief § 4.4).
 *
 * Owner: *"ONLY the list of their service cards (plus adding one). Everything else is hidden."* So the face is:
 *   · the title, and the house ⚙ at its right end (Bundles · Offers · Card forms · Payment plans · Categories · Trade
 *     requests · Tools — doors to the shipped pages, `lib/service-cards-gear.ts`);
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
  const search = await searchParams;
  // The ⚙'s rows as plain data (the icons stay on the client side of the line).
  const gearRows = serviceCardsGearRows({ bundles: packageAuthoringEnabled() }).map(({ icon: _icon, ...row }) => row);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-2 sm:px-6" data-service-cards-tab="">
      <div className="flex items-center justify-between gap-3" data-first-row="">
        <PageMasthead title={metadata.title} shown />
        <ServiceCardsGear rows={gearRows} />
      </div>

      <VendorServicesManager search={search} face="list" />

      <SupplierThumbRow
        name="service-cards"
        label="Service card actions"
        row={
          <ThumbRow
            name="service-cards"
            action={{
              node: (
                <ActionButton
                  tone="brand"
                  main
                  icon={<Plus aria-hidden strokeWidth={2} />}
                  label="Add a service card"
                  href={SERVICE_MAKER_HREF}
                  data-service-cards-add=""
                />
              ),
              worded: true,
            }}
          />
        }
      />
    </div>
  );
}
