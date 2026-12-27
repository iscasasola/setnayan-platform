'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { KEEPS_PAGE, NEWER_VERSION_WAITS } from '@/lib/build-version';
import { noteRoomChecked, roomUncheckedSince, uncheckedLine, watchRoomChecks } from '@/lib/live-studio-room-checks';
import { useLastKnown } from '@/lib/use-last-known';

/**
 * The show runs inside this page, so a refresh that could not be read must not take the page away. `read`:
 * 'all', 'part' (the page is good, some pieces kept their last answer) or 'none' (it could not be drawn: the last room
 * stays as it is). With no room drawn yet, `children` says that it couldn't be opened.
 * A real "no" is a redirect or another page, and closes the room at once.
 */
export function KeepRoom({ read, children }: { read: 'all' | 'part' | 'none'; children: ReactNode }) {
  const room = useRef<ReactNode>(null);
  if (read !== 'none') room.current = children;
  useEffect(() => noteRoomChecked(read === 'all'), [read, children]);
  return <>{room.current ?? children}</>;
}

/**
 * What the operator reads about the room itself: that the event could not be checked for a minute, and that a newer
 * version of the site waits. While on air the page is kept (`KEEPS_PAGE`), so an update never reloads a running show.
 */
export function RoomLines({ onAir: onAirNow, onAirUnread }: { onAir: boolean; onAirUnread: boolean }) {
  const onAir = useLastKnown(onAirNow, onAirUnread);
  const since = useSyncExternalStore(watchRoomChecks, roomUncheckedSince, () => null);
  const [now, setNow] = useState(0);
  const [newer, setNewer] = useState<'waits' | 'still' | null>(null);
  useEffect(() => {
    if (since === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 5_000);
    return () => clearInterval(id);
  }, [since]);
  useEffect(() => {
    // 'still': this page's own version no longer answers, so its cards are not read again (`channel-freshness.tsx`).
    const waits = (e: Event) => setNewer((was) => (was === 'still' || (e as CustomEvent).detail === 'still' ? 'still' : 'waits'));
    window.addEventListener(NEWER_VERSION_WAITS, waits);
    return () => window.removeEventListener(NEWER_VERSION_WAITS, waits);
  }, []);
  const lines = [
    uncheckedLine({ since, now, onAir }),
    newer && onAir ? 'A newer version of Setnayan is ready. Reload this page after the show.' : null,
    newer === 'still' && onAir ? 'Until then the camera cards here may be old.' : null,
  ];
  return (
    <div role="status" {...(onAir ? { [KEEPS_PAGE]: '' } : {})} className="shrink-0 px-1 text-xs font-medium leading-snug text-warn-950 empty:hidden">
      {lines.map((line) => (line ? <p key={line}>{line}</p> : null))}
    </div>
  );
}
