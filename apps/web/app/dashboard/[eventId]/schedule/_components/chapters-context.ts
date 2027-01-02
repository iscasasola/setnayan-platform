'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Chapter, TaskRow } from '@/lib/schedule-chapters';
import type { ChapterMoment } from './chapters-host';
import type { ViewAsInput, ViewLens } from '@/lib/schedule-view-as';
import type { PlanFilterCounts, PlanningFilter } from '@/lib/schedule-plan-filter';
import type { PlanningStep } from '@/lib/planning-step';

/**
 * 📖 The Schedule page's chapters, as the rail and the frame's dropdown read them (`chapters-host.tsx` provides it).
 * A module of its own — no sheets, no actions — so the rail and the frame carry only this, not the chapter page.
 */
export type ChaptersApi = {
  /** Every chapter, in time order. */
  chapters: Chapter[];
  /** The event's first day (`YYYY-MM-DD`) — before it a chapter lives in Planning Stage; null = no exact day yet. */
  eventDay: string | null;
  canEdit: boolean;
  /** The chapter whose page is open (the rail's add pill steps aside for its Edit). */
  openId: string | null;
  open: (id: string) => void;
  add: () => void;
  /** 👁 What the rail's View as ▾ reads (`schedule-view-as.tsx`); null = the page drew none. */
  viewAs: ViewAsInput | null;
  /** 🗑 A swipe left on a chapter asks to delete it — the page shows the warning, then Undo (owner 2026-11-03). */
  askDelete: (id: string) => void;
  /**
   * 👤 THE PAGE'S ONE VIEW AS (owner 2026-11-04, prototype frames 1–2: the round 👤 on Event Day AND on a chapter's
   * page). Held here so both read and set the same lens; the rail draws the view.
   */
  lens: ViewLens;
  setLens: (l: ViewLens) => void;
  /**
   * ⚙ SCHEDULE SETTINGS (prototype frames 1–2: the round ⚙). One sheet the host owns: the date line and its ⓘ,
   * Announce and Share (from the page's one line), and the day's tools (from the rail) — each registered here.
   */
  openSettings: () => void;
  /** `needs` — what needs you (the supplier requests' door), drawn in the desktop's people column (slice 10). */
  setSettingsPart: (part: 'line' | 'tools' | 'needs', node: ReactNode) => void;
  /**
   * 📋 THE DAY AS A LIST (slice 8): what a chapter row draws — its moments, the tasks in them and the suppliers they
   * name — read from the page's ONE chapter state (so a save shows at once), and the booked suppliers who have not
   * picked a chapter yet, by the chapter their trade usually serves (dashed faces).
   */
  moments: ChapterMoment[];
  tasks: TaskRow[] | null;
  suppliers: { id: string; name: string; everyChapter?: boolean }[];
  picking: Readonly<Record<string, readonly string[]>>;
  /** 🔎 "4 chapters" is a door: the day narrowed to ONE chapter (null = every chapter). */
  dayFilter: string | null;
  setDayFilter: (id: string | null) => void;
  /**
   * ↕ THE DESKTOP BOARD (slice 10, ≥1280 only): a chapter dragged by `minutes` (snapped to 5) — saved in place through
   * the phone's own time edit (`lib/chapter-move.ts` → `ChapterDoors.save`), with Undo. The page never resets.
   */
  moveChapter: (id: string, minutes: number) => void;
  /**
   * 🗂 THE PAGE'S VIEW (Event Day · Planning Stage), held here so the one dropdown, the day and the chapter pane read the
   * same one (Simplest Schedule, owner 3 Dec 2026).
   */
  view: 'event-day' | 'preparation';
  setView: (v: 'event-day' | 'preparation') => void;
  /**
   * 🖥 The chapter the desktop's middle pane shows: the one tapped, else the filter's, else the NEXT one (owner 3 Dec:
   * "Desktop opens the next chapter by itself"). Its row is marked on a desktop. null = no chapter in this view.
   */
  shownId: string | null;
  /** ⏰ "Set time" on a chapter with no time: one press, the time kept as it is picked (the day's own time box). */
  setTime: (id: string, hhmm: string) => Promise<{ ok: true } | { ok: false; error?: string }>;
  /**
   * 📋 BOOKED SUPPLIERS ON NO CHAPTER — "Needs a chapter", each with the chapter their trade usually serves (null = none
   * suggested). One press puts them there at once, with Undo (`addToChapter`).
   */
  /** The suppliers were not read for this person: nothing counts them. */
  suppliersUnread: boolean;
  /** 🏁 The Day has closed: the schedule is a record, and nothing on it asks for a supplier. */
  over: boolean;
  needsChapter: readonly { id: string; name: string; chapterId: string | null; chapterLabel: string | null }[];
  addToChapter: (vendorId: string, chapterId: string) => void;
  /** 📱 "N need you ›" on a phone: the Needs you list in a sheet (a desktop shows it in the people column). */
  openNeeds: () => void;
  /**
   * ✅ PLANNING STAGE'S FILTER IN THE ONE DROPDOWN (follow-ups, owner 3 Dec 2026, drawing frame 3): Everything · To do,
   * held here so the dropdown sets it and the agenda (`PlanningFilterFrame`) draws it. `filter=todo` stays in the address.
   */
  planFilter: PlanningFilter;
  setPlanFilter: (f: PlanningFilter) => void;
  /** The agenda's figures and steps, handed up by the agenda once it is drawn; null = no agenda on the page. */
  planning: { counts: PlanFilterCounts; steps: readonly PlanningStep[] } | null;
  setPlanning: (p: { counts: PlanFilterCounts; steps: readonly PlanningStep[] } | null) => void;
  /** 🗓 A step opened in the desktop's middle pane (drawing frame 7) — tapped, else the next one by itself. */
  stepShownId: string | null;
  openStep: (id: string) => void;
};

/**
 * 🖥 THE PANES BESIDE THE DAY (desktop): the chapter the middle shows, and the people column. Drawn by the host, laid out
 * by the one line under its full-width row (`schedule-one-line.tsx`). `picked` = a person tapped it (a phone shows it in
 * place of the day); otherwise it is only the desktop's.
 */
export type ChapterPanes = {
  chapter: ReactNode | null;
  picked: boolean;
  people: ReactNode;
};

export const ChapterPanesContext = createContext<ChapterPanes | null>(null);

export function useChapterPanes(): ChapterPanes | null {
  return useContext(ChapterPanesContext);
}

export const ChaptersContext = createContext<ChaptersApi | null>(null);

/** The page's chapters — null where none are drawn (the Maker, a failed read, a trip). */
export function useChapters(): ChaptersApi | null {
  return useContext(ChaptersContext);
}
