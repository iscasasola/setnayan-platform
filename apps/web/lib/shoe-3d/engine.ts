/**
 * 👟 THE SHOE STUDIO — the designed pair in 3D, and "See it real" (v2; owner, 22 Dec 2026: *"keep building the next
 * versions of the makers"*; specs SHOE_MAKER_PLAN_2026-12-12 §7, §9.2: *"'See it real' runs on the phone only, with the
 * honest 'too slow on this phone' message. There is no server-side still"*).
 *
 * Ported from the prototype (`prototypes/shoe_maker_2026-11-28/shoe-maker.html`, v6), and only these parts of it:
 *   · the studio light: a dark room with softboxes drawn straight into a small half-float picture (`makeStudio`), which
 *     lights every surface through PMREM, so polished leather shows shaped highlights and satin its sheen;
 *   · the material recipes (`matFor`): satin's sheen and long floats, suede's and velvet's nap, polished calf's wax coat,
 *     glitter's flakes each at its own tilt, lace over its lining; the same small tileable maps, drawn by rule;
 *   · the pair's layout (the right shoe forward, the left mirrored behind), the soft shadow under each sole and the
 *     opening view.
 * The prototype's path tracer is NOT ported (it is a library fetched from a CDN, and no new dependency is taken): "See
 * it real" is the Ring Maker's way — the same scene drawn many times a hair apart and averaged into a finer still. If
 * the first of those frames is too slow, it stops and says so; the live view is never touched.
 *
 * The shape is ./geometry.ts (pure, tested). Fast on a phone: it draws only when something moved (never a running loop
 * at rest), caps the pixel ratio, uses fewer stations and crystals, and asks for the low-power GPU. Every listener and
 * GPU object is taken back in `dispose()`. Reached only through the lazily loaded `shoe-figure-3d.tsx`.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MAKER_FLOOR_PRINT, makerFloorPrintDepth } from '@/lib/maker-brand';
import { SHOE_SOLES, shoeFigureSpec, type ShoeConfig, type ShoeLace } from '@/lib/shoe-config';
import { shoeParts, type ShoeGrid, type ShoeLine } from './geometry';

export type ShoeStill = { url: string; w: number; h: number; ms: number };
export type ShoeStillResult = { ok: true; still: ShoeStill } | { ok: false; why: 'slow' | 'error' } | null;
export type ShoeView = 'pair' | 'side' | 'front' | 'back' | 'top';
export type ShoeStudio = {
  show: (config: ShoeConfig) => void;
  view: (v: ShoeView) => void;
  /** "See it real": a finer still. Null when cancelled; `slow` when this device cannot finish it in time. */
  seeReal: (onProgress?: (p: number) => void, cancelled?: () => boolean) => Promise<ShoeStillResult>;
  setFloorPrint: (print: HTMLCanvasElement | null) => void;
  resize: () => void;
  dispose: () => void;
};
export type ShoeStudioOptions = { config: ShoeConfig; phone: boolean; onReady?: () => void; onLost?: () => void };

const PI = Math.PI;
const TAU = PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** The first frame of "See it real" must come in under this, or the device is too slow to finish (plan §7). */
export const SHOE_STILL_SLOW_MS = 900;
/** How many frames "See it real" averages. */
export const SHOE_STILL_FRAMES = 24;

// ── The studio light (prototype `makeStudio`): softboxes in a dark room, a pale floor below the horizon ──────────
function makeStudio(): THREE.DataTexture {
  const W = 256;
  const Hh = 128;
  const f = new Uint16Array(W * Hh * 4);
  const d = new THREE.Vector3();
  const tint = [1, 0.985, 0.96];
  const box = (dir: [number, number, number], hw: number, hh: number, Lr: number, soft: number) => {
    const c = new THREE.Vector3(...dir).normalize();
    const up0 = Math.abs(c.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(up0, c).normalize();
    const v = new THREE.Vector3().crossVectors(c, u);
    return { c, u, v, hw, hh, L: Lr, soft };
  };
  const boxes = [box([-0.5, 0.72, 0.5], 0.26, 0.19, 10.5, 0.05), box([0.1, 1, 0.12], 0.065, 0.8, 11.5, 0.03), box([0.78, 0.32, -0.55], 0.1, 0.32, 8.5, 0.04), box([0.85, 0.2, 0.5], 0.5, 0.3, 0.55, 0.2)];
  for (let j = 0; j < Hh; j++) {
    const th = ((j + 0.5) / Hh - 0.5) * PI;
    const cy = Math.cos(th);
    const sy = Math.sin(th);
    for (let i = 0; i < W; i++) {
      const ph = ((i + 0.5) / W - 0.5) * TAU;
      d.set(cy * Math.cos(ph), sy, cy * Math.sin(ph));
      let v = sy < 0 ? lerp(0.07, 0.24, sm(0, 0.5, -sy)) : lerp(0.07, 0.03, sm(0, 0.5, sy));
      for (const b of boxes) {
        const k = d.dot(b.c);
        if (k <= 0.05) continue;
        const x = d.dot(b.u) / k;
        const y = d.dot(b.v) / k;
        const ex = 1 - sm(b.hw - b.soft, b.hw, Math.abs(x));
        const ey = 1 - sm(b.hh - b.soft, b.hh, Math.abs(y));
        if (ex * ey > 0) v += b.L * ex * ey * (0.8 + 0.2 * (1 - (x / b.hw) ** 2) * (1 - (y / b.hh) ** 2));
      }
      const o = (j * W + i) * 4;
      for (let c = 0; c < 3; c++) f[o + c] = THREE.DataUtils.toHalfFloat(v * tint[c]!);
      f[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const t = new THREE.DataTexture(f, W, Hh, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ── The small surface maps (prototype `mapsFor`, cut down to the shoe's own materials) ────────────────────────────
type Maps = { n: THREE.DataTexture; c: THREE.DataTexture; tile: number };
function mapsFor(kind: 'satin' | 'suede' | 'glitter' | 'calf'): Maps {
  const N = 128;
  const NN = N * N;
  const r = rng(kind.length * 7919 + kind.charCodeAt(0) * 31 + 3);
  const H = new Float32Array(NN);
  const C = new Float32Array(NN).fill(1);
  let NX: Float32Array | null = null;
  let NY: Float32Array | null = null;
  let bump = 1;
  let tile = 12;
  const noise = (cells: number) => {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const o = new Float32Array(NN);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * cells;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const at = (xx: number, yy: number) => g[(yy % cells) * cells + (xx % cells)]!;
        o[y * N + x] = lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
      }
    }
    return o;
  };
  if (kind === 'satin') {
    // an eight-end satin: long floats one way, a small dip where each thread is tied down
    tile = 5;
    bump = 0.6;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const tx = x >> 2;
        const ty = y >> 2;
        const ridge = 0.5 - 0.5 * Math.cos((((x & 3) + 0.5) / 4) * TAU);
        const bind = (tx * 3 + ty) % 8 === 0 ? 1 : 0;
        const i = y * N + x;
        H[i] = ridge * (1 - 0.6 * bind);
        C[i] = 1 - 0.05 * bind - 0.03 * (1 - ridge);
      }
  } else if (kind === 'suede') {
    // a nap: short fibres lying one way, brushed lighter and darker in patches
    const fib = noise(64);
    const brush = noise(4);
    tile = 15;
    bump = 1.3;
    for (let i = 0; i < NN; i++) {
      H[i] = fib[i]!;
      C[i] = (0.78 + 0.22 * sm(0.3, 0.7, brush[i]!)) * (0.88 + 0.12 * fib[i]!);
    }
  } else if (kind === 'glitter') {
    // flakes: each one lies at its own tilt, with its own brightness
    tile = 18;
    NX = new Float32Array(NN);
    NY = new Float32Array(NN);
    const cell = 4;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const fr = rng(((x / cell) | 0) * 131 + ((y / cell) | 0) * 7919 + 17);
        const a = fr();
        const b = fr();
        const lit = fr();
        const i = y * N + x;
        NX[i] = (a - 0.5) * 1.3;
        NY[i] = (b - 0.5) * 1.3;
        C[i] = lit > 0.82 ? 1 : 0.5 + 0.4 * lit;
      }
  } else {
    // calf: fine pebbles and a slow change of tone
    const lo = noise(6);
    const peb = noise(48);
    tile = 12;
    bump = 0.8;
    for (let i = 0; i < NN; i++) {
      H[i] = 0.7 * peb[i]! + 0.3 * lo[i]!;
      C[i] = 0.92 + 0.08 * lo[i]!;
    }
  }
  const dn = new Uint8Array(NN * 4);
  const dc = new Uint8Array(NN * 4);
  const at = (A: Float32Array, x: number, y: number) => A[(((y % N) + N) % N) * N + (((x % N) + N) % N)]!;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const k = i * 4;
      const nx = NX ? NX[i]! : -(at(H, x + 1, y) - at(H, x - 1, y)) * 0.5 * bump;
      const ny = NY ? NY[i]! : -(at(H, x, y + 1) - at(H, x, y - 1)) * 0.5 * bump;
      const l = Math.hypot(nx, ny, 1);
      dn[k] = Math.round((nx / l / 2 + 0.5) * 255);
      dn[k + 1] = Math.round((ny / l / 2 + 0.5) * 255);
      dn[k + 2] = Math.round((1 / l / 2 + 0.5) * 255);
      dn[k + 3] = 255;
      const cv = Math.round(Math.pow(clamp(C[i]!, 0, 1), 1 / 2.2) * 255);
      dc[k] = dc[k + 1] = dc[k + 2] = cv;
      dc[k + 3] = 255;
    }
  const mk = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { n: mk(dn, false), c: mk(dc, true), tile };
}

/** The lace pattern, one per motif (prototype `tex('lace')`, with the gown's six motifs): white where the lace is. */
function laceCanvas(motif: ShoeLace): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = 2.2;
  // the net
  g.globalAlpha = 0.35;
  g.lineWidth = 1;
  for (let i = -128; i < 256; i += 8) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.moveTo(i, 0);
    g.lineTo(i - 128, 128);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.lineWidth = 2.2;
  const centres: [number, number][] = [
    [32, 32],
    [96, 96],
    [96, 32],
    [32, 96],
  ];
  for (const [cx, cy] of centres) {
    if (motif === 'leaf') {
      for (let k = 0; k < 4; k++) {
        const a = (k * PI) / 2 + PI / 4;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 11, 4, a, 0, TAU);
        g.fill();
      }
    } else if (motif === 'scallop') {
      g.beginPath();
      g.arc(cx, cy, 14, PI, TAU);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 7, PI, TAU);
      g.stroke();
    } else if (motif === 'guipure') {
      for (let k = 0; k < 6; k++) {
        const a = (k * PI) / 3;
        g.beginPath();
        g.arc(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, 5, 0, TAU);
        g.fill();
      }
    } else {
      // floral, Alençon, Chantilly: petals round a heart (Chantilly finer, Alençon corded)
      g.lineWidth = motif === 'chantilly' ? 1.4 : motif === 'alencon' ? 3 : 2.2;
      for (let k = 0; k < 6; k++) {
        const a = (k * PI) / 3;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13, 9, 4.5, a, 0, TAU);
        g.stroke();
      }
    }
    g.beginPath();
    g.arc(cx, cy, 4, 0, TAU);
    g.fill();
  }
  return c;
}

/** Strips of a grid that are all on the sole's edge (a sandal between its bands) are left out. */
function gridGeometry(gr: ShoeGrid, scaleUv: [number, number]): THREE.BufferGeometry {
  const { rows, cols, pts, uv } = gr;
  const idx: number[] = [];
  const live = (r: number) => {
    // a row whose points all sit together is empty (its first and middle points meet; a ring's never do)
    const a = r * cols * 3;
    const b = (r * cols + (cols >> 1)) * 3;
    return Math.hypot(pts[a]! - pts[b]!, pts[a + 1]! - pts[b + 1]!, pts[a + 2]! - pts[b + 2]!) > 0.2;
  };
  for (let r = 0; r < rows - 1; r++) {
    if (!live(r) && !live(r + 1)) continue;
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + cols;
      if (gr.flip) idx.push(a, a + 1, b, a + 1, b + 1, b);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const u = new Float32Array(uv.length);
  for (let i = 0; i < uv.length; i += 2) {
    u[i] = uv[i]! * scaleUv[0];
    u[i + 1] = uv[i + 1]! * scaleUv[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function lineGeometry(l: ShoeLine, phone: boolean): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    l.pts.map((p) => new THREE.Vector3(...p)),
    l.closed,
    'centripetal',
  );
  return new THREE.TubeGeometry(curve, Math.max(8, Math.min(phone ? 60 : 120, l.pts.length * 4)), l.r, phone ? 6 : 8, l.closed);
}

export function mountShoeStudio(canvas: HTMLCanvasElement, opts: ShoeStudioOptions): ShoeStudio {
  const phone = opts.phone;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
  const PR = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
  renderer.setPixelRatio(PR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const studioTex = makeStudio();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(studioTex).texture;
  pm.dispose();
  studioTex.dispose();
  scene.environment = env;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb5ada1, 0.1);
  const key = new THREE.DirectionalLight(0xffffff, 0.85);
  key.position.set(-1.4, 2.0, 1.5);
  const fill = new THREE.DirectionalLight(0xfff4e6, 0.08);
  fill.position.set(-1.6, 0.5, -1.2);
  scene.add(hemi, key, fill);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.02, 20);
  const controls = new OrbitControls(cam, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 0.22;
  controls.maxDistance = 1.6;
  controls.enablePan = false;
  controls.maxPolarAngle = PI * 0.49;

  // The pair, in mm, scaled to metres: the right shoe forward, the left mirrored behind (prototype `sides`).
  const root = new THREE.Group();
  root.scale.setScalar(0.001);
  scene.add(root);
  const sides = [
    { g: new THREE.Group(), x: -62, z: 30, flip: false },
    { g: new THREE.Group(), x: 62, z: -50, flip: true },
  ];
  for (const sd of sides) {
    sd.g.position.set(sd.x, 0, sd.z);
    if (sd.flip) sd.g.scale.x = -1;
    root.add(sd.g);
  }

  // The soft shadow under each shoe: one blurred blob, drawn once.
  const blob = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.42)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.14)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, toneMapped: false });
  const shadowGeo = new THREE.PlaneGeometry(1, 1);

  // The ONE maker branding's floor print (lib/maker-brand.ts), in front of the pair.
  const printW = 0.16;
  const print = new THREE.Mesh(new THREE.PlaneGeometry(printW, makerFloorPrintDepth(printW)), new THREE.MeshBasicMaterial({ transparent: true, opacity: MAKER_FLOOR_PRINT.opacity, depthWrite: false, toneMapped: false }));
  print.rotation.x = -PI / 2;
  print.visible = false;
  print.renderOrder = -1;
  scene.add(print);

  const maps = new Map<string, Maps>();
  const mapOf = (k: 'satin' | 'suede' | 'glitter' | 'calf') => {
    let m = maps.get(k);
    if (!m) maps.set(k, (m = mapsFor(k)));
    return m;
  };
  let laceTex: THREE.CanvasTexture | null = null;
  let laceMotif: ShoeLace | null = null;
  const laceOf = (motif: ShoeLace) => {
    if (laceTex && laceMotif === motif) return laceTex;
    laceTex?.dispose();
    laceTex = new THREE.CanvasTexture(laceCanvas(motif));
    laceTex.wrapS = laceTex.wrapT = THREE.RepeatWrapping;
    laceMotif = motif;
    return laceTex;
  };
  const lighter = (hex: string, k: number) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k);

  /** The prototype's `matFor`, for the shoe's own materials. */
  const matFor = (kind: string, hex: string): THREE.MeshPhysicalMaterial => {
    const P = (q: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(hex), ...q });
    const withMaps = (m: THREE.MeshPhysicalMaterial, M: Maps, ns: number) => {
      m.normalMap = M.n;
      m.normalScale = new THREE.Vector2(ns, ns);
      m.map = M.c;
      return m;
    };
    let m: THREE.MeshPhysicalMaterial;
    switch (kind) {
      case 'satin':
        m = withMaps(P({ roughness: 0.34, sheen: 0.9, sheenRoughness: 0.32, sheenColor: lighter(hex, 0.55) }), mapOf('satin'), 0.4);
        m.envMapIntensity = 0.65;
        break;
      case 'suede':
        m = withMaps(P({ roughness: 1, specularIntensity: 0, sheen: 1, sheenRoughness: 0.55, sheenColor: lighter(hex, 0.4) }), mapOf('suede'), 0.9);
        m.color.multiplyScalar(0.9);
        m.envMapIntensity = 0.65;
        break;
      case 'velvet':
        m = withMaps(P({ roughness: 1, specularIntensity: 0, sheen: 1, sheenRoughness: 0.42, sheenColor: lighter(hex, 0.45) }), mapOf('suede'), 0.5);
        m.color.multiplyScalar(0.78);
        m.envMapIntensity = 0.65;
        break;
      case 'glitter':
        m = withMaps(P({ roughness: 0.42, metalness: 0.65 }), mapOf('glitter'), 0.55);
        break;
      case 'lining':
        m = P({ roughness: 0.74, sheen: 0.35, sheenRoughness: 0.7, sheenColor: lighter(hex, 0.3) });
        m.envMapIntensity = 0.65;
        break;
      case 'sole':
        m = withMaps(P({ roughness: 0.56, clearcoat: 0.12, clearcoatRoughness: 0.45 }), mapOf('calf'), 0.3);
        break;
      case 'pearl':
        m = P({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.6, sheenColor: new THREE.Color(0xffe9f0) });
        break;
      case 'crystal':
        m = P({ roughness: 0.05, metalness: 0.3, clearcoat: 1, flatShading: true });
        break;
      case 'metal':
        m = P({ roughness: 0.2, metalness: 1 });
        break;
      case 'lace': {
        // the lace over its own colour: the pattern lighter, the net between it darker
        m = P({ roughness: 0.6, sheen: 0.6, sheenRoughness: 0.5, sheenColor: lighter(hex, 0.5), transparent: true, alphaMap: laceTex, depthWrite: false });
        m.envMapIntensity = 0.65;
        break;
      }
      default:
        // polished calf (prototype LEATHER.polished)
        m = withMaps(P({ roughness: 0.23, clearcoat: 0.55, clearcoatRoughness: 0.05 }), mapOf('calf'), 0.42);
    }
    return m;
  };

  const owned: { geos: THREE.BufferGeometry[]; mats: THREE.Material[] } = { geos: [], mats: [] };
  const clear = () => {
    for (const sd of sides) sd.g.clear();
    for (const g of owned.geos) g.dispose();
    for (const m of owned.mats) m.dispose();
    owned.geos = [];
    owned.mats = [];
  };
  let box = new THREE.Box3();

  const build = (config: ShoeConfig) => {
    clear();
    const spec = shoeFigureSpec(config);
    const parts = shoeParts(spec, phone ? 'phone' : 'full');
    const hex = spec.hex;
    const soleHex = SHOE_SOLES.find((x) => x.id === config.sole)?.hex ?? hex;
    const mat = (m: THREE.Material) => (owned.mats.push(m), m);
    const geo = (g: THREE.BufferGeometry) => (owned.geos.push(g), g);
    const outerKind = spec.material === 'leather' ? 'leather' : spec.material === 'lace' ? 'satin' : spec.material;
    const outer = mat(matFor(outerKind, spec.material === 'lace' ? '#' + lighter(hex, 0.25).getHexString() : hex));
    (outer as THREE.MeshPhysicalMaterial).side = THREE.FrontSide;
    const lining = mat(matFor('lining', spec.line === 'men' ? '#b48a64' : '#e9dccb'));
    lining.side = THREE.BackSide;
    const soleMat = mat(matFor('sole', soleHex));
    soleMat.side = THREE.DoubleSide;
    // a bride's heel is covered in the shoe's own material; a men's or child's heel is stacked in the sole's colour
    const heelMat = spec.line === 'women' && spec.heelShape !== 'low' ? mat(matFor(outerKind, hex)) : soleMat;
    heelMat.side = THREE.DoubleSide;
    const insoleMat = mat(matFor('lining', spec.line === 'men' ? '#9c7350' : '#d9c4a8'));
    insoleMat.side = THREE.DoubleSide;
    const edgeMat = mat(matFor(outerKind, hex));
    const tile = (k: string) => (k === 'satin' ? 0.9 : 1);
    const uvScale: [number, number] = [6 * tile(outerKind), 14 * tile(outerKind)];
    const lace = config.lace !== 'none' ? laceOf(config.lace) : spec.material === 'lace' ? laceOf('floral') : null;
    if (lace) lace.repeat.set(4, 10);
    let overlayMat: THREE.Material | null = null;
    if (spec.embellishment === 'lace_overlay' || spec.embellishment === 'embroidery' || spec.material === 'lace') {
      const m = matFor('lace', spec.embellishment === 'embroidery' ? '#' + lighter(hex, 0.6).getHexString() : spec.material === 'lace' ? hex : '#' + lighter(hex, 0.35).getHexString());
      m.alphaMap = lace ?? laceOf('floral');
      m.side = THREE.DoubleSide;
      overlayMat = mat(m);
    }

    for (const sd of sides) {
      const add = (g: THREE.BufferGeometry, m: THREE.Material, shared = false) => {
        const mesh = new THREE.Mesh(shared ? g : geo(g), m);
        sd.g.add(mesh);
        return mesh;
      };
      const share = sd !== sides[0];
      // one set of geometry, used by both shoes (the left is the right mirrored)
      const geos = share ? cache : (cache = { upper: parts.upper.map((g) => geo(gridGeometry(g, uvScale))), insole: geo(gridGeometry(parts.insole, [3, 8])), sole: parts.sole.map((g) => geo(gridGeometry(g, [3, 8]))), heel: parts.heel.map((g) => geo(gridGeometry(g, [2, 3]))), edges: [...parts.edges, ...parts.straps, ...parts.laces].map((l) => geo(lineGeometry(l, phone))), overlay: parts.overlay.map((g) => geo(gridGeometry(g, [1, 1]))) });
      for (const g of geos.upper) {
        add(g, outer, true);
        add(g, lining, true);
      }
      add(geos.insole, insoleMat, true);
      for (const g of geos.sole) add(g, soleMat, true);
      for (const g of geos.heel) add(g, heelMat, true);
      geos.edges.forEach((g, i) => add(g, i < parts.edges.length ? edgeMat : i < parts.edges.length + parts.straps.length ? outer : soleMat, true));
      if (overlayMat) for (const g of geos.overlay) add(g, overlayMat, true);
      // the embellishment
      if (parts.deco.length && spec.embellishment !== 'lace_overlay' && spec.embellishment !== 'embroidery') {
        const kind = spec.embellishment;
        const dm = mat(matFor(kind === 'pearls' ? 'pearl' : kind === 'crystals' ? 'crystal' : kind === 'buckle' ? 'metal' : outerKind, kind === 'crystals' ? '#f4f6fb' : kind === 'pearls' ? '#f6efe4' : kind === 'buckle' ? '#d9c08a' : hex));
        if (kind === 'crystals' || kind === 'pearls') {
          const one = geo(kind === 'crystals' ? new THREE.OctahedronGeometry(1.6, 0) : new THREE.SphereGeometry(2.2, 10, 8));
          const inst = new THREE.InstancedMesh(one, dm, parts.deco.length);
          const m4 = new THREE.Matrix4();
          const q = new THREE.Quaternion();
          const up = new THREE.Vector3(0, 1, 0);
          parts.deco.forEach((d, i) => {
            q.setFromUnitVectors(up, new THREE.Vector3(...d.out));
            m4.compose(new THREE.Vector3(...d.at), q, new THREE.Vector3(1, 1, 1));
            inst.setMatrixAt(i, m4);
          });
          sd.g.add(inst);
        } else {
          const d = parts.deco[0]!;
          const g = new THREE.Group();
          g.position.set(...d.at);
          g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d.out));
          if (kind === 'bow') {
            for (const s of [-1, 1]) {
              const lobe = new THREE.Mesh(geo(new THREE.SphereGeometry(7, 14, 10)), dm);
              lobe.scale.set(1.1, 0.35, 0.7);
              lobe.position.set(s * 7, 2, 0);
              lobe.rotation.z = s * 0.25;
              g.add(lobe);
            }
            const knot = new THREE.Mesh(geo(new THREE.SphereGeometry(3, 10, 8)), dm);
            knot.position.set(0, 2.4, 0);
            g.add(knot);
          } else if (kind === 'buckle') {
            const frame = new THREE.Mesh(geo(new THREE.TorusGeometry(7, 1.2, 6, 4)), dm);
            frame.rotation.set(PI / 2, 0, PI / 4);
            frame.position.y = 1.5;
            g.add(frame);
          }
          sd.g.add(g);
        }
      }
      // its shadow
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -PI / 2;
      const s = parts.box;
      sh.scale.set((s.max[0] - s.min[0]) * 1.5, (s.max[2] - s.min[2]) * 1.15, 1);
      sh.position.set((s.max[0] + s.min[0]) / 2, 0.3, (s.max[2] + s.min[2]) / 2);
      sh.renderOrder = -2;
      sd.g.add(sh);
    }
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    print.position.set(c.x, 0.0005, box.max.z + 0.02 + makerFloorPrintDepth(printW) / 2);
  };
  let cache: { upper: THREE.BufferGeometry[]; insole: THREE.BufferGeometry; sole: THREE.BufferGeometry[]; heel: THREE.BufferGeometry[]; edges: THREE.BufferGeometry[]; overlay: THREE.BufferGeometry[] };

  // ── The camera: the prototype's opening view, and a few named ones.
  const VIEWS: Record<ShoeView, [number, number, number]> = { pair: [-0.62, 0.34, 0.74], side: [-1, 0.16, 0.0001], front: [0.0001, 0.22, 1], back: [0.0001, 0.22, -1], top: [0.0001, 1, 0.02] };
  let current: ShoeView = 'pair';
  const frame = (v: ShoeView) => {
    current = v;
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z) * 0.62;
    const dist = r / Math.sin((cam.fov * PI) / 360) * (cam.aspect < 1 ? 1.25 / Math.max(0.55, cam.aspect) : 1);
    const d = new THREE.Vector3(...VIEWS[v]).normalize();
    cam.position.copy(c).addScaledVector(d, Math.min(controls.maxDistance, dist));
    controls.target.copy(c);
    controls.update();
    dirty = true;
  };

  // ── Drawing only when something moved.
  let dirty = true;
  let disposed = false;
  let raf = 0;
  const loop = () => {
    raf = 0;
    if (disposed) return;
    const moved = controls.update();
    if (dirty || moved) {
      renderer.render(scene, cam);
      dirty = false;
    }
    if ((moved || interacting) && !raf) raf = requestAnimationFrame(loop);
  };
  const kick = () => {
    dirty = true;
    if (!raf && !disposed) raf = requestAnimationFrame(loop);
  };
  let interacting = false;
  const onStart = () => {
    interacting = true;
    kick();
  };
  const onEnd = () => {
    interacting = false;
    kick();
  };
  controls.addEventListener('change', kick);
  controls.addEventListener('start', onStart);
  controls.addEventListener('end', onEnd);
  const onLost = (e: Event) => {
    e.preventDefault();
    opts.onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost);

  const resize = () => {
    const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 300;
    const h = canvas.clientHeight || canvas.parentElement?.clientHeight || 300;
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h);
    cam.updateProjectionMatrix();
    kick();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);

  let stillBusy = false;
  const seeReal: ShoeStudio['seeReal'] = async (onProgress, cancelled) => {
    if (stillBusy || disposed) return null;
    stillBusy = true;
    const next = () => new Promise((r) => setTimeout(r, 16));
    const cw = canvas.clientWidth || 300;
    const ch = canvas.clientHeight || 300;
    const k = Math.min(phone ? 2 : 3, (phone ? 1400 : 1900) / Math.max(cw, ch, 1));
    const w = Math.round(cw * k);
    const h = Math.round(ch * k);
    const t0 = performance.now();
    let out: ShoeStillResult = null;
    try {
      await next();
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d');
      if (!g) throw new Error('no 2d');
      // the studio's pale backdrop (a picture has no see-through background)
      g.fillStyle = '#efebe5';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < SHOE_STILL_FRAMES; i++) {
        // a 2-3 Halton spread of sub-pixel offsets
        let jx = 0;
        let jy = 0;
        let f = 0.5;
        let q = i + 1;
        while (q) {
          jx += f * (q & 1);
          q >>= 1;
          f /= 2;
        }
        f = 1 / 3;
        q = i + 1;
        while (q) {
          jy += f * (q % 3);
          q = Math.floor(q / 3);
          f /= 3;
        }
        const f0 = performance.now();
        cam.setViewOffset(w, h, jx - 0.5, jy - 0.5, w, h);
        renderer.render(scene, cam);
        g.globalAlpha = 1 / (i + 1);
        g.drawImage(renderer.domElement, 0, 0);
        // 🐢 plan §7: the honest "too slow on this phone", never an endless spinner
        if (i === 0 && performance.now() - f0 > SHOE_STILL_SLOW_MS) {
          out = { ok: false, why: 'slow' };
          break;
        }
        onProgress?.((i + 1) / SHOE_STILL_FRAMES);
        await next();
        if (disposed || cancelled?.()) throw new Error('closed');
      }
      if (!out) {
        const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.92));
        out = blob ? { ok: true, still: { url: URL.createObjectURL(blob), w, h, ms: performance.now() - t0 } } : { ok: false, why: 'error' };
      }
    } catch (e) {
      out = (e as Error)?.message === 'closed' ? null : { ok: false, why: 'error' };
    }
    if (!disposed) {
      cam.clearViewOffset();
      renderer.setPixelRatio(PR);
      resize();
    }
    stillBusy = false;
    return out;
  };

  const setFloorPrint = (cv: HTMLCanvasElement | null) => {
    const m = print.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = null;
    if (cv) {
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      m.map = t;
    }
    m.needsUpdate = true;
    print.visible = !!cv;
    kick();
  };

  const dispose = () => {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    ro?.disconnect();
    controls.removeEventListener('change', kick);
    controls.removeEventListener('start', onStart);
    controls.removeEventListener('end', onEnd);
    canvas.removeEventListener('webglcontextlost', onLost);
    controls.dispose();
    clear();
    for (const m of maps.values()) {
      m.n.dispose();
      m.c.dispose();
    }
    laceTex?.dispose();
    blob.dispose();
    shadowMat.dispose();
    shadowGeo.dispose();
    setFloorPrint(null);
    print.geometry.dispose();
    (print.material as THREE.Material).dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  build(opts.config);
  resize();
  frame('pair');
  queueMicrotask(() => {
    if (!disposed) opts.onReady?.();
  });
  return {
    show: (config) => {
      build(config);
      kick();
    },
    view: (v) => frame(v),
    seeReal,
    setFloorPrint,
    resize,
    dispose,
  };
}
