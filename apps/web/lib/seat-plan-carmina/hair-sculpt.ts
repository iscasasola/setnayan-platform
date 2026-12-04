/**
 * 💇 seat-plan-carmina/hair-sculpt — the guests' hair at Carmina level (Fable's drawing, owner approved 3 Dec:
 * `build-sessions/seat-hair/fable/hair_carmina_prototype.html`, spec `HAIR_CARMINA_DESIGN.md`).
 *
 * A cut is a few SCULPTED SHEETS: a row of guide strands lofted into one surface, so the whole sheet has one comb
 * direction and the highlight crosses it as one band (polished hair, not a mop of ribbons). Each sheet is drawn in up to
 * three layers a millimetre apart; the hair set's strand height decides which strands each layer keeps. Buns are a coiled
 * rope, a ponytail a rope, a braid a plaited rope; a barber's fade is its own blended sheet that thins to skin; a hairline
 * leads in with fine baby hairs (the wisp layer). One sculpt, two sizes: the close-up (the look sheet) and the room's light
 * version (one layer, fewer strands).
 *
 * Every number shown is measured on the head it is sculpted on (`prop`, measured by the bake): the hair top to chin over
 * temple width is φ for every cut worn down (the crown's lift is solved), the hairline sits on its thirds line, lengths
 * end on thirds lines, nothing falls over the face. Held by `hair-sculpt.test.ts`.
 *
 * Pure geometry (no DOM, no textures): it runs in the browser and in the tests. Same hair for every guest with the cut
 * (seeded). Without the head's measured proportion there is no sculpt, never a guess.
 */
import * as THREE from 'three';

type V3 = THREE.Vector3;
const Vec = THREE.Vector3;
const PHI = (1 + Math.sqrt(5)) / 2, DEG = Math.PI / 180;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The hair set's rows (see `hair-set.ts`): 0 sleek · 1 soft · 2 textured · 3 taper (the grain inside a fade). */
const VT = (v: number) => (v < 0.75 ? v * 0.6 : 0.45 + (v - 0.75) * 2.2);
/** Metres of hair across one tile of the set, and of edge across one tile of the baby-hair map. */
const TILE = 0.24, WISP_TILE = 0.07;
/** Metres over which the loose top layers thin at a hairline (the under layer starts solid; the wisps lead up to it). */
const ROOT_LEN = 0.0045;

export type CarminaHeadProp = { top: number; chin: number; U: number; W: number; zc: number };
export type HairFig = 'female' | 'male';
export type HairFinish = 'glass' | 'soft' | 'groomed' | 'matte';
export type HairBangs = 'none' | 'curtain' | 'blunt' | 'fringe';

/* ══ THE HEAD THE HAIR IS SCULPTED ON ═══════════════════════════════════════════════════════════════════════════════
   scalp: the head's radius in every direction from the skull's centre (rays on the mannequin's own head);
   body:  the neck and torso's radius round a standing axis at every height (long hair lies on the back, never in it). */
function rayTri(o: V3, d: V3, a: V3, b: V3, c: V3): number {
  const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const inv = 1 / det, tx = o.x - a.x, ty = o.y - a.y, tz = o.z - a.z, u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}
const sph = (az: number, pol: number) => new Vec(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));

export type HairHead = {
  P: CarminaHeadProp;
  U: number;
  c: V3;
  zA: number;
  fig: HairFig;
  Rf: (d: V3) => number;
  on: (d: V3, lift: number) => V3;
  polAtY: (az: number, y: number, lift?: number) => number;
  hairU: (azDeg: number) => number;
  hairDir: (azDeg: number, dU?: number) => V3;
  collide: (p: V3, clear: number) => V3;
  bodyAt: (y: number, azDeg: number, clear: number) => V3;
};

/** The figure's body: positions, triangles, and each vertex's colour zone (0 = skin). */
export type HairBodySource = { position: ArrayLike<number>; index: ArrayLike<number>; zone: ArrayLike<number> };

export function makeHairHead(body: HairBodySource, P: CarminaHeadProp, fig: HairFig): HairHead {
  const pos = body.position, idx = body.index, zone = body.zone, U = P.U;
  const c = new Vec(0, P.top - 0.095, P.zc), tri = (i: number) => new Vec(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  const headT: Array<[V3, V3, V3]> = [], bodyT: Array<[V3, V3, V3]> = [];
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t]!, i1 = idx[t + 1]!, i2 = idx[t + 2]!, a = tri(i0), b = tri(i1), d = tri(i2);
    const skin = Math.round(zone[i0]!) === 0 && Math.round(zone[i1]!) === 0 && Math.round(zone[i2]!) === 0;
    if (skin && Math.min(a.y, b.y, d.y) > P.chin - 0.06) headT.push([a, b, d]);
    const cy = (a.y + b.y + d.y) / 3;
    if (Math.max(a.y, b.y, d.y) > 0.78 && cy < P.chin - 0.012) bodyT.push([a, b, d]);
  }
  const NA = 72, NP = 37, R = new Float32Array(NA * NP);
  for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) {
    const d = sph((i / NA) * 2 * Math.PI - Math.PI, (j / (NP - 1)) * Math.PI);
    let far = 0;
    for (const [a, b, e] of headT) { const t = rayTri(c, d, a, b, e); if (t > far && t < 0.2) far = t; }
    R[j * NA + i] = far;
  }
  /* below the head (into the neck) there is nothing to hit: carry the last ring down */
  for (let j = 1; j < NP; j++) for (let i = 0; i < NA; i++) if (R[j * NA + i]! < 0.03) R[j * NA + i] = R[(j - 1) * NA + i]!;
  const blur = (src: Float32Array) => {
    const o = new Float32Array(src.length);
    for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj < 0 || jj >= NP) continue; const w = di || dj ? 1 : 2; s += src[jj * NA + ((i + di + NA) % NA)]! * w; n += w; }
      o[j * NA + i] = Math.max(src[j * NA + i]! - 0.0005, s / n);
    }
    return o;
  };
  /* never under the real head: each direction takes the farthest of its neighbours before smoothing (the mannequin is faceted) */
  const wide = (src: Float32Array) => {
    const o = new Float32Array(src.length);
    for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) {
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj >= 0 && jj < NP) m = Math.max(m, src[jj * NA + ((i + di + NA) % NA)]!); }
      o[j * NA + i] = lerp(src[j * NA + i]!, m, 0.7 * (1 - smooth(105, 130, (j / (NP - 1)) * 180)));
    }
    return o;
  };
  const Rs = blur(wide(blur(R)));
  const Rf = (d: V3) => {
    const az = Math.atan2(d.x, d.z), pol = Math.acos(clamp(d.y, -1, 1)), fi = ((az + Math.PI) / (2 * Math.PI)) * NA, fj = (pol / Math.PI) * (NP - 1);
    const i0 = Math.floor(fi) % NA, i1 = (i0 + 1) % NA, j0 = Math.min(NP - 2, Math.floor(fj)), tx = fi - Math.floor(fi), ty = fj - j0;
    return lerp(lerp(Rs[j0 * NA + i0]!, Rs[j0 * NA + i1]!, tx), lerp(Rs[(j0 + 1) * NA + i0]!, Rs[(j0 + 1) * NA + i1]!, tx), ty);
  };
  /* the body's radius round a standing axis */
  const zA = -0.02, Y0 = 0.78, DY = 0.0125, NY = Math.ceil((P.chin - Y0) / DY) + 1, NB = 72, B = new Float32Array(NY * NB), o = new Vec();
  for (let j = 0; j < NY; j++) for (let i = 0; i < NB; i++) {
    const az = (i / NB) * 2 * Math.PI - Math.PI, d = new Vec(Math.sin(az), 0, Math.cos(az));
    o.set(0, Y0 + j * DY, zA);
    let far = 0.03;
    for (const [a, b, e] of bodyT) { const t = rayTri(o, d, a, b, e); if (t > far && t < 0.4) far = t; }
    B[j * NB + i] = far;
  }
  const Bf = (y: number, az: number) => {
    const fj = clamp((y - Y0) / DY, 0, NY - 1.001), fi = ((az + Math.PI) / (2 * Math.PI)) * NB, j0 = Math.floor(fj), i0 = Math.floor(fi) % NB, i1 = (i0 + 1) % NB, tx = fi - Math.floor(fi), ty = fj - j0;
    return lerp(lerp(B[j0 * NB + i0]!, B[j0 * NB + i1]!, tx), lerp(B[(j0 + 1) * NB + i0]!, B[(j0 + 1) * NB + i1]!, tx), ty);
  };
  const on = (d: V3, lift: number) => c.clone().addScaledVector(d, Rf(d) + lift);
  /* the polar angle at which the scalp (plus a lift) is at height y, on azimuth az */
  const polAtY = (az: number, y: number, lift = 0) => { let lo = 0.05, hi = 2.7; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (on(sph(az, m), lift).y > y) lo = m; else hi = m; } return (lo + hi) / 2; };
  /* the hairline, in thirds units (U) below the crown, by azimuth: 0.882 U at the centre of the forehead (the forehead
     shown is U/φ). Women: a rounded front. Men: a slight peak, the temples a little higher (a soft recession). The nape
     ends where this mannequin's skull turns into its neck (2.2 to 2.4 U), not on the neck. */
  const HL = fig === 'male'
    ? [[0, 0.9], [9, 0.875], [22, 0.815], [33, 0.8], [43, 0.9], [52, 1.15], [66, 1.7], [76, 2.05], [88, 1.92], [100, 1.85], [116, 2.08], [140, 2.3], [180, 2.36]]
    : [[0, 0.882], [18, 0.875], [35, 0.92], [52, 1.15], [66, 1.7], [76, 2.05], [88, 1.92], [100, 1.85], [116, 2.08], [140, 2.3], [180, 2.36]];
  const hl1 = (a: number) => { for (let i = 1; i < HL.length; i++) if (a <= HL[i]![0]!) return lerp(HL[i - 1]![1]!, HL[i]![1]!, (a - HL[i - 1]![0]!) / (HL[i]![0]! - HL[i - 1]![0]!)); return HL[HL.length - 1]![1]!; };
  const hairU = (azDeg: number) => { const a = Math.abs(azDeg), f = (x: number) => hl1(x < 0 ? -x : x > 180 ? 360 - x : x); return (f(a - 7) + f(a - 3.5) + 2 * f(a) + f(a + 3.5) + f(a + 7)) / 6; };
  const hairDir = (azDeg: number, dU = 0) => sph(azDeg * DEG, polAtY(azDeg * DEG, P.top - (hairU(azDeg) + dU) * U));
  const collide = (p: V3, clear: number) => {
    if (p.y > P.chin - 0.03) {
      const d = p.clone().sub(c), r = d.length();
      d.multiplyScalar(1 / r);
      if (Math.acos(clamp(d.y, -1, 1)) < 2.5) { const need = Rf(d) + clear; if (r < need) p.copy(c).addScaledVector(d, need); }
    }
    if (p.y < P.chin - 0.012) {
      const hx = p.x, hz = p.z - zA, r = Math.hypot(hx, hz), need = Bf(p.y, Math.atan2(hx, hz)) + clear;
      if (r < need && r > 1e-5) { p.x = (hx / r) * need; p.z = zA + (hz / r) * need; }
    }
    return p;
  };
  const bodyAt = (y: number, azDeg: number, clear: number) => { const az = azDeg * DEG, r = Bf(y, az) + clear; return new Vec(Math.sin(az) * r, y, zA + Math.cos(az) * r); };
  return { P, U, c, zA, Rf, on, polAtY, hairU, hairDir, collide, bodyAt, fig };
}

/* ══ SCULPTED HAIR: lofted sheets of combed strands ═════════════════════════════════════════════════════════════════ */
function crv<T>(ctrl: readonly T[], t: number, get: (c: T) => number) {
  const n = ctrl.length - 1, x = Math.min(n - 1e-6, t * n), i = Math.floor(x), f = x - i, g = (k: number) => get(ctrl[clamp(k, 0, n)]!);
  const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2), f2 = f * f, f3 = f2 * f;
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
}
function resample(pts: V3[], n: number): V3[] {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  const L = acc[acc.length - 1]!, out: V3[] = [];
  for (let k = 0; k < n; k++) {
    const s = (L * k) / (n - 1);
    let i = 1;
    while (i < acc.length - 1 && acc[i]! < s) i++;
    out.push(pts[i - 1]!.clone().lerp(pts[i]!, clamp((s - acc[i - 1]!) / Math.max(acc[i]! - acc[i - 1]!, 1e-9))));
  }
  return out;
}

/** A growing mesh: `p` position · `n` normal · `uv` the set's coordinates · `t` the strand's direction · `q` hairP
    (layer + neat, edge, shade, v; on a fade: grain, density, shade, v) · `k` 1 where a point is hair on the head (it
    counts toward the silhouette). `fade` holds the blended pieces (fade, root shade, baby hairs). */
class HairBuf {
  p: number[] = []; n: number[] = []; uv: number[] = []; t: number[] = []; q: number[] = []; i: number[] = []; k: number[] = [];
  mark = 1;
  seed: () => number;
  fade: HairBuf | null;
  constructor(root = true) { this.seed = seeded(root ? 5 : 9); this.fade = root ? new HairBuf(false) : null; }
  get tris() { return this.i.length / 3; }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('hairUV', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('hairT', new THREE.Float32BufferAttribute(this.t, 3));
    g.setAttribute('hairP', new THREE.Float32BufferAttribute(this.q, 4));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

type Ctrl = { d: V3; l: number };
type Wave = { amp: number; len: number; ramp?: number; phase?: number; side?: number };
type Curl = { frac: number; turn: number; room?: number };
type Fall = { to: V3; t1: V3; k0?: number; k1?: number; wave?: Wave | null; clear?: number; curl?: Curl | null };
type WispOpts = { at?: 'root' | 'tip' | 'side'; past?: number; over?: number; u0?: number; u1?: number; max?: number; skin?: number; droop?: number; end?: boolean; from?: number; to?: number; match?: number; slant?: number };
type SheetSpec = {
  N: number; M: number; row?: number;
  ctrl: (u: number) => Ctrl[];
  fall?: ((u: number, P0: V3, T0: V3, S: SheetSpec) => Fall | null) | null;
  lift?: (u: number, t: number, d: V3) => number | null;
  gap?: number; uAt?: number; uScale?: number; layers?: number[];
  neat?: boolean; feather?: readonly [number, number]; featherUnder?: boolean;
  tipWisp?: WispOpts | null; sideWisp?: WispOpts | WispOpts[] | null; rootWisp?: WispOpts; wisp?: boolean;
  eRoot?: number; e0?: number; e1?: number; edge?: (u: number, v: number) => number; ao?: (u: number, v: number) => number;
  fade?: boolean; dens?: (u: number, v: number) => number; grain?: number;
  u0?: number; u1?: number; front?: boolean;
};
type Grid = V3[][] & { hf?: number };

/** Loft a grid of strands G[i][j] into the buffer. */
function loft(buf0: HairBuf, H: HairHead, G: Grid, S: SheetSpec, lod: boolean) {
  const buf = S.fade ? buf0.fade! : buf0, N = G.length - 1, M = G[0]!.length - 1, row = S.row ?? 0, u0 = buf.seed() * 7;
  const us = [0], jr = Math.round(M * (S.uAt ?? 0.45));
  const sl = G.map((st) => { let L = 0; for (let j = 1; j <= M; j++) L += st[j]!.distanceTo(st[j - 1]!); return Math.max(L, 1e-4); });
  let flips = 0, keeps = 0;
  for (let i = 1; i <= N; i++) us.push(us[i - 1]! + (G[i]![jr]!.distanceTo(G[i - 1]![jr]!) / TILE) * (S.uScale ?? 1));
  const nor = G.map((st, i) => st.map((p, j) => {
    const du = G[Math.min(N, i + 1)]![j]!.clone().sub(G[Math.max(0, i - 1)]![j]!), dv = st[Math.min(M, j + 1)]!.clone().sub(st[Math.max(0, j - 1)]!);
    const n = du.cross(dv);
    if (n.lengthSq() < 1e-16) n.copy(p).sub(H.c);
    n.normalize();
    const ref = p.y > H.c.y - 0.03 ? H.c : new Vec(0, p.y, lerp(H.c.z, H.zA, clamp((H.c.y - 0.03 - p.y) / 0.1)));
    if (n.dot(p.clone().sub(ref)) < 0) { n.negate(); flips++; } else keeps++;
    return n;
  }));
  const rev = flips > keeps;
  const layers = lod || S.fade ? [0] : (S.layers ?? [0, 1, 2]);
  for (const L of layers) {
    const su = !lod && !S.fade && L === 0 && N % 2 === 0 ? 2 : 1, base = buf.p.length / 3, cols = N / su + 1;
    for (let i = 0; i <= N; i += su) for (let j = 0; j <= M; j++) {
      const p = G[i]![j]!, n = nor[i]![j]!, u = i / N, v = j / M;
      /* the light version has fewer strands round the head: it rides a little higher so its chords never cut into the scalp */
      const off = L * (S.gap ?? 0.0012) * (0.25 + 0.75 * v) + (lod ? (S.fade ? 0.0014 : 0.0022) : 0);
      const T = G[i]![Math.min(M, j + 1)]!.clone().sub(G[i]![Math.max(0, j - 1)]!).normalize();
      buf.p.push(p.x + n.x * off, p.y + n.y * off, p.z + n.z * off);
      buf.n.push(n.x, n.y, n.z);
      buf.t.push(T.x, T.y, T.z);
      buf.uv.push(u0 + us[i]! + L * 0.37, (row + 0.012 + 0.976 * VT(v)) / 4);
      const edge = Math.max(
        S.e0 ? 1 - smooth(0, S.e0, u) : 0,
        S.e1 ? 1 - smooth(0, S.e1, 1 - u) : 0,
        S.eRoot && L > 0 ? 1 - smooth(0, Math.min(S.eRoot, ROOT_LEN / sl[i]!), v) : 0,
        S.feather && (L > 0 || (S.featherUnder ?? S.neat === false)) ? S.feather[1] * smooth(S.feather[0], 1, v) : 0,
        S.edge ? S.edge(u, v) : 0,
      );
      const ao = (lod ? 0.95 : [0.84, 0.93, 1][L]!) * lerp(0.8, 1, smooth(0, 0.14, v)) * (S.ao ? S.ao(u, v) : 1);
      if (S.fade) buf.q.push(S.grain ?? 0, S.dens!(u, v), lerp(0.86, 1, v), v);
      else buf.q.push((lod ? 0 : L) + (S.neat ? 0.5 : 0), edge, ao, v);
      buf.k.push(buf0.mark);
    }
    for (let a = 0; a < cols - 1; a++) for (let j = 0; j < M; j++) {
      const k = base + a * (M + 1) + j;
      if (rev) buf.i.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
      else buf.i.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2);
    }
  }
}

/** A sheet from a spec: `ctrl(u)` → on-head control points (direction from the skull's centre, lift off the scalp);
    `fall(u, P0, T0)` → how it leaves the head (a curve to a landing point, waves, the end curl). */
function sheet(buf: HairBuf, H: HairHead, S: SheetSpec, lod: boolean): Grid {
  /* a fade lies a millimetre off the scalp: its light version keeps enough strands round the head not to cut into it */
  const Nn = !lod ? S.N : S.fade ? Math.max(20, Math.round(S.N / 2)) : Math.max(4, Math.round(S.N / 4));
  const M = !lod ? S.M : S.fade ? Math.max(3, Math.round(S.M / 2)) : Math.max(4, Math.round(S.M / 3));
  const G: Grid = [];
  let hf = 1;
  for (let i = 0; i <= Nn; i++) {
    const u = lerp(S.u0 ?? 0, S.u1 ?? 1, i / Nn), ctrl = S.ctrl(u), K = 22, pts: V3[] = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K, d = new Vec(crv(ctrl, t, (c) => c.d.x), crv(ctrl, t, (c) => c.d.y), crv(ctrl, t, (c) => c.d.z)).normalize();
      pts.push(H.on(d, Math.max(0.0005, (S.lift ? S.lift(u, t, d) : null) ?? crv(ctrl, t, (c) => c.l))));
    }
    const f = S.fall ? S.fall(u, pts[K]!, pts[K]!.clone().sub(pts[K - 1]!).normalize(), S) : null;
    if (f) {
      const P0 = pts[K]!, L = P0.distanceTo(f.to), m0 = pts[K]!.clone().sub(pts[K - 1]!).normalize().multiplyScalar(L * (f.k0 ?? 0.6)), m1 = f.t1.clone().normalize().multiplyScalar(L * (f.k1 ?? 0.6));
      const free: V3[] = [], KF = 30;
      for (let k = 1; k <= KF; k++) {
        const t = k / KF, t2 = t * t, t3 = t2 * t;
        free.push(P0.clone().multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(m0, t3 - 2 * t2 + t).addScaledVector(f.to, -2 * t3 + 3 * t2).addScaledVector(m1, t3 - t2));
      }
      const A = f.wave?.amp ?? 0, clear = (f.clear ?? 0.007) + A * 0.6;
      const pass = () => free.forEach((p) => H.collide(p, clear));
      pass();
      for (let it = 0; it < 3; it++) { for (let k = 1; k < free.length - 1; k++) free[k]!.lerp(free[k - 1]!.clone().add(free[k + 1]!).multiplyScalar(0.5), 0.5); pass(); }
      if (A > 0 && f.wave) {
        /* sculpted waves: every strand swings in step, so the ridges run level across the sheet (a set wave, not frizz) */
        const w = f.wave, out = new Vec(), X = new Vec(), T = new Vec();
        let s = 0;
        for (let k = 0; k < free.length; k++) {
          const prev = k ? free[k - 1]! : P0;
          s += free[k]!.distanceTo(prev);
          T.subVectors(free[Math.min(free.length - 1, k + 1)]!, prev).normalize();
          out.set(free[k]!.x, 0, free[k]!.z - H.zA).normalize();
          X.crossVectors(T, out).normalize();
          const ph = (2 * Math.PI * (P0.y - free[k]!.y)) / w.len + (w.phase ?? 0), ramp = smooth(0, w.ramp ?? 0.05, s) * (1 - 0.35 * smooth(0.7, 1, k / free.length));
          free[k]!.addScaledVector(out, A * 0.6 * ramp * Math.cos(ph)).addScaledVector(X, A * ramp * Math.sin(ph) * (w.side ?? 1));
        }
      }
      if (f.curl) {
        /* the ends finish together: the last stretch of every strand turns under in one soft sculpted curl */
        const n = free.length, k0 = Math.floor(n * (1 - f.curl.frac)), b = free[k0]!.clone(), dT = b.y - free[n - 1]!.y, r = dT / f.curl.turn, o2 = new Vec(b.x, 0, b.z - H.zA).normalize();
        for (let k = k0 + 1; k < n; k++) { const th = ((b.y - free[k]!.y) / dT) * f.curl.turn; free[k]!.set(b.x, b.y - r * Math.sin(th), b.z).addScaledVector(o2, -r * (1 - Math.cos(th))); }
      }
      pts.push(...free);
    }
    if (i === 0) { let a = 0, b = 0; for (let k = 1; k < pts.length; k++) { const d = pts[k]!.distanceTo(pts[k - 1]!); b += d; if (k <= K) a += d; } hf = a / b; }
    G.push(resample(pts, M + 1));
  }
  G.hf = hf;
  loft(buf, H, G, S, lod);
  if (!lod && !S.fade && S.wisp !== false) {
    if (S.eRoot) wisps(buf, H, G, { at: 'root', ...(S.rootWisp ?? {}) });
    if (S.tipWisp) wisps(buf, H, G, { at: 'tip', ...S.tipWisp });
    if (S.sideWisp) for (const w of ([] as WispOpts[]).concat(S.sideWisp)) wisps(buf, H, G, { at: 'side', ...w });
  }
  return G;
}

/** Baby hairs along an edge of a sheet: a thin blended card (in the cut's blended mesh, so no extra draw), drawn with the
    wisp map. `root`: past the first strands onto the skin. `tip`: past the ends. `side`: along a parted cut's front
    strand. Close-up only. */
function wisps(buf0: HairBuf, H: HairHead, G: Grid, o: WispOpts) {
  const buf = buf0.fade!, N = G.length - 1, M = G[0]!.length - 1, rnd = buf.seed, u0 = rnd() * 9, cols: V3[][] = [], den: number[] = [];
  const along = (st: V3[], s: number) => {
    let acc = 0;
    for (let j = 1; j <= M; j++) { const d = st[j]!.distanceTo(st[j - 1]!); if (acc + d >= s) return st[j - 1]!.clone().lerp(st[j]!, (s - acc) / Math.max(d, 1e-9)); acc += d; }
    return st[M]!.clone();
  };
  const onSkin = (p: V3, l: number) => H.on(p.clone().sub(H.c).normalize(), l);
  const outOf = (p: V3) => (p.y > H.P.chin - 0.01 ? p.clone().sub(H.c) : new Vec(p.x, 0, p.z - H.zA)).normalize();
  if (o.at === 'root') {
    const past = o.past ?? 0.0075, over = o.over ?? 0.0065, a0 = o.u0 ?? 0, a1 = o.u1 ?? 1;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      if (u < a0 || u > a1) continue;
      const st = G[i]!, T = st[1]!.clone().sub(st[0]!).normalize(), pk = past * (0.6 + 0.9 * rnd());
      cols.push([onSkin(st[0]!.clone().addScaledVector(T, -pk), 0.0009), onSkin(st[0]!.clone().addScaledVector(T, -pk * 0.4), 0.001), ...[0.05, 1].map((k) => { const p = along(st, over * k); return p.addScaledVector(outOf(p), 0.0022); })]);
      den.push((o.max ?? 1) * smooth(a0, a0 + 0.06, u) * smooth(a1, a1 - 0.06, u));
    }
  } else if (o.at === 'tip') {
    const past = o.past ?? 0.008, over = o.over ?? 0.009, a0 = o.u0 ?? 0, a1 = o.u1 ?? 1;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      if (u < a0 || u > a1) continue;
      const st = G[i]!, T = st[M]!.clone().sub(st[M - 1]!).normalize(), pk = past * (0.6 + 0.8 * rnd());
      let L = 0;
      for (let j = 1; j <= M; j++) L += st[j]!.distanceTo(st[j - 1]!);
      const fr = (k: number) => { const p = st[M]!.clone().addScaledVector(T, pk * k); if (o.skin) return onSkin(p, o.skin); p.y -= (o.droop ?? 0) * pk * k * k; return H.collide(p, 0.004); };
      cols.push([fr(1), fr(0.4), ...[0.3, 1].map((k) => { const p = along(st, L - over * k); return o.skin ? onSkin(p, o.skin + 0.0016) : p.addScaledVector(outOf(p), 0.0024); })]);
      den.push((o.max ?? 1) * smooth(a0, a0 + 0.06, u) * smooth(a1, a1 - 0.06, u));
    }
  } else {
    /* along a side strand: the hairs leave the skin a little earlier along the hairline and slant into the combed hair */
    const i0 = o.end ? N : 0, i1 = o.end ? N - 1 : 1, st = G[i0]!, past = o.past ?? 0.005, over = o.over ?? 0.006, slant = o.slant ?? 0.006;
    let L = 0;
    for (let j = 1; j <= M; j++) L += st[j]!.distanceTo(st[j - 1]!);
    const s0 = (o.from ?? 0) * L, s1 = (o.to ?? (G.hf ?? 1) * 0.8) * L, n = Math.max(6, Math.round((s1 - s0) / 0.004));
    for (let k = 0; k <= n; k++) {
      const s = lerp(s0, s1, k / n), p = along(st, s), q = along(G[i1]!, s * (o.match ?? 1)), out = p.clone().sub(q).normalize(), pk = past * (0.7 + 0.6 * rnd()), b = along(st, Math.max(0, s - slant));
      cols.push([onSkin(b.clone().addScaledVector(out, pk), 0.0009), onSkin(b.clone().lerp(p, 0.5).addScaledVector(out, pk * 0.4), 0.001), ...[0.3, 1].map((kk) => { const r = p.clone().addScaledVector(out, -over * kk); return r.addScaledVector(outOf(r), 0.0024); })]);
      den.push((o.max ?? 1) * smooth(0, 0.1, k / n) * smooth(1, 0.85, k / n));
    }
  }
  if (cols.length < 2) return;
  const base = buf.p.length / 3;
  let ua = 0;
  cols.forEach((c, i) => {
    if (i) ua += c[2]!.distanceTo(cols[i - 1]![2]!) / WISP_TILE;
    const n = outOf(c[2]!), T = c[3]!.clone().sub(c[0]!).normalize();
    c.forEach((p, k) => {
      const v = k / 3;
      buf.p.push(p.x, p.y, p.z); buf.n.push(n.x, n.y, n.z); buf.t.push(T.x, T.y, T.z);
      buf.uv.push(u0 + ua, 0.02 + 0.96 * v);
      buf.q.push(o.at === 'tip' ? 3 : 2, den[i]! * [1, 1, 1, 0][k]!, 0.9, v);
      buf.k.push(0);
    });
  });
  for (let i = 0; i < cols.length - 1; i++) for (let k = 0; k < 3; k++) { const a = base + i * 4 + k; buf.i.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
}

type CoilOpts = { r: number; tube: number; h: number; turns?: number; start?: number; sx?: number; sy?: number; row?: number };
/** A chignon: one rope of hair coiled on itself (a real modelled piece, as Carmina models its laces). */
function coil(buf: HairBuf, at: V3, axis: V3, o: CoilOpts, lod: boolean) {
  const turns = o.turns ?? 2.3, SEG = lod ? 22 : 64, RAD = lod ? 5 : 10, up = Math.abs(axis.y) > 0.9 ? new Vec(1, 0, 0) : new Vec(0, 1, 0);
  const ex = new Vec().crossVectors(up, axis).normalize(), ey = new Vec().crossVectors(axis, ex).normalize(), C: V3[] = [];
  for (let k = 0; k <= SEG; k++) {
    const t = k / SEG, th = t * turns * 2 * Math.PI + (o.start ?? 0), r = lerp(o.r, o.r * 0.12, Math.pow(t, 0.8)), h = o.h * (0.15 + 0.85 * Math.sin(t * Math.PI * 0.5)) - (t > 0.92 ? (t - 0.92) * o.h * 6 : 0);
    C.push(at.clone().addScaledVector(ex, Math.cos(th) * r * (o.sx ?? 1)).addScaledVector(ey, Math.sin(th) * r * (o.sy ?? 1)).addScaledVector(axis, h));
  }
  const base = buf.p.length / 3, u0 = buf.seed() * 5, T = new Vec(), nn = new Vec(), bb = new Vec();
  for (let k = 0; k <= SEG; k++) {
    T.subVectors(C[Math.min(SEG, k + 1)]!, C[Math.max(0, k - 1)]!).normalize();
    nn.copy(axis).addScaledVector(T, -axis.dot(T)).normalize();
    bb.crossVectors(T, nn);
    const t = k / SEG, rt = o.tube * lerp(1, 0.55, t);
    for (let a = 0; a <= RAD; a++) {
      const an = (a / RAD) * 2 * Math.PI, n = nn.clone().multiplyScalar(Math.cos(an)).addScaledVector(bb, Math.sin(an)), p = C[k]!.clone().addScaledVector(n, rt);
      buf.p.push(p.x, p.y, p.z); buf.n.push(n.x, n.y, n.z); buf.t.push(T.x, T.y, T.z);
      buf.uv.push(u0 + (a / RAD) * ((2 * Math.PI * o.tube) / TILE), ((o.row ?? 0) + 0.012 + 0.976 * VT(lerp(0.1, 0.7, t))) / 4);
      buf.q.push(0.5, 0, lerp(0.62, 1, clamp(n.dot(axis) * 0.6 + 0.55)) * lerp(1, 0.7, smooth(0.6, 1, t)), 0.5);
      buf.k.push(0);
    }
  }
  for (let k = 0; k < SEG; k++) for (let a = 0; a < RAD; a++) { const i = base + k * (RAD + 1) + a; buf.i.push(i, i + RAD + 1, i + 1, i + 1, i + RAD + 1, i + RAD + 2); }
}

type TubeOpts = { r: (t: number) => number; rad?: number; braid?: number; row?: number; v0?: number; v1?: number; out?: (p: V3) => V3; flat?: number; ao?: number };
/** A rope of hair along a line: a ponytail, a pigtail, a plait (`braid` = the plait's pitch in metres). */
function tube(buf: HairBuf, H: HairHead, C0: V3[], o: TubeOpts, lod: boolean) {
  const C = lod ? resample(C0, Math.max(6, Math.round(C0.length / 3))) : C0, SEG = C.length - 1, RAD = lod ? 5 : (o.rad ?? 10), row = o.row ?? 0;
  const base = buf.p.length / 3, u0 = buf.seed() * 5, T = new Vec(), nn = new Vec(), bb = new Vec(), ref = new Vec();
  let s = 0, rm = 0;
  for (let k = 0; k <= 8; k++) rm += o.r(k / 8) / 9;
  for (let k = 0; k <= SEG; k++) {
    const t = k / SEG;
    if (k) s += C[k]!.distanceTo(C[k - 1]!);
    T.subVectors(C[Math.min(SEG, k + 1)]!, C[Math.max(0, k - 1)]!).normalize();
    if (o.out) ref.copy(o.out(C[k]!)); else ref.set(C[k]!.x, 0, C[k]!.z - H.zA);
    if (ref.lengthSq() < 1e-8) ref.set(0, 0, -1);
    nn.copy(ref).addScaledVector(T, -ref.dot(T)).normalize();
    bb.crossVectors(T, nn);
    const ra = o.r(t), ph = o.braid ? (2 * Math.PI * s) / o.braid : 0;
    for (let a = 0; a <= RAD; a++) {
      const an = (a / RAD) * 2 * Math.PI, ca = Math.cos(an), sa = Math.sin(an), n = nn.clone().multiplyScalar(ca).addScaledVector(bb, sa);
      /* a plait: the rope swings side to side and swells where the strands cross */
      const swell = o.braid ? 1 + 0.2 * Math.sin(ph) * sa + 0.12 * Math.cos(2 * ph) * ca : 1;
      const p = C[k]!.clone().addScaledVector(nn, ca * ra * (o.flat ?? 1) * swell).addScaledVector(bb, sa * ra * swell);
      const ht = o.braid ? T.clone().addScaledVector(bb, 0.75 * Math.cos(ph) * (ca > 0 ? 1 : -1)).normalize() : T;
      buf.p.push(p.x, p.y, p.z); buf.n.push(n.x, n.y, n.z); buf.t.push(ht.x, ht.y, ht.z);
      const v = lerp(o.v0 ?? 0.1, o.v1 ?? 1, t);
      buf.uv.push(u0 + (a / RAD) * ((2 * Math.PI * rm) / TILE) + (o.braid ? Math.sin(ph) * 0.06 : 0), (row + 0.012 + 0.976 * VT(v)) / 4);
      buf.q.push(0.5, 0, lerp(0.72, 1, clamp(n.y * 0.4 + 0.7)) * (o.braid ? lerp(0.55, 1, clamp(0.5 + 0.5 * Math.cos(2 * ph) * ca + 0.35 * Math.sin(ph) * sa)) : 1) * (o.ao ?? 1), v);
      buf.k.push(0);
    }
  }
  for (let k = 0; k < SEG; k++) for (let a = 0; a < RAD; a++) { const i = base + k * (RAD + 1) + a; buf.i.push(i, i + RAD + 1, i + 1, i + 1, i + RAD + 1, i + RAD + 2); }
}
/** A small twisted bow: the tied hair of a half-up. Two loops of twisted rope either side of a wrap, and two short ends. */
function bowKnot(buf: HairBuf, H: HairHead, g: V3, lift: number, lod: boolean) {
  const ex = new Vec(1, 0, 0), ey = new Vec().crossVectors(g, ex).normalize(), O = H.on(g, lift), out = (p: V3) => p.clone().sub(H.c);
  const at = (x: number, y: number, l: number) => H.on(O.clone().addScaledVector(ex, x).addScaledVector(ey, y).sub(H.c).normalize(), l);
  const a = 0.036, C: V3[] = [], n = lod ? 24 : 56;
  for (let k = 0; k <= n; k++) { const t = (k / n) * 2 * Math.PI, den = 1 + Math.sin(t) ** 2; C.push(at((a * Math.cos(t)) / den, (a * 1.5 * Math.sin(t) * Math.cos(t)) / den + 0.002, lift + 0.003 + 0.005 * Math.abs(Math.cos(t)) + 0.002 * Math.sin(t))); }
  tube(buf, H, C, { r: () => 0.0062, rad: 8, braid: 0.02, row: 1, v0: 0.3, v1: 0.6, out }, lod);
  /* the wrap at the middle, and the two ends falling from it onto the long hair */
  tube(buf, H, [0, 1, 2, 3, 4, 5, 6].map((k) => { const th = (k / 6) * 2 * Math.PI; return at(0, 0.002 + 0.0075 * Math.cos(th), lift + 0.006 + 0.0075 * Math.sin(th)); }), { r: () => 0.0048, rad: 6, row: 1, v0: 0.4, v1: 0.5, out: () => new Vec(1, 0, 0), ao: 0.8 }, lod);
  for (const sd of [-1, 1]) tube(buf, H, [0, 1, 2, 3, 4, 5].map((k) => at(sd * (0.003 + 0.0035 * k), 0.006 + 0.0085 * k, lift + 0.004 - 0.0004 * k)), { r: (t) => lerp(0.0056, 0.002, t * t), rad: 6, row: 1, v0: 0.55, v1: 1, out }, lod);
}
/** A hanging line of hair from a point: leaves along `dir0`, lands at `to` going down, never inside the head or the body. */
function hang(H: HairHead, P0: V3, dir0: V3, to: V3, clear: number, n = 26, k0 = 0.5, k1 = 0.8): V3[] {
  const L = P0.distanceTo(to), m0 = dir0.clone().normalize().multiplyScalar(L * k0), m1 = new Vec(0, -L * k1, 0), out = [P0.clone()];
  for (let k = 1; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push(P0.clone().multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(m0, t3 - 2 * t2 + t).addScaledVector(to, -2 * t3 + 3 * t2).addScaledVector(m1, t3 - t2)); }
  for (let it = 0; it < 3; it++) { for (let k = 1; k < out.length; k++) H.collide(out[k]!, clear); for (let k = 1; k < out.length - 1; k++) out[k]!.lerp(out[k - 1]!.clone().add(out[k + 1]!).multiplyScalar(0.5), 0.4); }
  for (let k = 1; k < out.length; k++) H.collide(out[k]!, clear);
  return out;
}

/* ── the cuts' pieces ─────────────────────────────────────────────────────────────────────────────────────────────── */
const UP = new Vec(0, 1, 0);
/** The part: a line over the top of the head, front hairline → crown, `px` metres off the centre. a < 0 is the front. */
const partDir = (a: number, px: number) => sph(a < 0 ? 0 : Math.PI, Math.abs(a)).multiplyScalar(0.085).add(new Vec(px, 0, 0)).normalize();
/** The lift off the scalp that gives a cut its volume: `top` on the crown easing to `side` at the temples. */
const vol = (d: V3, top: number, side: number) => side + (top - side) * Math.max(0, d.y) ** 2 * (d.z > 0 ? lerp(1, smooth(0.45, 0.85, d.y), smooth(0, 0.3, d.z)) : 1);
const nl = (a: V3, b: V3, t: number) => a.clone().lerp(b, t).normalize();
const backOf = (H: HairHead, u: number) => sph(Math.PI, H.polAtY(Math.PI, H.P.top - u * H.U));

type WornOpts = {
  side: number; add?: number; frontU?: number; crownBack?: number; px?: number; azFront?: number; fan?: number;
  leaveU?: (u: number, s: number) => number; gather?: (s: number) => V3; hug?: number; templeAz?: number; arch?: number;
  valley?: number; fringeLift?: number; leaveLift?: number;
  fringe?: { u: number; az0: number; az1: number; endU0: number; endU1: number; lift: number; off: number };
  len?: (u: number, s: number, heavy: boolean) => number;
  long?: { split: number; f0: number; f1: number; b0: number; curl?: Curl | null };
  wave?: Wave | null; flare?: number; curl?: number; curlK?: number;
  ripple?: { amp: number; n: number; skew?: number; break?: number };
  quiff?: { h: number; u: number };
  sideWisp?: WispOpts | false; tipWisp?: WispOpts;
  N?: number; M?: number; row?: number; gap?: number; uAt?: number; layers?: number[]; neat?: boolean;
  feather?: readonly [number, number]; featherUnder?: boolean;
  /** thin the sheet's front strands out over this share of it (a layer that starts behind the temple, not a flap's edge) */
  e0?: number;
};
/** Hair worn down from a part: the bob, long hair, the men's flow. One sheet a side (plus a front lock when it is long). */
function wornDown(buf: HairBuf, H: HairHead, o: WornOpts, lod: boolean, LT0: number) {
  const P = H.P, U = H.U, LT = LT0 + (o.add ?? 0), side = o.side + (o.add ?? 0), aFront = -H.polAtY(0, P.top - (o.frontU ?? 0.882) * U), aBack = (o.crownBack ?? 52) * DEG;
  for (const s of [-1, 1]) {
    const heavy = o.px ? Math.sign(-o.px) === s : true;
    const azEnd = (u: number) => s * lerp(o.azFront ?? 62, 180, Math.pow(u, o.fan ?? 0.8));
    const ctrl = (u: number): Ctrl[] => {
      const root = partDir(lerp(aFront, aBack, u), o.px ?? 0), az = azEnd(u), leaveU = o.leaveU ? o.leaveU(u, s) : 1.9;
      const end = o.gather ? o.gather(s) : sph(az * DEG, H.polAtY(az * DEG, P.top - leaveU * U, 0.004));
      /* the front hugs the hairline out past the temple before it falls: the face stays clear */
      const hug = 1 - smooth(0, o.hug ?? 0.3, u), tAz = s * (o.templeAz ?? 50), temple = H.hairDir(tAz, -0.06), mid0 = nl(nl(root, end, 0.45), temple, hug);
      /* arch: a side part's long side goes up and over, never across the forehead */
      const mid = o.arch && heavy ? nl(mid0, UP, o.arch * (1 - smooth(0, 0.45, u))) : mid0;
      const lr = Math.max(0.0008, (vol(root, LT, side) - (o.valley ?? 0.004)) * smooth(-0.02, 0.12, u)), lm = lerp(vol(mid, LT, side), o.fringeLift ?? 0.004, hug * (o.fringeLift ? 1 : 0.6));
      if (o.fringe && u < o.fringe.u) {
        /* the men's curtain: the front lifts up and forward off the forehead, then falls out to the cheekbone */
        const f = o.fringe, k = u / f.u, fAz = s * lerp(f.az0, f.az1, k), endU = lerp(f.endU0, f.endU1, k);
        const up = nl(root, sph(s * lerp(24, 44, k) * DEG, 46 * DEG), 0.55), e2 = sph(fAz * DEG, H.polAtY(fAz * DEG, P.top - endU * U, f.off));
        return [{ d: root, l: 0.002 + 0.006 * k }, { d: up, l: f.lift }, { d: nl(up, e2, 0.6), l: f.lift * 0.85 }, { d: e2, l: f.off }];
      }
      return [{ d: root, l: lr }, { d: mid, l: lm }, { d: end, l: o.leaveLift ?? side }];
    };
    const len = o.len;
    const fall = !len ? null : (u: number, P0: V3, _T0: V3, S: SheetSpec): Fall => {
      const L = len(u, s, heavy);
      if (o.long) {
        /* long hair goes to the back; the front lock of the heavy side comes forward over the shoulder */
        const lg = o.long, front = !!S.front, lock = heavy && lg.split > 0, laz = front ? s * lerp(lg.f0, lg.f1, u / lg.split) : s * lerp(lg.b0, 180, smooth(lock ? lg.split : 0, 1, u));
        const cu = lg.curl ?? null, to = H.bodyAt(P.top - L * U, laz, 0.012 + (o.wave?.amp ?? 0) * 0.6 + (cu ? cu.room ?? 0.014 : 0) + (o.add ?? 0));
        return { to, t1: new Vec(0, -1, 0), k0: 0.5, k1: 0.9, wave: o.wave ?? null, clear: 0.008 + (o.add ?? 0), curl: cu };
      }
      /* a bob: straight down to its line, the ends turning under toward the neck (or flicking out, for a shag) */
      const y = P.top - L * U, hz = P0.z - (H.c.z - 0.015), r = Math.hypot(P0.x, hz), kk = (r + (o.flare ?? 0.004)) / r, cu = o.curl ?? 0.9;
      const to = new Vec(P0.x * kk, y, H.c.z - 0.015 + hz * kk), t1 = new Vec((-P0.x / r) * cu, -1, (-hz / r) * cu);
      return { to, t1, k0: 0.5, k1: o.curlK ?? 0.7, clear: 0.006 + (o.add ?? 0) };
    };
    const rip = o.ripple;
    const lift = (u: number, t: number, d: V3) => (o.fringe && u < o.fringe.u ? null : Math.max(0.0008, lerp(vol(d, LT, side) - (o.valley ?? 0.004) * Math.exp(-((t / 0.06) ** 2)), o.leaveLift ?? side, smooth(0.7, 1, t))
      + (rip ? rip.amp * smooth(0.04, 0.3, u) * smooth(0.08, 0.3, t) * (1 - 0.6 * smooth(0.75, 1, t)) * (Math.sin(2 * Math.PI * rip.n * t + u * (rip.skew ?? 2)) + (rip.break ?? 0) * Math.sin(u * 31 + t * 7)) : 0)
      /* a quiff: the heavy side's front lifts off the forehead before it is combed across */
      + (o.quiff && heavy ? o.quiff.h * (1 - smooth(0, o.quiff.u, u)) * Math.sin(Math.PI * clamp(t / 0.7)) ** 1.5 : 0)));
    const sw = o.fringe || o.sideWisp === false ? null : { past: 0.005, ...(o.sideWisp ?? {}) };
    const base: SheetSpec = { N: o.N ?? 44, M: o.M ?? 26, row: o.row, ctrl, fall, lift, gap: o.gap, uAt: o.uAt, layers: o.layers, neat: o.neat ?? true, feather: o.feather, featherUnder: o.featherUnder, tipWisp: o.tipWisp, sideWisp: sw, e0: o.e0 };
    if (o.long && heavy && o.long.split > 0) {
      sheet(buf, H, { ...base, front: true, u0: 0, u1: o.long.split, N: Math.round(base.N * 0.3) }, lod);
      sheet(buf, H, { ...base, sideWisp: null, u0: o.long.split, u1: 1, N: Math.round(base.N * 0.8) }, lod);
    } else sheet(buf, H, base, lod);
  }
}

type TaperOpts = {
  liftTop: number; liftEdge: number; az0?: number; whorl?: V3; swirl?: number; dU?: number; topPol?: number; sweep?: number;
  dens?: (az: number, v: number) => number; max?: number; f0?: number; pw?: number; N?: number; M?: number; uScale?: number; uAt?: number; grain?: number;
};
/** The barber's fade: short hair lying close on the sides and nape, its density falling off smoothly into the skin.
    Blended, not cut out: there are no strands to see at this length, only how much hair covers the skin. */
function taper(buf: HairBuf, H: HairHead, o: TaperOpts, lod: boolean) {
  const a0 = o.az0 ?? 56, closed = a0 === 0, azOf = (u: number) => { const az = a0 + u * (360 - 2 * a0); return az > 180 ? az - 360 : az; };
  const whorl = o.whorl;
  const ctrl = whorl ? (u: number): Ctrl[] => {
    /* growing out from the crown's whorl, turning as it goes (the spiral a clipper cut shows) */
    const azS = azOf(u), e = H.hairDir(azS, o.dU ?? 0), sw = o.swirl ?? 0, a = nl(whorl, e, 0.3).applyAxisAngle(whorl, sw), b = nl(whorl, e, 0.65).applyAxisAngle(whorl, sw * 0.4);
    return [{ d: whorl, l: o.liftTop }, { d: a, l: o.liftTop }, { d: b, l: lerp(o.liftTop, o.liftEdge, 0.5) }, { d: e, l: o.liftEdge }];
  } : (u: number): Ctrl[] => {
    const azS = azOf(u), top = sph(azS * DEG, (o.topPol ?? 40) * DEG);
    const e = H.hairDir(azS - Math.sign(azS) * (o.sweep ?? 0) * (Math.abs(azS) < 150 ? 1 : 0), o.dU ?? 0), mid = nl(top, e, 0.5);
    return [{ d: top, l: o.liftTop }, { d: mid, l: lerp(o.liftTop, o.liftEdge, 0.55) }, { d: e, l: o.liftEdge }];
  };
  const od = o.dens;
  const dens = od ? (u: number, v: number) => od(azOf(u), v) : (u: number, v: number) => (o.max ?? 1) * (1 - smooth(o.f0 ?? 0.3, 1, v)) ** (o.pw ?? 1.2) * (closed ? 1 : smooth(0, 0.07, u) * smooth(0, 0.07, 1 - u));
  sheet(buf, H, { fade: true, N: o.N ?? 56, M: o.M ?? 10, ctrl, dens, uScale: o.uScale ?? 3, uAt: o.uAt ?? 0.5, grain: o.grain ?? 0 }, lod);
}
/** A soft hairline: the scalp shades into hair over a few millimetres before the first strands (never a hard rim). */
function rootShade(buf: HairBuf, H: HairHead, o: { az0: number; az1: number; N?: number; max?: number; reach?: number }, lod: boolean) {
  buf.mark = 0;
  sheet(buf, H, {
    fade: true, N: o.N ?? 30, M: 4, uScale: 3, uAt: 0.5,
    ctrl: (u) => {
      const az = lerp(o.az0, o.az1, u), r = H.hairDir(az, 0.035), up = nl(r, new Vec(Math.sin(az * DEG) * 0.3, 1, -0.15).normalize(), o.reach ?? 0.3);
      return [{ d: r, l: 0.0007 }, { d: nl(r, up, 0.5), l: 0.001 }, { d: up, l: 0.0012 }];
    },
    dens: (u, v) => (o.max ?? 0.8) * smooth(0.04, 0.7, v) * smooth(0, 0.08, u) * smooth(0, 0.08, 1 - u),
  }, lod);
  buf.mark = 1;
}
type SweptOpts = { to: V3; az?: number; phi?: boolean; side?: number; toLift?: number; N?: number; M?: number; row?: number; eRoot?: number; up0?: number; up1?: number; napeM?: number };
/** All the hair drawn off the face and gathered at one point (a bun, a ponytail): rooted on the whole hairline, the
    roots thinning into the skin, plus the nape combed up. */
function swept(buf: HairBuf, H: HairHead, o: SweptOpts, lod: boolean, LT: number) {
  const g = o.to, A = o.az ?? 112;
  const lf = o.phi ? (_u: number, t: number, d: V3) => Math.max(0.0012, lerp(lerp(0.0016, vol(d, LT, o.side ?? 0.004), smooth(0, 0.22, t)), o.toLift ?? 0.012, smooth(0.8, 1, t))) : undefined;
  rootShade(buf, H, { az0: -A + 6, az1: A - 6, N: 44, max: 0.75 }, lod);
  sheet(buf, H, {
    N: o.N ?? 88, M: o.M ?? 22, row: o.row ?? 0, eRoot: o.eRoot ?? 0.11, e0: 0.04, e1: 0.04, uAt: 0.35, neat: true, lift: lf,
    ctrl: (u) => {
      const az = lerp(-A, A, u), root = H.hairDir(az, -0.02), c = 1 - Math.abs(u - 0.5) * 2, over = root.clone().add(g).addScaledVector(UP, (o.up0 ?? 0.25) + (o.up1 ?? 1.2) * c * c).normalize();
      return [{ d: root, l: 0.0016 }, { d: nl(root, over, 0.5), l: lerp(0.003, 0.0055, c) }, { d: over, l: lerp(0.004, 0.006, c) }, { d: nl(over, g, 0.6), l: 0.006 }, { d: g, l: o.toLift ?? 0.012 }];
    },
  }, lod);
  for (const s of [-1, 1]) {
    sheet(buf, H, {
      N: 16, M: o.napeM ?? 8, row: o.row ?? 0, e0: 0.12, eRoot: 0.18, uAt: 0.2, layers: [0, 1], neat: true,
      ctrl: (u) => { const r = H.hairDir(s * lerp(A - 14, 180, u), 0), over = r.clone().add(g).addScaledVector(UP, o.up0 ?? 0.25).normalize(); return [{ d: r, l: 0.0008 }, { d: nl(r, over, 0.5), l: 0.003 }, { d: over, l: 0.004 }, { d: g, l: (o.toLift ?? 0.012) - 0.002 }]; },
    }, lod);
  }
}
type BackCombOpts = { az?: number; front?: [number, number]; lean?: number; N?: number; M?: number; row?: number; e?: number; eRoot?: number; layers?: number[]; feather?: [number, number]; featherUnder?: boolean; endLift?: number; spread?: number; endPol0?: number; endPol1?: number; phi?: boolean; topL?: number; midLift?: number };
/** Hair combed up and back from the front hairline over the crown: the slick back, the undercut's top, the lifted fringe. */
function backComb(buf: HairBuf, H: HairHead, o: BackCombOpts, lod: boolean, LT: number) {
  const A = o.az ?? 60, fr = o.front ?? [0.006, 0.015], lean = o.lean ?? 0;
  sheet(buf, H, {
    N: o.N ?? 48, M: o.M ?? 20, row: o.row ?? 0, e0: o.e ?? 0.1, e1: o.e ?? 0.1, eRoot: o.eRoot ?? 0.14, uAt: 0.3, neat: true, layers: o.layers, feather: o.feather ?? [0.86, 0.4], featherUnder: o.featherUnder ?? true,
    tipWisp: { past: 0.009, over: 0.008, skin: (o.endLift ?? 0.0035) * 0.7, u0: 0.04, u1: 0.96 },
    ctrl: (u) => {
      const az = lerp(-A, A, u), root = H.hairDir(az, -0.02), c = 1 - Math.abs(u - 0.5) * 2, azE = (Math.sign(az) || 1) * (180 - Math.abs(az) * (o.spread ?? 0.62)) + lean, e = sph(azE * DEG, lerp(o.endPol0 ?? 84, o.endPol1 ?? 78, c) * DEG);
      const topD = nl(nl(root, e, 0.45), new Vec(Math.sin(lean * DEG) * 0.5, 1, 0).normalize(), 0.35), topL = o.phi ? LT : (o.topL ?? 0.011);
      return [{ d: root, l: 0.0012 }, { d: nl(root, topD, 0.4), l: lerp(fr[0], fr[1], c) }, { d: topD, l: lerp(Math.min(0.006, topL), topL, c) }, { d: nl(topD, e, 0.6), l: o.midLift ?? 0.0065 }, { d: e, l: o.endLift ?? 0.0035 }];
    },
  }, lod);
}
type CrownOpts = {
  whorl?: V3; reach?: number; fz0?: number; fz1?: number; skew?: number; frontLine?: number; frontLift?: number; frontDU?: number;
  sidePol?: number; backPol?: number; edgeLift?: number; bump?: { amp: number; n: number; m: number }; add?: number; roots?: boolean;
  N?: number; M?: number; row?: number; layers?: number[]; neat?: boolean; tipWisp?: WispOpts | false; edge?: (u: number, v: number) => number;
  phi?: boolean; side?: number; top?: number;
};
/** Short hair growing out from the crown's whorl in every direction: crops, the pixie, curls. */
function crownComb(buf: HairBuf, H: HairHead, o: CrownOpts, lod: boolean, LT: number) {
  const w = o.whorl ?? sph(Math.PI + 0.3, 26 * DEG), P = H.P, U = H.U, reach = o.reach ?? 1;
  const endOf = (az: number) => {
    const a = Math.abs(az), fr = 1 - smooth(o.fz0 ?? 46, o.fz1 ?? 72, a), az2 = (az + (o.skew ?? 0) * fr) * 0.92;
    const dF = o.frontLine ? sph(az2 * DEG, H.polAtY(az2 * DEG, P.top - o.frontLine * U, o.frontLift ?? 0.006)) : H.hairDir(az2, o.frontDU ?? -0.04);
    const dS = sph(az * DEG, lerp(o.sidePol ?? 72, o.backPol ?? 80, smooth(70, 160, a)) * DEG);
    return { d: nl(dS, dF, fr), l: lerp(o.edgeLift ?? 0.0055, o.frontLift ?? 0.008, fr), fr };
  };
  const bump = o.bump, add = o.add ?? 0;
  if (o.roots !== false) hairlineRoots(buf, H, { az0: -60, az1: 60, row: 1, lift: 0.0045, reach: 0.5 }, lod);
  sheet(buf, H, {
    N: o.N ?? 72, M: o.M ?? 14, row: o.row ?? 1, uAt: 0.6, layers: o.layers, neat: true,
    tipWisp: o.tipWisp === false ? null : { past: 0.006, over: 0.006, ...(o.tipWisp ?? {}) },
    edge: o.edge ?? ((u, v) => (1 - endOf(-180 + 360 * u).fr) * 0.75 * smooth(0.72, 1, v)),
    ctrl: (u) => { const az = -180 + 360 * u, e = endOf(az), ed = reach < 1 ? nl(w, e.d, reach) : e.d, m = nl(nl(w, ed, 0.5), UP, 0.12); return [{ d: w, l: 0.004 }, { d: nl(w, m, 0.6), l: 0.006 }, { d: m, l: 0.006 }, { d: nl(m, ed, 0.6), l: 0.006 }, { d: ed, l: e.l }]; },
    lift: (u, t, d) => {
      const e = endOf(-180 + 360 * u), top = o.phi ? vol(d, LT, o.side ?? 0.005) : (o.top ?? 0.008) * (0.55 + 0.45 * Math.max(0, d.y));
      const b = bump ? bump.amp * smooth(0.05, 0.25, t) * (0.5 + 0.5 * Math.sin(u * 2 * Math.PI * bump.n + Math.sin(t * 9) * 1.4)) * (0.5 + 0.5 * Math.sin(t * Math.PI * bump.m + u * 37)) : 0;
      return Math.max(0.001, lerp(top * (0.6 + 0.4 * smooth(0, 0.15, t)), e.l, smooth(0.62, 1, t) * (reach < 1 ? 0.3 : 1)) + (b + add) * (1 - (1 - e.fr) * smooth(0.6, 1, t) * (reach < 1 ? 0 : 1)));
    },
  }, lod);
}
/** The bangs picks: one more sheet over the forehead. Never drawn on a cut that has its own fringe. Returns the fringe line (U). */
function bangs(buf: HairBuf, H: HairHead, kind: HairBangs, lod: boolean, LT: number): number {
  const P = H.P, U = H.U, male = H.fig === 'male', topL = Math.max(0.006, Math.min(LT, 0.02));
  if (kind === 'blunt' || kind === 'fringe') {
    const tex = kind === 'fringe', A = tex ? 38 : 46, endU = (u: number) => (tex ? 1.32 + 0.07 * Math.sin(u * 9 + 1) + 0.04 * Math.sin(u * 23) : 1.5);
    sheet(buf, H, {
      N: 32, M: 12, row: tex ? 1 : 0, neat: true, e0: 0.05, e1: 0.05, uAt: 0.7, feather: tex ? [0.55, 0.75] : [0.86, 0.4], tipWisp: { past: tex ? 0.008 : 0.005, over: 0.007 },
      ctrl: (u) => {
        const az = lerp(-A, A, u), hl = H.hairDir(az, -0.03), root = nl(H.hairDir(az * 0.8, -0.02), UP, 0.45), e = sph(az * DEG, H.polAtY(az * DEG, P.top - endU(u) * U, 0.006));
        return [{ d: root, l: topL * 0.8 }, { d: nl(root, hl, 0.6), l: topL * 0.6 + 0.006 }, { d: hl, l: tex ? 0.012 : 0.009 }, { d: nl(hl, e, 0.55), l: tex ? 0.011 : 0.007 }, { d: e, l: tex ? 0.008 : 0.005 }];
      },
    }, lod);
    return tex ? 1.5 : 1.55;
  }
  /* curtain: parted at the centre, lifting off the forehead and falling out to the cheekbone on each side */
  const aFront = -H.polAtY(0, P.top - 0.882 * U), f = male ? { az0: 36, az1: 50, e0: 1.4, e1: 1.72, lift: 0.014, off: 0.009 } : { az0: 36, az1: 52, e0: 1.62, e1: 2.3, lift: 0.013, off: 0.009 };
  for (const s of [-1, 1]) sheet(buf, H, {
    N: 14, M: 14, row: 1, neat: true, e1: 0.12, uAt: 0.7, feather: [0.8, 0.5], tipWisp: { past: 0.007, over: 0.007 },
    ctrl: (u) => {
      const root = partDir(aFront + 0.5 * u, s * 0.001), fAz = s * lerp(f.az0, f.az1, u), up = nl(root, sph(s * lerp(24, 44, u) * DEG, 46 * DEG), 0.55), e2 = sph(fAz * DEG, H.polAtY(fAz * DEG, P.top - lerp(f.e0, f.e1, u) * U, f.off));
      return [{ d: root, l: 0.003 + 0.006 * u + topL * 0.3 }, { d: up, l: f.lift + topL * 0.2 }, { d: nl(up, e2, 0.6), l: f.lift * 0.85 }, { d: e2, l: f.off }];
    },
  }, lod);
  return 1.2;
}
const LONG_CURL: Curl = { frac: 0.15, turn: 2.3, room: 0.02 };
/** A long cut's hem, seen from behind: a soft U, the centre of the back lowest (`drop` thirds units shorter at the sides). */
const hemU = (L: number, drop: number, from = 0) => (u: number) => L - drop * (1 - smooth(from, 0.92, u)) ** 1.4;
type LongOpts = Omit<WornOpts, 'side' | 'long'> & { side?: number; long?: Partial<NonNullable<WornOpts['long']>> };
function longHair(buf: HairBuf, H: HairHead, o: LongOpts, lod: boolean, LT: number) {
  wornDown(buf, H, { side: 0.0035, valley: 0.004, azFront: 66, leaveU: () => 1.8, frontU: 0.99, gap: 0.0016, feather: [0.9, 0.4], tipWisp: { past: 0.014, over: 0.012, droop: 0.3 }, ...o, long: { split: 0.2, f0: 30, f1: 46, b0: 134, curl: LONG_CURL, ...(o.long ?? {}) } }, lod, LT);
}
const BARBER = { liftTop: 0.0034, liftEdge: 0.0016 };
function curtains(buf: HairBuf, H: HairHead, o: Omit<WornOpts, 'side'>, lod: boolean, LT: number) {
  taper(buf, H, { ...BARBER, topPol: 60, az0: 70, f0: 0.45, M: 8 }, lod);
  rootShade(buf, H, { az0: -64, az1: 64 }, lod);
  hairlineRoots(buf, H, { az0: -62, az1: 62, row: 1, lift: 0.006 }, lod);
  wornDown(buf, H, { row: 1, side: 0.0055, valley: 0.006, azFront: 50, fan: 0.9, crownBack: 50, N: 44, M: 18, hug: 0.02, ...o }, lod, LT);
}
/** The hairline's own roots: short hair growing up and back from the skin, thinning into it, under whatever is combed over. */
function hairlineRoots(buf: HairBuf, H: HairHead, o: { az0: number; az1: number; N?: number; row?: number; lift?: number; lean?: number; reach?: number }, lod: boolean) {
  sheet(buf, H, {
    N: o.N ?? 30, M: 6, row: o.row ?? 0, eRoot: 0.45, e0: 0.08, e1: 0.08, uAt: 0.5, layers: [0, 1], gap: 0.0008, uScale: 1.6,
    ctrl: (u) => {
      const az = lerp(o.az0, o.az1, u), r = H.hairDir(az, -0.01), up = nl(r, new Vec(Math.sin(az * DEG) * 0.3 + (o.lean ?? 0), 1, -0.1).normalize(), o.reach ?? 0.45);
      return [{ d: r, l: 0.0008 }, { d: nl(r, up, 0.5), l: (o.lift ?? 0.005) * 0.7 }, { d: up, l: o.lift ?? 0.005 }];
    },
  }, lod);
}

/* ── the cuts (every name in `SEAT_HAIRS`) ──────────────────────────────────────────────────────────────────────────── */
type Cut = {
  fig: HairFig;
  /** worn down: the crown's lift is solved until hair top to chin over temple width is φ */
  phi: boolean;
  finish: HairFinish;
  /** the fringe line in U below the crown (its own fringe); else the face rule's line, 1.2 U */
  fringeU?: number;
  build: (buf: HairBuf, H: HairHead, lod: boolean, LT: number) => void;
};
const CUTS: Readonly<Record<string, Cut>> = {
  /* ── women ── */
  'Low bun': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    const g = backOf(H, 2.3);
    swept(buf, H, { to: g, row: 1, phi: true, side: 0.004, toLift: 0.012 }, lod, LT);
    coil(buf, H.on(g, 0.014), g.clone().add(new Vec(0, -0.3, 0)).normalize(), { r: 0.041, tube: 0.02, h: 0.026, turns: 1.9, sx: 1.15, sy: 0.95, row: 1 }, lod);
  } },
  'Sleek low bun': { fig: 'female', phi: false, finish: 'glass', build(buf, H, lod) {
    const g = backOf(H, 2.3);
    swept(buf, H, { to: g }, lod, 0);
    coil(buf, H.on(g, 0.012), g.clone().add(new Vec(0, -0.25, 0)).normalize(), { r: 0.035, tube: 0.017, h: 0.022, turns: 2.2, sx: 1.12, sy: 0.92 }, lod);
  } },
  'High bun': { fig: 'female', phi: true, finish: 'glass', build(buf, H, lod, LT) {
    const g = sph(Math.PI, 15 * DEG);
    swept(buf, H, { to: g, phi: true, side: 0.004, toLift: 0.01, up0: 0.5, up1: 0.6, napeM: 16 }, lod, LT);
    coil(buf, H.on(g, 0.012), g, { r: 0.046, tube: 0.023, h: 0.034, turns: 2.1 }, lod);
  } },
  Ponytail: { fig: 'female', phi: true, finish: 'glass', build(buf, H, lod, LT) {
    const g = sph(Math.PI, 60 * DEG), P0 = H.on(g, 0.014);
    swept(buf, H, { to: g, phi: true, side: 0.004, toLift: 0.013, napeM: 12 }, lod, LT);
    tube(buf, H, hang(H, P0, g.clone().add(new Vec(0, 0.25, 0)), H.bodyAt(H.P.top - 5.3 * H.U, 180, 0.03), 0.024, 30, 0.55, 0.9), { r: (t) => lerp(0.022, 0.034, smooth(0, 0.25, t)) * lerp(1, 0.45, smooth(0.55, 1, t)), flat: 0.75, row: 0, v0: 0.2, v1: 1 }, lod);
    const ex = new Vec(1, 0, 0), ey = new Vec().crossVectors(g, ex).normalize();
    tube(buf, H, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const a = (k / 8) * 2 * Math.PI; return P0.clone().addScaledVector(g, 0.006).addScaledVector(ex, Math.cos(a) * 0.019).addScaledVector(ey, Math.sin(a) * 0.019); }), { r: () => 0.0045, rad: 6, out: () => g, v0: 0.4, v1: 0.5, ao: 0.6 }, lod);
  } },
  'Long straight': { fig: 'female', phi: true, finish: 'glass', build(buf, H, lod, LT) {
    longHair(buf, H, { row: 0, len: hemU(6.9, 0.5), frontU: 0.9, N: 44, M: 28, long: { split: 0, b0: 128, curl: { frac: 0.07, turn: 0.9, room: 0.006 } } }, lod, LT);
  } },
  'Long layers': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    const wave = { amp: 0.004, len: 0.11, ramp: 0.12 };
    longHair(buf, H, { row: 1, len: hemU(6.8, 0.55), frontU: 0.9, N: 36, M: 26, long: { split: 0, b0: 130 }, wave }, lod, LT);
    /* the layers: two shorter sheets over the long one, shortest by the face, each thinning out over its last third */
    const hem = (L: number, drop: number, ph: number) => (u: number) => hemU(L, drop)(u) + 0.14 * Math.sin(u * 11 + ph) + 0.08 * Math.sin(u * 27 + ph * 3);
    longHair(buf, H, { row: 1, add: 0.0015, len: hem(6.0, 1.0, 0), frontU: 0.9, N: 28, M: 14, layers: [0, 1], neat: false, featherUnder: true, feather: [0.42, 0.62], sideWisp: false, tipWisp: { past: 0.018, over: 0.016, droop: 0.3 }, wave, long: { split: 0, b0: 133, curl: { frac: 0.12, turn: 0.9, room: 0.008 } } }, lod, LT);
    longHair(buf, H, { row: 1, add: 0.003, len: hem(5.1, 1.25, 2), frontU: 0.9, N: 26, M: 12, layers: [0, 1], neat: false, featherUnder: true, feather: [0.4, 0.62], sideWisp: false, tipWisp: { past: 0.018, over: 0.016, droop: 0.3 }, wave, long: { split: 0, b0: 136, curl: { frac: 0.12, turn: 0.9, room: 0.009 } } }, lod, LT);
  } },
  'Long waves': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    longHair(buf, H, { row: 1, px: -0.03, len: hemU(7, 0.35, 0.25), N: 42, M: 30, wave: { amp: 0.011, len: 0.068, ramp: 0.07 } }, lod, LT);
  } },
  'Wolf cut': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    /* a shag: four lengths, each shorter and fuller than the one under it; every tier's hem wanders, thins out and flicks out */
    const hem = (L: number, k: number, ph: number) => (u: number) => L + k * (Math.sin(u * 13 + ph) * 0.6 + Math.sin(u * 29 + ph * 2) * 0.4) - 0.3 * (1 - smooth(0, 0.5, u));
    const tier = (o: Partial<WornOpts>) => wornDown(buf, H, { side: 0.003, valley: 0.005, curl: -0.2, neat: !o.add, featherUnder: !!o.add, sideWisp: o.add ? false : undefined, tipWisp: { past: 0.012, over: 0.01 }, ...o }, lod, LT);
    /* the longest length is solid and reaches furthest forward, so every shorter tier always has hair behind it */
    tier({ row: 1, azFront: 62, len: hem(4.15, 0.07, 0), flare: 0.006, leaveU: () => 2.0, leaveLift: 0.004, N: 32, M: 22, feather: [0.8, 0.5] });
    tier({ row: 1, add: 0.002, azFront: 68, len: hem(3.45, 0.13, 2), flare: 0.007, leaveU: () => 1.95, leaveLift: 0.0045, N: 28, M: 14, layers: [0, 1], feather: [0.45, 0.6] });
    tier({ row: 1, add: 0.004, azFront: 74, len: hem(2.8, 0.13, 4), flare: 0.0075, leaveU: () => 1.8, leaveLift: 0.005, N: 28, M: 12, layers: [0, 1], feather: [0.42, 0.62] });
    tier({ row: 2, add: 0.006, azFront: 80, len: hem(2.2, 0.12, 1), curl: -0.3, flare: 0.008, leaveU: () => 1.6, leaveLift: 0.005, N: 26, M: 9, layers: [0, 1], feather: [0.4, 0.62] });
  } },
  Bob: { fig: 'female', phi: true, finish: 'glass', build(buf, H, lod, LT) {
    wornDown(buf, H, { row: 0, side: 0.0035, valley: 0.004, azFront: 64, len: hemU(3.3, 0.16, 0.25), curl: 0.9, flare: 0.006, leaveU: () => 1.85, leaveLift: 0.0045, N: 46, M: 26, feather: [0.9, 0.4], tipWisp: { past: 0.006, over: 0.008 } }, lod, LT);
  } },
  'Braided crown': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    const g = backOf(H, 2.15);
    swept(buf, H, { to: g, row: 1, phi: true, side: 0.004, toLift: 0.006, N: 80 }, lod, LT);
    /* the plait: one rope laid round the head like a band, lower at the back */
    const C: V3[] = [];
    for (let k = 0; k <= 96; k++) { const az = (k / 96) * 2 * Math.PI, d = sph(az, lerp(40, 58, 0.5 - 0.5 * Math.cos(az)) * DEG); C.push(H.on(d, vol(d, LT, 0.004) + 0.008)); }
    tube(buf, H, C, { r: () => 0.0125, braid: 0.03, row: 1, v0: 0.3, v1: 0.6, out: (p) => p.clone().sub(H.c) }, lod);
  } },
  Pixie: { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    taper(buf, H, { ...BARBER, topPol: 60, az0: 74, f0: 0.5, M: 8 }, lod);
    rootShade(buf, H, { az0: -70, az1: 70 }, lod);
    crownComb(buf, H, { phi: true, row: 1, N: 76, M: 16, skew: 34, frontDU: 0.1, frontLift: 0.007, sidePol: 96, backPol: 98, fz1: 80, edgeLift: 0.0045, neat: true }, lod, LT);
  } },
  'Half-up': { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    const g = sph(Math.PI, 48 * DEG);
    longHair(buf, H, { row: 1, len: hemU(6.8, 0.5), frontU: 0.9, N: 40, M: 26, long: { split: 0, b0: 130 }, wave: { amp: 0.005, len: 0.1, ramp: 0.1 } }, lod, LT);
    /* the top half: drawn back off the face and tied in a small twisted bow at the back of the crown */
    rootShade(buf, H, { az0: -66, az1: 66, max: 0.5 }, lod);
    sheet(buf, H, {
      N: 40, M: 12, row: 1, eRoot: 0.16, e0: 0.1, e1: 0.1, uAt: 0.35, layers: [0, 1], neat: true,
      ctrl: (u) => { const az = lerp(-72, 72, u), root = H.hairDir(az, -0.02), over = root.clone().add(g).addScaledVector(UP, 0.7).normalize(); return [{ d: root, l: 0.0016 }, { d: nl(root, over, 0.5), l: 0.005 }, { d: over, l: 0.006 }, { d: g, l: 0.01 }]; },
      lift: (_u, t, d) => Math.max(0.0016, lerp(lerp(0.0016, vol(d, LT + 0.003, 0.0065), smooth(0, 0.3, t)), LT * 0.5 + 0.008, smooth(0.8, 1, t))),
    }, lod);
    bowKnot(buf, H, g, LT * 0.5 + 0.009, lod);
  } },
  Pigtails: { fig: 'female', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    const P = H.P, U = H.U, gs = (s: number) => sph(s * 104 * DEG, H.polAtY(s * 104 * DEG, P.top - 2.2 * U));
    /* a centre part from the forehead to the nape; each side combed down to its tie behind the ear */
    wornDown(buf, H, { row: 1, side: 0.004, valley: 0.004, crownBack: 118, gather: gs, leaveLift: 0.011, N: 54, M: 18, hug: 0.2 }, lod, LT);
    for (const s of [-1, 1]) {
      const g = gs(s), P0 = H.on(g, 0.012);
      sheet(buf, H, { N: 12, M: 6, row: 1, eRoot: 0.35, uAt: 0.3, layers: [0, 1], neat: true, ctrl: (u) => { const r = H.hairDir(s * lerp(112, 178, u), 0); return [{ d: r, l: 0.0008 }, { d: nl(r, g, 0.5), l: 0.003 }, { d: g, l: 0.009 }]; } }, lod);
      tube(buf, H, hang(H, P0, new Vec(s * 0.8, -0.3, -0.1), new Vec(s * 0.098, P.top - 4.7 * U, P.zc - 0.045), 0.02, 24, 0.35, 0.8), { r: (t) => lerp(0.014, 0.02, smooth(0, 0.25, t)) * lerp(1, 0.45, smooth(0.6, 1, t)), row: 1, v0: 0.25, v1: 1 }, lod);
    }
  } },
  /* ── men ── */
  'Short crop': { fig: 'male', phi: true, finish: 'groomed', build(buf, H, lod, LT) {
    /* short all over and close: a high fade, the top brushed up and forward with no part, the front barely off the forehead */
    taper(buf, H, { ...BARBER, topPol: 36, f0: 0.2, pw: 1.35 }, lod);
    rootShade(buf, H, { az0: -62, az1: 62 }, lod);
    hairlineRoots(buf, H, { az0: -56, az1: 56, row: 1, lift: 0.004, reach: 0.4 }, lod);
    crownComb(buf, H, { phi: true, row: 1, N: 72, M: 14, roots: false, side: 0.003, skew: 6, frontDU: -0.03, frontLift: 0.0055, sidePol: 62, backPol: 70, fz0: 44, fz1: 70, edgeLift: 0.004, bump: { amp: 0.0012, n: 13, m: 4 } }, lod, LT);
  } },
  'Textured crop': { fig: 'male', phi: true, finish: 'matte', build(buf, H, lod, LT) {
    taper(buf, H, { ...BARBER, topPol: 48, f0: 0.25 }, lod);
    rootShade(buf, H, { az0: -62, az1: 62 }, lod);
    const b = { amp: 0.003, n: 11, m: 5 };
    crownComb(buf, H, { phi: true, row: 2, N: 72, M: 14, skew: 8, frontDU: 0.08, frontLift: 0.011, sidePol: 72, backPol: 80, edgeLift: 0.0045, bump: b }, lod, LT);
    /* the texture: a shorter, lifted tier whose piecey ends stand off the one under it */
    crownComb(buf, H, { phi: true, row: 2, N: 60, M: 9, layers: [1, 2], roots: false, skew: -14, reach: 0.62, add: 0.003, frontDU: 0.08, frontLift: 0.011, sidePol: 72, backPol: 80, bump: b }, lod, LT);
  } },
  'Side part': { fig: 'male', phi: true, finish: 'groomed', build(buf, H, lod, LT) {
    /* the gentleman's cut: a clean part, the long side combed across and back with a low quiff, the short side straight
       down; a low, soft taper. Both sides run on round the back of the head and meet there: one combed mass from behind */
    taper(buf, H, { ...BARBER, topPol: 56, az0: 64, f0: 0.5, M: 8 }, lod);
    rootShade(buf, H, { az0: -64, az1: 64 }, lod);
    hairlineRoots(buf, H, { az0: -60, az1: 60, row: 1, lift: 0.004, lean: 0.6, reach: 0.5 }, lod);
    wornDown(buf, H, { row: 1, px: -0.036, side: 0.0045, valley: 0.0065, azFront: 58, fan: 0.9, frontU: 0.86, leaveU: (u, s) => lerp(s > 0 ? 1.62 : 1.5, 1.95, smooth(0.25, 1, u)), crownBack: 46, N: 46, M: 18, hug: 0.02, arch: 0.3, quiff: { h: 0.004, u: 0.45 }, feather: [0.84, 0.45], tipWisp: { past: 0.006, over: 0.006, skin: 0.0035 } }, lod, LT);
  } },
  'Undercut fade': { fig: 'male', phi: false, finish: 'groomed', build(buf, H, lod) {
    /* a high skin fade, and a long top lying back over it with a clean step at its edge */
    taper(buf, H, { ...BARBER, topPol: 44, az0: 48, max: 0.85, f0: 0.02, pw: 1.7 }, lod);
    rootShade(buf, H, { az0: -50, az1: 50 }, lod);
    backComb(buf, H, { az: 52, row: 1, featherUnder: false, e: 0.03, spread: 0.62, endPol0: 70, endPol1: 62, front: [0.008, 0.019], topL: 0.015, midLift: 0.011, endLift: 0.008, N: 48, M: 20 }, lod, 0);
  } },
  'Slick back': { fig: 'male', phi: false, finish: 'glass', build(buf, H, lod) {
    taper(buf, H, { ...BARBER, topPol: 40, sweep: 14, f0: 0.4 }, lod);
    rootShade(buf, H, { az0: -64, az1: 64 }, lod);
    backComb(buf, H, { az: 62 }, lod, 0);
  } },
  Buzz: { fig: 'male', phi: false, finish: 'matte', build(buf, H, lod) {
    /* stubble: short hair growing out from the crown's whorl in a spiral, a clear front hairline, thinning down the sides */
    taper(buf, H, { liftTop: 0.0045, liftEdge: 0.002, whorl: sph(Math.PI + 0.3, 26 * DEG), swirl: 0.9, az0: 0, N: 72, M: 18, grain: 1, uScale: 3.4, uAt: 0.6, dens: (az, v) => { const a = Math.abs(az), fr = 1 - smooth(48, 72, a); return 0.86 * (1 - smooth(lerp(0.62, 0.93, fr), lerp(1, 0.992, fr), v)) ** 1.1; } }, lod);
    rootShade(buf, H, { az0: -56, az1: 56, max: 0.35, reach: 0.2 }, lod);
  } },
  'Curly top': { fig: 'male', phi: true, finish: 'matte', build(buf, H, lod, LT) {
    taper(buf, H, { ...BARBER, topPol: 50, f0: 0.2 }, lod);
    rootShade(buf, H, { az0: -60, az1: 60 }, lod);
    crownComb(buf, H, { phi: true, row: 2, N: 84, M: 22, tipWisp: { u0: 0.3, u1: 0.7 }, frontDU: 0.06, frontLift: 0.014, sidePol: 64, backPol: 70, edgeLift: 0.01, side: 0.008, bump: { amp: 0.0075, n: 9, m: 6 } }, lod, LT);
  } },
  Waves: { fig: 'male', phi: true, finish: 'soft', build(buf, H, lod, LT) {
    taper(buf, H, { ...BARBER, topPol: 62, az0: 72, f0: 0.5, M: 8 }, lod);
    rootShade(buf, H, { az0: -64, az1: 64 }, lod);
    hairlineRoots(buf, H, { az0: -60, az1: 60, row: 1, lift: 0.005 }, lod);
    /* medium hair off a low side part, set in loose waves that break up toward the ends; the part shows as a clean line */
    wornDown(buf, H, { row: 1, px: -0.024, side: 0.006, valley: 0.008, azFront: 56, fan: 0.9, frontU: 0.93, leaveU: (u) => lerp(1.7, 2.12, smooth(0.2, 1, u)) + 0.07 * Math.sin(u * 19), crownBack: 50, N: 46, M: 22, hug: 0.12, neat: false, ripple: { amp: 0.0032, n: 2.6, skew: 2.4, break: 0.3 }, quiff: { h: 0.0025, u: 0.4 }, feather: [0.66, 0.7], tipWisp: { past: 0.008, over: 0.008, skin: 0.004 } }, lod, LT);
  } },
  'Man bun': { fig: 'male', phi: true, finish: 'groomed', build(buf, H, lod, LT) {
    const g = sph(Math.PI, 44 * DEG);
    swept(buf, H, { to: g, row: 1, phi: true, side: 0.004, toLift: 0.01, up0: 0.4, up1: 0.8, napeM: 12, N: 80 }, lod, LT);
    coil(buf, H.on(g, 0.012), g, { r: 0.027, tube: 0.015, h: 0.02, turns: 1.8, row: 1 }, lod);
  } },
  'Curtain flow': { fig: 'male', phi: true, finish: 'soft', fringeU: 1.2, build(buf, H, lod, LT) {
    curtains(buf, H, { leaveU: (u) => lerp(1.95, 2.3, smooth(0.3, 1, u)), feather: [0.78, 0.55], tipWisp: { past: 0.008, over: 0.008, skin: 0.004 }, fringe: { u: 0.26, az0: 38, az1: 52, endU0: 1.95, endU1: 1.95, lift: 0.017, off: 0.011 } }, lod, LT);
  } },
  'Layered curtains': { fig: 'male', phi: true, finish: 'soft', fringeU: 1.2, build(buf, H, lod, LT) {
    curtains(buf, H, { valley: 0.009, leaveU: (u) => lerp(1.7, 2.1, smooth(0.3, 1, u)) + 0.06 * Math.sin(u * 17), M: 14, neat: false, feather: [0.62, 0.7], tipWisp: { past: 0.008, over: 0.008, skin: 0.004 }, ripple: { amp: 0.0022, n: 2.2, skew: 2, break: 0.5 }, fringe: { u: 0.26, az0: 36, az1: 50, endU0: 1.6, endU1: 1.7, lift: 0.015, off: 0.01 } }, lod, LT);
    /* the layers: two shorter, lifted sheets over the sides and back, their hems wandering and thinning out */
    for (const [add, l0, l1, ph] of [[0.0035, 1.4, 1.75, 0], [0.0065, 1.1, 1.4, 2]] as const)
      wornDown(buf, H, { row: add > 0.005 ? 2 : 1, add, side: 0.0055, valley: 0.009, azFront: 86, e0: 0.3, fan: 0.9, crownBack: 50, leaveU: (u) => lerp(l0, l1, smooth(0.3, 1, u)) + 0.08 * Math.sin(u * 23 + ph), N: 32, M: 8, layers: [0, 1], hug: 0.02, neat: false, sideWisp: false, feather: [0.5, 0.8], tipWisp: { past: 0.007, over: 0.006, skin: 0.005 + add }, ripple: { amp: 0.002, n: 2, skew: 3, break: 0.6 } }, lod, LT);
  } },
  'French crop': { fig: 'male', phi: false, finish: 'groomed', fringeU: 1.2, build(buf, H, lod) {
    taper(buf, H, { ...BARBER, topPol: 46, az0: 50, f0: 0.12, pw: 1.4 }, lod);
    /* everything combed forward from the crown to one blunt line across the forehead */
    crownComb(buf, H, { row: 0, N: 72, M: 16, roots: false, top: 0.009, frontLine: 1.08, frontLift: 0.0055, fz0: 40, fz1: 62, sidePol: 62, backPol: 72, edgeLift: 0.006, neat: true }, lod, 0);
  } },
  'Soft lifted fringe': { fig: 'male', phi: true, finish: 'soft', fringeU: 1.2, build(buf, H, lod, LT) {
    /* longer and fuller than the crops: no skin fade (a soft taper low at the nape), the sides cover the top of the ear,
       and the front stands tall off the forehead and falls to one side */
    taper(buf, H, { ...BARBER, topPol: 66, az0: 70, f0: 0.6, M: 8 }, lod);
    rootShade(buf, H, { az0: -64, az1: 64 }, lod);
    backComb(buf, H, { az: 62, row: 1, phi: true, lean: 36, spread: 0.5, endPol0: 78, endPol1: 70, front: [0.01, 0.027], midLift: 0.009, endLift: 0.005, eRoot: 0.18, N: 48, M: 18 }, lod, LT);
    crownComb(buf, H, { phi: true, row: 1, N: 60, M: 12, layers: [0, 1], roots: false, side: 0.0085, fz0: 20, fz1: 50, frontDU: -0.6, frontLift: 0.004, sidePol: 92, backPol: 94, edgeLift: 0.0065, edge: (u, v) => Math.max(2 * (1 - smooth(0.12, 0.2, Math.abs(u - 0.5))), 0.75 * smooth(0.72, 1, v)) }, lod, LT);
  } },
};

/** Every cut that is sculpted, with its figure, finish and whether its outline is solved to φ (held by the test). */
export const HAIR_SCULPT_CUTS: Readonly<Record<string, { fig: HairFig; phi: boolean; finish: HairFinish }>> =
  Object.fromEntries(Object.entries(CUTS).map(([k, c]) => [k, { fig: c.fig, phi: c.phi, finish: c.finish }]));

export type HairMeasure = { top: number; w: number; ratio: number; frontU: number; lowU: number; face: number };
/** Hair on the head only (not a bun, a tail, a plait, a root shade or baby hairs): top, width at the temples, φ ratio,
    the hairline at the centre front, the lowest hair, and how many points fall over the face below the fringe line. */
function measure(buf: HairBuf, P: CarminaHeadProp, fringeU: number): HairMeasure {
  let top = -9, w = 0, front = 9, low = 9, face = 0;
  for (const b of [buf, buf.fade!]) for (let i = 0, v = 0; i < b.p.length; i += 3, v++) {
    if (!b.k[v]) continue;
    const x = b.p[i]!, y = b.p[i + 1]!, z = b.p[i + 2]!;
    top = Math.max(top, y); low = Math.min(low, y);
    if (y > P.top - 1.75 * P.U) w = Math.max(w, 2 * Math.abs(x));
    if (Math.abs(x) < 0.006 && z > P.zc + 0.05) front = Math.min(front, y);
    /* the face: nothing of the hair in front of it below the fringe line, inside the temples */
    if (Math.abs(x) < 0.045 && z > P.zc + 0.06 && y < P.top - (fringeU + 0.02) * P.U) face++;
  }
  return { top, w, ratio: (top - P.chin) / w, frontU: (P.top - front) / P.U, lowU: (P.top - low) / P.U, face };
}

export type SculptedHair = {
  /** the alpha-tested sheets (one finish material) */
  geo: THREE.BufferGeometry;
  /** the blended pieces (fade, root shade, baby hairs), drawn after the hair; null when the cut has none */
  fade: THREE.BufferGeometry | null;
  tris: number;
  finish: HairFinish;
  m: HairMeasure;
  /** the fringe line the face rule was measured against (U below the crown) */
  fringeU: number;
};

/** Sculpt a cut on a head: the close-up (`lod` false: three layers, baby hairs) or the room's light version. A φ cut is
    lifted until hair top to chin over temple width is φ (a secant step, nine passes at most). */
export function sculptHair(H: HairHead, name: string, bang: HairBangs, lod: boolean): SculptedHair | null {
  const cut = CUTS[name];
  if (!cut) return null;
  const P = H.P;
  let LT = 0.02, buf = new HairBuf(), m: HairMeasure | null = null, pL: number | null = null, pE = 0, fr = cut.fringeU ?? 1.2;
  for (let it = 0; it < (cut.phi ? 9 : 1); it++) {
    buf = new HairBuf();
    cut.build(buf, H, lod, LT);
    fr = bang !== 'none' && cut.fringeU === undefined ? bangs(buf, H, bang, lod, cut.phi ? LT : 0.01) : (cut.fringeU ?? 1.2);
    m = measure(buf, P, fr);
    if (!cut.phi) break;
    /* the crown's lift is solved (a secant step once two tries are known) until hair top to chin over temple width is φ */
    const err = PHI * m.w - (m.top - P.chin);
    if (Math.abs(err) < 0.0005) break;
    let step = err;
    if (pL !== null && Math.abs(LT - pL) > 1e-6) { const k = (err - pE) / (LT - pL); if (k < -0.15 && k > -4) step = -err / k; }
    pL = LT; pE = err; LT = clamp(LT + step, 0.001, 0.07);
  }
  const fade = buf.fade!;
  return { geo: buf.geometry(), fade: fade.tris ? fade.geometry() : null, tris: buf.tris + fade.tris, finish: cut.finish, m: m!, fringeU: fr };
}
