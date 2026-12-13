'use client';

/**
 * ThumbDock — where a `ThumbRow` sits on a page that had no floating row of its
 * own yet (Events, Discover; owner 2026-10-22 "One thumb row").
 *
 * · Phone and tablet (< 1024): drawn into <body> (a transformed ancestor would
 *   capture `position: fixed`), on the bottom dock (`--sn-bottomdock-h`, which
 *   the iPhone shell publishes with its home-indicator inset), sliding up once
 *   the page has arrived (lib/page-arrival.ts) — the same plumbing `SupplierThumbRow` and Find carry.
 * · Computer (≥ 1024): not floating — the row is the content column's first
 *   line, drawn where the host mounted it.
 * · 🧭 INSIDE A SHEET OR A RISEN SCREEN (`InSheet`, set by `Sheet` and `RiseScreen`): drawn IN PLACE, standing at the
 *   foot of the sheet's own scroll (sticky), on every width and from the first render. On <body> it would sit at
 *   `--sn-z-thumb` (25) under the sheet's layer (50 and up) and be made inert by the sheet's lock — the owner's iPhone,
 *   9 Dec 2026: Event services opened as a sheet over the event Home, "More guest photos" ticked, and no Pay button
 *   anywhere. The same rule the supplier's thumb row keeps (`supplier-thumb-row.tsx`).
 *   🔒 `app/dashboard/[eventId]/studio/website-pro/the-pay-bar-shows-in-the-sheet.test.ts`.
 */
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterPageArrives } from '@/lib/page-arrival';
import { InSheet } from '@/app/_components/sheet';
import styles from './thumb-row.module.css';

const DESK = '(min-width: 1024px)';

export function ThumbDock({
  children,
  noBar = false,
}: {
  children: ReactNode;
  /** The page has no account bar below it (/help, /features): stand on the screen's foot (safe area), not 64px up. */
  noBar?: boolean;
}) {
  const inSheet = useContext(InSheet);
  const [desk, setDesk] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(DESK);
    const sync = () => setDesk(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    // Slides up once the page has ARRIVED — after its entrance, never over a page still at opacity 0.
    const stop = afterPageArrives(() => setOn(true));
    return () => {
      mq.removeEventListener('change', sync);
      stop();
    };
  }, []);
  if (inSheet) {
    return (
      <div className={styles.sheetLine} data-thumb-dock-in-sheet="">
        {children}
      </div>
    );
  }
  if (desk === null) return null;
  if (desk) return <div className={styles.deskLine}>{children}</div>;
  return createPortal(
    <div className={noBar ? `${styles.dock} ${styles.dockNoBar}` : styles.dock} data-on={on ? 'true' : 'false'} data-thumb-dock="" data-tuck-row={noBar ? undefined : ''}>
      {children}
    </div>,
    document.body,
  );
}
