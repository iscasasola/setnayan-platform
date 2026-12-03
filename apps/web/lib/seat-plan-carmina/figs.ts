/**
 * 🪑👗 seat-plan-carmina/figs — the guest figure: the gown maker's mannequin, made simple, seated, in a prebuilt outfit
 * (approved drawing v8, 3 Dec). The figures are BAKED, not built here: `public/seat-plan/carmina-figs.json` is the
 * drawing's own `FIGS` (bake: specs `prototypes/carmina_seat_plan_3d_2026-12-02/bake/`, from the gown maker's
 * mannequin `prototypes/gown_maker_2026-11-27/mannequin/{female,male}.json`): the body at the gown maker's default
 * proportions, posed seated on the chiavari, cut to ~2,300 triangles; each outfit one mesh of ~2,600 triangles whose
 * every vertex carries a colour ZONE (skin · main · accent · shirt · fixed · shoes); hair caps baked from each head's
 * own skull. Fetched once, when the 3D room first opens — never in a shared bundle.
 *
 * `buildCarminaCrowd` turns every seat's look into ONE instanced mesh per (piece, material): one per outfit worn, one
 * per hair piece. So 100 guests stay a few dozen draws, whatever they picked.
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
import type { CarminaMaterials } from './materials';

/** Served from apps/web/public/seat-plan/ (one fetch, cached by the browser). */
export const CARMINA_FIGS_URL = '/seat-plan/carmina-figs.json';

type B64 = string;
type FigSrc = {
  p: B64;
  r: Record<string, B64>;
  lm: Record<string, unknown>;
  outfits: Record<string, { p: B64; z: B64; i: B64; rough: number; emb: boolean; f1: string; shoe: string }>;
  hairCap: Record<string, { p: B64; i: B64; t?: B64 }>;
  /** The head's measured proportion, seated (bake: crown, chin, one thirds unit U, temple width W, skull centre depth). */
  prop?: CarminaHeadProp;
};
export type CarminaHeadProp = { top: number; chin: number; U: number; W: number; zc: number };
export type CarminaFigsJson = { female: FigSrc; male: FigSrc };

const V3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const at = (x: number, y: number, z: number, s: readonly number[] = [1, 1, 1], rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V3(s));
const ball = (x: number, y: number, z: number, r: number, s: readonly number[] = [1, 1, 1]) => at(x, y, z, [r * s[0]!, r * s[1]!, r * s[2]!]);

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
    for (const [shape, hcap] of Object.entries(src.hairCap)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions(hcap.p), 3));
      g.setIndex(new THREE.BufferAttribute(b64(hcap.i, Uint16Array), 1));
      /* roots 0 → edge 1: where the hair shader tapers each lock's end */
      if (hcap.t) g.setAttribute('hairTip', new THREE.BufferAttribute(b64(hcap.t, Uint8Array), 1, true));
      g.computeVertexNormals();
      geo.set(`hcap.${f}.${shape}`, g);
    }
  }
  /* the hair shapes worn over a cap, and the bride's short veil (drawing `GEO`) */
  geo.set('ball', new THREE.SphereGeometry(1, 12, 8));
  geo.set('drape', new THREE.CapsuleGeometry(0.15, 0.18, 4, 12));
  geo.set('torus', new THREE.TorusGeometry(0.15, 0.024, 6, 20));
  const pony = new THREE.CapsuleGeometry(0.042, 0.26, 4, 10);
  pony.rotateX(-0.1);
  pony.translate(0, 1.23, -0.19);
  geo.set('pony', pony);
  geo.set('veil', new THREE.LatheGeometry(([[0.05, 0], [0.15, -0.04], [0.22, -0.14], [0.24, -0.28], [0.25, -0.38]] as Array<[number, number]>).map(([x, y]) => new THREE.Vector2(x, y)), 14, Math.PI / 2, Math.PI));
  return { geo, marks, outfitSrc, tris, prop };
}

let loading: Promise<CarminaFigs> | null = null;
/** Fetch and decode the baked figures once per page. A failed fetch rejects (the room says so; it never draws blank people). */
export function loadCarminaFigs(): Promise<CarminaFigs> {
  if (!loading) {
    loading = fetch(CARMINA_FIGS_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`figures: ${r.status}`);
        return r.json() as Promise<CarminaFigsJson>;
      })
      .then(decodeCarminaFigs)
      .catch((e: unknown) => {
        loading = null;
        throw e instanceof Error ? e : new Error(String(e));
      });
  }
  return loading;
}

/* ── hair: shapes on a cap baked from the skull (drawing `HAIR_STYLES`) ── */
type HairPiece = readonly ['HCAP', string] | readonly [string, THREE.Matrix4 | null];
const CAP = ['HCAP', 'short'] as const, BOB = ['HCAP', 'bob'] as const, LONG = ['HCAP', 'long'] as const;
const HAIR_STYLES: Readonly<Record<string, readonly HairPiece[]>> = {
  'Low bun': [CAP, ['ball', ball(0, 1.25, -0.165, 1, [0.072, 0.062, 0.06])]],
  /* the hairdresser's golden point: where the line from the chin through the top of the ear meets the crown */
  'High bun': [CAP, ['ball', ball(0, 1.455, -0.084, 0.074)]],
  Ponytail: [CAP, ['ball', ball(0, 1.37, -0.165, 0.045)], ['pony', null]],
  'Long straight': [LONG, ['drape', at(0, 1.12, -0.07, [1.05, 1, 0.34])]],
  'Long waves': [LONG, ['drape', at(0, 1.11, -0.065, [1.25, 1.04, 0.4])]],
  Bob: [BOB],
  'Braided crown': [CAP, ['torus', at(0, 1.4, -0.02, [1, 1, 1], Math.PI / 2 - 0.35)]],
  Pixie: [CAP, ['ball', at(-0.05, 1.45, 0.06, [0.08, 0.035, 0.07])]],
  Pigtails: [CAP, ['ball', ball(-0.17, 1.25, -0.06, 0.055)], ['ball', ball(0.17, 1.25, -0.06, 0.055)]],
  'Short crop': [CAP],
  /* the part at the golden section of the half-width (0.382 of it from the centre) */
  'Side part': [CAP, ['ball', at(-0.058, 1.455, 0.045, [0.1, 0.04, 0.1], 0, 0.25)]],
  'Slick back': [CAP, ['ball', ball(0, 1.4, -0.08, 1, [0.12, 0.06, 0.12])]],
  Buzz: [CAP],
  'Curly top': [CAP, ...[0, 1, 2, 3, 4, 5].map((i) => ['ball', ball(Math.cos(i * 1.05) * 0.075, 1.45, -0.02 + Math.sin(i * 1.05) * 0.07, 0.045)] as const)],
  Waves: [CAP, ['ball', ball(0, 1.44, 0.01, 1, [0.15, 0.055, 0.15])]],
  'Man bun': [CAP, ['ball', ball(0, 1.44, -0.12, 0.05)]],
  /* modern cuts, each baked from the skull */
  'Sleek low bun': [['HCAP', 'sleek'], ['ball', ball(0, 1.215, -0.16, 1, [0.06, 0.05, 0.05])]],
  'Wolf cut': [['HCAP', 'shag']],
  'Long layers': [['HCAP', 'layers'], ['drape', at(0, 1.11, -0.065, [1.2, 1.0, 0.4])]],
  'Textured crop': [['HCAP', 'crop']],
  'Undercut fade': [['HCAP', 'top'], ['HCAP', 'fade']],
  /* the bridesmaids' and flower girl's half-up: long hair down, the top drawn back to a small knot at the crown */
  'Half-up': [LONG, ['drape', at(0, 1.12, -0.07, [1.05, 1, 0.34])], ['ball', ball(0, 1.4, -0.135, 1, [0.05, 0.042, 0.04])]],
  /* the men's modern cuts (owner's references, 3 Dec), each baked from the skull, each with its own fringe */
  'Curtain flow': [['HCAP', 'flow'], ['HCAP', 'curt2']],
  'Layered curtains': [['HCAP', 'lcurt'], ['HCAP', 'curt2']],
  'French crop': [['HCAP', 'frcrop'], ['HCAP', 'fade'], ['HCAP', 'frfr']],
  'Soft lifted fringe': [['HCAP', 'lifted'], ['HCAP', 'liftfr']],
};
/** Every hair style a role can pick has a shape here (held by the test). */
export const CARMINA_HAIR_STYLE_NAMES = Object.keys(HAIR_STYLES);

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

/** One look → its pieces: the outfit (one mesh, three colours), the bride's veil, the bangs, the hair. */
export function lookPieces(look: SeatLook, figs: Pick<CarminaFigs, 'marks'>): CarminaPiece[] {
  const R = SEAT_ROLES[look.role], o = R.outfits.find((x) => x.key === look.outfit) ?? R.outfits[0]!;
  const skin = seatSkinHex(look.skin), f = R.fig, m = figs.marks[f], out: CarminaPiece[] = [], id = `o.${f}.${o.key}`;
  out.push([id, id, I4, o.guestTie ? { s: skin, a: SEAT_GUEST_SUIT_BLACK, t: look.colour } : { s: skin, a: look.colour, t: deeper(look.colour) }]);
  if (o.veil) out.push(['veil', 'tulle', new THREE.Matrix4().multiplyMatrices(m.headXf, VEIL_M), SEAT_VEIL]);
  const hairCol = look.skin ? SEAT_HAIR_DARK : SEAT_HAIR_MANNEQUIN;
  const bang = bangsOf(look.role).find(([n]) => n === look.bangs)?.[1] ?? null;
  const set: readonly string[] = SEAT_HAIRS[hairSetOf(look.role)];
  const name = set.includes(look.hair) ? look.hair : set[0]!, style = HAIR_STYLES[name]!;
  /* a cut with its own fringe wears that one, never a second fringe from the bangs pick */
  if (bang && !SEAT_HAIR_OWN_FRINGE.includes(name)) out.push([`hcap.${f}.${bang}`, 'hair', I4, hairCol]);
  for (const [g, hm] of style) {
    if (g === 'HCAP') {
      const cap = hm as string;
      /* a fade: the skin shows through the stubble */
      out.push([`hcap.${f}.${cap}`, cap === 'fade' ? 'stubble' : 'hair', I4, cap === 'fade' ? `#${new THREE.Color(hairCol).lerp(new THREE.Color(skin), 0.35).getHexString()}` : hairCol]);
    } else out.push([g, 'hair', new THREE.Matrix4().multiplyMatrices(m.headXf, (hm as THREE.Matrix4 | null) ?? I4), hairCol]);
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
  /** a look's pieces, reshaped (the look sheet's close-up wears its hair as strips over a darker shell) */
  reshape?: (look: SeatLook, pieces: CarminaPiece[]) => CarminaPiece[],
): THREE.Group {
  const buckets = new Map<string, { g: string; mk: string; ms: THREE.Matrix4[]; cs: Array<string | Tints> }>();
  looks.forEach((look, i) => {
    if (!look || !seats[i]) return;
    const child = SEAT_ROLES[look.role].child;
    for (const [g, mk, m, c] of reshape ? reshape(look, lookPieces(look, figs)) : lookPieces(look, figs)) {
      if (!figs.geo.has(g)) continue;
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
    const src = figs.geo.get(b.g)!;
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
    const mat = b.mk === 'hair' ? mats.hair : b.mk === 'stubble' ? mats.stubble : b.mk === 'hairBase' ? mats.hairBase : b.mk === 'tulle' ? mats.tulle : mats.outfit(b.mk, figs.outfitSrc.get(b.mk)!);
    const im = new THREE.InstancedMesh(geo, mat, b.ms.length);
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
