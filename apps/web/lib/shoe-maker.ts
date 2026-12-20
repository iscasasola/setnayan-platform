/**
 * 👟 THE SHOE MAKER — the design's words (the sister of `lib/cake-maker.ts`, without the money).
 *
 * Owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag maker"*. The designer is in the app and opens for a
 * Setnayan admin in Admin › Studio › Makers (`lib/makers.ts`). It is NOT on sale: `MAKERS` keeps `tool: null`, so no
 * shop holds it, until the owner switches the stored price on (specs SHOE_MAKER_PLAN_2026-12-12 §8).
 *
 *   · `shoeDesignRows` — the design as label and words, the rows every place that shows a pair reads.
 *   · `shoeDesignLines` — the same rows as plain lines.
 *   · No price: a shoe design invents no money. The shop quotes it.
 *
 * Pure: no React, no database.
 */
import {
  SHOE_EMBELLISHMENTS,
  SHOE_HEELS,
  SHOE_MATERIALS,
  SHOE_SIZE_SYSTEMS,
  SHOE_SOLES,
  SHOE_STRAPS,
  SHOE_TOES,
  SHOE_WEARERS,
  SHOE_WIDTHS,
  shoeSizeRowOf,
  shoeTypeOf,
  type ShoeConfig,
  type ShoeSizeRow,
  type ShoeSizeSystem,
} from '@/lib/shoe-config';

const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;
export const wearerLabel = (id: string) => labelOf(SHOE_WEARERS, id);
export const heelLabel = (id: string) => labelOf(SHOE_HEELS, id);
export const toeLabel = (id: string) => labelOf(SHOE_TOES, id);
export const strapLabel = (id: string) => labelOf(SHOE_STRAPS, id);
export const materialLabel = (id: string) => labelOf(SHOE_MATERIALS, id);
export const embellishmentLabel = (id: string) => labelOf(SHOE_EMBELLISHMENTS, id);
export const soleLabel = (id: string) => labelOf(SHOE_SOLES, id);
export const widthLabel = (id: string) => labelOf(SHOE_WIDTHS, id);

/** Said wherever a size is shown or picked. */
export const SHOE_SIZE_GUIDE_LINE = 'A guide only. Your shoemaker measures your feet for the real fit.';
export const SHOE_SIZE_UNPICKED = 'Not picked. The shoemaker measures.';

/** "PH 7 · US 7 · EU 37.5 · 24 cm", leading with the system the person reads their size in. */
export function shoeSizeWords(row: ShoeSizeRow, system: ShoeSizeSystem): string {
  const order = [system, ...SHOE_SIZE_SYSTEMS.map((s) => s.id).filter((s) => s !== system)];
  return [...order.map((s) => `${s.toUpperCase()} ${row[s]}`), `${row.cm} cm`].join(' · ');
}

export type ShoeDesignRow = { label: string; words: string };

/** The design, row by row: who, the shoe, what it is made of, the details, the size. */
export function shoeDesignRows(c: ShoeConfig): ShoeDesignRow[] {
  const type = shoeTypeOf(c.type);
  const heel = SHOE_HEELS.find((h) => h.id === c.heel);
  const out: ShoeDesignRow[] = [
    { label: 'For', words: wearerLabel(c.wearer) },
    { label: 'Type', words: type.label },
  ];
  if (type.heels.length > 1 && heel) out.push({ label: 'Heel', words: `${heel.label} · ${heel.inches}` });
  out.push({ label: 'Toe', words: toeLabel(c.toe) });
  out.push({ label: 'Material', words: `${materialLabel(c.material)} · ${c.colour.name}` });
  if (c.embellishment !== 'none') out.push({ label: 'Embellishment', words: embellishmentLabel(c.embellishment) });
  if (c.strap !== 'none') out.push({ label: 'Strap', words: strapLabel(c.strap) });
  out.push({ label: 'Sole', words: soleLabel(c.sole) });
  const row = shoeSizeRowOf(type.line, c.size);
  out.push({ label: 'Size', words: row ? `${shoeSizeWords(row, c.sizeSystem)} · ${widthLabel(c.width).toLowerCase()} width` : `${SHOE_SIZE_UNPICKED} ${widthLabel(c.width)} width.` });
  if (c.notes) out.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return out;
}

export const shoeDesignLines = (c: ShoeConfig): string[] => shoeDesignRows(c).map((r) => `${r.label}: ${r.words}`);

/** One line for a title or an alt text: "Bride · Heels · pumps · Satin · Ivory". */
export const shoeDesignTitle = (c: ShoeConfig): string => `${wearerLabel(c.wearer)} · ${shoeTypeOf(c.type).label} · ${materialLabel(c.material)} · ${c.colour.name}`;
