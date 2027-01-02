'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { RunOfShowHeader, type RunOfShowDraw } from '@/app/_components/run-of-show-header';
import type { RunOfShowBlock } from '@/lib/run-of-show';

const Program = createContext<RunOfShowDraw | null>(null);

/**
 * ONE PROGRAM FOR THE WHOLE DAY PAGE. The tiles, the dark clock and the Now / Up next card each said what runs, and only
 * the card was told when somebody started a part: the other two kept the program the page was opened with. The page now
 * stands inside the one header that is told (`RunOfShowHeader`: one re-read, one channel), and all three ask it.
 * Mounted only over a program that was read.
 */
export function DayProgram({ eventId, blocks, children }: { eventId: string; blocks: RunOfShowBlock[]; children: ReactNode }) {
  return <RunOfShowHeader eventId={eventId} initial={blocks} draw={(run) => <Program.Provider value={run}>{children}</Program.Provider>} />;
}

/** The program as it runs now, or null outside `DayProgram` (the labs draw a piece alone). */
export function useDayProgram(): RunOfShowDraw | null {
  return useContext(Program);
}
