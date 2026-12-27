'use client';

/**
 * 🖼 THE BOOTH'S PRINT, DRAWN — one canvas, the real print at 300 dpi (owner 27 Dec 2026; design of record: specs
 * `prototypes/photobooth_prints_and_shots_2026-12-27/`, frames Garden · Evening · Capiz window · Black tie strip).
 *
 * The poses arrive with their Papic look already developed (`lib/papic-upload/develop.ts`); the frame goes on after, so
 * a border never reaches the face pass. Everything is drawn on this device — no server, no cost per print.
 *
 * 🔤 The two faces are the app's own committed files, loaded under private names. A face or a frame's art that cannot
 * load REJECTS (and the next call tries again): a print in a stand-in font is not the approved print. Call
 * `warmBoothFrame` when the camera opens, so a venue with no signal still prints. A shop logo or a monogram that cannot
 * load is only left out — the print still goes.
 *
 * The hex values are the print's own ink and paper, not UI: they never follow the theme.
 */
import { boothFrameOf, cinePicture, namesInTwo, poseCrop, printedAddress, type BoothFrame, type BoothFrameKey, type Box } from './frames';

export type PoseSource = HTMLCanvasElement | ImageBitmap | HTMLImageElement;

/** What a frame says around the photo — the same for every shot of a booking. */
export type ShotLook = {
  names: string;
  dateLabel: string;
  shopName: string;
  shopLogoUrl: string | null;
  shopUrl: string;
  /** Where the code leads (the couple's story). None → no code and no "Our story" words. */
  storyUrl: string | null;
  /** The couple's own mark, already through `safeMonogramSvg`. None → the names stand alone. */
  monogramSvg: string | null;
};

export type ComposeArgs = {
  frame: BoothFrameKey;
  /** In order. Fewer than the frame takes → the openings still empty stay a quiet tone (a print in progress). */
  poses: readonly PoseSource[];
  look: ShotLook;
  /** 1 = the 300 dpi print. A preview passes less (0.4) and gets the same drawing on a smaller canvas. */
  scale?: number;
};

type Ctx = CanvasRenderingContext2D;

// ── Type ──────────────────────────────────────────────────────────────────────

const SERIF = 'SetnayanBoothSerif';
const SANS = 'SetnayanBoothSans';
const serif = (px: number) => `500 ${px}px "${SERIF}"`;
const sans = (weight: 500 | 600, px: number) => `${weight} ${px}px "${SANS}"`;

let fonts: Promise<void> | null = null;
function ensureFonts(): Promise<void> {
  fonts ??= (async () => {
    // Each committed file is the whole weight axis, so one file serves every weight used here.
    const faces = [
      new FontFace(SERIF, `url(${new URL('../../app/_fonts/cormorant-garamond/cormorant-garamond-500.woff2', import.meta.url).href})`, { weight: '500' }),
      new FontFace(SANS, `url(${new URL('../../app/_fonts/hanken-grotesk/hanken-grotesk-500.woff2', import.meta.url).href})`, { weight: '500 600' }),
    ];
    for (const f of await Promise.all(faces.map((x) => x.load()))) document.fonts.add(f);
  })().catch((err: unknown) => {
    fonts = null;
    throw err;
  });
  return fonts;
}

// ── Pictures ──────────────────────────────────────────────────────────────────

const ROSES = '/booth-frames/garden-roses.webp';
const CAPIZ = '/booth-frames/capiz-window.webp';
const FRAME_ART: Partial<Record<BoothFrameKey, string>> = { garden: ROSES, capiz: CAPIZ };
/** A logo on a venue's slow signal is given this long, then the print goes without it. */
const LOGO_WAIT_MS = 6000;

function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    // Asked for CORS-clean, or not at all: a picture without the header fails here instead of tainting the print.
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('booth frame: a picture did not load'));
    im.src = src;
  });
}

const kept = new Map<string, Promise<HTMLImageElement>>();
/** One load per picture; a failure is forgotten, so the next print asks again. */
function picture(src: string): Promise<HTMLImageElement> {
  let p = kept.get(src);
  if (!p) {
    p = loadPicture(src).catch((err: unknown) => {
      kept.delete(src);
      throw err;
    });
    kept.set(src, p);
  }
  return p;
}

/** Pictures a print has already waited for in vain, and until when the next prints do not wait again. */
const missed = new Map<string, number>();
const MISSED_FOR_MS = 60_000;

/**
 * A picture the print can go without: null when it is absent, broken or too slow. One print waits; for the next minute
 * the others go at once without it (a line of guests never waits on a logo), taking it as soon as it has arrived.
 */
async function optionalPicture(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const wait = (missed.get(src) ?? 0) > Date.now() ? 0 : LOGO_WAIT_MS;
  const got = await Promise.race([
    picture(src).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), wait)),
  ]);
  if (got) missed.delete(src);
  else if (wait) missed.set(src, Date.now() + MISSED_FOR_MS);
  return got;
}

/** The mark as a picture source. An SVG with no width/height draws nothing in some browsers, so it is given a size. */
function markSrc(svg: string | null): string | null {
  if (!svg || typeof DOMParser === 'undefined') return null;
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (root.nodeName.toLowerCase() !== 'svg') return null;
  const box = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const w = box.length === 4 && box[2]! > 0 ? box[2]! : parseFloat(root.getAttribute('width') ?? '') || 200;
  const h = box.length === 4 && box[3]! > 0 ? box[3]! : parseFloat(root.getAttribute('height') ?? '') || 200;
  const k = 600 / Math.max(w, h);
  if (box.length !== 4) root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  root.setAttribute('width', String(w * k));
  root.setAttribute('height', String(h * k));
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`;
}

const sizeOf = (s: PoseSource) =>
  s instanceof HTMLImageElement ? { w: s.naturalWidth, h: s.naturalHeight } : { w: s.width, h: s.height };

function canvasOf(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('booth frame: this browser gave no canvas');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/** CINE's black bars never reach paper: the picture between them, on its own canvas. Use on Cine poses only. */
export function withoutCineBars(source: PoseSource): HTMLCanvasElement {
  const { w, h } = sizeOf(source);
  const p = cinePicture(w, h);
  const { canvas, ctx } = canvasOf(p.w, p.h);
  ctx.drawImage(source, p.x, p.y, p.w, p.h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function drawPose(ctx: Ctx, source: PoseSource | undefined, o: Box, empty: string): void {
  if (!source) {
    ctx.fillStyle = empty;
    ctx.fillRect(o.x, o.y, o.w, o.h);
    return;
  }
  const { w, h } = sizeOf(source);
  const c = poseCrop(w, h, o.w / o.h);
  ctx.drawImage(source, c.x, c.y, c.w, c.h, o.x, o.y, o.w, o.h);
}

/** Whole, centred in its box, never stretched. */
function drawContain(ctx: Ctx, im: HTMLImageElement | HTMLCanvasElement, b: Box): void {
  const w = im instanceof HTMLImageElement ? im.naturalWidth || 1 : im.width;
  const h = im instanceof HTMLImageElement ? im.naturalHeight || 1 : im.height;
  const k = Math.min(b.w / w, b.h / h);
  ctx.drawImage(im, b.x + (b.w - w * k) / 2, b.y + (b.h - h * k) / 2, w * k, h * k);
}

/**
 * The mark on a dark photo. A couple's mark is often drawn in dark ink on nothing; there it would vanish, so its shape is
 * inked in the frame's cream instead. A light mark, or one that carries its own filled ground, is drawn as it is.
 */
function markForDark(im: HTMLImageElement, ink: string): HTMLImageElement | HTMLCanvasElement {
  const { canvas, ctx } = canvasOf(im.naturalWidth || 200, im.naturalHeight || 200);
  ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let solid = 0;
  let light = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]! / 255;
    solid += a;
    light += a * (0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
  }
  if (solid === 0 || light / solid > 140 || solid / (d.length / 4) > 0.6) return im;
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

// ── Words ─────────────────────────────────────────────────────────────────────

type Fitted = { lines: string[]; px: number; width: number };

const widest = (ctx: Ctx, lines: readonly string[]) => Math.max(0, ...lines.map((l) => ctx.measureText(l).width));

/** The last resort, after shrinking and wrapping: "Very long na…". */
function ellipsized(ctx: Ctx, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…`).width > max) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** One line if it fits (shrinking from `px` to `min`), else the two lines `split` offers, else cut short. */
function fit(
  ctx: Ctx,
  text: string,
  face: (px: number) => string,
  max: number,
  px: number,
  min: number,
  split: (t: string) => [string, string] | null,
  two: { px: number; min: number },
): Fitted {
  const at = (lines: string[], from: number, to: number): Fitted | null => {
    for (let p = from; p >= to; p -= 1) {
      ctx.font = face(p);
      const width = widest(ctx, lines);
      if (width <= max) return { lines, px: p, width };
    }
    return null;
  };
  const one = at([text], px, min);
  if (one) return one;
  const halves = split(text);
  const both = halves ? at(halves, two.px, two.min) : null;
  if (both) return both;
  ctx.font = face(two.min);
  const lines = (halves ?? [text]).map((l) => ellipsized(ctx, l, max));
  return { lines, px: two.min, width: widest(ctx, lines) };
}

/** Spaced capitals, letter by letter (`ctx.letterSpacing` is missing on older iPhones). Returns the ink's width. */
function tracked(ctx: Ctx, text: string, x: number, y: number, px: number, align: 'left' | 'center', max: number): void {
  const word = text.toUpperCase();
  let size = px;
  const measure = () => {
    ctx.font = sans(500, size);
    const gap = size * 0.26;
    return [...word].reduce((w, ch) => w + ctx.measureText(ch).width + gap, -gap);
  };
  let w = measure();
  while (w > max && size > px * 0.6) {
    size -= 1;
    w = measure();
  }
  let at = align === 'center' ? x - w / 2 : x;
  ctx.textAlign = 'left';
  for (const ch of word) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + size * 0.26;
  }
}

const words = (t: string) => t.replace(/\s+/g, ' ').trim();
/** An address breaks after its slash: "setnayan.com/" over the shop's own part. */
const addressInTwo = (t: string): [string, string] | null => {
  const i = t.indexOf('/');
  return i > 0 && i < t.length - 1 ? [t.slice(0, i + 1), t.slice(i + 1)] : null;
};

/** The shop: its logo, its name over its Setnayan page. `cy` is the middle of the block. Returns its width. */
function drawShop(
  ctx: Ctx,
  look: ShotLook,
  logo: HTMLImageElement | null,
  o: { x: number; cy: number; max: number; ink: string; center?: boolean; name: number; address: number; tile?: string },
): number {
  const mark = logo && !o.center ? 56 : 0;
  const gap = mark ? 14 : 0;
  const max = o.max - mark - gap;
  const name = words(look.shopName);
  const address = printedAddress(look.shopUrl);
  const n = name ? fit(ctx, name, (p) => sans(600, p), max, o.name, o.name - 5, namesInTwo, { px: o.name - 3, min: o.name - 6 }) : null;
  const a = address ? fit(ctx, address, (p) => sans(500, p), max, o.address, o.address - 2, addressInTwo, { px: o.address - 1, min: o.address - 3 }) : null;
  const lead = 1.18;
  const rows = [
    ...(n ? n.lines.map((t) => ({ t, px: n.px, weight: 600 as const, alpha: 1 })) : []),
    ...(a ? a.lines.map((t) => ({ t, px: a.px, weight: 500 as const, alpha: 0.82 })) : []),
  ];
  const height = rows.reduce((h, r) => h + r.px * lead, 0);
  const tx = o.center ? o.x : o.x + mark + gap;
  let y = o.cy - height / 2;
  ctx.save();
  ctx.fillStyle = o.ink;
  ctx.textAlign = o.center ? 'center' : 'left';
  for (const r of rows) {
    ctx.font = sans(r.weight, r.px);
    ctx.globalAlpha = r.alpha;
    ctx.fillText(r.t, tx, y + r.px * 0.92);
    y += r.px * lead;
  }
  ctx.restore();
  if (mark) {
    const b = { x: o.x, y: o.cy - mark / 2, w: mark, h: mark };
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.clip();
    if (o.tile) {
      ctx.fillStyle = o.tile;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    drawContain(ctx, logo!, o.tile ? { x: b.x + 5, y: b.y + 5, w: b.w - 10, h: b.h - 10 } : b);
    ctx.restore();
  }
  return rows.length === 0 ? mark : mark + gap + Math.max(n?.width ?? 0, a?.width ?? 0);
}

/** The code, on its own white tile with two clear modules around it. Every edge lands on a whole pixel, so none is soft. */
async function qrTile(url: string): Promise<(ctx: Ctx, x: number, y: number, size: number, radius?: number) => void> {
  const { default: QRCode } = await import('qrcode');
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  return (ctx, x, y, size, radius = 0) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, radius);
    ctx.fill();
    const edge = (i: number) => Math.round(((i + 2) * size) / (n + 4));
    ctx.fillStyle = '#1A1816';
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (modules.get(r, c)) ctx.fillRect(x + edge(c), y + edge(r), edge(c + 1) - edge(c), edge(r + 1) - edge(r));
      }
    }
  };
}

function storyWords(ctx: Ctx, right: number, y: number, px: number, ink: string): void {
  ctx.font = sans(600, px);
  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  ctx.fillText('Our story', right, y);
  ctx.fillText('and photos', right, y + px * 1.35);
}

// ── The four prints ───────────────────────────────────────────────────────────

type Parts = {
  ctx: Ctx;
  frame: BoothFrame;
  poses: readonly PoseSource[];
  look: ShotLook;
  names: string;
  art: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  mark: HTMLImageElement | null;
  qr: Awaited<ReturnType<typeof qrTile>> | null;
};

/** The names over the date in a band under the photo, with the mark on their left when there is one. */
function namesBand(p: Parts, o: { cx: number; cy: number; max: number; px: number; date: number; ink: string; dateInk: string; mark: number }): void {
  const { ctx } = p;
  const m = p.mark && o.mark ? o.mark : 0;
  const gap = m ? 34 : 0;
  const max = o.max - m - gap;
  const f = p.names ? fit(ctx, p.names, serif, max, o.px, Math.round(o.px * 0.68), namesInTwo, { px: Math.round(o.px * 0.66), min: 30 }) : null;
  const two = f?.lines.length === 2;
  const textW = f?.width ?? 0;
  const left = o.cx - (m + gap + textW) / 2;
  const align = m ? 'left' : 'center';
  const tx = m ? left + m + gap : o.cx;
  if (m) drawContain(ctx, p.mark!, { x: left, y: o.cy - m / 2, w: m, h: m });
  const size = f?.px ?? 0;
  // One line: as drawn. Two lines: tighter, and the pair keeps the band's middle.
  const first = two ? o.cy - size * 0.22 : o.cy + size * 0.1;
  ctx.fillStyle = o.ink;
  ctx.textAlign = align;
  ctx.font = serif(size);
  f?.lines.forEach((l, i) => ctx.fillText(l, tx, first + i * size * 0.96));
  const last = f ? first + (f.lines.length - 1) * size * 0.96 : o.cy - o.date * 0.6;
  if (words(p.look.dateLabel)) {
    ctx.fillStyle = o.dateInk;
    tracked(ctx, words(p.look.dateLabel), tx, last + (two ? o.date * 1.9 : o.date * 1.35 + size * 0.28), o.date, align, Math.max(max, textW));
  }
}

function drawGarden(p: Parts): void {
  const { ctx, frame } = p;
  ctx.fillStyle = '#FBF8F1';
  ctx.fillRect(0, 0, frame.width, frame.height);
  drawPose(ctx, p.poses[0], frame.openings[0]!, '#EFE9DB');
  ctx.strokeStyle = '#B89A62';
  ctx.lineWidth = 2;
  ctx.strokeRect(71, 71, 1658, 868);
  const a = p.art!;
  const h = (w: number) => (w * a.naturalHeight) / a.naturalWidth;
  ctx.drawImage(a, -46, -40, 470, h(470));
  ctx.save();
  ctx.translate(1840, 918);
  ctx.rotate(Math.PI);
  ctx.drawImage(a, 0, 0, 290, h(290));
  ctx.restore();

  const ink = '#5C5344';
  const shop = drawShop(ctx, p.look, p.logo, { x: 84, cy: 1054, max: 440, ink, name: 27, address: 20 });
  if (p.qr) {
    p.qr(ctx, 1544, 968, 172);
    storyWords(ctx, 1526, 1047, 20, ink);
  }
  const side = Math.max(shop, p.qr ? 292 : 0) + 84 + 40;
  namesBand(p, { cx: 900, cy: 1052, max: 1800 - side * 2, px: 88, date: 22, ink: '#3A342B', dateInk: '#7C6C4F', mark: 158 });
}

function drawCapiz(p: Parts): void {
  const { ctx, frame } = p;
  ctx.drawImage(p.art!, 0, 0, frame.width, frame.height);
  ctx.save();
  ctx.shadowColor = 'rgb(60 40 20 / 0.4)';
  // A canvas shadow ignores the scale; the size is read off it, so a preview's shadow is as soft as the print's.
  ctx.shadowBlur = 22 * ctx.getTransform().a;
  ctx.fillStyle = '#5d3f22';
  ctx.fillRect(120, 120, 1560, 960);
  ctx.restore();
  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(123, 123, 1554, 954);
  drawPose(ctx, p.poses[0], frame.openings[0]!, '#EDE4D2');

  const shop = drawShop(ctx, p.look, p.logo, { x: 150, cy: 983, max: 420, ink: '#6A4E30', name: 27, address: 20 });
  if (p.qr) {
    p.qr(ctx, 1490, 903, 160);
    storyWords(ctx, 1474, 976, 18, '#4A3520');
  }
  const side = Math.max(shop, p.qr ? 270 : 0) + 150 + 40;
  // The window is the ornament here: the approved print carries the names alone.
  namesBand(p, { cx: 900, cy: 983, max: 1800 - side * 2, px: 86, date: 21, ink: '#4A3520', dateInk: '#7b5a36', mark: 0 });
}

function drawEvening(p: Parts): void {
  const { ctx, frame } = p;
  const cream = '#F3E6CB';
  drawPose(ctx, p.poses[0], frame.openings[0]!, '#2A241D');
  const g = ctx.createLinearGradient(0, 1800, 0, 940);
  g.addColorStop(0, 'rgb(18 14 10 / 0.94)');
  g.addColorStop(0.34, 'rgb(18 14 10 / 0.94)');
  g.addColorStop(0.58, 'rgb(18 14 10 / 0.62)');
  g.addColorStop(1, 'rgb(18 14 10 / 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 940, 1200, 860);
  ctx.strokeStyle = 'rgb(240 222 184 / 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(47, 47, 1106, 1706);

  const f = p.names ? fit(ctx, p.names, serif, 980, 138, 92, namesInTwo, { px: 112, min: 54 }) : null;
  const lead = (f?.px ?? 0) * 0.98;
  const top = 1369 - ((f?.lines.length ?? 1) - 1) * lead;
  ctx.fillStyle = cream;
  ctx.textAlign = 'center';
  if (f) ctx.font = serif(f.px);
  f?.lines.forEach((l, i) => ctx.fillText(l, 600, top + i * lead));
  if (words(p.look.dateLabel)) tracked(ctx, words(p.look.dateLabel), 600, 1440, 25, 'center', 980);
  if (p.mark) {
    // 138 px names stand 140 px under the mark's foot; smaller names bring it down with them.
    const foot = f ? top - f.px * 0.76 - 36 : 1369;
    drawContain(ctx, markForDark(p.mark, '#EBD9B2'), { x: 526, y: foot - 148, w: 148, h: 148 });
  }
  drawShop(ctx, p.look, p.logo, { x: 96, cy: 1676, max: p.qr ? 640 : 1008, ink: cream, name: 27, address: 20, tile: '#FFFFFF' });
  if (p.qr) {
    p.qr(ctx, 920, 1520, 184, 8);
    storyWords(ctx, 900, 1667, 22, cream);
  }
}

function drawBlackTie(p: Parts): void {
  const { ctx, frame } = p;
  ctx.fillStyle = '#FBF8F1';
  ctx.fillRect(0, 0, frame.width, frame.height);
  frame.openings.forEach((o, i) => drawPose(ctx, p.poses[i], o, '#ECE6D8'));

  const f = p.names ? fit(ctx, p.names, serif, 512, 74, 50, namesInTwo, { px: 58, min: 30 }) : null;
  const two = f?.lines.length === 2;
  ctx.fillStyle = '#2E2A24';
  ctx.textAlign = 'center';
  if (f) ctx.font = serif(f.px);
  f?.lines.forEach((l, i) => ctx.fillText(l, 300, (two ? 1448 : 1486) + i * f.px * 0.96));
  if (words(p.look.dateLabel)) {
    ctx.fillStyle = '#7C6C4F';
    tracked(ctx, words(p.look.dateLabel), 300, two ? 1448 + f!.px * 0.96 + 36 : 1528, 18, 'center', 512);
  }
  if (p.mark) drawContain(ctx, p.mark, { x: 44, y: 1605, w: 132, h: 132 });
  if (p.qr) p.qr(ctx, 406, 1598, 150);
  // The shop sits in the middle of what is left, so a missing mark or code leaves no hole.
  const from = p.mark ? 190 : 44;
  const to = p.qr ? 392 : 556;
  const even = Boolean(p.mark) === Boolean(p.qr);
  drawShop(ctx, p.look, null, { x: even ? (p.mark ? 291 : 300) : (from + to) / 2, cy: 1673, max: to - from, ink: '#5C5344', center: true, name: 22, address: 16 });
}

const DRAW: Record<BoothFrameKey, (p: Parts) => void> = {
  garden: drawGarden,
  evening: drawEvening,
  capiz: drawCapiz,
  black_tie: drawBlackTie,
};

/** Everything a frame needs that comes over the network, before the first shot. Rejects when a face or art is missing. */
export async function warmBoothFrame(frame: BoothFrameKey, look?: Pick<ShotLook, 'shopLogoUrl'>): Promise<void> {
  const art = FRAME_ART[boothFrameOf(frame).key];
  await Promise.all([ensureFonts(), art ? picture(art) : null, import('qrcode'), optionalPicture(look?.shopLogoUrl ?? null)]);
}

/** The print: the frame, its poses, the couple, the shop and the story code — at 300 dpi unless a `scale` is given. */
export async function composeBoothPrint({ frame: key, poses, look, scale = 1 }: ComposeArgs): Promise<HTMLCanvasElement> {
  const frame = boothFrameOf(key);
  const art = FRAME_ART[frame.key];
  const [, artPicture, logo, mark, qr] = await Promise.all([
    ensureFonts(),
    art ? picture(art) : Promise.resolve(null),
    // The strip carries the shop's name and page only, as approved.
    frame.key === 'black_tie' ? Promise.resolve(null) : optionalPicture(look.shopLogoUrl),
    optionalPicture(markSrc(look.monogramSvg)),
    look.storyUrl ? qrTile(look.storyUrl) : Promise.resolve(null),
  ]);
  const { canvas, ctx } = canvasOf(frame.width * scale, frame.height * scale);
  ctx.scale(canvas.width / frame.width, canvas.height / frame.height);
  ctx.textBaseline = 'alphabetic';
  DRAW[frame.key]({ ctx, frame, poses, look, names: words(look.names), art: artPicture, logo, mark, qr });
  return canvas;
}
