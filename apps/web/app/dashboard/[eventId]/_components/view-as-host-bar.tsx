'use client';

/**
 * 👁 THE VIEWING BAR — drawn in PR #8983 (`record-event.html`, "View as host · running"):
 * "Viewing as host · <names> · read-only · <time left>" with End, above the hosts' real pages.
 *
 * End posts to the one start/end route under /api/admin — the only kind of write the save block lets through while
 * viewing — which closes the host's session, clears both cookies, and returns the admin to the event's record.
 */
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { VIEW_AS_HOST_ROUTE, viewAsHostMinutesLeft } from '@/lib/view-as-host';

type Props = { names: string; expiresAt: number };

export function ViewAsHostBar({ names, expiresAt }: Props) {
  const [left, setLeft] = useState(() => viewAsHostMinutesLeft({ expiresAt }, Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(viewAsHostMinutesLeft({ expiresAt }, Date.now())), 15_000);
    // ⏱ At the deadline the page reloads; middleware sees the time is up and the timed-out route closes the host's
    // session and returns the admin to the event (step 5). A page left open never sits on stale host data.
    const end = setTimeout(() => window.location.reload(), Math.max(0, expiresAt - Date.now()) + 1_000);
    return () => {
      clearInterval(id);
      clearTimeout(end);
    };
  }, [expiresAt]);

  return (
    <div
      role="status"
      className="sticky top-0 z-[60] flex min-h-12 items-center gap-2.5 bg-ink py-1 pl-4 pr-2 text-sn-md text-cream"
    >
      {/* The minutes are counted on the server and again in the browser; a minute boundary between the two is fine. */}
      <span className="min-w-0 flex-1" suppressHydrationWarning>
        Viewing as host · <b className="font-bold">{names}</b> · read-only ·{' '}
        {left > 0 ? `${left} min left` : 'Time is up'}
      </span>
      <form action={VIEW_AS_HOST_ROUTE} method="post">
        <input type="hidden" name="intent" value="end" />
        <ActionButton tone="neutral" icon={<X aria-hidden strokeWidth={1.9} />} label="End" type="submit" />
      </form>
    </div>
  );
}
