/**
 * 👗 gown/fabric/surf-effects — the three quiet effects of the cloth's surface (Carmina B1, prototype `_fabrics.html`
 * round 3: `surfAO`, `surfStraps`, `surfSeeOf`, `surfLegs`; specs PR #11, extracted verbatim). Part 2 wired them into the
 * surface shader but left them off (`snAoK`, `snStrap`, `snSeeK`); these are their inputs, so they are on.
 *
 *   · the contact shade: how far each point of the cloth's REST shape sits inside its neighbours, round her (a fold's
 *     valley) and down her (the waist, under the bust, where the skirt meets the floor). Worked out on a rebuild only,
 *     from the rest shape, so it does not flicker while the skirt swings, and the same on a thin or a severe body
 *     (it is measured against the cloth's own spacing, not in cm);
 *   · the strap shade: a soft shade on the bodice where each strap is sewn on (the two ends of each strap);
 *   · the leg seen through thin cloth: thin, single-layer cloth lets her leg show as a faint shadow, never a cut-out.
 *     A lining or a petticoat stops it.
 *
 * No light, no shadow map, no pass: each is a few lines in the cloth's own shader. Pure numbers here.
 * 🔒 lib/gown/fabric/surf-effects.test.ts
 */
import type { GownFeelCard } from './feel';

export const GOWN_SURF_FX = {
  /** The contact shade: round her (a fold's valley), down her (the waist, under the bust, the floor), its cap a point. */
  ao: { kRound: 0.9, kDown: 0.55, max: 0.4 },
  /** The strap shade: its strength where a strap meets the bodice, and its reach (cm). */
  strap: { k: 0.22, cm: 1.6 },
  /** The leg seen through: the card's own see-through counts up to here (above it the sheer draws her leg itself). */
  see: { sheerFrom: 0.3, light: 0.03, lightGsm: 150, gain: 1.6, max: 0.35 },
} as const;

/** Her legs as four segments (joint to joint) and their radius (cm): thigh, then calf, each side. */
export const GOWN_SURF_LEGS = [
  ['upperleg01.L', 'lowerleg01.L', 7.5],
  ['lowerleg01.L', 'foot.L', 5],
  ['upperleg01.R', 'lowerleg01.R', 7.5],
  ['lowerleg01.R', 'foot.R', 5],
] as const;

/**
 * The contact shade for each vertex of the dress grid (prototype `surfAO`): `rest` is the cloth's rest shape (xyz a
 * vertex), `cz` the body's centre line under each vertex (z), `rows` × `N` the grid. Writes 0 … `max` into `out`.
 */
export function gownSurfAo(rest: ArrayLike<number>, cz: ArrayLike<number>, rows: number, N: number, out: Float32Array): { max: number; mean: number } {
  const n = rows * N, { kRound: KQ, kDown: KY, max } = GOWN_SURF_FX.ao, rad = new Float32Array(n), tmp = new Float32Array(n);
  for (let o = 0; o < n; o++) rad[o] = Math.hypot(rest[o * 3]!, rest[o * 3 + 2]! - (cz[o] ?? 0));
  const dist = (p: number, q: number) => Math.hypot(rest[p * 3]! - rest[q * 3]!, rest[p * 3 + 1]! - rest[q * 3 + 1]!, rest[p * 3 + 2]! - rest[q * 3 + 2]!);
  for (let i = 1; i < rows; i++) for (let q = 0; q < N; q++) {
    const o = i * N + q, l = i * N + ((q + N - 1) % N), r = i * N + ((q + 1) % N), arc = Math.max(1e-5, (dist(o, l) + dist(o, r)) / 2);
    let v = (KQ * Math.max(0, (rad[l]! + rad[r]!) / 2 - rad[o]!)) / arc; // a fold's valley
    if (i >= 2 && i < rows - 1) { const u = o - N, d = o + N, ds = Math.max(1e-5, (dist(o, u) + dist(o, d)) / 2); v += (KY * Math.max(0, (rad[u]! + rad[d]!) / 2 - rad[o]!)) / ds; } // the waist, under the bust, where the skirt meets the floor
    tmp[o] = Math.min(max, v);
  }
  let mx = 0, sum = 0;
  for (let i = 0; i < rows; i++) for (let q = 0; q < N; q++) {
    const o = i * N + q, l = i * N + ((q + N - 1) % N), r = i * N + ((q + 1) % N);
    out[o] = 0.5 * tmp[o]! + 0.25 * (tmp[l]! + tmp[r]!); // softened round her
    mx = Math.max(mx, out[o]!); sum += out[o]!;
  }
  return { max: mx, mean: n ? sum / n : 0 };
}

/** How much of her leg a cloth lets show (prototype `surfSeeOf`): its card's own see-through, or a faint one for a light single cloth. */
export function gownSurfSeeOf(c: Pick<GownFeelCard, 'see' | 'gsm' | 'shine'>): number {
  const S = GOWN_SURF_FX.see;
  if (c.see > S.sheerFrom) return 0; // a real sheer: the see-through itself shows her
  return Math.max(c.see || 0, (c.gsm || 999) <= S.lightGsm && c.shine !== 'sequin' && c.shine !== 'velvet' ? S.light : 0);
}

/** The leg's shadow strength through the skirt (prototype `surfLegs`): none under a lining or a petticoat. */
export function gownSurfSeeK(c: Pick<GownFeelCard, 'see' | 'gsm' | 'shine'>, under: { lined: boolean; petti: boolean }): number {
  const see = gownSurfSeeOf(c), S = GOWN_SURF_FX.see;
  return !under.lined && !under.petti && see > 0 ? Math.min(S.max, S.gain * see) : 0;
}

/** The strap roots for the strap shade (prototype `surfStraps`): both ends of each strap, at most four, as [x, y, z, k]. */
export function gownSurfStrapRoots(paths: ReadonlyArray<ReadonlyArray<ArrayLike<number>>>): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const P of paths) for (const p of [P[0], P[P.length - 1]]) if (out.length < 4 && p) out.push([p[0]!, p[1]!, p[2]!, GOWN_SURF_FX.strap.k]);
  return out;
}
