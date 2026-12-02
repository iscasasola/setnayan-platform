/**
 * 👗 gown/fabric/surf — each fabric's own surface up close (Carmina B1, prototype `_fabrics.html` round 3, specs PR #11,
 * `SURF`, `surfGen`, `surfTexFrom`, `surfLvlStep`). One small seamless tile per weave family, drawn once in code from the
 * real construction at real scale (no photos, no downloads): red/green = how the surface tilts, blue = how its shine
 * varies, alpha = thread or gap (the sheers) or the cavity shade (the opaque cloths). The stage draws a tile only when a
 * fabric needs it, in idle time, and keeps it. Pure numbers here; the stage turns the pixels into a texture.
 *
 * Levels of detail (the cake's method), picked each frame from how much cloth one screen pixel covers:
 * 2 · the close-up (the Fabric step's weave view, or under ~0.45 mm a pixel): the full surface.
 * 1 · the usual nearest view (~0.45 to 1.1 mm a pixel): one projection and one plain look-up.
 * 0 · half-body and full-body: no weave tile at all (the light per fabric, the lace motifs and the sequin sparks stay).
 * 🔒 lib/gown/fabric/surf.test.ts
 */
import type { GownStockFabric } from '../../gown-config';
import type { GownFeelCard } from './feel';

type Run = { share: number; len: readonly [number, number]; thick: readonly [number, number] };
/** One card per construction (prototype comments kept in `src`): ends / picks per cm, nE × nP threads a tile. */
export type GownSurfFam = {
  src: string;
  m?: 'satin8' | 'plain' | 'twill22';
  k?: 'net' | 'pile' | 'knit' | 'sequin';
  rot?: 1;
  ends?: number; picks?: number; nE: number; nP: number;
  hW?: number; hF?: number; wW?: number; wF?: number;
  slubF?: Run; slubW?: Run; twist?: number; wander?: number; lay?: number;
  crinkle?: { amp: number; cells: readonly [number, number] };
  /** Net cell (mm). */
  a?: number;
  /** Sequin disc (mm). */
  d?: number;
  /** Relief (1 = the real slope) and shine variation. */
  n: number; r: number;
  cav?: number; see?: 1; seq?: 1;
  /** Lace: the motif repeat (cm). */
  motif?: number;
};

export const GOWN_SURF_FAM = {
  satin: { src: '8-harness warp satin (move 3), bridal polyester satin ~130 ends × 44 picks/cm; each end floats over 7 picks (~1.6 mm)', m: 'satin8', ends: 130, picks: 44, nE: 128, nP: 64, hW: 0.024, hF: 0.014, wW: 0.5, wF: 0.48, n: 1.6, r: 0.14, cav: 0.12 },
  duchess: { src: '8-harness satin, duchess ~180 ends × 52 picks/cm: more, finer ends, a softer, deeper lustre; floats over 7 picks (~1.35 mm)', m: 'satin8', ends: 180, picks: 52, nE: 128, nP: 64, hW: 0.018, hF: 0.01, wW: 0.5, wF: 0.48, n: 1.8, r: 0.12, cav: 0.25 },
  bias_satin: { src: 'the 8-harness satin (~130 × 33 /cm) turned 45°: bias cut, the floats run on the diagonal', m: 'satin8', rot: 1, ends: 130, picks: (130 * 16) / 64, nE: 64, nP: 16, hW: 0.024, hF: 0.014, wW: 0.5, wF: 0.48, n: 1.6, r: 0.14, cav: 0.12 },
  taffeta: { src: 'plain weave, silk taffeta ~110 ends × 38 picks/cm; weft ~2× the warp: a fine crosswise rib (0.26 mm); picks vary ±6 % (reeled silk)', m: 'plain', ends: 110, picks: 38, nE: 128, nP: 32, hW: 0.012, hF: 0.03, wW: 0.42, wF: 0.5, slubF: { share: 1, len: [0.5, 3], thick: [0.94, 1.06] }, n: 0.7, r: 0.05, cav: 0.3 },
  mikado: { src: 'twill mikado: smooth, heavy, firm cloth of twisted (plied) yarns in a fine 2/2 twill, ~60 ends × 44 picks/cm; a quiet sheen and a fine grain; the weft of silk mikado is a little slubbed (Carmina round 3: thick and thin runs across the cloth, read up close; the twill stays even)', m: 'twill22', ends: 60, picks: 44, nE: 128, nP: 64, hW: 0.04, hF: 0.036, wW: 0.47, wF: 0.47, slubF: { share: 0.35, len: [3, 12], thick: [0.8, 1.35] }, n: 2.6, r: 0.08, cav: 0.5 },
  crepe: { src: 'crepe de chine: plain weave ~60 ends × 48 picks/cm, high-twist weft laid S, Z: each pick kinks (±35 % of the pitch) into a fine pebble, no grid', m: 'plain', ends: 60, picks: 48, nE: 64, nP: 64, hW: 0.03, hF: 0.04, wW: 0.48, wF: 0.5, twist: 0.35, n: 3, r: 0.08, cav: 0.55 },
  georgette: { src: 'georgette: sheer plain weave ~40 × 38 /cm of high-twist yarns laid S and Z both ways: dry, grainy, slightly crinkled, open enough to see through', m: 'plain', ends: 40, picks: 38, nE: 128, nP: 128, hW: 0.02, hF: 0.02, wW: 0.33, wF: 0.33, twist: 0.4, n: 3, r: 0.06, see: 1, crinkle: { amp: 0.09, cells: [8, 16] } },
  jersey: { src: 'single-jersey knit of crepe yarn ~14 wales × 18 courses/cm: rows of V stitches, the yarn kinked by its twist', k: 'knit', ends: 14, picks: 18, nE: 32, nP: 32, hW: 0.06, wW: 0.18, twist: 0.12, n: 2.6, r: 0.06, cav: 0.4 },
  chiffon: { src: 'open plain weave of fine crepe-twist yarn, silk chiffon ~40 ends × 38 picks/cm, yarn ~half the pitch (open)', m: 'plain', ends: 40, picks: 38, nE: 128, nP: 128, hW: 0.014, hF: 0.014, wW: 0.25, wF: 0.25, twist: 0.08, n: 3, r: 0.05, see: 1, crinkle: { amp: 0.06, cells: [8, 16] } },
  organza: { src: 'crisp sheer plain weave, organza ~48 × 44 /cm of hard-twist yarn: glassy; the grid only a faint fine grid up close', m: 'plain', ends: 48, picks: 44, nE: 64, nP: 64, hW: 0.01, hF: 0.01, wW: 0.3, wF: 0.3, n: 2.6, r: 0.05, see: 1 },
  tulle: { src: 'soft bridal tulle (~18 gsm): a very fine hexagonal net, ~0.9 mm cells, fine bars ~0.12 mm', k: 'net', a: 0.9, nE: 16, nP: 16, hW: 0.02, wW: 0.06, n: 1.6, r: 0.04, see: 1 },
  linen: { src: 'plain weave, dress linen ~18 ends × 17 picks/cm; natural slubs both ways: 3–20 mm long, 1.3–2.2× (about a fifth of the length)', m: 'plain', ends: 18, picks: 17, nE: 64, nP: 64, hW: 0.08, hF: 0.08, wW: 0.44, wF: 0.44, slubF: { share: 0.2, len: [3, 20], thick: [1.3, 2.2] }, slubW: { share: 0.2, len: [3, 20], thick: [1.3, 2.2] }, n: 1.5, r: 0.08, cav: 0.28 },
  twill: { src: 'wool suiting: a fine 2/2 twill of worsted yarn ~36 ends × 32 picks/cm (tropical wool would be plain). Carmina round 2: the twill line (the wale, ~0.4 mm apart, rising to the right) is what the eye reads on a worsted: the floats stand up and the groove between each diagonal is shaded', m: 'twill22', ends: 36, picks: 32, nE: 64, nP: 64, hW: 0.055, hF: 0.045, wW: 0.45, wF: 0.45, n: 2.6, r: 0.08, cav: 0.45 },
  velvet: { src: 'cut pile, ~1.5 mm, dense enough to hide the ground weave; the fibre tips seen end-on make an even, fine grain (~0.1 mm); laid down the cloth (nap): the lay shows only as faint streaks running down the cloth (±3 %), never as patches', k: 'pile', ends: 28, picks: 28, nE: 64, nP: 64, hW: 0.012, lay: 0.06, n: 2, r: 0.06, cav: 0.5 },
  sequin: { src: 'Carmina pass · sequins on mesh: 5 mm flat discs, 10 across × 16 staggered rows a tile (5.1 cm), sewn at the top, each row lying over the top of the row below (fish scales); every disc leans 5° out at its lower edge plus its own random tilt (~9° spread, 22° max), with a centre hole; only the discs that face the light flash. Mesh between: rough', k: 'sequin', d: 5, nE: 10, nP: 16, n: 1, r: 0.9, seq: 1 },
  lace: { src: "Carmina pass · lace: a fine hexagonal net (bobbinet ~0.85 mm cells, bars ~0.1 mm) with real holes, under the gown maker's own motifs placed at random over a 24 cm repeat (never a grid): dense flat thread inside a motif, a raised cord round it", k: 'net', a: 1.2, nE: 16, nP: 16, hW: 0.03, wW: 0.075, n: 2, r: 0.05, motif: 24, see: 1 },
  pina: { src: 'handwoven piña: crisp, sheer plain weave ~22 × 20 /cm of long, irregular pineapple fibres: each 0.5–1.6× thick along its length, and its spacing wanders (±28 % of the pitch); silk-like gloss. Carmina pass: 128 × 128 threads a tile (~5.8 × 6.4 cm), each tile shifted at random (see snJit), so no slub is seen twice in a palm', m: 'plain', ends: 22, picks: 20, nE: 128, nP: 128, hW: 0.03, hF: 0.03, wW: 0.26, wF: 0.26, slubF: { share: 0.9, len: [2, 12], thick: [0.5, 1.6] }, slubW: { share: 0.9, len: [2, 12], thick: [0.5, 1.6] }, wander: 0.28, n: 3, r: 0.08, see: 1 },
  jusi: { src: 'jusi (silk, banana or abacá; sources disagree): a fine, even plain weave ~30 × 28 /cm, more opaque and softer than organza; only slight irregularity (0.9–1.1×), soft sheen', m: 'plain', ends: 30, picks: 28, nE: 64, nP: 64, hW: 0.034, hF: 0.034, wW: 0.4, wF: 0.4, slubF: { share: 0.5, len: [2, 10], thick: [0.85, 1.2] }, slubW: { share: 0.5, len: [2, 10], thick: [0.85, 1.2] }, n: 3, r: 0.09, see: 1 },
} as const satisfies Record<string, GownSurfFam>;
export type GownSurfFamId = keyof typeof GOWN_SURF_FAM;

/** Each fabric card's own surface (the prototype's `FEEL[k].weave`): a new fabric names one family, or none. */
export const GOWN_SURF_WEAVE: Record<GownStockFabric, GownSurfFamId> = {
  satin: 'satin', duchess: 'duchess', bias_satin: 'bias_satin', mikado: 'mikado', taffeta: 'taffeta', crepe: 'crepe', georgette: 'georgette', stretch_crepe_jersey: 'jersey',
  linen: 'linen', wool_suiting: 'twill', velvet: 'velvet', chiffon: 'chiffon', organza: 'organza', pina: 'pina', jusi: 'jusi', tulle: 'tulle', lace: 'lace', sequin: 'sequin',
};
export const gownSurfWeave = (k: string): GownSurfFamId | null => (Object.prototype.hasOwnProperty.call(GOWN_SURF_WEAVE, k) ? GOWN_SURF_WEAVE[k as GownStockFabric] : null);

/** How strongly a fabric reflects the soft studio room, from its card's shine and gloss (prototype `SURF_REFL`). */
const REFL: Record<GownFeelCard['shine'], (g: number) => number> = {
  satin: (g) => 0.6 + 2 * g, mikado: (g) => 0.5 + 1.5 * g, taffeta: (g) => 0.5 + 1.5 * g, crisp: (g) => 0.4 + 1.4 * g, sheer: (g) => 0.3 + 1.2 * g, matte: (g) => 0.15 + g, velvet: () => 0.1, sequin: () => 1,
};
export const gownSurfRefl = (c: Pick<GownFeelCard, 'shine' | 'gloss'>) => REFL[c.shine](c.gloss || 0);

/** The surface's numbers (prototype `SURF`): the Studio fill swap, the fade by mm a pixel, the level cuts (mm a pixel). */
export const GOWN_SURF = {
  /** The tile's side (px). */
  W: 512,
  /** Studio only: the hemisphere fill inside the cloth, and the room's even fill in its place. */
  hemiK: 0.72, envFill: 0.24,
  /** The surface fades out between these mm a pixel (full on up close, gone at full-body distance). */
  fade: [1.45, 2.5],
  /** Level 2 below the first, level 1 below the second (mm a pixel); the overlap keeps it from flickering. */
  lvlCut: [0.45, 1.1], lvlHys: 1.08,
  /** The weave view: how much cloth it shows (cm across), and the orbit's nearest distance while it is on (m). */
  weaveNear: 0.12,
  /** The contact shade's strength (prototype `snAoK`); its input, the leg seen through and the strap shade are in surf-effects. */
  aoK: 1,
} as const;

/** The level for this frame, from the last one and how many mm of cloth one pixel covers (prototype `surfLvlStep`). */
export function gownSurfLevel(last: number, mm: number, weaveView: boolean): 0 | 1 | 2 {
  const [a, b] = GOWN_SURF.lvlCut, h = GOWN_SURF.lvlHys;
  if (weaveView && mm < 1.0) return 2;
  if (last >= 2) return mm > a * h ? (mm > b ? 0 : 1) : 2;
  if (last >= 1) return mm < a / h ? 2 : mm > b * h ? 0 : 1;
  return mm < a ? 2 : mm < b / h ? 1 : 0;
}

/** mm of cloth one screen pixel covers at the point the camera looks at (world units are metres on the stage). */
export const gownSurfMmPx = (dist: number, fovDeg: number, heightPx: number) => (2 * dist * Math.tan((fovDeg * Math.PI) / 360) * 1000) / Math.max(heightPx, 1);

export type GownSurfGen = { H: Float32Array; R: Float32Array; wmm: number; hmm: number; C?: 1; SX?: Float32Array; SY?: Float32Array; Hc?: Float32Array };

/** The weave at real scale: heights (mm) and a shine map (−1 glossy float … +1 rough interlacing). Prototype `surfGen`, verbatim. */
export function gownSurfGen(F: GownSurfFam, W: number): GownSurfGen {
  const H = new Float32Array(W * W), R = new Float32Array(W * W), TP = Math.PI * 2, mod = (a: number, n: number) => ((a % n) + n) % n;
  let sd = 7;
  for (const ch of F.src) sd = (sd * 31 + ch.charCodeAt(0)) % 9973;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd % 100000) / 100000; }, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const ends = F.ends ?? 1, picks = F.picks ?? 1;
  const spE = 10 / ends, spP = 10 / picks, rot = !!F.rot;
  const wmm = F.k === 'net' ? F.a! * F.nE : rot ? Math.SQRT2 * spE * F.nE : spE * F.nE, hmm = F.k === 'net' ? ((F.a! * Math.sqrt(3)) / 2) * F.nP : rot ? wmm : spP * F.nP;
  // Each thread's thickness along the tile (periodic): the real slubs only.
  const thickness = (n: number, lenMm: number, S: Run | undefined, NS = 64) => {
    const T: Float32Array[] = [];
    for (let i = 0; i < n; i++) {
      const a = new Float32Array(NS).fill(1);
      if (S) {
        let left = S.share * lenMm;
        while (left > 0.2) {
          const L = lerp(S.len[0], S.len[1], rnd()), k = lerp(S.thick[0], S.thick[1], rnd()), c0 = rnd() * NS, hw = Math.max(1, ((L / lenMm) * NS) / 2);
          for (let j = Math.floor(c0 - hw); j <= Math.ceil(c0 + hw); j++) {
            const t = Math.abs(j - c0) / hw;
            if (t < 1) { const w = 0.5 + 0.5 * Math.cos(Math.PI * t), o = mod(j, NS); a[o] = Math.abs(k - 1) > Math.abs(a[o]! - 1) * 1.0001 ? 1 + (k - 1) * w : a[o]!; }
          }
          left -= L;
        }
      }
      T.push(a);
    }
    return { at: (i: number, s: number) => { const A = T[mod(i, n)]!, f = mod(s, 1) * NS, j = Math.floor(f), w = f - j; return A[j]! * (1 - w) + A[(j + 1) % NS]! * w; } };
  };
  // A thread's own kink along its length (periodic).
  const wave = (n: number) => {
    const P = Array.from({ length: n }, () => [rnd() * TP, rnd() * TP, 1 + Math.floor(rnd() * 3), 2 + Math.floor(rnd() * 3)] as const);
    return (i: number, s: number) => { const p = P[mod(i, n)]!; return 0.6 * Math.sin(TP * p[2] * s + p[0]) + 0.4 * Math.sin(TP * p[3] * s + p[1]); };
  };
  // A smooth periodic lattice of random values (the pile's fibre tips, the crinkle).
  const lattice = (Lx: number, Ly: number) => {
    const g = Float32Array.from({ length: Lx * Ly }, () => rnd() * 2 - 1);
    return (x: number, y: number) => {
      const fx = (x / W) * Lx, fy = (y / W) * Ly, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const x0 = ix % Lx, x1 = (ix + 1) % Lx, y0 = (iy % Ly) * Lx, y1 = ((iy + 1) % Ly) * Lx;
      return g[y0 + x0]! + (g[y0 + x1]! - g[y0 + x0]!) * sx + (g[y1 + x0]! - g[y0 + x0]!) * sy + (g[y0 + x0]! - g[y0 + x1]! - g[y1 + x0]! + g[y1 + x1]!) * sx * sy;
    };
  };
  if (F.k === 'sequin') {
    // Each disc a flat, tilted plane (its slope stored as it is, so the tilt is exact), the row above on top.
    const px = F.d! * 1.02, py = (px * F.nE) / F.nP, wmmS = px * F.nE, hmmS = py * F.nP, R0 = F.d! / 2, SX = new Float32Array(W * W), SY = new Float32Array(W * W);
    const D: { x: number; y: number; gx: number; gy: number }[] = [];
    for (let j = 0; j < F.nP; j++) for (let i = 0; i < F.nE; i++) {
      const tl = () => { let a: number; do { a = (rnd() + rnd() + rnd() - 1.5) * 0.31; } while (Math.abs(a) > 0.38); return a; };
      D.push({ x: (i + (j % 2 ? 0.5 : 0)) * px, y: (j + 0.5) * py, gx: Math.tan(tl()), gy: Math.tan(tl()) - Math.tan((5 * Math.PI) / 180) });
    }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const X = ((x + 0.5) / W) * wmmS, Y = ((y + 0.5) / W) * hmmS, o = y * W + x;
      let top: { d: (typeof D)[number]; r: number } | null = null, tj = -1;
      for (const d of D) {
        let dx = X - d.x, dy = Y - d.y;
        dx -= wmmS * Math.round(dx / wmmS); dy -= hmmS * Math.round(dy / hmmS);
        if (dx * dx + dy * dy < R0 * R0) { const rank = Math.round((Y - dy - py / 2) / py); if (!top || rank > tj) { top = { d, r: Math.hypot(dx, dy) }; tj = rank; } }
      }
      if (!top) { H[o] = 0; R[o] = 1; continue; }
      if (top.r < 0.45) { H[o] = 0.05; R[o] = 1; continue; }
      H[o] = 0.15 + (0.1 * (tj + 1)) / (F.nP + 2); SX[o] = top.d.gx; SY[o] = top.d.gy; R[o] = -1 + 0.25 * rnd();
    }
    return { H, R, wmm: wmmS, hmm: hmmS, C: 1, SX, SY };
  }
  if (F.k === 'net') {
    // Hexagonal net: bars along the cell edges, round holes.
    const a = F.a!, rh = (a * Math.sqrt(3)) / 2, C: [number, number][] = [];
    for (let j = -1; j <= F.nP; j++) for (let i = -1; i <= F.nE; i++) C.push([i * a + (mod(j, 2) ? a / 2 : 0), j * rh]);
    const rowsC: [number, number][][] = [];
    for (let j = -1; j <= F.nP; j++) rowsC.push(C.filter((q) => Math.abs(q[1] - j * rh) < 1e-9));
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const X = ((x + 0.5) / W) * wmm, Y = ((y + 0.5) / W) * hmm, j0 = Math.floor(Y / rh);
      let d1 = 1e9, d2 = 1e9;
      for (let j = j0 - 1; j <= j0 + 2; j++) {
        const row = rowsC[j + 1];
        if (!row) continue;
        const i0 = Math.floor(X / a);
        for (let i = i0 - 1; i <= i0 + 2; i++) { const q = row[i + 1]; if (!q) continue; const d = Math.hypot(q[0] - X, q[1] - Y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      }
      const e = (d2 - d1) / 2, pr = Math.max(0, 1 - (e / F.wW!) ** 2);
      H[y * W + x] = F.hW! * Math.sqrt(pr); R[y * W + x] = pr > 0 ? -pr : 0.3;
    }
    return { H, R, wmm, hmm };
  }
  if (F.k === 'pile') {
    // Cut pile: a fine, soft fuzz laid in the nap's direction; almost no relief, the sheen does the work.
    const fib = lattice(256, 128), fib2 = lattice(128, 64), lay = lattice(32, 1);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const f = 0.7 * fib(x, y) + 0.3 * fib2(x, y), l = lay(x, y); H[y * W + x] = F.hW! * (0.5 + 0.5 * f); R[y * W + x] = 0.5 * f + F.lay! * 4 * l; }
    return { H, R, wmm, hmm };
  }
  if (F.k === 'knit') {
    // Single jersey: each stitch two slanted legs meeting at the bottom (a V).
    const kw = wave(F.nE), seg = (px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy))); return [Math.hypot(px - ax - vx * t, py - ay - vy * t), t]; };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      let e = ((x + 0.5) / W) * F.nE;
      const p = ((y + 0.5) / W) * F.nP;
      e += F.twist! * kw(Math.floor(p), e / F.nE);
      const c = Math.floor(e), r = Math.floor(p), u = e - c, v = p - r;
      let h = 0, rr = 0.6;
      for (const dv of [0, 1]) for (const [ax, bx] of [[0.06, 0.5], [0.94, 0.5]] as const) {
        const [d, t] = seg(u, v + dv, ax, 1.02, bx, 0.02), q = 1 - (d / F.wW!) ** 2;
        if (q > 0) { const z = F.hW! * Math.sqrt(q) * (0.6 + 0.4 * Math.sin(Math.PI * t)); if (z > h) { h = z; rr = -Math.sqrt(q); } }
      }
      H[y * W + x] = h; R[y * W + x] = rr;
      void c; void r;
    }
    return { H, R, wmm, hmm };
  }
  // Woven: which yarn is on top at each crossing, and how far along its float the point lies.
  const M = F.m === 'satin8' ? (r: number, c: number) => mod(c - 3 * r, 8) !== 0 : F.m === 'twill22' ? (r: number, c: number) => mod(c - r, 4) < 2 : (r: number, c: number) => mod(r + c, 2) === 0;
  const Rm = F.m === 'satin8' ? 8 : F.m === 'twill22' ? 4 : 2, Cm = Rm;
  const RUN: [number, number][] = [];
  for (let r = 0; r < Rm; r++) for (let c = 0; c < Cm; c++) {
    const warp = M(r, c), on = (k: number) => (warp ? M(r + k, c) : !M(r, c + k)), dir = warp ? Rm : Cm;
    let b = 0, a = 0;
    while (b < dir - 1 && on(-b - 1)) b++;
    while (a + b < dir - 1 && on(a + 1)) a++;
    RUN.push([b, b + a + 1]);
  }
  const run = (r: number, c: number) => RUN[mod(r, Rm) * Cm + mod(c, Cm)]!;
  const tE = thickness(F.nE, F.nP * spP, F.slubW), tP = thickness(F.nP, F.nE * spE, F.slubF);
  const kE = F.twist ? wave(F.nE) : null, kP = F.twist ? wave(F.nP) : null, wE = F.wander ? wave(F.nE) : null, wP = F.wander ? wave(F.nP) : null;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const X = ((x + 0.5) / W) * wmm, Y = ((y + 0.5) / W) * hmm;
    let e = rot ? (X + Y) / (Math.SQRT2 * spE) : X / spE, p = rot ? (Y - X) / (Math.SQRT2 * spP) : Y / spP;
    if (F.twist) { const e0 = e; e += F.twist * kE!(Math.floor(e), p / F.nP); p += F.twist * kP!(Math.floor(p), e0 / F.nE); }
    if (F.wander) { const e0 = e; e += F.wander * wE!(Math.floor(e), p / F.nP); p += F.wander * wP!(Math.floor(p), e0 / F.nE); }
    const c = Math.floor(e), r = Math.floor(p), u = e - c, v = p - r, up = M(r, c);
    const te = tE.at(c, p / F.nP), tp = tP.at(r, e / F.nE), prW = Math.max(0, 1 - ((u - 0.5) / (F.wW! * te)) ** 2), prF = Math.max(0, 1 - ((v - 0.5) / (F.wF! * tp)) ** 2);
    let aW = 0.3, aF = 0.3;
    // A float is highest in its middle and dips where it goes under.
    if (up) { const [b, L] = run(r, c); aW = 0.42 + 0.58 * Math.sqrt(Math.max(0, Math.sin((Math.PI * (b + v)) / L))); } else { const [b, L] = run(r, c); aF = 0.42 + 0.58 * Math.sqrt(Math.max(0, Math.sin((Math.PI * (b + u)) / L))); }
    const hw = F.hW! * te * Math.sqrt(prW) * aW, hf = F.hF! * tp * Math.sqrt(prF) * aF, o = y * W + x;
    H[o] = Math.max(hw, hf);
    R[o] = hw >= hf ? (up ? 1 - 2 * Math.min(1, Math.sqrt(prW) * aW) : 0.4) : !up ? 1 - 2 * Math.min(1, Math.sqrt(prF) * aF) : 0.4;
    if (H[o]! < 1e-4) R[o] = 1;
  }
  if (F.crinkle) {
    // Chiffon, georgette: the high-twist yarn will not lie flat, so the cloth crinkles into a fine, dry pebble.
    const Hc = H.slice(), [ca, cb] = F.crinkle.cells, n1 = lattice(Math.max(2, Math.round((ca * wmm) / 16)), Math.max(2, Math.round((ca * wmm) / 16))), n2 = lattice(Math.max(2, Math.round((cb * wmm) / 16)), Math.max(2, Math.round((cb * wmm) / 16)));
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = y * W + x, c = 0.65 * n1(x, y) + 0.35 * n2(x, y); H[o] = H[o]! + F.crinkle.amp * (0.5 + 0.5 * c); R[o] = Math.min(1, R[o]! + 0.25 * c * c); }
    return { H, R, wmm, hmm, Hc };
  }
  return { H, R, wmm, hmm };
}

export type GownSurfPixels = {
  /** RGBA, W × W: slopes (r, g), shine (b), thread-or-gap / cavity (a). */
  px: Uint8Array; W: number;
  /** Tiles per metre each way, and the shift step for the tile jitter (one weave repeat as a share of the tile; a lace tile marks y = −1). */
  repeat: [number, number]; offset: [number, number];
  smax: number; n: number; r: number; seq: boolean; wmm: number; hmm: number;
};

/** Heights → slopes (red, green) + shine (blue) + cover (alpha), one seamless tile (prototype `surfTexFrom`, verbatim). */
export function gownSurfPixels(G: GownSurfGen, W: number, F: GownSurfFam): GownSurfPixels {
  const mx = G.wmm / W, my = G.hmm / W, H = G.H, R = G.R, S2 = new Float32Array(W * W * 2);
  let smax = 1e-6;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x;
    if (G.SX && G.SY) { const su2 = G.SX[o]!, sv2 = G.SY[o]!; S2[o * 2] = su2; S2[o * 2 + 1] = sv2; smax = Math.max(smax, Math.abs(su2), Math.abs(sv2)); continue; }
    const su = (H[y * W + ((x + 1) % W)]! - H[y * W + ((x + W - 1) % W)]!) / (2 * mx), sv = (H[((y + 1) % W) * W + x]! - H[((y + W - 1) % W) * W + x]!) / (2 * my);
    S2[o * 2] = su; S2[o * 2 + 1] = sv; smax = Math.max(smax, Math.abs(su), Math.abs(sv));
  }
  const Hc = G.Hc || H;
  let hx = 1e-9, hm = 1e9;
  for (let o = 0; o < W * W; o++) { hx = Math.max(hx, Hc[o]!); hm = Math.min(hm, H[o]!); }
  // Alpha: thread (1) or gap (0) for the sheers; a cavity shade for the opaque cloths (1 on the crown, 1 − cav deep in the groove).
  const C = G.C === 1 ? null : new Float32Array(W * W);
  if (C && F.see) for (let o = 0; o < W * W; o++) { const t = (Hc[o]! - 0.04 * hx) / (0.1 * hx); C[o] = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }
  else if (C) {
    let hX = 1e-9;
    for (let o = 0; o < W * W; o++) hX = Math.max(hX, H[o]! - hm);
    const cav = F.cav ?? 0.25;
    for (let o = 0; o < W * W; o++) C[o] = 1 - cav * (1 - Math.sqrt((H[o]! - hm) / hX));
  }
  let rm = 0;
  for (let o = 0; o < W * W; o++) rm += R[o]!;
  rm /= W * W;
  let rx = 1e-6;
  for (let o = 0; o < W * W; o++) rx = Math.max(rx, Math.abs(R[o]! - rm));
  const px = new Uint8Array(W * W * 4);
  for (let o = 0; o < W * W; o++) {
    px[o * 4] = Math.round(127.5 + (127 * S2[o * 2]!) / smax);
    px[o * 4 + 1] = Math.round(127.5 + (127 * S2[o * 2 + 1]!) / smax);
    px[o * 4 + 2] = Math.round(127.5 + (127 * (R[o]! - rm)) / rx);
    px[o * 4 + 3] = C ? Math.round(255 * C[o]!) : 255;
  }
  let offset: [number, number] = [0, 0];
  if (F.motif) offset = [0, -1];
  else if (F.nE && F.nP && !F.rot && !F.crinkle) {
    const Rm = F.m === 'satin8' ? 8 : F.m === 'twill22' ? 4 : F.m === 'plain' ? 2 : 1, Rp = F.k === 'net' || F.k === 'sequin' ? 2 : Rm;
    offset = [Rm / F.nE, Rp / F.nP];
  }
  return { px, W, repeat: [1000 / G.wmm, 1000 / G.hmm], offset, smax, n: F.n ?? 1, r: F.r ?? 0.08, seq: !!F.seq, wmm: G.wmm, hmm: G.hmm };
}

/** One family's tile, drawn from its card (the stage calls this in idle time and keeps the result). */
export const gownSurfTile = (fam: GownSurfFamId, W: number = GOWN_SURF.W) => { const F = GOWN_SURF_FAM[fam] as GownSurfFam; return gownSurfPixels(gownSurfGen(F, W), W, F); };
