/**
 * 👟 THE SHOE MAKER — the design's words (the sister of `lib/cake-maker.ts`, without the money).
 *
 * Owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag maker"*. The designer is in the app and opens for a
 * Setnayan admin in Admin › Studio › Makers (`lib/makers.ts`). Owner, 21 Dec 2026: *"make ring maker and other makers
 * live"* — the shop side follows the Cake and Gown Makers (specs SHOE_MAKER_PLAN_2026-12-12 S3–S6): the Toolkit tool
 * `shoe_tool`, the `custom_made_shoes` gate (`SHOE_KINDS`), the chat's ＋ tiles and the invite card. A shop opens it
 * only once it holds it (`readShopMakerOpen`).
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

/**
 * 👟 THE SERVICES THE SHOE MAKER IS FOR — owner 2026-12-01, specs DECISION_LOG "WHICH SUPPLIER SERVICES EACH MAKER IS
 * FOR": `custom_made_shoes` (not rental, not repair). The ONE source, as `CAKE_KINDS` and `GOWN_KINDS` are for theirs:
 * the Toolkit's card gate, "suggested for you" and the chat's ＋ tile all read `isShoeKind`.
 */
export const SHOE_KINDS: ReadonlySet<string> = new Set(['custom_made_shoes']);
export function isShoeKind(kind: string | null | undefined): boolean {
  return typeof kind === 'string' && SHOE_KINDS.has(kind);
}

// ── The chat's words (the invite card reads these) ──────────────────────────────────────────────────────────────
/** The shop's invite — the SAME words as `SHOE_INVITE_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const SHOE_INVITE_BODY = '👟 Design your shoes with us. Pick the type, heel, toe and material, then your size. We’ll quote from your design.';
/** The two ＋ tiles: the couple's door into the designer, and the shop's invite. */
export const SHOE_TILE_WORDS = { couple: 'Design shoes', vendor: 'Ask for a shoe design' } as const;
export const SHOE_TILE_LINES = {
  couple: 'Type, heel, material, size · send it to the shop',
  vendor: 'They design a pair in your Shoe Maker · it lands here',
} as const;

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
