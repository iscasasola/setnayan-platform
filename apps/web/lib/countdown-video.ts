/**
 * apps/web/lib/countdown-video.ts — ⏳ THE EVENT ULTRA COUNTDOWN VIDEO: its timeline, its three screen shapes and its
 * locked look (owner, planning session 7 Dec 2026, every rule FINAL).
 *
 * A 5-minute countdown that plays on the venue screen before the couple's entrance. The couple's photos sit on the
 * event's motif colour as overlapping white instant prints with a small tilt; ONE print swaps every 5 s while the rest
 * stay. A Fraunces Light clock runs top-right with a gold line that empties over the five minutes. In the last 10 s the
 * photos dim away on espresso and one huge numeral counts 10…1; at 0 the numeral becomes the couple's names. SILENT —
 * the DJ plays the song. Rendered in the couple's browser on the shipped reel engine (lib/reel-render.ts,
 * `renderPaintedVideo`), ₱0 server cost.
 *
 * PURE and import-free: the maths here is what the unit tests hold (60 × 5 s, the last-10-s switch, the at-0 frame).
 * The canvas drawing lives in lib/countdown-video-painter.ts and reads only what this file answers.
 */

/* ── The clock ────────────────────────────────────────────────────────────────────────────────────────────────── */

/** The countdown itself: 5:00 → 0:00. */
export const COUNTDOWN_SECONDS = 300;

/** One print swaps every 5 s (owner: 60 photos × 5 s = 300 s = 5 minutes). */
export const SWAP_EVERY_SEC = 5;

/** The couple is asked for 60 photos: each one shown once. */
export const COUNTDOWN_PHOTOS_ASKED = 60;

/**
 * 🧮 BUILDER'S CALL (the owner left "fewer than 60" to the build): a render is allowed from 30 photos. The 60 places
 * in the run are always filled, so with fewer photos the list repeats IN ORDER (photo 31 is photo 1 again). Even at 30
 * a repeat comes back 150 s after it left — the board (at most 5 prints) never shows the same photo twice at once.
 * Under 30 the page asks for more rather than repeat a handful of photos four times.
 */
export const COUNTDOWN_PHOTOS_MIN = 30;

/** The last 10 seconds: the photos dim away and one huge numeral counts 10…1. */
export const FINAL_COUNT_SEC = 10;

/** How long the photos take to dim away on espresso at the start of the last 10 s. */
export const DIM_SEC = 1;

/**
 * 🧮 BUILDER'S CALL: the file holds the couple's names for 5 s after 0:00, so the operator has a beat to cut to the
 * entrance and the screen never drops to black on the 0. The countdown is still exactly 5:00.
 */
export const NAMES_HOLD_SEC = 5;

/** The whole file: the 5-minute countdown plus the names' hold. This product's own cap — NOT the 30 s reel cap. */
export const COUNTDOWN_VIDEO_SEC = COUNTDOWN_SECONDS + NAMES_HOLD_SEC;

/** Frames per second. Every LED player reads 30. */
export const COUNTDOWN_VIDEO_FPS = 30;

/**
 * Bits per second. The frame is mostly still (prints and a clock), so 4 Mb/s is clean at 1080 lines and keeps the
 * 5-minute file near 150 MB at worst (variable bitrate usually lands well under).
 */
export const COUNTDOWN_VIDEO_BITRATE = 4_000_000;

/** How long a print takes to land (and the one it covers to fade). */
export const SWAP_ANIM_SEC = 0.7;

/** At the start the first prints are dealt one after another, this far apart. */
export const DEAL_STAGGER_SEC = 0.35;

/* ── The three screen shapes ──────────────────────────────────────────────────────────────────────────────────── */

export type CountdownShape = '16:9' | '4:3' | '9:16';

export const COUNTDOWN_SHAPE_ORDER: readonly CountdownShape[] = Object.freeze(['16:9', '4:3', '9:16']);

/** One print's place on the board: its centre as a fraction of the frame, and its width as a fraction of the short edge. */
export type PrintSlot = { cx: number; cy: number };

export type ShapeSpec = {
  width: number;
  height: number;
  /** The words a person reads for this shape. */
  label: string;
  /** Where it fits, in the couple's words. */
  hint: string;
  /** The print's frame width as a fraction of the frame's SHORT edge. */
  printWidth: number;
  /** Where each print sits (one entry per print on the board). The order is the order photos are dealt. */
  slots: readonly PrintSlot[];
};

/**
 * The owner's three shapes: 16:9 (~5 prints), 4:3 (~4), 9:16 (~3 stacked). The places keep clear of the clock's corner
 * (top-right) and overlap their neighbours, like prints dropped on a table.
 */
export const COUNTDOWN_SHAPES: Readonly<Record<CountdownShape, ShapeSpec>> = Object.freeze({
  '16:9': {
    width: 1920,
    height: 1080,
    label: 'Wide · 16:9',
    hint: 'Most LED walls and TVs',
    printWidth: 0.42,
    slots: [
      { cx: 0.15, cy: 0.54 },
      { cx: 0.32, cy: 0.62 },
      { cx: 0.49, cy: 0.52 },
      { cx: 0.66, cy: 0.6 },
      { cx: 0.83, cy: 0.69 },
    ],
  },
  '4:3': {
    width: 1440,
    height: 1080,
    label: 'Classic · 4:3',
    hint: 'Projectors and older screens',
    printWidth: 0.42,
    slots: [
      { cx: 0.18, cy: 0.54 },
      { cx: 0.39, cy: 0.6 },
      { cx: 0.59, cy: 0.53 },
      { cx: 0.8, cy: 0.66 },
    ],
  },
  '9:16': {
    width: 1080,
    height: 1920,
    label: 'Tall · 9:16',
    hint: 'Standing screens and phones',
    printWidth: 0.52,
    slots: [
      { cx: 0.42, cy: 0.385 },
      { cx: 0.57, cy: 0.6 },
      { cx: 0.44, cy: 0.805 },
    ],
  },
});

export function isCountdownShape(v: unknown): v is CountdownShape {
  return v === '16:9' || v === '4:3' || v === '9:16';
}

/* ── The polaroid print ──────────────────────────────────────────────────────────────────────────────────────── */

/** The white border on the top and sides, as a fraction of the print's width. */
export const PRINT_BORDER = 0.06;
/** The deeper bottom border of an instant print. */
export const PRINT_BOTTOM = 0.26;
/** Frame height ÷ frame width: border + a square picture + the deep bottom. */
export const PRINT_ASPECT = PRINT_BORDER + (1 - 2 * PRINT_BORDER) + PRINT_BOTTOM;

/**
 * The small deterministic tilt, −4°…+4° — the same rule as the shipped polaroid wall
 * (app/wall/[eventId]/_components/wall-projection.tsx, `((i * 41) % 9) - 4`), keyed by the photo's place in the run so
 * a render is the same every time.
 */
export function printTiltDeg(appearance: number): number {
  const i = Math.max(0, Math.floor(appearance));
  return ((i * 41) % 9) - 4;
}

/* ── The run: which photo lands where, and when ───────────────────────────────────────────────────────────────── */

/** One photo landing on the board. */
export type Appearance = {
  /** Its place in the run, 0…59. */
  k: number;
  /** Which of the couple's photos (index into their ordered list). */
  photo: number;
  /** Which print place it lands on. */
  slot: number;
  /** When it lands, in seconds from the start. */
  at: number;
};

/**
 * The 60 landings. The first `prints` are dealt one after another at the start (0 s, 0.35 s, …) so the board is full
 * from the first second; after that ONE print swaps every 5 s, always replacing the oldest print on the board. With
 * 60 photos each is shown once and the last lands at 5 × (60 − prints) s — before the last-10-s dim. Fewer photos repeat
 * in order (see `COUNTDOWN_PHOTOS_MIN`).
 */
export function countdownRun(prints: number, photoCount: number): Appearance[] {
  if (prints < 1 || photoCount < 1) return [];
  const out: Appearance[] = [];
  for (let k = 0; k < COUNTDOWN_PHOTOS_ASKED; k++) {
    const at = k < prints ? k * DEAL_STAGGER_SEC : SWAP_EVERY_SEC * (k - prints + 1);
    out.push({ k, photo: k % photoCount, slot: k % prints, at: round3(at) });
  }
  return out;
}

/** One print as it stands at an instant: the photo on it, and (while it lands) the one it is covering. */
export type BoardPrint = {
  slot: number;
  current: Appearance;
  /** The print it replaced, still fading under it while `landing` < 1. Null once landed, or on the first deal. */
  previous: Appearance | null;
  /** 0 → 1 over `SWAP_ANIM_SEC` after `current.at`; 1 = settled. */
  landing: number;
};

/**
 * The board at time `t`: every print place that holds a photo, oldest landing first (so the newest is drawn on top).
 * Pure — the painter draws exactly this.
 */
export function boardAt(t: number, run: readonly Appearance[], prints: number): BoardPrint[] {
  const board: BoardPrint[] = [];
  for (let s = 0; s < prints; s++) {
    let current: Appearance | null = null;
    let previous: Appearance | null = null;
    for (const a of run) {
      if (a.slot !== s || a.at > t) continue;
      if (!current || a.at >= current.at) {
        previous = current;
        current = a;
      }
    }
    if (!current) continue;
    const landing = clamp01((t - current.at) / SWAP_ANIM_SEC);
    board.push({ slot: s, current, previous: landing < 1 ? previous : null, landing });
  }
  return board.sort((a, b) => a.current.at - b.current.at);
}

/** The photos a frame at `t` draws (current and still-fading), so the painter can hold just these in memory. */
export function photosOnBoard(t: number, run: readonly Appearance[], prints: number): Set<number> {
  const keep = new Set<number>();
  for (const p of boardAt(t, run, prints)) {
    keep.add(p.current.k);
    if (p.previous) keep.add(p.previous.k);
  }
  return keep;
}

/* ── The clock face at an instant ─────────────────────────────────────────────────────────────────────────────── */

export type ClockFace =
  /** 5:00 → 0:11 — photos on the motif, the M:SS clock top-right. */
  | { phase: 'clock'; text: string; minutes: string; seconds: string; lineLeft: number; dim: 0 }
  /** The last 10 s — one huge numeral 10…1, the photos dimming away over the first second. */
  | { phase: 'final'; number: number; lineLeft: number; dim: number }
  /** 0:00 and after — the couple's names. */
  | { phase: 'names'; lineLeft: 0; dim: 1 };

/** Whole seconds left on the clock at time `t` — rounded UP, so the clock reads 5:00 for the whole first second. */
export function secondsLeft(t: number): number {
  return Math.max(0, Math.ceil(COUNTDOWN_SECONDS - t - 1e-9));
}

/** M:SS, the way the clock reads it (5:00, 4:59 … 0:11). */
export function formatClock(seconds: number): { text: string; minutes: string; seconds: string } {
  const s = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(s / 60));
  const secs = String(s % 60).padStart(2, '0');
  return { text: `${minutes}:${secs}`, minutes, seconds: secs };
}

/** What the clock shows at time `t` (seconds from the start of the file). */
export function clockAt(t: number): ClockFace {
  const left = secondsLeft(t);
  const lineLeft = clamp01((COUNTDOWN_SECONDS - t) / COUNTDOWN_SECONDS);
  if (left <= 0) return { phase: 'names', lineLeft: 0, dim: 1 };
  if (left <= FINAL_COUNT_SEC) {
    const intoFinal = t - (COUNTDOWN_SECONDS - FINAL_COUNT_SEC);
    return { phase: 'final', number: left, lineLeft, dim: clamp01(intoFinal / DIM_SEC) };
  }
  const f = formatClock(left);
  return { phase: 'clock', ...f, lineLeft, dim: 0 };
}

/** Frame `f`'s time in seconds. */
export function frameTime(frame: number, fps: number = COUNTDOWN_VIDEO_FPS): number {
  return frame / fps;
}

/** The number of frames in the whole file. */
export function countdownFrameCount(fps: number = COUNTDOWN_VIDEO_FPS): number {
  return Math.round(COUNTDOWN_VIDEO_SEC * fps);
}

/* ── The locked look (owner 7 Dec 2026) ───────────────────────────────────────────────────────────────────────── */

/**
 * The colours the file is painted in. A video is a picture, not a page: these are burned into the pixels, so they
 * live here as the product's own data (the same rule as the event themes' maps in lib/), never in a component.
 *   · espresso — the clock's digits and the last-10-s ground;
 *   · atelier gold — the clock's colon and its emptying line;
 *   · deep gold — the couple's own line above the clock (Fraunces italic);
 *   · rule gold — the short rule under the big numeral and the names' ampersand (the event page's Big number);
 *   · ivory — the big numeral and the names, and the ground when the event has no motif colour;
 *   · print — the instant print's white frame.
 */
export const COUNTDOWN_LOOK = Object.freeze({
  espresso: '#2C2A29',
  atelierGold: '#A9834B',
  deepGold: '#8C6932',
  ruleGold: '#CBA766',
  ivory: '#F7F4EE',
  print: '#FFFFFF',
  printShadow: 'rgba(44, 42, 41, 0.28)',
});

/** The ground: the event's motif colour when it is a readable #RRGGBB, otherwise soft ivory. Never a guess. */
export function countdownGround(motif: string | null | undefined): string {
  const v = typeof motif === 'string' ? motif.trim() : '';
  return /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : COUNTDOWN_LOOK.ivory;
}

/** The longest line the couple may write above the clock. */
export const COUNTDOWN_CAPTION_MAX = 40;

/**
 * The couple's optional line above the clock, cleaned: trimmed, one line, at most `COUNTDOWN_CAPTION_MAX` characters.
 * Empty → null: the file then draws NO line (there is no default text).
 */
export function cleanCaption(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.replace(/\s+/g, ' ').trim().slice(0, COUNTDOWN_CAPTION_MAX).trim();
  return v.length > 0 ? v : null;
}

/**
 * The names drawn at 0:00, from the event's own names: two names → "A & B" (the ampersand in gold), one name → that
 * name, none → nothing (the frame keeps the gold rule alone; nothing is invented).
 */
export function namesAtZero(names: ReadonlyArray<string | null | undefined>): string[] {
  return names.map((n) => (typeof n === 'string' ? n.trim() : '')).filter((n) => n.length > 0).slice(0, 2);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
