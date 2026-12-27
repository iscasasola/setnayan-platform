'use client';

import { useEffect, useState, type ComponentType } from 'react';
import dynamic from 'next/dynamic';
import { whenItLoads } from '@/lib/when-it-loads';
import type { UploadContext } from '@/lib/papic-upload/replayer';

/* The line and the uploader load only on a phone that holds shots for this event — never in every hub page's bundle. */
const PapicSendLine = dynamic(() => whenItLoads(() => import('./papic-send-line').then((m) => m.PapicSendLine)), { ssr: false });

/** How often a sender whose identity read failed asks again while the page is open. */
const ASK_AGAIN_MS = 30_000;

/**
 * 📤 SENDING GOES ON AFTER THE ✕ (live fault 6 Dec 2026, the owner's own event, iPhone Safari: two clips taken at 08:53
 * waited ~100 minutes, until the camera was opened again). The phone's queue (lib/papic-upload/) lives in IndexedDB,
 * so leaving the camera is safe — but only a page with a camera open sent it, and the ✕ lands here, on the Event Hub.
 *
 * Mounted ONCE per event area — the guest Event Hub (`[slug]/layout.tsx`) and the couple's dashboard
 * (`dashboard/[eventId]/layout.tsx`, a host who shot from a seat camera) — so it keeps sending across every page there. It reads nothing from the request
 * (the layout stays cacheable — EV1): on the phone it first peeks at the queue, and only when shots for THIS event wait
 * does it ask `GET /api/papic/senders` whose they are (this guest's pass, this account's claimed seats — the cameras'
 * own two identities) and register them with the ONE uploader as a sender, not a camera (`camera: false`): the hub
 * sends and makes the small copies, it never loads the face reader or MediaPipe. iOS has no background sync; this is
 * the page-side sender, nothing else.
 *
 * ⏳ AND NO PHOTO WAITS OR GOES IN SILENCE (27 Dec 2026): while shots wait and nobody has answered whose they are (no
 * signal), the page says how many and that they are only here; what was deleted from the phone is said once; and a
 * sign-out asks first while some still wait (`papic-waiting.tsx`, `lib/papic-upload/waiting.ts`). That piece is loaded
 * with the page, so it is on the phone with no signal too.
 */
export function PapicSender({ eventId }: { eventId: string }) {
  const [on, setOn] = useState(false);
  const [Notes, setNotes] = useState<ComponentType<{ eventId: string; sending: boolean }> | null>(null);
  useEffect(() => {
    let here = true;
    void import('./papic-waiting').then((m) => here && setNotes(() => m.PapicWaiting)).catch(() => {});
    return () => {
      here = false;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    let retry: number | null = null;
    const unregister: Array<() => void> = [];
    const start = async () => {
      retry = null;
      let waiting = false;
      try {
        waiting = (await (await import('@/lib/papic-upload/waiting')).loadShots()).some((s) => s.eventId === eventId);
      } catch {
        waiting = false; // no queue on this phone (no IndexedDB): nothing waits here
      }
      if (!waiting || cancelled) return;
      let contexts: UploadContext[] | null = null;
      try {
        const res = await fetch(`/api/papic/senders?event=${encodeURIComponent(eventId)}`, { cache: 'no-store' });
        if (res.ok) {
          const body = (await res.json()) as { contexts?: UploadContext[] };
          contexts = Array.isArray(body.contexts) ? body.contexts : null;
        }
      } catch {
        contexts = null;
      }
      if (cancelled) return;
      if (!contexts) {
        // Not answered (signal, a refused read): the shots stay on the phone; ask again.
        retry = window.setTimeout(() => void start(), ASK_AGAIN_MS);
        return;
      }
      const { papicUploader } = await import('@/lib/papic-upload/browser');
      if (cancelled) return;
      const u = papicUploader();
      for (const c of contexts) {
        if (c.eventId !== eventId) continue;
        unregister.push(u.register({ lane: c.lane, eventId: c.eventId, ownerTag: c.ownerTag, camera: false }));
      }
      u.wake();
      setOn(true);
    };
    void start();
    return () => {
      cancelled = true;
      if (retry !== null) window.clearTimeout(retry);
      for (const off of unregister) off();
    };
  }, [eventId]);
  return (
    <>
      {on ? <PapicSendLine eventId={eventId} /> : null}
      {Notes ? <Notes eventId={eventId} sending={on} /> : null}
    </>
  );
}
