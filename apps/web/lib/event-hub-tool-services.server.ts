import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { ADD_ONS } from '@/lib/add-ons-catalog';
import { addOnOfferedForEvent, addOnSellableNow } from '@/lib/add-on-event-scope';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventOwnsSku, eventSkuActive } from '@/lib/entitlements';
import { HOME_PAID_SKU, paidRow } from '@/lib/home-first-screen';
import { homePaidFacts, type HomeSkuRead } from '@/lib/home-paid-services';
import { resolveSetnayanAiPaywallEnabled } from '@/lib/integration-config';
import { resolveSetnayanAiDisplayPricePhp } from '@/lib/setnayan-ai-server';
import { eventOwnsSetnayanAi, isSetnayanAiActiveForEvent, setnayanAiOffered } from '@/lib/setnayan-ai';
import { SERVICE_NAMES } from '@/lib/service-names';
import type { EventTypeProfile } from '@/lib/event-type-profile';
import { HUB_TOOL_SERVICE_KEYS, hubToolServiceLine, type HubToolService, type HubToolServiceKey } from '@/lib/event-hub-tools';

/**
 * lib/event-hub-tool-services.server.ts — HUB › TOOLS' FOUR SERVICE TILES (owner 1 Dec 2026, answer 5: "Your services"
 * leave Today for Hub › Tools — the same cards, moved).
 *
 * 🔑 THE SAME READS TODAY MADE, THE SAME BUILDER. Owned is the feature gate's answer (`eventSkuActive` — the read each
 * service's own page uses), a waiting payment is `eventOwnsSku`, Setnayan AI is `isSetnayanAiActiveForEvent` (its
 * paywall) and is shown only where the event has suppliers on, or already owns it (`setnayanAiOffered`). Which services
 * this event is offered and where each opens is `homePaidFacts` → `paidRow` — Today's own builder, not a copy. No price
 * is read: a tile never shows one (the service's page does).
 *
 * ⚖ A failed read is SAID ("Couldn’t read"), never "Not added" — `paidRow` turns an unread gate into 'unread'.
 */
export async function readEventHubToolServices(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    eventType: string | null;
    communityId: string | null;
    profile: EventTypeProfile;
    /** The event is over — day-of services are no longer sold (`addOnSellableNow`). */
    after: boolean;
    /** `events.planning_mode`, `setnayan_ai_active(_until)` — Setnayan AI's own gate reads them. */
    event: { planning_mode?: string | null; setnayan_ai_active?: boolean | null; setnayan_ai_active_until?: string | null };
    /** What the event needs (`suppliers` decides whether Setnayan AI is offered). */
    needs: { suppliers: boolean };
  },
): Promise<HubToolService[]> {
  const { eventId } = input;
  const ent = await eventEntitlementClient(eventId).catch(() => null);
  const skuRead = async (sku: string): Promise<HomeSkuRead | null> => {
    if (!ent) return null;
    const active = await eventSkuActive(ent, eventId, sku).catch((): null => null);
    const pending = active === false ? await eventOwnsSku(ent, eventId, sku).catch((): null => null) : false;
    return { active, pending };
  };
  const [live, music, booth, aiPending, paywallOn, aiPricePhp] = await Promise.all([
    skuRead(HOME_PAID_SKU.live),
    skuRead(HOME_PAID_SKU.music),
    skuRead(HOME_PAID_SKU.booth),
    ent ? eventOwnsSku(ent, eventId, HOME_PAID_SKU.ai).catch((): null => null) : Promise.resolve(null),
    resolveSetnayanAiPaywallEnabled().catch((): null => null),
    resolveSetnayanAiDisplayPricePhp(supabase, input.eventType ?? 'wedding').catch(() => 0),
  ]);
  /* 🧭 Setnayan AI only with suppliers on — unless the event already owns it (Today's rule, 2026-10-26). */
  const aiOffered = setnayanAiOffered(input.needs);
  const aiShown = aiOffered || eventOwnsSetnayanAi(input.event) || aiPending === true;
  const aiActive = paywallOn === null ? null : isSetnayanAiActiveForEvent(input.event, { paywallEnabled: paywallOn });
  const reads: Record<string, HomeSkuRead | null> = {
    [HOME_PAID_SKU.live]: live,
    [HOME_PAID_SKU.music]: music,
    [HOME_PAID_SKU.booth]: booth,
    [HOME_PAID_SKU.ai]: aiShown ? { active: aiActive, pending: aiActive === false ? aiPending : false } : { active: false, pending: false },
  };
  const facts = homePaidFacts({
    eventId,
    catalogue: ADD_ONS,
    reads,
    prices: new Map(),
    offered: (a) => addOnOfferedForEvent(a, input.profile, input.communityId),
    sellableNow: (e) => addOnSellableNow(e, input.after ? 'after' : 'plan'),
    aiSellable: aiPricePhp > 0 && aiOffered,
    refusesPath: () => false,
  });
  const names: Record<HubToolServiceKey, keyof typeof SERVICE_NAMES> = {
    live: 'live-studio',
    music: 'music-maker',
    booth: 'patiktok',
    ai: 'setnayan-ai',
  };
  const out: HubToolService[] = [];
  for (const key of HUB_TOOL_SERVICE_KEYS) {
    const row = paidRow(key, facts[key], eventId);
    if (!row) continue;
    const name = SERVICE_NAMES[names[key]];
    out.push({ key, name: name.plain, brand: name.brand, line: hubToolServiceLine(key, row), href: row.href, state: row.state });
  }
  return out;
}
