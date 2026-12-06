'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Sheet } from '@/app/_components/sheet';
import { RiseRoute } from '@/app/_components/rise/rise-route';
import { RISE_CLOSE_MS } from '@/lib/rise-motion';
import { PANEL_OVER_ATTR, PANEL_OVER_EVENT } from '@/lib/appearance';
import { panelOpenedHere } from './use-panel-doors';

/**
 * 🗂 A PAGE OPEN ON TOP OF ITS TAB — the one frame every area uses (owner 6 Dec 2026, *"Yes real app preview"*). The
 * tab under it never unmounts, so closing lands back on the tab at the same scroll.
 *
 *   · `rise`  — the shared `RiseRoute` (RiseScreen full screen): ✕ / Back pop its entry, then the route's.
 *   · `sheet` — the shared `Sheet`, half height on a phone, a wide drawer from 701. The route owns the history entry
 *     (`backCloses={false}`, the Sheet's documented case), so the phone's Back is one press and lands on the tab; ✕, Esc,
 *     the backdrop and a drag down play the Sheet's close, then step back through the route's entry.
 *
* `query` names the search parameter of a panel opened BY QUERY (the event's `panel`): when that address was loaded on
 * its own (a refresh, a shared link) there is no tab in the history to step back to, so ✕ replaces the address with
 * the tab's — decided when it closes, from the address as it then is (the router may not have written it at mount).
 * `column` gives a risen page the page column its area's layout drew it in. 🌗 While up, the screen keeps the tab's look.
 * 🔒 app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts
 */
export function PanelFrame({
  kind,
  title,
  data,
  query,
  column,
  children,
}: {
  kind: 'sheet' | 'rise';
  title: string;
  /** The panel's own name on the page (`data-rise-screen` / `data-event-panel`). */
  data: string;
  query?: string;
  column: string;
  children: ReactNode;
}) {
  const router = useRouter();
  /* 🔁 A FRAME THAT HAS LEFT OPENS AGAIN. Panels opened by query share one slot, so React keeps this frame when one
     panel's address gives way to another's — Back from Contracts lands on Documents, a fast press reopens what just
     closed — and the frame would still hold its own "closed". Once it has started to leave, the next address it is
     drawn for gets a fresh frame (a new key). A frame that has not left never remounts: a page that writes its own
     search inside it keeps everything it holds. */
  const left = useRef(false);
  const [round, setRound] = useState(0);
  const address = `${usePathname()}?${useSearchParams()?.toString() ?? ''}`;
  useEffect(() => {
    if (!left.current) return;
    left.current = false;
    setRound((n) => n + 1);
  }, [address]);
  /* ✕ on a panel opened by query and LOADED on its own: the tab's address, to replace with. Null: step back, as shipped. */
  const home = (): boolean => {
    left.current = true;
    if (!query) return false;
    const here = new URL(window.location.href);
    if (!here.searchParams.has(query) || panelOpenedHere(here.pathname + here.search)) return false;
    here.searchParams.delete(query);
    router.replace(here.pathname + here.search + here.hash, { scroll: false });
    return true;
  };
  useWearsTheTabsLook(Boolean(query));
  if (kind === 'rise') {
    return (
      <RiseRoute key={round} title={title} data={data} onLeave={query ? home : undefined}>
        <div className={column}>{children}</div>
      </RiseRoute>
    );
  }
  return (
    <SheetRoute key={round} title={title} data={data} home={home}>
      {children}
    </SheetRoute>
  );
}

function SheetRoute({ title, data, home, children }: { title: string; data: string; home: () => boolean; children: ReactNode }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(true);
  const leaving = useRef(false);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    setOpen(false);
    // The Sheet plays its close (80 % of the open), then the route steps back to the tab.
    window.setTimeout(() => home() || router.back(), RISE_CLOSE_MS);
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
 * marked before paint — with the tab's address when the panel is opened by query (the address IS the tab's), or empty
 * when the address is the page's own (an intercept: the tab is the screen before) — and the theme is asked again.
 * Its "gone" is told a tick later, so a panel swapped for the next (Documents → Contracts) never lets go in between.
 */
function useWearsTheTabsLook(byQuery: boolean) {
  useLayoutEffect(() => {
    document.documentElement.setAttribute(PANEL_OVER_ATTR, byQuery ? window.location.pathname : '');
    window.dispatchEvent(new Event(PANEL_OVER_EVENT));
    return () => {
      document.documentElement.removeAttribute(PANEL_OVER_ATTR);
      window.setTimeout(() => window.dispatchEvent(new Event(PANEL_OVER_EVENT)), 0);
    };
  }, [byQuery]);
}
