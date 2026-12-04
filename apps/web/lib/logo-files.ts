/**
 * 📥 THE COUPLE'S LOGO AS FILES — the one builder for every downloaded or sent logo file (owner 3 Dec 2026:
 * "a built-in way to download it and send it to suppliers" — cake, invitations, signage).
 *
 * WHICH MARK: never decided here. The caller passes the mark `heroMarkSvg` resolved (lib/hero-monogram-data.ts →
 * `resolveEventMonogramSvg`: the Maker composition first, the upload only while none exists, safety-gated, painted in
 * the reception ink) — the logo guests see on the Event Hub, never the Maker's unapplied draft.
 *
 * HOW IT IS DRAWN: through `flattenSvgMark` (lib/print-mark.ts), the print set's own flattener — transforms baked,
 * motion attributes gone, shapes as plain paths. A file is a still, so the draw-on reveal must not leave it half
 * written. A mark the flattener cannot draw faithfully gives null, and the caller says so; it never ships half a logo.
 *
 * PURE. No I/O — the phone rasterises it for Download, the server (sharp) for Send.
 */
import { flattenSvgMark, type FlatMark } from '@/lib/print-mark';

/** Print size: 3000 px = 10 in at 300 dpi, enough for a cake topper, an invitation or a tarpaulin corner. */
export const LOGO_PRINT_PX = 3000;

/** Room around the ink, as a share of the square's side, so a printer never trims a stroke. */
export const LOGO_FILE_PAD = 0.06;

/** The colour choices. `own` = as guests see it; `event` = the event's monogram colour. */
export const LOGO_FILE_INKS = ['own', 'event', 'black', 'white'] as const;
export type LogoFileInk = (typeof LOGO_FILE_INKS)[number];

export const LOGO_FILE_KINDS = ['png', 'png-white', 'svg'] as const;
export type LogoFileKind = (typeof LOGO_FILE_KINDS)[number];

const BLACK = '#000000';
const WHITE = '#ffffff';
const HEX = /^#[0-9a-f]{6}$/i;

/** The resolved mark → flat outlines for a file, or null when it cannot be drawn as a still. */
export function logoFileMark(markSvg: string | null | undefined): FlatMark | null {
  return flattenSvgMark(markSvg);
}

/** The one ink a single-colour choice paints every part in; null = keep each part's own colour. */
export function logoFileInkHex(ink: LogoFileInk, eventColour: string | null | undefined): string | null {
  if (ink === 'black') return BLACK;
  if (ink === 'white') return WHITE;
  if (ink === 'event') return eventColour && HEX.test(eventColour) ? eventColour.toLowerCase() : null;
  return null;
}

/** May this colour choice be offered? `event` only when the event has a valid monogram colour. */
export function logoFileInkOffered(ink: LogoFileInk, eventColour: string | null | undefined): boolean {
  return ink !== 'event' || logoFileInkHex('event', eventColour) !== null;
}

const fmt = (n: number) => Number(n.toFixed(3)).toString();

/**
 * The square, still SVG text of the logo: the ink centred with `LOGO_FILE_PAD` of room, every part painted in `ink`
 * (or its own colour), an optional solid ground. A part with no colour of its own (`currentColor`) takes `ink`, or the
 * `fallbackInk` the caller names (the hero's ink), never an invented colour.
 */
export function logoFileSvg(
  flat: FlatMark,
  opts: { ink: string | null; fallbackInk: string; background: string | null; size?: number },
): string {
  const size = opts.size ?? LOGO_PRINT_PX;
  const { x, y, w, h } = flat.bounds;
  const side = Math.max(w, h) / (1 - 2 * LOGO_FILE_PAD);
  const vx = x + w / 2 - side / 2;
  const vy = y + h / 2 - side / 2;
  const ground = opts.background
    ? `<rect x="${fmt(vx)}" y="${fmt(vy)}" width="${fmt(side)}" height="${fmt(side)}" fill="${opts.background}"/>`
    : '';
  const paths = flat.parts
    .map((p) => {
      const fill = opts.ink ?? p.fill ?? opts.fallbackInk;
      return `<path d="${p.d}" fill="${fill}"${p.evenOdd ? ' fill-rule="evenodd"' : ''}/>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="${fmt(vx)} ${fmt(vy)} ${fmt(side)} ${fmt(side)}">${ground}${paths}</svg>`
  );
}

/** `cale-ice-logo-3000.png`, `cale-ice-logo-3000-white-bg-black.png`, `cale-ice-logo-event-colour.svg` … — named
 *  after the event, as the approved drawing names them. */
export function logoFileName(slug: string | null | undefined, kind: LogoFileKind, ink: LogoFileInk): string {
  const base = (slug ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'event';
  const inkPart = ink === 'own' ? '' : ink === 'event' ? '-event-colour' : `-${ink}`;
  if (kind === 'svg') return `${base}-logo${inkPart}.svg`;
  return `${base}-logo-${LOGO_PRINT_PX}${kind === 'png-white' ? '-white-bg' : ''}${inkPart}.png`;
}

/** The file's ground: white only for "PNG · on white"; SVG and the plain PNG stay clear. */
export function logoFileBackground(kind: LogoFileKind): string | null {
  return kind === 'png-white' ? WHITE : null;
}

/** ⬆ "Upload your own" (owner 3 Dec 2026, the "Your logo" sheet) — the Maker's own Logo address (the one Change / Make
 *  your logo use), asking the editor to open on Add a layer with Image marked (`maker-logo.tsx` `add`). */
export function logoUploadHref(maker: string): string {
  return `${maker}${maker.includes('?') ? '&' : '?'}add=image`;
}
