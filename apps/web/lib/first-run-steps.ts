/**
 * 👣 THE FIRST-RUN STEPS — the ONE list (owner 7 Dec 2026, specs DECISION_LOG "A GUIDED FIRST LOGIN", Q3).
 *
 * 5 of 8 new accounts in the week to 7 Dec left on their first visit, and nothing said on which screen. This list
 * names every screen of the first run, in the order a new host meets it, so the admin can see where people stop.
 * It is the one source: the migration's CHECK (`first_run_steps.step`), the beacon route, the server writer, the
 * account card's "Reached" line and the Insights funnel all read it (`first-run-steps.test.ts` holds the migration to it).
 *
 * A step is first-party only: one row per account per step, in our own database. No analytics SDK, no cookie, no
 * third-party host (the 22 Oct 2026 ruling stands; `essential-cookies-only.test.ts`).
 *
 * Three steps carry a DETAIL, because one step happens on many screens:
 *   · `type_picked`    — the event type they picked (the wizard they arrived in: `wedding`, `birthday`, …);
 *   · `wizard`         — `<event type>.<screen id>` (`firstRunScreen`): the wedding's screens are
 *                        `WEDDING_FLOW_ORDER`; the simple and generic flows use their own screen ids. The type is in
 *                        the detail so a wedding's `date` and a birthday's `date` stay two rows;
 *   · `spotlight_step` — the host tour's step number, from 1.
 * Every other step has no detail (an empty string, never null, so the key `(user, step, detail)` is unique).
 *
 * Pure data and pure functions — safe in the browser, the route and the server.
 */

/** Every first-run step, in the order a new host meets it. Append-only in spirit: a rename loses the history. */
export const FIRST_RUN_STEPS = [
  'signed_up',
  'you_card_seen',
  'you_card_done',
  'you_card_later',
  'terms_sheet_seen',
  'terms_accepted',
  'type_picker_seen',
  'type_picked',
  'wizard',
  'event_created',
  'event_home_seen',
  'spotlight_step',
  'spotlight_done',
  'spotlight_skipped',
  'love_story_saved',
] as const;

export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

/** The steps that need a detail (see the header). Every other step refuses one. */
export const FIRST_RUN_STEPS_WITH_DETAIL: ReadonlySet<FirstRunStep> = new Set(['type_picked', 'wizard', 'spotlight_step']);

/** What a detail may hold: a screen id, an event type or a step number. The migration's CHECK holds the same rule. */
export const FIRST_RUN_DETAIL_PATTERN = /^[a-z0-9_.-]{1,48}$/;

/**
 * Only an account's first days are a first run. An older account opening its Event Home is not a new host, so
 * the beacon route writes nothing for it (and the funnel stays about new accounts).
 */
export const FIRST_RUN_WINDOW_DAYS = 30;

/** The host tour whose steps are recorded (`spotlight_step`, `spotlight_done`, `spotlight_skipped`). */
export const FIRST_RUN_TOUR_KEY = 'host_spotlight_v1';

/** The beacon's same-origin address (`app/api/first-run/step/route.ts`). */
export const FIRST_RUN_STEP_PATH = '/api/first-run/step';

/** The admin's words for each step (the account card's "Reached" line and the funnel's rows). */
export const FIRST_RUN_STEP_LABEL: Record<FirstRunStep, string> = {
  signed_up: 'Signed up',
  you_card_seen: 'You card seen',
  you_card_done: 'You card done',
  you_card_later: 'You card, Later',
  terms_sheet_seen: 'Terms sheet seen',
  terms_accepted: 'Terms accepted',
  type_picker_seen: 'Type picker seen',
  type_picked: 'Type picked',
  wizard: 'Setup screen',
  event_created: 'Event created',
  event_home_seen: 'Event Home seen',
  spotlight_step: 'Tour step',
  spotlight_done: 'Tour done',
  spotlight_skipped: 'Tour skipped',
  love_story_saved: 'Love Story saved',
};

export function isFirstRunStep(v: unknown): v is FirstRunStep {
  return typeof v === 'string' && (FIRST_RUN_STEPS as readonly string[]).includes(v);
}

/**
 * Makes a raw screen id, type or number into a detail the table accepts: lower case, anything else becomes `_`,
 * at most 48 characters. Returns '' for nothing usable.
 */
export function firstRunDetail(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) raw = String(Math.trunc(raw));
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '_')
    .slice(0, 48);
}

/** One step as written: the step, its detail ('' when it has none), and the event it belongs to, if any. */
export type FirstRunStepRow = {
  step: FirstRunStep;
  detail: string;
  eventId: string | null;
  eventType: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The one validator, for the beacon's body and the server writer alike. Returns null for anything that is not a
 * well-formed step: an unknown step, a detail on a step that takes none, a missing detail where one is needed.
 */
export function parseFirstRunStep(input: unknown): FirstRunStepRow | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as { step?: unknown; detail?: unknown; eventId?: unknown; eventType?: unknown };
  if (!isFirstRunStep(o.step)) return null;
  const detail = firstRunDetail(o.detail);
  const needs = FIRST_RUN_STEPS_WITH_DETAIL.has(o.step);
  if (needs ? !FIRST_RUN_DETAIL_PATTERN.test(detail) : detail !== '') return null;
  const eventId = typeof o.eventId === 'string' && UUID.test(o.eventId) ? o.eventId.toLowerCase() : null;
  const eventType = firstRunDetail(o.eventType) || null;
  return { step: o.step, detail, eventId, eventType };
}

/** A wizard screen's detail: `wedding.w_names`, `birthday.date`. */
export function firstRunScreen(eventType: string, screenId: string): string {
  return firstRunDetail(`${firstRunDetail(eventType).replace(/\./g, '_')}.${screenId}`);
}

/** Whether an account made at `createdAt` is still in its first run at `now`. An unreadable date is not. */
export function inFirstRunWindow(createdAt: string | null | undefined, now: number): boolean {
  const at = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(at)) return false;
  return now - at <= FIRST_RUN_WINDOW_DAYS * 24 * 60 * 60 * 1000 && now >= at - 60_000;
}

/** How a step reads to the admin: "Setup screen · w_names", "Tour step · 3", "Signed up". */
export function firstRunStepLabel(step: FirstRunStep, detail: string): string {
  const base = FIRST_RUN_STEP_LABEL[step];
  return detail ? `${base} · ${detail}` : base;
}

/**
 * The funnel's order: the steps in list order; within a step, a known screen order when given (the wedding's
 * `WEDDING_FLOW_ORDER` first), then tour steps by number, then the rest by name. Pure, so the funnel's rows are
 * ordered by the same rule the test pins.
 */
export function compareFirstRunRows(
  a: { step: FirstRunStep; detail: string },
  b: { step: FirstRunStep; detail: string },
  screenOrder: readonly string[] = [],
): number {
  const s = FIRST_RUN_STEPS.indexOf(a.step) - FIRST_RUN_STEPS.indexOf(b.step);
  if (s !== 0) return s;
  const ai = screenOrder.indexOf(a.detail);
  const bi = screenOrder.indexOf(b.detail);
  if (ai !== bi) return ai === -1 ? 1 : bi === -1 ? -1 : ai - bi;
  const an = Number(a.detail);
  const bn = Number(b.detail);
  if (Number.isFinite(an) && Number.isFinite(bn) && a.detail !== '' && b.detail !== '') return an - bn;
  return a.detail.localeCompare(b.detail);
}
