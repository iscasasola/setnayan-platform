/**
 * 💎 THE JEWELLERY MAKER'S OTHER PIECES — their words, the jeweller's quote and the build sheet's facts (owner 22 Dec
 * 2026: *"keep building the next versions of the makers"*; RING_MAKER_PLAN_2026-12-12 §11.4 "Earrings and necklaces
 * come later, under the same tool"). The rings keep `lib/ring-maker.ts`; this file adds the pieces beside them.
 *
 *   · 💰 NO PESO AMOUNT IS WRITTEN HERE. Every price is the jeweller's own figure from their ONE library
 *     (`vendor_ring_makers`): the metal per gram (with its date), each stone per carat, each small stone, the setting's
 *     labour, each finish — the same prices the rings use — plus the earrings' own labour for making a pair. A line with
 *     no price says "not priced", never ₱0 and never a guess.
 *   · Weights are estimated from the piece's own sizes and the metal's density, and every one says "est.".
 *   · The couple never sees a cost: `jewelQuoteOf` is built on the server for the jeweller's Make a quote only.
 *
 * Pure: no React, no database.
 */
import { f1, finishLabel, gemLabel, metalLabel, settingLabel, type RingSetting, type RingShape } from '@/lib/ring-config';
import {
  EAR_TOP_MM,
  earBackLabel,
  earHasStone,
  earStyleLabel,
  haloStoneCount,
  hoopRow,
  jewelRows,
  jewelStoneDims,
  jewelTitle,
  NECK_CHAINS,
  neckBailLabel,
  neckChainLabel,
  neckClaspLabel,
  neckLengthName,
  type EarringConfig,
  type JewelConfig,
  type NecklaceConfig,
  headAccentWords,
  headHeightAt,
  headLayout,
  headMotifLabel,
  headpieceName,
  type HeadpieceConfig,
} from '@/lib/jewel-config';
import { dayWords, purityOf, type RingDesign, type RingQuoteLine, type RingShopOptions } from '@/lib/ring-maker';

/** The design's words for the card and the message (no cost; no size to confirm — a pair needs none). */
export function jewelDesignOf(c: JewelConfig): RingDesign {
  return { title: jewelTitle(c), rows: jewelRows(c), sizeToConfirm: false };
}

// ─────────────────────────────────────────────────────────────────────────────
// Metal, estimated — from the piece's own sizes (mm³), always "est."
// ─────────────────────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rodMm3 = (dia: number, len: number) => Math.PI * (dia / 2) ** 2 * Math.max(0, len);
const torusMm3 = (outerDia: number, wire: number) => 2 * Math.PI * ((outerDia - wire) / 2) * Math.PI * (wire / 2) ** 2;

/** One stone's head (its prongs, cup or halo), mm³ of metal — the 3D's own proportions. */
export function headMm3(setting: RingSetting, shape: RingShape, L: number, prongs: 4 | 6): number {
  const { W } = jewelStoneDims(shape, L);
  const pr = clamp(W * 0.055, 0.26, 0.5);
  const per = (Math.PI * (L + W)) / 2;
  const claws = prongs * rodMm3(2 * pr, 0.7 * W + 1.6);
  if (setting === 'bezel') return per * 0.45 * (0.45 * W + 0.8) + per * 0.3;
  if (setting === 'halo') {
    const hw = clamp(W * 0.2, 1.1, 1.7);
    return claws + ((Math.PI * (L + W + 2 * hw)) / 2) * (hw + 0.4) * 0.7;
  }
  if (setting === 'basket') return claws + 2 * per * 0.8 * rodMm3(1.4 * pr, 1);
  return claws + per * 0.4 * rodMm3(1.2 * pr, 1);
}

/** One earring's metal, mm³ (the pair is twice this). */
export function earringMm3(c: EarringConfig): number {
  const backMm3: Record<EarringConfig['back'], number> = { push: rodMm3(0.8, 10.5) + 12, screw: rodMm3(0.9, 10.5) + 25, hook: rodMm3(0.8, 28), lever: 25, hinged: rodMm3(0.8, 6) };
  if (c.style === 'hoop') return torusMm3(c.hoop, c.wire) + backMm3.hinged;
  const head = headMm3(c.setting, c.shape, c.stone, c.prongs);
  if (c.style === 'stud') return head + backMm3[c.back];
  const top = c.top ? headMm3('prong', 'round', EAR_TOP_MM, 4) : 0;
  const bar = rodMm3(0.9, c.drop - c.stone - (c.top ? EAR_TOP_MM : 0));
  const links = 2 * torusMm3(2.4, 0.7);
  return head + top + bar + links + backMm3[c.back];
}

/** A necklace's chain, mm³ of metal (its length by its width, by the chain's own fill; est.). */
export function chainMm3(c: Pick<NecklaceConfig, 'chain' | 'length' | 'width'>): number {
  const k = NECK_CHAINS.find((x) => x.id === c.chain)?.k ?? 0.4;
  return c.length * 10 * c.width ** 2 * k;
}

/** A pendant's metal, mm³: its head and its bail. */
export function pendantMm3(c: NecklaceConfig): number {
  if (!c.pendant) return 0;
  return headMm3(c.setting, c.shape, c.stone, c.prongs) + (c.bail === 'sliding' ? torusMm3(5.2, 1) : rodMm3(1, 9) + 6);
}

const MOTIF_FILL: Record<HeadpieceConfig['motif'], number> = { leaf: 0.34, vine: 0.3, scroll: 0.4, bars: 0.22 };

/** A headpiece's metal, mm³: its base rail, its top rail, the motif between, the stones' cups and pearls' pegs, a comb's tines. */
export function headpieceMm3(c: HeadpieceConfig): number {
  const l = headLayout(c);
  let avgH = 0;
  for (let i = 0; i <= 20; i++) avgH += headHeightAt(c, l.H, -1 + i / 10) / 21;
  const base = rodMm3(c.wearer === 'child' ? 1.8 : 2.2, l.arc);
  const top = rodMm3(1.3, l.arc * 1.08);
  const fill = l.arc * avgH * MOTIF_FILL[c.motif];
  const cups = l.stones.length * (c.stone ** 2 * 0.9 + 1.5) + l.pearls.length * 2.5;
  const tines = l.tines * rodMm3(1.2, l.tineMm);
  return base + top + fill + cups + tines;
}

/** The small stones on one earring: a halo's, the stone at the ear, a hoop's row. */
export function earringSmallStones(c: EarringConfig): number {
  if (c.style === 'hoop') return hoopRow(c).angles.length;
  return (c.setting === 'halo' ? haloStoneCount(c.shape, c.stone) : 0) + (c.style === 'drop' && c.top ? 1 : 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// The jeweller's quote and build sheet — from THEIR library only
// ─────────────────────────────────────────────────────────────────────────────

/** What the build sheet draws at 1:1 (lib/ring-print.ts `jewelBuildSheetBook`). */
export type JewelDrawing =
  | { kind: 'earrings'; style: EarringConfig['style']; shape: RingShape; L: number; W: number; halo: boolean; drop: number; top: boolean; hoop: number; wire: number; stones: number }
  | { kind: 'necklace'; chain: NecklaceConfig['chain']; length: number; width: number; pendant: boolean; shape: RingShape; L: number; W: number; halo: boolean; bail: NecklaceConfig['bail'] }
  | { kind: 'headpiece'; base: HeadpieceConfig['base']; span: number; rx: number; phi: number; heights: number[]; stones: number[]; pearls: number[]; stone: number; pearl: number; tines: number; tineMm: number };

export type JewelSheet = {
  /** "Drop earrings", "A pair". */
  name: string;
  facts: string[];
  drawing: JewelDrawing;
  gramsEst: number;
};

export type JewelQuote = {
  lines: RingQuoteLine[];
  notPriced: string[];
  totalCentavos: number;
  metalDates: string[];
  sheet: JewelSheet;
  houseRules: string;
  resize: null;
  note: string;
};

export function jewelQuoteOf(o: RingShopOptions, c: JewelConfig): JewelQuote {
  return c.kind === 'necklace' ? necklaceQuoteOf(o, c) : c.kind === 'headpiece' ? headpieceQuoteOf(o, c) : earringQuoteOf(o, c);
}

function headpieceQuoteOf(o: RingShopOptions, c: HeadpieceConfig): JewelQuote {
  const lines: RingQuoteLine[] = [];
  const notPriced: string[] = [];
  const price = (label: string, centavos: number | null) => {
    if (centavos == null) notPriced.push(label);
    else if (centavos > 0) lines.push({ label: label.slice(0, 160), centavos: Math.round(centavos) });
  };
  const m = o.metals.find((x) => x.id === c.metal);
  const pur = m ? purityOf(m.purity) : purityOf('18k');
  const metalWords = `${pur.label} ${metalLabel(c.metal).toLowerCase()}`;
  const grams = (headpieceMm3(c) / 1000) * pur.density;
  const dates = m?.pricedOn ? [dayWords(m.pricedOn)] : [];
  const l = headLayout(c);
  const name = headpieceName(c);

  const base = o.headpieces?.bases.find((x) => x.id === c.base);
  price(`Making the ${name.toLowerCase()}`, base?.labourCentavos ?? null);
  const motif = o.headpieces?.motifs.find((x) => x.id === c.motif);
  price(`${headMotifLabel(c.motif)} motif`, motif?.labourCentavos ?? null);
  price(`Metal · ${metalWords} · ${grams.toFixed(1)} g est.`, m?.perGramCentavos == null ? null : m.perGramCentavos * grams);
  if (l.stones.length) price(`Small stones · about ${l.stones.length}`, o.sideStoneCentavos == null ? null : o.sideStoneCentavos * l.stones.length);
  if (l.pearls.length) price(`Pearls · about ${l.pearls.length} × ${f1(c.pearl)} mm`, o.headpieces?.pearl?.centavos == null ? null : o.headpieces.pearl.centavos * l.pearls.length);
  if (c.finish !== 'polished') {
    const f = o.finishes.find((x) => x.id === c.finish);
    price(`${finishLabel(c.finish)} finish`, f?.extraCentavos ?? null);
  }
  const facts = [
    `${name} · ${metalWords}, ${finishLabel(c.finish).toLowerCase()}`,
    `${f1(c.span)} mm across the front (${f1(l.arc)} mm along the band)${c.base !== 'band' ? `, ${f1(l.H)} mm at the highest` : `, ${f1(l.H)} mm high`}`,
    `Motif: ${headMotifLabel(c.motif)}`,
    `Accents: ${headAccentWords(c)}`,
    ...(l.tines ? [`Comb: ${l.tines} teeth, ${f1(l.tineMm)} mm long`] : []),
    `Metal about ${grams.toFixed(1)} g est. (from its own sizes and the metal)`,
    ...(c.notes ? [`Notes: ${c.notes}`] : []),
  ];
  const totalCentavos = lines.reduce((a, x) => a + x.centavos, 0);
  const note = [jewelTitle(c), ...jewelRows(c).map((r) => `${r.label}: ${r.words}`), dates.length ? `Metal prices of ${dates.join(', ')}.` : null, notPriced.length ? `Not priced: ${notPriced.join('; ')}.` : null]
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);
  return {
    lines,
    notPriced,
    totalCentavos,
    metalDates: dates,
    sheet: {
      name,
      facts,
      drawing: { kind: 'headpiece', base: c.base, span: c.span, rx: l.rx, phi: l.phi, heights: Array.from({ length: 41 }, (_, i) => headHeightAt(c, l.H, -1 + i / 20)), stones: l.stones, pearls: l.pearls, stone: c.stone, pearl: c.pearl, tines: l.tines, tineMm: l.tineMm },
      gramsEst: grams,
    },
    houseRules: o.houseRules,
    resize: null,
    note,
  };
}

function necklaceQuoteOf(o: RingShopOptions, c: NecklaceConfig): JewelQuote {
  const lines: RingQuoteLine[] = [];
  const notPriced: string[] = [];
  const price = (label: string, centavos: number | null) => {
    if (centavos == null) notPriced.push(label);
    else if (centavos > 0) lines.push({ label: label.slice(0, 160), centavos: Math.round(centavos) });
  };
  const m = o.metals.find((x) => x.id === c.metal);
  const pur = m ? purityOf(m.purity) : purityOf('18k');
  const metalWords = `${pur.label} ${metalLabel(c.metal).toLowerCase()}`;
  const chainG = (chainMm3(c) / 1000) * pur.density;
  const pendG = (pendantMm3(c) / 1000) * pur.density;
  const grams = chainG + pendG;
  const dates = m?.pricedOn ? [dayWords(m.pricedOn)] : [];
  const name = neckLengthName(c.length);

  const chain = o.necklaces?.chains.find((x) => x.id === c.chain);
  price(`Making the chain · ${neckChainLabel(c.chain).toLowerCase()}, ${c.length} cm`, chain?.labourCentavos ?? null);
  price(`Metal · ${metalWords} · ${grams.toFixed(1)} g est.`, m?.perGramCentavos == null ? null : m.perGramCentavos * grams);
  const clasp = o.necklaces?.clasps.find((x) => x.id === c.clasp);
  price(neckClaspLabel(c.clasp), clasp?.centavos ?? null);
  const facts = [
    `${neckChainLabel(c.chain)} chain, ${f1(c.width)} mm wide, ${c.length} cm${name ? ` (${name.toLowerCase()})` : ''} with the clasp closed`,
    `Clasp: ${neckClaspLabel(c.clasp)} · ${metalWords}, ${finishLabel(c.finish).toLowerCase()}`,
  ];
  const d = jewelStoneDims(c.shape, c.stone);
  if (c.pendant) {
    price('Making the pendant', o.necklaces?.pendant?.labourCentavos ?? null);
    const g = o.gems.find((x) => x.id === c.gem);
    price(`${gemLabel(c.gem)} · ${d.ct.toFixed(2)} ct est.`, g?.perCaratCentavos == null ? null : g.perCaratCentavos * d.ct);
    const st = o.settings.find((x) => x.id === c.setting);
    price(`${settingLabel(c.setting)} setting`, st?.labourCentavos ?? null);
    const small = c.setting === 'halo' ? haloStoneCount(c.shape, c.stone) : 0;
    if (small) price(`Small stones · about ${small}`, o.sideStoneCentavos == null ? null : o.sideStoneCentavos * small);
    facts.push(
      `Pendant: ${gemLabel(c.gem).toLowerCase()} ${c.shape} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est.), ${settingLabel(c.setting).toLowerCase()} setting${c.setting !== 'bezel' ? `, ${c.prongs} prongs` : ''}`,
      ...(small ? [`Halo: about ${small} small stones`] : []),
      `Bail: ${neckBailLabel(c.bail)}`,
    );
  }
  if (c.finish !== 'polished') {
    const f = o.finishes.find((x) => x.id === c.finish);
    price(`${finishLabel(c.finish)} finish`, f?.extraCentavos ?? null);
  }
  facts.push(`Metal about ${grams.toFixed(1)} g est. (chain ${chainG.toFixed(1)} g${c.pendant ? `, pendant ${pendG.toFixed(1)} g` : ''}; from its own sizes and the metal)`);
  if (c.notes) facts.push(`Notes: ${c.notes}`);
  const totalCentavos = lines.reduce((a, l) => a + l.centavos, 0);
  const note = [jewelTitle(c), ...jewelRows(c).map((r) => `${r.label}: ${r.words}`), dates.length ? `Metal prices of ${dates.join(', ')}.` : null, notPriced.length ? `Not priced: ${notPriced.join('; ')}.` : null]
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);
  return {
    lines,
    notPriced,
    totalCentavos,
    metalDates: dates,
    sheet: {
      name: c.pendant ? 'Pendant necklace' : 'Chain necklace',
      facts,
      drawing: { kind: 'necklace', chain: c.chain, length: c.length, width: c.width, pendant: c.pendant, shape: c.shape, L: d.L, W: d.W, halo: c.setting === 'halo', bail: c.bail },
      gramsEst: grams,
    },
    houseRules: o.houseRules,
    resize: null,
    note,
  };
}

function earringQuoteOf(o: RingShopOptions, c: EarringConfig): JewelQuote {
  const lines: RingQuoteLine[] = [];
  const notPriced: string[] = [];
  const price = (label: string, centavos: number | null) => {
    if (centavos == null) notPriced.push(label);
    else if (centavos > 0) lines.push({ label: label.slice(0, 160), centavos: Math.round(centavos) });
  };
  const m = o.metals.find((x) => x.id === c.metal);
  const pur = m ? purityOf(m.purity) : purityOf('18k');
  const metalWords = `${pur.label} ${metalLabel(c.metal).toLowerCase()}`;
  const each = (earringMm3(c) / 1000) * pur.density;
  const grams = 2 * each;
  const dates = m?.pricedOn ? [dayWords(m.pricedOn)] : [];

  // The making first (Make a quote rides the first line on the card's own line).
  const style = o.earrings?.styles.find((s) => s.id === c.style);
  price(`Making the pair · ${earStyleLabel(c.style).toLowerCase()}`, style?.labourCentavos ?? null);
  price(`Metal · ${metalWords} · 2 × ${each.toFixed(1)} g est.`, m?.perGramCentavos == null ? null : m.perGramCentavos * grams);
  const stones: string[] = [];
  if (earHasStone(c)) {
    const d = jewelStoneDims(c.shape, c.stone);
    const g = o.gems.find((x) => x.id === c.gem);
    stones.push(`Stones: 2 × ${gemLabel(c.gem).toLowerCase()} ${c.shape} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est. each)`);
    price(`${gemLabel(c.gem)} · 2 × ${d.ct.toFixed(2)} ct est.`, g?.perCaratCentavos == null ? null : g.perCaratCentavos * 2 * d.ct);
    const s = o.settings.find((x) => x.id === c.setting);
    price(`${settingLabel(c.setting)} setting × 2`, s?.labourCentavos == null ? null : s.labourCentavos * 2);
  }
  const small = earringSmallStones(c);
  if (c.style !== 'hoop' && c.setting === 'halo') stones.push(`Halo: about ${haloStoneCount(c.shape, c.stone)} small stones each`);
  if (c.style === 'drop' && c.top) stones.push(`At the ear: one round ${f1(EAR_TOP_MM)} mm stone each`);
  if (c.style === 'hoop' && small) stones.push(`Front of each hoop: about ${small} ${c.row === 'channel' ? 'square' : 'round'} stones, ${f1(hoopRow(c).ds)} mm`);
  if (small) price(`Small stones · about 2 × ${small}`, o.sideStoneCentavos == null ? null : o.sideStoneCentavos * 2 * small);
  if (c.finish !== 'polished') {
    const f = o.finishes.find((x) => x.id === c.finish);
    price(`${finishLabel(c.finish)} finish × 2`, f?.extraCentavos == null ? null : f.extraCentavos * 2);
  }

  const d = jewelStoneDims(c.shape, c.stone);
  const facts = [
    `${earStyleLabel(c.style)}, a matching pair · ${metalWords}, ${finishLabel(c.finish).toLowerCase()}`,
    ...(c.style === 'drop' ? [`Drop: ${f1(c.drop)} mm from the ear to the bottom of the stone`] : []),
    ...(c.style === 'hoop' ? [`Hoop: ${f1(c.hoop)} mm across the outside, ${f1(c.wire)} mm round wire`] : []),
    ...(earHasStone(c) ? [`Setting: ${settingLabel(c.setting)}${c.setting !== 'bezel' ? `, ${c.prongs} prongs` : ''}`] : []),
    ...stones,
    `Back: ${earBackLabel(c.back)}`,
    `Metal about ${each.toFixed(1)} g est. each, ${grams.toFixed(1)} g the pair (from its own sizes and the metal)`,
    ...(c.notes ? [`Notes: ${c.notes}`] : []),
  ];
  const totalCentavos = lines.reduce((a, l) => a + l.centavos, 0);
  const note = [jewelTitle(c), ...jewelRows(c).map((r) => `${r.label}: ${r.words}`), dates.length ? `Metal prices of ${dates.join(', ')}.` : null, notPriced.length ? `Not priced: ${notPriced.join('; ')}.` : null]
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);
  return {
    lines,
    notPriced,
    totalCentavos,
    metalDates: dates,
    sheet: { name: `${earStyleLabel(c.style)}, a pair`, facts, drawing: { kind: 'earrings', style: c.style, shape: c.shape, L: d.L, W: d.W, halo: c.setting === 'halo', drop: c.drop, top: c.top, hoop: c.hoop, wire: c.wire, stones: small }, gramsEst: grams },
    houseRules: o.houseRules,
    resize: null,
    note,
  };
}
