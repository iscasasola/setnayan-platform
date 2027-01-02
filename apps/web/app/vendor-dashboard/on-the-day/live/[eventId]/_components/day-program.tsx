'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { RunOfShowHeader, type RunOfShowDraw } from '@/app/_components/run-of-show-header';
import { PartCard, setTwo } from '@/app/vendor-dashboard/_components/set-two/parts';
import { ownPartsAhead } from '@/lib/day-program-tiles';
import { formatCount } from '@/lib/format-number';
import type { RunOfShowBlock } from '@/lib/run-of-show';

const Program = createContext<RunOfShowDraw | null>(null);

/**
 * ONE PROGRAM FOR THE WHOLE DAY PAGE. The tiles, the dark clock and the Now / Up next card each said what runs, and only
 * the card was told when somebody started a part: the other two kept the program the page was opened with. The page now
 * stands inside the one header that is told (`RunOfShowHeader`: one re-read, one channel), and all three ask it.
 * Mounted only over a program that was read.
 */
export function DayProgram({ eventId, blocks, over = false, children }: { eventId: string; blocks: RunOfShowBlock[]; over?: boolean; children: ReactNode }) {
  return <RunOfShowHeader eventId={eventId} initial={blocks} over={over} draw={(run) => <Program.Provider value={run}>{children}</Program.Provider>} />;
}

/** The shop's own moment in the program: the one that runs, else the next one still to come. Nothing when none is its own. */
export function OwnPart({ own }: { own: readonly string[] | null }) {
  const run = useDayProgram();
  const ahead = run ? ownPartsAhead(run.blocks, own) : [];
  const first = ahead[0];
  if (!run || !first) return null;
  const more = ahead.length - 1;
  return (
    <PartCard>
      <p className={setTwo.cardLine} data-own-part="">
        {first.run_state === 'live' ? 'Your part, now: ' : 'Your part: '}
        <b>{first.label}</b>
        {first.run_state === 'live' ? null : <>, {run.time(first.start_at)}</>}
        {more > 0 ? <> · {formatCount(more)} more after it</> : null}
      </p>
    </PartCard>
  );
}

/** The program as it runs now, or null outside `DayProgram` (the labs draw a piece alone). */
export function useDayProgram(): RunOfShowDraw | null {
  return useContext(Program);
}
