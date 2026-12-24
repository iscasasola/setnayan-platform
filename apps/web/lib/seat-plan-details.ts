/**
 * lib/seat-plan-details.ts — DETAILS › YOUR EVENT › SEAT PLAN, the parts that
 * are RULES (pure: no React, no I/O, so they are held as functions).
 *
 * Owner 2026-09-28, DECISION_LOG "THE SEAT PLAN MOVES INTO DETAILS AND WEARS
 * THE THREE COLUMNS: THE PLACE LEFT · THE PLAN MIDDLE · THE GUESTS RIGHT":
 * *"navigator lists all the elements of the place. and the toolbar lists who
 * are the guests?"* — and 2026-09-29 "THE SEAT PLAN IS LIVE BEHIND ONE DOOR":
 * faster seating — "Seat at… ▾" per unseated guest, tap an empty seat, "+ Seat
 * next unseated".
 *
 * The seating editor (`seating-editor.tsx`) keeps every piece of state and
 * every save; these functions only decide WHAT the three columns list:
 *
 *   · LEFT  — `seatPlanPlaceRows`: every table (with its seats and shape), then
 *             the place's elements that exist (stage, dance floor, entrance,
 *             service door, cocktail area, each booth, each sign). A row's key
 *             is its piece (`seatPlanPieceKey`), so a tap on the plan picks the
 *             row and a tap on the row selects the object on the plan.
 *   · RIGHT — `seatPlanGuestSections`: the guests, UNSEATED FIRST, then the
 *             seated by side (where the event has two named people — the words
 *             are the event type's own, handed in) or by group.
 *
 * 🎂 Nothing here names a wedding: the side words arrive from the event type
 * (`peopleLabels`), and an event without two named people is listed by group.
 */

import { formatCount } from './format-number';

/** A marker the plan draws once (a singleton), as the editor names it. */
export type SeatPlanMarker = 'stage' | 'entrance' | 'service' | 'speakers' | 'dance' | 'cocktail';

/** What is selected on the plan — the editor's own two selections. */
export type SeatPlanSelection = {
  /** `highlightId` — the selected table. */
  table: string | null;
  /** `selMarker` — a marker, booth or sign (singletons carry id null). */
  marker: { kind: SeatPlanMarker | 'booth' | 'sign'; id: string | null } | null;
};

/**
 * The piece key of a selection — the navigator's row key. A table wins (the
 * editor keeps the two mutually exclusive anyway); nothing selected is null.
 */
export function seatPlanPieceKey(sel: SeatPlanSelection): string | null {
  if (sel.table) return `table:${sel.table}`;
  const m = sel.marker;
  if (!m) return null;
  if (m.kind === 'booth' || m.kind === 'sign') return m.id ? `${m.kind}:${m.id}` : null;
  return `place:${m.kind}`;
}

/** A piece key back to the selection it names; anything unknown selects nothing. */
export function parseSeatPlanPiece(key: string | null | undefined): SeatPlanSelection {
  const none: SeatPlanSelection = { table: null, marker: null };
  if (!key) return none;
  const i = key.indexOf(':');
  if (i < 0) return none;
  const kind = key.slice(0, i);
  const id = key.slice(i + 1);
  if (!id) return none;
  if (kind === 'table') return { table: id, marker: null };
  if (kind === 'booth' || kind === 'sign') return { table: null, marker: { kind, id } };
  if (kind === 'place' && (MARKERS as readonly string[]).includes(id)) {
    return { table: null, marker: { kind: id as SeatPlanMarker, id: null } };
  }
  return none;
}

const MARKERS: readonly SeatPlanMarker[] = ['stage', 'entrance', 'service', 'speakers', 'dance', 'cocktail'];

/** One row of the LEFT column. */
export type SeatPlanPlaceRow = {
  key: string;
  group: 'tables' | 'place';
  label: string;
  sub?: string;
};

export type SeatPlanPlaceInput = {
  /** Every table, in the plan's order, with what is already computed for it. */
  tables: ReadonlyArray<{ id: string; label: string; shape: string; seated: number; seats: number }>;
  dance: boolean;
  entrance: { enabled: boolean; walkThrough: boolean };
  service: boolean;
  /** 🔊 The Speakers element (seat plan § 4.7 · E). Omitted = not on the plan. */
  speakers?: boolean;
  cocktail: { enabled: boolean; label: string };
  booths: ReadonlyArray<{ id: string; label: string }>;
  signs: ReadonlyArray<{ id: string; label: string }>;
};

/** One stored table row (a piece of a unit), as the place list reads it. */
export type SeatPlanPlacePiece = SeatPlanPlaceInput['tables'][number];

/**
 * 🪑 A JOINED SET OR A SERPENTINE IS ONE ROW (seat plan BUILD-PLAN § 4 row 5 · DECISION_LOG 2026-12-02 rulings 4–6).
 * The units come from `groupTablesIntoUnits` (pieces in the plan's order); each becomes ONE row: the set's name (its
 * first piece's, which every piece shows), everyone seated at any piece, and the set's total seats. Its key is the
 * first piece, so a tap picks the set (the plan lights every piece of it). A joined set reads "3 tables joined", the
 * words the side panel already uses; a serpentine keeps its shape word (it is one table). The plan still draws each
 * piece with its own badge (1A · 1B · 1C), where a seat's own piece matters. 🔒 seat-plan-place-units.test.ts
 */
export function seatPlanPlaceUnits(
  units: ReadonlyArray<{ serpentine: boolean; pieces: ReadonlyArray<SeatPlanPlacePiece> }>,
): SeatPlanPlacePiece[] {
  return units.flatMap((u) => {
    const lead = u.pieces[0];
    if (!lead) return [];
    if (u.pieces.length === 1) return [lead];
    return [
      {
        id: lead.id,
        label: lead.label,
        shape: u.serpentine ? lead.shape : `${formatCount(u.pieces.length)} tables joined`,
        seated: u.pieces.reduce((n, p) => n + p.seated, 0),
        seats: u.pieces.reduce((n, p) => n + p.seats, 0),
      },
    ];
  });
}

/**
 * THE PLACE, AS THE NAVIGATOR LISTS IT: the tables first (each "4/8 seats ·
 * Round"), then the elements that are ON the plan. The stage is always there
 * (the editor never removes it); every other element only once it is added —
 * a row for something that is not on the floor would select nothing.
 */
export function seatPlanPlaceRows(input: SeatPlanPlaceInput): SeatPlanPlaceRow[] {
  const rows: SeatPlanPlaceRow[] = input.tables.map((t) => ({
    key: seatPlanPieceKey({ table: t.id, marker: null })!,
    group: 'tables',
    label: t.label,
    sub: `${t.seated}/${t.seats} ${t.seats === 1 ? 'seat' : 'seats'} · ${t.shape}`,
  }));
  const place = (marker: SeatPlanMarker, label: string, sub?: string) =>
    rows.push({ key: `place:${marker}`, group: 'place', label, ...(sub ? { sub } : {}) });
  place('stage', 'Stage');
  if (input.dance) place('dance', 'Dance floor');
  if (input.entrance.enabled) place('entrance', input.entrance.walkThrough ? 'Walk-through' : 'Entrance');
  if (input.service) place('service', 'Service door');
  if (input.speakers) place('speakers', 'Speakers');
  if (input.cocktail.enabled) place('cocktail', input.cocktail.label.trim() || 'Cocktail area', 'A second room');
  for (const b of input.booths) rows.push({ key: `booth:${b.id}`, group: 'place', label: b.label.trim() || 'Booth', sub: 'Booth' });
  for (const s of input.signs) rows.push({ key: `sign:${s.id}`, group: 'place', label: s.label.trim() || 'Sign', sub: 'Sign' });
  return rows;
}

/** The fields of a guest these rules read — `SeatingGuest` satisfies it. */
export type SeatPlanGuest = {
  guest_id: string;
  name: string;
  side: 'bride' | 'groom' | 'both';
  group_id: string | null;
  rsvp_status: string;
  seated_table_id: string | null;
};

export type SeatPlanGuestSection = {
  key: string;
  label: string;
  /** Only the Unseated section is warm — it is the work left. */
  unseated?: true;
  guestIds: string[];
};

export type SeatPlanGuestOptions = {
  query: string;
  onlyUnseated: boolean;
  /**
   * The sides in the event's own order and words ("Groom's side", …) — only
   * where the event type has two named people. Null → the seated are listed by
   * group instead.
   */
  sides: ReadonlyArray<{ side: SeatPlanGuest['side']; label: string }> | null;
  groups: ReadonlyArray<{ group_id: string; label: string }>;
};

/** A guest who has said they are not coming is never "left to seat". */
export function isDeclined(g: Pick<SeatPlanGuest, 'rsvp_status'>): boolean {
  return g.rsvp_status === 'declined';
}

/**
 * THE GUESTS COLUMN: "Unseated · N" FIRST (the work left), then everyone
 * seated, by side or by group. A guest who declined and has no seat is not
 * work — they are counted (`notComing`), never listed as unseated. The search
 * filters every section; "Only unseated" drops the seated sections.
 */
export function seatPlanGuestSections(
  guests: readonly SeatPlanGuest[],
  opts: SeatPlanGuestOptions,
): { sections: SeatPlanGuestSection[]; notComing: number } {
  const q = opts.query.trim().toLowerCase();
  const matches = (g: SeatPlanGuest) => !q || g.name.toLowerCase().includes(q);
  const unseated = guests.filter((g) => !g.seated_table_id && !isDeclined(g));
  const notComing = guests.filter((g) => !g.seated_table_id && isDeclined(g)).length;
  const sections: SeatPlanGuestSection[] = [
    { key: 'unseated', label: 'Unseated', unseated: true, guestIds: unseated.filter(matches).map((g) => g.guest_id) },
  ];
  if (opts.onlyUnseated) return { sections, notComing };
  const seated = guests.filter((g) => g.seated_table_id && matches(g));
  if (opts.sides) {
    for (const s of opts.sides) {
      const ids = seated.filter((g) => g.side === s.side).map((g) => g.guest_id);
      if (ids.length) sections.push({ key: `side:${s.side}`, label: s.label, guestIds: ids });
    }
  } else {
    const known = new Set(opts.groups.map((g) => g.group_id));
    for (const grp of opts.groups) {
      const ids = seated.filter((g) => g.group_id === grp.group_id).map((g) => g.guest_id);
      if (ids.length) sections.push({ key: `group:${grp.group_id}`, label: grp.label, guestIds: ids });
    }
    const loose = seated.filter((g) => !g.group_id || !known.has(g.group_id)).map((g) => g.guest_id);
    if (loose.length) sections.push({ key: 'group:none', label: 'No group', guestIds: loose });
  }
  return { sections, notComing };
}

/**
 * "+ Seat next unseated": the first guest of the Unseated section (the same
 * order the column shows, so the button seats the name at the top of it).
 * Null when everyone who is coming has a seat.
 */
export function nextUnseatedGuest<G extends SeatPlanGuest>(guests: readonly G[], skip?: string | null): G | null {
  return guests.find((g) => !g.seated_table_id && !isDeclined(g) && g.guest_id !== skip) ?? null;
}

/**
 * "Seat at… ▾" — the tables that still have a free chair, each with how many,
 * in the plan's order. A full table is not offered (it would seat nobody).
 */
export function seatAtChoices(
  tables: ReadonlyArray<{ id: string; label: string; free: number }>,
): Array<{ id: string; label: string }> {
  return tables
    .filter((t) => t.free > 0)
    .map((t) => ({ id: t.id, label: `${t.label} · ${t.free} free` }));
}

/**
 * 🗺 THE GUESTS' MAP — the Indoor Blueprint's home (owner-approved 2026-09-29,
 * via the controller: *"it's the same room"*). A piece of the Seat plan: picked,
 * the right part shows the shipped Indoor Blueprint studio (`BlueprintStudio`
 * — the entrance handle and each seated guest's "find your table" map), drawn
 * from this plan's own tables. Not an object on the plan, so it has its own key.
 */
export const SEAT_PLAN_MAP_PIECE = 'guests-map';

/* ══════════════ 📱 THE SEAT PLAN ON A PHONE (owner 2026-10-01) ══════════════
 * DECISION_LOG "SEAT PLAN + WALKING ORDER DESIGN — APPROVED" (frames 1–4 of
 * prototypes/seat_plan_and_walking_order_2026-10-01_fable.html): the whole
 * plan on one screen, "Seat plan · N tables", one status line, the Unseated
 * chip, Auto arrange + Rules ▾, 2D ▾; tap a table → its dock and guests; tap a
 * guest → "Move … to…" with ONE Table ▾; NO drag on a phone. The words below
 * are built from data only — a count is always counted, never typed. */

/**
 * The room-size presets (moved here from the editor so the phone's status line
 * and the A3 print name the room the same way). "Standard 20×30" is the
 * historical default board.
 */
export const ROOM_PRESETS: ReadonlyArray<{ label: string; width: number; length: number }> = [
  { label: 'Intimate', width: 14, length: 10 },
  { label: 'Standard', width: 20, length: 30 },
  { label: 'Grand', width: 30, length: 20 },
  { label: 'Garden', width: 60, length: 40 },
  { label: 'Estate', width: 120, length: 90 },
  { label: 'Field', width: 200, length: 200 },
];

/**
 * What the room is called on the phone and on paper: a preset's name ("Standard
 * room"), else its size ("24 × 18 m room"), else — no size set — "Room size not
 * set" (never a made-up size).
 */
export function seatPlanRoomName(room: { width: number | null; length: number | null } | null): string {
  const w = room?.width ?? null;
  const l = room?.length ?? null;
  if (!w || !l || w <= 0 || l <= 0) return 'Room size not set';
  const preset = ROOM_PRESETS.find((p) => p.width === w && p.length === l);
  return preset ? `${preset.label} room` : `${w} × ${l} m room`;
}

/**
 * The phone's head: "N tables" counts UNITS — linked tables once (owner
 * 2026-10-01 "LINKED TABLES ARE ONE TABLE … one count") — and leaves the
 * couple's sweetheart out (it is not a guest table; the approved frame counts
 * ten guest tables beside "A & B"). The status line says the room, how many sit,
 * and when guests see it — from the seat rule's own two facts.
 */
export function seatPlanHeadline(input: {
  units: ReadonlyArray<{ sweetheart: boolean }>;
  seated: number;
  roomName: string;
  /** `seatDayHasCome` — the event's day has come. */
  dayHasCome: boolean;
  /** The "Show guests their seats early" switch. */
  showingEarly: boolean;
}): { count: string; status: string } {
  const n = input.units.filter((u) => !u.sweetheart).length;
  const when = input.dayHasCome ? 'guests see it today' : input.showingEarly ? 'guests see it now' : 'guests see it on the day';
  return {
    count: `${formatCount(n)} ${n === 1 ? 'table' : 'tables'}`,
    status: `${input.roomName} · ${formatCount(input.seated)} seated · ${when}.`,
  };
}

/**
 * 👆 THE ONE PICK HINT (owner 10 Dec 2026, *"i picked miguel cruz and then tapped table 1, it did not move"*): while a
 * guest is picked, a press on a table seats them at its next free chair and a press on a chair seats them there — and
 * every place that says so says it in these same words (the dock's line, the pill over the thumb row, the picked row).
 */
export const SEAT_PICK_HINT = 'tap a table or a chair';

/**
 * NO DRAG ON A PHONE (owner 2026-10-01: "tap → one dropdown → done; drag stays
 * on desktop"). Below 768 px a press on a table, an element, a booth or a sign
 * is a TAP — it selects (or seats the picked guest) — and never moves anything;
 * the canvas still pans and pinch-zooms. The editor asks this once.
 */
export function planPress(isPhone: boolean): 'tap' | 'drag' {
  return isPhone ? 'tap' : 'drag';
}

/**
 * 📐 A ROOM PART'S ↘ GRIP RESIZES, ON A PHONE TOO (owner 10 Dec 2026, *"dance floor and stage can be resized"* → *"look at
 * the browser. try to resize it"*: on a phone the grip was drawn but dead — `planPress` said 'tap' — so the press fell
 * through to the body and MOVED the floor). The grip is the exception to "no drag on a phone": it changes the size and
 * never the place. Positions are the part's CENTRE in % of the room, so the centre moves by half the change and the
 * top-left corner stays exactly where it was. Width 4–96 %, depth 3–96 %.
 */
export function resizeFromCorner(
  start: { x: number; y: number; w: number; h: number },
  dW: number,
  dH: number,
): { x: number; y: number; w: number; h: number } {
  const w = Math.max(4, Math.min(96, start.w + dW));
  const h = Math.max(3, Math.min(96, start.h + dH));
  return { x: start.x + (w - start.w) / 2, y: start.y + (h - start.h) / 2, w, h };
}

/**
 * HOW CLOSE THE 2D PLAN ZOOMS — owner 2026-10-30: *"zoom in 2d map is still too
 * small. make it zoom a bit more so the names on the seats are normal font size"*.
 *
 * A seat's name is drawn at `SEAT_NAME_PX` inside its table, and the table is
 * drawn to scale (`tableScale` = real footprint × px-per-metre ÷ the table's
 * drawn box), so on screen a name is `SEAT_NAME_PX × zoom × tableScale`. The old
 * fixed cap (2.6) left a name at ~5 px on a 390 px phone — the to-scale table is
 * a quarter of its drawn size there — while the same cap gave ~11 px at 820 px.
 * So the cap is no longer one number: it is the zoom at which EVERY table's seat
 * names reach `SEAT_NAME_PX_AT_MAX_ZOOM` (body size) on this canvas, never below
 * the old cap and never past a sane ceiling. Only the couple's 2D plan reads this;
 * the 3D plan and the guest's "your seat" view keep their own.
 */
export const SEAT_NAME_PX = 9;
export const SEAT_NAME_PX_AT_MAX_ZOOM = 13.5;
/** The old fixed cap — the floor of the new one, and still the ceiling of Fit (the opening frame is unchanged). */
export const PLAN_ZOOM_MAX_FLOOR = 2.6;
export const PLAN_ZOOM_MAX_CEILING = 24;

/** `nameScales`: each table's on-screen scale at zoom 1 (its `tableScale` with chairs drawn). */
export function planMaxZoom(nameScales: readonly number[]): number {
  let need = PLAN_ZOOM_MAX_FLOOR;
  for (const s of nameScales) {
    if (s > 0 && Number.isFinite(s)) need = Math.max(need, SEAT_NAME_PX_AT_MAX_ZOOM / (SEAT_NAME_PX * s));
  }
  return Math.min(PLAN_ZOOM_MAX_CEILING, need);
}

export type MoveTarget = { id: string; label: string; free: number; current: boolean };

/**
 * "Move Ana to…" — ONE Table ▾. Only units with room for the guest AND the +1s
 * who move with them are listed (owner: "Only tables with room are listed"),
 * plus the table they sit at now (so the list says where they are). Linked
 * tables are one row (their combined name and summed free chairs).
 */
export function moveTargets(
  units: ReadonlyArray<{ id: string; label: string; free: number; tableIds: readonly string[] }>,
  opts: { currentTableId: string | null; party: number },
): MoveTarget[] {
  return units
    .map((u) => ({
      id: u.id,
      label: u.label,
      free: u.free,
      current: opts.currentTableId !== null && u.tableIds.includes(opts.currentTableId),
    }))
    .filter((u) => u.current || u.free >= Math.max(1, opts.party));
}

/**
 * 🔢 THE EMPTY FLOOR'S "BUILD MY SEATING DRAFT" STEP SAYS THE SAME COUNT AS THE TOP ROW (RW-304b, 14 Nov 2026 — live:
 * the step read "Seat your 4 guests" under a row that read "6 unseated"). Both numbers were true and counted different
 * people: the row's Unseated is everyone coming without a seat — the couple too — and the draft (`computeAutoSeat`)
 * seats everyone coming EXCEPT the couple's own roles (`roleSet.coupleRoles`), who choose their own table. So the step
 * counts what the draft will seat, and when that differs from the row it says the row's number and why — never two
 * bare numbers for one room. Counted from the same guests and the same couple rule the seater uses, never typed.
 */
export function starterDraftHint(input: {
  /** Every guest of the plan (the editor's own list). */
  guests: readonly { rsvp_status: string | null; role: string; seated_table_id: string | null }[];
  /** The event type's couple roles — the ones the draft leaves for the couple to seat (`RoleSet.coupleRoles`). */
  coupleRoles: ReadonlySet<string>;
}): { draftable: number; unseated: number; hint: string } {
  const coming = input.guests.filter((g) => g.rsvp_status !== 'declined' && !g.seated_table_id);
  const draftable = coming.filter((g) => !input.coupleRoles.has(g.role)).length;
  const unseated = coming.length;
  if (draftable === 0) return { draftable, unseated, hint: unseated > 0 ? 'Add more guests first. This seats everyone but the hosts.' : 'Add guests first' };
  const plural = draftable === 1 ? 'guest' : 'guests';
  if (draftable === unseated) return { draftable, unseated, hint: `Seat your ${formatCount(draftable)} ${plural} by role` };
  return {
    draftable,
    unseated,
    hint: `Seat ${formatCount(draftable)} of your ${formatCount(unseated)} unseated by role — you two pick your own table`,
  };
}
