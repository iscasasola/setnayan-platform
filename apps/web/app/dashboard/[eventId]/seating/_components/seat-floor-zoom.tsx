'use client';

import { Minus, Plus, Scan } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import styles from './seat-floor-zoom.module.css';

/**
 * 🔍 THE ZOOM IS IN THE THUMB ROW (owner 2026-11-20, "Yes, your picks"; drawing § 5 "Zoom stack at the right edge → the
 * pill in the thumb row (fit · − · +)" and § 2 "search · (zoom on 2D) · look · Show and sort"). On Guests › Seats › 2D
 * the stack that stood at the floor's right edge leaves the plan, so nothing covers it; these three presses sit in the
 * thumb row as one pill, in the middle of the row. Each is 44 px (the row's own seat sizing, `thumb-row.module.css`
 * `.nodeRound`). The handlers are the plan's own (`fitView` · `zoomAround`) — there is no second zoom.
 * Outside Guests the plan keeps its shipped stack (`zoomStack`). 🔒 the-floor-wears-its-chrome.test.ts
 */
export function SeatZoomPill({
  onFit,
  onOut,
  onIn,
  atClosest = false,
  atFarthest = false,
}: {
  onFit: () => void;
  onOut: () => void;
  onIn: () => void;
  /* 🔍 AT ITS LIMIT A ZOOM LOOKS IT (live fault 4 Dec, RAGE_TAP "Zoom in" ×2, "Zoom out" ×1): at the plan's closest
     zoom a + press changed nothing and drew nothing, so it was pressed again and again. At a limit that sign is grey
     and its name says why. */
  atClosest?: boolean;
  atFarthest?: boolean;
}) {
  return (
    <span data-seat-plan-zoom="" className={styles.pill}>
      {/* Fit wears corner brackets, never ⤢ — ⤢ reads as "full screen", and the plan has none (owner 2026-10-30). */}
      <ActionButton tone="neutral" iconOnly icon={Scan} label="Fit the room" onClick={onFit} data-seat-zoom="fit" />
      <ActionButton tone="neutral" iconOnly icon={Minus} label={atFarthest ? 'Zoomed out all the way' : 'Zoom out'} onClick={onOut} disabled={atFarthest} data-seat-zoom="out" />
      <ActionButton tone="neutral" iconOnly icon={Plus} label={atClosest ? 'Zoomed in all the way' : 'Zoom in'} onClick={onIn} disabled={atClosest} data-seat-zoom="in" />
    </span>
  );
}
