/**
 * 🪑 seat-plan-carmina/materials — the Carmina finish of the 3D seat plan (approved drawing v8, 3 Dec), ported 1:1:
 * true-to-material texture sets made once on a canvas (linen weave with slubs, wood grain, herringbone oak), tinted by
 * colour; one studio reflection shared by everything; baked shade where things meet; no real-time shadows.
 *
 * Recipe: specs `prototypes/cake_3d_detail_2026-11-28/carmina-detail-for-cakes.md`. The colours below are PRODUCT DATA
 * (the materials' own colours: linen, gold, satin, the evening light), kept in lib the way lib/gown/scenes keeps the
 * gown maker's. Client-only (it draws on a canvas); loaded only through the lazily-imported 3D room.
 */
import * as THREE from 'three';
import type { HairFinish } from './hair-sculpt';

const TAU = Math.PI * 2;

/** The materials' own colours (drawing v8 `clothMat`, `goldMat`, … and `applyTheme`). */
export const CARMINA_COLOUR = {
  linen: '#F4EEE4',
  satin: '#D8A99B',
  satinSheen: '#FFE9E1',
  gold: '#F3D493',
  wood: '#8A5A3A',
  cushion: '#EFE5D5',
  cushionSheen: '#FFF6EA',
  charger: '#EED08F',
  plate: '#FBF8F3',
  shade: '#1A120C',
  white: '#FFFFFF',
  /* the light: day studio, or the evening room */
  keyDay: '#FFFFFF',
  keyEvening: '#FFD6A3',
  hemiGround: '#8A7A6A',
  hemiEvening: '#FFE2C2',
  stageDay: '#EFE9E2',
  stageEvening: '#16130F',
} as const;

/* ── small helpers (the drawing's) ─────────────────────────────────────── */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (a: number, b: number, c: number) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function noise1(x: number, seed: number) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i, seed, 1) * (1 - u) + hash(i + 1, seed, 1) * u;
}
function canvas(n: number) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c;
}
function heightToNormal(h: Float32Array, n: number, k: number) {
  const c = canvas(n), g = c.getContext('2d')!, img = g.createImageData(n, n), d = img.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const xl = h[y * n + ((x - 1 + n) % n)]!, xr = h[y * n + ((x + 1) % n)]!;
    const yu = h[((y - 1 + n) % n) * n + x]!, yd = h[((y + 1) % n) * n + x]!;
    let nx = (xl - xr) * k, ny = (yd - yu) * k, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l; ny /= l; nz /= l;
    const o = (y * n + x) * 4;
    d[o] = (nx * 0.5 + 0.5) * 255; d[o + 1] = (ny * 0.5 + 0.5) * 255; d[o + 2] = (nz * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function tex(c: HTMLCanvasElement, srgb: boolean, aniso: number) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}
type TexSet = { color: THREE.Texture; normal: THREE.Texture };

/** Linen: plain weave, one over one under, with slubs (thicker stretches of yarn). */
function linenSet(aniso: number): TexSet {
  const n = 256, T = 8, N = n / T, r = rng(11);
  const slW = new Float32Array(N * N), slF = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { slW[i] = 0.82 + 0.36 * Math.pow(r(), 3); slF[i] = 0.82 + 0.36 * Math.pow(r(), 3); }
  const h = new Float32Array(n * n), c = canvas(n), g = c.getContext('2d')!, img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ix = (x / T) | 0, iy = (y / T) | 0, fx = ((x % T) + 0.5) / T, fy = ((y % T) + 0.5) / T, over = (ix + iy) & 1;
    const tw = slW[ix * N + (iy >> 1)]!, tf = slF[iy * N + (ix >> 1)]!;
    const pw = Math.pow(Math.sin(Math.PI * fx), 0.7) * tw * (over ? 1 : 0.55) * (0.78 + 0.22 * Math.sin(Math.PI * fy));
    const pf = Math.pow(Math.sin(Math.PI * fy), 0.7) * tf * (over ? 0.55 : 1) * (0.78 + 0.22 * Math.sin(Math.PI * fx));
    const hv = Math.max(pw, pf);
    h[y * n + x] = hv;
    const tone = 224 + 31 * Math.min(1, hv) + ((over ? tw : tf) - 1) * 18;
    const o = (y * n + x) * 4;
    img.data[o] = tone; img.data[o + 1] = tone * 0.99; img.data[o + 2] = tone * 0.97; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { color: tex(c, true, aniso), normal: tex(heightToNormal(h, n, 2.2), false, aniso) };
}
/** Wood: long grain lines that wander, for the wood chiavari. */
function woodSet(aniso: number): TexSet {
  const n = 256, h = new Float32Array(n * n), c = canvas(n), g = c.getContext('2d')!, img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = (x / n) * 22 + 2.2 * noise1((y / n) * 6, 3) + 0.6 * noise1((y / n) * 30, 5);
    const ring = Math.pow(0.5 + 0.5 * Math.sin(w * TAU), 3);
    h[y * n + x] = ring;
    const t = 0.78 + 0.22 * (1 - ring) + 0.05 * noise1(x / 9, 7);
    const o = (y * n + x) * 4;
    img.data[o] = 255 * t; img.data[o + 1] = 232 * t; img.data[o + 2] = 205 * t; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { color: tex(c, true, aniso), normal: tex(heightToNormal(h, n, 0.6), false, aniso) };
}
/** Floor: polished oak herringbone, each plank its own tone, grain and bevelled joints. */
function herringboneSet(aniso: number, phone: boolean): TexSet {
  const n = phone ? 512 : 1024, S = 4 * Math.SQRT2, R2 = Math.SQRT2;
  const h = new Float32Array(n * n), c = canvas(n), g = c.getContext('2d')!, img = g.createImageData(n, n);
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const u = ((px + 0.5) / n) * S, v = ((py + 0.5) / n) * S;
    const x = (u - v) / R2, y = (u + v) / R2;
    let along = 0, across = 0, id = 0, ori = 0;
    const m0 = Math.round((x - y - 1.5) / 8);
    for (let m = m0 - 1; m <= m0 + 1; m++) {
      const X = x - 4 * m, Y = y + 4 * m;
      let k = Math.floor(Y);
      if (X >= k && X < k + 4) { along = X - k; across = Y - k; id = k * 31 + m * 977; ori = 0; break; }
      k = Math.floor(X);
      if (Y >= k + 1 && Y < k + 5) { along = Y - k - 1; across = X - k; id = k * 31 + m * 977 + 13; ori = 1; break; }
    }
    const edge = Math.min(across, 1 - across, along * 0.6, (4 - along) * 0.6);
    const bevel = smooth(0, 0.045, edge);
    const tone = 0.86 + 0.14 * hash(id, ori, 3);
    const grain = 0.5 + 0.5 * Math.sin((across * 9 + 1.6 * noise1(along * 1.3 + id * 0.37, 9)) * Math.PI);
    const t = tone * (0.93 + 0.07 * grain) * (0.72 + 0.28 * bevel);
    h[py * n + px] = bevel * (0.9 + 0.1 * grain);
    const o = (py * n + px) * 4;
    img.data[o] = Math.min(255, 168 * t); img.data[o + 1] = Math.min(255, 128 * t); img.data[o + 2] = Math.min(255, 96 * t); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { color: tex(c, true, aniso), normal: tex(heightToNormal(h, n, 3), false, aniso) };
}
function blobTex() {
  const c = canvas(64), g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.62)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
/** Metres per linen weave tile. */
export const LINEN_TILE = 0.07;

/* ── hair (Fable's drawing, 3 Dec: `build-sessions/seat-hair/fable/HAIR_CARMINA_DESIGN.md` §3) ─────────────────────────
   The hair set: two maps of tall strip textures, four rows (sleek · soft · textured · taper). Map A: R the strand's own
   value, G its height (which strands a layer keeps), B its shade. Map B: RG a fine normal across the strands, B the
   highlight's shift. And the baby-hair map for a hairline's wisps. One near-white set; the guest's colour tints it. */
export type CarminaHairSet = { a: THREE.Texture; b: THREE.Texture; w: THREE.Texture; size: 1024 | 2048 };
/** Served from apps/web/public/seat-plan/hair/ (fetched with the figures, never in a bundle). */
export const CARMINA_HAIR_SET_URL = (size: 1024 | 2048) => ({ a: `/seat-plan/hair/hair_set_a_${size}.webp`, b: `/seat-plan/hair/hair_set_b_${size}.webp`, w: '/seat-plan/hair/hair_wisp_512.webp' });
const hairSets: Partial<Record<1024 | 2048, Promise<CarminaHairSet>>> = {};
/** Fetch a hair set once per page. A failed fetch rejects (and is retried next time): the room says so, never bald guests. */
export function loadCarminaHairSet(size: 1024 | 2048): Promise<CarminaHairSet> {
  let p = hairSets[size];
  if (!p) {
    const url = CARMINA_HAIR_SET_URL(size);
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error(`hair set: ${src}`)); i.src = src; });
    const tex = (i: HTMLImageElement) => {
      const t = new THREE.Texture(i);
      t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      return t;
    };
    p = Promise.all([img(url.a), img(url.b), img(url.w)]).then(([a, b, w]) => ({ a: tex(a), b: tex(b), w: tex(w), size }));
    p.catch(() => { hairSets[size] = undefined; });
    hairSets[size] = p;
  }
  return p;
}

/** The four finishes. s1/e1: the sharp white highlight · s2/e2: the wide one in the hair's own colour · nk: the strands'
    fine normal · sv: the highlight's shift · refl: the studio softbox's reflection. */
export const HAIR_FINISH: Readonly<Record<HairFinish, { rough: number; s1: number; e1: number; s2: number; e2: number; nk: number; sv: number; env: number; refl: number }>> = {
  glass: { rough: 0.38, s1: 0.2, e1: 64, s2: 0.14, e2: 12, nk: 0.1, sv: 0.05, env: 0.2, refl: 0.016 },
  soft: { rough: 0.48, s1: 0.11, e1: 40, s2: 0.13, e2: 10, nk: 0.16, sv: 0.09, env: 0.16, refl: 0.009 },
  groomed: { rough: 0.46, s1: 0.1, e1: 44, s2: 0.12, e2: 10, nk: 0.16, sv: 0.08, env: 0.16, refl: 0.009 },
  matte: { rough: 0.6, s1: 0.04, e1: 30, s2: 0.09, e2: 8, nk: 0.18, sv: 0.1, env: 0.16, refl: 0.003 },
};
type HairUni = { tHairA: { value: THREE.Texture | null }; tHairB: { value: THREE.Texture | null }; tWisp: { value: THREE.Texture | null } };
const HAIR_VERT = 'attribute vec2 hairUV;\nattribute vec3 hairT;\nattribute vec4 hairP;\nvarying vec2 vHuv;\nvarying vec3 vHT;\nvarying vec4 vHP;\n';
const hairVertex = (v: string) => HAIR_VERT + v.replace('#include <begin_vertex>', `#include <begin_vertex>
      vHuv = hairUV; vHP = hairP;
      vec3 ht = hairT;
      #ifdef USE_INSTANCING
      ht = mat3(instanceMatrix) * ht;
      #endif
      vHT = normalize(mat3(modelViewMatrix) * ht);`);
/** A finish: the sheets alpha-tested by the set's strand height (no alpha-to-coverage), lit along the strand. */
function hairMaterial(tex: HairUni, fin: (typeof HAIR_FINISH)[HairFinish]) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: fin.rough, specularIntensity: 0, envMapIntensity: fin.env, side: THREE.DoubleSide, alphaTest: 0.5 });
  const uni = { ...tex, uS1: { value: fin.s1 }, uE1: { value: fin.e1 }, uS2: { value: fin.s2 }, uE2: { value: fin.e2 }, uNK: { value: fin.nk }, uSV: { value: fin.sv }, uRefl: { value: fin.refl / fin.env } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = hairVertex(sh.vertexShader);
    sh.fragmentShader = 'uniform sampler2D tHairA;\nuniform sampler2D tHairB;\nuniform float uS1, uE1, uS2, uE2, uNK, uSV, uRefl;\nvarying vec2 vHuv;\nvarying vec3 vHT;\nvarying vec4 vHP;\nvec3 hA; vec3 hB3; vec3 hN0; float hAO; float hPale;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      /* how light the guest's hair colour is: a pale tint (blonde, grey) takes softer strand shading and a quieter highlight */
      hPale = smoothstep(0.04, 0.26, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
      hA = texture2D(tHairA, vHuv).rgb; hB3 = texture2D(tHairB, vHuv).rgb;
      /* which strands this layer keeps: the under layer all of them, the top layer only the highest; thinner at a hairline */
      float hL = floor(vHP.x + 0.01), hNeat = step(0.2, fract(vHP.x)), hEdge = clamp(vHP.y, 0.0, 1.0);
      float th = (hL < 0.5 ? 0.05 : hL < 1.5 ? 0.36 : 0.66) + vHP.y * 0.62;
      float aw = max(fwidth(hA.g) * 0.75, 0.03) + hEdge * 0.12;
      /* the under layer is solid down the strand's body (to its last tenth on a neat cut), and thins to wisps at a hairline */
      float cov = hA.g + (hL < 0.5 ? 0.62 * (1.0 - smoothstep(mix(0.74, 0.88, hNeat), mix(0.8, 0.95, hNeat), vHP.w)) * (1.0 - hEdge) : 0.0);
      diffuseColor.a = smoothstep(th - aw, th + aw, cov);
      /* the loose top layers are seen from outside only: from under a lifted sheet (a quiff, a curtain) their strands read
         as dark strings against the under layer's back, so only the under layer shows its back */
      if (!gl_FrontFacing && hL > 0.5) diffuseColor.a = 0.0;
      hAO = mix(1.0, hA.b, 0.6) * vHP.z * (gl_FrontFacing ? 1.0 : 0.72);
      hAO = mix(hAO, 0.55 + 0.45 * hAO, hPale * 0.75);
      /* the tint: one near-white set, any colour. Roots a little deeper; each strand its own value */
      diffuseColor.rgb *= mix(mix(0.82, 0.9, hPale), mix(1.06, 1.0, hPale), hA.r) * mix(0.8, 1.0, smoothstep(0.0, 0.3, vHP.w));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = clamp(roughnessFactor + (hB3.b - 0.5) * 0.08, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      hN0 = normal;
      vec3 hT = normalize(vHT - normal * dot(vHT, normal));
      vec3 hBn = cross(normal, hT);
      vec2 hN = hB3.rg * 2.0 - 1.0;
      normal = normalize(normal + (hBn * hN.x + hT * hN.y) * uNK);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      vec3 hV = normalize(vViewPosition);
      /* quieter on a pale tint; and quiet at the root, where hair leaves the skin (no bright rim on a hairline or a part) */
      float hQuiet = mix(1.0, 0.42, hPale) * mix(0.3, 1.0, smoothstep(0.0, 0.2, vHP.w));
      #if NUM_DIR_LIGHTS > 0
      /* two highlights along the strand: a sharp white one shifted to the tip, a wide one in the hair's own colour shifted to the root */
      float hSh = (hB3.b - 0.5) * uSV;
      vec3 hT1 = normalize(hT + normal * (0.07 + hSh * 0.5)), hT2 = normalize(hT + normal * (-0.16 + hSh * 1.6));
      vec3 hTint = sqrt(diffuseColor.rgb) * vec3(1.12, 0.98, 0.84) + vec3(0.03, 0.02, 0.01);
      float hD1, hD2, hW; vec3 hH;
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
        hH = normalize(directionalLights[ i ].direction + hV);
        hD1 = dot(hT1, hH); hD2 = dot(hT2, hH);
        hW = clamp(dot(normal, directionalLights[ i ].direction) * 0.7 + 0.3, 0.0, 1.0);
        reflectedLight.directSpecular += hQuiet * directionalLights[ i ].color * hW * hAO * (uS1 * pow(sqrt(max(0.0, 1.0 - hD1 * hD1)), uE1) + uS2 * hTint * pow(sqrt(max(0.0, 1.0 - hD2 * hD2)), uE2));
      }
      #pragma unroll_loop_end
      #endif
      reflectedLight.directDiffuse *= mix(0.55, 1.0, hAO);
      reflectedLight.indirectDiffuse *= hAO;
      reflectedLight.indirectSpecular *= hAO * 0.22;
      #ifdef USE_ENVMAP
      /* the softbox, seen in the hair: read off the smooth sheet (not each strand), bent round the fibre, kept soft */
      vec3 hNf = normalize(hN0 * 0.55 + normalize(hV - hT * dot(hV, hT)) * 0.45);
      reflectedLight.indirectSpecular += max(getIBLRadiance(hV, hNf, 0.5) / max(envMapIntensity, 0.001) - 0.5, 0.0) * envMapIntensity * uRefl * hQuiet * hAO * mix(0.75, 1.0, hA.r);
      #endif`);
  };
  m.customProgramCacheKey = () => 'sn-carmina-hair-set';
  return m;
}
/** The fade's finish: blended into the skin by density, with the set's fine grain; baby hairs from the wisp map. Matt. */
function fadeMaterial(tex: HairUni) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.82, specularIntensity: 0, envMapIntensity: 0.16, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tHairA: tex.tHairA, tWisp: tex.tWisp });
    sh.vertexShader = hairVertex(sh.vertexShader);
    sh.fragmentShader = 'uniform sampler2D tHairA;\nuniform sampler2D tWisp;\nvarying vec2 vHuv;\nvarying vec3 vHT;\nvarying vec4 vHP;\nfloat fWisp; float fGrain;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      /* hairP.x: 2 = baby hairs (the wisp map), else a fade whose grain shows this much (0 a soft fade, 1 stubble) */
      fWisp = step(1.5, vHP.x); fGrain = clamp(vHP.x, 0.0, 1.0) * (1.0 - fWisp);
      vec3 fA = texture2D(tHairA, vHuv).rgb;
      float fW = texture2D(tWisp, vHuv).g;
      /* baby hairs; at a hairline a soft shade grows under them toward the body, so no skin shows between the first strands */
      diffuseColor.a = fWisp > 0.5 ? clamp(vHP.y * max(fW * 1.7, (1.0 - step(2.5, vHP.x)) * 0.92 * smoothstep(0.46, 0.66, vHP.w)), 0.0, 0.94) : clamp(vHP.y * mix(0.88 + 0.26 * fA.g, 0.52 + 0.95 * fA.g, fGrain), 0.0, 1.0);
      diffuseColor.rgb *= mix(mix(0.86, 1.0, fA.r), 0.9, fWisp) * vHP.z;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      /* a faint sheen along the growth of short hair (a buzz catches the light across the head, never sparkles) */
      vec3 fV = normalize(vViewPosition), fT = normalize(vHT - normal * dot(vHT, normal)), fH; float fD;
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
        fH = normalize(directionalLights[ i ].direction + fV); fD = dot(fT, fH);
        reflectedLight.directSpecular += directionalLights[ i ].color * clamp(dot(normal, directionalLights[ i ].direction) * 0.7 + 0.3, 0.0, 1.0) * mix(0.012, 0.05, fGrain) * (0.5 + 0.5 * fA.g) * pow(sqrt(max(0.0, 1.0 - fD * fD)), 14.0);
      }
      #pragma unroll_loop_end
      #endif`);
  };
  m.customProgramCacheKey = () => 'sn-carmina-hair-fade';
  return m;
}

export type CarminaMaterials = ReturnType<typeof makeCarminaMaterials>;

/** Every material of the room, made once per renderer (the textures are drawn once). */
export function makeCarminaMaterials(opts: { maxAniso: number; phone: boolean }) {
  const A = Math.min(8, opts.maxAniso);
  const LINEN = linenSet(A), WOOD = woodSet(A), FLOOR = herringboneSet(A, opts.phone);
  WOOD.color.repeat.set(1, 3); WOOD.normal.repeat.set(1, 3);
  const C = CARMINA_COLOUR;
  const cloth = new THREE.MeshPhysicalMaterial({ color: C.linen, map: LINEN.color, normalMap: LINEN.normal, normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.86, sheen: 0.55, sheenRoughness: 0.6, sheenColor: new THREE.Color(C.white), vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.85 });
  const satin = new THREE.MeshPhysicalMaterial({ color: C.satin, roughness: 0.38, anisotropy: 0.8, sheen: 0.4, sheenRoughness: 0.4, sheenColor: new THREE.Color(C.satinSheen), envMapIntensity: 1.0 });
  const gold = new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.26, envMapIntensity: 1.7 });
  const wood = new THREE.MeshPhysicalMaterial({ color: C.wood, map: WOOD.color, normalMap: WOOD.normal, roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.9 });
  const cushion = new THREE.MeshPhysicalMaterial({ color: C.cushion, map: LINEN.color, normalMap: LINEN.normal, normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.78, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(C.cushionSheen), envMapIntensity: 0.8 });
  const charger = new THREE.MeshPhysicalMaterial({ color: C.charger, metalness: 1, roughness: 0.34, envMapIntensity: 1.8 });
  const plate = new THREE.MeshPhysicalMaterial({ color: C.plate, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.04, transparent: true, opacity: 0.22, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide });
  const floor = new THREE.MeshPhysicalMaterial({ map: FLOOR.color, normalMap: FLOOR.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 0.8 });
  const shade = new THREE.MeshBasicMaterial({ color: C.shade, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const blob = new THREE.MeshBasicMaterial({ color: C.shade, map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const tulle = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.6, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, sheen: 0.5, sheenColor: new THREE.Color(C.white), envMapIntensity: 0.8 });
  /* a fade's stubble, kept as a fallback: a matte tone over the skin */
  const stubble = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.85, envMapIntensity: 0.4 });
  /* the sculpted hair (Fable's drawing, 3 Dec): one material per finish, one blended for fades and baby hairs; the hair
     set's textures arrive with the figures (`bindHair`) */
  const hairUni = { tHairA: { value: null as THREE.Texture | null }, tHairB: { value: null as THREE.Texture | null }, tWisp: { value: null as THREE.Texture | null } };
  const hairFinish = Object.fromEntries((Object.keys(HAIR_FINISH) as HairFinish[]).map((k) => [k, hairMaterial(hairUni, HAIR_FINISH[k])])) as Record<HairFinish, THREE.MeshPhysicalMaterial>;
  const hairFade = fadeMaterial(hairUni);
  let hairBound: CarminaHairSet | null = null;
  /** Point every hair material at a hair set; a larger set, once it lands, replaces a smaller one (never the reverse). */
  const bindHair = (set: CarminaHairSet) => {
    if (hairBound && (hairBound === set || hairBound.size > set.size)) return;
    hairBound = set;
    for (const t of [set.a, set.b, set.w]) if (t.anisotropy !== A) { t.anisotropy = A; t.needsUpdate = true; }
    hairUni.tHairA.value = set.a; hairUni.tHairB.value = set.b; hairUni.tWisp.value = set.w;
  };
  const outfits = new Map<string, THREE.MeshPhysicalMaterial>();
  /** One material per baked outfit (its own roughness, fixed colours), one shader for all: each vertex's zone picks its tint. */
  const outfit = (key: string, src: { rough: number; emb?: boolean; f1: string; shoe: string }) => {
    let m = outfits.get(key);
    if (m) return m;
    m = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: src.rough, sheen: src.emb ? 0.9 : 0.45, sheenRoughness: 0.4, sheenColor: new THREE.Color(C.white), envMapIntensity: 0.7 });
    const u = { uS: { value: new THREE.Color(SHIRT_ZONE) }, uF1: { value: new THREE.Color(src.f1) }, uF2: { value: new THREE.Color(src.shoe) } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute float zone;\nattribute vec3 iSkin;\nattribute vec3 iA;\nattribute vec3 iT;\nuniform vec3 uS;\nuniform vec3 uF1;\nuniform vec3 uF2;\nvarying vec3 vTint;\nvarying float vZone;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvZone = zone;\n\tvTint = zone < 0.5 ? iSkin : zone < 1.5 ? iA : zone < 2.5 ? iT : zone < 3.5 ? uS : zone < 4.5 ? uF1 : uF2;');
      sh.fragmentShader = 'varying vec3 vTint;\nvarying float vZone;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= vTint;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = vZone < 0.5 ? 0.62 : vZone > 4.5 ? 0.3 : (vZone > 2.5 && vZone < 3.5) ? 0.8 : roughnessFactor;');
    };
    m.customProgramCacheKey = () => 'sn-carmina-outfit';
    outfits.set(key, m);
    return m;
  };
  const all = [cloth, satin, gold, wood, cushion, charger, plate, glass, floor, tulle, stubble, ...Object.values(hairFinish), hairFade];
  return { cloth, satin, gold, wood, cushion, charger, plate, glass, floor, shade, blob, tulle, stubble, hairFinish, hairFade, bindHair, outfit, outfits, all, linen: LINEN };
}

/** The white shirt zone of the bake (lib/seat-plan-look `SEAT_SHIRT`). */
const SHIRT_ZONE = '#F4F2EE';

/**
 * Light and dark: the day studio, or the evening room (drawing `applyTheme`). Returns what the lights and the clear
 * colour should be; the caller applies it to its own renderer.
 */
export function carminaTheme(dark: boolean) {
  const C = CARMINA_COLOUR;
  return {
    exposure: dark ? 0.92 : 1.0,
    key: { color: dark ? C.keyEvening : C.keyDay, intensity: dark ? 1.15 : 1.4 },
    hemi: { sky: dark ? C.hemiEvening : C.white, ground: C.hemiGround, intensity: dark ? 0.18 : 0.5 },
    env: dark ? 0.42 : 1,
    shadeOpacity: dark ? 0.85 : 1,
    stage: dark ? C.stageEvening : C.stageDay,
  };
}

/** Apply the theme's reflection strength to every material (each keeps its own base). */
export function applyCarminaEnv(mats: CarminaMaterials, env: number, shadeOpacity: number): void {
  for (const m of [...mats.all, ...mats.outfits.values()]) {
    const base = (m.userData.env0 as number | undefined) ?? m.envMapIntensity;
    m.userData.env0 = base;
    m.envMapIntensity = base * env;
  }
  mats.shade.opacity = mats.blob.opacity = shadeOpacity;
}
