/**
 * 🪑👗 seat-plan-carmina/figs — the guest figure: the gown maker's mannequin, made simple, seated, in a prebuilt outfit
 * (approved drawing v8, 3 Dec). The figures are BAKED, not built here: `public/seat-plan/carmina-figs.json` is the
 * drawing's own `FIGS` (bake: specs `prototypes/carmina_seat_plan_3d_2026-12-02/bake/`, from the gown maker's
 * mannequin `prototypes/gown_maker_2026-11-27/mannequin/{female,male}.json`): the body at the gown maker's default
 * proportions, posed seated on the chiavari, cut to ~2,300 triangles; each outfit one mesh of ~2,600 triangles whose
 * every vertex carries a colour ZONE (skin · main · accent · shirt · fixed · shoes); each head's measured proportion.
 * Fetched once, when the 3D room first opens — never in a shared bundle — with the hair set (`loadCarminaHairSet`).
 *
 * HAIR is sculpted on the figure's own head (`hair-sculpt.ts`, Fable's drawing, 3 Dec): each cut once per page, in the
 * room's light version or the look sheet's close-up, the same for every guest who wears it.
 *
 * `buildCarminaCrowd` turns every seat's look into ONE instanced mesh per (piece, material): one per outfit worn, one
 * per cut (and its fade). So 100 guests stay a few dozen draws, whatever they picked.
 */
import * as THREE from 'three';
import {
  SEAT_GUEST_SUIT_BLACK,
  SEAT_HAIR_DARK,
  SEAT_HAIR_MANNEQUIN,
  SEAT_HAIRS,
  SEAT_HAIR_OWN_FRINGE,
  SEAT_ROLES,
  SEAT_VEIL,
  bangsOf,
  hairSetOf,
  seatSkinHex,
  type SeatLook,
} from '@/lib/seat-plan-look';
import { loadCarminaHairSet, type CarminaHairSet, type CarminaMaterials } from './materials';
import { HAIR_SCULPT_CUTS, makeHairHead, sculptHair, type HairBangs, type HairHead, type SculptedHair } from './hair-sculpt';

/** Served from apps/web/public/seat-plan/ (one fetch, cached by the browser). */
export const CARMINA_FIGS_URL = '/seat-plan/carmina-figs.json';

type B64 = string;
type FigSrc = {
  p: B64;
  r: Record<string, B64>;
  lm: Record<string, unknown>;
  outfits: Record<string, { p: B64; z: B64; i: B64; rough: number; emb: boolean; f1: string; shoe: string }>;
  /** The old baked hair caps (retired 3 Dec: the hair is sculpted); still in the file, never read. */
  hairCap?: Record<string, { p: B64; i: B64; t?: B64 }>;
  /** The head's measured proportion, seated (bake: crown, chin, one thirds unit U, temple width W, skull centre depth). */
  prop?: CarminaHeadProp;
};
export type CarminaHeadProp = { top: number; chin: number; U: number; W: number; zc: number };
export type CarminaFigsJson = { female: FigSrc; male: FigSrc };

const V3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const at = (x: number, y: number, z: number, s: readonly number[] = [1, 1, 1], rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V3(s));

function bytes(s: string): Uint8Array {
  if (typeof atob === 'function') {
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  return new Uint8Array(Buffer.from(s, 'base64'));
}
const b64 = <T>(s: string, T: new (buf: ArrayBuffer) => T): T => new T(bytes(s).slice().buffer as ArrayBuffer);
const positions = (s: string) => {
  const q = b64(s, Int16Array), pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = q[i]! / 10000;
  return pos;
};

/** The pieces in place on a head: the lean and the skull the hair was drawn round. */
type FigMarks = { headXf: THREE.Matrix4 };

export type CarminaFigs = {
  geo: Map<string, THREE.BufferGeometry>;
  marks: Record<'female' | 'male', FigMarks>;
  outfitSrc: Map<string, { rough: number; emb: boolean; f1: string; shoe: string }>;
  /** Triangles in each outfit mesh (for the speed report). */
  tris: Map<string, number>;
  /** Each figure's measured head (null in a file baked before it was measured). */
  prop: Record<'female' | 'male', CarminaHeadProp | null>;
  /** The hair set (loaded with the figures in the browser; null where nothing draws, as in a test). */
  hairSet: CarminaHairSet | null;
};

/** Decode the baked file into geometries (once per page). */
export function decodeCarminaFigs(json: CarminaFigsJson): CarminaFigs {
  const geo = new Map<string, THREE.BufferGeometry>(), outfitSrc = new Map<string, { rough: number; emb: boolean; f1: string; shoe: string }>(), tris = new Map<string, number>();
  const marks = {} as Record<'female' | 'male', FigMarks>;
  const prop = { female: json.female.prop ?? null, male: json.male.prop ?? null };
  for (const f of ['female', 'male'] as const) {
    const src = json[f];
    const hd = src.lm.head as { max: number[]; min: number[] };
    /* the skull's centre: below the crown, behind the face; hair and veil were drawn round a 16 cm ball at (0, 1.31, 0) */
    const hc = [0, hd.max[1]! - 0.1, hd.min[2]! + 0.085], lean = 0.16;
    marks[f] = {
      headXf: new THREE.Matrix4()
        .compose(V3(hc), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, 0)), V3([0.078 / 0.168, 0.1 / 0.168, 0.092 / 0.168]))
        .multiply(new THREE.Matrix4().makeTranslation(0, -1.31, 0)),
    };
    for (const [k, o] of Object.entries(src.outfits)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions(o.p), 3));
      g.setAttribute('zone', new THREE.BufferAttribute(Float32Array.from(b64(o.z, Uint8Array)), 1));
      g.setIndex(new THREE.BufferAttribute(b64(o.i, Uint16Array), 1));
      g.computeVertexNormals();
      const id = `o.${f}.${k}`;
      geo.set(id, g);
      outfitSrc.set(id, { rough: o.rough, emb: o.emb, f1: o.f1, shoe: o.shoe });
      tris.set(id, g.index!.count / 3);
    }
  }
  /* the bride's short veil (drawing `GEO`) */
  geo.set('veil', new THREE.LatheGeometry(([[0.05, 0], [0.15, -0.04], [0.22, -0.14], [0.24, -0.28], [0.25, -0.38]] as Array<[number, number]>).map(([x, y]) => new THREE.Vector2(x, y)), 14, Math.PI / 2, Math.PI));
  return { geo, marks, outfitSrc, tris, prop, hairSet: null };
}

let loading: Promise<CarminaFigs> | null = null;
/** Fetch and decode the baked figures, with the hair set, once per page. A failed fetch rejects (the room says so; it
    never draws blank or bald people). */
export function loadCarminaFigs(): Promise<CarminaFigs> {
  if (!loading) {
    loading = Promise.all([
      fetch(CARMINA_FIGS_URL).then((r) => {
        if (!r.ok) throw new Error(`figures: ${r.status}`);
        return r.json() as Promise<CarminaFigsJson>;
      }),
      loadCarminaHairSet(1024),
    ])
      .then(([json, hairSet]) => ({ ...decodeCarminaFigs(json), hairSet }))
      .catch((e: unknown) => {
        loading = null;
        throw e instanceof Error ? e : new Error(String(e));
      });
  }
  return loading;
}

/* ── hair: sculpted on the figure's own head (hair-sculpt.ts), once per cut per page ── */
/** Every hair style a role can pick has a sculpt (held by the test). */
export const CARMINA_HAIR_STYLE_NAMES = Object.keys(HAIR_SCULPT_CUTS);

type HairCache = { heads: Partial<Record<'female' | 'male', HairHead | null>>; cuts: Map<string, SculptedHair | null> };
const hairCache = new WeakMap<object, HairCache>();
const BODY_OF = { female: 'o.female.sheath_gown', male: 'o.male.suit' } as const;
const hairKey = (fig: 'female' | 'male', name: string, bang: HairBangs, close: boolean) => `${fig}|${name}|${bang}|${close ? 'close' : 'room'}`;
function cacheOf(figs: Pick<CarminaFigs, 'geo' | 'prop'>): HairCache {
  let c = hairCache.get(figs);
  if (!c) hairCache.set(figs, (c = { heads: {}, cuts: new Map() }));
  return c;
}
/** The head a figure's hair is sculpted on: its own skin, measured once. Null without the measured proportion. */
function hairHeadOf(figs: Pick<CarminaFigs, 'geo' | 'prop'>, fig: 'female' | 'male'): HairHead | null {
  const c = cacheOf(figs);
  if (c.heads[fig] === undefined) {
    const g = figs.geo.get(BODY_OF[fig]), P = figs.prop[fig];
    c.heads[fig] = g && P && g.index ? makeHairHead({ position: g.getAttribute('position').array, index: g.index.array, zone: g.getAttribute('zone').array }, P, fig) : null;
  }
  return c.heads[fig]!;
}
/** A cut sculpted on a figure: the look sheet's close-up, or the room's light version. Same every time (cached). */
export function carminaHair(figs: Pick<CarminaFigs, 'geo' | 'prop'>, fig: 'female' | 'male', name: string, bang: HairBangs, close: boolean): SculptedHair | null {
  const c = cacheOf(figs), k = hairKey(fig, name, bang, close);
  if (!c.cuts.has(k)) {
    const H = hairHeadOf(figs, fig);
    c.cuts.set(k, H ? sculptHair(H, name, bang, !close) : null);
  }
  return c.cuts.get(k)!;
}
/** The cut and fringe a look wears: a cut with its own fringe never takes a second one from the bangs pick. */
export function lookHair(look: SeatLook): { fig: 'female' | 'male'; name: string; bang: HairBangs } {
  const set: readonly string[] = SEAT_HAIRS[hairSetOf(look.role)];
  const name = set.includes(look.hair) ? look.hair : set[0]!;
  const picked = (bangsOf(look.role).find(([n]) => n === look.bangs)?.[1] ?? 'none') as HairBangs;
  return { fig: SEAT_ROLES[look.role].fig, name, bang: SEAT_HAIR_OWN_FRINGE.includes(name) ? 'none' : picked };
}
/** Whether a look's hair is sculpted already (the look sheet sculpts the close-up after the first frame, never before it). */
export function carminaHairReady(figs: Pick<CarminaFigs, 'geo' | 'prop'>, look: SeatLook, close: boolean): boolean {
  const h = lookHair(look);
  return cacheOf(figs).cuts.has(hairKey(h.fig, h.name, h.bang, close));
}

const VEIL_M = at(0, 1.47, -0.02);
/** Children sit on the same chair, smaller: scaled about where they meet the cushion (their feet hang, as a child's do). */
const CHILD = new THREE.Matrix4().makeTranslation(0, 0.515, -0.1).multiply(new THREE.Matrix4().makeScale(0.68, 0.68, 0.68)).multiply(new THREE.Matrix4().makeTranslation(0, -0.515, 0.1));
const I4 = new THREE.Matrix4();

/** The accent zone: the main colour, deeper. */
function deeper(hex: string): string {
  const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  return `#${c.setHSL(h.h, Math.min(1, h.s * 1.1), h.l * 0.62).getHexString()}`;
}

type Tints = { s: string; a: string; t: string };
/** [geometry key, material key, local matrix, colour (one hex, or the outfit's three zone tints)]. */
export type CarminaPiece = [string, string, THREE.Matrix4, string | Tints];

/** One look → its pieces: the outfit (one mesh, three colours), the bride's veil, the hair (its sheets in the cut's
    finish, and its blended fade). A hair piece's key is `hair|…` / `hairfade|…`; the crowd sculpts it when first worn. */
export function lookPieces(look: SeatLook, figs: Pick<CarminaFigs, 'marks'>, close = false): CarminaPiece[] {
  const R = SEAT_ROLES[look.role], o = R.outfits.find((x) => x.key === look.outfit) ?? R.outfits[0]!;
  const skin = seatSkinHex(look.skin), f = R.fig, m = figs.marks[f], out: CarminaPiece[] = [], id = `o.${f}.${o.key}`;
  out.push([id, id, I4, o.guestTie ? { s: skin, a: SEAT_GUEST_SUIT_BLACK, t: look.colour } : { s: skin, a: look.colour, t: deeper(look.colour) }]);
  if (o.veil) out.push(['veil', 'tulle', new THREE.Matrix4().multiplyMatrices(m.headXf, VEIL_M), SEAT_VEIL]);
  const hairCol = look.skin ? SEAT_HAIR_DARK : SEAT_HAIR_MANNEQUIN;
  const h = lookHair(look), k = hairKey(h.fig, h.name, h.bang, close), cut = HAIR_SCULPT_CUTS[h.name];
  if (cut) {
    out.push([`hair|${k}`, `hair:${cut.finish}`, I4, hairCol]);
    out.push([`hairfade|${k}`, 'hairFade', I4, hairCol]);
  }
  return out;
}

const _col = new THREE.Color();
/**
 * Every seat's look → one instanced mesh per (piece, material). `seats` are the drawing-frame chair matrices (back at
 * local −z); a null look is an empty chair. The returned group owns its geometry clones (dispose with
 * `disposeCarminaCrowd`), never the shared decoded geometry or the materials.
 */
/** Where a look's pieces sit on its chair: a child's figure is the same, smaller. */
export const carminaLookFrame = (look: SeatLook): THREE.Matrix4 => (SEAT_ROLES[look.role].child ? CHILD.clone() : new THREE.Matrix4());

export function buildCarminaCrowd(
  seats: readonly THREE.Matrix4[],
  looks: ReadonlyArray<SeatLook | null>,
  figs: CarminaFigs,
  mats: CarminaMaterials,
  /** the look sheet's close-up (its hair sculpted in full); the room draws the light version */
  opts: { close?: boolean } = {},
): THREE.Group {
  const close = Boolean(opts.close);
  /* a piece's shape: an outfit or the veil from the file; hair sculpted when first worn (and only with the hair set) */
  const geoOf = (g: string): THREE.BufferGeometry | null => {
    const hair = g.startsWith('hair|') ? 'geo' : g.startsWith('hairfade|') ? 'fade' : null;
    if (!hair) return figs.geo.get(g) ?? null;
    if (!figs.hairSet) return null;
    const [fig, name, bang] = g.slice(g.indexOf('|') + 1).split('|') as ['female' | 'male', string, HairBangs];
    return carminaHair(figs, fig, name, bang, close)?.[hair] ?? null;
  };
  if (figs.hairSet) mats.bindHair(figs.hairSet);
  const buckets = new Map<string, { g: string; mk: string; ms: THREE.Matrix4[]; cs: Array<string | Tints> }>();
  looks.forEach((look, i) => {
    if (!look || !seats[i]) return;
    const child = SEAT_ROLES[look.role].child;
    for (const [g, mk, m, c] of lookPieces(look, figs, close)) {
      if (!geoOf(g)) continue;
      const key = `${g}|${mk}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { g, mk, ms: [], cs: [] }));
      const local = child ? new THREE.Matrix4().multiplyMatrices(CHILD, m) : m;
      b.ms.push(new THREE.Matrix4().multiplyMatrices(seats[i]!, local));
      b.cs.push(c);
    }
  });
  const grp = new THREE.Group();
  grp.name = 'carmina-crowd';
  for (const b of buckets.values()) {
    const src = geoOf(b.g)!;
    const tinted = typeof b.cs[0] === 'object';
    const geo = new THREE.BufferGeometry();
    geo.setIndex(src.index);
    for (const [k, a] of Object.entries(src.attributes)) geo.setAttribute(k, a);
    if (tinted) {
      /* this mesh's own per-guest colours, on the shared outfit shape */
      for (const [k, f] of [['iSkin', 's'], ['iA', 'a'], ['iT', 't']] as const) {
        const arr = new Float32Array(b.cs.length * 3);
        b.cs.forEach((c, j) => _col.set((c as Tints)[f]).toArray(arr, j * 3));
        geo.setAttribute(k, new THREE.InstancedBufferAttribute(arr, 3));
      }
    }
    const fin = b.mk.startsWith('hair:') ? (b.mk.slice(5) as keyof CarminaMaterials['hairFinish']) : null;
    const mat = fin ? mats.hairFinish[fin] : b.mk === 'hairFade' ? mats.hairFade : b.mk === 'tulle' ? mats.tulle : mats.outfit(b.mk, figs.outfitSrc.get(b.mk)!);
    const im = new THREE.InstancedMesh(geo, mat, b.ms.length);
    /* a fade and its baby hairs blend over the skin and the hair: drawn after them */
    if (b.mk === 'hairFade') im.renderOrder = 2;
    b.ms.forEach((m, j) => {
      im.setMatrixAt(j, m);
      if (!tinted) im.setColorAt(j, _col.set(b.cs[j] as string));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    grp.add(im);
  }
  return grp;
}

/**
 * Free a crowd's instance buffers. Its geometries are NOT disposed: they share the decoded shapes' attributes, and
 * three.js frees every attribute of a disposed geometry (it would blank every other guest wearing that outfit).
 */
export function disposeCarminaCrowd(grp: THREE.Group): void {
  for (const c of grp.children) if (c instanceof THREE.InstancedMesh) c.dispose();
}
