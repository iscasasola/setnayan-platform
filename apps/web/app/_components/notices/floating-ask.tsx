'use client';

/**
 * 🪟 THE ALERTS QUESTION, FLOATING (owner approved 3 Dec 2026, corpus `prototypes/floating_notice_card_2026-12-03/`):
 * the first open ask (`arranged().float[0]`) in ONE card — the bell, one line with its ⓘ, ONE filled Yes, the quiet
 * "Not now" (no ×) — portalled to <body> at the floating place. It waits while the spot is taken (the update card, a
 * toast), while a layer covers the page, while the page holds it (Seats while editing), while a text box has focus, and
 * until the page has settled. Its rules (2.5 s, two Not nows, the iPhone ⓘ, the app's own path) stay with each ask.
 *
 * Its own chunk: `<Notice ask>` (`notices.tsx` › FloatingAsk) loads this file only in the browser, and only once an ask
 * is the first one waiting — so the card, its stylesheet and its watchers (`floating-spot.ts`) are never in a page's
 * first load, and a server render never reaches them.
 * 🔒 lib/an-alerts-question-floats.test.ts
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Bell } from 'lucide-react';
import { whenPageSettles } from '@/lib/when-page-settles';
import { usePageArrived } from '@/lib/page-arrival';
import { arranged, getServerSnapshot, getSnapshot, subscribe } from './notice-store';
import { NoticeLine } from './notices';
import { BY_ITS_OWN_WIDTH } from './notice-styles';
import { useFloatingSpotFree, useFloorLift } from './floating-spot';
import card from './floating-card.module.css';

/** The page has settled once since this tab loaded (`whenPageSettles`): a question never arrives on the first paint. */
let settledOnce = false;
function usePageSettled(): boolean {
  const [settled, setSettled] = useState(settledOnce);
  useEffect(() => {
    if (settled) return;
    return whenPageSettles(() => {
      settledOnce = true;
      setSettled(true);
    });
  }, [settled]);
  // …and the page it belongs to has ARRIVED (lib/page-arrival.ts): a question never lands over a page still entering.
  const arrived = usePageArrived();
  return settled && arrived;
}

export default function FloatingAskCard({ id }: { id: string }) {
  const s = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const entry = arranged(s).float[0];
  const mine = entry?.id === id;
  const settled = usePageSettled();
  const free = useFloatingSpotFree(mine && settled);
  const lift = useFloorLift(mine && settled && free);
  if (!mine || !settled || !free) return null;
  return createPortal(
    <div data-app-chrome="" data-floating-ask={entry.key} className={`${card.askPlace} z-sn-pop`} style={{ ['--sn-ask-lift' as string]: `${lift}px` }}>
      <div className={`${card.card} ${card.rise} ${BY_ITS_OWN_WIDTH}`} data-floating-card="">
        <NoticeLine
          entry={{ ...entry, mark: entry.mark ?? <Bell aria-hidden className="h-4 w-4 shrink-0 text-ink/60" strokeWidth={1.75} data-notice-mark="bell" /> }}
          flat
        />
      </div>
    </div>,
    document.body,
  );
}
