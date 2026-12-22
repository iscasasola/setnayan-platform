/**
 * 🧵 MATCH MY GOWN, FOR SHOES — the reader's half (rules in ./shoe-gown.ts). Only `colour`, `colourHex`, `fabric` and
 * `lace` of a gown design are read here; the server calls it on the one gown row it fetched. Kept apart from
 * ./shoe-gown.ts so the gown's catalog never rides the shoe designer's bundle.
 *
 * Pure: no React, no database.
 */
import { GOWN_COLOURS, GOWN_LACES, GOWN_STOCK_FABRICS } from '@/lib/gown-config';
import { nearestColorName } from '@/lib/color-names';
import { SHOE_LACES, SHOE_MATCHED_MAX, cleanShoeLabel, type ShoeLace, type ShoeMaterial } from '@/lib/shoe-config';
import type { ShoeGownMatch } from '@/lib/shoe-gown';

const HEX = /^#[0-9a-fA-F]{6}$/;

/** A gown fabric's shoe material: lace, velvet and sequin have their own; every other fabric covers a shoe as satin. */
export function shoeMaterialForGownFabric(fabric: string): ShoeMaterial {
  if (fabric === 'lace') return 'lace';
  if (fabric === 'velvet') return 'velvet';
  if (fabric === 'sequin') return 'glitter';
  return 'satin';
}

/** Only `colour`, `colourHex`, `fabric` and `lace` of a gown design are read. Null when its colour does not read. */
export function shoeGownMatchOf(config: unknown): ShoeGownMatch | null {
  const c = (config ?? {}) as Record<string, unknown>;
  const stock = GOWN_COLOURS.find((x) => x.id === c.colour);
  const hex = c.colour === 'custom' ? c.colourHex : stock?.hex;
  if (typeof hex !== 'string' || !HEX.test(hex)) return null;
  const colourName = cleanShoeLabel((c.colour === 'custom' ? nearestColorName(hex.toLowerCase()) : stock?.label) ?? '') || 'Her gown’s colour';
  const fabricId = typeof c.fabric === 'string' ? c.fabric : '';
  const fabricName = GOWN_STOCK_FABRICS.find((f) => f.id === fabricId)?.label ?? 'Her gown’s fabric';
  const laceId = typeof c.lace === 'string' && c.lace !== 'none' ? c.lace : null;
  const lace: ShoeLace = laceId && SHOE_LACES.some((l) => l.id === laceId) ? (laceId as ShoeLace) : 'none';
  const laceName = laceId ? (GOWN_LACES.find((l) => l.id === laceId)?.label ?? null) : null;
  const words = [colourName, fabricName, laceName ? `${laceName} lace` : null].filter(Boolean).join(' · ').slice(0, SHOE_MATCHED_MAX);
  return { colour: { hex: hex.toUpperCase(), name: colourName }, material: shoeMaterialForGownFabric(fabricId), fabricName, lace, words };
}

