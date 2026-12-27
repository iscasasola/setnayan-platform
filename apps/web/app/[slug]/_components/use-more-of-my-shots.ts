'use client';

import { useCallback, useRef, useState } from 'react';
import type { GuestOwnShot } from '@/lib/guest-live-gallery';

/** Venue Wi-Fi: a page that hangs gives up and the button can be pressed again. */
const PAGE_READ_MS = 12000;

/**
 * 📸 THE REST OF A GUEST'S OWN SHOTS, A PAGE AT A TIME (26 Dec 2026). "Your shots" and the camera's "My shots" both draw
 * the newest 30 from the server; an older one could not be opened, saved or deleted. This is the older ones, read when
 * the guest asks (`GET /api/papic/my-shots-save?after=…`, their own pass).
 *
 * `first` is the page the server drew. It is drawn again after a delete, so a shot can then be in both: the caller
 * draws what is here and not in `first`. When NEWER shots push some off the end of it, the list starts again from the
 * new end, so none falls between the two.
 */
export function useMoreOfMyShots(eventId: string | null, first: { ids: readonly string[]; next: string | null }) {
  const [got, setGot] = useState<{ from: string | null; shots: GuestOwnShot[]; next: string | null }>({ from: null, shots: [], next: null });
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const busy = useRef(false);

  // Marks start with the time of the shot, so the later mark is the newer end.
  const pushed = got.from !== null && first.next !== null && first.next > got.from;
  const kept = got.from === null || pushed ? { from: null, shots: [] as GuestOwnShot[], next: first.next } : got;
  const inFirst = new Set(first.ids);
  const { from, next, shots } = kept;

  const load = useCallback(async () => {
    if (!eventId || !next || busy.current) return;
    busy.current = true;
    setState('loading');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), PAGE_READ_MS);
    try {
      const res = await fetch(`/api/papic/my-shots-save?event=${encodeURIComponent(eventId)}&after=${encodeURIComponent(next)}`, { cache: 'no-store', signal: ctl.signal });
      const page = res.ok ? ((await res.json()) as { shots?: GuestOwnShot[]; next?: string | null }) : null;
      if (!page || !Array.isArray(page.shots)) throw new Error('unreadable');
      const have = new Set(shots.map((s) => s.id));
      setGot({ from: from ?? next, shots: [...shots, ...page.shots.filter((s) => !have.has(s.id))], next: page.next ?? null });
      setState('idle');
    } catch {
      setState('failed');
    } finally {
      clearTimeout(t);
      busy.current = false;
    }
  }, [eventId, from, next, shots]);

  return { more: shots.filter((s) => !inFirst.has(s.id)), hasMore: Boolean(eventId && next), state, load };
}

/** What the button says. */
export const MORE_SHOTS_WORDS = { idle: 'Show older shots', loading: 'Loading…', failed: 'Couldn’t load them. Try again' } as const;
