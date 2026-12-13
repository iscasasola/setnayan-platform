/**
 * apps/web/lib/papic-photo-styles.ts
 *
 * Papic camera STYLES — the in-capture "look" engine.
 *
 * 📸 EACH LOOK PLAYS ITS TRUE ROLE — owner 2026-12-05 (DECISION_LOG "PAPIC LOOKS PLAY
 * THEIR TRUE ROLES"; study `Papic_Looks_True_Roles_Study_2026-12-05.md`, drawing
 * `prototypes/papic_looks_true_roles_2026-12-05.html`): *"each theme must have a unique
 * feature that actually makes those shots more realistic … not just color grading"*.
 * Each look imitates a real camera, film or light, not a colour filter:
 *
 *   ORIG  — a flagship phone camera: local tone map (faces in shade lifted, lights held)
 *   RETRO — a flash compact on Kodak Gold: the shutter DRAGS (lights trail, people stay
 *           sharp), halation, grain that follows exposure, the amber date stamp
 *   MONO  — a studio portrait on Tri-X: people relit by a key light, the room taken
 *           down to one dark backdrop, mid-tone grain
 *   CINE  — anamorphic cinema: horizontal blue streaks from point lights only, red
 *           halation, print-film curves, 2.39:1 bars on a landscape frame
 *   FLASH — a direct on-camera party flash: people lit flat and bright to one level,
 *           the room held under them, a hard shadow beside the subject
 *   LOMO  — the LC-A toy lens: soft, colour-fringed corners, dying edges, a light
 *           leak different on every frame. 🔒 HIDDEN FROM THE PICKER (owner 2026-12-05,
 *           "Flash replaces Lomo"); events that already chose it keep it.
 *
 * 🔑 ZERO SETUP — owner: *"we do not want people setting them up … systematically
 * produce the best output for each shot"*. The guest only presses the shutter. Each
 * look MEASURES the shot (light, motion between live frames, where the people are)
 * and picks its technique, with a fallback when an input is missing.
 *
 * 🎞 ONE ROLL — owner: *"consistent across the whole event"*. Every look first runs
 * `normaliseBase` (measured noise removed, colour to a neutral target, exposure to one
 * target, a backlit room held). Per-shot decisions change TECHNIQUE only, never the
 * grade, so a cheap Android under tungsten and an iPhone by the window land on the
 * same roll.
 *
 * Optional per-shot inputs (`PapicShotInputs`), each with a fallback when absent:
 *   trail — the brightest of the next live frames (Retro's drag); absent → sharp frame
 *   mask  — a 0..1 person mask, full frame size (Mono, Flash, the base's exposure);
 *           absent → each look's no-person version
 *   faces — face centres + radii (Mono's key light); absent → mask-only relight
 *   seed  — per-shot randomness (grain offset, Lomo's leak); absent → random
 *
 * TWO entry points, by design:
 *
 *   1. cssPreviewFilter(style)  — a `filter:` string approximating the look
 *      (CSS can't do grain / bloom / relight / trails); the captured photo is the
 *      exact thing. On the LIVE <video> it is read through liveViewFilter(style).
 *      It is NOT free there: a CSS filter on a QHD video is a GPU pass on every
 *      frame (owner 2026-12-04, "the phone is overheating when camera is open"),
 *      so the plain look (ORIG) draws none.
 *
 *   2. applyPapicStylePixels(data, w, h, style, inputs?) — the EXACT per-pixel
 *      pipeline, run ONCE on the still frame, in a Web Worker
 *      (lib/papic-upload/develop.worker.ts). Mutates the pixels in place.
 *
 * Integration contract (load-bearing — see capture components):
 *   • Faces are embedded for auto-tag from the CLEAN frame, BEFORE styling.
 *   • Never destructively crop. CINE paints 2.39:1 bars (frame size and every
 *     face box unchanged).
 *   • V1 has no video render pipeline, so clip BODIES stay un-styled.
 *
 * Perf: frames are ~3.7 MP (2560×1440 — `HI_RES` in lib/use-papic-camera.ts). The
 * study measured each look at 160–380 ms on an M1 Pro in Chromium, modelled at
 * ~1–1.5 s on a mid phone; nothing is added to the live view. Every heavy blur runs
 * on a 1/4 or 1/8 size plane. Re-measure on a real phone and on Safari before
 * changing a radius.
 *
 * Note on the `!` non-null assertions in the hot loops: this repo runs
 * `noUncheckedIndexedAccess`, so a typed-array read types as `number | undefined`.
 * Every read here is bounds-clamped, so the assertion is correct.
 */

export type PapicStyle = 'ORIG' | 'RETRO' | 'MONO' | 'CINE' | 'FLASH' | 'LOMO';

export interface PapicStyleMeta {
  id: PapicStyle;
  /** Chip label shown on the capture chrome. */
  label: string;
  /** One-line paparazzo-facing description of the look. */
  blurb: string;
  /** Cheap live-preview approximation for the <video> element. */
  cssPreview: string;
}

/** The looks a couple can PICK — clean first, then the four creative looks (owner 2026-12-05: five, Flash in place of Lomo). */
export const PAPIC_STYLES: readonly PapicStyleMeta[] = [
  {
    id: 'ORIG',
    label: 'Orig',
    blurb: 'What your eyes saw — faces in shade lifted, lights held',
    cssPreview: 'contrast(1.06) saturate(1.1) brightness(1.005)',
  },
  {
    id: 'RETRO',
    label: 'Retro',
    blurb: 'Kodak film compact — light trails, warm grain, date stamp',
    cssPreview: 'sepia(0.16) saturate(1.05) contrast(0.92) brightness(1.05)',
  },
  {
    id: 'MONO',
    label: 'Mono',
    blurb: 'Studio black & white — people lit, room dark',
    cssPreview: 'grayscale(1) contrast(1.24) brightness(1.04)',
  },
  {
    id: 'CINE',
    label: 'Cine',
    blurb: 'Cinema lens — light streaks, film colour, widescreen',
    cssPreview: 'contrast(1.14) saturate(1.12) brightness(0.99) hue-rotate(-6deg)',
  },
  {
    id: 'FLASH',
    label: 'Flash',
    blurb: 'Party flash — people bright, the room falls dark',
    cssPreview: 'contrast(1.28) saturate(1.08) brightness(1.06)',
  },
] as const;

/** A look kept working for the events that chose it, but no longer offered (owner 2026-12-05). */
export const RETIRED_PAPIC_STYLES: readonly PapicStyleMeta[] = [
  {
    id: 'LOMO',
    label: 'Lomo',
    blurb: 'Toy camera — soft corners, colour fringes, light leaks',
    cssPreview: 'saturate(1.5) contrast(1.2) brightness(1.05) hue-rotate(4deg)',
  },
] as const;

/** Every look the engine can develop — the picker's five plus the retired ones. */
export const ALL_PAPIC_STYLES: readonly PapicStyleMeta[] = [...PAPIC_STYLES, ...RETIRED_PAPIC_STYLES];

export const DEFAULT_PAPIC_STYLE: PapicStyle = 'ORIG';

const STYLE_IDS = new Set<PapicStyle>(ALL_PAPIC_STYLES.map((s) => s.id));

/** True only for a known look id — the live-look refresh (lib/papic-live-look.ts) accepts nothing else, so a garbled
 *  answer is a failed read (keep the last look), never a quiet fall back to ORIG. */
export function isPapicStyle(value: unknown): value is PapicStyle {
  return typeof value === 'string' && STYLE_IDS.has(value as PapicStyle);
}

/** Narrow an arbitrary string to a known style (falls back to the default). */
export function asPapicStyle(value: string | null | undefined): PapicStyle {
  return value && STYLE_IDS.has(value as PapicStyle)
    ? (value as PapicStyle)
    : DEFAULT_PAPIC_STYLE;
}

/** The label/blurb row of any look, retired ones included. */
export function papicStyleMeta(style: PapicStyle): PapicStyleMeta {
  return ALL_PAPIC_STYLES.find((s) => s.id === style) ?? PAPIC_STYLES[0]!;
}

/** The picker's tiles for one event: the five, plus a retired look the event still holds (so the couple sees their pick). */
export function papicPickerStyles(current: PapicStyle): readonly PapicStyleMeta[] {
  return PAPIC_STYLES.some((s) => s.id === current) ? PAPIC_STYLES : [...PAPIC_STYLES, papicStyleMeta(current)];
}

/** The look's approximate CSS `filter:` string (swatches, the Kwento export, clip playback). */
export function cssPreviewFilter(style: PapicStyle): string {
  return ALL_PAPIC_STYLES.find((s) => s.id === style)?.cssPreview ?? 'none';
}

/**
 * The `filter:` for the LIVE camera <video>. The plain look (ORIG, "clean &
 * true") previews with no filter: its touch of pop is small, and a filter is a
 * GPU pass on every frame of a stream guests hold open all night. The captured
 * photo still runs the exact ORIG pass, so it is unchanged.
 */
export function liveViewFilter(style: PapicStyle): string {
  return style === 'ORIG' ? 'none' : cssPreviewFilter(style);
}

/** Retro's date stamp label: the couple's first names, short, or nothing (date only). Spec 2026-07-21 § 4: ≤ 18 characters, never wrapped. */
export function retroStampLabel(eventName: string | null | undefined): string {
  const raw = (eventName ?? '').replace(/['’]s\b.*$/i, '').replace(/\b(wedding|debut|birthday|baptism|christening|anniversary|party)\b.*$/i, '').trim();
  if (!raw) return '';
  const parts = raw.split(/\s*(?:&|\band\b|\+)\s*/i).map((p) => p.trim().split(/\s+/)[0] ?? '').filter(Boolean);
  const full = parts.join(' & ').toUpperCase();
  if (full.length <= 18) return full;
  const first = (parts[0] ?? '').toUpperCase();
  return first.length <= 18 ? first : '';
}

/** Retro's date line from the capture time, Manila: `'26 12 5  21:47` (year first, apostrophe, no zero-padding on month/day). */
export function retroStampDate(capturedAtMs: number): string {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    year: '2-digit',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(capturedAtMs));
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `'${get('year')} ${Number(get('month'))} ${Number(get('day'))}  ${get('hour')}:${get('minute')}`;
}

/** Per-shot inputs the capture can hand the engine. Every one is optional; each look has a fallback without it. */
export interface PapicShotInputs {
  /** RGBA, same size: the brightest of the live frames after the shutter (Retro's drag). */
  trail?: Uint8ClampedArray | null;
  /** 0..1 per pixel, same size: where the people are. */
  mask?: Float32Array | null;
  /** Face centres and radii in frame pixels. */
  faces?: ReadonlyArray<{ x: number; y: number; r: number }> | null;
  /** Per-shot randomness (grain offset, Lomo's leak). */
  seed?: number | null;
}

/** What the engine decided for a shot — for the lab and the tests, never shown to a guest. */
export type PapicShotDecision = string;

/** CINE target aspect — used only to size the letterbox bars, never to crop. */
export const CINE_ASPECT = 2.39;

// ───────────────────────────── math helpers ─────────────────────────────────

const cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Rec.601-ish perceptual luminance (0–255). */
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Smooth 0→1 ramp between two edges (Hermite). */
function ss(a: number, b: number, x: number): number {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}

/** A small seeded generator (mulberry32). */
function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 256×256 tile of unit-variance Gaussian grain, lightly clumped (film grain is not single-pixel). Built once. */
let grainTile: Float32Array | null = null;
function grain(): Float32Array {
  if (grainTile) return grainTile;
  const n = 256;
  const r = rng(5);
  const p = new Float32Array(n * n);
  for (let i = 0; i < p.length; i += 1) {
    let u = 0;
    let v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    p[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v);
  }
  const o = new Float32Array(p.length);
  let q = 0;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) s += p[((y + dy) & 255) * n + ((x + dx) & 255)]!;
      o[y * n + x] = s;
      q += s * s;
    }
  }
  q = Math.sqrt(q / o.length);
  for (let i = 0; i < o.length; i += 1) o[i]! /= q;
  grainTile = o;
  return o;
}
const grainAt = (g: Float32Array, x: number, y: number) => g[((y & 255) << 8) | (x & 255)]!;

/** One channel / the luminance of an RGBA buffer, as a float plane. */
function lumPlane(d: Uint8ClampedArray, n: number): Float32Array {
  const p = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j += 1) p[j] = lum(d[i]!, d[i + 1]!, d[i + 2]!);
  return p;
}
function chan(d: Uint8ClampedArray, n: number, c: number): Float32Array {
  const p = new Float32Array(n);
  for (let i = c, j = 0; j < n; i += 4, j += 1) p[j] = d[i]!;
  return p;
}

/** Running-sum box blur of a plane, horizontal then vertical (row-major — fast on Safari too). */
function blurH(p: Float32Array, w: number, h: number, r: number): Float32Array {
  const o = new Float32Array(p.length);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    let acc = 0;
    for (let k = -r; k <= r; k += 1) acc += p[row + (k < 0 ? 0 : k > w - 1 ? w - 1 : k)]!;
    for (let x = 0; x < w; x += 1) {
      o[row + x] = acc / win;
      acc += p[row + (x + r + 1 > w - 1 ? w - 1 : x + r + 1)]! - p[row + (x - r < 0 ? 0 : x - r)]!;
    }
  }
  return o;
}
function blurV(p: Float32Array, w: number, h: number, r: number): Float32Array {
  const o = new Float32Array(p.length);
  const win = 2 * r + 1;
  const acc = new Float64Array(w);
  for (let k = -r; k <= r; k += 1) {
    const b = (k < 0 ? 0 : k > h - 1 ? h - 1 : k) * w;
    for (let x = 0; x < w; x += 1) acc[x]! += p[b + x]!;
  }
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    const ad = (y + r + 1 > h - 1 ? h - 1 : y + r + 1) * w;
    const sb = (y - r < 0 ? 0 : y - r) * w;
    for (let x = 0; x < w; x += 1) {
      o[row + x] = acc[x]! / win;
      acc[x]! += p[ad + x]! - p[sb + x]!;
    }
  }
  return o;
}
function blur(p: Float32Array, w: number, h: number, r: number, passes = 2): Float32Array {
  if (r < 1) return p;
  let q = p;
  for (let i = 0; i < passes; i += 1) q = blurV(blurH(q, w, h, r), w, h, r);
  return q;
}

/** A plane averaged down by `f` (so a wide blur costs 1/f² of the frame). */
interface Small { p: Float32Array; w: number; h: number; f: number }
function shrink(p: Float32Array, w: number, h: number, f: number): Small {
  const sw = Math.ceil(w / f);
  const sh = Math.ceil(h / f);
  const o = new Float32Array(sw * sh);
  const cnt = new Uint16Array(sw * sh);
  for (let y = 0; y < h; y += 1) {
    const sy = ((y / f) | 0) * sw;
    for (let x = 0; x < w; x += 1) {
      const j = sy + ((x / f) | 0);
      o[j]! += p[y * w + x]!;
      cnt[j]! += 1;
    }
  }
  for (let j = 0; j < o.length; j += 1) o[j]! /= cnt[j]! || 1;
  return { p: o, w: sw, h: sh, f };
}
/** Bilinear read of a shrunk plane at full-frame (x, y). */
function samp(s: Small, x: number, y: number): number {
  let fx = (x + 0.5) / s.f - 0.5;
  let fy = (y + 0.5) / s.f - 0.5;
  if (fx < 0) fx = 0;
  if (fy < 0) fy = 0;
  let x0 = fx | 0;
  let y0 = fy | 0;
  let x1 = x0 + 1 < s.w ? x0 + 1 : x0;
  let y1 = y0 + 1 < s.h ? y0 + 1 : y0;
  if (x0 >= s.w) x0 = x1 = s.w - 1;
  if (y0 >= s.h) y0 = y1 = s.h - 1;
  const tx = fx - x0;
  const ty = fy - y0;
  const a = s.p[y0 * s.w + x0]!;
  const b = s.p[y0 * s.w + x1]!;
  const c = s.p[y1 * s.w + x0]!;
  const e = s.p[y1 * s.w + x1]!;
  return (a + (b - a) * tx) * (1 - ty) + (c + (e - c) * tx) * ty;
}

/** Unsharp-mask micro-contrast, per channel. */
function unsharp(d: Uint8ClampedArray, w: number, h: number, amt: number, r: number): void {
  const n = w * h;
  for (let c = 0; c < 3; c += 1) {
    const p = chan(d, n, c);
    const b = blur(p, w, h, r, 2);
    for (let i = c, j = 0; j < n; i += 4, j += 1) d[i] = cl(p[j]! + amt * (p[j]! - b[j]!));
  }
}

/** Identity → smooth S-curve LUT. */
function sLUT(am: number): Uint8ClampedArray {
  const l = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const x = i / 255;
    const s = x * x * (3 - 2 * x);
    l[i] = (x + am * (s - x)) * 255;
  }
  return l;
}
/** Film matte: black lifted to `lift`, white rolled to `top`. */
function matteLUT(lift: number, top: number, sA: number): Uint8ClampedArray {
  const l = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const x = i / 255;
    const s = x * x * (3 - 2 * x);
    l[i] = lift + (x + sA * (s - x)) * (top - lift);
  }
  return l;
}
/** A print-film channel curve through four points, smoothed, mixed with identity. */
function ptsLUT(pts: readonly [number, number, number, number], mix: number): Uint8ClampedArray {
  const l = new Float32Array(256);
  const o = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const x = (i / 255) * 3;
    const k = Math.min(2, x | 0);
    let t = x - k;
    t = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
    l[i] = pts[k]! + (pts[k + 1]! - pts[k]!) * t;
  }
  for (let i = 0; i < 256; i += 1) {
    let a = 0;
    let c = 0;
    for (let j = -10; j <= 10; j += 1) {
      const q = i + j;
      if (q >= 0 && q < 256) {
        a += l[q]!;
        c += 1;
      }
    }
    const id = i / 255;
    o[i] = (id + mix * (a / c - id)) * 255;
  }
  return o;
}

/** What the engine reads off a shot before deciding: brightness, motion in the trail, how much of it is people. */
interface ShotMeasure { bright: number; motion: number; person: number; subj: number; back: number }
function measure(d: Uint8ClampedArray, w: number, h: number, trail?: Uint8ClampedArray | null, mask?: Float32Array | null): ShotMeasure {
  const n = w * h;
  let c = 0;
  let sum = 0;
  let mot = 0;
  let sm = 0;
  let sc = 0;
  let bm = 0;
  let bc = 0;
  for (let j = 0; j < n; j += 17) {
    const i = j * 4;
    const L = lum(d[i]!, d[i + 1]!, d[i + 2]!);
    sum += L;
    c += 1;
    if (trail) {
      const Lt = lum(trail[i]!, trail[i + 1]!, trail[i + 2]!);
      if (Lt > 120 && Lt - L > 14) mot += Lt - L;
    }
    if (mask) {
      const m = mask[j]!;
      if (m > 0.6) {
        sm += L;
        sc += 1;
      } else if (m < 0.2) {
        bm += L;
        bc += 1;
      }
    }
  }
  return { bright: sum / c, motion: mot / c, person: mask ? sc / c : 0, subj: sc ? sm / sc : 0, back: bc ? bm / bc : 0 };
}

// ───────────────────────────── the shared base ──────────────────────────────

/**
 * THE BASE — every phone and every light brought to one starting point before the
 * look: measured noise removed (grain is ADDED by the look, never inherited from the
 * phone), colour balanced to neutral, exposure set so the people (or the mid-tones)
 * sit at one target, a backlit room held while the people are lifted. Technique only
 * — no grade. Returns the gains so Retro's trail can be brought to the same base.
 */
export function normaliseBase(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  mask?: Float32Array | null,
): { wb: [number, number, number]; exB: number } {
  const n = w * h;
  const L = lumPlane(d, n);
  const Lb = blur(L, w, h, 1, 1);
  let s = 0;
  let cnt = 0;
  for (let j = 0; j < n; j += 7) {
    const df = Math.abs(L[j]! - Lb[j]!);
    if (df < 12) {
      s += df;
      cnt += 1;
    }
  }
  const sigma = cnt ? (s / cnt) * 1.6 : 0;
  const dn = sigma < 1.2 ? 0 : Math.min(0.92, (sigma - 1.2) / 3.5);
  if (dn > 0) {
    const r = Math.max(1, Math.round((Math.min(w, h) / 480) * (sigma > 4 ? 2 : 1)));
    const lim = 3 * sigma + 3;
    for (let c = 0; c < 3; c += 1) {
      const p = chan(d, n, c);
      const b = blur(p, w, h, r, 2);
      for (let i = c, j = 0; j < n; i += 4, j += 1) {
        const q = p[j]! - b[j]!;
        if (q < lim && q > -lim) d[i] = b[j]! + q * (1 - dn);
      }
    }
  }
  let mr = 0;
  let mg = 0;
  let mb = 0;
  let sm = 0;
  let sc = 0;
  let mid = 0;
  let mc = 0;
  let bs = 0;
  let bc = 0;
  for (let j = 0; j < n; j += 13) {
    const i = j * 4;
    const l = lum(d[i]!, d[i + 1]!, d[i + 2]!);
    const m = mask ? mask[j]! : 0;
    if (l > 35 && l < 225) {
      const wt = m > 0.6 ? 3 : 1;
      mr += d[i]! * wt;
      mg += d[i + 1]! * wt;
      mb += d[i + 2]! * wt;
      mid += l;
      mc += 1;
    }
    if (mask && m > 0.6) {
      sm += l;
      sc += 1;
    } else if (mask && m < 0.2) {
      bs += l;
      bc += 1;
    }
  }
  const hasP = !!mask && sc > (n / 13) * 0.03;
  // What a neutral frame of people averages to: skin leans warm.
  const T = hasP ? [1.13, 0.98, 0.86] : [1.04, 1.0, 0.96];
  const m = (mr + mg + mb) / 3 || 1;
  const cg = (v: number) => (v < 0.45 ? 0.45 : v > 2.6 ? 2.6 : v);
  const gr = cg(1 + 0.92 * ((m * T[0]!) / (mr || 1) - 1));
  const gg = cg(1 + 0.92 * ((m * T[1]!) / (mg || 1) - 1));
  const gb = cg(1 + 0.92 * ((m * T[2]!) / (mb || 1) - 1));
  const cur = hasP ? sm / sc : mc ? mid / mc : 118;
  const tgt = hasP ? 150 : 112;
  let ex = tgt / (cur || tgt);
  const top = hasP ? 2.4 : 1.5;
  ex = ex < 0.7 ? 0.7 : ex > top ? top : ex;
  const back = bc ? bs / bc : 0;
  const exB = hasP && back * ex > 175 ? Math.max(0.55, 175 / back) : ex;
  for (let i = 0, j = 0; i < d.length; i += 4, j += 1) {
    const mm = hasP ? ss(0.2, 0.8, mask![j]!) : 1;
    const e2 = mm * ex + (1 - mm) * exB;
    for (let c = 0; c < 3; c += 1) {
      let v = d[i + c]! * (c === 0 ? gr : c === 1 ? gg : gb) * e2;
      if (v > 200) v = 200 + ((v - 200) * 55) / (v - 200 + 55); // soft shoulder so lights hold
      d[i + c] = v;
    }
  }
  return { wb: [gr, gg, gb], exB };
}

// ───────────────────────────── the six looks ────────────────────────────────

/** ORIG — "what your eyes saw": a local tone map lifts faces in shade and holds the lights. */
function applyOrig(d: Uint8ClampedArray, w: number, h: number): PapicShotDecision {
  const n = w * h;
  const f = 8;
  const L = lumPlane(d, n);
  const s = shrink(L, w, h, f);
  s.p = blur(s.p, s.w, s.h, Math.max(1, Math.round(w / 24 / f)), 2);
  const lut = sLUT(0.14);
  for (let y = 0, i = 0, j = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 4, j += 1) {
      const B = samp(s, x, y) / 255;
      let g = B < 0.5 ? 1 + (0.5 - B) * 1.7 : 1 - (B - 0.5) * 0.25;
      g = 1 + (g - 1) * ss(5, 42, L[j]!);
      const r = lut[cl(d[i]! * g) | 0]!;
      const G = lut[cl(d[i + 1]! * g) | 0]!;
      const b = lut[cl(d[i + 2]! * g) | 0]!;
      const mx = Math.max(r, G, b);
      const mn = Math.min(r, G, b);
      const sat = mx === 0 ? 0 : (mx - mn) / mx;
      const avg = (r + G + b) / 3;
      const k = 1 + 0.14 * (1 - sat);
      d[i] = cl(avg + (r - avg) * k);
      d[i + 1] = cl(avg + (G - avg) * k);
      d[i + 2] = cl(avg + (b - avg) * k);
    }
  }
  unsharp(d, w, h, 0.4, 1);
  return 'tone map';
}

/**
 * RETRO — a flash point-and-shoot on Kodak Gold. The shutter DRAGS: `trail` is the
 * brightest of the next live frames; only bright moving lights are let in, so people
 * never smear. No motion, too bright, or no trail → the sharp frame on the same film.
 */
function applyRetro(d: Uint8ClampedArray, w: number, h: number, o: PapicShotInputs): PapicShotDecision {
  const n = w * h;
  const k = Math.min(w, h) / 720;
  let t = o.trail && o.trail.length === d.length ? o.trail : null;
  const env = measure(d, w, h, t);
  const drag = !!t && env.motion > 0.15 && env.bright < 120;
  if (!drag) t = null;
  if (t) {
    for (let i = 0; i < d.length; i += 4) {
      const gt = ss(120, 215, lum(t[i]!, t[i + 1]!, t[i + 2]!));
      if (gt > 0) {
        for (let c = 0; c < 3; c += 1) {
          const a = t[i + c]! - d[i + c]!;
          if (a > 6) d[i + c] = cl(d[i + c]! + a * gt * 0.92);
        }
      }
    }
  }
  // Halation: the red glow light makes bouncing off the film base.
  const L = lumPlane(d, n);
  const hp = new Float32Array(n);
  for (let j = 0; j < n; j += 1) hp[j] = L[j]! > 224 ? Math.min(1, (L[j]! - 224) / 28) : 0;
  const hs = shrink(hp, w, h, 4);
  hs.p = blur(hs.p, hs.w, hs.h, Math.max(1, Math.round(w / 60 / 4)), 3);
  const rl = matteLUT(30, 252, 0.2);
  const gl = matteLUT(23, 247, 0.2);
  const bl = matteLUT(15, 224, 0.2);
  const cx = w / 2;
  const cy = h / 2;
  const mD = Math.hypot(cx, cy);
  const seed = o.seed ?? (Math.random() * 1e6) | 0;
  const ox = (seed * 53) & 255;
  const oy = (seed * 97) & 255;
  const G = grain();
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 4) {
      let r = d[i]!;
      let g = d[i + 1]!;
      let b = d[i + 2]!;
      const av = lum(r, g, b);
      r = av + (r - av) * 1.22;
      g = av + (g - av) * 1.22;
      b = av + (b - av) * 1.22;
      const gy = g - Math.max(r, b);
      if (gy > 0) r += 0.4 * gy; // Gold's yellow-leaning greens
      r = rl[cl(r) | 0]!;
      g = gl[cl(g) | 0]!;
      b = bl[cl(b) | 0]!;
      const hv = samp(hs, x, y);
      r += 210 * hv;
      g += 56 * hv;
      b += 12 * hv;
      const v = 1 - 0.2 * ss(0.5, 1.05, Math.hypot(x - cx, y - cy) / mD);
      r *= v;
      g *= v;
      b *= v;
      const Ln = Math.min(1, lum(r, g, b) / 255);
      const amp = 1.5 + 6.5 * Math.pow(1 - Ln, 1.3); // grain follows exposure: heaviest in the shadows
      const gx = (x / k) | 0;
      const gyy = (y / k) | 0;
      const n1 = grainAt(G, gx + ox, gyy + oy);
      const n2 = grainAt(G, gx + oy, gyy + ox);
      d[i] = cl(r + amp * (n1 + 0.35 * n2));
      d[i + 1] = cl(g + amp * n1);
      d[i + 2] = cl(b + amp * (n1 - 0.45 * n2));
    }
  }
  return drag ? 'drag' : 'sharp';
}

/**
 * MONO — a studio portrait on Tri-X: orange-filter channel mix, the people relit by a
 * key light from upper-left, the room taken down to one dark backdrop, grain living in
 * the mid-tones. No person found → the same film without the relight.
 */
function applyMono(d: Uint8ClampedArray, w: number, h: number, o: PapicShotInputs): PapicShotDecision {
  const n = w * h;
  const k = Math.min(w, h) / 720;
  const G = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j += 1) G[j] = 0.5 * d[i]! + 0.4 * d[i + 1]! + 0.1 * d[i + 2]!;
  const soft = blur(G, w, h, Math.max(1, Math.round(4 * k)), 2);
  const fine = blur(G, w, h, Math.max(1, Math.round(2 * k)), 2);
  const mask = o.mask && o.mask.length === n ? o.mask : null;
  const env = measure(d, w, h, null, mask);
  const studio = !!mask && env.person > 0.03;
  // Faces: given, or the top of the person mask's mass as one face.
  let faces = (o.faces ?? []).slice();
  if (studio && faces.length === 0) {
    let sx = 0;
    let sy = 0;
    let s = 0;
    let top = h;
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const m = mask![y * w + x]!;
        if (m > 0.6) {
          sx += x * m;
          sy += y * m;
          s += m;
          if (y < top) top = y;
        }
      }
    }
    if (s > 0) {
      const r = Math.max(8, Math.min(w, h) * 0.09);
      faces = [{ x: sx / s, y: Math.min(sy / s, top + r * 1.2), r }];
    }
  }
  const bgA = Math.max(0.14, Math.min(1, 46 / (env.back || 46)));
  const bgB = bgA * 0.7;
  let fcx = 0;
  let fcy = 0;
  for (const f of faces) {
    fcx += f.x;
    fcy += f.y;
  }
  fcx /= faces.length || 1;
  fcy /= faces.length || 1;
  if (!faces.length) {
    fcx = w / 2;
    fcy = h / 2;
  }
  const diag = Math.hypot(w, h);
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const u = i / 255;
    const sc = u * u * (3 - 2 * u);
    lut[i] = (ss(0.0, 0.1, u) * (u + 0.55 * (sc - u)) * 0.97 + 0.012) * 255;
  }
  const mx = w / 2;
  const my = h / 2;
  const mD = Math.hypot(mx, my);
  const Gn = grain();
  for (let y = 0, j = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, j += 1) {
      let key = 1;
      let dodge = 0;
      if (studio && faces.length) {
        let best = 1e9;
        let bf = faces[0]!;
        for (const f of faces) {
          const q = Math.hypot(x - f.x, y - f.y);
          if (q < best) {
            best = q;
            bf = f;
          }
        }
        let t = ((bf.x - x) * 0.9 + (bf.y - y) * 0.35) / (bf.r * 1.05);
        t = t < -1 ? -1 : t > 1 ? 1 : t;
        key = 1.22 + 0.36 * t;
        dodge = 0.2 * Math.exp(-(best * best) / (2 * bf.r * bf.r * 1.1));
      }
      const subj = (G[j]! + 0.75 * (G[j]! - fine[j]!)) * (key + dodge);
      let v: number;
      if (studio) {
        const nd = Math.hypot(x - fcx, y - fcy) / diag;
        const bg = soft[j]! * (bgA - bgB * ss(0.12, 0.55, nd));
        const mm = ss(0.2, 0.8, mask![j]!);
        v = mm * subj + (1 - mm) * bg;
      } else {
        v = subj;
      }
      v *= 1 - 0.18 * ss(0.55, 1.05, Math.hypot(x - mx, y - my) / mD);
      v = lut[cl(v) | 0]!;
      const Ln = v / 255;
      const amp = 2.5 + 22 * Ln * (1 - Ln); // Tri-X: grain lives in the mid-tones
      v = cl(v + amp * grainAt(Gn, ((x / k) | 0) + 41, ((y / k) | 0) + 113));
      const i = j * 4;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
  }
  return studio ? 'studio' : 'film';
}

/**
 * CINE — anamorphic glass on cinema stock: only small point lights throw a horizontal
 * blue streak (never a bright sky or a white gown), highlights halate red, print-film
 * curves. 2.39:1 bars are painted on a landscape frame, never cropped.
 */
function applyCine(d: Uint8ClampedArray, w: number, h: number): PapicShotDecision {
  const n = w * h;
  const k = Math.min(w, h) / 720;
  const L = lumPlane(d, n);
  const core = new Float32Array(n);
  const hal = new Float32Array(n);
  for (let j = 0; j < n; j += 1) {
    core[j] = L[j]! > 228 ? Math.min(1, (L[j]! - 228) / 22) : 0;
    hal[j] = L[j]! > 205 ? Math.min(1, (L[j]! - 205) / 45) : 0;
  }
  const f = 4;
  const cs = shrink(core, w, h, f);
  const area = blur(cs.p, cs.w, cs.h, Math.max(2, Math.round(w / 22 / f)), 2);
  for (let j = 0; j < area.length; j += 1) cs.p[j]! *= Math.max(0, 1 - 5 * area[j]!);
  const rL = Math.max(2, Math.round(w / 5 / f));
  const rS = Math.max(1, Math.round(w / 18 / f));
  const long = blurH(blurH(blurH(cs.p, cs.w, cs.h, rL), cs.w, cs.h, rL), cs.w, cs.h, rL);
  const short = blurH(blurH(cs.p, cs.w, cs.h, rS), cs.w, cs.h, rS);
  const st = new Float32Array(long.length);
  for (let j = 0; j < st.length; j += 1) {
    const a = long[j]! * rL * 0.8;
    const b2 = short[j]! * rS * 1.3;
    st[j] = Math.min(0.45, a) * 0.6 + Math.min(1, b2) * 0.6;
  }
  const sS: Small = { p: blurV(st, cs.w, cs.h, 1), w: cs.w, h: cs.h, f };
  const hS = shrink(hal, w, h, f);
  hS.p = blur(hS.p, hS.w, hS.h, Math.max(1, Math.round(w / 100 / f)), 3);
  const rl = ptsLUT([0.02, 0.3, 0.68, 1.0], 0.6);
  const gl = ptsLUT([0.03, 0.32, 0.63, 0.95], 0.6);
  const bl = ptsLUT([0.14, 0.42, 0.58, 0.82], 0.6);
  const Gn = grain();
  let streaked = 0;
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 4) {
      let r = rl[d[i]!]!;
      let g = gl[d[i + 1]!]!;
      let b = bl[d[i + 2]!]!;
      const av = lum(r, g, b);
      r = av + (r - av) * 1.12;
      g = av + (g - av) * 1.12;
      b = av + (b - av) * 1.12;
      const hv = samp(hS, x, y);
      let sv = samp(sS, x, y);
      if (sv > 1) sv = 1;
      if (sv > 0.05) streaked += 1;
      r += 120 * hv;
      g += 30 * hv;
      b += 8 * hv;
      r = 255 - (255 - cl(r)) * (1 - 0.3 * sv);
      g = 255 - (255 - cl(g)) * (1 - 0.62 * sv);
      b = 255 - (255 - cl(b)) * (1 - 1.0 * sv);
      const nz = 3.2 * grainAt(Gn, ((x / k) | 0) + 19, ((y / k) | 0) + 77);
      d[i] = cl(r + nz);
      d[i + 1] = cl(g + nz);
      d[i + 2] = cl(b + nz);
    }
  }
  const tH = w / CINE_ASPECT;
  if (w > h && tH < h) {
    const bar = Math.floor((h - tH) / 2);
    for (let y = 0; y < h; y += 1) {
      if (y >= bar && y < h - bar) continue;
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        d[i] = 8;
        d[i + 1] = 9;
        d[i + 2] = 11;
      }
    }
  }
  return streaked > 0 ? 'streaks' : 'no point lights';
}

/**
 * FLASH — the direct on-camera flash of a party snap: the people lit flat, bright and
 * neutral to one level, the room held under them with its own colour, a hard shadow
 * down-right of the subject. Simulated only — the phone's light is never fired (owner
 * 2026-12-05). Nobody near → the same contrast and falloff, no subject to light.
 */
function applyFlash(d: Uint8ClampedArray, w: number, h: number, o: PapicShotInputs): PapicShotDecision {
  const n = w * h;
  const k = Math.min(w, h) / 720;
  const mask = o.mask && o.mask.length === n ? o.mask : null;
  const env = measure(d, w, h, null, mask);
  const has = !!mask && env.person > 0.03;
  const bgT = Math.max(0.28, Math.min(1, 58 / (env.back || 58)));
  let mr = 0;
  let mg = 0;
  let mb = 0;
  if (has) {
    for (let j = 0; j < n; j += 11) {
      if (mask![j]! > 0.6) {
        const i = j * 4;
        mr += d[i]!;
        mg += d[i + 1]!;
        mb += d[i + 2]!;
      }
    }
  }
  const m0 = (mr + mg + mb) / 3 || 1;
  const P = has ? 1 : 0;
  const wr = 1 + 0.6 * P * (m0 / (mr || 1) - 1);
  const wg = 1 + 0.6 * P * (m0 / (mg || 1) - 1);
  const wb = 1 + 0.6 * P * (m0 / (mb || 1) - 1);
  const gain = has ? Math.max(0.8, Math.min(1.9, 178 / (env.subj || 178))) : 1;
  const sx = Math.round(10 * k);
  const sy = Math.round(13 * k);
  const diag = Math.hypot(w, h);
  const lut = sLUT(0.35);
  const noP = Math.max(0.3, Math.min(1, 78 / (env.bright || 78)));
  for (let y = 0, j = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, j += 1) {
      const i = j * 4;
      const mm = has ? ss(0.2, 0.8, mask![j]!) : 0;
      const sh = has && x >= sx && y >= sy ? ss(0.2, 0.8, mask![j - sy * w - sx]!) * (1 - mm) : 0;
      const fall = 1 - 0.3 * ss(0.08, 0.6, Math.hypot(x - w / 2, y - h * 0.42) / diag);
      const L = lum(d[i]!, d[i + 1]!, d[i + 2]!);
      const keep = ss(215, 250, L);
      const bgG = has ? 1 - (1 - bgT * (1 - 0.45 * sh)) * (1 - keep) : 1 - (1 - noP * fall * fall) * (1 - keep);
      const sg = gain * fall;
      let r = d[i]! * (mm * wr * sg + (1 - mm) * bgG);
      let g = d[i + 1]! * (mm * wg * sg + (1 - mm) * bgG);
      let b = d[i + 2]! * (mm * wb * sg + (1 - mm) * bgG);
      r = lut[cl(r) | 0]!;
      g = lut[cl(g) | 0]!;
      b = lut[cl(b) | 0]!;
      const av = (r + g + b) / 3;
      d[i] = cl(av + (r - av) * 1.12);
      d[i + 1] = cl(av + (g - av) * 1.12);
      d[i + 2] = cl(av + (b - av) * 1.12);
    }
  }
  unsharp(d, w, h, 0.6, 1);
  return has ? 'flash on people' : 'no one near';
}

/**
 * LOMO — the LC-A's little lens (retired from the picker 2026-12-05; events that chose
 * it keep it): sharp in the middle, smeared and colour-fringed toward the corners, light
 * dying at the edges, a leak that differs on every frame.
 */
function applyLomo(d: Uint8ClampedArray, w: number, h: number, o: PapicShotInputs): PapicShotDecision {
  const k = Math.min(w, h) / 720;
  const src = new Uint8ClampedArray(d);
  const cx = w / 2;
  const cy = h / 2;
  const mD = Math.hypot(cx, cy);
  const rL = new Uint8ClampedArray(256);
  const gL = new Uint8ClampedArray(256);
  const bL = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const u = i / 255;
    rL[i] = Math.pow(u, 1.2) * 1.1 * 255;
    gL[i] = Math.pow(u, 1.1) * 1.05 * 255;
    bL[i] = (Math.pow(u, 0.9) * 0.9 + 0.05) * 255;
  }
  const rs = rng(o.seed ?? (Math.random() * 1e6) | 0);
  const leak = rs() < 0.34;
  const side = rs() < 0.5 ? 0 : 1;
  const ph = rs() * 6;
  const wd = (0.16 + rs() * 0.14) * w;
  const str = 0.55 + rs() * 0.35;
  const T = [-1.5, -0.5, 0.5, 1.5];
  const Gn = grain();
  const at = (px: number, py: number) => {
    const xx = px < 0 ? 0 : px > w - 1 ? w - 1 : px | 0;
    const yy = py < 0 ? 0 : py > h - 1 ? h - 1 : py | 0;
    return (yy * w + xx) * 4;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const ds = Math.hypot(dx, dy);
      const nd = ds / mD;
      const ux = ds === 0 ? 0 : dx / ds;
      const uy = ds === 0 ? 0 : dy / ds;
      const kk = ss(0.3, 1, nd);
      const sm = 8 * k * kk;
      const ca = 5 * k * nd;
      let r = 0;
      let g = 0;
      let b = 0;
      if (kk < 0.02) {
        r = src[i]!;
        g = src[i + 1]!;
        b = src[i + 2]!;
      } else {
        for (const tj of T) {
          const px = x + ux * tj * sm;
          const py = y + uy * tj * sm;
          r += src[at(px + ux * ca, py + uy * ca)]!;
          g += src[at(px, py) + 1]!;
          b += src[at(px - ux * ca, py - uy * ca) + 2]!;
        }
        r /= 4;
        g /= 4;
        b /= 4;
      }
      r = rL[r | 0]!;
      g = gL[g | 0]!;
      b = bL[b | 0]!;
      const av = (r + g + b) / 3;
      r = av + (r - av) * 1.45;
      g = av + (g - av) * 1.45;
      b = av + (b - av) * 1.45;
      const v = (1 - 0.66 * ss(0.4, 0.95, nd)) * (1 - 0.2 * nd * nd);
      r *= v;
      g *= v;
      b *= v;
      if (leak) {
        const e = side ? w - 1 - x : x;
        const lk = Math.exp(-(e * e) / (wd * wd)) * (0.55 + 0.45 * Math.sin((y / h) * 4 + ph)) * str;
        const hot = Math.exp(-(e * e) / (wd * wd * 0.16));
        r = 255 - (255 - cl(r)) * (1 - lk);
        g = 255 - (255 - cl(g)) * (1 - lk * (0.3 + 0.55 * hot));
        b = 255 - (255 - cl(b)) * (1 - lk * 0.12);
      }
      const nz = 5 * grainAt(Gn, ((x / k) | 0) + 141, ((y / k) | 0) + 9);
      d[i] = cl(r + nz);
      d[i + 1] = cl(g + nz);
      d[i + 2] = cl(b + nz);
    }
  }
  return leak ? 'leak' : 'no leak';
}

// ───────────────────────────── public entry ─────────────────────────────────

/**
 * Apply a Papic style to a canvas IN PLACE (the page-thread fallback when no worker).
 * MUST run AFTER the clean frame has been used for face embedding.
 */
export function applyPapicStyle(canvas: HTMLCanvasElement, style: PapicStyle, inputs: PapicShotInputs = {}): PapicShotDecision {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';
  const { width: w, height: h } = canvas;
  if (!w || !h) return '';
  const image = ctx.getImageData(0, 0, w, h);
  const decision = applyPapicStylePixels(image.data, w, h, style, inputs);
  ctx.putImageData(image, 0, 0);
  return decision;
}

/**
 * The same pass over raw RGBA pixels — no canvas, no DOM — so it can run in a
 * Web Worker (lib/papic-upload/develop.worker.ts). The shared base runs first for
 * every look (one roll), then the look. Returns what the look decided.
 */
export function applyPapicStylePixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  style: PapicStyle,
  inputs: PapicShotInputs = {},
): PapicShotDecision {
  const mask = inputs.mask && inputs.mask.length === w * h ? inputs.mask : null;
  const base = normaliseBase(data, w, h, mask);
  let trail = inputs.trail && inputs.trail.length === data.length ? inputs.trail : null;
  if (trail && style === 'RETRO') {
    // The trail frames get the same base gains, so a light trail matches the frame it lands on.
    const t = new Uint8ClampedArray(trail);
    const [gr, gg, gb] = base.wb;
    for (let q = 0; q < t.length; q += 4) {
      t[q] = t[q]! * gr * base.exB;
      t[q + 1] = t[q + 1]! * gg * base.exB;
      t[q + 2] = t[q + 2]! * gb * base.exB;
    }
    trail = t;
  }
  const o: PapicShotInputs = { ...inputs, mask, trail };
  switch (style) {
    case 'RETRO':
      return applyRetro(data, w, h, o);
    case 'MONO':
      return applyMono(data, w, h, o);
    case 'CINE':
      return applyCine(data, w, h);
    case 'FLASH':
      return applyFlash(data, w, h, o);
    case 'LOMO':
      return applyLomo(data, w, h, o);
    case 'ORIG':
    default:
      return applyOrig(data, w, h);
  }
}
