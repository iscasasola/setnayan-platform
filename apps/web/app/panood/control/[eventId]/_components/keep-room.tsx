'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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

/** Said once the event could not be checked for a minute. */
export function RoomUncheckedLine({ onAir: onAirNow, onAirUnread }: { onAir: boolean; onAirUnread: boolean }) {
  const onAir = useLastKnown(onAirNow, onAirUnread);
  const since = useSyncExternalStore(watchRoomChecks, roomUncheckedSince, () => null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 5_000);
    return () => clearInterval(id);
  }, [since]);
  const line = uncheckedLine({ since, now, onAir });
  return line ? (
    <p role="status" className="shrink-0 px-1 text-xs font-medium leading-snug text-warn-950">
      {line}
    </p>
  ) : null;
}
