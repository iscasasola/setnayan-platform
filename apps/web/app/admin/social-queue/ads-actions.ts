'use server';
/**
 * Facebook ads — the admin's actions (owner 2026-11-30). Every action re-checks the
 * admin, every money number is re-checked here (never trusted from the form), and
 * nothing reaches Meta while the owner's ads switch is off.
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { adsGraph } from '@/lib/social/facebook';
import { pauseAll, readAdAccount, searchInterests, searchPlaces, setStatus } from '@/lib/social/meta-ads/graph';
import {
  ACTIVE_STATUSES,
  AD_COLUMNS,
  insertAdWithinCap,
  launchAd,
  mayActivate,
  mayCallMeta,
  readAdsSettings,
  readMonthAds,
  type AdRow,
  type AdsSettings,
} from '@/lib/social/meta-ads/engine';
import { AD_GOALS, audienceProblem, parseAudience, type AdGoal } from '@/lib/social/meta-ads/plan';
import { AD_BUCKETS, manilaMonthKey, type AdBucket } from '@/lib/social/meta-ads/money';
import { GROUP_GOALS, groupProblem, parseGroupAds } from '@/lib/social/meta-ads/group';

const BASE = '/admin/studio?tab=facebook-ads';

function go(view: string | null, params: Record<string, string>): never {
  const q = new URLSearchParams(params);
  if (view) q.set('view', view);
  redirect(`${BASE}&${q.toString()}`);
}

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

function money(fd: FormData, key: string): number | null {
  const raw = text(fd, key).replace(/[₱,\s]/g, '');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function int(fd: FormData, key: string): number | null {
  const raw = text(fd, key);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : NaN;
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function saveAdsSettings(fd: FormData): Promise<void> {
  await requireAdminAction();
  const account = text(fd, 'ad_account_id').replace(/\s/g, '');
  const accountId = account ? (account.startsWith('act_') ? account : `act_${account}`) : null;
  if (accountId && !/^act_[0-9]{5,25}$/.test(accountId)) go('settings', { error: 'account' });

  const cap = money(fd, 'monthly_cap_php');
  const vatPct = money(fd, 'vat_pct');
  const s = int(fd, 'split_supplier_pct');
  const h = int(fd, 'split_host_pct');
  const d = int(fd, 'split_did_well_pct');
  const maxRunning = int(fd, 'max_running');
  const testDays = int(fd, 'test_days');
  const autoDaily = money(fd, 'auto_daily_budget_php');
  const autoDays = int(fd, 'auto_run_days');

  if (cap === null || Number.isNaN(cap) || cap <= 0) go('settings', { error: 'cap' });
  if (vatPct === null || Number.isNaN(vatPct) || vatPct < 0 || vatPct > 50) go('settings', { error: 'vat' });
  if ([s, h, d].some((x) => x === null || Number.isNaN(x) || x! < 0 || x! > 100) || s! + h! + d! !== 100) go('settings', { error: 'split' });
  if (maxRunning === null || Number.isNaN(maxRunning) || maxRunning < 1 || maxRunning > 10) go('settings', { error: 'running' });
  if (testDays === null || Number.isNaN(testDays) || testDays < 0 || testDays > 7) go('settings', { error: 'test' });
  if (autoDaily !== null && (Number.isNaN(autoDaily) || autoDaily <= 0)) go('settings', { error: 'auto_budget' });
  if (autoDays !== null && (Number.isNaN(autoDays) || autoDays < 1 || autoDays > 30)) go('settings', { error: 'auto_days' });

  const admin = createAdminClient();
  const { error } = await admin
    .from('meta_ads_settings')
    .update({
      ad_account_id: accountId,
      monthly_cap_php: cap,
      vat_rate: Math.round((vatPct! / 100) * 10000) / 10000,
      split_supplier_pct: s,
      split_host_pct: h,
      split_did_well_pct: d,
      max_running: maxRunning,
      test_days: testDays,
      auto_daily_budget_php: autoDaily,
      auto_run_days: autoDays,
      auto_rules: { supplier: fd.get('rule_supplier') === 'on', host: fd.get('rule_host') === 'on', did_well: fd.get('rule_did_well') === 'on' },
      // Without an ad account nothing can run, so the switches go off with it.
      ...(accountId ? {} : { ads_enabled: false, auto_enabled: false }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', true);
  if (error) {
    logQueryError('saveAdsSettings', error);
    go('settings', { error: 'save' });
  }
  revalidatePath('/admin/studio');
  go('settings', { ok: 'saved' });
}

/** Save one audience preset (suppliers or hosts) picked from Meta's own search. */
export async function saveAudiencePreset(fd: FormData): Promise<void> {
  await requireAdminAction();
  const which = text(fd, 'preset');
  if (which !== 'supplier' && which !== 'host') go('settings', { error: 'preset' });
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text(fd, 'audience') || 'null');
  } catch {
    parsed = null;
  }
  const audience = parseAudience(parsed);
  const problem = audienceProblem(audience);
  if (problem) go('settings', { error: 'audience' });
  const admin = createAdminClient();
  const read = await readAdsSettings(admin);
  if (!read.ok) go('settings', { error: 'read' });
  const presets = { ...(read.settings.audience_presets ?? {}), [which]: audience };
  const { error } = await admin.from('meta_ads_settings').update({ audience_presets: presets, updated_at: new Date().toISOString() }).eq('id', true);
  if (error) {
    logQueryError('saveAudiencePreset', error);
    go('settings', { error: 'save' });
  }
  revalidatePath('/admin/studio');
  go('settings', { ok: 'preset' });
}

/**
 * The ads switch and the auto switch. Ads turn on only after the ad account
 * answers with the Setnayan token; auto turns on only while ads are on and the
 * owner has typed the auto amount and days.
 */
export async function setAdsSwitch(fd: FormData): Promise<void> {
  await requireAdminAction();
  const which = text(fd, 'which');
  const on = text(fd, 'on') === '1';
  const admin = createAdminClient();
  const read = await readAdsSettings(admin);
  if (!read.ok) go('settings', { error: 'read' });
  const s = read.settings;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (which === 'ads') {
    if (on) {
      if (!s.ad_account_id) go('settings', { error: 'no_account' });
      const g = await adsGraph();
      if (!g.ok) go('settings', { error: 'no_token' });
      const acct = await readAdAccount(g.call, s.ad_account_id!);
      if (!acct.ok) go('settings', { error: 'connect', detail: acct.error.slice(0, 200) });
      if (acct.account.currency !== 'PHP') go('settings', { error: 'currency', detail: acct.account.currency });
      if (!acct.account.active) go('settings', { error: 'inactive' });
    }
    patch.ads_enabled = on;
    if (!on) patch.auto_enabled = false;
  } else if (which === 'auto') {
    if (on && (!s.ads_enabled || !(Number(s.auto_daily_budget_php) > 0) || !(Number(s.auto_run_days) >= 1))) go('auto', { error: 'auto_not_ready' });
    patch.auto_enabled = on;
  } else {
    go(null, {});
  }
  const { error } = await admin.from('meta_ads_settings').update(patch).eq('id', true);
  if (error) {
    logQueryError('setAdsSwitch', error);
    go(which === 'auto' ? 'auto' : 'settings', { error: 'save' });
  }
  revalidatePath('/admin/studio');
  go(which === 'auto' ? 'auto' : 'settings', { ok: on ? `${which}_on` : `${which}_off` });
}

/** Stop all (owner 30 Nov, auto launches on its own): auto off, and every running auto ad paused on Meta. */
export async function stopAllAutoAds(): Promise<void> {
  await requireAdminAction();
  const admin = createAdminClient();
  const off = await admin.from('meta_ads_settings').update({ auto_enabled: false, updated_at: new Date().toISOString() }).eq('id', true);
  if (off.error) {
    logQueryError('stopAllAutoAds (switch)', off.error);
    go('auto', { error: 'save' });
  }
  const { data, error: readErr } = await admin.from('meta_ads').select('ad_id,meta_campaign_id,status').eq('origin', 'auto').in('status', ['next_up', ...ACTIVE_STATUSES]);
  if (readErr) {
    logQueryError('stopAllAutoAds (read)', readErr);
    go('auto', { error: 'read' });
  }
  const rows = (data ?? []) as Array<{ ad_id: string; meta_campaign_id: string | null; status: string }>;
  const g = rows.some((r) => r.meta_campaign_id) ? await adsGraph() : null;
  for (const r of rows) {
    if (r.meta_campaign_id && g?.ok) await pauseAll(g.call, [r.meta_campaign_id]);
    const { error } = await admin
      .from('meta_ads')
      .update({ status: r.status === 'next_up' ? 'skipped' : 'paused', updated_at: new Date().toISOString() })
      .eq('ad_id', r.ad_id);
    if (error) logQueryError('stopAllAutoAds (row)', error, { ad_id: r.ad_id });
  }
  revalidatePath('/admin/studio');
  go('auto', { ok: 'stopped_all' });
}

// ── One ad ────────────────────────────────────────────────────────────────────

async function oneAd(adId: string): Promise<AdRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from('meta_ads').select(AD_COLUMNS).eq('ad_id', adId).maybeSingle();
  if (error) logQueryError('meta ads (one)', error, { ad_id: adId });
  return (data as unknown as AdRow | null) ?? null;
}

/** Pause, resume, stop or skip one ad. */
export async function changeAd(fd: FormData): Promise<void> {
  await requireAdminAction();
  const adId = text(fd, 'ad_id');
  const to = text(fd, 'to');
  const ad = adId ? await oneAd(adId) : null;
  if (!ad) go(null, { error: 'missing' });
  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (to === 'skip') {
    if (ad!.status !== 'next_up') go(null, { error: 'state' });
    const saved = await admin.from('meta_ads').update({ status: 'skipped', updated_at: now }).eq('ad_id', ad!.ad_id);
    if (saved.error) {
      logQueryError('changeAd', saved.error, { ad_id: ad!.ad_id });
      go(null, { error: 'save' });
    }
    revalidatePath('/admin/studio');
    go(null, { ok: 'skipped' });
  }

  const g = await adsGraph();
  if (!g.ok || !ad!.meta_campaign_id) go(null, { error: 'no_token' });

  if (to === 'pause' || to === 'stop') {
    const r = await pauseAll(g.call, [ad!.meta_campaign_id!]);
    if (!r.ok) go(null, { error: 'meta', detail: r.error.slice(0, 200) });
    const saved = await admin.from('meta_ads').update({ status: to === 'stop' ? 'stopped' : 'paused', updated_at: now }).eq('ad_id', ad!.ad_id);
    if (saved.error) {
      logQueryError('changeAd', saved.error, { ad_id: ad!.ad_id });
      go(null, { error: 'save' });
    }
    revalidatePath('/admin/studio');
    go(null, { ok: to === 'stop' ? 'stopped' : 'paused' });
  }

  if (to === 'resume') {
    const read = await readAdsSettings(admin);
    if (!read.ok || !mayActivate(read.settings)) go(null, { error: 'hold' });
    if (ad!.ends_at && Date.parse(ad!.ends_at) <= Date.now()) go(null, { error: 'ended' });
    const month = await readMonthAds(admin, manilaMonthKey(new Date()));
    const active = month.ok ? month.ads.filter((a) => ACTIVE_STATUSES.includes(a.status)).length : Infinity;
    if (active >= read.settings.max_running) go(null, { error: 'full' });
    const r = await setStatus(g.call, ad!.meta_campaign_id!, 'ACTIVE');
    if (!r.ok) go(null, { error: 'meta', detail: r.error.slice(0, 200) });
    const saved = await admin.from('meta_ads').update({ status: ad!.winner || !ad!.meta_test_adset_id ? 'running' : 'test_running', updated_at: now }).eq('ad_id', ad!.ad_id);
    if (saved.error) {
      logQueryError('changeAd', saved.error, { ad_id: ad!.ad_id });
      go(null, { error: 'save' });
    }
    revalidatePath('/admin/studio');
    go(null, { ok: 'resumed' });
  }
  go(null, {});
}

/** Create ad (the last step of the drawing). Re-checks every number, then holds the money and starts it if there is room. */
export async function createAdAction(fd: FormData): Promise<void> {
  const { userId } = await requireAdminAction();
  const admin = createAdminClient();
  const read = await readAdsSettings(admin);
  if (!read.ok) go('new', { error: 'read' });
  const s = read.settings;
  if (!mayCallMeta(s)) go('new', { error: 'hold' });

  const goal = text(fd, 'goal') as AdGoal;
  const bucket = text(fd, 'bucket') as AdBucket;
  const kind = text(fd, 'kind') === 'always_on' ? 'always_on' : 'boost';
  if (!AD_GOALS.includes(goal) || !AD_BUCKETS.includes(bucket)) go('new', { error: 'goal' });

  let audienceRaw: unknown = null;
  try {
    audienceRaw = JSON.parse(text(fd, 'audience') || 'null');
  } catch {
    audienceRaw = null;
  }
  const audience = parseAudience(audienceRaw);
  if (audienceProblem(audience)) go('new', { error: 'audience' });

  const daily = money(fd, 'daily_budget_php');
  const runDays = int(fd, 'run_days');
  if (daily === null || Number.isNaN(daily) || daily <= 0) go('new', { error: 'daily' });
  if (runDays === null || Number.isNaN(runDays) || runDays < 1 || runDays > 30) go('new', { error: 'days' });

  // The post: an existing published post, or a new one.
  const postId = text(fd, 'post_id');
  let facebookPostId: string | null = null;
  let linkUrl: string | null = text(fd, 'link') || null;
  let message = text(fd, 'message');
  let title = '';
  if (postId) {
    const { data: post, error } = await admin.from('social_posts').select('post_id,title,body,link_url,facebook_post_id,status').eq('post_id', postId).maybeSingle();
    if (error || !post) go('new', { error: 'post' });
    const p = post as { title: string; body: string; link_url: string | null; facebook_post_id: string | null; status: string };
    if (p.status !== 'published' || !p.facebook_post_id) go('new', { error: 'post_live' });
    facebookPostId = p.facebook_post_id;
    linkUrl = linkUrl ?? p.link_url;
    message = message || p.body;
    title = p.title;
  }
  if (linkUrl && !/^https:\/\/(www\.)?setnayan\.com(\/|$)/i.test(linkUrl)) go('new', { error: 'link' });
  if (!facebookPostId && (!message || !linkUrl)) go('new', { error: 'creative' });
  if (goal === 'traffic' && !linkUrl) go('new', { error: 'link' });

  const bMessage = text(fd, 'b_message');
  const bImage = text(fd, 'b_image_url') || null;
  const wantsTest = fd.get('test') === 'on' && Boolean(bMessage) && Boolean(linkUrl);
  const imageUrl = text(fd, 'image_url') || null;

  const r = await insertAdWithinCap(
    admin,
    s,
    {
      origin: 'manual',
      kind,
      bucket,
      goal,
      socialPostId: postId || null,
      facebookPostId,
      creative: { title, message, image_url: imageUrl, b: wantsTest ? { message: bMessage, image_url: bImage } : null },
      linkUrl,
      audience: audience!,
      perDayPhp: daily!,
      testDays: wantsTest ? s.test_days : 0,
      runDays: runDays!,
      createdBy: userId,
    },
    new Date(),
  );
  if (!r.ok) {
    if (r.reason === 'cap') go('new', { error: 'cap', remaining: String(r.remaining), over: String(r.over) });
    go('new', { error: 'save' });
  }

  await startIfRoom(admin, s, r.adId, 'created');
}

/**
 * Start a just-created ad or group now if there is room; otherwise it waits as next
 * up and the ads tick starts it. A group whose video Facebook is still processing
 * also waits (it is not a failure). Always redirects.
 */
async function startIfRoom(admin: ReturnType<typeof createAdminClient>, s: AdsSettings, adId: string, okKey: string): Promise<never> {
  const month = await readMonthAds(admin, manilaMonthKey(new Date()));
  const active = month.ok ? month.ads.filter((a) => ACTIVE_STATUSES.includes(a.status)).length : Infinity;
  if (active < s.max_running) {
    const g = await adsGraph();
    const mine = month.ok ? month.ads.find((a) => a.ad_id === adId) : undefined;
    if (g.ok && mine) {
      const launched = await launchAd(admin, g.call, g.pageId, s, mine, new Date());
      if (!launched.ok) {
        revalidatePath('/admin/studio');
        if (launched.waiting) go(null, { ok: 'group_waiting' });
        go(null, { error: 'meta', detail: launched.error.slice(0, 200) });
      }
    }
  }
  revalidatePath('/admin/studio');
  go(null, { ok: okKey });
}

/**
 * Create an ad GROUP (owner 2026-12-01): several ads — photo, carousel, video, each
 * with up to 5 texts and headlines — in ONE campaign and ONE ad set for one audience,
 * under one daily amount. One reservation against the monthly cap holds the whole
 * group (per day × days × (1 + VAT)); over the cap, nothing is created. Never the
 * 2-day A/B test: a second ad set would restart Meta's learning.
 */
export async function createAdGroupAction(fd: FormData): Promise<void> {
  const { userId } = await requireAdminAction();
  const admin = createAdminClient();
  const read = await readAdsSettings(admin);
  if (!read.ok) go('group', { error: 'read' });
  const s = read.settings;
  if (!mayCallMeta(s)) go('group', { error: 'hold' });

  const name = text(fd, 'group_name').slice(0, 80);
  if (!name) go('group', { error: 'group_name' });
  const bucket = text(fd, 'bucket') as AdBucket;
  if (bucket !== 'supplier' && bucket !== 'host') go('group', { error: 'preset' });
  const goal = text(fd, 'goal') as AdGoal;
  if (!GROUP_GOALS.includes(goal)) go('group', { error: 'goal' });
  const kind = text(fd, 'kind') === 'always_on' ? 'always_on' : 'boost';

  let audienceRaw: unknown = null;
  let adsRaw: unknown = null;
  try {
    audienceRaw = JSON.parse(text(fd, 'audience') || 'null');
    adsRaw = JSON.parse(text(fd, 'ads') || 'null');
  } catch {
    go('group', { error: 'group', detail: 'The form could not be read. Try again.' });
  }
  const audience = parseAudience(audienceRaw);
  if (audienceProblem(audience)) go('group', { error: 'audience' });
  const ads = parseGroupAds(adsRaw);
  const problem = groupProblem(ads);
  if (problem) go('group', { error: 'group', detail: problem });

  const daily = money(fd, 'daily_budget_php');
  const runDays = int(fd, 'run_days');
  if (daily === null || Number.isNaN(daily) || daily <= 0) go('group', { error: 'daily' });
  if (runDays === null || Number.isNaN(runDays) || runDays < 1 || runDays > 30) go('group', { error: 'days' });

  const r = await insertAdWithinCap(
    admin,
    s,
    {
      origin: 'manual',
      kind,
      bucket,
      goal,
      socialPostId: null,
      facebookPostId: null,
      creative: { title: name, group_name: name, ads },
      linkUrl: ads[0]!.link,
      audience: audience!,
      perDayPhp: daily!,
      testDays: 0,
      runDays: runDays!,
      createdBy: userId,
    },
    new Date(),
  );
  if (!r.ok) {
    if (r.reason === 'cap') go('group', { error: 'cap', remaining: String(r.remaining), over: String(r.over) });
    go('group', { error: 'save' });
  }
  await startIfRoom(admin, s, r.adId, 'group_created');
}

// ── Meta's own search (called from the audience picker) ──────────────────────

export type MetaSearchResult =
  | { ok: true; items: Array<{ id: string; name: string; type?: 'region' | 'city' }> }
  | { ok: false; error: string };

export async function searchMetaAudience(kind: 'interest' | 'place', q: string): Promise<MetaSearchResult> {
  await requireAdminAction();
  const query = (q ?? '').trim();
  if (query.length < 2) return { ok: true, items: [] };
  const g = await adsGraph();
  if (!g.ok) return { ok: false, error: 'Facebook is not connected yet.' };
  if (kind === 'interest') {
    const r = await searchInterests(g.call, query);
    return r.ok ? { ok: true, items: r.items.map((i) => ({ id: i.id, name: i.name })) } : { ok: false, error: r.error };
  }
  const r = await searchPlaces(g.call, query);
  return r.ok ? { ok: true, items: r.items.map((i) => ({ id: i.key, name: i.name, type: i.type })) } : { ok: false, error: r.error };
}
