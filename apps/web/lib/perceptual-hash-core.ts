/**
 * THE PURE CORE OF THE DCT PERCEPTUAL HASH — no sharp, no Node, no I/O — so the server (lib/perceptual-hash.ts
 * `computePHash`, fed by sharp) and the browser (lib/photo-phash-browser.ts, fed by a 32×32 canvas) run the SAME
 * code from a 32×32 luma block to the 63-bit hash. Pulled out of lib/perceptual-hash.ts unchanged (8 Dec 2026, the
 * countdown video's duplicate check); that file re-exports everything here, so its callers did not move.
 *
 * Steps 2–4 of the standard DCT-pHash (step 1, decode + EXIF + 32×32 + grey, is the caller's):
 *   2. 2-D DCT-II over the 32×32 luma block.
 *   3. Take the top-left 8×8 low-frequency block, excluding the DC term at [0,0].
 *   4. Threshold the 63 coefficients against their median → 63 bits; bit 64 is 0; packed as a signed 64-bit BigInt.
 */

const DCT_SIZE = 32; // resize edge / DCT input dimension
const LOW_FREQ = 8; // top-left 8×8 low-frequency block (64 coeffs incl. DC)

/**
 * Precomputed DCT-II cosine basis for an N-point transform. cos[k][n] is the
 * coefficient for output bin k, input sample n. Computed once per N (memoized).
 */
const cosineCache = new Map<number, number[][]>();
function cosineBasis(n: number): number[][] {
  const cached = cosineCache.get(n);
  if (cached) return cached;
  const basis: number[][] = [];
  for (let k = 0; k < n; k++) {
    const row = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      row[i] = Math.cos(((2 * i + 1) * k * Math.PI) / (2 * n));
    }
    basis[k] = row;
  }
  cosineCache.set(n, basis);
  return basis;
}

/**
 * 1-D DCT-II of a single row/column. We only ever need the first `LOW_FREQ`
 * output bins, so the caller passes `kMax` to skip the high-frequency bins.
 */
function dct1d(input: number[], kMax: number): number[] {
  const n = input.length;
  const basis = cosineBasis(n);
  const out = new Array<number>(kMax);
  for (let k = 0; k < kMax; k++) {
    let sum = 0;
    const row = basis[k]!;
    for (let i = 0; i < n; i++) sum += input[i]! * row[i]!;
    out[k] = sum;
  }
  return out;
}

/**
 * 2-D DCT-II of an N×N grayscale block, returning only the top-left
 * `LOW_FREQ`×`LOW_FREQ` coefficients (the only ones the hash reads). Separable
 * transform: DCT each row (keeping the low bins), then DCT each resulting
 * column (keeping the low bins).
 */
function dct2dLowFreq(luma: number[][], n: number): number[][] {
  // Pass 1 — DCT every row, keep the first LOW_FREQ bins. → n × LOW_FREQ.
  const rowDct: number[][] = new Array(n);
  for (let y = 0; y < n; y++) rowDct[y] = dct1d(luma[y]!, LOW_FREQ);

  // Pass 2 — DCT every column of the row-transformed matrix, keep LOW_FREQ
  // bins. → LOW_FREQ × LOW_FREQ.
  const out: number[][] = [];
  for (let u = 0; u < LOW_FREQ; u++) out[u] = new Array(LOW_FREQ);
  for (let x = 0; x < LOW_FREQ; x++) {
    const column = new Array<number>(n);
    for (let y = 0; y < n; y++) column[y] = rowDct[y]![x]!;
    const colDct = dct1d(column, LOW_FREQ);
    for (let u = 0; u < LOW_FREQ; u++) out[u]![x] = colDct[u]!;
  }
  return out;
}

/** The edge of the square luma block every pHash is taken from (32 × 32, one value per pixel, row-major). */
export const PHASH_EDGE = DCT_SIZE;

/**
 * THE PURE CORE: a 32×32 luma block (row-major, 0–255, EXIF orientation already applied) → the 63-bit DCT pHash.
 * `computePHash` (lib/perceptual-hash.ts) feeds it from sharp on the server; the browser feeds it from a 32×32 canvas
 * (lib/photo-phash-browser.ts) — one function, so the same luma always gives the same hash on either side.
 * Null when the block is short or holds a value that is not a number (the caller skips the photo).
 */
export function phashFromLuma(lumaFlat: ArrayLike<number>): bigint | null {
  if (!lumaFlat || lumaFlat.length < DCT_SIZE * DCT_SIZE) return null;

  // Row-major, one value per pixel. Reshape to 32×32.
  const luma: number[][] = [];
  for (let y = 0; y < DCT_SIZE; y++) {
    const row = new Array<number>(DCT_SIZE);
    for (let x = 0; x < DCT_SIZE; x++) {
      const v = lumaFlat[y * DCT_SIZE + x]!;
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      row[x] = v;
    }
    luma[y] = row;
  }

  const coeffs = dct2dLowFreq(luma, DCT_SIZE);

  // Collect the 63 low-frequency coefficients (exclude DC at [0,0]).
  const flat: number[] = [];
  for (let u = 0; u < LOW_FREQ; u++) {
    for (let v = 0; v < LOW_FREQ; v++) {
      if (u === 0 && v === 0) continue;
      flat.push(coeffs[u]![v]!);
    }
  }

  const median = medianOf(flat);

  // Build the 64-bit hash. Bit position i (MSB-first) is set when the i-th
  // coefficient exceeds the median. The 64th bit (the skipped DC slot) stays 0.
  let hash = 0n;
  for (let i = 0; i < 63; i++) {
    hash <<= 1n;
    if (flat[i]! > median) hash |= 1n;
  }
  hash <<= 1n; // 64th bit = 0 (the DC placeholder)

  // Pack into a SIGNED 64-bit range so it round-trips through Postgres BIGINT.
  return BigInt.asIntN(64, hash);
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

/**
 * Hamming distance (number of differing bits) between two 64-bit pHashes.
 * Mirrors the SQL `public.hamming_distance(bigint, bigint)` so client-side /
 * test reasoning matches the DB match. Brian-Kernighan popcount over the XOR.
 */
export function hammingDistance(a: bigint, b: bigint): number {
  // Work in the unsigned 64-bit domain so the XOR/shift never sees a sign bit.
  let x = BigInt.asUintN(64, a) ^ BigInt.asUintN(64, b);
  let count = 0;
  while (x !== 0n) {
    x &= x - 1n; // clear the lowest set bit
    count++;
  }
  return count;
}

