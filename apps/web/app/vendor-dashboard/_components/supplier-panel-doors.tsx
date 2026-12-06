'use client';

import { useCallback } from 'react';
import { usePanelDoors } from '@/app/_components/panels/use-panel-doors';
import { SUPPLIER_PANEL_PARAM, supplierPanelForPath, supplierPanelHref } from '@/lib/supplier-panels';
import { notePanelPress } from './supplier-panel-scroll';

/**
 * 🚪 The console's doors to a page that opens on top (`lib/supplier-panels.ts`, opened by query): a press on any
 * existing link to such a page opens it over the screen it was pressed on. Mounted once, by the console layout.
 */
export function SupplierPanelDoors() {
  const toPanel = useCallback((url: URL) => {
    const hit = supplierPanelForPath(url.pathname, url.search);
    if (!hit) return null;
    const here = new URL(window.location.href);
    here.searchParams.delete(SUPPLIER_PANEL_PARAM);
    const href = supplierPanelHref(here.pathname, here.searchParams.toString(), hit.value);
    notePanelPress(href);
    return href;
  }, []);
  usePanelDoors(toPanel);
  return null;
}
