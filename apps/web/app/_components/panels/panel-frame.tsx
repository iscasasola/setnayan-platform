'use client';

import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { RiseRoute } from '@/app/_components/rise/rise-route';
import { RISE_CLOSE_MS } from '@/lib/rise-motion';
import { PANEL_OVER_ATTR, PANEL_OVER_EVENT } from '@/lib/appearance';
import { holdPlaceAt } from '@/lib/overlay-lock';
import { opensAgain, takePressPlace, GUARD_MS } from '@/lib/panel-place';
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
 * 🪪 ONE HEADER (owner 8 Dec, *"simple but still ergonomically correct"*; `look-rule-panel-header-2026-12-08.md`): the
 * frame's head names the page once and holds the one ✕ — the 48 px row below (the Sheet's `named` head), or RiseScreen's ✕ · title — so
 * inside `[data-panel-body]` panel-body.css stops drawing the page's own "‹ Back to …" link and its drawn masthead title
 * (kept for a screen reader). The sheet's body starts 12 px under the head with one 16 px side margin. On its own
 * address the page draws both, as shipped. 🔒 app/_components/panels/a-panel-wears-one-header.test.ts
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
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? '';
  const address = `${pathname}?${search}`;
  /* The address this frame was opened for (an intercepted panel's own page). */
  const ownPath = useRef(pathname);
  useEffect(() => {
    if (!left.current) return;
    /* …but only for an address that still names a panel. On the way out the address becomes the tab's own: a fresh
       frame there would open the closed sheet again and lock the page for the moment until the slot lets go (the trace
       of 8 Dec: locked again from +360 to +973 ms after ✕). It stays "left" until a panel's address comes, so a fast
       press after ✕ still opens fresh. `lib/panel-place.ts` › `opensAgain`. */
    if (!opensAgain({ query, ownPath: ownPath.current }, { pathname, search: search ? `?${search}` : '' })) return;
    left.current = false;
    setRound((n) => n + 1);
  }, [address, pathname, search, query]);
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
  useKeepsTheTabsPlace();
  if (kind === 'rise') {
    return (
      <RiseRoute key={round} title={title} data={data} onLeave={query ? home : undefined} standsFirst>
        <div className={column} data-panel-body="">
          {/* A page still on its way waits here, under its standing screen, never higher (it would take the tab with it). */}
          <Suspense fallback={null}>{children}</Suspense>
        </div>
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
    <Sheet
      open={open}
      onClose={close}
      labelledById={id}
      named
      head={
        <header data-sheet-named="" className="flex min-h-12 items-center gap-2 pl-4 pr-1">
          <h2 id={id} className="min-w-0 flex-1 truncate text-sn-xl font-bold leading-tight text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            data-sheet-close=""
            className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/55 hover:bg-ink/5 hover:text-ink"
          >
            <X aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        </header>
      }
      wide
      backCloses={false}
    >
      <div data-event-panel={data} data-panel-body="" className="px-4 pt-3">
        {children}
      </div>
    </Sheet>
  );
}

/**
 * ↕ The tab under a panel opened by a press stays where it stood (owner, 8 Dec: "fix the scroll fault";
 * `lib/panel-place.ts`). The place is the one noted at the press's pointer-down, taken here by how recent it is — never
 * looked up by the address, which may not be written yet when the tab moves (Shop 240 → 196 with the address still
 * `/shop`; Portfolio → All albums 65 → 0). What moves it between the press and the modal lock:
 *   · Next's layout router scrolling the page column into view (`handlePotentialScroll`) in a commit after the push;
 *   · the tab re-rendering for its new search, shorter for a moment, so the browser clamps the scroll with no event.
 * So until the lock is on, the place is put back whenever it moves (a scroll event, or each frame) for at most
 * `GUARD_MS` or until the person scrolls themself; the moment the lock is on, it is handed the place (`holdPlaceAt`),
 * and ✕ / Back land on that pixel.
 */
function useKeepsTheTabsPlace() {
  useLayoutEffect(() => {
    const y = takePressPlace(performance.now());
    if (y === null) return;
    const html = document.documentElement;
    const isLocked = () => html.dataset.overlayLocked !== undefined;
    const put = () => {
      if (!isLocked() && Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
    };
    put();
    queueMicrotask(put);
    if (isLocked()) {
      holdPlaceAt(y);
      return;
    }
    let raf = 0;
    const until = performance.now() + GUARD_MS;
    const tick = () => {
      put();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
      else stop();
    };
    const watch = new MutationObserver(() => {
      if (!isLocked()) return;
      holdPlaceAt(y);
      stop();
    });
    /* The person's own scroll is theirs: the guard stands down at their first touch, wheel or key. */
    const stop = () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      window.removeEventListener('scroll', put);
      for (const t of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(t, stop, true);
    };
    watch.observe(html, { attributes: true, attributeFilter: ['data-overlay-locked'] });
    window.addEventListener('scroll', put, { passive: true });
    for (const t of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(t, stop, { capture: true, passive: true });
    raf = requestAnimationFrame(tick);
    return stop;
  }, []);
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
