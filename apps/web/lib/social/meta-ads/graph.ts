/**
 * META ADS · THE MARKETING API CALLS — every request Setnayan makes to its own ad
 * account, over an injected `GraphCall` so the tests can watch every call.
 *
 * 🔒 EVERYTHING IS CREATED PAUSED. Campaigns, ad sets and ads are all born with
 * status=PAUSED; spending starts only when `activate()` is called on them, and
 * the only callers that do are gated by `mayActivate()` (lib/social/meta-ads/tick.ts):
 * the owner's ads switch is on AND this is the production deployment. A preview
 * build, a local run or a test can therefore create ads but never spend.
 *
 * 🔒 EVERY AD SET HAS A LIFETIME BUDGET AND AN END DATE — never a daily budget,
 * which Meta may overspend by up to 25% on a given day. Meta itself stops at the
 * amount, so the reservation in money.ts is a hard ceiling, not a hope.
 *
 * Never throws: each call returns `{ ok: false, error }` with Meta's own words.
 */
import type { GraphCall } from '@/lib/social/facebook-multi-photo';
import { metaGoal, targetingSpec, type AdAudience, type AdGoal } from './plan';

export type Ok<T> = { ok: true } & T;
export type Fail = { ok: false; error: string };

/** Pesos → the minor units Meta budgets are written in (centavos for a PHP account). */
export function toMinorUnits(php: number): string {
  return String(Math.round(php * 100));
}

function unixOrIso(d: Date): string {
  return d.toISOString();
}

async function create(call: GraphCall, path: string, params: Record<string, string>): Promise<Ok<{ id: string }> | Fail> {
  const res = await call('POST', path, params);
  if (!res.ok) return res;
  return typeof res.body.id === 'string' ? { ok: true, id: res.body.id } : { ok: false, error: 'Meta returned no id.' };
}

/**
 * One campaign for one ad, born PAUSED, no special ad category (Setnayan is not housing, jobs, credit or politics).
 *
 * `is_adset_budget_sharing_enabled: false` — the budget lives on each AD SET (a LIFETIME budget, see createAdSet),
 * not on the campaign, and Meta now refuses such a campaign unless it says outright whether ad sets may share
 * budget ("Must specify True or False in is_adset_budget_sharing_enabled field"; required from Marketing API v24.0).
 * Sharing works only with daily budgets, so for us it is always false: each ad set stops at its own amount.
 */
export function createCampaign(
  call: GraphCall,
  adAccountId: string,
  input: { name: string; goal: AdGoal },
): Promise<Ok<{ id: string }> | Fail> {
  return create(call, `/${adAccountId}/campaigns`, {
    name: input.name,
    objective: metaGoal(input.goal).objective,
    status: 'PAUSED',
    special_ad_categories: '[]',
    is_adset_budget_sharing_enabled: 'false',
  });
}

/** One ad set: the audience, the dates and a LIFETIME budget. Born PAUSED. */
export function createAdSet(
  call: GraphCall,
  adAccountId: string,
  input: {
    name: string;
    campaignId: string;
    goal: AdGoal;
    audience: AdAudience;
    pageId: string;
    netPhp: number;
    startsAt: Date;
    endsAt: Date;
  },
): Promise<Ok<{ id: string }> | Fail> {
  const g = metaGoal(input.goal);
  const params: Record<string, string> = {
    name: input.name,
    campaign_id: input.campaignId,
    lifetime_budget: toMinorUnits(input.netPhp),
    start_time: unixOrIso(input.startsAt),
    end_time: unixOrIso(input.endsAt),
    billing_event: 'IMPRESSIONS',
    optimization_goal: g.optimization_goal,
    bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    targeting: JSON.stringify(targetingSpec(input.audience)),
    status: 'PAUSED',
  };
  if (g.destination_type) params.destination_type = g.destination_type;
  if (input.goal === 'engagement' || g.needsPagePromotedObject) {
    params.promoted_object = JSON.stringify({ page_id: input.pageId });
  }
  return create(call, `/${adAccountId}/adsets`, params);
}

/** What an ad shows: the existing Page post as is, or a new post (text, photo, link). */
export type CreativeInput =
  | { objectStoryId: string }
  | { message: string; link: string; imageUrl?: string | null };

export function createCreative(
  call: GraphCall,
  adAccountId: string,
  input: { name: string; pageId: string; creative: CreativeInput },
): Promise<Ok<{ id: string }> | Fail> {
  const c = input.creative;
  if ('objectStoryId' in c) {
    return create(call, `/${adAccountId}/adcreatives`, { name: input.name, object_story_id: c.objectStoryId });
  }
  const linkData: Record<string, unknown> = {
    link: c.link,
    message: c.message,
    call_to_action: { type: 'LEARN_MORE', value: { link: c.link } },
  };
  if (c.imageUrl && /^https:\/\//i.test(c.imageUrl)) linkData.picture = c.imageUrl;
  return create(call, `/${adAccountId}/adcreatives`, {
    name: input.name,
    object_story_spec: JSON.stringify({ page_id: input.pageId, link_data: linkData }),
  });
}

/** One ad in an ad set, showing one creative. Born PAUSED. */
export function createAd(
  call: GraphCall,
  adAccountId: string,
  input: { name: string; adSetId: string; creativeId: string },
): Promise<Ok<{ id: string }> | Fail> {
  return create(call, `/${adAccountId}/ads`, {
    name: input.name,
    adset_id: input.adSetId,
    creative: JSON.stringify({ creative_id: input.creativeId }),
    status: 'PAUSED',
  });
}

/**
 * Turn a campaign, ad set or ad on or off. The ONLY call in this file that can
 * start spending is `setStatus(…, 'ACTIVE')` — callers must hold `mayActivate()`.
 */
export async function setStatus(call: GraphCall, objectId: string, status: 'ACTIVE' | 'PAUSED'): Promise<Ok<object> | Fail> {
  const res = await call('POST', `/${objectId}`, { status });
  return res.ok ? { ok: true } : res;
}

/** Turn several objects off; reports the first failure but tries them all (stopping must not stop halfway). */
export async function pauseAll(call: GraphCall, ids: readonly string[]): Promise<Ok<object> | Fail> {
  let firstError: string | null = null;
  for (const id of ids) {
    const r = await setStatus(call, id, 'PAUSED');
    if (!r.ok && !firstError) firstError = r.error;
  }
  return firstError ? { ok: false, error: firstError } : { ok: true };
}

export type Insights = { spendPhp: number; linkClicks: number; engagements: number; reach: number };

function toNum(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : 0;
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Lifetime delivery of a campaign or one ad, as Meta reports it (spend is net, before VAT). */
export async function readInsights(call: GraphCall, objectId: string): Promise<Ok<{ insights: Insights }> | Fail> {
  const res = await call('GET', `/${objectId}/insights`, {
    fields: 'spend,reach,inline_link_clicks,inline_post_engagement',
    date_preset: 'maximum',
  });
  if (!res.ok) return res;
  const row = (Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[])[0] : undefined) ?? {};
  return {
    ok: true,
    insights: {
      spendPhp: Math.round(toNum(row.spend) * 100) / 100,
      linkClicks: Math.trunc(toNum(row.inline_link_clicks)),
      engagements: Math.trunc(toNum(row.inline_post_engagement)),
      reach: Math.trunc(toNum(row.reach)),
    },
  };
}

/** Meta's own word on an ad: DISAPPROVED / WITH_ISSUES carry a reason we show the owner. */
export async function readAdReview(
  call: GraphCall,
  adId: string,
): Promise<Ok<{ effectiveStatus: string; problem: string | null }> | Fail> {
  const res = await call('GET', `/${adId}`, { fields: 'effective_status,ad_review_feedback' });
  if (!res.ok) return res;
  const effectiveStatus = typeof res.body.effective_status === 'string' ? res.body.effective_status : 'UNKNOWN';
  const feedback = res.body.ad_review_feedback as { global?: Record<string, string> } | undefined;
  const reasons = feedback?.global ? Object.values(feedback.global).filter((s) => typeof s === 'string') : [];
  const problem =
    effectiveStatus === 'DISAPPROVED' || effectiveStatus === 'WITH_ISSUES'
      ? (reasons.join(' ') || `Meta marked this ad ${effectiveStatus.toLowerCase().replace('_', ' ')}.`).slice(0, 400)
      : null;
  return { ok: true, effectiveStatus, problem };
}

export type AdAccountFacts = { name: string; currency: string; timezone: string; active: boolean };

/** The connection check: can this token see this ad account, and is it in pesos and open? */
export async function readAdAccount(call: GraphCall, adAccountId: string): Promise<Ok<{ account: AdAccountFacts }> | Fail> {
  const res = await call('GET', `/${adAccountId}`, { fields: 'name,currency,timezone_name,account_status' });
  if (!res.ok) return res;
  return {
    ok: true,
    account: {
      name: typeof res.body.name === 'string' ? res.body.name : adAccountId,
      currency: typeof res.body.currency === 'string' ? res.body.currency : '',
      timezone: typeof res.body.timezone_name === 'string' ? res.body.timezone_name : '',
      // Meta: account_status 1 = ACTIVE.
      active: res.body.account_status === 1,
    },
  };
}

/** Meta's own interest search — interests are never typed by hand, Meta retires them. */
export async function searchInterests(call: GraphCall, q: string): Promise<Ok<{ items: { id: string; name: string; size: number | null }[] }> | Fail> {
  const res = await call('GET', '/search', { type: 'adinterest', q: q.slice(0, 80), limit: '12' });
  if (!res.ok) return res;
  const data = Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : [];
  return {
    ok: true,
    items: data.flatMap((d) =>
      typeof d.id === 'string' && typeof d.name === 'string'
        ? [{ id: d.id, name: d.name, size: typeof d.audience_size_upper_bound === 'number' ? d.audience_size_upper_bound : null }]
        : [],
    ),
  };
}

/** Meta's own place search, Philippines only: regions (e.g. Metro Manila) and cities. */
export async function searchPlaces(
  call: GraphCall,
  q: string,
): Promise<Ok<{ items: { key: string; name: string; type: 'region' | 'city' }[] }> | Fail> {
  const res = await call('GET', '/search', {
    type: 'adgeolocation',
    q: q.slice(0, 80),
    location_types: JSON.stringify(['region', 'city']),
    country_code: 'PH',
    limit: '12',
  });
  if (!res.ok) return res;
  const data = Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : [];
  return {
    ok: true,
    items: data.flatMap((d) => {
      const type = d.type === 'region' ? 'region' : d.type === 'city' ? 'city' : null;
      const name = typeof d.name === 'string' ? d.name : null;
      const key = typeof d.key === 'string' ? d.key : typeof d.key === 'number' ? String(d.key) : null;
      if (!type || !name || !key) return [];
      const region = typeof d.region === 'string' && type === 'city' ? `, ${d.region}` : '';
      return [{ key, name: `${name}${region}`, type }];
    }),
  };
}

/**
 * Build one PHASE of an ad on Meta — the 2-day A/B test (two ads) or the run (one
 * ad) — inside an existing campaign: one ad set, one creative per version, one ad
 * per creative. Everything PAUSED. On failure the half-built ad set is paused
 * again by the caller (nothing here is ever active).
 */
export async function buildPhase(
  call: GraphCall,
  adAccountId: string,
  input: {
    name: string;
    campaignId: string;
    goal: AdGoal;
    audience: AdAudience;
    pageId: string;
    netPhp: number;
    startsAt: Date;
    endsAt: Date;
    versions: ReadonlyArray<{ label: 'a' | 'b'; creative: CreativeInput; creativeId?: string | null }>;
  },
): Promise<Ok<{ adSetId: string; ads: Record<'a' | 'b', { creativeId: string; adId: string } | undefined> }> | Fail> {
  const adSet = await createAdSet(call, adAccountId, input);
  if (!adSet.ok) return adSet;
  const ads: Record<'a' | 'b', { creativeId: string; adId: string } | undefined> = { a: undefined, b: undefined };
  for (const v of input.versions) {
    let creativeId = v.creativeId ?? null;
    if (!creativeId) {
      const cr = await createCreative(call, adAccountId, { name: `${input.name} ${v.label.toUpperCase()}`, pageId: input.pageId, creative: v.creative });
      if (!cr.ok) return { ok: false, error: `Version ${v.label.toUpperCase()}: ${cr.error}` };
      creativeId = cr.id;
    }
    const ad = await createAd(call, adAccountId, { name: `${input.name} ${v.label.toUpperCase()}`, adSetId: adSet.id, creativeId });
    if (!ad.ok) return { ok: false, error: `Version ${v.label.toUpperCase()}: ${ad.error}` };
    ads[v.label] = { creativeId, adId: ad.id };
  }
  return { ok: true, adSetId: adSet.id, ads };
}
