'use client';

import type { ReactNode } from 'react';
import { PanelFrame } from '@/app/_components/panels/panel-frame';
import { EVENT_PANEL_PARAM, EVENT_PANELS, eventPanelData, type EventPanelKey } from '@/lib/event-panels';

/**
 * 🗂 A PAGE OPEN ON TOP OF ITS EVENT TAB (owner 6 Dec 2026, *"Yes real app preview"*; `lib/event-panels.ts`). The
 * shared frame (`app/_components/panels/panel-frame.tsx`), named and sized from the event's table. `byQuery` marks a
 * panel opened by the tab's `?panel=` (`event-panel-from-query.tsx`); an intercepted one is not.
 * 🔒 app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts
 */
/** The event layout's own page column (its `px-4 … lg:px-8` wrapper): a risen page was drawn inside it. */
const EVENT_PAGE_COLUMN = 'mx-auto w-full px-4 pb-6 pt-3 sm:px-6 sm:pt-6 lg:px-8';

export function EventPanel({ at, byQuery = false, children }: { at: EventPanelKey; byQuery?: boolean; children: ReactNode }) {
  const panel = EVENT_PANELS[at];
  return (
    <PanelFrame kind={panel.kind} title={panel.title} data={eventPanelData(at)} query={byQuery ? EVENT_PANEL_PARAM : undefined} column={EVENT_PAGE_COLUMN}>
      {children}
    </PanelFrame>
  );
}
