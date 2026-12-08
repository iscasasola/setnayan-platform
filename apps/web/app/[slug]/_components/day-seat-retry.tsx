'use client';

import { useRouter } from 'next/navigation';
import { Armchair, Gift } from 'lucide-react';
import { DAY_ROW_TILE } from '@/app/_components/get-directions';

/**
 * 🪑 "Seat didn't load · tap to retry" — the day row's seat tile when the seat read failed (the day template,
 * owner-approved 8 Dec 2026, PR #8894 PLAN §3 Live "My seat · Directions · E-Gifts", Failed column). Never a blank
 * that reads as "no table". `router.refresh()` re-runs the page's reads on the server and keeps the guest on Live,
 * where they are — as the seat line's own Reload does (`seat-reload-button.tsx`).
 * Its words are 15 px (`text-sn-lg`, #8907 review 1): a failure a guest must read at arm's length, in a room.
 */
/* 🎁 E-Gifts' twin (#8907 review 1): a gift read that failed says so in the gift tile's place, never "no gifts". */
const RETRY = {
  seat: { Icon: Armchair, words: 'Seat didn’t load · tap to retry' },
  gifts: { Icon: Gift, words: 'E-Gifts didn’t load · tap to retry' },
} as const;

export function DaySeatRetry({ which = 'seat' }: { which?: keyof typeof RETRY } = {}) {
  const { Icon, words } = RETRY[which];
  const router = useRouter();
  const retry = () => {
    // one-render: keep (retry) — the guest’s retry on a seat that could not be read; no write came before it.
    router.refresh();
  };
  return (
    <button type="button" onClick={retry} data-day-row={which} data-read-failed="" className={DAY_ROW_TILE}>
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-terracotta-700" strokeWidth={1.9} />
      <span className="min-w-0 text-sn-lg leading-tight text-terracotta-700">{words}</span>
    </button>
  );
}
