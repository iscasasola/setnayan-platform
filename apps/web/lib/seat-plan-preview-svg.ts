/**
 * lib/seat-plan-preview-svg.ts — the 2D seat plan's THUMBNAIL, for Prints & Tickets.
 *
 * Owner 2026-09-25 ("PRINTS & TICKETS HOLDS EVERY PRINT"): every free print
 * shows a real preview. The seat plan's file is `lib/seating-pdf.ts` (pdf-lib,
 * drawn straight to PDF), which a browser cannot show in an `<img>`. This draws
 * the same room from the same inputs — table positions through
 * `fitFloorTransform`, table shapes and chairs from `tableGeometry`, the stage,
 * the dance floor and the entrance — as a small SVG. It is the plan the PDF
 * prints, at thumbnail size; names are left to the file.
 *
 * 🐍 A joined serpentine's chairs stand along its whole curve, both sides (`serpentineUnitSeats`), as the 2D plan, the
 * print and the 3D room lay them (owner 15 Dec 2026); a serpentine saved apart is read welded (`relayJoinedSets`), as
 * the print reads it. 🔒 lib/a-serpentine-chairs-match-in-every-room.test.ts
 *
 * PURE string work.
 */
import {
  M_PER_PX,
  defaultTablePosition,
  fitFloorTransform,
  parseSerpentineSides,
  removedSeatSet,
  roomBoxM,
  rotatePoint,
  shapeHintFor,
  tableGeometry,
  type EventTableRow,
  type FloorPlanRow,
} from '@/lib/seating';
import { relayJoinedSets, serpentineSeatsOf, withUnitSeats } from '@/lib/seat-plan-engine';

const n = (v: number) => String(Math.round(v * 10) / 10);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function seatPlanPreviewSvg(input: {
  tables: EventTableRow[];
  floorPlan: FloorPlanRow;
  /** Seats taken per table id — a filled chair reads as "someone sits here". */
  seatedByTable: ReadonlyMap<string, number>;
  mode: 'moodboard' | 'blueprint';
  palette: string[];
  /**
   * 🧭 THE GUEST'S OWN TABLE, MARKED "YOU" (owner 2026-10-01, the day's Welcome
   * — prototypes/the_day_guest_phone_2026-10-01_fable.html frame 2a): the SAME
   * plan, read-only, with one ring and a YOU pin on the reader's table. Absent
   * (every print and thumbnail) → the plan is byte-for-byte what it was.
   */
  youTableId?: string | null;
  /** Fill its box (a phone page) instead of the 420×300 thumbnail size. */
  fluid?: boolean;
}): string {
  const { tables, floorPlan } = input;
  const W = 420;
  const H = 300;
  const pad = 14;
  const blueprint = input.mode === 'blueprint';
  const paper = blueprint ? '#f4f7fb' : '#fbfaf7';
  const ink = blueprint ? '#27476e' : '#1e2229';
  const accent = blueprint ? '#27476e' : input.palette[0] ?? '#c5a059';

  const venueSet = Boolean(floorPlan.venue_width_m && floorPlan.venue_length_m);
  const room = roomBoxM(floorPlan);
  const relaid = relayJoinedSets(tables, room, !room.isDefault);
  const tablePos = (t: EventTableRow, i: number) =>
    relaid[t.table_id] ??
    (t.x_pos !== null && t.y_pos !== null ? { x: Number(t.x_pos), y: Number(t.y_pos) } : defaultTablePosition(i, tables.length, !venueSet));
  const pts = tables.map(tablePos);
  const all = [...pts, { x: floorPlan.stage_x, y: floorPlan.stage_y }];
  if (floorPlan.entrance_enabled) all.push({ x: floorPlan.entrance_x, y: floorPlan.entrance_y });
  const tf = fitFloorTransform(all);
  const planW = W - pad * 2;
  const planH = H - pad * 2;
  const px = (x: number) => pad + (x / 100) * planW;
  const py = (y: number) => pad + (y / 100) * planH;

  const parts: string[] = [];
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${paper}"/>`);
  parts.push(`<rect x="${pad}" y="${pad}" width="${planW}" height="${planH}" fill="none" stroke="${ink}" stroke-opacity="0.35" stroke-width="1"/>`);
  if (floorPlan.dance_enabled) {
    const d = tf(floorPlan.dance_x, floorPlan.dance_y);
    const w = (floorPlan.dance_w / 100) * planW;
    const h = (floorPlan.dance_h / 100) * planH;
    parts.push(`<rect x="${n(px(d.x) - w / 2)}" y="${n(py(d.y) - h / 2)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${accent}" stroke-dasharray="4 3" stroke-opacity="0.7"/>`);
  }
  const st = tf(floorPlan.stage_x, floorPlan.stage_y);
  const sw = Math.max(40, (floorPlan.stage_w / 100) * planW);
  const sh = Math.max(10, (floorPlan.stage_h / 100) * planH);
  parts.push(`<rect x="${n(px(st.x) - sw / 2)}" y="${n(py(st.y) - sh / 2)}" width="${n(sw)}" height="${n(sh)}" fill="${ink}" fill-opacity="0.12" stroke="${ink}" stroke-width="0.8"/>`);
  if (floorPlan.entrance_enabled) {
    const e = tf(floorPlan.entrance_x, floorPlan.entrance_y);
    parts.push(`<rect x="${n(px(e.x) - 14)}" y="${n(py(e.y) - 4)}" width="28" height="8" fill="${accent}" fill-opacity="0.5"/>`);
  }

  // 🐍 A joined serpentine's chairs along its whole curve (each piece where the plan stands it, in metres).
  const serpSeats = serpentineSeatsOf(tables, (t) => {
    const p = pts[tables.indexOf(t)]!;
    return { x: (p.x / 100) * room.w, y: (p.y / 100) * room.d, rot: t.rotation_deg || 0, scale: M_PER_PX };
  });
  const geos = tables.map((t) =>
    withUnitSeats(
      tableGeometry(shapeHintFor(t.table_type), t.capacity, t.link_group_id != null, parseSerpentineSides(t.serpentine_sides)),
      serpSeats.get(t.table_id),
    ),
  );
  const placed = pts.map((p) => {
    const q = tf(p.x, p.y);
    return { x: px(q.x), y: py(q.y) };
  });
  const maxBox = Math.max(1, ...geos.map((g) => Math.max(g.box.w, g.box.h)));
  // 🐍 A joined serpentine is ONE table: its pieces are drawn welded, at the tables' drawing scale around the unit's
  // middle (each piece's real offset in metres → the geometry's px, `M_PER_PX`), so the chairs laid along the whole curve
  // stand on it. It is spaced from the other tables as one thing, its reach the farthest piece's. Every other table is
  // one item exactly as before (a plan with no joined serpentine draws byte-for-byte what it did).
  type Item = { at: { x: number; y: number }; reach: number; members: Array<{ i: number; dx: number; dy: number }> };
  const items: Item[] = [];
  const unitOf = new Map<string, Item>();
  tables.forEach((t, i) => {
    const g = t.link_group_id && serpSeats.has(t.table_id) ? t.link_group_id : null;
    const item = g ? unitOf.get(g) : undefined;
    if (item) item.members.push({ i, dx: 0, dy: 0 });
    else {
      const it: Item = { at: placed[i]!, reach: maxBox / 2, members: [{ i, dx: 0, dy: 0 }] };
      items.push(it);
      if (g) unitOf.set(g, it);
    }
  });
  for (const it of unitOf.values()) {
    const m = it.members.map(({ i }) => ({ x: (pts[i]!.x / 100) * room.w, y: (pts[i]!.y / 100) * room.d }));
    const mx = m.reduce((a, q) => a + q.x, 0) / m.length;
    const my = m.reduce((a, q) => a + q.y, 0) / m.length;
    it.at = {
      x: it.members.reduce((a, { i }) => a + placed[i]!.x, 0) / it.members.length,
      y: it.members.reduce((a, { i }) => a + placed[i]!.y, 0) / it.members.length,
    };
    it.members.forEach((mem, k) => {
      mem.dx = (m[k]!.x - mx) / M_PER_PX;
      mem.dy = (m[k]!.y - my) / M_PER_PX;
    });
    it.reach = maxBox / 2 + Math.max(...it.members.map((mem) => Math.hypot(mem.dx, mem.dy)));
  }
  let scale = 70 / maxBox;
  // A welded serpentine is drawn no bigger than it stands in the room (so it never grows over the stage or a wall).
  if (unitOf.size) {
    const fit = (tf(100, 0).x - tf(0, 0).x) / 100;
    scale = Math.min(scale, M_PER_PX * fit * Math.min(planW / room.w, planH / room.d));
  }
  for (let i = 0; i < items.length; i += 1) {
    let tight = Infinity;
    for (let j = 0; j < items.length; j += 1) {
      if (i !== j) tight = Math.min(tight, Math.hypot(items[i]!.at.x - items[j]!.at.x, items[i]!.at.y - items[j]!.at.y) / (items[i]!.reach + items[j]!.reach));
    }
    if (Number.isFinite(tight)) scale = Math.min(scale, 0.92 * tight);
  }
  if (!Number.isFinite(scale) || scale <= 0) scale = 70 / maxBox;
  const centers = placed.map((c) => ({ ...c }));
  for (const it of unitOf.values()) for (const mem of it.members) centers[mem.i] = { x: it.at.x + mem.dx * scale, y: it.at.y + mem.dy * scale };

  const labelled = new Set<string>();
  tables.forEach((t, i) => {
    const g = geos[i]!;
    const c = centers[i]!;
    const rot = t.rotation_deg || 0;
    const fill = blueprint ? '#ffffff' : input.palette[i % Math.max(1, input.palette.length)] ?? '#efe6d6';
    if (g.outline) {
      const d = g.outline.map((p, k) => {
        const r = rotatePoint(p, rot);
        return `${k ? 'L' : 'M'}${n(c.x + r.x * scale)} ${n(c.y + r.y * scale)}`;
      });
      parts.push(`<path d="${d.join('')}Z" fill="${fill}" fill-opacity="0.55" stroke="${ink}" stroke-width="0.7"/>`);
    } else if (g.hub.shape === 'round') {
      parts.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(g.hub.radius * scale)}" fill="${fill}" fill-opacity="0.55" stroke="${ink}" stroke-width="0.7"/>`);
    } else {
      const w = g.hub.w * scale;
      const h = g.hub.h * scale;
      parts.push(
        `<rect x="${n(c.x - w / 2)}" y="${n(c.y - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(g.hub.shape === 'pill' ? h / 2 : 1.5)}" fill="${fill}" fill-opacity="0.55" stroke="${ink}" stroke-width="0.7" transform="rotate(${n(rot)} ${n(c.x)} ${n(c.y)})"/>`,
      );
    }
    const taken = input.seatedByTable.get(t.table_id) ?? 0;
    const chairR = Math.max(1.4, 7 * scale);
    /* 🪑 A chair taken away is not drawn (QA walk, 16 Dec 2026): a round of 12 set to 10 keeps `capacity` 12 and two
       `removed_seats`, and this plan drew all 12 for the guest while find-seat, the print and the 3D rooms showed 10.
       The chairs left stay at their own seats (a seat's number is its place); a filled chair is one per seated guest,
       counted over the chairs drawn. 🔒 lib/the-guests-plan-draws-the-chairs-a-table-has.test.ts */
    const removed = removedSeatSet(t.removed_seats, t.capacity);
    let drawn = 0;
    g.seats.forEach((s, k) => {
      if (removed.has(k)) return;
      const r = rotatePoint(s, rot);
      parts.push(
        `<circle cx="${n(c.x + r.x * scale)}" cy="${n(c.y + r.y * scale)}" r="${n(chairR)}" fill="${drawn < taken ? ink : paper}" stroke="${ink}" stroke-width="0.5"/>`,
      );
      drawn += 1;
    });
    // A linked unit is ONE table (owner 2026-10-01): its name is drawn once,
    // on its first table — never once per member.
    if (t.link_group_id) {
      if (labelled.has(t.link_group_id)) return;
      labelled.add(t.link_group_id);
    }
    const label = t.link_group_label ?? t.table_label;
    parts.push(
      `<text x="${n(c.x)}" y="${n(c.y + 3)}" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-size="${n(Math.max(6, Math.min(11, 26 * scale)))}" fill="${ink}">${esc(label.length > 10 ? `${label.slice(0, 9)}…` : label)}</text>`,
    );
  });
  // The YOU mark goes on last, so no neighbour's chairs are drawn over it.
  const youAt = input.youTableId ? tables.findIndex((t) => t.table_id === input.youTableId) : -1;
  if (youAt >= 0) {
    const g = geos[youAt]!;
    const c = centers[youAt]!;
    const r = Math.max(10, (Math.max(g.box.w, g.box.h) / 2) * scale + 3);
    parts.push(
      `<circle data-you="" cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}" fill="none" stroke="${accent}" stroke-width="2.4"/>`,
    );
    const top = Math.max(9, c.y - r - 9);
    parts.push(
      `<rect x="${n(c.x - 15)}" y="${n(top - 7)}" width="30" height="14" rx="7" fill="${accent}"/>` +
        `<text x="${n(c.x)}" y="${n(top + 3.5)}" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-size="9" font-weight="700" fill="#ffffff">YOU</text>`,
    );
  }
  if (!tables.length) {
    parts.push(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-size="13" fill="${ink}" fill-opacity="0.6">No tables yet</text>`);
  }
  const size = input.fluid ? `width="100%" style="height:auto;display:block"` : `width="${W}" height="${H}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size}>${parts.join('')}</svg>`;
}
