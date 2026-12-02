import 'server-only';
/**
 * META ADS · THE ENGINE — reads and writes meta_ads, talks to Meta through graph.ts.
 *
 * Owner 2026-11-30: "we can plan this and install it and just be on hold until all
 * our settings are correct". So NOTHING here reaches Meta's ad API unless
 * meta_ads_settings.ads_enabled is on AND an ad account is saved; and nothing can
 * START SPENDING unless `mayActivate()` also sees the production deployment.
 *
 * Cron-free like the Facebook queue: runAdsTick() rides on runSocialFlush(),
 * which already runs after site visits, and throttles itself on last_tick_at.
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { adsGraph, readFacebookPostEngagement } from '@/lib/social/facebook';
import type { GraphCall } from '@/lib/social/facebook-multi-photo';
import {
  budgetFor,
  bucketShares,
  capVerdict,
  committed,
  manilaMonthKey,
  newAdCode,
  tagLink,
  type AdBucket,
  type AdMoneyRow,
  type AdStatus,
} from './money';
import {
  bucketsMostBehind,
  candidatesByBucket,
  parseAudience,
  type AdAudience,
  type AdGoal,
  type PostForPicking,
} from './plan';
import {
  buildGroup,
  buildPhase,
  createCampaign,
  pauseAll,
  readAdReview,
  readInsights,
  readVideo,
  setStatus,
  uploadVideo,
  type CreativeInput,
} from './graph';
import { groupUnits, isGroupCreative, parseGroupAds, type GroupAd } from './group';
import { publicUrlForStoredAsset } from '@/lib/uploads';
import { R2_BUCKETS } from '@/lib/r2';

type Admin = ReturnType<typeof createAdminClient>;

export type AdsSettings = {
  ads_enabled: boolean;
  auto_enabled: boolean;
  ad_account_id: string | null;
  monthly_cap_php: number | string;
  vat_rate: number | string;
  split_supplier_pct: number;
  split_host_pct: number;
  split_did_well_pct: number;
  max_running: number;
  test_days: number;
  auto_daily_budget_php: number | string | null;
  auto_run_days: number | null;
  auto_rules: Record<string, boolean> | null;
  audience_presets: Record<string, unknown> | null;
  last_tick_at: string | null;
};

export const SETTINGS_COLUMNS =
  'ads_enabled,auto_enabled,ad_account_id,monthly_cap_php,vat_rate,split_supplier_pct,split_host_pct,split_did_well_pct,max_running,test_days,auto_daily_budget_php,auto_run_days,auto_rules,audience_presets,last_tick_at';

export type AdRow = AdMoneyRow & {
  ad_id: string;
  code: string;
  origin: 'manual' | 'auto';
  kind: 'boost' | 'always_on';
  goal: AdGoal;
  social_post_id: string | null;
  facebook_post_id: string | null;
  creative: {
    message?: string;
    image_url?: string | null;
    title?: string;
    b?: { message?: string; image_url?: string | null } | null;
    /** An ad group (owner 2026-12-01): several ads in this row's ONE ad set — see group.ts. */
    group_name?: string;
    ads?: GroupAd[];
  };
  link_url: string | null;
  audience: unknown;
  daily_budget_php: number | string;
  test_days: number;
  run_days: number;
  starts_at: string | null;
  ends_at: string | null;
  winner: 'a' | 'b' | null;
  meta_campaign_id: string | null;
  meta_test_adset_id: string | null;
  meta_adset_id: string | null;
  meta_ad_ids: Record<string, { creativeId?: string; testAdId?: string; runAdId?: string; videoId?: string; thumbnailUrl?: string }> | null;
  link_clicks: number;
  engagements: number;
  reach: number;
  synced_at: string | null;
  last_error: string | null;
  created_at: string;
};

export const AD_COLUMNS =
  'ad_id,code,origin,kind,bucket,goal,social_post_id,facebook_post_id,creative,link_url,audience,daily_budget_php,test_days,run_days,reserved_php,month_key,starts_at,ends_at,status,winner,meta_campaign_id,meta_test_adset_id,meta_adset_id,meta_ad_ids,spend_php,link_clicks,engagements,reach,synced_at,last_error,created_at';

/** Statuses that hold one of the "at most N at once" places. */
export const ACTIVE_STATUSES: readonly AdStatus[] = ['test_running', 'running'];

const DAY_MS = 24 * 60 * 60 * 1000;
const TICK_THROTTLE_MS = 15 * 60 * 1000;

/**
 * 🔒 THE ONE GATE ON SPENDING. Ads may be switched ACTIVE only when the owner's
 * switch is on, an ad account is saved, and this is the production deployment.
 * Anywhere else an ad is built PAUSED and stays paused.
 */
export function mayActivate(s: Pick<AdsSettings, 'ads_enabled' | 'ad_account_id'>, env: string | undefined = process.env.VERCEL_ENV): boolean {
  return Boolean(s.ads_enabled && s.ad_account_id && env === 'production');
}

/** May anything be sent to Meta's ad API at all (even PAUSED)? */
export function mayCallMeta(s: Pick<AdsSettings, 'ads_enabled' | 'ad_account_id'>): boolean {
  return Boolean(s.ads_enabled && s.ad_account_id);
}

export async function readAdsSettings(admin: Admin): Promise<{ ok: true; settings: AdsSettings } | { ok: false }> {
  const { data, error } = await admin.from('meta_ads_settings').select(SETTINGS_COLUMNS).eq('id', true).maybeSingle();
  if (error || !data) {
    if (error) logQueryError('meta ads (settings)', error);
    return { ok: false };
  }
  return { ok: true, settings: data as unknown as AdsSettings };
}

export async function readMonthAds(admin: Admin, monthKey: string): Promise<{ ok: true; ads: AdRow[] } | { ok: false }> {
  const { data, error } = await admin.from('meta_ads').select(AD_COLUMNS).eq('month_key', monthKey).limit(500);
  if (error) {
    logQueryError('meta ads (month)', error);
    return { ok: false };
  }
  return { ok: true, ads: (data ?? []) as unknown as AdRow[] };
}

// ── Creating an ad row (both hand-made and auto) ────────────────────────────

export type NewAd = {
  origin: 'manual' | 'auto';
  kind: 'boost' | 'always_on';
  bucket: AdBucket;
  goal: AdGoal;
  socialPostId: string | null;
  facebookPostId: string | null;
  creative: AdRow['creative'];
  linkUrl: string | null;
  audience: AdAudience;
  perDayPhp: number;
  testDays: number;
  runDays: number;
  createdBy: string | null;
};

export type InsertResult =
  | { ok: true; adId: string; code: string }
  | { ok: false; reason: 'cap'; remaining: number; over: number }
  | { ok: false; reason: 'error'; error: string };

/**
 * Hold an ad's whole budget against this month — refused if it would pass the
 * cap. Checked before AND after the insert: two writers racing past the check
 * both see each other after inserting, and the later one gives its place back.
 */
export async function insertAdWithinCap(admin: Admin, s: AdsSettings, ad: NewAd, now: Date): Promise<InsertResult> {
  const monthKey = manilaMonthKey(now);
  const { reservedPhp } = budgetFor({ perDayPhp: ad.perDayPhp, testDays: ad.testDays, runDays: ad.runDays, vatRate: s.vat_rate });
  const before = await readMonthAds(admin, monthKey);
  if (!before.ok) return { ok: false, reason: 'error', error: 'Could not read this month’s ads, so nothing was created.' };
  const verdict = capVerdict(s.monthly_cap_php, committed(before.ads, monthKey, s.vat_rate).total, reservedPhp);
  if (!verdict.ok) return { ok: false, reason: 'cap', remaining: verdict.remaining, over: verdict.over };

  const code = newAdCode();
  const { data, error } = await admin
    .from('meta_ads')
    .insert({
      code,
      origin: ad.origin,
      kind: ad.kind,
      bucket: ad.bucket,
      goal: ad.goal,
      social_post_id: ad.socialPostId,
      facebook_post_id: ad.facebookPostId,
      creative: ad.creative,
      link_url: ad.linkUrl ? tagLink(ad.linkUrl, code) : null,
      audience: ad.audience,
      daily_budget_php: ad.perDayPhp,
      test_days: ad.testDays,
      run_days: ad.runDays,
      reserved_php: reservedPhp,
      month_key: monthKey,
      status: 'next_up',
      created_by: ad.createdBy,
    })
    .select('ad_id,created_at')
    .single();
  if (error || !data) {
    if (error) logQueryError('meta ads (insert)', error);
    return { ok: false, reason: 'error', error: 'The ad could not be saved.' };
  }
  const mine = data as { ad_id: string; created_at: string };

  // After: if a racing insert pushed the month over, the later of us steps back.
  const after = await readMonthAds(admin, monthKey);
  if (after.ok) {
    const total = committed(after.ads, monthKey, s.vat_rate).total;
    if (total > Number(s.monthly_cap_php)) {
      const back = await admin.from('meta_ads').update({ status: 'skipped', last_error: 'Passed the monthly cap at the same moment as another ad.', updated_at: new Date().toISOString() }).eq('ad_id', mine.ad_id);
      if (back.error) logQueryError('meta ads (step back)', back.error, { ad_id: mine.ad_id });
      return { ok: false, reason: 'cap', remaining: 0, over: Math.round((total - Number(s.monthly_cap_php)) * 100) / 100 };
    }
  }
  return { ok: true, adId: mine.ad_id, code };
}

// ── Building an ad on Meta ───────────────────────────────────────────────────

function creativeFor(ad: AdRow, version: 'a' | 'b'): CreativeInput | null {
  if (version === 'a' && ad.facebook_post_id) return { objectStoryId: ad.facebook_post_id };
  const v = version === 'a' ? ad.creative : ad.creative.b;
  const message = (v?.message ?? '').trim();
  if (!message || !ad.link_url) return null;
  return { message, link: ad.link_url, imageUrl: v?.image_url ?? null };
}

async function saveAd(admin: Admin, adId: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await admin.from('meta_ads').update({ ...patch, updated_at: new Date().toISOString() }).eq('ad_id', adId);
  if (error) logQueryError('meta ads (save)', error, { ad_id: adId });
}

/** Activate every Meta object of a phase, outermost last so nothing runs half-built. */
async function activate(call: GraphCall, ids: readonly string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const id of ids) {
    const r = await setStatus(call, id, 'ACTIVE');
    if (!r.ok) return r;
  }
  return { ok: true };
}

/** `waiting`: a group's video is still processing on Facebook — it stays next up and is not a failure. */
export type LaunchResult = { ok: true } | { ok: false; error: string; waiting?: boolean };

/**
 * Build a next-up ad on Meta and (where allowed) start it. The A/B test runs
 * first when the ad has a version B and test days; otherwise it runs straight.
 */
export async function launchAd(
  admin: Admin,
  call: GraphCall,
  pageId: string,
  s: AdsSettings,
  ad: AdRow,
  now: Date,
): Promise<LaunchResult> {
  if (!mayCallMeta(s) || !s.ad_account_id) return { ok: false, error: 'Ads are on hold.' };
  if (isGroupCreative(ad.creative)) return launchGroup(admin, call, pageId, s, ad, now);
  const audience = parseAudience(ad.audience);
  if (!audience) return { ok: false, error: 'The audience is missing.' };
  const a = creativeFor(ad, 'a');
  if (!a) return { ok: false, error: 'The ad has no post and no text with a link.' };
  const b = ad.test_days > 0 ? creativeFor(ad, 'b') : null;
  const testing = Boolean(b);

  const camp = await createCampaign(call, s.ad_account_id, { name: `Setnayan ${ad.code}`, goal: ad.goal });
  if (!camp.ok) {
    await saveAd(admin, ad.ad_id, { status: 'failed', last_error: camp.error });
    return camp;
  }
  const days = testing ? ad.test_days : ad.run_days;
  const startsAt = new Date(now.getTime() + 5 * 60 * 1000);
  const phaseEnds = new Date(startsAt.getTime() + days * DAY_MS);
  const phase = await buildPhase(call, s.ad_account_id, {
    name: `Setnayan ${ad.code}${testing ? ' test' : ''}`,
    campaignId: camp.id,
    goal: ad.goal,
    audience,
    pageId,
    netPhp: Number(ad.daily_budget_php) * days,
    startsAt,
    endsAt: phaseEnds,
    versions: testing ? [{ label: 'a', creative: a }, { label: 'b', creative: b! }] : [{ label: 'a', creative: a }],
  });
  if (!phase.ok) {
    await saveAd(admin, ad.ad_id, { status: 'failed', meta_campaign_id: camp.id, last_error: phase.error });
    return phase;
  }
  const ids: AdRow['meta_ad_ids'] = {};
  for (const v of ['a', 'b'] as const) {
    const made = phase.ads[v];
    if (made) ids[v] = testing ? { creativeId: made.creativeId, testAdId: made.adId } : { creativeId: made.creativeId, runAdId: made.adId };
  }
  const base = {
    meta_campaign_id: camp.id,
    meta_ad_ids: ids,
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + (testing ? ad.test_days + ad.run_days : ad.run_days) * DAY_MS).toISOString(),
    ...(testing ? { meta_test_adset_id: phase.adSetId } : { meta_adset_id: phase.adSetId, test_days: 0 }),
  };
  if (!mayActivate(s)) {
    await saveAd(admin, ad.ad_id, { ...base, status: 'paused', last_error: 'Built paused: ads only start on the live site.' });
    return { ok: true };
  }
  const adIds = Object.values(phase.ads).flatMap((x) => (x ? [x.adId] : []));
  const on = await activate(call, [...adIds, phase.adSetId, camp.id]);
  if (!on.ok) {
    await pauseAll(call, [camp.id]);
    await saveAd(admin, ad.ad_id, { ...base, status: 'failed', last_error: on.error });
    return on;
  }
  await saveAd(admin, ad.ad_id, { ...base, status: testing ? 'test_running' : 'running', last_error: null });
  return { ok: true };
}

// ── Ad groups: one campaign, ONE ad set, several ads (owner 2026-12-01) ──────

/** An uploaded `ad-media/` key → the public URL Meta fetches, or null. */
function mediaUrl(key: string | undefined): string | null {
  if (!key) return null;
  try {
    return publicUrlForStoredAsset(`r2://${R2_BUCKETS.media}/${key}`);
  } catch {
    return null;
  }
}

/** Every video of a group, keyed the way meta_ad_ids keeps it: `<ad key>-<ratio>`. */
function groupVideos(ads: readonly GroupAd[]): Array<{ unitKey: string; ad: GroupAd; mediaKey: string; ratio: '4x5' | '9x16' }> {
  return ads.flatMap((ad) =>
    ad.format === 'video' ? (ad.videos ?? []).map((v) => ({ unitKey: `${ad.key}-${v.ratio}`, ad, mediaKey: v.media_key, ratio: v.ratio })) : [],
  );
}

/**
 * Get every video of a group onto Facebook. The first pass hands Meta the file;
 * Meta processes it on its own time, so the group stays NEXT UP (nothing is built,
 * nothing spends) and the next pass looks again. `waiting` is not a failure.
 */
async function prepareGroupVideos(
  admin: Admin,
  call: GraphCall,
  s: AdsSettings,
  ad: AdRow,
  ads: readonly GroupAd[],
): Promise<{ ok: true; ids: NonNullable<AdRow['meta_ad_ids']> } | { ok: false; waiting: boolean; error: string }> {
  const ids: NonNullable<AdRow['meta_ad_ids']> = { ...(ad.meta_ad_ids ?? {}) };
  let waiting = false;
  for (const v of groupVideos(ads)) {
    const have = ids[v.unitKey] ?? {};
    if (have.videoId && have.thumbnailUrl) continue;
    let videoId = have.videoId;
    if (!videoId) {
      const fileUrl = mediaUrl(v.mediaKey);
      if (!fileUrl) return { ok: false, waiting: false, error: `${v.ad.name || v.ad.key}: the video cannot be reached.` };
      const up = await uploadVideo(call, s.ad_account_id!, { name: `Setnayan ${ad.code} ${v.unitKey}`, fileUrl });
      if (!up.ok) return { ok: false, waiting: false, error: `${v.ad.name || v.ad.key}: ${up.error}` };
      videoId = up.id;
      ids[v.unitKey] = { ...have, videoId };
    }
    const read = await readVideo(call, videoId);
    if (!read.ok || read.state === 'processing' || (read.state === 'ready' && !read.thumbnailUrl)) {
      waiting = true;
      continue;
    }
    if (read.state === 'error') return { ok: false, waiting: false, error: `${v.ad.name || v.ad.key}: Facebook could not process the video.` };
    ids[v.unitKey] = { ...ids[v.unitKey], videoId, thumbnailUrl: read.thumbnailUrl! };
  }
  if (waiting) {
    await saveAd(admin, ad.ad_id, { meta_ad_ids: ids, last_error: 'Facebook is still getting the video ready. The group starts on the next check.' });
    return { ok: false, waiting: true, error: 'Facebook is still getting the video ready.' };
  }
  return { ok: true, ids };
}

/**
 * Build a next-up GROUP on Meta: one campaign, one ad set holding the group's whole
 * lifetime budget (per day × days, exactly what was reserved against the cap), and
 * every ad inside it. No A/B test ad set, ever: a second ad set would restart Meta's
 * learning, and Meta already shows the better ads in the set more.
 */
export async function launchGroup(
  admin: Admin,
  call: GraphCall,
  pageId: string,
  s: AdsSettings,
  ad: AdRow,
  now: Date,
): Promise<LaunchResult> {
  if (!mayCallMeta(s) || !s.ad_account_id) return { ok: false, error: 'Ads are on hold.' };
  const audience = parseAudience(ad.audience);
  if (!audience) return { ok: false, error: 'The audience is missing.' };
  const ads = parseGroupAds(ad.creative.ads);
  if (ads.length === 0) {
    await saveAd(admin, ad.ad_id, { status: 'failed', last_error: 'The group has no ads.' });
    return { ok: false, error: 'The group has no ads.' };
  }

  const videos = await prepareGroupVideos(admin, call, s, ad, ads);
  if (!videos.ok) {
    if (!videos.waiting) await saveAd(admin, ad.ad_id, { status: 'failed', last_error: videos.error });
    return { ok: false, error: videos.error, waiting: videos.waiting };
  }
  const plan = groupUnits(ads, ad.code, videos.ids, mediaUrl);
  if (!plan.ok) {
    await saveAd(admin, ad.ad_id, { status: 'failed', meta_ad_ids: videos.ids, last_error: plan.error });
    return plan;
  }

  const camp = await createCampaign(call, s.ad_account_id, { name: `Setnayan ${ad.code}`, goal: ad.goal });
  if (!camp.ok) {
    await saveAd(admin, ad.ad_id, { status: 'failed', meta_ad_ids: videos.ids, last_error: camp.error });
    return camp;
  }
  const startsAt = new Date(now.getTime() + 5 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + ad.run_days * DAY_MS);
  const built = await buildGroup(call, s.ad_account_id, {
    name: `Setnayan ${ad.code}`,
    campaignId: camp.id,
    goal: ad.goal,
    audience,
    pageId,
    netPhp: Number(ad.daily_budget_php) * ad.run_days,
    startsAt,
    endsAt,
    units: plan.units,
  });
  if (!built.ok) {
    await pauseAll(call, [camp.id]);
    await saveAd(admin, ad.ad_id, { status: 'failed', meta_campaign_id: camp.id, meta_ad_ids: videos.ids, last_error: built.error });
    return built;
  }
  const ids: NonNullable<AdRow['meta_ad_ids']> = { ...videos.ids };
  for (const [k, m] of Object.entries(built.made)) ids[k] = { ...ids[k], creativeId: m.creativeId, runAdId: m.adId };
  const base = {
    meta_campaign_id: camp.id,
    meta_adset_id: built.adSetId,
    meta_ad_ids: ids,
    test_days: 0,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
  };
  if (!mayActivate(s)) {
    await saveAd(admin, ad.ad_id, { ...base, status: 'paused', last_error: 'Built paused: ads only start on the live site.' });
    return { ok: true };
  }
  const on = await activate(call, [...Object.values(built.made).map((m) => m.adId), built.adSetId, camp.id]);
  if (!on.ok) {
    await pauseAll(call, [camp.id]);
    await saveAd(admin, ad.ad_id, { ...base, status: 'failed', last_error: on.error });
    return on;
  }
  await saveAd(admin, ad.ad_id, { ...base, status: 'running', last_error: null });
  return { ok: true };
}

/** After the test days: keep the version with more results, run it for the run days. */
async function finishTest(admin: Admin, call: GraphCall, pageId: string, s: AdsSettings, ad: AdRow, now: Date): Promise<void> {
  const ids = ad.meta_ad_ids ?? {};
  const score = async (v: 'a' | 'b'): Promise<number> => {
    const id = ids[v]?.testAdId;
    if (!id) return -1;
    const r = await readInsights(call, id);
    if (!r.ok) return -1;
    return ad.goal === 'traffic' ? r.insights.linkClicks : r.insights.engagements;
  };
  const [sa, sb] = [await score('a'), await score('b')];
  const winner: 'a' | 'b' = sb > sa ? 'b' : 'a';
  if (ad.meta_test_adset_id) await pauseAll(call, [ad.meta_test_adset_id]);
  const audience = parseAudience(ad.audience);
  const creative = creativeFor(ad, winner);
  if (!audience || !creative || !s.ad_account_id || !ad.meta_campaign_id) {
    await saveAd(admin, ad.ad_id, { status: 'failed', winner, last_error: 'The test ended but the winning version could not be rebuilt.' });
    return;
  }
  const startsAt = new Date(now.getTime() + 5 * 60 * 1000);
  const phase = await buildPhase(call, s.ad_account_id, {
    name: `Setnayan ${ad.code}`,
    campaignId: ad.meta_campaign_id,
    goal: ad.goal,
    audience,
    pageId,
    netPhp: Number(ad.daily_budget_php) * ad.run_days,
    startsAt,
    endsAt: new Date(startsAt.getTime() + ad.run_days * DAY_MS),
    versions: [{ label: winner, creative, creativeId: ids[winner]?.creativeId ?? null }],
  });
  if (!phase.ok) {
    await saveAd(admin, ad.ad_id, { status: 'failed', winner, last_error: phase.error });
    return;
  }
  const runAdId = phase.ads[winner]?.adId;
  const nextIds = { ...ids, [winner]: { ...ids[winner], runAdId } };
  const base = { winner, meta_adset_id: phase.adSetId, meta_ad_ids: nextIds, ends_at: new Date(startsAt.getTime() + ad.run_days * DAY_MS).toISOString() };
  if (!mayActivate(s) || !runAdId) {
    await saveAd(admin, ad.ad_id, { ...base, status: 'paused', last_error: 'Built paused: ads only start on the live site.' });
    return;
  }
  const on = await activate(call, [runAdId, phase.adSetId]);
  await saveAd(admin, ad.ad_id, on.ok ? { ...base, status: 'running', last_error: null } : { ...base, status: 'failed', last_error: on.error });
}

/** Refresh one live ad: spend and results, Meta's review, and whether it has ended. */
async function syncAd(admin: Admin, call: GraphCall, pageId: string, s: AdsSettings, ad: AdRow, now: Date): Promise<void> {
  if (!ad.meta_campaign_id) return;
  const ins = await readInsights(call, ad.meta_campaign_id);
  const patch: Record<string, unknown> = { synced_at: now.toISOString() };
  if (ins.ok) {
    patch.spend_php = ins.insights.spendPhp;
    patch.link_clicks = ins.insights.linkClicks;
    patch.engagements = ins.insights.engagements;
    patch.reach = ins.insights.reach;
  }
  // Meta's ad review: a rejected ad is stopped and says why.
  for (const v of Object.values(ad.meta_ad_ids ?? {})) {
    const id = v.runAdId ?? v.testAdId;
    if (!id) continue;
    const review = await readAdReview(call, id);
    if (review.ok && review.problem) {
      await pauseAll(call, [ad.meta_campaign_id]);
      await saveAd(admin, ad.ad_id, { ...patch, status: 'failed', last_error: review.problem });
      return;
    }
  }
  const testEnds = ad.starts_at ? Date.parse(ad.starts_at) + ad.test_days * DAY_MS : null;
  if (ad.status === 'test_running' && testEnds !== null && now.getTime() >= testEnds) {
    await saveAd(admin, ad.ad_id, patch);
    await finishTest(admin, call, pageId, s, { ...ad, ...(patch as Partial<AdRow>) }, now);
    return;
  }
  if (ad.ends_at && now.getTime() >= Date.parse(ad.ends_at)) patch.status = 'ended';
  await saveAd(admin, ad.ad_id, patch);
}

// ── The tick ──────────────────────────────────────────────────────────────────

/** Read how the last 3 days of 8 PM posts did on Facebook (Page reads only; never the ad API). */
async function refreshEngagement(admin: Admin, now: Date): Promise<void> {
  const since = new Date(now.getTime() - 3 * DAY_MS).toISOString();
  const { data, error } = await admin
    .from('social_posts')
    .select('post_id,facebook_post_id')
    .eq('status', 'published')
    .eq('slot', 'evening')
    .not('facebook_post_id', 'is', null)
    .gte('scheduled_for', since)
    .limit(12);
  if (error) {
    logQueryError('meta ads (8 PM posts)', error);
    return;
  }
  for (const row of (data ?? []) as Array<{ post_id: string; facebook_post_id: string }>) {
    const e = await readFacebookPostEngagement(row.facebook_post_id);
    if (!e.ok) continue;
    const { error: upErr } = await admin
      .from('social_post_engagement')
      .upsert({ post_id: row.post_id, reactions: e.reactions, comments: e.comments, shares: e.shares, read_at: now.toISOString() });
    if (upErr) logQueryError('meta ads (engagement upsert)', upErr);
  }
}

/** The posts auto may pick from: published on Facebook in the last 7 days. */
async function readPickablePosts(admin: Admin, now: Date): Promise<PostForPicking[]> {
  const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const { data, error } = await admin
    .from('social_posts')
    .select('post_id,source_type,slot,link_url,facebook_post_id,scheduled_for,title,body')
    .eq('status', 'published')
    .not('facebook_post_id', 'is', null)
    .gte('scheduled_for', since)
    .limit(200);
  if (error) {
    logQueryError('meta ads (pickable posts)', error);
    return [];
  }
  return (data ?? []) as PostForPicking[];
}

/** Auto: add picks for the buckets most behind their share, each within the cap. */
async function pickAuto(admin: Admin, s: AdsSettings, monthAds: AdRow[], now: Date): Promise<void> {
  const daily = Number(s.auto_daily_budget_php);
  const runDays = Number(s.auto_run_days);
  if (!(daily > 0) || !(runDays >= 1)) return; // the owner has not typed them: auto stays still
  const waiting = monthAds.filter((a) => a.status === 'next_up' || ACTIVE_STATUSES.includes(a.status)).length;
  let room = Math.max(0, s.max_running - waiting);
  if (room === 0) return;

  const posts = await readPickablePosts(admin, now);
  const { data: eng } = await admin.from('social_post_engagement').select('post_id,reactions,comments,shares').in('post_id', posts.map((p) => p.post_id));
  const engagement = new Map(((eng ?? []) as Array<{ post_id: string; reactions: number; comments: number; shares: number }>).map((e) => [e.post_id, e]));
  const rules = { supplier: s.auto_rules?.supplier !== false, host: s.auto_rules?.host !== false, did_well: s.auto_rules?.did_well !== false };
  const boosted = new Set(monthAds.filter((a) => a.social_post_id && a.status !== 'skipped').map((a) => a.social_post_id!));
  const candidates = candidatesByBucket({ posts, engagement, boostedThisMonth: boosted, rules, now });
  const monthKey = manilaMonthKey(now);
  const used = committed(monthAds, monthKey, s.vat_rate).byBucket;
  const presets = (s.audience_presets ?? {}) as Record<string, unknown>;

  for (const bucket of bucketsMostBehind(bucketShares(s), used)) {
    if (room === 0) break;
    const pick = candidates[bucket];
    if (!pick) continue;
    // The 8 PM bucket speaks to everyone in the host preset's places.
    const audience = parseAudience(presets[bucket === 'supplier' ? 'supplier' : 'host']);
    if (!audience || audience.locations.length === 0) continue;
    const r = await insertAdWithinCap(
      admin,
      s,
      {
        origin: 'auto',
        kind: 'boost',
        bucket,
        goal: pick.goal,
        socialPostId: pick.post.post_id,
        facebookPostId: pick.post.facebook_post_id,
        creative: { title: pick.post.title, message: pick.post.body },
        linkUrl: pick.post.link_url,
        audience,
        perDayPhp: daily,
        testDays: 0,
        runDays,
        createdBy: null,
      },
      now,
    );
    if (r.ok) room -= 1;
  }
}

/**
 * One pass, at most every 15 minutes, never throws. On hold: only the Page-read
 * engagement refresh runs (so the Auto ads page can show what WOULD be picked).
 */
export async function runAdsTick(now: Date = new Date()): Promise<void> {
  try {
    const admin = createAdminClient();
    const cutoff = new Date(now.getTime() - TICK_THROTTLE_MS).toISOString();
    const { data: claim, error: claimErr } = await admin
      .from('meta_ads_settings')
      .update({ last_tick_at: now.toISOString() })
      .eq('id', true)
      .or(`last_tick_at.is.null,last_tick_at.lt.${cutoff}`)
      .select(SETTINGS_COLUMNS);
    if (claimErr) {
      logQueryError('meta ads (tick claim)', claimErr);
      return;
    }
    if (!claim || claim.length === 0) return;
    const s = claim[0] as unknown as AdsSettings;

    await refreshEngagement(admin, now);
    if (!mayCallMeta(s)) return;

    const g = await adsGraph();
    if (!g.ok) return;
    const monthKey = manilaMonthKey(now);

    // 1 · live ads: results, reviews, test → run, ended.
    const { data: liveData, error: liveErr } = await admin.from('meta_ads').select(AD_COLUMNS).in('status', ACTIVE_STATUSES as AdStatus[]).limit(50);
    if (liveErr) logQueryError('meta ads (live)', liveErr);
    for (const ad of (liveData ?? []) as unknown as AdRow[]) await syncAd(admin, g.call, g.pageId, s, ad, now);

    // 2 · auto picks.
    const month = await readMonthAds(admin, monthKey);
    if (!month.ok) return;
    if (s.auto_enabled) await pickAuto(admin, s, month.ads, now);

    // 3 · start what is next up, oldest first, while there is room.
    const fresh = await readMonthAds(admin, monthKey);
    if (!fresh.ok) return;
    let active = fresh.ads.filter((a) => ACTIVE_STATUSES.includes(a.status)).length;
    const nextUp = fresh.ads.filter((a) => a.status === 'next_up').sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const ad of nextUp) {
      if (active >= s.max_running) break;
      const r = await launchAd(admin, g.call, g.pageId, s, ad, now);
      if (r.ok) active += 1;
    }
  } catch (err) {
    logQueryError('meta ads (tick, unexpected)', err);
  }
}
