import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { renderStyledUrlQrPng } from '@/lib/qr';
import type { QrLook } from '@/lib/qr-look';
import { lockupForEvent, drawLockupBadge } from '@/lib/lockup-pdf';
import { deriveMonogram } from '@/lib/monogram';
import { publicEventPath } from '@/lib/public-event-url';
import {
  M_PER_PX,
  boothPresenceLabel,
  defaultTablePosition,
  roomBoxM,
  rotatePoint,
  shapeHintFor,
  tableGeometry,
  parseSerpentineSides,
  type EventTableRow,
  type FloorBoothRow,
  type FloorPlanRow,
  type FloorSignRow,
  type SeatAssignmentRow,
} from '@/lib/seating';
import { partSizeOf } from '@/lib/seat-plan-part-size';
import {
  danceRaiseOf,
  doorCentreM,
  doorWidthM,
  floorPieceOf,
  relayJoinedSets,
  sectionBounds,
  serpentineSeatsOf,
  tunnelPlaceOf,
  venueRoomsOf,
  withUnitSeats,
  type HallSections,
  type PlanWall,
} from '@/lib/seat-plan-engine';
import { savedVenueParts } from '@/lib/venue-parts-3d';
import { seatPlanPrintModel, unitPlanName, unitPlanNames, type SeatPlanPrintGuest, type SeatPlanPrintUnit } from '@/lib/seat-plan-print';
import { seatPlanRoomName } from '@/lib/seat-plan-details';
import { formatCount } from '@/lib/format-number';
import { fitName } from '@/lib/print-name-fit';
import { PRINT_MIN_BODY_PT } from '@/lib/print-layout';
import { GUEST_NAMES_NOT_GIVEN, NAMES_NOT_SHOWN_CELL } from '@/lib/guest-names-not-given';

/**
 * lib/seating-pdf.ts — THE SEAT PLAN, PRINTED: ONE A3 LANDSCAPE PAGE.
 *
 * Owner 2026-10-01, DECISION_LOG "THE SEAT PLAN IS THE VENUE FLOOR PLAN — ON
 * THE PHONE, IN 3D AND ON PAPER" (*"when it prints, we need to show the
 * elements, the tables with chairs, the stage, and the rest."*) and the
 * approved frame 7 of prototypes/seat_plan_and_walking_order_2026-10-01
 * _fable.html. This REPLACES the A4 portrait export (a floor-plan page with
 * first names squeezed onto the chairs, then "Seating Arrangements" pages):
 *   LEFT  the room to scale, from the SAME positions the 2D editor and the 3D
 *         plan read — every placed element (stage, dance floor, entrance,
 *         service door, cocktail area, each booth, each sign), every table with
 *         its chairs (a filled chair = seated), its number and count; a linked
 *         unit carries ONE label ("1 + 2  20/20").
 *   RIGHT the legend — who sits where, ONE entry per unit, open seats shown —
 *         then the UNSEATED box. Names live here, not on the chairs: at A3 a
 *         chair is ~3 mm, too small to read.
 * WHAT is printed is decided in `lib/seat-plan-print.ts` (pure, tested); this
 * file only draws it. Two looks, the same page: "in your colours" (ink on
 * white, the couple's colour on the rules and eyebrows) and "blueprint".
 */

export type SeatingPdfMode = 'moodboard' | 'blueprint';

export type SeatingPdfGuest = SeatPlanPrintGuest;

export type SeatingPdfInput = {
  mode: SeatingPdfMode;
  appUrl: string;
  /** Event owner's account slug — encodes the Event Hub QR at /u/{ownerSlug}/{slug}
   *  when the cutover flag is ON; absent / OFF encodes the bare /{slug}. */
  ownerSlug?: string | null;
  event: {
    display_name: string;
    slug: string | null;
    event_date: string | null;
    /** A month or a year picked prints as such (lib/event-date-words.ts); not given = the day itself. */
    event_date_precision?: string | null;
    monogram_text: string | null;
    monogram_color: string | null;
    monogram_style?: string | null;
    monogram_font_key?: string | null;
    monogram_frame_key?: string | null;
    monogram_custom_svg?: string | null;
  };
  tables: EventTableRow[];
  assignments: SeatAssignmentRow[];
  guests: SeatingPdfGuest[];
  floorPlan: FloorPlanRow;
  booths: ReadonlyArray<Pick<FloorBoothRow, 'booth_id' | 'label' | 'x_pos' | 'y_pos' | 'event_vendor_id' | 'zone' | 'width_m' | 'length_m' | 'shape'> & { booth_type?: FloorBoothRow['booth_type'] }>;
  signs: ReadonlyArray<Pick<FloorSignRow, 'sign_id' | 'label' | 'x_pos' | 'y_pos' | 'width_m' | 'length_m'>>;
  /** The event type's couple roles — they are never listed as unseated. */
  coupleRoles: ReadonlySet<string>;
  palette: string[]; // the couple's colours (may be empty)
  logoPng: Uint8Array | null;
  /** The event's QR look (lib/qr-look.ts). Absent → the free look. */
  qrLook?: QrLook;
  /**
   * 🙈 Printed by a helper the hosts did not give the guest list (`guestNamesWithheld`, lib/guest-names-not-given.ts):
   * the room, every table and its chairs still print — the seat plan WAS given — but no name, no count of nobody
   * ("0/12", "0 seated", an "open seat" on every chair, an UNSEATED box) and one line saying why. Whatever `guests`
   * holds, none of it prints. Absent = the couple's sheet, exactly as before.
   */
  namesWithheld?: boolean;
};

// A3 landscape, points.
export const A3_LANDSCAPE = { w: 1190.55, h: 841.89 } as const;
const MARGIN = 34;

function hex(h: string | null | undefined, fallback: RGB): RGB {
  if (!h) return fallback;
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return fallback;
  const n = parseInt(m[1]!, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function lighten(c: RGB, amt: number): RGB {
  return rgb(c.red + (1 - c.red) * amt, c.green + (1 - c.green) * amt, c.blue + (1 - c.blue) * amt);
}

function initialsFrom(displayName: string): string {
  const parts = displayName.replace(/&/g, ' ').split(/\s+/).filter(Boolean);
  const letters = parts.map((p) => p[0]!.toUpperCase());
  if (letters.length >= 2) return `${letters[0]}&${letters[letters.length - 1]}`;
  return (letters[0] ?? 'S').slice(0, 3);
}

/** "Saturday 3 October 2026" — the event's own calendar date (no time-zone drift). */
export function longEventDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  return `${part({ weekday: 'long' })} ${part({ day: 'numeric' })} ${part({ month: 'long' })} ${part({ year: 'numeric' })}`;
}

type Theme = { ink: RGB; soft: RGB; line: RGB; paper: RGB; accent: RGB; seatFill: RGB };

function buildTheme(mode: SeatingPdfMode, palette: string[], monogramColor: string | null): Theme {
  if (mode === 'blueprint') {
    const blue = rgb(0.12, 0.26, 0.42);
    return { ink: blue, soft: rgb(0.38, 0.5, 0.62), line: rgb(0.62, 0.72, 0.82), paper: rgb(1, 1, 1), accent: blue, seatFill: blue };
  }
  // Black-on-white friendly (the approved frame): the couple's colour only on
  // the rules and the eyebrows.
  const accent = hex(palette[0] ?? monogramColor ?? '#a8843f', rgb(0.66, 0.52, 0.25));
  const ink = rgb(0.12, 0.13, 0.16);
  return { ink, soft: rgb(0.45, 0.46, 0.5), line: rgb(0.85, 0.83, 0.78), paper: rgb(1, 1, 1), accent, seatFill: ink };
}

/** Standard fonts are WinAnsi — a character outside it would throw mid-render. */
function safeText(font: PDFFont): (s: string) => string {
  const ok = new Map<string, boolean>();
  return (s: string) =>
    [...s]
      .map((ch) => {
        let v = ok.get(ch);
        if (v === undefined) {
          try {
            font.encodeText(ch);
            v = true;
          } catch {
            v = false;
          }
          ok.set(ch, v);
        }
        return v ? ch : '?';
      })
      .join('');
}

/**
 * One drawn part of the room on the A3 plan, in metres (its centre and size; y down, as the 2D plan).
 *  - `round` an ellipse; `overhead` an outline only (the truss: what stands under it still prints);
 *  - `door` a door on a wall: its word sits in the door when it fits whole, else outside the wall beside it — never cut;
 *  - `tunnel` a covered walk: two side walls with open ends ("clearly not a door", the drawing's print frame), the walk
 *    running along page `x` or `y`.
 */
export type PlanPrintEl = {
  cx: number;
  cy: number;
  w: number;
  h: number;
  label: string;
  dashed?: boolean;
  fill?: boolean;
  round?: boolean;
  overhead?: boolean;
  /** A second, smaller line under the label (a raised dance floor's height). */
  sub?: string;
  door?: { wall: PlanWall };
  tunnel?: { along: 'x' | 'y' };
  /** The engine's kind for a free-standing piece (a standing table, a coffee table, a loose chair) — never a seat. */
  piece?: 'standing' | 'coffee' | 'chair';
  /**
   * 🔊 A small part (the speakers, 1 × 1 m: about 4 mm on the sheet) whose word cannot fit in it prints the word whole
   * beside it — toward the middle of the plan, so it never runs off the drawn area — never cut to "SP…".
   */
  tag?: true;
};

/**
 * 🏛 THE SIX VENUE PARTS ON THE A3 SHEET (drawing 5 Dec 2026: "Sections, doors, standing tables and the tunnel print on
 * the A3 sheet"). Pure: what `buildSeatingPdf` draws for a plan that saved them — null for one that never did (it
 * prints its Entrance and Service door exactly as before).
 *
 * Order is the drawing order: each TUNNEL before the doors, so a door (and its word) prints over its tunnel's mouth,
 * never under it. Each free-standing piece is printed at the engine's own size and shape (`floorPieceOf`, owner
 * 6 Dec 2026): a standing table a 0.8 m circle, a coffee table a 1.2 × 0.6 m rectangle, a loose chair a 0.5 m square.
 */
export function venuePartsPrint(floorPlan: FloorPlanRow): { els: PlanPrintEl[]; sections: HallSections } | null {
  const parts = savedVenueParts(floorPlan)?.parts ?? null;
  if (!parts) return null;
  const rooms = venueRoomsOf(floorPlan);
  const pct = (xPct: number, yPct: number) => ({ x: (xPct / 100) * rooms.box.w, y: (yPct / 100) * rooms.box.d });
  const els: PlanPrintEl[] = [];
  for (const t of parts.tunnels) {
    // 🚇 On its door or free (`tunnelPlaceOf`, the one reader), walked the way the editor draws it.
    const place = tunnelPlaceOf(rooms, parts.doors, t);
    if (place) {
      const r = place.rect;
      els.push({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h, label: 'TUNNEL', tunnel: { along: place.along } });
    }
  }
  for (const d of parts.doors) {
    const c = doorCentreM(rooms, d);
    if (!c) continue;
    const along = doorWidthM(d);
    const side = d.wall === 'left' || d.wall === 'right';
    els.push({ cx: c.x, cy: c.y, w: side ? 0.6 : along, h: side ? along : 0.6, label: d.kind === 'main' ? 'MAIN' : 'SERVICE', fill: d.kind === 'main', door: { wall: d.wall } });
  }
  for (const st of parts.standing) {
    // The whole piece goes in, so whatever the engine reads off it (its size today, a turn tomorrow) the print follows.
    const p = floorPieceOf(st);
    const c = pct(st.x, st.y);
    const round = p.shape === 'round';
    els.push({ cx: c.x, cy: c.y, w: p.w, h: round ? p.w : p.l, label: '', round, piece: p.kind });
  }
  for (const tr of parts.trusses) {
    const c = pct(tr.x, tr.y);
    els.push({ cx: c.x, cy: c.y, w: tr.widthM, h: tr.lengthM, label: 'TRUSS', dashed: true, overhead: true });
  }
  return { els, sections: parts.sections };
}

/** The smallest a word on the plan prints (the plan's own floor, unchanged): below it a word moves or is left out. */
const PLAN_LABEL_MIN_PT = 4.5;

/** A box on the page, in points (y up). */
type PageBox = { x0: number; y0: number; x1: number; y1: number };
/** A word printed on the plan, centred on (x, y) as `label` centres it; `maxW` shortens a table's name to its table. */
type PlanWord = { text: string; x: number; y: number; size: number; f: PDFFont; color: RGB; maxW?: number };

function boxOf(points: ReadonlyArray<{ x: number; y: number }>): PageBox {
  return points.reduce<PageBox>(
    (b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }),
    { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity },
  );
}

/** How much of `a` lies over the boxes in `marks`, in square points — 0 exactly when it crosses none of them. */
function overlapArea(a: PageBox, marks: ReadonlyArray<PageBox>): number {
  let area = 0;
  for (const m of marks) area += Math.max(0, Math.min(a.x1, m.x1) - Math.max(a.x0, m.x0)) * Math.max(0, Math.min(a.y1, m.y1) - Math.max(a.y0, m.y0));
  return area;
}

/**
 * 🎤 WHERE A WORD GOES: the first spot, in the order given, that crosses nothing in any tier; when every spot crosses
 * something, the one that crosses the WORST tier least (`tiers` worst first — a table's name before a chair, a chair
 * before a part), the earlier spot on a tie. Never simply the first spot: falling back to the middle put "STAGE" across
 * the sweetheart's name the moment a speaker stood in its one clear band. Null only when there is no spot at all.
 */
function leastCrossed<T>(spots: Iterable<T>, boxOf: (spot: T) => PageBox, tiers: ReadonlyArray<ReadonlyArray<PageBox>>): T | null {
  let best: { spot: T; cost: number[] } | null = null;
  for (const spot of spots) {
    const b = boxOf(spot);
    const cost = tiers.map((t) => overlapArea(b, t));
    if (cost.every((c) => c === 0)) return spot;
    if (!best) {
      best = { spot, cost };
      continue;
    }
    const n = cost.findIndex((c, i) => c !== best!.cost[i]);
    if (n >= 0 && cost[n]! < best.cost[n]!) best = { spot, cost };
  }
  return best?.spot ?? null;
}

/** Where a word's letters reach: its capitals over the centre, a descender under the baseline. */
function wordBox(w: PlanWord, safe: (s: string) => string): PageBox {
  const tw = Math.min(w.f.widthOfTextAtSize(safe(w.text), w.size), w.maxW ?? Infinity);
  return { x0: w.x - tw / 2, x1: w.x + tw / 2, y0: w.y - w.size * 0.59, y1: w.y + w.size * 0.41 };
}

/** A table's body as the plan draws it (geometry px, y down): its ribbon, its circle, or its turned rectangle. */
function tableBodyPoints(g: ReturnType<typeof tableGeometry>, rot: number): Array<{ x: number; y: number }> {
  if (g.outline) return g.outline;
  if (g.hub.shape === 'round') return [{ x: -g.hub.radius, y: -g.hub.radius }, { x: g.hub.radius, y: g.hub.radius }];
  const hw = g.hub.w / 2;
  const hh = g.hub.h / 2;
  return [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }].map((c) => rotatePoint(c, rot));
}

/**
 * 💑 The side of a table with no chair on it, on the page — when every chair is on ONE side (the sweetheart's two, a
 * head table's row): its name prints there whole when it is too long for the table. Null when chairs ring it.
 * `seats` are the table's turned chair spots (geometry px, y down: a chair with y > 0 is BELOW the table on the page).
 */
export function chairlessSide(seats: ReadonlyArray<{ x: number; y: number }>): 'above' | 'below' | 'left' | 'right' | null {
  if (seats.length === 0) return null;
  const E = 1e-6;
  if (seats.every((p) => p.y > E)) return 'above';
  if (seats.every((p) => p.y < -E)) return 'below';
  if (seats.every((p) => p.x > E)) return 'left';
  if (seats.every((p) => p.x < -E)) return 'right';
  return null;
}

export async function buildSeatingPdf(input: SeatingPdfInput): Promise<Uint8Array> {
  const { mode, event, tables, floorPlan } = input;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const safe = safeText(font);
  const theme = buildTheme(mode, input.palette, event.monogram_color);
  const W = A3_LANDSCAPE.w;
  const H = A3_LANDSCAPE.h;

  // 🙈 Not given the guest list: the plan is drawn from no names at all, whatever the caller passed.
  const withheld = input.namesWithheld === true;
  const model = seatPlanPrintModel({
    tables,
    assignments: input.assignments,
    guests: withheld ? [] : input.guests,
    coupleRoles: input.coupleRoles,
    room: roomBoxM(floorPlan),
  });

  let logo = null;
  if (input.logoPng) {
    try {
      logo = await doc.embedPng(input.logoPng);
    } catch {
      logo = null;
    }
  }
  // The Event Hub code in the event's look (lib/qr-look.ts) — every print carries it.
  let qr = null;
  if (event.slug) {
    try {
      const url = `${input.appUrl}${publicEventPath(event.slug, input.ownerSlug)}`;
      const png = await renderStyledUrlQrPng(url, input.qrLook, 360);
      qr = await doc.embedPng(new Uint8Array(png));
    } catch {
      qr = null;
    }
  }

  const monoText = (event.monogram_text?.trim() || initialsFrom(event.display_name)).slice(0, 5);
  const monoColor = hex(event.monogram_color, theme.accent);
  const lockupLabel = event.monogram_text?.trim() || deriveMonogram(event.display_name);
  const lockup = lockupForEvent(event, lockupLabel);

  // ── The room box (metres) — contract § 2: the venue's size, else the default
  //    board. Content may sit beyond it on a free board; the drawn area grows
  //    to hold everything, the walls stay where the room is.
  const room = roomBoxM(floorPlan);
  const sized = !room.isDefault;
  const pct = (xPct: number, yPct: number) => ({ x: (xPct / 100) * room.w, y: (yPct / 100) * room.d });
  // 🐍 A serpentine saved apart (its room changed size after it was laid) prints welded, as the editor draws it.
  const relaid = relayJoinedSets(tables, room, sized);
  const tablePct = (t: EventTableRow, i: number) =>
    relaid[t.table_id] ??
    (t.x_pos !== null && t.y_pos !== null
      ? { x: Number(t.x_pos), y: Number(t.y_pos) }
      : defaultTablePosition(i, tables.length, !sized));
  // 🐍 A joined serpentine's chairs flow along its whole curve, both sides (`serpentineUnitSeats`), as the editor draws them.
  const serpSeats = serpentineSeatsOf(tables, (t) => {
    const p = tablePct(t, tables.indexOf(t));
    return { ...pct(p.x, p.y), rot: t.rotation_deg || 0, scale: M_PER_PX };
  });
  const geos = tables.map((t) => {
    const g = withUnitSeats(
      tableGeometry(shapeHintFor(t.table_type), t.capacity, t.link_group_id != null, parseSerpentineSides(t.serpentine_sides)),
      serpSeats.get(t.table_id),
    );
    const mPerPx = M_PER_PX; // 📏 the one scale: a chair prints one size at every table
    const rot = t.rotation_deg || 0;
    return {
      g: rot ? { ...g, seats: g.seats.map((p) => rotatePoint(p, rot)), outline: g.outline?.map((p) => rotatePoint(p, rot)) } : g,
      mPerPx,
      rot,
    };
  });
  const centersM = tables.map((t, i) => {
    const p = tablePct(t, i);
    return pct(p.x, p.y);
  });

  const els: PlanPrintEl[] = [];
  const pctRect = (x: number, y: number, w: number, h: number) => ({ ...pct(x, y), w: (w / 100) * room.w, h: (h / 100) * room.d });
  if (floorPlan.dance_enabled) {
    const r = pctRect(floorPlan.dance_x, floorPlan.dance_y, floorPlan.dance_w, floorPlan.dance_h);
    // 💃 Venue part 4: a Round dance floor prints as a circle "Across" its shorter side; Raised says its height.
    const round = floorPlan.dance_shape === 'round';
    const across = Math.min(r.w, r.h);
    const raise = danceRaiseOf(floorPlan);
    els.push({
      cx: r.x,
      cy: r.y,
      w: round ? across : r.w,
      h: round ? across : r.h,
      label: 'DANCE FLOOR',
      sub: raise !== null ? `RAISED ${raise} M` : undefined,
      dashed: true,
      round,
    });
  }
  if (floorPlan.cocktail_enabled) {
    const r = pctRect(floorPlan.cocktail_x, floorPlan.cocktail_y, floorPlan.cocktail_w, floorPlan.cocktail_h);
    els.push({ cx: r.x, cy: r.y, w: r.w, h: r.h, label: (floorPlan.cocktail_label || 'Cocktail area').toUpperCase(), dashed: true });
  }
  {
    const r = pctRect(floorPlan.stage_x, floorPlan.stage_y, floorPlan.stage_w, floorPlan.stage_h);
    els.push({ cx: r.x, cy: r.y, w: Math.max(2, r.w), h: Math.max(1, r.h), label: 'STAGE', fill: true });
  }
  // 🏛 The six venue parts (`venuePartsPrint`, pure and tested). A plan that saved them prints its doors and tunnels
  // from the list; one that never did prints its Entrance and Service door exactly as before.
  const venueParts = venuePartsPrint(floorPlan);
  const parts = venueParts ? { sections: venueParts.sections } : null;
  if (venueParts) els.push(...venueParts.els);
  if (!parts && floorPlan.entrance_enabled) {
    const e = pct(floorPlan.entrance_x, floorPlan.entrance_y);
    const deep = floorPlan.entrance_kind === 'tunnel' ? Math.max(1.5, floorPlan.entrance_depth_m) : 0.9;
    els.push({ cx: e.x, cy: e.y, w: partSizeOf('entrance', { w: floorPlan.entrance_width_m }).w, h: deep, label: floorPlan.entrance_kind === 'tunnel' ? 'WALK-THROUGH' : 'ENTRANCE' });
  }
  if (!parts && floorPlan.service_entrance_enabled) {
    const s = pct(floorPlan.service_entrance_x, floorPlan.service_entrance_y);
    els.push({ cx: s.x, cy: s.y, w: partSizeOf('service', { w: floorPlan.service_entrance_width_m }).w, h: 0.8, label: 'SERVICE' });
  }
  for (const b of input.booths) {
    const c = pct(b.x_pos, b.y_pos);
    const sz = partSizeOf('booth', { w: b.width_m, l: b.length_m });
    const round = b.shape === 'round';
    // A round booth's one size, "Across", is its width — the 2D editor draws and clears tables around that circle.
    const across = sz.w;
    els.push({ cx: c.x, cy: c.y, w: round ? across : sz.w, h: round ? across : sz.l, label: boothPresenceLabel(b).toUpperCase(), round });
  }
  for (const s of input.signs) {
    const c = pct(s.x_pos, s.y_pos);
    const sz = partSizeOf('sign', { w: s.width_m, l: s.length_m });
    els.push({ cx: c.x, cy: c.y, w: sz.w, h: sz.l, label: (s.label || 'Sign').toUpperCase() });
  }
  // 🔊 The speakers (the Room step's "Speakers"): a labelled box at the size the editor saved — 1 × 1 m when none was
  // — wherever they stand, the foyer below the hall included (the drawn area grows to hold them, as for a foyer booth).
  if (floorPlan.speakers_enabled) {
    const c = pct(floorPlan.speakers_x, floorPlan.speakers_y);
    const sz = partSizeOf('speakers', { w: floorPlan.speakers_width_m, l: floorPlan.speakers_length_m });
    els.push({ cx: c.x, cy: c.y, w: sz.w, h: sz.l, label: 'SPEAKERS', tag: true });
  }

  // Everything drawn, in metres → the area the page must hold.
  let minX = 0;
  let minY = 0;
  let maxX = room.w;
  let maxY = room.d;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  };
  tables.forEach((_, i) => {
    const { g, mPerPx } = geos[i]!;
    const r = (Math.max(g.box.w, g.box.h) / 2) * mPerPx;
    grow(centersM[i]!.x - r, centersM[i]!.y - r, centersM[i]!.x + r, centersM[i]!.y + r);
  });
  for (const e of els) grow(e.cx - e.w / 2, e.cy - e.h / 2, e.cx + e.w / 2, e.cy + e.h / 2);

  /**
   * ✂🚫 A part's word is never cut (shot 14 of the six-parts PR printed "SERV…" and "SE…"): the largest size from
   * `start` down to `PLAN_LABEL_MIN_PT` at which it fits whole, or null when even the smallest does not.
   */
  const fitSize = (text: string, maxW: number, start: number): number | null => {
    const t = safe(text);
    for (let size = Math.max(start, PLAN_LABEL_MIN_PT); size >= PLAN_LABEL_MIN_PT - 1e-9; size = Math.round((size - 0.25) * 100) / 100) {
      if (bold.widthOfTextAtSize(t, size) <= maxW) return size;
    }
    return null;
  };
  /** A door's word beside it, outside its wall (5.5 pt, as a side-wall door always printed). */
  const TAG_PT = 5.5;
  /**
   * 🚪 A door's word goes IN the door at this size when it fits whole along it, at `kk` points per metre; null puts it
   * outside its wall. A side-wall door is a 0.6 m sliver, so its word is always outside.
   */
  const doorWordInside = (e: PlanPrintEl, kk: number): number | null =>
    !e.door || e.door.wall === 'left' || e.door.wall === 'right' ? null : fitSize(e.label, e.w * kk - 4, Math.min(8, e.h * kk * 0.5));
  /**
   * 🖨 How far (points) the door words printed outside their walls reach past the drawn area's left and right edges, at
   * `kk` points per metre. A Service door on the left wall put its word 8 pt from the paper's edge — inside the ~12 pt
   * an office printer cannot reach, so the sheet read "ERVICE". The page keeps this much room beside the plan.
   * It only grows as `kk` shrinks (a door sits closer to the edge, and a word that fitted in its door no longer does).
   */
  const doorWordReach = (kk: number) => {
    let left = 0;
    let right = 0;
    for (const e of els) {
      if (!e.door || doorWordInside(e, kk) !== null) continue;
      const tw = bold.widthOfTextAtSize(safe(e.label), TAG_PT);
      const fromLeft = (e.cx - minX) * kk; // the door's centre, from the drawn area's left edge
      const toRight = (maxX - e.cx) * kk;
      const half = (e.w * kk) / 2;
      if (e.door.wall === 'left') left = Math.max(left, 2 + tw - (fromLeft - half));
      else if (e.door.wall === 'right') right = Math.max(right, 2 + tw - (toRight - half));
      else {
        left = Math.max(left, tw / 2 - fromLeft);
        right = Math.max(right, tw / 2 - toRight);
      }
    }
    return { left, right };
  };

  // ── Page frame
  const headerH = 74;
  const footerH = 30;
  const bodyTop = H - MARGIN - headerH;
  const bodyBottom = MARGIN + footerH;
  const planMaxW = (W - MARGIN * 2) * 0.5;
  // 🏛 Section names print over the hall: a few points are kept above it for them, so a tall room's names never run
  // into the header rule (`sectionNameLift` below says how high they sit).
  const sectionRoom = parts && sectionBounds(parts.sections).length > 0 ? 8 : 0;
  const planMaxH = bodyTop - bodyBottom - sectionRoom;
  const scaleWith = (gutter: { left: number; right: number }) =>
    Math.min((planMaxW - gutter.left - gutter.right) / (maxX - minX), planMaxH / (maxY - minY)); // points per metre
  // 🚪 The door words' room beside the plan: measured at the smallest scale the plan could take (every word outside,
  // at its widest reach), so the scale it does take — never smaller — needs no more than this.
  const doorGutter = doorWordReach(scaleWith(doorWordReach(0)));
  const k = scaleWith(doorGutter);
  const planW = (maxX - minX) * k;
  const planH = (maxY - minY) * k;
  const ox = MARGIN + doorGutter.left;
  const oy = bodyTop - sectionRoom - (planMaxH - planH) / 2; // top of the drawn area (y-up page)
  const X = (xm: number) => ox + (xm - minX) * k;
  const Y = (ym: number) => oy - (ym - minY) * k;
  // 1 m on paper = k pt = k × 0.3528 mm → the scale as printed.
  const scaleDenom = Math.round(1000 / (k * 0.352778) / 5) * 5;

  const page1 = doc.addPage([W, H]);
  page1.drawRectangle({ x: 0, y: 0, width: W, height: H, color: theme.paper });

  // ── Header (every page draws it; page 1 carries the summary)
  const linkedNote = model.linkedLabels.length > 0 ? ` (${model.linkedLabels.join(' and ')} linked)` : '';
  const roomName = seatPlanRoomName(sized ? { width: room.w, length: room.d } : null);
  const summary = [
    // The size once: a preset gains its metres ("Grand room · 30 × 20 m"); "42.93 × 14.7 m room" already has them.
    sized && !roomName.endsWith(' m room') ? `${roomName} · ${formatCount(room.w)} × ${formatCount(room.d)} m` : roomName,
    `${formatCount(model.tableCount)} ${model.tableCount === 1 ? 'table' : 'tables'}${linkedNote}`,
    // 🙈 Who sits where is the guest list: a printer not given it is told why, never "0 seated · 0 unseated".
    ...(withheld ? [GUEST_NAMES_NOT_GIVEN] : [`${formatCount(model.seatedCount)} seated`, `${formatCount(model.unseated.length)} unseated`]),
    sized ? `scale 1:${formatCount(scaleDenom)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const drawHeader = (page: PDFPage, eyebrow: string, sub: string | null) => {
    const top = H - MARGIN;
    page.drawText(eyebrow, { x: MARGIN, y: top - 8, size: 7.5, font: bold, color: theme.accent });
    const dateStr = knownEventDay(event.event_date, event.event_date_precision)
      ? longEventDate(event.event_date)
      : eventDateWords(event.event_date, event.event_date_precision, 'en-GB');
    page.drawText(safe(dateStr ? `${event.display_name} · ${dateStr}` : event.display_name), {
      x: MARGIN,
      y: top - 34,
      size: 22,
      font: serif,
      color: theme.ink,
    });
    if (sub) page.drawText(safe(sub), { x: MARGIN, y: top - 50, size: 8, font, color: theme.soft });
    // Right: the couple's mark, then the Event Hub code.
    let rx = W - MARGIN;
    if (qr) {
      const s = 46;
      page.drawImage(qr, { x: rx - s, y: top - s, width: s, height: s });
      const cap = 'Event Hub';
      page.drawText(cap, { x: rx - s / 2 - font.widthOfTextAtSize(cap, 6) / 2, y: top - s - 8, size: 6, font, color: theme.soft });
      rx -= s + 14;
    }
    const cx = rx - 24;
    const cy = top - 24;
    page.drawCircle({ x: cx, y: cy, size: 22, borderColor: monoColor, borderWidth: 1.2, color: theme.paper });
    if (lockup) drawLockupBadge(page, lockup, { centerX: cx, centerY: cy, radius: 22 });
    else {
      const mw = bold.widthOfTextAtSize(safe(monoText), 12);
      page.drawText(safe(monoText), { x: cx - mw / 2, y: cy - 4, size: 12, font: bold, color: monoColor });
    }
    page.drawLine({ start: { x: MARGIN, y: top - headerH + 10 }, end: { x: W - MARGIN, y: top - headerH + 10 }, thickness: 0.6, color: theme.accent });
  };
  drawHeader(page1, 'SEAT PLAN', summary);

  // ── The room: floor + walls, then the elements, then the tables.
  page1.drawRectangle({
    x: X(0),
    y: Y(room.d),
    width: room.w * k,
    height: room.d * k,
    color: theme.paper,
    borderColor: theme.ink,
    borderWidth: 1.4,
  });
  /** 🔊 Every word printed on the plan so far, where its letters reach — a word placed last stands clear of them all. */
  const planWords: PageBox[] = [];
  /**
   * A label INSIDE a drawn shape — a floor element ("Stage") or a table's own name in its circle. These are not guest
   * names, and a shape's width is fixed by the room's scale, so a too-long one is shortened here; the table's FULL name
   * always prints as its legend heading beside the plan. A guest's name is never drawn through this — see the legend.
   */
  const label = (page: PDFPage, text: string, cx: number, cy: number, size: number, f: PDFFont, color: RGB, maxW?: number) => {
    let t = safe(text);
    if (maxW) while (t.length > 3 && f.widthOfTextAtSize(t, size) > maxW) t = `${t.slice(0, -2)}…`.replace('……', '…');
    const w = f.widthOfTextAtSize(t, size);
    page.drawText(t, { x: cx - w / 2, y: cy - size * 0.34, size, font: f, color });
    if (page === page1) planWords.push({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - size * 0.59, y1: cy + size * 0.41 });
  };
  /** A word inside a part: whole at the largest size that fits; shortened only when even the smallest cannot hold it. */
  const fittedLabel = (text: string, cx: number, cy: (size: number) => number, start: number, maxW: number): number => {
    const fit = fitSize(text, maxW, start);
    const size = fit ?? PLAN_LABEL_MIN_PT;
    label(page1, text, cx, cy(size), size, bold, theme.soft, fit === null ? maxW : undefined);
    return size;
  };
  /** A word read up the page, centred on a point (a tall part's name, a tunnel's along its length). */
  const labelUp = (text: string, cx: number, cy: number, size: number) => {
    const t = safe(text);
    const tw = bold.widthOfTextAtSize(t, size);
    page1.drawText(t, { x: cx + size * 0.34, y: cy - tw / 2, size, font: bold, color: theme.soft, rotate: degrees(90) });
    // Turned a quarter: its capitals reach left of the centre, its descenders right.
    planWords.push({ x0: cx - size * 0.41, x1: cx + size * 0.59, y0: cy - tw / 2, y1: cy + tw / 2 });
  };

  // ── The tables' own marks, worked out BEFORE the room's parts are drawn, so a part's word is placed clear of them.
  const chairR = Math.max(1.4, 0.22 * k); // a chair ≈ 0.45 m across
  const unitOfTable = new Map<string, SeatPlanPrintUnit>();
  for (const u of model.units) for (const id of u.tableIds) unitOfTable.set(id, u);
  // 🏷 Never two alike for two different names ("VIP 1" and "Table 1" are "V1" and "1" — `unitPlanNames`).
  const labelOfTable = new Map(tables.map((t) => [t.table_id, t.table_label]));
  const planNames = unitPlanNames(model.units, (id) => labelOfTable.get(id) ?? '');
  const tablePlan = tables.map((t, i) => {
    const { g, mPerPx, rot } = geos[i]!;
    const cx = X(centersM[i]!.x);
    const cy = Y(centersM[i]!.y);
    const s = mPerPx * k; // points per geometry px
    const body = boxOf(tableBodyPoints(g, rot).map((p) => ({ x: cx + p.x * s, y: cy - p.y * s })));
    const ink = g.seats.reduce<PageBox>(
      (b, p) => ({ x0: Math.min(b.x0, cx + p.x * s - chairR), x1: Math.max(b.x1, cx + p.x * s + chairR), y0: Math.min(b.y0, cy - p.y * s - chairR), y1: Math.max(b.y1, cy - p.y * s + chairR) }),
      body,
    );
    // A single table wears its own number + count; a linked unit is labelled once (`unitTags`).
    const words: PlanWord[] = [];
    const u = unitOfTable.get(t.table_id);
    if (u && u.tableIds.length === 1) {
      const hubHalf = (g.hub.shape === 'round' ? g.hub.radius : Math.min(g.hub.w, g.hub.h) / 2) * s;
      const name = planNames.get(u.key) ?? unitPlanName(u, [t.table_label]);
      const size = Math.max(5, Math.min(11, hubHalf * 0.7));
      const room = Math.max(18, hubHalf * 1.9);
      const countSize = Math.max(3.8, size * 0.6);
      // 🙈 Not given the guest list: no count of nobody ("0/12") — the table's name alone.
      const count = withheld ? null : `${formatCount(u.seated)}/${formatCount(u.seats)}`;
      const nameW = serif.widthOfTextAtSize(safe(name), size);
      // 💑 A name too long for its table, on a table whose chairs are all on one side (the sweetheart, a head table),
      // prints WHOLE just outside it on the side with no chair — "Sweet…" no more; its count stays in the table.
      const side = nameW > room ? chairlessSide(g.seats) : null;
      if (side) {
        const at =
          side === 'above'
            ? { x: cx, y: body.y1 + 1.5 + size * 0.59 }
            : side === 'below'
              ? { x: cx, y: body.y0 - 1.5 - size * 0.41 }
              : side === 'left'
                ? { x: body.x0 - 1.5 - nameW / 2, y: cy }
                : { x: body.x1 + 1.5 + nameW / 2, y: cy };
        words.push({ text: name, ...at, size, f: serif, color: theme.ink });
        if (count) words.push({ text: count, x: cx, y: cy, size: countSize, f: font, color: theme.soft });
      } else {
        words.push({ text: name, x: cx, y: count ? cy + size * 0.35 : cy, size, f: serif, color: theme.ink, maxW: room });
        if (count) words.push({ text: count, x: cx, y: cy - size * 0.75, size: countSize, f: font, color: theme.soft });
      }
    }
    return { ink, words };
  });
  // ONE label per linked unit, at the centre of its tables.
  const unitTags = model.units.flatMap((u) => {
    if (u.tableIds.length < 2) return [];
    const idx = u.tableIds.map((id) => tables.findIndex((t) => t.table_id === id)).filter((n) => n >= 0);
    if (idx.length === 0) return [];
    const mx = idx.reduce((a, n) => a + X(centersM[n]!.x), 0) / idx.length;
    const my = idx.reduce((a, n) => a + Y(centersM[n]!.y), 0) / idx.length;
    const name = planNames.get(u.key) ?? unitPlanName(u, idx.map((n) => tables[n]!.table_label));
    const text = withheld ? name : `${name}   ${formatCount(u.seated)}/${formatCount(u.seats)}`;
    const size = 7.5;
    const tw = bold.widthOfTextAtSize(safe(text), size);
    return [{ text, mx, my, size, tw, box: { x0: mx - tw / 2 - 4, x1: mx + tw / 2 + 4, y0: my - size * 0.75, y1: my + size * 0.75 } }];
  });
  /** Every table's words — its name, its count, a linked unit's tag: no part's word ever prints across one. */
  const tableWords: PageBox[] = [...tablePlan.flatMap((p) => p.words.map((w) => wordBox(w, safe))), ...unitTags.map((u) => u.box)];
  /** Every table's body and chairs. */
  const tableInk: PageBox[] = tablePlan.map((p) => p.ink);

  /** A part's box on the page. */
  const partBox = (f: PlanPrintEl): PageBox => ({ x0: X(f.cx - f.w / 2), x1: X(f.cx + f.w / 2), y0: Y(f.cy + f.h / 2), y1: Y(f.cy - f.h / 2) });
  /** A part's outline alone — its four edges, a point to spare: the truss's frame drawn over the floor, a stage's edge. */
  const frameOf = (b: PageBox, t = 1): PageBox[] => [
    { ...b, y0: b.y0 - t, y1: b.y0 + t },
    { ...b, y0: b.y1 - t, y1: b.y1 + t },
    { ...b, x0: b.x0 - t, x1: b.x0 + t },
    { ...b, x0: b.x1 - t, x1: b.x1 + t },
  ];
  /** The order the parts print in: 🚪 doors last (see the loop below). */
  const drawn = [...els.filter((x) => !x.door), ...els.filter((x) => x.door)];
  /**
   * What a part's word must not cross, WORST FIRST: [0] every table's words; [1] every table's chairs and body, and the
   * frame of anything overhead (the truss's outline is drawn over the floor); [2] any part printed AFTER it, which would
   * cover the word (a booth standing on the stage, the speakers).
   */
  const wordObstacles = (e: PlanPrintEl): PageBox[][] => {
    const at = drawn.indexOf(e);
    const lines: PageBox[] = [...tableInk];
    const later: PageBox[] = [];
    drawn.forEach((f, n) => {
      if (f === e) return;
      if (f.overhead) lines.push(...frameOf(partBox(f)));
      else if (n > at) later.push(partBox(f));
    });
    return [tableWords, lines, later];
  };
  /**
   * 🎤 A PART'S WORD STANDS WHERE NOTHING ELSE DOES (Cale-Ice's A3: the sweetheart table stands on the stage, and its
   * name printed across "STAGE"). In the part's middle when that is clear — every part with nothing on it prints
   * exactly where it always did — else at the clear height nearest its middle, else (every height taken: a speaker
   * standing in the one band left) slid sideways along it, always inside the part and whole. When nothing anywhere is
   * clear it takes the spot that crosses the worst kind least (`leastCrossed`) — NEVER simply its middle, which put
   * "STAGE" back across the sweetheart's name the moment one speaker stood in its band. A round part (the dance floor)
   * keeps its middle.
   */
  const clearWordAt = (e: PlanPrintEl, size: number): { x: number; y: number } => {
    const mid = { x: X(e.cx), y: Y(e.cy) };
    if (e.round || e.sub) return mid;
    const tw = bold.widthOfTextAtSize(safe(e.label), size);
    const boxAt = (p: { x: number; y: number }): PageBox => ({ x0: p.x - tw / 2 - 1, x1: p.x + tw / 2 + 1, y0: p.y - size * 0.59, y1: p.y + size * 0.41 });
    const { x0: left, x1: right, y0: bottom, y1: top } = partBox(e);
    const ys = [mid.y];
    for (let d = 0.5; d <= (top - bottom) / 2; d += 0.5) ys.push(mid.y + d, mid.y - d);
    const xs = [mid.x];
    for (let d = 2; d <= (right - left) / 2; d += 2) xs.push(mid.x + d, mid.x - d);
    const spots = [mid];
    for (const x of xs) {
      for (const y of ys) {
        const b = boxAt({ x, y });
        if (b.y1 <= top - 1 && b.y0 >= bottom + 1 && b.x0 >= left + 1 && b.x1 <= right - 1) spots.push({ x, y });
      }
    }
    return leastCrossed(spots, boxAt, wordObstacles(e)) ?? mid;
  };
  /** 🔊 The small parts whose words print beside them (`tag`), placed once every other word on the plan stands. */
  const tagsLast: PlanPrintEl[] = [];
  /**
   * A part's name in its middle, and its second line (a raised dance floor's height) under it. A tall, narrow part
   * (a buffet line, a screen on a side wall) whose name does not fit across it reads it up its length instead.
   */
  const partWords = (e: PlanPrintEl, start: number, maxW: number) => {
    if (!e.sub && !e.round && e.h > e.w && fitSize(e.label, maxW, start) === null) {
      // Its letters stand across the part: no taller than it is wide (a capital is ~0.72 of the size, 1 pt each side).
      const up = fitSize(e.label, e.h * k - 4, Math.min(start, (e.w * k - 2) / 0.72));
      if (up !== null && e.w * k >= up * 0.72 + 2) {
        labelUp(e.label, X(e.cx), Y(e.cy), up);
        return;
      }
    }
    const fit = fitSize(e.label, maxW, start);
    if (fit === null && e.tag) {
      // 🔊 Too small to hold its word: it prints whole BESIDE the part, after every other part's word (`tagsLast`).
      tagsLast.push(e);
      return;
    }
    const at = fit === null ? { x: X(e.cx), y: Y(e.cy) } : clearWordAt(e, fit);
    const size = fittedLabel(e.label, at.x, (z) => at.y + (e.sub ? z * 0.6 : 0), start, maxW);
    if (e.sub) fittedLabel(e.sub, at.x, () => at.y - size * 0.7, size - 2, maxW);
  };
  let topWallDoor = false;
  let topWallTag = false;
  // 🚪 Doors print last: a door is in the wall, so nothing standing on the floor (a booth pushed against it, a sign)
  // ever covers its frame or its word — Cale-Ice's three Service doors once printed under the booths in front of them.
  for (const e of drawn) {
    const x0 = X(e.cx - e.w / 2);
    const y0 = Y(e.cy + e.h / 2);
    if (e.tunnel) {
      // 🚶 A covered walk, as the drawing's print frame draws it: its two side walls, open at both ends — "clearly not
      // a door". Nothing is filled, so nothing it reaches (its door, the door's word, the wall) is ever covered.
      const walls: Array<[number, number, number, number]> =
        e.tunnel.along === 'y'
          ? [
              [x0, y0, x0, y0 + e.h * k],
              [x0 + e.w * k, y0, x0 + e.w * k, y0 + e.h * k],
            ]
          : [
              [x0, y0, x0 + e.w * k, y0],
              [x0, y0 + e.h * k, x0 + e.w * k, y0 + e.h * k],
            ];
      for (const [ax, ay, bx, by] of walls) page1.drawLine({ start: { x: ax, y: ay }, end: { x: bx, y: by }, thickness: 1, color: theme.ink });
      // Its word reads across it when it fits there, else along its length; a walk too small for either keeps only
      // its walls (they already say what it is).
      const across = fitSize(e.label, e.w * k - 4, TAG_PT);
      if (across !== null && e.h * k >= across + 2) {
        label(page1, e.label, X(e.cx), Y(e.cy), across, bold, theme.soft);
      } else if (e.tunnel.along === 'y') {
        const along = fitSize(e.label, e.h * k - 4, Math.min(TAG_PT, (e.w * k - 2) / 0.72));
        if (along !== null && e.w * k >= along * 0.72 + 2) labelUp(e.label, X(e.cx), Y(e.cy), along);
      }
      continue;
    }
    if (e.round) {
      page1.drawEllipse({
        x: X(e.cx),
        y: Y(e.cy),
        xScale: (e.w * k) / 2,
        yScale: (e.h * k) / 2,
        color: e.fill ? lighten(theme.ink, 0.9) : theme.paper,
        borderColor: theme.ink,
        borderWidth: 0.8,
        borderDashArray: e.dashed ? [3, 2] : undefined,
      });
      if (e.label) partWords(e, Math.min(8, e.h * k * 0.5), e.w * k - 4);
      continue;
    }
    page1.drawRectangle({
      x: x0,
      y: y0,
      width: e.w * k,
      height: e.h * k,
      // An overhead frame (the truss) is an outline only: what stands under it still prints.
      color: e.overhead ? undefined : e.fill ? lighten(theme.ink, 0.9) : theme.paper,
      borderColor: theme.ink,
      borderWidth: 0.8,
      borderDashArray: e.dashed ? [3, 2] : undefined,
    });
    if (e.door) {
      // 🚪 A door's word: in the door when it fits whole along it (a side-wall door is a 0.6 m sliver, so never);
      // else outside its wall, beside the door — never cut, and inside the room `doorGutter` kept for it.
      const wall = e.door.wall;
      if (wall === 'top') topWallDoor = true;
      const inside = doorWordInside(e, k);
      if (inside !== null) {
        label(page1, e.label, X(e.cx), Y(e.cy), inside, bold, theme.soft);
        continue;
      }
      const tw = bold.widthOfTextAtSize(safe(e.label), TAG_PT);
      const cy = Y(e.cy);
      if (wall === 'left') label(page1, e.label, x0 - 2 - tw / 2, cy, TAG_PT, bold, theme.soft);
      else if (wall === 'right') label(page1, e.label, x0 + e.w * k + 2 + tw / 2, cy, TAG_PT, bold, theme.soft);
      else if (wall === 'top') {
        topWallTag = true;
        label(page1, e.label, X(e.cx), y0 + e.h * k + 2 + TAG_PT * 0.34, TAG_PT, bold, theme.soft);
      } else label(page1, e.label, X(e.cx), y0 - 2 - TAG_PT * 0.72 + TAG_PT * 0.34, TAG_PT, bold, theme.soft);
      continue;
    }
    if (e.overhead) {
      // An overhead frame names itself small in its bottom-left corner (as on screen), clear of the stage at the head
      // of the room and of whatever stands under its middle.
      const f = 5.5;
      const tw = bold.widthOfTextAtSize(safe(e.label), f);
      label(page1, e.label, x0 + 3 + tw / 2, y0 + f, f, bold, theme.soft, e.w * k - 4);
      continue;
    }
    if (e.label) partWords(e, Math.min(8, e.h * k * 0.5), e.w * k - 4);
  }

  // 🏛 Hall sections: a line at each divider (dashed open, solid closed), each name over its section.
  if (parts) {
    for (const dv of parts.sections.dividers) {
      const xm = (dv.at / 100) * room.w;
      page1.drawLine({ start: { x: X(xm), y: Y(0) }, end: { x: X(xm), y: Y(room.d) }, thickness: 0.8, color: theme.soft, dashArray: dv.open ? [4, 3] : undefined });
    }
    // Over the hall's top wall — and over any door on it: clear of a door's frame, and of a word printed above one.
    const sectionNameLift = Math.max(10, topWallDoor ? 0.3 * k + 3.5 : 0, topWallTag ? 0.3 * k + 10.5 : 0);
    for (const b of sectionBounds(parts.sections)) {
      const xm = (((b.x0 + b.x1) / 2) / 100) * room.w;
      fittedLabel(b.name.toUpperCase(), X(xm), () => Y(0) + sectionNameLift, 7, ((b.x1 - b.x0) / 100) * room.w * k - 4);
    }
  }

  // 🔊 A small part's word (the speakers: a 1 m box is ~4 mm on the sheet) prints whole BESIDE it — under it or over it
  // (toward the plan's middle first), else to its right or left, else slid along under or over — and LAST of the room's
  // words, so it is placed clear of every word already standing: a booth's beside it, "STAGE" over it, a door's outside
  // its wall, a section's name — and of the tables' words and chairs, which print next. It crosses no other part either,
  // except one it stands ON (the stage, the foyer) or under (the truss), whose edge line alone it keeps off. Kept on the
  // drawn area. Nothing clear anywhere: the spot that crosses a word least (`leastCrossed`).
  for (const e of tagsLast) {
    const tw = bold.widthOfTextAtSize(safe(e.label), TAG_PT);
    const b = partBox(e);
    const onPlan = (x: number) => Math.min(Math.max(x, ox + tw / 2), ox + planW - tw / 2);
    const under = (dx: number) => ({ x: onPlan(X(e.cx) + dx), y: b.y0 - 2 - TAG_PT * 0.41 });
    const over = (dx: number) => ({ x: onPlan(X(e.cx) + dx), y: b.y1 + 2 + TAG_PT * 0.59 });
    const [first, second] = e.cy <= (minY + maxY) / 2 ? [under, over] : [over, under];
    const spots = [first(0), second(0), { x: b.x1 + 2 + tw / 2, y: Y(e.cy) }, { x: b.x0 - 2 - tw / 2, y: Y(e.cy) }];
    for (const dx of [tw / 4, -tw / 4, tw / 2, -tw / 2]) spots.push(first(dx), second(dx));
    const standsOn = (c: PageBox) => c.x0 <= b.x0 && b.x1 <= c.x1 && c.y0 <= b.y0 && b.y1 <= c.y1;
    const shapes: PageBox[] = [...tableInk];
    for (const f of drawn) {
      if (f === e) continue;
      const c = partBox(f);
      if (f.overhead || standsOn(c)) shapes.push(...frameOf(c));
      else shapes.push(c);
    }
    for (const dv of parts?.sections.dividers ?? []) {
      const xm = X((dv.at / 100) * room.w);
      shapes.push({ x0: xm - 1, x1: xm + 1, y0: Y(room.d), y1: Y(0) });
    }
    const at =
      leastCrossed(
        spots.filter((p) => p.x - tw / 2 >= ox && p.x + tw / 2 <= ox + planW),
        (p) => ({ x0: p.x - tw / 2, x1: p.x + tw / 2, y0: p.y - TAG_PT * 0.59, y1: p.y + TAG_PT * 0.41 }),
        [[...planWords, ...tableWords], shapes],
      ) ?? spots[0]!;
    label(page1, e.label, at.x, at.y, TAG_PT, bold, theme.soft);
  }

  tables.forEach((t, i) => {
    const { g, mPerPx, rot } = geos[i]!;
    const cx = X(centersM[i]!.x);
    const cy = Y(centersM[i]!.y);
    const s = mPerPx * k; // points per geometry px
    // Body — the serpentine ribbon outline, else a circle, else the (rotated) rectangle.
    if (g.outline) {
      const d = g.outline.map((p, n) => `${n === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z';
      page1.drawSvgPath(d, { x: cx, y: cy, scale: s, color: theme.paper, borderColor: theme.ink, borderWidth: 0.9 });
    } else if (g.hub.shape === 'round') {
      page1.drawCircle({ x: cx, y: cy, size: g.hub.radius * s, color: theme.paper, borderColor: theme.ink, borderWidth: 0.9 });
    } else {
      const corners = tableBodyPoints(g, rot);
      const d = corners.map((p, n) => `${n === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z';
      page1.drawSvgPath(d, { x: cx, y: cy, scale: s, color: theme.paper, borderColor: theme.ink, borderWidth: 0.9 });
    }
    // Chairs — one per occupiable seat; filled = someone sits there.
    for (const c of model.chairs.get(t.table_id) ?? []) {
      const seat = g.seats[c.seat];
      if (!seat) continue;
      page1.drawCircle({
        x: cx + seat.x * s,
        y: cy - seat.y * s,
        size: chairR,
        color: c.name ? theme.seatFill : theme.paper,
        borderColor: theme.ink,
        borderWidth: 0.6,
      });
    }
    // Its name and count, placed above (`tablePlan`) so the parts' words already stand clear of them.
    for (const w of tablePlan[i]!.words) label(page1, w.text, w.x, w.y, w.size, w.f, w.color, w.maxW);
  });
  for (const u of unitTags) {
    page1.drawRectangle({ x: u.box.x0, y: u.box.y0, width: u.tw + 8, height: u.size * 1.5, color: theme.paper, borderColor: theme.accent, borderWidth: 0.7 });
    label(page1, u.text, u.mx, u.my, u.size, bold, theme.ink);
  }

  // ── The legend: one entry per unit (numbered order), then the unseated box.
  const num = (l: string) => Number(l.match(/\d+/)?.[0] ?? Number.POSITIVE_INFINITY);
  const ordered = [...model.units].sort((a, b) => num(a.label) - num(b.label) || a.label.localeCompare(b.label));
  const GAP = 14;
  const COL_W = 118;
  const LINE = 7.4;
  /** A wrapped name's later lines sit a little in, so they read as the same name. */
  const NAME_INDENT = 6;
  type Block = { title: string; meta: string; lines: Array<{ text: string; muted: boolean }>; boxed?: boolean };
  const blocks: Block[] = ordered.map((u) =>
    withheld
      ? // 🙈 Each table still listed with its seats, its names cell saying they are not shown — never "open seat" ×12.
        { title: u.label, meta: `${u.kind} · ${formatCount(u.seats)} ${u.seats === 1 ? 'seat' : 'seats'}`, lines: [{ text: NAMES_NOT_SHOWN_CELL, muted: true }] }
      : {
          title: u.label,
          meta: `${u.kind} · ${formatCount(u.seated)}/${formatCount(u.seats)}`,
          lines: u.roster.map((n) => (n ? { text: n, muted: false } : { text: 'open seat', muted: true })),
        },
  );
  if (model.unseated.length > 0) {
    blocks.push({ title: `Unseated · ${formatCount(model.unseated.length)}`, meta: '', lines: model.unseated.map((n) => ({ text: n, muted: false })), boxed: true });
  }

  let page = page1;
  // The legend starts right beside the room as drawn (a tall room leaves more width for names).
  let colLeft = ox + planW + doorGutter.right + 28;
  let colX = colLeft;
  let y = bodyTop;
  const pageCols = () => Math.floor((W - MARGIN - colLeft + GAP) / (COL_W + GAP));
  let colIdx = 0;
  const nextColumn = () => {
    colIdx += 1;
    if (colIdx >= pageCols()) {
      page = doc.addPage([W, H]);
      page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: theme.paper });
      drawHeader(page, 'SEAT PLAN · WHO SITS WHERE (CONTINUED)', null);
      colLeft = MARGIN;
      colIdx = 0;
    }
    colX = colLeft + colIdx * (COL_W + GAP);
    y = bodyTop;
  };
  for (const b of blocks) {
    // Keep a block's title with at least three of its lines.
    if (y - (16 + Math.min(3, b.lines.length) * LINE) < bodyBottom) nextColumn();
    if (b.boxed) {
      page.drawText(safe(b.title.toUpperCase()), { x: colX, y: y - 8, size: 7, font: bold, color: theme.accent });
    } else {
      page.drawText(safe(b.title), { x: colX, y: y - 9, size: 10.5, font: serif, color: theme.ink });
      const mw = font.widthOfTextAtSize(safe(b.meta), 5.6);
      page.drawText(safe(b.meta), { x: colX + COL_W - mw, y: y - 8, size: 5.6, font, color: theme.soft });
    }
    page.drawLine({ start: { x: colX, y: y - 12.5 }, end: { x: colX + COL_W, y: y - 12.5 }, thickness: 0.5, color: theme.accent });
    y -= 20;
    for (const ln of b.lines) {
      if (y - LINE < bodyBottom) {
        nextColumn();
        page.drawText(safe(`${b.title} (cont.)`), { x: colX, y: y - 8, size: 7, font: bold, color: theme.soft });
        y -= 14;
      }
      // ✂🚫 A guest's name is never cut (owner 2026-10-29, "we do not want that"): it wraps under itself, indented,
      // stepping down to the print minimum only if a line still cannot hold it — and the column takes the lines.
      const fit = fitName(safe(ln.text), {
        size: 6.2,
        floor: PRINT_MIN_BODY_PT,
        maxWidth: COL_W,
        width: (t, z) => font.widthOfTextAtSize(t, z),
      });
      const wrapped = fit.lines.length > 1 ? fitName(safe(ln.text), { size: fit.size, floor: PRINT_MIN_BODY_PT, maxWidth: COL_W - NAME_INDENT, width: (t, z) => font.widthOfTextAtSize(t, z) }) : fit;
      // A name's lines stay together in one column.
      if (y - wrapped.lines.length * LINE < bodyBottom) {
        nextColumn();
        page.drawText(safe(`${b.title} (cont.)`), { x: colX, y: y - 8, size: 7, font: bold, color: theme.soft });
        y -= 14;
      }
      wrapped.lines.forEach((t, i) => {
        page.drawText(t, { x: colX + (i ? NAME_INDENT : 0), y, size: wrapped.size, font, color: ln.muted ? lighten(theme.soft, 0.35) : theme.ink });
        y -= LINE;
      });
    }
    y -= 9;
  }

  // ── Footer on every page.
  const pages = doc.getPages();
  const credit = 'Printed from Setnayan · the same layout as the 2D and 3D plan · seating can change up to and during the event';
  const keyRest = 'linked tables print as one unit  ·  names are in the legend, not on the chairs';
  pages.forEach((pg, i) => {
    // The key: a filled chair, an empty chair, then what the plan promises.
    let kx = MARGIN + 3;
    const ky = MARGIN + 14.3;
    if (withheld) {
      // 🙈 No chair is "seated" or "open" on this sheet — who sits where is the guest list. It says why instead.
      pg.drawText(safe(`linked tables print as one unit  ·  ${GUEST_NAMES_NOT_GIVEN}`), { x: MARGIN, y: MARGIN + 12, size: 6.5, font, color: theme.soft });
    } else {
      pg.drawCircle({ x: kx, y: ky, size: 2.4, color: theme.seatFill });
      pg.drawText('seated', { x: kx + 5, y: MARGIN + 12, size: 6.5, font, color: theme.soft });
      kx += 5 + font.widthOfTextAtSize('seated', 6.5) + 10;
      pg.drawCircle({ x: kx, y: ky, size: 2.4, color: theme.paper, borderColor: theme.ink, borderWidth: 0.6 });
      pg.drawText('open seat', { x: kx + 5, y: MARGIN + 12, size: 6.5, font, color: theme.soft });
      kx += 5 + font.widthOfTextAtSize('open seat', 6.5) + 10;
      pg.drawText(keyRest, { x: kx, y: MARGIN + 12, size: 6.5, font, color: theme.soft });
    }
    pg.drawText(safe(credit), { x: MARGIN, y: MARGIN + 2, size: 6, font, color: theme.soft });
    const right = pages.length > 1 ? `SETNAYAN   ${formatCount(i + 1)} / ${formatCount(pages.length)}` : 'SETNAYAN';
    const rw = bold.widthOfTextAtSize(right, 6.5);
    pg.drawText(right, { x: W - MARGIN - rw, y: MARGIN + 2, size: 6.5, font: bold, color: theme.accent });
    if (logo) {
      const s = 9;
      pg.drawImage(logo, { x: W - MARGIN - rw - s - 4, y: MARGIN, width: s, height: (logo.height / logo.width) * s, opacity: 0.9 });
    }
  });

  return doc.save();
}
