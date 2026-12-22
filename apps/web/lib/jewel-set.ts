/**
 * 💎 A JEWELLERY SET SENT TOGETHER — Jewellery Maker V2 (owner 22 Dec 2026, verbatim: *"keep building the next versions
 * of the makers"*). A couple whose jeweller makes more than rings can send their rings, earrings, necklace and headpiece
 * as ONE "Jewellery set" message; the jeweller quotes the set in one quote (a section per piece, each from their own
 * prices) and prints one build sheet with every piece.
 *
 *   · Each piece is still its own stored design (`ring_designs`), checked exactly as a single send is; the pieces share
 *     one `set_id`, and the message names it last ("Set ref: …"). A piece sent on its own is unchanged.
 *   · 💰 NO PESO AMOUNT IS WRITTEN HERE. The set's quote is the pieces' own quotes, added up; unpriced items stay said.
 *   · The couple never sees a cost: the message carries the pieces' words only.
 *
 * Pure: no React, no database.
 */
import { JEWEL_KINDS, type JewelKind } from '@/lib/jewel-config';
import { RING_DESIGN_PRICED_IN_CHAT, ringQuotePrefill, type RingDesign, type RingQuote, type RingQuoteLine, type ShopRingCard } from '@/lib/ring-maker';

/** The head of a set's message — the SAME words as `JEWEL_SET_HEAD_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const JEWEL_SET_HEAD = '💍 Jewellery set · ';
export const JEWEL_SET_REF = 'Set ref: ';
/** A set is at least two pieces, at most one of each piece the maker makes. */
export const JEWEL_SET_MIN = 2;
export const JEWEL_SET_MAX = JEWEL_KINDS.length;
/** The chat's own cap is 4000 letters; past this the message keeps each piece's title only (the card reads the rows). */
const SET_BODY_MAX = 3900;

const ORDER = JEWEL_KINDS.map((k) => k.id) as JewelKind[];
const LABEL: Record<JewelKind, string> = { ring: 'Rings', earrings: 'Earrings', necklace: 'Necklace', headpiece: 'Headpiece' };
const IN_A_LIST: Record<JewelKind, string> = { ring: 'rings', earrings: 'earrings', necklace: 'a necklace', headpiece: 'a headpiece' };

/** The section name of one piece in the set ("Rings", "Earrings", "Necklace", "Headpiece"). */
export const setPartLabel = (k: JewelKind): string => LABEL[k];

/** The pieces in the maker's own order (rings, earrings, necklace, headpiece). */
export function orderSetParts<T extends { kind: JewelKind }>(parts: readonly T[]): T[] {
  return [...parts].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** "Rings, earrings and a necklace". */
export function jewelSetTitle(kinds: readonly JewelKind[]): string {
  const list = ORDER.filter((k) => kinds.includes(k)).map((k) => IN_A_LIST[k]);
  if (!list.length) return 'Jewellery set';
  const words = list.length === 1 ? list[0]! : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The kinds of a set's pieces are refused — never thinned — when there are too few, too many, or one twice. */
export type JewelSetRefusal = 'shape' | 'count' | 'repeat';
export const JEWEL_SET_REFUSAL_WORDS: Record<JewelSetRefusal, string> = {
  shape: 'This set could not be read. Open it again and send.',
  count: 'A set is two or more pieces. Add another piece, or send this one on its own.',
  repeat: 'Each piece goes in the set once.',
};

/** Checks the set's shape (the pieces themselves are checked one by one, as a single send is). */
export function checkSetKinds(kinds: readonly JewelKind[]): JewelSetRefusal | null {
  if (kinds.length < JEWEL_SET_MIN || kinds.length > JEWEL_SET_MAX) return 'count';
  if (new Set(kinds).size !== kinds.length) return 'repeat';
  return null;
}

/** The one message a sent set posts. Never a price. */
export function formatJewelSetBlock(parts: readonly { kind: JewelKind; design: RingDesign }[], setId: string): string {
  const ordered = orderSetParts(parts);
  const head = `${JEWEL_SET_HEAD}${jewelSetTitle(ordered.map((p) => p.kind))}`;
  const tail = [RING_DESIGN_PRICED_IN_CHAT, `${JEWEL_SET_REF}${setId}`];
  const full = [head, ...ordered.flatMap((p) => [`${LABEL[p.kind]}: ${p.design.title}`, ...p.design.rows.map((r) => `· ${r.label}: ${r.words}`)]), ...tail].join('\n');
  if (full.length <= SET_BODY_MAX) return full;
  return [head, ...ordered.map((p) => `${LABEL[p.kind]}: ${p.design.title}`.slice(0, 300)), ...tail].join('\n');
}

/** The set a message names, or null. */
export function jewelSetRefOf(body: string | null | undefined): string | null {
  const text = body ?? '';
  if (!text.startsWith(JEWEL_SET_HEAD)) return null;
  const at = text.lastIndexOf(JEWEL_SET_REF);
  if (at < 0) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(text.slice(at + JEWEL_SET_REF.length));
  return m ? m[1]!.toLowerCase() : null;
}

export type JewelSetQuote = Pick<RingQuote, 'lines' | 'notPriced' | 'totalCentavos' | 'metalDates' | 'note'>;

/**
 * 💰 The set's quote: each piece's own quote (the jeweller's prices, as a single send is priced), one section per piece —
 * every line is named by its piece ("Earrings · Making the pair") — added up. Unpriced items stay said, by piece.
 */
export function jewelSetQuoteOf(parts: readonly { kind: JewelKind; title: string; quote: Pick<RingQuote, 'lines' | 'notPriced' | 'metalDates'> }[]): JewelSetQuote {
  const ordered = orderSetParts(parts);
  const lines: RingQuoteLine[] = [];
  const notPriced: string[] = [];
  const metalDates: string[] = [];
  for (const p of ordered) {
    for (const l of p.quote.lines) lines.push({ label: `${LABEL[p.kind]} · ${l.label}`.slice(0, 160), centavos: l.centavos });
    for (const n of p.quote.notPriced) notPriced.push(`${LABEL[p.kind]} · ${n}`);
    for (const d of p.quote.metalDates) if (!metalDates.includes(d)) metalDates.push(d);
  }
  const totalCentavos = lines.reduce((a, l) => a + l.centavos, 0);
  const note = [
    `Jewellery set: ${jewelSetTitle(ordered.map((p) => p.kind)).toLowerCase()}`,
    ...ordered.map((p) => `${LABEL[p.kind]}: ${p.title}`),
    metalDates.length ? `Metal prices of ${metalDates.join(', ')}.` : null,
    notPriced.length ? `Not priced: ${notPriced.join('; ')}.` : null,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);
  return { lines, notPriced, totalCentavos, metalDates, note };
}

/** What the jeweller's Make a quote is told about a set: its title, its pieces in order, and the line the card stands for. */
export type JewelSetQuoteGroup = { title: string; pieces: string[]; cardLine: string | null };

/**
 * 💎 The set's Make a quote (V2.1 — owner 22 Dec 2026, "keep building the next versions of the makers"): the same
 * prefill a single design gets (`ringQuotePrefill` — the card's line is the first, the rest are their own lines), plus
 * the set itself, so the quote shows which lines came together as ONE set and under which piece each one sits.
 */
export function jewelSetQuotePrefill(
  quote: JewelSetQuote,
  cards: readonly ShopRingCard[],
  kinds: readonly JewelKind[],
): ReturnType<typeof ringQuotePrefill> & { set: JewelSetQuoteGroup } {
  const ordered = ORDER.filter((k) => kinds.includes(k));
  return {
    ...ringQuotePrefill(quote, cards),
    set: { title: jewelSetTitle(ordered), pieces: ordered.map((k) => LABEL[k]), cardLine: quote.lines[0]?.label ?? null },
  };
}

