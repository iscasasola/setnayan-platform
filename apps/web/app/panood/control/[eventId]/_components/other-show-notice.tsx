'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { isTauri, tauri } from '@/lib/desktop-oauth';
import { otherShowRuns } from '@/lib/encoder/encoder-session';

/** Said in the desktop app while it still sends another event's show: that event's page could not be loaded again. */
export function OtherShowNotice({ eventId }: { eventId: string }) {
  const [other, setOther] = useState<string | null>(null);
  useEffect(() => {
    const shell = isTauri() ? tauri() : null;
    if (!shell) return;
    let gone = false;
    const look = async () => {
      const found = await otherShowRuns(eventId, (command, args) => shell.core.invoke(command, args));
      if (!gone) setOther(found);
    };
    void look();
    const again = setInterval(() => void look(), 5_000);
    return () => {
      gone = true;
      clearInterval(again);
    };
  }, [eventId]);
  if (other === null) return null;
  return (
    <div role="status" data-other-show className="shrink-0 rounded-xl border border-warn-300/70 bg-warn-50 px-3 py-2 text-xs leading-snug text-warn-950">
      <span className="block font-semibold">This app is still sending the show of another event.</span>
      This event can&rsquo;t be sent until that show ends.{' '}
      <Link href={`/panood/control/${encodeURIComponent(other)}`} className="inline-block py-2 font-semibold underline">
        Open that event
      </Link>{' '}
      to go on with it or to end it. If you can&rsquo;t open it, close this app: that ends it too.
    </div>
  );
}
