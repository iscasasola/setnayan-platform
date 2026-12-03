/**
 * 💇 HAIR STRIPS: the look sheet's close-up hair (owner 3 Dec: "why does it not look like the photos…", then "wire it
 * into the look sheet and grow the other cuts").
 *
 * The seat plan's hair is one shell per cut (cheap enough for a 100-guest room on a phone). A close-up needs what real
 * hair has: LOCKS that leave the head, cross, part and fall. So for a close-up a cut is grown as strips (hair cards, as
 * games draw hair): a few hundred thin ribbons rooted in the scalp, combed the cut's way, each painted with fine strands
 * that split apart toward its tip. Under them the shell, darker, stands for the hair's depth, so no scalp shows through.
 *
 * Grown here, in the browser, from what the figures file already has (each cut's shell and the head's measured
 * proportion, `prop`): nothing new to download. Deterministic (seeded), so every guest with a cut wears the same strips.
 * Where a strand ends comes from the cut's own shell (its thirds lengths); a guide (`HAIR_STRIP_GUIDES`) says only how
 * the hair lies: combed down or back, the fringe, the part, waves, gathered into a bun.
 *
 * Worn by the guest's look sheet (`carmina-look-stage`, live view only); the room and the outfit tiles keep the shells.
 * Lab: `/dev/seat-plan-3d-lab?view=cards&fig=female|male`.
 */
import * as THREE from 'three';
import { SEAT_HAIRS, SEAT_ROLES, hairSetOf, type SeatLook } from '@/lib/seat-plan-look';
import { carminaLookFrame, lookPieces, type CarminaFigs, type CarminaHeadProp, type CarminaPiece } from './figs';

/** A fringe that falls over the forehead: where it ends at the part and at the temple (U below the crown), how far it lifts off the forehead, how far it sweeps out. */
export type HairStripFringe = { centre: number; temple: number; lift: number; sweep: number };

/**
 * How a cut is combed. Where each strand ENDS comes from the cut's own shell (its lowest point in that direction, so
 * the strips keep the shell's thirds lengths), never typed here; a guide says only how the hair lies.
 */
export type HairStripGuide = {
  /** 'down': combed away from the part and crown, falling (a cut worn down); 'back': swept up and back off the face. */
  comb: 'down' | 'back';
  /** the fringe over the forehead (null: the front is combed away from the face) */
  fringe: HairStripFringe | null;
  /** where the part is, across the head (m; 0 = centre) */
  part: number;
  /** how far past the shell's edge the ends fall (U): a layered or shaggy cut spills a little */
  hang: number;
  /** the longest strand (m): a crop is short wherever its shell reaches */
  maxLen: number;
  /** extra height on the crown (m) and at the front (a lifted fringe) */
  volume: number;
  frontLift: number;
  /** waves: how far a strand swings (m) and how many times root to tip (0 = straight) */
  wave: number;
  waves: number;
  /** a barber's taper: over this band above the cut's edge (U) the strips grow shorter and finer, down to the skin (0: none) */
  taper: number;
  /** a cut worn long hangs past its shell's edge; a groomed short cut ends clean at it, lying close (its fringe still falls) */
  hangs: boolean;
  /** gathered into a bun or tie: the strands rooted above this line (U below the crown) run to it (null: none) */
  gather: number | null;
  /** ribbons, the locks they gather into, and the points along each */
  strands: number;
  clumps: number;
  segs: number;
};

/* a short cut is many short, narrow strips; a long one fewer, longer ones (the triangles stay ~9–14k either way) */
const GUIDE: HairStripGuide = { comb: 'down', fringe: null, part: 0, hang: 0, maxLen: 0.5, volume: 0.004, frontLift: 0, wave: 0, waves: 0, taper: 0, hangs: false, gather: null, strands: 400, clumps: 52, segs: 10 };
const guide = (g: Partial<HairStripGuide>): HairStripGuide => ({ ...GUIDE, ...g });

/**
 * Curtain flow (the owner's reference): a centre part; the front lifts and falls forward, parting to show the forehead's
 * golden point, sweeping out to the cheekbone at the temples; top and sides combed down. No fade.
 */
export const CURTAIN_FLOW_STRIPS: HairStripGuide = guide({ hangs: true, fringe: { centre: 1.12, temple: 2.1, lift: 0.55, sweep: 0.5 }, volume: 0.016, strands: 360, clumps: 48, segs: 12 });

/** The bangs picks, as strips (the shells' `curtain` · `blunt` · `fringe` caps). */
const BANG_FRINGE: Readonly<Record<string, HairStripFringe>> = {
  curtain: { centre: 1.2, temple: 2.0, lift: 0.4, sweep: 0.5 },
  blunt: { centre: 1.5, temple: 1.6, lift: 0.15, sweep: 0 },
  fringe: { centre: 1.3, temple: 1.55, lift: 0.3, sweep: 0.15 },
};
/** The shells that are a fringe (a pick's, or a cut's own): the strips' fringe stands for them. */
const FRINGE_CAPS = ['curtain', 'blunt', 'fringe', 'curt2', 'frfr', 'liftfr'];

/**
 * Every hair style grown as strips, by its name (`SEAT_HAIRS`). `drop`: its extra shapes (balls) are the strips' own
 * volume now, so they go; otherwise a bun, a tie, a braid or the long drape stays a shape and the strips run to it or
 * over it. Buzz has none: it is stubble, the shell is the truth.
 */
export const HAIR_STRIP_GUIDES: Readonly<Record<string, { g: HairStripGuide; drop?: boolean } | null>> = {
  'Low bun': { g: guide({ comb: 'back', gather: 9 }) },
  'Sleek low bun': { g: guide({ comb: 'back', gather: 9, volume: 0.002 }) },
  'High bun': { g: guide({ comb: 'back', gather: 9 }) },
  Ponytail: { g: guide({ comb: 'back', gather: 9 }) },
  'Long straight': { g: guide({ hangs: true, strands: 380, clumps: 48, segs: 14 }) },
  'Long layers': { g: guide({ hangs: true, hang: 0.2, strands: 380, clumps: 48, segs: 14 }) },
  'Long waves': { g: guide({ hangs: true, wave: 0.006, waves: 2.5, strands: 380, clumps: 48, segs: 18 }) },
  'Wolf cut': { g: guide({ hangs: true, hang: 0.25, wave: 0.0025, waves: 1.5, volume: 0.01, strands: 400, clumps: 52, segs: 12 }) },
  Bob: { g: guide({ hangs: true, hang: 0.05, strands: 400, clumps: 52, segs: 12 }) },
  'Braided crown': { g: guide({ comb: 'back', maxLen: 0.12 }) },
  Pixie: { g: guide({ maxLen: 0.06, taper: 0.5, part: -0.06, fringe: { centre: 1.25, temple: 1.6, lift: 0.3, sweep: 0.9 }, volume: 0.008 }), drop: true },
  'Half-up': { g: guide({ hangs: true, gather: 0.9, strands: 380, clumps: 48, segs: 14 }) },
  Pigtails: { g: guide({ gather: 9 }) },
  'Short crop': { g: guide({ maxLen: 0.045, taper: 0.8 }) },
  'Textured crop': { g: guide({ maxLen: 0.05, taper: 0.7, fringe: { centre: 1.25, temple: 1.5, lift: 0.35, sweep: 0.15 }, wave: 0.0015, waves: 1.5, volume: 0.008 }) },
  /* the part at the golden section of the half-width, as the shell's */
  'Side part': { g: guide({ part: -0.058, maxLen: 0.08, volume: 0.01, taper: 0.8 }), drop: true },
  'Undercut fade': { g: guide({ comb: 'back', maxLen: 0.09, volume: 0.01 }) },
  'Slick back': { g: guide({ comb: 'back', maxLen: 0.11, volume: 0.006, taper: 0.7 }), drop: true },
  Buzz: null,
  'Curly top': { g: guide({ maxLen: 0.045, taper: 0.7, wave: 0.004, waves: 2, volume: 0.014, strands: 400, segs: 11 }), drop: true },
  Waves: { g: guide({ maxLen: 0.05, taper: 0.7, wave: 0.003, waves: 2, volume: 0.006, strands: 400, segs: 11 }), drop: true },
  'Man bun': { g: guide({ comb: 'back', gather: 9 }) },
  'Curtain flow': { g: CURTAIN_FLOW_STRIPS },
  'Layered curtains': { g: guide({ hangs: true, fringe: { centre: 1.25, temple: 2.3, lift: 0.5, sweep: 0.55 }, hang: 0.15, volume: 0.014, strands: 360, clumps: 48, segs: 12 }) },
  'French crop': { g: guide({ maxLen: 0.045, taper: 0.6, fringe: { centre: 0.95, temple: 1.05, lift: 0.25, sweep: 0.05 }, volume: 0.006 }) },
  'Soft lifted fringe': { g: guide({ comb: 'back', maxLen: 0.08, taper: 0.8, volume: 0.01, frontLift: 0.008 }) },
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** A small seeded random (the strips are the same every time). */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The head the strips comb over: the cut's own shell (so the strips keep its proportion: the φ silhouette, the thirds
 * lengths), plus any shape the hair falls down (the long drape, kept outside it). A point's place on it is its nearest point and that
 * point's normal; past the shell's tapered edge a strand is off the head and hangs. Below the hairline the forehead is
 * a plane the fringe falls in front of.
 */
type Surface = { V: Float32Array; N: Float32Array; tip: ArrayLike<number> | null; faceZ: number; hairline: number };
function nearest(sf: Surface, p: THREE.Vector3): number {
  let best = 0, bd = 1e9;
  for (let i = 0; i < sf.V.length; i += 3) {
    const dx = sf.V[i]! - p.x, dy = sf.V[i + 1]! - p.y, dz = sf.V[i + 2]! - p.z, d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = i / 3; }
  }
  return best;
}
const _n = new THREE.Vector3(), _v = new THREE.Vector3();
/** Where p is on the surface: its normal, how far it stands off it, and whether that part of it is hair (not the shell's edge). */
function locate(sf: Surface, p: THREE.Vector3) {
  const i = nearest(sf, p);
  _v.fromArray(sf.V, i * 3);
  _n.fromArray(sf.N, i * 3);
  return { n: _n.clone(), height: _n.dot(p.clone().sub(_v)), onHair: !sf.tip || sf.tip[i]! < 0.8, dist: p.distanceTo(_v) };
}

/** Resample a polyline to n points evenly along its length. */
function resample(pts: THREE.Vector3[], n: number): THREE.Vector3[] {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  const L = acc[acc.length - 1]!, out: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const s = (L * k) / (n - 1);
    let i = 1;
    while (i < acc.length - 1 && acc[i]! < s) i++;
    const t = (s - acc[i - 1]!) / Math.max(acc[i]! - acc[i - 1]!, 1e-9);
    out.push(pts[i - 1]!.clone().lerp(pts[i]!, clamp(t)));
  }
  return out;
}

const STEP = 0.008;
const BINS = 32;

/** A bun or tie the gathered strands run to: its centre and radius (the figure's frame). */
export type HairGather = { c: THREE.Vector3; r: number };
export type HairStripOpts = {
  /** the stage's key light (toward the light, the figure's frame): the baked key shadow */
  key?: THREE.Vector3;
  seed?: number;
  /** shapes the hair falls down past the shell (the long drape), in the figure's frame: kept outside them */
  extra?: readonly THREE.BufferGeometry[];
  gather?: readonly HairGather[];
};

/**
 * Grow one cut's strips over its shell (positions as the figures file stores them, seated) → a geometry with
 * position · normal · hairUV (across, root→tip) · hairT (along the strand) · hairSeed · hairOcc (shadows, below).
 * Null without the head's proportion.
 */
export function growHairStrips(shell: THREE.BufferGeometry, prop: CarminaHeadProp | null, g: HairStripGuide, opts: HairStripOpts = {}): THREE.BufferGeometry | null {
  if (!prop || !shell.index || !shell.getAttribute('normal')) return null;
  const rnd = seeded(opts.seed ?? 7), U = prop.U, top = prop.top, SEGS = g.segs;
  const keyDir = opts.key ?? new THREE.Vector3(-4, 9, 6), gathers = opts.gather ?? [];
  const SV = shell.getAttribute('position').array as Float32Array, I = shell.index.array;
  /* the surface: the shell, then any shape the hair lies on (all hair, no tapered edge) */
  const parts = [shell, ...(opts.extra ?? [])];
  const nVerts = parts.reduce((a, p) => a + p.getAttribute('position').count, 0);
  const V = new Float32Array(nVerts * 3), N = new Float32Array(nVerts * 3);
  let off0 = 0;
  for (const p of parts) {
    V.set(p.getAttribute('position').array as Float32Array, off0);
    N.set(p.getAttribute('normal').array as Float32Array, off0);
    off0 += p.getAttribute('position').count * 3;
  }
  const ta = shell.getAttribute('hairTip');
  /* a shape past the shell is not combed over: the hair falls down it, kept outside it (its points count as edge) */
  const tip = ta ? Array.from({ length: nVerts }, (_, i) => (i < ta.count ? ta.getX(i) : 1)) : null;
  let faceZ = -1e9;
  for (let i = 0; i < SV.length; i += 3) if (Math.abs(SV[i]!) < 0.02 && SV[i + 1]! < top - 0.6 * U) faceZ = Math.max(faceZ, SV[i + 2]!);
  const sf: Surface = { V, N, tip, faceZ: faceZ - 0.004, hairline: top - 0.882 * U };
  let zMin = 1e9, zMax = -1e9;
  for (let i = 2; i < SV.length; i += 3) { zMin = Math.min(zMin, SV[i]!); zMax = Math.max(zMax, SV[i]!); }
  const zc = (zMin + zMax) / 2, half = (zMax - zMin) / 2;

  /* where the cut ends, all round: the surface's lowest point in each direction (the shells' thirds lengths) */
  const bin = (p: THREE.Vector3) => Math.min(BINS - 1, Math.floor(((Math.atan2(p.x, p.z - zc) + Math.PI) / (2 * Math.PI)) * BINS));
  const ends = new Array<number>(BINS).fill(top);
  const q = new THREE.Vector3();
  for (let i = 0; i < V.length; i += 3) {
    q.fromArray(V, i);
    const b = bin(q);
    ends[b] = Math.min(ends[b]!, q.y);
  }
  for (let k = 0; k < BINS; k++) ends[k] = ends[k]! - g.hang * U;

  /* roots: area-weighted over the shell, away from its tapered edge */
  const tris: number[] = [], area: number[] = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  let total = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t]!, I[t + 1]!, I[t + 2]!];
    if (tip && (tip[a]! > 0.3 || tip[b]! > 0.3 || tip[c]! > 0.3)) continue;
    A.fromArray(SV, a * 3); B.fromArray(SV, b * 3); C.fromArray(SV, c * 3);
    total += B.clone().sub(A).cross(C.clone().sub(A)).length() / 2;
    tris.push(a, b, c);
    area.push(total);
  }
  const roots: THREE.Vector3[] = [];
  for (let k = 0; k < g.strands; k++) {
    const pick = rnd() * total;
    let lo = 0, hi = area.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (area[m]! < pick) lo = m + 1; else hi = m; }
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    A.fromArray(SV, tris[lo * 3]! * 3); B.fromArray(SV, tris[lo * 3 + 1]! * 3); C.fromArray(SV, tris[lo * 3 + 2]! * 3);
    roots.push(A.clone().addScaledVector(B.clone().sub(A), u).addScaledVector(C.clone().sub(A), v));
  }

  const crown = new THREE.Vector3(g.part, top, zc - half * 0.3);
  const DOWN = new THREE.Vector3(0, -1, 0);
  const fr = g.fringe;
  /* the curtain line: in front of the face nothing hangs below it (the fringe's ends; with no fringe, the hairline) */
  const curtainEnd = (x: number) => (fr ? top - U * (fr.centre + (fr.temple - fr.centre) * clamp(Math.abs(x - g.part) / 0.05)) : sf.hairline);
  const overFace = (p: THREE.Vector3) => p.z > zc + half * 0.3 && Math.abs(p.x) < 0.058;
  /* below the line where a strip's inner edge would be (a strip is up to 16 mm wide, and the line climbs toward the part) */
  const pastCurtain = (p: THREE.Vector3) => overFace(p) && p.y < curtainEnd(p.x - Math.sign(p.x - g.part) * Math.min(0.009, Math.abs(p.x - g.part)));
  /* what a root becomes: part of the fringe, gathered into a bun or tie, or combed */
  const kindOf = (root: THREE.Vector3): 'fringe' | 'gather' | 'comb' => {
    if (fr && root.z > zc + half * 0.2 && root.y > top - 1.2 * U) return 'fringe';
    if (g.gather !== null && gathers.length && root.y > top - g.gather * U) return 'gather';
    return 'comb';
  };
  const grow = (root: THREE.Vector3, off: number, lenK: number): THREE.Vector3[] => {
    const side = root.x >= g.part ? 1 : -1, kind = kindOf(root);
    const front = root.z > zc + half * 0.2 && root.y > top - 1.2 * U;
    const to = kind === 'gather' ? gathers.reduce((a, b) => (a.c.distanceToSquared(root) <= b.c.distanceToSquared(root) ? a : b)) : null;
    let fringeEnd = -1e9;
    const d = new THREE.Vector3();
    if (kind === 'fringe' && fr) {
      /* the fringe: combed forward and out from the part, lifting a little, then falling over the forehead */
      fringeEnd = curtainEnd(root.x);
      d.set(side * fr.sweep, 0, 1).normalize();
    } else if (g.comb === 'back' || kind === 'gather') {
      /* swept up and back off the face */
      d.set(side * 0.15, 0.35, -1).normalize();
    } else if (front) {
      /* no fringe: the front falls away from the part, framing the face */
      d.set(side, -0.3, -0.25).normalize();
    } else {
      d.subVectors(root, crown).setY(-0.2);
      if (d.lengthSq() < 1e-8) d.set(side, -0.2, -0.2);
      d.normalize();
    }
    const maxLen = g.maxLen * lenK;
    const pts = [root.clone()], p = root.clone(), aim = new THREE.Vector3();
    let lift = 0, free = false, grav = 0.25, len = 0;
    for (let k = 0; k < 90; k++) {
      if (to) {
        if (p.distanceTo(to.c) < to.r * 1.02) break;
        aim.subVectors(to.c, p).normalize();
      } else if (kind === 'fringe' ? p.y < fringeEnd : p.y < ends[bin(p)]!) break;
      if (len >= maxLen) break;
      const at = locate(sf, p);
      if (!free && (!at.onHair || at.dist > 0.025)) {
        /* a groomed short cut ends at its shell's edge, close to the head (only its fringe and a gathered strand go on) */
        if (!g.hangs && kind === 'comb') break;
        free = true;
      }
      if (!free) {
        /* on the head: comb along the surface, gravity laid onto it (or toward the bun) */
        const pull = to ? aim : DOWN.clone().addScaledVector(at.n, -at.n.dot(DOWN));
        d.addScaledVector(pull, to ? 0.45 : g.comb === 'back' && k < 4 ? 0.04 : 0.18).addScaledVector(at.n, -at.n.dot(d)).normalize();
        p.addScaledVector(d, STEP);
        if (kind === 'fringe' && fr) lift = Math.min(fr.lift * 0.012, lift + fr.lift * 0.003);
        else if (front) lift = Math.min(g.frontLift, lift + g.frontLift * 0.3);
        const now = locate(sf, p);
        const crownUp = g.volume * Math.max(0, now.n.y) ** 2;
        p.addScaledVector(now.n, off + lift + crownUp - now.height);
      } else {
        /* off the head: it falls (or runs on to the bun), never back into the head or the forehead */
        if (to) d.lerp(aim, 0.5);
        else {
          d.y -= grav;
          grav = Math.min(grav * 1.1, 0.6);
          if (kind === 'fringe' && fr) d.x += side * fr.sweep * 0.15;
        }
        d.normalize();
        p.addScaledVector(d, STEP);
        const now = locate(sf, p);
        if (now.height < off && now.dist < 0.03) p.addScaledVector(now.n, off - now.height);
        if (p.y < sf.hairline && Math.abs(p.x) < 0.05 && p.z > zc && p.z < sf.faceZ + off) p.z = sf.faceZ + off;
        if (pastCurtain(p)) break;
      }
      len += STEP;
      pts.push(p.clone());
    }
    /* a gathered strand ends tucked into its bun */
    if (to && p.distanceTo(to.c) < to.r * 1.6) pts.push(to.c.clone().addScaledVector(p.clone().sub(to.c).normalize(), to.r * 0.8));
    return resample(pts.length > 1 ? pts : [root, root.clone().add(new THREE.Vector3(0, -0.01, 0))], SEGS + 1);
  };

  /* the taper: how far up the band a root is (1 above it); the strand is that much shorter and finer */
  const taperOf = (r: THREE.Vector3) => (g.taper > 0 && kindOf(r) === 'comb' ? clamp((r.y - ends[bin(r)]!) / (g.taper * U), 0.12, 1) : 1);
  /* locks: guide strands first, every other strand gathers toward its nearest guide of its own kind at the tip */
  /* LAYERED as real hair falls: a strand rooted higher lies further out, so the hair from the crown covers the roots
     below it (never shingles of roots on tips) */
  const layer = (r: THREE.Vector3) => 0.0012 + 0.0045 * clamp((r.y - (top - 2.8 * U)) / (2.8 * U));
  const guides = roots.slice(0, g.clumps).map((r) => ({ root: r, kind: kindOf(r), path: grow(r, layer(r) + rnd() * 0.0006, taperOf(r)) }));
  const strands: THREE.Vector3[][] = guides.map((x) => x.path);
  for (const r of roots.slice(g.clumps)) {
    const kind = kindOf(r), side = Math.sign(r.x - g.part);
    let best: (typeof guides)[number] | null = null, bd = 1e9;
    for (const gd of guides) { const dd = gd.root.distanceToSquared(r); if (gd.kind === kind && Math.sign(gd.root.x - g.part) === side && dd < bd) { bd = dd; best = gd; } }
    /* GROOMED (owner, 3 Dec: "classy and elite", not a just-out-of-the-bath mess): an even layer, even lengths */
    const own = grow(r, layer(r) + rnd() * 0.0008, (0.97 + rnd() * 0.06) * taperOf(r));
    if (!best) { strands.push(own); continue; }
    const shift = r.clone().sub(best.root), path = best.path;
    /* follow the guide only as far as this strand reaches (a short strand in the taper stays short) */
    const lenOf = (pts: THREE.Vector3[]) => pts.reduce((a, q, i) => (i ? a + q.distanceTo(pts[i - 1]!) : 0), 0);
    const reach = Math.min(1, lenOf(own) / Math.max(lenOf(path), 1e-6));
    const along = (u: number) => { const k = u * SEGS, i0 = Math.floor(k), i1 = Math.min(SEGS, i0 + 1); return path[i0]!.clone().lerp(path[i1]!, k - i0); };
    strands.push(own.map((p, i) => {
      const t = i / SEGS;
      /* combed: it runs beside its lock's guide the whole way (parallel, never crossing), closing in a little at the end */
      const q = p.clone().lerp(along(t * reach).addScaledVector(shift, 1 - 0.35 * t), 0.6 + 0.3 * t);
      /* combing never makes it longer than the cut */
      if (kind !== 'gather') q.y = Math.max(q.y, ends[bin(q)]!);
      return q;
    }));
  }

  /* waves: each strand swings across itself, from nothing at the root (a wave is set below the scalp) */
  if (g.wave > 0) {
    const centre = new THREE.Vector3(0, top - 1.5 * U, zc), T0 = new THREE.Vector3(), X0 = new THREE.Vector3();
    strands.forEach((pts, s) => {
      const ph = (s * 2.399) % (2 * Math.PI);
      const moved = pts.map((p, i) => {
        T0.subVectors(pts[Math.min(i + 1, SEGS)]!, pts[Math.max(i - 1, 0)]!).normalize();
        X0.crossVectors(T0, p.clone().sub(centre).normalize()).normalize();
        const t = i / SEGS;
        return p.clone().addScaledVector(X0, g.wave * Math.sqrt(t) * Math.sin(2 * Math.PI * g.waves * t + ph));
      });
      strands[s] = moved;
    });
  }
  /* a strand gathered into its lock can be drawn past the curtain line: trim it there (the face stays clear) */
  for (let s = 0; s < strands.length; s++) {
    const pts = strands[s]!, cut = pts.findIndex((p, i) => i > 0 && pastCurtain(p));
    if (cut > 0) strands[s] = resample(pts.slice(0, Math.max(cut, 2)), SEGS + 1);
  }


  /* STRAND SHADOWS, baked per point (a real-time shadow map is far too coarse for strands):
       ao  — how much hair lies over it (strands above it along the head's normal) and how close it lies to the shell
             under it: the lower layers and the roots go dark, the gaps between locks read deep;
       key — how much hair lies between it and the key light: the side away from the light, and the strands under a
             lock, fall into shadow.
     Counted on a 6 mm grid over every strand point, walking only the cells along the way. */
  const L = keyDir.clone().normalize(), CELL = 0.006, grid = new Map<number, THREE.Vector3[]>();
  const key3 = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (const pts of strands) for (const p of pts) {
    const k = key3(Math.floor(p.x / CELL), Math.floor(p.y / CELL), Math.floor(p.z / CELL)), c = grid.get(k);
    if (c) c.push(p); else grid.set(k, [p]);
  }
  /* how many strand points lie above p along dir, within a thin column (cells along the way only) */
  const over = (p: THREE.Vector3, dir: THREE.Vector3, reach: number, width: number) => {
    let n = 0;
    const seen = new Set<number>();
    for (let s = 0; s <= reach + CELL; s += CELL * 0.5) {
      const cx = Math.floor((p.x + dir.x * s) / CELL), cy = Math.floor((p.y + dir.y * s) / CELL), cz = Math.floor((p.z + dir.z * s) / CELL);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const k = key3(cx + x, cy + y, cz + z);
        if (seen.has(k)) continue;
        seen.add(k);
        for (const q of grid.get(k) ?? []) {
          const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, along = dx * dir.x + dy * dir.y + dz * dir.z;
          if (along < 0.0015 || along > reach) continue;
          if (dx * dx + dy * dy + dz * dz - along * along < width * width) n++;
        }
      }
    }
    return n;
  };
  const occ = strands.map((pts) => pts.map((p) => {
    const at = locate(sf, p);
    const ao = Math.exp(-0.05 * over(p, at.n, 0.02, 0.005)) * (0.8 + 0.2 * clamp(at.height / 0.006));
    const key = Math.exp(-0.1 * over(p, L, 0.03, 0.004));
    return [Math.max(0.7, ao), Math.max(0.7, key)] as const;
  }));

  /* ribbons: lying on the head (across = along the surface, square to the strand), narrowing to the tip */
  const nv = strands.length * (SEGS + 1) * 2;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), tan = new Float32Array(nv * 3), sd = new Float32Array(nv), oc = new Float32Array(nv * 2);
  const idx: number[] = [];
  const T = new THREE.Vector3(), X = new THREE.Vector3();
  let v = 0;
  strands.forEach((pts, s) => {
    /* a strip is about a fifth as wide as it is long (a short cut's strips are narrow, never shingles) */
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += pts[i]!.distanceTo(pts[i - 1]!);
    const w0 = clamp(len * 0.28, 0.003, 0.016) * (0.85 + rnd() * 0.3), sv = rnd();
    for (let i = 0; i <= SEGS; i++) {
      const p = pts[i]!, t = i / SEGS, Nn = locate(sf, p).n;
      T.subVectors(pts[Math.min(i + 1, SEGS)]!, pts[Math.max(i - 1, 0)]!).normalize();
      X.crossVectors(T, Nn).normalize();
      const w = w0 * (1 - 0.5 * t);
      for (const sgn of [-1, 1]) {
        pos.set([p.x + X.x * w * 0.5 * sgn, p.y + X.y * w * 0.5 * sgn, p.z + X.z * w * 0.5 * sgn], v * 3);
        nor.set([Nn.x, Nn.y, Nn.z], v * 3);
        tan.set([T.x, T.y, T.z], v * 3);
        uv.set([sgn < 0 ? 0 : 1, t], v * 2);
        sd[v] = sv;
        oc.set(occ[s]![i]!, v * 2);
        v++;
      }
      if (i < SEGS) {
        const a = s * (SEGS + 1) * 2 + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('hairUV', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('hairT', new THREE.BufferAttribute(tan, 3));
  geo.setAttribute('hairSeed', new THREE.BufferAttribute(sd, 1));
  geo.setAttribute('hairOcc', new THREE.BufferAttribute(oc, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * The strips' finish: each ribbon is solid near the root and splits into fine strands toward the tip, every strand
 * ending at its own length; darker at the roots; turned a little across the ribbon so it reads round; the two highlight
 * bands real hair shows along the strands (Kajiya-Kay); the baked strand shadows (`hairOcc`: ambient, key light).
 * Tinted per instance.
 *
 * SMOOTH EDGES WITHOUT MSAA — the classic two passes, one material each, drawn in this order over the same strips:
 *   'solid': the opaque body (alpha ≥ ½) writes depth;
 *   'soft':  the thin wisps and tips (alpha < ½) blend over it, depth-tested but not written, and only where the solid
 *            pass did not already draw (a strictly-nearer test), so the tips fade out instead of stair-stepping.
 */
export function makeHairStripMaterial(sheenColor: string, pass: 'solid' | 'soft' = 'solid'): THREE.MeshPhysicalMaterial {
  const soft = pass === 'soft';
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, specularIntensity: 0.55, sheen: 0.04, sheenRoughness: 0.5, sheenColor: new THREE.Color(sheenColor), envMapIntensity: 0.18, side: THREE.DoubleSide, alphaTest: soft ? 0.02 : 0.5, transparent: soft, depthWrite: !soft, depthFunc: soft ? THREE.LessDepth : THREE.LessEqualDepth });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 hairUV;\nattribute vec3 hairT;\nattribute float hairSeed;\nattribute vec2 hairOcc;\nvarying vec2 vUV;\nvarying vec3 vHT;\nvarying float vSeed;\nvarying vec2 vOcc;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
\tvUV = hairUV; vSeed = hairSeed; vOcc = hairOcc;
\tvec3 ht = hairT;
\t#ifdef USE_INSTANCING
\tht = mat3(instanceMatrix) * ht;
\t#endif
\tvHT = normalize(mat3(modelViewMatrix) * ht);`);
    sh.fragmentShader = 'varying vec2 vUV;\nvarying vec3 vHT;\nvarying float vSeed;\nvarying vec2 vOcc;\nfloat stripHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
\tfloat lane = vUV.x * 12.0, lf = fract(lane), r = stripHash(floor(lane) * 7.13 + vSeed * 91.7);
\t/* strands thinner than a pixel fade into their average cover (no speckle); a tip ends over at least a pixel */
\tfloat fw = fwidth(lane), fv = max(0.06, fwidth(vUV.y) * 1.5);
\tfloat thin = mix(1.0 - smoothstep(0.16, 0.44, abs(lf - 0.5)), 0.55, smoothstep(0.3, 0.9, fw));
\t/* neat ends: the strands of a strip end together, softly (not split into wisps) */
\tfloat alive = 1.0 - smoothstep(1.0 - r * 0.12 - fv - 0.08, 1.0 - r * 0.12, vUV.y);
\tfloat edge = 1.0 - smoothstep(0.7, 1.0, abs(vUV.x - 0.5) * 2.0);
\tfloat body = (1.0 - smoothstep(0.6, 0.95, vUV.y)) * edge;
\t/* a strip grows out from under the hair: it fades in at its root (no edge where it starts, no scales on the crown) */
\tdiffuseColor.a = max(body, mix(0.75, 1.0, thin) * alive * edge) * smoothstep(0.0, 0.14, vUV.y);${soft ? '\n\tif (diffuseColor.a >= 0.5) discard;\n\tdiffuseColor.a *= 1.6;' : ''}
\t/* one even colour: the strands show as a fine grain, never as stripes or patches */
\tdiffuseColor.rgb *= mix(0.82, 1.0, smoothstep(0.0, 0.25, vUV.y)) * mix(0.97, 1.02, r) * mix(0.94, 1.0, thin) * mix(0.97, 1.02, vSeed);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
\tvec3 hT = normalize(vHT - normal * dot(vHT, normal));
\tvec3 hB = normalize(cross(normal, hT));
\tnormal = normalize(normal + hB * ((vUV.x - 0.5) * 0.3 + (lf - 0.5) * 0.06));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
\t#if NUM_DIR_LIGHTS > 0
\tvec3 hV = normalize(vViewPosition);
\t/* the gloss is the head's: the material's own shine on the smooth head normal makes one polished band; the strand
\t   highlight is only a faint grain (strong, it catches each crossing strip apart: a wet, patchy look) */
\tfloat hShift = (vSeed - 0.5) * 0.05;
\tvec3 hT1 = normalize(hT + normal * (hShift + 0.1)), hT2 = normalize(hT + normal * (hShift - 0.15));
\tvec3 hTint = diffuseColor.rgb * vec3(3.4, 2.9, 2.4) + vec3(0.06, 0.04, 0.02);
\tfloat hD1, hD2, hWrap;
\tvec3 hH;
\t#pragma unroll_loop_start
\tfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
\t\thH = normalize(directionalLights[ i ].direction + hV);
\t\thD1 = dot(hT1, hH); hD2 = dot(hT2, hH);
\t\thWrap = clamp(dot(normal, directionalLights[ i ].direction) * 0.6 + 0.4, 0.0, 1.0);
\t\treflectedLight.directSpecular += directionalLights[ i ].color * hWrap * (0.05 * pow(sqrt(max(0.0, 1.0 - hD1 * hD1)), 48.0) + 0.03 * hTint * pow(sqrt(max(0.0, 1.0 - hD2 * hD2)), 16.0));
\t}
\t#pragma unroll_loop_end
\t#endif
\t/* the baked strand shadows: the key light's, and the ambient under the hair */
\treflectedLight.directDiffuse *= vOcc.y;
\treflectedLight.directSpecular *= vOcc.y;
\treflectedLight.indirectDiffuse *= vOcc.x;
\treflectedLight.indirectSpecular *= vOcc.x;`);
  };
  m.customProgramCacheKey = () => `sn-carmina-hair-strips-${pass}`;
  return m;
}

/* ── a look's hair as strips: the look sheet's close-up ─────────────────────── */

const grown = new WeakMap<CarminaFigs, Map<string, THREE.BufferGeometry | null>>();
const under = (hex: string) => `#${new THREE.Color(hex).multiplyScalar(0.94).getHexString()}`;

export type LookHairStrips = {
  /** how this look's hair is combed (its cut's guide; a bangs pick's fringe over it), and the shell it grows on */
  guide: HairStripGuide;
  shell: string;
  /** the look's pieces under the strips: the cut's shell as smooth polished hair, its fringe shells and the shapes the strips replace gone */
  pieces: (pieces: CarminaPiece[]) => CarminaPiece[];
  /** the hair colour the strips wear, and where they sit (a child's figure is smaller) */
  colour: string;
  frame: THREE.Matrix4;
  /** already grown (cached per figure file, cut and fringe: every guest with the cut wears the same strips) */
  ready: () => boolean;
  /** grow them (once; ~0.2–0.4 s) — null when the figures have no head proportion */
  grow: () => THREE.BufferGeometry | null;
};

/**
 * What a look's hair becomes as strips, or null when its cut stays a shell (Buzz: stubble) or the figures file has no
 * head proportion. Reads the look's own pieces (`lookPieces`), so the strips grow over exactly the shell the room draws.
 */
export function lookHairStrips(look: SeatLook, figs: CarminaFigs): LookHairStrips | null {
  const fig = SEAT_ROLES[look.role].fig, prop = figs.prop[fig];
  const set: readonly string[] = SEAT_HAIRS[hairSetOf(look.role)];
  const name = set.includes(look.hair) ? look.hair : set[0]!, entry = HAIR_STRIP_GUIDES[name];
  if (!entry || !prop) return null;
  const capName = (g: string) => (g.startsWith(`hcap.${fig}.`) ? g.slice(`hcap.${fig}.`.length) : null);
  const all = lookPieces(look, figs);
  const main = all.find(([g, mk]) => mk === 'hair' && capName(g) !== null && !FRINGE_CAPS.includes(capName(g)!));
  if (!main || !figs.geo.has(main[0])) return null;
  const bang = all.map(([g]) => capName(g)).find((c): c is string => c !== null && c in BANG_FRINGE) ?? null;
  const g: HairStripGuide = bang ? { ...entry.g, fringe: BANG_FRINGE[bang]! } : entry.g;
  const isBall = (k: string) => k === 'ball';
  const key = `${fig}|${name}|${bang ?? ''}`;
  let cache = grown.get(figs);
  if (!cache) grown.set(figs, (cache = new Map()));
  const store = cache;
  return {
    guide: g,
    shell: main[0],
    pieces: (ps) =>
      ps.flatMap((p): CarminaPiece[] => {
        const c = capName(p[0]);
        /* under the strips: the hair's own colour and polish, one smooth surface (the shell's own locks would show
           through the gaps as grey streaks; a darker matte one as dark patches) */
        if (p[0] === main[0] && p[1] === 'hair') return [[p[0], 'hairBase', p[2], under(p[3] as string)]];
        if (c !== null && FRINGE_CAPS.includes(c)) return [];
        if (entry.drop && isBall(p[0])) return [];
        return [p];
      }),
    colour: main[3] as string,
    frame: carminaLookFrame(look),
    ready: () => store.has(key),
    grow: () => {
      if (store.has(key)) return store.get(key)!;
      const extra = all.filter(([k]) => k === 'drape').map(([k, , m]) => figs.geo.get(k)!.clone().applyMatrix4(m));
      const gather = entry.drop ? [] : all.filter(([k]) => isBall(k)).map(([, , m]) => {
        const c = new THREE.Vector3(), s = new THREE.Vector3();
        m.decompose(c, new THREE.Quaternion(), s);
        return { c, r: (s.x + s.y + s.z) / 3 };
      });
      const geo = growHairStrips(figs.geo.get(main[0])!, prop, g, { extra, gather });
      for (const e of extra) e.dispose();
      store.set(key, geo);
      return geo;
    },
  };
}

/** The strips as two instanced meshes over the same geometry (the solid body, then the soft tips: see the material). */
export function hairStripMeshes(geo: THREE.BufferGeometry, mats: readonly [THREE.Material, THREE.Material], colour: string, m: THREE.Matrix4): THREE.InstancedMesh[] {
  return mats.map((mat, i) => {
    const im = new THREE.InstancedMesh(geo, mat, 1);
    im.setMatrixAt(0, m);
    im.setColorAt(0, new THREE.Color(colour));
    im.renderOrder = 1 + i;
    im.frustumCulled = false;
    return im;
  });
}
