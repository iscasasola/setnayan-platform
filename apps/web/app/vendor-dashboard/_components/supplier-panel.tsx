'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/app/_components/sheet';
import { RiseRoute } from '@/app/_components/rise/rise-route';
import { useWearsTheTabsLook } from '@/app/_components/rise/use-wears-the-tabs-look';
import { RISE_CLOSE_MS } from '@/lib/rise-motion';
import { SUPPLIER_PANELS, supplierPanelData, type SupplierPanelKey } from '@/lib/supplier-panels';

/**
 * 🗂 A SUPPLIER PAGE OPEN ON TOP OF ITS TAB (owner 6 Dec 2026, "build the supplier panels too"; `lib/supplier-panels.ts`,
 * the twin of the event dashboard's `EventPanel`).
 *
 * The console layout's `@rise` slot draws an intercepted page (`@rise/(.)<route>`) inside this, over the tab it was
 * tapped from — which never unmounts, so closing lands back on the tab at the same scroll. The page is the shipped page
 * itself (re-exported), so every control works as it does on its own address.
 *
 *   · `rise`  — the shared `RiseRoute` (RiseScreen full screen): ✕ / Back pop its entry, then the route's.
 *   · `sheet` — the shared `Sheet`, half height on a phone, a wide drawer from 701. The route owns the history entry
 *     (`backCloses={false}`, the Sheet's documented case), so the phone's Back is one press and lands on the tab; ✕, Esc,
 *     the backdrop and a drag down play the Sheet's close, then step back through the route's entry.
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
export function SupplierPanel({ at, children }: { at: SupplierPanelKey; children: ReactNode }) {
  const panel = SUPPLIER_PANELS[at];
  const data = supplierPanelData(at);
  useWearsTheTabsLook();
  if (panel.kind === 'rise') {
    return (
      <RiseRoute title={panel.title} data={data}>
        {children}
      </RiseRoute>
    );
  }
  return (
    <SheetRoute title={panel.title} data={data}>
      {children}
    </SheetRoute>
  );
}

function SheetRoute({ title, data, children }: { title: string; data: string; children: ReactNode }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(true);
  const leaving = useRef(false);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    setOpen(false);
    // The Sheet plays its close (80 % of the open), then the route steps back to the tab.
    window.setTimeout(() => router.back(), RISE_CLOSE_MS);
  };
  return (
    <Sheet open={open} onClose={close} labelledById={id} title={title} wide backCloses={false}>
      <div data-supplier-panel={data}>{children}</div>
    </Sheet>
  );
}
