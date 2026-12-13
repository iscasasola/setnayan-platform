/**
 * lib/floor-plan-row.ts — THE SEAT PLAN'S FLOOR ROW, READ FROM WHAT A SCREEN POSTS (moved out of `saveFloorPlan` unchanged,
 * owner 2026-10-18 round 3 of "two hosts never overwrite each other").
 *
 * `saveFloorPlan` upserted the WHOLE `event_floor_plan` row — 28 columns from the screen's copy — so an editor opened
 * before the other host (or the 3D lab beside it) moved the stage put the stage back. Now a save also sends the fields it
 * STARTED FROM (`MERGE_BASE_FIELD`, the same keys), both are read through this ONE parser, and only the columns THIS screen
 * changed are written (`changedFields`, `lib/merge-from-base.ts`). No base (an older page): the whole row, as before.
 * Pure — the action, the editor (for its base) and the test use it.
 */
type Get = (key: string) => unknown;

function clampPct(v: unknown): number | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

/**
 * 🚪 WHERE A PART IN EITHER ROOM MAY STAND, in percent of the hall canvas: -80..180. The second room (the cocktail
 * area, the Foyer at Cale-Ice) can sit OUTSIDE the hall, below it at y past 100, and the owner (6 Dec 2026) wants *"the
 * elements on a room can be dragged freely to another room"*. The cocktail room's centre, a cocktail booth, every venue
 * part (`pctPlace` in seat-plan-engine/venue-parts.ts), a sign (`event_floor_signs` CHECK) and the speakers all keep to
 * this one band. The stage, the dance floor and the entrance/service columns still clamp to the hall here (`clampPct`).
 */
export const PLACE_PCT = { min: -80, max: 180 } as const;
export function clampPlacePct(n: number): number {
  return Math.max(PLACE_PCT.min, Math.min(PLACE_PCT.max, n));
}
function placePct(v: unknown): number | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  const n = Number(v);
  return Number.isFinite(n) ? clampPlacePct(n) : null;
}

/** Every column `saveFloorPlan` writes (but `updated_at`), from the posted fields — absent ones take their defaults. */
export function floorPlanRowFrom(get: Get) {
  const stageX = clampPct(get('stage_x'));
  const stageY = clampPct(get('stage_y'));
  const entranceX = clampPct(get('entrance_x'));
  const entranceY = clampPct(get('entrance_y'));
  const entranceEnabled = get('entrance_enabled') === 'true';
  // Main-entrance geometry (migration 20270717284319): door vs walk-through.
  // The schema value stays 'tunnel'; the UI labels it "Walk-through". Depth is
  // METRES (not a percent — never route it through clampPct), clamped 1.5–8.
  const entranceKind = get('entrance_kind') === 'tunnel' ? 'tunnel' : 'door';
  const entranceDepth = ((): number => {
    const raw = get('entrance_depth_m');
    if (typeof raw !== 'string' || raw.length === 0) return 3;
    const n = Number(raw);
    if (!Number.isFinite(n)) return 3;
    return Math.max(1.5, Math.min(8, n));
  })();
  // Floor-plan kit: stage size + dance-floor zone + optional service door.
  // Sizes clamp to 2–100% so a degenerate drag can't zero an element out.
  const clampSize = (v: unknown): number | null => {
    if (typeof v !== 'string' || v.length === 0) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(2, Math.min(100, n));
  };
  const stageW = clampSize(get('stage_w'));
  const stageH = clampSize(get('stage_h'));
  const danceEnabled = get('dance_enabled') === 'true';
  const danceX = clampPct(get('dance_x'));
  const danceY = clampPct(get('dance_y'));
  const danceW = clampSize(get('dance_w'));
  const danceH = clampSize(get('dance_h'));
  const serviceEnabled = get('service_entrance_enabled') === 'true';
  const serviceX = clampPct(get('service_entrance_x'));
  const serviceY = clampPct(get('service_entrance_y'));

  // Cocktail / waiting-area room — a second room on the same canvas. Its centre
  // clamps to a WIDER band than 0–100 so the room can dock just OUTSIDE a
  // reception wall (at the entrance door) without being snapped back on-canvas.
  const cocktailEnabled = get('cocktail_enabled') === 'true';
  const cocktailX = placePct(get('cocktail_x'));
  const cocktailY = placePct(get('cocktail_y'));
  const cocktailW = clampSize(get('cocktail_w'));
  const cocktailH = clampSize(get('cocktail_h'));
  const cocktailLabelRaw = get('cocktail_label');
  const cocktailLabel =
    typeof cocktailLabelRaw === 'string' && cocktailLabelRaw.trim().length > 0
      ? cocktailLabelRaw.trim().slice(0, 80)
      : 'Cocktail Area';
  // Couple revoke switch — absent or anything but 'false' keeps vendor edit on.
  const cocktailVendorEdit = get('cocktail_vendor_edit') !== 'false';
  // Dock mode — absent or anything but 'false' keeps it linked (DB default TRUE).
  const cocktailLinked = get('cocktail_linked') !== 'false';

  // Venue dimensions (metres) — null when the couple hasn't set a room size.
  const parseDim = (v: unknown): number | null => {
    if (typeof v !== 'string' || v.length === 0) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.min(500, n);
  };
  const venueWidth = parseDim(get('venue_width_m'));
  const venueLength = parseDim(get('venue_length_m'));
  return {
    stage_x: stageX ?? 50,
    stage_y: stageY ?? 6,
    stage_w: stageW ?? 24,
    stage_h: stageH ?? 7,
    entrance_enabled: entranceEnabled,
    entrance_x: entranceX ?? 50,
    entrance_y: entranceY ?? 94,
    entrance_kind: entranceKind,
    entrance_depth_m: entranceDepth,
    dance_enabled: danceEnabled,
    dance_x: danceX ?? 50,
    dance_y: danceY ?? 55,
    dance_w: danceW ?? 22,
    dance_h: danceH ?? 18,
    service_entrance_enabled: serviceEnabled,
    service_entrance_x: serviceX ?? 97,
    service_entrance_y: serviceY ?? 50,
    cocktail_enabled: cocktailEnabled,
    cocktail_x: cocktailX ?? 50,
    cocktail_y: cocktailY ?? 40,
    cocktail_w: cocktailW ?? 30,
    cocktail_h: cocktailH ?? 22,
    cocktail_label: cocktailLabel,
    cocktail_vendor_edit: cocktailVendorEdit,
    cocktail_linked: cocktailLinked,
    venue_width_m: venueWidth,
    venue_length_m: venueLength,
  };
}
export type FloorPlanWrite = ReturnType<typeof floorPlanRowFrom>;

/** The posted fields a stored floor row reads as — what an editor that drew this row sends as its base. */
export function floorPlanFieldsOf(row: {
  stage_x: number; stage_y: number; stage_w: number; stage_h: number;
  entrance_enabled: boolean; entrance_x: number; entrance_y: number; entrance_kind: string; entrance_depth_m: number;
  dance_enabled: boolean; dance_x: number; dance_y: number; dance_w: number; dance_h: number;
  service_entrance_enabled: boolean; service_entrance_x: number; service_entrance_y: number;
  cocktail_enabled: boolean; cocktail_x: number; cocktail_y: number; cocktail_w: number; cocktail_h: number;
  cocktail_label: string; cocktail_vendor_edit: boolean; cocktail_linked: boolean;
  venue_width_m: number | null; venue_length_m: number | null;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === 'venue_width_m' || k === 'venue_length_m') continue;
    out[k] = typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v);
  }
  if (row.venue_width_m !== null && row.venue_length_m !== null && row.venue_width_m > 0 && row.venue_length_m > 0) {
    out.venue_width_m = String(row.venue_width_m);
    out.venue_length_m = String(row.venue_length_m);
  }
  return out;
}

/**
 * 🪑 THE SEAT PLAN'S OWN SETTINGS on the floor row (seat plan § 4.4 / § 4.7, migration 20271365089548): the Speakers
 * element (the entrance_* pattern) and the two ⋯ switches, "Seat new RSVPs for me" and "Suggest seats on the cards".
 * Written ONLY when the screen sends them — they are not in `floorPlanRowFrom`, so an editor that never draws them can
 * never turn the speakers off or a switch back on by saving its stage. Pure.
 */
export function seatPlanSettingsFrom(get: Get): Partial<{
  speakers_enabled: boolean;
  speakers_x: number;
  speakers_y: number;
  auto_seat_rsvps: boolean;
  seat_suggestions: boolean;
  speakers_width_m: number | null;
  speakers_length_m: number | null;
  entrance_width_m: number | null;
  service_entrance_width_m: number | null;
}> {
  const out: ReturnType<typeof seatPlanSettingsFrom> = {};
  const flag = (k: string) => {
    const v = get(k);
    return v === 'true' ? true : v === 'false' ? false : undefined;
  };
  const sp = flag('speakers_enabled');
  if (sp !== undefined) out.speakers_enabled = sp;
  // 🔊 The speakers may stand in the second room (a foyer below the hall): the room band, never the hall's 0–100, or a
  // speaker dragged into the foyer jumped back to the hall's wall on Save (7 Dec 2026).
  const sx = placePct(get('speakers_x'));
  const sy = placePct(get('speakers_y'));
  if (sx !== null && sy !== null) {
    out.speakers_x = sx;
    out.speakers_y = sy;
  }
  const rsvps = flag('auto_seat_rsvps');
  if (rsvps !== undefined) out.auto_seat_rsvps = rsvps;
  const sugg = flag('seat_suggestions');
  if (sugg !== undefined) out.seat_suggestions = sugg;
  // 📐 Every part has a size (seat plan Room step, owner 2 Dec "Yes, both"; migration 20271374645024): metres, '' = the
  // shipped default footprint (NULL). Written only when sent, like the rest of this block.
  for (const k of ['speakers_width_m', 'speakers_length_m', 'entrance_width_m', 'service_entrance_width_m'] as const) {
    const v = get(k);
    if (v === undefined || v === null) continue;
    out[k] = partSizeM(v);
  }
  return out;
}

/** 📐 A part's size in metres, as the DB CHECK holds it: NULL (the default footprint) or 0.5–60 m, on the ½ m step. */
export const PART_SIZE_MIN_M = 0.5;
export const PART_SIZE_MAX_M = 60;
export function partSizeM(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(PART_SIZE_MIN_M, Math.min(PART_SIZE_MAX_M, Math.round(n * 2) / 2));
}
