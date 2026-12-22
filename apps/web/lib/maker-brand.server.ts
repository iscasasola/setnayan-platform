import 'server-only';
import { displayLogoUrl } from '@/lib/uploads';
import { makerShopLogoUrl } from '@/lib/maker-brand';

/**
 * 🏷 THE ONE RULE FOR WHICH SHOP LOGO A MAKER DRAWS — read where every maker opens (Cake, Gown, Shoe, Bag, Jewellery).
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"* (Maker walkthrough 1). The makers drew the shop's
 * logo by two different rules: the Shoe Maker signed an uploaded logo (`r2://…`) and showed it; the Bag, Cake, Gown and
 * Ring makers took only a pasted https URL, so a shop that UPLOADED its logo — the usual way now — saw the Setnayan line in
 * those four and its own logo in the Shoe Maker. One rule now, for all five:
 *
 *   · a pasted plain https URL is drawn as it is (`makerShopLogoUrl`);
 *   · an uploaded logo is signed here through the public-bucket-only signer (`displayLogoUrl` → `displayUrlForStoredAsset`,
 *     which returns null for a private or malformed ref) — the storage key itself never reaches the browser;
 *   · anything else (an http URL, a bare key, a failed sign) is null, and the maker keeps its placeholder.
 *
 * The picture still loads CORS-safe and falls back to the Setnayan mark if it can't be read (plan3d/kit/maker-brand.tsx).
 * 🔒 lib/the-makers-draw-the-shops-own-logo.test.ts
 */
export async function makerShopLogoForOpen(raw: string | null | undefined): Promise<string | null> {
  const plain = makerShopLogoUrl(raw);
  if (plain) return plain;
  if (typeof raw !== 'string' || !raw.trim().startsWith('r2://')) return null;
  return makerShopLogoUrl(await displayLogoUrl({ logo_url: raw.trim() }).catch(() => null));
}
