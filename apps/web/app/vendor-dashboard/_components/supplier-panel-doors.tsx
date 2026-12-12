'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 🚪 The console's doors to a page that opens on top (`lib/supplier-panels.ts`, opened by query): a press on any
 * existing link to such a page opens it over the screen it was pressed on. Mounted once, by the console layout.
 *
 * ⚡ The listener and the panel table (`supplier-panel-listen.ts`) load by `import()` once the page has drawn, never in
 * the first load, the same way as the event's doors (`event-panel-doors.tsx`). Until they arrive a press goes to the
 * page's own address, exactly as it did before panels.
 */
export function SupplierPanelDoors() {
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    void import('./supplier-panel-listen').then((m) => {
      if (live) stop = m.listenForSupplierPanelDoors(router);
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [router]);
  return null;
}
