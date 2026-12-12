'use client';

import type { ReactNode } from 'react';
import { PanelFrame } from '@/app/_components/panels/panel-frame';
import { SUPPLIER_PANEL_PARAM, SUPPLIER_PANELS, supplierPanelData, type SupplierPanelKey } from '@/lib/supplier-panels';
import { PanelNameProvider } from './panel-name';
import './supplier-panel.css';

/**
 * 🗂 A SUPPLIER PAGE OPEN ON TOP OF ITS TAB (owner 6 Dec 2026, "build the supplier panels too"; `lib/supplier-panels.ts`).
 * The shared frame (`app/_components/panels/panel-frame.tsx`), named and sized from the console's table. `byQuery` marks
 * a panel opened by the tab's `?panel=` (`supplier-panel-from-query.tsx`); an intercepted one (`via: 'address'`) is not.
 * A supplier page draws its own side margins, so a risen one gets no extra column. The panel's name is handed down, so a
 * page's pinned row that only repeats it is not drawn twice (`panel-name.tsx`).
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
const SUPPLIER_PAGE_COLUMN = 'w-full';

export function SupplierPanel({ at, byQuery = false, children }: { at: SupplierPanelKey; byQuery?: boolean; children: ReactNode }) {
  const panel = SUPPLIER_PANELS[at];
  return (
    <PanelFrame
      kind={panel.kind}
      title={panel.title}
      data={supplierPanelData(at)}
      query={byQuery ? SUPPLIER_PANEL_PARAM : undefined}
      column={SUPPLIER_PAGE_COLUMN}
    >
      <PanelNameProvider name={panel.title}>{children}</PanelNameProvider>
    </PanelFrame>
  );
}
