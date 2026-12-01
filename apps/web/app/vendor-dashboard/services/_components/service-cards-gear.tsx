'use client';

import { useState } from 'react';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { TemplateRow, TemplateRows } from '@/app/_components/template-rows';
import { RowIcon } from '../../_components/row-icon';
import { serviceCardsGearRows, type ServiceCardsGearRow } from '@/lib/service-cards-gear';

/**
 * ⚙ THE SERVICE CARDS SETTINGS (five tabs, owner 1 Dec 2026; drawing frame `cards-gear`): the house ⚙
 * (`MenuSettingsButton`, menu `services`) at the right end of the tab's first row, opening the one settings shell. Its
 * rows are doors (`serviceCardsGearRows`, `lib/service-cards-gear.ts`) — each lands on a shipped page or maker; nothing
 * saves here, so there is no save seat.
 *
 * The rows are plain data handed in by the page (a server component cannot hand a client one a component, so the icon
 * travels as its key and is looked up here from the same list).
 */
export function ServiceCardsGear({ rows }: { rows: readonly Omit<ServiceCardsGearRow, 'icon'>[] }) {
  const [open, setOpen] = useState(false);
  return (
    <MenuSettingsButton menu="services" open={open} onOpenChange={setOpen}>
      <div className="px-4 pb-6 pt-2" data-service-cards-gear="">
        <TemplateRows label="Service cards settings">
          {rows.map((r) => (
            <TemplateRow
              key={r.key}
              href={r.href}
              lead={<GearIcon rowKey={r.key} />}
              title={r.label}
              line={r.sub}
              data={`service-cards-gear-${r.key}`}
            />
          ))}
        </TemplateRows>
      </div>
    </MenuSettingsButton>
  );
}

/** The row's icon, from the ONE list (both bundle states hold every icon). */
const ICON_BY_KEY = new Map(serviceCardsGearRows({ bundles: true }).map((r) => [r.key, r.icon]));

function GearIcon({ rowKey }: { rowKey: ServiceCardsGearRow['key'] }) {
  const Icon = ICON_BY_KEY.get(rowKey);
  return Icon ? <RowIcon icon={Icon} /> : null;
}
