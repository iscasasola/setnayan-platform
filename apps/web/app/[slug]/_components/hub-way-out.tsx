'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { HOME_FROM_THE_HUB, WAY_OUT_GOING, WAY_OUT_LABEL, WAY_OUT_WORD } from '@/lib/leave-event';

/**
 * ‹ SETNAYAN — THE WAY OUT OF THE EVENT HUB (owner, 3 Dec 2026; drawing `event_hub_exit_and_leave_2026-12-03_fable`,
 * frame 1 "Event Hub"). One 44px press in the TOP-LEFT corner of every page of the event, the cover included: an arrow
 * and the Setnayan name. It always opens the person's own Home (`/dashboard?hub=1`), never "the page before". Pressed,
 * it reads "Opening your Home…".
 *
 * Drawn by the server ONLY for a signed-in member of this event (`HubWayOutGate`, `wayOutShows`): a guest with no
 * account sees nothing new, the top-right stays the music button's (`TOP_CORNER_SLOT_ID`) and the bottom bar is
 * unchanged. It wears the music button's glass so the two corners read as one pair.
 */
export function HubWayOut() {
  const [going, setGoing] = useState(false);
  return (
    <Link
      href={HOME_FROM_THE_HUB}
      prefetch={false}
      aria-label={WAY_OUT_LABEL}
      aria-busy={going || undefined}
      onClick={() => setGoing(true)}
      data-hub-way-out=""
      className={`fixed left-[max(0.75rem,var(--sn-safe-l))] z-50 inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-ink/10 pl-2.5 pr-4 shadow-sm backdrop-blur transition-colors ${
        going ? 'bg-ink text-cream' : 'bg-cream/90 text-ink hover:bg-cream'
      }`}
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
    >
      {going ? (
        <span className="text-sn-md font-semibold" role="status">
          {WAY_OUT_GOING}
        </span>
      ) : (
        <>
          <ChevronLeft aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span className="pt-px text-sn-xs font-semibold uppercase tracking-[0.2em]">{WAY_OUT_WORD}</span>
        </>
      )}
    </Link>
  );
}
