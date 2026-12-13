/**
 * apps/web/lib/countdown-video-painter.ts — ⏳ paints one frame of the Event Ultra countdown video onto a canvas
 * (browser only). Every decision — which photo is where, what the clock says, when the photos dim — is the pure maths
 * in lib/countdown-video.ts; this file only draws it in the locked look (owner 7 Dec 2026):
 *
 *   · the couple's photos as white instant prints, tilted −4°…+4°, overlapping, on the event's motif colour;
 *   · top-right, the M:SS clock in Fraunces Light, lining figures in fixed cells (tabular), the colon atelier gold,
 *     the digits espresso, about twice a stock template's size; a gold hairline under it that empties over 5 minutes;
 *     above it the couple's own line in Fraunces italic, deep gold — drawn only when they wrote one;
 *   · the last 10 s: the photos dim away on espresso, one huge ivory numeral 10…1, no colon, a short gold rule under it
 *     (the event page's "Big number", app/[slug]/_components/countdown-styles.tsx);
 *   · at 0: the couple's names in Fraunces italic with a gold ampersand.
 *
 * MEMORY: a photo is decoded only while it is on the board (plus the next one to land), cropped square and shrunk to
 * the print's own size — so a 5-minute render holds at most a handful of small bitmaps, never the 60 photos.
 */

import {
  COUNTDOWN_LOOK,
  COUNTDOWN_SECONDS,
  COUNTDOWN_SHAPES,
  PRINT_ASPECT,
  PRINT_BORDER,
  SWAP_ANIM_SEC,
  boardAt,
  clockAt,
  countdownRun,
  photosOnBoard,
  printTiltDeg,
  type Appearance,
  type CountdownShape,
} from './countdown-video';

/** A photo could not be loaded — the page names which one, so the couple can swap it out. */
export class CountdownPhotoError extends Error {
  constructor(public readonly photoIndex: number) {
    super(`Couldn't load photo ${photoIndex + 1}. Remove it or try again.`);
    this.name = 'CountdownPhotoError';
  }
}

/** The display face's family name as the page loaded it (next/font names it per build: read, never typed). */
export function displayFontFamily(): string {
  if (typeof document === 'undefined') return 'Georgia, serif';
  const v = getComputedStyle(document.body).getPropertyValue('--font-pahina-display').trim();
  return v ? `${v}, Georgia, serif` : 'Georgia, serif';
}

/** Loads Fraunces Light and Light Italic before the first frame is drawn (a canvas never waits for a font). */
export async function loadCountdownFonts(family: string = displayFontFamily()): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.load) {
    // Load the face itself — the first name in the list. next/font's metric fallback is a local() face that a machine
    // without that system font refuses with a NetworkError, and the canvas never needs it.
    const face = family.split(',')[0]!.trim();
    await Promise.all([
      document.fonts.load(`300 100px ${face}`, '0123456789:'),
      document.fonts.load(`italic 300 100px ${face}`, '&Aa'),
    ]);
  }
  return family;
}

export type CountdownPainterInput = {
  shape: CountdownShape;
  /** The couple's photos, in their order (the URL must be CORS-readable — R2 serves it). */
  photoUrls: readonly string[];
  /** The ground — `countdownGround(motif)`. */
  ground: string;
  /** The couple's line above the clock — `cleanCaption(...)`; null draws none. */
  caption: string | null;
  /** `namesAtZero(...)`: 0, 1 or 2 names. */
  names: readonly string[];
  /** `loadCountdownFonts()`'s answer. */
  family: string;
  /** Test seam: how a photo is turned into a bitmap of `side` × `side`. */
  loadBitmap?: (url: string, side: number) => Promise<ImageBitmap>;
};

export type CountdownPainter = {
  width: number;
  height: number;
  /** Load the photos frame `t` needs; let go of the rest. */
  prepare: (t: number) => Promise<void>;
  /** Draw frame `t`. */
  paint: (ctx: CanvasRenderingContext2D, t: number) => void;
  /** Let go of every bitmap. */
  dispose: () => void;
};

/** Crop a photo to its centre square and shrink it to the print's size. */
export async function loadSquareBitmap(url: string, side: number): Promise<ImageBitmap> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.decoding = 'async';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('photo did not load'));
    el.src = url;
  });
  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const s = Math.min(w, h);
    const px = Math.max(1, Math.round(side));
    return await createImageBitmap(img, Math.floor((w - s) / 2), Math.floor((h - s) / 2), s, s, {
      resizeWidth: px,
      resizeHeight: px,
      resizeQuality: 'high',
    });
  } finally {
    img.removeAttribute('src');
  }
}

const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

export function createCountdownPainter(input: CountdownPainterInput): CountdownPainter {
  const spec = COUNTDOWN_SHAPES[input.shape];
  const W = spec.width;
  const H = spec.height;
  const S = Math.min(W, H);
  const prints = spec.slots.length;
  const run = countdownRun(prints, input.photoUrls.length);
  const printW = spec.printWidth * S;
  const printH = printW * PRINT_ASPECT;
  const photoSide = printW * (1 - 2 * PRINT_BORDER);
  const hair = Math.max(1, Math.round(S / 540));
  const loadBitmap = input.loadBitmap ?? loadSquareBitmap;
  const family = input.family;

  // ── photos held in memory, by photo index ──
  const bitmaps = new Map<number, ImageBitmap>();

  async function ensure(photo: number) {
    if (bitmaps.has(photo)) return;
    const url = input.photoUrls[photo];
    if (!url) throw new CountdownPhotoError(photo);
    try {
      bitmaps.set(photo, await loadBitmap(url, photoSide));
    } catch {
      throw new CountdownPhotoError(photo);
    }
  }

  function nextLanding(t: number): Appearance | null {
    for (const a of run) if (a.at > t) return a;
    return null;
  }

  async function prepare(t: number) {
    const keepK = photosOnBoard(t, run, prints);
    const next = nextLanding(t);
    // Load the next print a second ahead so a landing never waits on a decode.
    if (next && next.at - t <= 1) keepK.add(next.k);
    const keepPhotos = new Set<number>();
    for (const k of keepK) keepPhotos.add(run[k]!.photo);
    for (const [photo, bmp] of bitmaps) {
      if (!keepPhotos.has(photo)) {
        bmp.close();
        bitmaps.delete(photo);
      }
    }
    for (const photo of keepPhotos) await ensure(photo);
  }

  // ── the board is cached: it only changes while a print lands ──
  const board = document.createElement('canvas');
  board.width = W;
  board.height = H;
  const bctx = board.getContext('2d');
  if (!bctx) throw new Error('Canvas 2D context unavailable.');
  let boardKey = '';

  function drawPrint(ctx: CanvasRenderingContext2D, a: Appearance, alpha: number, lift: number, scale: number) {
    const slot = spec.slots[a.slot]!;
    const bmp = bitmaps.get(a.photo);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(slot.cx * W, slot.cy * H - lift);
    ctx.rotate((printTiltDeg(a.k) * Math.PI) / 180);
    ctx.scale(scale, scale);
    const x = -printW / 2;
    const y = -printH / 2;
    ctx.shadowColor = COUNTDOWN_LOOK.printShadow;
    ctx.shadowBlur = 0.03 * S;
    ctx.shadowOffsetY = 0.012 * S;
    ctx.fillStyle = COUNTDOWN_LOOK.print;
    ctx.fillRect(x, y, printW, printH);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const b = printW * PRINT_BORDER;
    if (bmp) ctx.drawImage(bmp, x + b, y + b, photoSide, photoSide);
    ctx.restore();
  }

  function paintBoard(t: number) {
    const now = boardAt(t, run, prints);
    const key = now.map((p) => `${p.current.k}:${p.previous?.k ?? '-'}:${p.landing.toFixed(3)}`).join('|');
    if (key === boardKey) return;
    boardKey = key;
    bctx!.clearRect(0, 0, W, H);
    // A leaving print was the oldest on the board, so it fades where it lay — at the bottom, never popped on top.
    for (const p of now) if (p.previous) drawPrint(bctx!, p.previous, 1 - easeOut(p.landing), 0, 1);
    for (const p of now) {
      const e = easeOut(p.landing);
      drawPrint(bctx!, p.current, e, 0.03 * S * (1 - e), 1.08 - 0.08 * e);
    }
  }

  // ── the clock, top-right ──
  const margin = 0.055 * S;
  const timerSize = 0.15 * S;
  const captionSize = 0.036 * S;

  function digitCell(ctx: CanvasRenderingContext2D): number {
    let w = 0;
    for (const d of '0123456789') w = Math.max(w, ctx.measureText(d).width);
    return w;
  }

  function paintClock(ctx: CanvasRenderingContext2D, minutes: string, seconds: string, lineLeft: number, alpha: number) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const right = W - margin;
    let top = margin;
    if (input.caption) {
      ctx.font = `italic 300 ${captionSize}px ${family}`;
      ctx.fillStyle = COUNTDOWN_LOOK.deepGold;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(input.caption, right, top + captionSize * 0.9);
      top += captionSize * 1.25;
    }
    ctx.font = `300 ${timerSize}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const cell = digitCell(ctx);
    const colonW = ctx.measureText(':').width * 1.15;
    const ascent = ctx.measureText('0').actualBoundingBoxAscent || timerSize * 0.7;
    const baseline = top + ascent;
    // The widest the clock gets (5:00) — the line's full length, so the clock never shifts as it counts.
    const fullW = cell + colonW + 2 * cell;
    const glyphs = [...minutes.padStart(1, '0'), ':', ...seconds];
    const widths = glyphs.map((g) => (g === ':' ? colonW : cell));
    const textW = widths.reduce((a, b) => a + b, 0);
    let x = right - textW;
    glyphs.forEach((g, i) => {
      const w = widths[i]!;
      ctx.fillStyle = g === ':' ? COUNTDOWN_LOOK.atelierGold : COUNTDOWN_LOOK.espresso;
      ctx.fillText(g, x + w / 2, baseline);
      x += w;
    });
    // The gold hairline that empties over the five minutes.
    const lineY = baseline + 0.035 * S;
    ctx.fillStyle = COUNTDOWN_LOOK.atelierGold;
    ctx.fillRect(right - fullW, lineY, fullW * lineLeft, hair);
    ctx.restore();
  }

  // ── the last 10 s and the names, centred on espresso ──
  function paintRule(ctx: CanvasRenderingContext2D, y: number, alpha: number) {
    const w = 0.07 * S;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = COUNTDOWN_LOOK.ruleGold;
    ctx.fillRect(W / 2 - w / 2, y, w, hair * 2);
    ctx.restore();
  }

  function paintNumeral(ctx: CanvasRenderingContext2D, n: number, alpha: number) {
    const size = 0.46 * S;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `300 ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COUNTDOWN_LOOK.ivory;
    const ascent = ctx.measureText('0').actualBoundingBoxAscent || size * 0.7;
    const baseline = H / 2 + ascent / 2 - 0.03 * S;
    ctx.fillText(String(n), W / 2, baseline);
    ctx.restore();
    paintRule(ctx, baseline + 0.06 * S, alpha);
  }

  function paintNames(ctx: CanvasRenderingContext2D, alpha: number) {
    const names = input.names;
    const parts: { text: string; gold: boolean }[] =
      names.length === 2
        ? [
            { text: names[0]!, gold: false },
            { text: ' & ', gold: true },
            { text: names[1]!, gold: false },
          ]
        : names.length === 1
          ? [{ text: names[0]!, gold: false }]
          : [];
    let size = 0.14 * S;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const measure = () => {
      ctx.font = `italic 300 ${size}px ${family}`;
      return parts.map((p) => ctx.measureText(p.text).width);
    };
    let widths = measure();
    let total = widths.reduce((a, b) => a + b, 0);
    const maxW = 0.84 * W;
    if (total > maxW) {
      size *= maxW / total;
      widths = measure();
      total = widths.reduce((a, b) => a + b, 0);
    }
    const baseline = H / 2 + size * 0.3;
    let x = W / 2 - total / 2;
    parts.forEach((p, i) => {
      ctx.fillStyle = p.gold ? COUNTDOWN_LOOK.ruleGold : COUNTDOWN_LOOK.ivory;
      ctx.fillText(p.text, x, baseline);
      x += widths[i]!;
    });
    ctx.restore();
    paintRule(ctx, baseline + 0.06 * S, alpha);
  }

  function paint(ctx: CanvasRenderingContext2D, t: number) {
    const face = clockAt(t);
    ctx.globalAlpha = 1;
    ctx.fillStyle = input.ground;
    ctx.fillRect(0, 0, W, H);
    if (face.dim < 1) {
      paintBoard(t);
      ctx.drawImage(board, 0, 0);
    }
    if (face.dim > 0) {
      ctx.save();
      ctx.globalAlpha = face.dim;
      ctx.fillStyle = COUNTDOWN_LOOK.espresso;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (face.phase === 'clock') {
      paintClock(ctx, face.minutes, face.seconds, face.lineLeft, 1);
    } else if (face.phase === 'final') {
      // The clock leaves with the photos; the numeral arrives as they go.
      paintClock(ctx, '0', String(face.number).padStart(2, '0'), face.lineLeft, 1 - face.dim);
      paintNumeral(ctx, face.number, face.dim);
    } else {
      paintNames(ctx, Math.min(1, (t - COUNTDOWN_SECONDS) / SWAP_ANIM_SEC));
    }
  }

  function dispose() {
    for (const bmp of bitmaps.values()) bmp.close();
    bitmaps.clear();
  }

  return { width: W, height: H, prepare, paint, dispose };
}
