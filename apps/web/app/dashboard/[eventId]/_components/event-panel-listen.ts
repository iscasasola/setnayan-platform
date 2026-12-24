'use client';

import { listenForPanelDoors } from '@/app/_components/panels/use-panel-doors';
import { EVENT_PANEL_PARAM, eventPanelForPath, eventPanelHref, onAddressPanel } from '@/lib/event-panels';

/**
 * 🚪 The event's doors, listening: a pressed link to a page that opens on top (`lib/event-panels.ts`) opens it over
 * the screen it was pressed on, by the tab's `?panel=`. Loaded by `import()` from `event-panel-doors.tsx`, never in the
 * first load (the Maker ceiling, #8833). Returns the cleanup.
 */
export function listenForEventPanelDoors(router: Parameters<typeof listenForPanelDoors>[0], eventId: string): () => void {
  return listenForPanelDoors(router, (url) => {
    const hit = eventPanelForPath(url.pathname, url.search, eventId);
    if (!hit) return null;
    const here = new URL(window.location.href);
    if (onAddressPanel(here.pathname, eventId)) return null;
    here.searchParams.delete(EVENT_PANEL_PARAM);
    return eventPanelHref(here.pathname, here.searchParams.toString(), hit.value);
  });
}
