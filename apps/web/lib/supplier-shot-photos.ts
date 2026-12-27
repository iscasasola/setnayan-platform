/**
 * 📸 A SHOT HOLDS ITS PHOTOS — the shapes the scanner's screens and its server share (Photobooth / Photoman plan P2,
 * specs 0012_papic/Photobooth_Photoman_Plan_2026-12-11.md §3c; drawings approved by the owner 27 Dec 2026).
 *
 * A shot is a scan session (`supplier_scan_sessions`: one number, its scanned guests). Its photos travel the SAME seat
 * lane as every Papic camera (`saveShot({ lane: 'seat', … scan })`), are paid from the SHOP WALLET, and reach every
 * guest scanned into the shot as a tag. Pure: types and rules only.
 */

import { formatCount } from '@/lib/format-number';

/** What a frame is drawn from. Every part is read from where it already lives; a missing part is null, never invented. */
export type ShotLook = {
  /** "Maria & Jose". */
  names: string;
  /** "12 December 2026" ('' when the event has no date). */
  dateLabel: string;
  shopName: string;
  shopLogoUrl: string | null;
  /** The shop's Setnayan page, in full. */
  shopUrl: string;
  /** The couple's story page, in full: what the frame's QR opens. Null = the event has no page yet. */
  storyUrl: string | null;
  /** The event's monogram as sanitized SVG markup. Null = none saved. */
  monogramSvg: string | null;
};

export type ShotSetup = {
  /** 'locked' = the shop does not hold the Photobooth tool: no photos, the scanner works as before. */
  access: 'open' | 'locked';
  /** This person's supplier camera at this event: `ownerTag` for `saveShot` and `papicUploader().register`. */
  seatToken: string | null;
  ownerTag: string | null;
  /** The shop wallet's Papic credits. Null = could not be read (never drawn as 0). */
  credits: number | null;
  /** "Running low" starts under this: a tenth of the credits a paid month of the tool brings. Null = could not be read. */
  creditsLowAt: number | null;
  look: ShotLook;
};

export type ShotPhotoRow = {
  photoId: string;
  /** A short-lived image address; null = still being prepared, or it could not be read. */
  url: string | null;
  /** Guests it reached (Memories of you). */
  sent: number;
  /** Of those, guests who opened it. */
  seen: number;
};

/** Which shot a photo was taken for: rides the queued shot to the record, so an offline photo keeps its number. */
export type ShotScanRef = { coverageId: number; number: number };

export type ShotPhotoRequest =
  | { op: 'shot_setup'; eventId: string; coverageId: number }
  | { op: 'shot_photos'; eventId: string; coverageId: number; number: number };

export type ShotPhotoReply =
  | { op: 'shot_setup'; result: { ok: true; setup: ShotSetup } | { ok: false; error: string } }
  | { op: 'shot_photos'; result: { ok: true; photos: ShotPhotoRow[] } | { ok: false; error: string } };

/** The camera's one line about the shop's credits (owner 27 Dec 2026). The same steps as the couple's Papic: under a tenth
 *  = running low, none = said plainly. A failed read says so, never 0. */
export function shotCreditsLine(credits: number | null, lowAt: number | null): { tone: 'plain' | 'low' | 'out'; words: string } {
  if (credits === null) return { tone: 'plain', words: 'Couldn’t read your credits just now' };
  if (credits <= 0) return { tone: 'out', words: 'No credits left. Photos wait on this phone.' };
  const left = `${formatCount(credits)} ${credits === 1 ? 'credit' : 'credits'} left`;
  return lowAt !== null && credits < lowAt ? { tone: 'low', words: `Running low · ${left}` } : { tone: 'plain', words: left };
}

/** `paparazzi_seats.sku_code` of a supplier's camera. Never the couple's camera: every couple-side reader leaves it out. */
export const SUPPLIER_CAMERA_SKU = 'SUPPLIER_SHOT_CAMERA';

/** Is this a scan reference the record may use? Anything else is dropped (and a supplier camera then refuses the shot). */
export function shotScanRefOf(raw: unknown): ShotScanRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
  return ok(r.coverageId) && ok(r.number) ? { coverageId: r.coverageId, number: r.number } : null;
}
