'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 🚪 The event's doors to a page that opens on top (`lib/event-panels.ts`, opened by query): a press on any existing
 * link to such a page opens it over the screen it was pressed on. Mounted once, by the event layout.
 *
 * ⚡ The panel table and the listener (`use-panel-doors.ts`) load by `import()` once the page has drawn, never in the
 * first load: this layout is under the Maker, whose first-load JavaScript has a ceiling
 * (`scripts/check-maker-js-budget.mjs`; #8833 read 1.6 KB over with them inline). Until they arrive a press goes to the
 * page's own address, exactly as it did before panels.
 */
export function EventPanelDoors({ eventId }: { eventId: string }) {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    let stop: (() => void) | null = null;
    void Promise.all([import('@/lib/event-panels'), import('@/app/_components/panels/use-panel-doors')]).then(
      ([panels, doors]) => {
        if (!live) return;
        stop = doors.listenForPanelDoors(router, (url) => {
          const hit = panels.eventPanelForPath(url.pathname, url.search, eventId);
          if (!hit) return null;
          const here = new URL(window.location.href);
          here.searchParams.delete(panels.EVENT_PANEL_PARAM);
          return panels.eventPanelHref(here.pathname, here.searchParams.toString(), hit.value);
        });
      },
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [eventId, router]);
  return null;
}
