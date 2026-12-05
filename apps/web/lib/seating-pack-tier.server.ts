import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventHubOwnership } from '@/lib/couple-website-pro';
import { eventSkuActive } from '@/lib/entitlements';
import { EVENT_ULTRA_SKU } from '@/lib/event-ultra';
import { asViewed, asViewedOwnership } from '@/lib/view-as-free.server';
import { seatingPackTierFrom, type SeatingPackTier } from '@/lib/print-seating-pack';

/**
 * 🏕 WHO PRINTS THE SEATING PACK HOW (owner 5 Dec 2026: *"Plain is FREE · Themed is Plus, Pro and Ultra · no Setnayan is
 * for Ultra only"*) — read from the shipped entitlement readers, never a new flag: the whole Hub held (Event Plus, Pro or
 * Ultra — `eventHubOwnership(…).full`, NOT `eventProPlanActive`) and the Ultra
 * plan (`EVENT_ULTRA`). Both as the viewer is SHOWN them (`asViewed`): an internal viewer viewing as free sees the free
 * pack. A read that fails answers "not held" — Plain with the line, never a theme nobody paid for. The rule itself is
 * `seatingPackTierFrom` (pure, unit-held).
 */
export async function seatingPackTier(eventId: string, theme: string | null | undefined): Promise<SeatingPackTier> {
  try {
    const admin = createAdminClient();
    const [holdsTheme, ultra] = await Promise.all([
      asViewedOwnership(eventHubOwnership(admin, eventId))
        .then((o) => o.full)
        .catch(() => false),
      asViewed(eventSkuActive(admin, eventId, EVENT_ULTRA_SKU).catch(() => false)),
    ]);
    return seatingPackTierFrom({ holdsTheme, ultra, theme });
  } catch (err) {
    console.error('[seating-pack-tier] the plan could not be read — the pack prints Plain', String(err));
    return seatingPackTierFrom({ holdsTheme: false, ultra: false, theme });
  }
}
