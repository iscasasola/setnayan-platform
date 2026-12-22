/**
 * 🧵 MATCH MY GOWN, FOR SHOES — the shoe's v2 first step (owner, 22 Dec 2026: *"keep building the next versions of the
 * makers"*; specs SHOE_MAKER_PLAN_2026-12-12 §4.1: *"The shoe reads only the gown's colour, fabric name and lace … It
 * never reads her measurements or the gown shop's prices"*).
 *
 * The SAME rule as the Bag Maker (`gownMatchOf`, lib/bag-maker.server.ts): her latest gown design in a chat of THIS
 * event, read on HER session, and of that row only three fields — `colour` (+ `colourHex` for a custom colour),
 * `fabric` and `lace`. Everything else in the gown row never reaches this file.
 *
 *   · `shoeGownMatchOf` (./shoe-gown-read.ts, kept apart so the gown's catalog never rides the designer's bundle) — the three fields, turned into what a shoe can take: the colour, the shoe material nearest the
 *     gown's fabric (a satin-family or sheer fabric covers a shoe as satin; lace stays lace, velvet stays velvet,
 *     sequin becomes glitter), and the lace motif by the gown's own id. The gown's own fabric NAME is kept in the words,
 *     so the shoemaker sees "Crepe" even where the shoe is covered in satin.
 *   · `applyShoeGownMatch` — starts the pair from it, inside what THIS shop makes: a material or a lace overlay the shop
 *     does not offer is left as it was (the words still name the gown's fabric and lace).
 *
 * Pure: no React, no database.
 */
import { SHOE_MATCHED_MAX, shoeTakesLace, type ShoeConfig, type ShoeLace, type ShoeMaterial } from '@/lib/shoe-config';
import type { ShoeOffer } from '@/lib/shoe-shop';

/** What Match my gown may know of her gown, already in the shoe's terms. */
export type ShoeGownMatch = {
  colour: { hex: string; name: string };
  /** The shoe material nearest her gown's fabric. */
  material: ShoeMaterial;
  /** Her gown's own fabric name ("Crepe"), for the words. */
  fabricName: string;
  lace: ShoeLace;
  /** "Ivory · Crepe · Alençon lace" — what the button says and the pair's Matches row keeps. */
  words: string;
};

/**
 * The pair, started from her gown, inside what this shop makes (`offer`; null = the whole catalog). The caller snaps the
 * result to the type's rules as it does every change.
 */
export function applyShoeGownMatch(c: ShoeConfig, m: ShoeGownMatch, offer: ShoeOffer | null): ShoeConfig {
  const material = !offer || offer.materials.includes(m.material) ? m.material : c.material;
  let embellishment = c.embellishment;
  let lace: ShoeLace = c.lace;
  if (m.lace !== 'none') {
    if (material === 'lace') lace = m.lace;
    else if (!offer || offer.embellishments.includes('lace_overlay')) {
      embellishment = 'lace_overlay';
      lace = m.lace;
    }
  }
  const next = { ...c, colour: { ...m.colour }, material, embellishment, lace, matched: `Her gown: ${m.words}`.slice(0, SHOE_MATCHED_MAX) };
  return { ...next, lace: shoeTakesLace(next) ? next.lace : 'none' };
}

/** The picks that undo a match: changing any of them clears `matched`. */
export const SHOE_MATCH_KEYS = ['colour', 'material', 'embellishment', 'lace'] as const;
