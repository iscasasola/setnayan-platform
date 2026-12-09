'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 🚪 The event's doors to a page that opens on top (`lib/event-panels.ts`, opened by query): a press on any existing
 * link to such a page opens it over the screen it was pressed on. Mounted once, by the event layout.
 *
 * ⚡ The listener and the panel table (`event-panel-listen.ts`) load by `import()` once the page has drawn, never in the
 * first load: this layout is under the Maker, whose first-load JavaScript has a ceiling
 * (`scripts/check-maker-js-budget.mjs`; #8833 read 1.6 KB over with them inline). Until they arrive a press goes to the
 * page's own address, exactly as it did before panels.
 */
export function EventPanelDoors({ eventId }: { eventId: string }) {
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    void import('./event-panel-listen').then((m) => {
      if (live) stop = m.listenForEventPanelDoors(router, eventId);
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [eventId, router]);
  return null;
}
