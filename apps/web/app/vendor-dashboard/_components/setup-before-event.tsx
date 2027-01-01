'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { EditableRow, ServiceCoverageRow, type ProfileFieldData } from '@/app/vendor-dashboard/shop/_components/editable-row';
import type { BasicSetupHold } from '@/lib/basic-setup-gate';

/**
 * 🚪 THE MISSING BASICS, IN PLACE OF A CLIENT'S EVENT (walk 2 Jan 2027). A supplier who was let in and opened the event
 * was sent "Back to setup" and lost the event. Here the boxes that are left — and only those — stand on the event's own
 * page, drawn by Your details' own rows (`EditableRow`, same save, same checks). Each saves itself; once the last one is
 * in, the layout's hold is gone and the event is on the screen. No second editor, no second rule.
 */
export function SetupBeforeEvent({ hold, data }: { hold: BasicSetupHold; data: ProfileFieldData }) {
  const first = hold.missing.find((k) => k !== 'services') ?? null;
  const [open, setOpen] = useState<string | null>(first);
  return (
    <div data-setup-before-event="">
      <ul>
        {hold.missing.map((key, n) => {
          const item = { key, label: hold.missingLabels[n] ?? key, ok: false, surface: 'profile' as const };
          return key === 'services' ? (
            <ServiceCoverageRow key={key} item={item} count={data.serviceCategoryCount} flat />
          ) : (
            <EditableRow
              key={key}
              item={item}
              data={data}
              flat
              isOpen={open === key}
              onOpen={() => setOpen(key)}
              onClose={() => setOpen((cur) => (cur === key ? null : cur))}
              onReopenAfterError={() => setOpen((cur) => cur ?? key)}
            />
          );
        })}
      </ul>
      <div className="mt-5">
        <ActionButton
          tone="brand"
          main
          icon={ArrowRight}
          label="Save and open the event"
          className="min-h-11"
          onClick={() => {
            // A box saves when it is left; an open row saves when it closes. A press here does both.
            (document.activeElement as HTMLElement | null)?.blur();
            setOpen(null);
          }}
        />
      </div>
    </div>
  );
}
