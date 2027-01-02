'use client';

import type { RunOfShowDraw } from '@/app/_components/run-of-show-header';
import { useEffect, useMemo, useState } from 'react';
import { Notice } from '@/app/_components/notices/notices';
import { formatRelativeMs } from '@/lib/day-of-mode';
import { venueNowMs } from '@/lib/schedule';
import { todayInManila } from '@/lib/schedule-shift-notice';
import { isTimeTba } from '@/lib/schedule-chapters';
import { DAY_OF_SCHEDULE_UNREAD, ScheduleUnread } from './schedule-unread';

type Block = {
  block_id: string;
  label: string;
  start_at: string;
  end_at: string | null;
  /** ⏰ A Time-TBA chapter — never "now" or "next" (its stored 00:00 is only its day). */
  time_tba?: boolean | null;
};

type Props = {
  eventId: string;
  blocks: Block[];
  /** 🛑 The schedule read was refused — said, never "everything looks wrapped". */
  failed?: boolean;
  started?: RunOfShowDraw | null;
};

/** The Schedule strip's own words, when every part has run. */
export const EVERY_MOMENT_DONE = 'Every moment is done.';

type Position = {
  current: Block | null;
  next: Block | null;
};

export function locatePosition(blocks: Block[], now: number): Position {
  const sorted = blocks.filter((b) => !isTimeTba(b)).sort(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
  );
  let current: Block | null = null;
  let next: Block | null = null;
  for (const b of sorted) {
    const start = new Date(b.start_at).getTime();
    const end = b.end_at
      ? new Date(b.end_at).getTime()
      : start + 30 * 60_000; // assume 30 min if no end given
    if (start <= now && now < end) current = b;
    else if (start > now && next === null) next = b;
  }
  return { current, next };
}

/**
 * The line under "Event day mode is active", or `null` for none. No timed block at all (an empty schedule, or only
 * Time-TBA chapters) says nothing — "everything looks wrapped" there told a host whose day had not begun that it was
 * over (owner's screenshot, 10 Dec 2026). "Wrapped" is said only when timed blocks exist and every one has ended.
 * A refused read is said (`DAY_OF_SCHEDULE_UNREAD`), never read as an empty or a finished day.
 * 🔒 app/dashboard/[eventId]/today-notices-sit-under-the-band.test.ts
 */
/**
 * The notice's key. "Hide" lasts until the next MANILA day: the day in the key is Manila's, never UTC's, which
 * rolled over at 8 am Manila, mid-event (controller, 11 Dec 2026). 🔒 today-notices-sit-under-the-band.test.ts
 */
export function dayOfNoticeKey(eventId: string, nowMs: number = Date.now()): string {
  return `event-day:${eventId}:${todayInManila(nowMs)}`;
}

export function dayOfBannerLine({
  blocks,
  position,
  now,
  failed = false,
  started = null,
}: {
  /** The day as it is run, once a part was started (`DayOfModeGrid`): its words win over the clock's. */
  started?: Pick<RunOfShowDraw, 'current' | 'next' | 'allDone' | 'drift'> | null;
  blocks: Block[];
  position: Position;
  now: number;
  failed?: boolean;
}): string | null {
  if (failed) return DAY_OF_SCHEDULE_UNREAD;
  if (started) {
    if (started.allDone) return EVERY_MOMENT_DONE;
    const after = started.next ? `Up next: ${started.next.label}` : null;
    return [started.current ? `Right now: ${started.current.label}` : 'Between moments', started.current ? started.drift : null, after].filter(Boolean).join(' · ');
  }
  if (position.current) {
    if (position.next) {
      const ms = new Date(position.next.start_at).getTime() - now;
      return `Right now: ${position.current.label} · ${position.next.label} ${formatRelativeMs(ms)}`;
    }
    return `Right now: ${position.current.label}`;
  }
  if (position.next) {
    const ms = new Date(position.next.start_at).getTime() - now;
    return `Up next: ${position.next.label} ${formatRelativeMs(ms)}`;
  }
  return blocks.some((b) => !isTimeTba(b)) ? 'No schedule blocks queued — everything looks wrapped.' : null;
}

export function DayOfModeBanner({ eventId, blocks, failed = false, started = null }: Props) {
  const [tick, setTick] = useState(0);

  // Tick every 30s so the countdown stays fresh.
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // tick triggers re-renders so the countdown copy stays fresh; we always
  // pull a fresh venueNowMs() at render time below.
  const position = useMemo(
    () => locatePosition(blocks, venueNowMs()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, tick],
  );
  // The venue's clock. `start_at` holds the venue's wall clock, so comparing it
  // against a real instant put this banner eight hours out on a Manila wedding
  // day — announcing hair and make-up as "next" during the ceremony itself.
  const now = venueNowMs();

  const subdued = dayOfBannerLine({ blocks, position, now, failed, started });

  // 🔔 Inventory #16 — a LIVE notice (one notice system, owner approved 14 Nov 2026): "Hide" works until the next day
  // (the Manila day is in its key). Where things stand is the line itself; a refused schedule read is said, never hidden.
  return (
    <Notice
      kind="live"
      tone="info"
      noticeKey={dayOfNoticeKey(eventId)}
      title={failed || subdued === null ? 'Event day mode is active' : `Event day mode is active · ${subdued}`}
      titleNode={
        <>
          Event day mode is active
          {failed ? <ScheduleUnread /> : subdued === null ? null : <span className="block text-sn-md font-normal text-ink/70">{subdued}</span>}
        </>
      }
    />
  );
}
