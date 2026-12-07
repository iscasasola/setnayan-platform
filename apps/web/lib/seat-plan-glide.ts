/**
 * seat-plan-glide.ts — the seat plan's 2D ↔ 3D switch is ONE continuous glide through the shared top view.
 *
 * Owner, 4 Dec 2026, on the approved drawing ("Seat Plan 2D ↔ 3D", artifact UAE1YVazvgSQPjk3GLRFZg): into 3D the
 * camera starts straight down over the room (north up, like the 2D plan), the 2D plan fades, and the camera glides out
 * to the room view while the room rises — floor, walls and stage, then tables, then chairs, then guests. Back to 2D it
 * runs the other way: the turn back to north-up happens DURING the descent, everything sinks (guests first, walls
 * last) and the 2D plan fades in over the last of it. A tap mid-move reverses from where it is. Reduced motion: a cut.
 *
 * ⏱ The pace is the drawing's "Slow motion ×4", which the owner picked as THE speed ("slow motion x4 is the effect
 * i wanted"). It is a deliberate exception to the motion standard's 700 ms ceiling — a camera move through a whole
 * room, not a control — and every number below is that drawing's ×4 timing.
 *
 * This file holds no three.js: the room (`seating-lab-3d.tsx`) reads `seatGlide` every frame, and the editor
 * (`seating-editor.tsx`) asks for a glide with `requestSeatGlide`.
 */

/** The glide's curve: slow in, slow out (the drawing's `--ease-glide`). Not Settle: Settle leaves rest at full speed. */
export const GLIDE_CURVE = [0.45, 0, 0.25, 1] as const;

export const GLIDE_IN = {
  /** the 2D plan's fade, under the camera's slow start */
  fadeMs: 1280,
  /** the camera, top view → the room view */
  cameraMs: 4400,
  /** each layer's rise */
  riseMs: 2600,
  /** between one layer and the next */
  gapMs: 560,
  /** the floor starts rising once the plan has begun to fade */
  firstRiseMs: 600,
} as const;

export const GLIDE_OUT = {
  /** the camera back to the top view — the open mirrored at 80 % */
  cameraMs: 3520,
  /** more when the room was turned, so the unwind never whips */
  turnedExtraMs: 800,
  /** each layer's sink, guests first */
  sinkMs: 2080,
  gapMs: 440,
  /** the 2D plan fades in over the last of the descent */
  fadeMs: 1200,
  fadeLeadMs: 960,
  /** the 3D layer hides this long after the camera lands */
  doneAfterMs: 320,
} as const;

/** The rise layers, in the order they come up. */
export const GLIDE_LAYERS = ['room', 'tables', 'chairs', 'guests'] as const;
export type GlideLayer = 0 | 1 | 2 | 3;

/** A flat layer is not quite zero, so surfaces never flicker into the floor (invisible from straight above). */
export const GLIDE_FLAT = 0.02;

/** cubic-bezier(x1, y1, x2, y2) as a function of progress, for the frame loop. */
export function glideEase(x: number): number {
  const [x1, y1, x2, y2] = GLIDE_CURVE;
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const B = (t: number, a: number, b: number) => {
    const u = 1 - t;
    return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
  };
  const dB = (t: number, a: number, b: number) => {
    const u = 1 - t;
    return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
  };
  let t = x;
  for (let i = 0; i < 8; i++) {
    const e = B(t, x1, x2) - x;
    const d = dB(t, x1, x2);
    if (Math.abs(e) < 1e-5 || d === 0) break;
    t -= e / d;
  }
  return B(Math.min(1, Math.max(0, t)), y1, y2);
}

/** When each layer starts and how long it takes, for one direction. Into 3D the room rises first; out, guests sink first. */
export function layerTiming(dir: 'in' | 'out', layer: GlideLayer): { delayMs: number; durMs: number } {
  if (dir === 'in') return { delayMs: GLIDE_IN.firstRiseMs + GLIDE_IN.gapMs * layer, durMs: GLIDE_IN.riseMs };
  return { delayMs: GLIDE_OUT.gapMs * (3 - layer), durMs: GLIDE_OUT.sinkMs };
}

/** How long the camera takes back to the top view — longer when the room was turned. */
export function outCameraMs(turned: boolean): number {
  return GLIDE_OUT.cameraMs + (turned ? GLIDE_OUT.turnedExtraMs : 0);
}

/** The whole glide, end to end — the editor's fallback for a room that never answers. */
export const GLIDE_IN_TOTAL_MS = Math.max(GLIDE_IN.cameraMs, layerTiming('in', 3).delayMs + GLIDE_IN.riseMs);
export const GLIDE_OUT_TOTAL_MS = outCameraMs(true) + GLIDE_OUT.doneAfterMs;

/** The shortest way round: an angle folded into (−π, π]. */
export function shortestTurn(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

/**
 * How far from a straight-down camera (vertical field of view `fovDeg`) the room `w × d` metres fills a `width × height`
 * px view with a 14 px margin — the 2D plan's fit, so the first 3D frame and the last 2D frame line up.
 */
export function topViewDistance(room: { w: number; d: number }, width: number, height: number, fovDeg: number): number {
  const px = Math.max(1e-3, Math.min((width - 28) / room.w, (height - 28) / room.d));
  return height / 2 / px / Math.tan((fovDeg * Math.PI) / 360);
}

/**
 * The room box the 2D plan draws (`[data-seat-room-wall]`), in the 3D world: its size in metres and where its centre
 * stands. Usually the whole 3D room, centred. On a free board whose 3D room grew to hold tables past 0–100 %
 * (`freeBoard3D`), the 2D box is only part of that room and sits off its centre.
 */
export type GlidePlanBox = { w: number; d: number; centre: { x: number; z: number } };
type ScreenRect = { left: number; top: number; width: number; height: number };

/**
 * 📐 The straight-down view that lands the 3D room ON the 2D plan (owner walk, 4 Dec 2026: a fitted guess drew the room
 * ~25 % bigger than the plan, so the cross-fade jumped). The 2D room box's width on screen over its width in metres is
 * the scale; its centre's offset from the canvas centre is the pan, read from the box's own centre in the world, never
 * the world origin. So a grown free board, whose world origin is the grown room's centre, still lands on the plan at
 * the plan's scale. Null when no box can be measured (then the room is fitted to the canvas).
 */
export function topPoseOnPlan(
  b: ScreenRect,
  c: ScreenRect,
  box: GlidePlanBox,
  fovDeg: number,
): { dist: number; target: { x: number; z: number } } | null {
  if (!(c.height > 0) || !(b.height > 0) || !(box.w > 0)) return null;
  const px = b.width / box.w;
  if (!(px > 0.5)) return null;
  const dx = b.left + b.width / 2 - (c.left + c.width / 2);
  const dy = b.top + b.height / 2 - (c.top + c.height / 2);
  return {
    dist: c.height / 2 / px / Math.tan((fovDeg * Math.PI) / 360),
    target: { x: box.centre.x - dx / px, z: box.centre.z - dy / px },
  };
}

/* ── The one shared state ─────────────────────────────────────────────────────────────────────────────────────── */

export type SeatGlideDir = 'in' | 'out';

/** Read by the room every frame. `heights` are the four layers' rise (1 = full height); `pending` is a request the
 *  room has not picked up yet. */
export type SeatGlideAsk = { dir: SeatGlideDir; fresh: boolean };
export const seatGlide: { pending: SeatGlideAsk | null; heights: [number, number, number, number] } = {
  pending: null,
  heights: [1, 1, 1, 1],
};

/** Asked by the room when it picks a request up, and fired by it when a glide back to 2D has landed. */
export const SEAT_GLIDE_EVENT = 'setnayan:seat-plan-glide';
export const SEAT_GLIDE_LANDED_EVENT = 'setnayan:seat-plan-glide-landed';

/**
 * The editor asks for a glide. A room already on screen hears the event; a room that mounts later reads `pending`.
 * `fresh` (into 3D from the 2D plan, not a reversal) starts the room flat and the camera at the top view; a reversal
 * starts from wherever the glide had got to.
 */
export function requestSeatGlide(dir: SeatGlideDir, fresh = false): void {
  seatGlide.pending = { dir, fresh };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SEAT_GLIDE_EVENT, { detail: dir }));
}

/** The room takes the request (null when there is none). */
export function takeSeatGlide(): SeatGlideAsk | null {
  const d = seatGlide.pending;
  seatGlide.pending = null;
  return d;
}
