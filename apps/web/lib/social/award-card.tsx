import 'server-only';

import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import satori from '@/lib/satori';
import sharp, { type OverlayOptions } from 'sharp';
import { badgeArtFit, badgeArtSrc } from '@/lib/shop-badge-shelf';
import { sealArtSvgNoYear, sealPrintSvg } from '@/lib/print-seal-art';
import { verifiedV84Svg } from '@/lib/verified-v84-art';
import type { AwardArt, AwardShareCard } from '@/lib/shop-awards';

/**
 * 🏆 THE AWARD SHARE CARD — the one 4:5 picture Share sends from an earned award (owner 14 Dec 2026; drawing
 * `build-sessions/2026-12-14-awards/awards.html`, frame 5): the award's approved art on the dark stage with its own
 * glow, the tier ("Silver badge" / "Seal"), the family name, the shop's name, and "Setnayan · setnayan.com" at the foot.
 * NO count, no step, no rank: the words come from `awardShareCard` (lib/shop-awards.ts), which carries none
 * (docs/brand.md: no badge numbers as claims). 🔒 lib/shop-awards.test.ts
 *
 * The shop share card's pipeline (`vendor-card.tsx`): satori draws the WORDS only, on a transparent layer; the art and
 * its glow are `sharp` composites at a fixed spot — never a satori <img>. The art is the shipped v84 file (a tier's webp,
 * traced into `/api/vendor/badges`), the Verified check (`verifiedV84Svg`), or a seal's outlined v84 art.
 */

// ── The card's own inks (a share picture is product art, not app chrome — like every card in lib/social). The values
//    are the dark stage's (the app's dark page, ink and quiet ink). ─────────────────────────────────────────────────
const GROUND = '#121110';
const INK = '#F7F4EE';
const INK_2 = 'rgba(247,244,238,0.82)';
const INK_3 = 'rgba(247,244,238,0.6)';
const HAIR = 'rgba(247,244,238,0.15)';

export const AWARD_CARD_W = 1080;
export const AWARD_CARD_H = 1350;
const ART = 560;
const ART_TOP = 150;

/** The part of a `size` square placed at (x, y) that lies on the card (a composite may not run off its edges). */
function inside(x: number, y: number, size: number): { left: number; top: number; width: number; height: number } {
  const l = Math.max(0, -x);
  const t = Math.max(0, -y);
  return { left: l, top: t, width: Math.min(size - l, AWARD_CARD_W - Math.max(0, x)), height: Math.min(size - t, AWARD_CARD_H - Math.max(0, y)) };
}
const placeAt = (x: number, y: number) => ({ left: Math.max(0, x), top: Math.max(0, y) });

const FONT_DIR = path.join(process.cwd(), 'lib', 'social', 'fonts');
const FONTS = [
  { name: 'Poppins', data: readFileSync(path.join(FONT_DIR, 'Poppins-Regular.ttf')), weight: 400 as const, style: 'normal' as const },
  { name: 'Poppins', data: readFileSync(path.join(FONT_DIR, 'Poppins-Medium.ttf')), weight: 500 as const, style: 'normal' as const },
  { name: 'Poppins', data: readFileSync(path.join(FONT_DIR, 'Poppins-Bold.ttf')), weight: 700 as const, style: 'normal' as const },
];

type VNode = { type: string; props: Record<string, unknown> };
const el = (type: string, style: Record<string, unknown>, children?: unknown): VNode => ({ type, props: { style, children } });

function wordsTree(c: AwardShareCard): VNode {
  return el('div', { width: AWARD_CARD_W, height: AWARD_CARD_H, display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: 'Poppins' }, [
    el('div', { marginTop: ART_TOP + ART + 70, fontSize: '34px', fontWeight: 700, letterSpacing: '6px', color: INK_3, textTransform: 'uppercase' }, c.eyebrow),
    el('div', { marginTop: 14, fontSize: '78px', fontWeight: 700, lineHeight: 1.1, color: INK, textAlign: 'center', maxWidth: 960 }, c.title),
    el('div', { marginTop: 22, fontSize: '42px', fontWeight: 400, color: INK_2, textAlign: 'center', maxWidth: 960 }, c.shop),
    el(
      'div',
      { position: 'absolute', left: 64, right: 64, bottom: 52, display: 'flex', justifyContent: 'space-between', borderTop: `2px solid ${HAIR}`, paddingTop: 26, fontSize: '36px', color: INK_3 },
      [el('div', { fontWeight: 700, color: INK }, c.brand), el('div', { fontWeight: 400 }, c.site)],
    ),
  ]);
}

/** Room kept around the art square, so the soft shadow and faint edges of a tier picture are never cut off hard. */
const ROOM = Math.round(ART * 0.25);
const SIDE = ART + 2 * ROOM;
const clear = { r: 0, g: 0, b: 0, alpha: 0 };

/** The art as a transparent PNG: its drawn shape fills the middle `ART` square of a `SIDE` square. */
async function artPng(art: AwardArt): Promise<Buffer> {
  if (art.kind === 'tier') {
    // Placed by its MEASURED box (`badgeArtFit`, as every screen places it): the drawn badge fills the square; the
    // canvas's margin and the soft shadow under it spill into the room around it.
    const bytes = await readFile(path.join(process.cwd(), 'public', 'badges', 'v84', `${art.family}-${art.tier}.webp`));
    const fit = badgeArtFit(badgeArtSrc(art.family, art.tier), ART);
    if (!fit) throw new Error(`no fit for ${art.family}-${art.tier}`);
    const width = Math.round(fit.width);
    const pic = await sharp(bytes).resize({ width }).png().toBuffer();
    const pad = SIDE; // enough room that the window below always lies inside
    const padded = await sharp(pic).extend({ top: pad, bottom: pad, left: pad, right: pad, background: clear }).png().toBuffer();
    return sharp(padded)
      .extract({ left: Math.round(pad - fit.left - ROOM), top: Math.round(pad - fit.top - ROOM), width: SIDE, height: SIDE })
      .png()
      .toBuffer();
  }
  // The check alone (no letters: a server has no web font) — the same art every print wears.
  const svg = art.kind === 'verified' ? verifiedV84Svg({ uid: 'shr', size: ART, word: false }) : art.year ? sealPrintSvg(art.seal, art.year, 'shr') : sealArtSvgNoYear(art.seal, 'shr');
  if (!svg) throw new Error(`no art for ${art.kind === 'seal' ? art.seal : art.kind}`);
  const square = await sharp(await sharp(Buffer.from(svg), { density: 288 }).png().toBuffer()).resize(ART, ART, { fit: 'contain', background: clear }).png().toBuffer();
  return sharp(square).extend({ top: ROOM, bottom: ROOM, left: ROOM, right: ROOM, background: clear }).png().toBuffer();
}

/** Render the award's share card → PNG (1080 × 1350). Throws when the art or the words cannot be drawn. */
export async function renderAwardCardPng(card: AwardShareCard): Promise<Buffer> {
  const [art, words] = await Promise.all([artPng(card.art), satori(wordsTree(card) as unknown as React.ReactNode, { width: AWARD_CARD_W, height: AWARD_CARD_H, fonts: FONTS })]);
  // The glow: the art itself, blurred and brightened, a little larger, behind it (the stage's `.glow`) — with room
  // around it first, so the blur fades out instead of stopping at the picture's edge.
  const GLOW = Math.round(SIDE * 1.12);
  const PAD = 160;
  const glow = await sharp(await sharp(art).resize(GLOW, GLOW).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: clear }).png().toBuffer())
    .modulate({ brightness: 1.25, saturation: 1.5 })
    .blur(56)
    .linear([1, 1, 1, 0.6], [0, 0, 0, 0])
    .png()
    .toBuffer();
  const left = Math.round((AWARD_CARD_W - SIDE) / 2);
  const top = ART_TOP - ROOM;
  const grow = Math.round((GLOW - SIDE) / 2) + PAD;
  const layers: OverlayOptions[] = [
    { input: await sharp(glow).extract(inside(left - grow, top - grow, GLOW + 2 * PAD)).png().toBuffer(), ...placeAt(left - grow, top - grow) },
    { input: art, top, left },
    { input: await sharp(Buffer.from(words)).png().toBuffer(), top: 0, left: 0 },
  ];
  const ground = await sharp({ create: { width: AWARD_CARD_W, height: AWARD_CARD_H, channels: 4, background: GROUND } }).png().toBuffer();
  return sharp(ground).composite(layers).png().toBuffer();
}
