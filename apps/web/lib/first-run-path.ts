import type { FirstRunStep } from '@/lib/first-run-steps';
import type { LoveStoryMoment } from '@/lib/love-story-moments';
import { eventNameExample } from '@/lib/onboarding/asked-once';
import { formatCount } from '@/lib/format-number';

/**
 * 🧭 THE GUIDED FIRST LOGIN — ONE PATH, ONE COUNT (DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN" + "THE 8 QUESTIONS";
 * drawing `prototypes/guided_first_login_2026-12-07/`). Pure, so every screen of the run reads "Step N of M" from the
 * same place and the tests pin it:
 *
 *   wedding · Step N of 9 ..... 1 You · 2 type · 3 names · 4 date · 5 area · (welcome, not counted)
 *                               · 6 the rest of your setup · 7 your first story · 8 how you met · 9 in your words
 *                               → "You're set 🎉" once a moment with words is kept.
 *   any other type · of 5 ..... 1 You · 2 type · 3–5 its three questions → the run ends when the event is made.
 *
 * The Terms sheet is NOT a step (it shows only to an account that skipped the tick at sign-up). Guests and Suppliers
 * are not in the first run: they stay in "Show me around" and in each page's own tour (`run: 'replay'` in
 * `lib/tours.ts`).
 */

/** The wedding's three questions, in the order the wizard asks them (`WEDDING_FLOW_ORDER`'s first three). */
export const WEDDING_RUN_SCREENS = ['w_names', 'date', 'w_area'] as const;

/** The steps before the Event Home: You, the type picker, then three questions. */
export const FIRST_RUN_LEAD_STEPS = 5;
/** The wedding's whole run: the five above + four spotlight stops on Home and the Love Story. */
export const WEDDING_RUN_TOTAL = 9;
/** Any other type's run ends at its event: the five lead steps only. */
export const OTHER_RUN_TOTAL = FIRST_RUN_LEAD_STEPS;

/** How many steps the run has for this type. An unknown type (the picker, before a pick) counts as a wedding's. */
export function firstRunTotal(eventType: string | null | undefined): number {
  return !eventType || eventType === 'wedding' ? WEDDING_RUN_TOTAL : OTHER_RUN_TOTAL;
}

/** The place a person is in the lead steps. */
export type FirstRunPlace = { at: 'you' } | { at: 'type' } | { at: 'question'; index: number };

/** The step number of a place in the lead (1-based). A question index is 0, 1 or 2. */
export function firstRunStepNumber(place: FirstRunPlace): number {
  if (place.at === 'you') return 1;
  if (place.at === 'type') return 2;
  return 3 + Math.max(0, Math.min(2, place.index));
}

/** "Step 3 of 9" — each number through `formatCount`, the one way a count is printed. */
export function firstRunStepWords(step: number, total: number): string {
  return `Step ${formatCount(step)} of ${formatCount(total)}`;
}

/** The wedding screen's step, or null for a screen that is not one of the run's three questions. */
export function weddingRunStep(screenId: string): number | null {
  const i = (WEDDING_RUN_SCREENS as readonly string[]).indexOf(screenId);
  return i === -1 ? null : firstRunStepNumber({ at: 'question', index: i });
}

/**
 * 🧭 ANY OTHER TYPE'S THREE QUESTIONS (drawing § Other types; the 12 Jul 2026 ruling "3 questions, everything else
 * derived"): who or what · when · where, as the generic wizard's own screens (`/onboarding/[type]`). A type that names
 * a celebrant or a business (`eventTypeAcceptsHonoreeLink`: debut · birthday · christening · gender reveal ·
 * corporate …) asks WHO on its celebrant screen and derives the event's name from it; every other type asks WHAT —
 * its name. `region` is the shipped "Where is it happening?". Everything else the wizard would ask is left unset.
 */
export function otherRunScreens(asksWho: boolean): readonly string[] {
  return [asksWho ? 'honoree' : 'name', 'date', 'region'];
}

/** A generic wizard screen's step in the run (3 · 4 · 5), or null for a screen that is not one of its questions. */
export function otherRunStep(screenId: string): number | null {
  const i = ['honoree', 'name'].includes(screenId) ? 0 : screenId === 'date' ? 1 : screenId === 'region' ? 2 : -1;
  return i === -1 ? null : firstRunStepNumber({ at: 'question', index: i });
}

/**
 * The event's name when the run asked WHO and not WHAT — written from the name they gave, never a guess: a birthday
 * the way its own name field suggests ("Lola Rosa turns 80", `eventNameExample`), any other type "Maria’s Debut".
 * Null for a blank name: the caller keeps its shipped fallback. Renamed any time in Event Details.
 */
export function otherRunEventName(i: { eventType: string; label: string; who: string | null | undefined; age?: number | null }): string | null {
  const who = (i.who ?? '').trim();
  if (!who) return null;
  return eventNameExample({ eventType: i.eventType, name: who, age: i.age ?? null }) ?? `${who}’s ${i.label}`;
}

/* ── Resume: "Pick up where you left off · Step N of 9" — read from the account's OWN `first_run_steps` rows ── */

/** One of the account's own rows, as read (RLS: own rows only). */
export type FirstRunOwnRow = { step: FirstRunStep | string; detail: string | null; event_type?: string | null };

export type FirstRunResume = {
  /** Where the run goes on. */
  href: string;
  step: number;
  total: number;
  /** The strip's second half: "Wedding · names". */
  where: string;
};

/** The first-event door (`lib/signup-landing.ts` FIRST_EVENT_PATH) — restated so this stays import-light. */
export const FIRST_RUN_PICKER_PATH = '/dashboard/create-event';
export const FIRST_RUN_WEDDING_PATH = '/onboarding/wedding';
export const FIRST_RUN_YOU_PATH = '/signup/you';
/** The query a resumed sign-in lands with: the page draws "Pick up where you left off" (`FirstRunResumeStrip`). */
export const FIRST_RUN_RESUME_PARAM = 'pickup';

const SCREEN_WORDS: Record<string, string> = { w_names: 'names', date: 'date', w_area: 'area', account: 'save' };

/**
 * The furthest place the account reached BEFORE its first event, or null — nothing to resume (no rows, or the event
 * was already made: past that, Home's own tour picks up where it was). Resume only: there is no "Start over".
 */
export function firstRunResume(rows: readonly FirstRunOwnRow[]): FirstRunResume | null {
  if (rows.length === 0) return null;
  const has = (s: string) => rows.some((r) => r.step === s);
  if (has('event_created')) return null;

  /* The wedding's questions: the furthest screen reached. */
  let furthest = -1;
  for (const r of rows) {
    if (r.step !== 'wizard' || !r.detail?.startsWith('wedding.')) continue;
    const screen = r.detail.slice('wedding.'.length);
    const order = [...WEDDING_RUN_SCREENS, 'account'].indexOf(screen);
    if (order > furthest) furthest = order;
  }
  if (furthest >= 0) {
    const screen = [...WEDDING_RUN_SCREENS, 'account'][furthest]!;
    return {
      href: FIRST_RUN_WEDDING_PATH,
      step: firstRunStepNumber({ at: 'question', index: Math.min(furthest, 2) }),
      total: WEDDING_RUN_TOTAL,
      where: `Wedding · ${SCREEN_WORDS[screen] ?? screen}`,
    };
  }
  const picked = rows.find((r) => r.step === 'type_picked');
  if (picked) {
    const type = picked.detail || picked.event_type || '';
    const wedding = type === 'wedding';
    return {
      href: wedding ? FIRST_RUN_WEDDING_PATH : FIRST_RUN_PICKER_PATH,
      step: wedding ? 3 : 2,
      total: firstRunTotal(type || null),
      where: wedding ? 'Wedding · names' : 'Pick your event',
    };
  }
  if (has('type_picker_seen') || has('you_card_done') || has('you_card_later')) {
    return { href: FIRST_RUN_PICKER_PATH, step: 2, total: WEDDING_RUN_TOTAL, where: 'Pick your event' };
  }
  if (has('you_card_seen') || has('signed_up')) {
    return { href: FIRST_RUN_YOU_PATH, step: 1, total: WEDDING_RUN_TOTAL, where: 'You' };
  }
  return null;
}

/* ── The Love Story: "You're set 🎉" fires only after a moment WITH A FEW WORDS is kept (a year alone is not enough) ── */

/** A moment someone wrote words for — the line told together, or either voice. */
export function momentHasWords(m: Pick<LoveStoryMoment, 'line' | 'voices'>): boolean {
  if ((m.line ?? '').trim().length > 0) return true;
  return Boolean(m.voices && ((m.voices.a ?? '').trim().length > 0 || (m.voices.b ?? '').trim().length > 0));
}

/** The story has at least one kept, shown moment with words. */
export function loveStoryKept(moments: readonly Pick<LoveStoryMoment, 'line' | 'voices' | 'hidden'>[]): boolean {
  return moments.some((m) => !m.hidden && momentHasWords(m));
}
