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
  SHOE_LACES,
  SHOE_MATERIALS,
  SHOE_PAIR_ROLES,
  SHOE_SIZE_SYSTEMS,
  SHOE_SOLES,
  SHOE_STRAPS,
  SHOE_TOES,
  SHOE_WEARERS,
  SHOE_WIDTHS,
  shoeSizeRowOf,
  shoeTypeOf,
  type ShoeConfig,
  type ShoePair,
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
export const laceLabel = (id: string) => labelOf(SHOE_LACES, id);
export const pairRoleLabel = (id: string) => labelOf(SHOE_PAIR_ROLES, id);

/** How many pairs one design makes: hers (or his) and each entourage pair. */
export const shoePairCount = (c: Pick<ShoeConfig, 'pairs'>): number => 1 + c.pairs.length;
/** "PH 7" in the system the person reads sizes in, or "size not picked". */
export function shoePairSizeWords(c: ShoeConfig, p: ShoePair): string {
  const row = shoeSizeRowOf(shoeTypeOf(c.type).line, p.size);
  return row ? `${c.sizeSystem.toUpperCase()} ${row[c.sizeSystem]}` : 'size not picked';
}
/** "Ana, Maid of honour, PH 7, wide" — one entourage pair in words (the width only when not standard). */
export const shoePairWords = (c: ShoeConfig, p: ShoePair): string =>
  [p.name, pairRoleLabel(p.role), shoePairSizeWords(c, p), p.width === 'standard' ? null : widthLabel(p.width).toLowerCase()].filter(Boolean).join(', ');

/** The Match my gown button's words, and the row a matched pair carries. */
export const SHOE_MATCH_GOWN = 'Match my gown';
export const SHOE_MATCHED_LABEL = 'Matches';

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
  if (c.lace !== 'none') out.push({ label: 'Lace', words: `${laceLabel(c.lace)} lace` });
  if (c.strap !== 'none') out.push({ label: 'Strap', words: strapLabel(c.strap) });
  out.push({ label: 'Sole', words: soleLabel(c.sole) });
  const row = shoeSizeRowOf(type.line, c.size);
  out.push({ label: 'Size', words: row ? `${shoeSizeWords(row, c.sizeSystem)} · ${widthLabel(c.width).toLowerCase()} width` : `${SHOE_SIZE_UNPICKED} ${widthLabel(c.width)} width.` });
  if (c.matched) out.push({ label: SHOE_MATCHED_LABEL, words: c.matched });
  if (c.pairs.length) out.push({ label: 'Entourage', words: `${c.pairs.length} more pair${c.pairs.length === 1 ? '' : 's'}: ${c.pairs.map((p) => shoePairWords(c, p)).join(' · ')}` });
  if (c.notes) out.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return out;
}

export const shoeDesignLines = (c: ShoeConfig): string[] => shoeDesignRows(c).map((r) => `${r.label}: ${r.words}`);

/** One line for a title or an alt text: "Bride · Heels · pumps · Satin · Ivory". */
export const shoeDesignTitle = (c: ShoeConfig): string => `${wearerLabel(c.wearer)} · ${shoeTypeOf(c.type).label} · ${materialLabel(c.material)} · ${c.colour.name}`;

// ── The sent design (S4): stored once, named in the chat by its ref ────────────────────────────────────────────

/** A design as the client sent it — its words, kept so a later change to the shop's library never rewrites it. */
export type ShoeDesign = { title: string; rows: ShoeDesignRow[] };
export const shoeDesignOf = (c: ShoeConfig): ShoeDesign => ({ title: shoeDesignTitle(c), rows: shoeDesignRows(c) });

/** The head of a design message — the SAME words as `SHOE_DESIGN_HEAD_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const SHOE_DESIGN_HEAD = '👟 Shoe design · ';
export const SHOE_DESIGN_REF = 'Design ref: ';
export const SHOE_DESIGN_QUOTE_LINE = 'The shop quotes the price.';

/** The message a sent design posts: the head, the design in words, who quotes, and the stored row it names. */
export function formatShoeDesignBlock(d: ShoeDesign, designId: string): string {
  return [`${SHOE_DESIGN_HEAD}${d.title}`, ...d.rows.map((r) => `${r.label}: ${r.words}`), SHOE_DESIGN_QUOTE_LINE, `${SHOE_DESIGN_REF}${designId}`].join('\n');
}

/** The stored row a design message names, or null (not a shoe design, or a ref that is not a uuid). */
export function shoeDesignRefOf(body: string | null | undefined): string | null {
  const text = body ?? '';
  if (!text.startsWith(SHOE_DESIGN_HEAD)) return null;
  const at = text.lastIndexOf(SHOE_DESIGN_REF);
  if (at < 0) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(text.slice(at + SHOE_DESIGN_REF.length));
  return m ? m[1]!.toLowerCase() : null;
}

/** What the client reads when Send fails before anything posted. */
export const SHOE_DESIGN_NOT_SENT = 'Your design didn’t go across. It is kept here. Send it again.';

/** The design card's words, both faces (the Gown card's shape, `GOWN_CARD_WORDS`). Never a price on either face. */
export const SHOE_CARD_WORDS = {
  shopTitle: 'Shoe design',
  clientTitle: 'Your shoe design',
  sent: 'Sent',
  fresh: 'New',
  replaced: 'Replaced',
  clientReplaced: 'You sent a newer design below. This one is kept for the record.',
  shopReplaced: 'They sent a newer design below. Quote from that one.',
  clientAsk: 'The shop quotes the price in this chat.',
  shopAsk: 'Quote from their design. Measure their feet at the fitting.',
  open: 'Change my design',
  unread: 'Couldn’t load this shoe design',
  unreadWhy: 'The design is saved; only this read failed. It is never shown as empty.',
} as const;

/** What the shop's Make a quote opens with: the design in words as the note. The shop types its own offer. */
export function shoeQuoteNote(d: ShoeDesign): string {
  return [d.title, ...d.rows.map((r) => `${r.label}: ${r.words}`)].join('\n').slice(0, 500);
}
