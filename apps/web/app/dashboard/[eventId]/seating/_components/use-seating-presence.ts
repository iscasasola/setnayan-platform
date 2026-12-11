'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { viewingAsHostInBrowser } from '@/lib/view-as-host';
import { nextPeers, type PresenceMeta, type PresencePeer } from './seating-presence-peers';
import { NO_WINDOWS, otherWindowsOnPresence, type WindowClaim } from './seating-other-windows';

/**
 * Live presence for the seat-plan editor — who's here, which table each person
 * has selected ("Ana is editing Table 7"), and live cursors on the canvas.
 *
 * Transport follows the established `wall:{eventId}` convention: one Supabase
 * Realtime channel per event, keyed by the event's unguessable UUID. Presence
 * (low-frequency: join/leave + selected table) rides the presence API; cursors
 * (high-frequency) ride broadcast, throttled to ~12 msgs/s. Payloads carry
 * only a first name + canvas-percent coordinates — no guest or event data.
 * (Private-channel authorization via realtime.messages RLS is the planned
 * hardening pass, alongside the wall channel.)
 */

export type { PresencePeer } from './seating-presence-peers';

/** What this client publishes about its own lock state onto presence. */
export type LockBroadcast = {
  lockHolderId: string | null;
  lockHolderLabel: string | null;
  lockHeartbeatAt: string | null;
  /** 🪟 This open of the plan (`lock.window.id`) and when it claimed the edit — this person's other windows read it. */
  window?: string | null;
  editSince?: string | null;
};

export function useSeatingPresence(
  eventId: string,
  me: { id: string; name: string },
  selectedTableId: string | null,
  /** This client's view of the editor lock, re-broadcast on every change. */
  lock: LockBroadcast = { lockHolderId: null, lockHolderLabel: null, lockHeartbeatAt: null },
  /** False: join no channel (a venue's own plan in Spaces has no event to share). */
  enabled = true,
  /**
   * 🪟 This person's OTHER windows on this plan (another device, another tab) — the entries under their own presence
   * key that are not this window (`otherWindowsOnPresence`). Called only when that list changed.
   */
  onOtherWindows?: (windows: readonly WindowClaim[]) => void,
) {
  const [peers, setPeersState] = useState<Map<string, PresencePeer>>(() => new Map());
  // 🔂 The list as last drawn, read OUTSIDE a state updater: an unchanged sync must not even call setState — React
  // renders a component once more before bailing out of a same-value update that lands right after another update.
  const peersRef = useRef(peers);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);
  const lastSentRef = useRef(0);
  // Latest selection readable from the subscribe callback without re-joining.
  const selectedRef = useRef<string | null>(selectedTableId);
  selectedRef.current = selectedTableId;
  // Same for the lock snapshot (read inside subscribe + track without re-join).
  const lockRef = useRef<LockBroadcast>(lock);
  lockRef.current = lock;
  const windowsRef = useRef<readonly WindowClaim[]>(NO_WINDOWS);
  const onWindowsRef = useRef(onOtherWindows);
  onWindowsRef.current = onOtherWindows;

  useEffect(() => {
    // 👁 an admin viewing as host never writes from the browser (lib/view-as-host.ts · viewingAsHostInBrowser)
    if (!enabled || viewingAsHostInBrowser()) return;
    const setPeers = (next: Map<string, PresencePeer>) => {
      if (next === peersRef.current) return;
      peersRef.current = next;
      setPeersState(next);
    };
    const supabase = createClient();
    const channel = supabase.channel(`seating-presence:${eventId}`, {
      config: { presence: { key: me.id } },
    });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceMeta>();
        // 🔂 The same Map back when the others are unchanged (my own join / re-track) — no editor render for nothing.
        setPeers(nextPeers(peersRef.current, state, me.id));
        // 🪟 …and the same list back when this person's other windows are unchanged — no call at all.
        const windows = otherWindowsOnPresence(windowsRef.current, state, me.id, lockRef.current.window ?? null);
        if (windows !== windowsRef.current) {
          windowsRef.current = windows;
          onWindowsRef.current?.(windows);
        }
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        const p = payload as { id?: string; x?: number; y?: number } | null;
        if (!p || typeof p.id !== 'string' || p.id === me.id) return;
        if (typeof p.x !== 'number' || typeof p.y !== 'number') return;
        const peer = peersRef.current.get(p.id);
        if (!peer) return;
        const next = new Map(peersRef.current);
        next.set(p.id, { ...peer, cursor: { x: p.x, y: p.y, ts: Date.now() } });
        setPeers(next);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({
            name: me.name,
            table: selectedRef.current,
            lockHolderId: lockRef.current.lockHolderId,
            lockHolderLabel: lockRef.current.lockHolderLabel,
            lockHeartbeatAt: lockRef.current.lockHeartbeatAt,
            window: lockRef.current.window ?? null,
            editSince: lockRef.current.editSince ?? null,
          });
        }
      });
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [eventId, me.id, me.name, enabled]);

  // Selection OR lock state changed → re-publish so the others see "editing
  // Table 7" and "X holds the editor lock" without re-joining the channel.
  useEffect(() => {
    const ch = channelRef.current;
    if (ch && ch.state === 'joined') {
      void ch.track({
        name: me.name,
        table: selectedTableId,
        lockHolderId: lock.lockHolderId,
        lockHolderLabel: lock.lockHolderLabel,
        lockHeartbeatAt: lock.lockHeartbeatAt,
        window: lock.window ?? null,
        editSince: lock.editSince ?? null,
      });
    }
  }, [selectedTableId, me.name, lock.lockHolderId, lock.lockHolderLabel, lock.lockHeartbeatAt, lock.window, lock.editSince]);

  // Throttled live cursor (canvas-percent coords; ~12 msgs/s ceiling).
  const sendCursor = (x: number, y: number) => {
    const now = Date.now();
    if (now - lastSentRef.current < 80) return;
    lastSentRef.current = now;
    const ch = channelRef.current;
    if (ch && ch.state === 'joined') {
      void ch.send({ type: 'broadcast', event: 'cursor', payload: { id: me.id, x, y } });
    }
  };

  return { peers, sendCursor };
}
