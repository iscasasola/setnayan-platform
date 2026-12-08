/**
 * 🏪 The seat plan's booths as a save sends them: one parse for `saveBooths`, Auto arrange and its Undo
 * (app/dashboard/[eventId]/seating/actions.ts), held to the ONE cap the editor's ＋ reads (`FLOOR_BOOTHS_MAX`).
 * 🔒 lib/a-plan-saves-every-booth-it-can-make.test.ts
 */
import { BOOTH_CATALOG, type BoothType } from '@/lib/seating';
import { partSizeM } from '@/lib/floor-plan-row';
import { BOOTHS_OVER_CAP_WORDS, FLOOR_BOOTHS_MAX, FloorSaveRefused, partShapeOf } from '@/lib/seat-plan-engine';

// The 6 pickable kinds + 'unassigned' (a blank pin the couple hasn't typed yet).
const VALID_BOOTH_TYPES = new Set<BoothType>([...BOOTH_CATALOG.map((b) => b.type), 'unassigned']);

export type BoothPayload = {
  booth_id: string | null;
  booth_type: BoothType;
  label: string;
  x_pos: number;
  y_pos: number;
  sort_order: number;
  zone: 'reception' | 'cocktail';
  event_vendor_id: string | null;
  // Guest-facing "what this booth serves / offers" copy (<=280, or null).
  offerings: string | null;
  // 📐 Its size (metres, null = the default footprint) — present only when the screen sent it, so an older page never
  // wipes a size it did not draw.
  width_m?: number | null;
  length_m?: number | null;
  // 🏛 Rectangle or Round (5 Dec, six venue parts) — only when sent, like the size.
  shape?: 'rect' | 'round';
};

/** 📐 The size keys a part's payload carries, only when sent (`partSizeM` clamps to the DB CHECK). */
export function sizeFieldsOf(o: Record<string, unknown>): { width_m?: number | null; length_m?: number | null } {
  return {
    ...('width_m' in o ? { width_m: partSizeM(o.width_m) } : {}),
    ...('length_m' in o ? { length_m: partSizeM(o.length_m) } : {}),
  };
}

/**
 * Parse + clamp the booths JSON. Throws on anything malformed (the editor always sends well-formed data, so that is a
 * tampered request). More than `FLOOR_BOOTHS_MAX` throws `FloorSaveRefused` with the plan's own words, never
 * "Invalid input": the save hands them back to the editor to say (`saveBooths` › `refusedWhy`).
 */
export function parseBoothsPayload(raw: unknown): BoothPayload[] {
  if (typeof raw !== 'string') throw new Error('Invalid input');
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    throw new Error('Invalid input');
  }
  if (!Array.isArray(arr)) throw new Error('Invalid input');
  if (arr.length > FLOOR_BOOTHS_MAX) throw new FloorSaveRefused(BOOTHS_OVER_CAP_WORDS);
  return arr.map((b, i) => {
    const o = b as Record<string, unknown>;
    const type = o.booth_type;
    if (typeof type !== 'string' || !VALID_BOOTH_TYPES.has(type as BoothType)) {
      throw new Error('Invalid booth type');
    }
    const label = typeof o.label === 'string' ? o.label.trim().slice(0, 60) : '';
    const x = Number(o.x_pos);
    const y = Number(o.y_pos);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid input');
    const zone = o.zone === 'cocktail' ? 'cocktail' : 'reception';
    const vendorId =
      typeof o.event_vendor_id === 'string' && o.event_vendor_id.length > 0
        ? o.event_vendor_id
        : null;
    // Offerings: trimmed + capped at 280 (mirrors the DB CHECK / vendor RPC);
    // blank -> null so an empty field clears the copy on the next save.
    const offerings =
      typeof o.offerings === 'string' && o.offerings.trim().length > 0
        ? o.offerings.trim().slice(0, 280)
        : null;
    // Cocktail booths can sit in a room docked OUTSIDE the reception walls
    // (off the 0–100 canvas), so they clamp to the same widened band as the
    // cocktail room; reception booths stay on-canvas.
    const lo = zone === 'cocktail' ? -80 : 0;
    const hi = zone === 'cocktail' ? 180 : 100;
    return {
      booth_id: typeof o.booth_id === 'string' && o.booth_id.length > 0 ? o.booth_id : null,
      booth_type: type as BoothType,
      label:
        label ||
        (type === 'unassigned' ? 'New booth' : BOOTH_CATALOG.find((c) => c.type === type)?.label ?? 'Booth'),
      x_pos: Math.max(lo, Math.min(hi, x)),
      y_pos: Math.max(lo, Math.min(hi, y)),
      sort_order: i,
      zone: zone as 'reception' | 'cocktail',
      event_vendor_id: vendorId,
      offerings,
      ...sizeFieldsOf(o),
      ...('shape' in o ? { shape: partShapeOf(o.shape) } : {}),
    };
  });
}
