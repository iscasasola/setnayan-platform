/**
 * 👗 gown/fabric/surf-lace — the lace fabric's motifs (Carmina B1, prototype `_fabrics.html` round 3, `laceSpray`,
 * `surfLaceMotif`, verbatim; specs PR #11). The gown maker's own motif (the lace she picked), or with none picked the shoe
 * maker's spray so the gown's lace and the shoes' lace are the same cloth, PLACED at random over a 24 cm repeat (dart
 * throwing, never a grid): large motifs 4–6.5 cm, then small sprigs in the gaps. Blue = thread density, red/green = the
 * slope of the raised cord. Drawn once a lace, in idle time; the stage keeps it.
 */
import { drawGownMotif, type GownLaceCanvas } from '../parts/lace';
import { GOWN_SURF_FAM } from './surf';
import type { GownLace } from '../../gown-config';

type Ctx = CanvasRenderingContext2D;
/** The motif tile's side (px) and the cord's height per unit of thread density. */
export const GOWN_SURF_LACE = { W: 1024, cordK: 0.04 } as const;
const INK = '#fff';

/**
 * The shoe maker's lace spray (branch carmina/shoe-lace): a flower of 5 or 6 cloth-stitch petals, 2–3 curved stems with
 * paired leaves, a raised cord round every motif. Drawn twice: the fill (thread density), then the cord alone (height).
 */
function laceSpray(g: Ctx, seed: number, small: boolean, cordOnly = false) {
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return (s % 100000) / 100000; }, TAU = Math.PI * 2;
  const blob = (cx: number, cy: number, rx: number, ry: number, a: number, cord: number) => {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, a, 0, TAU);
    if (!cordOnly) { g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1; }
    g.lineWidth = cord; g.stroke();
    // The vein: a finer cord down each petal and leaf.
    g.beginPath(); g.moveTo(cx - Math.cos(a) * rx * 0.75, cy - Math.sin(a) * rx * 0.75); g.lineTo(cx + Math.cos(a) * rx * 0.75, cy + Math.sin(a) * rx * 0.75); g.lineWidth = cord * 0.6; g.stroke();
  };
  g.fillStyle = INK; g.strokeStyle = INK;
  const n = r() > 0.5 ? 6 : 5, R0 = small ? 0.3 : 0.13 + 0.04 * r(), rot = r() * TAU, cord = small ? 0.04 : 0.014;
  if (!small) {
    const ns = r() > 0.4 ? 3 : 2;
    for (let j = 0; j < ns; j++) {
      const a = rot + 0.9 + j * 2.1, L = ((0.3 + 0.08 * j) * R0) / 0.15, bend = 0.07 * (j % 2 ? 1 : -1), x0 = Math.cos(a) * R0 * 1.05, y0 = Math.sin(a) * R0 * 1.05;
      const P = (t: number): [number, number] => [x0 + Math.cos(a) * L * t - Math.sin(a) * bend * Math.sin(Math.PI * t), y0 + Math.sin(a) * L * t + Math.cos(a) * bend * Math.sin(Math.PI * t)];
      g.lineWidth = 0.016; g.beginPath();
      for (let k = 0; k <= 24; k++) { const [x, y] = P(k / 24); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      for (const t of [0.35, 0.62, 0.88]) { const [x, y] = P(t); for (const sg of [0.7, -0.7]) blob(x + Math.cos(a + sg) * 0.05, y + Math.sin(a + sg) * 0.05, 0.06, 0.018, a + sg, cord); }
      const [xe, ye] = P(1);
      blob(xe + Math.cos(a) * 0.05, ye + Math.sin(a) * 0.05, 0.06, 0.02, a, cord);
    }
  }
  for (let k = 0; k < n; k++) { const a = rot + (TAU * k) / n; blob(Math.cos(a) * R0 * 0.62, Math.sin(a) * R0 * 0.62, R0 * 0.55, R0 * 0.33, a, cord); }
  g.beginPath(); g.arc(0, 0, R0 * 0.24, 0, TAU);
  if (!cordOnly) { g.globalAlpha = 0.7; g.fill(); g.globalAlpha = 1; }
  g.lineWidth = cord; g.stroke();
}

export type GownSurfLaceId = Exclude<GownLace, 'none'> | 'shoe';
export type GownSurfLacePixels = { px: Uint8Array; W: number; id: GownSurfLaceId; k: number; motifs: number };

/** The motif tile for a lace (`newCtx` makes a W × W 2D canvas). Prototype `surfLaceMotif`, verbatim. */
export function gownSurfLaceMotif(newCtx: (w: number) => Ctx, id: GownSurfLaceId): GownSurfLacePixels {
  const W = GOWN_SURF_LACE.W, cm = GOWN_SURF_FAM.lace.motif, g = newCtx(W);
  let sd = 7;
  for (const ch of String(id)) sd = (sd * 31 + ch.charCodeAt(0)) % 9973;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd % 100000) / 100000; }, P: { x: number; y: number; s: number }[] = [], pxCm = W / cm;
  const far = (x: number, y: number, sz: number, k: number) => P.every((q) => { let dx = Math.abs(q.x - x), dy = Math.abs(q.y - y); dx = Math.min(dx, W - dx); dy = Math.min(dy, W - dy); return Math.hypot(dx, dy) > k * (q.s + sz); });
  for (let n = 0, tries = 0; n < 15 && tries < 4000; tries++) { const sz = (4 + 2.5 * rnd()) * pxCm, x = rnd() * W, y = rnd() * W; if (far(x, y, sz, 0.62)) { P.push({ x, y, s: sz }); n++; } }
  for (let n = 0, tries = 0; n < 40 && tries < 6000; tries++) { const sz = (1.4 + rnd()) * pxCm, x = rnd() * W, y = rnd() * W; if (far(x, y, sz, 0.55)) { P.push({ x, y, s: sz }); n++; } }
  const shoe = id === 'shoe', g2 = shoe ? newCtx(W) : null;
  for (const q of P) {
    const a = rnd() * Math.PI * 2, sk = 1 + Math.floor(rnd() * 99991), small = q.s < 3 * pxCm;
    // Drawn across the edges too: seamless.
    for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
      g.save(); g.translate(q.x + ox, q.y + oy); g.rotate(a); g.scale(q.s, q.s);
      if (shoe) laceSpray(g, sk, small); else drawGownMotif(g as unknown as GownLaceCanvas, id as Exclude<GownLace, 'none'>);
      g.restore();
      if (g2) { g2.save(); g2.translate(q.x + ox, q.y + oy); g2.rotate(a); g2.scale(q.s, q.s); laceSpray(g2, sk, small, true); g2.restore(); }
    }
  }
  if (g2) {
    // The shoe's picots: small raised dots on the net (90 per 8 × 8 cm, as on the shoe).
    g.fillStyle = INK; g2.fillStyle = INK;
    const n = Math.round((90 * (cm * cm)) / 64), r = 0.035 * pxCm;
    for (let i = 0; i < n; i++) { const x = rnd() * W, y = rnd() * W; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g2.beginPath(); g2.arc(x, y, r, 0, Math.PI * 2); g2.fill(); }
  }
  const D = g.getImageData(0, 0, W, W).data, A = new Float32Array(W * W);
  for (let o = 0; o < W * W; o++) A[o] = D[o * 4 + 3]! / 255;
  // Shoe lace: the cord stands up, the cloth-stitch fill sits lower (0.3).
  let Hs = A;
  if (g2) { const E = g2.getImageData(0, 0, W, W).data, Q = new Float32Array(W * W); for (let o = 0; o < W * W; o++) Q[o] = 0.3 * A[o]! + E[o * 4 + 3]! / 255; Hs = Q; }
  // The thread stands up where it is dense: a soft, rounded cord.
  const Hh = new Float32Array(W * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { let s2 = 0; for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) s2 += Hs[((y + k + W) % W) * W + ((x + l + W) % W)]!; Hh[y * W + x] = s2 / 9; }
  const mm = (cm * 10) / W, SX = new Float32Array(W * W), SY = new Float32Array(W * W);
  let smax = 1e-6;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x;
    SX[o] = (Hh[y * W + ((x + 1) % W)]! - Hh[y * W + ((x + W - 1) % W)]!) / (2 * mm);
    SY[o] = (Hh[((y + 1) % W) * W + x]! - Hh[((y + W - 1) % W) * W + x]!) / (2 * mm);
    smax = Math.max(smax, Math.abs(SX[o]!), Math.abs(SY[o]!));
  }
  const px = new Uint8Array(W * W * 4);
  for (let o = 0; o < W * W; o++) { px[o * 4] = Math.round(127.5 + (127 * SX[o]!) / smax); px[o * 4 + 1] = Math.round(127.5 + (127 * SY[o]!) / smax); px[o * 4 + 2] = Math.round(255 * Math.min(1, A[o]! * 1.15)); px[o * 4 + 3] = 255; }
  return { px, W, id, k: smax * GOWN_SURF_LACE.cordK, motifs: P.length };
}
