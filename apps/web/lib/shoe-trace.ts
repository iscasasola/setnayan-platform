/**
 * 👣 TRACE MY FOOT FROM A PHOTO — the Shoe Maker's v2 fourth step (owner, 22 Dec 2026: *"keep building the next
 * versions of the makers"*). The client photographs one foot standing on a sheet of A4 paper; this finds the paper's
 * four corners, straightens the paper to its true 210 × 297 mm, finds the foot on it and reads its length and width.
 *
 *   · In the browser only. The photo never leaves the phone: these functions take its grey levels and return numbers.
 *     Only the two numbers go with the design (marked "traced", an estimate).
 *   · Every step can be put right by hand: the corners (`findPaper`) and the foot's four points (`findFoot`) are what
 *     the screen shows as handles; `footFromPoints` turns the handles back into numbers.
 *   · It refuses rather than guesses: no clear sheet, or a foot whose numbers cannot be a foot, is `null`, and the
 *     screen asks for the handles instead.
 *
 * A4 is 210 × 297 mm. Pure: no DOM (the screen hands in the grey levels), so it is tested in node with drawn photos.
 */

export type Pt = [number, number];
export type Grey = { w: number; h: number; px: Uint8Array };

export const A4_MM = { w: 210, h: 297 } as const;
/** The straightened paper's resolution. */
export const TRACE_PX_PER_MM = 2;
/** What a traced foot may measure (the same bounds as a typed one, lib/shoe-fit.ts). */
export const TRACE_LIMITS = { length: [10, 35], width: [4, 14], ratio: [0.27, 0.52] } as const;
/** The paper's edge band that is never read as foot (a sliver of floor where a corner is a hair off), mm. */
const EDGE_MM = 2;

/** Otsu's threshold over a 256-bin histogram. */
export function otsu(px: Uint8Array): number {
  const hist = new Float64Array(256);
  for (const v of px) hist[v]! += 1;
  const total = px.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let t = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      t = i;
    }
  }
  return t;
}

/** The largest 4-connected region of `mask`, as a list of pixel indices. */
function largestRegion(mask: Uint8Array, w: number, h: number): number[] {
  const seen = new Uint8Array(mask.length);
  let best: number[] = [];
  const stack: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const region: number[] = [];
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const k = stack.pop()!;
      region.push(k);
      const x = k % w;
      const y = (k / w) | 0;
      const nb = [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1];
      for (const n of nb) {
        if (n >= 0 && mask[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (region.length > best.length) best = region;
  }
  return best;
}

/** Convex hull (monotone chain). */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (up.length >= 2 && cross(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop();
    up.push(q);
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const area = (q: Pt[]) => Math.abs(q.reduce((s, p, i) => s + p[0] * q[(i + 1) % q.length]![1] - q[(i + 1) % q.length]![0] * p[1], 0)) / 2;

/**
 * The paper's four corners, in order round the sheet, starting at a corner of a SHORT side so that corners 0→1 run
 * along a short (210 mm) edge and 1→2 along a long (297 mm) edge. Null when no clear sheet fills enough of the photo.
 */
export function findPaper(img: Grey): Pt[] | null {
  const { w, h, px } = img;
  const t = otsu(px);
  const mask = new Uint8Array(px.length);
  for (let i = 0; i < px.length; i++) mask[i] = px[i]! > t ? 1 : 0;
  const region = largestRegion(mask, w, h);
  if (region.length < 0.08 * w * h) return null;
  // the region's outline points (a pixel with a dark neighbour), then its hull
  const edge: Pt[] = [];
  for (const k of region) {
    const x = k % w;
    const y = (k / w) | 0;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[k - 1] || !mask[k + 1] || !mask[k - w] || !mask[k + w]) edge.push([x, y]);
  }
  const H = hull(edge);
  if (H.length < 4) return null;
  // four corners: the farthest pair, then the farthest from that line on each side
  let a = H[0]!;
  let b = H[0]!;
  let far = -1;
  for (let i = 0; i < H.length; i++)
    for (let j = i + 1; j < H.length; j++) {
      const d = dist(H[i]!, H[j]!);
      if (d > far) {
        far = d;
        a = H[i]!;
        b = H[j]!;
      }
    }
  const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  let c: Pt | null = null;
  let d: Pt | null = null;
  let cBest = 0;
  let dBest = 0;
  for (const p of H) {
    const s = side(p);
    if (s > cBest) {
      cBest = s;
      c = p;
    }
    if (-s > dBest) {
      dBest = -s;
      d = p;
    }
  }
  if (!c || !d) return null;
  let quad: Pt[] = [a, c, b, d];
  // a sheet: the quad covers nearly all of its region's hull, and its sides pair up as two short and two long
  if (area(quad) < 0.85 * area(H)) return null;
  // clockwise on screen (y down), so the straightened paper is never a mirror image
  const signed = quad.reduce((acc, p, i) => acc + p[0] * quad[(i + 1) % 4]![1] - quad[(i + 1) % 4]![0] * p[1], 0);
  if (signed < 0) quad = [quad[0]!, quad[3]!, quad[2]!, quad[1]!];
  // start at a corner whose next edge is a short one; of the two such corners, the one nearer the photo's top-left
  const len = (i: number) => dist(quad[i]!, quad[(i + 1) % 4]!);
  if (len(0) + len(2) > len(1) + len(3)) quad = [quad[1]!, quad[2]!, quad[3]!, quad[0]!];
  if (quad[2]![0] + quad[2]![1] < quad[0]![0] + quad[0]![1]) quad = [quad[2]!, quad[3]!, quad[0]!, quad[1]!];
  return quad;
}

/** The 3 × 3 map from four source points to four destination points (direct linear transform, h33 = 1). */
export function homography(src: Pt[], dst: Pt[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]!;
    const [u, v] = dst[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gaussian elimination with partial pivoting on the 8 × 9 augmented system
  for (let col = 0; col < 8; col++) {
    let piv = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r]![col]!) > Math.abs(A[piv]![col]!)) piv = r;
    [A[col], A[piv]] = [A[piv]!, A[col]!];
    const p = A[col]![col]!;
    if (Math.abs(p) < 1e-12) throw new Error('degenerate corners');
    for (let k = col; k < 9; k++) A[col]![k]! /= p;
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r]![col]!;
      if (!f) continue;
      for (let k = col; k < 9; k++) A[r]![k]! -= f * A[col]![k]!;
    }
  }
  return [...A.map((row) => row[8]!), 1];
}
export function applyH(H: number[], p: Pt): Pt {
  const [x, y] = p;
  const d = H[6]! * x + H[7]! * y + H[8]!;
  return [(H[0]! * x + H[1]! * y + H[2]!) / d, (H[3]! * x + H[4]! * y + H[5]!) / d];
}

/** The paper straightened to its true size (portrait: 210 mm across, 297 mm down), `TRACE_PX_PER_MM` per mm. */
export function rectify(img: Grey, corners: Pt[]): Grey {
  const k = TRACE_PX_PER_MM;
  const W = A4_MM.w * k;
  const Hh = A4_MM.h * k;
  const dst: Pt[] = [
    [0, 0],
    [W, 0],
    [W, Hh],
    [0, Hh],
  ];
  const back = homography(dst, corners);
  const out = new Uint8Array(W * Hh);
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++) {
      const [sx, sy] = applyH(back, [x + 0.5, y + 0.5]);
      const x0 = Math.floor(sx - 0.5);
      const y0 = Math.floor(sy - 0.5);
      if (x0 < 0 || y0 < 0 || x0 >= img.w - 1 || y0 >= img.h - 1) {
        out[y * W + x] = 255;
        continue;
      }
      const fx = sx - 0.5 - x0;
      const fy = sy - 0.5 - y0;
      const i = y0 * img.w + x0;
      const v = (img.px[i]! * (1 - fx) + img.px[i + 1]! * fx) * (1 - fy) + (img.px[i + img.w]! * (1 - fx) + img.px[i + img.w + 1]! * fx) * fy;
      out[y * W + x] = Math.round(v);
    }
  return { w: W, h: Hh, px: out };
}

export type FootPoints = { heel: Pt; toe: Pt; inner: Pt; outer: Pt };
export type FootReading = FootPoints & { lengthCm: number; widthCm: number };

/** Length = heel to toe; width = across the two ball points; in cm on the straightened paper. */
export function footFromPoints(p: FootPoints): { lengthCm: number; widthCm: number } {
  const k = TRACE_PX_PER_MM * 10;
  return { lengthCm: Math.round((dist(p.heel, p.toe) / k) * 10) / 10, widthCm: Math.round((dist(p.inner, p.outer) / k) * 10) / 10 };
}

/** True when the numbers can be a foot (the same bounds as a typed foot, and a foot's shape). */
export function footIsPlausible(r: { lengthCm: number; widthCm: number }): boolean {
  const ratio = r.widthCm / r.lengthCm;
  return r.lengthCm >= TRACE_LIMITS.length[0] && r.lengthCm <= TRACE_LIMITS.length[1] && r.widthCm >= TRACE_LIMITS.width[0] && r.widthCm <= TRACE_LIMITS.width[1] && ratio >= TRACE_LIMITS.ratio[0] && ratio <= TRACE_LIMITS.ratio[1];
}

/**
 * The foot on the straightened paper: the largest region clearly darker than the paper (its edge left out), its long
 * axis (principal axis), the heel and toe at the ends of that axis, and the widest pair of points across it. Null when
 * there is no such region or its numbers cannot be a foot.
 */
export function findFoot(paper: Grey): FootReading | null {
  const { w, h, px } = paper;
  const e = Math.round(EDGE_MM * TRACE_PX_PER_MM);
  // the paper's own level, from its brightest half; the foot is clearly darker than that
  const sorted = Array.from(px).sort((a, b) => a - b);
  const level = sorted[Math.floor(sorted.length * 0.75)]!;
  const cut = Math.min(otsu(px), level * 0.9);
  const mask = new Uint8Array(px.length);
  for (let y = e; y < h - e; y++) for (let x = e; x < w - e; x++) if (px[y * w + x]! < cut) mask[y * w + x] = 1;
  const region = largestRegion(mask, w, h);
  if (region.length < 0.02 * w * h) return null;
  // the long axis
  let mx = 0;
  let my = 0;
  for (const k of region) {
    mx += k % w;
    my += (k / w) | 0;
  }
  mx /= region.length;
  my /= region.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const k of region) {
    const dx = (k % w) - mx;
    const dy = ((k / w) | 0) - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ax: Pt = [Math.cos(ang), Math.sin(ang)];
  const ay: Pt = [-ax[1], ax[0]];
  let lo = Infinity;
  let hi = -Infinity;
  let loP: Pt = [mx, my];
  let hiP: Pt = [mx, my];
  const along = (x: number, y: number) => (x - mx) * ax[0] + (y - my) * ax[1];
  const across = (x: number, y: number) => (x - mx) * ay[0] + (y - my) * ay[1];
  for (const k of region) {
    const x = k % w;
    const y = (k / w) | 0;
    const t = along(x, y);
    if (t < lo) {
      lo = t;
      loP = [x, y];
    }
    if (t > hi) {
      hi = t;
      hiP = [x, y];
    }
  }
  // the widest slice across the long axis (slices 2 mm thick)
  const n = Math.max(1, Math.ceil((hi - lo) / (2 * TRACE_PX_PER_MM)));
  const minA = new Float64Array(n).fill(Infinity);
  const maxA = new Float64Array(n).fill(-Infinity);
  const minP: Pt[] = Array.from({ length: n }, () => [0, 0] as Pt);
  const maxP: Pt[] = Array.from({ length: n }, () => [0, 0] as Pt);
  for (const k of region) {
    const x = k % w;
    const y = (k / w) | 0;
    const s = Math.min(n - 1, Math.floor(((along(x, y) - lo) / (hi - lo || 1)) * n));
    const c = across(x, y);
    if (c < minA[s]!) {
      minA[s] = c;
      minP[s] = [x, y];
    }
    if (c > maxA[s]!) {
      maxA[s] = c;
      maxP[s] = [x, y];
    }
  }
  let wide = 0;
  let ws = 0;
  for (let s = 0; s < n; s++) {
    const span = maxA[s]! - minA[s]!;
    if (span > wide) {
      wide = span;
      ws = s;
    }
  }
  // the handles sit square to the long axis, so the numbers they give back are exactly these: the length line runs
  // along the axis through the toe tip, and the width line straight across it at the ball
  const pt = (t: number, c: number): Pt => [mx + t * ax[0] + c * ay[0], my + t * ax[1] + c * ay[1]];
  const ballT = (along(...minP[ws]!) + along(...maxP[ws]!)) / 2;
  // the toe is the end nearer the widest slice (the ball sits nearer the toes than the heel)
  const toeAtHi = (ws + 0.5) / n > 0.5;
  const tipC = across(...(toeAtHi ? hiP : loP));
  const lowEnd = pt(lo, tipC);
  const highEnd = pt(hi, tipC);
  const points: FootPoints = { heel: toeAtHi ? lowEnd : highEnd, toe: toeAtHi ? highEnd : lowEnd, inner: pt(ballT, minA[ws]!), outer: pt(ballT, maxA[ws]!) };
  const len = (hi - lo) / (TRACE_PX_PER_MM * 10);
  const wid = wide / (TRACE_PX_PER_MM * 10);
  const reading = { lengthCm: Math.round(len * 10) / 10, widthCm: Math.round(wid * 10) / 10 };
  if (!footIsPlausible(reading)) return null;
  return { ...points, ...reading };
}

/** Where the four foot points start when the foot is not found: down the middle of the straightened paper. */
export function defaultFootPoints(): FootPoints {
  const W = A4_MM.w * TRACE_PX_PER_MM;
  const H = A4_MM.h * TRACE_PX_PER_MM;
  return { heel: [W / 2, H * 0.88], toe: [W / 2, H * 0.12], inner: [W * 0.3, H * 0.33], outer: [W * 0.7, H * 0.33] };
}
/** Where the four paper corners start when no sheet is found: a portrait sheet inset in the photo. */
export function defaultPaperCorners(w: number, h: number): Pt[] {
  return [
    [w * 0.2, h * 0.12],
    [w * 0.8, h * 0.12],
    [w * 0.8, h * 0.88],
    [w * 0.2, h * 0.88],
  ];
}

/** A grey picture from RGBA pixels (the screen's canvas), at most `max` pixels on its long side. */
export function greyFromRgba(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Grey {
  const px = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) px[i] = Math.round(0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!);
  return { w, h, px };
}
