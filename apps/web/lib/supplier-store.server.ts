import 'server-only';

import { getTaxonomy } from './taxonomy-db';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { resolveCoverageLabels } from '@/lib/vendor-coverages';
import { readShopTrackerFacts } from '@/lib/shop-badges.server';
import type { TrackerFacts } from '@/lib/shop-badges';
import { readBadgeRewardTracker, readFiveStarCount, readGiftPoints } from '@/lib/badge-rewards.server';
import type { TrackerRewardInput } from '@/lib/badge-rewards';
import { shopBadgeShelf, type ShelfInput, type ShelfTile } from '@/lib/shop-badge-shelf';
import { readGraphUnlockFacts } from '@/lib/graph-unlocks.server';
import { graphUnlocks, type GraphUnlocks } from '@/lib/graph-unlocks';
import { fetchVendorSpecializationSubscription } from '@/lib/vendor-specialization-gate.server';
import { freeWidgetsOpen } from '@/lib/vendor-specialization-gate';
import { MAKER_STORE_TOOLS, PAID_STORE_TOOLS, STORE_TOOL_SKUS, isMakerStoreTool, periodOfSku, readLayout, toolOfSku, toolStatus, type MakerStoreTool, type MakerReceipt, type MakerTrial, type ToolStatus, type PaidStoreTool, type HubOverrides, type StoreLayout, type ToolFacts, type ToolPrice } from '@/lib/supplier-store';
import { nameKey } from '@/lib/hub-tools';
import { readMakerCardRail, readShopMakerSubscriptions } from '@/lib/maya-vault.server';
import type { MakerCardRail } from '@/lib/maker-subscription';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { shareableTools, type ShareableRead } from '@/lib/chat-tool-share-held';

/**
 * 🛍 THE SUPPLIER STORE'S READS (owner 23 Nov 2026 — `lib/supplier-store.ts` holds the words and the states).
 *
 * Every read is honest: a refused read comes back `null` / 'unread' and the screen says "Couldn't load" — never a price,
 * never "not owned", never zero. Money-adjacent reads (orders, the catalog) use the service-role
 * client the buy and the gates use, so the Store and the gate can never disagree about one shop.
 */

/** The shop's layout of its three Store rows (`vendor_profiles.store_layout`); null = the row could not be read. */
export async function readStoreLayout(client: SupabaseClient, vendorProfileId: string): Promise<StoreLayout | null> {
  const { data, error } = await client.from('vendor_profiles').select('store_layout').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error || !data) {
    if (error) logQueryError('readStoreLayout', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return null;
  }
  return readLayout((data as { store_layout?: unknown }).store_layout);
}

/** The shop's service labels (Scanner + suggested tools are decided from them). Empty on a refused read: order only. */
async function readCategoryLabels(client: SupabaseClient, vendorProfileId: string): Promise<string[]> {
  try {
    const [cov, labels] = await Promise.all([
      client.from('vendor_coverages').select('canonical_service').eq('vendor_profile_id', vendorProfileId),
      resolveCoverageLabels(),
    ]);
    if (cov.error) {
      logQueryError('readStoreCategoryLabels', cov.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
      return [];
    }
    return ((cov.data ?? []) as { canonical_service: string | null }[])
      .map((c) => (c.canonical_service ? labels.leafLabel(c.canonical_service) : null))
      .filter((l): l is string => !!l);
  } catch (err) {
    logQueryError('readStoreCategoryLabels', err, { vendor_profile_id: vendorProfileId });
    return [];
  }
}

/**
 * 🟢 The kinds of the shop's ONLINE service cards (`vendor_services.category` where `is_active`) — the card gate's one
 * read (DECISION_LOG 3a2419fd). null = refused: the Toolkit then hides nothing, greys nothing and says so.
 */
async function readOnlineCards(client: SupabaseClient, vendorProfileId: string): Promise<string[] | null> {
  try {
    const { data, error } = await client.from('vendor_services').select('category').eq('vendor_profile_id', vendorProfileId).eq('is_active', true);
    if (error) {
      logQueryError('readStoreOnlineCards', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
      return null;
    }
    return [...new Set(((data ?? []) as { category: string | null }[]).map((r) => (r.category ?? '').trim()).filter(Boolean))];
  } catch (err) {
    logQueryError('readStoreOnlineCards', err, { vendor_profile_id: vendorProfileId });
    return null;
  }
}

/**
 * An admin's saved hub tools per category (`category_hub_settings` = saved, `category_hub_tool_switches` = what is on),
 * keyed by the category's name the table's own way. A refused read falls back to the seed alone — tags only order and
 * suggest, they never lock a tool, so the seed is a safe answer.
 */
export async function readHubOverrides(admin: SupabaseClient): Promise<HubOverrides> {
  try {
    // ⚡ ONE round (supplier walk 24 Nov, every page under 0.7 s): the saved categories' names are read BESIDE the saved
    // rows — only categories that have a saved row (`!inner` on `category_hub_settings.category_id → service_categories.id`)
    // — instead of in a second read after the first, on every Toolkit and Shop page.
    const [set, sw, cats] = await Promise.all([
      admin.from('category_hub_settings').select('category_id'),
      admin.from('category_hub_tool_switches').select('category_id, tool_key'),
      admin.from('service_categories').select('id, label_en, category_hub_settings!inner(category_id)'),
    ]);
    if (set.error || sw.error) {
      logQueryError('readHubOverrides', set.error ?? sw.error, {}, 'graceful_degrade');
      return new Map();
    }
    const ids = ((set.data ?? []) as { category_id: string }[]).map((r) => r.category_id);
    if (ids.length === 0) return new Map();
    if (cats.error) {
      logQueryError('readHubOverrides.categories', cats.error, {}, 'graceful_degrade');
      return new Map();
    }
    const on = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const r of (sw.data ?? []) as { category_id: string; tool_key: string }[]) on.get(r.category_id)?.push(r.tool_key);
    return new Map(((cats.data ?? []) as unknown as { id: string; label_en: string | null }[]).filter((c) => c.label_en && on.has(c.id)).map((c) => [nameKey(c.label_en!), on.get(c.id) ?? []]));
  } catch (err) {
    logQueryError('readHubOverrides', err, {});
    return new Map();
  }
}

type ToolPrices = Partial<Record<PaidStoreTool, ToolPrice>>;
type YearPrices = Partial<Record<MakerStoreTool, ToolPrice>>;

const usable = (r: { price_php: number | string | null; is_active: boolean | null }): ToolPrice => {
  const n = Number(r.price_php);
  return r.is_active === true && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Each paid tool's catalog price (a maker's MONTH row) and each maker's YEAR row (peso, or null when the row has none
 * usable) — one read. null = the catalog was refused.
 */
export async function readStoreCatalog(admin: SupabaseClient): Promise<{ prices: ToolPrices; yearPrices: YearPrices } | null> {
  const { data, error } = await admin.from('vendor_billing_catalog').select('sku_code, price_php, is_active').in('sku_code', STORE_TOOL_SKUS as string[]);
  if (error) {
    logQueryError('readStoreToolPrices', error, {}, 'graceful_degrade');
    return null;
  }
  const prices: ToolPrices = Object.fromEntries(PAID_STORE_TOOLS.map((k) => [k, null]));
  const yearPrices: YearPrices = Object.fromEntries(MAKER_STORE_TOOLS.map((k) => [k, null]));
  for (const r of (data ?? []) as { sku_code: string; price_php: number | string | null; is_active: boolean | null }[]) {
    const k = toolOfSku(r.sku_code);
    if (!k) continue;
    if (periodOfSku(r.sku_code) === 'year' && isMakerStoreTool(k)) yearPrices[k] = usable(r);
    else prices[k] = usable(r);
  }
  return { prices, yearPrices };
}

/** Each paid tool's catalog price (a maker's month row); null = the catalog was refused. */
export async function readStoreToolPrices(admin: SupabaseClient): Promise<ToolPrices | null> {
  return (await readStoreCatalog(admin))?.prices ?? null;
}

/** A timestamp as its Manila calendar day, `YYYY-MM-DD`. */
const manilaDay = (iso: string): string => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * Bought (paid / fulfilled) and in-review (submitted) paid tools; null = refused. A MAKER is owned only while a paid term
 * covers now (`orders.expires_at` > now, written by the database when the order is paid; owner 2026-12-01, e3d4af51), and
 * `heldUntil` is the Manila day its last paid term runs to — the same rule as `vendor_store_tool_open`.
 */
async function readToolOrders(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{
  owned: Set<PaidStoreTool>;
  pending: Set<PaidStoreTool>;
  heldUntil: Partial<Record<MakerStoreTool, string>>;
  trials: Partial<Record<MakerStoreTool, MakerTrial>>;
  receipts: Partial<Record<MakerStoreTool, MakerReceipt[]>>;
} | null> {
  const { data, error } = await admin
    .from('orders')
    .select('service_key, status, expires_at, trial, reference_code, requested_total_php, updated_at')
    .eq('vendor_profile_id', vendorProfileId)
    .in('service_key', STORE_TOOL_SKUS as string[])
    .in('status', ['submitted', 'paid', 'fulfilled']);
  if (error) {
    logQueryError('readStoreToolOrders', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return null;
  }
  const now = Date.now();
  const owned = new Set<PaidStoreTool>();
  const pending = new Set<PaidStoreTool>();
  const ends: Partial<Record<MakerStoreTool, number>> = {};
  const trials: Partial<Record<MakerStoreTool, MakerTrial>> = {};
  const receipts: Partial<Record<MakerStoreTool, MakerReceipt[]>> = {};
  type Row = { service_key: string; status: string; expires_at: string | null; trial?: boolean | null; reference_code?: string | null; requested_total_php?: number | string | null; updated_at?: string | null };
  for (const r of (data ?? []) as Row[]) {
    const k = toolOfSku(r.service_key);
    if (!k) continue;
    // 🧾 A receipt for every charge (owner f22db349): each paid maker period, newest first, links to its receipt page.
    if (isMakerStoreTool(k) && r.trial !== true && (r.status === 'paid' || r.status === 'fulfilled') && r.reference_code) {
      (receipts[k] ??= []).push({ reference: r.reference_code, amount: Number(r.requested_total_php ?? Number.NaN), on: r.updated_at ?? null });
    }
    // 🆓 A maker's free week (owner 2026-12-01, 723109bc): remembered for good (once per maker per shop), open while it runs.
    if (r.trial === true && isMakerStoreTool(k) && r.expires_at) {
      trials[k] = { ends: new Date(r.expires_at).toISOString(), running: new Date(r.expires_at).getTime() > now };
    }
    if (r.status === 'submitted') {
      pending.add(k);
      continue;
    }
    if (!isMakerStoreTool(k)) {
      owned.add(k);
      continue;
    }
    const end = r.expires_at ? new Date(r.expires_at).getTime() : Number.NaN;
    if (!Number.isFinite(end) || end <= now) continue; // a lapsed (or never-stamped) term opens nothing
    owned.add(k);
    ends[k] = Math.max(ends[k] ?? 0, end);
  }
  const heldUntil: Partial<Record<MakerStoreTool, string>> = {};
  for (const k of MAKER_STORE_TOOLS) if (ends[k]) heldUntil[k] = manilaDay(new Date(ends[k]!).toISOString());
  for (const k of MAKER_STORE_TOOLS) receipts[k]?.sort((a, b) => Date.parse(b.on ?? '') - Date.parse(a.on ?? ''));
  return { owned, pending, heldUntil, trials, receipts };
}

/**
 * 🛠 Is the shop on Pro or Ultra now — the plan half of a maker (`vendor_maker_plan_open`, service role; owner 2026-12-01,
 * e3d4af51). null = unread.
 */
async function readMakerPlan(admin: SupabaseClient, vendorProfileId: string): Promise<boolean | null> {
  return admin.rpc('vendor_maker_plan_open', { p_vendor_profile_id: vendorProfileId }).then(
    ({ data, error }) => {
      if (error) {
        logQueryError('readStoreMakerPlan', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
        return null;
      }
      return data === true;
    },
    () => null,
  );
}

/**
 * SUBSCRIBED — is the shop on Plus, Pro or Ultra now? The subscription half of a paid widget (owner a02673ac), the SQL
 * `vendor_pro_tools_included` (service role). null = unread.
 */
async function readSubscribed(admin: SupabaseClient, vendorProfileId: string): Promise<boolean | null> {
  return admin.rpc('vendor_pro_tools_included', { p_vendor_profile_id: vendorProfileId, p_event_id: null }).then(
    ({ data, error }) => {
      if (error) {
        logQueryError('readStoreSubscribed', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
        return null;
      }
      return data === true;
    },
    () => null,
  );
}

/**
 * Do the free widgets open — Verified up? THE rule the day-of gate uses (`freeWidgetsOpen`), on the same row read
 * (`fetchVendorSpecializationSubscription`). An unreadable verification that the tier alone cannot settle = null.
 */
async function readFreeOpen(admin: SupabaseClient, vendorProfileId: string): Promise<boolean | null> {
  const sub = await fetchVendorSpecializationSubscription(admin, vendorProfileId);
  if (freeWidgetsOpen(sub, sub.verified)) return true;
  return sub.verified === null ? null : false;
}

/** Everything a tool row needs — one batch. */
export async function readStoreToolFacts(
  client: SupabaseClient,
  admin: SupabaseClient,
  vendorProfileId: string,
  services: readonly string[],
  /** The shop's layout — or the read of it still on its way: the tool reads below never wait for it to START. */
  layoutOrRead: StoreLayout | null | PromiseLike<StoreLayout | null>,
): Promise<ToolFacts> {
  const [freeOpen, orders, subscribed, makerPlan, catalog, categoryLabels, hubOverrides, papicCapture, cards, taxonomy, layout, makerSubs, cardRail] = await Promise.all([
    readFreeOpen(admin, vendorProfileId),
    readToolOrders(admin, vendorProfileId),
    readSubscribed(admin, vendorProfileId),
    readMakerPlan(admin, vendorProfileId),
    readStoreCatalog(admin),
    readCategoryLabels(client, vendorProfileId),
    readHubOverrides(admin),
    // 📷 The Papic camera is listed only while its privacy switch is on; a refused read keeps it off (fail closed).
    isVendorPapicCaptureEnabled().catch(() => false),
    readOnlineCards(client, vendorProfileId),
    // The card gate joins on the LIVE taxonomy; `getTaxonomy` falls back to the seed itself when the tables are unread.
    getTaxonomy(),
    layoutOrRead,
    // 💳 Makers kept by card and whether the card path is open (owner 2026-12-01, 723109bc) — fail closed.
    readShopMakerSubscriptions(admin, vendorProfileId),
    readMakerCardRail().catch((): MakerCardRail => ({ open: false })),
  ]);
  return {
    freeOpen,
    owned: orders ? orders.owned : null,
    pending: orders ? orders.pending : null,
    subscribed,
    prices: catalog ? catalog.prices : null,
    makerPlan,
    yearPrices: catalog ? catalog.yearPrices : null,
    heldUntil: orders?.heldUntil,
    trials: orders ? orders.trials : null,
    receipts: orders?.receipts,
    makerSubs,
    cardRail,
    picked: layout?.tools ?? null,
    toolsOff: layout?.toolsOff ?? [],
    categoryLabels,
    services,
    hubOverrides,
    papicCapture,
    cards,
    tiles: { map: taxonomy.map, tileLabel: taxonomy.tileLabel },
  };
}

/**
 * 🧰 The tools this shop may share into a chat ("Share from your widgets", DECISION_LOG 2026-11-23 dee66686) — the tool
 * facts above, read with the shop's saved layout, through the one rule (`shareableTools`). Read by the supplier's chat
 * page (the picker) and by the chat send (`sendChatMessageCore`, which refuses a share of a tool not held).
 */
export async function readShareableTools(admin: SupabaseClient, vendorProfileId: string, services: readonly string[]): Promise<ShareableRead> {
  // The service client for every read: the chat proves this person works this shop, and an Account Manager (role
  // agent) must see the same list the send checks — the picker and the check can never disagree about one shop.
  const layout = await readStoreLayout(admin, vendorProfileId);
  return shareableTools(await readStoreToolFacts(admin, admin, vendorProfileId, services, layout));
}

/**
 * 🧰 One paid widget's Toolkit status for a page outside the Toolkit (the 3D booth and the photo challenge on a client's
 * event): the SAME `toolStatus` the Toolkit draws, from the same reads — owned, subscribed, in review, the catalog price.
 * `owned` = open (bought AND subscribed); `resubscribe` = owned, off-plan; `buy` carries the price and `needsPlan`.
 */
export async function readPaidWidgetStatus(admin: SupabaseClient, vendorProfileId: string, tool: PaidStoreTool): Promise<ToolStatus> {
  const [orders, subscribed, makerPlan, catalog] = await Promise.all([
    readToolOrders(admin, vendorProfileId),
    readSubscribed(admin, vendorProfileId),
    isMakerStoreTool(tool) ? readMakerPlan(admin, vendorProfileId) : Promise.resolve(null),
    readStoreCatalog(admin),
  ]);
  return toolStatus(tool, {
    freeOpen: null,
    owned: orders ? orders.owned : null,
    pending: orders ? orders.pending : null,
    subscribed,
    prices: catalog ? catalog.prices : null,
    makerPlan,
    yearPrices: catalog ? catalog.yearPrices : null,
    heldUntil: orders?.heldUntil,
    trials: orders ? orders.trials : null,
    picked: null,
    toolsOff: [],
    categoryLabels: [],
    services: [],
  });
}

const FACTS_UNREAD = Symbol('badge facts unread');

/**
 * The badge tiles — the Shop's own shelf, read the Shop page's way (the tracker's facts, the reward engine beside them).
 * null = nothing could be read ("Couldn't load your badges"). Also hands back the tracker facts for the graph gates.
 */
export async function readStoreBadges(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ tiles: ShelfTile[] | null; facts: TrackerFacts | null; input: ShelfInput | null }> {
  const factsRead: Promise<TrackerFacts | null> = readShopTrackerFacts(vendorProfileId).catch((err: unknown) => {
    logQueryError('readStoreBadges.facts', err, { vendor_profile_id: vendorProfileId });
    return null;
  });
  const rewardsRead: Promise<TrackerRewardInput | null> = readBadgeRewardTracker(
    admin,
    vendorProfileId,
    factsRead.then((f) => (f ? f : Promise.reject(FACTS_UNREAD))),
  ).catch((err: unknown) => {
    if (err !== FACTS_UNREAD) logQueryError('readStoreBadges.rewards', err, { vendor_profile_id: vendorProfileId });
    return null;
  });
  const [facts, rewards] = await Promise.all([factsRead, rewardsRead]);
  // 🏅 The shelf's own input, handed back too: the Awards screen (`lib/shop-awards.ts`) builds on the SAME read.
  const input: ShelfInput | null =
    !facts && !rewards
      ? null
      : {
          counts: rewards?.facts ?? null,
          verified: facts ? facts.verified : (rewards?.facts.verified ?? null),
          granted: rewards?.granted ?? null,
          names: rewards?.names,
        };
  const tiles = input ? shopBadgeShelf(input) : null;
  return { tiles, facts, input };
}

/** Which badge graphs this shop sees — the Analytics section's own rule and reads (one-analytics-section.tsx). */
export async function readStoreGraphUnlocks(admin: SupabaseClient, vendorProfileId: string, facts: Promise<TrackerFacts | null>): Promise<GraphUnlocks> {
  const [unlock, fiveStars, giftPoints, f] = await Promise.all([
    readGraphUnlockFacts(admin, vendorProfileId).catch(() => null),
    readFiveStarCount(admin, vendorProfileId).catch(() => null),
    readGiftPoints(admin, vendorProfileId).catch(() => null),
    facts,
  ]);
  return graphUnlocks({
    kept: unlock ? unlock.kept : null,
    earned: unlock ? unlock.earned : null,
    counts: { completed_bookings: f ? f.completedEvents : null, five_star_reviews: fiveStars, gifts_given: giftPoints },
  });
}
