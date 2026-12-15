import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readStoreBadges } from '@/lib/supplier-store.server';
import { readPartnerFacts, readShopSeals } from '@/lib/shop-seals.server';
import { judgeVerifiedPartner } from '@/lib/shop-seals';
import type { ShelfTile } from '@/lib/shop-badge-shelf';
import { awardsModel, type AwardsInput, type AwardsModel, type PartnerRules, type SealRows } from '@/lib/shop-awards';

/**
 * 🏆 THE AWARDS READ — ONE BATCH (owner 14 Dec 2026; drawing `build-sessions/2026-12-14-awards/awards.html`). Every part
 * is a shipped reader, started at once and awaited once (house rule 16):
 *   · the badges: `readStoreBadges` — the Shop shelf's own read (the reward engine's counts, the shop's rewards);
 *   · the seals: `readShopSeals` — THE one seals reader (stored rows + hand-set ones);
 *   · Verified Partner's ten rules: `readPartnerFacts` → `judgeVerifiedPartner`.
 * Nothing is counted here. A part that fails is null and the model says "Couldn't load" for it — never 0, never
 * "Not yet". `model` null = the badges could not be read at all (the screen shows its read-failed state).
 */
export type ShopAwardsRead = {
  model: AwardsModel | null;
  /** The Shop shelf's tiles (the picker for what shows on the Shop reads them). */
  tiles: ShelfTile[] | null;
  input: AwardsInput | null;
};

export async function readShopAwards(admin: SupabaseClient, vendorProfileId: string): Promise<ShopAwardsRead> {
  const [badges, seals, partner] = await Promise.all([
    readStoreBadges(admin, vendorProfileId).catch((err: unknown) => {
      logQueryError('readShopAwards.badges', err, { vendor_profile_id: vendorProfileId });
      return { tiles: null, facts: null, input: null };
    }),
    // The second argument only shapes `seals` (Verified Partner replacing Verified on the shop page); this screen reads
    // the stored rows and keeps Setnayan Verified lit from the shelf's own live verification (controller, 14 Dec).
    readShopSeals(vendorProfileId, false).catch((err: unknown) => {
      logQueryError('readShopAwards.seals', err, { vendor_profile_id: vendorProfileId });
      return null;
    }),
    readPartnerFacts(vendorProfileId).catch((err: unknown) => {
      logQueryError('readShopAwards.partner', err, { vendor_profile_id: vendorProfileId });
      return null;
    }),
  ]);
  if (!badges.input) return { model: null, tiles: badges.tiles, input: null };
  const sealRows: SealRows = seals ? seals.rows : null;
  // The partner counters come from one RPC: when it was refused every counted rule is unread — say "Couldn't load".
  const partnerRules: PartnerRules = partner && partner.bookedTotalPhp !== null ? judgeVerifiedPartner(partner).rules : null;
  const input: AwardsInput = { shelf: badges.input, seals: sealRows, partner: partnerRules };
  return { model: awardsModel(input), tiles: badges.tiles, input };
}
