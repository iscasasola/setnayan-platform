import { parseClientRef, vendorContractFilePolicy } from '@/lib/r2-client-ref';

/**
 * 📄 A CONTRACT'S FILE, OPENED — the one way every page links to it (whole-event walk, 30 Dec 2026).
 *
 * The PDF lives in the PRIVATE contracts bucket under the shop's own folder. The upload stored `publicUrlFor(…)` — an
 * address on the public media host, where the file is not — and four pages linked to it as it was, so "View / download"
 * opened a "not found" page for the couple and the shop alike.
 *
 * Reads both shapes: the `r2://` ref written now, and the old address in rows already saved. Like a deposit receipt
 * (`deposit-proof.server.ts`) it is an ALLOW-LIST: a shop's session can write this column, so anything that is not a
 * file in THAT shop's folder gives no link at all. `vendor_profile_id` comes from the row the reader was allowed to read.
 */
const OLD_SEGMENT = '/setnayan-vendor-contracts/';

/** The stored value as a ref in this shop's contract folder, or null. Pure. */
export function contractFileRef(fileUrl: string | null | undefined, vendorProfileId: string | null | undefined): string | null {
  if (typeof fileUrl !== 'string' || !vendorProfileId) return null;
  let ref = fileUrl.trim();
  if (/^https?:\/\//i.test(ref)) {
    const at = ref.indexOf(OLD_SEGMENT);
    if (at === -1) return null;
    try {
      ref = `r2:/${OLD_SEGMENT}${decodeURIComponent(ref.slice(at + OLD_SEGMENT.length))}`;
    } catch {
      return null;
    }
  }
  return parseClientRef(ref, vendorContractFilePolicy(vendorProfileId)) ? ref : null;
}
