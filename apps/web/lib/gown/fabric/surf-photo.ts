/**
 * 👗 gown/fabric/surf-photo — the relief tile from a fabric photo (Carmina B1, prototype `_fabrics.html` round 3,
 * `surfPhotoTile`, specs PR #11, extracted verbatim). The designer's own fabric wins: where her photo is printed on the
 * gown, its relief and shine come from the photo, not from the stock weave:
 *   · brightness → height, only the fine detail (the photo's own light and shadow at large scale is taken out);
 *   · local contrast → how the shine varies;
 *   · no colour (the gown's colour stays the printed photo);
 *   · made seamless the way the photo itself is, laid at the photo's own cm, and as deep as the fabric type's real yarn.
 * Pure numbers: the stage hands in the photo's pixels, already squared to W × W, and turns the result into a texture.
 * 🔒 lib/gown/fabric/surf-photo.test.ts
 */
import { GOWN_SURF, GOWN_SURF_FAM, gownSurfPixels, type GownSurfFam, type GownSurfFamId, type GownSurfPixels } from './surf';

/** Wrapping box blur of radius `r` (seamless), W × W. */
function blur(A: Float32Array, W: number, r: number): Float32Array {
  const T = new Float32Array(W * W), O = new Float32Array(W * W), n = 2 * r + 1;
  for (let y = 0; y < W; y++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += A[y * W + ((k + W) % W)]!;
    for (let x = 0; x < W; x++) { T[y * W + x] = s / n; s += A[y * W + ((x + r + 1) % W)]! - A[y * W + ((x - r + W) % W)]!; }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += T[((k + W) % W) * W + x]!;
    for (let y = 0; y < W; y++) { O[y * W + x] = s / n; s += T[((y + r + 1) % W) * W + x]! - T[((y - r + W) % W) * W + x]!; }
  }
  return O;
}

/**
 * The relief tile from a photo's RGBA pixels (W × W, rows top to bottom as a canvas reads them), laid at `wcm` × `hcm`,
 * as deep as `fam`'s yarn (unknown: satin's). Same layout as a stock tile (`gownSurfPixels`), so the shader reads it the same way.
 */
export function gownSurfPhotoTile(rgba: ArrayLike<number>, W: number, wcm: number, hcm: number, fam: GownSurfFamId | null): GownSurfPixels {
  const Lm = new Float32Array(W * W);
  // Rows flipped: the printed photo is uploaded upside down (flipY), so the relief must match it.
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = ((W - 1 - y) * W + x) * 4; Lm[y * W + x] = 0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!; }
  const big = blur(Lm, W, 24), hp = new Float32Array(W * W);
  for (let o = 0; o < W * W; o++) hp[o] = Lm[o]! - big[o]!;
  // Seamless: towards the edges the tile takes the half-shifted copy.
  const sh = new Float32Array(W * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const wx = Math.min(x, W - 1 - x) / (W / 4), wy = Math.min(y, W - 1 - y) / (W / 4), w = Math.min(1, wx, wy);
    sh[y * W + x] = hp[y * W + x]! * w + hp[((y + W / 2) % W) * W + ((x + W / 2) % W)]! * (1 - w);
  }
  let sd = 0;
  for (let o = 0; o < W * W; o++) sd += sh[o]! * sh[o]!;
  sd = Math.sqrt(sd / (W * W)) || 1;
  // Relief depth: the fabric type's real yarn height.
  const Fw: GownSurfFam = (fam ? GOWN_SURF_FAM[fam] : null) ?? GOWN_SURF_FAM.satin, depth = 0.5 * Math.max(Fw.hW || 0.03, Fw.hF || 0.03), H = new Float32Array(W * W);
  for (let o = 0; o < W * W; o++) H[o] = (sh[o]! / sd) * depth;
  // Local contrast → shine variation.
  const sq = new Float32Array(W * W);
  for (let o = 0; o < W * W; o++) sq[o] = sh[o]! * sh[o]!;
  const lc = blur(sq, W, 2), R = new Float32Array(W * W);
  for (let o = 0; o < W * W; o++) R[o] = Math.sqrt(lc[o]!) / sd - 1;
  return gownSurfPixels({ H, R, wmm: wcm * 10, hmm: hcm * 10, C: 1 }, W, { src: 'photo', nE: 0, nP: 0, n: 1, r: Fw.r ?? 0.08 });
}

/** The photo tile's side (px): the stock tile's. */
export const GOWN_SURF_PHOTO_PX = GOWN_SURF.W;
