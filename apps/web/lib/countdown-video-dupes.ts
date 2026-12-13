/**
 * ⏳ IS THIS PHOTO ONE THE COUPLE ALREADY HAS? — the countdown video's duplicate check, done in the browser BEFORE an
 * upload, so a photo already in the 60 is never added twice and a photo already on Setnayan is used for free instead
 * of spending a Papic credit (controller brief, 8 Dec 2026).
 *
 * Each photo is compared by its print (lib/photo-phash-browser.ts): the 63-bit DCT pHash (the same core the server
 * hashes with, lib/perceptual-hash-core.ts) plus its 64×64 grey block.
 *
 *   SAME — pHash within `DUPE_SAME_MAX_BITS` AND the grey blocks within `DUPE_SAME_MAX_FINE`: a re-saved, resized,
 *          re-compressed or turned (EXIF) copy. Never added twice; a library copy is offered for free.
 *   LOOK-ALIKE — pHash within `DUPE_LOOKALIKE_MAX_BITS` but not the same: a burst shot, a light crop, a brightened
 *          copy. Said ("Looks like photo 12"); the couple keeps both or removes the new one — never merged for them.
 *
 * THE NUMBERS WERE MEASURED, not picked (8 Dec 2026, Chromium, 34 real-stories photos × 10 edits, 16 clips × burst
 * frames 0.25 / 0.5 / 1 s apart, 1,225 pairs of different photos and clip frames):
 *
 *   pHash bits, browser          re-encode q55 ≤ 4 · half size ≤ 2 · 480 WebP ≤ 2 · 1600 px ≤ 2 · 320 AVIF thumb ≤ 2
 *                                EXIF-turned ≤ 2 · +12 % bright ≤ 4 · crop 3 % ≤ 18 (33 of 34 ≤ 14) · crop 6 % ≤ 22
 *                                (23 of 34 ≤ 14) · burst ≤ 4 · different still photos ≥ 18
 *   grey 64×64, ‰ (1 − corr.)   every re-save above ≤ 3 · bright ≤ 11 · burst 0.25 s 2–10 (3 of 16 ≤ 3, 6 ≤ 4)
 *                                · burst 0.5 s ≥ 5 · burst 1 s ≥ 6 · crop 3 % ≥ 26
 *
 * So a burst shot is never told apart by the pHash alone (it is as close as a re-save) — the grey block does it, for
 * every frame half a second apart or more; a frame a quarter second apart in a slow film can read as the same photo.
 * A light crop moves every pixel, so it reads as a look-alike (the couple decides), never as the same.
 *
 * Pure — no DOM — so lib/countdown-video-dupes.test.ts drives it directly.
 */

/** The bits two copies of one photo may differ by. Re-saves measured ≤ 4; 6 leaves room. */
export const DUPE_SAME_MAX_BITS = 6;
/** ‰ the 64×64 grey blocks of two copies of one photo may differ by. Re-saves measured ≤ 3; bursts ≥ 5 from 0.5 s. */
export const DUPE_SAME_MAX_FINE = 4;
/** The bits a look-alike may differ by. Bursts ≤ 4, crops 3 % mostly ≤ 14; different still photos measured ≥ 18. */
export const DUPE_LOOKALIKE_MAX_BITS = 14;
/** How many of the event's newest Papic library photos a new pick is checked against (one 320 px thumb each). */
export const COUNTDOWN_LIBRARY_CHECKED = 300;

/**
 * One of the event's Papic library photos a new pick is checked against: `ref` is the photo the countdown would use
 * (its library original, which `countdownRefAllowed` takes), `thumbUrl` the small copy it is printed from, `url` the
 * copy the countdown draws.
 */
export type CountdownLibraryPhoto = { ref: string; thumbUrl: string; url: string; takenAt: string | null };

/** The library as read for the check — `ok: false` = the read failed (said, never taken as "none"). */
export type CountdownLibraryRead = { ok: boolean; photos: CountdownLibraryPhoto[] };

/** A photo's print: the pHash and its 64×64 grey block, z-scored (mean 0, spread 1) so brightness is set aside. */
export type DupePrint = { hash: bigint; fine: ArrayLike<number> };

/** Bits that differ between two 64-bit hashes (the same count as lib/perceptual-hash-core.ts `hammingDistance`). */
export function hashBits(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a) ^ BigInt.asUintN(64, b);
  let n = 0;
  while (x !== 0n) {
    x &= x - 1n;
    n++;
  }
  return n;
}

/** 1 − the correlation of two z-scored grey blocks, in ‰ (0 = the same picture). Blocks of different sizes → 1000. */
export function fineDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length === 0 || a.length !== b.length) return 1000;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return Math.round((1 - s / a.length) * 1000);
}

/** z-score a grey block (mean 0, spread 1). A flat block (no spread) stays all zeros: it is never "the same" as anything. */
export function zScore(grey: ArrayLike<number>): Float32Array {
  const n = grey.length;
  const out = new Float32Array(n);
  if (n === 0) return out;
  let mu = 0;
  for (let i = 0; i < n; i++) mu += grey[i]!;
  mu /= n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (grey[i]! - mu) ** 2;
  const sd = Math.sqrt(v / n);
  if (!(sd > 1e-9)) return out;
  for (let i = 0; i < n; i++) out[i] = (grey[i]! - mu) / sd;
  return out;
}

export type DupeMatch = 'same' | 'lookalike' | 'different';

/** How two prints relate. A missing print on either side is 'different': a failed print never reads as a duplicate. */
export function comparePrints(a: DupePrint | null | undefined, b: DupePrint | null | undefined): DupeMatch {
  if (!a || !b) return 'different';
  const bits = hashBits(a.hash, b.hash);
  if (bits <= DUPE_SAME_MAX_BITS && fineDistance(a.fine, b.fine) <= DUPE_SAME_MAX_FINE) return 'same';
  return bits <= DUPE_LOOKALIKE_MAX_BITS ? 'lookalike' : 'different';
}

/** What becomes of one picked photo. `photo` is its number in the countdown list (1-based, as the grid shows it). */
export type DupeVerdict =
  /** Nothing like it, or its own print failed — it is uploaded like any new photo (the server still decides). */
  | { kind: 'new' }
  /** The same photo is already in the countdown: it is not added. */
  | { kind: 'in-list'; photo: number }
  /** The same photo was picked twice in this pick: the second is not added. `pick` is the first one's place (1-based). */
  | { kind: 'picked-twice'; pick: number }
  /** The same photo is already in the event's library: used for free unless the couple uploads it anyway. */
  | { kind: 'library'; ref: string }
  /** Like a photo in the countdown (a burst shot, a light crop): the couple keeps both or removes the new one. */
  | { kind: 'lookalike'; photo: number }
  /** Like an earlier photo in this pick. */
  | { kind: 'lookalike-picked'; pick: number };

type Known = { ref: string; print: DupePrint | null };

/** The closest known photo in `known` that `p` matches `as`, by fewest bits; -1 when none. */
function closest(p: DupePrint, known: readonly (DupePrint | null)[], as: DupeMatch): number {
  let best = -1;
  let bestBits = Infinity;
  known.forEach((k, i) => {
    if (!k || comparePrints(p, k) !== as) return;
    const bits = hashBits(p.hash, k.hash);
    if (bits < bestBits) {
      best = i;
      bestBits = bits;
    }
  });
  return best;
}

/**
 * Judge a pick against the countdown list and the event's library, in the order checked:
 *   same as a photo in the list → in-list · same as an earlier pick → picked-twice · same as a library photo not in the
 *   list → library · like a photo in the list → lookalike · like an earlier pick → lookalike-picked · else new.
 * A pick whose print failed is always 'new'; a list or library photo whose print failed is never matched.
 */
export function judgePicks(
  picks: readonly (DupePrint | null)[],
  list: readonly Known[],
  library: readonly Known[],
): DupeVerdict[] {
  const listPrints = list.map((k) => k.print);
  const inList = new Set(list.map((k) => k.ref));
  const lib = library.filter((k) => !inList.has(k.ref));
  const libPrints = lib.map((k) => k.print);
  const out: DupeVerdict[] = [];
  picks.forEach((p, i) => {
    if (!p) {
      out.push({ kind: 'new' });
      return;
    }
    // Earlier picks that will be added (a dropped pick is not something to be "like").
    const earlier = picks.slice(0, i).map((q, j) => (out[j]!.kind === 'in-list' || out[j]!.kind === 'picked-twice' ? null : q));
    let at = closest(p, listPrints, 'same');
    if (at >= 0) return void out.push({ kind: 'in-list', photo: at + 1 });
    at = closest(p, earlier, 'same');
    if (at >= 0) return void out.push({ kind: 'picked-twice', pick: at + 1 });
    at = closest(p, libPrints, 'same');
    if (at >= 0) return void out.push({ kind: 'library', ref: lib[at]!.ref });
    at = closest(p, listPrints, 'lookalike');
    if (at >= 0) return void out.push({ kind: 'lookalike', photo: at + 1 });
    at = closest(p, earlier, 'lookalike');
    if (at >= 0) return void out.push({ kind: 'lookalike-picked', pick: at + 1 });
    out.push({ kind: 'new' });
  });
  return out;
}

/** The line shown on a picked photo, or null for a plain new one. */
export function dupeLine(v: DupeVerdict): string | null {
  switch (v.kind) {
    case 'in-list':
      return `Already added — photo ${v.photo}`;
    case 'picked-twice':
      return `You picked this one twice — photo ${v.pick} of this pick`;
    case 'library':
      return 'You already have this one';
    case 'lookalike':
      return `Looks like photo ${v.photo}`;
    case 'lookalike-picked':
      return `Looks like photo ${v.pick} of this pick`;
    default:
      return null;
  }
}
