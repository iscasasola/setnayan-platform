import { Plus, Tag } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ThumbRow } from '@/components/thumb-row';
import { PageMasthead } from '@/app/_components/page-masthead';
import { EmptyState } from '@/app/_components/states/empty-state';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { toServiceCard } from '@/lib/service-card-view-model';
import { coverIsSet, inclusionsAreSet, priceIsSet } from '@/lib/service-publish-gate';
import type { VendorServiceRow } from '@/lib/vendor-services';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { ServiceCardsGear } from '@/app/vendor-dashboard/services/_components/service-cards-gear';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { LabServiceCardItem } from './service-cards-lab-item';

/** 🏷 `/dev/supplier-lab?s=service-cards` (+ `&none=1` empty · `&shell=1` in the One Shell) — DEV-ONLY SAMPLE cards,
 *  built by the real `toServiceCard` and drawn by the real card. */
const NOW = new Date('2026-12-01T09:00:00+08:00');
const SAMPLE: { id: string; title: string; price: number; live: boolean; photo: string | null; inclusions: string[] }[] = [
  { id: '00000000-0000-4000-8000-0000000c5a01', title: 'Bridal bouquet', price: 4500, live: true, photo: '/realstories/maria-juan-tagaytay.jpg', inclusions: ['Hand-tied bouquet', 'Groom’s boutonniere'] },
  { id: '00000000-0000-4000-8000-0000000c5a02', title: 'Table flowers', price: 1200, live: false, photo: null, inclusions: [] },
];

function cardOf(s: (typeof SAMPLE)[number]) {
  const row = {
    vendor_service_id: s.id, public_id: 'S89S-LAB0000000', vendor_profile_id: 'lab', title: s.title, category: 'florist',
    starting_price_php: s.price, added_pax_price_php: null, pricing_basis: 'fixed', is_active: s.live,
    primary_photo_r2_key: s.photo ? 'lab/cover.jpg' : null, showcase_video_r2_key: null, showcase_photo_r2_keys: [],
    created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z',
  } as unknown as VendorServiceRow;
  const inclusions = s.inclusions.map((label, i) => ({ vendor_service_id: s.id, label, sort_order: i }));
  return {
    card: toServiceCard(row, inclusions, [], undefined, { photos: s.photo ? [s.photo] : [], videoUrl: null }, false, null, NOW, null, null, false),
    facts: { hasCover: coverIsSet(row.primary_photo_r2_key), hasPrice: priceIsSet(s.price), hasInclusions: inclusionsAreSet(s.inclusions) },
  };
}

export function ServiceCardsLab({ empty }: { empty: boolean }) {
  const gearRows = serviceCardsGearRows({ bundles: true }).map(({ icon: _icon, ...row }) => row);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-2 sm:px-6" data-service-cards-tab="">
      <div className="flex items-center justify-between gap-3" data-first-row="">
        <PageMasthead title="Service cards" shown />
        <ServiceCardsGear rows={gearRows} />
      </div>
      {empty ? (
        <div className="sn-frame" data-service-cards-empty="">
          <EmptyState Icon={Tag} title="No service cards yet" blurb="Couples book from your cards." readPermitted />
        </div>
      ) : (
        <ul className="space-y-5" data-shop-card-list="">
          {SAMPLE.map((s) => {
            const { card, facts } = cardOf(s);
            return <LabServiceCardItem key={s.id} id={s.id} name={s.title} live={s.live} card={card} facts={facts} editHref={SERVICE_MAKER_HREF} />;
          })}
        </ul>
      )}
      <UndoToastHost />
      <SupplierThumbRow
        name="service-cards"
        label="Service card actions"
        row={
          <ThumbRow
            name="service-cards"
            action={{ node: <ActionButton tone="brand" main icon={<Plus aria-hidden strokeWidth={2} />} label="Add a service card" href={SERVICE_MAKER_HREF} />, worded: true }}
          />
        }
      />
    </div>
  );
}
