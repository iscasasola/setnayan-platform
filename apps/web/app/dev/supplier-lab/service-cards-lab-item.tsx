'use client';

import Link from 'next/link';
import { ServiceCardView } from '@/app/_components/service-card-view';
import { ServiceCardItem, ServiceCardItemFooter } from '@/app/vendor-dashboard/services/_components/service-card-item';
import { toggleVendorServiceActive } from '@/app/vendor-dashboard/services/actions';
import { publishRefusalFor, unmetPublishRequirements, type PublishFacts } from '@/lib/service-publish-gate';
import type { ServiceCard } from '@/lib/service-card-view-model';
import type { StaySave } from '@/app/_components/stay-form';

/**
 * 🏷 One card on the Service cards tab, as the tab draws it (DEV-ONLY): the couple's own card (`ServiceCardView`) with the
 * shipped row inside it (Edit · Share · Online/Offline), and nothing under it. The switch saves through a stand-in that
 * answers with the real publish gate; delete answers ok. Nothing reaches a database.
 */
export function LabServiceCardItem({ id, name, live, card, facts, editHref }: { id: string; name: string; live: boolean; card: ServiceCard; facts: PublishFacts; editHref: string }) {
  const save: StaySave = async (_door, fd) => {
    const refusal = fd.get('is_active') === 'true' ? publishRefusalFor(unmetPublishRequirements(facts)) : null;
    return refusal ? { ok: false, error: refusal } : { ok: true };
  };
  return (
    <ServiceCardItem
      liId={`svc-${id}`}
      live={live}
      nameLower={name.toLowerCase()}
      face={
        <div className="relative" data-card-face={id}>
          <ServiceCardView card={card} detailsEnabled={false} footer={<ServiceCardItemFooter />} />
          <Link href={editHref} aria-label={`Open ${name} in the Card Maker`} className="absolute inset-0 rounded-xl" data-card-face-opens="" />
        </div>
      }
      row={{ vendorServiceId: id, cardName: name, isActive: live, held: false, editHref, share: { targets: [], share: async () => ({ status: 'ok', notified: 0 }) } }}
      action={toggleVendorServiceActive}
      save={save}
      deleteRefusal={null}
      warningLines={['Couples who saved it will no longer see it.']}
      remove={async () => ({ ok: true, retired: false })}
      footInFace
    />
  );
}
