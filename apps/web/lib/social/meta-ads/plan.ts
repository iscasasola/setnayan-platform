/**
 * META ADS · WHAT AN AD ASKS META FOR, AND WHAT AUTO PICKS — pure, no I/O.
 *
 * Goals (owner 30 Nov, the 9 "Choose ad type" cards sorted in the stage-1 plan):
 *   traffic         "Get people to the site"            OUTCOME_TRAFFIC · link clicks (no pixel)
 *   engagement      "Get more people to react, comment, share" OUTCOME_ENGAGEMENT on the post itself
 *   page_followers  "Get more Page followers"           OUTCOME_ENGAGEMENT · Page likes
 *   awareness       "Reach more people"                 OUTCOME_AWARENESS · reach (manual only)
 * Messages, calls, leads, subscribers and app installs are deliberately absent.
 *
 * Targeting: location and minimum age are hard limits; interests are suggestions
 * (Meta's Advantage+ audience may widen them). Every location key and interest id
 * comes from Meta's own search — never typed here — because Meta retires them.
 */
import type { AdBucket } from './money';

export type AdGoal = 'traffic' | 'engagement' | 'page_followers' | 'awareness';
export const AD_GOALS: readonly AdGoal[] = ['traffic', 'engagement', 'page_followers', 'awareness'];

export const GOAL_LABEL: Readonly<Record<AdGoal, string>> = {
  traffic: 'Get people to the site',
  engagement: 'Get more people to react, comment, share',
  page_followers: 'Get more Page followers',
  awareness: 'Reach more people',
};

export const BUCKET_LABEL: Readonly<Record<AdBucket, string>> = {
  supplier: 'Supplier posts',
  host: 'Host posts',
  did_well: '8 PM posts',
};

/** What one goal asks Meta for. */
export function metaGoal(goal: AdGoal): {
  objective: string;
  optimization_goal: string;
  destination_type?: string;
  needsPagePromotedObject: boolean;
} {
  switch (goal) {
    case 'traffic':
      return { objective: 'OUTCOME_TRAFFIC', optimization_goal: 'LINK_CLICKS', destination_type: 'WEBSITE', needsPagePromotedObject: false };
    case 'engagement':
      return { objective: 'OUTCOME_ENGAGEMENT', optimization_goal: 'POST_ENGAGEMENT', destination_type: 'ON_POST', needsPagePromotedObject: false };
    case 'page_followers':
      return { objective: 'OUTCOME_ENGAGEMENT', optimization_goal: 'PAGE_LIKES', destination_type: 'ON_PAGE', needsPagePromotedObject: true };
    case 'awareness':
      return { objective: 'OUTCOME_AWARENESS', optimization_goal: 'REACH', needsPagePromotedObject: false };
  }
}

// ── Audience ────────────────────────────────────────────────────────────────

export type AdLocation = {
  /** Meta's own geo key, from its location search. */
  key: string;
  name: string;
  type: 'region' | 'city';
  /** Cities only: a radius around the city, in km. */
  radius_km?: number;
};

export type AdInterest = { id: string; name: string };

export type AdAudience = {
  locations: AdLocation[];
  age_min: number;
  age_max: number;
  interests: AdInterest[];
};

/** Meta's own age bounds for ads. */
export const META_AGE_MIN = 18;
export const META_AGE_MAX = 65;

/** A plain-English reason the audience can't be sent, or null when it can. */
export function audienceProblem(a: AdAudience | null | undefined): string | null {
  if (!a || !Array.isArray(a.locations) || a.locations.length === 0) return 'Pick at least one place.';
  if (!Number.isInteger(a.age_min) || !Number.isInteger(a.age_max)) return 'Set the age range.';
  if (a.age_min < META_AGE_MIN || a.age_max > META_AGE_MAX || a.age_min > a.age_max) {
    return `Ages run from ${META_AGE_MIN} to ${META_AGE_MAX}, youngest first.`;
  }
  return null;
}

/** The Marketing API `targeting` spec for an audience. */
/** The highest minimum age Meta lets an Advantage+ audience hold as a hard control. */
export const ADVANTAGE_MAX_AGE_MIN_CONTROL = 25;

export function targetingSpec(a: AdAudience): Record<string, unknown> {
  const regions = a.locations.filter((l) => l.type === 'region').map((l) => ({ key: l.key }));
  const cities = a.locations
    .filter((l) => l.type === 'city')
    .map((l) => ({ key: l.key, radius: Math.max(10, Math.min(80, Math.round(l.radius_km ?? 10))), distance_unit: 'kilometer' }));
  const geo: Record<string, unknown> = {};
  if (regions.length) geo.regions = regions;
  if (cities.length) geo.cities = cities;
  // Advantage+ audience (on below) only accepts age CONTROLS of min ≤ 25 and max 65; a tighter range
  // is refused. The preset's range stays the owner's intent and is sent as Meta's suggestion instead.
  const spec: Record<string, unknown> = {
    geo_locations: geo,
    age_min: Math.min(a.age_min, ADVANTAGE_MAX_AGE_MIN_CONTROL),
    age_max: 65,
    age_range: [a.age_min, a.age_max],
    targeting_automation: { advantage_audience: 1 },
  };
  if (a.interests.length) spec.flexible_spec = [{ interests: a.interests.map((i) => ({ id: i.id, name: i.name })) }];
  return spec;
}

/** Parse an audience preset from JSON (settings or a form), dropping anything malformed. */
export function parseAudience(raw: unknown): AdAudience | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const locations = Array.isArray(r.locations)
    ? (r.locations as unknown[]).flatMap((l): AdLocation[] => {
        if (!l || typeof l !== 'object') return [];
        const o = l as Record<string, unknown>;
        if (typeof o.key !== 'string' || !o.key || typeof o.name !== 'string') return [];
        const type = o.type === 'city' ? 'city' : o.type === 'region' ? 'region' : null;
        if (!type) return [];
        const radius = typeof o.radius_km === 'number' && Number.isFinite(o.radius_km) ? o.radius_km : undefined;
        return [{ key: o.key, name: o.name, type, ...(type === 'city' && radius ? { radius_km: radius } : {}) }];
      })
    : [];
  const interests = Array.isArray(r.interests)
    ? (r.interests as unknown[]).flatMap((i): AdInterest[] => {
        if (!i || typeof i !== 'object') return [];
        const o = i as Record<string, unknown>;
        return typeof o.id === 'string' && o.id && typeof o.name === 'string' ? [{ id: o.id, name: o.name }] : [];
      })
    : [];
  const age_min = typeof r.age_min === 'number' ? r.age_min : META_AGE_MIN;
  const age_max = typeof r.age_max === 'number' ? r.age_max : META_AGE_MAX;
  return { locations, interests, age_min, age_max };
}

// ── Which bucket a queue post belongs to ────────────────────────────────────

export type PostForPicking = {
  post_id: string;
  source_type: string;
  slot: string | null;
  link_url: string | null;
  facebook_post_id: string | null;
  /** When it went out (or is due). */
  scheduled_for: string | null;
  title: string;
  body: string;
};

const SUPPLIER_SOURCES = new Set(['vendor_feature', 'supplier_badge']);
/** A Door that speaks to suppliers: opening a shop, or the suppliers' pages. */
const SUPPLIER_DOOR = /\/(open-shop|for-suppliers|vendor|vendors|suppliers?)(\/|\?|#|$)/i;

/**
 * Supplier posts → 50%, host posts with a Door → 30% (owner 28 Nov). A post with
 * no Door and no supplier source is neither; only the 8 PM rule can pick it.
 */
export function postBucket(p: Pick<PostForPicking, 'source_type' | 'link_url'>): 'supplier' | 'host' | null {
  if (SUPPLIER_SOURCES.has(p.source_type)) return 'supplier';
  const link = (p.link_url ?? '').trim();
  if (!link) return null;
  return SUPPLIER_DOOR.test(link) ? 'supplier' : 'host';
}

// ── Auto picks ──────────────────────────────────────────────────────────────

export type Engagement = { reactions: number; comments: number; shares: number };

export type AutoPick = { bucket: AdBucket; goal: AdGoal; post: PostForPicking };

/** How far back each rule looks. */
export const DID_WELL_LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;
export const FRESH_POST_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The best candidate for each bucket, or none. Pure: the caller fetches published
 * posts, their engagement and the posts already boosted this month.
 *   supplier  newest published supplier post of the last 7 days
 *   host      newest published host post (with a Door) of the last 7 days
 *   did_well  the 8 PM post of the last 3 days with the most comments + shares (at least one)
 */
export function candidatesByBucket(input: {
  posts: readonly PostForPicking[];
  engagement: ReadonlyMap<string, Engagement>;
  boostedThisMonth: ReadonlySet<string>;
  rules: Readonly<Record<AdBucket, boolean>>;
  now: Date;
}): Partial<Record<AdBucket, AutoPick>> {
  const nowMs = input.now.getTime();
  const fresh = input.posts.filter(
    (p) =>
      p.facebook_post_id &&
      !input.boostedThisMonth.has(p.post_id) &&
      p.scheduled_for &&
      Date.parse(p.scheduled_for) <= nowMs,
  );
  const newest = (a: PostForPicking, b: PostForPicking) => Date.parse(b.scheduled_for!) - Date.parse(a.scheduled_for!);
  const out: Partial<Record<AdBucket, AutoPick>> = {};

  if (input.rules.supplier) {
    const p = fresh
      .filter((x) => nowMs - Date.parse(x.scheduled_for!) <= FRESH_POST_LOOKBACK_MS && postBucket(x) === 'supplier')
      .sort(newest)[0];
    if (p) out.supplier = { bucket: 'supplier', goal: 'traffic', post: p };
  }
  if (input.rules.host) {
    const p = fresh
      .filter((x) => nowMs - Date.parse(x.scheduled_for!) <= FRESH_POST_LOOKBACK_MS && postBucket(x) === 'host')
      .sort(newest)[0];
    if (p) out.host = { bucket: 'host', goal: 'traffic', post: p };
  }
  if (input.rules.did_well) {
    const score = (p: PostForPicking) => {
      const e = input.engagement.get(p.post_id);
      return e ? e.comments + e.shares : 0;
    };
    const p = fresh
      .filter((x) => x.slot === 'evening' && nowMs - Date.parse(x.scheduled_for!) <= DID_WELL_LOOKBACK_MS && score(x) > 0)
      .sort((a, b) => score(b) - score(a) || newest(a, b))[0];
    if (p) out.did_well = { bucket: 'did_well', goal: 'engagement', post: p };
  }
  return out;
}

/**
 * Order buckets by how far each is below its share (the most behind first), so
 * the split steers auto even though only the cap blocks an ad.
 */
export function bucketsMostBehind(
  shares: Readonly<Record<AdBucket, number>>,
  used: Readonly<Record<AdBucket, number>>,
): AdBucket[] {
  const behind = (b: AdBucket) => (shares[b] > 0 ? (shares[b] - used[b]) / shares[b] : -Infinity);
  return (['supplier', 'host', 'did_well'] as AdBucket[])
    .filter((b) => shares[b] > 0)
    .sort((a, b) => behind(b) - behind(a));
}
