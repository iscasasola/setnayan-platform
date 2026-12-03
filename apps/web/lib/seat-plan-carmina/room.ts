/**
 * 🪑 seat-plan-carmina/room — the room's pieces at their Carmina form (approved drawing v8), ported 1:1:
 *   · the LINEN: one table outline → a cloth that falls to the floor in real folds (gathering at corners, pushed back
 *     where a guest's knees go under it), with its shade baked onto the floor round the hem;
 *   · the CHIAVARI chair: one merged frame (gold or wood) + one cushion, instanced. Its seat is 0.42 × 0.38 m and its
 *     back 0.42 × 0.1 m — the 2D seat plan's chair (builder C, 2 Dec) — and the cushion top is the 0.513 m the guest
 *     figure was baked sitting on;
 *   · the PLACE SETTING: charger, plate, one wine glass.
 * Chair frame of reference: the drawing's — the back at local −z, the table at +z. The 3D room's own chairs face the
 * other way (back at +z, `instanced-chairs.tsx`), so the room turns each by π (`CARMINA_FROM_KIT_CHAIR`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LINEN_TILE, rng, smooth } from './materials';

const TAU = Math.PI * 2;
/** The tabletop height the figures were baked reaching to. */
export const CARMINA_TABLE_TOP = 0.76;
const TOP = CARMINA_TABLE_TOP;

/** The kit chair (back at +z) → the drawing's chair (back at −z): half a turn about the chair's own centre. */
export const CARMINA_FROM_KIT_CHAIR = new THREE.Matrix4().makeRotationY(Math.PI);

type Outline = { x: number; z: number; nx: number; nz: number; s: number; w: number; c: number; dent?: number };
export type ClothStyle = 'drape' | 'pleat';
/** Where a guest sits at this cloth: the table edge point and its outward normal (table-local). */
export type ClothDent = { ex: number; ez: number; nx: number; nz: number };

function prepOutline(pts: Array<[number, number]>, wts: number[]) {
  let A = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i]!, q = pts[(i + 1) % pts.length]!; A += p[0] * q[1] - q[0] * p[1]; }
  if (A < 0) { pts = pts.slice().reverse(); wts = wts.slice().reverse(); }
  const n = pts.length, en: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; en.push([dz / l, -dx / l]); }
  const out: Outline[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) s += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
    const np = en[(i - 1 + n) % n]!, nn = en[i]!;
    const dot = Math.max(-1, Math.min(1, np[0] * nn[0] + np[1] * nn[1])), ang = Math.acos(dot), cr = np[0] * nn[1] - np[1] * nn[0];
    if (ang < 0.35 || cr < 0) {
      const ax = np[0] + nn[0], az = np[1] + nn[1], l = Math.hypot(ax, az) || 1;
      out.push({ x: pts[i]![0], z: pts[i]![1], nx: ax / l, nz: az / l, s, w: wts[i]!, c: 0 });
    } else {
      /* a corner: the cloth fans out round it, as a real cloth gathers at a table corner */
      const k = Math.ceil(ang / 0.2);
      for (let j = 0; j <= k; j++) {
        const a = (j / k) * ang, ca = Math.cos(a), sa = Math.sin(a);
        if (j > 0) s += (ang / k) * 0.05;
        out.push({ x: pts[i]![0], z: pts[i]![1], nx: np[0] * ca - np[1] * sa, nz: np[0] * sa + np[1] * ca, s, w: wts[i]!, c: 1 });
      }
    }
  }
  const P = s + Math.hypot(pts[0]![0] - pts[n - 1]![0], pts[0]![1] - pts[n - 1]![1]);
  const fans = out.filter((o) => o.c === 1).map((o) => o.s);
  for (const o of out) if (o.c !== 1) {
    let c = 0;
    for (const f of fans) { let d = Math.abs(o.s - f); d = Math.min(d, P - d); c = Math.max(c, 1 - d / 0.28); }
    o.c = c;
  }
  return { pts: out, P, raw: pts };
}

/** A cloth over one outline (table-local metres), plus its floor shade. Seeded, so a table always drapes the same. */
export function drapeGeometry(pts: Array<[number, number]>, wts: number[], style: ClothStyle, seed: number, dents: readonly ClothDent[] = []) {
  const { pts: O, P, raw } = prepOutline(pts, wts), n = O.length, r = rng(seed);
  /* where a guest sits, the knees go under the table and push the cloth back (no leg ever passes through it) */
  for (const o of O) {
    o.dent = 0;
    for (const s of dents) {
      if (o.nx * s.nx + o.nz * s.nz < 0.5) continue;
      const along = (o.x - s.ex) * s.nx + (o.z - s.ez) * s.nz;
      if (Math.abs(along) > 0.12) continue;
      const t = Math.abs((o.x - s.ex) * -s.nz + (o.z - s.ez) * s.nx);
      o.dent = Math.max(o.dent, 1 - smooth(0.2, 0.32, t));
    }
  }
  const k1 = Math.max(3, Math.round(P / 0.27)), k2 = Math.max(5, Math.round(P / 0.13)), k3 = Math.round(P / 0.075), kp = Math.round(P / 0.11);
  const f1 = r() * TAU, f2 = r() * TAU, f3 = r() * TAU;
  const fold = (s: number) => {
    if (style === 'pleat') { const v = Math.sin((TAU * kp * s) / P); return Math.sign(v) * Math.pow(Math.abs(v), 0.3); }
    return 0.55 * Math.sin((TAU * k1 * s) / P + f1) + 0.32 * Math.sin((TAU * k2 * s) / P + f2) + 0.13 * Math.sin((TAU * k3 * s) / P + f3);
  };
  const ROWS = 18, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j < ROWS; j++) {
    let y: number, u: number;
    if (j === 0) { y = TOP; u = 0; } else if (j === 1) { y = TOP - 0.009; u = 0; } else { u = (j - 2) / (ROWS - 3); y = (TOP - 0.016) * (1 - u) + 0.004 * u; }
    for (let i = 0; i < n; i++) {
      const o = O[i]!, f = fold(o.s);
      let d: number, ao = 1;
      if (j === 0) d = 0;
      else if (j === 1) d = 0.011;
      else if (style === 'pleat') {
        const a = 0.013 * Math.min(1, u * 8) * o.w;
        d = 0.016 + 0.006 * u + a * (f + 1) + 0.02 * o.c * u + (j === ROWS - 1 ? 0.012 * o.w : 0);
        ao = 1 - 0.12 * Math.pow(u, 1.4) - 0.2 * Math.max(0, -f) * Math.min(1, u * 8) * o.w;
      } else {
        const a = 0.066 * Math.pow(u, 0.9) * o.w;
        d = 0.015 + 0.012 * u + a * (f + 0.55) + 0.06 * o.c * Math.pow(u, 1.1) * o.w + (j === ROWS - 1 ? 0.035 * o.w : 0);
        ao = 1 - 0.14 * Math.pow(u, 1.4) - 0.34 * Math.max(0, -f) * Math.min(1, u * 3) * o.w;
      }
      if (j >= 2 && o.dent! > 0) {
        const wv = smooth(TOP - 0.005, TOP - 0.07, y), dm = -(0.12 + 0.12 * Math.min(1, Math.max(0, 1 - y / 0.6)));
        d += (Math.min(d, dm) - d) * o.dent! * wv;
        ao *= 1 - 0.4 * o.dent! * wv;
      }
      if (j === ROWS - 1) ao *= 0.82;
      pos.push(o.x + o.nx * d, y, o.z + o.nz * d);
      uv.push(o.s / LINEN_TILE, (TOP - y) / LINEN_TILE);
      col.push(ao, ao, ao);
    }
  }
  for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = (j + 1) * n + i, d = (j + 1) * n + ((i + 1) % n);
    idx.push(a, b, c, b, d, c);
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skirt.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  skirt.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  skirt.setIndex(idx);
  skirt.computeVertexNormals();
  /* the top: the same outline, flat, the weave laid square to the table */
  const shape = new THREE.Shape(raw.map((p) => new THREE.Vector2(p[0], -p[1])));
  const top = new THREE.ShapeGeometry(shape);
  top.rotateX(-Math.PI / 2);
  top.translate(0, TOP, 0);
  const tp = top.attributes.position!, tuv: number[] = [], tcol: number[] = [];
  for (let i = 0; i < tp.count; i++) { tuv.push(tp.getX(i) / LINEN_TILE, tp.getZ(i) / LINEN_TILE); tcol.push(1, 1, 1); }
  top.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2));
  top.setAttribute('color', new THREE.Float32BufferAttribute(tcol, 3));
  const geo = mergeGeometries([top, skirt])!;
  top.dispose();
  skirt.dispose();
  /* baked shade on the floor round the hem (the Carmina way: painted, not real-time) */
  const sp: number[] = [], sc: number[] = [], si: number[] = [], bands: Array<[number, number]> = [[-0.06, 0.62], [0.05, 0.42], [0.42, 0]];
  bands.forEach(([d, a]) => { for (const o of O) { sp.push(o.x + o.nx * d, 0.003, o.z + o.nz * d); sc.push(1, 1, 1, a); } });
  for (let j = 0; j < bands.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = (j + 1) * n + i, d = (j + 1) * n + ((i + 1) % n);
    si.push(a, c, b, b, c, d);
  }
  const shade = new THREE.BufferGeometry();
  shade.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  shade.setAttribute('color', new THREE.Float32BufferAttribute(sc, 4));
  shade.setIndex(si);
  return { geo, shade };
}

/** A rectangle's outline, a point every `step` metres. */
export function rectOutline(w: number, d: number, step = 0.05): Array<[number, number]> {
  const pts: Array<[number, number]> = [], hw = w / 2, hd = d / 2;
  const cs: Array<[number, number]> = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  for (let e = 0; e < 4; e++) {
    const a = cs[e]!, b = cs[(e + 1) % 4]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / step));
    for (let i = 0; i < k; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  }
  return pts;
}
/** A round table's outline. */
export function roundOutline(R: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [], k = Math.round((TAU * R) / 0.025);
  for (let i = 0; i < k; i++) { const a = (i / k) * TAU; pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
  return pts;
}
/** A serpentine piece's outline (an annulus wedge between radii `ri`…`ro`, from angle `lo` to `hi`, about `c`). */
export function wedgeOutline(c: [number, number], ri: number, ro: number, lo: number, hi: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [], ko = Math.round(((hi - lo) * ro) / 0.03), ki = Math.round(((hi - lo) * ri) / 0.03);
  for (let i = 0; i <= ko; i++) { const a = lo + ((hi - lo) * i) / ko; pts.push([c[0] + Math.cos(a) * ro, c[1] + Math.sin(a) * ro]); }
  for (let i = 1; i < 12; i++) { const R = ro + ((ri - ro) * i) / 12; pts.push([c[0] + Math.cos(hi) * R, c[1] + Math.sin(hi) * R]); }
  for (let i = 0; i <= ki; i++) { const a = hi - ((hi - lo) * i) / ki; pts.push([c[0] + Math.cos(a) * ri, c[1] + Math.sin(a) * ri]); }
  for (let i = 1; i < 12; i++) { const R = ri + ((ro - ri) * i) / 12; pts.push([c[0] + Math.cos(lo) * R, c[1] + Math.sin(lo) * R]); }
  return pts;
}

/** A closed outline resampled to a point every `step` metres (the cloth folds need a fine outline). */
export function densifyOutline(pts: ReadonlyArray<{ x: number; z: number }>, step = 0.03): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!, L = Math.hypot(b.x - a.x, b.z - a.z), k = Math.max(1, Math.round(L / step));
    for (let j = 0; j < k; j++) out.push([a.x + ((b.x - a.x) * j) / k, a.z + ((b.z - a.z) * j) / k]);
  }
  return out;
}

/* ── the chiavari chair ─────────────────────────────────────────────────── */

const UP = new THREE.Vector3(0, 1, 0);
function rod(a: [number, number, number], b: [number, number, number], r0: number, r1: number, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}
function ring(x: number, y: number, z: number, r = 0.017) {
  const g = new THREE.TorusGeometry(r, 0.0042, 4, 10);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
/** The 2D plan's chair (builder C): seat 0.42 × 0.38 m, back 0.42 × 0.1 m. */
export const CARMINA_CHAIR = { seatW: 0.42, seatD: 0.38, backW: 0.42, backD: 0.1, cushionTop: 0.513 } as const;

export function chairFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], SY = 0.45;
  /* legs sit inside the seat's outline: the frame's outer width is the seat width */
  const fx = CARMINA_CHAIR.seatW / 2 - 0.014, fz = 0.17, bx = fx - 0.01, bz = -0.18;
  for (const s of [-1, 1]) {
    parts.push(rod([s * fx, 0, fz + 0.01], [s * fx, SY, fz], 0.0125, 0.014)); /* front leg, a slight splay */
    parts.push(rod([s * bx, 0, bz - 0.03], [s * bx, SY, bz], 0.0125, 0.014)); /* back leg */
    parts.push(rod([s * bx, SY, bz], [s * (bx - 0.01), 0.93, bz - 0.05], 0.014, 0.012)); /* back post, raked */
    for (const y of [0.13, 0.31]) parts.push(ring(s * fx, y, fz + 0.004));
    for (const y of [0.13, 0.31]) parts.push(ring(s * bx, y, bz - 0.012));
    for (const y of [0.64, 0.8]) parts.push(ring(s * (bx - 0.005), y, bz - 0.025 - (y - SY) * 0.06, 0.0165));
    parts.push(rod([s * fx, 0.16, fz], [s * bx, 0.16, bz - 0.01], 0.007, 0.007)); /* side stretchers */
    parts.push(rod([s * fx, 0.24, fz], [s * bx, 0.24, bz - 0.006], 0.006, 0.006));
  }
  parts.push(rod([-fx, 0.2, fz], [fx, 0.2, fz], 0.007, 0.007)); /* front stretcher */
  parts.push(rod([-bx, 0.2, bz - 0.008], [bx, 0.2, bz - 0.008], 0.007, 0.007));
  const rail = (a: [number, number, number], b: [number, number, number]) => parts.push(rod(a, b, 0.011, 0.011, 5));
  rail([-fx, SY - 0.012, fz], [fx, SY - 0.012, fz]); rail([-bx, SY - 0.012, bz], [bx, SY - 0.012, bz]);
  rail([-fx, SY - 0.012, fz], [-bx, SY - 0.012, bz]); rail([fx, SY - 0.012, fz], [bx, SY - 0.012, bz]);
  /* back: three rails and four spindles */
  const backZ = (y: number) => bz - ((y - SY) / (0.93 - SY)) * 0.05;
  for (const y of [0.54, 0.7, 0.9]) parts.push(rod([-bx + 0.006, y, backZ(y)], [bx - 0.006, y, backZ(y)], 0.009, 0.009, 6));
  for (const x of [-0.09, -0.03, 0.03, 0.09]) parts.push(rod([x, 0.7, backZ(0.7)], [x, 0.9, backZ(0.9)], 0.0065, 0.0065, 5));
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}
export function cushionGeometry(): THREE.BufferGeometry {
  const W = CARMINA_CHAIR.seatW - 0.02, D = CARMINA_CHAIR.seatD;
  const g = new RoundedBoxGeometry(W, 0.05, D, 3, 0.02), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) p.setY(i, y + 0.013 * Math.max(0, 1 - (x * x) / 0.04 - (z * z) / 0.036));
  }
  g.computeVertexNormals();
  g.translate(0, 0.475, -0.005);
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) / LINEN_TILE) * 0.6, (p.getZ(i) / LINEN_TILE) * 0.6);
  return g;
}
/** The chair's soft floor shade (a blob under each chair). */
export function chairBlobGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.66, 0.66);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.002, -0.01);
  return g;
}

/* ── the place setting ──────────────────────────────────────────────────── */
export function placeSettingGeometries() {
  return {
    charger: new THREE.CylinderGeometry(0.165, 0.165, 0.006, 36),
    plate: new THREE.LatheGeometry(
      ([[0.0001, 0], [0.085, 0], [0.095, 0.004], [0.135, 0.014], [0.138, 0.017], [0.133, 0.017], [0.093, 0.008], [0.0001, 0.008]] as Array<[number, number]>).map(([x, y]) => new THREE.Vector2(x, y)),
      36,
    ),
    glass: new THREE.LatheGeometry(
      ([[0.0001, 0], [0.034, 0], [0.035, 0.003], [0.004, 0.007], [0.004, 0.1], [0.02, 0.112], [0.037, 0.14], [0.04, 0.17], [0.037, 0.2]] as Array<[number, number]>).map(([x, y]) => new THREE.Vector2(x, y)),
      14,
    ),
  };
}
/** Where the place setting sits from a chair (drawing-frame chair matrix): the chair centre is 0.4 m out from the table
 *  edge, the charger 0.2 m in from the edge, the glass to the right and further in. */
export const PLACE_AT = { charger: [0, TOP + 0.003, 0.6], plate: [0, TOP + 0.006, 0.6], glass: [-0.16, TOP + 0.001, 0.73] } as const;
