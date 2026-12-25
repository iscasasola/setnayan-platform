'use client';

import { useEffect, useRef, useState } from 'react';
import { papicUploader } from '@/lib/papic-upload/browser';
import type { QueuedShot } from '@/lib/papic-upload/schedule';
import { loadBlob, type LocalPiece } from '@/lib/papic-upload/store';
import type { MyShot } from './my-shots-sheet';

/** A shot found on the phone: when it was taken, and its id at the event once it has one. */
type LeftShot = MyShot & { captureId: string | null; at: number };

/** The smallest picture still on the phone, first. A clip's recording is no picture, so it is not here. */
const PICTURES: Record<QueuedShot['media'], readonly LocalPiece[]> = {
  photo: ['thumb', 'tile', 'display', 'original'],
  clip: ['thumb', 'tile', 'poster', 'display'],
};

/**
 * Which of the phone's queued shots My shots must still draw: this camera's lane and event, THIS person's (the owner
 * tag — a shared phone holds other guests' shots too, and those are never shown here), already in the queue when the page
 * opened (`before`; a shot taken since is drawn by the camera itself). Newest first.
 */
export function shotsLeftFromBefore(
  queue: readonly QueuedShot[],
  who: { lane: 'guest' | 'seat'; eventId: string; ownerTag: string | null; before: number },
): QueuedShot[] {
  if (!who.ownerTag) return [];
  return queue
    .filter((q) => q.lane === who.lane && q.eventId === who.eventId && q.ownerTag === who.ownerTag && q.queuedAtMs < who.before)
    .sort((a, b) => b.capturedAtMs - a.capturedAtMs);
}

/**
 * 🖼 MY SHOTS AFTER A RELOAD (guest walk, 25 Dec 2026). The sheet listed the shots of this visit and the ones already in
 * the event's Memories. A shot still sending when the page was reloaded was in neither, so a guest who had taken five
 * read "2 from this phone" until the sending ended. These are those shots, drawn from the phone's own queue. Once drawn,
 * a shot stays for the visit: the server's list was read when the page opened and will not name it.
 */
export function useShotsLeftFromBefore(lane: 'guest' | 'seat', eventId: string, ownerTag: string | null): LeftShot[] {
  const [left, setLeft] = useState<LeftShot[]>([]);
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const before = Date.now();
    const urls: string[] = [];
    const known = seen.current;
    let gone = false;
    const off = papicUploader().subscribe((snap) => {
      const mine = shotsLeftFromBefore(snap.shots, { lane, eventId, ownerTag, before });
      setLeft((was) => {
        let moved = false;
        const next = was.map((s) => {
          const captureId = mine.find((q) => q.id === s.id)?.captureId ?? s.captureId;
          if (captureId === s.captureId) return s;
          moved = true;
          return { ...s, captureId };
        });
        return moved ? next : was;
      });
      for (const q of mine) {
        if (known.has(q.id)) continue;
        known.add(q.id);
        void (async () => {
          for (const piece of PICTURES[q.media]) {
            const blob = await loadBlob(q.id, piece).catch(() => null);
            if (gone) return;
            if (!blob) continue;
            const url = URL.createObjectURL(blob);
            urls.push(url);
            const shot: LeftShot = { id: q.id, url, media: q.media, durationMs: q.durationMs ?? null, captureId: q.captureId ?? null, at: q.capturedAtMs };
            setLeft((was) => [...was, shot].sort((a, b) => b.at - a.at));
            return;
          }
        })();
      }
    });
    return () => {
      gone = true;
      off();
      known.clear();
      for (const u of urls) URL.revokeObjectURL(u);
      setLeft([]);
    };
  }, [lane, eventId, ownerTag]);
  return left;
}
