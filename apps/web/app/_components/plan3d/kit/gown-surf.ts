/**
 * 👗 The fabric's surface on the stage (Carmina B1, prototype `_fabrics.html` round 3: `surfTileSoon`, `surfMat`,
 * `surfLaceSync`, `surfFill`; numbers and tiles in lib/gown/fabric/surf). A tile is drawn only when a fabric needs it,
 * in idle time, never on the tap that picked the fabric (phones stay smooth), and kept for the visit. The level of
 * detail is a define on the cloth's shader, so a far view compiles without the weave code at all.
 */
import * as THREE from 'three';
import { GOWN_SURF, GOWN_SURF_FAM, gownSurfRefl, gownSurfTile, gownSurfWeave, type GownSurfFamId, type GownSurfPixels } from '@/lib/gown/fabric/surf';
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
};

/**
 * The surface for one cloth material (prototype `surfMat`): its weave tile as the normal and roughness map (the shader
 * reads them its own way), the relief and shine variation, and how much of the room it reflects (its card).
 */
export function applyGownSurf(m: THREE.MeshPhysicalMaterial, k: string, U: GownSurfUniforms, o: GownSurfApply): void {
  const fam = gownSurfWeave(k), t = fam ? tileSoon(fam, o.aniso, o.ready) : null;
  if (m.normalMap !== t || m.roughnessMap !== t) { m.normalMap = t; m.roughnessMap = t; m.needsUpdate = true; }
  if (t) { const u = t.userData as { smax: number; n: number; r: number; seq: boolean }; m.normalScale.set(u.smax * u.n, u.r * (u.seq ? -1 : 1)); }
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
