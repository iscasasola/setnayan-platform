/**
 * 👗 gown/body/carmina — the mannequin's own finish (Carmina mannequin, specs PR #20, rounds 1–3; owner 30 Nov:
 * *"make sure the mannequin is also carminad"*, then *"close the fingers"*, then *"close the hand on her hip too"*).
 *
 *   1 · `carminaBody` (once, at load, before anything reads the mesh): the low-poly CC0 body is cleaned where it showed
 *       its polygons up close. Knees, wrists, ankles, hands and feet are relaxed in place (Taubin: smooth, then un-shrink).
 *       On the hands and feet, an edge whose two ends face very different ways is split at a point lifted onto the
 *       curved surface (Phong), twice. Torso, elbow and head are untouched (the tape reads the torso; the head stays the
 *       faceless egg; a relaxed elbow let a juliet sleeve sink into the bent arm).
 *   2 · `smoothBodyN` (only when the body is rebuilt, never per frame): each normal eased twice toward its neighbours',
 *       so the shading follows the shape, not the triangles.
 *   3 · `gownHandQ`: a boutique mannequin's hand in every pose but the fitting stance. Fingers drawn in beside each
 *       other a few millimetres apart (a glove still has room), each softly curved toward the palm, the thumb along the
 *       index. Worked out once per body from the rest skeleton.
 *   4 · `GOWN_SKIN`: "Mannequin (neutral)" first and the default (today's matte dress-form finish), then 40 skin tones
 *       (10 depths × 4 undertones). Never sent with the order (owner S3: only if she switches it on; that switch is not built).
 *
 * Plain three.js math: no DOM, no renderer. No new lights, textures or draw calls.
 * 🔒 lib/gown/body/carmina.test.ts
 */
import * as THREE from 'three';
import { smoothstep, type GownRig } from './rig';

// ───────────────────────────── 1 · the mesh, cleaned once at load ─────────────────────────────

/** What the clean-up did (the lab's readout and the test read it). */
export type CarminaBodyReport = { added: number; relaxed: number; ms: number };

/**
 * The prototype's `carminaBody`, in place on the skinned mesh's geometry. Bone names are read with `_` and `.` removed,
 * as the prototype does. Returns what it added; a body with no index or no skin is left as it is.
 */
export function carminaBody(mesh: THREE.SkinnedMesh): CarminaBodyReport {
  const t0 = typeof performance === 'undefined' ? 0 : performance.now();
  const geo = mesh.geometry, A = geo.attributes;
  if (!geo.index || !A.skinIndex || !A.skinWeight) return { added: 0, relaxed: 0, ms: 0 };
  const posA = A.position as THREE.BufferAttribute, siA = A.skinIndex as THREE.BufferAttribute, swA = A.skinWeight as THREE.BufferAttribute;
  const n0 = posA.count;
  const P: number[] = Array.from(posA.array as ArrayLike<number>);
  let I: number[] = Array.from(geo.index.array as ArrayLike<number>);
  const SI: number[] = [], SW: number[] = [];
  for (let i = 0; i < n0; i++) for (let c = 0; c < 4; c++) { SI.push(siA.getComponent(i, c)); SW.push(swA.getComponent(i, c)); }
  const bones = mesh.skeleton.bones, nm = bones.map((b) => b.name.replace(/[_.]/g, '')), inv = mesh.skeleton.boneInverses;
  const jp = (s: string) => { const k = nm.indexOf(s); return k < 0 ? null : new THREE.Vector3().setFromMatrixPosition(inv[k]!.clone().invert()); };
  const grpW = (re: RegExp) => {
    const g = nm.map((s) => re.test(s)), w = new Float32Array(P.length / 3);
    for (let i = 0; i < w.length; i++) for (let c = 0; c < 4; c++) if (g[SI[i * 4 + c]!]) w[i]! += SW[i * 4 + c]!;
    return w;
  };
  const ext = grpW(/^(wrist|metacarpal|finger|foot|toe)/), head = grpW(/^(head|jaw|eye)/);
  // Where to relax: whole hands and feet, and a soft ball round each knee, wrist and ankle (model units ≈ metres).
  const J: [THREE.Vector3, number, number][] = [];
  for (const [s, r0, r1] of [['lowerleg01', 0.045, 0.09], ['wrist', 0.03, 0.06], ['foot', 0.035, 0.07]] as const) {
    for (const sd of ['L', 'R']) { const c = jp(s + sd); if (c) J.push([c, r0, r1]); }
  }
  const nv0 = P.length / 3, wR = new Float32Array(nv0), q = new THREE.Vector3();
  for (let i = 0; i < nv0; i++) {
    q.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!);
    let w = smoothstep(ext[i]!, 0.2, 0.7);
    for (const [c, r0, r1] of J) w = Math.max(w, 1 - smoothstep(q.distanceTo(c), r0, r1));
    wR[i] = w * (1 - smoothstep(head[i]!, 0.05, 0.3));
  }
  let relaxed = 0;
  for (let i = 0; i < nv0; i++) if (wR[i]! > 0.01) relaxed++;
  const nbrs = (n: number) => {
    const L = Array.from({ length: n }, () => new Set<number>());
    for (let t = 0; t < I.length; t += 3) { const a = I[t]!, b = I[t + 1]!, c = I[t + 2]!; L[a]!.add(b).add(c); L[b]!.add(a).add(c); L[c]!.add(a).add(b); }
    return L.map((s) => Int32Array.from(s));
  };
  {
    const L = nbrs(nv0), D = new Float32Array(nv0 * 3);
    for (let it = 0; it < 8; it++) {
      const f = it % 2 ? -0.53 : 0.5; // Taubin λ|μ: smooths without shrinking the limb
      for (let i = 0; i < nv0; i++) {
        const l = L[i]!;
        if (!wR[i] || !l.length) continue;
        let x = 0, y = 0, z = 0;
        for (const j of l) { x += P[j * 3]!; y += P[j * 3 + 1]!; z += P[j * 3 + 2]!; }
        const k = 1 / l.length;
        D[i * 3] = x * k - P[i * 3]!; D[i * 3 + 1] = y * k - P[i * 3 + 1]!; D[i * 3 + 2] = z * k - P[i * 3 + 2]!;
      }
      for (let i = 0; i < nv0; i++) if (wR[i]) { const s = f * wR[i]!; P[i * 3]! += D[i * 3]! * s; P[i * 3 + 1]! += D[i * 3 + 1]! * s; P[i * 3 + 2]! += D[i * 3 + 2]! * s; }
    }
  }
  const normals = () => {
    const n = P.length / 3, N = new Float32Array(n * 3);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t]! * 3, b = I[t + 1]! * 3, c = I[t + 2]! * 3;
      const ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { N[o]! += nx; N[o + 1]! += ny; N[o + 2]! += nz; }
    }
    for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!) || 1; N[i * 3]! /= l; N[i * 3 + 1]! /= l; N[i * 3 + 2]! /= l; }
    return N;
  };
  const wE: number[] = Array.from(ext, (v) => (v > 0.5 ? 1 : 0)); // round only on the hands and feet
  for (const cosMax of [0.72, 0.8]) { // pass 1: edges turning more than ~44°; pass 2: more than ~37°
    const N = normals(), mid = new Map<number, number>(), key = (a: number, b: number) => (a < b ? a * 1e6 + b : b * 1e6 + a);
    const add = (a: number, b: number) => {
      const k = key(a, b), had = mid.get(k);
      if (had !== undefined) return had;
      const i = P.length / 3, x0 = P[a * 3]!, y0 = P[a * 3 + 1]!, z0 = P[a * 3 + 2]!, x1 = P[b * 3]!, y1 = P[b * 3 + 1]!, z1 = P[b * 3 + 2]!;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2;
      const pr = (px: number, py: number, pz: number, o: number) => { const d = (mx - px) * N[o]! + (my - py) * N[o + 1]! + (mz - pz) * N[o + 2]!; return [mx - d * N[o]!, my - d * N[o + 1]!, mz - d * N[o + 2]!] as const; };
      const qa = pr(x0, y0, z0, a * 3), qb = pr(x1, y1, z1, b * 3), al = 0.75;
      P.push(mx * (1 - al) + ((qa[0] + qb[0]) / 2) * al, my * (1 - al) + ((qa[1] + qb[1]) / 2) * al, mz * (1 - al) + ((qa[2] + qb[2]) / 2) * al);
      const m = new Map<number, number>();
      for (const v of [a, b]) for (let c = 0; c < 4; c++) { const w = SW[v * 4 + c]!; if (w) m.set(SI[v * 4 + c]!, (m.get(SI[v * 4 + c]!) || 0) + w / 2); }
      const top = [...m].sort((u, v) => v[1] - u[1]).slice(0, 4), s = top.reduce((u, v) => u + v[1], 0) || 1;
      for (let c = 0; c < 4; c++) { SI.push(top[c] ? top[c]![0] : 0); SW.push(top[c] ? top[c]![1] / s : 0); }
      wE.push(1);
      mid.set(k, i);
      return i;
    };
    const split = (a: number, b: number) => !!wE[a] && !!wE[b] && N[a * 3]! * N[b * 3]! + N[a * 3 + 1]! * N[b * 3 + 1]! + N[a * 3 + 2]! * N[b * 3 + 2]! < cosMax;
    for (let t = 0; t < I.length; t += 3) { const a = I[t]!, b = I[t + 1]!, c = I[t + 2]!; if (split(a, b)) add(a, b); if (split(b, c)) add(b, c); if (split(c, a)) add(c, a); }
    const out: number[] = [];
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t]!, I[t + 1]!, I[t + 2]!], m = [0, 1, 2].map((e) => mid.get(key(v[e]!, v[(e + 1) % 3]!)) ?? -1), s = m.filter((x) => x >= 0).length;
      if (!s) { out.push(...v); continue; }
      if (s === 3) { out.push(v[0]!, m[0]!, m[2]!, m[0]!, v[1]!, m[1]!, m[2]!, m[1]!, v[2]!, m[0]!, m[1]!, m[2]!); continue; }
      // One split edge: two halves. Two: the corner between them, then the rest as two.
      const e = s === 1 ? m.findIndex((x) => x >= 0) : m.findIndex((x) => x < 0);
      const r = (k: number) => v[(e + k) % 3]!, M = (k: number) => m[(e + k) % 3]!;
      if (s === 1) out.push(r(0), M(0), r(2), M(0), r(1), r(2));
      else out.push(r(2), M(2), M(1), r(0), r(1), M(1), r(0), M(1), M(2));
    }
    I = out;
  }
  const n = P.length / 3;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals(), 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  geo.computeBoundingSphere();
  return { added: n - n0, relaxed, ms: typeof performance === 'undefined' ? 0 : performance.now() - t0 };
}

// ───────────────────────────── 2 · the shading follows the shape ─────────────────────────────

const NB = new WeakMap<GownRig, { O: Uint32Array; J: Uint32Array; T: Float32Array }>();

/** The prototype's `smoothBodyN`: each body normal eased twice toward its neighbours'. Runs after `computeVertexNormals`. */
export function smoothBodyN(B: GownRig): void {
  const N = B.geo.attributes.normal!.array as Float32Array, n = B.n;
  let nb = NB.get(B);
  if (!nb) {
    const I = B.idx, L = Array.from({ length: n }, () => new Set<number>());
    for (let t = 0; t < I.length; t += 3) { const a = I[t]!, b = I[t + 1]!, c = I[t + 2]!; L[a]!.add(b).add(c); L[b]!.add(a).add(c); L[c]!.add(a).add(b); }
    const O = new Uint32Array(n + 1);
    for (let i = 0; i < n; i++) O[i + 1] = O[i]! + L[i]!.size;
    const J = new Uint32Array(O[n]!);
    for (let i = 0; i < n; i++) J.set(Array.from(L[i]!), O[i]!);
    nb = { O, J, T: new Float32Array(n * 3) };
    NB.set(B, nb);
  }
  const { O, J, T } = nb;
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < n; i++) {
      let x = N[i * 3]!, y = N[i * 3 + 1]!, z = N[i * 3 + 2]!;
      for (let q = O[i]!; q < O[i + 1]!; q++) { const j = J[q]! * 3; x += N[j]! * 0.5; y += N[j + 1]! * 0.5; z += N[j + 2]! * 0.5; }
      const l = Math.hypot(x, y, z) || 1;
      T[i * 3] = x / l; T[i * 3 + 1] = y / l; T[i * 3 + 2] = z / l;
    }
    N.set(T);
  }
}

// ───────────────────────────── 3 · the closed hand ─────────────────────────────

/** The prototype's `HAND`: fingertips 1.7 cm apart centre to centre, the curl per joint (degrees), the thumb. */
export const GOWN_HAND = { space: 0.017, curl: [14, 16, 10], thumbIn: 0.7, thumbCurl: [8, 12] } as const;

const HQ = new WeakMap<GownRig, (THREE.Quaternion | null)[] | null>();

/**
 * The prototype's `handQ`: per bone, the closed hand's turn (null where it adds none), or null for a body without
 * the five fingers. Worked out once per body from the rest skeleton.
 */
export function gownHandQ(B: GownRig): (THREE.Quaternion | null)[] | null {
  if (HQ.has(B)) return HQ.get(B)!;
  const Dg = Math.PI / 180, Q: (THREE.Quaternion | null)[] = new Array(B.nb).fill(null), V3 = THREE.Vector3, P = (i: number) => B.rp[i]!;
  const find = (s: string) => B.ix[s] ?? B.name.findIndex((x) => x.replace(/\W/g, '') === s.replace(/\W/g, ''));
  for (const sd of ['L', 'R']) {
    const id = (f: number, j: number) => find(`finger${f}-${j}.${sd}`);
    if ([1, 2, 3, 4, 5].some((f) => id(f, 1) < 0 || id(f, 3) < 0)) { HQ.set(B, null); return null; }
    const v3 = new V3().subVectors(P(id(3, 3)), P(id(3, 1))).normalize(), acr = new V3().subVectors(P(id(2, 1)), P(id(5, 1))).normalize(), palm = new V3().crossVectors(v3, acr).normalize();
    if (new V3().subVectors(P(id(1, 3)), P(id(3, 1))).dot(palm) < 0) palm.negate(); // the palm faces the thumb's side
    const tip: Record<number, THREE.Vector3> = { 3: P(id(3, 3)).clone() }, add: Record<number, THREE.Quaternion> = { 3: new THREE.Quaternion() };
    for (const [f, g] of [[2, 3], [4, 3], [5, 4]] as const) {
      const base = P(id(f, 1)), v = new V3().subVectors(P(id(f, 3)), base), len = v.length(), u = v.clone().normalize();
      const d = new V3().subVectors(tip[g]!, P(id(f, 3))), dp = d.clone().sub(u.clone().multiplyScalar(d.dot(u))), th = Math.max(-0.05, (dp.length() - GOWN_HAND.space) / len);
      add[f] = new THREE.Quaternion().setFromAxisAngle(new V3().crossVectors(u, dp).normalize(), th);
      tip[f] = v.clone().applyQuaternion(add[f]!).add(base);
    }
    for (const f of [2, 3, 4, 5]) {
      // Curling about this axis sends the fingertip toward the palm.
      const v = new V3().subVectors(P(id(f, 3)), P(id(f, 1))).normalize().applyQuaternion(add[f]!), ax = new V3().crossVectors(v, palm).normalize();
      for (let j = 1; j <= 3; j++) { const c = new THREE.Quaternion().setFromAxisAngle(ax, GOWN_HAND.curl[j - 1]! * Dg); Q[id(f, j)] = j === 1 ? c.multiply(add[f]!) : c; }
    }
    // The thumb swings in along the index.
    const t1 = id(1, 1), tv = new V3().subVectors(P(id(1, 3)), P(t1)).normalize(), toI = new V3().subVectors(P(id(2, 2)), P(t1)).normalize(), tax = new V3().crossVectors(tv, toI);
    Q[t1] = new THREE.Quaternion().setFromAxisAngle(tax.clone().normalize(), Math.asin(Math.min(1, tax.length())) * GOWN_HAND.thumbIn);
    const cax = new V3().crossVectors(tv, palm).normalize();
    Q[id(1, 2)] = new THREE.Quaternion().setFromAxisAngle(cax, GOWN_HAND.thumbCurl[0] * Dg);
    Q[id(1, 3)] = new THREE.Quaternion().setFromAxisAngle(cax, GOWN_HAND.thumbCurl[1] * Dg);
  }
  HQ.set(B, Q);
  return Q;
}

// ───────────────────────────── 4 · the body's surface ─────────────────────────────

export const GOWN_SKIN_DEPTHS = ['Light 1', 'Light 2', 'Medium 1', 'Medium 2', 'Medium 3', 'Tan 1', 'Tan 2', 'Deep 1', 'Deep 2', 'Deep 3'] as const;
export const GOWN_SKIN_UNDERTONES = ['Warm', 'Neutral', 'Olive', 'Cool'] as const;
export type GownSkinUndertone = (typeof GOWN_SKIN_UNDERTONES)[number];
/** Her tone, or null for the mannequin's own neutral finish. */
export type GownSkin = { u: GownSkinUndertone; d: number } | null;

/** The prototype's `SKIN.T`: one Lab formula, 10 depths × 4 undertones. Product data (the tones themselves), not a skin. */
export const GOWN_SKIN_HEX: Record<GownSkinUndertone, readonly string[]> = {
  Warm: ['#eed2bb', '#debea2', '#ceaa8b', '#bc9775', '#aa8462', '#967351', '#836143', '#6f5137', '#5e432e', '#4d3725'],
  Neutral: ['#f0d1c0', '#e0bda8', '#d0a991', '#bf957c', '#ad8369', '#997158', '#866049', '#71503d', '#604233', '#4e3629'],
  Olive: ['#e5d5c1', '#d4c1aa', '#c3ad93', '#b19a7e', '#9f886b', '#8c765a', '#7a654b', '#67543e', '#574633', '#47392a'],
  Cool: ['#f2d0c4', '#e3bbad', '#d3a797', '#c29382', '#b08170', '#9c6f5e', '#885e50', '#744e42', '#624137', '#50352d'],
};
/** The middle of the row, where a first tap on an undertone lands (the prototype's `d: 3`). */
export const GOWN_SKIN_START_DEPTH = 3;
export const GOWN_SKIN_NEUTRAL_NAME = 'Mannequin (neutral)';
export const GOWN_SKIN_HELP = 'Not sure of your undertone? Hold the phone next to your inner wrist in daylight.';

export function gownSkinClean(sk: unknown): GownSkin {
  if (!sk || typeof sk !== 'object') return null;
  const { u, d } = sk as { u?: unknown; d?: unknown };
  return typeof u === 'string' && (GOWN_SKIN_UNDERTONES as readonly string[]).includes(u) && Number.isInteger(d) && (d as number) >= 0 && (d as number) < GOWN_SKIN_DEPTHS.length
    ? { u: u as GownSkinUndertone, d: d as number }
    : null;
}

export const gownSkinName = (sk: GownSkin): string => (sk ? `${GOWN_SKIN_DEPTHS[sk.d]} · ${sk.u}` : GOWN_SKIN_NEUTRAL_NAME);

/** What the body material wears for a tone (the prototype's `skinSync`); null = the scene table's mannequin. */
export function gownSkinLook(sk: GownSkin): { hex: string; roughness: number; k: number; spec: number } | null {
  if (!sk) return null;
  // Deeper tones get less sheen (Deep 3 drifted 7.3 ΔE, greyed by it); a soft highlight is kept.
  return { hex: GOWN_SKIN_HEX[sk.u][sk.d]!, roughness: 0.66, k: 1, spec: 1 - 0.75 * Math.min(1, Math.max(0, (sk.d - 2) / 7)) };
}

/** The prototype's shader patch: warm shadows instead of grey, a faint edge glow; zero where the surface faces the light. */
export function gownSkinShader(sh: { uniforms: Record<string, { value: unknown }>; fragmentShader: string }, u: { skinK: { value: number }; skinSpec: { value: number } }): void {
  sh.uniforms.skinK = u.skinK;
  sh.uniforms.skinSpec = u.skinSpec;
  sh.fragmentShader = 'uniform float skinK, skinSpec;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `if (skinK > 0.0) {
    outgoingLight -= (1. - skinSpec) * (reflectedLight.directSpecular + reflectedLight.indirectSpecular);
    float lit = clamp(dot(outgoingLight, vec3(.299, .587, .114)) / max(dot(diffuseColor.rgb, vec3(.299, .587, .114)), .02), 0., 1.);
    vec3 warm = diffuseColor.rgb * vec3(1.10, .80, .70);
    outgoingLight += skinK * warm * (1. - lit) * .22;
    float edge = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.);
    outgoingLight += skinK * warm * edge * .10 * (1. - lit); }
  #include <opaque_fragment>`);
}
