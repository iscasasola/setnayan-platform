'use client';

import { useState, type ReactNode } from 'react';
import { ServiceCardItem } from '@/app/vendor-dashboard/services/_components/service-card-item';
import type { StaySave } from '@/app/_components/stay-form';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';

/**
 * The lab's stand-ins for the card's two server calls (DEV-ONLY): the switch "saves" in place and flips its own state
 * (going online without a photo is refused with the gate's words, as the real `toggleVendorServiceActive` does); delete
 * answers ok. Nothing reaches a database.
 */
export function LabServiceCardItem({ id, name, isActive, face }: { id: string; name: string; isActive: boolean; face: ReactNode }) {
  const [live, setLive] = useState(isActive);
  const save: StaySave = async (_door, fd) => {
    const next = fd.get('is_active') === 'true';
    if (next && id === 'lab-3') return { ok: false, error: 'Add a cover photo to go online.' } as never;
    setLive(next);
    return { ok: true } as never;
  };
  return (
    <ServiceCardItem
      layout="row"
      liId={`svc-${id}`}
      live={live}
      nameLower={name.toLowerCase()}
      face={face}
      row={{ vendorServiceId: id, cardName: name, isActive: live, held: false, editHref: SERVICE_MAKER_HREF }}
      action={() => undefined}
      save={save}
      deleteRefusal={null}
      warningLines={['Couples who saved it will no longer see it.']}
      remove={async () => ({ ok: true, retired: false })}
      windowMs={3000}
    />
  );
}
