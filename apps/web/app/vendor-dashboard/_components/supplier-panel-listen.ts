'use client';

import { listenForPanelDoors } from '@/app/_components/panels/use-panel-doors';
import { SUPPLIER_PANEL_PARAM, supplierPanelForPath, supplierPanelHref } from '@/lib/supplier-panels';

/**
 * 🚪 The console's doors, listening: a pressed link to a page that opens on top (`lib/supplier-panels.ts`) opens it
 * over the screen it was pressed on, by the tab's `?panel=`. Loaded by `import()` from `supplier-panel-doors.tsx`, never
 * in the first load — the event side's twin is `event-panel-listen.ts` (#8833's Maker ceiling). Returns the cleanup.
 */
export function listenForSupplierPanelDoors(router: Parameters<typeof listenForPanelDoors>[0]): () => void {
  return listenForPanelDoors(router, (url) => {
    const hit = supplierPanelForPath(url.pathname, url.search);
    if (!hit) return null;
    const here = new URL(window.location.href);
    here.searchParams.delete(SUPPLIER_PANEL_PARAM);
    return supplierPanelHref(here.pathname, here.searchParams.toString(), hit.value);
  });
}
