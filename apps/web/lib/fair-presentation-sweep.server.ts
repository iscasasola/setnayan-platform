import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { loadClaimWordsFor } from '@/lib/service-card-checks.server';
import { fairSweepItems, type SweepItem } from '@/lib/fair-presentation-sweep';
import { VENDOR_PACKAGE_SELECT } from '@/lib/vendor-packages';

/**
 * 🚫 THE ONE READ OF THE FAIR-NAME SWEEP (owner 2026-11-08, Build 2 item (5); moved here 1 Dec 2026 so Today's
 * "Fix the name" rows and the Shop's sweep read the same thing). The word list + this shop's allowances, its cards and
 * its bundles, in parallel; every live name asked the editors' checks (`fairSweepItems`).
 *
 * `unread` names each part that could not be read — the caller says so, never "all names are fine".
 */
export async function readFairSweep(
  supabase: SupabaseClient,
  i: { vendorProfileId: string; shopName: string | null; tagline: string | null },
): Promise<{ items: SweepItem[]; unread: string[] }> {
  const [words, cards, packages] = await Promise.all([
    loadClaimWordsFor(i.vendorProfileId), // never throws — unread is `null`, logged where read
    supabase.from('vendor_services').select('vendor_service_id, title, is_active').eq('vendor_profile_id', i.vendorProfileId),
    supabase.from('vendor_packages').select(VENDOR_PACKAGE_SELECT).eq('vendor_profile_id', i.vendorProfileId),
  ]);
  if (cards.error) logQueryError('readFairSweep.cards', cards.error, { vendorProfileId: i.vendorProfileId }, 'graceful_degrade');
  if (packages.error) logQueryError('readFairSweep.packages', packages.error, { vendorProfileId: i.vendorProfileId }, 'graceful_degrade');
  const items = fairSweepItems(
    {
      shopName: i.shopName,
      tagline: i.tagline,
      cards: ((cards.data ?? []) as { vendor_service_id: string; title: string | null; is_active: boolean | null }[]).map((c) => ({
        id: c.vendor_service_id,
        title: c.title,
        live: c.is_active === true,
      })),
      packages: ((packages.data ?? []) as { package_id: string; package_name: string | null; is_active: boolean | null }[]).map((p) => ({
        id: p.package_id,
        name: p.package_name,
        live: p.is_active === true,
      })),
    },
    words,
  );
  const unread = [words === null ? 'the word list' : null, cards.error ? 'your cards' : null, packages.error ? 'your bundles' : null].filter(
    (x): x is string => x !== null,
  );
  return { items, unread };
}
