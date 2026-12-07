/**
 * 📐 READ A FLOOR PLAN: the pure half (owner 5 Dec 2026, "Approve as drawn"; DECISION_LOG 2026-12-05
 * "VENUES READ A FLOOR PLAN INTO SPACES"; drawing specs `prototypes/venue_blueprint_upload_2026-12-05/index.html` +
 * `PLAN.md`).
 *
 * A venue uploads the plan it already has; the model reads halls, sizes, doors, airwalls and fixed things; the venue
 * checks each one on "Here is what we read"; only then are the halls made in Spaces (`op: 'addFromPlan'`).
 *
 * This file holds everything that can be checked without a network: the prompt, the parser (drops anything malformed,
 * clamps sizes to the 500 m ceiling, snaps doors to left · middle · right), the door-clash finder, the one-length scale
 * maths, the readiness rule, and the honest words for every state.
 *
 * 🔒 A SIZE THAT COULD NOT BE READ IS NEVER GUESSED. It stays null with `from: 'none'` until the venue gives one length
 * it knows (`applyOneLength`) or types it; `readyToAdd` refuses while any hall that is switched on has no size.
 *
 * Pure: no React, no database, no SDK. 🔒 lib/floor-plan-read.test.ts
 */
import { PLAN_MAX_SIDE_M, atToAlong } from '@/lib/seat-plan-engine';
import { isAlong, isDoorKind, isWall, type Along, type DoorKind, type Wall } from '@/lib/space-tables';

/* ── Types ───────────────────────────────────────────────────────────────────────────────────────────────────── */

/** Where a size came from, shown beside it: Written · From the scale bar · From your length · You typed it. */
export type SizeFrom = 'written' | 'scale' | 'length' | 'typed' | 'none';
export const SIZE_FROM_WORDS: Record<SizeFrom, string> = {
  written: 'Written',
  scale: 'From the scale bar',
  length: 'From your length',
  typed: 'You typed it',
  none: 'No size',
};

/** A rectangle in the plan's own units (any unit), page orientation with the entrance side at the bottom. */
export type PlanBox = { x: number; y: number; w: number; h: number };

export type FixedKind = 'pillar' | 'stage' | 'bar';
export const FIXED_WORDS: Record<FixedKind, string> = { pillar: 'Pillar', stage: 'Stage', bar: 'Built-in bar' };
export function isFixedKind(v: unknown): v is FixedKind {
  return v === 'pillar' || v === 'stage' || v === 'bar';
}
/** A fixed thing in a hall: kept in `space_details.fixed` (lib/spaces.ts `cleanDetails`). Sizes in metres or unknown. */
export type FixedThing = {
  kind: FixedKind;
  widthM: number | null;
  lengthM: number | null;
  wall: Wall | null;
  from: SizeFrom;
  keep: boolean;
  /** Where it stands on the plan (its centre, in the plan's units), when the model could place it: drawn only. */
  at?: { x: number; y: number } | null;
};

/** One hall (or, with `area: true`, a foyer / pre-function / corridor) as read. */
export type ReadHall = {
  /** The name the venue will save (starts as the written one in title case). */
  name: string;
  /** The name exactly as written on the plan ("QUEZON 1"). */
  written: string;
  box: PlanBox | null;
  widthM: number | null;
  lengthM: number | null;
  from: SizeFrom;
  /** A foyer, pre-function or corridor: read, shown, off by default (owner's answer 6). */
  area: boolean;
  /** The Add switch. Halls start on; areas start off. */
  add: boolean;
  /** "Connects to": ONE other hall (index), saved both ways (owner's answer 2). */
  connectsTo: number | null;
  fixed: FixedThing[];
};

/** One door as read, on a hall (index), snapped to one of three places on a wall (owner's answer 4). */
export type ReadDoor = {
  /** The number drawn on the plan (1, 2, 3 …), stable while the venue edits. */
  no: number;
  hall: number;
  kind: DoorKind;
  wall: Wall;
  along: Along;
  /** "Into the foyer" · "Service corridor" — the model's few words, shown under the door. */
  into: string;
  /** "Not a door" in the door's menu switches it off. */
  keep: boolean;
};

export type FloorPlanRead = {
  halls: ReadHall[];
  doors: ReadDoor[];
  /** Halls that share an airwall, as groups of hall indices — offered as joined ("1 + 2 + 3 can be booked joined"). */
  joined: number[][];
  /** The joined groups (indices into `joined`) the venue switched off: no "Sell them joined" for them. */
  joinedOff: number[];
  /** Lines the model drew as airwalls, in plan units: the review draws them dashed. */
  airwalls: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Plain sentences about what could not be read ("The scale bar is cut off"). */
  notRead: string[];
};

/** What a read can answer. Every state is drawn honestly: a failure never renders as an empty review. */
export type PlanReadOutcome =
  | { status: 'read'; read: FloorPlanRead; fileName: string }
  | { status: 'failed'; fileName: string }
  | { status: 'empty'; fileName: string }
  | { status: 'refused'; reason: 'too_big' | 'not_plan' | 'cad' };

/* ── Limits ──────────────────────────────────────────────────────────────────────────────────────────────────── */

/** The hall size ceiling, the same as `vendor_schedule_pools_space_size_check` (PLAN_MAX_SIDE_M). */
export const MAX_SIDE = PLAN_MAX_SIDE_M;
/** A plan names at most this many halls and areas; past it the rest are dropped (a ballroom floor, not a city). */
export const MAX_HALLS = 12;
export const MAX_DOORS = 40;
export const MAX_FIXED_PER_HALL = 12;
const MAX_NAME = 80;
const MAX_INTO = 40;
const MAX_NOTES = 6;

/* ── The words (the drawing's own) ───────────────────────────────────────────────────────────────────────────── */

/** The line under "Here is what we read" (drawing 3a · 4a · 4b): the file, then where the review stands. */
export function reviewLine(fileName: string, askedLength: boolean, workedFrom: number | null): string {
  const where = askedLength ? (workedFrom !== null ? 'sizes from your length' : 'halls and doors found') : 'check each hall, nothing is saved yet';
  return `${fileName} · ${where}`;
}

export const PLAN_WORDS = {
  sheetTitle: 'Read a floor plan',
  sheetLine: 'We read it. You check it. Then we add the halls.',
  dropTitle: 'The plan you already have',
  dropLine: 'PDF, JPG, PNG, or a photo of the printed plan',
  cadTitle: 'From CAD (DXF, DWG)?',
  cadLine: 'Save it as a PDF first, then upload that.',
  bestTitle: 'Best results',
  bestLine: 'One floor per page, sizes written on it.',
  fileTitle: 'Your file',
  fileLine: 'Kept private in your shop’s files.',
  byHandInstead: 'Add halls by hand instead',
  byHand: 'Add halls by hand',
  reading: 'Reading your plan',
  stop: 'Stop reading',
  reviewTitle: 'Here is what we read',
  reviewLine: 'Check each hall. Nothing is saved yet.',
  hallLine: 'Read from your plan. Fix anything.',
  readAgain: 'Read it again',
  addThese: 'Add these halls',
  tryAgain: 'Try again',
  failedTitle: 'We couldn’t read this plan just now.',
  failedLine: 'Your file is saved. Nothing was added.',
  emptyLine: 'We didn’t find any halls on this page.',
  tryAnother: 'Try another file',
  tooBig: 'The file is too big. Save a smaller PDF.',
  notPlan: 'Only PDF, JPG, PNG or a photo is read.',
  cad: 'Save it as a PDF from your CAD program, then upload that.',
  noSizesTitle: 'We couldn’t read the sizes.',
  noSizesLine: 'Tell us one length. We work out the rest.',
  oneLength: 'One length you know',
  whichWall: 'Which wall',
  whichWallLine: 'Any wall you have measured',
  itsLength: 'Its length',
  itsLengthLine: 'In metres',
  waiting: 'Sizes: waiting for one length',
  needSize: 'Each hall needs a size, or switch it off.',
  needOne: 'Switch on at least one hall.',
  needClash: 'Two doors share one place. Move one.',
  sellJoined: 'Sell them joined',
  seatedLater: 'Seated and standing',
  seatedLaterLine: 'Not on the plan. Add them per hall.',
} as const;

/** "Sizes worked out from 14 m." */
export function workedOutWords(metres: number): string {
  return `Sizes worked out from ${trimNum(metres)} m.`;
}

/** The plain line for a refused or failed read (the drawing's "Other answers we can give"). */
export function outcomeWords(o: Exclude<PlanReadOutcome, { status: 'read' }>): string {
  if (o.status === 'failed') return PLAN_WORDS.failedTitle;
  if (o.status === 'empty') return PLAN_WORDS.emptyLine;
  if (o.reason === 'too_big') return PLAN_WORDS.tooBig;
  if (o.reason === 'cad') return PLAN_WORDS.cad;
  return PLAN_WORDS.notPlan;
}

/* ── The file: CAD is refused by its bytes, never its name ───────────────────────────────────────────────────── */

/** DWG and DXF, told apart from the bytes (owner's answer 1: refused in V1 with the "save it as a PDF" line). */
export function sniffCad(bytes: Uint8Array): 'dwg' | 'dxf' | null {
  if (bytes.length < 6) return null;
  const head = String.fromCharCode(...bytes.subarray(0, Math.min(256, bytes.length)));
  // DWG files open with their version stamp: AC1012 … AC1032.
  if (/^AC10\d\d/.test(head)) return 'dwg';
  // ASCII DXF: group code 0 then SECTION, maybe after blank lines. (Binary DXF opens with its own sentinel.)
  if (/^\s*0\s*\r?\n\s*SECTION/.test(head) || head.startsWith('AutoCAD Binary DXF')) return 'dxf';
  return null;
}

/** The storage folder a plan is kept in, private, per shop (owner's answer 5). */
export function floorPlanFolder(shopId: string): string {
  return `supplier-files/${shopId}/floor-plans`;
}

/* ── The prompt ──────────────────────────────────────────────────────────────────────────────────────────────── */

export const FLOOR_PLAN_PROMPT = `You are reading a venue's floor plan (a hotel ballroom, function rooms, an events place).
Reply with ONE JSON object and nothing else, in this shape:
{
  "halls": [{ "name": "QUEZON 1", "box": { "x": 0, "y": 0, "w": 14, "h": 24 }, "widthM": 14, "lengthM": 24, "sizeFrom": "written" }],
  "areas": [{ "name": "FOYER", "box": { "x": 0, "y": 24, "w": 42, "h": 6 }, "widthM": 42, "lengthM": 6, "sizeFrom": "written" }],
  "airwalls": [{ "between": [0, 1], "x1": 14, "y1": 0, "x2": 14, "y2": 24 }],
  "doors": [{ "hall": 0, "wall": "front", "at": 0.2, "kind": "main", "into": "the foyer" }],
  "fixed": [{ "hall": 1, "kind": "stage", "x": 21, "y": 1, "widthM": 8, "lengthM": 3, "wall": "back", "sizeFrom": "written" }],
  "notRead": ["The scale bar is cut off"]
}
Rules:
- Turn the plan in your head so the side people walk in from (the foyer, lobby or main entrance) is at the BOTTOM. Give every box in that turned view, in the plan's own units, x to the right, y downwards.
- "halls": rooms that are booked for events. A room split by movable partitions (airwalls) is several halls, one per part, named as written.
- "areas": a foyer, pre-function area, lobby or corridor. Not a hall.
- "widthM" is the size left to right, "lengthM" the size front to back, in metres. Convert feet to metres.
- "sizeFrom": "written" when a dimension is printed on the plan, "scale" when you measured it with a scale bar, "none" when neither is there. With "none", put null in widthM and lengthM. NEVER estimate a size you cannot read.
- "airwalls": dashed or partition lines between two halls; "between" holds the two hall indices.
- "doors": "hall" is a hall index. "wall" is front (bottom), back (top), left or right of THAT hall. "at" is where along the wall, 0 to 1, left to right on the front and back walls, top to bottom on the side walls. "kind" is "main" for a door into the foyer, lobby or outside, "service" for a door to a back corridor, kitchen or pantry. "into" is a few words.
- "fixed": pillars, a built-in stage, a built-in bar. "hall" is a hall index, or null when it stands in an area. "x" and "y" are its centre in the same units as the boxes.
- "notRead": short plain sentences about anything you could not read. Empty when everything was clear.
- If the page is not a floor plan, reply {"halls": [], "areas": [], "airwalls": [], "doors": [], "fixed": [], "notRead": ["This is not a floor plan."]}.`;

/* ── The parser ──────────────────────────────────────────────────────────────────────────────────────────────── */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
function trimNum(n: number): string {
  return String(Math.round(n * 10) / 10);
}
/** A size in metres the database accepts (0 < m ≤ 500), rounded to 10 cm; anything else is unknown. */
export function cleanMetres(v: unknown): number | null {
  const n = num(v);
  if (n === null || n <= 0) return null;
  return Math.min(MAX_SIDE, Math.round(n * 10) / 10);
}
function cleanBox(v: unknown): PlanBox | null {
  if (!isObj(v)) return null;
  const x = num(v.x);
  const y = num(v.y);
  const w = num(v.w);
  const h = num(v.h);
  if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}
function words(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}
/** "QUEZON 1" → "Quezon 1"; already mixed-case names are kept as written. */
export function nameFromWritten(written: string): string {
  const t = written.trim().replace(/\s+/g, ' ');
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}
function sizeFromOf(v: unknown, w: number | null, l: number | null): SizeFrom {
  if (w === null || l === null) return 'none';
  return v === 'scale' ? 'scale' : 'written';
}

/** The first `{ … }` in the model's answer, parsed; null when there is none or it does not parse. */
function firstJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * The model's answer → a review. Null when the answer is not the JSON asked for (the read FAILED, never "nothing
 * found"). Anything malformed inside it is dropped one item at a time, never guessed.
 */
export function parseFloorPlanJson(text: string): FloorPlanRead | null {
  const raw = firstJson(text);
  if (!isObj(raw)) return null;
  const halls: ReadHall[] = [];
  const hallIndex = new Map<number, number>(); // model's hall index → ours
  const take = (list: unknown, area: boolean) => {
    if (!Array.isArray(list)) return;
    list.forEach((h, i) => {
      if (!isObj(h) || halls.length >= MAX_HALLS) return;
      const written = words(h.name, MAX_NAME);
      if (!written) return;
      const widthM = cleanMetres(h.widthM);
      const lengthM = cleanMetres(h.lengthM);
      // Half a size is no size: both or neither (the shipped sheet's rule, `parseRoomSize`).
      const both = widthM !== null && lengthM !== null;
      if (!area) hallIndex.set(i, halls.length);
      halls.push({
        name: nameFromWritten(written),
        written,
        box: cleanBox(h.box),
        widthM: both ? widthM : null,
        lengthM: both ? lengthM : null,
        from: sizeFromOf(h.sizeFrom, both ? widthM : null, both ? lengthM : null),
        area,
        add: !area,
        connectsTo: null,
        fixed: [],
      });
    });
  };
  take(raw.halls, false);
  take(raw.areas, true);

  // Fixed things: on the hall the model names, or (hall null) on the area its centre stands in — an area's are drawn on
  // the plan and kept only if the area is added as a space.
  if (Array.isArray(raw.fixed)) {
    for (const f of raw.fixed) {
      if (!isObj(f) || !isFixedKind(f.kind)) continue;
      const x = num(f.x);
      const y = num(f.y);
      const point = x !== null && y !== null && Math.abs(x) < 1e6 && Math.abs(y) < 1e6 ? { x, y } : null;
      const at = num(f.hall);
      let ours = at === null ? undefined : hallIndex.get(at);
      if (ours === undefined && at === null && point) {
        const k = halls.findIndex((h) => h.area && h.box && point.x >= h.box.x && point.x <= h.box.x + h.box.w && point.y >= h.box.y && point.y <= h.box.y + h.box.h);
        if (k >= 0) ours = k;
      }
      if (ours === undefined) continue;
      const hall = halls[ours]!;
      if (hall.fixed.length >= MAX_FIXED_PER_HALL) continue;
      const w = cleanMetres(f.widthM);
      const l = cleanMetres(f.lengthM);
      const both = w !== null && l !== null;
      hall.fixed.push({
        kind: f.kind,
        widthM: both ? w : null,
        lengthM: both ? l : null,
        wall: isWall(f.wall) ? f.wall : null,
        from: both ? (f.sizeFrom === 'scale' ? 'scale' : 'written') : 'none',
        keep: true,
        at: point,
      });
    }
  }

  const doors: ReadDoor[] = [];
  if (Array.isArray(raw.doors)) {
    for (const d of raw.doors) {
      if (!isObj(d) || doors.length >= MAX_DOORS) continue;
      const at = num(d.hall);
      const ours = at === null ? undefined : hallIndex.get(at);
      // 🔒 A door with no wall (or no hall) is never saved silently: it is dropped and the venue adds it by hand.
      if (ours === undefined || !isWall(d.wall)) continue;
      const pos = num(d.at);
      doors.push({
        no: doors.length + 1,
        hall: ours,
        kind: isDoorKind(d.kind) ? d.kind : 'main',
        wall: d.wall,
        along: snapAlong(pos),
        into: words(d.into, MAX_INTO),
        keep: true,
      });
    }
  }

  // Airwalls → joined groups (halls that share one are offered as joined) and a first "Connects to" for each pair.
  const pairs: Array<[number, number]> = [];
  const airwalls: FloorPlanRead['airwalls'] = [];
  if (Array.isArray(raw.airwalls)) {
    for (const a of raw.airwalls) {
      if (!isObj(a)) continue;
      const between = Array.isArray(a.between) ? a.between.map(num) : [];
      const i = between[0] == null ? undefined : hallIndex.get(between[0]);
      const j = between[1] == null ? undefined : hallIndex.get(between[1]);
      if (i !== undefined && j !== undefined && i !== j) pairs.push([i, j]);
      const x1 = num(a.x1), y1 = num(a.y1), x2 = num(a.x2), y2 = num(a.y2);
      if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) airwalls.push({ x1, y1, x2, y2 });
    }
  }
  const joined = joinedGroups(halls.length, pairs);
  let withPartners = halls;
  for (const [i, j] of pairs) {
    if (withPartners[i]!.connectsTo === null && withPartners[j]!.connectsTo === null) withPartners = setPartner(withPartners, i, j);
  }

  const notRead = Array.isArray(raw.notRead) ? raw.notRead.map((n) => words(n, 160)).filter(Boolean).slice(0, MAX_NOTES) : [];
  return { halls: withPartners, doors, joined, joinedOff: [], airwalls, notRead };
}

/** A point along a wall (0–1, or 0–100) → one of the three places the storage keeps (`vendor_unit_doors.along`). */
export function snapAlong(pos: number | null): Along {
  if (pos === null || !Number.isFinite(pos)) return 'middle';
  const pct = pos <= 1 ? pos * 100 : pos;
  return atToAlong(Math.max(0, Math.min(100, pct)));
}

/** Groups of halls joined by airwalls (each group has two or more halls), in hall order. */
export function joinedGroups(count: number, pairs: ReadonlyArray<readonly [number, number]>): number[][] {
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (const [a, b] of pairs) {
    if (a < 0 || b < 0 || a >= count || b >= count) continue;
    parent[find(a)] = find(b);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  }
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => a[0]! - b[0]!);
}

/* ── Edits on the review (pure, so the screen and the tests agree) ───────────────────────────────────────────── */

/**
 * "Connects to" holds ONE hall, saved both ways (owner's answer 2): pointing `i` at `j` makes `j` point back, and
 * whoever pointed at either of them before lets go — the same rule as the shipped `connectBothWays`.
 */
export function setPartner(halls: readonly ReadHall[], i: number, j: number | null): ReadHall[] {
  if (j === i) j = null;
  return halls.map((h, k) => {
    if (k === i) return { ...h, connectsTo: j };
    if (j !== null && k === j) return { ...h, connectsTo: i };
    if (h.connectsTo === i || (j !== null && h.connectsTo === j)) return { ...h, connectsTo: null };
    return h;
  });
}

/** Two kept doors of one hall in one place on one wall. */
export type DoorClash = { hall: number; wall: Wall; along: Along; doors: number[] };

/** Every place two or more doors share (owner's answer 4: three places per wall; a clash is shown to fix). */
export function doorClashes(doors: readonly ReadDoor[], halls?: readonly ReadHall[]): DoorClash[] {
  const at = new Map<string, DoorClash>();
  for (const d of doors) {
    if (!d.keep) continue;
    if (halls && halls[d.hall] && !halls[d.hall]!.add) continue;
    const k = `${d.hall}|${d.wall}|${d.along}`;
    const c = at.get(k) ?? { hall: d.hall, wall: d.wall, along: d.along, doors: [] };
    c.doors.push(d.no);
    at.set(k, c);
  }
  return [...at.values()].filter((c) => c.doors.length > 1);
}

const COUNT_WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
/** "Two doors share the left of the front wall." */
export function clashWords(c: DoorClash): string {
  const n = COUNT_WORDS[c.doors.length] ?? String(c.doors.length);
  return `${n} doors share the ${c.along} of the ${c.wall} wall.`;
}

/** "Front · same place as Door 4" for the second (and later) door of a clash; null when the door is clear. */
export function clashLineFor(door: ReadDoor, clashes: readonly DoorClash[]): string | null {
  const c = clashes.find((x) => x.hall === door.hall && x.wall === door.wall && x.along === door.along && x.doors.includes(door.no));
  if (!c || c.doors[0] === door.no) return null;
  return `${cap(door.wall)} · same place as Door ${c.doors[0]}`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ── One length you know ─────────────────────────────────────────────────────────────────────────────────────── */

/** A wall the venue may have measured, and its length in plan units. */
export type LengthChoice = { key: string; label: string; units: number; hall: number | null };

/** The "Which wall" choices: the front and the side of each hall with a box, then the whole front of each joined group. */
export function lengthChoices(read: FloorPlanRead): LengthChoice[] {
  const out: LengthChoice[] = [];
  read.halls.forEach((h, i) => {
    if (!h.box || h.area) return;
    out.push({ key: `front:${i}`, label: `Front of ${h.name}`, units: h.box.w, hall: i });
    out.push({ key: `side:${i}`, label: `Side of ${h.name}`, units: h.box.h, hall: i });
  });
  read.joined.forEach((g, gi) => {
    const boxes = g.map((i) => read.halls[i]?.box).filter((b): b is PlanBox => !!b);
    if (boxes.length < 2) return;
    const left = Math.min(...boxes.map((b) => b.x));
    const right = Math.max(...boxes.map((b) => b.x + b.w));
    out.push({ key: `whole:${gi}`, label: `Whole front, ${g.map((i) => hallNumber(read.halls[i]!.name, i)).join(' to ').replace(/ to .* to /, ' to ')}`, units: right - left, hall: null });
  });
  return out;
}
/** "Quezon 3" → "3" for the whole-front words; a name with no number keeps its place in the list. */
function hallNumber(name: string, i: number): string {
  const m = name.match(/(\d+)\s*$/);
  return m ? m[1]! : String(i + 1);
}

/** The venue's typed metres, read honestly: a number in (0, 500], or null. Commas are decimal points. */
export function parseMetres(typed: string): number | null {
  const t = typed.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return cleanMetres(Number(t));
}

/**
 * ONE known length → every unknown size, by one scale (metres per plan unit). Sizes already read from the plan are kept;
 * every size this works out says "From your length", and the hall whose wall was typed says "You typed it". Returns the
 * read unchanged when the choice or the length is not usable — nothing is ever guessed.
 */
export function applyOneLength(read: FloorPlanRead, choiceKey: string, metres: number | null): FloorPlanRead {
  const choice = lengthChoices(read).find((c) => c.key === choiceKey);
  if (!choice || metres === null || !(choice.units > 0)) return read;
  const scale = metres / choice.units;
  const halls = read.halls.map((h, i) => {
    if (!h.box || (h.from !== 'none' && h.from !== 'length' && h.from !== 'typed')) return h;
    const w = cleanMetres(h.box.w * scale);
    const l = cleanMetres(h.box.h * scale);
    if (w === null || l === null) return h;
    return { ...h, widthM: w, lengthM: l, from: (choice.hall === i ? 'typed' : 'length') as SizeFrom };
  });
  return { ...read, halls };
}

/** True when the plan was read but no hall (switched on or not) has a size: the review opens on "One length you know". */
export function needsOneLength(read: FloorPlanRead): boolean {
  return read.halls.some((h) => !h.area && h.widthM === null);
}

/* ── Ready to add ────────────────────────────────────────────────────────────────────────────────────────────── */

export type Readiness = { ok: true; count: number } | { ok: false; why: string };

/** Add these halls stays off, with its reason under it, until every hall switched on has a size and no doors clash. */
export function readyToAdd(read: FloorPlanRead): Readiness {
  const on = read.halls.filter((h) => h.add);
  if (on.length === 0) return { ok: false, why: PLAN_WORDS.needOne };
  if (on.some((h) => h.widthM === null || h.lengthM === null)) return { ok: false, why: PLAN_WORDS.needSize };
  if (doorClashes(read.doors, read.halls).length > 0) return { ok: false, why: PLAN_WORDS.needClash };
  return { ok: true, count: on.length };
}

/* ── Lines on the review ─────────────────────────────────────────────────────────────────────────────────────── */

/** "14 × 24 m" or "? × ? m". */
export function sizeShort(h: Pick<ReadHall, 'widthM' | 'lengthM'>): string {
  return h.widthM !== null && h.lengthM !== null ? `${trimNum(h.widthM)} × ${trimNum(h.lengthM)} m` : '? × ? m';
}
/** "336 sqm" or ''. */
export function sqmWords(h: Pick<ReadHall, 'widthM' | 'lengthM'>): string {
  return h.widthM !== null && h.lengthM !== null ? `${Math.round(h.widthM * h.lengthM)} sqm` : '';
}

/** "2 Main · 1 Service" · "1 Main · Stage" — a hall row's tail, after its size. */
export function hallTail(read: FloorPlanRead, i: number): string {
  const mine = read.doors.filter((d) => d.hall === i && d.keep);
  const main = mine.filter((d) => d.kind === 'main').length;
  const service = mine.filter((d) => d.kind === 'service').length;
  const parts: string[] = [];
  if (main) parts.push(`${main} Main`);
  if (service) parts.push(`${service} Service`);
  const fixed = read.halls[i]?.fixed.filter((f) => f.keep) ?? [];
  const kinds = [...new Set(fixed.map((f) => f.kind))];
  for (const k of kinds) {
    const n = fixed.filter((f) => f.kind === k).length;
    parts.push(n > 1 ? `${n} ${FIXED_WORDS[k].toLowerCase()}s` : FIXED_WORDS[k]);
  }
  return parts.join(' · ');
}

/** Several names said once, as the drawing's 4a row does: "Quezon 1 · 2 · 3" when they share a first word, else each. */
export function namesShort(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  const head = names[0]!.replace(/\s+\S+$/, '');
  const same = head !== names[0] && names.every((n) => n.startsWith(`${head} `) && !n.slice(head.length + 1).includes(' '));
  return same ? `${head} ${names.map((n) => n.slice(head.length + 1)).join(' · ')}` : names.join(' · ');
}

/** "1 + 2 + 3 can be booked joined". */
export function joinedWords(read: FloorPlanRead, group: readonly number[]): string {
  return `${group.map((i) => hallNumber(read.halls[i]!.name, i)).join(' + ')} can be booked joined`;
}
/** "Quezon 1 + 2 + 3" — the card's Uses line. */
export function joinedNames(names: readonly string[]): string {
  if (names.length === 0) return '';
  const first = names[0]!;
  const stem = first.replace(/\s*\d+\s*$/, '');
  const same = stem !== first && names.every((n) => n.replace(/\s*\d+\s*$/, '') === stem && /\d+\s*$/.test(n));
  return same ? `${first} + ${names.slice(1).map((n) => n.match(/(\d+)\s*$/)![1]).join(' + ')}` : names.join(' + ');
}

/* ── The save: what `op: 'addFromPlan'` takes, checked again on the server ───────────────────────────────────── */

export type PlanSaveHall = {
  name: string;
  widthM: number;
  lengthM: number;
  /** Index into this same list (after the switched-off halls are dropped), or null. */
  connectsTo: number | null;
  doors: Array<{ kind: DoorKind; wall: Wall; along: Along }>;
  fixed: Array<{ kind: FixedKind; w?: number; l?: number; wall?: Wall }>;
};
export type PlanSave = { halls: PlanSaveHall[]; joined: number[][] };

/** The review → the save: only halls switched on, only doors kept, partners re-pointed at the new list. */
export function toPlanSave(read: FloorPlanRead): PlanSave {
  const kept = read.halls.map((h, i) => [h, i] as const).filter(([h]) => h.add);
  const newIndex = new Map(kept.map(([, i], k) => [i, k]));
  const halls = kept.map(([h, i]) => ({
    name: h.name.trim().replace(/\s+/g, ' '),
    widthM: h.widthM ?? 0,
    lengthM: h.lengthM ?? 0,
    connectsTo: h.connectsTo === null ? null : newIndex.get(h.connectsTo) ?? null,
    doors: read.doors.filter((d) => d.hall === i && d.keep).map((d) => ({ kind: d.kind, wall: d.wall, along: d.along })),
    fixed: h.fixed
      .filter((f) => f.keep)
      .map((f) => ({ kind: f.kind, ...(f.widthM !== null ? { w: f.widthM } : {}), ...(f.lengthM !== null ? { l: f.lengthM } : {}), ...(f.wall ? { wall: f.wall } : {}) })),
  }));
  const joined = read.joined.filter((_, gi) => !read.joinedOff.includes(gi)).map((g) => g.map((i) => newIndex.get(i)).filter((k): k is number => k !== undefined)).filter((g) => g.length > 1);
  return { halls, joined };
}

/**
 * The server's check of a save (never trust the phone): names, sizes in range, doors on real walls, partners inside the
 * list and mutual. Refused whole, in words, before anything is written.
 */
export function cleanPlanSave(raw: unknown): { ok: true; save: PlanSave } | { ok: false; error: string } {
  if (!isObj(raw) || !Array.isArray(raw.halls)) return { ok: false, error: 'Nothing to add. Read the plan again.' };
  const list = raw.halls;
  if (list.length === 0) return { ok: false, error: PLAN_WORDS.needOne };
  if (list.length > MAX_HALLS) return { ok: false, error: `Add up to ${MAX_HALLS} halls at once.` };
  const halls: PlanSaveHall[] = [];
  for (const h of list) {
    if (!isObj(h)) return { ok: false, error: 'A hall could not be read. Read the plan again.' };
    const name = words(h.name, MAX_NAME + 1);
    if (!name) return { ok: false, error: 'Each hall needs a name.' };
    if (name.length > MAX_NAME) return { ok: false, error: `Keep each name under ${MAX_NAME} letters.` };
    const widthM = cleanMetres(h.widthM);
    const lengthM = cleanMetres(h.lengthM);
    if (widthM === null || lengthM === null) return { ok: false, error: PLAN_WORDS.needSize };
    const doorsRaw = Array.isArray(h.doors) ? h.doors : [];
    if (doorsRaw.length > MAX_DOORS) return { ok: false, error: 'Too many doors on one hall.' };
    const doors: PlanSaveHall['doors'] = [];
    for (const d of doorsRaw) {
      if (!isObj(d) || !isDoorKind(d.kind) || !isWall(d.wall) || !isAlong(d.along)) return { ok: false, error: 'Pick the door, its wall and where along it.' };
      doors.push({ kind: d.kind, wall: d.wall, along: d.along });
    }
    const places = doors.map((d) => `${d.wall}|${d.along}`);
    if (new Set(places).size !== places.length) return { ok: false, error: PLAN_WORDS.needClash };
    const fixedRaw = Array.isArray(h.fixed) ? h.fixed.slice(0, MAX_FIXED_PER_HALL) : [];
    const fixed: PlanSaveHall['fixed'] = [];
    for (const f of fixedRaw) {
      if (!isObj(f) || !isFixedKind(f.kind)) continue;
      const w = cleanMetres(f.w);
      const l = cleanMetres(f.l);
      fixed.push({ kind: f.kind, ...(w !== null ? { w } : {}), ...(l !== null ? { l } : {}), ...(isWall(f.wall) ? { wall: f.wall } : {}) });
    }
    const c = num(h.connectsTo);
    halls.push({ name, widthM, lengthM, connectsTo: c !== null && Number.isInteger(c) ? c : null, doors, fixed });
  }
  const names = halls.map((h) => h.name.toLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, error: 'Two of those names are the same.' };
  for (let i = 0; i < halls.length; i++) {
    const j = halls[i]!.connectsTo;
    if (j === null) continue;
    if (j < 0 || j >= halls.length || j === i || halls[j]!.connectsTo !== i) return { ok: false, error: 'A hall connects to one other hall, both ways.' };
  }
  const joinedRaw = Array.isArray(raw.joined) ? raw.joined : [];
  const joined = joinedRaw
    .map((g) => (Array.isArray(g) ? [...new Set(g.map(num).filter((k): k is number => k !== null && Number.isInteger(k) && k >= 0 && k < halls.length))] : []))
    .filter((g) => g.length > 1);
  return { ok: true, save: { halls, joined } };
}

/** The pairs to connect, each once (i < j). */
export function partnerPairs(save: PlanSave): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  save.halls.forEach((h, i) => {
    if (h.connectsTo !== null && i < h.connectsTo) out.push([i, h.connectsTo]);
  });
  return out;
}

/* ── Drawing the plan back ───────────────────────────────────────────────────────────────────────────────────── */

export type DrawnPlan = {
  w: number;
  h: number;
  halls: Array<{ i: number; x: number; y: number; w: number; h: number; area: boolean; name: string; size: string; known: boolean }>;
  airwalls: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  doors: Array<{ no: number; x: number; y: number; kind: DoorKind; clash: boolean }>;
  /** Fixed things that can be placed: a pillar is a dot (x, y); a stage or bar a box against its wall. */
  fixed: Array<{ kind: FixedKind; x: number; y: number; w: number; h: number }>;
  /** "Back · service corridor": what every back door opens into, written above the plan (drawing 3a). */
  back: string | null;
};

/** The read's boxes fitted into a `w`-wide drawing (the review's plan), doors placed on their walls. */
export function drawPlan(read: FloorPlanRead, width = 324, pad = 16): DrawnPlan | null {
  const boxes = read.halls.map((h) => h.box).filter((b): b is PlanBox => !!b);
  if (boxes.length === 0) return null;
  const backInto = [...new Set(read.doors.filter((d) => d.keep && d.wall === 'back' && read.halls[d.hall]?.box).map((d) => d.into.trim().toLowerCase()))];
  const back = backInto.length === 1 && backInto[0] ? `Back · ${backInto[0]}` : null;
  const top = back ? 8 : 0;
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  const s = (width - pad * 2) / Math.max(1e-6, maxX - minX);
  const height = Math.max(80, Math.min(width * 1.2, (maxY - minY) * s + pad * 2)) + top;
  const sy = Math.min(s, (height - top - pad * 2) / Math.max(1e-6, maxY - minY));
  const X = (x: number) => pad + (x - minX) * s;
  const Y = (y: number) => top + pad + (y - minY) * sy;
  const clashes = doorClashes(read.doors, read.halls);
  const halls = read.halls.flatMap((h, i) =>
    h.box ? [{ i, x: X(h.box.x), y: Y(h.box.y), w: h.box.w * s, h: h.box.h * sy, area: h.area, name: h.written, size: sizeShort(h), known: h.widthM !== null }] : [],
  );
  const at = { left: 0.2, middle: 0.5, right: 0.8 } as const;
  const doors = read.doors.flatMap((d) => {
    const b = read.halls[d.hall]?.box;
    if (!b || !d.keep) return [];
    const f = at[d.along];
    const p =
      d.wall === 'front'
        ? { x: b.x + b.w * f, y: b.y + b.h }
        : d.wall === 'back'
          ? { x: b.x + b.w * f, y: b.y }
          : d.wall === 'left'
            ? { x: b.x, y: b.y + b.h * f }
            : { x: b.x + b.w, y: b.y + b.h * f };
    const clash = clashes.some((c) => c.doors.includes(d.no) && c.doors[0] !== d.no);
    return [{ no: d.no, x: X(p.x), y: Y(p.y), kind: d.kind, clash }];
  });
  const airwalls = read.airwalls.map((a) => ({ x1: X(a.x1), y1: Y(a.y1), x2: X(a.x2), y2: Y(a.y2) }));
  const fixed = read.halls.flatMap((h): DrawnPlan['fixed'] => {
    const b = h.box;
    if (!b) return [];
    // Plan units per metre, when the hall's size is known: a stage is drawn at its size; otherwise at a modest share.
    const per = h.widthM ? b.w / h.widthM : null;
    return h.fixed.flatMap((f): DrawnPlan['fixed'] => {
      if (!f.keep) return [];
      if (f.kind === 'pillar') return f.at ? [{ kind: f.kind, x: X(f.at.x), y: Y(f.at.y), w: 0, h: 0 }] : [];
      const along = f.wall === 'left' || f.wall === 'right' ? b.h : b.w;
      const across = f.wall === 'left' || f.wall === 'right' ? b.w : b.h;
      const len = Math.min(along * 0.8, per && f.widthM ? f.widthM * per : along * 0.55);
      const dep = Math.min(across * 0.3, per && f.lengthM ? f.lengthM * per : across * 0.1);
      const box =
        f.at && !f.wall
          ? { x: f.at.x - len / 2, y: f.at.y - dep / 2, w: len, h: dep }
          : f.wall === 'front'
            ? { x: b.x + (b.w - len) / 2, y: b.y + b.h - dep, w: len, h: dep }
            : f.wall === 'left'
              ? { x: b.x, y: b.y + (b.h - len) / 2, w: dep, h: len }
              : f.wall === 'right'
                ? { x: b.x + b.w - dep, y: b.y + (b.h - len) / 2, w: dep, h: len }
                : f.wall === 'back' || !f.at
                  ? { x: b.x + (b.w - len) / 2, y: b.y, w: len, h: dep }
                  : { x: f.at.x - len / 2, y: f.at.y - dep / 2, w: len, h: dep };
      // Inset a little from the wall, as the drawing does, so the wall line stays whole.
      return [{ kind: f.kind, x: X(box.x) + 2, y: Y(box.y) + 2, w: Math.max(4, box.w * s - 4), h: Math.max(4, box.h * sy - 4) }];
    });
  });
  return { w: width, h: Math.round(height), halls, airwalls, doors, fixed, back };
}
