'use client';

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/app/_components/sheet';
import { RiseRoute } from '@/app/_components/rise/rise-route';
import { RISE_CLOSE_MS } from '@/lib/rise-motion';
import { EVENT_PANELS, eventPanelData, type EventPanelKey } from '@/lib/event-panels';
import { PANEL_OVER_ATTR, PANEL_OVER_EVENT } from '@/lib/appearance';

/**
 * 🗂 A PAGE OPEN ON TOP OF ITS TAB (owner 6 Dec 2026, *"Yes real app preview"*; `lib/event-panels.ts`).
 *
 * The event layout's `@panel` slot draws an intercepted page (`@panel/(.)<route>`) inside this, over the tab it was
 * tapped from — which never unmounts, so closing lands back on the tab at the same scroll. The page is the shipped page
 * itself (re-exported), so every control works as it does on its own address.
 *
 *   · `rise`  — the shared `RiseRoute` (RiseScreen full screen): ✕ / Back pop its entry, then the route's.
 *   · `sheet` — the shared `Sheet`, half height on a phone, a wide drawer from 701. The route owns the history entry
 *     (`backCloses={false}`, the Sheet's documented case), so the phone's Back is one press and lands on the tab; ✕, Esc,
 *     the backdrop and a drag down play the Sheet's close, then step back through the route's entry.
 * 🔒 app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts
 */
export function EventPanel({ at, children }: { at: EventPanelKey; children: ReactNode }) {
  const panel = EVENT_PANELS[at];
  const data = eventPanelData(at);
  useWearsTheTabsLook();
  if (panel.kind === 'rise') {
    return (
      <RiseRoute title={panel.title} data={data}>
        {/* The event layout's own page column (its `px-4 … lg:px-8` wrapper): the page was drawn inside it. */}
        <div className="mx-auto w-full px-4 pb-6 pt-3 sm:px-6 sm:pt-6 lg:px-8">{children}</div>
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
      <div data-event-panel={data} className="px-4">
        {children}
      </div>
    </Sheet>
  );
}

/**
 * 🌗 While a panel is up, the screen keeps the look of the tab under it (`themeAddress`, lib/appearance.ts): the root is
 * marked before paint and the theme is asked again. Its "gone" is told a tick later, so a panel swapped for the next
 * (Documents → Contracts) never lets go of the tab in between.
 */
function useWearsTheTabsLook() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute(PANEL_OVER_ATTR, '');
    window.dispatchEvent(new Event(PANEL_OVER_EVENT));
    return () => {
      document.documentElement.removeAttribute(PANEL_OVER_ATTR);
      window.setTimeout(() => window.dispatchEvent(new Event(PANEL_OVER_EVENT)), 0);
    };
  }, []);
}
