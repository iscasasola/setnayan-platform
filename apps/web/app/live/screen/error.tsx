'use client';

import { startTransition, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { recoverStaleTab } from '@/lib/stale-bundle';
import { useWithSignal } from '@/lib/use-with-signal';
import { jittered } from '@/lib/live-day-timing';

const AGAIN_MS = 15_000;

/**
 * 📺 What a TV or projector in the hall shows when its page could not be read (here, and
 * `app/wall/[eventId]/error.tsx`): dark, one quiet word, and it asks again by itself. Nobody stands at that screen to
 * press "Try again". It says nothing about the event: the page may be anyone's address.
 */
export default function HallScreenReconnecting({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) { // one-state-ok: a dark hall screen with nobody to press a button
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const again = useWithSignal(() => {
    startTransition(() => {
      // one-render: keep (retry) — the page could not be read; it is asked for once more. Nothing was pressed.
      router.refresh();
      reset();
    });
    setTries((n) => n + 1);
  });
  useEffect(() => {
    if (recoverStaleTab(error)) return;
    // A page that broke in this browser is still recorded; one the server refused already was (it has a digest).
    void import('@/lib/telemetry/report-crash').then((m) => m.reportCrash(error, 'root')).catch(() => {});
  }, [error]);
  useEffect(() => {
    const t = window.setTimeout(() => again(), jittered(AGAIN_MS));
    return () => window.clearTimeout(t);
  }, [again, tries, error]);
  return (
    <main data-hall-screen="reconnecting" className="flex min-h-screen items-center justify-center bg-[#17160F] px-8 text-center">
      <p role="status" className="text-2xl text-[#F5EFE6]/60">Reconnecting…</p>
    </main>
  );
}
