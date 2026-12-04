/**
 * FACEBOOK ADS — Setnayan's own Meta ads (owner 2026-11-30, approved drawing
 * https://claude.ai/artifact/LEpxg6qvoJCBH1FEpwVAmj): the ads list with the month's
 * cap and the three buckets, Auto ads (they launch on their own, with Stop all),
 * Settings, and Create ad.
 *
 * On hold until the owner's settings are correct: the page says so at the top and
 * nothing reaches Meta's ad API until an ad account is saved and ads are on.
 *
 * Service-role reads after requireAdmin() (the studio shell): the three ads tables
 * are closed to every browser role.
 */
import Link from 'next/link';
import { formatCount } from '@/lib/format-number';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ConfirmForm } from '@/app/_components/confirm-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import { isFacebookConfigured } from '@/lib/social/facebook';
import { runAdsTick, AD_COLUMNS, SETTINGS_COLUMNS, type AdRow, type AdsSettings } from '@/lib/social/meta-ads/engine';
import { bucketShares, committed, grossOf, manilaMonthKey, peso, type AdBucket } from '@/lib/social/meta-ads/money';
import { BUCKET_LABEL, GOAL_LABEL, candidatesByBucket, parseAudience, type PostForPicking } from '@/lib/social/meta-ads/plan';
import { changeAd, setAdsSwitch, stopAllAutoAds } from '@/app/admin/social-queue/ads-actions';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { AdsSettingsForm } from './facebook-ads-settings';
import { CreateAdSheet, type PickablePost } from './facebook-ads-create';
import { CreateAdGroupSheet } from './facebook-ads-group';
import { isGroupCreative } from '@/lib/social/meta-ads/group';
import { AudiencePresetForm } from './facebook-ads-audience';
import { FacebookAdsSignups } from './facebook-ads-signups';

const btn = 'inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold transition-transform active:scale-[0.97]';
const quiet = `${btn} bg-ink/[0.06] text-ink hover:bg-ink/10`;
const stop = `${btn} border border-danger-600/30 text-danger-700 hover:bg-danger-50`;
const card = `${ADMIN_FRAME} p-4`;
const label = 'text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70';

type View = 'ads' | 'auto' | 'settings' | 'new' | 'group';

const ERRORS: Record<string, string> = {
  account: 'That ad account ID does not look right. It is the number after act_ in Meta Ads Manager.',
  cap: 'Type the monthly cap in pesos.',
  vat: 'VAT is a percent between 0 and 50.',
  split: 'The three shares must add up to 100.',
  running: 'Running at once is 1 to 10.',
  test: 'Test days are 0 to 7.',
  auto_budget: 'The auto daily amount must be more than ₱0.',
  auto_days: 'Auto ads run 1 to 30 days.',
  save: 'That could not be saved. Try again.',
  read: 'The ads settings could not be read, so nothing was changed.',
  preset: 'Pick Suppliers or Hosts.',
  audience: 'Pick at least one place and an age range from 18 to 65.',
  no_account: 'Save the ad account ID first.',
  no_token: 'The Facebook token is missing. Add it in Integration settings.',
  connect: 'Meta did not let the token open this ad account.',
  currency: 'The ad account is not in pesos. Meta does not let an account change currency; make a new one in PHP.',
  inactive: 'Meta says this ad account is not active. Check it in Meta Business Suite.',
  auto_not_ready: 'Auto ads need ads turned on, and the auto amount and days typed in Settings.',
  missing: 'That ad was not found.',
  state: 'Only an ad that is next up can be skipped.',
  meta: 'Meta refused it.',
  hold: 'Ads are on hold. Turn them on in Settings first.',
  ended: 'That ad has already ended.',
  full: 'The most ads are already running at once. Stop one first.',
  goal: 'Pick a goal.',
  daily: 'Type a daily amount in pesos.',
  days: 'An ad runs 1 to 30 days.',
  post: 'That post was not found.',
  post_live: 'Only a post that is already on Facebook can be boosted.',
  link: 'The link must go to setnayan.com.',
  creative: 'A new ad needs text and a link.',
  group_name: 'Name the group.',
  group: 'The group cannot be sent yet.',
};

const OKS: Record<string, string> = {
  saved: 'Saved.',
  preset: 'Audience saved.',
  ads_on: 'Ads are on.',
  ads_off: 'Ads are on hold. Nothing new reaches Meta.',
  auto_on: 'Auto ads are on. They start on their own inside the cap.',
  auto_off: 'Auto ads are off.',
  stopped_all: 'Auto is off and every running auto ad is paused.',
  created: 'Ad created.',
  group_created: 'Group created: one ad set with all its ads.',
  group_waiting: 'Group created. Facebook is still getting the video ready; the group starts on its own once it is.',
  paused: 'Paused.',
  stopped: 'Stopped.',
  resumed: 'Running again.',
  skipped: 'Skipped.',
};

const STATUS: Record<AdRow['status'], { text: string; tone: string }> = {
  next_up: { text: 'Next up', tone: 'bg-ink/[0.06] text-ink' },
  test_running: { text: 'Test running', tone: 'bg-[var(--sn-warning-soft)] text-ink' },
  running: { text: 'Running', tone: 'bg-success-50 text-success-700' },
  paused: { text: 'Paused', tone: 'bg-ink/[0.06] text-ink/70' },
  ended: { text: 'Ended', tone: 'bg-ink/[0.06] text-ink/70' },
  stopped: { text: 'Stopped', tone: 'bg-ink/[0.06] text-ink/70' },
  skipped: { text: 'Skipped', tone: 'bg-ink/[0.06] text-ink/70' },
  failed: { text: 'Needs a look', tone: 'bg-danger-50 text-danger-700' },
};

function monthName(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-PH', { month: 'long', timeZone: 'UTC' });
}

function Meter({ used, of }: { used: number; of: number }) {
  const pct = of > 0 ? Math.min(100, Math.round((used / of) * 100)) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-ink/[0.06]" role="meter" aria-valuemin={0} aria-valuemax={of} aria-valuenow={used}>
      <div className={`h-full ${used > of ? 'bg-danger-600' : 'bg-ink'}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function SubNav({ view }: { view: View }) {
  const items: Array<{ v: View; text: string }> = [
    { v: 'ads', text: 'Ads' },
    { v: 'auto', text: 'Auto ads' },
    { v: 'settings', text: 'Settings' },
  ];
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Facebook ads" className="inline-flex gap-0.5 rounded-lg bg-ink/[0.06] p-[3px]">
        <Link href="/admin/studio?tab=social-queue" className="inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold text-ink/70">
          Queue
        </Link>
        {items.map((i) => (
          <Link
            key={i.v}
            href={`/admin/studio?tab=facebook-ads${i.v === 'ads' ? '' : `&view=${i.v}`}`}
            aria-current={view === i.v ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold ${view === i.v ? 'bg-white text-ink shadow-[0_0_0_1px_rgba(0,0,0,0.08)] dark:bg-white/10' : 'text-ink/70'}`}
          >
            {i.text}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export async function FacebookAdsSurface({
  view: rawView,
  ok,
  error,
  detail,
  remaining,
  over,
  post,
}: {
  view?: string;
  ok?: string;
  error?: string;
  detail?: string;
  remaining?: string;
  over?: string;
  post?: string;
}) {
  const view: View = rawView === 'auto' || rawView === 'settings' || rawView === 'new' || rawView === 'group' ? rawView : 'ads';
  const admin = createAdminClient();
  after(() => runAdsTick().catch(() => {}));

  const now = new Date();
  const monthKey = manilaMonthKey(now);
  const [settingsRes, adsRes, fbConfigured] = await Promise.all([
    admin.from('meta_ads_settings').select(SETTINGS_COLUMNS).eq('id', true).maybeSingle(),
    admin.from('meta_ads').select(AD_COLUMNS).order('created_at', { ascending: false }).limit(60),
    isFacebookConfigured(),
  ]);
  if (settingsRes.error) logQueryError('FacebookAdsSurface (settings)', settingsRes.error);
  if (adsRes.error) logQueryError('FacebookAdsSurface (ads)', adsRes.error);
  const s = settingsRes.data as unknown as AdsSettings | null;
  const ads = (adsRes.data ?? []) as unknown as AdRow[];

  if (!s) {
    return (
      <div>
        <PageMasthead title="Facebook ads" />
        <ReadFailed what="the ads settings" />
      </div>
    );
  }

  const cap = Number(s.monthly_cap_php);
  const used = committed(ads, monthKey, s.vat_rate);
  const shares = bucketShares(s);
  const left = Math.max(0, Math.round((cap - used.total) * 100) / 100);
  const active = ads.filter((a) => a.status === 'running' || a.status === 'test_running');
  const onHold = !s.ads_enabled || !s.ad_account_id;

  const flash = error ? (
    <p role="alert" className="mb-4 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
      {error === 'cap'
        ? `This ad costs more than is left this month. ${peso(Number(remaining ?? 0))} is left, so it is ${peso(Number(over ?? 0))} over.`
        : `${ERRORS[error] ?? 'Something went wrong.'}${detail ? ` ${detail}` : ''}`}
    </p>
  ) : ok && OKS[ok] ? (
    <p role="status" className="mb-4 rounded-lg bg-success-50 px-3 py-2 text-sm text-success-700">
      {OKS[ok]}
    </p>
  ) : null;

  const holdBanner = onHold ? (
    <div className={`${card} mb-5 flex flex-wrap items-center justify-between gap-3`}>
      <div>
        <p className="font-semibold">Ads are on hold</p>
        <p className="text-sm text-ink/70">
          {!s.ad_account_id ? 'Save the ad account in Settings.' : 'Turn ads on in Settings.'} Nothing is sent to Meta until then.
        </p>
      </div>
      {view !== 'settings' ? (
        <Link href="/admin/studio?tab=facebook-ads&view=settings" className={quiet}>
          Open Settings
        </Link>
      ) : null}
    </div>
  ) : null;

  const capCard = (
    <div className={`${card} grid gap-4 sm:grid-cols-[1.2fr_1fr_1fr_1fr]`}>
      <div className="grid content-start gap-2">
        <p className={label}>This month</p>
        <p className="text-lg font-semibold tabular-nums">
          {peso(used.total)} of {peso(cap)} used
        </p>
        <Meter used={used.total} of={cap} />
        <p className="text-sm text-ink/70">
          {peso(left)} left in {monthName(monthKey)}
        </p>
      </div>
      {(['supplier', 'host', 'did_well'] as AdBucket[]).map((b) => (
        <div key={b} className="grid content-start gap-2">
          <p className={label}>
            {BUCKET_LABEL[b]} · {b === 'supplier' ? s.split_supplier_pct : b === 'host' ? s.split_host_pct : s.split_did_well_pct}%
          </p>
          <p className="text-sm font-semibold tabular-nums">
            {peso(used.byBucket[b])} of {peso(shares[b])}
          </p>
          <Meter used={used.byBucket[b]} of={shares[b]} />
        </div>
      ))}
    </div>
  );

  if (view === 'new') {
    const since = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
    const { data: postData, error: postErr } = await admin
      .from('social_posts')
      .select('post_id,title,body,link_url,media_url,media_urls,facebook_post_id,scheduled_for,source_type,slot')
      .eq('status', 'published')
      .not('facebook_post_id', 'is', null)
      .gte('scheduled_for', since)
      .order('scheduled_for', { ascending: false })
      .limit(40);
    if (postErr) logQueryError('FacebookAdsSurface (posts)', postErr);
    const posts: PickablePost[] = ((postData ?? []) as Array<PostForPicking & { media_url: string | null; media_urls: string[] | null }>).map((p) => ({
      post_id: p.post_id,
      title: p.title,
      body: p.body,
      link_url: p.link_url,
      photo: p.media_urls?.[0] ?? p.media_url ?? null,
      scheduled_for: p.scheduled_for,
      source_type: p.source_type,
    }));
    const presets = (s.audience_presets ?? {}) as Record<string, unknown>;
    return (
      <div>
        <PageMasthead title="Facebook ads" />
        <SubNav view={view} />
        {flash}
        {holdBanner}
        {postErr ? <ReadFailed what="the published posts" /> : null}
        <CreateAdSheet
          posts={posts}
          startPostId={post ?? null}
          presets={{ supplier: parseAudience(presets.supplier), host: parseAudience(presets.host) }}
          money={{
            cap,
            committed: used.total,
            vatRate: Number(s.vat_rate),
            testDays: s.test_days,
            shares,
            usedByBucket: used.byBucket,
          }}
          onHold={onHold}
        />
      </div>
    );
  }

  if (view === 'group') {
    const presets = (s.audience_presets ?? {}) as Record<string, unknown>;
    return (
      <div>
        <PageMasthead title="Facebook ads" />
        <SubNav view={view} />
        {flash}
        {holdBanner}
        <CreateAdGroupSheet
          presets={{ supplier: parseAudience(presets.supplier), host: parseAudience(presets.host) }}
          money={{ cap, committed: used.total, vatRate: Number(s.vat_rate) }}
          onHold={onHold}
        />
      </div>
    );
  }

  if (view === 'settings') {
    const presets = (s.audience_presets ?? {}) as Record<string, unknown>;
    return (
      <div>
        <PageMasthead title="Facebook ads" />
        <SubNav view={view} />
        {flash}
        {holdBanner}
        <section className={`${card} mb-5 grid gap-3`}>
          <h2 className="text-base font-semibold">Ad account</h2>
          <p className="text-sm text-ink/70">
            The token is the Facebook token in Integration settings. It needs ads_management and ads_read added in Meta.
            {fbConfigured ? '' : ' It is not set yet.'}{' '}
            <Link href="/admin/integrations" className="underline underline-offset-4">
              Open Integration settings
            </Link>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <form action={setAdsSwitch}>
              <input type="hidden" name="which" value="ads" />
              <input type="hidden" name="on" value={s.ads_enabled ? '0' : '1'} />
              <SubmitButton pendingLabel={s.ads_enabled ? 'Turning off…' : 'Checking the account…'} className={s.ads_enabled ? quiet : `${btn} button-primary`}>
                {s.ads_enabled ? 'Put ads on hold' : 'Turn ads on'}
              </SubmitButton>
            </form>
            <span className="text-sm text-ink/70">{s.ads_enabled ? 'Ads are on.' : 'Ads are on hold.'}</span>
          </div>
        </section>

        <AdsSettingsForm
          initial={{
            ad_account_id: s.ad_account_id ?? '',
            monthly_cap_php: String(Math.round(Number(s.monthly_cap_php))),
            vat_pct: String(Math.round(Number(s.vat_rate) * 10000) / 100),
            max_running: String(s.max_running),
            test_days: String(s.test_days),
            split_supplier_pct: String(s.split_supplier_pct),
            split_host_pct: String(s.split_host_pct),
            split_did_well_pct: String(s.split_did_well_pct),
            auto_daily_budget_php: s.auto_daily_budget_php == null ? '' : String(Math.round(Number(s.auto_daily_budget_php))),
            auto_run_days: s.auto_run_days == null ? '' : String(s.auto_run_days),
            rule_supplier: s.auto_rules?.supplier !== false,
            rule_host: s.auto_rules?.host !== false,
            rule_did_well: s.auto_rules?.did_well !== false,
          }}
        />

        <section className={`${card} grid gap-4`}>
          <h2 className="text-base font-semibold">Who sees the ads</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <AudiencePresetForm preset="supplier" title="Suppliers" initial={parseAudience(presets.supplier)} />
            <AudiencePresetForm preset="host" title="Hosts" initial={parseAudience(presets.host)} />
          </div>
        </section>
      </div>
    );
  }

  if (view === 'auto') {
    // What auto would pick right now — shown even on hold, so the rules can be checked first.
    const since = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
    const { data: pData, error: pErr } = await admin
      .from('social_posts')
      .select('post_id,source_type,slot,link_url,facebook_post_id,scheduled_for,title,body')
      .eq('status', 'published')
      .not('facebook_post_id', 'is', null)
      .gte('scheduled_for', since)
      .limit(200);
    if (pErr) logQueryError('FacebookAdsSurface (auto posts)', pErr);
    const pickable = (pData ?? []) as PostForPicking[];
    const { data: eData } = pickable.length
      ? await admin.from('social_post_engagement').select('post_id,reactions,comments,shares').in('post_id', pickable.map((p) => p.post_id))
      : { data: [] };
    const engagement = new Map(((eData ?? []) as Array<{ post_id: string; reactions: number; comments: number; shares: number }>).map((e) => [e.post_id, e]));
    const monthAds = ads.filter((a) => a.month_key === monthKey);
    const picks = candidatesByBucket({
      posts: pickable,
      engagement,
      boostedThisMonth: new Set(monthAds.filter((a) => a.social_post_id && a.status !== 'skipped').map((a) => a.social_post_id!)),
      rules: { supplier: s.auto_rules?.supplier !== false, host: s.auto_rules?.host !== false, did_well: s.auto_rules?.did_well !== false },
      now,
    });
    const autoReady = Number(s.auto_daily_budget_php) > 0 && Number(s.auto_run_days) >= 1;
    const yesterdayKey = new Date(now.getTime() + 8 * 3600 * 1000 - 24 * 3600 * 1000).toISOString().slice(0, 10);
    const startedYesterday = ads.filter((a) => a.origin === 'auto' && a.starts_at && new Date(Date.parse(a.starts_at) + 8 * 3600 * 1000).toISOString().slice(0, 10) === yesterdayKey);
    const autoSpent = ads.filter((a) => a.origin === 'auto' && a.month_key === monthKey).reduce((n, a) => n + grossOf(Number(a.spend_php), s.vat_rate), 0);

    return (
      <div>
        <PageMasthead title="Facebook ads" />
        <SubNav view={view} />
        {flash}
        {holdBanner}
        <div className="grid max-w-2xl gap-5">
          <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <p className="font-semibold">Auto ads {s.auto_enabled ? 'are on' : 'are off'}</p>
              <p className="text-sm text-ink/70">
                {autoReady
                  ? `${peso(Number(s.auto_daily_budget_php))} a day for ${s.auto_run_days} days each, at most ${s.max_running} running at once, inside the cap.`
                  : 'Type the daily amount and days for auto ads in Settings first.'}
              </p>
            </div>
            {s.auto_enabled ? (
              <ConfirmForm
                action={stopAllAutoAds}
                title="Stop all auto ads?"
                confirmLabel="Stop all"
                message="Auto turns off and every running auto ad is paused on Meta. Hand-made ads keep running."
              >
                <SubmitButton pendingLabel="Stopping…" className={stop}>
                  Stop all
                </SubmitButton>
              </ConfirmForm>
            ) : (
              <form action={setAdsSwitch}>
                <input type="hidden" name="which" value="auto" />
                <input type="hidden" name="on" value="1" />
                <SubmitButton pendingLabel="Turning on…" className={`${btn} button-primary`}>
                  Turn auto ads on
                </SubmitButton>
              </form>
            )}
          </div>

          <section className="grid gap-2">
            <h2 className={label}>What auto would boost now</h2>
            {pErr ? <ReadFailed what="the published posts" /> : null}
            <ul className={`${card} grid gap-3`}>
              {(['supplier', 'host', 'did_well'] as AdBucket[]).map((b) => {
                const p = picks[b];
                const e = p ? engagement.get(p.post.post_id) : undefined;
                return (
                  <li key={b} className="grid gap-0.5">
                    <span className="text-sm font-semibold">{BUCKET_LABEL[b]}</span>
                    <span className="text-sm text-ink/70">
                      {p
                        ? `${p.post.title || p.post.body.slice(0, 80)}${b === 'did_well' && e ? ` · ${formatCount(e.comments + e.shares)} comments + shares` : ''}`
                        : 'Nothing fits this rule right now.'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="grid gap-2">
            <h2 className={label}>Yesterday</h2>
            <div className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-3`}>
              <p className="text-sm">
                Started <span className="block text-lg font-semibold tabular-nums">{startedYesterday.length}</span>
              </p>
              <p className="text-sm">
                Running <span className="block text-lg font-semibold tabular-nums">{active.filter((a) => a.origin === 'auto').length}</span>
              </p>
              <p className="text-sm">
                Auto spent this month <span className="block text-lg font-semibold tabular-nums">{peso(autoSpent)}</span>
              </p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── Ads (default) ─────────────────────────────────────────────────────────
  return (
    <div>
      <PageMasthead
        title="Facebook ads"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/studio?tab=facebook-ads&view=group" className={quiet}>
              New ad group
            </Link>
            <Link href="/admin/studio?tab=facebook-ads&view=new" className={`${btn} button-primary`}>
              New ad
            </Link>
          </div>
        }
      />
      <SubNav view={view} />
      {flash}
      {holdBanner}
      {capCard}
      <FacebookAdsSignups />
      <section className="mt-6 grid gap-2">
        <h2 className={label}>Ads</h2>
        {adsRes.error ? <ReadFailed what="the ads" /> : null}
        {active.length >= s.max_running ? (
          <p className="text-sm text-ink/70">
            {active.length} ads are running, the most at once. A new one starts when one ends or you stop one.
          </p>
        ) : null}
        {!adsRes.error && ads.length === 0 ? (
          <p className={`${card} text-sm text-ink/70`}>No ads yet. New ad boosts a published post or makes a new one.</p>
        ) : null}
        <ul className="grid gap-2">
          {ads.map((a) => {
            const st = STATUS[a.status];
            const day =
              a.starts_at && (a.status === 'running' || a.status === 'test_running')
                ? Math.min(a.test_days + a.run_days, Math.max(1, Math.ceil((now.getTime() - Date.parse(a.starts_at)) / 86_400_000)))
                : null;
            const spent = grossOf(Number(a.spend_php), s.vat_rate);
            const result = a.goal === 'traffic' ? `${formatCount(a.link_clicks)} link clicks` : a.goal === 'awareness' ? `${formatCount(a.reach)} reached` : `${formatCount(a.engagements)} engagements`;
            const name = a.creative?.group_name || a.creative?.title || (a.creative?.message ?? '').slice(0, 70) || a.code;
            const groupSize = isGroupCreative(a.creative) ? (a.creative.ads ?? []).length : 0;
            return (
              <li key={a.ad_id} className={`${card} grid gap-3 sm:grid-cols-[minmax(0,1.6fr)_auto_auto_minmax(0,1fr)_auto] sm:items-center`}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="text-sm text-ink/70">
                    {BUCKET_LABEL[a.bucket]} · {GOAL_LABEL[a.goal]}
                    {a.kind === 'always_on' ? ' · always on' : ''}
                    {groupSize ? ` · group of ${formatCount(groupSize)} ad${groupSize === 1 ? '' : 's'} in one ad set` : ''}
                    {a.origin === 'auto' ? ' · picked by Auto ads' : ''}
                  </p>
                  {a.last_error ? <p className="text-sm text-danger-700">{a.last_error}</p> : null}
                </div>
                <div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-semibold ${st.tone}`}>{st.text}</span>
                  {day ? <span className="mt-1 block text-[12px] text-ink/70">Day {formatCount(day)} of {formatCount(a.test_days + a.run_days)}</span> : null}
                </div>
                <p className="text-sm tabular-nums">
                  <span className="block text-[12px] text-ink/70">Spent</span>
                  {peso(spent)} of {peso(Number(a.reserved_php))}
                </p>
                <p className="text-sm tabular-nums">{result}</p>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {a.status === 'next_up' ? (
                    <form action={changeAd}>
                      <input type="hidden" name="ad_id" value={a.ad_id} />
                      <input type="hidden" name="to" value="skip" />
                      <SubmitButton pendingLabel="Skipping…" className={quiet}>
                        Skip
                      </SubmitButton>
                    </form>
                  ) : null}
                  {a.status === 'running' || a.status === 'test_running' ? (
                    <form action={changeAd}>
                      <input type="hidden" name="ad_id" value={a.ad_id} />
                      <input type="hidden" name="to" value="pause" />
                      <SubmitButton pendingLabel="Pausing…" className={quiet}>
                        Pause
                      </SubmitButton>
                    </form>
                  ) : null}
                  {a.status === 'paused' && a.meta_campaign_id ? (
                    <form action={changeAd}>
                      <input type="hidden" name="ad_id" value={a.ad_id} />
                      <input type="hidden" name="to" value="resume" />
                      <SubmitButton pendingLabel="Starting…" className={quiet}>
                        Resume
                      </SubmitButton>
                    </form>
                  ) : null}
                  {(a.status === 'running' || a.status === 'test_running' || a.status === 'paused') && a.meta_campaign_id ? (
                    <ConfirmForm action={changeAd} title="Stop this ad?" confirmLabel="Stop" message="It stops on Meta now and does not start again. What it already spent stays counted.">
                      <input type="hidden" name="ad_id" value={a.ad_id} />
                      <input type="hidden" name="to" value="stop" />
                      <SubmitButton pendingLabel="Stopping…" className={stop}>
                        Stop
                      </SubmitButton>
                    </ConfirmForm>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
