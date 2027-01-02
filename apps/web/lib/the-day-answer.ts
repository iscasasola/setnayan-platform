'use client';

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { herdDelay, jittered } from './live-day-timing';
import { hasRunShowSignal, type RunOfShowBlock } from './run-of-show';
import type { ScheduleBlockRow } from './schedule';

/**
 * 📡 ONE ANSWER, EVERY LINE OF THE PAGE. While a guest's page stays open on The Day, the program's strip
 * (`RunOfShowHeader forGuests`) asks which part is on now. The card under the ticket and the tags in the program read
 * the SAME answer here, so they move together.
 *
 * An answer belongs to the page it was asked on top of: it is kept under `dayPageKey` of the program the server sent.
 * A page drawn again with a newer program has another key, and the older answer is not laid over it.
 */
type Line = Pick<RunOfShowBlock, 'block_id' | 'label' | 'start_at' | 'end_at' | 'run_state' | 'actual_start_at'>;
type PageRow = Pick<ScheduleBlockRow, 'block_id' | 'event_id' | 'start_at' | 'run_state'>;

const answers = new Map<string, readonly Line[]>();
const listeners = new Set<() => void>();

/** The program as the server sent it: which parts, when, and how far each one is. */
export function dayPageKey(blocks: readonly PageRow[]): string {
  const lines = blocks.map((b) => `${b.block_id}:${b.start_at}:${b.run_state ?? ''}`).sort();
  return `${blocks[0]?.event_id ?? ''}|${lines.join(',')}`;
}

/** Keep an answer for the page it was asked on. */
export function tellTheDay(pageKey: string, answer: readonly Line[]): void {
  answers.set(pageKey, answer);
  for (const tell of listeners) tell();
}

/**
 * The page's own rows with what the answer says of them. A row the answer no longer holds (skipped, or taken off the
 * guests' program) is dropped. A row only the answer has waits for the next full page: its place has its own rule.
 */
export function withTheAnswer<T extends PageRow>(blocks: readonly T[], answer: readonly Line[] | undefined): T[] {
  if (!answer) return [...blocks];
  const byId = new Map(answer.map((l) => [l.block_id, l]));
  return blocks.flatMap((b) => {
    const l = byId.get(b.block_id);
    return l ? [{ ...b, label: l.label, start_at: l.start_at, end_at: l.end_at, run_state: l.run_state, actual_start_at: l.actual_start_at }] : [];
  });
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** The program this page shows now, and the door the strip hands its answer through. `follow` off = the page's own rows. */
export function useTheDay<T extends PageRow>(given: readonly T[], follow: boolean): { blocks: T[]; tell: (answer: readonly Line[]) => void } {
  const key = dayPageKey(given);
  const answer = useSyncExternalStore(
    subscribe,
    () => answers.get(key),
    () => undefined,
  );
  const blocks = useMemo(() => withTheAnswer(given, follow ? answer : undefined), [given, follow, answer]);
  const tell = useCallback((lines: readonly Line[]) => tellTheDay(key, lines), [key]);
  return { blocks, tell };
}

/** How many strips this page holds. A started day is asked about by the strip, and only by it. */
let strips = 0;
export function useStripOnThePage(here: boolean): void {
  useEffect(() => {
    if (!here) return;
    strips += 1;
    return () => {
      strips -= 1;
    };
  }, [here]);
}

/** Before the first Start a page asks this often while it is looked at (± 20 %). */
export const BEFORE_START_ASK_MS = 2 * 60_000;
/** …from this long before the first planned part. */
export const BEFORE_START_LEAD_MS = 30 * 60_000;
/** …and its first ask waits somewhere in here, so a hall of phones does not ask in the same second. */
export const BEFORE_START_SPREAD_MS = 30_000;

/** May this page ask whether the day was started? On The Day, near or after the first planned part, never once it closed. */
export function asksForTheStart(input: { nowMs: number; firstPlannedMs: number | null; closesMs: number | null | undefined; started: boolean; stripOnPage: boolean }): boolean {
  const { nowMs, firstPlannedMs, closesMs, started, stripOnPage } = input;
  if (firstPlannedMs === null || closesMs == null || !Number.isFinite(closesMs)) return false;
  if (nowMs < firstPlannedMs - BEFORE_START_LEAD_MS || nowMs >= closesMs) return false;
  return !(started && stripOnPage);
}

/**
 * ▶ HAS THE DAY BEEN STARTED? A page opened before the first Start holds no strip, so nothing on it would ask. Until
 * one is there it asks the strip's own address (`/api/live/run-of-show`, one remembered answer per event): once when it
 * is looked at again, and every two minutes while it is looked at. After the first Start the strip takes over.
 */
export function useAskForTheStart(input: {
  eventId: string | null;
  follow: boolean;
  firstPlannedMs: number | null;
  closesMs: number | null | undefined;
  blocks: readonly Pick<Line, 'run_state'>[];
  tell: (answer: readonly Line[]) => void;
}): void {
  const latest = useRef(input);
  latest.current = input;
  const { eventId, follow } = input;
  useEffect(() => {
    if (!eventId || !follow) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ask = async () => {
      const { blocks, firstPlannedMs, closesMs, tell } = latest.current;
      if (document.visibilityState !== 'visible') return;
      if (!asksForTheStart({ nowMs: Date.now(), firstPlannedMs, closesMs, started: hasRunShowSignal(blocks), stripOnPage: strips > 0 })) return;
      try {
        const res = await fetch(`/api/live/run-of-show/${encodeURIComponent(eventId)}`);
        const answer = res.ok ? ((await res.json()) as { blocks?: Line[] }) : null;
        if (alive && Array.isArray(answer?.blocks)) tell(answer.blocks);
      } catch {
        // No signal: the page keeps what it shows, and the next ask covers it.
      }
    };
    const schedule = (waitMs: number) => {
      timer = setTimeout(() => {
        void ask().finally(() => {
          if (alive) schedule(jittered(BEFORE_START_ASK_MS));
        });
      }, waitMs);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    schedule(herdDelay(BEFORE_START_SPREAD_MS));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [eventId, follow]);
}
