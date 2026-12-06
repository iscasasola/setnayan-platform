'use client';

import { useCallback } from 'react';
import { usePanelDoors } from '@/app/_components/panels/use-panel-doors';
import { EVENT_PANEL_PARAM, eventPanelForPath, eventPanelHref } from '@/lib/event-panels';

/**
 * 🚪 The event's doors to a page that opens on top (`lib/event-panels.ts`, opened by query): a press on any existing
 * link to such a page opens it over the screen it was pressed on. Mounted once, by the event layout.
 */
export function EventPanelDoors({ eventId }: { eventId: string }) {
  const toPanel = useCallback(
    (url: URL) => {
      const hit = eventPanelForPath(url.pathname, url.search, eventId);
      if (!hit) return null;
      const here = new URL(window.location.href);
      here.searchParams.delete(EVENT_PANEL_PARAM);
      return eventPanelHref(here.pathname, here.searchParams.toString(), hit.value);
    },
    [eventId],
  );
  usePanelDoors(toPanel);
  return null;
}
