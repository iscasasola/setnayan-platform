/**
 * 🪜 THE SEAT PLAN IN THREE STEPS: Room · Tables · People (owner, 2 Dec 2026, "i approve the seatplan design").
 * Drawing: specs `prototypes/seat_plan_simple_2026-12-02/index.html`. DECISION_LOG "THE SEAT PLAN IS ONE ROOM IN THREE
 * STEPS", ruling (2): *"Room sets the size and the elements, Tables sets position and type, People sets who sits where."*
 *
 * Each step moves only its own kind of thing, so nothing else gets in the way. A press on the wrong kind says where to
 * go, with one button that goes there. Pure: no React, no Supabase. The editor (`seating-editor.tsx`) holds the step.
 */

export type SeatStep = 'room' | 'tables' | 'people';

export const SEAT_STEPS: ReadonlyArray<{ key: SeatStep; n: 1 | 2 | 3; label: string }> = [
  { key: 'room', n: 1, label: 'Room' },
  { key: 'tables', n: 2, label: 'Tables' },
  { key: 'people', n: 3, label: 'People' },
];

/** What a press on the 2D plan can land on: a table, or a part of the room (stage, doors, dance floor, booths…). */
export type SeatPressKind = 'table' | 'part';

/** The one step in which this kind of thing moves. */
export function stepThatMoves(kind: SeatPressKind): SeatStep {
  return kind === 'part' ? 'room' : 'tables';
}

/** Does this step let this kind move? People moves neither (a table press there opens the table's people). */
export function stepMoves(step: SeatStep, kind: SeatPressKind): boolean {
  return step === stepThatMoves(kind);
}

/**
 * The words for a press on the wrong kind: "Tables move in step 2 · Tables." with a "Go to Tables" button.
 * Null when the press is in its own step (nothing to say).
 */
export function wrongStepWords(step: SeatStep, kind: SeatPressKind): { text: string; go: SeatStep; button: string } | null {
  if (step === 'people') return null; // People: a table press opens the table; a part does nothing.
  if (stepMoves(step, kind)) return null;
  const to = stepThatMoves(kind);
  const s = SEAT_STEPS.find((x) => x.key === to)!;
  return {
    text: kind === 'part' ? `Parts of the room move in step ${s.n} · ${s.label}.` : `Tables move in step ${s.n} · ${s.label}.`,
    go: to,
    button: `Go to ${s.label}`,
  };
}

/** 3D presents, it never edits (27 Nov R8). The words a press there says. */
export const SEAT_3D_LOOK_ONLY = '3D is for looking. Switch to 2D to move things.';

/** Editing started on the first touch (ruling (3)): the one line that says so. */
export const SEAT_EDITING_STARTED = 'Editing. Others see the plan read-only until you tap Done.';

/** This account may look at the plan but not change it (the lock answered `not_authorized`). */
export const SEAT_PLAN_VIEW_ONLY_DENIED = 'You can view this seat plan. Changing it needs edit access from the couple.';

/**
 * 🪟 This same person is editing the plan in another window — another tab, or their phone beside the computer
 * (7 Dec 2026). This window only looks, and follows that one live; a touch here takes the edit back.
 */
export const SEAT_EDITING_ELSEWHERE = 'You’re editing the seat plan in another window.';

/**
 * 🛌 …and this window heard it LATE — it was asleep, frozen or offline while the other window edited and saved. What it
 * had not saved is older than those saves, so it is dropped, never written over them; this says so (a count the
 * person can check against the "N unsaved" they last saw here).
 */
export function seatUnsavedDroppedElsewhere(n: number): string {
  return n === 1
    ? 'This window was away while you edited there, so its 1 unsaved change was not kept.'
    : `This window was away while you edited there, so its ${n} unsaved changes were not kept.`;
}

/**
 * 🔎 WHY THE PLAN IS NOT EDITABLE, on the steps' status line (walkthrough 4 Dec 2026, setnayan.com: it opened view-only
 * and nothing on screen said so). `held` names who has it; `failed` says a touch tries again (the editor's
 * `touchTakes` asks for the lock again in that case); `denied` says view only; `elsewhere` says this person has it open
 * for editing in another window (a touch here takes it back). Nothing while editing, idle or opening.
 */
export function seatLockWords(why: 'held' | 'failed' | 'denied' | 'elsewhere' | null, holder: string | null): string {
  // 10 Dec 2026 (drawing PR #8958 board 6): the other person's changes wait for their Done — said in words with no pronoun.
  if (why === 'held') return ` · ${holder ?? 'Someone else'} is editing · their changes show here after Done`;
  if (why === 'elsewhere') return ' · you’re editing in another window';
  if (why === 'failed') return ' · couldn’t open for editing — tap the plan to try again';
  if (why === 'denied') return ' · view only';
  return '';
}

/**
 * The step the plan opens on: the FIRST STEP NOT DONE, Room → Tables → People (owner 10 Dec 2026, one switch
 * "Room · Tables · People · 3D"): Room while the room has no size, Tables while there are none, else People (who sits
 * where is the work left; with everyone seated it is still where the plan is read).
 */
export function openingStep(input: { roomSet: boolean; tables: number }): SeatStep {
  if (!input.roomSet) return 'room';
  if (input.tables === 0) return 'tables';
  return 'people';
}

/**
 * 🎚 THE ONE SWITCH (owner 10 Dec 2026: the two switches "List · 2D · 3D" and "Room · Tables · People" become ONE,
 * Room · Tables · People · 3D). Room and Tables are the 2D plan on that step; People is the List; 3D is for looking.
 * There is no ✓ on it: the picked one is the white thumb (the house `PillSelector`).
 */
export type SeatStop = SeatStep | '3d';

export const SEAT_STOPS: ReadonlyArray<{ key: SeatStop; label: string }> = [
  { key: 'room', label: 'Room' },
  { key: 'tables', label: 'Tables' },
  { key: 'people', label: 'People' },
  { key: '3d', label: '3D' },
];

/** Which stop is on screen: the 3D room, else the List (People), else the 2D plan's step (never People on 2D). */
export function seatStopOf(input: { in3d: boolean; list: boolean; step: SeatStep }): SeatStop {
  if (input.in3d) return '3d';
  if (input.list) return 'people';
  return input.step === 'people' ? 'tables' : input.step;
}

/**
 * Where an address lands (old links keep working): `seat=3d` → 3D, `seat=list` → People, the bare Seats address → the
 * first step not done. There is no `seat=2d` and no step in any address.
 */
export function seatStopFromLink(seat: string | null | undefined, facts: { roomSet: boolean; tables: number }): SeatStop {
  if (seat === '3d') return '3d';
  if (seat === 'list') return 'people';
  return openingStep(facts);
}

/** "For the Reception": the chapter the seat plan is for (ruling (1)). Null when no chapter is named. */
export function chapterLine(chapterName: string | null | undefined): string | null {
  const n = chapterName?.trim();
  return n ? `For the ${n}` : null;
}
