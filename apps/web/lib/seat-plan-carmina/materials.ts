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
  hairSheen: '#B89A7A',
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
  /* hair, the Carmina finish: real hair is LOCKS of fine strands combed out from the crown, not a painted shell. In the
     shader, from the piece's own shape (no texture to load):
       · locks: 16 clumps of uneven width round the crown, each split into ~3 smaller locks, combed in a gentle
         curve (not straight spokes); each is shaded as a soft rounded bundle (its normal turns across it), with a soft dark
         gap between clumps and its own small shift in tone;
       · strands: two fine stripe layers along each lock, a little waviness;
       · tips: each clump ends at its own length and comes to a point (`hairTip`, baked: 0 at the roots, 1 at the edge), so
         a hairline and a fringe break into tapered locks instead of a cut rim (soft edges with MSAA: alpha to coverage);
       · light: the two highlight bands real hair shows ALONG the strands (Kajiya-Kay: a sharp white one, a softer tinted
         one lower), broken lock by lock; the round plastic highlight is damped. Darker at the roots. */
  const hair = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(C.hairSheen), envMapIntensity: 0.55, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  hair.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float hairTip;\nvarying vec3 vHP;\nvarying float vTip;\nvarying vec3 vHT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
\tvHP = position; vTip = hairTip;
\tvec3 hd = position - vec3(0.0, 1.38, 0.0);
\tvec3 ht = hd - objectNormal * dot(hd, objectNormal);
\tht = dot(ht, ht) < 1e-8 ? vec3(0.0, -1.0, 0.0) : ht;
\t#ifdef USE_INSTANCING
\tht = mat3(instanceMatrix) * ht;
\t#endif
\tvHT = normalize(mat3(modelViewMatrix) * ht);`);
    sh.fragmentShader = 'varying vec3 vHP;\nvarying float vTip;\nvarying vec3 vHT;\nfloat hairHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
\tvec3 hp = vHP - vec3(0.0, 1.38, 0.03);
\tfloat along = length(hp), a0 = atan(hp.x, hp.z);
\tfloat ang = a0 + sin(along * 18.0 + a0 * 2.0) * 0.09 + sin(along * 31.0 - a0 * 5.0) * 0.04;
\tfloat lk = ang * 16.0 / 6.2831853 + 0.3 * sin(ang * 5.0 + 1.3), lockId = floor(lk), u = fract(lk);
\tfloat lk2 = ang * 48.0 / 6.2831853 + 0.4 * sin(ang * 11.0), u2 = fract(lk2);
\tfloat r1 = hairHash(lockId), r2 = hairHash(lockId + 31.7), r3 = hairHash(floor(lk2) + 7.3);
\tfloat fine = 0.5 + 0.5 * sin(ang * 600.0 + r3 * 6.0), fine2 = 0.5 + 0.5 * sin(ang * 1300.0 + along * 40.0);
\tfloat strand = 0.55 * fine + 0.45 * fine2;
\tfloat gap = mix(1.0, smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u), 0.6) * mix(1.0, smoothstep(0.0, 0.25, u2) * smoothstep(1.0, 0.75, u2), 0.35);
\tdiffuseColor.rgb *= mix(0.7, 1.0, gap) * mix(0.9, 1.06, strand) * mix(0.93, 1.07, r1) * mix(0.75, 1.0, smoothstep(0.02, 0.15, along));
\tfloat keep = 0.7 + 0.25 * r2 - 0.55 * abs(u - 0.5) - 0.08 * abs(u2 - 0.5);
\tdiffuseColor.a = clamp(0.5 + (keep - vTip) * 5.0, 0.0, 1.0);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(0.7, 0.55, strand);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
\tvec3 hT = normalize(vHT - normal * dot(vHT, normal));
\tvec3 hB = normalize(cross(normal, hT));
\tnormal = normalize(normal + hB * ((u - 0.5) * 0.55 + (u2 - 0.5) * 0.25 + (fine - 0.5) * 0.12));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
\t#if NUM_DIR_LIGHTS > 0
\tvec3 hV = normalize(vViewPosition);
\tfloat hShift = (r1 - 0.5) * 0.25 + (r3 - 0.5) * 0.12 + (fine - 0.5) * 0.08;
\tvec3 hT1 = normalize(hT + normal * (hShift + 0.1)), hT2 = normalize(hT + normal * (hShift - 0.15));
\tvec3 hTint = diffuseColor.rgb * vec3(3.4, 2.9, 2.4) + vec3(0.06, 0.04, 0.02);
\tfloat hD1, hD2, hWrap;
\tvec3 hH;
\t#pragma unroll_loop_start
\tfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
\t\thH = normalize(directionalLights[ i ].direction + hV);
\t\thD1 = dot(hT1, hH); hD2 = dot(hT2, hH);
\t\thWrap = clamp(dot(normal, directionalLights[ i ].direction) * 0.6 + 0.4, 0.0, 1.0);
\t\treflectedLight.directSpecular += directionalLights[ i ].color * hWrap * gap * (0.6 + 0.4 * strand) * (0.28 * pow(sqrt(max(0.0, 1.0 - hD1 * hD1)), 90.0) + 0.22 * hTint * pow(sqrt(max(0.0, 1.0 - hD2 * hD2)), 22.0));
\t}
\t#pragma unroll_loop_end
\t#endif`);
  };
  /* a fade's stubble: hair too short to have locks, a matte tone over the skin */
  const stubble = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.85, envMapIntensity: 0.4 });
  hair.customProgramCacheKey = () => 'sn-carmina-hair-locks';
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
  /* under the close-up's hair strips: the hair's own colour and polish as one smooth surface, so where the strips part
     the head reads as more combed hair (no darker patches, no grey streaks of the shell's own locks) */
  const hairBase = new THREE.MeshPhysicalMaterial({ color: C.white, roughness: 0.4, specularIntensity: 0.55, envMapIntensity: 0.18, alphaTest: 0.5, alphaToCoverage: true });
  /* its edge thins into the skin over the cap's baked tip (`hairTip`: 0 at the roots, 1 at the edge), finely broken, as a
     barber's taper does: never a hard rim */
  hairBase.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float hairTip;\nvarying float vTip;\nvarying vec3 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvTip = hairTip; vBP = position;');
    sh.fragmentShader = 'varying float vTip;\nvarying vec3 vBP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
\tfloat grain = fract(sin(dot(floor(vBP * 900.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
\tdiffuseColor.a = 1.0 - smoothstep(0.45, 1.0, vTip + (grain - 0.5) * 0.25);`);
  };
  hairBase.customProgramCacheKey = () => 'sn-carmina-hair-base';
  const all = [cloth, satin, gold, wood, cushion, charger, plate, glass, floor, tulle, hair, stubble, hairBase];
  return { cloth, satin, gold, wood, cushion, charger, plate, glass, floor, shade, blob, tulle, hair, stubble, hairBase, outfit, outfits, all, linen: LINEN };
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
