/**
 * kit/booth-chassis-specs — the 9 booth chassis as DATA: footprint, avoidance discs, sign and staff anchors. Split out
 * of `./booth-chassis` (which re-exports all of it) so the 2D readers — the guests' seat map on the Event Hub, via
 * `./booth-templates` — never import three.js, whose module-scope geometry `./booth-chassis` builds on load.
 * No imports, on purpose: 🔒 lib/the-guest-page-ships-no-three.test.ts.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Kinds + specs
// ─────────────────────────────────────────────────────────────────────────────

export type BoothChassisKind =
  | 'COUNTER'
  | 'STATION'
  | 'BUFFET'
  | 'RISER'
  | 'BACKDROP'
  | 'DESK'
  | 'DISPLAY'
  | 'VEHICLE'
  | 'CHAIR_STATION'
  | 'GARDEN';

/** A booth-local avoidance disc (metres, origin = booth centre). */
export type LocalDisc = { x: number; z: number; r: number };

/** Where a staff mascot stands, booth-local. `faceY` is the figure's heading
 *  (rotation.y — 0 faces +z, the room). `y` lifts riser performers. */
export type StaffAnchor = { x: number; z: number; y?: number; faceY: number };

export type ChassisSpec = {
  /** Footprint (metres) — drives the template's tap-target sizing (see
   *  boothHitVolume in kit/booth-templates.ts) and documents the visual
   *  span; obstacles come from `discs`. */
  w: number;
  d: number;
  /** Local avoidance discs — the slice-3 obstacle contract. Radii include
   *  the same ~0.4 m walking clearance boothObstacles has always added. */
  discs: readonly LocalDisc[];
  /** Tap-volume overrides where the default footprint-derived box (w+0.3 ×
   *  1.3 × d+0.3, floor-anchored) misses visible geometry: `h` for tall
   *  builds (backdrop panel, display back, pergola), `d`/`z` for a box that
   *  must reach past the footprint (the photo booth's front-of-booth tripod).
   *  `d`/`h` are FINAL box dims (no margin added); `z` shifts the box centre. */
  hit?: { h?: number; d?: number; z?: number };
  /** Local mount point for the sign/backdrop group (BoothSign reuse). */
  signAnchor: readonly [number, number, number];
  /** Staff spots in priority order — a template's `staff.count` takes the
   *  first N (≤ 3 per the catalog's multi-figure cap). */
  staffAnchors: readonly StaffAnchor[];
};

/**
 * The 9 chassis specs. Footprints stay in the family of the shared
 * BOOTH_FOOTPRINT_M (2×1 m), but the wider bodies (VEHICLE 2.6 · RISER
 * 2.4×2.0 · BACKDROP 2.4×1.8) extend past the old fixed 2.3×1.3×1.3 tap box —
 * every 3D surface now sizes its hit volume from these specs via
 * boothHitVolume (kit/booth-templates.ts) so no chassis has dead tap zones.
 * The wider bodies also carry a second (or third) disc to keep their ends —
 * and front-of-booth props/staff — solid to walkers.
 */
export const CHASSIS_SPECS: Record<BoothChassisKind, ChassisSpec> = {
  COUNTER: {
    w: 2.0,
    d: 1.0,
    discs: [{ x: 0, z: 0, r: 1.4 }],
    signAnchor: [0, 0, 0],
    staffAnchors: [{ x: 0, z: -0.62, faceY: 0 }],
  },
  STATION: {
    w: 2.0,
    d: 1.1,
    discs: [{ x: 0, z: 0, r: 1.4 }],
    // Front-extended + raised tap volume: arcade_games' claw cabinet reaches
    // z ≈ 1.03 and fireworks' starburst sign tops out ≈ 1.5 m — the default
    // footprint box (z ±0.7, y ≤ 1.25) left both hero props untappable.
    hit: { h: 1.7, d: 1.8, z: 0.2 },
    signAnchor: [0, 0, 0],
    staffAnchors: [
      { x: 0.15, z: -0.62, faceY: 0 },
      { x: -0.7, z: -0.55, faceY: 0.35 },
    ],
  },
  // 2026-07-08 owner polish: catering is "a LONG table of food" — a draped
  // buffet spread, not a work station. Two servers stand behind the run.
  BUFFET: {
    w: 3.4,
    d: 1.0,
    discs: [
      { x: -0.85, z: 0, r: 1.15 },
      { x: 0.85, z: 0, r: 1.15 },
    ],
    signAnchor: [0, 0, -0.05],
    staffAnchors: [
      { x: -0.6, z: -0.6, faceY: 0 },
      { x: 0.7, z: -0.6, faceY: 0 },
    ],
  },
  RISER: {
    w: 2.4,
    d: 2.0,
    discs: [{ x: 0, z: 0, r: 1.6 }],
    signAnchor: [0, 0, -0.35],
    // Performers stand ON the platform (y = deck height), facing the room.
    staffAnchors: [
      { x: 0, z: 0.15, y: 0.18, faceY: 0 },
      { x: -0.72, z: -0.32, y: 0.18, faceY: 0.2 },
      { x: 0.72, z: -0.32, y: 0.18, faceY: -0.2 },
    ],
  },
  BACKDROP: {
    w: 2.4,
    d: 1.8,
    discs: [
      { x: -0.6, z: -0.5, r: 1.0 },
      { x: 0.6, z: -0.5, r: 1.0 },
      // Front lobes — cover the photo_booth template's room-side tripod
      // (booth-local 0.4, 1.15) + greeter anchor (0.95, 0.45), both of which
      // the two panel lobes miss (the pre-template generic r=1.4 disc covered
      // them; without this, walkers path straight through the camera). The
      // mirrored −x lobe covers front-of-booth props on the OTHER side — the
      // ceremony_venue chapel arch's left pew (world −1.065, 0.675) and the
      // −x half of the activity-zone pad (dance marks, LED tile) — which the
      // +x lobe alone left walkable.
      { x: 0.55, z: 0.75, r: 1.0 },
      { x: -0.55, z: 0.75, r: 1.0 },
    ],
    // Tall + deep tap volume: the panel tops out ~2.24 m and the tripod sits
    // ~1.15–1.35 m in FRONT of centre — the default 1.3-tall, footprint-deep
    // box would leave both untappable.
    hit: { h: 2.4, d: 2.5, z: 0.35 },
    // Lifted above the 2.24 m frame — at the default hang height the board
    // would hide behind the backdrop panel itself.
    signAnchor: [0, 0.85, 0.35],
    staffAnchors: [{ x: 0.95, z: 0.45, faceY: -0.7 }],
  },
  DESK: {
    w: 1.8,
    d: 1.0,
    discs: [{ x: 0, z: 0, r: 1.3 }],
    hit: { h: 2.0 }, // display board tops out ~1.88 m
    signAnchor: [0, 0, 0],
    staffAnchors: [{ x: 0, z: -0.55, faceY: 0 }],
  },
  DISPLAY: {
    w: 2.0,
    d: 0.9,
    discs: [{ x: 0, z: 0, r: 1.35 }],
    // h: back panel tops out ~2.17 m. d/z: every attire/jewellery template
    // stands its hero forms/racks/vitrines in FRONT of the plinth (z 0.6–0.68
    // + ~0.25 m prop extent ≈ 0.93) — past the default z ±0.6 box.
    hit: { h: 2.3, d: 1.55, z: 0.18 },
    signAnchor: [0, 0, 0],
    staffAnchors: [{ x: 0.85, z: 0.3, faceY: -0.6 }],
  },
  VEHICLE: {
    w: 2.6,
    d: 1.3,
    hit: { h: 1.5 }, // truck body tops out ~1.30 m (cab ends covered by w)
    discs: [
      { x: -0.65, z: 0, r: 1.1 },
      { x: 0.65, z: 0, r: 1.1 },
    ],
    signAnchor: [0, 0, -0.1],
    staffAnchors: [{ x: 0.35, z: 0.75, faceY: 0 }],
  },
  CHAIR_STATION: {
    w: 2.0,
    d: 1.2,
    discs: [{ x: 0, z: 0, r: 1.4 }],
    signAnchor: [0, 0, 0],
    staffAnchors: [{ x: 0.55, z: 0.35, faceY: -0.9 }],
  },
  GARDEN: {
    w: 2.2,
    d: 1.4,
    hit: { h: 2.2 }, // pergola beam + foliage top out ~2.1 m
    discs: [
      { x: -0.5, z: 0, r: 1.05 },
      { x: 0.5, z: 0, r: 1.05 },
    ],
    signAnchor: [0, 0, -0.2],
    // Clear of the x=±0.85 planters — the florist stands in the pergola gap.
    staffAnchors: [{ x: 0.3, z: 0.55, faceY: -0.35 }],
  },
};
