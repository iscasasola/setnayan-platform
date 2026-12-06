'use client';

import { useLayoutEffect } from 'react';
import { PANEL_OVER_ATTR, PANEL_OVER_EVENT } from '@/lib/appearance';

/**
 * 🌗 While a page is open ON TOP of a tab, the screen keeps the look of the tab under it (`themeAddress`,
 * lib/appearance.ts): the root is marked before paint and the theme is asked again. Its "gone" is told a tick later, so
 * a panel swapped for the next (Toolkit → a shelf) never lets go of the tab in between. The supplier console's panels
 * (`supplier-panel.tsx`) use it; it is the same rule as the event dashboard's panel.
 * 🔒 lib/the-panel-wears-its-tabs-look.test.ts · app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
export function useWearsTheTabsLook() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute(PANEL_OVER_ATTR, '');
    window.dispatchEvent(new Event(PANEL_OVER_EVENT));
    return () => {
      document.documentElement.removeAttribute(PANEL_OVER_ATTR);
      window.setTimeout(() => window.dispatchEvent(new Event(PANEL_OVER_EVENT)), 0);
    };
  }, []);
}
