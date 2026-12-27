'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { noteRoomChecked } from '@/lib/live-studio-room-checks';
import {
  CHANNEL_REFRESH_MS,
  shouldWatchChannels,
} from '@/lib/live-studio-channel-freshness';
import { useVisibleTick } from '@/lib/use-day-of-live-refresh';

/**
 * Render-nothing companion that keeps the control room's camera cards current.
 *
 * The controller resolves each channel's honest status on the SERVER
 * (`resolveChannelStatus`) and then never re-renders on its own — see the module
 * header of lib/live-studio-channel-freshness.ts for the measurement. This calls
 * `router.refresh()` on the heartbeat while the tab is visible, so the resolved
 * status the host reads is one the server computed seconds ago rather than
 * whenever they happened to open the page.
 *
 * Silent by design and a PULL, never a push — the same posture as
 * {@link LiveRefresher}, and it reuses the same tick machinery so the two
 * surfaces cannot drift on what "visible" or "focused" means.
 *
 * It asks one light question first (`/api/live-studio/room`): a refresh that fails on the way makes the browser load
 * the page anew, and one that can't read the event has nothing to draw. Neither may cost a running show its room.
 *
 * ⚠ NOT gated on `isLive`. Most of the waiting a host does is BEFORE going live —
 * scan the join card, walk back to the laptop — and that is the direction of the
 * lie a live-only refresh would leave in place.
 */
export function ChannelFreshness({
  eventId,
  channels,
}: {
  eventId: string;
  /** One entry per channel: does it have a camera seat bound to it at all? */
  channels: readonly { hasSeat: boolean }[];
}) {
  const router = useRouter();
  const asking = useRef(false);
  const refreshIfReachable = async () => {
    if (asking.current) return;
    asking.current = true;
    const answered = await roomAnswers(eventId);
    asking.current = false;
    // A "no" refreshes too: the server then closes the room itself.
    if (answered) router.refresh();
    else noteRoomChecked(false);
  };
  // one-render: keep (realtime) — the heartbeat re-reads channel freshness while visible; nothing was pressed here.
  useVisibleTick(() => true, () => void refreshIfReachable(), {
    intervalMs: CHANNEL_REFRESH_MS,
    // Nothing bound → nothing can change without a host action → no timer at all.
    enabled: shouldWatchChannels({ channels }),
  });
  return null;
}

/** Did the server answer, and could it check the event and the seat? */
async function roomAnswers(eventId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/live-studio/room?event_id=${encodeURIComponent(eventId)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const { room } = (await res.json()) as { room?: string };
    return room === 'yes' || room === 'no';
  } catch {
    return false;
  }
}
