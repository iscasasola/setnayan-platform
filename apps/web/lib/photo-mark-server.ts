// NOTE: deliberately NOT 'server-only' (same reason as lib/papic-photo-mark-raster.ts):
// nothing here is reachable from a client bundle, and leaving the marker off lets
// `tsx --test` burn a REAL mark into real bytes and read the pixels back.

/**
 * lib/photo-mark-server.ts — the SERVER painter of the Seal and plate.
 *
 * Paints the same `MarkLayout` as `lib/photo-mark-canvas.ts`, from the same
 * geometry (`lib/photo-mark-geometry.ts`), into an SVG overlay that `sharp`
 * composites. Used by the re-mark job (`lib/supplier-photo-remark.server.ts`)
 * and by any supplier photo that reaches the server unmarked.
 *
 * 🔒 NO `<text>`. librsvg's fontconfig path is flaky on Vercel (recorded in
 * lib/glyph-path.ts and lib/watermark-server.ts), so every glyph is an opentype
 * OUTLINE from the bundled TTFs — the very files the browser loads as FontFaces
 * (`MARK_FONT_FILES` / `MARK_FONT_URLS`). The overlay holds only shapes, paths,
 * gradients and (for a verified shop) the logo coin as an embedded PNG.
 *
 * 🔒 FAILS CLOSED. A layout that is not inside its box throws; nothing is
 * composited half-placed.
 */
import path from 'node:path';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { parse as parseFont, type Font as OtFont, type Path as OtPath } from 'opentype.js';
import { pathData } from './glyph-path';
import {
  MARK_COIN_FACE,
  MARK_FACE,
  MARK_FONT_FILES,
  MARK_GOLD,
  MARK_HAIR,
  MARK_PLATE,
  MARK_RIM,
  MARK_RIM_POS,
  QR_INK,
  QR_QUIET,
  QR_TILE,
  GHOST_OPACITY,
  GHOST_SHADOW,
  GLOW_INK,
  ROW_INK,
  ROW_SHADOW,
  SY_BOX_UNITS,
  SY_PATH,
  isRowLayout,
  layoutInside,
  layoutMark,
  layoutMarkInFrame,
  sealLobes,
  type Box,
  type FrameShape,
  type MarkFont,
  type MarkLayout,
  type MarkMeasure,
  type MarkSpec,
  type RowLayout,
} from './photo-mark-geometry';

let fonts: { jost: OtFont; cormorant: OtFont } | null = null;
function markFonts(): { jost: OtFont; cormorant: OtFont } {
  if (fonts) return fonts;
  const load = (rel: string) => {
    const buf = readFileSync(path.join(process.cwd(), rel));
    return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  };
  fonts = { jost: load(MARK_FONT_FILES.jost), cormorant: load(MARK_FONT_FILES.cormorant) };
  return fonts;
}

function faceFor(font: MarkFont): OtFont {
  const f = markFonts();
  return font === 'name' ? f.cormorant : f.jost;
}

/** The ruler the geometry is given on the server: opentype advance widths over the bundled TTFs. */
export const serverMeasure: MarkMeasure = (text, font, px) => faceFor(font).getAdvanceWidth(text, px);

const n = (v: number) => (Math.round(v * 100) / 100).toString();

function stops(colors: readonly string[], pos: readonly number[]): string {
  return colors.map((c, i) => `<stop offset="${pos[i]}" stop-color="${c}"/>`).join('');
}

function rgbaStop(offset: number, rgba: string): string {
  const m = /rgba\(([^)]+)\)/.exec(rgba);
  if (!m) return `<stop offset="${offset}" stop-color="${rgba}"/>`;
  const [r, g, b, a] = m[1]!.split(',').map((s) => s.trim());
  return `<stop offset="${offset}" stop-color="rgb(${r},${g},${b})" stop-opacity="${a}"/>`;
}

function fillAttr(rgba: string, attr = 'fill'): string {
  const m = /rgba\(([^)]+)\)/.exec(rgba);
  if (!m) return `${attr}="${rgba}"`;
  const [r, g, b, a] = m[1]!.split(',').map((s) => s.trim());
  return `${attr}="rgb(${r},${g},${b})" ${attr}-opacity="${a}"`;
}

function scallopPath(cx: number, cy: number, D: number): string {
  const parts: string[] = [];
  sealLobes(cx, cy, D).forEach((l, i) => {
    const sx = l.x + l.r * Math.cos(l.a0);
    const sy = l.y + l.r * Math.sin(l.a0);
    const ex = l.x + l.r * Math.cos(l.a1);
    const ey = l.y + l.r * Math.sin(l.a1);
    parts.push(`${i === 0 ? 'M' : 'L'}${n(sx)} ${n(sy)} A${n(l.r)} ${n(l.r)} 0 0 1 ${n(ex)} ${n(ey)}`);
  });
  return `${parts.join(' ')} Z`;
}

function sealSvg(id: string, cx: number, cy: number, D: number): string {
  const r = D / 2;
  const box = 0.6 * D;
  const k = box / SY_BOX_UNITS;
  const scallop = scallopPath(cx, cy, D);
  return [
    `<defs>`,
    `<linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="${n(cx - r)}" y1="${n(cy - r)}" x2="${n(cx + r)}" y2="${n(cy + r)}">${stops(MARK_RIM, MARK_RIM_POS)}</linearGradient>`,
    `<linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="${n(cx - r)}" y1="${n(cy - r)}" x2="${n(cx + r * 0.6)}" y2="${n(cy + r)}">${rgbaStop(0, 'rgba(255,255,255,.55)')}${rgbaStop(0.42, 'rgba(255,255,255,0)')}${rgbaStop(0.6, 'rgba(0,0,0,0)')}${rgbaStop(1, 'rgba(0,0,0,.3)')}</linearGradient>`,
    `<radialGradient id="${id}f" gradientUnits="userSpaceOnUse" fx="${n(cx - 0.1 * D)}" fy="${n(cy - 0.16 * D)}" fr="${n(0.02 * D)}" cx="${n(cx)}" cy="${n(cy)}" r="${n(0.42 * D)}"><stop offset="0" stop-color="${MARK_FACE[0]}"/><stop offset="1" stop-color="${MARK_FACE[1]}"/></radialGradient>`,
    `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${n(cx - r)}" y1="${n(cy - r)}" x2="${n(cx)}" y2="${n(cy + r)}">${rgbaStop(0, 'rgba(255,255,255,.28)')}${rgbaStop(0.5, 'rgba(255,255,255,0)')}</linearGradient>`,
    `</defs>`,
    `<path d="${scallop}" fill="url(#${id}r)" stroke="rgb(0,0,0)" stroke-opacity="0.35" stroke-width="${n(Math.max(1, D * 0.02))}"/>`,
    `<path d="${scallop}" fill="url(#${id}s)"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(0.395 * D)}" fill="url(#${id}f)"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(0.395 * D)}" fill="url(#${id}g)"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(0.376 * D)}" fill="none" stroke="rgb(255,255,255)" stroke-opacity="0.5" stroke-width="${n(Math.max(0.6, D * 0.009))}"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(0.354 * D)}" fill="none" stroke="rgb(233,207,134)" stroke-opacity="0.55" stroke-width="${n(Math.max(0.6, D * 0.009))}" stroke-dasharray="${n(D * 0.012)} ${n(D * 0.024)}"/>`,
    `<path d="${SY_PATH}" fill="${MARK_GOLD}" transform="translate(${n(cx - box / 2)} ${n(cy - box / 2)}) scale(${k}) translate(0 ${SY_BOX_UNITS}) scale(1.3333333 -1.3333333)"/>`,
  ].join('');
}

function coinSvg(id: string, cx: number, cy: number, d: number, logoPng: Buffer | null): string {
  const r = d / 2;
  const rim = (d / 0.78) * 0.045;
  const fr = r - rim;
  const s = fr * 2 * 0.82;
  return [
    `<defs>`,
    `<linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="${n(cx - r)}" y1="${n(cy - r)}" x2="${n(cx + r)}" y2="${n(cy + r)}">${stops(MARK_RIM, MARK_RIM_POS)}</linearGradient>`,
    `<radialGradient id="${id}f" gradientUnits="userSpaceOnUse" fx="${n(cx - fr * 0.3)}" fy="${n(cy - fr * 0.4)}" fr="${n(fr * 0.1)}" cx="${n(cx)}" cy="${n(cy)}" r="${n(fr * 1.1)}"><stop offset="0" stop-color="${MARK_COIN_FACE[0]}"/><stop offset="1" stop-color="${MARK_COIN_FACE[1]}"/></radialGradient>`,
    `<clipPath id="${id}c"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(fr)}"/></clipPath>`,
    `</defs>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r + d * 0.04)}" fill="rgb(20,18,16)" fill-opacity="0.65"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#${id}r)"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(fr)}" fill="url(#${id}f)"/>`,
    logoPng
      ? `<image clip-path="url(#${id}c)" x="${n(cx - s / 2)}" y="${n(cy - s / 2)}" width="${n(s)}" height="${n(s)}" href="data:image/png;base64,${logoPng.toString('base64')}"/>`
      : '',
  ].join('');
}

// 🪤 Path data via `pathData` (lib/glyph-path.ts), never opentype's `toPathData`: it writes "NaN" for some finite
// coordinates (Jost at 22 px: about 1 x-position in 150) and librsvg stops drawing the path there — the mark's address
// came out as "setnayan.c".
const outline = (p: OtPath): string => pathData(p.commands);

function linePath(line: { text: string; font: MarkFont; px: number; x: number; y: number; tracking: number }): string {
  const face = faceFor(line.font);
  const baseline = line.y + (face.ascender / face.unitsPerEm) * line.px;
  if (!line.tracking) return outline(face.getPath(line.text, line.x, baseline, line.px));
  const parts: string[] = [];
  let x = line.x;
  for (const ch of line.text) {
    parts.push(outline(face.getPath(ch, x, baseline, line.px)));
    x += face.getAdvanceWidth(ch, line.px) + line.tracking;
  }
  return parts.join(' ');
}

/** A soft shadow as an SVG filter — blur + offset + flood, the primitives librsvg has always drawn (canvas shadowBlur ≈ 2σ). */
function shadowFilter(id: string, blur: number, dy: number, rgba: string): string {
  const m = /rgba\(([^)]+)\)/.exec(rgba);
  const [r, g, b, a] = m ? m[1]!.split(',').map((x) => x.trim()) : ['0', '0', '0', '0.5'];
  return (
    `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${n(blur / 2)}"/><feOffset dy="${n(dy)}" result="o"/>` +
    `<feFlood flood-color="rgb(${r},${g},${b})" flood-opacity="${a}"/><feComposite in2="o" operator="in"/>` +
    `<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
  );
}

/**
 * 🔏 THE SUPPLIER MARK as an SVG overlay — the ghost and the credit (owner 2026-12-03), the same drawing as `paintRow`
 * in `photo-mark-canvas.ts`: the shop's logo centred and see-through, the glow, the white logo + SETNAYAN over the
 * address (opentype outlines), the QR on its light tile (shadow on the tile only; the modules are one crisp path).
 */
function rowOverlaySvg(W: number, H: number, l: RowLayout, logoPng: Buffer | null): string {
  const S = l.safe.size;
  const f = l.fade;
  const defs: string[] = [
    l.fadeKind === 'glow'
      ? `<radialGradient id="fd" cx="0.5" cy="0.5" r="0.5">${rgbaStop(0, GLOW_INK)}${rgbaStop(1, 'rgba(0,0,0,0)')}</radialGradient>`
      : `<linearGradient id="fd" gradientUnits="userSpaceOnUse" x1="0" y1="${n(f.top)}" x2="0" y2="${n(f.top + f.height)}">${rgbaStop(0, 'rgba(0,0,0,0)')}${rgbaStop(1, 'rgba(0,0,0,.6)')}</linearGradient>`,
    shadowFilter('sh', l.shadow.blur, l.shadow.offsetY, ROW_SHADOW),
    shadowFilter('sg', Math.max(2, 0.006 * S), 0, GHOST_SHADOW),
    shadowFilter('sq', Math.max(2, 0.008 * S), 0, 'rgba(0,0,0,.35)'),
  ];
  const body: string[] = [];
  // 1 · the shop's logo, centred, see-through: the shadow is inside the group, so it fades with the logo.
  if (l.ghost && logoPng) {
    const { cx, cy, size } = l.ghost;
    body.push(
      `<g opacity="${GHOST_OPACITY}"><image filter="url(#sg)" x="${n(cx - size / 2)}" y="${n(cy - size / 2)}" width="${n(size)}" height="${n(size)}" href="data:image/png;base64,${logoPng.toString('base64')}"/></g>`,
    );
  }
  // 2 · the backdrop.
  body.push(`<rect x="${n(f.left)}" y="${n(f.top)}" width="${n(f.width)}" height="${n(f.height)}" fill="url(#fd)"/>`);
  // 3 · the credit.
  const ink: string[] = [];
  if (l.logo) {
    const box = l.logo.size;
    const k = box / SY_BOX_UNITS;
    ink.push(
      `<path d="${SY_PATH}" fill="${ROW_INK}" transform="translate(${n(l.logo.cx - box / 2)} ${n(l.logo.cy - box / 2)}) scale(${k}) translate(0 ${SY_BOX_UNITS}) scale(1.3333333 -1.3333333)"/>`,
    );
  }
  for (const line of [l.word, l.address]) {
    if (!line) continue;
    const m = /rgba\(([^)]+)\)/.exec(line.color);
    ink.push(`<path d="${linePath(line)}" ${m ? fillAttr(line.color) : `fill="${line.color}"`}/>`);
  }
  body.push(`<g filter="url(#sh)">${ink.join('')}</g>`);
  // 4 · the QR.
  if (l.qr) {
    const { x0, y0, unit, side, modules } = l.qr;
    body.push(`<rect x="${x0}" y="${y0}" width="${side}" height="${side}" rx="${n(Math.max(2, unit * 1.5))}" fill="${QR_TILE}" filter="url(#sq)"/>`);
    const d: string[] = [];
    modules.forEach((row, r) =>
      row.forEach((dark, c) => {
        if (dark) d.push(`M${x0 + (c + QR_QUIET) * unit} ${y0 + (r + QR_QUIET) * unit}h${unit}v${unit}h-${unit}z`);
      }),
    );
    body.push(`<path d="${d.join('')}" fill="${QR_INK}" shape-rendering="crispEdges"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`;
}

/** The overlay for an image of W×H carrying `layout`. Shapes, paths and gradients only — never `<text>`. */
export function markOverlaySvgForLayout(W: number, H: number, layout: MarkLayout, logoPng: Buffer | null = null): string {
  if (isRowLayout(layout)) return rowOverlaySvg(W, H, layout, logoPng);
  const { plate } = layout;
  const body: string[] = [
    `<rect x="${plate.left}" y="${plate.top}" width="${plate.width}" height="${plate.height}" rx="${n(layout.radius)}" ${fillAttr(MARK_PLATE)}/>`,
  ];
  if (layout.hairline > 0) {
    const hw = layout.hairline;
    body.push(
      `<rect x="${n(plate.left + hw / 2)}" y="${n(plate.top + hw / 2)}" width="${n(plate.width - hw)}" height="${n(plate.height - hw)}" rx="${n(layout.radius - hw / 2)}" fill="none" ${fillAttr(MARK_HAIR, 'stroke')} stroke-width="${n(hw)}"/>`,
    );
  }
  if (layout.seal) body.push(sealSvg('s', layout.seal.cx, layout.seal.cy, layout.seal.D));
  if (layout.coin) body.push(coinSvg('c', layout.coin.cx, layout.coin.cy, layout.coin.d, logoPng));
  for (const line of layout.lines) {
    const m = /rgba\(([^)]+)\)/.exec(line.color);
    const fill = m ? fillAttr(line.color) : `fill="${line.color}"`;
    body.push(`<path d="${linePath(line)}" ${fill}/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body.join('')}</svg>`;
}

export type FramedBox = { frame: Box; shape: FrameShape };

/** Lay the mark out for W×H — inside `framed` when given, else in the centred safe square. */
export function serverMarkLayout(W: number, H: number, spec: MarkSpec, framed?: FramedBox | null): MarkLayout {
  const layout = framed
    ? layoutMarkInFrame(framed.frame, framed.shape, spec, serverMeasure)
    : layoutMark(W, H, spec, serverMeasure);
  const box = framed ? framed.frame : { left: 0, top: 0, width: W, height: H };
  if (!layoutInside(layout, box) || !layoutInside(layout, { left: 0, top: 0, width: W, height: H })) {
    throw new Error(`photo mark: the ${layout.tier} mark does not fit a ${W}×${H} image — refusing to composite`);
  }
  return layout;
}

/**
 * Burn the Seal and plate into image BYTES. EXIF orientation is applied first
 * (so the mark lands on the picture a viewer sees), output is JPEG. Throws —
 * never returns the input unmarked.
 */
export async function markPhotoBytes(
  input: Uint8Array | Buffer,
  spec: MarkSpec,
  opts: { logoPng?: Buffer | null; framed?: FramedBox | null; quality?: number } = {},
): Promise<{ bytes: Buffer; width: number; height: number; layout: MarkLayout }> {
  const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const W = upright.info.width;
  const H = upright.info.height;
  const layout = serverMarkLayout(W, H, spec, opts.framed ?? null);
  const svg = markOverlaySvgForLayout(W, H, layout, opts.logoPng ?? null);
  const bytes = await sharp(upright.data)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: opts.quality ?? 90 })
    .toBuffer();
  return { bytes, width: W, height: H, layout };
}

/**
 * The shop's logo as the GHOST (owner 2026-12-03): a white silhouette on transparent, so it lies see-through on any
 * photo the way the owner's reference does. A logo with its own transparency keeps that shape; a logo on a plain
 * background (most JPGs) has the background keyed out — the colour sampled round its edge — and keeps its ink.
 * Pure, on raw RGBA, exported for the guard.
 */
export function ghostSilhouette(rgba: Uint8Array, w: number, h: number): Uint8Array {
  const at = (x: number, y: number) => (y * w + x) * 4;
  const edge: number[] = [];
  for (let x = 0; x < w; x += 1) edge.push(at(x, 0), at(x, h - 1));
  for (let y = 1; y < h - 1; y += 1) edge.push(at(0, y), at(w - 1, y));
  const clear = edge.filter((i) => rgba[i + 3]! < 200).length;
  const useAlpha = clear * 2 > edge.length;
  let r = 0;
  let g = 0;
  let b = 0;
  let seen = 0;
  if (!useAlpha) {
    for (const i of edge) {
      if (rgba[i + 3]! < 200) continue;
      r += rgba[i]!;
      g += rgba[i + 1]!;
      b += rgba[i + 2]!;
      seen += 1;
    }
  }
  const bg = seen ? [r / seen, g / seen, b / seen] as const : ([255, 255, 255] as const);
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]! / 255;
    let keep = a;
    if (!useAlpha) {
      const dist = Math.hypot(rgba[i]! - bg[0], rgba[i + 1]! - bg[1], rgba[i + 2]! - bg[2]) / 441.7;
      const t = Math.min(1, Math.max(0, (dist - 0.06) / 0.28));
      keep = t * t * (3 - 2 * t) * a;
    }
    out[i] = 255;
    out[i + 1] = 255;
    out[i + 2] = 255;
    out[i + 3] = Math.round(keep * 255);
  }
  return out;
}

/** The shop's logo as a 256×256 white see-through ghost PNG (contain on transparent), or null when it cannot be read. */
export async function shopLogoMarkPng(bytes: Uint8Array | Buffer, logoRef?: string | null): Promise<Buffer | null> {
  try {
    // A logo framed in the Frame step (its circle) is cropped to that framing first (Photo Frame Template).
    const { framingFromRef, frameRect } = await import('./photo-frame');
    const f = framingFromRef(logoRef);
    let img = sharp(bytes).rotate();
    if (f) {
      const upright = await sharp(await img.toBuffer()).metadata();
      const W = upright.width ?? 0;
      const H = upright.height ?? 0;
      if (W > 0 && H > 0) {
        const r = frameRect(W, H, 1, f);
        const left = Math.max(0, Math.round(r.left));
        const top = Math.max(0, Math.round(r.top));
        const side = Math.max(1, Math.min(Math.round(r.width), W - left, H - top));
        img = sharp(await img.toBuffer()).extract({ left, top, width: side, height: side });
      }
    }
    // Key at a working size (the ghost is drawn at most ~40 % of a photo's short side), then contain in 256.
    const { data, info } = await img
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const ghost = ghostSilhouette(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), info.width, info.height);
    return await sharp(Buffer.from(ghost), { raw: { width: info.width, height: info.height, channels: 4 } })
      .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}
