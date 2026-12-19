'use client';

import type { ReactNode } from 'react';
import { PanelFrame } from '@/app/_components/panels/panel-frame';
import { SUPPLIER_PANEL_PARAM, SUPPLIER_PANELS, supplierPanelData, supplierPanelIsShopFullScreen, supplierPanelStepsIn, supplierPanelTitle, type SupplierPanelKey } from '@/lib/supplier-panels';
import { PanelNameProvider, PanelStepsIn } from './panel-name';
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
/**
 * 🖥 The Shop's four full-screen tiles (owner 15 Dec 2026, *"like settings with a full screen interface"*): inside a
 * panel the page's own root column gives up its side and top padding (panel-body.css — the frame's margin is the one
 * margin), so the frame's column carries it here: the phone's 16 px gutter, 24 from `sm`, 12 px under the head — the
 * margins the same pages had in the sheet.
 */
const SHOP_FULL_SCREEN_COLUMN = 'w-full px-4 pt-3 sm:px-6';

export function SupplierPanel({
  at,
  byQuery = false,
  params,
  children,
}: {
  at: SupplierPanelKey;
  byQuery?: boolean;
  /** The open page's own params — a Toolkit shelf that lives on another tile names that tile (`supplierPanelTitle`). */
  params?: Readonly<Record<string, string>>;
  children: ReactNode;
}) {
  const panel = SUPPLIER_PANELS[at];
  const title = supplierPanelTitle(at, params);
  return (
    <PanelFrame
      kind={panel.kind}
      title={title}
      data={supplierPanelData(at)}
      query={byQuery ? SUPPLIER_PANEL_PARAM : undefined}
      column={supplierPanelIsShopFullScreen(at) ? SHOP_FULL_SCREEN_COLUMN : SUPPLIER_PAGE_COLUMN}
    >
      <PanelStepsIn on={supplierPanelStepsIn(at)}>
        <PanelNameProvider name={title}>{children}</PanelNameProvider>
      </PanelStepsIn>
    </PanelFrame>
  );
}
