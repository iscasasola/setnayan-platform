/**
 * 🥇 THE No. 1 SEAL IN 3D ("Carmina" detail) — owner 1 Dec 2026, on the specs prototype
 * `prototypes/no1_seal_carmina_2026-12-01/no1-seal-carmina.html` (draft PR Setnayan-specs#32): *"Yes, that split."*
 *
 *   · The 3D seal is used in the BIG places only: the moment a supplier becomes No. 1 (the velvet-curtain reveal) and
 *     the plaque. Every small badge (cards, search, chat, the 32 px sizes) keeps today's flat art — nothing here is
 *     imported by them (a kit test holds it).
 *   · Ribbon: as the prototype has it — the hanging loop (bail), NO V ribbon stubs.
 *   · Gold: the depth of the prototype's 512 render (`STILL_EXPOSURE`), live and still alike.
 *   · Kept from the shipped seal: the Top 10 medal reading #1, Cinzel Bold outlines (never retyped), exactly 34 stones,
 *     the red banner with the award's own year, the gold laurel.
 *
 * What is 3D: a thick coin with a milled edge, a brushed sunburst field (colour + normal + roughness + brushing
 * direction, all drawn in code: no downloads), a raised bevelled #1, raised SETNAYAN and RANK, 34 modelled round
 * brilliants traced in a small shader, star glints that follow the studio lights, domed laurel leaves with veins, a
 * satin banner with the year raised on it. A small studio made in code gives the reflections (PMREM), tone mapping is
 * ACES filmic, output sRGB.
 *
 * ⚠ HEAVY (three.js): import this module only with `import()`, on a tap — the plaque does. Nothing may import it
 * statically. `createNo1Seal3d` returns null when WebGL cannot start; the caller keeps today's art then.
 *
 * Client-only, on the device: no fetch, no write.
 */
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { NO1_3D_LEAVES, NO1_3D_LETTERS } from './no1-seal-3d-data';

export type No1Seal3d = {
  /** A still of the seal, `w`×`h` px (the shipped art's 320:304 box), as a PNG data URL — or '' if it failed. */
  still: (w: number, h: number) => string;
  /** Puts the live, slowly turning seal into `host` (fills it). Reduced motion holds it still. Returns its canvas. */
  live: (host: HTMLElement, opts?: { reducedMotion?: boolean }) => HTMLCanvasElement;
  /** Stops the turn and frees the GPU. */
  dispose: () => void;
};

/** The prototype's still exposure: the "depth in your 512 render" the owner kept (1 Dec). */
const STILL_EXPOSURE = 0.66;
/** Inside the plaque the seal turns gently: the prototype's sway (±23°) at its plaque share (0.6). */
const SWAY_YAW = 23 * 0.6;
const SWAY_PITCH = 5 * 0.6;
const D2R = Math.PI / 180;

type V3 = [number, number, number];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Tileable value noise. */
function noise2(w: number, h: number, cells: number, seed: number): Float32Array {
  const r = rng(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(w * h);
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cells;
      const fy = (y / h) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = sm(fx - ix);
      const ty = sm(fy - iy);
      const a = g[(iy % cells) * cells + (ix % cells)]!;
      const b = g[(iy % cells) * cells + ((ix + 1) % cells)]!;
      const c = g[((iy + 1) % cells) * cells + (ix % cells)]!;
      const d = g[((iy + 1) % cells) * cells + ((ix + 1) % cells)]!;
      out[y * w + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  return out;
}
function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('no 2d');
  return g;
}
function normalCanvas(H: Float32Array, w: number, h: number, k: number, wrap = true): HTMLCanvasElement {
  const c = mkCanvas(w, h);
  const g = ctx2d(c);
  const im = g.createImageData(w, h);
  const d = im.data;
  const at = (x: number, y: number) => {
    if (wrap) {
      x = (x + w) % w;
      y = (y + h) % h;
    } else {
      x = Math.max(0, Math.min(w - 1, x));
      y = Math.max(0, Math.min(h - 1, y));
    }
    return H[y * w + x]!;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      d[o] = 127.5 - dx * l * 127.5;
      d[o + 1] = 127.5 + dy * l * 127.5;
      d[o + 2] = 127.5 + l * 127.5;
      d[o + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return c;
}
function grayCanvas(V: Float32Array, w: number, h: number): HTMLCanvasElement {
  const c = mkCanvas(w, h);
  const g = ctx2d(c);
  const im = g.createImageData(w, h);
  const d = im.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, V[i]! * 255));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
/** An SVG transform list (translate / rotate / scale) applied to a 2D canvas. */
function applySvgTransform(g: CanvasRenderingContext2D, t: string) {
  for (const m of t.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = (m[2] ?? '').trim().split(/[\s,]+/).map(Number);
    const a0 = a[0] ?? 0;
    if (m[1] === 'translate') g.translate(a0, a[1] ?? 0);
    else if (m[1] === 'rotate') g.rotate((a0 * Math.PI) / 180);
    else if (m[1] === 'scale') g.scale(a0, a.length > 1 ? (a[1] ?? a0) : a0);
  }
}

/**
 * Builds the seal. `yearGlyphs` is the award's year as `no1YearGlyphs(year)` lays it out (`no1-seal-svg.ts`, which the
 * caller has already fetched — this module never imports the No. 1 builder). Null when WebGL cannot start here (the
 * caller keeps today's art).
 */
export function createNo1Seal3d(yearGlyphs: ReadonlyArray<{ t: string; d: string }>): No1Seal3d | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = STILL_EXPOSURE;
  renderer.setClearColor(0x000000, 0);
  const MAXA = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const owned: Array<{ dispose: () => void }> = [];
  const own = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  const canvasTex = (c: HTMLCanvasElement, { srgb = false, repeat = false } = {}) => {
    const t = own(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = MAXA;
    return t;
  };
  const rep = (t: THREE.Texture, x: number, y: number) => {
    const c = own(t.clone());
    c.repeat.set(x, y);
    c.needsUpdate = true;
    return c;
  };

  // ── studio: a small code-made room — PMREM for metal and cloth, a sharp cube for the stones ──
  const studio = new THREE.Scene();
  const GLINT_DIRS: THREE.Vector3[] = [];
  {
    const add = (geo: THREE.BufferGeometry, col: string, k: number, pos: V3, look = true) => {
      const m = new THREE.Mesh(own(geo), own(new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })));
      m.position.set(...pos);
      if (look) m.lookAt(0, 0, 0);
      studio.add(m);
    };
    add(new THREE.SphereGeometry(30, 32, 16), '#6a6046', 0.5, [0, 0, 0], false);
    add(new THREE.PlaneGeometry(14, 6), '#ffffff', 6.5, [0, 12, 9]);
    add(new THREE.PlaneGeometry(2.4, 14), '#fff8ee', 11, [-13, 2, 8]);
    add(new THREE.PlaneGeometry(1.4, 12), '#fffaf0', 8, [13, -1, 7]);
    add(new THREE.PlaneGeometry(16, 9), '#fffaf0', 1.15, [0, -1, 18]);
    add(new THREE.PlaneGeometry(18, 18), '#f1e6cc', 0.9, [0, -12, 6]);
    add(new THREE.PlaneGeometry(1.0, 5), '#ffffff', 9, [5, 9, 12]);
    const r = rng(7);
    for (let i = 0; i < 14; i++) {
      // pin lights: what the stones throw back
      const az = (r() - 0.5) * 2.6;
      const el = (r() - 0.35) * 1.7;
      const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      add(new THREE.SphereGeometry(0.16 + r() * 0.14, 8, 6), i % 5 === 0 ? '#ffe2b0' : '#ffffff', 90 + r() * 90, [d.x * 16, d.y * 16, d.z * 16], false);
      GLINT_DIRS.push(d);
    }
  }
  const pmrem = own(new THREE.PMREMGenerator(renderer));
  const envRT = own(pmrem.fromScene(studio, 0.012));
  const cubeRT = own(new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
  new THREE.CubeCamera(0.1, 100, cubeRT).update(renderer, studio);

  const scene = new THREE.Scene();
  scene.environment = envRT.texture;

  // ── materials ──
  const grainN = canvasTex(normalCanvas(noise2(256, 256, 96, 3), 256, 256, 1.6), { repeat: true });
  const grainR = (() => {
    const n = noise2(256, 256, 48, 5);
    const v = new Float32Array(n.length);
    for (let i = 0; i < n.length; i++) v[i] = 0.72 + n[i]! * 0.28;
    return canvasTex(grayCanvas(v, 256, 256), { repeat: true });
  })();
  const goldPolished = own(new THREE.MeshStandardMaterial({ color: '#ffd96e', metalness: 1, roughness: 0.2, roughnessMap: rep(grainR, 0.25, 0.25), side: THREE.DoubleSide }));
  const goldRich = own(new THREE.MeshStandardMaterial({ color: '#ffd568', metalness: 1, roughness: 0.17, roughnessMap: rep(grainR, 0.3, 0.3), side: THREE.DoubleSide }));
  const goldSatin = own(
    new THREE.MeshStandardMaterial({
      color: '#ffd568',
      metalness: 1,
      roughness: 0.34,
      roughnessMap: rep(grainR, 6, 6),
      normalMap: rep(grainN, 6, 6),
      normalScale: new THREE.Vector2(0.25, 0.25),
      side: THREE.DoubleSide,
    }),
  );
  // the numeral and words: a deeper antique gold, so #1 reads at every angle (today's art has it dark too)
  const goldDeep = own(new THREE.MeshStandardMaterial({ color: '#7c4f17', metalness: 1, roughness: 0.2, roughnessMap: rep(grainR, 0.3, 0.3), side: THREE.DoubleSide }));

  // ── the seal ──
  const seal = new THREE.Group();
  scene.add(seal);
  const svgSpace = new THREE.Group(); // today's art units, y down
  svgSpace.position.set(-50, 60, 0);
  svgSpace.scale.set(1, -1, 1);
  seal.add(svgSpace);
  const X = (x: number) => x - 50;
  const Y = (y: number) => 60 - y;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(own(g), m);

  // 1 · field: brushed sunburst guilloché
  const FIELD_R = 29.25;
  const FIELD_Z = 1.6;
  {
    // 512 (the prototype's phone budget): the field is ~200 px across in the niche, ~400 px on the reveal stage
    const N = 512;
    const c = N / 2;
    const sc = c / FIELD_R;
    const H = new Float32Array(N * N);
    const R = new Float32Array(N * N);
    const an = new Float32Array(4096);
    const r1 = rng(11);
    for (let i = 0; i < an.length; i++) an[i] = r1();
    const fine = noise2(N, N, 128, 13);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = x - c;
        const dy = y - c;
        const r = Math.hypot(dx, dy);
        const ru = r / sc;
        const a = Math.atan2(dy, dx);
        const ray = Math.abs((((((a / (Math.PI * 2)) * 96) % 1) + 1) % 1) - 0.5) * 2; // 96 V-cut rays
        const inner = Math.min(1, Math.max(0, (ru - 2.2) / 1.6));
        const ai = (((a / (Math.PI * 2)) + 1) % 1) * an.length;
        const a0 = Math.floor(ai) % an.length;
        const a1 = (a0 + 1) % an.length;
        const br = an[a0]! + (an[a1]! - an[a0]!) * (ai - Math.floor(ai));
        let h = ray * r * 0.085 * (1024 / N) * inner + (br - 0.5) * 0.5 * inner + (fine[y * N + x]! - 0.5) * 0.25;
        for (const rr of [8.7, 15.08, 21.46]) h -= 1.6 * Math.exp(-(((ru - rr) / 0.16) ** 2)); // three turned rings, as shipped
        H[y * N + x] = h;
        R[y * N + x] = 0.26 + (br - 0.5) * 0.16 + (ray < 0.5 ? 0.05 : -0.03) + (1 - inner) * 0.1;
      }
    const g = mkCanvas(N, N);
    const k = ctx2d(g);
    const grad = k.createRadialGradient(c * 0.82, c * 0.72, 0, c, c, c);
    grad.addColorStop(0, '#ffdc6c');
    grad.addColorStop(0.6, '#f6cd5c');
    grad.addColorStop(1, '#d9b04a');
    k.fillStyle = grad;
    k.fillRect(0, 0, N, N);
    const edge = k.createRadialGradient(c, c, c * 0.86, c, c, c);
    edge.addColorStop(0, 'rgba(60,30,0,0)');
    edge.addColorStop(1, 'rgba(70,40,0,.32)');
    k.fillStyle = edge;
    k.fillRect(0, 0, N, N);
    // soft contact shade under the raised lettering
    const bs = N / 1024;
    const shade = (L: { t: string; d: string }, blur: number, alpha: number, off: number) => {
      k.save();
      k.filter = `blur(${blur * bs}px)`;
      k.fillStyle = `rgba(52,26,2,${alpha})`;
      k.setTransform(sc, 0, 0, sc, c - 50 * sc + off * bs, c - 60 * sc + off * 1.6 * bs);
      applySvgTransform(k, L.t);
      k.fill(new Path2D(L.d));
      k.restore();
    };
    NO1_3D_LETTERS.forEach((L, i) => {
      const big = i === 8;
      shade(L, big ? 13 : 5, 0.6, big ? 5 : 2);
      shade(L, big ? 5 : 2, 0.5, big ? 2 : 1);
    });
    const dir = mkCanvas(256, 256);
    const dk = ctx2d(dir);
    const im = dk.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const a = Math.atan2(-(y - 127.5), x - 127.5);
        const o = (y * 256 + x) * 4;
        im.data[o] = 127.5 - Math.sin(a) * 127.5;
        im.data[o + 1] = 127.5 + Math.cos(a) * 127.5;
        im.data[o + 2] = 255;
        im.data[o + 3] = 255;
      }
    dk.putImageData(im, 0, 0);
    const fieldMat = own(
      new THREE.MeshPhysicalMaterial({
        color: '#ececec', // neutral: the gold tint lives in the map once (twice is what turned it copper)
        map: canvasTex(g, { srgb: true }),
        metalness: 1,
        roughness: 1,
        roughnessMap: canvasTex(grayCanvas(R, N, N)),
        normalMap: canvasTex(normalCanvas(H, N, N, 1.25, false)),
        // the prototype's still setting: the rays softened so they never shimmer into moiré at this size
        normalScale: new THREE.Vector2(0.55, 0.55),
        anisotropy: 0.7,
        anisotropyMap: canvasTex(dir),
      }),
    );
    const field = mesh(new THREE.CircleGeometry(FIELD_R, 128), fieldMat);
    field.position.z = FIELD_Z;
    seal.add(field);
  }

  // 2 · the coin: turned profile, milled edge, bead ring, the bail loop
  {
    const e = 0.015;
    const P: Array<[number, number]> = [
      [28.6, 1.52],
      [29.25, 1.52],
      [29.25 + e, 1.55],
      [29.3, 2.55],
      [29.5, 2.78],
      [29.5 + e, 2.78],
      [31.0, 2.78],
      [31.0 + e, 2.76],
      [31.12, 2.2],
      [35.72, 2.2],
      [35.72 + e, 2.22],
      [35.85, 3.0],
      [35.85 + e, 3.02],
      [36.0, 3.02],
    ];
    seal.add(mesh(new THREE.LatheGeometry(P.map((p) => new THREE.Vector2(p[0], p[1])), 160).rotateX(Math.PI / 2), goldPolished));
    const floorMat = own(
      new THREE.MeshStandardMaterial({
        color: '#e8c060',
        metalness: 1,
        roughness: 0.4,
        roughnessMap: rep(grainR, 10, 10),
        normalMap: rep(grainN, 10, 10),
        normalScale: new THREE.Vector2(0.5, 0.5),
      }),
    );
    const floor = mesh(new THREE.RingGeometry(31.1, 35.75, 128), floorMat);
    floor.position.z = 2.215;
    seal.add(floor);
    const back = mesh(new THREE.CircleGeometry(38, 96), goldSatin);
    back.position.z = -2.7;
    back.rotation.y = Math.PI;
    seal.add(back);
    // milled teeth: real geometry, so every tooth catches the strip lights as it turns
    const NT = 200;
    const prof: Array<[number, number, number, number]> = [
      [35.95, 3.02, 0, 1],
      [37.25, 2.86, 0.35, 0.94],
      [38.0, 1.9, 0.95, 0.3],
      [38.0, -2.7, 1, 0],
    ];
    const pos: number[] = [];
    const da = (Math.PI * 2) / NT;
    const pt = (a: number, j: number, off: number): V3 => {
      const p = prof[j]!;
      const r = p[0] + p[2] * off;
      const z = p[1] + p[3] * off;
      return [r * Math.cos(a), r * Math.sin(a), z];
    };
    for (let i = 0; i < NT; i++) {
      const L: Array<[number, number]> = [
        [i * da, 0],
        [i * da + da * 0.5, 0.3],
        [i * da + da, 0],
      ];
      for (let s = 0; s < 2; s++)
        for (let j = 0; j < prof.length - 1; j++) {
          const A = pt(L[s]![0], j, L[s]![1]);
          const B = pt(L[s]![0], j + 1, L[s]![1]);
          const C = pt(L[s + 1]![0], j + 1, L[s + 1]![1]);
          const D = pt(L[s + 1]![0], j, L[s + 1]![1]);
          pos.push(...A, ...D, ...C, ...A, ...C, ...B);
        }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.computeVertexNormals();
    seal.add(mesh(tg, goldRich));
    // milgrain bead ring between the field and the stones
    const NB = 190;
    const beads = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.44, 8, 5)), goldRich, NB);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < NB; i++) {
      const a = (i / NB) * Math.PI * 2;
      m4.makeTranslation(Math.cos(a) * 30.25, Math.sin(a) * 30.25, 2.82);
      beads.setMatrixAt(i, m4);
    }
    seal.add(beads);
    // the hanging loop (bail): kept — the owner keeps "the hanging loop, no V ribbon stubs"
    const bail = mesh(new THREE.TorusGeometry(5.6, 1.45, 14, 48), goldPolished);
    bail.position.set(0, Y(24.5), -0.6);
    seal.add(bail);
  }

  // 3 · the 34 stones: modelled round brilliants in gold bezels
  const STONES = 34;
  const STONE_R = 33.4;
  const brilliant = (() => {
    // girdle radius 1, table up (+z). Crown + girdle; the pavilion is traced in the shader
    const T: THREE.Vector3[] = [];
    const M: THREE.Vector3[] = [];
    const G: THREE.Vector3[] = [];
    const pos: number[] = [];
    const nor: number[] = [];
    const cen: number[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const b = a + Math.PI / 8;
      T.push(new THREE.Vector3(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.33));
      M.push(new THREE.Vector3(Math.cos(b) * 0.8, Math.sin(b) * 0.8, 0.19));
    }
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8;
      G.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
    }
    const facet = (...v: THREE.Vector3[]) => {
      const v0 = v[0]!;
      const n = new THREE.Vector3()
        .subVectors(v[1]!, v0)
        .cross(new THREE.Vector3().subVectors(v[v.length - 1]!, v0))
        .normalize();
      if (n.z < 0) n.negate();
      const c = new THREE.Vector3();
      v.forEach((p) => c.add(p));
      c.multiplyScalar(1 / v.length);
      for (let i = 1; i < v.length - 1; i++)
        for (const p of [v0, v[i]!, v[i + 1]!]) {
          pos.push(p.x, p.y, p.z);
          nor.push(n.x, n.y, n.z);
          cen.push(c.x, c.y, v.length === 8 ? 1 : 0);
        }
    };
    facet(...T);
    for (let i = 0; i < 8; i++) {
      const i1 = (i + 1) % 8;
      const im = (i + 7) % 8;
      facet(T[i]!, M[i]!, T[i1]!); // star
      facet(T[i]!, M[im]!, G[2 * i]!, M[i]!); // bezel kite
      facet(M[i]!, G[2 * i]!, G[2 * i + 1]!); // upper girdle ×2
      facet(M[i]!, G[2 * i + 1]!, G[(2 * i + 2) % 16]!);
    }
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3));
    return g;
  })();
  const diamondMat = own(
    new THREE.ShaderMaterial({
      uniforms: { env: { value: cubeRT.texture }, uGain: { value: 1.0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aC;
        varying vec3 vPl, vNl, vVl, vR0, vR1, vR2, vC;
        void main(){
          mat4 m = modelMatrix * instanceMatrix;
          vec4 wp = m * vec4(position, 1.0);
          vR0 = normalize(m[0].xyz); vR1 = normalize(m[1].xyz); vR2 = normalize(m[2].xyz);
          vec3 Vw = cameraPosition - wp.xyz;
          vVl = vec3(dot(Vw, vR0), dot(Vw, vR1), dot(Vw, vR2));
          vPl = position; vNl = normal; vC = aC;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform samplerCube env; uniform float uGain;
        varying vec3 vPl, vNl, vVl, vR0, vR1, vR2, vC;
        vec3 toW(vec3 d){ return normalize(vR0 * d.x + vR1 * d.y + vR2 * d.z); }
        vec3 pavN(vec2 h){ float a = atan(h.y, h.x); float k = floor(a / 0.7853982 + 0.5) * 0.7853982; return vec3(-cos(k) * 0.6528, -sin(k) * 0.6528, 0.7575); }
        vec3 trace(vec3 V, vec3 N, float ior, vec2 p){
          vec3 T = refract(-V, N, 1.0 / ior);
          vec2 h = p + T.xy * (0.5 / max(-T.z, 0.3));
          vec3 T1 = reflect(T, pavN(h));
          vec2 h2 = h + T1.xy * 0.95;
          vec3 T2 = reflect(T1, pavN(h2));
          T2.z = abs(T2.z) + 0.06; T2 = normalize(T2);
          vec3 O = refract(T2, -N, ior);
          if (dot(O, O) < 1e-4) O = T2;
          return toW(O);
        }
        void main(){
          vec3 N = normalize(vNl), V = normalize(vVl);
          float ndv = max(dot(N, V), 0.0);
          float F = 0.17 + 0.83 * pow(1.0 - ndv, 5.0);
          vec2 p = mix(vC.xy, vPl.xy, mix(0.0, 0.26, vC.z));
          vec3 Vw = toW(V);
          vec3 d0 = trace(V, N, 2.412, p), d1 = trace(V, N, 2.42, p), d2 = trace(V, N, 2.43, p);
          vec3 inner = vec3(textureCube(env, d0, 3.6).r, textureCube(env, d1, 3.6).g, textureCube(env, d2, 3.6).b);
          float head = smoothstep(0.84, 0.98, dot(d1, Vw));
          float fv = 0.5 + 0.7 * fract(sin(dot(N, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          inner = inner * mix(1.0, 0.3, head) * fv;
          vec3 spec = textureCube(env, toW(reflect(-V, N)), 1.5).rgb;
          vec3 ice = vec3(0.80, 0.93, 1.0);
          vec3 col = inner * (1.0 - F) * 2.9 * ice + spec * F * 2.4 + vec3(0.06, 0.11, 0.16) * fv;
          gl_FragColor = vec4(col * uGain, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const bezelGeo = own(
    new THREE.LatheGeometry(
      (
        [
          [1.98, 0.1],
          [2.0, 0.72],
          [2.12, 0.93],
          [2.36, 0.93],
          [2.56, 0.7],
          [2.62, 0],
        ] as Array<[number, number]>
      ).map((p) => new THREE.Vector2(p[0], p[1])),
      20,
    ).rotateX(Math.PI / 2),
  );
  const stoneN: THREE.Vector3[] = [];
  const stoneHidden: boolean[] = []; // stones tucked under the banner do not glint
  {
    const st = new THREE.InstancedMesh(brilliant, diamondMat, STONES);
    const bz = new THREE.InstancedMesh(bezelGeo, goldPolished, STONES);
    const o = new THREE.Object3D();
    const r = rng(21);
    for (let i = 0; i < STONES; i++) {
      const a = Math.PI / 2 - (i / STONES) * Math.PI * 2;
      o.position.set(Math.cos(a) * STONE_R, Math.sin(a) * STONE_R, 2.2);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      bz.setMatrixAt(i, o.matrix);
      o.position.z = 2.2 + 0.86;
      o.rotation.set((r() - 0.5) * 0.06, (r() - 0.5) * 0.06, r() * 6.28);
      o.scale.setScalar(2.0);
      o.updateMatrix();
      st.setMatrixAt(i, o.matrix);
      stoneN.push(new THREE.Vector3((r() - 0.5) * 0.62, (r() - 0.5) * 0.62, 1).normalize());
      stoneHidden.push(Math.sin(a) * STONE_R < -21.5);
    }
    seal.add(bz, st);
  }

  // moving glints: one draw call of star points, sized each frame from where the pin lights reflect
  const starTex = (() => {
    const c = mkCanvas(128, 128);
    const g = ctx2d(c);
    g.translate(64, 64);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.25, 'rgba(235,246,255,.55)');
    rg.addColorStop(1, 'rgba(200,230,255,0)');
    g.fillStyle = rg;
    g.fillRect(-64, -64, 128, 128);
    g.fillStyle = '#fff';
    for (const [len, w, rot] of [
      [62, 2.6, 0],
      [34, 1.8, Math.PI / 4],
    ] as Array<[number, number, number]>) {
      g.save();
      g.rotate(rot);
      g.beginPath();
      g.moveTo(0, -len);
      g.lineTo(w, 0);
      g.lineTo(0, len);
      g.lineTo(-w, 0);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(0, w);
      g.lineTo(len, 0);
      g.lineTo(0, -w);
      g.closePath();
      g.fill();
      g.restore();
    }
    return canvasTex(c, { srgb: true });
  })();
  const glintGeo = own(new THREE.BufferGeometry());
  glintGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(STONES * 3), 3));
  glintGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(new Float32Array(STONES), 1));
  const glintMat = own(
    new THREE.ShaderMaterial({
      uniforms: { map: { value: starTex }, uPx: { value: 1 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute float aSize; uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPx / -mv.z; vA = clamp(aSize * 0.25, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(t.rgb * t.a * vA, 0.0); }`,
    }),
  );
  const glints = new THREE.Points(glintGeo, glintMat);
  glints.frustumCulled = false;
  glints.renderOrder = 10;
  seal.add(glints);
  {
    const p = glintGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < STONES; i++) {
      const a = Math.PI / 2 - (i / STONES) * Math.PI * 2;
      p.setXYZ(i, Math.cos(a) * STONE_R, Math.sin(a) * STONE_R, 4.2);
    }
  }

  // 4 · lettering: the shipped Cinzel Bold outlines, extruded
  const loader = new SVGLoader();
  const shapesOf = (L: ReadonlyArray<{ t: string; d: string }>) =>
    loader
      .parse('<svg xmlns="http://www.w3.org/2000/svg">' + L.map((l) => `<path d="${l.d}" transform="${l.t}"/>`).join('') + '</svg>')
      .paths.map((p) => SVGLoader.createShapes(p));
  {
    const S = shapesOf(NO1_3D_LETTERS);
    // #1: raised, bevelled, polished
    const bt = 0.7;
    const numeral = mesh(
      new THREE.ExtrudeGeometry(S[8], { depth: 1.5, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.5, bevelOffset: -0.5, bevelSegments: 3, curveSegments: 8 }),
      goldDeep,
    );
    numeral.position.z = FIELD_Z - bt + 0.02;
    svgSpace.add(numeral);
    // SETNAYAN and RANK: raised low relief
    S.forEach((sh, i) => {
      if (i === 8) return;
      const m = mesh(
        new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.07, bevelOffset: -0.05, bevelSegments: 1, curveSegments: 5 }),
        goldDeep,
      );
      m.position.z = FIELD_Z - 0.14;
      svgSpace.add(m);
    });
  }

  // 5 · laurel: every leaf keeps today's outline, now with relief and a creased centre vein
  {
    const W = 256;
    const Hh = 128;
    const H = new Float32Array(W * Hh);
    const nz = noise2(W, Hh, 64, 31);
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const v = Math.abs(y / Hh - 0.5) * 2;
        const s = Math.sin((u * 7 - v * 1.6) * Math.PI * 2);
        H[y * W + x] = Math.pow(Math.max(0, s), 6) * 1.2 * (1 - v * 0.4) + (nz[y * W + x]! - 0.5) * 0.35;
      }
    const leafMat = own(
      new THREE.MeshStandardMaterial({
        color: '#ffd25e',
        metalness: 1,
        roughness: 0.27,
        roughnessMap: rep(grainR, 2, 1),
        normalMap: canvasTex(normalCanvas(H, W, Hh, 2.2, false)),
        normalScale: new THREE.Vector2(0.55, 0.55),
        side: THREE.DoubleSide,
      }),
    );
    const pos: number[] = [];
    const uv: number[] = [];
    const NU = 9;
    const NV = 3;
    const r = rng(41);
    const qb = (a: number[], c: number[], b: number[], t: number): [number, number] => [
      (1 - t) * (1 - t) * a[0]! + 2 * (1 - t) * t * c[0]! + t * t * b[0]!,
      (1 - t) * (1 - t) * a[1]! + 2 * (1 - t) * t * c[1]! + t * t * b[1]!,
    ];
    NO1_3D_LEAVES.forEach((L, li) => {
      const B = [X(L[0]!), Y(L[1]!)];
      const c1 = [X(L[2]!), Y(L[3]!)];
      const T = [X(L[4]!), Y(L[5]!)];
      const c2 = [X(L[6]!), Y(L[7]!)];
      const z0 = 0.1 + (li % 3) * 0.45 + r() * 0.2;
      const lift = 1.0 + r() * 0.9;
      const P = (u: number, v: number): V3 => {
        // v in [-1,1]; 0 = the vein
        const mid = [B[0]! + (T[0]! - B[0]!) * u, B[1]! + (T[1]! - B[1]!) * u];
        const e = v < 0 ? qb(B, c1, T, u) : qb(T, c2, B, 1 - u);
        const a = Math.abs(v);
        const w = Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.98 + 0.01)), 0.7);
        return [mid[0]! + (e[0] - mid[0]!) * a, mid[1]! + (e[1] - mid[1]!) * a, z0 + lift * Math.pow(u, 1.4) + 1.05 * w * (1 - Math.pow(a, 1.3)) - 0.25 * a];
      };
      for (const sgn of [-1, 1])
        for (let i = 0; i < NU; i++)
          for (let j = 0; j < NV; j++) {
            const u0 = i / NU;
            const u1 = (i + 1) / NU;
            const v0 = (sgn * j) / NV;
            const v1 = (sgn * (j + 1)) / NV;
            const a = P(u0, v0);
            const b = P(u1, v0);
            const c = P(u1, v1);
            const d = P(u0, v1);
            const t = (v: number) => 0.5 + v * 0.5;
            const quad = sgn > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
            const uq: Array<[number, number]> =
              sgn > 0
                ? [
                    [u0, v0],
                    [u1, v0],
                    [u1, v1],
                    [u0, v0],
                    [u1, v1],
                    [u0, v1],
                  ]
                : [
                    [u0, v0],
                    [u1, v1],
                    [u1, v0],
                    [u0, v0],
                    [u0, v1],
                    [u1, v1],
                  ];
            quad.forEach((p, k) => {
              pos.push(...p);
              uv.push(uq[k]![0], t(uq[k]![1]));
            });
          }
    });
    // weld within each half so the blade is smooth and the centre vein stays a hard crease
    const tri = pos.length / 9;
    const perHalf = NU * NV * 2;
    const key = new Map<string, THREE.Vector3>();
    const acc: THREE.Vector3[] = [];
    for (let t = 0; t < tri; t++) {
      const half = Math.floor(t / perHalf);
      const p = [0, 1, 2].map((k) => new THREE.Vector3(pos[t * 9 + k * 3]!, pos[t * 9 + k * 3 + 1]!, pos[t * 9 + k * 3 + 2]!));
      const n = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!));
      if (n.z < 0) n.negate();
      p.forEach((q, k) => {
        const id = `${half}|${q.x.toFixed(3)}|${q.y.toFixed(3)}`;
        let a = key.get(id);
        if (!a) {
          a = new THREE.Vector3();
          key.set(id, a);
        }
        a.add(n);
        acc[t * 3 + k] = a;
      });
    }
    const P32 = new Float32Array(pos);
    const U32 = new Float32Array(uv);
    const nrm = new Float32Array(pos.length);
    acc.forEach((a, i) => {
      const n = a.clone().normalize();
      nrm[i * 3] = n.x;
      nrm[i * 3 + 1] = n.y;
      nrm[i * 3 + 2] = n.z;
    });
    // fix winding so front faces point at the viewer
    for (let t = 0; t < tri; t++) {
      const o = t * 9;
      const ax = P32[o + 3]! - P32[o]!;
      const ay = P32[o + 4]! - P32[o + 1]!;
      const bx = P32[o + 6]! - P32[o]!;
      const by = P32[o + 7]! - P32[o + 1]!;
      if (ax * by - ay * bx < 0) {
        for (let k = 0; k < 3; k++) {
          [P32[o + 3 + k], P32[o + 6 + k]] = [P32[o + 6 + k]!, P32[o + 3 + k]!];
          [nrm[o + 3 + k], nrm[o + 6 + k]] = [nrm[o + 6 + k]!, nrm[o + 3 + k]!];
        }
        const uo = t * 6;
        for (let k = 0; k < 2; k++) [U32[uo + 2 + k], U32[uo + 4 + k]] = [U32[uo + 4 + k]!, U32[uo + 2 + k]!];
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P32, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U32, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    seal.add(mesh(g, leafMat));
    // the two stems
    for (const s of [-1, 1]) {
      const a0 = Math.atan2(Y(111.29), s * 9.07);
      const a1 = Math.atan2(Y(27.67), s * 51.68);
      const pts: THREE.Vector3[] = [];
      let d = a1 - a0;
      if (s < 0 && d > 0) d -= Math.PI * 2;
      if (s > 0 && d < 0) d += Math.PI * 2;
      for (let i = 0; i <= 24; i++) {
        const a = a0 + (d * i) / 24;
        pts.push(new THREE.Vector3(Math.cos(a) * 58, Math.sin(a) * 58, 0.2 + (i / 24) * 0.8));
      }
      seal.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.85, 7, false), goldSatin));
    }
  }

  // 6 · ribbon banner: a curved satin band with gold-thread edges, tails folded behind, the year raised on it
  const bannerZ = (s: number, t: number) =>
    0.6 +
    5.6 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, s))), 0.62) +
    0.55 * Math.sin(Math.PI * t) +
    0.3 * Math.sin(s * Math.PI * 7) * Math.pow(Math.abs(2 * s - 1), 2.2);
  const bannerY = (s: number, t: number) => 85.5 - 3 * 4 * s * (1 - s) + 15 * t;
  {
    const mapC = mkCanvas(512, 128);
    const k = ctx2d(mapC);
    const orm = mkCanvas(512, 128);
    const o = ctx2d(orm);
    const gr = k.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#a3203c');
    gr.addColorStop(0.55, '#8a1730');
    gr.addColorStop(1, '#6c0f24');
    k.fillStyle = gr;
    k.fillRect(0, 0, 512, 128);
    o.fillStyle = 'rgb(0,118,0)';
    o.fillRect(0, 0, 512, 128);
    {
      const fl = k.createLinearGradient(0, 0, 512, 0);
      for (const [p, c] of [
        [0, 'rgba(0,0,0,.5)'],
        [0.09, 'rgba(0,0,0,0)'],
        [0.26, 'rgba(255,190,200,.22)'],
        [0.5, 'rgba(0,0,0,.12)'],
        [0.71, 'rgba(255,190,200,.17)'],
        [0.91, 'rgba(0,0,0,0)'],
        [1, 'rgba(0,0,0,.5)'],
      ] as Array<[number, string]>)
        fl.addColorStop(p, c);
      k.fillStyle = fl;
      k.fillRect(0, 0, 512, 128);
    }
    for (const y of [9, 112]) {
      const gg = k.createLinearGradient(0, y, 0, y + 7);
      gg.addColorStop(0, '#fff0c0');
      gg.addColorStop(0.5, '#f2c466');
      gg.addColorStop(1, '#b98a2c');
      k.fillStyle = gg;
      k.fillRect(0, y, 512, 7);
      o.fillStyle = 'rgb(0,70,255)';
      o.fillRect(0, y, 512, 7);
    }
    const WN = 64;
    const wh = new Float32Array(WN * WN);
    const wn = noise2(WN, WN, 32, 51);
    for (let y = 0; y < WN; y++)
      for (let x = 0; x < WN; x++)
        wh[y * WN + x] = Math.sin((x / WN) * Math.PI * 2 * 8) * 0.5 + Math.sin((y / WN) * Math.PI * 2 * 16) * 0.12 + (wn[y * WN + x]! - 0.5) * 0.3;
    const weave = canvasTex(normalCanvas(wh, WN, WN, 1.4), { repeat: true });
    const ormT = canvasTex(orm);
    const ribbonMat = own(
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: canvasTex(mapC, { srgb: true }),
        roughness: 1,
        metalness: 1,
        roughnessMap: ormT,
        metalnessMap: ormT,
        normalMap: rep(weave, 46, 5),
        normalScale: new THREE.Vector2(0.5, 0.5),
        sheen: 1,
        sheenColor: new THREE.Color('#ff7d92'),
        sheenRoughness: 0.32,
        anisotropy: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    const NS = 56;
    const NTt = 8;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= NTt; j++)
      for (let i = 0; i <= NS; i++) {
        const s = i / NS;
        const t = j / NTt;
        pos.push(X(10.5 + 79 * s), Y(bannerY(s, t)), bannerZ(s, t));
        uv.push(s, 1 - t);
      }
    for (let j = 0; j < NTt; j++)
      for (let i = 0; i < NS; i++) {
        const a = j * (NS + 1) + i;
        const b = a + 1;
        const c = a + NS + 1;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    bg.setIndex(idx);
    bg.computeVertexNormals();
    seal.add(mesh(bg, ribbonMat));
    // tails, tucked behind, each with its fishtail notch and the small dark fold that joins it to the band
    const tailMat = own(ribbonMat.clone());
    tailMat.color = new THREE.Color('#b9a6ac');
    tailMat.sheenColor = new THREE.Color('#c9506a');
    const foldMat = own(new THREE.MeshStandardMaterial({ color: '#2a0810', roughness: 0.8, side: THREE.DoubleSide }));
    for (const sd of [-1, 1]) {
      const p2: number[] = [];
      const u2: number[] = [];
      const i2: number[] = [];
      const NQ = 10;
      const NR = 8;
      const xs = (x: number) => (sd < 0 ? x : 100 - x);
      for (let j = 0; j <= NR; j++)
        for (let i = 0; i <= NQ; i++) {
          const q = i / NQ;
          const t = j / NR;
          const xt = 1 + 6.5 * (1 - Math.abs(2 * t - 1));
          const x = 17 + (xt - 17) * q;
          p2.push(X(xs(x)), Y(89 + 15 * t), -0.4 - 1.5 * Math.sin(q * Math.PI * 0.9) + 0.9 * q * q + 0.35 * Math.sin(Math.PI * t));
          u2.push(0.02 + q * 0.2, 1 - t);
        }
      for (let j = 0; j < NR; j++)
        for (let i = 0; i < NQ; i++) {
          const a = j * (NQ + 1) + i;
          const b = a + 1;
          const c = a + NQ + 1;
          const d = c + 1;
          i2.push(a, c, b, b, c, d);
        }
      const tgm = new THREE.BufferGeometry();
      tgm.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3));
      tgm.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2));
      tgm.setIndex(i2);
      tgm.computeVertexNormals();
      seal.add(mesh(tgm, tailMat));
      const f = new THREE.BufferGeometry();
      f.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            X(xs(10.5)), Y(100.5), bannerZ(0, 1) - 0.05,
            X(xs(17)), Y(104), -0.4,
            X(xs(17)), Y(99.4), bannerZ(0.082, 0.95) - 0.3,
            X(xs(10.5)), Y(85.5), bannerZ(0, 0) - 0.05,
            X(xs(17)), Y(89), -0.4,
            X(xs(10.5)), Y(100.5), bannerZ(0, 1) - 0.05,
          ],
          3,
        ),
      );
      f.computeVertexNormals();
      seal.add(mesh(f, foldMat));
    }
    // the award's own year, raised gold on the band (satin, so it stays bright at every angle)
    const goldYear = own(new THREE.MeshStandardMaterial({ color: '#ffe19a', metalness: 1, roughness: 0.46, side: THREE.DoubleSide }));
    for (const L of yearGlyphs) {
      const m0 = L.t.match(/translate\(([-\d.]+)\s+([-\d.]+)\)/);
      if (!m0) continue;
      const tx = Number(m0[1]);
      const ty = Number(m0[2]);
      const path = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${L.d}" transform="${L.t}"/></svg>`).paths[0];
      if (!path) continue;
      const g = new THREE.ExtrudeGeometry(SVGLoader.createShapes(path), {
        depth: 0.3,
        bevelEnabled: true,
        bevelThickness: 0.18,
        bevelSize: 0.09,
        bevelOffset: -0.06,
        bevelSegments: 2,
        curveSegments: 6,
      });
      g.translate(-tx, -ty, 0);
      const s = (tx - 10.5) / 79;
      const t = 0.56;
      const z = bannerZ(s, t);
      const dz = (bannerZ(s + 0.01, t) - bannerZ(s - 0.01, t)) / (0.02 * 79);
      const m = mesh(g, goldYear);
      m.position.set(tx, ty, z + 0.05);
      m.rotation.y = -Math.atan(dz);
      svgSpace.add(m);
    }
  }

  // ── camera: the shipped art's 320:304 box, tight on the seal (the prototype's still framing) ──
  const camera = new THREE.PerspectiveCamera(9, 320 / 304, 50, 4000);
  const HH = 65.5;
  const CY = -5.5;
  const DIST = HH / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set(0, CY, DIST);
  camera.lookAt(0, CY, 0);

  const tmpN = new THREE.Vector3();
  const tmpR = new THREE.Vector3();
  const camDir = new THREE.Vector3(0, 0, 1);
  const glintSize = glintGeo.getAttribute('aSize') as THREE.BufferAttribute;
  const pose = (yaw: number, pitch: number) => {
    seal.rotation.set(pitch * D2R, yaw * D2R, 0);
    seal.updateMatrixWorld();
    for (let i = 0; i < STONES; i++) {
      tmpN.copy(stoneN[i]!).transformDirection(seal.matrixWorld);
      tmpR.copy(camDir).negate().reflect(tmpN);
      let s = 0;
      for (const L of GLINT_DIRS) s += Math.pow(Math.max(0, tmpR.dot(L)), 260);
      glintSize.setX(i, stoneHidden[i] ? 0 : Math.min(1, s * 1.6) * 11);
    }
    glintSize.needsUpdate = true;
  };
  const draw = (pxH: number) => {
    glintMat.uniforms.uPx!.value = (pxH / (2 * HH)) * DIST;
    renderer.render(scene, camera);
  };

  let raf = 0;
  let dead = false;
  let onVis: (() => void) | null = null;

  return {
    still(w, h) {
      if (dead) return '';
      try {
        // render at 2×, then halve once: clean edges without a sharpen pass on the phone
        renderer.setPixelRatio(1);
        renderer.setSize(w * 2, h * 2, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        pose(-10, 5);
        draw(h * 2);
        const out = mkCanvas(w, h);
        const g = ctx2d(out);
        g.imageSmoothingQuality = 'high';
        g.drawImage(renderer.domElement, 0, 0, w, h);
        return out.toDataURL('image/png');
      } catch {
        return '';
      }
    },
    live(host, opts) {
      const cv = renderer.domElement;
      cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      const pr = Math.min(window.devicePixelRatio || 1, 2); // capped at 2 on phones (prototype)
      const size = () => {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        return h * pr;
      };
      let pxH = size();
      host.appendChild(cv);
      const still = !!opts?.reducedMotion;
      if (still) {
        pose(-10, 5);
        draw(pxH);
        return cv;
      }
      let tAcc = 0;
      let last = performance.now();
      const tick = (now: number) => {
        if (dead) return;
        tAcc += Math.min(100, now - last);
        last = now;
        const t = tAcc / 1000;
        // the prototype's slow sway, at its plaque share; it starts at the still's pose, so the swap never jumps
        pose(-10 + SWAY_YAW * Math.sin(t * 0.62), 5 + SWAY_PITCH * Math.sin(t * 0.43));
        if (host.clientHeight * pr !== pxH) pxH = size();
        draw(pxH);
        raf = requestAnimationFrame(tick);
      };
      // a hidden tab never turns the seal (no GPU work off screen)
      onVis = () => {
        cancelAnimationFrame(raf);
        if (!document.hidden && !dead) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      };
      document.addEventListener('visibilitychange', onVis);
      raf = requestAnimationFrame(tick);
      return cv;
    },
    dispose() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      if (onVis) document.removeEventListener('visibilitychange', onVis);
      owned.forEach((x) => {
        try {
          x.dispose();
        } catch {
          // already gone
        }
      });
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
