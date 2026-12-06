'use client';

import type { ReactNode } from 'react';
import { PanelFrame } from '@/app/_components/panels/panel-frame';
import { SUPPLIER_PANEL_PARAM, SUPPLIER_PANELS, supplierPanelData, type SupplierPanelKey } from '@/lib/supplier-panels';
import { useKeepsTheTabsScroll } from './supplier-panel-scroll';

/**
 * 🗂 A SUPPLIER PAGE OPEN ON TOP OF ITS TAB (owner 6 Dec 2026, "build the supplier panels too"; `lib/supplier-panels.ts`).
 * The shared frame (`app/_components/panels/panel-frame.tsx`), named and sized from the console's table. `byQuery` marks
 * a panel opened by the tab's `?panel=` (`supplier-panel-from-query.tsx`); an intercepted one (`via: 'address'`) is not.
 * A supplier page draws its own side margins, so a risen one gets no extra column.
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
const SUPPLIER_PAGE_COLUMN = 'w-full';

export function SupplierPanel({ at, byQuery = false, children }: { at: SupplierPanelKey; byQuery?: boolean; children: ReactNode }) {
  const panel = SUPPLIER_PANELS[at];
  useKeepsTheTabsScroll(byQuery);
  return (
    <PanelFrame
      kind={panel.kind}
      title={panel.title}
      data={supplierPanelData(at)}
      query={byQuery ? SUPPLIER_PANEL_PARAM : undefined}
      column={SUPPLIER_PAGE_COLUMN}
    >
      {children}
    </PanelFrame>
  );
}
