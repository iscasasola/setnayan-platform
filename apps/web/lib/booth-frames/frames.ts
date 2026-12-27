/**
 * 🖼 THE BOOTH'S FRAMES — the pure half: which frames there are, their paper, how many poses each takes and the crop.
 *
 * Owner 27 Dec 2026 ("Yes, approve the drawings, follow your recommendations"): design of record is the specs'
 * `prototypes/photobooth_prints_and_shots_2026-12-27/`. The FRAME decides the poses — a 2×6 strip takes three, a 4×6
 * takes one — so nobody chooses in the middle of a line. The drawing half is `compose.ts` (browser only).
 */
import { CINE_ASPECT } from '../papic-photo-styles';

export type BoothFrameKey = 'garden' | 'evening' | 'capiz' | 'black_tie';
export type BoothPaper = '4x6' | '2x6';
export type Box = { x: number; y: number; w: number; h: number };

export type BoothFrame = {
  readonly key: BoothFrameKey;
  readonly label: string;
  readonly size: BoothPaper;
  readonly poses: 1 | 3;
  /** Width ÷ height of the opening a pose is seen through — the camera's corner guides use it. */
  readonly poseAspect: number;
  /** The print at 300 dpi. Garden and Capiz lie on their side; Evening and the strip stand. */
  readonly width: number;
  readonly height: number;
  /** One opening per pose, in print pixels. */
  readonly openings: readonly Box[];
};

const frame = (f: Omit<BoothFrame, 'poses' | 'poseAspect'>): BoothFrame => ({
  ...f,
  poses: f.openings.length === 3 ? 3 : 1,
  poseAspect: f.openings[0]!.w / f.openings[0]!.h,
});

export const BOOTH_FRAMES: readonly BoothFrame[] = [
  frame({ key: 'garden', label: 'Garden', size: '4x6', width: 1800, height: 1200, openings: [{ x: 84, y: 84, w: 1632, h: 842 }] }),
  frame({ key: 'evening', label: 'Evening', size: '4x6', width: 1200, height: 1800, openings: [{ x: 0, y: 0, w: 1200, h: 1800 }] }),
  frame({ key: 'capiz', label: 'Capiz window', size: '4x6', width: 1800, height: 1200, openings: [{ x: 150, y: 150, w: 1500, h: 738 }] }),
  frame({
    key: 'black_tie',
    label: 'Black tie strip',
    size: '2x6',
    width: 600,
    height: 1800,
    openings: [0, 1, 2].map((i) => ({ x: 44, y: 44 + i * 454, w: 512, h: 436 })),
  }),
];

/** The booth opens on the strip (the approved drawing); the photoman on the frame made for people standing. */
export const DEFAULT_BOOTH_FRAME: BoothFrameKey = 'black_tie';
export const DEFAULT_ROAMING_FRAME: BoothFrameKey = 'evening';

export function isBoothFrameKey(value: unknown): value is BoothFrameKey {
  return BOOTH_FRAMES.some((f) => f.key === value);
}

/** A stored or typed key → its frame; anything else → `fallback` (the booth's default). */
export function boothFrameOf(key: string | null | undefined, fallback: BoothFrameKey = DEFAULT_BOOTH_FRAME): BoothFrame {
  return BOOTH_FRAMES.find((f) => f.key === key) ?? BOOTH_FRAMES.find((f) => f.key === fallback)!;
}

/**
 * A plugged-in camera shoots standing and lying down. A lying photo in a standing frame would lose more than half of
 * itself, so a single-photo frame gives way to the one that lies the same way as the photo. A strip stays a strip.
 */
export function frameForPhoto(f: BoothFrame, w: number, h: number): BoothFrame {
  if (f.poses !== 1 || w === h || (w > h) === (f.width > f.height)) return f;
  return boothFrameOf(w > h ? 'garden' : 'evening');
}

/** "Strip · 3 poses" · "4×6 · 1 pose" — the frame picker's second line. */
export function boothFrameLine(f: Pick<BoothFrame, 'size' | 'poses'>): string {
  return `${f.size === '2x6' ? 'Strip' : '4×6'} · ${f.poses === 1 ? '1 pose' : `${f.poses} poses`}`;
}

/**
 * The part of a `sw`×`sh` photo that fills an opening of `aspect` (w ÷ h) with nothing squashed and nothing empty.
 * `focusY` 0..1 is where the cut falls top to bottom: a little above the middle, so a tall crop keeps the heads.
 */
export const POSE_FOCUS_Y = 0.4;
export function poseCrop(sw: number, sh: number, aspect: number, focusY: number = POSE_FOCUS_Y): Box {
  if (!(sw > 0) || !(sh > 0) || !(aspect > 0)) return { x: 0, y: 0, w: Math.max(0, sw || 0), h: Math.max(0, sh || 0) };
  if (sw / sh > aspect) {
    const w = sh * aspect;
    return { x: (sw - w) / 2, y: 0, w, h: sh };
  }
  const h = sw / aspect;
  return { x: 0, y: (sh - h) * Math.min(1, Math.max(0, focusY)), w: sw, h };
}

/**
 * The picture inside Cine's letterbox — the same sum the look paints its black bars with (`lib/papic-photo-styles.ts`:
 * landscape frames only, `floor((h − w ÷ CINE_ASPECT) ÷ 2)` each side). No bars → the whole photo. A few rows more go with each bar: a saved JPEG smears the bar's
 * edge into the picture, and a dark hairline would show on paper.
 */
export function cinePicture(w: number, h: number): Box {
  const picture = w / CINE_ASPECT;
  if (!(w > h) || picture >= h) return { x: 0, y: 0, w, h };
  const bar = Math.floor((h - picture) / 2) + Math.max(2, Math.round(h * 0.003));
  return { x: 0, y: bar, w, h: h - bar * 2 };
}

/**
 * A couple's names over two lines when one line will not hold them: before the "&" (or "and"), else at the space nearest
 * the middle. One word cannot break → null.
 */
export function namesInTwo(names: string): [string, string] | null {
  const t = names.replace(/\s+/g, ' ').trim();
  const amp = / (?=(?:&|and) )/i.exec(t);
  if (amp) return [t.slice(0, amp.index), t.slice(amp.index + 1)];
  const spaces = [...t.matchAll(/ /g)].map((m) => m.index);
  if (spaces.length === 0) return null;
  const at = spaces.reduce((a, b) => (Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a));
  return [t.slice(0, at), t.slice(at + 1)];
}

/** A page address as a print shows it: "setnayan.com/lenslight" — no scheme, no www, no query. */
export function printedAddress(url: string): string {
  return url.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[?#].*$/, '').replace(/\/$/, '');
}
