import 'server-only';
import QRCode from 'qrcode';
import { shopPath } from '@/lib/shop-address';

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');
/** A printed QR's ink and paper — the review QR and the crew QR, one pair. */
export const QR_COLOURS = { dark: '#1B1A17', light: '#FBFBFA' } as const;

/**
 * The guest-review QR (owner, 6 Nov · prototype § 8 Door 1) opens THE GUEST FORM for this shop at THIS event. The event
 * rides the code because a shop serves many events and a guest at two of them must never be guessed wrong. Null until
 * the shop has its page address. Drawn on Hub › Set up and on the live event page, from here alone.
 */
export async function guestReviewQr(slug: string | null | undefined, eventId: string): Promise<{ qrSvg: string; reviewUrl: string } | null> {
  if (!slug) return null;
  const reviewUrl = `${SITE_URL}${shopPath(slug)}/guest-review?event=${encodeURIComponent(eventId)}`;
  const qrSvg = await QRCode.toString(reviewUrl, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, width: 200, color: QR_COLOURS });
  return { qrSvg, reviewUrl };
}
