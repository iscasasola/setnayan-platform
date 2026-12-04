import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import { heroMarkSvg } from '@/lib/hero-monogram-data';
import { getPrimaryColor, sanitizeRolePalette } from '@/lib/mood-board';
import { initialsFor } from '@/lib/conversation-list';
import { logoFileMark, logoFileSvg } from '@/lib/logo-files';

/**
 * 🪪 THE LOGO TILE'S FACE — what the dashboard's two doors to "Your logo" draw (owner 3 Dec 2026, approved drawing
 * `logo_dashboard_2026-12-03_fable.html` v2): Today's cover-band tile (48 px, 28 px once pinned) and Event Details ›
 * Logo / monogram's thumbnail.
 *
 * It is the logo guests see (`heroMarkSvg`: the Maker composition first, the upload only while none exists, the
 * reception ink, the "use our names" switch honoured) — drawn STILL and centred in a square (the file set's own
 * flattener), so a moving or off-centre composition reads as one small mark. A mark the flattener cannot keep (live
 * text) is shown as it is. No logo → `src` null, and the tile draws the couple's initials, dashed.
 *
 * Pure: the row comes from the render's one event read (`DASHBOARD_ROW_CARRIES`), so the tile costs no request.
 */

/** The columns the face is drawn from — every one carried by the dashboard's one event row. */
export const LOGO_TILE_READS = 'display_name, monogram_custom_svg, monogram_uploaded_svg, role_palette, logo_wanted';

export type LogoTileFace = { src: string | null; initials: string };

export type LogoTileRow = {
  display_name?: string | null;
  monogram_custom_svg?: string | null;
  monogram_uploaded_svg?: string | null;
  role_palette?: unknown;
  logo_wanted?: boolean | null;
};

const DEFAULT_INK = '#1e2229';
const HEX = /^#[0-9a-f]{6}$/i;

/** The reception ink the hero paints the logo in — the files' fallback for parts that carry no colour of their own. */
export function logoInkOf(row: { role_palette?: unknown }): string {
  const ink = getPrimaryColor(sanitizeRolePalette(row.role_palette), 'reception');
  return ink && HEX.test(ink) ? ink.toLowerCase() : DEFAULT_INK;
}

export function logoTileFace(row: LogoTileRow | null | undefined): LogoTileFace {
  const initials = initialsFor((row?.display_name ?? '').trim()).slice(0, 2);
  if (!row) return { src: null, initials };
  const mark = heroMarkSvg(row);
  if (!mark) return { src: null, initials };
  const flat = logoFileMark(mark);
  const svg = flat ? logoFileSvg(flat, { ink: null, fallbackInk: logoInkOf(row), background: null, size: 96 }) : mark;
  return { src: bespokeSvgToDataUri(svg), initials };
}
