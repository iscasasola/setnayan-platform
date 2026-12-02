/**
 * 👗 The fabric's surface on the stage (Carmina B1, prototype `_fabrics.html` round 3: `surfTileSoon`, `surfMat`,
 * `surfLaceSync`, `surfFill`, `surfAdopt`, `surfAO`, `surfStraps`, `surfLegs`, `surfPhoto`; numbers and tiles in
 * lib/gown/fabric/surf*). A tile is drawn only when a fabric needs it, in idle time, never on the tap that picked the
 * fabric (phones stay smooth), and kept for the visit. The level of detail is a define on the cloth's shader, so a far
 * view compiles without the weave code at all. Part 3: the contact shade, the strap shade and the leg through thin
 * cloth are on; the veil, the illusion tulle, sheer sleeves, the overlay, a sheer cape and accent straps take the same
 * surface; a fabric photo gives its own relief.
 */
import * as THREE from 'three';
import { GOWN_SURF, GOWN_SURF_FAM, gownSurfRefl, gownSurfTile, gownSurfWeave, type GownSurfFamId, type GownSurfPixels } from '@/lib/gown/fabric/surf';
import { GOWN_SURF_FX, GOWN_SURF_LEGS, gownSurfAo, gownSurfSeeK, gownSurfStrapRoots } from '@/lib/gown/fabric/surf-effects';
import { GOWN_SURF_PHOTO_PX, gownSurfPhotoTile } from '@/lib/gown/fabric/surf-photo';
import { gownSurfShader, type GownShaderSource } from '@/lib/gown/fabric/surf-shader';
import { jointP } from '@/lib/gown/body/bones';
import type { GownRig } from '@/lib/gown/body/rig';
import type { GownDress } from '@/lib/gown/dress/build';
import { gownSurfLaceMotif, type GownSurfLaceId } from '@/lib/gown/fabric/surf-lace';
import { gownFeelOf } from '@/lib/gown/fabric/feel';
import { GOWN_SHINE_ROOM } from '@/lib/gown/fabric/shine';

/** The surface shader's uniforms (prototype `SURF.u`), one set a stage. */
export function gownSurfUniforms() {
  return {
    snLvl: { value: 2 }, snS: { value: 1 }, snPxK: { value: 1 }, snFade: { value: new THREE.Vector2(GOWN_SURF.fade[0], GOWN_SURF.fade[1]) },
    snHemiK: { value: GOWN_SURF.hemiK as number }, snEnvD: { value: GOWN_SHINE_ROOM.envK as number }, snAoK: { value: GOWN_SURF.aoK as number },
    snStrap: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 0)) }, snStrapR: { value: 0.02 },
    snSeeK: { value: 0 }, snMotif: { value: null as THREE.Texture | null }, snMotifRep: { value: 0 }, snMotifK: { value: 0 },
    snLegA: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, snLegB: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, snLegR: { value: [1, 1, 1, 1] },
    snCam: { value: new THREE.Vector3() }, snLegTop: { value: 0 },
  };
}
export type GownSurfUniforms = ReturnType<typeof gownSurfUniforms>;

const idle = (f: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(f, { timeout: 400 });
  else window.setTimeout(f, 30);
};

function dataTex(px: Uint8Array, W: number, aniso: number): THREE.DataTexture {
  const t = new THREE.DataTexture(px, W, W, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/** Weave tiles and lace motifs, kept for the visit (a tile is the same for every gown). */
const tiles = new Map<GownSurfFamId, THREE.DataTexture | null>(), motifs = new Map<GownSurfLaceId, THREE.DataTexture | null>(), waiting = new Set<string>();

/** Phones filter less (prototype: 4 on a touch screen or a narrow one, 8 on a computer). */
export const gownSurfAniso = (max: number) => Math.min(typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900) ? 4 : 8, max);

function tileSoon(fam: GownSurfFamId, aniso: number, ready: () => void): THREE.DataTexture | null {
  if (tiles.has(fam)) return tiles.get(fam) ?? null;
  if (waiting.has(fam)) return null;
  waiting.add(fam);
  idle(() => {
    try {
      const p: GownSurfPixels = gownSurfTile(fam), t = dataTex(p.px, p.W, aniso);
      t.repeat.set(p.repeat[0], p.repeat[1]);
      t.offset.set(p.offset[0], p.offset[1]);
      t.userData = { fam, smax: p.smax, n: p.n, r: p.r, seq: p.seq, wmm: p.wmm, hmm: p.hmm };
      tiles.set(fam, t);
    } catch { tiles.set(fam, null); }
    waiting.delete(fam);
    ready();
  });
  return null;
}

function motifSoon(id: GownSurfLaceId, ready: () => void): THREE.DataTexture | null {
  if (motifs.has(id)) return motifs.get(id) ?? null;
  const key = `lace:${id}`;
  if (waiting.has(key)) return null;
  waiting.add(key);
  idle(() => {
    try {
      const p = gownSurfLaceMotif((w) => { const c = document.createElement('canvas'); c.width = c.height = w; return c.getContext('2d', { willReadFrequently: true })!; }, id);
      const t = dataTex(p.px, p.W, 4);
      t.userData = { id, k: p.k, motifs: p.motifs };
      motifs.set(id, t);
    } catch { motifs.set(id, null); }
    waiting.delete(key);
    ready();
  });
  return null;
}

export type GownSurfApply = {
  /** The stage's scene (the fill swap is calibrated in Studio only) and its room light. */
  studio: boolean; sceneEnv: number;
  /** Her picked lace (the lace fabric's motifs), or none: the shoe maker's lace. */
  lace: string;
  aniso: number;
  /** A tile or motif arrived: draw again. */
  ready: () => void;
  /** Her fabric photo's relief, where the photo is printed on this cloth (it wins over the stock weave). */
  photo?: THREE.DataTexture | null;
};

/** The weave tile (or her photo's relief) on one material: the normal and roughness map, relief and shine variation (prototype `surfMat`). */
export function gownSurfMat(m: THREE.MeshPhysicalMaterial, k: string, o: Pick<GownSurfApply, 'aniso' | 'ready' | 'photo'>): GownSurfFamId | null {
  const fam = gownSurfWeave(k), t = o.photo ?? (fam ? tileSoon(fam, o.aniso, o.ready) : null);
  if (m.normalMap !== t || m.roughnessMap !== t) { m.normalMap = t; m.roughnessMap = t; m.needsUpdate = true; }
  if (t) { const u = t.userData as { smax: number; n: number; r: number; seq: boolean }; m.normalScale.set(u.smax * u.n, u.r * (u.seq ? -1 : 1)); }
  return fam;
}

/**
 * The surface for one cloth material (prototype `surfMat`): its weave tile as the normal and roughness map (the shader
 * reads them its own way), the relief and shine variation, and how much of the room it reflects (its card).
 */
export function applyGownSurf(m: THREE.MeshPhysicalMaterial, k: string, U: GownSurfUniforms, o: GownSurfApply): void {
  const fam = gownSurfMat(m, k, o);
  m.envMapIntensity = gownSurfRefl(gownFeelOf(k)) * GOWN_SHINE_ROOM.envK * o.sceneEnv;
  // The lace fabric: her lace's motifs over the net (no lace picked: the shoe maker's, so gown and shoes match).
  if (fam === 'lace') {
    const id = (o.lace && o.lace !== 'none' ? o.lace : 'shoe') as GownSurfLaceId, mt = motifSoon(id, o.ready);
    U.snMotif.value = mt;
    U.snMotifK.value = mt ? (mt.userData as { k: number }).k : 0;
    U.snMotifRep.value = mt ? 100 / GOWN_SURF_FAM.lace.motif : 0;
  } else U.snMotifRep.value = 0;
  // Studio: part of the hemisphere fill becomes the room's even fill (the same for every fabric); the mood scenes keep theirs.
  U.snHemiK.value = o.studio ? GOWN_SURF.hemiK : 1;
  U.snEnvD.value = (o.studio ? GOWN_SURF.envFill : GOWN_SHINE_ROOM.envK) * o.sceneEnv;
}

/** Swap the cloth's build to this level (each compiled once and kept, so a later swap is immediate). */
export function setGownSurfLevel(mats: readonly THREE.Material[], U: GownSurfUniforms, lvl: 0 | 1 | 2): void {
  U.snLvl.value = lvl;
  for (const m of mats) {
    const d = (m.defines ??= {}) as Record<string, number>;
    if (d.SN_BLD !== lvl) { d.SN_BLD = lvl; m.needsUpdate = true; }
  }
}

/**
 * Every other net and sheer on her (prototype `surfAdopt`): the veil, the illusion tulle, sheer sleeves, the overlay, a
 * sheer cape and accent straps take the same weave, gaps and shine as the gown. Their own light is left as it is (no fill
 * swap, no light character), and they carry no rest shape, so the surface rides their drawn position. `slot` names the
 * material's own compiled program (two adopted materials never share one).
 */
export function adoptGownSurf<M extends THREE.Material>(m: M, slot: string, U: GownSurfUniforms, lvl: 0 | 1 | 2): M {
  const ob = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (this: THREE.Material, sh, r) {
    ob.call(this, sh, r);
    sh.vertexShader = 'varying vec3 vSnPo;\nvarying vec3 vSnNo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSnPo = position; vSnNo = normal;');
    sh.fragmentShader = 'varying vec3 vSnPo;\nvarying vec3 vSnNo;\n' + sh.fragmentShader;
    gownSurfShader(sh as unknown as GownShaderSource, 'vSnPo', 'vSnNo', {}, U as unknown as GownShaderSource['uniforms']);
  };
  m.customProgramCacheKey = () => `${key}|surf|${slot}`;
  m.defines = { ...(m.defines ?? {}), SN_BLD: lvl };
  m.needsUpdate = true;
  return m;
}

/** The contact shade's input on the dress grid (prototype `surfAO`, on a rebuild only): one number a vertex, from its rest shape. */
export function gownSurfAoOn(D: GownDress): void {
  const g = D.geo, rest = g?.attributes.rest as THREE.BufferAttribute | undefined;
  if (!g || !rest || !D.rows) return;
  const n = rest.count, N = n / D.rows;
  let a = g.attributes.snAO as THREE.BufferAttribute | undefined;
  if (!a || a.count !== n) { a = new THREE.BufferAttribute(new Float32Array(n), 1); g.setAttribute('snAO', a); }
  gownSurfAo(rest.array, D.cz, D.rows, N, a.array as Float32Array);
  a.needsUpdate = true;
}

/** The strap shade (prototype `surfStraps`): both ends of each strap laid on her, or none. `S` is her scale (m a model unit). */
export function gownSurfStrapsOn(U: GownSurfUniforms, paths: ReadonlyArray<ReadonlyArray<ArrayLike<number>>>, S: number): void {
  const roots = gownSurfStrapRoots(paths), V = U.snStrap.value;
  for (let k = 0; k < 4; k++) { const r = roots[k]; if (r) V[k]!.set(r[0], r[1], r[2], r[3]); else V[k]!.set(0, -99, 0, 0); }
  U.snStrapR.value = GOWN_SURF_FX.strap.cm / 100 / S;
}

/** Her leg through thin cloth (prototype `surfLegs`): the strength from the skirt's card, her legs from the posed joints. */
export function gownSurfLegsOn(U: GownSurfUniforms, rig: GownRig | null, k: number): void {
  U.snSeeK.value = rig ? k : 0;
  if (!rig || !k) return;
  const v = new THREE.Vector3(), cm = 0.01 / rig.P.S;
  let top = -Infinity;
  GOWN_SURF_LEGS.forEach(([a, b, r], i) => { U.snLegA.value[i]!.copy(jointP(rig, a, v)); U.snLegB.value[i]!.copy(jointP(rig, b, v)); U.snLegR.value[i] = r * cm; top = Math.max(top, U.snLegA.value[i]!.y + 1.15 * r * cm, U.snLegB.value[i]!.y + 1.15 * r * cm); });
  U.snLegTop.value = top;   // the highest point a leg's shadow can reach (the shader's reach is 1.15 radii)
}

/** The camera in the cloth's own units, once a frame (the leg seen through thin cloth reads it). */
export function gownSurfCamOn(U: GownSurfUniforms, cloth: THREE.Object3D, camera: THREE.Camera): void {
  if (U.snSeeK.value > 0) { cloth.updateWorldMatrix(true, false); cloth.worldToLocal(U.snCam.value.copy(camera.position)); }
}
export { gownSurfSeeK };

/** A fabric photo for the stage: its square tile (any size, drawn to 512 px) and its true size (cm). */
export type GownSurfPhotoIn = { tile: CanvasImageSource & { width: number; height: number }; wcm: number; hcm: number };
const photos = new WeakMap<object, { key: string; tex: THREE.DataTexture | null }>();

/** Her photo's relief tile (prototype `surfPhotoTile`), drawn in idle time and kept while the same photo stays; null until it arrives. */
export function gownSurfPhotoSoon(p: GownSurfPhotoIn, fam: GownSurfFamId | null, aniso: number, ready: () => void): THREE.DataTexture | null {
  const key = `${p.wcm}|${p.hcm}|${fam ?? ''}`, got = photos.get(p.tile);
  if (got && got.key === key) return got.tex;
  if (waiting.has(`photo:${key}`)) return null;
  waiting.add(`photo:${key}`);
  idle(() => {
    let tex: THREE.DataTexture | null = null;
    try {
      const W = GOWN_SURF_PHOTO_PX, c = document.createElement('canvas');
      c.width = c.height = W;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (g) {
        g.drawImage(p.tile, 0, 0, W, W);
        const t = gownSurfPhotoTile(g.getImageData(0, 0, W, W).data, W, p.wcm, p.hcm, fam);
        tex = dataTex(t.px, t.W, aniso);
        tex.repeat.set(t.repeat[0], t.repeat[1]);
        tex.offset.set(0, 0);
        tex.userData = { fam: 'photo', smax: t.smax, n: t.n, r: t.r, seq: false, wmm: t.wmm, hmm: t.hmm };
      }
    } catch { tex = null; }
    photos.get(p.tile)?.tex?.dispose();
    photos.set(p.tile, { key, tex });
    waiting.delete(`photo:${key}`);
    ready();
  });
  return null;
}
