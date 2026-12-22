// @ts-nocheck
/**
 * 💍 THE RING STUDIO ENGINE — the approved Ring Maker prototype (specs `ring-maker-r0`, the R4 version: the gem
 * shaders, the studio light picture, the metals and finishes, the plain hands, pavé and the set's fitting rules),
 * ported into the app for the Ring Maker (specs RING_MAKER_PLAN_2026-12-12 R2 + R3; owner 21 Dec 2026: *"make ring
 * maker and other makers live"*).
 *
 * What changed from the prototype, and only this:
 *   · the page's own panel, buttons, toasts, print sheet and test hooks are gone — the app's designer draws those
 *     (`app/_components/ring-maker/ring-designer.tsx`), and the design is `RingConfig` (lib/ring-config.ts), which IS the
 *     prototype's state shape, handed in through `show(config)`;
 *   · the floor print is the ONE maker branding (lib/maker-brand.ts), painted by the page and handed in through
 *     `setFloorPrint(canvas)`, instead of the prototype's own copy of it;
 *   · it draws on the canvas it is given, caps the pixel ratio on a phone, and takes every listener and GPU object back
 *     in `dispose()`; "See it real" hands its still back as a picture instead of opening the prototype's box.
 *
 * `// @ts-nocheck`: like `lib/cake-3d/engine.ts`, this is the verified prototype ported working-as-is; typing its loose
 * geometry helpers would risk changing what the owner approved. The public surface is typed in `./types.ts`, and the
 * engine is reached only through `./index.ts` from the lazily loaded `ring-figure-3d.tsx` (next/dynamic, ssr off).
 * 🔒 lib/ring-3d/the-3d-ring-stays-behind-the-maker-gate.test.ts
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MAKER_FLOOR_PRINT, makerFloorPrintDepth } from '@/lib/maker-brand';
import { EAR_TOP_MM as EAR_TOP, headHeightAt, headLayout, hoopRow } from '@/lib/jewel-config';

export function mountRingStudio(canvas, opts) {
const PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
let _id = 0; const uid = () => 'p' + (++_id);

/* ═══ catalogue (a sample library; in the app only what the jeweller has put in their library shows) ═══ */
/* r = length ÷ width · f = facets round the girdle · c, d = the usual weight-estimate factors (length × width × depth × c), always shown as "est." */
const SHAPES = { round: { n: 'Round', r: 1, f: 16, c: .0061, d: .61 }, oval: { n: 'Oval', r: 1.4, f: 16, c: .0062, d: .61 }, princess: { n: 'Princess', r: 1, f: 16, c: .0083, d: .70 }, cushion: { n: 'Cushion', r: 1.1, f: 16, c: .00815, d: .64 }, emerald: { n: 'Emerald', r: 1.4, f: 8, c: .0092, d: .64 }, pear: { n: 'Pear', r: 1.5, f: 18, c: .00615, d: .61 }, marquise: { n: 'Marquise', r: 2, f: 16, c: .0058, d: .61 }, radiant: { n: 'Radiant', r: 1.25, f: 16, c: .0081, d: .64 }, heart: { n: 'Heart', r: .95, f: 20, c: .0059, d: .60 } };
const SETTINGS = { prong: 'Prongs', bezel: 'Bezel', halo: 'Halo', cathedral: 'Cathedral', basket: 'Basket', three: 'Three-stone' };
const PROFILES = { flat: 'Flat', comfort: 'Comfort-fit', dshape: 'D-shape', knife: 'Knife-edge' };
const ROWS = { none: 'None', pave: 'Pavé', channel: 'Channel', half: 'Half-eternity', full: 'Eternity' };
const HEIGHTS = { low: .3, medium: 1.5, high: 2.7 }, HEIGHT_N = { low: 'Low', medium: 'Medium', high: 'High' };
const METALS = { yellow: { n: 'Yellow gold', c: '#e6bd68', f0: [1, .67, .24] }, white: { n: 'White gold', c: '#e4e3df', f0: [.77, .775, .785] }, rose: { n: 'Rose gold', c: '#e2a78f', f0: [.93, .57, .47] }, two: { n: 'Two-tone', c: '#e6bd68', f0: [1, .67, .24] } };   /* f0: how much of each colour the polished alloy reflects (18k yellow, rhodium-plated white, 18k rose), linear. White gold is rhodium-plated: it reflects about three quarters of the light, evenly (at .6 it read gunmetal — R4 review). */
const FINISHES = { polished: 'Polished', brushed: 'Brushed', hammered: 'Hammered', milgrain: 'Milgrain edge' };
const GEMS = { diamond: { n: 'Diamond', c: '#ffffff' }, sapphire: { n: 'Sapphire', c: '#3d63d8' }, emerald: { n: 'Emerald', c: '#2fae72' }, ruby: { n: 'Ruby', c: '#e0364f' } };
const TONES = ['#f6dcc8', '#edc7a6', '#d9a77f', '#c08a62', '#96633f', '#5f3d28'];
const LIMIT = { W: 11, L: 13, W3: 8 };   /* sample limits for "a stone bigger than its setting allows" */
const DRAWN = { a: 54, b: 62 };          /* mm round the inside, used only to DRAW a ring whose size is "Not sure yet" */

/* the design (lib/ring-config.ts RingConfig: the prototype's own state shape) and what the page is looking at */
let S = opts.config;
/* 💎 V2: the design may be another piece (earrings — lib/jewel-config.ts JewelConfig, which carries a `kind`); a ring
   set's config carries none. Everything ring-only below asks `ringSet()` first. */
const ringSet = () => !S.kind || S.kind === 'ring';
const UI = { sel: S.pieces ? S.pieces[0].id : null, view: 'front', who: 'a', alone: false, spin: false, cam: null };
const piece = id => S.pieces?.find(p => p.id === id), sel = () => piece(UI.sel) || S.pieces?.[0];
const stackOf = w => (S.pieces || []).filter(p => p.w === w), wearers = () => ['a', 'b'].filter(w => stackOf(w).length);
const circOf = w => S.who?.[w]?.size || DRAWN[w];
const nameOf = p => p.role === 'eng' ? 'Engagement ring' : p.role === 'enhancer' ? 'Enhancer' : p.pos === 'above' ? 'Band above' : p.pos === 'below' ? 'Band below' : (p.w === 'b' ? 'Partner 2\u2019s band' : 'Partner 1\u2019s band');
const metalOf = p => p.metal || S.metal, finishOf = p => p.finish || S.finish;
const stoneDims = p => { const L = p.stone, W = L / SHAPES[p.shape].r; return { L, W, ct: L * W * W * SHAPES[p.shape].d * SHAPES[p.shape].c }; };

/* ═══ outlines: every stone shape as one closed curve seen from above (x across the finger, z along it) ═══ */
function rawOutline(shape, L, W) {
  const P = [], M = 240, a_ = W / 2, b = L / 2;
  const sup = p => { for (let i = 0; i < M; i++) { const a = i / M * TAU, s = Math.sin(a), c = Math.cos(a); P.push([Math.sign(s) * Math.pow(Math.abs(s), 2 / p), Math.sign(c) * Math.pow(Math.abs(c), 2 / p)]); } };
  if (shape === 'round' || shape === 'oval') sup(2);
  else if (shape === 'cushion') sup(3.6);
  else if (shape === 'princess') sup(18);
  else if (shape === 'emerald' || shape === 'radiant') { const c = W * (shape === 'emerald' ? .2 : .13); P.push([0, b], [a_ - c, b], [a_, b - c], [a_, -b + c], [a_ - c, -b], [-a_ + c, -b], [-a_, -b + c], [-a_, b - c], [-a_ + c, b]); }
  else if (shape === 'marquise') { const rho = (b * b + a_ * a_) / (2 * a_); for (let i = 0; i <= M / 2; i++) { const z = b * Math.cos(i / (M / 2) * PI); P.push([Math.sqrt(Math.max(0, rho * rho - z * z)) - (rho - a_), z]); } for (let i = 1; i < M / 2; i++) { const z = -b * Math.cos(i / (M / 2) * PI); P.push([-(Math.sqrt(Math.max(0, rho * rho - z * z)) - (rho - a_)), z]); } }
  else if (shape === 'pear') { for (let i = 0; i < M; i++) { const a = i / M * TAU; P.push([Math.sin(a) * Math.pow(Math.sin(a / 2), 1.3), Math.cos(a)]); } }
  else { for (let i = 0; i < M; i++) { const a = i / M * TAU; P.push([16 * Math.pow(Math.sin(a), 3), 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)]); } }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  for (const p of P) { p[0] = (p[0] - (x0 + x1) / 2) / (x1 - x0) * W; p[1] = (p[1] - (z0 + z1) / 2) / (z1 - z0) * L; }
  let A = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; A += P[i][0] * q[1] - q[0] * P[i][1]; }
  if (A < 0) { P.reverse(); P.unshift(P.pop()); }
  return P;
}
function resample(P, n) { const len = [0]; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; len.push(len[i] + Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); } const T = len[P.length], out = []; let k = 0;
  for (let i = 0; i < n; i++) { const d = i / n * T; while (len[k + 1] < d) k++; const t = (d - len[k]) / Math.max(1e-9, len[k + 1] - len[k]), q = P[(k + 1) % P.length]; out.push([lerp(P[k][0], q[0], t), lerp(P[k][1], q[1], t)]); } return out; }
const outlinePts = (shape, L, W, n) => resample(rawOutline(shape, L, W), n);
function normals(P) { const n = P.length, N = []; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; N.push([dz / l, -dx / l]); } let s = 0; for (let i = 0; i < n; i++) s += P[i][0] * N[i][0] + P[i][1] * N[i][1]; if (s < 0) for (const v of N) { v[0] = -v[0]; v[1] = -v[1]; } return N; }
const offset = (P, d) => { const N = normals(P); return P.map((p, i) => [p[0] + N[i][0] * d, p[1] + N[i][1] * d]); };
const perim = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
/* how far a closed outline reaches along the finger (side s = +1 towards the fingertip, −1 towards the hand) at a given x */
function polyExt(P, x, s) { let m = -1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) { const t = (x - a[0]) / (b[0] - a[0]); m = Math.max(m, s * (a[1] + (b[1] - a[1]) * t)); } } return m; }

/* ═══ gems: real cuts. A stone is the space inside its flat facets, so every cut is written as a list of planes
   (table, bezels, stars, upper and lower girdle halves, pavilion mains, girdle) at the trade's proportions. The mesh is
   cut from those planes, and the gem material follows light through the very same planes. All cuts are made once at
   width 1 and scaled. ═══ */
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function plane3(a, b, c, I) { let n = crs([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); const l = Math.hypot(...n); if (l < 1e-10) return null; n = n.map(v => v / l); let d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
  if (n[0] * I[0] + n[1] * I[1] + n[2] * I[2] > d) { n = n.map(v => -v); d = -d; } const pl = [n[0], n[1], n[2], d]; pl.cx = (a[0] + b[0] + c[0]) / 3; return pl; }
/* where two facets meet, at a given height */
function ridgeAt(p, q, y, fb, c, k) { const e = p[3] - p[1] * y, f = q[3] - q[1] * y, det = p[0] * q[2] - p[2] * q[0], safe = [c[0] + (fb[0] - c[0]) * k, y, c[1] + (fb[2] - c[1]) * k]; if (k < 0 || Math.abs(det) < 1e-6) { if (k < 0) { const q = -k; safe[0] = c[0] + (fb[0] - c[0]) * q; safe[2] = c[1] + (fb[2] - c[1]) * q; } return safe; }
  const x = (e * q[2] - p[2] * f) / det, z = (p[0] * f - e * q[0]) / det, mx = fb[0] - c[0], mz = fb[2] - c[1], t = ((x - c[0]) * mx + (z - c[1]) * mz) / (mx * mx + mz * mz); return t > .97 || t < .05 || Math.abs((x - c[0]) * mz - (z - c[1]) * mx) / (mx * mx + mz * mz) > .3 ? safe : [x, y, z]; }
function polarPt(P, c, th) { const dx = Math.sin(th), dz = Math.cos(th); let bt = -1, best = [c[0], c[1]];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - c[0]) * ez - (a[1] - c[1]) * ex) / den, s = ((a[0] - c[0]) * dz - (a[1] - c[1]) * dx) / den; if (t > bt && s >= -1e-9 && s <= 1 + 1e-9) { bt = t; best = [c[0] + dx * t, c[1] + dz * t]; } } return best; }
function hull2(P) { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); } for (const q of p.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); }
const girdlePlanes = (poly, I, keep) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5) continue; const pl = plane3([a[0], 0, a[1]], [b[0], 0, b[1]], [a[0], 1, a[1]], I); if (pl && (!keep || keep(a, b))) out.push(pl); } return out; };
/* the brilliant family: G = where each bezel and pavilion main meets the girdle, M = the points between them */
function brilliant(o) { const { G, M, tan, c, tf, hc, pd, g, sf = .68, lf = .79 } = o, N = G.length, I = [c[0], 0, c[1]], pls = [[0, 1, 0, g + hc]], add = p => { if (p) pls.push(p); };
  const T = G.map(p => [c[0] + (p[0] - c[0]) * tf, g + hc, c[1] + (p[1] - c[1]) * tf]), Y = (P, y) => P.map(p => [p[0], y, p[1]]), Gt = Y(G, g), Mt = Y(M, g), Gb = Y(G, -g), Mb = Y(M, -g), C = [c[0], -g - pd, c[1]];
  const bez = G.map((p, k) => plane3(T[k], Gt[k], [Gt[k][0] + tan[k][0], g, Gt[k][2] + tan[k][1]], I)), main = G.map((p, k) => o.mains ? o.mains[k] : plane3(C, Gb[k], [Gb[k][0] + tan[k][0], -g, Gb[k][2] + tan[k][1]], I));
  bez.forEach(add); if (!o.mains) main.forEach(add);
  for (let k = 0; k < N; k++) { const j = (k + 1) % N, S = ridgeAt(bez[k], bez[j], g + hc * sf, Mt[k], c, o.sk ? o.sk(k) : .8); add(plane3(T[k], T[j], S, I)); add(plane3(Gt[k], Mt[k], S, I)); add(plane3(Mt[k], Gt[j], S, I));
    if (!o.mains) { const Lp = ridgeAt(main[k], main[j], -g - pd * lf, Mb[k], c, o.lk ? -o.lk(k) : .3); add(plane3(Gb[k], Mb[k], Lp, I)); add(plane3(Mb[k], Gb[j], Lp, I)); } }
  return pls; }
/* a plane with a set compass direction that passes through two points (the princess cut's chevrons) */
function planeAz(az, K, A) { const hx = Math.sin(az), hz = Math.cos(az), e = Math.atan2(hx * (K[0] - A[0]) + hz * (K[2] - A[2]), K[1] - A[1]), n = [hx * Math.cos(e), -Math.sin(e), hz * Math.cos(e)]; return [n[0], n[1], n[2], n[0] * K[0] + n[1] * K[1] + n[2] * K[2]]; }
/* the step-cut family: rows of long facets parallel to the girdle */
function stepCut(poly, crown, pav, g) { const pls = [], I = [0, 0, 0], n = poly.length; let hc = 0, pd = 0;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz); nx /= l; nz /= l; let d = nx * a[0] + nz * a[1]; if (d < 0) { nx = -nx; nz = -nz; d = -d; }
    pls.push([nx, 0, nz, d]); let y = g, ins = 0; for (const [di, ang] of crown) { const sl = Math.tan(ang * D2R), q = Math.hypot(1, 1 / sl); pls.push([nx / q, 1 / sl / q, nz / q, (d - ins + y / sl) / q]); y += di * sl; ins += di; } hc = y - g;
    y = -g; ins = 0; for (const [di, ang] of pav) { const sl = Math.tan(ang * D2R), q = Math.hypot(1, 1 / sl); pls.push([nx / q, -1 / sl / q, nz / q, (d - ins - y / sl) / q]); y -= di * sl; ins += di; } pd = -g - y; }
  pls.push([0, 1, 0, g + hc]); return { pls, hc, pd }; }
function polyFromPlanes(pls, size) { const out = [], S = size * 8;
  const clip = (poly, pl) => { const o = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], da = pl[0] * A[0] + pl[1] * A[1] + pl[2] * A[2] - pl[3], db = pl[0] * B[0] + pl[1] * B[1] + pl[2] * B[2] - pl[3];
    if (da <= 1e-9) o.push(A); if ((da < -1e-9 && db > 1e-9) || (da > 1e-9 && db < -1e-9)) { const t = da / (da - db); o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); } } return o; };
  for (let i = 0; i < pls.length; i++) { const n = pls[i]; let u = crs(n, Math.abs(n[0]) < .8 ? [1, 0, 0] : [0, 0, 1]); const ul = Math.hypot(...u); u = u.map(v => v / ul); const v = crs(n, u), c = [n[0] * n[3], n[1] * n[3], n[2] * n[3]];
    let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + S * (a * u[0] + b * v[0]), c[1] + S * (a * u[1] + b * v[1]), c[2] + S * (a * u[2] + b * v[2])]);
    for (let j = 0; j < pls.length && poly.length > 2; j++) if (j !== i) poly = clip(poly, pls[j]);
    if (poly.length < 3) continue; let ar = 0; for (let k = 1; k + 1 < poly.length; k++) ar += Math.hypot(...crs([poly[k][0] - poly[0][0], poly[k][1] - poly[0][1], poly[k][2] - poly[0][2]], [poly[k + 1][0] - poly[0][0], poly[k + 1][1] - poly[0][1], poly[k + 1][2] - poly[0][2]]));
    if (ar > 2e-5 * size * size) out.push({ pl: n, poly }); }
  return out; }
const CUTS = new Map();
/* one cut at width 1 and length r: its mesh, its planes for the gem material, its crown height and pavilion depth */
function cutOf(shape, r = SHAPES[shape]?.r || 1) { const key = shape + '|' + r.toFixed(3); if (CUTS.has(key)) return CUTS.get(key);
  const W = 1, L = r, g = .012; let pls, hc = .148, pd = .431, mirror = false;
  const polar = (shp, c, o = {}) => { const P = rawOutline(shp, L, W), ang = a => Math.atan2(Math.sin(a * D2R) * W, Math.cos(a * D2R) * L), at = a => polarPt(P, c, ang(a)), N = o.N || 8, st = 360 / N, G = [], M = [], tan = [];
    for (let k = 0; k < N; k++) { const a = k * st + (o.a0 || 0); G.push(at(a)); M.push(at(a + st / 2)); const p = at(a - 3), q = at(a + 3); tan.push([q[0] - p[0], q[1] - p[1]]); }
    const gp = []; for (let k = 0; k < (o.gn || 32); k++) gp.push(at(k * 360 / (o.gn || 32) + (o.a0 || 0))); return { G, M, tan, c, gird: hull2(gp) }; };
  if (shape === 'emerald' || shape === 'carre') { const poly = shape === 'carre' ? [[.5, .5], [.5, -.5], [-.5, -.5], [-.5, .5]] : rawOutline('emerald', L, W).slice(1); const s = stepCut(poly, [[.06, 46], [.07, 36], [.07, 25]], shape === 'carre' ? [[.2, 48], [.3, 40]] : [[.19, 51], [.17, 42], [.14, 33]], g); pls = s.pls; hc = s.hc; pd = s.pd; }
  else if (shape === 'melee' && false) { /* small stones: the single cut (a table, 8 bezels, 8 pavilion mains), as the trade cuts melee */
    pls = [[0, 1, 0, g + .15]]; for (let k = 0; k < 8; k++) { const a = k * 45 * D2R, sn = Math.sin(a), cs = Math.cos(a), P = [.5 * sn, 0, .5 * cs], t = [cs, 0, -sn], I = [0, 0, 0]; pls.push(plane3([.29 * sn, g + .15, .29 * cs], [P[0], g, P[2]], [P[0] + t[0], g, P[2] + t[2]], I), plane3([0, -g - .42, 0], [P[0], -g, P[2]], [P[0] + t[0], -g, P[2] + t[2]], I)); }
    pls.push(...girdlePlanes(Array.from({ length: 16 }, (_, k) => [.5 * Math.sin((k + .5) * TAU / 16), .5 * Math.cos((k + .5) * TAU / 16)]), [0, 0, 0])); pd = .42; hc = .15; }
  else if (shape === 'heart') { mirror = true; const P = rawOutline('heart', L, W), PH = hull2(P.filter(p => p[0] >= 0).map(p => [Math.max(0, p[0]), p[1]])), c = [0, .04 * L], tipP = P.reduce((m, p) => p[1] < m[1] ? p : m), cleftP = P.reduce((m, p) => p[1] > 0 && Math.abs(p[0]) < Math.abs(m[0]) ? p : m, [9, 0]), at = a => { if (a === 180) return [0, tipP[1]]; if (a === 0) return [0, cleftP[1]]; const q = polarPt(PH, c, a * D2R); return [Math.max(0, q[0]), q[1]]; }, mir = p => [-p[0], p[1]], AG = [180, 154, 126, 98, 68, 38, 14], AM = [167, 140, 112, 83, 53, 26, 0], NH = AG.length - 1;
    const tg = a => { if (a === 180) return [1, 0]; const p = at(a - 3), q = at(a + 3), G0 = at(a), tx = q[0] - p[0], tz = q[1] - p[1], tl = Math.hypot(tx, tz), rx = G0[0] - c[0], rz = G0[1] - c[1], rl = Math.hypot(rx, rz); /* half the outline's run, half square to the centre: the long sides by the tip get several bezels, as a cutter gives them, not one flat sheet */ return [tx / tl * .5 + rz / rl * .5, tz / tl * .5 - rx / rl * .5]; }, mt = t => [-t[0], t[1]], Gh = AG.map(at), Mh = AM.map(at), Th = AG.map(tg); Mh[NH][0] = 0;
    const G = [...Gh, ...Gh.slice(1).reverse().map(mir)], M = [...Mh, ...Mh.slice(0, NH).reverse().map(mir)], tan = [...Th, ...Th.slice(1).reverse().map(mt)];
    const gp = hull2(Array.from({ length: 46 }, (_, i) => at(i * 4)));
    pls = [[-1, 0, 0, 0], ...brilliant({ G, M, tan, c, tf: .5, hc, pd, g, sk: k => k === NH ? -.93 : -.8, lk: k => .3 }).filter(p => p.cx === undefined || (p.cx > -1e-6 && !(Math.abs(p.cx) < 1e-6 && p[2] > 0))), ...girdlePlanes(gp, [.1, 0, 0], (a, b) => a[0] + b[0] > 1e-6)]; }
  else if (shape === 'princess') { hc = .13; pd = .45; const o = polar('princess', [0, 0]), C = [0, -g - pd, 0], mains = [];
    for (let s = 0; s < 4; s++) { const az = s * PI / 2, mid = [.5 * Math.sin(az), -g, .5 * Math.cos(az)]; mains.push(planeAz(az, mid, [0, -g - pd * 1.32, 0]));
      for (const sg of [-1, 1]) { const ka = az + sg * PI / 4, K = [.5 * Math.SQRT2 * Math.sin(ka) * .985, -g, .5 * Math.SQRT2 * Math.cos(ka) * .985]; mains.push(planeAz(az + sg * 38 * D2R, K, C), planeAz(az + sg * 20 * D2R, K, [0, -g - pd * 1.12, 0])); } }
    pls = [...brilliant({ ...o, tf: .66, hc, pd, g, sf: .6, mains }), ...mains, ...girdlePlanes(o.gird, [0, 0, 0])]; }
  else { const c = shape === 'pear' ? [0, -.07 * L] : [0, 0], o = polar(shape === 'melee' ? 'round' : shape, c, shape === 'round' || shape === 'melee' ? {} : shape === 'radiant' ? { gn: 32, N: 16, a0: 11.25 } : shape === 'cushion' ? { gn: 40, N: 16, a0: 11.25 } : { gn: 32 });   /* the square brilliants carry more, smaller facets, as a modern cushion or radiant does */ if (shape === 'cushion' || shape === 'radiant') { hc = .14; pd = .45; }
    if (shape === 'cushion') { /* a modern "crushed ice" cushion: no long pavilion mains, but four tiers of small facets that
         bulge gently (steeper at the girdle, flatter at the culet) and are turned half a step from tier to tier, so the face
         breaks into a fine mosaic of small flashes instead of a few broad mirrors */
      const ro = rawOutline('cushion', L, W), rho = f => 1 - (.78 * f + .22 * f * f), drho = f => -(.78 + .44 * f), pav = [];
      [[0, 16, 0], [.26, 16, .5], [.5, 16, 0], [.72, 16, .5], [.88, 8, .25]].forEach(([f, n, off]) => { for (let k = 0; k < n; k++) { const az = (k + off) / n * TAU, Pg = polarPt(ro, c, az), y = -g - pd * f, K = [Pg[0] * rho(f), y, Pg[1] * rho(f)], A = [K[0] + Pg[0] * drho(f) * .1, y - pd * .1, K[2] + Pg[1] * drho(f) * .1],
        p1 = polarPt(ro, c, az - .05), p2 = polarPt(ro, c, az + .05), tx = p2[0] - p1[0], tz = p2[1] - p1[1], sg = (tz * (Pg[0] - c[0]) - tx * (Pg[1] - c[1])) >= 0 ? 1 : -1;   /* face the facet square to the outline, not to the centre, so the long sides of an elongated cushion stay true */
        pav.push(planeAz(Math.atan2(sg * tz, -sg * tx), K, A)); } });
      pls = [...brilliant({ ...o, tf: .56, hc, pd, g, sf: .62, mains: pav }), ...pav, ...girdlePlanes(o.gird, [c[0], 0, c[1]])]; }
    else pls = [...brilliant({ ...o, tf: shape === 'round' || shape === 'melee' ? .57 : .6, hc, pd, g, ...(shape === 'radiant' ? { lf: .9 } : {}) }), ...girdlePlanes(o.gird, [c[0], 0, c[1]])];
    if (shape === 'radiant') { /* a radiant's pavilion is cut in many small, broken facets (the "crushed" look), not a few long mains: a second ring of chevrons halfway down */
      const C2 = [c[0], -g - pd * 1.06, c[1]], ro = rawOutline('radiant', L, W); for (let k = 0; k < 16; k++) { const az = (k + .5) / 16 * TAU, p = polarPt(ro, c, az), K = [p[0] * .62, -g - pd * .42, p[1] * .62]; pls.push(planeAz(az + .12, K, C2), planeAz(az - .12, K, C2)); const a2 = k / 16 * TAU, p2 = polarPt(ro, c, a2), K2 = [p2[0] * .4, -g - pd * .66, p2[1] * .4]; pls.push(planeAz(a2 + .2, K2, C2), planeAz(a2 - .2, K2, C2)); } } }
  pls = pls.filter(Boolean); const faces = polyFromPlanes(pls, Math.max(L, W)), pos = [], nor = [];
  const tri = (a, b, c, n) => { pos.push(...a, ...b, ...c); for (let q = 0; q < 3; q++) nor.push(n[0], n[1], n[2]); };
  for (const f of faces) { if (mirror && f.pl === pls[0]) continue; const n = f.pl; for (let k = 1; k + 1 < f.poly.length; k++) { tri(f.poly[0], f.poly[k], f.poly[k + 1], n); if (mirror) { const m = p => [-p[0], p[1], p[2]]; tri(m(f.poly[0]), m(f.poly[k + 1]), m(f.poly[k]), [-n[0], n[1], n[2]]); } } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.userData.keep = true;
  const used = faces.map(f => f.pl), NP = used.length, arr = []; for (let i = 0; i < NP; i++) { const p = used[i] || [0, 1, 0, 1e6]; arr.push(new THREE.Vector4(p[0], p[1], p[2], p[3])); }
  const cut = { geo, planes: arr, NP, mirror, cH: hc, pH: pd, facets: faces.length * (mirror ? 2 : 1) - (mirror ? 2 : 0), key }; CUTS.set(key, cut); return cut; }
/* the old callers ask only for the heights */
function gemGeos(shape, L, W) { const c = cutOf(shape, L / W); return { cH: c.cH * W, pH: c.pH * W }; }

/* ═══ the 3D stage ═══ */
const stage = canvas, PRCAP = opts.phone ? 1.5 : 2, renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: opts.phone ? 'low-power' : 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PRCAP)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.setClearColor(0xf0efed, 1);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 2000); camera.position.set(0, 60, -30);
const controls = new OrbitControls(camera, renderer.domElement); controls.enablePan = false; controls.minPolarAngle = .05; controls.maxPolarAngle = PI * .62; controls.autoRotateSpeed = 3;
/* The house phone rule: no extra lights, no post-processing. The rig is the earlier makers' own (sky light + one key); all the
   metal shine comes from ONE reflection picture, made here in code and baked once. */
scene.add(new THREE.HemisphereLight(0xffffff, 0xb5ada1, 1.1)); { const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-40, 90, -50); scene.add(key); }
const canvasTex = (w, h, paint, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); Object.assign(t, o); return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
{ /* the studio, as a jeweller lights a ring: a dark room with long soft boxes at the sides, one broad box overhead, black
     cards between them and a white sweep underneath. Written as a high-range picture (a box is many times brighter than
     the room), so polished metal shows long clean highlights beside dark reflections, not a uniform grey. A picture, not a light. */
  const W = 1024, H = 512, F = new Float32Array(W * H * 4), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const boxes = [ /* az centre, az half-width, el from, el to, brightness, softness (deg) */
    [0, 180, 62, 90, 1.7, 14], [38, 7, -4, 52, 4.2, 3.5], [142, 9, -4, 52, 3.6, 4], [222, 6, 4, 48, 3.2, 3], [318, 8, -4, 52, 4, 3.5], [90, 22, 24, 40, .9, 6], [270, 18, 18, 34, .8, 6]];
  const cards = [[90, 30, -8, 22], [270, 34, -8, 50], [180, 14, -6, 44], [0, 12, -6, 40]];
  for (let y = 0; y < H; y++) { const el = 90 - (y + .5) / H * 180;
    for (let x = 0; x < W; x++) { const az = (x + .5) / W * 360; let v = el > 8 ? .03 + .045 * sst(8, 70, el) : el > -8 ? .008 : .4 - .2 * sst(-14, -90, el) - .3 * (1 - sst(-8, -16, el));   /* dim room · a dark horizon line · the white sweep */
      for (const [ac, aw, e0, e1, I, sf] of cards) { let da = Math.abs(az - ac); da = Math.min(da, 360 - da); v *= 1 - .97 * (1 - sst(aw - 2, aw + 2, da)) * sst(e0 - 2, e0 + 2, el) * (1 - sst(e1 - 2, e1 + 2, el)); }
      let r = v, g = v, b = v;
      for (const [ac, aw, e0, e1, I, sf] of boxes) { let da = Math.abs(az - ac); da = Math.min(da, 360 - da); const k = (1 - sst(aw - sf, aw + sf * .4, da)) * sst(e0 - sf, e0 + sf * .4, el) * (1 - sst(e1 - sf * .4, e1 + sf, el)); if (k <= 0) continue;
        const core = .75 + .25 * Math.cos(Math.min(1, da / (aw + 1e-3)) * PI / 2); r += I * k * core; g += I * k * core * .985; b += I * k * core * .96; }
      const i = (y * W + x) * 4; F[i] = r; F[i + 1] = g; F[i + 2] = b; F[i + 3] = 1; } }
  const hf = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(F[i]);
  const eq = new THREE.DataTexture(hf, W, H, THREE.RGBAFormat, THREE.HalfFloatType); eq.mapping = THREE.EquirectangularReflectionMapping; eq.colorSpace = THREE.LinearSRGBColorSpace; eq.magFilter = eq.minFilter = THREE.LinearFilter; eq.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(eq).texture; eq.dispose(); pm.dispose();
}
const brushTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const v = 60 + (rnd() * 140 | 0); g.strokeStyle = `rgba(${v},${v},${v},${.25 + rnd() * .4})`; g.lineWidth = .5 + rnd() * .9; const y = rnd() * h, x = rnd() * w, l = 60 + rnd() * 380; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (rnd() - .5) * 1.2); g.moveTo(x - w, y); g.lineTo(x + l - w, y); g.stroke(); } }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
const brushRough = canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < h; y++) { const v = 150 + (rnd() * 105 | 0); g.fillStyle = `rgb(0,${v},0)`; g.fillRect(0, y, w, 1); } }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
const hammerTex = (() => { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), H = new Float32Array(n * n), cs = []; for (let i = 0; i < 58; i++) cs.push([rnd() * n, rnd() * n, 26 + rnd() * 22]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let m = 1e9; for (const q of cs) { let dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const v = (dx * dx + dy * dy) / (q[2] * q[2]); if (v < m) m = v; } H[y * n + x] = Math.min(m, 1.2) * 7; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const hx = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], hy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x], l = Math.hypot(hx, hy, 2), i = (y * n + x) * 4; im.data[i] = 127.5 - hx / l * 127.5; im.data[i + 1] = 127.5 - hy / l * 127.5; im.data[i + 2] = 2 / l * 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const mats = new Map();
/* the gem's light picture: what a stone "sees" round it. Soft bright panels overhead, small hard lamps (they make the
   fire), dark gaps between them (they make the contrast). A picture, not a light. */
const paintGemEnv = c => (g, w, h) => {
  /* Laid out as the shader reads it: the top row is straight up, the middle row the horizon (below it the stone sees its
     own setting, so that half is barely used). A dark room, large soft boxes with dark cards between them, one broad
     overhead panel and a few small hard lamps. The dark is what gives a diamond its black-and-white pattern; the lamps
     give the fire; the boxes' soft edges keep the fire to flecks rather than rainbows along every facet edge. */
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c ? '#4a4b50' : '#36373b'); gr.addColorStop(.22, c ? '#2e2f33' : '#202124'); gr.addColorStop(.44, '#0d0d0e'); gr.addColorStop(.5, '#060606'); gr.addColorStop(.6, '#2a2a2a'); gr.addColorStop(1, '#3a3a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, wrap = f => { f(0); f(-w); f(w); };
  const soft = (x, y, ww, hh, hi, lo, edge) => wrap(ox => { const gg = g.createLinearGradient(x + ox, 0, x + ox + ww, 0); gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(edge, lo); gg.addColorStop(.5, hi); gg.addColorStop(1 - edge, lo); gg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gg;
    g.save(); g.beginPath(); g.roundRect ? g.roundRect(x + ox, y, ww, hh, Math.min(ww, hh) * .18) : g.rect(x + ox, y, ww, hh); g.clip(); g.fillRect(x + ox, y, ww, hh); const vg = g.createLinearGradient(0, y, 0, y + hh); vg.addColorStop(0, 'rgba(0,0,0,.35)'); vg.addColorStop(.18, 'rgba(0,0,0,0)'); vg.addColorStop(.82, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = vg; g.fillRect(x + ox, y, ww, hh); g.restore(); });
  /* the overhead panel (what the table mirrors) and the ring of tall strip boxes round the stone */
  soft(-20, 0, w + 40, c ? 34 : 26, c ? '#a8a9ae' : '#a4a5aa', c ? '#7a7b80' : '#7c7d82', .0);
  const nS = c ? 9 : 7; for (let i = 0; i < nS; i++) { const x = (i + .15 + r() * .3) / nS * w, ww = (c ? 62 : 44) + r() * (c ? 46 : 30), y0 = 46 + r() * 30, hh = (c ? 150 : 120) + r() * 60; soft(x, y0, ww, hh, c ? '#f4f4f6' : '#ffffff', c ? '#8e8f94' : '#8c8d92', c ? .22 : .28); }
  /* lower, smaller boxes near the horizon: they light the pavilion through the crown at a steep angle */
  for (let i = 0; i < (c ? 10 : 8); i++) soft(r() * w, 168 + r() * 50, 34 + r() * 40, 16 + r() * 26, c ? '#e2e3e6' : '#f0f0f0', '#8e8f94', .2);
  /* for a coloured stone, rings of light at a few heights all round: each tier of a step cut's pavilion mirrors a different
     ring, so the table shows the nested bright-and-dark frames (the "hall of mirrors") an emerald cut is known for */
  if (c) for (const [y0, hh, hi] of [[64, 9, '#e8e8ea'], [104, 12, '#d6d7da'], [142, 8, '#f2f2f2'], [196, 10, '#c4c5c8']]) { g.fillStyle = hi; g.fillRect(0, y0, w, hh); g.fillStyle = '#0a0a0b'; g.fillRect(0, y0 + hh, w, 7); }
  /* black cards: sharp-edged dark slots that cut the boxes, so big facets break into light and dark */
  g.fillStyle = '#050506'; for (let i = 0; i < (c ? 10 : 16); i++) wrap(ox => g.fillRect(r() * w + ox, 30 + r() * 150, 6 + r() * 18, 40 + r() * 120));
  /* small hard lamps: each one a fleck of fire when the stone turns */
  g.fillStyle = '#ffffff'; for (let i = 0; i < (c ? 12 : 44); i++) { const x = r() * w, y = 20 + r() * 200, q = 1.6 + r() * 2.6; wrap(ox => { g.beginPath(); g.arc(x + ox, y, q, 0, TAU); g.fill(); }); }
  for (let i = 0; i < 6; i++) soft(r() * w, 272 + r() * 40, 30 + r() * 60, 8 + r() * 14, '#8a8986', '#5a5957', .2);   /* the bench round the stone: dim */
}, envOpt = { colorSpace: THREE.NoColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping };
const gemEnv = canvasTex(1024, 512, paintGemEnv(false), envOpt), gemEnvC = canvasTex(1024, 512, paintGemEnv(true), envOpt);   /* the second: the broader, softer light a jeweller uses to show a coloured stone's colour */
const GEM_VS = `
varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vHead; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
void main(){
  #ifdef USE_INSTANCING
  mat4 mm = modelMatrix * instanceMatrix;
  #else
  mat4 mm = modelMatrix;
  #endif
  vEye = (inverse(mm) * vec4(cameraPosition, 1.)).xyz; vP = position; vN = normal;
  float s = length(mm[0].xyz); vM0 = mm[0].xyz / s; vM1 = mm[1].xyz / s; vM2 = mm[2].xyz / s;
  vHead = normalize(cameraPosition - mm[3].xyz);
  gl_Position = projectionMatrix * viewMatrix * mm * vec4(position, 1.);
}`;
/* The gem material. For each point of a facet: mirror a little of the room off the surface, bend the rest into the stone
   (index 2.42 for diamond), then follow it from facet to facet inside the stone's own planes. At every facet it either
   reflects fully (past the critical angle) or part of it leaves, bent by a slightly different amount for red, green and
   blue: that split is the fire. Coloured stones soak up light along the way. A material, not post-processing. */
const GEM_FS = `
uniform vec4 uPl[NP]; uniform sampler2D uEnv; uniform vec3 uMetal; uniform vec3 uIor; uniform vec3 uAbs; uniform float uMirror; uniform float uExpo; uniform float uSpin; uniform int uNB; uniform int uFire;
uniform vec3 uGlow; uniform vec4 uSilk; uniform float uGam; uniform float uHdr; uniform vec4 uZone; uniform vec2 uEdge;
/* colour zoning: a sapphire (and, faintly, an emerald) grows in layers, so its colour lies in straight parallel bands of
   richer and paler colour. The bands thicken or thin the stone's colour along each run of light through it. */
float zn(vec3 q){ if (uZone.x <= 0.) return 1.; float a = dot(q, vec3(.34, .22, .91)) * uZone.y, b = sin(a * 6.2832 + 1.3 * sin(dot(q, vec3(.9, .1, -.4)) * 3.1));
  return (1. + uZone.x * (smoothstep(-.35, .55, b) * 2. - 1.)) * (1. + uZone.z * (q.y * 2. - .3)); }
varying vec3 vP; varying vec3 vN; varying vec3 vEye; varying vec3 vHead; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
vec3 gP;   /* where on (or in) the stone the light leaves: the studio is near, so a big facet sees a slightly different part of it at each point */
float gL;  /* how far the light has travelled inside the stone: the colour deepens with it */
vec3 env(vec3 q, float sx){
  q = normalize(q + gP * .35); q.x *= sx; float under = step(q.y, -.1); if (under > .5) q.y = -q.y;
  vec3 w = normalize(q.x * vM0 + q.y * vM1 + q.z * vM2);
  vec3 e = texture2D(uEnv, vec2(atan(w.z, w.x) * .15915494 + .5 + uSpin, 1. - acos(clamp(w.y, -1., 1.)) * .31830989)).rgb; e = e * e * 3.4;
  e = pow(e * .8333, vec3(1. + uHdr)) * 1.2;   /* a coloured stone is shown a harder-lit room (darker gaps, far brighter lamps): its low index lets more of the room through, and without the contrast its body goes one flat tint */
  e *= 1. - .97 * smoothstep(HC0, HC1, dot(w, vHead));   /* the camera and the person behind it: the dark that draws a brilliant's arrows */
  vec3 u = uHdr > 0. ? (.25 + 1.4 * smoothstep(.15, 1.2, e)) * mix(vec3(1.), uMetal / max(uMetal.r, max(uMetal.g, uMetal.b)), .35) : (e * uMetal * .75 + uMetal * .05);
  return mix(e, u * exp(-uAbs * 1.6), under);   /* below the girdle the stone sees its own setting, lit through the stone */
}
float fres(float c, float r0){ float k = 1. - clamp(c, 0., 1.); float k2 = k * k; return r0 + (1. - r0) * k2 * k2 * k; }
int hit(vec3 p, vec3 d, out float t){ t = 1e9; int hi = 0; for (int i = 0; i < NP; i++){ vec4 pl = uPl[i]; float dn = dot(pl.xyz, d); if (dn > 1e-4){ float ti = (pl.w - dot(pl.xyz, p)) / dn; if (ti < t){ t = ti; hi = i; } } } t = max(t, 0.); return hi; }
#if JAR
/* an emerald's garden (jardin): fine healed feathers and wisps fixed inside the stone, a little brighter where they catch
   light and a little darker at their cores, sampled along the light's first run through the stone so they sit at depth */
float hs3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hs3(i), hs3(i + vec3(1,0,0)), f.x), mix(hs3(i + vec3(0,1,0)), hs3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs3(i + vec3(0,0,1)), hs3(i + vec3(1,0,1)), f.x), mix(hs3(i + vec3(0,1,1)), hs3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec2 jard(vec3 q){ float cl = smoothstep(.3, .62, vn3(q * 2.2 + 3.1));                                  /* the inclusions gather in patches */
  float w = vn3(q * vec3(4., 9., 4.) + 7.7) + .35 * vn3(q * 17. + 2.);
  float sh = 1. - smoothstep(0., .09, abs(w - .68));                                                  /* thin wavy veils, flattened like healed fractures */
  float sp = smoothstep(.8, .92, vn3(q * 26. + 1.3)) * smoothstep(.5, .7, vn3(q * 6. + 9.));          /* tiny crystals and specks */
  return vec2(sh * cl, sp * cl); }
#endif
float path(vec3 p, vec3 d, float sx, float ior, float ab, int ch, float thr){
  float col = 0.; float r0 = (ior - 1.) / (ior + 1.); r0 *= r0;
  for (int b = 0; b < NB; b++){ if (b >= uNB) break; float t; int hi = hit(p, d, t); p += d * t; gP = p; thr *= exp(-ab * t * zn(p - d * t * .5)); gL += t;
    if (uMirror > .5 && hi == 0){ d.x = -d.x; sx = -sx; p.x = 0.; continue; }
    vec3 m = uPl[hi].xyz; vec3 o = refract(d, -m, ior);
    if (dot(o, o) > 0.){ float F = fres(dot(o, m), r0); col += thr * (1. - F) * env(o, sx)[ch]; thr *= F; }
    d = reflect(d, m); if (thr < .004) break; }
  return col + thr * .3 * env(d, sx)[ch];
}
void main(){
  vec3 p = vP; vec3 n = normalize(vN); vec3 d = normalize(vP - vEye); float sx = 1.;
  if (uMirror > .5 && p.x < 0.){ p.x = -p.x; n.x = -n.x; d.x = -d.x; sx = -1.; }
  if (dot(d, n) > 0.) n = -n;
  gP = p; gL = 0.; float r0 = (uIor.g - 1.) / (uIor.g + 1.); r0 *= r0; float F0 = fres(-dot(d, n), r0);
  /* the mirror on the crown. At a low angle Fresnel climbs and the table mirrors a whole softbox, which read as a big soft
     white sheet over the stone (R4 review): the climb is held to what a real polished crown shows, and the brightest
     panels are rolled off, so the stone's own light still shows through its table. */
  float Fs = min(F0, r0 + .16); vec3 er = env(reflect(d, n), sx); er = er / (1. + .55 * max(er.r, max(er.g, er.b)));
  vec3 col = Fs * er * (uHdr > 0. ? .5 : 1.); float L = 0.;   /* a coloured stone's room is lit harder for what passes through it; its mirror on the table is kept to the softer light */
  if (uFire == 1){
  col.r += path(p, refract(d, n, 1. / uIor.r), sx, uIor.r, uAbs.r, 0, 1. - Fs); gL = 0.;
  col.g += path(p, refract(d, n, 1. / uIor.g), sx, uIor.g, uAbs.g, 1, 1. - Fs); L = gL;
  col.b += path(p, refract(d, n, 1. / uIor.b), sx, uIor.b, uAbs.b, 2, 1. - Fs);
  } else {
  vec3 q = p; vec3 thr = vec3(1. - Fs); vec3 dd = refract(d, n, 1. / uIor.g);
  for (int b = 0; b < NB; b++){ if (b >= uNB) break; float t; int hi = hit(q, dd, t); q += dd * t; gP = q; thr *= exp(-uAbs * t * zn(q - dd * t * .5)); L += t;
    if (uMirror > .5 && hi == 0){ dd.x = -dd.x; sx = -sx; q.x = 0.; continue; }
    vec3 m = uPl[hi].xyz; vec3 o = refract(dd, -m, uIor.g);
    if (dot(o, o) > 0.){ float F = fres(dot(o, m), r0); vec3 e = env(o, sx);
      vec3 oR = refract(dd, -m, uIor.r); vec3 oB = refract(dd, -m, uIor.b); if (dot(oR, oR) > 0.) e.r = env(oR, sx).r; if (dot(oB, oB) > 0.) e.b = env(oB, sx).b;
      col += thr * (1. - F) * e; thr *= F; }
    dd = reflect(dd, m); if (max(thr.r, max(thr.g, thr.b)) < .01) break; }
  col += thr * .3 * env(dd, sx);
  }
  /* light the stone scatters inside itself (a sapphire's fine silk, an emerald's softness): a soft glow of the body colour
     that grows with the distance travelled, which turns hard black into deep velvet. A ruby also gives back some of the
     green and blue it soaks up as red: its fluorescence. */
  float sc = 1. - exp(-L * 1.2);
  col += uSilk.rgb * uSilk.a * sc * (1. - Fs);
  col.r += uGlow.r * (col.r * .6 + .04) * (1. - exp(-L * uAbs.g));   /* the glow is fed by the light the stone takes in, so it lifts the lit red, not the whole stone */
  #if JAR
  { vec3 dj = refract(d, n, 1. / uIor.g); float tj; hit(p, dj, tj); vec2 jv = vec2(0.);
    for (int k = 0; k < 6; k++) { vec2 v = jard(p + dj * tj * (float(k) + .5) / 6.); jv = max(jv, v) + v * .15; }
    vec3 lit = uSilk.rgb * (1.2 + 2.2 * smoothstep(.2, 1.2, dot(col, vec3(.33))));   /* a veil is brighter where light reaches it */
    col = mix(col, lit, clamp(jv.x, 0., 1.) * .5); col *= 1. - .5 * clamp(jv.y, 0., 1.); }
  #endif
  /* the facet junctions: where two polished faces meet, the edge catches a thread of light, so each facet reads as a crisp
     plane with a fine bright outline (in a coloured stone, a lighter window of its body colour) */
  if (uEdge.x > 0. && uFire == 1){ float m2 = 1e9; for (int i = 0; i < NP; i++){ if (uMirror > .5 && i == 0) continue; float c = abs(dot(uPl[i].xyz, n)); if (c > .9995) continue; m2 = min(m2, (uPl[i].w - dot(uPl[i].xyz, p)) / max(sqrt(1. - c * c), .08)); }   /* the distance across this face to its nearest edge */
    float e = 1. - smoothstep(uEdge.y * .35, uEdge.y + fwidth(m2) * 1.5, m2); float lum = dot(col, vec3(.3, .55, .15));
    col = mix(col, col * 1.7 + (uSilk.a > 0. ? uSilk.rgb * .5 : vec3(.12 + .5 * smoothstep(.05, .6, lum))), e * uEdge.x); }
  col = pow(max(col, 0.), vec3(uGam)) * uExpo; col = col * (1. + col * .12) / (1. + col * .45) * 1.32;
  gl_FragColor = vec4(pow(clamp(col, 0., 1.), vec3(.4545)), 1.);
}`;
/* per stone: index for red, green and blue (the spread is the stone's dispersion: diamond .044, corundum .018, beryl .014),
   how strongly each colour is soaked up per stone-width of travel (path-length absorption: light near the table has
   travelled little and is paler, light from the long paths is deep), the inner scatter, the fluorescence, and the contrast */
const GEM_OPT = {
  diamond: { ior: [2.407, 2.418, 2.452], ab: [.004, .004, .006], silk: [0, 0, 0, 0], glow: 0, gam: 1.45, expo: 4.1, hdr: 0, edge: .35 },
  sapphire: { ior: [1.762, 1.770, 1.780], ab: [6, 3.6, 1.05], silk: [.07, .1, .6, .08], glow: 0, gam: 1.3, expo: 2, hdr: 1, zone: [.6, 3.2, .2, 0], edge: .45 },        /* velvety blue: blue passes, red and most green are soaked up; long paths go nearly black */
  ruby: { ior: [1.762, 1.770, 1.780], ab: [.38, 5.8, 4.9], silk: [.45, .03, .07, .05], glow: .7, gam: 1.3, expo: 1.75, hdr: 1, zone: [.25, 2.6, .1, 0], edge: .4 },        /* red passes, a little blue (the pink-purple edge); the green it soaks up comes back as red. Green and blue are soaked up harder than before, so a short path near the table stays red, not pink (R4 review) */
  emerald: { ior: [1.574, 1.580, 1.588], ab: [4.2, 1.35, 2.3], silk: [.04, .3, .19, .22], glow: 0, gam: 1.18, expo: 1.9, hdr: .9, zone: [.2, 2.2, .1, 0], edge: .12 } };    /* beryl: lighter, softer, its garden inside. A step cut's long facets with bright edges and hard contrast read as broken glass (R4 review): the edges are a thread, the contrast softer */
const GEMU = { nb: { value: 12 }, nbS: { value: 4 }, fire: { value: 1 }, spin: { value: 0 } };   /* shared by every gem: how far to follow the light just now */   /* set for the "See it real" still: full three-colour paths and more bounces */
function gemMat(kind, cut, metalCol, small) { const k = 'gem|' + kind + '|' + cut.key + '|' + metalCol.getHexString() + '|' + (small ? 1 : 0); if (mats.has(k)) return mats.get(k);
  const o = GEM_OPT[kind], ab = new THREE.Vector3(...o.ab).multiplyScalar(small ? .8 : 1);   /* a small stone is a touch paler than a big one of the same rough */
  const m = new THREE.ShaderMaterial({ vertexShader: GEM_VS, fragmentShader: GEM_FS, defines: { NP: cut.NP, NB: small ? 4 : 12, HC0: small ? .955 : .87, HC1: small ? .985 : .95, JAR: kind === 'emerald' && !small ? 1 : 0 },
    uniforms: { uPl: { value: cut.planes }, uEnv: { value: kind === 'diamond' ? gemEnv : gemEnvC }, uMetal: { value: new THREE.Vector3(metalCol.r, metalCol.g, metalCol.b) }, uIor: { value: new THREE.Vector3(...o.ior) }, uAbs: { value: ab }, uMirror: { value: cut.mirror ? 1 : 0 }, uExpo: { value: o.expo * (small && kind === 'diamond' ? 1.15 : 1) }, uGam: { value: o.gam }, uHdr: { value: o.hdr || 0 },
      uSilk: { value: new THREE.Vector4(...o.silk) }, uZone: { value: new THREE.Vector4(...(small ? [0, 0, 0, 0] : o.zone || [0, 0, 0, 0])) }, uEdge: { value: new THREE.Vector2(small ? 0 : o.edge || 0, .0045) }, uGlow: { value: new THREE.Vector3(o.glow, 0, 0) }, uSpin: GEMU.spin, uNB: small ? GEMU.nbS : GEMU.nb, uFire: GEMU.fire } });
  mats.set(k, m); return m; }
function metalMat(metal, finish) { const k = metal + '|' + finish; if (mats.has(k)) return mats.get(k);
  /* brushed: fine lines round the band that also stretch the highlight along them, as a satin finish does.
     hammered: shallow planished dents with soft ridges where they meet, as a normal map. */
  const col = new THREE.Color().setRGB(...METALS[metal].f0, THREE.LinearSRGBColorSpace);
  const m = finish === 'brushed' ? new THREE.MeshPhysicalMaterial({ color: col, metalness: 1, roughness: .3, side: THREE.DoubleSide, anisotropy: .75, anisotropyRotation: PI / 2, bumpMap: brushTex, bumpScale: .3, roughnessMap: brushRough })
    : new THREE.MeshStandardMaterial({ color: col, metalness: 1, roughness: .055, side: THREE.DoubleSide });   /* a hair of micro-roughness: a polished ring is not a perfect mirror */
  if (finish === 'hammered') { m.roughness = .16; m.normalMap = hammerTex; m.normalScale = new THREE.Vector2(.7, .7); }
  /* rhodium is a bright, cool mirror: in the studio's dark corners white gold read gunmetal (R4 review), so it takes a
     little more of the room's light than the golds do */
  if (metal === 'white') m.envMapIntensity = 1.35;
  mats.set(k, m); return m; }
const bandMetal = p => metalOf(p) === 'two' ? 'yellow' : metalOf(p), headMetal = p => metalOf(p) === 'two' ? 'white' : metalOf(p);
const meleeCut = cutOf('melee', 1), carreCut = cutOf('carre', 1), smallRound = meleeCut.geo, smallSquare = carreCut.geo, beadGeo = new THREE.SphereGeometry(1, 10, 8);

/* ═══ metal pieces ═══ */
const outerT = (pr, t, u) => { const a = Math.abs(u); return pr === 'flat' ? t * (1 - .1 * ss(.78, 1, a)) : pr === 'knife' ? t * (.42 + .58 * (1 - Math.pow(a, 1.15))) : t * ((pr === 'comfort' ? .5 : .4) + (pr === 'comfort' ? .5 : .6) * Math.sqrt(Math.max(0, 1 - .97 * u * u))); };
const innerT = (pr, t, u) => pr === 'comfort' ? .2 * t * u * u : 0;
function profilePts(p) { const K = 16, out = []; for (let k = 0; k <= K; k++) { const u = -Math.cos(PI * k / K); out.push([u * p.width / 2, outerT(p.profile, p.thick, u)]); } for (let k = 0; k <= K; k++) { const u = Math.cos(PI * k / K); out.push([u * p.width / 2, innerT(p.profile, p.thick, u)]); } return out; }
const NTH = 180;
function weldSeams(g, cols, rows) { g.computeVertexNormals(); const nr = g.attributes.normal, avg = (a, b) => { const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); };
  for (let j = 0; j <= rows; j++) avg(j, cols * (rows + 1) + j); for (let i = 0; i <= cols; i++) avg(i * (rows + 1), i * (rows + 1) + rows); }
/* a band: the profile swept round the finger; d (if given) pushes it along the finger at each angle, which is how a band curves round a setting */
/* the shank of an engagement ring: a jeweller tapers it towards the palm (narrower, a little thinner) and lets it swell as it
   rises to the head, so the head grows out of the band instead of sitting on a plain hoop. th = 0 at the top. */
const shankK = (p, th, head) => { if (!head) return [1, 1]; const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / D2R;
  return [lerp(.76, 1, ss(160, 62, a)), 1 - .12 * ss(95, 175, a) + .3 * ss(64, 24, a) * (1 - .7 * ss(15, 4, a))]; };
/* uc (a pavé row): under each stone the setter cuts a U from the band's edge in to the stone, so the stone's side shows
   between little walls of metal. Made by sinking the outer edges of the profile in a U at each stone; the band is sampled
   finer along the row so the U keeps its round bottom. */
const UCUT = true;
function bandGeo(R, p, zc, d, s, head, uc) { const prof = profilePts(p), M = prof.length, pos = [], uv = [], idx = [], rep = Math.max(4, Math.round(TAU * R / 5)), TH = [];
  const dAt = th => { if (!d) return 0; const f = ((th / TAU * NTH) % NTH + NTH) % NTH, a = Math.floor(f), t = f - a; return lerp(d[a % NTH], d[(a + 1) % NTH], t) * s; };
  const near = th => { let b = 1e9; for (const t of uc.ths) { const x = Math.atan2(Math.sin(th - t), Math.cos(th - t)); if (Math.abs(x) < Math.abs(b)) b = x; } return b; };
  for (let i = 0; i < NTH; i++) { const th = PI + i / NTH * TAU; if (uc && Math.abs(near(th + TAU / NTH / 2)) / uc.dth < .36 + 1.2 * TAU / NTH / uc.dth) { for (let k = 0; k < 4; k++) TH.push(th + k / 4 * TAU / NTH); } else TH.push(th); } TH.push(PI + TAU);
  const NC = TH.length - 1, D = uc ? Math.min(.5, p.thick * .3) : 0, wU = .36, COL = [...Array(17).keys(), 16, 17, ...Array.from({ length: 17 }, (_, k) => 17 + k), 33, 0], CM = COL.length;   /* the profile's columns, with the four rim corners doubled */
  for (let i = 0; i <= NC; i++) { const th = TH[i], sn = Math.sin(th), cs = Math.cos(th), dz = dAt(th), [wk, tk] = shankK(p, th, head);
    let cut = 0; if (uc) { const x = near(th) / uc.dth; if (Math.abs(x) < wU) cut = D * Math.sqrt(1 - (x / wU) ** 2); }   /* a U: a clean round arch, the same for every stone */
    for (let j = 0; j < CM; j++) { const jj = COL[j], q = prof[jj], u = q[0] / (p.width / 2), rr = R + q[1] * (jj <= 16 ? tk : 1) - (cut && jj <= 16 ? Math.min(cut * ss(.5, .72, Math.abs(u)), Math.max(0, q[1] * tk - innerT(p.profile, p.thick, u) - .25)) : 0); pos.push(rr * sn, rr * cs, zc + dz + q[0] * wk); uv.push((th - PI) / TAU * rep, j / (CM - 1) * 2); } }
  /* the corners where the flat sides meet the top and the inside are cut as real edges (each face keeps its own normals),
     so a side reads as one flat polished plane with a crisp highlight line along its rim, not a soft lump */
  const inn = []; for (let i = 0; i < NC; i++) for (let j = 0; j < CM - 1; j++) { if (j === 16 || j === 18 || j === 35) continue; const a = i * CM + j, b = a + CM; (j < 16 || j === 17 || j === 36 ? idx : inn).push(a, b, a + 1, b, b + 1, a + 1); }
  const no = idx.length; idx.push(...inn);   /* two groups: the outside takes the finish, the inside stays polished, as a jeweller leaves it */
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.addGroup(0, no, 0); g.addGroup(no, inn.length, 1);
  g.computeVertexNormals(); const nr = g.attributes.normal; for (let j = 0; j < CM; j++) { const a = j, b = NC * CM + j, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
  g.computeTangents(); return g; }
/* a metal rim that follows an outline: prof is a closed loop of [out from the outline, height] */
/* an outline pushed out (or in) by d, with the loops it would tie where it turns sharply inward (a heart's cleft) cut away:
   the points inside a loop are gathered onto the point where it crosses itself, so the rim has one clean corner there and
   no fold of metal running across it. The point count is kept, so rows made at different offsets still line up. */
function offsetClean(P, d) { const Q = offset(P, d), n = Q.length;
  const X = (a, b, c, e) => { const r = [b[0] - a[0], b[1] - a[1]], s2 = [e[0] - c[0], e[1] - c[1]], den = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(den) < 1e-12) return null; const t = ((c[0] - a[0]) * s2[1] - (c[1] - a[1]) * s2[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null; };
  for (let pass = 0; pass < 4; pass++) { let best = null;
    for (let i = 0; i < n; i++) for (let len = 2; len < n / 3; len++) { const j = (i + len) % n, x = X(Q[i], Q[(i + 1) % n], Q[j], Q[(j + 1) % n]); if (x && (!best || len > best[1])) best = [i, len, x]; }
    if (!best) break; for (let k = 1; k <= best[1]; k++) { const q = Q[(best[0] + k) % n]; q[0] = best[2][0]; q[1] = best[2][1]; } }
  return Q; }
function sweepGeo(P, prof, cx, cz) { const n = P.length, M = prof.length, pos = [], idx = [], rows = prof.map(q => offsetClean(P, q[0]));
  for (let i = 0; i <= n; i++) { for (let j = 0; j <= M; j++) { const q = prof[j % M], o = rows[j % M][i % n]; pos.push(cx + o[0], q[1], cz + o[1]); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); weldSeams(g, n, M); return g; }
const circProf = (r, y) => { const o = []; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; o.push([Math.cos(a) * r, y + Math.sin(a) * r]); } return o; };
function loftGeo(A, ya, B, yb, cx, cz) { const n = A.length, pos = [], idx = []; for (let i = 0; i <= n; i++) { const a = A[i % n], b = B[i % n]; pos.push(cx + a[0], ya, cz + a[1], cx + b[0], yb, cz + b[1]); } for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const _up = new THREE.Vector3(0, 1, 0);
function rod(G, a, b, r1, r2, mat) { const d = new THREE.Vector3().subVectors(b, a), l = d.length(); if (l < 1e-4) return; const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, l, 10, 1, true), mat); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(_up, d.normalize()); G.add(m); }
function ball(G, p, r, mat, sy = 1) { const m = new THREE.Mesh(beadGeo, mat); m.position.copy(p); m.scale.set(r, r * sy, r); G.add(m); }
const _q2 = new THREE.Quaternion(), _xAx = new THREE.Vector3(1, 0, 0), prongGeo = (() => { const pts = [new THREE.Vector2(.001, -3.2), new THREE.Vector2(.78, -3.2), new THREE.Vector2(.8, -.62)]; for (let k = 0; k <= 6; k++) { const a = lerp(-37, 90, k / 6) * D2R; pts.push(new THREE.Vector2(Math.max(.001, Math.cos(a)), Math.sin(a) * .9)); } const g = new THREE.LatheGeometry(pts, 10); g.userData.keep = true; return g; })();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _sc = new THREE.Vector3(), _zAx = new THREE.Vector3(0, 0, 1);
function flush(G, acc, gemKind, metalCol) { const mk = (geo, mat, list) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; G.add(im); };
  mk(smallRound, gemMat(gemKind, meleeCut, metalCol, true), acc.gem); mk(smallSquare, gemMat(gemKind, carreCut, metalCol, true), acc.sq); for (const [mat, list] of acc.bead) mk(beadGeo, mat, list); for (const [mat, list] of acc.grain) mk(grainGeo, mat, list); for (const [mat, list] of acc.prong || []) mk(prongGeo, mat, list); }
const mAt = (x, y, z, sc, rz = 0) => new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromAxisAngle(_zAx, rz), _sc.set(sc, sc, sc)).clone();
const addBead = (acc, mat, x, y, z, r) => { if (!acc.bead.has(mat)) acc.bead.set(mat, []); acc.bead.get(mat).push(mAt(x, y, z, r)); };

/* a claw: one wire that rises from the seat, leans out round the girdle and bends over the crown to a rounded, tapered tip */
function clawGeo(pts, r0, r1, tip = .2) { const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), S = 40, Rn = 24, fr = cv.computeFrenetFrames(S, false), pos = [], idx = [];
  for (let i = 0; i <= S; i++) { const t = i / S, p = cv.getPointAt(t), e = Math.max(0, (t - (1 - tip)) / tip), r = lerp(r0, r1, t) * Math.sqrt(Math.max(.003, 1 - e * e)), N = fr.normals[i], B = fr.binormals[i];
    for (let j = 0; j <= Rn; j++) { const a = j / Rn * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(p.x + c * N.x + s * B.x, p.y + c * N.y + s * B.y, p.z + c * N.z + s * B.z); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < Rn; j++) { const a = i * (Rn + 1) + j, b = a + Rn + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nr = g.attributes.normal;
  for (let i = 0; i <= S; i++) { const a = i * (Rn + 1), b = a + Rn, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); } return g; }
/* which outline points carry a prong: the corners or the "shoulders" of the shape, plus a V at every sharp tip */
function prongIdx(shape, P, n, L, W) { const pick = (dx, dz) => { let b = 0, bv = -1e9; P.forEach((p, i) => { const v = p[0] * dx / W + p[1] * dz / L + 1e-3 * (p[0] * dx + p[1] * dz) / (Math.hypot(p[0], p[1]) || 1); if (v > bv) { bv = v; b = i; } }); return b; };
  const at = degs => degs.map(a => pick(Math.sin(a * D2R), Math.cos(a * D2R)));
  if (shape === 'pear') return [pick(0, 1), ...at([100, 158, 202, 260])];
  if (shape === 'marquise') return [pick(0, 1), pick(0, -1), ...at([58, 122, 238, 302])];
  if (shape === 'heart') return [pick(0, -1), ...at([28, 332, 105, 255])];
  if (['princess', 'emerald', 'radiant', 'cushion'].includes(shape)) return n === 6 ? at([45, 135, 225, 315, 90, 270]) : at([45, 135, 225, 315]);
  return n === 6 ? at([30, 90, 150, 210, 270, 330]) : at([45, 135, 225, 315]);
}
/* one stone with its seat. style: peg (wire claws to a small collet) · basket (claws + two rails) · claws (claws only) · none */
function seat(G, o) { const { shape, L, W, cx, cz, yg, y0, style, prongN, halfBand, mat, gem } = o, cut = cutOf(shape, L / W), gg = { cH: cut.cH * W, pH: cut.pH * W }, P = outlinePts(shape, L, W, 72), N = normals(P);
  const pv = new THREE.Mesh(cut.geo, gemMat(gem, cut, mat.color, W < 2.4)); pv.position.set(cx, yg, cz); pv.scale.setScalar(W); G.add(pv);
  if (style === 'none') return gg;
  const pr = clamp(W * .055, .26, .5), sx = style === 'basket' ? .74 : .4, sz = Math.min(sx, halfBand * .9 / (L / 2));
  const ringAt = f => P.map(p => [p[0] * lerp(sx, 1, f), p[1] * lerp(sz, 1, f)]), yAt = f => lerp(y0 - .1, yg - .15, f);
  const PI_ = prongIdx(shape, P, prongN, L, W); for (const i of PI_) { const p = P[i], n = N[i], at = (o, y) => new THREE.Vector3(cx + p[0] + n[0] * o, y, cz + p[1] + n[1] * o), B = new THREE.Vector3(cx + p[0] * sx, y0 - .1, cz + p[1] * sz), pts = [];
    if (style !== 'claws') { pts.push(B); const q = at(pr * .62, yg - .32).lerp(B, .5); q.y = lerp(B.y, yg - .32, .58); pts.push(q); } else pts.push(at(pr * .5, yg - .75));
    pts.push(at(pr * .62, yg - .3), at(pr * .66, yg + .02), at(pr * .1, yg + gg.cH * .16 + pr * .78), at(-pr * 1.25, yg + Math.min(gg.cH, pr * 1.25 * .8) + pr * .42), at(-pr * 2.1, yg + Math.min(gg.cH, pr * 2.1 * .78) + pr * .1));
    G.add(new THREE.Mesh(clawGeo(pts, pr * (style === 'claws' ? .85 : 1.05), pr * .8), mat)); }
  if (style === 'claws') return gg;
  const rail = f => G.add(new THREE.Mesh(sweepGeo(ringAt(f), circProf(pr * .7, yAt(f)), cx, cz), mat));
  /* the gallery: a wire that runs low at each claw and rises in an arch between them, the cathedral line a setter gives the
     under-gallery so light reaches the stone from the side */
  const gallery = (f0, f1, rr) => { const sorted = [...new Set(PI_)].sort((a, b) => a - b), n = P.length, pts = [];
    if (sorted.length < 2) return rail(f0); for (let j = 0; j < n; j++) { let a = sorted[sorted.length - 1] - n, b = sorted[0]; for (let q = 0; q < sorted.length; q++) { if (sorted[q] <= j) { a = sorted[q]; b = q + 1 < sorted.length ? sorted[q + 1] : sorted[0] + n; } }
      const t = (j - a) / Math.max(1, b - a), f = lerp(f0, f1, Math.pow(Math.sin(PI * t), .75)), q = P[j]; pts.push(new THREE.Vector3(cx + q[0] * lerp(sx, 1, f), yAt(f), cz + q[1] * lerp(sz, 1, f))); }
    G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), n * 2, rr, 8, true), mat)); };
  rail(.04); if (style === 'basket') { rail(.93); if (yg - y0 > 1.6) gallery(.3, .66, pr * .6); } else gallery(.24, .7, pr * .62);
  return gg;
}

/* a strap in the plane of the ring (an arch): a rounded-square section, its width along the finger and its depth tapering */
function strapGeo(pts, wd, th) { const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), S = 36, Q = 20, pos = [], idx = [], B = new THREE.Vector3(0, 0, 1), T = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= S; i++) { const t = i / S, c = cv.getPointAt(t); cv.getTangentAt(t, T); N.crossVectors(B, T).normalize(); const w = lerp(wd[0], wd[1], t) / 2, h = lerp(th[0], th[1], t) / 2;
    for (let j = 0; j <= Q; j++) { const ph = j / Q * TAU, cx = Math.cos(ph), sy = Math.sin(ph), u = Math.sign(cx) * Math.pow(Math.abs(cx), .5) * h, v = Math.sign(sy) * Math.pow(Math.abs(sy), .5) * w; pos.push(c.x + N.x * u, c.y + N.y * u, c.z + v); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < Q; j++) { const a = i * (Q + 1) + j, b = a + Q + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); weldSeams(g, S, Q); return g; }
/* the head of an engagement ring. Returns its footprint (what a neighbouring band has to curve round) and its heights. */
function buildHead(G, acc, p, R, gem) { const { L, W } = stoneDims(p), mat = metalMat(headMetal(p), 'polished'), probe = gemGeos(p.shape, L, W), pH = probe.pH;
  const y0 = R + p.thick, clr = Math.max(HEIGHTS[p.height], .55 * pH - p.thick + .3), yg = y0 + clr + .45 * pH, hb = p.width / 2, P = outlinePts(p.shape, L, W, 72), foot = [];
  const kz = Math.max(.06, (L - W) / L * .75), cone = (off, yb) => { /* the gallery under a bezel or halo narrows into the centre band's own width by the time it reaches the band, so a band passing beside it is never touched */
    const yB = Math.max(y0 + .3, yg - .55 * pH - .12), zB = Math.min(.58, (hb * .92 + (yB - y0) * .8) / (L / 2)), zC = Math.min(.3, hb * .9 / (L / 2)), A = offsetClean(P, off), B = P.map(q => [q[0] * .58, q[1] * zB]), C = P.map(q => [q[0] * .3, q[1] * zC]);
    G.add(new THREE.Mesh(loftGeo(A, yb, B, yB, 0, 0), mat), new THREE.Mesh(loftGeo(B, yB, C, y0 - .12, 0, 0), mat)); };
  const st = p.setting, base = { shape: p.shape, L, W, cx: 0, cz: 0, yg, y0, halfBand: hb, mat, gem, prongN: p.prongs };
  if (st === 'prong' || st === 'cathedral') { seat(G, { ...base, style: 'peg' }); foot.push(offset(P, .45)); }
  if (st === 'basket' || st === 'three') { seat(G, { ...base, style: 'basket' }); foot.push(offset(P, .45)); }
  if (st === 'bezel') { seat(G, { ...base, style: 'none' }); const yt = yg + .3, yb = Math.max(y0 + clr, yg - 1.4);
    G.add(new THREE.Mesh(sweepGeo(P, [[-.14, yt], [.12, yt + .08], [.4, yt - .04], [.46, yt - .3], [.46, yb], [-.14, yb]], 0, 0), mat)); cone(.46, yb); foot.push(offset(P, .55)); }
  if (st === 'halo') { seat(G, { ...base, style: 'claws' }); const hw = clamp(W * .2, 1.1, 1.7), yb = Math.max(y0 + clr, yg - .75);
    /* the halo is a channel: two fine walls with a cut seat between them, the stones set down into it */
    G.add(new THREE.Mesh(sweepGeo(P, [[.04, yg + .1], [.19, yg + .1], [.24, yg - .05], [hw - .08, yg - .05], [hw - .03, yg + .1], [hw + .12, yg + .1], [hw + .24, yg - .14], [hw + .1, yb], [.04, yb]], 0, 0), mat)); cone(hw + .1, yb);
    const ro = rawOutline(p.shape, L, W), hd = hw - .3, mid = offsetClean(ro, hw / 2 + .08), cnt = Math.max(8, Math.round(perim(mid) / (hd * 1.05))), hs = resample(mid, cnt), ob = resample(offsetClean(ro, hw - .01), cnt), ib = resample(offsetClean(ro, .17), cnt);
    /* where the outline turns inward (a heart's cleft) the row bunches up: keep only stones that have room of their own */
    const keep = []; hs.forEach((q, i) => { if (keep.every(j => Math.hypot(hs[j][0] - q[0], hs[j][1] - q[1]) > hd * .92)) keep.push(i); });
    hs.forEach((q, i) => { if (!keep.includes(i)) return; acc.gem.push(mAt(q[0], yg + .02, q[1], hd)); for (const w of [ob, ib]) { const b = w[i], b2 = w[(i + 1) % cnt]; addBead(acc, mat, (b[0] + b2[0]) / 2, yg + .09, (b[1] + b2[1]) / 2, .125); } });
    foot.push(offset(P, hw + .32)); }
  /* cathedral: each shoulder leaves the band and rises in an arch to the head, leaving a window of light between arch and band */
  if (st === 'cathedral') for (const sg of [-1, 1]) { const a = 44 * D2R, rS = R + p.thick * .55, S0 = new THREE.Vector3(sg * rS * Math.sin(a), rS * Math.cos(a), 0), yE = lerp(y0 - .1, yg - .15, .3), E = new THREE.Vector3(sg * W / 2 * lerp(.4, 1, .3) * .92, yE, 0),
      Mi = new THREE.Vector3(sg * lerp(Math.abs(S0.x), Math.abs(E.x), .45) * 1.12, lerp(S0.y, yE, .62) + .35, 0);
    G.add(new THREE.Mesh(strapGeo([S0, Mi, E], [p.width * .98, p.width * .62], [p.thick * .7, .55]), mat)); }
  let fx = W / 2 + .6;
  if (st === 'three') { const ds = clamp(W * .58, 2.4, 5), cxs = W / 2 + ds / 2 + .3, ygs = yg - Math.min(.7, clr * .5 + .25); for (const sg of [-1, 1]) { seat(G, { shape: 'round', L: ds, W: ds, cx: sg * cxs, cz: 0, yg: ygs, y0: Math.sqrt(Math.max(1, (R + p.thick) ** 2 - cxs * cxs)), style: 'basket', prongN: 4, halfBand: hb, mat, gem }); foot.push(outlinePts('round', ds + .9, ds + .9, 28).map(q => [q[0] + sg * cxs, q[1]])); } fx = cxs + ds / 2 + .5; }
  if (st === 'halo') fx = W / 2 + 2.2;
  return { foot, lowY: y0 + clr, clr, yg, fx, topY: yg + probe.cH, L, W };
}
/* stones set into a band (pavé, channel, half or full eternity), following its curve */
/* where the stones of a row sit round the band (angle 0 at the top) */
function rowAngles(p, R, skipX) { const ro0 = R + outerT(p.profile, p.thick, 0), ds = clamp(p.width * .62, 1, 1.9), sq = p.row === 'channel', dth = ds * (sq ? 1 : 1.1) / ro0;
  const span = p.row === 'full' ? PI : p.row === 'half' ? 90 * D2R : 66 * D2R, skip = skipX ? Math.asin(Math.min(.95, skipX / ro0)) : 0, n = Math.floor(span / dth), ths = [];
  for (let k = -n; k <= n; k++) { if (p.row === 'full' && k === -n) continue; const th = (skip ? Math.sign(k || 1) * skip : 0) + k * dth - (skip && k !== 0 ? Math.sign(k) * dth * .5 : 0); if (skip && k === 0) continue; if (Math.abs(th) > span + 1e-6 && p.row !== 'full') continue; ths.push(th); }
  return { ths, dth, ds, sq }; }
function rowStones(G, acc, p, R, zc, d, s, skipX, mat, head) { if (p.row === 'none') return; const { ths, dth, ds, sq } = rowAngles(p, R, skipX);
  const dAt = th => { if (!d) return 0; const f = ((th / TAU * NTH) % NTH + NTH) % NTH, a = Math.floor(f), t = f - a; return lerp(d[a % NTH], d[(a + 1) % NTH], t) * s; }, rAt = (th, u) => { const [wk, tk] = shankK(p, th, head); return [R + outerT(p.profile, p.thick, u) * tk, wk]; };
  for (const th of ths) { const [ro] = rAt(th, 0), sn = Math.sin(th), cs = Math.cos(th), r = ro - (sq ? .12 : .1); (sq ? acc.sq : acc.gem).push(mAt(r * sn, r * cs, zc + dAt(th), ds * (sq ? .98 : 1), -th)); }
  if (sq || !ths.length) return;
  /* pavé as a setter cuts it: each stone dropped into its own seat, held by four shared beads raised from the metal, with a
     bright-cut wall running down each side of the row (the fishtail), so the row reads as metal and stones, not stones on a band */
  ths.sort((a, b) => a - b); const runs = [[ths[0]]]; for (let i = 1; i < ths.length; i++) { if (ths[i] - ths[i - 1] > dth * 1.5) runs.push([]); runs[runs.length - 1].push(ths[i]); }
  if (p.row === 'full' && runs.length > 1 && ths[0] + TAU - ths[ths.length - 1] < dth * 1.5) { runs[0] = runs.pop().concat(runs[0].map(t => t + TAU)); }
  const ub = Math.min(.92, (ds * .5 + .06) / (p.width / 2)), uw = Math.min(.96, (ds * .5 + .2) / (p.width / 2));
  for (const run of runs) { const full = p.row === 'full' && runs.length === 1 && run.length * dth > TAU - dth * 1.5, beadsAt = [];
    for (let i = 0; i < run.length - 1; i++) beadsAt.push((run[i] + run[i + 1]) / 2); if (!full) beadsAt.push(run[0] - dth * .5, run[run.length - 1] + dth * .5); else beadsAt.push((run[run.length - 1] + run[0] + TAU) / 2);
    /* the shared prongs: one in each V between two stones on either side of the row, every one the same size, raised as a
       short post from the metal and domed over the two girdles beside it, leaning a little in towards the stones */
    if (!acc.prong.has(mat)) acc.prong.set(mat, []); const pl = acc.prong.get(mat), hr = clamp(ds * .15, .14, .26), pz = ds * .28;
    for (const tb of beadsAt) for (const e of [-1, 1]) { const [r0, wk] = rAt(tb, 0), rc = r0 - .01; _q.setFromAxisAngle(_zAx, -tb).multiply(_q2.setFromAxisAngle(_xAx, -e * .2));
      pl.push(new THREE.Matrix4().compose(_v.set(rc * Math.sin(tb), rc * Math.cos(tb), zc + dAt(tb) + e * pz * wk), _q, _sc.set(hr, hr, hr))); }
    if (UCUT) continue;   /* a U-cut row needs no bright-cut wall: the scallops are its edge */
    for (const e of [-1, 1]) { const t0 = run[0] - dth * .62, t1 = run[run.length - 1] + dth * .62, m = Math.max(8, Math.ceil((t1 - t0) / (2 * D2R))), pts = [];
      for (let k = 0; k <= m; k++) { const th = full ? k / m * TAU : lerp(t0, t1, k / m), [rw, wk] = rAt(th, uw); pts.push(new THREE.Vector3((rw - .02) * Math.sin(th), (rw - .02) * Math.cos(th), zc + dAt(th) + e * uw * wk * p.width / 2)); }
      if (full) pts.pop(); G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, full), m * 2, .1, 6, full), mat)); } } }
/* milgrain: a fine raised rail on each edge, struck into a row of touching grains about a quarter of a millimetre across */
const grainGeo = new THREE.SphereGeometry(1, 7, 5);
function milgrain(G, acc, p, R, zc, d, s, mat, head) { const u = 1 - .3 / p.width, r0 = R + outerT(p.profile, p.thick, u), gr = .125, rK = th => { const [wk, tk] = shankK(p, th, head); return [R + outerT(p.profile, p.thick, u) * tk, wk]; }, r = r0, n = Math.round(TAU * (r + gr * .5) / (gr * 1.9)), dAt = th => { if (!d) return 0; const f = ((th / TAU * NTH) % NTH + NTH) % NTH, a = Math.floor(f), t = f - a; return lerp(d[a % NTH], d[(a + 1) % NTH], t) * s; };
  if (!acc.grain.has(mat)) acc.grain.set(mat, []); const list = acc.grain.get(mat);
  for (const e of [-1, 1]) { const pts = []; for (let k = 0; k < 120; k++) { const th = k / 120 * TAU, [r, wk] = rK(th); pts.push(new THREE.Vector3((r + .02) * Math.sin(th), (r + .02) * Math.cos(th), zc + dAt(th) + e * u * wk * p.width / 2)); }
    G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 240, gr * .95, 6, true), mat));
    for (let k = 0; k < n; k++) { const th = k / n * TAU, [r, wk] = rK(th); list.push(mAt((r + gr * .62) * Math.sin(th), (r + gr * .62) * Math.cos(th), zc + dAt(th) + e * u * wk * p.width / 2, gr)); } } }
/* the curve of a band, made from the centre ring's outline: at each angle, how far the setting reaches past the centre band's edge */
function contour(head, wc, R, tb, s, straight) { const raw = new Float32Array(NTH); let mx = 0;
  for (let i = 0; i < NTH; i++) { const th = i / NTH * TAU; if (Math.cos(th) < .08) continue; const x = (R + tb * .6) * Math.sin(th); let e = -1e9; for (const P of head.foot) e = Math.max(e, polyExt(P, x, s)); raw[i] = Math.max(0, e + .12 - wc / 2); mx = Math.max(mx, raw[i]); }
  if (straight) return { d: new Float32Array(NTH).fill(mx), gap: mx, depth: mx };
  let d = raw.slice(); const blur = (a, r) => { const o = new Float32Array(NTH); for (let i = 0; i < NTH; i++) { let t = 0; for (let k = -r; k <= r; k++) t += a[(i + k + NTH) % NTH]; o[i] = t / (2 * r + 1); } return o; };
  for (let k = 0; k < 3; k++) d = blur(d, 4); for (let i = 0; i < NTH; i++) d[i] = Math.max(d[i], raw[i]); d = blur(d, 1); for (let i = 0; i < NTH; i++) d[i] = Math.max(d[i], raw[i]);
  return { d, gap: 0, depth: mx }; }

/* ═══ a stack: every piece on one finger, laid out and fitted ═══ */
function layout(w) { const ps = stackOf(w), R = circOf(w) / TAU, eng = ps.find(p => p.role === 'eng'), out = [], info = { R, eng, fits: [] };
  if (!eng) { let z = -ps.reduce((s, p) => s + p.width, 0) / 2; for (const p of ps) { out.push({ p, zc: z + p.width / 2, d: null, s: 1 }); z += p.width; } info.items = out; return info; }
  info.wc = eng.width; out.push({ p: eng, zc: 0, d: null, s: 1, head: true });
  for (const p of ps) { if (p === eng) continue; for (const s of p.pos === 'both' ? [1, -1] : [p.pos === 'above' ? 1 : -1]) out.push({ p, zc: s * (eng.width / 2 + p.width / 2), s, band: true }); }
  info.items = out; return info; }
function fitStack(info, head) { const eng = info.eng; for (const it of info.items) { if (!it.band) continue; const p = it.p, under = head.clr >= 1 && p.thick <= eng.thick + head.clr - .8, c = contour(head, eng.width, info.R, p.thick, it.s, p.fit === 'straight');
    if (under || c.depth < .05) { it.d = null; it.fit = { p, s: it.s, mode: 'flush', under, gap: 0, depth: 0 }; } else { it.d = c.d; it.fit = { p, s: it.s, mode: p.fit === 'straight' ? 'gap' : 'curve', under: false, gap: c.gap, depth: c.depth }; }
    info.fits.push(it.fit); } }

const root = new THREE.Group(), handG = new THREE.Group(), floorG = new THREE.Group(); scene.add(root, handG, floorG);
/* The surface the ring stands on, as in a product photograph: a soft contact shadow and a faint reflection.
   The shadow is baked once per design (the ring drawn from underneath, darker where it is nearer the surface, then
   blurred): a picture on the floor, not a light, and nothing extra is drawn per frame. The reflection is the ring drawn
   once more upside down with plain materials, seen through the floor at a fifth of its strength near the ring. */
const SHB = (() => { const N = 256, mk = () => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: true }), rt = [mk(), mk()], cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 100), sc = new THREE.Scene();
  const depth = new THREE.ShaderMaterial({ uniforms: { uY: { value: 0 } }, vertexShader: `varying float vH; uniform float uY; void main(){ vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    #endif
    vec4 w = modelMatrix * p; vH = w.y - uY; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float vH; void main(){ float h = max(vH, 0.); gl_FragColor = vec4(exp(-h / .6), exp(-h / 7.), 0., 1.); }`, side: THREE.DoubleSide });
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uT: { value: null }, uD: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D uT; uniform vec2 uD; uniform vec2 uR; varying vec2 vU; void main(){ float r = 0., g = 0., w = 0.; for (int i = -6; i <= 6; i++){ float f = float(i), k = exp(-f * f / 18.); r += texture2D(uT, vU + uD * f * uR.x).r * k; g += texture2D(uT, vU + uD * f * uR.y).g * k; w += k; } gl_FragColor = vec4(r / w, g / w, 0., 1.); }` })), qs = new THREE.Scene(); qs.add(quad);
  return { rt, cam, sc, depth, quad, quadCam, qs, N }; })();
const floorU = { uSh: { value: SHB.rt[0].texture }, uC: { value: new THREE.Vector3() }, uE: { value: 10 }, uRf: { value: new THREE.Vector2(10, 10) }, uBg: { value: new THREE.Color(0xf0efed) } };
/* the contact shadow, multiplied onto whatever is under it */
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: floorU, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform sampler2D uSh; uniform vec3 uC; uniform float uE; varying vec3 vW; void main(){ vec2 uv = (vW.xz - uC.xz) / uE * .5 + .5; vec4 t = texture2D(uSh, uv); float e = smoothstep(0., .08, uv.x) * smoothstep(1., .92, uv.x) * smoothstep(0., .08, uv.y) * smoothstep(1., .92, uv.y);
    float s = clamp(.75 * t.r + .42 * t.g, 0., .88) * e; gl_FragColor = vec4(vec3(1. - s * vec3(.96, 1., 1.04)), 1.); }` }));
shadow.rotation.x = -PI / 2; shadow.renderOrder = -2;
const reflG = new THREE.Group(); reflG.scale.y = -1; scene.add(reflG);
/* the reflection's materials: the ring's own metal (and a plain stand-in for each stone), fading into the backdrop's
   colour with depth below the surface. Opaque, so nothing extra is blended over the whole picture. */
const reflU = { uFy: { value: 0 }, uBgS: { value: new THREE.Vector3(240 / 255, 239 / 255, 237 / 255) } }, reflMats = new Map();
const reflPatch = m => { m.onBeforeCompile = sh => { Object.assign(sh.uniforms, reflU); sh.vertexShader = 'varying float vRy;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 rw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nrw = instanceMatrix * rw;\n#endif\nvRy = (modelMatrix * rw).y; }');
  sh.fragmentShader = 'uniform float uFy; uniform vec3 uBgS; varying float vRy;\n' + sh.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb = mix(uBgS, gl_FragColor.rgb, .26 * exp(-max(uFy - vRy, 0.) / 2.2));'); }; m.customProgramCacheKey = () => 'refl'; return m; };
/* the reflection in the table: the metal as a plain mirror of the studio, no lighting sums (at a quarter strength and fading
   with depth, it cannot be told from the full metal, and it costs a fraction to draw) */
const reflMat = m => { if (Array.isArray(m)) return m.map(reflMat); const k = m.isMeshStandardMaterial ? m.uuid : 'gem|' + S.gem; if (!reflMats.has(k)) reflMats.set(k, reflPatch(m.isMeshStandardMaterial ? new THREE.MeshBasicMaterial({ color: m.color.clone().multiplyScalar(.92), envMap: scene.environment, side: m.side }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(S.gem === 'diamond' ? '#d4d7dd' : GEMS[S.gem].c).multiplyScalar(S.gem === 'diamond' ? 1 : .55) }))); return reflMats.get(k); };
function bakeFloor(box, fy) { const ct = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), E = Math.max(sz.x, sz.z) / 2 + 9, { cam, sc, depth, rt, quad, quadCam, qs } = SHB;
  cam.left = -E; cam.right = E; cam.top = E; cam.bottom = -E; cam.near = 0; cam.far = sz.y + 2; cam.position.set(ct.x, fy - .01, ct.z); cam.up.set(0, 0, 1); cam.lookAt(ct.x, fy + 1, ct.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  depth.uniforms.uY.value = fy; const par = root.parent; sc.add(root); sc.overrideMaterial = depth; const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  renderer.setRenderTarget(rt[0]); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(sc, cam); par.add(root); sc.overrideMaterial = null;
  const px = 1 / SHB.N, rad = new THREE.Vector2(.35 * 2 * E / 30, 3.2 * 2 * E / 60).multiplyScalar(1 / (2 * E / SHB.N));   /* blur radii in texels: ~0.35 mm for the contact, ~2.4 mm for the soft shade */
  quad.material.uniforms.uR.value.set(Math.max(.3, rad.x * .25), Math.max(.5, rad.y * .25));
  for (let it = 0; it < 2; it++) for (const [dx, dy] of [[px, 0], [0, px]]) { quad.material.uniforms.uT.value = rt[0].texture; quad.material.uniforms.uD.value.set(dx, dy); renderer.setRenderTarget(rt[1]); renderer.render(qs, quadCam); rt.reverse(); }
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); shadow.scale.set(2 * E, 2 * E, 1); floorU.uSh.value = rt[0].texture; floorU.uC.value.copy(ct); floorU.uE.value = E; floorU.uRf.value.set(sz.x / 2 + 2, sz.z / 2 + 2);
  /* the reflection: the same pieces, mirrored in the floor */
  reflG.clear(); root.updateMatrixWorld(true); const bb = new THREE.Box3();   /* only what sits near the surface shows in a reflection this faint: the head and its stones are skipped */
  root.traverse(o => { if (!o.isMesh) return; if (o.isInstancedMesh) { o.computeBoundingBox(); bb.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); }
    if (bb.min.y - fy > 9) return; const k = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, reflMat(o.material), o.count) : new THREE.Mesh(o.geometry, reflMat(o.material)); if (o.isInstancedMesh) k.instanceMatrix = o.instanceMatrix; k.matrixAutoUpdate = false; k.matrix.copy(o.matrixWorld); reflG.add(k); }); reflG.position.y = 2 * fy; reflU.uFy.value = fy; reflG.visible = true; }
/* 🏷 The ONE maker branding's floor print (the same picture, type, ink and opacity as the gown, cake and shoe makers):
   the Setnayan mark (a shop's logo once the maker is built) with "Setnayan" under it, on the floor in front of the rings. */
/* 🏷 The ONE maker branding's floor print (lib/maker-brand.ts): the page paints it (`useMakerFloorPicture`) and hands
   the canvas in through setFloorPrint; laid here on the floor in front of the rings, 16 mm wide. */
const BRAND = (() => { const W = 16, Dd = makerFloorPrintDepth(W);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, Dd), new THREE.MeshBasicMaterial({ transparent: true, opacity: MAKER_FLOOR_PRINT.opacity, depthWrite: false, toneMapped: false })); mesh.visible = false; mesh.renderOrder = -1;
  const qFront = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))), qSide = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
  return { mesh, Dd, qFront, qSide }; })();
function setFloorPrint(cv) { const m = BRAND.mesh.material; if (m.map) { m.map.dispose(); m.map = null; } if (cv) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m.map = t; } m.needsUpdate = true; BRAND.mesh.visible = !!cv; dirty = true; }
floorG.add(shadow, BRAND.mesh);

function engraveMesh(R, p, zc, text) { const h = Math.min(1.5, p.width - .5); if (h < .6 || !text) return null; const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96; const g = cv.getContext('2d'); g.font = 'italic 600 64px Georgia, "Times New Roman", serif'; const tw = Math.min(1000, g.measureText(text).width + 20); cv.width = Math.max(64, Math.ceil(tw)); const g2 = cv.getContext('2d'); g2.font = 'italic 600 64px Georgia, "Times New Roman", serif'; g2.fillStyle = 'rgba(45,34,22,.82)'; g2.textBaseline = 'middle'; g2.fillText(text, 10, 50);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const len = h * cv.width / 96, rr = R - .03, span = len / rr, n = 40, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const ph = -span / 2 + span * i / n; pos.push(rr * Math.sin(ph), -rr * Math.cos(ph), zc + h / 2, rr * Math.sin(ph), -rr * Math.cos(ph), zc - h / 2); uv.push(i / n, 0, i / n, 1); }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx);
  const m = new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); m.userData.len = len; return m; }

/* The hand: plain and faceless, made as ONE smooth surface. Every bone is a rounded, tapering capsule (three per finger,
   one per palm bone, the thumb, the wrist), and the skin is the surface wrapped round all of them: fingers join each
   other and the back of the hand through a soft web, with no seam anywhere. The knuckles, the long tendons on the back
   of the hand, the creases over each joint and the nails come from the same bones. Made once per ring size and kept. */
const handCache = new Map();
function handGeo(R, broad) { const key = R.toFixed(2) + (broad ? 'b' : 's'); if (handCache.has(key)) return handCache.get(key);
  const k = R / 8.4, sp = R * (broad ? 2.6 : 2.5), rf = R * .985, xc = -.5 * sp, prims = { fing: [], back: [], thumb: [] }, fingers = [];
  /* a rounded cone between two points; fy flattens it top to bottom (a finger is wider than it is deep) */
  const cone = (a, b, ra, rb, fy = 1) => { const cy = (a[1] + b[1]) / 2, A = [a[0], cy + (a[1] - cy) / fy, a[2]], B = [b[0], cy + (b[1] - cy) / fy, b[2]], ba = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l2 = ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2, rr = ra - rb, m = Math.max(ra, rb) + 1;
    return { A, ba, l2, rr, a2: l2 - rr * rr, il2: 1 / l2, ra, rb, cy, fy, lo: [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m], hi: [Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m] }; };
  const dCone = (c, x, y, z) => { y = c.cy + (y - c.cy) / c.fy; const px = x - c.A[0], py = y - c.A[1], pz = z - c.A[2], yy = px * c.ba[0] + py * c.ba[1] + pz * c.ba[2], zz = yy - c.l2, qx = px * c.l2 - c.ba[0] * yy, qy = py * c.l2 - c.ba[1] * yy, qz = pz * c.l2 - c.ba[2] * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * c.l2, z2 = zz * zz * c.l2, kk = Math.sign(c.rr) * c.rr * c.rr * x2;
    let d; if (Math.sign(zz) * c.a2 * z2 > kk) d = Math.sqrt(x2 + z2) * c.il2 - c.rb; else if (Math.sign(yy) * c.a2 * y2 < kk) d = Math.sqrt(x2 + y2) * c.il2 - c.ra; else d = (Math.sqrt(x2 * c.a2 * c.il2) + yy * c.rr) * c.il2 - c.ra; return d * Math.min(1, c.fy); };
  const smin = (a, b, s) => { const h = Math.max(s - Math.abs(a - b), 0) / s; return Math.min(a, b) - h * h * s * .25; };
  const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
  /* a finger: knuckle at (x, y, z), three bones bending down by the given angles, each joint a little fuller than the bone */
  const finger = (x, y, z, r, Ls, curls, yaw, thumb) => { const pts = [[0, 0, 0]], rad = thumb ? [r * 1.06, r * 1.04, r * .97, r * .84] : [r * 1.03, r * .97, r * .87, r * .76]; let th = curls[0] * D2R;
    for (let i = 0; i < 3; i++) { if (i) th += curls[i] * D2R; const L = Ls[i] - (i === 2 ? rad[3] * .92 : 0), p = pts[i]; pts.push([p[0], p[1] - Math.sin(th) * L, p[2] + Math.cos(th) * L]); }
    const W = pts.map(p => { const q = rotY(p, yaw * D2R); return [q[0] + x, q[1] + y, q[2] + z]; }), list = thumb ? prims.thumb : prims.fing, segs = [];
    for (let i = 0; i < 3; i++) { const c = cone(W[i], W[i + 1], rad[i] * (i ? .97 : 1), rad[i + 1] * (i < 2 ? .95 : 1), thumb ? .9 : .87); segs.push(c); }
    for (let i = 1; i < 3; i++) segs.push(cone(W[i], [W[i][0], W[i][1] + .05, W[i][2] + .05], rad[i] * .985, rad[i] * .985, thumb ? .9 : .87));   /* the joints */
    list.push(segs); fingers.push({ W, rad, thumb }); return W; };
  const ring = finger(0, 0, -22 * k, rf, [45 * k, 27 * k, 23 * k], [0, 13, 9], 0);
  const mid = finger(-sp, .02 * R, -19 * k, rf * 1.04, [48 * k, 30 * k, 24 * k], [3, 13, 9], -2);
  const ind = finger(-2 * sp, -.1 * R, -22 * k, rf * 1.03, [44 * k, 26 * k, 23 * k], [5, 14, 9], -6);
  const pin = finger(sp * .98, -.15 * R, -28 * k, rf * .88, [38 * k, 21 * k, 21 * k], [6, 15, 10], 7);
  /* the back of the hand: the four palm bones fanning from the wrist to the knuckles, flat and broad, with the knuckle
     heads and the tendons that run over them; the palm's fullness underneath; the wrist */
  const wz = -100 * k, kn = [ind[0], mid[0], ring[0], pin[0]], rs = [rf * 1.05, rf * 1.1, rf, rf * .9];
  kn.forEach((K, i) => { const Wp = [lerp(K[0], xc, .42), K[1] - .55 * R, wz]; prims.back.push({ k: 9, c: cone([K[0], K[1] + .1 * R, K[2] - 2 * k], Wp, rs[i] * 1.12, rs[i] * .95, .55) });
    prims.back.push({ k: 3.2, c: cone([K[0], K[1] + .18 * R, K[2] - 1.5 * k], [K[0], K[1] + .18 * R, K[2] - 1.4 * k], rs[i] * .62, rs[i] * .62) });   /* the knuckle head */
    prims.back.push({ k: 2.6, c: cone([K[0], K[1] + .55 * R, K[2] - 8 * k], [lerp(K[0], xc, .5), K[1] + .25 * R, wz + 12 * k], .2 * R, .26 * R) }); });   /* the tendon */
  prims.back.push({ k: 8, c: cone([xc - .3 * sp, -1.05 * R, -30 * k], [xc, -1.25 * R, wz + 8 * k], 1.55 * sp * .5 + R * .6, 1.3 * sp * .5 + R * .5, .45) });   /* the palm */
  prims.back.push({ k: 10, c: cone([xc, -.95 * R, wz + 4 * k], [xc + .1 * R, -1.15 * R, wz - 80 * k], R * 2.45, R * 2.15, .62) });   /* the wrist */
  finger(-1.2 * sp + xc * .2, -1.75 * R, wz + 20 * k, rf * 1.35, [36 * k, 32 * k, 27 * k], [-6, 4, 10], -40, true);   /* the thumb, from its base by the wrist */
  const all = [...prims.fing.flat(), ...prims.back.map(b => b.c), ...prims.thumb.flat()], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const c of all) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c.lo[a]); hi[a] = Math.max(hi[a], c.hi[a]); } lo[2] = Math.max(lo[2], wz - 55 * k);
  const inB = (c, x, y, z, m) => x > c.lo[0] - m && x < c.hi[0] + m && y > c.lo[1] - m && y < c.hi[1] + m && z > c.lo[2] - m && z < c.hi[2] + m;
  /* every bone in one list; each block of the grid keeps only the bones near it, so a point asks a handful, not thirty */
  const FL = []; prims.fing.forEach((f, i) => f.forEach(c => FL.push({ c, g: i, k: 1.6, m: 3 }))); prims.back.forEach(b => FL.push({ c: b.c, g: 10, k: b.k, m: b.k + 2 })); prims.thumb.flat().forEach(c => FL.push({ c, g: 20, k: 1.8, m: 4 }));
  const BS = 4 * R * .13, subs = new Map(), fa = new Float64Array(4), subAt = (x, y, z) => { const bi = Math.floor(x / BS), bj = Math.floor(y / BS), bk = Math.floor(z / BS), key = (bi + 512) * 1048576 + (bj + 512) * 1024 + (bk + 512); let L = subs.get(key);
    if (!L) { const cx = (bi + .5) * BS, cy = (bj + .5) * BS, cz = (bk + .5) * BS, hd = BS * .87; L = []; FL.forEach((p, i) => { if (inB(p.c, cx, cy, cz, p.m + hd)) L.push(p); }); subs.set(key, L); } return L; };
  const sdf = (x, y, z) => { let bd = 1e3, td = 1e3; fa.fill(1e3);
    for (const p of subAt(x, y, z)) { if (!inB(p.c, x, y, z, p.m)) continue; const v = dCone(p.c, x, y, z); if (p.g < 4) fa[p.g] = smin(fa[p.g], v, p.k); else if (p.g === 10) bd = smin(bd, v, p.k); else td = smin(td, v, p.k); }
    return smin(smin(bd, td, 9), Math.min(fa[0], fa[1], fa[2], fa[3]), 6.5); };
  /* the surface: sampled on a 1 mm grid (only near the skin: far cells are skipped in blocks), joined as one mesh */
  const h = R * .13, nx = Math.ceil((hi[0] - lo[0]) / h) + 3, ny = Math.ceil((hi[1] - lo[1]) / h) + 3, nz = Math.ceil((hi[2] - lo[2]) / h) + 3, ox = lo[0] - h, oy = lo[1] - h, oz = lo[2] - h, V = new Float32Array(nx * ny * nz), id = (i, j, l) => (l * ny + j) * nx + i, B = 4;
  for (let l0 = 0; l0 < nz; l0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) { const cxp = ox + (i0 + B / 2) * h, cyp = oy + (j0 + B / 2) * h, czp = oz + (l0 + B / 2) * h, dc = sdf(cxp, cyp, czp), far = Math.abs(dc) > B * h * .9 + .4;
    for (let l = l0; l < Math.min(nz, l0 + B + 1); l++) for (let j = j0; j < Math.min(ny, j0 + B + 1); j++) for (let i = i0; i < Math.min(nx, i0 + B + 1); i++) { const edge = i === 0 || j === 0 || l === 0 || i === nx - 1 || j === ny - 1 || l === nz - 1; V[id(i, j, l)] = edge ? 1 : far ? dc : sdf(ox + i * h, oy + j * h, oz + l * h); } }
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, l) => (l * (ny - 1) + j) * (nx - 1) + i, P = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], cv = new Float32Array(8);
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let mask = 0; for (let c = 0; c < 8; c++) { cv[c] = V[id(i + (c & 1), j + (c >> 1 & 1), l + (c >> 2))]; if (cv[c] < 0) mask |= 1 << c; } if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { if ((cv[a] < 0) === (cv[b] < 0)) continue; const t = cv[a] / (cv[a] - cv[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    cell[cid(i, j, l)] = P.length / 3; P.push(ox + (i + sx / n) * h, oy + (j + sy / n) * h, oz + (l + sz / n) * h); }
  const idx = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v0 = V[id(i, j, l)] < 0;
    if (i < nx - 2 && v0 !== (V[id(i + 1, j, l)] < 0)) quad(cell[cid(i, j - 1, l - 1)], cell[cid(i, j, l - 1)], cell[cid(i, j, l)], cell[cid(i, j - 1, l)], !v0);
    if (j < ny - 2 && v0 !== (V[id(i, j + 1, l)] < 0)) quad(cell[cid(i - 1, j, l - 1)], cell[cid(i - 1, j, l)], cell[cid(i, j, l)], cell[cid(i, j, l - 1)], !v0);
    if (l < nz - 2 && v0 !== (V[id(i, j, l + 1)] < 0)) quad(cell[cid(i - 1, j - 1, l)], cell[cid(i, j - 1, l)], cell[cid(i, j, l)], cell[cid(i - 1, j, l)], !v0); }
  /* settle each point onto the surface, then read the nails, the joint creases and how hidden each point is */
  for (const f of fingers) { const D = f.W[2], T = f.W[3], u = [T[0] - D[0], T[1] - D[1], T[2] - D[2]], L = Math.hypot(...u); u[0] /= L; u[1] /= L; u[2] /= L; const sd = [-u[2], 0, u[0]], sl = Math.hypot(sd[0], sd[2]); sd[0] /= sl; sd[2] /= sl;
    Object.assign(f, { D, u, L, rt: f.rad[3] * 1.05, sd, up: [sd[1] * u[2] - sd[2] * u[1], sd[2] * u[0] - sd[0] * u[2], sd[0] * u[1] - sd[1] * u[0]], lo: [Math.min(...f.W.map(p => p[0])) - f.rad[0] * 1.6, 0, Math.min(...f.W.map(p => p[2])) - 4], hi: [Math.max(...f.W.map(p => p[0])) + f.rad[0] * 1.6, 0, Math.max(...f.W.map(p => p[2])) + f.rad[3] * 2] }); }
  const nv = P.length / 3, nail = new Float32Array(nv * 2), cre = new Float32Array(nv), ao = new Float32Array(nv), e = .3, grad = (x, y, z, d0) => { const gx = sdf(x + e, y, z) - d0, gy = sdf(x, y + e, z) - d0, gz = sdf(x, y, z + e) - d0, l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  for (let v = 0; v < nv; v++) { let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const d0 = sdf(x, y, z), g = grad(x, y, z, d0); x -= g[0] * d0; y -= g[1] * d0; z -= g[2] * d0;
    let o = 0; for (const s of [1.5, 4, 8]) o += Math.max(0, s - sdf(x + g[0] * s, y + g[1] * s, z + g[2] * s)) / s; ao[v] = clamp(1 - o * .42, .3, 1);
    let nl = 0, fe = 0, cr = 0, bump = 0;
    for (const f of fingers) { if (x < f.lo[0] || x > f.hi[0] || z < f.lo[2] || z > f.hi[2]) continue; const { D, u, L, rt, sd, up } = f;
      const w = [x - D[0], y - D[1], z - D[2]], t = (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / L, lat = (w[0] * sd[0] + w[2] * sd[2]) / rt, ver = (w[0] * up[0] + w[1] * up[1] + w[2] * up[2]) / rt;
      if (t > .2 && t < 1.4 && Math.abs(lat) < 1.4 && ver > 0) { const tc = (f.thumb ? .36 : .44) + .1 * lat * lat, m = ss(tc - .02, tc + .04, t) * (1 - ss(.74, .84, Math.abs(lat))) * ss(.2, .45, ver); nl = Math.max(nl, m); fe = Math.max(fe, m * ss(.97, 1.04, t + (1 - ver) * .12));
        const fold = Math.exp(-(((t - tc + .01) / .022) ** 2)) * (1 - ss(.72, .86, Math.abs(lat))) * ss(.2, .5, ver) + Math.exp(-(((Math.abs(lat) - .8) / .07) ** 2)) * ss(tc - .02, tc + .05, t) * ss(.15, .4, ver) * (1 - ss(.95, 1.05, t)); bump = Math.max(bump, m * .16) - .14 * fold; cr += 1.1 * fold; }
      /* creases over the two finger joints, on the back of the finger */
      for (let jn = 1; jn <= 2; jn++) { const J = f.W[jn], a = f.W[jn - 1], b = f.W[jn + 1], ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], al = Math.hypot(...ax), q = ((x - J[0]) * ax[0] + (y - J[1]) * ax[1] + (z - J[2]) * ax[2]) / al, dy = y - J[1], dx = Math.abs(x - J[0]);
        if (Math.abs(q) < 3.5 && dy > 0 && dx < f.rad[jn] * 1.2) { const s0 = ss(.15, .7, dy / f.rad[jn]) * (1 - ss(.55, .95, dx / f.rad[jn])); for (const off of [-1.7, -.85, 0, .8, 1.6]) cr += s0 * Math.exp(-(((q - off * k) / (.28 * k)) ** 2)) * (off === 0 ? 1 : .6); } } }
    const ln = Math.hypot(x, y, z); x += g[0] * (bump - cr * .05); y += g[1] * (bump - cr * .05); z += g[2] * (bump - cr * .05);
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; nail[v * 2] = nl; nail[v * 2 + 1] = fe; cre[v] = Math.min(1, cr); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aNail', new THREE.Float32BufferAttribute(nail, 2)); geo.setAttribute('aCr', new THREE.Float32BufferAttribute(cre, 1)); geo.setAttribute('aAO', new THREE.Float32BufferAttribute(ao, 1));
  geo.setIndex(idx); geo.computeVertexNormals(); geo.userData.keep = true; handCache.set(key, geo); return geo; }
/* skin: a soft, warm material. Light that enters the skin comes back out a little redder and softens the shading (the
   warmth at the edges and in the shadows), the nails are smoother and paler, the joint creases a touch darker, and the
   folds between the fingers are shaded by how hidden they are. Shader work inside the material, no extra pass. */
const skinMat = new THREE.MeshStandardMaterial({ color: TONES[1], roughness: .58, metalness: 0, envMapIntensity: .35 }), nailCol = new THREE.Color(), nailEdge = new THREE.Color();
const skinU = { fine: { value: 1 } };
skinMat.onBeforeCompile = sh => { sh.uniforms.uNail = { value: nailCol }; sh.uniforms.uEdge = { value: nailEdge }; sh.uniforms.uFine = skinU.fine;
  sh.vertexShader = 'attribute vec2 aNail; attribute float aCr; attribute float aAO; varying vec2 vNail; varying float vCr; varying float vAO; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNail = aNail; vCr = aCr; vAO = aAO; vWp = (modelMatrix * vec4(position, 1.)).xyz;');
  sh.fragmentShader = 'uniform vec3 uNail; uniform vec3 uEdge; uniform float uFine; varying vec2 vNail; varying float vCr; varying float vAO; varying vec3 vWp;\nfloat hsh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat vno(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }\n' + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat mott = vno(vWp * .55) * .6 + vno(vWp * 1.7) * .4; diffuseColor.rgb *= .95 + .1 * mott; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.97, .86, .84), smoothstep(.45, .8, mott) * .35); diffuseColor.rgb *= 1. - .3 * vCr; diffuseColor.rgb = mix(diffuseColor.rgb, mix(uNail, uEdge, vNail.y), vNail.x);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .08 * (vno(vWp * 3.1) - .5), .2, vNail.x);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (uFine > .5) { float e = .35; vec3 q = vWp * 2.6; vec3 gq = vec3(vno(q + vec3(e,0,0)) - vno(q - vec3(e,0,0)), vno(q + vec3(0,e,0)) - vno(q - vec3(0,e,0)), vno(q + vec3(0,0,e)) - vno(q - vec3(0,0,e))); normal = normalize(normal - (viewMatrix * vec4(gq, 0.)).xyz * .045 * (1. - vNail.x)); }')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); vec3 warm = diffuseColor.rgb * vec3(1., .38, .26); reflectedLight.indirectDiffuse *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .55); reflectedLight.indirectSpecular *= vAO;\n  reflectedLight.indirectDiffuse += warm * (.16 * vAO + .3 * pow(1. - nv, 2.5)) * (1. - vNail.x * .6); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.directDiffuse * vec3(1.04, .95, .92), .5); }'); };
function buildHand(R, who) { const G = new THREE.Group(); G.add(new THREE.Mesh(handGeo(R, who.build === 'broad'), skinMat)); return G; }

let built = { box: new THREE.Box3(), rad: 30, infos: {} };
function disposeTree(g) { g.traverse(o => { if (o.geometry && !o.geometry.userData.keep && o.geometry !== beadGeo && o.geometry !== grainGeo) o.geometry.dispose(); if (o.material && o.material.map && o.userData.len) { o.material.map.dispose(); o.material.dispose(); } }); g.clear(); }
function build() { if (!ringSet()) return buildJewel(); buildRings(); }
function buildRings() { disposeTree(root); disposeTree(handG); const ws = wearers(), hand = UI.view === 'hand'; if (!ws.includes(UI.who)) UI.who = ws[0]; const show = hand ? [UI.who] : ws; built.infos = {};
  let lowest = 0; const xs = {}; if (show.length === 2) { const ra = circOf('a') / TAU + 3, rb = circOf('b') / TAU + 3; xs.a = -(ra + 2.5); xs.b = rb + 2.5; } else xs[show[0]] = 0;
  for (const w of ws) { const info = layout(w), R = info.R, G = new THREE.Group(); G.position.x = xs[w] ?? 0; let head = null; built.infos[w] = info;
    const vis = p => show.includes(w) && (!UI.alone || p.id === UI.sel), parts = {};
    for (const it of info.items) { const p = it.p; if (!parts[p.id]) { parts[p.id] = { g: new THREE.Group(), acc: { gem: [], sq: [], bead: new Map(), grain: new Map(), prong: new Map() } }; } }
    if (info.eng) { const pg = parts[info.eng.id]; head = buildHead(pg.g, pg.acc, info.eng, R + info.eng.dsize / TAU, S.gem); info.head = head; fitStack(info, head); }
    for (const it of info.items) { const p = it.p, pg = parts[p.id], Rp = R + p.dsize / TAU, bm = metalMat(bandMetal(p), finishOf(p) === 'milgrain' ? 'polished' : finishOf(p)), pol = metalMat(bandMetal(p), 'polished');
      const skipX = it.head ? (p.setting === 'cathedral' ? Math.max(head.fx, (Rp + p.thick) * .7) : head.fx) : 0, uc = UCUT && ['pave', 'half', 'full'].includes(p.row) ? rowAngles(p, Rp, skipX) : null;
      pg.g.add(new THREE.Mesh(bandGeo(Rp, p, it.zc, it.d, it.s, it.head, uc), [bm, pol]));
      rowStones(pg.g, pg.acc, p, Rp, it.zc, it.d, it.s, skipX, pol, it.head);
      if (finishOf(p) === 'milgrain') milgrain(pg.g, pg.acc, p, Rp, it.zc, it.d, it.s, pol, it.head);
      if (it.band && p.tip !== 'none' && it.fit) { const tl = p.tip === 'marquise' ? 3.4 : 2, tw = p.tip === 'marquise' ? 1.7 : 2, zt = it.zc + (it.d ? it.d[0] * it.s : 0) + it.s * (p.width / 2 + tl / 2 - .75), yt = Rp + p.thick - .1, tm = metalMat(headMetal(p), 'polished');
        seat(pg.g, { shape: p.tip === 'marquise' ? 'marquise' : 'round', L: tl, W: tw, cx: 0, cz: zt, yg: yt + .5, y0: yt - .4, style: 'peg', prongN: 4, halfBand: tl, mat: tm, gem: S.gem });
        for (const sg of [-1, 1]) for (let q = 1; q <= 2; q++) { const xx = sg * (tw / 2 + .2 + (q - 1) * 1.25 + .6), th = Math.asin(xx / (Rp + p.thick)), i = ((Math.round(th / TAU * NTH) % NTH) + NTH) % NTH; pg.acc.gem.push(mAt((Rp + p.thick + .1) * Math.sin(th), (Rp + p.thick + .1) * Math.cos(th), it.zc + (it.d ? it.d[i] * it.s : 0) + it.s * (p.width / 2 - .1), 1.25 - (q - 1) * .2, -th)); } }
      if (p.role === 'enhancer' && it.s === 1) for (const a of [150, 210]) { const r = Rp + info.eng.thick + .35, x = r * Math.sin(a * D2R), y = r * Math.cos(a * D2R), zz = info.eng.width / 2 + p.width / 2; rod(pg.g, new THREE.Vector3(x, y, -zz), new THREE.Vector3(x, y, zz), .45, .45, pol); }
      if (S.engrave.text && (S.engrave.pid || info.items[0].p.id) === p.id && !hand && (it.s === 1 || p.role !== 'enhancer') && show.includes(w) && S.pieces.some(q => q.id === (S.engrave.pid || S.pieces[0].id) && q.id === p.id)) { const em = engraveMesh(Rp, p, it.zc, S.engrave.text); if (em) { pg.g.add(em); info.engLen = em.userData.len; } }
      lowest = Math.max(lowest, Rp + p.thick); }
    for (const id in parts) { const p = piece(id); flush(parts[id].g, parts[id].acc, S.gem, metalMat(bandMetal(p), 'polished').color); if (vis(p)) G.add(parts[id].g); else disposeTree(parts[id].g); }
    root.add(G); }
  built.box.setFromObject(root); if (built.box.isEmpty()) built.box.set(new THREE.Vector3(-10, -10, -3), new THREE.Vector3(10, 10, 3));
  const sz = built.box.getSize(new THREE.Vector3()), ct = built.box.getCenter(new THREE.Vector3());
  floorG.visible = !hand; BRAND.mesh.material.opacity = UI.cam === 'inside' ? 0 : MAKER_FLOOR_PRINT.opacity; floorG.position.y = -lowest - .06; shadow.position.set(ct.x, 0, ct.z); reflG.visible = false; if (!hand) bakeFloor(built.box, floorG.position.y); controls.maxPolarAngle = hand ? PI * .62 : PI * .47; if (UI.view === 'side') { BRAND.mesh.quaternion.copy(BRAND.qSide); BRAND.mesh.position.set(built.box.max.x + 5 + BRAND.Dd / 2, .02, ct.z); } else { BRAND.mesh.quaternion.copy(BRAND.qFront); BRAND.mesh.position.set(ct.x, .02, built.box.min.z - 5 - BRAND.Dd / 2); }
  if (hand) { const who = S.who[UI.who]; skinMat.color.set(TONES[who.tone]); nailCol.set(TONES[who.tone]).lerp(new THREE.Color('#f2c4bd'), .45).multiplyScalar(1.04); nailEdge.set(TONES[who.tone]).lerp(new THREE.Color('#f7f1ea'), .75); handG.add(buildHand(circOf(UI.who) / TAU, who)); }
  const rad = sz.length() / 2; if (Math.abs(rad - built.rad) / built.rad > .12) { built.rad = rad; frame(false); } built.rad0 = rad; dirty = true; }

/* ═══ 💎 the other pieces (V2, owner 22 Dec 2026: "keep building the next versions of the makers") ═══
   Earrings are made from the ring's own parts — the same cut stones and gem light, the same heads (prongs, basket, bezel,
   halo), the same metals and finishes — and stood up facing the camera, as a jeweller shows a pair on a display. Each
   piece is built "face up" (y = towards the viewer, z = up towards the ear) and turned to stand. */
const jHead = c => (c.metal === 'two' ? 'white' : c.metal), jBody = c => (c.metal === 'two' ? 'yellow' : c.metal);
const jPiece = (c, shape, stone, setting, prongs) => ({ role: 'eng', shape, stone, setting, prongs, height: 'low', width: 1.6, thick: .5, profile: 'comfort', metal: null, finish: null });
function earring(E, acc, c) { const head = metalMat(jHead(c), 'polished'), body = metalMat(jBody(c), c.finish === 'milgrain' ? 'polished' : c.finish), wire = .8;
  const tube = (pts, r, closed = false) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal'), closed ? 200 : 64, r, 10, closed), body);
  const link = (z, r = 1.1) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, .32, 8, 24), head); m.position.set(0, -.2, z); m.rotation.y = PI / 2; E.add(m); };
  const back = (y0) => { if (c.back === 'push') { rod(E, new THREE.Vector3(0, y0, 0), new THREE.Vector3(0, -10.5, 0), wire / 2, wire / 2, head); ball(E, new THREE.Vector3(0, -8.2, 0), 3, head, .18); }
    if (c.back === 'screw') { rod(E, new THREE.Vector3(0, y0, 0), new THREE.Vector3(0, -10.5, 0), .45, .45, head); rod(E, new THREE.Vector3(0, -7.6, 0), new THREE.Vector3(0, -9, 0), 1.9, 1.9, head); ball(E, new THREE.Vector3(0, -9, 0), 1.9, head, .15); } };
  let focus = null;
  if (c.style === 'hoop') { const R0 = (c.hoop - c.wire) / 2, r = c.wire / 2, pts = []; for (let i = 0; i < 96; i++) { const a = i / 96 * TAU; pts.push([R0 * Math.sin(a), 0, -R0 + R0 * Math.cos(a)]); }
    E.add(tube(pts, r, true)); rod(E, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -3.2, -.6), .35, .35, head);   /* the hinge's post, behind the top */
    const row = hoopRow(c), sq = c.row === 'channel', pol = metalMat(jBody(c), 'polished');
    for (const th of row.angles) { const a = PI + th, x = R0 * Math.sin(a), z = -R0 + R0 * Math.cos(a); (sq ? acc.sq : acc.gem).push(new THREE.Matrix4().compose(_v.set(x, r - .06, z), _q.setFromAxisAngle(_up, a), _sc.set(row.ds, row.ds, row.ds)).clone()); }
    if (!sq) for (let i = 0; i + 1 < row.angles.length; i++) { const a = PI + (row.angles[i] + row.angles[i + 1]) / 2, x = R0 * Math.sin(a), z = -R0 + R0 * Math.cos(a); for (const e of [-1, 1]) addBead(acc, pol, x + Math.sin(a) * e * row.ds * .52, r - .02, z + Math.cos(a) * e * row.ds * .52, .13); }
    focus = { at: new THREE.Vector3(0, 0, -2 * R0), r: Math.max(6, c.hoop * .45) }; return focus; }
  const main = jPiece(c, c.shape, c.stone, c.setting, c.prongs), { L } = stoneDims(main);
  if (c.style === 'stud') { const h = buildHead(E, acc, main, 0, c.gem); back(.4); return { at: new THREE.Vector3(0, h.yg, 0), r: Math.max(6, L * 1.3) }; }
  /* a drop: what sits at the ear (a small stone, or a plain metal dot), the hook or post, a bar and two links down to the stone */
  let zTop = 0;
  if (c.top) { const t = jPiece(c, 'round', EAR_TOP, 'prong', 4); buildHead(E, acc, t, 0, c.gem); zTop = -EAR_TOP / 2 - .6; } else { ball(E, new THREE.Vector3(0, .3, 0), 1.2, head, .55); zTop = -1.1; }
  if (c.back === 'hook') E.add(tube([[0, -.4, 0], [0, -.5, 3], [0, -1.6, 7], [0, -4.4, 8.6], [0, -7, 6.6], [0, -8, 2], [0, -8, -3.5]], wire / 2));
  else if (c.back === 'lever') { E.add(tube([[0, -.4, 0], [0, -.5, 3.6], [0, -2.6, 6.4], [0, -5.4, 4.8], [0, -6, 0], [0, -5.6, -3.4]], wire / 2)); ball(E, new THREE.Vector3(0, -5.2, -1.8), 2.2, head, .3); }
  else back(.4);
  const stoneTop = -(c.drop - L) - (c.setting === 'halo' ? 1.8 : .5);
  link(zTop - .9); if (stoneTop < zTop - 2.4) rod(E, new THREE.Vector3(0, -.2, zTop - 1.8), new THREE.Vector3(0, -.2, stoneTop + 1.8), .45, .45, body); link(stoneTop + .9);
  /* the stone's own small stones (a halo) are flushed into its own group, so they hang with it */
  const D = new THREE.Group(), dacc = { gem: [], sq: [], bead: new Map(), grain: new Map(), prong: new Map() }; D.position.z = -(c.drop - L / 2); E.add(D); const h = buildHead(D, dacc, main, 0, c.gem); flush(D, dacc, c.gem, head.color);
  return { at: new THREE.Vector3(0, h.yg, -(c.drop - L / 2)), r: Math.max(6, L * 1.4) }; }
/* 💎 a necklace (V2 step 2) is laid flat on the studio floor, as a jeweller lays one out: the chain in a soft drop shape
   at its true length, the clasp at the top, the pendant (the ring's own head and stone, face up) at the bottom. The
   links are instanced (hundreds of links are one draw), so it stays quick on a phone. */
function necklacePath(lenMm) { const P = (A, n = 240) => { const pts = []; for (let i = 0; i < n; i++) { const t = i / n * TAU, pinch = .8 + .2 * (1 + Math.cos(t)) / 2; pts.push(new THREE.Vector3(A * Math.sin(t) * pinch, 0, A * 1.08 * Math.cos(t))); } return pts; };
  const per = pts => pts.reduce((a, p, i) => a + p.distanceTo(pts[(i + 1) % pts.length]), 0); const A = lenMm / per(P(1));
  return new THREE.CatmullRomCurve3(P(A), true, 'centripetal'); }
function necklace(G, acc, c) { const body = metalMat(jBody(c), c.finish), head = metalMat(jHead(c), 'polished'), w = c.width, curve = necklacePath(c.length * 10), L = curve.getLength(), y = w / 2;
  const at = u => curve.getPointAt(((u % 1) + 1) % 1), tan = u => curve.getTangentAt(((u % 1) + 1) % 1);
  /* where the chain leaves room for the clasp (at the top); it runs on through the pendant's bail */
  const gapClasp = 7 / L, fixed = c.pendant && c.bail === 'fixed';
  const skip = u => Math.min(u, 1 - u) < gapClasp;
  if (c.chain === 'snake' || c.chain === 'rope') { const pts = curve.getSpacedPoints(Math.ceil(L / .6)).slice(0, -1);
    const strand = (off, ph) => { const out = []; for (let i = 0; i < pts.length; i++) { const u = i / pts.length; if (skip(u)) continue; const p = pts[i], t = tan(u), n = new THREE.Vector3(-t.z, 0, t.x), a = ph + u * L / (w * 1.9) * TAU; out.push(p.clone().addScaledVector(n, Math.cos(a) * off).setY(y + Math.sin(a) * off)); } return out; };
    const tube = (pts2, r) => { const segs = []; let run = [pts2[0]]; for (let i = 1; i < pts2.length; i++) { if (pts2[i].distanceTo(pts2[i - 1]) > 2) { segs.push(run); run = []; } run.push(pts2[i]); } segs.push(run);
      for (const sg of segs) if (sg.length > 3) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sg), sg.length * 2, r, c.chain === 'snake' ? 12 : 8, false), body)); };
    if (c.chain === 'snake') tube(strand(0, 0), w / 2); else for (const ph of [0, PI * 2 / 3, PI * 4 / 3]) tube(strand(w * .24, ph), w * .27);
  } else { const d = c.chain === 'box' ? w * .2 : c.chain === 'curb' ? w * .28 : w * .24, len = c.chain === 'box' ? w : w * 1.45, pitch = c.chain === 'box' ? w * .52 : len - 2 * d * (c.chain === 'curb' ? .7 : 1);
    const geo = c.chain === 'box' ? new THREE.TorusGeometry(w / 2 - d / 2, d / 2, 4, 4) : new THREE.TorusGeometry(1, d / 2 / (len / 2 - d / 2) , 6, 18);
    const n = Math.floor(L / pitch), mats = []; for (let i = 0; i < n; i++) { const u = (i + .5) / n; if (skip(u)) continue; const p = at(u), t = tan(u), yaw = Math.atan2(t.x, t.z);
      const stand = c.chain === 'curb' ? .25 * (i % 2 ? 1 : -1) : i % 2 ? PI / 2 : 0, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw - PI / 2, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2 + stand));
      const sc = c.chain === 'box' ? _sc.set(1, 1, 1) : _sc.set(len / 2 - d / 2, (w / 2 - d / 2) * (c.chain === 'curb' ? 1.15 : 1), len / 2 - d / 2);
      mats.push(new THREE.Matrix4().compose(_v.set(p.x, c.chain === 'curb' ? d / 2 + .02 : (i % 2 ? w / 2 : d / 2 + .02), p.z), c.chain === 'box' ? q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI / 4)) : q, sc).clone()); }
    const im = new THREE.InstancedMesh(geo, body, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; G.add(im); }
  /* the clasp at the top, along the chain */
  const top = at(0), tq = tan(0), ax = new THREE.Vector3(tq.x, 0, tq.z).normalize(), a0 = top.clone().addScaledVector(ax, -6), a1 = top.clone().addScaledVector(ax, 6);
  if (c.clasp === 'box') { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(3, w * 2.4), Math.max(2, w * 1.6), 7), head); m.position.copy(top).setY(Math.max(1, w * .8)); m.rotation.y = Math.atan2(ax.x, ax.z); G.add(m); }
  else { const r = c.clasp === 'spring' ? 2.6 : 2.2, ring = new THREE.Mesh(new THREE.TorusGeometry(r, .45, 8, 28), head); ring.position.copy(a0.clone().lerp(top, .55)).setY(.5); ring.rotation.x = PI / 2; ring.scale.set(c.clasp === 'lobster' ? .75 : 1, 1, 1); ring.rotation.z = -Math.atan2(ax.z, ax.x); G.add(ring); if (c.clasp === 'lobster') ball(G, ring.position.clone().addScaledVector(ax, -r).setY(.8), .9, head, .7); }
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.4, .4, 8, 20), head); ring2.position.copy(a1.clone().lerp(top, .4)).setY(.45); ring2.rotation.x = PI / 2; G.add(ring2);
  if (!c.pendant) { const b = at(.5); return { at: new THREE.Vector3(b.x, y, b.z), r: Math.max(8, w * 8) }; }
  /* the pendant: the ring's own head, face up, hanging from its bail at the lowest point (nearest the camera) */
  const p = jPiece(c, c.shape, c.stone, c.setting, c.prongs), { L: sL } = stoneDims(p), b = at(.5), halo = c.setting === 'halo' ? 1.8 : .5, D = new THREE.Group(), dacc = { gem: [], sq: [], bead: new Map(), grain: new Map(), prong: new Map() };
  const loopR = Math.max(1.6, w * .9), zc = b.z - loopR - .6 - sL / 2 - halo;
  if (fixed) { const lp = new THREE.Mesh(new THREE.TorusGeometry(loopR, .45, 8, 24), head); lp.position.set(b.x, loopR * .7, b.z - .2); lp.rotation.y = PI / 2; G.add(lp); }
  else { const lp = new THREE.Mesh(new THREE.TorusGeometry(loopR + w * .3, .55, 8, 24), head); lp.position.set(b.x, .6, b.z - loopR * .3); lp.rotation.x = PI / 2; lp.scale.set(.7, 1, 1); G.add(lp); }
  rod(G, new THREE.Vector3(b.x, .5, b.z - loopR - .2), new THREE.Vector3(b.x, .5, zc + sL / 2 + halo * .6), .45, .45, head);
  D.position.set(b.x, 0, zc); G.add(D); const h = buildHead(D, dacc, p, 0, c.gem); flush(D, dacc, c.gem, head.color);
  return { at: new THREE.Vector3(b.x, h.yg, zc), r: Math.max(7, sL * 1.5) }; }
/* 💎 a headpiece (V2 step 3): a tiara, headband or comb, standing as on a jeweller's display — the band follows the
   front of a head (an ellipse, a bride's or a child's), the frame rises above it, and the metal motif (leaves, a vine,
   scrolls or clean bars) fills the frame. The small stones are the ring's own cut melee, facing out; the pearls are one
   instanced, lustrous sphere. Everything repeated is instanced. */
const pearlGeo = new THREE.SphereGeometry(1, 28, 20); pearlGeo.userData.keep = true;
const pearlMat = () => { if (!mats.has('pearl')) mats.set('pearl', new THREE.MeshPhysicalMaterial({ color: '#f3eee4', roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, sheen: .6, sheenColor: new THREE.Color('#ffe8ee'), sheenRoughness: .4, iridescence: .3, iridescenceIOR: 1.6, envMapIntensity: 1.1 })); return mats.get('pearl'); };
function headpiece(G, acc, c) { const body = metalMat(jBody(c), c.finish), pol = metalMat(jHead(c), 'polished'), l = headLayout(c), child = c.wearer === 'child';
  const A = u => u * l.phi, P = (u, y = 0) => new THREE.Vector3(l.rx * Math.sin(A(u)), y, -l.rz * Math.cos(A(u)));
  const T = u => new THREE.Vector3(l.rx * Math.cos(A(u)), 0, l.rz * Math.sin(A(u))).normalize(), N = u => new THREE.Vector3(Math.sin(A(u)) / l.rx, 0, -Math.cos(A(u)) / l.rz).normalize();
  const h = u => headHeightAt(c, l.H, u), n = Math.max(24, Math.round(l.arc / 2));
  const tube = (pts, r, mat = body) => { if (pts.length < 2) return; G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(8, pts.length * 3), r, 8, false), mat)); };
  const along = (f, k = n) => Array.from({ length: k + 1 }, (_, i) => f(-1 + 2 * i / k));
  /* where a point of the motif lies: s mm along the band from u, y mm up, a little proud of the face */
  const at = (u, s, y, out = 0) => P(u, y).addScaledVector(T(u), s).addScaledVector(N(u), out);
  tube(along(u => P(u, 0)), child ? .9 : 1.1);
  tube(along(u => P(u, h(u))), .65);
  const scR = Math.max(2, Math.min(l.H / 2 - .4, 11)), stations = Math.max(3, Math.round(l.arc / (c.motif === 'scroll' ? Math.max(8, scR * 1.5) : 6))), leafMat = c.finish === 'polished' ? body : metalMat(jBody(c), 'polished');
  /* a leaf: a flattened bead, its length along dir, its face turned out and tipped up to catch the studio's top light */
  const leaf = (p, dir, len, out) => { const yb = dir.clone().normalize(), zb = out.clone().add(new THREE.Vector3(0, .8, 0)).normalize(); zb.addScaledVector(yb, -zb.dot(yb)).normalize(); const xb = new THREE.Vector3().crossVectors(yb, zb);
    const m = new THREE.Matrix4().makeBasis(xb.multiplyScalar(len * .32), yb.multiplyScalar(len / 2), zb.multiplyScalar(len * .1)).setPosition(p); if (!acc.bead.has(leafMat)) acc.bead.set(leafMat, []); acc.bead.get(leafMat).push(m); };
  for (let i = 0; i <= stations; i++) { const u = -1 + 2 * i / stations, H = h(u), t = T(u), o = N(u);
    if (c.motif === 'bars') tube([P(u, .3), P(u, H - .3)], .42);
    if (c.motif === 'leaf') { tube([P(u, .3), P(u, H * .9)], .35); for (const [k, sg] of [[.38, -1], [.66, 1], [.86, -1]]) { const y = H * k, len = Math.min(5.5, Math.max(2.4, H * .22)); leaf(at(u, sg * len * .32, y + len * .3, .4), new THREE.Vector3(0, 1, 0).addScaledVector(t, sg * .9), len, o); } }
    if (c.motif === 'scroll' && H > 5) { const R = Math.min(scR, H / 2 - .4), cy = H / 2, sg = i % 2 ? 1 : -1, pts = []; for (let k = 0; k <= 28; k++) { const a = k / 28 * PI * 2.6, r = R * (1 - .62 * k / 28); pts.push(at(u, sg * r * Math.cos(a), cy + r * Math.sin(a), .1)); } tube(pts, .38); } }
  if (c.motif === 'vine') { const waves = Math.max(3, Math.round(l.arc / 16)), pts = along(u => { const ph = (u + 1) / 2 * waves * TAU; return P(u, h(u) * (.5 + .2 * Math.sin(ph))).addScaledVector(N(u), .3); }, n * 2); tube(pts, .42);
    for (let k = 0; k < waves * 4; k++) { const u = -1 + (k + .5) / (waves * 4) * 2, ph = (u + 1) / 2 * waves * TAU, H = h(u), y = H * (.5 + .2 * Math.sin(ph)), len = Math.min(6, Math.max(2.6, H * .24)), sg = k % 2 ? 1 : -1; leaf(at(u, 0, y + sg * len * .45, .5), new THREE.Vector3(0, sg, 0).addScaledVector(T(u), .7), len, N(u)); } }
  /* the stones: set into the face just under the top, each in a small cup, facing out */
  for (const u of l.stones) { const p = at(u, 0, h(u) - c.stone * .62 - .5, .55), o = N(u); acc.gem.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(_up, o), _sc.set(c.stone, c.stone, c.stone)).clone()); addBead(acc, pol, p.x - o.x * c.stone * .45, p.y, p.z - o.z * c.stone * .45, c.stone * .5); }
  /* the pearls: perched on the top rail on a short peg */
  if (l.pearls.length) { const im = new THREE.InstancedMesh(pearlGeo, pearlMat(), l.pearls.length); l.pearls.forEach((u, i) => { const r = c.pearl / 2, top = h(u); rod(G, P(u, top), P(u, top + r * .6), .3, .3, pol); im.setMatrixAt(i, new THREE.Matrix4().compose(P(u, top + r + .2), _q.identity(), _sc.set(r, r, r))); }); im.instanceMatrix.needsUpdate = true; G.add(im); }
  /* a comb's teeth, behind the band */
  for (let i = 0; i < l.tines; i++) { const u = -.92 + 1.84 * i / Math.max(1, l.tines - 1); rod(G, at(u, 0, 0, -1.2), at(u, 0, -l.tineMm, -2.2), .62, .45, body); }
  const mid = h(0); return { at: P(0, mid * .6), r: Math.max(14, mid * 1.4) }; }
function buildJewel() { disposeTree(root); disposeTree(handG); built.infos = {}; const c = S, G = new THREE.Group(), acc = () => ({ gem: [], sq: [], bead: new Map(), grain: new Map(), prong: new Map() });
  let focus = null;
  if (c.kind === 'earrings') { const span = c.style === 'hoop' ? c.hoop : stoneDims(jPiece(c, c.shape, c.stone, c.setting, c.prongs)).W + (c.setting === 'halo' ? 4 : 1.6), dx = span / 2 + Math.max(4, span * .3);
    for (const sx of [-1, 1]) { const E = new THREE.Group(), a = acc(), f = earring(E, a, c); flush(E, a, c.gem, metalMat(jHead(c), 'polished').color); E.rotation.x = -PI / 2; E.position.x = sx * dx; G.add(E); if (sx < 0) focus = f && { at: new THREE.Vector3(-dx + f.at.x, f.at.z, -f.at.y), r: f.r }; } }
  if (c.kind === 'necklace') { const a = acc(); focus = necklace(G, a, c); flush(G, a, c.gem, metalMat(jHead(c), 'polished').color); }
  if (c.kind === 'headpiece') { const a = acc(); focus = headpiece(G, a, c); flush(G, a, c.gem, metalMat(jHead(c), 'polished').color); }
  root.add(G); built.focus = focus;
  built.box.setFromObject(root); if (built.box.isEmpty()) built.box.set(new THREE.Vector3(-10, -10, -3), new THREE.Vector3(10, 10, 3));
  /* a flat-laid necklace rests on the floor; a pair of earrings stands just above it */
  const flat = c.kind === 'necklace', sz = built.box.getSize(new THREE.Vector3()), ct = built.box.getCenter(new THREE.Vector3()), fy = built.box.min.y - (flat ? .05 : 3), bb = built.box.clone(); bb.min.y = fy;
  floorG.visible = true; BRAND.mesh.material.opacity = MAKER_FLOOR_PRINT.opacity; floorG.position.y = fy; shadow.position.set(ct.x, 0, ct.z); reflG.visible = false; bakeFloor(bb, fy); controls.maxPolarAngle = flat ? PI * .47 : PI * .55;
  if (UI.view === 'side') { BRAND.mesh.quaternion.copy(BRAND.qSide); BRAND.mesh.position.set(built.box.max.x + 5 + BRAND.Dd / 2, .02, ct.z); } else { BRAND.mesh.quaternion.copy(BRAND.qFront); BRAND.mesh.position.set(ct.x, .02, built.box.min.z - 5 - BRAND.Dd / 2); }
  const rad = sz.length() / 2; if (Math.abs(rad - built.rad) / built.rad > .12) { built.rad = rad; frame(false); } built.rad0 = rad; dirty = true; }

/* ═══ camera, views, the loop ═══ */
const VIEW = { front: [0, .93, -.37], side: [.93, .3, -.22], hand: [-.1, .9, -.42], inside: [.15, .5, .86], close: [.45, .62, -.64] };
/* 💎 the other pieces stand up facing the camera (as on a jeweller's display), so they are looked at from the front, low */
const JVIEW = { front: [0, .3, -.95], side: [.9, .26, -.35], close: [.22, .26, -.94] };
const PR0 = Math.min(window.devicePixelRatio || 1, PRCAP); let curPR = PR0, slow = 0, lastDraw = 0; const setPR = v => { if (v === curPR) return; curPR = v; renderer.setPixelRatio(v); renderer.setSize(stage.clientWidth, stage.clientHeight, false); };
let stillBusy = false, lastMove = 0, wasMoving = false, camAnim = null, dirty = true, lastAct = performance.now(), lastT = 0, frames = 0;
function frame(anim = true, v = UI.cam || UI.view) { const jewel = !ringSet(), stand = jewel && S.kind !== 'necklace'; if (jewel && !JVIEW[v]) v = 'front'; const dir = new THREE.Vector3(...(stand ? JVIEW : VIEW)[v]).normalize(), ct = built.box.getCenter(new THREE.Vector3()), sz = built.box.getSize(new THREE.Vector3()); let rad = sz.length() / 2, tgt = ct.clone(); if (v === 'front' || v === 'side') { const bx = built.box.clone(); if (v === 'side') bx.max.x += 5 + BRAND.Dd; else bx.min.z -= 5 + BRAND.Dd; bx.getCenter(tgt); tgt.y = ct.y; rad = bx.getSize(new THREE.Vector3()).length() / 2 * .88; }
  const R = circOf(UI.who) / TAU; if (jewel && v === 'close' && built.focus) { rad = built.focus.r; tgt.copy(built.focus.at); } else if (v === 'hand') { rad = R * 7; tgt.set(-R * 1.2, R, R * 1.2); } if (v === 'inside') { rad *= .8; tgt.y -= R * .5; } if (v === 'close' && !jewel) { const h = built.infos[UI.who]?.head; rad = h ? Math.max(6, h.L * 1.1) : rad * .6; if (h) tgt.set(ct.x, h.yg, 0); }
  const asp = camera.aspect, half = camera.fov * D2R / 2, lim = Math.min(half, Math.atan(Math.tan(half) * asp)), dist = rad / Math.sin(lim) * (v === 'front' || v === 'side' ? 1.12 : 1), to = tgt.clone().addScaledVector(dir, dist);
  controls.minDistance = dist * .3; controls.maxDistance = dist * 2.2;
  if (!anim) { camera.position.copy(to); controls.target.copy(tgt); controls.update(); camAnim = null; } else camAnim = { t0: performance.now(), p0: camera.position.clone(), g0: controls.target.clone(), p1: to, g1: tgt }; dirty = true; lastAct = performance.now(); }
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); frame(false); }
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null; ro?.observe(stage);
const onCtl = () => { dirty = true; lastMove = performance.now(); }, onDirty = () => { dirty = true; }, onAct = () => { lastAct = performance.now(); }, ACT_EVENTS = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'];
controls.addEventListener('change', onCtl); addEventListener('scroll', onDirty, { passive: true }); document.addEventListener('visibilitychange', onDirty); for (const e of ACT_EVENTS) addEventListener(e, onAct, { passive: true });
const onLost = e => { e.preventDefault(); disposed = true; opts.onLost?.(); }; canvas.addEventListener('webglcontextlost', onLost);
/* render on change only: a 30 fps ceiling while something moves, nothing drawn while nothing changes */
/* what a moving frame gives up, all of it restored for the frame at rest: the gems follow white light for 3 bounces (2 in
   the small stones) instead of red, green and blue for 12; the skin drops its fine pore relief; and on a sharp screen the
   frame is drawn at 1.5 pixels per point instead of 2 (still finer than the eye follows in motion), lower again if late */
const PRM = Math.min(PR0, 1.5);
function motion(moving) { GEMU.nb.value = moving ? 3 : 12; GEMU.nbS.value = moving ? 2 : 4; GEMU.fire.value = moving ? 0 : 1; skinU.fine.value = moving ? 0 : 1; setPR(moving ? (slow > 5 ? Math.max(1, PR0 * .6) : PRM) : PR0); }
function tick(now) { if (disposed) return; raf = requestAnimationFrame(tick); if (stillBusy) return; const idle = now - lastAct > 15000, busy = camAnim || UI.spin; if (now - lastT < (idle && !busy ? 250 : 33)) return; lastT = now;
  if (camAnim) { const t = clamp((now - camAnim.t0) / 420, 0, 1), e = t * t * (3 - 2 * t); camera.position.lerpVectors(camAnim.p0, camAnim.p1, e); controls.target.lerpVectors(camAnim.g0, camAnim.g1, e); controls.update(); if (t >= 1) camAnim = null; dirty = true; }
  if (UI.spin) { controls.autoRotate = true; controls.update(); dirty = true; } else controls.autoRotate = false;
  /* Gems on phones: while the view moves, each stone follows white light for 4 bounces and splits the colours only where
     the light leaves. The frame drawn when it comes to rest follows red, green and blue separately for up to 12 bounces.
     Nothing is drawn again until something changes. */
  const moving = !!busy || now - lastMove < 220; if (!moving && wasMoving) dirty = true; wasMoving = moving;
  if (!dirty) return;
  /* a slow device: if moving frames keep arriving late, draw them at a lower pixel ratio; the frame at rest is always full */
  if (moving && lastDraw && now - lastDraw > 58) slow = Math.min(12, slow + 1); else if (moving) slow = Math.max(0, slow - 1); lastDraw = moving ? now : 0; motion(moving);
  renderer.render(scene, camera); dirty = false; frames++; }
let raf = requestAnimationFrame(tick), disposed = false;
/* make the default hands ahead of time, while nothing is happening, so the first "On the hand" opens at once */
{ const warm = () => { if (disposed) return; if (performance.now() - lastAct < 2500 || !S.who) return setTimeout(warm, 1500); const w = ['a', 'b'].find(w => !handCache.has((circOf(w) / TAU).toFixed(2) + (S.who[w].build === 'broad' ? 'b' : 's'))); if (!w) return; handGeo(circOf(w) / TAU, S.who[w].build === 'broad'); setTimeout(warm, 1200); };
  setTimeout(warm, 3000); }
/* "See it real": a finer still of the view as it stands. Not a path trace: the same scene drawn 24 times a hair apart and
   averaged (smooth edges), at up to three times the size, with the gems following red, green and blue light separately
   and for every bounce. The live view comes back unchanged on Close. */
/* opts: onProgress(0-1); returns { url, w, h, ms } (an object URL the caller revokes), or null when cancelled or failed */
async function seeReal(onProgress, cancelled) { if (stillBusy || disposed) return null; stillBusy = true; let out = null;
  const next = () => new Promise(r => setTimeout(r, 16)), cw = stage.clientWidth, ch = stage.clientHeight, k = Math.min(3, 1700 / Math.max(cw, ch, 1)), w = Math.round(cw * k), h = Math.round(ch * k), N = 24, t0 = performance.now();
  try { await next(); GEMU.nb.value = 12; GEMU.nbS.value = 4; GEMU.fire.value = 1; skinU.fine.value = 1; curPR = 1; renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    for (let i = 0; i < N; i++) { /* a spread of sub-pixel offsets (a 2-3 Halton set) */ let jx = 0, jy = 0, f = .5, q = i + 1; while (q) { jx += f * (q & 1); q >>= 1; f /= 2; } f = 1 / 3; q = i + 1; while (q) { jy += f * (q % 3); q = Math.floor(q / 3); f /= 3; }
      camera.setViewOffset(w, h, jx - .5, jy - .5, w, h); renderer.render(scene, camera); g.globalAlpha = 1 / (i + 1); g.drawImage(renderer.domElement, 0, 0); onProgress?.((i + 1) / N); await next(); if (disposed || cancelled?.()) throw new Error('closed'); }
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) throw new Error('no picture'); out = { url: URL.createObjectURL(blob), w, h, ms: performance.now() - t0 };
  } catch (e) { out = null; }
  if (!disposed) { camera.clearViewOffset(); curPR = -1; setPR(PR0); resize(); } stillBusy = false; dirty = true; return out; }

/* ═══ what the page asks (lib/ring-3d/types.ts) ═══ */
/* How each band of each hand sits on its setting, for the Fit and Check steps' lines (the plan's §5 rules the 3D measures). */
function fitInfo() { const out = {}; for (const w of Object.keys(built.infos)) { const info = built.infos[w]; if (!info) continue; const e = info.eng, h = info.head;
    out[w] = { circ: circOf(w), engLen: info.engLen || 0, raisedTo: e && h && h.clr > HEIGHTS[e.height] + .05 ? h.clr : null,
      fits: (info.fits || []).map(f => ({ pid: f.p.id, side: f.s, mode: f.mode, under: !!f.under, gap: f.gap, depth: f.depth })) }; }
  return out; }
function show(config) { const was = ringSet(); S = config; if (ringSet() && !piece(UI.sel)) UI.sel = S.pieces[0].id; if (was !== ringSet() && !ringSet() && UI.view === 'hand') UI.view = 'front'; build(); if (was !== ringSet()) frame(true); dirty = true; lastAct = performance.now(); }
function look(v) { const camWas = UI.cam, viewWas = UI.view; Object.assign(UI, v); if (!ringSet() && (UI.view === 'hand' || UI.cam === 'inside')) { UI.view = 'front'; UI.cam = UI.cam === 'inside' ? null : UI.cam; } if (ringSet() && !piece(UI.sel)) UI.sel = S.pieces[0].id; build(); if (UI.cam !== camWas || UI.view !== viewWas || 'who' in v || 'alone' in v) frame(true); dirty = true; lastAct = performance.now(); }
function capture() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/webp', .86); }
function dispose() { disposed = true; if (raf) cancelAnimationFrame(raf); ro?.disconnect(); controls.removeEventListener('change', onCtl); removeEventListener('scroll', onDirty); document.removeEventListener('visibilitychange', onDirty); for (const e of ACT_EVENTS) removeEventListener(e, onAct); canvas.removeEventListener('webglcontextlost', onLost);
  controls.dispose(); disposeTree(root); disposeTree(handG); reflG.clear(); for (const m of mats.values()) m.dispose?.(); for (const m of reflMats.values()) m.dispose?.(); pearlGeo.dispose(); setFloorPrint(null); scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
resize(); build(); frame(false); queueMicrotask(() => { if (!disposed) opts.onReady?.(); });
return { show, look, fits: fitInfo, seeReal, capture, setFloorPrint, resize, dispose };
}
