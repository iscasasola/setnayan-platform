'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { NEWER_VERSION_WAITS, THIS_BUILD, pageIsKept } from '@/lib/build-version';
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
    const answer = await askRoom(eventId);
    asking.current = false;
    if (answer === 'unread') noteRoomChecked(false);
    // The host no longer serves this page's own version: a refresh would load the page anew. Not during a show.
    else if (answer === 'newer' && pageIsKept(document)) window.dispatchEvent(new CustomEvent(NEWER_VERSION_WAITS, { detail: 'still' }));
    // A "no" refreshes too: the server then closes the room itself.
    // one-render: keep (realtime) — the heartbeat re-reads channel freshness while visible; nothing was pressed here.
    else router.refresh();
  };
  useVisibleTick(() => true, () => void refreshIfReachable(), {
    intervalMs: CHANNEL_REFRESH_MS,
    // Nothing bound → nothing can change without a host action → no timer at all.
    enabled: shouldWatchChannels({ channels }),
  });
  return null;
}

/** Could the server check the event and the seat, and does this page's own version still answer? */
async function askRoom(eventId: string): Promise<'read' | 'newer' | 'unread'> {
  try {
    const deployment = process.env.NEXT_DEPLOYMENT_ID;
    const res = await fetch(`/api/live-studio/room?event_id=${encodeURIComponent(eventId)}`, {
      cache: 'no-store',
      // The header Next sends with its own refresh, so that this is answered from the same place.
      headers: deployment ? { 'x-deployment-id': deployment } : undefined,
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return 'unread';
    const { room, build } = (await res.json()) as { room?: string; build?: string };
    if (room !== 'yes' && room !== 'no') return 'unread';
    return build === THIS_BUILD ? 'read' : 'newer';
  } catch {
    return 'unread';
  }
}
