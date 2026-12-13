'use client';

import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';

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

/** Whether a page's title only repeats the name its panel's head shows (pure). */
export function repeatsThePanelsName(panel: string | null, title: string | null | undefined): boolean {
  const norm = (s: string) => s.replace(/[’']/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  return Boolean(panel && title && norm(panel) === norm(title));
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
