/**
 * 💇 HAIR STRIPS (prototype, owner 3 Dec: "why does it not look like the photos… prototype the curtain flow").
 *
 * The seat plan's hair is one shell per cut (cheap enough for a 100-guest room on a phone). A close-up needs what real
 * hair has: LOCKS that leave the head, cross, part and fall. So for a close-up a cut is grown as strips (hair cards, as
 * games draw hair): a few hundred thin ribbons rooted in the scalp, combed along the cut's own direction, each painted
 * with fine strands that split apart toward its tip. Under them a darker shell stands for the hair's depth, so no scalp
 * shows through.
 *
 * Grown here, in the browser, from what the figures file already has (the scalp cap and the head's measured
 * proportion, `prop`): nothing new to download. Deterministic (seeded), so every guest with a cut wears the same strips.
 * Lengths follow the same proportion rules as the shells (thirds units U below the crown).
 *
 * Only the lab draws it today (`/dev/seat-plan-3d-lab?view=cards`). Not wired into any product screen.
 */
import * as THREE from 'three';
import type { CarminaHeadProp } from './figs';

/** How a cut is combed. Lengths are thirds units below the crown (the shells' rule). */
export type HairStripGuide = {
  /** where it ends over the ear (s) and at the nape (b) */
  s: number;
  b: number;
  /** the parted fringe: where it ends at the part and at the temple (U), how far it lifts off the forehead, how far it sweeps out */
  fringe: { centre: number; temple: number; lift: number; sweep: number };
  /** ribbons, and the locks they gather into */
  strands: number;
  clumps: number;
  /** extra height on the crown (m): the cut's volume */
  volume: number;
};

/**
 * Curtain flow (the owner's reference): a centre part; the front lifts and falls forward, parting to show the forehead's
 * golden point, sweeping out to the cheekbone at the temples; top and sides combed down to the nose line, the back to
 * just below it. No fade.
 */
export const CURTAIN_FLOW_STRIPS: HairStripGuide = {
  s: 2.5,
  b: 2.88,
  fringe: { centre: 1.12, temple: 2.1, lift: 0.55, sweep: 0.5 },
  strands: 360,
  clumps: 48,
  volume: 0.016,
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
 * lengths). A point's place on it is its nearest shell point and that point's normal; past the shell's tapered edge
 * a strand is off the head and hangs. Below the hairline the forehead is a plane the fringe falls in front of.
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
/** Where p is on the shell: its normal, how far it stands off it, and whether that part of the shell is hair (not its edge). */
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

const SEGS = 12;
const STEP = 0.008;

/**
 * Grow one cut's strips over its shell (positions as the figures file stores them, seated) → a geometry with
 * position · normal · hairUV (across, root→tip) · hairT (along the strand) · hairSeed · hairOcc (shadows, below).
 * `keyDir` is the stage's key light (toward the light, the figure's frame). Null without the head's proportion.
 */
export function growHairStrips(shell: THREE.BufferGeometry, prop: CarminaHeadProp | null, g: HairStripGuide, keyDir: THREE.Vector3 = new THREE.Vector3(-4, 9, 6), seed = 7): THREE.BufferGeometry | null {
  if (!prop || !shell.index || !shell.getAttribute('normal')) return null;
  const rnd = seeded(seed), U = prop.U, top = prop.top;
  const V = shell.getAttribute('position').array as Float32Array, N = shell.getAttribute('normal').array as Float32Array, I = shell.index.array;
  const ta = shell.getAttribute('hairTip');
  const tip = ta ? Array.from({ length: ta.count }, (_, i) => ta.getX(i)) : null;
  let faceZ = -1e9;
  for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i]!) < 0.02 && V[i + 1]! < top - 0.6 * U) faceZ = Math.max(faceZ, V[i + 2]!);
  const sf: Surface = { V, N, tip, faceZ: faceZ - 0.004, hairline: top - 0.882 * U };
  let zMin = 1e9, zMax = -1e9;
  for (let i = 2; i < V.length; i += 3) { zMin = Math.min(zMin, V[i]!); zMax = Math.max(zMax, V[i]!); }
  const zc = (zMin + zMax) / 2, half = (zMax - zMin) / 2;

  /* roots: area-weighted over the shell, away from its tapered edge */
  const tris: number[] = [], area: number[] = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  let total = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t]!, I[t + 1]!, I[t + 2]!];
    if (tip && (tip[a]! > 0.3 || tip[b]! > 0.3 || tip[c]! > 0.3)) continue;
    A.fromArray(V, a * 3); B.fromArray(V, b * 3); C.fromArray(V, c * 3);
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
    A.fromArray(V, tris[lo * 3]! * 3); B.fromArray(V, tris[lo * 3 + 1]! * 3); C.fromArray(V, tris[lo * 3 + 2]! * 3);
    roots.push(A.clone().addScaledVector(B.clone().sub(A), u).addScaledVector(C.clone().sub(A), v));
  }

  /* one strand: combed along the shell (gravity laid onto it), off the shell past its edge, where it hangs */
  const crown = new THREE.Vector3(0, top, zc - half * 0.3);
  const DOWN = new THREE.Vector3(0, -1, 0);
  /* the curtain line: in front of the face nothing hangs below it (the part shows the forehead, the temples reach the cheekbone) */
  const curtainEnd = (x: number) => top - U * (g.fringe.centre + (g.fringe.temple - g.fringe.centre) * clamp(Math.abs(x) / 0.05));
  const overFace = (p: THREE.Vector3) => p.z > zc + half * 0.3 && Math.abs(p.x) < 0.058;
  const grow = (root: THREE.Vector3, off: number, lenK: number): THREE.Vector3[] => {
    const side = root.x >= 0 ? 1 : -1;
    const front = root.z > zc + half * 0.2 && root.y > top - 1.2 * U;
    const az = Math.atan2(Math.abs(root.x), root.z - zc);
    let yEnd: number;
    const d = new THREE.Vector3();
    if (front) {
      /* the parted fringe: combed forward and out from the part, lifting a little, then falling over the forehead */
      const ax = clamp(Math.abs(root.x) / 0.05);
      yEnd = top - U * (g.fringe.centre + (g.fringe.temple - g.fringe.centre) * ax);
      d.set(side * g.fringe.sweep, 0, 1).normalize();
    } else {
      yEnd = top - U * (g.s + (g.b - g.s) * clamp((az - 1.3) / 1.2));
      d.subVectors(root, crown).setY(-0.2);
      if (d.lengthSq() < 1e-8) d.set(side, -0.2, -0.2);
      d.normalize();
    }
    yEnd -= U * 0.6 * (lenK - 1);
    const pts = [root.clone()], p = root.clone();
    let lift = front ? 0 : 0, free = false, grav = 0.25;
    for (let k = 0; k < 60 && p.y > yEnd; k++) {
      const at = locate(sf, p);
      if (!free && (!at.onHair || at.dist > 0.025)) free = true;
      if (!free) {
        /* on the head: comb along the surface, gravity laid onto it */
        const gt = DOWN.clone().addScaledVector(at.n, -at.n.dot(DOWN));
        d.addScaledVector(gt, 0.18).addScaledVector(at.n, -at.n.dot(d)).normalize();
        p.addScaledVector(d, STEP);
        if (front) lift = Math.min(g.fringe.lift * 0.012, lift + g.fringe.lift * 0.003);
        const now = locate(sf, p);
        p.addScaledVector(now.n, off + lift - now.height);
      } else {
        /* off the head: it falls, never back into the head or the forehead */
        d.y -= grav;
        grav = Math.min(grav * 1.1, 0.6);
        if (front) d.x += side * g.fringe.sweep * 0.15;
        d.normalize();
        p.addScaledVector(d, STEP);
        const now = locate(sf, p);
        if (now.height < off && now.dist < 0.03) p.addScaledVector(now.n, off - now.height);
        if (p.y < sf.hairline && Math.abs(p.x) < 0.05 && p.z < sf.faceZ + off) p.z = sf.faceZ + off;
        if (overFace(p) && p.y < curtainEnd(p.x)) break;
      }
      pts.push(p.clone());
    }
    return resample(pts.length > 1 ? pts : [root, root.clone().add(new THREE.Vector3(0, -0.01, 0))], SEGS + 1);
  };

  /* locks: guide strands first, every other strand gathers toward its nearest guide at the tip */
  const guides = roots.slice(0, g.clumps).map((r) => ({ root: r, path: grow(r, 0.0015 + rnd() * 0.002, 1) }));
  const strands: THREE.Vector3[][] = guides.map((x) => x.path);
  for (const r of roots.slice(g.clumps)) {
    let best = guides[0]!, bd = 1e9;
    for (const gd of guides) { const dd = gd.root.distanceToSquared(r); if (dd < bd) { bd = dd; best = gd; } }
    const own = grow(r, 0.001 + rnd() * 0.004, 0.9 + rnd() * 0.2), shift = r.clone().sub(best.root);
    strands.push(own.map((p, i) => {
      const t = i / SEGS;
      return p.clone().lerp(best.path[i]!.clone().addScaledVector(shift, 1 - 0.8 * t), 0.55 * t);
    }));
  }

  /* a strand gathered into its lock can be drawn past the curtain line: trim it there (the face stays clear) */
  for (let s = 0; s < strands.length; s++) {
    const pts = strands[s]!, cut = pts.findIndex((p, i) => i > 0 && overFace(p) && p.y < curtainEnd(p.x));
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
    const ao = Math.exp(-0.16 * over(p, at.n, 0.02, 0.005)) * (0.55 + 0.45 * clamp(at.height / 0.006));
    const key = Math.exp(-0.2 * over(p, L, 0.03, 0.004));
    return [Math.max(0.35, ao), Math.max(0.3, key)] as const;
  }));

  /* ribbons: lying on the head (across = along the surface, square to the strand), narrowing to the tip */
  const nv = strands.length * (SEGS + 1) * 2;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), tan = new Float32Array(nv * 3), sd = new Float32Array(nv), oc = new Float32Array(nv * 2);
  const idx: number[] = [];
  const T = new THREE.Vector3(), X = new THREE.Vector3();
  let v = 0;
  strands.forEach((pts, s) => {
    const w0 = 0.009 + rnd() * 0.005, sv = rnd();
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
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.62, sheen: 0.15, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheenColor), envMapIntensity: 0.35, side: THREE.DoubleSide, alphaTest: soft ? 0.02 : 0.5, transparent: soft, depthWrite: !soft, depthFunc: soft ? THREE.LessDepth : THREE.LessEqualDepth });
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
\tfloat lane = vUV.x * 7.0, lf = fract(lane), r = stripHash(floor(lane) * 7.13 + vSeed * 91.7);
\t/* strands thinner than a pixel fade into their average cover (no speckle); a tip ends over at least a pixel */
\tfloat fw = fwidth(lane), fv = max(0.06, fwidth(vUV.y) * 1.5);
\tfloat thin = mix(1.0 - smoothstep(0.16, 0.44, abs(lf - 0.5)), 0.55, smoothstep(0.3, 0.9, fw));
\tfloat alive = 1.0 - smoothstep(1.0 - r * 0.42 - fv, 1.0 - r * 0.42, vUV.y);
\tfloat edge = 1.0 - smoothstep(0.7, 1.0, abs(vUV.x - 0.5) * 2.0);
\tfloat body = (1.0 - smoothstep(0.3, 0.75, vUV.y)) * edge;
\tdiffuseColor.a = max(body, thin * alive * edge);${soft ? '\n\tif (diffuseColor.a >= 0.5) discard;\n\tdiffuseColor.a *= 1.6;' : ''}
\tdiffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.3, vUV.y)) * mix(0.85, 1.1, r) * mix(0.82, 1.0, thin) * mix(0.9, 1.06, vSeed);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
\tvec3 hT = normalize(vHT - normal * dot(vHT, normal));
\tvec3 hB = normalize(cross(normal, hT));
\tnormal = normalize(normal + hB * ((vUV.x - 0.5) * 0.9 + (lf - 0.5) * 0.25));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
\t#if NUM_DIR_LIGHTS > 0
\tvec3 hV = normalize(vViewPosition);
\tfloat hShift = (r - 0.5) * 0.25 + (vSeed - 0.5) * 0.2;
\tvec3 hT1 = normalize(hT + normal * (hShift + 0.1)), hT2 = normalize(hT + normal * (hShift - 0.15));
\tvec3 hTint = diffuseColor.rgb * vec3(3.4, 2.9, 2.4) + vec3(0.06, 0.04, 0.02);
\tfloat hD1, hD2, hWrap;
\tvec3 hH;
\t#pragma unroll_loop_start
\tfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
\t\thH = normalize(directionalLights[ i ].direction + hV);
\t\thD1 = dot(hT1, hH); hD2 = dot(hT2, hH);
\t\thWrap = clamp(dot(normal, directionalLights[ i ].direction) * 0.6 + 0.4, 0.0, 1.0);
\t\treflectedLight.directSpecular += directionalLights[ i ].color * hWrap * (0.6 + 0.4 * thin) * (0.16 * pow(sqrt(max(0.0, 1.0 - hD1 * hD1)), 90.0) + 0.12 * hTint * pow(sqrt(max(0.0, 1.0 - hD2 * hD2)), 22.0));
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
