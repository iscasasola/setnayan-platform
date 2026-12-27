'use client';

import { useEffect } from 'react';

/** On a phone the tab row is wider than the screen: start it with the picked tab showing. Moves the row only, never the page. */
export function PickedTabInView({ picked }: { picked: string }) {
  useEffect(() => {
    const row = document.querySelector<HTMLElement>('[data-integrity-tabs]');
    const tab = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && tab) row.scrollLeft = tab.offsetLeft + tab.offsetWidth / 2 - row.clientWidth / 2;
  }, [picked]);
  return null;
}
