// NOTE: deliberately NOT 'server-only'. `sharp` is loaded via a DYNAMIC import
// inside computePHash (so nothing server-only leaks into a client bundle), which
// also lets the Node test runner (`tsx --test`, `pnpm test:unit`) import the
// DCT + Hamming + serialization helpers directly — mirroring lib/face-match-core.ts,
// the PURE matcher core that is intentionally server-only-free for the same reason.
// In practice this module is only ever called from server code (the after() task
// + the admin actions).

/**
 * 64-bit DCT perceptual hash (pHash) for cross-vendor reverse-image repost
 * detection. Pure + deterministic; no new npm dependency — it builds on the
 * `sharp` decode pattern already used in lib/face-blur.ts.
 *
 * Pipeline (the standard DCT-pHash):
 *   1. sharp(bytes).rotate().resize(32,32,{fit:'fill'}).grayscale().raw()
 *      → a 32×32 luma array (one byte per pixel). `.rotate()` bakes EXIF
 *        orientation so a sideways phone photo hashes identically to its
 *        upright twin.
 *   2. 2-D DCT-II over the 32×32 luma block.
 *   3. Take the top-left 8×8 low-frequency block (excluding the DC term at
 *      [0,0], which only encodes overall brightness).
 *   4. Threshold each of the 63 remaining coefficients against their median →
 *      63 bits. Bit 64 is forced to 0 so the value is deterministic and the
 *      whole thing packs into a signed 64-bit BigInt for Postgres BIGINT.
 *
 * The match metric is Hamming distance (number of differing bits) — DCT-pHash
 * is robust to JPEG re-encode and light crops, which is the dominant theft
 * vector (right-click-save → re-upload). It is NOT a forensic watermark; a heavy
 * crop can slip past, which is why the feature is detect-and-flag only.
 *
 * The hash is stored as a Postgres BIGINT (signed 64-bit). We serialize the
 * BigInt to a decimal string at the DB boundary (`phashToDbString`) because the
 * supabase-js client can't bind a native BigInt directly.
 */

import { PHASH_EDGE, phashFromLuma } from './perceptual-hash-core';

// The pure core (DCT, median, the 32×32 → hash step, Hamming) lives in lib/perceptual-hash-core.ts so the browser can
// run the same code; it is re-exported here so every server caller keeps its import.
export { PHASH_EDGE, phashFromLuma, hammingDistance } from './perceptual-hash-core';

/**
 * Compute the 64-bit DCT pHash of an encoded image. Returns a signed 64-bit
 * BigInt (ready for `BigInt.asIntN(64, …)`-style Postgres BIGINT storage), or
 * null if the bytes can't be decoded as an image (caller skips it — no row, no
 * crash).
 */
export async function computePHash(bytes: Uint8Array): Promise<bigint | null> {
  let raw: Buffer;
  try {
    const { default: sharp } = await import('sharp');
    raw = await sharp(Buffer.from(bytes))
      .rotate() // bake EXIF orientation BEFORE the square resize
      .resize(PHASH_EDGE, PHASH_EDGE, { fit: 'fill' })
      .grayscale()
      .removeAlpha()
      .raw()
      .toBuffer();
  } catch {
    return null;
  }
  return phashFromLuma(raw);
}

/**
 * Serialize a pHash BigInt to the decimal string the supabase-js client binds
 * into a Postgres BIGINT column (the client can't bind a native BigInt). The
 * value is the signed 64-bit form produced by computePHash.
 */
export function phashToDbString(phash: bigint): string {
  return BigInt.asIntN(64, phash).toString(10);
}

/**
 * Parse a Postgres BIGINT (returned by supabase-js as a string or number) back
 * into the signed 64-bit BigInt the hamming helpers expect.
 */
export function phashFromDb(value: string | number | bigint): bigint {
  return BigInt.asIntN(64, BigInt(value));
}
