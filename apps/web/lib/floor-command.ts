/**
 * FLOOR COMMAND — the coordinator's day-of specialization, decision logic only.
 *
 * The surface is `on-the-day/live/[eventId]/_components/floor-command/`. Four
 * panels: advance the run-of-show · the event QR kit · find-my-seat · the
 * requests inbox. Everything here is pure so the rules can be tested without a
 * database, a camera, or a browser.
 *
 * ── WHAT THIS FILE DELIBERATELY DOES NOT DO ────────────────────────────────
 * The live console already renders `FloorClock` (next-block countdown) and
 * `RunOfShowHeader` (the live timeline) ABOVE this surface. Neither is rebuilt
 * here — a second clock that can disagree with the first is worse than no
 * second clock. What the console does NOT have is the ability to *act*:
 * `page.tsx:294` mounts `RunOfShowHeader` WITHOUT `canAdvance`, so the
 * coordinator can watch the timeline and not touch it. That gap is the delta.
 *
 * ── THE INVARIANT THIS FILE OWES THE DATABASE ──────────────────────────────
 * `nextAdvanceAction` must predict what `advance_schedule_block(p_block_id)`
 * will actually do, because the button's label is written from it. That RPC is
 * strictly sequential: it starts the earliest upcoming block when nothing is
 * live, finishes the live one (lighting the next) when one is, is a no-op on an
 * already-finished block, and refuses to start a second block while one runs.
 * If the RPC's rules change, these must change with them.
 */

import type { RunOfShowBlock, RunState } from './run-of-show';
import { dayWentPast, deriveRunOfShow } from './run-of-show';
import { DELEGATE_AREA_LABEL, areaChoices, type DelegateArea } from './delegate-areas';
import { MAX_RETIME_MINUTES } from './schedule-ros';
import { parsePapicTagScan } from './papic-tag';
import { DEFAULT_EVENT_TZ } from './schedule';

// ─── 1. Advancing the run-of-show ──────────────────────────────────────────

export type AdvanceAction =
  /** Nothing is live yet — this starts the first block. */
  | { kind: 'start'; blockId: string; label: string }
  /** One block is live — this finishes it and lights `nextLabel` (if any). */
  | { kind: 'finish'; blockId: string; label: string; nextLabel: string | null }
  /** Every block has run. Nothing left to advance. */
  | { kind: 'all_done' }
  /** No schedule at all — the couple never built one. */
  | { kind: 'empty' };

/**
 * What one tap of the advance button will do next, mirroring
 * `advance_schedule_block`. Returns the *action*, not a label, so the copy
 * lives with the component and the rule lives here.
 */
export function nextAdvanceAction(
  blocks: readonly RunOfShowBlock[],
  now: Date = new Date(),
): AdvanceAction {
  if (blocks.length === 0) return { kind: 'empty' };

  const state = deriveRunOfShow(blocks, now);

  if (state.current) {
    return {
      kind: 'finish',
      blockId: state.current.block_id,
      label: state.current.label,
      nextLabel: state.next?.label ?? null,
    };
  }

  // Nothing live. The RPC starts the earliest UPCOMING block by
  // time, then chapters before moments, then number — `deriveRunOfShow` surfaces that as `next`.
  if (state.next) {
    return { kind: 'start', blockId: state.next.block_id, label: state.next.label };
  }

  // No live block and nothing upcoming: everything has run.
  return { kind: 'all_done' };
}

/** Blocks that still have to happen — the "N left" readout. */
export function remainingBlockCount(blocks: readonly RunOfShowBlock[], now: Date = new Date()): number {
  // A skipped part is not left to do (Change the schedule › Skip) — the same "over" as done.
  return blocks.filter((b) => b.run_state !== ('done' satisfies RunState) && b.run_state !== ('skipped' satisfies RunState) && !dayWentPast(b, now)).length;
}

// ─── 2. Pushing the schedule ───────────────────────────────────────────────

// The minutes the floor offers live with the sheet that offers them: `MOVE_MINUTES` (lib/change-the-schedule.ts).

export type RetimeCheck =
  | { ok: true; minutes: number }
  | { ok: false; reason: 'not_an_integer' | 'zero' | 'too_large' };

/**
 * Validate a delay before it reaches `computeRetimePatches`, which THROWS on
 * bad input. Same bounds as the pure retime math (±12h) so the two can never
 * disagree about what is acceptable.
 */
export function checkRetime(minutes: unknown): RetimeCheck {
  if (typeof minutes !== 'number' || !Number.isInteger(minutes)) {
    return { ok: false, reason: 'not_an_integer' };
  }
  if (minutes === 0) return { ok: false, reason: 'zero' };
  if (Math.abs(minutes) > MAX_RETIME_MINUTES) return { ok: false, reason: 'too_large' };
  return { ok: true, minutes };
}

// ─── 3. Find-my-seat ───────────────────────────────────────────────────────

/**
 * What a scan turned out to be, BEFORE any lookup. Distinguishing a table sign
 * from a guest card matters: both are Setnayan QRs and both are printed by the
 * same pack, so a coordinator will scan the wrong one, and "unreadable" would
 * be a lie that sends them hunting for a camera problem.
 */
export type ScanKind =
  | { kind: 'guest'; token: string }
  | { kind: 'table'; ref: string }
  | { kind: 'unreadable' };

export function classifyScan(raw: string | null | undefined): ScanKind {
  const scan = parsePapicTagScan(raw ?? '');
  if (!scan) return { kind: 'unreadable' };
  return scan.kind === 'guest'
    ? { kind: 'guest', token: scan.token }
    : { kind: 'table', ref: scan.ref };
}

/** What the server's seat lookup can come back with. */
export type SeatLookupResult =
  | { found: true; tableLabel: string | null }
  | { found: false };

export type SeatScanOutcome =
  | { kind: 'seated'; tableLabel: string }
  /** The guest is on this event's list but has no seat on the published plan. */
  | { kind: 'unseated' }
  /** A valid Setnayan guest QR, but not for THIS event. */
  | { kind: 'not_this_event' }
  /** They scanned a table sign. Tell them so, rather than "not found". */
  | { kind: 'table_sign'; ref: string }
  | { kind: 'unreadable' };

/**
 * Fold a scan plus its lookup into the one thing the coordinator sees. Pure, so
 * every branch is testable — including the two that are easy to conflate
 * ("wrong event" vs "no seat yet"), which send the coordinator to different
 * people: the couple for the first, the seating plan for the second.
 */
export function resolveSeatScan(
  scan: ScanKind,
  lookup: SeatLookupResult | null,
): SeatScanOutcome {
  if (scan.kind === 'unreadable') return { kind: 'unreadable' };
  if (scan.kind === 'table') return { kind: 'table_sign', ref: scan.ref };
  if (!lookup || !lookup.found) return { kind: 'not_this_event' };
  const label = lookup.tableLabel?.trim();
  return label ? { kind: 'seated', tableLabel: label } : { kind: 'unseated' };
}

// ─── 3b. Asking the host for access ────────────────────────────────────────

/**
 * The parts a booked supplier can ask for, in the order the ask is shown (owner 8 Nov 2026: *"each supplier or
 * coordinator can request for access for different parts of the event. they only see these specific parts"*).
 *
 * Mood Board and Budget & payments joined on 8 Nov — the ask now lives on the client page where a supplier plans for
 * months, not only on the day-of floor. Both stay narrow by construction: Budget is View at most for everybody
 * (`areaChoices`, locked D1), and the Mood Board's Edit is the coordinator's alone (a non-coordinator suggests photos).
 * Still a subset of `DELEGATE_AREAS`: the Event Hub has no gate to grant (`areaChoices` → null), and Photos — the
 * guests' likenesses — stay a host's own decision in People with access, never an ask.
 */
export const FLOOR_REQUESTABLE_AREAS: readonly DelegateArea[] = [
  'seat_plan',
  'schedule',
  'guest_list',
  'vendors',
  'mood_board',
  'budget',
];

/**
 * The area names, ONE vocabulary (owner 2026-10-03, "People with access":
 * Guest list · Seat plan · The Day · Suppliers · Event Hub · Mood Board ·
 * Budget & payments · Photos). This used to be a second, client-safe copy of
 * `DELEGATE_AREA_LABEL`, because that lived behind `event-moderators`'
 * `server-only`; it now lives in the pure `delegate-areas`, so the copy is the
 * original and the two can never drift.
 */
export const FLOOR_AREA_LABEL: Readonly<Record<DelegateArea, string>> = DELEGATE_AREA_LABEL;

export type AreaVerdict = 'granted' | 'declined';

/**
 * Keep only areas that are (a) real, (b) askable from the floor, and (c) not
 * already held — asking for what you already have wastes the host's attention,
 * which is the scarce thing in this flow. Deduped and returned in catalogue
 * order so two identical asks look identical.
 */
export function normalizeRequestedAreas(
  raw: readonly string[] | null | undefined,
  alreadyHeld: Partial<Record<DelegateArea, 'edit' | 'view' | null>> = {},
): DelegateArea[] {
  const asked = new Set(raw ?? []);
  return FLOOR_REQUESTABLE_AREAS.filter(
    (a) => asked.has(a) && !alreadyHeld[a],
  );
}

/**
 * The level an approval grants (owner 8 Nov 2026: *"only coordinator and hosts has the final say. so any supplier
 * that is not a coordinator still has to request a host or coordinator to accept the change"*).
 *
 *   · THE BOOKED COORDINATOR → `edit` on every part a host can set to Edit (`areaChoices`), `view` where Edit is never
 *     offered (Budget & payments). Their own changes apply.
 *   · ANY OTHER SUPPLIER → `view`, always: they SEE the part and PROPOSE changes — the schedule's request path, the
 *     mood board's suggestion path, `event_change_requests` for the guest list, the seat plan and the suppliers. A host
 *     or the coordinator accepts.
 *
 * 🚨 THIS USED TO GIVE `schedule: 'edit'` TO EVERY SUPPLIER, which let a florist move the ceremony straight past the
 * schedule request path. The database now caps a supplier's seat at `view` whatever is stored
 * (`moderator_area_level`, migration 20271329978605), so this and the database say the same thing.
 */
export function grantLevelFor(area: DelegateArea, asker: { coordinator: boolean }): 'edit' | 'view' {
  if (!asker.coordinator) return 'view';
  return areaChoices(area)?.includes('edit') ? 'edit' : 'view';
}

/** What a granted level lets a supplier DO, in the words the ask and the answer both use. */
export const GRANT_WORDS: Readonly<Record<'edit' | 'view', string>> = {
  edit: 'can make changes',
  view: 'can see it and propose changes',
};

export type RequestOutcome = 'all_granted' | 'partly_granted' | 'all_declined' | 'unanswered';

/** How a host's line-by-line answer reads as one sentence. */
export function summarizeDecisions(
  requested: readonly DelegateArea[],
  decisions: Partial<Record<DelegateArea, AreaVerdict>> | null | undefined,
): RequestOutcome {
  if (!decisions || requested.length === 0) return 'unanswered';
  const answered = requested.filter((a) => decisions[a]);
  if (answered.length === 0) return 'unanswered';
  const granted = answered.filter((a) => decisions[a] === 'granted').length;
  if (granted === 0) return 'all_declined';
  // A partial answer counts as partly granted, not as fully granted — the
  // coordinator must not be told they have everything while a line is still
  // open or refused.
  return granted === requested.length ? 'all_granted' : 'partly_granted';
}

// ─── 4. The surface model ──────────────────────────────────────────────────

export type PanelState = 'ready' | 'unavailable';

/**
 * Why a panel is closed. `not_shared` is the one that is NOT a fault: the host
 * simply has not handed this coordinator that area yet, and the fix is to ask
 * them — so the copy for it must read as an errand, never as an error.
 */
export type PanelReason = 'not_shared' | 'not_published' | 'no_schedule' | 'control_off';

/**
 * What the HOST has shared with this coordinator, per area. Owner ruling
 * 2026-07-27: "coordinator will ask for access from the host; host must approve
 * what features they want to share with the vendor." Being booked grants
 * nothing on its own.
 *
 * These come from `event_moderators.permissions_json.areas` via
 * `moderator_area_level` — the delegate mechanism that already ships. This
 * model must never widen them; it only decides what to draw.
 */
export type FloorGrants = {
  /** 'view' is enough to look a seat up; the scanner never writes. */
  seatPlan: 'edit' | 'view' | null;
  /** ACTING on the running order is a write, so 'edit' is required. */
  schedule: 'edit' | 'view' | null;
};

export type FloorCommandModel = {
  schedule: {
    state: PanelState;
    reason: PanelReason | null;
    action: AdvanceAction;
    remaining: number;
    /** Minutes behind (+) or ahead (−) of plan; null when nothing has started. */
    driftMinutes: number | null;
  };
  seatFinder: { state: PanelState; reason: PanelReason | null };
  qrKit: { state: PanelState; reason: PanelReason | null };
  requests: { state: PanelState; reason: PanelReason | null };
  /** True when at least one panel is closed purely for want of a host grant —
   *  the surface uses this to offer "ask the host for access". */
  needsHostAccess: boolean;
};

/**
 * MAY THIS PERSON MOVE THE COUPLE'S RUNNING ORDER, AND IF NOT, WHY NOT?
 *
 * ── ONE RULE, TWO SURFACES (DAY-8) ─────────────────────────────────────────
 * The running order belongs to the couple. They lend it, per area, through the
 * delegate grid: an ACCEPTED `event_moderators` row carrying `schedule: 'edit'`.
 * `'view'` is NOT a loan — it is permission to watch, and the difference is the
 * whole point of the grid.
 *
 * This lived inline in `buildFloorCommand` and therefore existed only on the
 * COORDINATOR's surface. The host/MC surface (`stage-script.tsx`) read the
 * blocks and rendered no control at all, so an emcee holding `schedule: 'edit'`
 * — a loan the couple had already granted — could watch their own segments run
 * late and not touch them. Nothing rendered wrongly; the control simply was not
 * there, which is why no test and no search found it.
 *
 * 🔑 EXTRACTED RATHER THAN COPIED, DELIBERATELY. A second surface needing the
 * same rule is exactly when a project grows two copies of it, and the copy that
 * drifts is always the one that stops refusing. `buildFloorCommand` now calls
 * this, so the coordinator's behaviour is unchanged by construction and the two
 * surfaces cannot disagree about who may retime.
 *
 * ⚠ THIS IS A PRESENTATION DECISION AND NOT THE AUTHORIZATION. The write is
 * gated server-side by `decideMayAdvance` (`lib/run-of-show-advance-gate.ts`),
 * which is the boundary; a UI that showed the control to somebody the database
 * will refuse is a broken promise, not a security hole, and a UI that hid it
 * from somebody the database allows is this row's defect. They must agree, and
 * the gate is the one that decides.
 */
export function lentScheduleState(
  scheduleLevel: FloorGrants['schedule'],
  action: AdvanceAction,
): { state: PanelState; reason: PanelReason | null } {
  if (scheduleLevel !== 'edit') return { state: 'unavailable', reason: 'not_shared' };
  // An empty schedule is not a broken panel — there is genuinely nothing
  // to advance, and saying so beats a dead button.
  if (action.kind === 'empty') return { state: 'unavailable', reason: 'no_schedule' };
  return { state: 'ready', reason: null };
}

/**
 * Assemble what the surface renders. All four panels are computed together so
 * a single call describes the whole console — and so "why is this panel not
 * here" always has a named answer instead of an empty div.
 *
 * ORDER OF REASONS MATTERS. A missing host grant is reported BEFORE anything
 * else, because it is the only cause the coordinator can actually do something
 * about, and telling them "the plan isn't published" when the real answer is
 * "you were never given the seat plan" sends them to the wrong person.
 */
export function buildFloorCommand(input: {
  blocks: readonly RunOfShowBlock[];
  grants: FloorGrants;
  seatingPublished: boolean;
  requestsActive: boolean;
  now?: Date;
}): FloorCommandModel {
  const now = input.now ?? new Date();
  // DEFAULT_EVENT_TZ, explicitly: the "N minutes behind" badge is only truthful
  // if the planned wall clock is read at the VENUE. Passed here rather than
  // defaulted inside the derivation, so a caller that ever knows a non-PH venue
  // has an obvious place to say so.
  const state = deriveRunOfShow(input.blocks, now, DEFAULT_EVENT_TZ);
  const action = nextAdvanceAction(input.blocks, now);

  const scheduleShared = input.grants.schedule === 'edit';
  const seatShared = input.grants.seatPlan !== null;

  const schedule = lentScheduleState(input.grants.schedule, action);

  const seatPanel: { state: PanelState; reason: PanelReason | null } = !seatShared
    ? { state: 'unavailable', reason: 'not_shared' }
    : !input.seatingPublished
      ? { state: 'unavailable', reason: 'not_published' }
      : { state: 'ready', reason: null };

  return {
    schedule: {
      ...schedule,
      action,
      remaining: remainingBlockCount(input.blocks, now),
      driftMinutes: state.driftMinutes,
    },
    seatFinder: seatPanel,
    qrKit: seatPanel,
    requests: input.requestsActive
      ? { state: 'ready', reason: null }
      : { state: 'unavailable', reason: 'control_off' },
    needsHostAccess: !scheduleShared || !seatShared,
  };
}
