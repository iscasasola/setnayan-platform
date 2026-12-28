'use client';

import { createContext, useContext, useEffect, type CSSProperties, type ReactNode } from 'react';
import { useRiseRouteHead } from '@/app/_components/rise/rise-route';
import { markEntryForOpenLayer } from '@/lib/use-back-closes';

/**
 * 🪪 ONE HEADER IN A SUPPLIER PANEL (owner 8 Dec, `look-rule-panel-header-2026-12-08.md`; `app/_components/panels/
 * panel-body.css`). The panel's head already names the page, so a page's own pinned row (`ToolPin`) that only says that
 * name again is not drawn a second time inside the panel. A row that says something else (a Toolkit shelf, a QR's own
 * name, "Packages" in the Bundles sheet) stays. `SupplierPanel` hands the name down; on its own address there is none,
 * so the page draws its row as shipped. 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
const PanelName = createContext<string | null>(null);

export function PanelNameProvider({ name, children }: { name: string; children: ReactNode }) {
  return <PanelName.Provider value={name}>{children}</PanelName.Provider>;
}

/**
 * ‹ ONE STEP INSIDE A FULL-SCREEN PANEL (owner 15 Dec 2026: *"Business, Promote, Toolkit, Badges should be like settings
 * with a full screen interface"* · *"with an exit on the upper left"*). The Toolkit's shelves and widget pages open in
 * the Toolkit's own screen, one step in. A risen page's pinned row drops its ‹ and its title (`BackWhenNotRisen` — the
 * screen's head holds them), so there the page names the HEAD instead: its own name over the panel's, and ‹ in ✕'s
 * place, the upper left, stepping back one page (`RiseRoute`'s head override, final check B9: one level, never a popup
 * on a popup). The phone's Back steps the same way: the entry the page arrived on is marked the screen's own
 * (`markEntryForOpenLayer`). `SupplierPanel` says which panels step in; anywhere else nothing changes.
 * 🔒 app/vendor-dashboard/shop/the-shop-tiles-open-full-screen.test.ts
 */
const StepsIn = createContext(false);

export function PanelStepsIn({ on, children }: { on: boolean; children: ReactNode }) {
  return <StepsIn.Provider value={on}>{children}</StepsIn.Provider>;
}

/** The word the ‹ carries for a screen reader. */
export const STEP_BACK_LABEL = 'Back';

/** Whether a page's title only repeats the name its panel's head shows (pure). */
export function repeatsThePanelsName(panel: string | null, title: string | null | undefined): boolean {
  const norm = (s: string) => s.replace(/[’']/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  return Boolean(panel && title && norm(panel) === norm(title));
}

/** A page's own title row, away when the panel around it already says that name and the row holds nothing else. */
export function PageNameRow({ title, whole, className, children }: { title: string; whole: boolean; className?: string; children: ReactNode }) {
  const same = repeatsThePanelsName(useContext(PanelName), title);
  return (
    <div className={className} data-set-two-pin="" data-page-name={same && whole ? '' : undefined}>
      {children}
    </div>
  );
}

/**
 * `ToolPin`'s row. Repeating the panel's name: a row with nothing else in it is marked `data-page-name` (panel-body.css
 * keeps it for a screen reader only, back and all); a row that also holds a count or a line keeps them and loses only its
 * title (`supplier-panel.css`).
 */
export function ToolPinRow({
  title,
  whole,
  className,
  style,
  ghost = false,
  children,
}: {
  title: string;
  /** The row holds only the back and the title. */
  whole: boolean;
  className: string;
  style?: CSSProperties;
  /** The row's Ghost while the page reads (`tool-page-ghost.tsx`), so it steps aside exactly as the row will. */
  ghost?: boolean;
  children: ReactNode;
}) {
  const same = repeatsThePanelsName(useContext(PanelName), title);
  // ‹ One step inside a full-screen panel: this page names the screen's head, and ‹ steps back one page.
  const setHead = useRiseRouteHead()?.set;
  const stepsIn = useContext(StepsIn) && !ghost && !same && Boolean(title);
  useEffect(() => {
    if (!stepsIn || !setHead) return;
    // The address this page arrived on stays the screen's own, so Back steps one page back and never closes the screen.
    markEntryForOpenLayer();
    setHead({ title, back: { label: STEP_BACK_LABEL, onBack: () => window.history.back() } });
    return () => setHead(null);
  }, [stepsIn, setHead, title]);
  return (
    <div
      className={className}
      style={style}
      data-tool-pin={ghost ? undefined : ''}
      data-tool-pin-ghost={ghost ? '' : undefined}
      data-page-name={same && whole ? '' : undefined}
      data-names-the-panel={same && !whole ? '' : undefined}
    >
      {children}
    </div>
  );
}
