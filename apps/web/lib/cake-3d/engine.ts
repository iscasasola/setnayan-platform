// @ts-nocheck
/**
 * 🎂 THE CAKE STUDIO ENGINE — the approved 3D cake (Setnayan-specs `prototypes/cake_3d_detail_2026-11-28/
 * cake_3d_detail_fable.html`, v2 at 584f5389 plus the batch-3 fixes at 5434f075), ported into the app.
 *
 * What makes it look like the drawing (owner: "keep quality of details this good"):
 *   · a full texture set per finish (colour, bumps, shine), tinted to the couple's colour (`tex/*.webp` → `/cake-3d/tex/`);
 *   · the studio light: one RGBE studio map through PMREM, ACES tone mapping, one soft key light;
 *   · every tier a profile swept round its pan (lathe tiers with a small rounded lip) — solid cylinders stacked flat,
 *     with ONLY a thin contact line where a tier sits (3% of the tier's height), never a wide dark band;
 *   · every accent modelled on the device from the tier's own outline (ribbon, pearls, drip, gold leaf, ruffles,
 *     sugar flowers), plus the whole-cake pieces (flower cascade, ribbon spiral, pearl strand, toppers, plaque,
 *     cupcakes round the base, the cupcake tower), near and far versions where the batch-3 speed fix made them.
 *
 * What changed from the prototype, and only this: the prototype drew ONE fixed 3-tier cake with one shape and the same
 * accents on every tier. The app's cake is `CakeFigureSpec` (lib/cake-config.ts — the ONE figure model 2D and 3D both
 * draw): 1–10 tiers, a shape, height, accent and real/display role PER TIER, the cut tier, a flowing accent across a
 * range of tiers, one topper, the monogram, cupcakes. `layoutCake` turns the spec into the prototype's layout (6/8/10 in
 * pans and up, 4 in tiers, 6 in tall), and every prototype parameter that was picked per bottom/middle/top tier is read
 * by the tier's place in the cake (`pick3`). The Today side, the page's buttons, the query-string proof hooks and the
 * close-up fly are gone; the turntable turns once into place and then draws only when something changes (v6 motion and
 * the phone budget: nothing loops).
 *
 * `// @ts-nocheck`: like `lib/monogram-studio/engine.ts`, this is the verified prototype ported working-as-is; typing
 * ~120 loose geometry helpers would risk changing what the owner approved. The public surface (`mountCakeStudio`) is
 * typed in `lib/cake-3d/types.ts` and consumed from the typed `cake-figure-3d.tsx`.
 *
 * Loaded only through `cake-figure-3d.tsx` (`next/dynamic`, ssr off), so three.js and these pictures never reach a page
 * that does not open a cake in 3D. Each picture set is fetched once per visit, the first time a finish or accent needs it.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { MAKER_FLOOR_PRINT, makerFloorPrintDepth } from '@/lib/maker-brand';
import { cakeFloorPrintWidth, cakeFloorPrintZ } from './brand';

/** Where the picture sets live (`public/cake-3d/`). One folder, one job. */
export const CAKE_3D_BASE = '/cake-3d';
const TEX = `${CAKE_3D_BASE}/tex`;
const FONT_URL = `${CAKE_3D_BASE}/gentilis_bold.typeface.json`;

/* ---------- shared by every cake on the page: each file is fetched and decoded once ---------- */
const FILES = new Map(); /* url → Promise<ImageBitmap | HTMLImageElement | object> */
async function fetchOk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res;
}
function decodeOnce(url, flip) {
  const key = `${url}|${flip ? 1 : 0}`;
  if (!FILES.has(key)) {
    const p = (async () => {
      const blob = await (await fetchOk(url)).blob();
      try {
        return await createImageBitmap(blob, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      } catch {
        return await new Promise((ok, no) => {
          const im = new Image();
          im.onload = () => ok(im);
          im.onerror = no;
          im.src = url;
        });
      }
    })();
    p.catch(() => FILES.delete(key)); /* a failed fetch is tried again next time, never cached as a failure */
    FILES.set(key, p);
  }
  return FILES.get(key);
}
function fontOnce() {
  if (!FILES.has(FONT_URL)) {
    const p = fetchOk(FONT_URL).then((r) => r.json()).then((j) => new FontLoader().parse(j));
    p.catch(() => FILES.delete(FONT_URL));
    FILES.set(FONT_URL, p);
  }
  return FILES.get(FONT_URL);
}

/**
 * Mount one cake on a canvas. `opts`: { phone, still, reduced, dark, onProgress(p 0–1), onReady(), onFail(message),
 * onLost(), onTierTap(index) }. Returns { show(spec, monogramText), setDark(dark), setFloorPrint(canvas), capture(),
 * resize(), dispose() }.
 */
export function mountCakeStudio(canvas, opts) { /* typed as MountCakeStudio in ./types.ts */
const phone = !!opts.phone;
const STILL = !!opts.still;
const reduced = !!opts.reduced;
/* the cake's own colours (materials, not page colours; shipped kit/cake-colours.ts) */
const CAKE = { stand: '#F2EEE8', white: '#FFFFFF', lightKey: '#FFF6EA', lightFill: '#AEBDD6', lightRing: '#FBE9D8', lightSun: '#FFF1DF', lightBack: '#CFDCF2', seam: [0.34, 0.27, 0.23], sponge: '#D9B77A', steel: '#DCDFE2', pearl: '#F4EFE6', lacquer: '#F6F3EE' };

/* one cake, both sides: 6 / 8 / 10 in tiers, 4 in tall (a tall tier is 6 in), on a board 1 in wider all round */
const IN = 0.03;
const TIER_H = 4 * IN;
const TALL_H = 6 * IN;
const BOARD_T = 0.5 * IN;
const SEG = 144;
/* the couple's colour tints the icing (the prototype's colour); a second colour, when picked, goes on the ribbon and flowers */
let ICING = '#F1DFAE', ACCENT = null;
const GAP_FLOAT = 2 * IN, PILLAR_H = 3 * IN, PLATE_T = 0.2 * IN, STEP_RISE = 2.5 * IN, STEP_BASE = 1.25 * IN, STEP_BOARD_T = 0.25 * IN;

/* per-finish material set (Carmina's pattern: the whole set swaps) */
const FINISH = {
  buttercream: { name: 'Buttercream', sets: ['buttercream'], tile: 8 * IN, lip: 'soft', rough: 1.0, nScale: 0.3, env: 0.82, sheen: 0.45, sheenRough: 0.65, coat: 0, coatRough: 0, glow: 0.035 },
  palette: { name: 'Palette knife', sets: ['palette'], tile: 7 * IN, lip: 'soft', rough: 1.0, nScale: 1.0, env: 0.85, sheen: 0.35, sheenRough: 0.6, coat: 0, coatRough: 0, glow: 0.035 },
  fondant: { name: 'Fondant', sets: ['fondant'], tile: 6 * IN, lip: 'round', rough: 1.0, nScale: 0.25, env: 0.9, sheen: 0.3, sheenRough: 0.4, coat: 0, coatRough: 0, glow: 0.03 },
  ganache: { name: 'Ganache', sets: ['ganache'], tile: 9 * IN, lip: 'sharp', rough: 0.95, nScale: 0.2, env: 1.1, sheen: 0, sheenRough: 0.5, coat: 0.5, coatRough: 0.25, glow: 0 },
  /* semi-naked: the wall is sponge with cream scraped thin over it; the top is plain buttercream */
  seminaked: { name: 'Semi-naked', sets: ['crumb', 'buttercream'], top: 'buttercream', tile: 4 * IN, lip: 'soft' },
};

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: phone ? 'low-power' : 'high-performance', preserveDrawingBuffer: STILL });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.25 : 2)); /* the phone budget (lib/phone-gpu-budget.ts PHONE_3D.dprMax) */
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.autoClear = false;
/* the canvas is cleared to the studio's own colour (the prototype's --studio), so clear acrylic has a real backdrop to bend */
const STUDIO_LIGHT = '#F3EDE6', STUDIO_DARK = '#1E1B19';
const studioCol = new THREE.Color(opts.dark ? STUDIO_DARK : STUDIO_LIGHT);

const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 30);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.rotateSpeed = 0.8;
controls.minPolarAngle = Math.PI / 5;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 0.22;
controls.maxDistance = 2.2;
controls.enabled = !STILL;
let dirty = true;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- the outline of each pan shape ---------- */
/**
 * A closed outline, one unit big: round = radius 1, square = half a side 1, hexagon = corner-to-centre 1 (a flat face
 * to the front), heart = half its width 1 (the point to the front). Points run the way a lathe turns (the angle
 * atan2(x, z) grows), so the same tier builder serves every shape. s is how far round each point is (0 to 1).
 */
const OUTLINES = {};
function outline(shape) {
  if (OUTLINES[shape]) return OUTLINES[shape];
  let pts = [];
  if (shape === 'square' || shape === 'hexagon') {
    const n = shape === 'square' ? 4 : 6;
    const c = shape === 'square' ? 0.09 : 0.07; /* the pan's corner, softened by the icing */
    const ap = shape === 'square' ? 1 : Math.cos(Math.PI / 6);
    const E = shape === 'square' ? 44 : 28, A = shape === 'square' ? 14 : 12;
    const Rin = (ap - c) / Math.cos(Math.PI / n);
    for (let f = 0; f < n; f++) {
      const k = f + n / 2; /* start with the back face */
      const ph = (2 * Math.PI * k) / n, a0 = ph - Math.PI / n, a1 = ph + Math.PI / n;
      const nx = Math.sin(ph), nz = Math.cos(ph);
      const v0 = [Rin * Math.sin(a0), Rin * Math.cos(a0)], v1 = [Rin * Math.sin(a1), Rin * Math.cos(a1)];
      for (let e = 0; e < E; e++) { const t = e / E; pts.push([v0[0] + (v1[0] - v0[0]) * t + c * nx, v0[1] + (v1[1] - v0[1]) * t + c * nz]); }
      for (let e = 0; e < A; e++) { const a = ph + ((2 * Math.PI) / n) * (e / A); pts.push([v1[0] + c * Math.sin(a), v1[1] + c * Math.cos(a)]); }
    }
  } else if (shape === 'heart') {
    const raw = [];
    for (let i = 0; i < 720; i++) {
      const t = -(i / 720) * Math.PI * 2; /* from the notch at the back */
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      raw.push([x / 16, -y / 16]);
    }
    let p = resample(raw, 360);
    for (let pass = 0; pass < 5; pass++) { /* a heart pan's point and notch are gently rounded */
      p = p.map((q, i) => { const a = p[(i + 359) % 360], b = p[(i + 1) % 360]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    const sc = 2 / (x1 - x0), zc = (z0 + z1) / 2;
    pts = resample(p.map((q) => [q[0] * sc, (q[1] - zc) * sc]), 288);
  } else {
    for (let i = 0; i < SEG; i++) { const th = (i / SEG) * Math.PI * 2; pts.push([Math.sin(th), Math.cos(th)]); }
  }
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[1] * b[0] - b[1] * a[0]; }
  if (area < 0) pts.reverse();
  const n = pts.length;
  const x = new Float32Array(n + 1), z = new Float32Array(n + 1), s = new Float32Array(n + 1);
  let per = 0, maxR = 0, hx = 0, hz = 0;
  for (let i = 0; i <= n; i++) {
    const q = pts[i % n];
    x[i] = q[0]; z[i] = q[1];
    if (i > 0) per += Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
    s[i] = per;
    maxR = Math.max(maxR, Math.hypot(q[0], q[1])); hx = Math.max(hx, Math.abs(q[0])); hz = Math.max(hz, Math.abs(q[1]));
  }
  for (let i = 0; i <= n; i++) s[i] /= per;
  /* how far the edge is from the centre in each direction (720 steps), for "is this point under that tier" */
  const rho = new Float32Array(720);
  for (let m = 0; m < 720; m++) {
    const ph = (m / 720) * Math.PI * 2, dx = Math.sin(ph), dz = Math.cos(ph);
    let best = 0;
    for (let i = 0; i < n; i++) {
      const ax = x[i], az = z[i], ex = x[i + 1] - ax, ez = z[i + 1] - az;
      const den = ex * dz - ez * dx;
      if (Math.abs(den) < 1e-9) continue;
      const t = -(ax * dz - az * dx) / den;
      if (t < -1e-4 || t > 1 + 1e-4) continue;
      const u = (ax + t * ex) * dx + (az + t * ez) * dz;
      if (u > best) best = u;
    }
    rho[m] = best || 1;
  }
  return (OUTLINES[shape] = { n, x, z, s, per, maxR, hx, hz, rho });
}
function resample(p, count) {
  const n = p.length, acc = [0];
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = (i / count) * acc[n];
    while (acc[j + 1] < d) j++;
    const t = (d - acc[j]) / (acc[j + 1] - acc[j] || 1), a = p[j], b = p[(j + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
function rhoAt(O, ph) {
  let f = (ph / (Math.PI * 2)) % 1; if (f < 0) f += 1;
  const m = f * 720, i = Math.floor(m), t = m - i;
  return O.rho[i % 720] * (1 - t) + O.rho[(i + 1) % 720] * t;
}
const edgeGap = (shape, r, x, z) => Math.hypot(x, z) - r * rhoAt(outline(shape), Math.atan2(x, z)); /* below 0 = inside */
const ACCENTS = ['ruffles', 'ribbon', 'drip', 'gold', 'pearls', 'flowers', 'spiral', 'strand', 'cascade', 'plaque', 'freshtop', 'figurine', 'names', 'monotop', 'cupcakes', 'cuptower'];
const ACC_SETS = { ribbon: ['satin'], flowers: ['petal'], drip: [], pearls: [], gold: ['goldleaf'], ruffles: ['fondant'], cascade: ['petal'], spiral: ['satin'], strand: [], freshtop: ['petal'], figurine: ['porcelain'], names: ['mirror', 'font'], monotop: ['mirror', 'font'], plaque: ['fondant', 'goldleaf', 'font'], cupcakes: ['liner', 'crumb', 'buttercream'], cuptower: ['liner', 'crumb', 'buttercream'] };
/* a cake carries one topper: picking one takes the others off */
const TOPPERS = ['freshtop', 'figurine', 'names', 'monotop'];

/* ---------- what this cake carries: the spec read into the prototype's accent keys ---------- */
const TIER_ACC = { ribbon: 'ribbon', flowers: 'flowers', drip: 'drip', pearls: 'pearls', gold_leaf: 'gold', ruffles: 'ruffles' };
const FLOW_ACC = { floral_cascade: 'cascade', ribbon_cascade: 'spiral', pearl_strand: 'strand' };
const TOP_ACC = { flowers: 'freshtop', figurine: 'figurine', names: 'names', monogram: 'monotop' };
const FINISH_KEY = { buttercream: 'buttercream', fondant: 'fondant', semi_naked: 'seminaked' };
/* where a whole-cake piece runs, and what it says */
let PLAN = { acc: [], flowFrom: 0, flowTo: 0, plaque: null, names: '', mono: '' };
function planOf(spec, monogramText, alsoFlowing = []) {
  const acc = [];
  for (const t of spec.tiers) if (TIER_ACC[t.accent] && !acc.includes(TIER_ACC[t.accent])) acc.push(TIER_ACC[t.accent]);
  if (spec.flowing) acc.push(FLOW_ACC[spec.flowing.kind]);
  /* the dev lab only: the prototype's proof cake wears several flowing accents at once (the design holds one) */
  for (const k of alsoFlowing) if (spec.flowing && FLOW_ACC[k] && !acc.includes(FLOW_ACC[k])) acc.push(FLOW_ACC[k]);
  const mono = (monogramText || '').trim();
  if (spec.topper) {
    const k = TOP_ACC[spec.topper.kind];
    /* the lettered toppers need words: the monogram topper its monogram, the names their message (the 2D picture's words) */
    if (k === 'monotop' ? mono : true) acc.push(k);
  }
  if (spec.monogram && mono) acc.push('plaque');
  if (spec.cupcakes) acc.push(spec.cupcakes.placement === 'tower' ? 'cuptower' : 'cupcakes');
  return {
    acc,
    flowFrom: spec.flowing ? spec.flowing.fromTier : 0,
    flowTo: spec.flowing ? spec.flowing.toTier : 0,
    plaque: spec.monogram ? { spot: spec.monogram.spot, onTier: spec.monogram.onTier } : null,
    names: (spec.message || mono || '').trim(),
    mono,
    cupcakes: spec.cupcakes ? spec.cupcakes.count : 0,
  };
}
/* a prototype value picked for the bottom, middle or top tier, read by this tier's place in the cake */
const pick3 = (list, c) => list[c.t.k3];

/* ---------- where everything sits: the spec's tiers (bottom first) on the prototype's pans ---------- */
function layoutCake(spec) {
  const n = spec.tiers.length;
  const arr = spec.arrangement === 'staircase' && n < 2 ? 'stacked' : spec.arrangement;
  /* 6 / 8 / 10 in pans for three tiers (the prototype), one size up per tier below for more, never under 6 in on top */
  const tiers = spec.tiers.map((st, k) => ({
    i: k, k3: n <= 1 ? 0 : Math.round((2 * k) / (n - 1)), index: st.index, shape: st.shape, accent: TIER_ACC[st.accent] || null,
    cutting: st.cutting, display: st.kind === 'display', r: (3 + Math.max(n - 1, 2) - k) * IN, h: st.tall ? TALL_H : TIER_H, ox: 0, y0: 0,
  }));
  const O0 = outline(tiers[0].shape);
  const L = { arr, tiers, steps: [], boardR: tiers[0].r + IN, shape: tiers[0].shape };
  if (arr === 'staircase') {
    const depth = 2 * (tiers[0].r * O0.hz + 1.2 * IN);
    let x = 0;
    tiers.forEach((t, i) => {
      const w = 2 * (t.r * outline(t.shape).hx + 1.2 * IN), H = STEP_BASE + i * STEP_RISE;
      L.steps.push({ x: x + w / 2, w, H, depth });
      t.ox = x + w / 2; t.y0 = H + STEP_BOARD_T;
      x += w;
    });
    const mid = tiers[Math.floor((n - 1) / 2)].ox; /* the middle cake sits on the turntable's centre */
    for (const t of tiers) t.ox -= mid;
    for (const s of L.steps) s.x -= mid;
    const left = L.steps[0].x - L.steps[0].w / 2, right = L.steps[n - 1].x + L.steps[n - 1].w / 2;
    L.R = Math.hypot(Math.max(-left, right), depth / 2);
    L.left = left; L.right = right; L.depth = depth;
  } else {
    let y = BOARD_T, sign = 1;
    tiers.forEach((t, i) => {
      if (i > 0) {
        if (arr === 'floating') y += GAP_FLOAT;
        if (arr === 'pillars') y += PILLAR_H + PLATE_T;
        if (arr === 'offset') { t.ox = tiers[i - 1].ox + sign * 0.92 * (tiers[i - 1].r - t.r); sign = -sign; } /* flush to one edge, then the other */
      }
      t.y0 = y; y += t.h;
    });
    L.R = L.boardR * O0.maxR;
  }
  /* cupcakes widen the scene: a ring round the board, or a tower standing beside the cake */
  if (PLAN.acc.includes('cupcakes') && arr !== 'staircase') L.R = Math.max(L.R, (L.boardR + 0.09) * O0.maxR);
  if (PLAN.acc.includes('cuptower')) { L.towerX = (arr === 'staircase' ? L.right : L.boardR * O0.maxR) + 0.11; L.R = Math.max(L.R, L.towerX + 0.1); }
  L.top = Math.max(...tiers.map((t) => t.y0 + t.h));
  /* a topper adds height: the camera fits the whole thing */
  const topT = tiers.reduce((a, t) => (t.y0 + t.h > a.y0 + a.h ? t : a), tiers[0]);
  L.topper = { freshtop: 0.045, figurine: 0.115, names: 0.058, monotop: 0.09 }[TOPPERS.find((a) => PLAN.acc.includes(a))] || 0;
  L.top += L.topper * Math.min(1, topT.r / 0.09);
  L.mid = L.top / 2;
  return L;
}
let LAY = null;
function pillarSpots(L, up) {
  const O = outline(up.shape), out = [];
  for (let k = 0; k < 4; k++) { const ph = Math.PI / 4 + (k * Math.PI) / 2, d = 0.62 * up.r * rhoAt(O, ph); out.push([Math.sin(ph) * d, Math.cos(ph) * d]); }
  return out;
}


/* where the cake knife goes into a tier: the middle of the open ledge, clear of the tier above */
function knifeSpot(L, i) {
  const t = L.tiers[i], up = L.arr === 'staircase' ? null : L.tiers[i + 1];
  let ph = THREE.MathUtils.degToRad(38);
  if (up && L.arr === 'offset') ph = THREE.MathUtils.degToRad(up.ox > t.ox ? -62 : 62);
  const dx = Math.sin(ph), dz = Math.cos(ph);
  let run = [], last = [];
  for (let s = 0; s < t.r * 1.6; s += 0.002) {
    const x = dx * s, z = dz * s;
    const ok = edgeGap(t.shape, t.r, x, z) < -0.012 && (!up || edgeGap(up.shape, up.r, x - (up.ox - t.ox), z) > 0.009);
    if (ok) run.push(s); else if (run.length) { last = run; run = []; }
  }
  if (run.length) last = run;
  if (!last.length) return null;
  const s = up ? (last[0] + last[last.length - 1]) / 2 : t.r * 0.52;
  return { x: t.ox + dx * s, y: t.y0 + t.h, z: dz * s, ph };
}

/* ---------- soft shadows that lie on a surface ---------- */
const shadowMat = new THREE.MeshBasicMaterial({ color: 'rgb(46,30,20)', vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
/** rings: [{ t, a }] from the middle out; ringFn(t) gives one closed ring of [x, z] points (the same count each time). */
function softDecal(ringFn, rings, y) {
  const all = rings.map((g) => ringFn(g.t)), n = all[0].length;
  const pos = [], col = [], idx = [];
  all.forEach((ring, k) => { for (let i = 0; i <= n; i++) { const q = ring[i % n]; pos.push(q[0], 0, q[1]); col.push(1, 1, 1, rings[k].a); } });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * (n + 1) + i, b = a + n + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, shadowMat);
  m.position.y = y;
  m.renderOrder = 2;
  return m;
}
const shapeRing = (shape) => { const O = outline(shape); return (rad) => { const out = []; for (let i = 0; i < O.n; i++) out.push([O.x[i] * rad, O.z[i] * rad]); return out; }; };
const rectRing = (hw, hd, c) => (e) => {
  const out = [], w = Math.max(hw + e, 0.0005), d = Math.max(hd + e, 0.0005), r = Math.min(Math.max(c + e, 0.0002), w, d);
  [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([sx, sz], q) => {
    for (let k = 0; k <= 8; k++) { const a = (q + k / 8) * Math.PI / 2; out.push([sx * (w - r) + r * Math.sin(a), sz * (d - r) + r * Math.cos(a)]); }
  });
  return out;
};
/* the shadow on the floor: dark under the board, gone by about two board widths (the same falloff as before, in the cake's shape) */
function groundShadow(L) {
  if (L.arr === 'staircase') {
    const hw = (L.right - L.left) / 2, hd = L.depth / 2, f = 6 * IN;
    const m = softDecal(rectRing(hw, hd, 0.006), [{ t: -hd, a: 0.46 }, { t: -0.004, a: 0.42 }, { t: 0.35 * f, a: 0.16 }, { t: 0.79 * f, a: 0.04 }, { t: 1.23 * f, a: 0 }], -0.0006);
    m.position.x = (L.left + L.right) / 2;
    return m;
  }
  const R = L.boardR;
  return softDecal(shapeRing(L.tiers[0].shape), [{ t: 0, a: 0.46 }, { t: 0.968 * R, a: 0.4 }, { t: 1.32 * R, a: 0.16 }, { t: 1.76 * R, a: 0.04 }, { t: 2.2 * R, a: 0 }], -0.0006);
}
/* a tight shadow under something that stands on a surface */
const footShadow = (ringFn, r, y, a = 0.5, f = 0.012) => softDecal(ringFn, [{ t: 0, a }, { t: r, a }, { t: r + 0.3 * f, a: a * 0.42 }, { t: r + f, a: 0 }], y);
function lineShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(46,30,20,0)'); grd.addColorStop(0.6, 'rgba(46,30,20,0.14)'); grd.addColorStop(1, 'rgba(46,30,20,0.46)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const lineShadowMat = new THREE.MeshBasicMaterial({ map: lineShadowTexture(), transparent: true, depthWrite: false, toneMapped: false });

function disposeGroup(g) {
  for (const m of [...g.children]) {
    g.remove(m);
    m.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
  }
}

/* ---------- NEW: material sets, studio light, real shape ---------- */
const newScene = new THREE.Scene();
const newCake = new THREE.Group();
newCake.visible = false;
newScene.add(newCake);
{
  /* one soft key so the strokes have a direction; everything else comes from the studio map */
  const key = new THREE.DirectionalLight(0xfff4e6, 0.55); key.position.set(-1.6, 2.6, 2.2);
  newScene.add(key);
}
/* the prototype was drawn on three 0.160; from 0.163 the studio map's diffuse light comes out about a fifth brighter and
   flatter, so it is turned down to give back the prototype's shadow side (measured across a plain tier, 1 Dec) */
newScene.environmentIntensity = 0.8;
const newMat = new THREE.MeshPhysicalMaterial({ color: ICING, vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(1, 1) });
const boardMatNew = new THREE.MeshPhysicalMaterial({ color: CAKE.stand, vertexColors: true, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
/* white lacquer / gloss plastic for the stand, the plates' pillars */
const lacquerMat = new THREE.MeshPhysicalMaterial({ color: CAKE.lacquer, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.9 });
/* clear cast acrylic: light goes through and bends (ior 1.49), the polished faces mirror the studio */
/* thickness is set per block to about three radii: a solid rod is a strong lens, so what is behind it is squeezed and flipped */
const acrylicU = { uEdgeTint: { value: new THREE.Color('#DCEFE7') } };
const acrylicMats = [0, 1].map(() => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.02, metalness: 0, transmission: 1, ior: 1.49, thickness: 0.2, attenuationColor: new THREE.Color('#E6F5EF'), attenuationDistance: 1.6, envMapIntensity: 1.25, specularIntensity: 1 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, acrylicU);
    /* looking through the most material (the rim of the block) picks up the faint green-grey of cast acrylic */
    sh.fragmentShader = 'uniform vec3 uEdgeTint;\n' + sh.fragmentShader.replace('#include <transmission_fragment>', '#include <transmission_fragment>\n\ttotalDiffuse *= mix( vec3( 1.0 ), uEdgeTint, pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 3.0 ) );');
  };
  return m;
});
/* polished steel with a fine cross-grind. It mirrors its own small card map (made here, 0 KB): a studio photographer
   holds a white card to a blade for the same reason. This is not a light: nothing else in the scene is lit by it. */
function grindTextures() {
  const N = 256, h = new Float32Array(N);
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let y = 0; y < N; y++) h[y] = rnd();
  const mk = (fn, srgb) => {
    const c = document.createElement('canvas'); c.width = 8; c.height = N;
    const g = c.getContext('2d'), im = g.createImageData(8, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < 8; x++) { const p = fn(y), o = (y * 8 + x) * 4; im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
    return t;
  };
  return {
    normal: mk((y) => { const d = h[(y + 1) % N] - h[(y + N - 1) % N]; return [128, 128 + d * 110, 255]; }),
    rough: mk((y) => { const v = 150 + h[y] * 105; return [v, v, v]; }),
  };
}
const grind = grindTextures();
const steelMat = new THREE.MeshPhysicalMaterial({ color: CAKE.steel, metalness: 1, roughness: 0.2, normalMap: grind.normal, normalScale: new THREE.Vector2(0.16, 0.16), roughnessMap: grind.rough, envMapIntensity: 1.0 });
{
  const w = 128, h = 64, d = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const el = ((y + 0.5) / h - 0.5) * Math.PI, az = ((x + 0.5) / w) * Math.PI * 2;
    const panels = 0.5 + 0.5 * Math.cos(az * 4.0);
    let L;
    if (el < -0.07) L = 0.95 * (0.45 + 0.55 * panels) * (1 - 0.55 * smooth(-0.07, -1.3, el)); /* the white card and table below */
    else if (el < 0.05) L = 0.10; /* the dark line at the horizon that polished metal always shows */
    else L = 0.3 * panels + 2.6 * smooth(0.45, 0.7, el) * (1 - smooth(1.0, 1.25, el)); /* room, then the soft box overhead */
    const o = (y * w + x) * 4;
    d[o] = L; d[o + 1] = L * 0.985; d[o + 2] = L * 0.96; d[o + 3] = 1;
  }
  const eq = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType);
  eq.mapping = THREE.EquirectangularReflectionMapping; eq.colorSpace = THREE.LinearSRGBColorSpace;
  eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping; eq.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer);
  steelMat.envMap = pm.fromEquirectangular(eq).texture;
  eq.dispose(); pm.dispose();
}
const pearlMat = new THREE.MeshPhysicalMaterial({ color: CAKE.pearl, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, iridescence: 0.3, iridescenceIOR: 1.6, envMapIntensity: 0.95 });

/* semi-naked wall: sponge (the crumb set) with cream left where a scraper leaves it */
const snU = { uCream: { value: new THREE.Color(ICING) }, uCreamMap: { value: null }, uCreamNormal: { value: null }, uCreamRoughMap: { value: null }, uCreamScale: { value: 0.5 } };
const snMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.82, sheen: 0.45, sheenRoughness: 0.65, emissiveIntensity: 0.035 });
snMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, snU);
  sh.vertexShader = 'attribute vec4 aSN;\nvarying vec4 vSN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSN = aSN;');
  sh.fragmentShader = /* glsl */`
varying vec4 vSN; /* x = how far up the wall (0 to 1), y = 1 on the top lip, z = sponge layers, w = pattern repeats round the tier */
uniform vec3 uCream;
uniform sampler2D uCreamMap;
uniform sampler2D uCreamNormal;
uniform sampler2D uCreamRoughMap;
uniform float uCreamScale;
float snCov;
float snLift;
float snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snNoise(vec2 p, float perX) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, perX), x1 = mod(i.x + 1.0, perX);
  return mix(mix(snHash(vec2(x0, i.y)), snHash(vec2(x1, i.y)), f.x), mix(snHash(vec2(x0, i.y + 1.0)), snHash(vec2(x1, i.y + 1.0)), f.x), f.y);
}
/* a few octaves of the same noise, still wrapping round the tier */
float snFbm(vec2 p, float perX) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int k = 0; k < 4; k++) { s += a * snNoise(p, perX); n += a; p = p * 2.0 + vec2(0.0, 17.3); perX *= 2.0; a *= 0.5; }
  return s / n;
}
vec3 snBump(vec3 pos, vec3 nrm, vec2 dH) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, nrm), r2 = cross(nrm, sx);
  float det = dot(sx, r1);
  return normalize(abs(det) * nrm - sign(det) * (dH.x * r1 + dH.y * r2));
}
` + sh.fragmentShader
    .replace('#include <map_fragment>', /* glsl */`
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	{
		float hf = vSN.x, per = vSN.w;
		vec2 q = vMapUv;
		/* round 4: the whole wall is COATED, then scraped back. The cream is a layer of varying thickness blended over the
		   sponge (a coverage mask), never painted as stripes. Thick at the top edge, the foot and over every filling seam;
		   thinnest across the middle of each sponge layer, where the scraper bites through in patches. */
		float hIn = vSN.z < 3.5 ? 4.0 : 6.0; /* tier height in inches */
		float lay = hf * vSN.z, fr = fract(lay), fl = min(fr, 1.0 - fr); /* 0 at the join between two sponge layers */
		float join = floor(lay + 0.5);
		bool inner = join > 0.5 && join < vSN.z - 0.5; /* a real filling seam, not the top or the foot */
		float dIn = fl / vSN.z * hIn; /* inches from the nearest join */
		float layIn = hIn / vSN.z; /* one sponge layer, in inches */
		/* soft vertical drag of the scraper: fine in the direction round the cake, long up the wall */
		float drag = snNoise(vec2(q.x * 60.0, q.y * 1.2 + 3.7), per * 60.0) * 0.55 + snNoise(vec2(q.x * 21.0 + 1.9, q.y * 0.7), per * 21.0) * 0.45;
		/* where the scraper pressed harder or lighter: soft, irregular patches (warped, so nothing lines up into tiles) */
		vec2 wq = vec2(q.x * 3.0, q.y * 2.2);
		wq += vec2(snFbm(wq * 1.3 + vec2(3.1, 0.0), per * 3.9), snFbm(wq * 1.3 + vec2(0.0, 8.7), per * 3.9)) * 1.1;
		float patchN = snFbm(wq, per * 3.0);
		float grain = snNoise(vec2(q.x * 70.0, q.y * 70.0 + 2.1), per * 70.0);
		/* how far from the middle of the sponge layer: 0 in the middle, 1 at a join */
		float edge = 1.0 - smoothstep(0.0, layIn * 0.5, dIn);
		float thick = 0.40 + 0.24 * edge * edge
			+ (patchN - 0.5) * 1.25
			+ (drag - 0.5) * 0.16
			+ (grain - 0.5) * 0.08;
		thick += 0.45 * smoothstep(0.55, 0.15, (1.0 - hf) * hIn); /* more cream at the top edge */
		thick += 0.45 * smoothstep(0.45, 0.10, hf * hIn); /* and at the foot */
		/* the sponge's open pores hold a little cream even where it is scraped thinnest */
		float lum = dot(sampledDiffuseColor.rgb, vec3(0.30, 0.59, 0.11));
		thick += (1.0 - smoothstep(0.16, 0.40, lum)) * 0.10;
		float cov = 0.22 + 0.70 * smoothstep(0.12, 0.86, thick); /* a thin film everywhere, never a fully opaque wall */
		cov = max(cov, 0.92 * smoothstep(0.16, 0.06, (1.0 - hf) * hIn)); /* the very lip: solid cream */
		cov = max(cov, 0.92 * (1.0 - smoothstep(0.03, 0.08, hf * hIn))); /* the very foot */
		cov = max(cov, vSN.y);
		/* the filling: a soft, slightly blurred band under the coat, a third of an inch; the hidden board of a tall tier a little wider */
		float halfIn = (vSN.z > 3.5 && abs(join - 2.0) < 0.5) ? 0.22 : 0.16;
		float fill = inner ? 1.0 - smoothstep(halfIn - 0.09, halfIn + 0.09, dIn + (patchN - 0.5) * 0.04) : 0.0;
		vec3 sponge = sampledDiffuseColor.rgb * vec3(0.92, 0.79, 0.60);
		vec3 creamTex = mix(vec3(1.0), texture2D( uCreamMap, vMapUv * uCreamScale ).rgb, 0.12); /* the cream's own texture, kept quiet */
		vec3 cream = uCream * creamTex;
		vec3 filling = uCream * vec3(0.90, 0.86, 0.82) * creamTex; /* the same cream, a shade deeper where it sits between the layers */
		vec3 under = mix(sponge, filling, fill);
		snLift = drag;
		snCov = cov;
		diffuseColor.rgb *= mix(under, cream, cov);
	}`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, mix( 0.8, texture2D( uCreamRoughMap, vMapUv * uCreamScale ).g, 0.3 ), snCov ); /* an even shine on the cream: no streaks */')
    .replace('#include <normal_fragment_maps>', /* glsl */`
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	vec3 mapC = texture2D( uCreamNormal, vNormalMapUv * uCreamScale ).xyz * 2.0 - 1.0;
	mapC.xy *= 0.03; /* the cream's own relief kept low, so a coloured coat never shows fibres (it read as rope in rose) */
	normal = normalize( tbn * mix( mapN, mapC, snCov ) );
	normal = snBump( - vViewPosition, normal, vec2( dFdx( snLift ), dFdy( snLift ) ) * 0.00012 * snCov ); /* the scraper's soft vertical drag in the cream */`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= snCov;');
};

/**
 * A tier (or board, plate, acrylic block) from a profile swept round the pan's outline: straight side, a lip, then the
 * top in to the centre. u runs around the cake and v up the side at the same scale; the top uses flat (planar) UVs.
 * Vertex colour carries the fake baked AO: a thin line at the foot, and shade where things sit on the top (foot: a list of
 * { shape, r, ox, inner, edge, ramp }: inner = how dark under it, edge = how dark right at its edge, ramp = how far the shade reaches).
 */
function shapedBody({ shape = 'round', r, h, lip, style, tile, tileTop = 0, footAO, foot = [], seed = 0, sn = 0, chamfer = 0, headAO = 0 }) {
  const O = outline(shape), N = O.n;
  const prof = [];
  const sideTop = h - lip;
  const ys = [0, 0.012, 0.025, 0.045, 0.075, 0.11].map((f) => f * Math.min(h, TIER_H));
  const y5 = ys[5];
  for (let k = 1; k <= 10; k++) ys.push(y5 + (sideTop - y5) * (k / 10));
  if (chamfer) for (let k = 0; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; prof.push({ x: r - chamfer + chamfer * Math.sin(a), y: chamfer - chamfer * Math.cos(a), cyl: true }); } /* a polished bottom edge */
  for (const y of ys) if (!chamfer || y > chamfer * 1.2) prof.push({ x: r, y, cyl: true });
  const arcN = style === 'sharp' ? 3 : 8;
  for (let k = 1; k <= arcN; k++) {
    const a = (k / arcN) * Math.PI / 2;
    prof.push({ x: r - lip + lip * Math.cos(a), y: sideTop + lip * Math.sin(a), cyl: true });
  }
  const rEdge = r - lip;
  const seam = prof.length - 1; /* last side row; the next row repeats it with the top's flat UVs */
  for (const f of foot) f.exact = f.shape === shape && !f.ox;
  const fine = foot.some((f) => !f.exact);
  let radii = [];
  for (let x = rEdge; x > 0.0005; x -= fine ? 0.0025 : 0.012) radii.push(x);
  for (const f of foot) if (f.exact) for (const d of f.ramp > 0.01 ? [1, 0.8, 0.6, 0.4, 0.22, 0.1, 0].map((v) => v * f.ramp) : [0.034, 0.02, 0.011, 0.005, 0.002, 0]) radii.push(f.r + d);
  radii = radii.filter((x) => x <= rEdge + 1e-6 && x > 0.0005).sort((a, b) => b - a).filter((x, i, arr) => i === 0 || arr[i - 1] - x > 1e-4);
  radii.push(0);
  for (const x of radii) prof.push({ x, y: h, cyl: false });

  const P = prof.length, count = (N + 1) * P;
  const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
  const snA = sn ? new Float32Array(count * 4) : null;
  const perM = O.per * r;
  const repU = sn ? Math.max(2, 2 * Math.round(perM / tile / 2)) : Math.max(1, Math.round(perM / tile));
  const k = repU / perM; /* UV units per metre, the same around and up */
  const kTop = tileTop ? 1 / tileTop : k;
  const len = [0];
  for (let j = 1; j < P; j++) len[j] = len[j - 1] + Math.hypot(prof[j].x - prof[j - 1].x, prof[j].y - prof[j - 1].y);
  const soft = style === 'soft';
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2, ux = O.x[i], uz = O.z[i];
    for (let j = 0; j < P; j++) {
      const idx = i * P + j, p = prof[j];
      let rad = p.x, y = p.y;
      if (soft && rad > 0) {
        /* hand-spread cream: the wall is never perfectly true and the lip rises and dips a little */
        const dr = 0.00035 * (0.6 * Math.sin(3 * th + seed) + 0.4 * Math.sin(7 * th + seed * 2.3 + y * 34));
        const w = p.cyl ? smooth(h - 3.2 * lip, h, y) : Math.pow(rad / rEdge, 4);
        const dy = w * 0.00055 * (Math.sin(5 * th + seed * 1.7) + 0.5 * Math.sin(11 * th + seed * 3.1) + 0.3 * Math.sin(17 * th + seed));
        rad += p.cyl ? dr : dr * Math.pow(rad / rEdge, 3);
        y += dy;
      }
      const X = ux * rad, Z = uz * rad;
      pos[idx * 3] = X; pos[idx * 3 + 1] = y; pos[idx * 3 + 2] = Z;
      if (p.cyl) { uv[idx * 2] = O.s[i] * repU; uv[idx * 2 + 1] = len[j] * k; }
      else { uv[idx * 2] = X * kTop; uv[idx * 2 + 1] = Z * kTop; }
      let ao = 1;
      /* a thin contact line only: a real tier's wall stays straight and lit right down to where it sits */
      if (p.cyl) { if (footAO) ao = 1 - 0.5 * (1 - smooth(0, 0.03 * Math.min(h, TIER_H), p.y)); if (headAO) ao *= 1 - headAO * smooth(h - 0.012, h, p.y); }
      else for (const f of foot) {
        const sd = f.exact ? p.x - f.r : edgeGap(f.shape, f.r, X - f.ox, Z);
        const a = sd <= 0 ? f.inner : 1 - (1 - f.edge) * (1 - smooth(0, f.ramp, sd));
        if (a < ao) ao = a;
      }
      col[idx * 3] = CAKE.seam[0] + (1 - CAKE.seam[0]) * ao;
      col[idx * 3 + 1] = CAKE.seam[1] + (1 - CAKE.seam[1]) * ao;
      col[idx * 3 + 2] = CAKE.seam[2] + (1 - CAKE.seam[2]) * ao;
      if (snA) { snA[idx * 4] = p.cyl ? Math.min(1, p.y / h) : 1; snA[idx * 4 + 1] = p.cyl ? 0 : 1; snA[idx * 4 + 2] = sn; snA[idx * 4 + 3] = repU; }
    }
  }
  const side = [], top = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < P - 1; j++) {
    const a = j + i * P, b = a + P, c = b + 1, d = a + 1;
    (j <= seam ? side : top).push(a, b, d, c, d, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (snA) geo.setAttribute('aSN', new THREE.BufferAttribute(snA, 4));
  geo.setIndex(side.concat(top));
  geo.addGroup(0, side.length, 0);
  geo.addGroup(side.length, top.length, 1);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const weld = (i1, i2) => { a.fromBufferAttribute(nrm, i1); b.fromBufferAttribute(nrm, i2); a.add(b).normalize(); nrm.setXYZ(i1, a.x, a.y, a.z); nrm.setXYZ(i2, a.x, a.y, a.z); };
  for (let i = 0; i <= N; i++) weld(i * P + seam, i * P + seam + 1); /* the doubled lip row */
  for (let j = 0; j < P; j++) weld(j, N * P + j); /* where the sweep closes */
  for (let i = 0; i <= N; i++) nrm.setXYZ(i * P + P - 1, 0, 1, 0);
  return geo;
}

/* the step stand: one lacquered piece. Outer corners are rounded, the inner corners where a step rises stay crisp. */
function standGeo(L) {
  const c = 0.004, sh = new THREE.Shape(), S = L.steps;
  sh.moveTo(L.left, 0);
  S.forEach((s, i) => {
    const x0 = s.x - s.w / 2, x1 = s.x + s.w / 2;
    sh.lineTo(x0, s.H - c);
    sh.absarc(x0 + c, s.H - c, c, Math.PI, Math.PI / 2, true);
    if (i === S.length - 1) { sh.lineTo(x1 - c, s.H); sh.absarc(x1 - c, s.H - c, c, Math.PI / 2, 0, true); sh.lineTo(x1, 0); }
    else sh.lineTo(x1, s.H);
  });
  sh.lineTo(L.left, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: L.depth - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 5, curveSegments: 8 });
  g.translate(0, 0, -(L.depth - 2 * c) / 2);
  return toCreasedNormals(g, Math.PI / 5);
}

/* a turned Grecian pillar: plinth, a roll, a fluted shaft that narrows a little, a cap */
let pillarGeoCache = null;
function pillarGeo() {
  if (pillarGeoCache) return pillarGeoCache;
  const H = PILLAR_H, pts = [];
  const P = (x, y, hard) => { pts.push(new THREE.Vector2(x, y)); if (hard) pts.push(new THREE.Vector2(x, y)); };
  P(0.0165, 0, true); P(0.0165, 0.0035, true); P(0.0150, 0.0042, true);
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI; P(0.0136 + 0.0022 * Math.cos(a), 0.0064 + 0.0022 * Math.sin(a)); }
  P(0.0126, 0.0090, true); P(0.0118, 0.0102, true);
  const y0 = 0.0102, y1 = H - 0.0125;
  for (let k = 1; k <= 14; k++) { const t = k / 14; P(0.0118 - 0.0016 * t, y0 + (y1 - y0) * t, k === 14); }
  P(0.0112, y1 + 0.0012, true);
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI; P(0.0122 + 0.0018 * Math.cos(a), y1 + 0.0034 + 0.0018 * Math.sin(a)); }
  P(0.0150, y1 + 0.0062, true); P(0.0165, y1 + 0.0078, true); P(0.0165, H, true); P(0, H);
  const S = 96, geo = new THREE.LatheGeometry(pts, S), pos = geo.attributes.position, n = pts.length;
  for (let i = 0; i <= S; i++) {
    const th = (i / S) * Math.PI * 2;
    for (let j = 0; j < n; j++) {
      const idx = i * n + j, y = pts[j].y, rad = pts[j].x;
      const w = smooth(y0 + 0.002, y0 + 0.009, y) * (1 - smooth(y1 - 0.008, y1 - 0.002, y));
      const rr = rad - w * 0.0011 * Math.abs(Math.sin(6 * th)); /* 12 flutes with a crisp ridge between */
      pos.setXYZ(idx, rr * Math.sin(th), y, rr * Math.cos(th));
    }
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j < n; j++) { a.fromBufferAttribute(nrm, j); b.fromBufferAttribute(nrm, S * n + j); a.add(b).normalize(); nrm.setXYZ(j, a.x, a.y, a.z); nrm.setXYZ(S * n + j, a.x, a.y, a.z); }
  geo.userData.keep = true;
  return (pillarGeoCache = geo);
}

/* the cake knife that marks the cutting tier: a wide flat blade with a ground bevel, a bolster, a pearl handle */
const KNIFE_IN = 1.5 * IN, BLADE = 0.215, KNIFE_TILT = THREE.MathUtils.degToRad(13), KNIFE_LEAN = THREE.MathUtils.degToRad(-24), BLADE_T = 0.0026;
/* the blade's two edges at t (0 = tip, 1 = heel): the spine is straight, the cutting edge has a belly, the heel steps in to the bolster */
function bladeEdges(t) {
  const tip = (f) => Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, t / f), 2)));
  const heel = smooth(0.955, 0.992, t);
  const spine = -0.0115 * tip(0.1), edge = 0.0195 * tip(0.3) * (1 - 0.1 * smooth(0.55, 0.95, t));
  return [spine + (-0.0072 - spine) * heel, edge + (0.0072 - edge) * heel];
}
let knifeParts = null;
function knife() {
  if (!knifeParts) {
    const ts = [];
    for (let k = 0; k <= 34; k++) ts.push(0.93 * Math.pow(k / 34, 1.4));
    for (let k = 1; k <= 12; k++) ts.push(0.93 + 0.07 * (k / 12));
    const pos = [], uv = [], idx = [];
    /* one strip of the surface between two sets of (u, half-thickness); each strip has its own points so the bevel line stays crisp */
    const patch = (cols, side) => {
      const base = pos.length / 3, C = cols.length;
      ts.forEach((t) => {
        const [xs, xe] = bladeEdges(t), thin = 0.3 + 0.7 * smooth(0, 0.22, t);
        for (const [u, zf] of cols) { pos.push(xs + (xe - xs) * (u + 1) / 2, t * BLADE, side * zf * (BLADE_T / 2) * thin); uv.push(u * 0.5 + 0.5, (t * BLADE) / 0.045); }
      });
      for (let k = 0; k < ts.length - 1; k++) for (let c = 0; c < C - 1; c++) {
        const a = base + k * C + c, b = a + C;
        if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    };
    const flat = [[-0.985, 0.72], [-0.93, 0.97], [-0.7, 1.0], [-0.4, 1.0], [-0.1, 0.99], [0.2, 0.96], [0.44, 0.92]];
    const bevel = [[0.44, 0.92], [0.72, 0.46], [1, 0]];
    for (const side of [1, -1]) { patch(flat, side); patch(bevel, side); }
    { /* the spine: a narrow polished back */
      const base = pos.length / 3;
      ts.forEach((t) => { const [xs, xe] = bladeEdges(t), thin = 0.3 + 0.7 * smooth(0, 0.22, t), x = xs + (xe - xs) * 0.0075; for (const sd of [1, 0, -1]) { pos.push(x - (sd === 0 ? 0.00025 : 0), t * BLADE, sd * 0.72 * (BLADE_T / 2) * thin); uv.push(0, (t * BLADE) / 0.045); } });
      for (let k = 0; k < ts.length - 1; k++) for (let c = 0; c < 2; c++) { const a = base + k * 3 + c, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    blade.setIndex(idx);
    blade.computeVertexNormals();
    const collar = new THREE.LatheGeometry([[0, -0.0015], [0.0080, -0.0015], [0.0092, 0.0002], [0.0092, 0.0030], [0.0084, 0.0042], [0.0084, 0.0088], [0.0076, 0.0108], [0.0066, 0.0125], [0, 0.0125]].map((p) => new THREE.Vector2(p[0], p[1])), 40);
    const hp = [[0.0066, 0.0125], [0.0072, 0.016], [0.0086, 0.034], [0.0094, 0.058], [0.0090, 0.082], [0.0082, 0.100], [0.0086, 0.110], [0.0090, 0.116], [0.0078, 0.1215], [0.0046, 0.1245], [0, 0.1252]];
    const handle = new THREE.LatheGeometry(new THREE.SplineCurve(hp.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(48), 40);
    for (const g of [blade, collar, handle]) g.userData.keep = true;
    knifeParts = { blade, collar, handle };
  }
  const g = new THREE.Group();
  const b = new THREE.Mesh(knifeParts.blade, steelMat); b.position.y = -KNIFE_IN;
  const c = new THREE.Mesh(knifeParts.collar, steelMat); c.position.y = BLADE - KNIFE_IN; c.scale.z = 0.62;
  const h = new THREE.Mesh(knifeParts.handle, pearlMat); h.position.y = BLADE - KNIFE_IN; h.scale.z = 0.62;
  g.add(b, c, h);
  return g;
}

/* cream pushed up round the blade: a low ragged ridge that follows the slit, in the tier's own icing */
function icingLift(x0, x1, k, t, kTop) {
  const hz = 0.0017, CAP = 10, STR = 14, path = [];
  for (let i = 0; i < STR; i++) path.push([x0 + (x1 - x0) * (i / STR), 0, 0, 1]);
  for (let i = 0; i < CAP; i++) { const a = (i / CAP) * Math.PI; path.push([x1, 0, Math.sin(a), Math.cos(a)]); }
  for (let i = 0; i < STR; i++) path.push([x1 + (x0 - x1) * (i / STR), 0, 0, -1]);
  for (let i = 0; i < CAP; i++) { const a = (i / CAP) * Math.PI; path.push([x0, 0, -Math.sin(a), -Math.cos(a)]); }
  const n = path.length;
  const off = [0.0056, 0.0042, 0.0030, 0.0020, 0.0012, 0.0005, 0.0001], hgt = [-0.0010, 0.00015, 0.0006, 0.0014, 0.0019, 0.0013, -0.0006], shade = [1, 1, 0.97, 0.93, 0.86, 0.62, 0.34];
  const pos = [], uv = [], col = [], idx = [];
  const cph = Math.cos(k.ph), sph = Math.sin(k.ph), bx = k.x - t.ox, bz = k.z;
  let sd = 3;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const torn = []; for (let i = 0; i < n; i++) torn.push(0.3 + rnd() * 1.15);
  for (let i = 0; i <= n; i++) {
    const p = path[i % n], tr = (torn[i % n] * 2 + torn[(i + 1) % n] + torn[(i + n - 1) % n]) / 4;
    for (let r = 0; r < off.length; r++) {
      const d = hz + off[r] * (r > 1 && r < 6 ? 0.85 + 0.3 * torn[(i * 7 + r) % n] : 1);
      const lx = p[0] + p[2] * d, lz = p[3] * d;
      const X = bx + lx * cph + lz * sph, Z = bz - lx * sph + lz * cph;
      pos.push(X, hgt[r] * (r > 1 && r < 6 ? tr : 1), Z);
      uv.push(X * kTop, Z * kTop);
      for (let c = 0; c < 3; c++) col.push(CAKE.seam[c] + (1 - CAKE.seam[c]) * shade[r]);
    }
  }
  const R = off.length;
  for (let i = 0; i < n; i++) for (let r = 0; r < R - 1; r++) { const a = i * R + r, b = a + R; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let r = 0; r < R; r++) { const a = r, b = n * R + r, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
  if (nr.getY(3) < 0) { g.setIndex(idx.map((v, j) => (j % 3 === 1 ? idx[j + 1] : j % 3 === 2 ? idx[j - 1] : v))); g.computeVertexNormals(); }
  return g;
}

/* ---------- BATCH 2: tier accents (ribbon, flower cluster, drip, pearls, gold leaf, ruffles) ---------- */
/* every accent is modelled on the device from the tier's own outline; only ribbon (satin), flowers (petal), gold leaf and
   ruffles (fondant) fetch a material set, and only when first switched on */
function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/* the pan's outline as a wall: a point at arc fraction s, radius r, pushed out d along the wall's normal */
const WALLS = {};
function wallOf(shape) {
  if (WALLS[shape]) return WALLS[shape];
  const O = outline(shape), n = O.n, nx = new Float32Array(n + 1), nz = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n, q = i % n;
    let mx = O.z[b] - O.z[a], mz = -(O.x[b] - O.x[a]);
    if (mx * O.x[q] + mz * O.z[q] < 0) { mx = -mx; mz = -mz; }
    const l = Math.hypot(mx, mz) || 1; nx[i] = mx / l; nz[i] = mz / l;
  }
  const find = (s) => {
    s -= Math.floor(s);
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (O.s[m] <= s) lo = m; else hi = m; }
    return [lo, (s - O.s[lo]) / ((O.s[lo + 1] - O.s[lo]) || 1)];
  };
  /* returns [x, z, nx, nz, th]; th is the tier builder's own angle at that point (its hand-spread wobble is keyed on it) */
  const at = (s, r, d = 0) => {
    const [j, t] = find(s);
    const x = O.x[j] + (O.x[j + 1] - O.x[j]) * t, z = O.z[j] + (O.z[j + 1] - O.z[j]) * t;
    let mx = nx[j] + (nx[j + 1] - nx[j]) * t, mz = nz[j] + (nz[j + 1] - nz[j]) * t;
    const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    return [x * r + mx * d, z * r + mz * d, mx, mz, ((j + t) / n) * Math.PI * 2];
  };
  /* the arc fraction that faces a direction (0 = front of the turntable, growing the way the lathe turns) */
  const sAt = (ph) => {
    let best = 0, bd = 9;
    for (let i = 0; i < n; i++) { let d = Math.atan2(O.x[i], O.z[i]) - ph; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; } }
    return O.s[best];
  };
  return (WALLS[shape] = { O, at, sAt });
}
/* everything an accent needs to know about one tier, in the tier's own space (its foot at y = 0) */
function tierCtx(L, t, i, style, lip, up, foot = []) {
  const sh = t.shape, W = wallOf(sh), seed = 1.3 + i * 2.1, soft = style === 'soft';
  const c = { L, t, i, sh, W, r: t.r, h: t.h, lip, style, seed, up, per: W.O.per * t.r };
  /* the tier builder's hand-spread wobble, repeated exactly, so a ribbon or a flake sits on the real wall and not through it */
  c.jr = (th, y) => (soft ? 0.00035 * (0.6 * Math.sin(3 * th + seed) + 0.4 * Math.sin(7 * th + seed * 2.3 + y * 34)) : 0);
  c.jy = (th) => (soft ? 0.00055 * (Math.sin(5 * th + seed * 1.7) + 0.5 * Math.sin(11 * th + seed * 3.1) + 0.3 * Math.sin(17 * th + seed)) : 0);
  /* a point on the tier's skin: s round the pan, p metres up the wall from the foot, on over the lip and in across the top; d out along the skin */
  c.skin = (s, p, d = 0) => {
    const wallH = t.h - lip, arcL = lip * Math.PI / 2, rEdge = t.r - lip;
    const [ux, uz, nx, nz, th] = W.at(s, 1, 0);
    if (p <= wallH) { const j = c.jr(th, p); return [ux * t.r + nx * (d + j), p, uz * t.r + nz * (d + j)]; }
    if (p <= wallH + arcL) {
      const a = (p - wallH) / lip, rr = lip + d, y = wallH + rr * Math.sin(a), j = c.jr(th, y);
      const dy = c.jy(th) * smooth(t.h - 3.2 * lip, t.h, wallH + lip * Math.sin(a));
      return [ux * rEdge + nx * (rr * Math.cos(a) + j), y + dy, uz * rEdge + nz * (rr * Math.cos(a) + j)];
    }
    const rad = Math.max(0, rEdge - (p - wallH - arcL)), w = rad / rEdge;
    const rr = rad + c.jr(th, t.h) * w * w * w;
    return [ux * rr, t.h + d + c.jy(th) * w * w * w * w, uz * rr];
  };
  /* shade from whatever stands on this tier's top (the same list the tier itself is shaded with) */
  c.footAO = (x, z) => {
    let ao = 1;
    for (const f of foot) { const sd = edgeGap(f.shape, f.r, x - f.ox, z); const a = sd <= 0 ? f.inner : 1 - (1 - f.edge) * (1 - smooth(0, f.ramp, sd)); if (a < ao) ao = a; }
    return ao;
  };
  return c;
}

/* a growing mesh: positions, colours (RGB shade), uvs and triangles */
const mkB = () => ({ pos: [], col: [], uv: [], idx: [] });
function quads(B, base, C, R, flip) { /* a (C+1) x (R+1) grid starting at vertex base */
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const a = base + j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1;
    if (flip) B.idx.push(a, c, b, b, c, d); else B.idx.push(a, b, c, b, d, c);
  }
}
function finish(B, normals = true) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
  g.setIndex(B.idx);
  if (normals) g.computeVertexNormals();
  return g;
}
/* weld the normals of two columns that are the same points (where a strip closes round the tier) */
function weldCols(g, C, R, i0 = 0, i1 = C) {
  const nrm = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j <= R; j++) { const p = j * (C + 1) + i0, q = j * (C + 1) + i1; a.fromBufferAttribute(nrm, p); b.fromBufferAttribute(nrm, q); a.add(b).normalize(); nrm.setXYZ(p, a.x, a.y, a.z); nrm.setXYZ(q, a.x, a.y, a.z); }
}
const shade = (B, v) => B.col.push(CAKE.seam[0] + (1 - CAKE.seam[0]) * v, CAKE.seam[1] + (1 - CAKE.seam[1]) * v, CAKE.seam[2] + (1 - CAKE.seam[2]) * v);

/* shade lying on the tier's own wall: a band from p0 (strength a0) to p1 (a1), all the way round */
function wallBand(c, p0, p1, a0, a1, d = 0.0003) {
  const n = c.W.O.n, R = 4, pos = [], col = [], idx = [];
  for (let j = 0; j <= R; j++) {
    const f = j / R, p = p0 + (p1 - p0) * f, a = a0 + (a1 - a0) * (f * f * (3 - 2 * f));
    for (let i = 0; i <= n; i++) { const q = c.skin(c.W.O.s[i], p, d); pos.push(q[0], q[1], q[2]); col.push(1, 1, 1, a); }
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, shadowMat); m.renderOrder = 2;
  return m;
}
/* a soft round shade lying flat (on a board or a tier's top), stretched to sx by sz and turned to ph */
const blobRing = (rad) => { const out = []; for (let i = 0; i < 48; i++) out.push([Math.sin((i / 48) * Math.PI * 2) * rad, Math.cos((i / 48) * Math.PI * 2) * rad]); return out; }; /* 48 sides: its edge fades to nothing, so no more are ever seen */
function flatBlob(x, y, z, sx, sz, ph, a) {
  const m = footShadow(blobRing, 0.6, 0, a, 0.4);
  m.position.set(x, y, z); m.scale.set(sx, 1, sz); m.rotation.y = ph;
  return m;
}

/* ---------- materials ---------- */
const satinMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.64, sheen: 0.25, sheenRoughness: 0.5, anisotropy: 0.78, anisotropyRotation: 0, /* a long soft shine across the band, as satin gives */ envMapIntensity: 1.0, normalScale: new THREE.Vector2(0.45, 0.45), specularIntensity: 0.9 });
const petalMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, sheen: 0.3, sheenRoughness: 0.6, envMapIntensity: 0.8, normalScale: new THREE.Vector2(0.6, 0.6), emissiveIntensity: 0.05 });
const leafMat = new THREE.MeshPhysicalMaterial({ color: '#97A487', vertexColors: true, roughness: 0.7, sheen: 0.4, sheenRoughness: 0.5, envMapIntensity: 0.75, normalScale: new THREE.Vector2(0.6, 0.6) });
/* the lighter flowers (a rose under about seventy pixels across) are too small for the petal's fine grain to show: the same two
   materials without the grain picture */
const petalFarMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, sheen: 0.3, sheenRoughness: 0.6, envMapIntensity: 0.8, emissiveIntensity: 0.05 });
const leafFarMat = new THREE.MeshPhysicalMaterial({ color: '#97A487', vertexColors: true, roughness: 0.7, sheen: 0.4, sheenRoughness: 0.5, envMapIntensity: 0.75 });
/* dark chocolate ganache poured warm: glossy, with a little body */
const ganacheDripMat = new THREE.MeshStandardMaterial({ color: '#3E2318', vertexColors: true, roughness: 0.13, envMapIntensity: 1.15 }); /* one glossy layer: a second clear coat cost a phone a lot and added little on a dark ganache */
const goldMat = new THREE.MeshPhysicalMaterial({ color: '#FFF1CC', vertexColors: true, metalness: 1, roughness: 0.72, envMapIntensity: 3.4, normalScale: new THREE.Vector2(0.55, 0.55) });
const ruffleMat = new THREE.MeshPhysicalMaterial({ color: ICING, vertexColors: true, roughness: 0.5, sheen: 0.3, sheenRoughness: 0.4, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.22, 0.22), emissiveIntensity: 0.03 });
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(46,30,20,0.55)'); grd.addColorStop(0.45, 'rgba(46,30,20,0.32)'); grd.addColorStop(1, 'rgba(46,30,20,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* sugar pearls (dragees): a pearly lustre coat over white sugar */
/* sugar pearls (dragees): glossy sugar with a thin pearly film. Each pearl is drawn as a disc that always faces the camera
   and is shaded as a true sphere (its normal is worked out per pixel), so it is perfectly round at any distance for two
   triangles; 260 real spheres cost a phone far more for the same picture. Edges are smoothed by the anti-aliasing. */
const sugarPearlMat = new THREE.MeshPhysicalMaterial({ color: '#F3EEE6', roughness: 0.2, iridescence: 0.55, iridescenceIOR: 1.4, iridescenceThicknessRange: [280, 440], envMapIntensity: 1.15, alphaToCoverage: true });
sugarPearlMat.onBeforeCompile = (sh) => {
  sh.vertexShader = 'varying vec2 vSp;\n' + sh.vertexShader.replace('#include <project_vertex>', `
	vSp = position.xy;
	float pR = length( instanceMatrix[ 0 ].xyz );
	vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
	mvPosition.xyz += vec3( position.xy * pR, pR * 0.55 ); /* face the camera, a little forward so what it rests on never cuts the disc */
	gl_Position = projectionMatrix * mvPosition;`);
  sh.fragmentShader = 'varying vec2 vSp;\n' + sh.fragmentShader
    .replace('void main() {', 'void main() {\n\tfloat pR = length( vSp );\n\tif ( pR > 1.0 ) discard;')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vec3( vSp, sqrt( max( 0.0, 1.0 - pR * pR ) ) ) );\n\tnonPerturbedNormal = normal;')
    .replace('#include <opaque_fragment>', 'gl_FragColor = vec4( outgoingLight, 1.0 - smoothstep( 1.0 - 1.5 * fwidth( pR ), 1.0, pR ) );');
};
const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });

/* ---------- ribbon: a satin band round the foot, its cut end lapped over the start ---------- */
function ribbon(c, rnd) {
  const B = mkB(), width = 0.8 * IN, p0 = 0.0011, T = 0.00032, d0 = 0.00045, ov = 0.014, per = c.per;
  const s0 = 0.1 + 0.27 * c.i + 0.05 * rnd();
  /* across the band: the top edge tucks to the wall, the face, the bottom edge tucks back */
  const rows = [[0, p0 + width, -0.0004], [0.004, p0 + width - 0.00012, 0.55], [0.02, p0 + width - 0.0005, 0.95]];
  for (let k = 1; k < 6; k++) { const v = 0.02 + 0.96 * (k / 6); rows.push([v, p0 + width - 0.0005 - (width - 0.001) * (k / 6), 1]); }
  rows.push([0.98, p0 + 0.0005, 0.95], [0.996, p0 + 0.00012, 0.55], [1, p0, -0.0004]);
  const R = rows.length - 1, total = per + ov, C = Math.ceil(total / 0.0036);
  const wob = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let j = 0; j <= R; j++) {
    const [v, p, out] = rows[j];
    const cut = 0.004 * (v - 0.5); /* the end is cut on a slant */
    for (let i = 0; i <= C; i++) {
      const u = (i / C) * (total + cut);
      const lap = smooth(per - 0.007, per - 0.0012, u) * (T * 1.7); /* the second turn rides over the first */
      const ease = 1 - 4 * (v - 0.5) * (v - 0.5);
      const ripple = (0.00010 * Math.sin((u / per) * Math.PI * 2 * 9 + wob[0]) + 0.00006 * Math.sin((u / per) * Math.PI * 2 * 23 + wob[1])) * ease
        + 0.00016 * Math.exp(-Math.pow((u - per + 0.002) / 0.006, 2)) * ease; /* a little slack where the ends meet */
      const d = out < 0 ? out + lap : d0 + out * T + lap + ripple;
      const q = c.skin(s0 + u / per, p, d);
      B.pos.push(q[0], q[1], q[2]);
      B.uv.push((v * width) / 0.03, u / 0.045);
      /* shade: the board under the bottom edge, and the start of the ribbon just past the lapped end */
      let ao = 0.72 + 0.28 * smooth(p0, p0 + 0.004, p);
      const past = u - ov - cut;
      if (u < per && past > -0.0004) ao *= 0.55 + 0.45 * smooth(0, 0.0045, past);
      if (out < 0.6) ao *= 0.8;
      shade(B, ao);
    }
  }
  quads(B, 0, C, R, true);
  /* the cut end: a thin face from the outside of the ribbon to the inside */
  const base = B.pos.length / 3;
  for (let j = 2; j <= R - 2; j++) {
    const [v, p] = rows[j], cut = 0.004 * (v - 0.5), u = total + cut;
    for (const dd of [d0 + T + T * 1.7, d0 + T * 1.7 - 0.00005]) { const q = c.skin(s0 + u / per, p, dd); B.pos.push(q[0], q[1], q[2]); B.uv.push(0, 0); shade(B, 0.86); }
  }
  for (let j = 0; j < R - 4; j++) { const a = base + j * 2; B.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = finish(B);
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(g, satinMat));
  /* the ribbon's top edge stands a hair off the icing: a fine line of shade just above it */
  grp.add(wallBand(c, p0 + width, p0 + width + 0.0028, 0.3, 0));
  return grp;
}

/* ---------- pearls: sugar pearls pressed into the foot, each a little different, hand-spaced ---------- */
let pearlGeo = null;
function pearls(c, rnd) {
  if (!pearlGeo) { pearlGeo = new THREE.PlaneGeometry(2, 2); pearlGeo.userData.keep = true; }
  const base = pick3([0.0041, 0.0038, 0.0036], c), list = [];
  let run = 0;
  for (;;) {
    const pr = base * (0.93 + 0.14 * rnd()) * (rnd() < 0.07 ? 0.88 : 1), gap = 0.00008 + 0.0006 * rnd() * rnd();
    if (run + 2 * pr + gap > c.per) break;
    list.push({ at: run + pr, pr }); run += 2 * pr + gap;
  }
  const spare = (c.per - run) / list.length, s0 = rnd();
  const ball = new THREE.InstancedMesh(pearlGeo, sugarPearlMat, list.length);
  const under = new THREE.InstancedMesh(blobGeo(), blobMat, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), col = new THREE.Color();
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  list.forEach((b, k) => {
    const s = s0 + (b.at + spare * (k + 0.5)) / c.per, y = b.pr * 0.9 + (rnd() - 0.5) * 0.0003;
    const q = c.skin(s, y, b.pr - 0.0008), w = c.W.at(s, 1, 0);
    P.set(q[0], y, q[2]); S.setScalar(b.pr);
    Q.identity();
    ball.setMatrixAt(k, M.compose(P, Q, S));
    col.setRGB(1, 1, 1).multiplyScalar(0.95 + 0.07 * rnd()); col.g *= 0.995; col.b *= 0.985 + 0.02 * rnd();
    ball.setColorAt(k, col);
    /* shade on the surface each pearl sits on */
    P.set(q[0] - w[2] * 0.0004, 0.0003, q[2] - w[3] * 0.0004); S.set(b.pr * 2.5, b.pr * 2.5, 1);
    under.setMatrixAt(k, M.compose(P, flat, S));
  });
  under.renderOrder = 2;
  const grp = new THREE.Group(); grp.add(under, ball);
  /* and on the wall the row is pressed against: darkest right behind the pearls, gone a little above them */
  grp.add(wallBand(c, 0, base * 1.1, 0.34, 0.26), wallBand(c, base * 1.1, base * 2.6, 0.26, 0));
  return grp;
}
let blobGeoCache = null;
function blobGeo() { if (!blobGeoCache) { blobGeoCache = new THREE.PlaneGeometry(1, 1); blobGeoCache.userData.keep = true; } return blobGeoCache; }

/* ---------- drip: ganache poured on the top, rolling over the edge, running down in tongues of every length ---------- */
function drip(c, rnd) {
  const per = c.per, lip = c.lip, wallH = c.h - lip, arcL = lip * Math.PI / 2;
  const P0 = wallH + arcL; /* skin distance where the top begins */
  const k2 = Math.PI * 2 / per;
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  /* the short curtain between the tongues: a scalloped edge */
  const curtain = (x) => 0.0036 + 0.0011 * Math.sin(x * k2 * 9 + ph[0]) + 0.0008 * Math.sin(x * k2 * 23 + ph[1]) + 0.0005 * Math.sin(x * k2 * 41 + ph[2]);
  const film = 0.0011, pool = 0.0017;
  const grp = new THREE.Group();
  /* 1. the pool on top, over the lip and the curtain: one sheet, columns round the tier */
  {
    const B = mkB(), C = Math.ceil(per / 0.003);
    const tops = [], rEdge = c.r - lip;
    for (const f of [1, 0.45, 0.16, 0.07, 0.03, 0.012, 0.003]) tops.push(P0 + rEdge * f);
    const prof = [...tops, P0, P0 - arcL * 0.33, P0 - arcL * 0.66, wallH]; /* top, then over the lip */
    const curtainRows = 6;
    const R = prof.length - 1 + curtainRows;
    for (let j = 0; j <= R; j++) {
      for (let i = 0; i <= C; i++) {
        const x = (i / C) * per, s = i / C;
        let p, d, ao = 1;
        if (j < prof.length) {
          p = prof[j];
          if (p > P0) { /* the pool: level, with a little rounded rise near the rim */
            const fromRim = p - P0;
            d = pool + 0.0004 * smooth(0.012, 0.004, fromRim) * smooth(0, 0.002, fromRim) + 0.00012 * Math.sin(s * 37 + fromRim * 300 + ph[0]);
          } else d = film + (pool - film) * smooth(wallH, P0, p);
        } else {
          const f = (j - prof.length + 1) / curtainRows, Lc = curtain(x), e = Math.pow(f, 0.7);
          p = wallH - Lc * e;
          d = film * Math.sqrt(Math.max(0, 1 - Math.pow(smooth(0.35, 1, e), 2))) * (1 + 0.15 * smooth(0.4, 0.8, e));
          if (f >= 1) d = -0.0001;
        }
        const q = c.skin(s, p, d);
        B.pos.push(q[0], q[1], q[2]); B.uv.push(s * 20, p * 20);
        if (c.footAO && p > P0) ao = c.footAO(q[0], q[2]);
        shade(B, ao);
      }
    }
    quads(B, 0, C, R, true);
    const g = finish(B); weldCols(g, C, R);
    grp.add(new THREE.Mesh(g, ganacheDripMat));
  }
  /* 2. the tongues: each runs straight down, gets heavier as it goes and ends in a round bead */
  const B = mkB();
  let x = rnd() * 0.02;
  const end = per - 0.008;
  while (x < end) {
    const w = (rnd() < 0.2 ? 0.0024 : 0.0032) + 0.0026 * rnd(), k = rnd();
    let len = k < 0.2 ? 0.006 + 0.006 * rnd() : k < 0.8 ? 0.012 + 0.018 * rnd() : 0.03 + 0.016 * rnd();
    len = Math.min(len, wallH * 0.66);
    const cx = x + w * 1.6;
    if (cx + w * 1.6 > per + (x === 0 ? 0 : 0.0)) break;
    if (len > curtain(cx) + w * 0.6) {
      const NA = 10, NB = 16, base = B.pos.length / 3, bulb = 0.0006 + 0.0008 * rnd();
      for (let jb = 0; jb <= NB; jb++) {
        const bb = jb / NB, y = len * (1 - Math.pow(1 - bb, 1.8)); /* rows crowd towards the bead */
        const flare = 1 + 0.9 * (1 - smooth(0, curtain(cx) + 0.004, y)); /* widens into the curtain at the top */
        let hw = w * flare;
        const tipC = len - w;
        if (y > tipC) hw = Math.sqrt(Math.max(0, w * w - (y - tipC) * (y - tipC)));
        for (let ja = 0; ja <= NA; ja++) {
          const a = Math.sin((Math.PI / 2) * ((ja / NA) * 2 - 1)); /* columns crowd towards the edges */
          const xx = a * hw;
          const e = y > tipC ? w - Math.hypot(xx, y - tipC) : hw - Math.abs(xx);
          const edge = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, Math.max(0, e) / 0.0017), 2)));
          const body = film * 0.92 + 0.00045 * smooth(0, len, y) + bulb * smooth(len - 2.6 * w, len - 0.8 * w, y);
          const d = y < 0.0008 ? film * 0.8 : body * edge - 0.00005;
          const q = c.skin((cx + xx) / per, wallH - y, d);
          B.pos.push(q[0], q[1], q[2]); B.uv.push(xx * 20, y * 20);
          shade(B, 0.93 + 0.07 * edge);
        }
      }
      quads(B, base, NA, NB, true);
    }
    x = cx + w * 1.6 + 0.002 + 0.026 * rnd() * rnd();
  }
  if (B.idx.length) grp.add(new THREE.Mesh(finish(B), ganacheDripMat));
  return grp;
}

/* ---------- gold leaf: torn flakes laid on by hand, thick in a sweep, a few strays ---------- */
function goldLeaf(c, rnd) {
  const B = mkB(), per = c.per, wallH = c.h - c.lip;
  const sC = c.W.sAt(THREE.MathUtils.degToRad(pick3([-12, 28, 58], c))) + (rnd() - 0.5) * 0.02;
  const flakes = [];
  const big = 16 + (rnd() * 6 | 0), tiny = 46 + (rnd() * 14 | 0);
  const gauss = () => { let s = 0; for (let k = 0; k < 4; k++) s += rnd(); return (s - 2) / 0.58; };
  for (let k = 0; k < big + tiny; k++) {
    const isBig = k < big, tau = rnd();
    const sweepX = (tau - 0.5) * 0.11 * (c.r / 0.12) * per; /* metres round the tier along the sweep */
    const sweepP = 0.12 * wallH + tau * 0.84 * wallH;
    const spread = isBig ? 0.010 : 0.022;
    let u = sweepX + gauss() * spread, p = sweepP + gauss() * spread * 0.8;
    if (!isBig && rnd() < 0.22) { u = (rnd() - 0.5) * per * 0.5; p = rnd() * wallH; } /* a few strays */
    const size = isBig ? 0.0035 + 0.0055 * rnd() * rnd() + 0.002 * rnd() : 0.0006 + 0.0018 * rnd() * rnd();
    p = Math.min(Math.max(p, size * 1.9 + 0.001), c.h - 0.001);
    flakes.push({ u, p, size, isBig });
  }
  flakes.sort((a, b) => b.size - a.size); /* small pieces lie over big ones */
  flakes.forEach((f, idx) => {
    const K = f.isBig ? 36 : 11, rings = f.isBig ? [0, 0.55, 0.88, 1] : [0, 1];
    const lobes = [], tears = [];
    for (let m = 0; m < 4; m++) lobes.push([1 + m + (rnd() * 2 | 0), (0.32 / (m + 1)) * rnd(), rnd() * 6]);
    for (let m = 0; m < 2; m++) if (rnd() < 0.6) tears.push([rnd() * Math.PI * 2, 0.06 + 0.1 * rnd(), 0.25 + 0.35 * rnd()]);
    const jag0 = []; for (let m = 0; m < K; m++) jag0.push(rnd());
    const jag = jag0.map((v, m) => 0.5 * v + 0.25 * (jag0[(m + 1) % K] + jag0[(m + K - 1) % K])); /* torn, not serrated */
    const lift = []; for (let m = 0; m < K; m++) lift.push(rnd() < 0.3 ? rnd() : 0);
    const el = 1 + 0.7 * rnd(), rot = rnd() * Math.PI, cr = Math.cos(rot), sr = Math.sin(rot);
    const crink = []; for (let m = 0; m < 4; m++) { const a = rnd() * Math.PI * 2, wl = 0.0012 + 0.0025 * rnd(); crink.push([Math.cos(a) / wl * Math.PI * 2, Math.sin(a) / wl * Math.PI * 2, rnd() * 6, 0.00004 + 0.00006 * rnd()]); }
    const uo = [rnd(), rnd()], ur = rnd() * Math.PI * 2, uc = Math.cos(ur), us = Math.sin(ur);
    const bright = 0.84 + 0.2 * rnd(), lay = 0.00035 + idx * 0.000012;
    const base = B.pos.length / 3;
    /* the centre, then rings out to the torn edge */
    const put = (lx, ly, ring, m) => {
      const ex = lx * el, gx = ex * cr - ly * sr, gy = ex * sr + ly * cr;
      let d = lay;
      for (const q of crink) d += q[3] * Math.sin(q[0] * gx + q[1] * gy + q[2]);
      if (ring >= 0.9 && m >= 0) d += 0.00022 * lift[m] * ring;
      const q = c.skin(sC + (f.u + gx) / per, f.p + gy, d);
      B.pos.push(q[0], q[1], q[2]);
      B.uv.push((gx * uc - gy * us) / 0.035 + uo[0], (gx * us + gy * uc) / 0.035 + uo[1]);
      const v = bright * (ring >= 1 ? 0.88 : 1);
      B.col.push(v, v, v);
    };
    put(0, 0, 0, -1);
    for (let ri = 1; ri < rings.length; ri++) for (let m = 0; m < K; m++) {
      const a = (m / K) * Math.PI * 2;
      let rad = 1;
      for (const l of lobes) rad += l[1] * Math.sin(l[0] * a + l[2]);
      for (const t of tears) { let da = Math.atan2(Math.sin(a - t[0]), Math.cos(a - t[0])); rad -= t[2] * Math.exp(-Math.pow(da / t[1], 2)); }
      if (rings[ri] === 1) rad *= 0.9 + 0.2 * jag[m]; /* the torn, ragged edge */
      rad = Math.max(0.18, rad) * f.size * rings[ri];
      put(rad * Math.cos(a), rad * Math.sin(a), rings[ri], m);
    }
    for (let m = 0; m < K; m++) B.idx.push(base, base + 1 + m, base + 1 + ((m + 1) % K));
    for (let ri = 1; ri < rings.length - 1; ri++) for (let m = 0; m < K; m++) {
      const a = base + 1 + (ri - 1) * K + m, b = base + 1 + (ri - 1) * K + ((m + 1) % K), cc = a + K, dd = b + K;
      B.idx.push(a, cc, b, b, cc, dd);
    }
  });
  return new THREE.Mesh(finish(B), goldMat);
}

/* ---------- ruffles: rows of fondant strip, fixed along the top edge, the free edge gathered into folds ---------- */
function ruffles(c, rnd) {
  const grp = new THREE.Group(), per = c.per, wallH = c.h - c.lip;
  const Wf = 0.95 * IN, gapRow = 0.72 * IN, T = 0.0011;
  const rowsAt = [];
  for (let pa = wallH + c.lip * 0.4; pa - Wf * 0.86 > -0.002; pa -= gapRow) rowsAt.push(pa);
  /* the bottom row must reach the foot: share the rows evenly so it does */
  const nL = rowsAt.length - 1, want = Wf * 0.86 + 0.0006;
  if (nL > 0 && rowsAt[nL] - want > 0.0005) { const sc = (rowsAt[0] - want) / (rowsAt[0] - rowsAt[nL]); for (let k = 0; k <= nL; k++) rowsAt[k] = rowsAt[0] - (rowsAt[0] - rowsAt[k]) * sc; }
  const B = mkB();
  rowsAt.forEach((pa, k) => {
    const C = Math.ceil(per / 0.0026), RV = 6, R = RV + 3;
    /* the folds: a run of uneven pleats (5 to 12 mm), closed so the strip meets itself */
    const raw = new Float32Array(C + 1); let acc = 0;
    const w1 = rnd() * 6, w2 = rnd() * 6;
    for (let i = 0; i <= C; i++) { raw[i] = acc; const u = (i / C) * per; const wl = 0.0158 + 0.0042 * Math.sin(u * 2 * Math.PI / per * 5 + w1) + 0.0022 * Math.sin(u * 2 * Math.PI / per * 13 + w2); acc += (per / C) / wl * Math.PI * 2; }
    const turns = Math.round(acc / (Math.PI * 2)), scl = (turns * Math.PI * 2) / raw[C];
    const amp = new Float32Array(C + 1);
    for (let i = 0; i <= C; i++) { raw[i] *= scl; const u = (i / C) * per; amp[i] = 0.8 + 0.25 * Math.sin(u * 2 * Math.PI / per * 7 + w2) + 0.12 * Math.sin(u * 2 * Math.PI / per * 19 + w1); }
    const base = B.pos.length / 3;
    const s0 = rnd();
    for (let j = 0; j <= R; j++) {
      for (let i = 0; i <= C; i++) {
        const u = (i / C) * per, ph = raw[i], pl = 0.5 - 0.5 * Math.cos(ph);
        const v = Math.min(1, j / RV);
        /* a gathered strip: the free edge swings out and back in soft rounded folds, and slides sideways as it does */
        const fold = Math.pow(v, 1.2) * (0.0011 + 0.0060 * pl * amp[i]);
        const slide = Math.pow(v, 1.3) * 0.0019 * Math.sin(ph) * amp[i]; /* kept below the point where the strip would fold back on itself */
        let p = pa - v * Wf * 0.88 - 0.0007 * v * Math.sin(ph * 0.37 + w1);
        let d = 0.0006 + fold;
        /* shade: tucked under the row above at the top of the strip, and deep in each fold */
        let ao = k === 0 ? 0.8 + 0.2 * smooth(0, 0.3, v) : 0.46 + 0.54 * smooth(0, 0.4, v);
        ao *= 1 - 0.46 * Math.pow(1 - pl, 1.5) * smooth(0.1, 0.75, v);
        if (j > RV) { /* the hem: the strip's cut edge rolls back to show its thickness */
          const b = ((j - RV) / 3) * Math.PI;
          d -= (T / 2) * (1 - Math.cos(b)); p += (T / 2) * Math.sin(b) * 0.8;
          ao *= 0.95;
        }
        const q = c.skin(s0 + (u + slide) / per, p, d);
        B.pos.push(q[0], q[1], q[2]);
        B.uv.push(u / (6 * IN), (v * Wf) / (6 * IN) + k * 0.37);
        shade(B, Math.min(1, ao));
      }
    }
    quads(B, base, C, R, true);
  });
  const g = finish(B);
  /* weld where each strip closes on itself */
  {
    const C = Math.ceil(per / 0.0026), R = 9, nrm = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let k = 0; k < rowsAt.length; k++) for (let j = 0; j <= R; j++) { const p = k * (C + 1) * (R + 1) + j * (C + 1), q = p + C; a.fromBufferAttribute(nrm, p); b.fromBufferAttribute(nrm, q); a.add(b).normalize(); nrm.setXYZ(p, a.x, a.y, a.z); nrm.setXYZ(q, a.x, a.y, a.z); }
  }
  grp.add(new THREE.Mesh(g, ruffleMat));
  grp.add(wallBand(c, rowsAt[0] - 0.0002, rowsAt[0] + 0.003, 0.22, 0, 0.0004));
  return grp;
}

/* ---------- flower cluster: sugar roses, buds and blossoms with leaves, tucked on the tier's ledge ---------- */
/* a thin sheet given real thickness: the front grid already in B (base..), a back offset along the surface's normal by th(row),
   and a rounded rim joining them along the left, top and right edges (the base is hidden in the flower) */
function thicken(B, base, NA, NB, F, th, rim = true) {
  const at = (ja, jb) => jb * (NA + 1) + ja, Nn = [];
  for (let jb = 0; jb <= NB; jb++) for (let ja = 0; ja <= NA; ja++) {
    const du = F[at(Math.min(ja + 1, NA), jb)].clone().sub(F[at(Math.max(ja - 1, 0), jb)]);
    const dv = F[at(ja, Math.min(jb + 1, NB))].clone().sub(F[at(ja, Math.max(jb - 1, 0))]);
    Nn[at(ja, jb)] = du.cross(dv).normalize();
  }
  const back = B.pos.length / 3;
  F.forEach((p, k) => {
    const t = th((k / (NA + 1)) | 0);
    B.pos.push(p.x - Nn[k].x * t, p.y - Nn[k].y * t, p.z - Nn[k].z * t);
    B.uv.push(B.uv[(base + k) * 2] + 0.37, B.uv[(base + k) * 2 + 1]);
    B.col.push(B.col[(base + k) * 3] * 0.95, B.col[(base + k) * 3 + 1] * 0.95, B.col[(base + k) * 3 + 2] * 0.95);
  });
  quads(B, back, NA, NB, true);
  if (!rim) return; /* the far version: the rim is under a pixel wide there */
  const loop = [];
  for (let jb = 0; jb <= NB; jb++) loop.push([0, jb, at(1, jb)]);
  for (let ja = 1; ja < NA; ja++) loop.push([ja, NB, at(ja, NB - 1)]);
  for (let jb = NB; jb >= 0; jb--) loop.push([NA, jb, at(NA - 1, jb)]);
  const rb = B.pos.length / 3, outs = [];
  for (const [ja, jb, inK] of loop) {
    const k = at(ja, jb), p = F[k], n = Nn[k], t = th(jb);
    const out = p.clone().sub(F[inK]); out.addScaledVector(n, -out.dot(n)); out.normalize();
    outs.push(out);
    for (const [fn, fo] of [[0, 0], [0.5, 0.5], [1, 0]]) {
      B.pos.push(p.x - n.x * t * fn + out.x * t * fo, p.y - n.y * t * fn + out.y * t * fo, p.z - n.z * t * fn + out.z * t * fo);
      B.uv.push(B.uv[(base + k) * 2], B.uv[(base + k) * 2 + 1]);
      B.col.push(B.col[(base + k) * 3] * 1.04, B.col[(base + k) * 3 + 1] * 1.04, B.col[(base + k) * 3 + 2] * 1.04);
    }
  }
  const P = (i) => new THREE.Vector3(B.pos[i * 3], B.pos[i * 3 + 1], B.pos[i * 3 + 2]);
  for (let q = 0; q < loop.length - 1; q++) for (let r = 0; r < 2; r++) {
    const a = rb + q * 3 + r, b = a + 3, c = a + 1, d = b + 1;
    const nrm = P(b).sub(P(a)).cross(P(c).sub(P(a)));
    if (nrm.dot(outs[q]) >= 0) B.idx.push(a, b, c, c, b, d); else B.idx.push(a, c, b, c, d, b);
  }
}
/* one petal, built round the flower's axis: it wraps the centre (wrap 1 hugs it, 0 is flat), leans out by tilt as it
   rises, cups across and along its length, and its rim rolls back (curl) with the edges turned out (edge).
   It has a real thickness, thicker at the base, so its rim catches light and it never reads as paper. */
function petal(B, M, o) {
  /* B.lo: the far version of the same petal (same outline and curl, fewer facets, no rim) */
  const na = o.na || 8, NA = B.lo ? (na > 6 ? 4 : na > 5 ? 3 : 2) : na, NB = B.lo ? (na > 6 ? 3 : 2) : o.nb || 8, base = B.pos.length / 3, F = [];
  const st = Math.sin(o.tilt), ct = Math.cos(o.tilt), cp = Math.cos(o.psi), sp = Math.sin(o.psi);
  for (let jb = 0; jb <= NB; jb++) for (let ja = 0; ja <= NA; ja++) {
    const a = (ja / NA) * 2 - 1, b = (jb / NB) * (1 - 0.3 * Math.pow(Math.abs(a), 2.2));
    const w = o.hw * (0.3 + 0.7 * Math.sin((Math.PI / 2) * Math.min(1, b / 0.6))) * (1 - 0.18 * smooth(0.75, 1, b));
    const x = a * w, rim = smooth(0.55, 1, b);
    const rad = o.rho + st * b * o.len + o.curl * o.len * rim * rim + o.edge * o.len * a * a * smooth(0.4, 1, b) - (o.cup || 0) * o.len * (1 - a * a) * Math.sin(Math.PI * b) + o.wave * o.len * Math.sin(a * 4.2 + o.seed) * smooth(0.7, 1, b);
    const hgt = o.y0 + ct * b * o.len - 0.45 * o.curl * o.len * Math.pow(smooth(0.7, 1, b), 2);
    const al = o.psi + (o.wrap * x) / Math.max(rad, 1e-4), flat = (1 - o.wrap) * x;
    const V = new THREE.Vector3(Math.sin(al) * rad + cp * flat, hgt, Math.cos(al) * rad - sp * flat).applyMatrix4(M);
    F.push(V);
    B.pos.push(V.x, V.y, V.z);
    B.uv.push(x / 0.028 + o.u0, b * o.len / 0.028 + o.v0);
    const t = o.ao * (0.66 + 0.34 * smooth(0, 0.55, b));
    B.col.push(t * o.tint[0], t * o.tint[1] * 0.985, t * o.tint[2] * 0.975);
  }
  quads(B, base, NA, NB, false);
  const scl = new THREE.Vector3().setFromMatrixScale(M).x, T = (o.thick || 0.0005) * scl;
  thicken(B, base, NA, NB, F, (jb) => T * (1 - 0.5 * jb / NB), !B.lo);
}
/* a rose: a tight spiral of petals hugging the centre, opening wider ring by ring; a bud stops at the centre.
   Sugar roses are tinted by the material; a fresh rose carries its own colour (opts.tint) and thinner, frillier petals. */
function rose(B, M, Lr, rnd, bud, opts = {}) {
  const fresh = !!opts.fresh, base = opts.tint || [1, 1, 1];
  const n = bud ? 6 : (fresh ? 18 : 15) + (rnd() * 3 | 0), g0 = rnd() * 6;
  for (let k = n - 1; k >= 0; k--) { /* outer petals first, so the hidden inner ones cost nothing to draw */
    const q = bud ? (k / (n - 1)) * 0.38 : k / (n - 1);
    const tilt = THREE.MathUtils.degToRad(3 + (fresh ? 44 : 60) * Math.pow(q, 1.7) + (rnd() - 0.5) * 10 * q);
    const len = Lr * (0.46 + 0.56 * q) * (0.93 + 0.14 * rnd());
    const rho = Lr * (0.025 + 0.3 * Math.pow(q, 0.95));
    const wrap = 1 - 0.6 * Math.pow(q, 1.2);
    let hw = len * (0.5 + 0.35 * q) * (0.92 + 0.16 * rnd());
    hw = Math.min(hw, (1.25 + 1.6 * q) * (rho + Math.sin(tilt) * 0.5 * len)); /* an inner petal can only reach so far round */
    const deep = 1 - q, dk = fresh ? [0.06, 0.2, 0.17] : [0.04, 0.13, 0.11];
    const fine = q > 0.4;
    petal(B, M, {
      psi: g0 + k * 2.399 + (rnd() - 0.5) * 0.35, tilt, len, hw, wrap, rho,
      curl: (fresh ? 0.3 : 0.2) * Math.pow(q, 1.5) * (0.7 + 0.6 * rnd()), edge: 0.14 * q * q * (0.6 + 0.8 * rnd()), cup: (fresh ? 0.22 : 0.12) * q,
      wave: fresh ? 0.022 + 0.025 * rnd() : 0.02 + 0.025 * rnd(), seed: rnd() * 6,
      y0: -Lr * 0.22 * Math.pow(q, 1.2) + Lr * 0.04 * (1 - q), ao: 0.7 + 0.3 * Math.pow(q, 0.7),
      tint: [base[0] * (1 - dk[0] * deep), base[1] * (1 - dk[1] * deep), base[2] * (1 - dk[2] * deep)], u0: rnd(), v0: rnd(),
      na: fine ? 9 : 5, nb: fine ? 8 : 5, thick: (fresh ? 0.00034 : 0.00055) * (Lr / 0.019) ** 0.5,
    });
  }
}
function blossom(B, M, Lr, rnd) {
  const g0 = rnd() * 6;
  for (let k = 0; k < 5; k++) petal(B, M, {
    psi: g0 + (k / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.2, tilt: THREE.MathUtils.degToRad(70 + 12 * rnd()), len: Lr * (0.9 + 0.2 * rnd()), hw: Lr * 0.5,
    wrap: 0.2, rho: Lr * 0.1, curl: 0.08, edge: 0.04, cup: 0.08, wave: 0.02, seed: rnd() * 6, y0: 0, ao: 0.92, tint: [1, 1, 1], u0: rnd(), v0: rnd(), na: 6, nb: 6, thick: 0.0004,
  });
}
/* a leaf: folded along its midrib, drooping, with a real thickness and a rounded edge */
function leaf(B, M, len, wid, rnd) {
  const NA = B.lo ? 2 : 6, NB = B.lo ? 3 : 10, base = B.pos.length / 3, F = [], fold = 0.22 + 0.15 * rnd(), droop = 0.18 + 0.15 * rnd(), tw = (rnd() - 0.5) * 0.3;
  for (let jb = 0; jb <= NB; jb++) for (let ja = 0; ja <= NA; ja++) {
    const a = (ja / NA) * 2 - 1, b = jb / NB;
    const hw = wid * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.04 + b)), 0.8) * (1 - 0.2 * b);
    const x = a * hw, y = b * len, z = fold * wid * Math.abs(a) - droop * len * b * b + tw * x * b + 0.04 * wid * Math.sin(b * 23 + a * 3) * Math.abs(a);
    const V = new THREE.Vector3(x, z, y).applyMatrix4(M); /* the leaf lies along its own z, its face up */
    F.push(V); B.pos.push(V.x, V.y, V.z); B.uv.push(x / 0.03 + 0.3, y / 0.03);
    const t = (0.62 + 0.38 * smooth(0, 0.35, Math.abs(a))) * (0.7 + 0.3 * smooth(0, 0.3, b)) * (Math.abs(a) > 0.85 ? 1.05 : 1);
    B.col.push(t, t * 1.01, t * 0.98);
  }
  quads(B, base, NA, NB, false);
  const scl = new THREE.Vector3().setFromMatrixScale(M).x;
  thicken(B, base, NA, NB, F, (jb) => 0.0006 * scl * (1 - 0.6 * jb / NB), !B.lo);
}
/* where a cluster can sit on a tier's top: the middle of the open ledge in that direction (clear of whatever stands on it) */
function ledgeSpot(c, deg) {
  const ph = THREE.MathUtils.degToRad(deg), dx = Math.sin(ph), dz = Math.cos(ph), up = c.up, arr = c.L.arr;
  if (!up) { const rr = c.r * c.W.O.rho[Math.round(((ph / (Math.PI * 2)) % 1 + 1) % 1 * 719)] - 0.016; return { x: dx * rr, z: dz * rr, ph, w: 0.03 }; }
  const ur = arr === 'floating' ? up.r * 0.72 : arr === 'pillars' ? up.r * 0.62 + 0.02 : up.r;
  let run = [], last = [];
  for (let s = 0; s < c.r * 1.6; s += 0.001) {
    const x = dx * s, z = dz * s;
    const ok = edgeGap(c.sh, c.r, x, z) < -0.002 && edgeGap(arr === 'pillars' ? 'round' : up.shape, ur, x - (up.ox - c.t.ox), z) > 0.002;
    if (ok) run.push(s); else if (run.length) { last = run; run = []; }
  }
  if (run.length) last = run;
  if (!last.length) return null;
  const s = (last[0] + last[last.length - 1]) / 2;
  return { x: dx * s, z: dz * s, ph, w: last[last.length - 1] - last[0] };
}
function flowers(c, rnd, q = 2) {
  const deg = pick3([-24, 30, 64], c);
  const spot = ledgeSpot(c, deg) || ledgeSpot(c, deg + 180);
  const grp = new THREE.Group();
  if (!spot) return grp;
  const P = mkB(), Lf = mkB(), centres = [];
  P.lo = Lf.lo = q < 2;
  const sc = pick3([1.24, 1.14, 1.04], c) * Math.min(1, Math.max(0.7, spot.w / 0.03));
  const out = new THREE.Vector3(Math.sin(spot.ph), 0, Math.cos(spot.ph)), tan = new THREE.Vector3(Math.cos(spot.ph), 0, -Math.sin(spot.ph)), upv = new THREE.Vector3(0, 1, 0);
  const at = (o, t, y) => new THREE.Vector3(spot.x, c.h, spot.z).addScaledVector(out, o * sc).addScaledVector(tan, t * sc).addScaledVector(upv, y * sc);
  const frame = (pos, tiltOut, tiltTan, spin) => {
    const axis = upv.clone().multiplyScalar(Math.cos(tiltOut)).addScaledVector(out, Math.sin(tiltOut)).applyAxisAngle(out, tiltTan).normalize();
    const X = new THREE.Vector3().crossVectors(axis, tan).normalize(), Z = new THREE.Vector3().crossVectors(X, axis);
    const M = new THREE.Matrix4().makeBasis(X, axis, Z).multiply(new THREE.Matrix4().makeRotationY(spin));
    M.setPosition(pos);
    return M;
  };
  const D = THREE.MathUtils.degToRad;
  /* leaves first, tucked under, pointing out and down */
  const leaves = [[-0.004, 0.004, 0.003, D(40), 0.024], [0.003, -0.016, 0.002, D(-55), 0.02], [0.002, 0.024, 0.002, D(70), 0.019], [-0.002, -0.004, 0.0035, D(-15), 0.017]];
  for (const [o, t, y, yaw, len] of leaves) {
    const M = new THREE.Matrix4();
    const dir = out.clone().applyAxisAngle(upv, yaw), side = new THREE.Vector3().crossVectors(upv, dir).normalize();
    M.makeBasis(side, upv, dir).multiply(new THREE.Matrix4().makeRotationZ((rnd() - 0.5) * 0.4)).multiply(new THREE.Matrix4().makeRotationX(-D(8 + 14 * rnd())));
    M.setPosition(at(o, t, y));
    M.scale(new THREE.Vector3(sc, sc, sc));
    leaf(Lf, M, len * (0.9 + 0.2 * rnd()), len * 0.3, rnd);
  }
  const Lr = 0.019;
  const fl = (o, t, y, tiltOut, tiltTan, L, kind) => {
    const M = frame(at(o, t, y), tiltOut, tiltTan, rnd() * 6);
    M.scale(new THREE.Vector3(sc, sc, sc));
    if (kind === 'blossom') { blossom(P, M, L, rnd); centres.push(new THREE.Vector3(0, L * 0.12, 0).applyMatrix4(M)); }
    else rose(P, M, L, rnd, kind === 'bud');
  };
  fl(0.001, 0, 0.0075, D(26), 0, Lr, 'rose');
  fl(0.004, 0.02, 0.0055, D(38), D(16), Lr * 0.8, 'rose');
  fl(-0.002, -0.017, 0.0065, D(22), D(-14), Lr * 0.62, 'bud');
  fl(0.007, -0.009, 0.003, D(44), D(-26), Lr * 0.5, 'bud');
  fl(0.01, 0.008, 0.0015, D(64), D(8), 0.0052, 'blossom');
  fl(-0.004, 0.012, 0.0055, D(30), D(30), 0.0046, 'blossom');
  fl(0.006, -0.025, 0.0012, D(62), D(-40), 0.0048, 'blossom');
  /* a flower rests on the cake: over the top it lies on the icing, past the edge it can only droop, never pass into the wall */
  const rest = (B) => {
    for (let k = 0; k < B.pos.length / 3; k++) {
      const x = B.pos[k * 3], z = B.pos[k * 3 + 2], e = edgeGap(c.sh, c.r, x, z);
      const floor = e < 0 ? c.h + 0.0005 : c.h + 0.0005 - 1.1 * e;
      if (B.pos[k * 3 + 1] < floor) B.pos[k * 3 + 1] = floor;
    }
  };
  rest(P); rest(Lf);
  /* contact: everything is darker where it nears the cake */
  const dim = (B) => { for (let k = 0; k < B.pos.length / 3; k++) { const v = 0.5 + 0.5 * smooth(c.h, c.h + 0.008, B.pos[k * 3 + 1]); B.col[k * 3] *= v; B.col[k * 3 + 1] *= v; B.col[k * 3 + 2] *= v; } };
  dim(P); dim(Lf);
  grp.add(new THREE.Mesh(finish(P), q < 2 ? petalFarMat : petalMat), new THREE.Mesh(finish(Lf), q < 2 ? leafFarMat : leafMat));
  for (const m of grp.children) m.userData.lod = q;
  if (q < 2) return grp; /* the far version is the petals and leaves only; the pearls and the shade are shared */
  /* sugar-pearl centres for the blossoms */
  if (centres.length) {
    if (!pearlGeo) { pearlGeo = new THREE.PlaneGeometry(2, 2); pearlGeo.userData.keep = true; }
    const im = new THREE.InstancedMesh(pearlGeo, sugarPearlMat, centres.length), M = new THREE.Matrix4();
    centres.forEach((p, k) => im.setMatrixAt(k, M.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1).multiplyScalar(0.0013 * sc))));
    im.userData.lod = 2; /* a blossom's pearl is under three pixels wide from afar: the full version only */
    grp.add(im);
  }
  /* shade on the ledge under the cluster, and on the tier above where the flowers lean on it */
  const b = flatBlob(spot.x + out.x * 0.003, c.h + 0.0004, spot.z + out.z * 0.003, 0.036 * sc, 0.022 * sc, spot.ph, 0.5);
  grp.add(b);
  if (c.up && (c.L.arr === 'stacked' || c.L.arr === 'offset')) {
    const uw = wallOf(c.up.shape), dxu = c.up.ox - c.t.ox, sU = uw.sAt(Math.atan2(spot.x - dxu, spot.z)), upr = c.up.r, perU = uw.O.per * upr;
    const pos = [], col = [], idx = [], NU = 16, NV = 6;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const du = ((i / NU) * 2 - 1) * 0.03, pv = (j / NV) * 0.03, q = uw.at(sU + du / perU, upr, 0.0004);
      pos.push(q[0] + dxu, c.h + pv, q[1]);
      col.push(1, 1, 1, 0.42 * Math.exp(-Math.pow(du / 0.016, 2)) * (1 - smooth(0, 0.028, pv)));
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b2 = a + NU + 1; idx.push(a, b2, a + 1, b2, b2 + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shadowMat); m.renderOrder = 2; grp.add(m);
  }
  return grp;
}

/* ---------- BATCH 3: across the tiers, and on top ---------- */
/* a point on a tier's skin, in the whole cake's space */
const cakePt = (c, s, p, d = 0) => { const q = c.skin(s, p, d); return new THREE.Vector3(q[0] + c.t.ox, q[1] + c.t.y0, q[2]); };
const skinN = (c, s, p) => { const a = c.skin(s, p, 0), b = c.skin(s, p, 0.001); return new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); };
/* a flower's frame: its axis, a spin round it, a size, placed at pos */
function flowerM(pos, axis, spin, sc) {
  const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3().crossVectors(axis, ref).normalize(), Z = new THREE.Vector3().crossVectors(X, axis);
  const M = new THREE.Matrix4().makeBasis(X, axis, Z).multiply(new THREE.Matrix4().makeRotationY(spin));
  M.scale(new THREE.Vector3(sc, sc, sc)); M.setPosition(pos);
  return M;
}
/* nothing goes into the cake: a point inside a tier is moved the shorter way out (up onto the top, or out through the wall),
   and everything is shaded darker the nearer it sits to the icing */
function keepOut(B, ctxs, darken = true) {
  for (let k = 0; k < B.pos.length / 3; k++) {
    let x = B.pos[k * 3], y = B.pos[k * 3 + 1], z = B.pos[k * 3 + 2], near = 1;
    for (const c of ctxs) {
      const ly = y - c.t.y0, lx = x - c.t.ox;
      if (ly < -0.002 || ly > c.h + 0.01) continue;
      const e = edgeGap(c.sh, c.r, lx, z);
      if (e < 0.0004 && ly < c.h + 0.0006) {
        const up = c.h + 0.0006 - ly, out = 0.0004 - e;
        if (up < out) y += up; else { const l = Math.hypot(lx, z) || 1; x += (lx / l) * out; z += (z / l) * out; }
      }
      const ly2 = y - c.t.y0, e2 = edgeGap(c.sh, c.r, x - c.t.ox, z);
      if (e2 < 0) near = Math.min(near, smooth(0.0005, 0.009, ly2 - c.h));
      else if (ly2 < c.h) near = Math.min(near, smooth(0.0005, 0.009, e2));
    }
    B.pos[k * 3] = x; B.pos[k * 3 + 1] = y; B.pos[k * 3 + 2] = z;
    if (darken) { const v = 0.52 + 0.48 * near; B.col[k * 3] *= v; B.col[k * 3 + 1] *= v; B.col[k * 3 + 2] *= v; }
  }
}
/* a soft round shade lying on a tier's wall (or over its lip), centred at s, p */
function wallSpot(c, s, p, rw, rh, a) {
  const pos = [], col = [], idx = [], NU = 6, NV = 6;
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const du = ((i / NU) * 2 - 1) * rw, dv = ((j / NV) * 2 - 1) * rh, q = cakePt(c, s + du / c.per, p + dv, 0.0004);
    pos.push(q.x, q.y, q.z);
    col.push(1, 1, 1, a * Math.max(0, 1 - Math.pow(du / rw, 2) - Math.pow(dv / rh, 2)) ** 1.5);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = j * (NU + 1) + i, b = q + NU + 1; idx.push(q, b, q + 1, b, b + 1, q + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, shadowMat); m.renderOrder = 2;
  return m;
}
const topTier = (ctxs) => ctxs.reduce((a, c) => (c.t.y0 + c.h > a.t.y0 + a.h ? c : a), ctxs[0]);

/* ---------- materials ---------- */
/* fresh petals: the petal set, coloured per flower, a velvety sheen (a real rose petal is softer than sugar) */
const freshPetalMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.72, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color('#F6E4E0'), envMapIntensity: 0.75, normalScale: new THREE.Vector2(0.5, 0.5) });
const freshLeafMat = new THREE.MeshStandardMaterial({ color: '#56703F', vertexColors: true, roughness: 0.45, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.6, 0.6) });
/* glazed porcelain for the figurine */
const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, envMapIntensity: 1.1, normalScale: new THREE.Vector2(0.4, 0.4) });
/* gold mirror acrylic: a mirror face, and a cut edge that shows the acrylic */
const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 1, envMapIntensity: 1.7, normalScale: new THREE.Vector2(0.3, 0.3) });
const mirrorEdgeMat = new THREE.MeshStandardMaterial({ color: '#C8B286', metalness: 0.35, roughness: 0.32, envMapIntensity: 1.1 });
/* cupcakes: a pleated paper liner, the sponge dome, and a piped buttercream swirl in the cake's colour */
const linerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, envMapIntensity: 0.85, normalScale: new THREE.Vector2(0.7, 0.7) });
const muffinMat = new THREE.MeshStandardMaterial({ color: '#E2B878', vertexColors: true, roughness: 1, envMapIntensity: 0.7, normalScale: new THREE.Vector2(0.8, 0.8) });
const frostMat = new THREE.MeshStandardMaterial({ color: ICING, vertexColors: true, roughness: 1, envMapIntensity: 0.86, normalScale: new THREE.Vector2(0.3, 0.3), emissiveIntensity: 0.035 }); /* one coat: a sheen layer on 16 swirls cost more than it showed */
/* the far cupcake (under about sixty pixels across) is too small for its paper, crumb or cream texture to show: the same three
   materials without their pictures, carrying each picture's average instead (set once the pictures arrive) */
const linerFarMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, envMapIntensity: 0.85 });
const muffinFarMat = new THREE.MeshStandardMaterial({ color: '#E2B878', vertexColors: true, roughness: 1, envMapIntensity: 0.7 });
const frostFarMat = new THREE.MeshStandardMaterial({ color: ICING, vertexColors: true, roughness: 0.6, envMapIntensity: 0.86, emissiveIntensity: 0.035 });
const plaqueMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, sheen: 0.3, sheenRoughness: 0.4, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.25, 0.25) });

/* ---------- a path down the cake: on each tier from just over its lip to its foot, turning as it goes.
   Stacked, each tier's start lands where the tier above ends, so it reads as one line. ---------- */
function cakePath(ctxs, s0, turn, startIn) {
  const L = ctxs[0].L, joined = L.arr === 'stacked', segs = [];
  let s = s0;
  for (let i = ctxs.length - 1; i >= 0; i--) {
    const c = ctxs[i], wallH = c.h - c.lip, arcL = c.lip * Math.PI / 2;
    const up = joined ? ctxs[i + 1] : null;
    const pTop = wallH + arcL + (up ? c.r - c.lip - up.r - 0.0015 : startIn);
    segs.push({ c, s0: s, s1: s + turn * (c.r / ctxs[0].r) ** 0.3, p0: pTop, p1: 0 });
    s = joined ? s + turn * (c.r / ctxs[0].r) ** 0.3 : s0 + 0.13 * (ctxs.length - i);
  }
  return segs;
}

/* ---------- ribbon spiral ---------- */
/* A satin ribbon wound round the cake as a real helix: it climbs down at one steady angle, so it goes round the back and comes
   back to the front lower down, tier after tier. Stacked, it is one ribbon: at the foot of a tier it folds out across the ledge,
   rolls over the lip and carries on down the next wall. On the other arrangements each tier carries its own length of the same
   winding. It stands a hair off the icing, has its own thickness and edges, and lays soft shade along both sides. */
const SPIRAL_ANGLE = THREE.MathUtils.degToRad(13); /* how steeply the ribbon comes down the wall */
function spiralRuns(ctxs, startIn) {
  const joined = ctxs[0].L.arr === 'stacked', runs = [];
  let run = null;
  for (let i = ctxs.length - 1; i >= 0; i--) {
    const c = ctxs[i], up = joined ? ctxs[i + 1] : null;
    /* from the tier's foot, up the wall, over the lip and in across the top: to the tier above's wall, or a little way in */
    const pTop = c.h - c.lip + c.lip * Math.PI / 2 + (up ? c.r - c.lip - up.r : startIn);
    if (!run || !joined) { run = { parts: [], total: 0 }; runs.push(run); }
    run.parts.push({ c, P0: run.total, pTop });
    run.total += pTop;
  }
  return runs;
}
function ribbonSpiral(ctxs, rnd) {
  const grp = new THREE.Group(), B = mkB(), w = 0.55 * IN, lift = 0.0004, T = 0.0005, tan = Math.tan(SPIRAL_ANGLE);
  /* how long each facet of the ribbon is: a round wall bends gently, so longer ones still hug it; corners need short ones */
  const step = (ctxs[0].sh === 'round' ? 0.0075 : 0.0038) * Math.sin(SPIRAL_ANGLE);
  const sh = { pos: [], col: [], idx: [] };
  /* across the band: an edge on the icing, the edge's own thickness, then the face, a touch fuller in the middle */
  const rows = [[-0.5, 0], [-0.483, 0.62], [-0.445, 1], [-0.22, 1], [0, 1], [0.22, 1], [0.445, 1], [0.483, 0.62], [0.5, 0]];
  const R = rows.length - 1, wob = [rnd() * 6, rnd() * 6];
  let s = 0.8 + 0.02 * rnd(), ran = 0;
  for (const run of spiralRuns(ctxs, 0.007)) {
    /* where the ribbon's middle is, s round the cake, for a distance P down the strip */
    let k0 = 0;
    for (const a of run.parts) { a.s0 = s; a.ks = 1 / (tan * a.c.per); s += a.pTop * a.ks; }
    const part = (P) => { while (k0 < run.parts.length - 1 && P > run.parts[k0].P0 + run.parts[k0].pTop) k0++; while (k0 > 0 && P < run.parts[k0].P0) k0--; return run.parts[k0]; };
    const at = (P) => { const a = part(P); return [a, Math.max(0.0002, a.pTop - (P - a.P0))]; };
    /* the middle runs from just inside the top end to half a width past the foot, so the ribbon ends tucked under the tier */
    const Pa = w / 2 + 0.0012, Pb = run.total + w * 0.5, C = Math.ceil((Pb - Pa) / step), base = B.pos.length / 3;
    for (let j = 0; j <= R; j++) {
      const [v, f] = rows[j], ease = 1 - 4 * v * v;
      for (let i = 0; i <= C; i++) {
        /* the top end is cut on a slant */
        const Pc = Pa + (Pb - Pa) * (i / C) + (i === 0 ? 0.004 * v : 0), mid = part(Pc), sC = mid.s0 + (Pc - mid.P0) * mid.ks;
        const along = ran + Pc / Math.sin(SPIRAL_ANGLE);
        const [a, p] = at(Pc + v * w), c = a.c;
        const puff = 0.00022 * ease * (0.75 + 0.25 * Math.sin(along * 60 + wob[0])) + 0.00006 * ease * Math.sin(along * 210 + wob[1]);
        const q = cakePt(c, sC, p, lift + f * T + puff);
        B.pos.push(q.x, q.y, q.z); B.uv.push(((v + 0.5) * w) / 0.03, along / 0.045);
        /* darker along its edges, and where it sits in the corner at a tier's foot */
        const corner = Math.min(smooth(0, 0.006, p), a.P0 > 0 ? smooth(0, 0.006, a.pTop - p) : 1);
        shade(B, (f === 0 ? 0.8 : f < 1 ? 0.87 : 0.92 + 0.08 * ease) * (0.7 + 0.3 * corner));
      }
    }
    /* which way round the strip faces: out from the cake */
    {
      const i = C >> 1, j = R >> 1, P3 = (k) => new THREE.Vector3(B.pos[k * 3], B.pos[k * 3 + 1], B.pos[k * 3 + 2]);
      const a0 = base + j * (C + 1) + i, n = P3(a0 + 1).sub(P3(a0)).cross(P3(a0 + C + 1).sub(P3(a0)));
      const Pc = Pa + (Pb - Pa) * (i / C), m = part(Pc), out = skinN(m.c, m.s0 + (Pc - m.P0) * m.ks, Math.max(0.0002, m.pTop - (Pc - m.P0)));
      quads(B, base, C, R, n.dot(out) < 0);
      /* the cut end: closed, so the ribbon's thickness shows there too */
      const eb = B.pos.length / 3;
      for (let jj = 1; jj < R; jj++) {
        const k = base + jj * (C + 1), Pc0 = Pa + 0.004 * rows[jj][0], m0 = part(Pc0), q = cakePt(m0.c, m0.s0 + (Pc0 - m0.P0) * m0.ks, at(Pc0 + rows[jj][0] * w)[1], lift);
        B.pos.push(B.pos[k * 3], B.pos[k * 3 + 1], B.pos[k * 3 + 2], q.x, q.y, q.z); B.uv.push(B.uv[k * 2], B.uv[k * 2 + 1], B.uv[k * 2], B.uv[k * 2 + 1]); shade(B, 0.8); shade(B, 0.7);
      }
      for (let jj = 0; jj < R - 2; jj++) { const e = eb + jj * 2; if (n.dot(out) < 0) B.idx.push(e, e + 1, e + 2, e + 2, e + 1, e + 3); else B.idx.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); }
    }
    /* soft shade on the icing along both edges, strongest right at the ribbon */
    for (const side of [-1, 1]) {
      const sb = sh.pos.length / 3, offs = [w / 2 - 0.0012, w / 2 + 0.0008, w / 2 + 0.0042], al = [0.3, 0.2, 0];
      for (let j = 0; j < 3; j++) for (let i = 0; i <= C; i++) {
        const Pc = Pa + (Pb - Pa) * (i / C), mid = part(Pc), sC = mid.s0 + (Pc - mid.P0) * mid.ks, [a, p] = at(Pc + side * offs[j]);
        const q = cakePt(a.c, sC, p, 0.0003); sh.pos.push(q.x, q.y, q.z);
        sh.col.push(1, 1, 1, al[j] * smooth(0, 3, i) * (side > 0 ? 1.15 : 0.9)); /* the underside is a touch darker: the light comes from above */
      }
      for (let j = 0; j < 2; j++) for (let i = 0; i < C; i++) { const a = sb + j * (C + 1) + i, b = a + C + 1; sh.idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    ran += (Pb - Pa) / Math.sin(SPIRAL_ANGLE);
    if (run.parts.length === 1) s += 0.06; /* separate tiers: the next length picks the winding up a little further round */
  }
  grp.add(new THREE.Mesh(finish(B), satinMat));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(sh.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(sh.col, 4)); g.setIndex(sh.idx);
  const m = new THREE.Mesh(g, shadowMat); m.renderOrder = 2; grp.add(m);
  return grp;
}

/* ---------- pearl strand: sugar pearls strung edge to edge down the same kind of path, sizes a touch uneven ---------- */
function pearlStrand(ctxs, rnd) {
  const list = [];
  for (const seg of cakePath(ctxs, 0.47 + 0.03 * rnd(), -0.38, 0.005)) {
    const c = seg.c, len = Math.hypot((seg.s1 - seg.s0) * c.per, seg.p0 - seg.p1);
    let run = 0;
    while (run < len) {
      const pr = 0.0028 * (0.93 + 0.14 * rnd()), t = run / len;
      const s = seg.s0 + (seg.s1 - seg.s0) * t, p = Math.max(pr * 0.9, seg.p0 + (seg.p1 - seg.p0) * t);
      list.push({ c, s, p, pr });
      run += 2 * pr + 0.0001 + 0.0002 * rnd();
    }
  }
  if (!pearlGeo) { pearlGeo = new THREE.PlaneGeometry(2, 2); pearlGeo.userData.keep = true; }
  const ball = new THREE.InstancedMesh(pearlGeo, sugarPearlMat, list.length), under = new THREE.InstancedMesh(blobGeo(), blobMat, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), zf = new THREE.Vector3(0, 0, 1);
  list.forEach((b, k) => {
    const n = skinN(b.c, b.s, b.p), q = cakePt(b.c, b.s, b.p, b.pr * 0.88);
    ball.setMatrixAt(k, M.compose(q, Q.identity(), S.setScalar(b.pr)));
    const qs = cakePt(b.c, b.s, b.p, 0.0003);
    under.setMatrixAt(k, M.compose(qs, Q.setFromUnitVectors(zf, n), S.set(b.pr * 2.7, b.pr * 2.7, 1)));
  });
  under.renderOrder = 2;
  const grp = new THREE.Group(); grp.add(under, ball);
  return grp;
}

/* ---------- flower cascade: sugar roses, buds, blossoms and leaves spilling from the top tier down across the others ---------- */
function flowerCascade(ctxs, rnd, q = 2) {
  const grp = new THREE.Group(), P = mkB(), Lf = mkB(), centres = [], D = THREE.MathUtils.degToRad;
  P.lo = Lf.lo = q < 2;
  const upv = new THREE.Vector3(0, 1, 0);
  const n = ctxs.length;
  for (let i = n - 1; i >= 0; i--) {
    const c = ctxs[i], deg = 52 - 34 * (n - 1 - i), sc = 0.95 + 0.12 * (c.r / ctxs[0].r);
    /* on the ledge (or the top) */
    const spot = ledgeSpot(c, deg);
    if (spot) {
      const out = new THREE.Vector3(Math.sin(spot.ph), 0, Math.cos(spot.ph));
      const at = new THREE.Vector3(spot.x + c.t.ox, c.t.y0 + c.h + 0.006, spot.z);
      const ax = (tilt) => upv.clone().multiplyScalar(Math.cos(D(tilt))).addScaledVector(out, Math.sin(D(tilt))).normalize();
      rose(P, flowerM(at, ax(30), rnd() * 6, sc), 0.022, rnd, false);
      const tan = new THREE.Vector3(Math.cos(spot.ph), 0, -Math.sin(spot.ph));
      rose(P, flowerM(at.clone().addScaledVector(tan, -0.02 * sc).add(new THREE.Vector3(0, -0.001, 0)), ax(40).applyAxisAngle(out, D(-15)), rnd() * 6, sc), 0.012, rnd, true);
      for (const [o, t] of [[0.008, 0.017], [-0.004, -0.03]]) {
        const p = at.clone().addScaledVector(out, o * sc).addScaledVector(tan, t * sc).add(new THREE.Vector3(0, -0.004, 0));
        const M = flowerM(p, ax(60), rnd() * 6, sc); blossom(P, M, 0.0055, rnd); centres.push(new THREE.Vector3(0, 0.0007, 0).applyMatrix4(M));
      }
      for (const yaw of [35, -50, 100]) {
        const dir = out.clone().applyAxisAngle(upv, D(yaw + (rnd() - 0.5) * 20)), side = new THREE.Vector3().crossVectors(upv, dir).normalize();
        const M = new THREE.Matrix4().makeBasis(side, upv, dir).multiply(new THREE.Matrix4().makeRotationX(-D(6 + 10 * rnd())));
        M.setPosition(at.clone().add(new THREE.Vector3(0, -0.003, 0))); M.scale(new THREE.Vector3(sc, sc, sc));
        leaf(Lf, M, 0.022 * (0.9 + 0.2 * rnd()), 0.0068, rnd);
      }
      if (q === 2) grp.add(flatBlob(spot.x + c.t.ox + out.x * 0.004, c.t.y0 + c.h + 0.0004, spot.z + out.z * 0.004, 0.032 * sc, 0.024 * sc, spot.ph, 0.48));
    }
    /* down the wall: a rose, a bud and a blossom drifting round as they fall, each with a leaf */
    const sBase = c.W.sAt(D(deg - 4));
    const trail = [[0.7, -0.01, 'rose', 0.019], [0.47, -0.028, 'bud', 0.011], [0.4, -0.006, 'blossom', 0.006], [0.2, -0.042, 'bud', 0.012], [0.06, -0.022, 'blossom', 0.0055]];
    for (const [ph, ds, kind, Lr] of trail) {
      const s = sBase + ds * (ctxs[0].r / c.r) * 0.6, p = c.h * ph, nn = skinN(c, s, p);
      const pos = cakePt(c, s, p, kind === 'blossom' ? 0.0025 : 0.005);
      const axis = nn.clone().multiplyScalar(Math.cos(D(28))).addScaledVector(upv, Math.sin(D(28))).normalize();
      const M = flowerM(pos, axis, rnd() * 6, sc);
      if (kind === 'blossom') { blossom(P, M, Lr, rnd); centres.push(new THREE.Vector3(0, 0.0007, 0).applyMatrix4(M)); }
      else rose(P, M, Lr, rnd, kind === 'bud');
      const dir = nn.clone().addScaledVector(upv, -0.6).normalize(), side = new THREE.Vector3().crossVectors(nn, dir).normalize();
      const LM = new THREE.Matrix4().makeBasis(side, nn, dir).multiply(new THREE.Matrix4().makeRotationY(D((rnd() - 0.5) * 70)));
      LM.setPosition(cakePt(c, s + 0.004, p - 0.004, 0.002)); LM.scale(new THREE.Vector3(sc, sc, sc));
      leaf(Lf, LM, 0.019 * (0.9 + 0.2 * rnd()), 0.006, rnd);
      if (q === 2) grp.add(wallSpot(c, s, p - Lr * 0.25, Lr * 1.5, Lr * 1.4, 0.4));
    }
  }
  keepOut(P, ctxs); keepOut(Lf, ctxs);
  for (const [B, mat] of q < 2 ? [[P, petalFarMat], [Lf, leafFarMat]] : [[P, petalMat], [Lf, leafMat]]) { const m = new THREE.Mesh(finish(B), mat); m.userData.lod = q; grp.add(m); }
  if (q === 2 && centres.length) {
    if (!pearlGeo) { pearlGeo = new THREE.PlaneGeometry(2, 2); pearlGeo.userData.keep = true; }
    const im = new THREE.InstancedMesh(pearlGeo, sugarPearlMat, centres.length), M = new THREE.Matrix4();
    centres.forEach((p, k) => im.setMatrixAt(k, M.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1).multiplyScalar(0.0012))));
    im.userData.lod = 2;
    grp.add(im);
  }
  return grp;
}

/* ---------- toppers ---------- */
/* fresh garden roses (only roses: the rules refuse toxic fresh blooms) with their own leaves, in a low dome */
function freshTopper(ctxs, rnd) {
  const c = topTier(ctxs), grp = new THREE.Group(), P = mkB(), Lf = mkB(), D = THREE.MathUtils.degToRad, upv = new THREE.Vector3(0, 1, 0);
  const cx = c.t.ox, cy = c.t.y0 + c.h, k = Math.min(1, c.r / 0.09);
  const tints = [[0.98, 0.96, 0.93], [0.97, 0.79, 0.77], [0.98, 0.9, 0.8], [0.94, 0.68, 0.69]];
  const flowersAt = [[0, 0, 0.013, 0, 0.026, 0], [0.03, 0.01, 0.009, 40, 0.021, 1], [-0.028, 0.014, 0.009, -38, 0.022, 2], [0.006, -0.028, 0.008, 160, 0.02, 3],
    [-0.016, -0.024, 0.006, 210, 0.016, 1], [0.024, -0.022, 0.006, 130, 0.015, 0], [0.012, 0.032, 0.006, 15, 0.014, 2], [-0.04, -0.006, 0.004, -90, 0.012, 3]];
  flowersAt.forEach(([x, z, y, yaw, Lr, ti], n) => {
    const out = new THREE.Vector3(x, 0, z), r = out.length(); out.normalize();
    const tilt = r < 0.005 ? 0 : 14 + 700 * r;
    const axis = r < 0.005 ? upv.clone() : upv.clone().multiplyScalar(Math.cos(D(tilt))).addScaledVector(out, Math.sin(D(tilt))).normalize();
    rose(P, flowerM(new THREE.Vector3(cx + x * k, cy + y, z * k), axis, rnd() * 6, k), Lr, rnd, n >= 6, { tint: tints[ti], fresh: true });
  });
  for (let n = 0; n < 9; n++) {
    const yaw = (n / 9) * Math.PI * 2 + rnd() * 0.4, dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new THREE.Vector3().crossVectors(upv, dir).normalize();
    const M = new THREE.Matrix4().makeBasis(side, upv, dir).multiply(new THREE.Matrix4().makeRotationX(-D(4 + 14 * rnd())));
    M.setPosition(new THREE.Vector3(cx + dir.x * 0.022 * k, cy + 0.004, dir.z * 0.022 * k)); M.scale(new THREE.Vector3(k, k, k));
    leaf(Lf, M, 0.032 * (0.85 + 0.3 * rnd()), 0.011, rnd, true);
  }
  keepOut(P, ctxs); keepOut(Lf, ctxs);
  grp.add(new THREE.Mesh(finish(P), freshPetalMat), new THREE.Mesh(finish(Lf), freshLeafMat));
  grp.add(flatBlob(cx, cy + 0.0004, 0, 0.06 * k, 0.06 * k, 0, 0.5));
  return grp;
}

/* a faceless porcelain couple: smooth turned forms, a bell gown and a tall coat, leaning together on an oval base */
function figurine(ctxs, rnd) {
  const c = topTier(ctxs), grp = new THREE.Group(), cx = c.t.ox, cy = c.t.y0 + c.h, k = Math.min(1, c.r / 0.09);
  const B = mkB();
  /* a turned body from a profile of (radius, height); fold adds soft folds to a skirt; flat squashes it front to back */
  const body = (prof, M, fold, flat) => {
    const S = 36, P = prof.length, base = B.pos.length / 3, V = new THREE.Vector3();
    for (let j = 0; j < P; j++) for (let i = 0; i <= S; i++) {
      const th = (i / S) * Math.PI * 2, [r0, y] = prof[j];
      const r = r0 * (1 + fold(y) * Math.sin(9 * th + 0.6 * Math.sin(3 * th)));
      V.set(Math.sin(th) * r * flat[0], y, Math.cos(th) * r * flat[1]).applyMatrix4(M);
      B.pos.push(V.x, V.y, V.z); B.uv.push(i / S * 2, y / 0.04);
      shade(B, 0.7 + 0.3 * smooth(0, 0.012, y));
    }
    quads(B, base, S, P - 1, false);
  };
  const spline = (pts, n) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
  const bride = spline([[0.0002, 0], [0.024, 0.0004], [0.0215, 0.012], [0.0155, 0.03], [0.0085, 0.05], [0.0072, 0.056], [0.0088, 0.064], [0.0098, 0.071], [0.0062, 0.0755], [0.0029, 0.0778], [0.0031, 0.0805], [0.0058, 0.0848], [0.0062, 0.0892], [0.0046, 0.0935], [0.0001, 0.0955]], 40);
  const groom = spline([[0.0002, 0], [0.0098, 0.0004], [0.0094, 0.03], [0.0098, 0.056], [0.0122, 0.08], [0.0118, 0.0868], [0.0068, 0.0905], [0.0033, 0.0925], [0.0035, 0.0952], [0.0063, 0.0995], [0.0066, 0.1038], [0.0049, 0.1078], [0.0001, 0.1096]], 40);
  const lean = THREE.MathUtils.degToRad(4);
  const Mb = new THREE.Matrix4().makeTranslation(cx - 0.0145 * k, cy + 0.004, 0.002).multiply(new THREE.Matrix4().makeRotationZ(-lean)).scale(new THREE.Vector3(k, k, k));
  const Mg = new THREE.Matrix4().makeTranslation(cx + 0.0145 * k, cy + 0.004, -0.002).multiply(new THREE.Matrix4().makeRotationZ(lean)).scale(new THREE.Vector3(k, k, k));
  body(bride, Mb, (y) => 0.045 * (1 - smooth(0.0, 0.045, y)), [1, 0.88]);
  body(groom, Mg, (y) => 0.012 * (1 - smooth(0.0, 0.03, y)), [1.05, 0.78]);
  /* the oval base, with a soft rounded edge */
  const prof = [[0, 0.004], [0.85, 0.004], [0.96, 0.0036], [1, 0.0022], [0.98, 0.0006], [0.94, 0]];
  const base = B.pos.length / 3, S = 64;
  for (let j = 0; j < prof.length; j++) for (let i = 0; i <= S; i++) {
    const th = (i / S) * Math.PI * 2, [f, y] = prof[j];
    B.pos.push(cx + Math.sin(th) * 0.04 * k * f, cy + y, Math.cos(th) * 0.024 * k * f); B.uv.push(i / S * 3, f);
    shade(B, j === 0 ? 1 : 0.8 + 0.2 * (y / 0.004));
  }
  quads(B, base, S, prof.length - 1, true);
  /* where the figures stand on the base: darker */
  const g = finish(B);
  grp.add(new THREE.Mesh(g, porcelainMat));
  grp.add(flatBlob(cx, cy + 0.0004, 0, 0.05 * k, 0.032 * k, 0, 0.55));
  return grp;
}

/* lettering cut from gold mirror acrylic */
function textGeo(str, size, depth, bevel) {
  const g = new TextGeometry(str, { font: sets.font.font, size, height: depth, depth, curveSegments: 6, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2 });
  g.computeBoundingBox();
  const bb = g.boundingBox; g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  g.userData.w = bb.max.x - bb.min.x; g.userData.h = bb.max.y - bb.min.y;
  const n = g.attributes.position.count, col = new Float32Array(n * 3).fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/* the mirror faces and the cut edges become two meshes (each merged with the rest of the cake's by material) */
function acrylicPiece(geos, cx, cy, cz) {
  const face = [], edge = [];
  for (const g of geos) {
    const groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) {
      const part = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(g.attributes)) part.setAttribute(name, new THREE.BufferAttribute(at.array.slice(gr.start * at.itemSize, (gr.start + gr.count) * at.itemSize), at.itemSize));
      (gr.materialIndex === 1 ? edge : face).push(part);
    }
  }
  const grp = new THREE.Group(); grp.position.set(cx, cy, cz);
  grp.add(new THREE.Mesh(mergeGeometries(face), mirrorMat));
  if (edge.length) grp.add(new THREE.Mesh(mergeGeometries(edge), mirrorEdgeMat));
  return grp;
}
/* where a stake goes into the icing: a small dark collar */
const stakeShade = (x, y, z) => flatBlob(x, y + 0.0004, z, 0.006, 0.004, 0, 0.5);
function acrylicNames(ctxs, rnd) {
  const c = topTier(ctxs), grp = new THREE.Group(), cx = c.t.ox, cy = c.t.y0 + c.h, T = 0.003;
  if (!PLAN.names) return grp; /* no words to cut: no names topper (never a placeholder name) */
  const name = textGeo(PLAN.names, 0.0155, T, 0.00025);
  const fit = Math.min(1, (c.r * 1.7) / Math.max(0.001, name.userData.w)); /* long names are cut smaller to sit on the tier */
  if (fit < 1) { name.scale(fit, fit, 1); name.userData.w *= fit; }
  const W = name.userData.w, lift = 0.034;
  name.translate(0, lift, 0);
  /* a slim flourish bar under the names, and two stakes into the cake */
  const bar = new THREE.BoxGeometry(W * 0.92, 0.0022, T); bar.translate(0, lift - 0.0016, 0);
  const stakes = [-W * 0.3, W * 0.3].map((x) => { const s = new THREE.BoxGeometry(0.0028, lift + 0.022, T); s.translate(x, (lift - 0.022) / 2 - 0.0016, 0); return s; });
  const geos = [name, ...[bar, ...stakes].map((g) => { g = g.toNonIndexed(); g.clearGroups(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; })];
  grp.add(acrylicPiece(geos, cx, cy, -0.012));
  for (const x of [-W * 0.3, W * 0.3]) grp.add(stakeShade(cx + x, cy, -0.012));
  return grp;
}
function monogramTopper(ctxs, rnd) {
  const c = topTier(ctxs), grp = new THREE.Group(), cx = c.t.ox, cy = c.t.y0 + c.h, T = 0.0032;
  const R = 0.03, lift = 0.026;
  const pair = PLAN.mono.match(/^(\S+)\s*&\s*(\S+)$/);
  let letters;
  if (pair) { /* "A & M": two big initials with a small ampersand, as drawn */
    const a = textGeo(pair[1], 0.03, T, 0.0003), m = textGeo(pair[2], 0.03, T, 0.0003), amp = textGeo('&', 0.0155, T, 0.0002);
    a.translate(-0.017, lift + R - 0.019, 0); m.translate(0.019, lift + R - 0.019, 0); amp.translate(0.0005, lift + R - 0.012, 0);
    letters = [a, m, amp];
  } else { /* any other monogram: its letters, sized to sit inside the ring */
    const g = textGeo(PLAN.mono, 0.03, T, 0.0003), k = Math.min(1, (R * 1.5) / Math.max(0.001, g.userData.w));
    g.scale(k, k, 1); g.translate(0, lift + R - 0.019 * k, 0);
    letters = [g];
  }
  const ring = new THREE.TorusGeometry(R, 0.0017, 10, 120); ring.translate(0, lift + R, 0);
  const stake = new THREE.BoxGeometry(0.003, lift + 0.02, T); stake.translate(0, (lift - 0.02) / 2 + 0.0005, 0);
  const plain = [ring, stake].map((g) => { g = g.toNonIndexed(); g.clearGroups(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; });
  grp.add(acrylicPiece([...letters, ...plain], cx, cy, 0.0));
  grp.add(stakeShade(cx, cy, 0));
  return grp;
}

/* ---------- monogram plaque: a fondant oval pressed onto the middle tier, gold-painted initials raised on it ---------- */
function monogramPlaque(ctxs, rnd) {
  const want = PLAN.plaque && PLAN.plaque.spot === 'front' ? PLAN.plaque.onTier : ctxs[0].t.index;
  const c = ctxs.find((x) => x.t.index === want) || ctxs[0], grp = new THREE.Group();
  const sC = c.W.sAt(THREE.MathUtils.degToRad(24)), pC = c.h * 0.52, A = 0.03, Bh = 0.021, T = 0.0022;
  const B = mkB(), K = 72, rings = [0, 0.4, 0.7, 0.86, 0.93, 0.975, 1];
  const prof = (f) => (f < 0.86 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((f - 0.86) / 0.14, 2))));
  const base = B.pos.length / 3;
  const put = (u, v, f) => { const q = cakePt(c, sC + u / c.per, pC + v, 0.0003 + T * prof(f)); B.pos.push(q.x, q.y, q.z); B.uv.push(u / (6 * IN), v / (6 * IN)); shade(B, f > 0.97 ? 0.82 : 1); };
  put(0, 0, 0);
  for (let ri = 1; ri < rings.length; ri++) for (let m = 0; m < K; m++) { const a = (m / K) * Math.PI * 2; put(Math.cos(a) * A * rings[ri], Math.sin(a) * Bh * rings[ri], rings[ri]); }
  for (let m = 0; m < K; m++) B.idx.push(base, base + 1 + m, base + 1 + ((m + 1) % K));
  for (let ri = 1; ri < rings.length - 1; ri++) for (let m = 0; m < K; m++) { const a = base + 1 + (ri - 1) * K + m, b = base + 1 + (ri - 1) * K + ((m + 1) % K); B.idx.push(a, a + K, b, b, a + K, b + K); }
  grp.add(new THREE.Mesh(finish(B), plaqueMat));
  /* the initials, bent onto the plaque's face */
  const g0 = textGeo(PLAN.mono, 0.0135, 0.0008, 0.00015), fitK = Math.min(1, (A * 1.6) / Math.max(0.001, g0.userData.w));
  if (fitK < 1) { g0.scale(fitK, fitK, 1); g0.userData.h *= fitK; }
  const g = g0.toNonIndexed(), pos = g.attributes.position, hh = g0.userData.h;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k) - hh / 2, z = pos.getZ(k) + 0.0004;
    const q = cakePt(c, sC + x / c.per, pC + y, 0.0003 + T + z);
    pos.setXYZ(k, q.x, q.y, q.z);
  }
  g.deleteAttribute('normal'); g.computeVertexNormals();
  const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 30, uv.getY(k) * 30);
  grp.add(new THREE.Mesh(g, goldMat));
  /* the plaque stands a little proud of the icing: shade round its edge */
  grp.add(wallSpot(c, sC, pC - 0.0015, A * 1.18, Bh * 1.25, 0.42));
  return grp;
}

/* ---------- cupcakes ---------- */
/* each cupcake is modelled three times: the full one for close views (q 2), and two lighter ones (the same shapes with fewer
   facets) for when a cupcake is under about ninety pixels across (q 1) or about sixty (q 0). A facet smaller than a pixel
   shows nothing and still costs a phone the same as a big one. */
const cupGeos = [null, null, null];
function cupcakeGeos(q = 2) {
  if (cupGeos[q]) return cupGeos[q];
  const H = 0.03, r0 = 0.021, r1 = 0.0265, PL = 26;
  cupGeos[q] = [0, 1, 2].map((variant) => {
    const rnd = rng(500 + variant * 17);
    /* the liner: pleated paper, a rolled lip at the top */
    const L = mkB(), S = [14, PL * 2, PL * 4][q]; /* the far one is too small to show a pleat: it carries their average shade */
    const rows = [[0, 1, 1.03], [0, 0.27, 1, 1.03], [0, 0.2, 0.45, 0.7, 0.9, 1, 1.03]][q];
    for (const v of rows) for (let i = 0; i <= S; i++) {
      const th = (i / S) * Math.PI * 2, pleat = q ? Math.abs(Math.sin((PL / 2) * th)) : 0.64;
      const y = Math.min(v, 1) * H + (v > 1 ? 0.0006 : 0), r = r0 + (r1 - r0) * Math.min(v, 1) + 0.0011 * (pleat - 0.5) + (v > 1 ? 0.0009 : 0);
      L.pos.push(Math.sin(th) * r, y, Math.cos(th) * r); L.uv.push((i / S) * 3, y / 0.03);
      shade(L, (0.6 + 0.4 * smooth(0, 0.008, y)) * (0.86 + 0.14 * pleat));
    }
    quads(L, 0, S, rows.length - 1, false);
    /* the sponge dome, just showing between paper and cream */
    const Mf = mkB(), MS = [8, 14, 32][q], mr = [[r1 - 0.0002, H - 0.001], [r1 + 0.0003, H + 0.0025], [r1 * 0.8, H + 0.0062], [r1 * 0.4, H + 0.0078], [0, H + 0.008]].filter((_, k) => q || k < 3); /* far: only the rim that shows between paper and cream */
    for (const [r, y] of mr) for (let i = 0; i <= MS; i++) { const th = (i / MS) * Math.PI * 2, j = 1 + 0.03 * Math.sin(5 * th + variant); Mf.pos.push(Math.sin(th) * r * j, y, Math.cos(th) * r * j); Mf.uv.push(i / MS * 2, y * 30); shade(Mf, 0.75); }
    quads(Mf, 0, MS, mr.length - 1, false);
    /* the piped swirl: a star-tip tube spiralling up and in, ending in a peak */
    const F = mkB(), turns = 2.4 + 0.5 * rnd(), NR = Math.round(turns * [7, 12, 26][q]), NP = [4, 8, 16][q], ph0 = rnd() * 6;
    const at = (t) => { /* a full base ring first, then spiralling up and in to the peak */
      const u = t * turns, k = Math.max(0, (u - 1) / (turns - 1)), a = ph0 + u * Math.PI * 2;
      const R = u < 1 ? 0.0207 - 0.0012 * u : 0.0195 * Math.pow(1 - k, 0.9) + 0.0012;
      const y = H + 0.0045 + (u < 1 ? 0.0045 * u : 0.0045 + 0.022 * Math.pow(k, 0.95)) + 0.0045 * smooth(0.88, 1, t);
      return new THREE.Vector3(Math.sin(a) * R, y, Math.cos(a) * R); };
    for (let j = 0; j <= NR; j++) {
      const t = j / NR, P0 = at(t), Tn = at(Math.min(1, t + 0.002)).sub(at(Math.max(0, t - 0.002))).normalize();
      const Nn = new THREE.Vector3(0, 1, 0).sub(Tn.clone().multiplyScalar(Tn.y)).normalize(), Bn = new THREE.Vector3().crossVectors(Tn, Nn);
      const rad = 0.0078 * (1 - 0.45 * t) * Math.sqrt(Math.max(0, 1 - Math.pow(smooth(0.86, 1, t), 2))) * (j === 0 ? 0.6 : 1);
      for (let i = 0; i <= NP; i++) {
        const a = (i / NP) * Math.PI * 2, star = q === 2 ? 1 + 0.17 * Math.cos(8 * a + t * 1.5) : 1;
        const dir = Nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(Bn, Math.sin(a));
        const p = P0.clone().addScaledVector(dir, rad * star);
        F.pos.push(p.x, p.y, p.z); F.uv.push(i / NP, t * turns);
        shade(F, (0.62 + 0.38 * (0.5 + 0.5 * dir.y)) * (0.8 + 0.2 * star));
      }
    }
    quads(F, 0, NP, NR, false);
    const fg = finish(F); weldCols(fg, NP, NR);
    return { liner: finish(L), muffin: finish(Mf), frost: fg };
  });
  for (const v of cupGeos[q]) for (const g of Object.values(v)) g.userData.keep = true;
  return cupGeos[q];
}
/* a set of cupcakes as instances, each turned its own way, with its own shade on what it stands on */
function cupcakeSet(spots, q = 2) {
  const grp = new THREE.Group(), G = cupcakeGeos(q), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  [0, 1, 2].forEach((v) => {
    const mine = spots.filter((_, k) => k % 3 === v);
    if (!mine.length) return;
    /* cream first, then paper, then sponge: what is hidden under the cream is then never shaded */
    for (const [key, mat, ord] of q ? [['frost', frostMat, 1], ['liner', linerMat, 1.1], ['muffin', muffinMat, 1.2]] : [['frost', frostFarMat, 1], ['liner', linerFarMat, 1.1], ['muffin', muffinFarMat, 1.2]]) {
      if (q < 2) { /* the lighter versions are joined into one piece per material: one draw for the lot, not one per cupcake */
        for (const s of mine) {
          const g = G[v][key].clone().applyMatrix4(M.compose(s.p, Q.setFromEuler(new THREE.Euler(0, s.yaw, 0)), S.setScalar(s.sc))); g.userData = {};
          const m = new THREE.Mesh(g, mat); m.renderOrder = ord; m.userData.lod = q; grp.add(m);
        }
        continue;
      }
      const im = new THREE.InstancedMesh(G[v][key], mat, mine.length);
      mine.forEach((s, k) => im.setMatrixAt(k, M.compose(s.p, Q.setFromEuler(new THREE.Euler(0, s.yaw, 0)), S.setScalar(s.sc))));
      im.renderOrder = ord; /* after the cake: the half of a ring behind it is never shaded */
      im.userData.lod = q;
      grp.add(im);
    }
  });
  if (q < 2) return grp; /* the shade under each is shared by every version */
  for (const s of spots) { /* joined into one piece as well */
    const g = blobGeo().clone().applyMatrix4(M.compose(s.p.clone().add(new THREE.Vector3(0, 0.0004, 0)), flat, S.set(0.058 * s.sc, 0.058 * s.sc, 1))); g.userData = {};
    const under = new THREE.Mesh(g, blobMat); under.renderOrder = 2; grp.add(under);
  }
  return grp;
}
function cupcakesAround(ctxs, rnd, q = 2) {
  const L = ctxs[0].L;
  if (L.arr === 'staircase') return new THREE.Group();
  const W = wallOf(L.tiers[0].shape), per = W.O.per * L.boardR, n = Math.floor((per + 2 * Math.PI * 0.045) / 0.084), spots = [];
  for (let k = 0; k < n; k++) {
    const q = W.at(k / n + 0.01, L.boardR, 0.034);
    spots.push({ p: new THREE.Vector3(q[0], 0, q[1]), yaw: rnd() * 6, sc: 0.97 + 0.06 * rnd() });
  }
  return cupcakeSet(spots, q);
}
function cupcakeTower(ctxs, rnd, q = 2) {
  const L = ctxs[0].L, grp = new THREE.Group(), x0 = L.towerX, z0 = 0.02, sc = 0.9;
  const plates = [[0.0, 0.094, 7, 0.064], [0.088, 0.07, 4, 0.04], [0.17, 0.044, 1, 0]];
  const B = [];
  plates.forEach(([y, r]) => { const g = new THREE.CylinderGeometry(r, r * 0.97, 0.005, 48, 1); g.translate(x0, y + 0.0025, z0); B.push(g); });
  const rod = new THREE.CylinderGeometry(0.0045, 0.0045, 0.19, 16, 1); rod.translate(x0, 0.095, z0); B.push(rod);
  const knob = new THREE.SphereGeometry(0.007, 20, 12); knob.translate(x0, 0.235, z0);
  const spots = [];
  plates.forEach(([y, r, n, rr], j) => {
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + j * 0.4; spots.push({ p: new THREE.Vector3(x0 + Math.sin(a) * rr, y + 0.005, z0 + Math.cos(a) * rr), yaw: rnd() * 6, sc: sc * (0.97 + 0.06 * rnd()) }); }
  });
  if (q < 2) return cupcakeSet(spots, q);
  const stand = new THREE.Mesh(mergeGeometries(B.map((g) => g.toNonIndexed())), lacquerMat); stand.userData.noMerge = true;
  grp.add(stand, cupcakeSet(spots));
  /* the stand's shade on the table, and each plate's on the one below */
  grp.add(flatBlob(x0, 0.0004, z0, 0.13, 0.13, 0, 0.42));
  plates.slice(1).forEach(([y, r], j) => grp.add(flatBlob(x0, plates[j][0] + 0.0055, z0, r * 1.25, r * 1.25, 0, 0.3)));
  return grp;
}

const CAKE_BUILD = { cascade: flowerCascade, spiral: ribbonSpiral, strand: pearlStrand, freshtop: freshTopper, figurine, names: acrylicNames, monotop: monogramTopper, plaque: monogramPlaque, cupcakes: cupcakesAround, cuptower: cupcakeTower };

const ACC_BUILD = { ribbon, flowers, drip, pearls, gold: goldLeaf, ruffles };
/* draw order matters only for what is laid on what: ruffles cover the wall, so a ribbon or pearls sit over their foot */
/* the pieces modelled more than once (the full version, 2, and lighter ones for smaller on screen): every version is built
   with the same seed, so they sit in exactly the same place. Flowers have one lighter version, cupcakes two. */
const LOD_ACC = { flowers: [2, 1], cascade: [2, 1], cupcakes: [2, 1, 0], cuptower: [2, 1, 0] };
function buildAccents(ctxs) {
  const all = new THREE.Group();
  lodMeshes.length = 0;
  const make = (fn, a, arg, seed) => (LOD_ACC[a] ? LOD_ACC[a].map((q) => { const g = fn(arg, rng(seed), q); if (q === 1 && LOD_ACC[a].length === 2) g.traverse((o) => { if (o.userData.lod === 1) o.userData.lod = 10; }); return g; }) : [fn(arg, rng(seed))]);
  for (const c of ctxs) {
    const g = new THREE.Group();
    g.position.set(c.t.ox, c.t.y0, 0);
    /* each tier wears its own accent (the app's cake picks one per tier) */
    const a = c.t.accent, k = ACCENTS.indexOf(a);
    if (a && ACC_BUILD[a] && ACC_SETS[a].every((x) => sets[x])) g.add(...make(ACC_BUILD[a], a, c, 101 + k * 977 + c.i * 131));
    all.add(g);
  }
  /* the accents that belong to the whole cake: across the tiers, on top, beside it */
  /* a flowing accent runs over the tiers the couple chose (From → To, top first); everything else uses the whole cake */
  const flowCtxs = ctxs.filter((c) => c.t.index >= PLAN.flowFrom && c.t.index <= PLAN.flowTo);
  ACCENTS.forEach((a, k) => {
    if (!CAKE_BUILD[a] || !PLAN.acc.includes(a) || !ACC_SETS[a].every((x) => sets[x])) return;
    const flow = a === 'cascade' || a === 'spiral' || a === 'strand';
    const on = flow ? (flowCtxs.length ? flowCtxs : ctxs) : ctxs;
    all.add(...make(CAKE_BUILD[a], a, on, 701 + k * 389));
  });
  /* one draw per material for the whole cake, not one per piece per tier: a phone pays per draw */
  all.updateMatrixWorld(true);
  const plain = new Map(), inst = new Map(), M = new THREE.Matrix4();
  all.traverse((o) => {
    if (o.isInstancedMesh) {
      const key = o.geometry.uuid + o.material.uuid + '|' + o.userData.lod;
      if (!inst.has(key)) inst.set(key, { geo: o.geometry, mat: o.material, order: o.renderOrder, lod: o.userData.lod, mats: [], cols: [] });
      const e = inst.get(key);
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, M); e.mats.push(M.clone().premultiply(o.matrixWorld)); if (o.instanceColor) { const cc = new THREE.Color(); o.getColorAt(k, cc); e.cols.push(cc); } }
      o.geometry.userData.keep = true;
    } else if (o.isMesh) {
      const key = o.material.uuid + '|' + Object.keys(o.geometry.attributes).sort().join() + '|' + (o.geometry.attributes.color ? o.geometry.attributes.color.itemSize : 0) + '|' + !!o.geometry.index + '|' + o.userData.lod;
      if (!plain.has(key)) plain.set(key, { mat: o.material, order: o.renderOrder, lod: o.userData.lod, geos: [] });
      plain.get(key).geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    }
  });
  disposeGroup(all);
  for (const e of plain.values()) {
    const m = new THREE.Mesh(mergeGeometries(e.geos), e.mat);
    for (const gg of e.geos) gg.dispose();
    /* things that cover the icing are drawn first, so the icing hidden behind them is never shaded */
    m.renderOrder = e.order || (e.mat === shadowMat ? 2 : -1);
    if (e.lod !== undefined) { m.userData.lod = e.lod; lodMeshes.push(m); }
    newCake.add(m);
  }
  for (const e of inst.values()) {
    const m = new THREE.InstancedMesh(e.geo, e.mat, e.mats.length);
    e.mats.forEach((mm, k) => m.setMatrixAt(k, mm));
    e.cols.forEach((cc, k) => m.setColorAt(k, cc));
    m.renderOrder = e.order || -1;
    if (e.lod !== undefined) { m.userData.lod = e.lod; lodMeshes.push(m); }
    newCake.add(m);
  }
}

function buildNewCake(finishKey) {
  const f = FINISH[finishKey], L = LAY, sh = L.tiers[0].shape, sn = finishKey === 'seminaked';
  disposeGroup(newCake);
  tierMeshes.length = 0;
  const add = (geo, mat, x, y, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); newCake.add(m); return m; };
  const thin = (t) => ({ shape: t.shape, r: t.r, ox: 0, inner: 0.3, edge: 0.4, ramp: 0.007 });
  newCake.add(groundShadow(L));
  if (L.arr === 'staircase') {
    add(standGeo(L), lacquerMat, 0, 0);
    L.steps.forEach((s, i) => {
      const up = L.steps[i + 1];
      if (up) { /* shade in the corner where the next step rises */
        const floor = add(new THREE.PlaneGeometry(s.depth - 0.012, 0.03), lineShadowMat, s.x + s.w / 2 - 0.015, s.H + 0.0004);
        floor.rotation.set(-Math.PI / 2, Math.PI / 2, 0, 'YXZ');
        const wall = add(new THREE.PlaneGeometry(s.depth - 0.012, 0.03), lineShadowMat, s.x + s.w / 2 - 0.0004, s.H + 0.015);
        wall.rotation.set(0, -Math.PI / 2, 0);
      }
      const t = L.tiers[i], br = t.r + 0.5 * IN;
      add(shapedBody({ shape: t.shape, r: br, h: STEP_BOARD_T, lip: STEP_BOARD_T * 0.4, style: 'round', tile: 6 * IN, footAO: true, foot: [thin(t)] }), boardMatNew, t.ox, s.H);
      const sd = footShadow(shapeRing(t.shape), br, s.H + 0.0005, 0.42, 0.014); sd.position.x = t.ox; newCake.add(sd);
    });
  } else {
    add(shapedBody({ shape: sh, r: L.boardR, h: BOARD_T, lip: BOARD_T * 0.3, style: 'round', tile: 6 * IN, footAO: false, foot: [thin(L.tiers[0])] }), boardMatNew, 0, 0);
  }
  const lip = f.lip === 'sharp' ? TIER_H * 0.012 : f.lip === 'soft' ? TIER_H * 0.025 : TIER_H * 0.03;
  const tf = FINISH[f.top || finishKey];
  const ctxs = [];
  L.tiers.forEach((t, i) => {
    const up = L.arr === 'staircase' ? null : L.tiers[i + 1];
    const foot = [], top = t.y0 + t.h;
    if (up) {
      if (L.arr === 'stacked') foot.push(thin(up));
      if (L.arr === 'offset') foot.push({ ...thin(up), ox: up.ox - t.ox });
      if (L.arr === 'floating') {
        /* the tier above shades the top softly; the clear block leaves only a fine line where its edge rests */
        foot.push({ shape: up.shape, r: up.r, ox: 0, inner: 0.7, edge: 0.7, ramp: 0.04 });
        foot.push({ shape: up.shape, r: up.r * 0.72, ox: 0, inner: 0.7, edge: 0.52, ramp: 0.004 });
        const am = acrylicMats[(i) % 2], ar = up.r * 0.72;
        am.thickness = ar * 3.1;
        add(shapedBody({ shape: up.shape, r: ar, h: GAP_FLOAT, lip: 0.004, style: 'sharp', tile: 1, footAO: true, headAO: 0.14, chamfer: 0.004 }), am, 0, top);
      }
      if (L.arr === 'pillars') {
        const pr = up.r + 0.5 * IN;
        foot.push({ shape: up.shape, r: pr, ox: 0, inner: 0.74, edge: 0.74, ramp: 0.045 });
        add(shapedBody({ shape: up.shape, r: pr, h: PLATE_T, lip: PLATE_T * 0.42, style: 'round', tile: 6 * IN, footAO: false, foot: [thin(up)] }), boardMatNew, 0, top + PILLAR_H);
        for (const p of pillarSpots(L, up)) {
          add(pillarGeo(), lacquerMat, p[0], top, p[1]);
          const sd = footShadow(shapeRing('round'), 0.0165, top + 0.0005, 0.55, 0.012); sd.position.x = p[0]; sd.position.z = p[1]; newCake.add(sd);
        }
      }
    }
    const layers = t.h > TIER_H * 1.2 ? 4 : 3; /* a tall tier is two cakes, so one more join (the hidden board) */
    const geo = shapedBody({ shape: t.shape, r: t.r, h: t.h, lip, style: f.lip, tile: f.tile, tileTop: sn ? tf.tile : 0, footAO: true, foot, seed: 1.3 + i * 2.1, sn: sn ? layers : 0 });
    const body = add(geo, sn ? [snMat, newMat] : [newMat, newMat], t.ox, t.y0);
    body.userData.tierIndex = t.index; /* a tap on this tier opens it in the designer */
    tierMeshes.push(body);
    ctxs.push(tierCtx(L, t, i, f.lip, lip, up, foot));
  });
  buildAccents(ctxs);
  /* the cake knife marks the tier that is cut on the day — shown when the cake has a display tier, the one time it
     matters which tier is real (every design has a cut tier; a knife on every cake would only be clutter) */
  const cut = L.tiers.some((t) => t.display) ? L.tiers.findIndex((t) => t.cutting) : -1;
  if (cut >= 0) {
    const k = knifeSpot(L, cut);
    if (k) {
      const g = knife();
      g.position.set(k.x, k.y, k.z);
      g.rotation.set(KNIFE_TILT, k.ph, KNIFE_LEAN, 'YXZ');
      newCake.add(g);
      /* where the blade goes in: the icing is pushed up into a small torn collar, with soft shade round it */
      const t = L.tiers[cut], [xs, xe] = bladeEdges(KNIFE_IN / BLADE), cl = Math.cos(KNIFE_LEAN);
      const kTop = sn ? 1 / tf.tile : Math.max(1, Math.round((outline(t.shape).per * t.r) / f.tile)) / (outline(t.shape).per * t.r);
      add(icingLift(xs / cl, xe / cl, k, t, kTop), newMat, t.ox, k.y);
      const a = (xe - xs) / cl / 2 + 0.004, sd = footShadow(shapeRing('round'), 1, k.y + 0.0007, 0.34, 1.1);
      const cx = ((xs + xe) / cl) / 2;
      sd.scale.set(a, 1, 0.0075); sd.position.set(k.x + Math.cos(k.ph) * cx, k.y + 0.0007, k.z - Math.sin(k.ph) * cx); sd.rotation.y = k.ph;
      newCake.add(sd);
    }
  }
}

const sets = {};
const white = new THREE.Color(CAKE.white);
function tintNew() {
  newMat.color.set(ICING);
  newMat.sheenColor.copy(newMat.color).lerp(white, 0.3);
  newMat.emissive.copy(newMat.color);
  snU.uCream.value.copy(newMat.color);
  snMat.sheenColor.copy(newMat.sheenColor);
  snMat.emissive.copy(newMat.color);
  satinMat.color.copy(ribbonTint(ACCENT || ICING)).multiplyScalar(0.94); satinMat.sheenColor.copy(satinMat.color).lerp(white, 0.45);
  petalMat.color.set(ACCENT || ICING).lerp(white, 0.25); petalMat.sheenColor.copy(petalMat.color).lerp(white, 0.5); petalMat.emissive.copy(petalMat.color);
  petalFarMat.color.copy(petalMat.color); petalFarMat.sheenColor.copy(petalMat.sheenColor); petalFarMat.emissive.copy(petalMat.color);
  frostMat.color.copy(newMat.color); frostMat.emissive.copy(newMat.color);
  frostFarMat.color.copy(newMat.color); frostFarMat.emissive.copy(newMat.color);
  plaqueMat.color.set(ICING).lerp(white, 0.62); plaqueMat.sheenColor.copy(white);
  linerMat.color.set(ICING).lerp(white, 0.68); linerFarMat.color.copy(linerMat.color);
  ruffleMat.color.copy(newMat.color).multiplyScalar(0.95); ruffleMat.sheenColor.copy(newMat.sheenColor); ruffleMat.emissive.copy(newMat.color);
  touch();
}
/* the ribbon is the cake's own colour, a shade deeper, so it reads against the icing */
const hsl = { h: 0, s: 0, l: 0 };
function ribbonTint(hex) {
  const c = new THREE.Color(hex);
  c.getHSL(hsl);
  return c.setHSL(hsl.h, Math.min(1, hsl.s * 0.96), Math.max(0, hsl.l - 0.05));
}
/* a picture's average colour, each channel 0 to 1 (as stored) */
function texAvg(t) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data, a = [0, 0, 0];
    for (let k = 0; k < d.length; k += 4) { a[0] += d[k]; a[1] += d[k + 1]; a[2] += d[k + 2]; }
    return a.map((v) => v / (64 * 255));
  } catch { return [0.8, 0.6, 0.7]; }
}
/* an accent's material takes its picture set once it has arrived */
function wireAccentMaps() {
  /* the satin, petal and fondant colour pictures are flat (under 1% variation), so those accents take their colour from
     the material and read only the bump and shine pictures: one picture less per pixel, nothing lost to the eye */
  const wire = (m, k, { color = true, rough = true } = {}) => {
    const s = sets[k];
    if (!s || m.normalMap === s.normal) return;
    m.map = color ? s.color : null; m.normalMap = s.normal; m.roughnessMap = rough ? s.rough : null;
    m.needsUpdate = true;
  };
  /* the petal set's colour and shine pictures are both nearly flat (shine varies under 5%): petals and leaves read its bumps only */
  wire(satinMat, 'satin', { color: false }); wire(petalMat, 'petal', { color: false, rough: false }); wire(leafMat, 'petal', { color: false, rough: false });
  wire(goldMat, 'goldleaf');
  wire(ruffleMat, 'fondant', { color: false, rough: false }); /* ruffles: the fondant's own bumps, with its average shine */
  /* small, curved pieces seen at no grazing angle: the costly 8x texture filtering buys nothing on them */
  for (const k of ['petal', 'liner', 'porcelain', 'mirror']) if (sets[k]) for (const t of Object.values(sets[k])) if (t.anisotropy !== 2) { t.anisotropy = 2; t.needsUpdate = true; }
  wire(freshPetalMat, 'petal', { color: false, rough: false }); wire(freshLeafMat, 'petal', { color: false, rough: false });
  wire(porcelainMat, 'porcelain'); wire(mirrorMat, 'mirror'); wire(linerMat, 'liner', { color: false, rough: false }); wire(muffinMat, 'crumb', { rough: false });
  wire(frostMat, 'buttercream', { color: false }); wire(plaqueMat, 'fondant', { color: false });
  /* the far cupcake's materials take each picture's average: the cream's shine, the crumb's colour */
  if (sets.buttercream && !frostFarMat.userData.set) { frostFarMat.roughness = texAvg(sets.buttercream.rough)[1]; frostFarMat.userData.set = true; }
  if (sets.crumb && !muffinFarMat.userData.set) { const a = texAvg(sets.crumb.color); muffinFarMat.color.copy(muffinMat.color).multiply(new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace)); muffinFarMat.userData.set = true; }
}
function applyNew(key) {
  const f = FINISH[key], tf = FINISH[f.top || key], s = sets[f.top || key];
  wireAccentMaps();
  buildNewCake(key);
  newMat.map = s.color; newMat.normalMap = s.normal; newMat.roughnessMap = s.rough;
  newMat.roughness = tf.rough;
  newMat.normalScale.set(tf.nScale, tf.nScale);
  newMat.envMapIntensity = tf.env;
  newMat.sheen = tf.sheen; newMat.sheenRoughness = tf.sheenRough;
  newMat.clearcoat = tf.coat; newMat.clearcoatRoughness = tf.coatRough;
  newMat.emissiveIntensity = tf.glow;
  newMat.needsUpdate = true;
  if (key === 'seminaked') {
    const c = sets.crumb;
    snMat.map = c.color; snMat.normalMap = c.normal; snMat.roughnessMap = c.rough;
    snU.uCreamMap.value = s.color; snU.uCreamNormal.value = s.normal; snU.uCreamRoughMap.value = s.rough;
    snU.uCreamScale.value = f.tile / tf.tile;
    snMat.needsUpdate = true;
  }
  tintNew();
  newCake.visible = true;
  touch();
}

/* ---------- loading: each set once per visit (shared by every cake on the page), turned into this canvas's textures ---------- */
async function loadSet(key) {
  if (sets[key]) return;
  if (key === 'font') { sets.font = { font: await fontOnce() }; return; }
  const names = ['color', 'normal', 'rough'];
  const imgs = await Promise.all(names.map((n) => decodeOnce(`${TEX}/${key}_${n}.webp`, true)));
  if (disposed) return;
  const [color, normal, rough] = imgs.map((img, i) => {
    const tex = new THREE.Texture(img);
    tex.flipY = !(typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap); /* a bitmap was flipped while decoding */
    tex.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  });
  sets[key] = { color, normal, rough };
  renderer.initTexture(color); renderer.initTexture(normal); renderer.initTexture(rough);
}
let studioReady = null;
function loadStudio() {
  if (!studioReady) studioReady = (async () => {
    const src = await decodeOnce(`${TEX}/studio_rgbe.png`, false);
    if (disposed) return;
    const w = src.width, h = src.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
    g.globalCompositeOperation = 'copy';
    g.drawImage(src, 0, 0);
    const px = g.getImageData(0, 0, w, h).data;
    /* RGBE bytes -> linear light: value = (c / 256) * 2^(a - 128); rows flipped so v = 1 is up */
    const out = new Uint16Array(w * h * 4);
    const half = THREE.DataUtils.toHalfFloat;
    const one = half(1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4, d = ((h - 1 - y) * w + x) * 4;
        const e = px[s + 3] ? Math.pow(2, px[s + 3] - 136) : 0;
        out[d] = half(Math.min(px[s] * e, 60000));
        out[d + 1] = half(Math.min(px[s + 1] * e, 60000));
        out[d + 2] = half(Math.min(px[s + 2] * e, 60000));
        out[d + 3] = one;
      }
    }
    const eq = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    eq.mapping = THREE.EquirectangularReflectionMapping;
    eq.colorSpace = THREE.LinearSRGBColorSpace;
    eq.minFilter = eq.magFilter = THREE.LinearFilter;
    eq.wrapS = THREE.RepeatWrapping;
    eq.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(renderer);
    newScene.environment = pm.fromEquirectangular(eq).texture;
    eq.dispose(); pm.dispose();
  })().catch((e) => { studioReady = null; throw e; });
  return studioReady;
}

/* ---------- camera: the whole cake in frame, the prototype's home view ---------- */
/* the prototype's opening view: the camera at (0.55, mid + 0.32, 1.1) from the 3-tier cake — looking down a touch
   (polar ~1.32 rad), 26.6 deg round — with the whole cake filling the stage as it fills the prototype's pane (~86%). */
const HOME_POLAR = 1.2 /* the prototype's own opening angle, a little from above */, HOME_AZ = Math.atan2(0.55, 1.1), HOME_FILL = 0.86;
let W = 1, H = 1;
/* the cake's real outline as rings of points: every tier's bottom and top edge, the board (and cupcakes) on the floor,
   the topper's tip. The camera is fitted to these, not to a box, so a cake looking down never wastes the stage. */
function cakePoints() {
  const L = LAY, pts = [], ring = (cx, y, r, n = 24) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, Math.sin(a) * r)); } };
  for (const t of L.tiers) { const r = t.r * outline(t.shape).maxR; ring(t.ox, t.y0, r); ring(t.ox, t.y0 + t.h, r); }
  if (L.arr === 'staircase') { for (const s of L.steps) { ring(s.x, 0, s.w / 2, 8); ring(s.x, s.H, s.w / 2, 8); } }
  else ring(0, 0, L.R);
  if (L.towerX) ring(L.towerX, 0.2, 0.09, 12);
  const topT = L.tiers.reduce((a, t) => (t.y0 + t.h > a.y0 + a.h ? t : a), L.tiers[0]);
  if (L.top > topT.y0 + topT.h + 0.001) ring(topT.ox, L.top, Math.min(0.05, topT.r * 0.6), 8);
  /* the maker branding's floor print in front of the board: in frame, like the gown's (lib/maker-brand.ts) */
  if (printMesh) { const { w, d, z } = printBox(L), c = Math.cos(HOME_AZ), sn = Math.sin(HOME_AZ); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = (sx * w) / 2, zz = z + (sz * d) / 2; pts.push(new THREE.Vector3(x * c + zz * sn, 0, -x * sn + zz * c)); } }
  return pts;
}
const ndcV = new THREE.Vector3();
/* how far the points reach on screen (normalised device units) with the camera at this place */
function reach(pts, target, polar, az, d) {
  camera.position.set(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(d).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { ndcV.copy(p).project(camera); x0 = Math.min(x0, ndcV.x); x1 = Math.max(x1, ndcV.x); y0 = Math.min(y0, ndcV.y); y1 = Math.max(y1, ndcV.y); }
  return { x0, x1, y0, y1 };
}
/* the distance and aim at which the cake fills HOME_FILL of the stage, centred */
function fitView(polar, az) {
  const pts = cakePoints(), target = new THREE.Vector3(0, LAY.mid, 0);
  const xs = pts.map((p) => p.x); target.x = (Math.min(...xs) + Math.max(...xs)) / 2;
  let d = 1;
  for (let pass = 0; pass < 3; pass++) {
    let lo = 0.05, hi = 12;
    for (let k = 0; k < 28; k++) { d = (lo + hi) / 2; const r = reach(pts, target, polar, az, d); if (Math.max(-r.x0, r.x1, -r.y0, r.y1) > HOME_FILL) lo = d; else hi = d; }
    d = hi;
    /* centre it: move the aim by the off-centre share of the half-height seen at this distance */
    const r = reach(pts, target, polar, az, d), half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d;
    target.y += ((r.y0 + r.y1) / 2) * half / Math.sin(polar);
  }
  return { d, target };
}
function refit() {
  if (!LAY) return;
  const az = homed ? Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z) : HOME_AZ;
  const polar = homed ? controls.getPolarAngle() : HOME_POLAR;
  const { d, target } = fitView(polar, az);
  controls.maxDistance = Math.max(2.2, d * 1.6);
  controls.minDistance = Math.min(0.22, d * 0.4);
  controls.target.copy(target);
  camera.position.set(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(d).add(target);
  controls.update();
  homed = true;
  touch();
}
let homed = false;
function resize() {
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (LAY) { const keep = homed; homed = false; refit(); homed = keep || homed; }
  touch();
}

/* near and far versions: a piece modelled more than once shows the version that suits how big it is on screen
   (screen pixels per metre where the camera looks). Nothing is allocated here; it only flips which version is drawn. */
const lodMeshes = [];
let lodLevel = 0;
const LOD_PPM = [1150, 1700]; /* under 1150: far. 1150 to 1700: middle. Over 1700: full. */
function setLod(hPx) {
  if (!lodMeshes.length) return;
  const ppm = hPx / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(0.01, camera.position.distanceTo(controls.target)));
  while (lodLevel < 2 && ppm > LOD_PPM[lodLevel] * 1.1) lodLevel++; /* a little slack, so it never flickers at the line */
  while (lodLevel > 0 && ppm < LOD_PPM[lodLevel - 1]) lodLevel--;
  if (STILL) lodLevel = 2; /* a still is one picture: always the full version */
  for (let k = 0; k < lodMeshes.length; k++) { const l = lodMeshes[k].userData.lod; lodMeshes[k].visible = l === 10 ? lodLevel < 2 : l === lodLevel; }
}
function render() {
  setLod(H * renderer.getPixelRatio());
  renderer.setClearColor(studioCol, 1); /* set every frame: building the studio map leaves the clear colour in the wrong colour space */
  renderer.clear();
  renderer.render(newScene, camera);
}

/* ---------- the loop: it turns once into place, then draws only when something changes ---------- */
let raf = 0, quiet = 0, lost = false, disposed = false;
let turn = null; /* { t0, from } while the opening turn runs */
function touch() { dirty = true; kick(); }
function kick() { if (!raf && !disposed && !STILL) raf = requestAnimationFrame(frame); }
function frame(now) {
  raf = 0;
  if (lost || disposed) return;
  let moving = controls.update();
  if (turn) {
    const k = Math.min(1, (now - turn.t0) / 2600), e = 1 - Math.pow(1 - k, 3);
    newCake.rotation.y = turn.from * (1 - e);
    if (k >= 1) turn = null;
    moving = true;
  }
  if (dirty || moving) { dirty = false; render(); quiet = 0; }
  else quiet++;
  if (quiet < 4) raf = requestAnimationFrame(frame); /* the damping settles, then the loop stops until the next touch */
}
controls.addEventListener('change', touch);
controls.addEventListener('start', () => { turn = null; });

/* ---------- a tap on a tier (not a drag) opens that tier ---------- */
const tierMeshes = [];
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
const onUp = (e) => {
  if (!down || !opts.onTierTap) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved > 6) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(tierMeshes, false)[0];
  if (hit) opts.onTierTap(hit.object.userData.tierIndex);
};
canvas.addEventListener('pointerdown', onDown);
canvas.addEventListener('pointerup', onUp);
const onLost = (e) => { e.preventDefault(); lost = true; if (canvas.isConnected && !disposed) opts.onLost?.(); };
canvas.addEventListener('webglcontextlost', onLost);

/* ---------- show a spec: fetch what it needs (honest progress), then build ---------- */
let job = 0;
async function show(spec, monogramText, alsoFlowing) {
  const my = ++job;
  PLAN = planOf(spec, monogramText, alsoFlowing);
  const key = FINISH_KEY[spec.finish] || 'buttercream';
  const need = [...new Set([...FINISH[key].sets, ...PLAN.acc.flatMap((a) => ACC_SETS[a])])].filter((k) => !sets[k]);
  const first = !newScene.environment;
  if (need.length || first) {
    let done = 0;
    const total = need.length + (first ? 1 : 0);
    const step = () => { done++; if (my === job) opts.onProgress?.(Math.min(0.99, done / total)); };
    opts.onProgress?.(0);
    try {
      await Promise.all([first ? loadStudio().then(step) : null, ...need.map((k) => loadSet(k).then(step))]);
    } catch (err) {
      if (my === job && !disposed) opts.onFail?.('The cake’s finish didn’t load.');
      return;
    }
  }
  if (my !== job || disposed) return;
  LAY = layoutCake(spec);
  /* the couple's first colour is the icing; a second one, if picked, colours the ribbon and the sugar petals */
  ICING = spec.colours[0] || '#F1DFAE';
  ACCENT = spec.colours[1] || null;
  applyNew(key);
  placePrint();
  if (!homed) {
    refit();
    if (!reduced && !STILL) turn = { t0: performance.now(), from: -0.9 };
  } else refit();
  opts.onReady?.();
  touch();
}

/* ---------- the ONE maker branding: the floor print (lib/maker-brand.ts), painted by the page, laid here ---------- */
/* On the floor in front of the board, facing the studio's opening view (HOME_AZ round, as the gown's faces hers); it
   never turns with the cake. The still (the design card's picture) carries none: the branding is the preview's. */
let printCanvas = null, printMesh = null;
const cakeReach = (L) => (L.arr === 'staircase' ? L.depth / 2 : L.R);
function printBox(L) {
  const r = cakeReach(L), w = cakeFloorPrintWidth(r);
  return { w, d: makerFloorPrintDepth(w), z: cakeFloorPrintZ(r) };
}
function dropPrint() {
  if (!printMesh) return;
  newScene.remove(printMesh);
  printMesh.geometry.dispose();
  printMesh.material.map.dispose();
  printMesh.material.dispose();
  printMesh = null;
}
function placePrint() {
  dropPrint();
  if (!printCanvas || !LAY || STILL) return;
  const { w, d, z } = printBox(LAY);
  const tex = new THREE.CanvasTexture(printCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  printMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: MAKER_FLOOR_PRINT.opacity, depthWrite: false, toneMapped: false }));
  printMesh.rotation.set(-Math.PI / 2, HOME_AZ, 0, 'YXZ');
  printMesh.position.set(Math.sin(HOME_AZ) * z, 0.0005, Math.cos(HOME_AZ) * z);
  printMesh.renderOrder = -1;
  newScene.add(printMesh);
}
/* the page hands a painted print (or null: off) */
function setFloorPrint(cv) {
  printCanvas = cv || null;
  placePrint();
  if (LAY) refit();
  touch();
}

/* ---------- the design card's still: one frame, handed out as a picture ---------- */
function capture() {
  render();
  return renderer.domElement.toDataURL('image/webp', 0.86);
}

function setDark(dark) {
  studioCol.set(dark ? STUDIO_DARK : STUDIO_LIGHT);
  touch();
}

const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
ro?.observe(canvas);
resize();

function dispose() {
  disposed = true;
  job++;
  if (raf) cancelAnimationFrame(raf);
  ro?.disconnect();
  canvas.removeEventListener('pointerdown', onDown);
  canvas.removeEventListener('pointerup', onUp);
  canvas.removeEventListener('webglcontextlost', onLost);
  controls.dispose();
  disposeGroup(newCake);
  dropPrint();
  for (const s of Object.values(sets)) if (s.color) { s.color.dispose(); s.normal.dispose(); s.rough.dispose(); }
  newScene.environment?.dispose();
  steelMat.envMap?.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
}

return { show, setDark, setFloorPrint, capture, resize, dispose };
}
