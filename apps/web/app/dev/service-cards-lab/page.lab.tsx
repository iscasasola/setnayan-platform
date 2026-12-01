import { notFound } from 'next/navigation';
import { Flower2, Plus, Tag } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ThumbRow } from '@/components/thumb-row';
import { PageMasthead } from '@/app/_components/page-masthead';
import { EmptyState } from '@/app/_components/states/empty-state';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import { serviceCardsGearRows } from '@/lib/service-cards-gear';
import { serviceCardListLine } from '@/lib/service-card-list-line';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { ServiceCardsGear } from '@/app/vendor-dashboard/services/_components/service-cards-gear';
import { ServiceCardListFace } from '@/app/vendor-dashboard/services/_components/service-card-list-face';
import { LabServiceCardItem } from './lab-item';
import { SupplierLabShell } from '../_components/supplier-lab-shell';

/**
 * /dev/service-cards-lab — the Service cards tab (five tabs, owner 1 Dec 2026) drawn with SAMPLE cards and the REAL
 * pieces (`ServiceCardsGear`, `ServiceCardListFace`, `ServiceCardItem layout="row"`, the thumb row's Add), so the tab can
 * be walked and photographed with no sign-in and no database. The page itself reads through `VendorServicesManager`.
 * DEV-ONLY (404 in production). `?empty=1` the empty tab · `&shell=1` inside the real One Shell (rail · bar).
 */
export const dynamic = 'force-dynamic';

const CARDS = [
  { id: 'lab-1', name: 'Bridal bouquet', isActive: true, hasPhoto: true, fromPhp: 4500 },
  { id: 'lab-2', name: 'Venue flowers', isActive: true, hasPhoto: true, fromPhp: 38000 },
  { id: 'lab-3', name: 'Table flowers', isActive: false, hasPhoto: false, fromPhp: 1200 },
] as const;

export default async function ServiceCardsLab({ searchParams }: { searchParams: Promise<{ empty?: string; shell?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const q = await searchParams;
  const gearRows = serviceCardsGearRows({ bundles: true }).map(({ icon: _icon, ...row }) => row);
  const body = (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-2 sm:px-6" data-service-cards-tab="">
      <div className="flex items-center justify-between gap-3" data-first-row="">
        <PageMasthead title="Service cards" shown />
        <ServiceCardsGear rows={gearRows} />
      </div>
      {q.empty ? (
        <div className="sn-frame" data-service-cards-empty="">
          <EmptyState Icon={Tag} title="No service cards yet" blurb="Couples book from your cards." readPermitted />
        </div>
      ) : (
        <ul className="sn-frame divide-y divide-[color:var(--m-line)]" data-service-card-list="">
          {CARDS.map((c) => (
            <LabServiceCardItem
              key={c.id}
              id={c.id}
              name={c.name}
              isActive={c.isActive}
              face={
                <ServiceCardListFace
                  vendorServiceId={c.id}
                  href={SERVICE_MAKER_HREF}
                  name={c.name}
                  line={serviceCardListLine(c)}
                  coverUrl={null}
                  icon={Flower2}
                />
              }
            />
          ))}
        </ul>
      )}
      <SupplierThumbRow
        name="service-cards"
        label="Service card actions"
        row={
          <ThumbRow
            name="service-cards"
            action={{
              node: <ActionButton tone="brand" main icon={<Plus aria-hidden strokeWidth={2} />} label="Add a service card" href={SERVICE_MAKER_HREF} />,
              worded: true,
            }}
          />
        }
      />
    </div>
  );
  return q.shell ? <SupplierLabShell measure="own">{body}</SupplierLabShell> : <div className="app-surface sn-ambient min-h-screen">{body}</div>;
}
