/**
 * ✅ PLANNING STAGE'S FILTER — Everything · To do — as ONE set of choices, wherever it is drawn (Simplest Schedule
 * follow-ups, owner 3 Dec 2026; drawing `prototypes/schedule_simplest_2026-12-03/` frame 3: *"On Planning Stage the same
 * list offers Everything and To do"*).
 *
 *   · On the Schedule page the choices live in the page's ONE dropdown (`schedule-one-line.tsx`, its Show group);
 *   · inside the Maker's Details, where that line is not drawn, `PlanningFilterFrame` keeps its own dropdown —
 *     the SAME options from here, so the two can never offer different choices or mean different things;
 *   · the address keeps `filter=todo` (the old /checklist link lands here) — written without a refetch.
 *
 * Pure: no React, no DOM beyond the URL it is handed. 🔒 app/dashboard/[eventId]/schedule/schedule-follow-ups.test.ts
 */
import { formatCount } from './format-number';

export type PlanningFilter = 'all' | 'todo';

/** The figures the choices show — the same count Home's To do tile reads (`planningProgress`). */
export type PlanFilterCounts = { all: number; todo: number; open: number };

/** Each choice's key in the page's one dropdown (its views and chapters use other keys). */
export const PLAN_FILTER_KEY: Record<PlanningFilter, string> = { all: 'plan:all', todo: 'plan:todo' };

/** The two choices, in order, with their figures. */
export function planFilterOptions(c: PlanFilterCounts): { key: PlanningFilter; label: string; trail: string }[] {
  return [
    { key: 'all', label: 'Everything', trail: formatCount(c.all) },
    { key: 'todo', label: 'To do', trail: `${formatCount(c.open)} of ${formatCount(c.todo)} open` },
  ];
}

/** A key from either dropdown → the filter; anything else is not a filter choice (null). */
export function planFilterOf(key: string): PlanningFilter | null {
  if (key === 'todo' || key === PLAN_FILTER_KEY.todo) return 'todo';
  if (key === 'all' || key === PLAN_FILTER_KEY.all) return 'all';
  return null;
}

/** The address with the filter kept in it: `filter=todo`, or no `filter` at all for Everything. */
export function planFilterAddress(href: string, next: PlanningFilter): string {
  const url = new URL(href);
  if (next === 'todo') url.searchParams.set('filter', 'todo');
  else url.searchParams.delete('filter');
  return url.toString();
}

/** Keep the filter in the address bar without a refetch (a reload or a shared link opens the same filter). */
export function keepPlanFilterInAddress(next: PlanningFilter): void {
  try {
    window.history.replaceState(window.history.state, '', planFilterAddress(window.location.href, next));
  } catch {
    /* the address is a convenience; the filter already switched */
  }
}
