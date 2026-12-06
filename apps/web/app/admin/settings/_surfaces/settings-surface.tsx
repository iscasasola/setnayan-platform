// Money-split studio surface — the body of the former settings page,
// re-homed here (2026-07-10). actions/_components stay in /admin/settings; the
// legacy route is now a redirect (or, for pricing/settings, the studio shell).
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Building,
  CreditCard,
  Image as ImageIcon,
  Music,
  Trash2,
} from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createAdminClient } from '@/lib/supabase/admin';
import { SubmitButton } from '@/app/_components/submit-button';
import { Field } from '@/app/_components/forms/field';
import { FormFlash } from '@/app/_components/forms/form-flash';
import {
  fetchPlatformSettingsMeasured,
  fetchDriveSpeed,
  fetchGrowLines,
  fetchArticleWriteLimit,
} from '@/lib/platform-settings';
import { getLoaderSettings } from '@/lib/loader-settings';
import { fetchDeepSearchRunsPerMonth } from '@/lib/vendor-deep-search-addon';
import { removeBrandIcon, saveBusinessIdentity } from '@/app/admin/settings/actions';
import { TinInput } from '@/app/admin/settings/_components/tin-input';
import { BrandIconUploadForm } from '@/app/admin/settings/_components/brand-icon-form';
import { LoaderAppearanceCard } from '@/app/admin/settings/_components/loader-appearance-card';
import { SentrySmokeTestButton } from '@/app/admin/settings/_components/sentry-smoke-test-button';

import { requireAdmin } from '@/lib/admin/require-admin';

type Props = {
  searchParams: Promise<{
    saved?: string;
    error?: string;
    brand_icon?: string;
    brand_icon_removed?: string;
    loader_saved?: string;
  }>;
};

/**
 * Platform settings · business identity + system health (V2).
 *
 * 2026-05-29 restructure: BDO/GCash account fields + Merchant QR codes used
 * to live here too. They moved to `/admin/settings/payment-methods` per
 * owner directive ("shouldn't this be at payment methods?") because they're
 * payment configuration, not business identity. Couples reference those
 * rails when transferring for an order; business identity is what's printed
 * on every transaction receipt. Two distinct concerns, two surfaces.
 *
 * What stays here: business name, TIN, address, email, default VAT rate
 * (all values printed on transaction receipts) + the Sentry prod smoke test
 * button under System health (owner-only one-shot diagnostic).
 *
 * What moved: BDO + GCash account info + QR uploads + remove actions.
 * The "Manage payment methods →" link card below carries hosts to the
 * canonical home for those fields.
 */
export async function SettingsSurface({ searchParams }: Props) {
  await requireAdmin();
  const search = await searchParams;
  const admin = createAdminClient();
  // 🔒 MEASURED, NOT FALLBACK (2026-09-30). A refused read seeds the business
  // identity + digest forms with FALLBACK blanks/defaults; Save would write
  // them over the real values printed on every receipt. Disable Save instead.
  const { settings, readFailed: settingsReadFailed } =
    await fetchPlatformSettingsMeasured(admin);
  // Soft probe (degrades to defaults pre-migration 20270503417266).
  const driveSpeed = await fetchDriveSpeed(admin);
  const growLines = await fetchGrowLines(admin);
  // 🕶 Articles' rate limit (owner 2026-12-05) — its own read, so a refused read locks only these two fields.
  const articleLimit = await fetchArticleWriteLimit(admin);
  // 🔎 Deep Search's monthly searches (owner 2026-11-22, "Deep Search 1 a month") — its own read, so a database without
  // the column locks only this field.
  const deepSearchRuns = await fetchDeepSearchRunsPerMonth(admin);
  // Loader appearance (owner 2026-07-05; degrades to DEFAULT pre-migration
  // 20270520000000).
  const loaderConfig = await getLoaderSettings();

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* The tab strip already says "Settings". The name stays in the
          document at zero pixels.
          ⚖ The sentence survives, for its last clause: these are NOT BIR
          Official Receipts. Getting that wrong is a tax problem, not a
          layout one. */}
      <PageMasthead title="Platform settings" />
      <p className="mb-6 text-sm text-ink/70">
        Business identity printed on every transaction receipt. Everything
        here is read-everywhere across the app; only internal and team-member
        admins can edit. The actual BIR Official Receipt for a paid order
        is issued separately, offline &mdash; these are not BIR ORs.
      </p>

      {search.error ? (
        <FormFlash tone="error">{decodeURIComponent(search.error)}</FormFlash>
      ) : null}
      {search.saved ? (
        <FormFlash tone="success">
          Settings saved. Live changes propagate to all surfaces immediately.
        </FormFlash>
      ) : null}
      {search.brand_icon ? (
        <FormFlash tone="success">
          Brand icon updated. It now shows on the browser tab, the app icon, and
          the in-app logo everywhere. Browsers may keep the old tab icon cached
          for a bit &mdash; see the note below to clear it once.
        </FormFlash>
      ) : null}
      {search.brand_icon_removed ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink/80"
        >
          Brand icon reset to the default gold Setnayan mark.
        </p>
      ) : null}
      {search.loader_saved ? (
        <FormFlash tone="success">
          Loading animation updated. It applies on the next navigation.
        </FormFlash>
      ) : null}

      {settingsReadFailed ? (
        <FormFlash tone="error">
          Couldn&rsquo;t load the saved settings — refresh to try again. Saving
          is off until they load, so blank fields can&rsquo;t overwrite the real
          ones.
        </FormFlash>
      ) : null}

      <form action={saveBusinessIdentity} className="space-y-8">
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Building className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
              Business identity
            </h2>
          </div>
          <Field label="Business name" htmlFor="business_name">
            <input
              id="business_name"
              name="business_name"
              required
              defaultValue={settings.business_name}
              className="input-field"
            />
          </Field>
          <Field
            label="Tax Identification Number (TIN)"
            htmlFor="business_tin"
            help="Format: 000-000-000-000. Shown on every transaction receipt. Dashes are inserted automatically as you type."
          >
            <TinInput defaultValue={settings.business_tin ?? ''} />
          </Field>
          <Field label="Business address" htmlFor="business_address">
            <textarea
              autoComplete="off"
              id="business_address"
              name="business_address"
              rows={3}
              defaultValue={settings.business_address ?? ''}
              placeholder="Suite 123, ABC Building, Quezon City"
              className="input-field min-h-[80px] py-2"
            />
          </Field>
          <Field label="Business email" htmlFor="business_email">
            <input
              autoComplete="off"
              id="business_email"
              name="business_email"
              type="email"
              defaultValue={settings.business_email ?? ''}
              placeholder="hello@setnayan.com"
              className="input-field"
            />
          </Field>
          <Field
            label="Default VAT rate (%)"
            htmlFor="default_vat_rate_pct"
            help="Use the Philippine standard VAT rate. Receipts already issued won't be re-rated."
          >
            <input
              id="default_vat_rate_pct"
              name="default_vat_rate_pct"
              type="number"
              min={0}
              max={100}
              step="0.01"
              required
              defaultValue={settings.default_vat_rate_pct}
              className="input-field"
            />
          </Field>
          <Field
            label="Repost-watch match sensitivity"
            htmlFor="repost_watch_hamming_threshold"
            help="Reverse-image theft watch. Two supplier images flag as a repost when their perceptual hashes differ by ≤ this many bits (0–64). Lower = stricter (near-identical only); higher = looser (more, fuzzier matches). Default 10. Detect-and-flag for /admin/repost-watch review only — never auto-blocks."
          >
            <input
              id="repost_watch_hamming_threshold"
              name="repost_watch_hamming_threshold"
              type="number"
              min={0}
              max={64}
              step={1}
              required
              defaultValue={settings.repost_watch_hamming_threshold}
              className="input-field"
            />
          </Field>
          {/* 🚗 Slice 5 (owner 2026-11-04, "Admin-set speed"): no default — blank means no drive is estimated. */}
          <Field
            label="Average driving speed (km/h)"
            htmlFor="drive_speed_kmh"
            help={
              driveSpeed.read
                ? 'Turns the distance between two same-day events into a crew’s drive on the supplier schedule, so a crew booked too close together is flagged. Distances are straight lines between the two venue pins, so set this lower than road speed to allow for traffic and turns. Leave blank to flag only overlapping times.'
                : 'Couldn’t read the current speed, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="drive_speed_kmh"
              name="drive_speed_kmh"
              type="number"
              min={1}
              max={150}
              step="0.5"
              disabled={!driveSpeed.read}
              defaultValue={driveSpeed.read && driveSpeed.kmh !== null ? driveSpeed.kmh : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          {/* 🌱 Today v2 (owner 2026-11-18, pick 1): the two grow lines are the owner's — blank means that stage is off. */}
          <Field
            label="Few inquiries — in 28 days"
            htmlFor="grow_few_inquiries_28d"
            help={
              growLines.read
                ? 'A supplier with fewer inquiries than this in the last 28 days sees “Get inquiries” on Today: share your page, print your QR. Leave blank to keep that stage off.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="grow_few_inquiries_28d"
              name="grow_few_inquiries_28d"
              type="number"
              min={1}
              max={10000}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.fewInquiries !== null ? growLines.fewInquiries : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="Few bookings — this month"
            htmlFor="grow_few_bookings_month"
            help={
              growLines.read
                ? 'A supplier with fewer bookings than this dated this month sees “Win bookings” on Today: reply within 1 hour, send your quote, add where couples pay you. Leave blank to keep that stage off.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="grow_few_bookings_month"
              name="grow_few_bookings_month"
              type="number"
              min={1}
              max={10000}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.fewBookings !== null ? growLines.fewBookings : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          {/* ⚙ Today v3 part 5 (owner 19 Nov, “Yes, all your picks”): Today’s three other numbers — blank means that rule is off. */}
          <Field
            label="Shared photos — days of silence"
            htmlFor="story_photo_silence_days"
            help={
              growLines.read
                ? 'After a supplier wraps up an event, the photos they share to the couple’s story count as accepted after this many days with no answer. Nothing is ever removed. Leave blank to keep photos waiting until the couple answers.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="story_photo_silence_days"
              name="story_photo_silence_days"
              type="number"
              min={1}
              max={90}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.silenceDays !== null ? growLines.silenceDays : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="“Soon” — inquiry or booking ask, in hours"
            htmlFor="today_soon_ask_hours"
            help={
              growLines.read
                ? 'A supplier’s Today shows an inquiry unanswered for this many hours, or a booking ask whose window closes within them, in amber with the word “Soon”. Leave blank to keep that colour off.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="today_soon_ask_hours"
              name="today_soon_ask_hours"
              type="number"
              min={1}
              max={720}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.soonAskHours !== null ? growLines.soonAskHours : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="“Soon” — an event beyond tomorrow, in days"
            htmlFor="today_soon_event_days"
            help={
              growLines.read
                ? 'Booked events beyond tomorrow and this many days away or fewer show on a supplier’s Today as one line, “This week: N events”, that opens the calendar. Leave blank to keep it off.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="today_soon_event_days"
              name="today_soon_event_days"
              type="number"
              min={1}
              max={60}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.soonEventDays !== null ? growLines.soonEventDays : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="Who gets new inquiries — own clients before a shop’s own split"
            htmlFor="inquiry_split_own_enough"
            help={
              growLines.read
                ? 'A supplier’s new inquiries go to one Account Manager by last name. Once a card has this many past clients, its split is cut from the shop’s own clients; until then, and while this is blank, from every Setnayan inquiry of that event type.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="inquiry_split_own_enough"
              name="inquiry_split_own_enough"
              type="number"
              min={1}
              max={100000}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.splitOwnEnough != null ? growLines.splitOwnEnough : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="Reviews that count — real guests at an event the couple did not find here"
            htmlFor="proof_real_guests_min"
            help={
              growLines.read
                ? 'A review moves a supplier’s stars, medals and events done when the couple found them on Setnayan, or when at least this many different guests replied to the invitation or took Papic photos at the event. Leave blank and only the first way counts; the other reviews still show, marked as the supplier’s own client.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="proof_real_guests_min"
              name="proof_real_guests_min"
              type="number"
              min={1}
              max={100000}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.proofRealGuestsMin != null ? growLines.proofRealGuestsMin : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="Trust in search — how much more trust each step needs"
            htmlFor="trust_search_step"
            help={
              growLines.read
                ? 'Among suppliers that fit a search, those trusted by more shops show higher. Each step needs this many times the trusted shops of the one below: 2 means steps at 1, 2, 4 and 8 shops. Leave blank and trust does not move anyone.'
                : 'Couldn’t read the current line, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="trust_search_step"
              name="trust_search_step"
              type="number"
              min={2}
              max={10}
              step={1}
              disabled={!growLines.read}
              defaultValue={growLines.read && growLines.trustSearchStep != null ? growLines.trustSearchStep : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          {/* 🕶 Owner 2026-12-05 ("Articles like Reddit", honesty rule 4): the rate limit is the owner's. Blank = posting
              on Articles is paused, and people are told so in plain words. */}
          <Field
            label="Articles — posts and replies one account may send"
            htmlFor="article_write_limit"
            help={
              articleLimit.read
                ? articleLimit.perWindow == null || articleLimit.windowMinutes == null
                  ? 'Not set yet, so posting on Articles is paused: people see a plain reason and keep their words. Set both numbers to open it.'
                  : 'Past this many in the window, a person sees “Slow down a little” and keeps their words. Setnayan’s own articles are never limited.'
                : 'Couldn’t read the current limit, so these fields are locked to keep a save from clearing them. Reload to try again.'
            }
          >
            <input
              id="article_write_limit"
              name="article_write_limit"
              type="number"
              min={1}
              max={1000}
              step={1}
              disabled={!articleLimit.read}
              defaultValue={articleLimit.read && articleLimit.perWindow != null ? articleLimit.perWindow : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          <Field
            label="Articles — the window, in minutes"
            htmlFor="article_write_window_minutes"
            help={
              articleLimit.read
                ? 'The posts and replies above are counted over this many minutes (1 to 1,440).'
                : 'Couldn’t read the current window, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="article_write_window_minutes"
              name="article_write_window_minutes"
              type="number"
              min={1}
              max={1440}
              step={1}
              disabled={!articleLimit.read}
              defaultValue={articleLimit.read && articleLimit.windowMinutes != null ? articleLimit.windowMinutes : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
          {/* 🔎 Owner 2026-11-22 (DECISION_LOG "DEEP SEARCH ALLOWANCE = 1 RUN A MONTH"): the paid plans' searches. */}
          <Field
            label="Deep Search — searches each paid month on Plus, Pro and Ultra"
            htmlFor="deep_search_runs_per_month"
            help={
              deepSearchRuns.read
                ? 'Each paid supplier plan includes this many Deep Searches a month. They reset when the shop’s next paid month starts; unused ones don’t carry over. Free and Verified get none. Leave blank and no search is included.'
                : 'Couldn’t read the current number, so this field is locked to keep a save from clearing it. Reload to try again.'
            }
          >
            <input
              id="deep_search_runs_per_month"
              name="deep_search_runs_per_month"
              type="number"
              min={1}
              max={31}
              step={1}
              disabled={!deepSearchRuns.read}
              defaultValue={deepSearchRuns.read && deepSearchRuns.perMonth !== null ? deepSearchRuns.perMonth : ''}
              placeholder="Not set"
              className="input-field"
            />
          </Field>
        </section>

        <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/50">
            Last updated{' '}
            {new Date(settings.updated_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
          </p>
          <SubmitButton
            className="button-primary inline-flex items-center gap-2"
            pendingLabel="Saving…"
            disabled={settingsReadFailed}
          >
            Save business identity
          </SubmitButton>
        </div>
      </form>

      <BrandIconCard
        hasIcon={Boolean(settings.brand_icon_master_url)}
        previewUrl={
          settings.brand_icon_png_512_url ??
          settings.brand_icon_svg_url ??
          settings.brand_icon_master_url
        }
        faviconUrl={settings.brand_favicon_ico_url}
        version={settings.brand_icon_version}
      />

      <LoaderAppearanceCard
        initialVariant={loaderConfig.variant}
        initialVeilOpacity={loaderConfig.veilOpacity}
        initialStepIntervalMs={loaderConfig.stepIntervalMs}
        initialPopEnabled={loaderConfig.popEnabled}
      />

      {/* Onboarding settings moved to their own type-organized surface
          (/admin/onboarding) 2026-06-09 — background music + future onboarding
          knobs live there, grouped by onboarding type. */}
      <div className="mt-10 border-t border-ink/10 pt-8">
        <Link
          href="/admin/ugat?tab=onboarding"
          className="group block sn-tile p-5 hover:border-terracotta/30 hover:bg-terracotta/5"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-terracotta/10 text-terracotta">
              <Music className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">Onboarding</h3>
                <ArrowRight
                  aria-hidden
                  className="h-4 w-4 text-ink/40 transition group-hover:translate-x-0.5 group-hover:text-mulberry"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-1 text-sm text-ink/60">
                Settings for the new-account onboarding flows — background music
                and future per-flow knobs, grouped by onboarding type. (Moved
                here from this page.)
              </p>
            </div>
          </div>
        </Link>
      </div>

      <div className="mt-10 border-t border-ink/10 pt-8">
        <Link
          href="/admin/settings/payment-methods"
          className="group block sn-tile p-5 hover:border-terracotta/30 hover:bg-terracotta/5"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-terracotta/10 text-terracotta">
              <CreditCard className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">Payment methods</h3>
                <ArrowRight
                  aria-hidden
                  className="h-4 w-4 text-ink/40 transition group-hover:translate-x-0.5 group-hover:text-mulberry"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-1 text-sm text-ink/60">
                The receiving accounts (any bank or e-wallet) + QR codes the
                app shows to couples on order detail pages.
              </p>
            </div>
          </div>
        </Link>
      </div>

      <div className="mt-10 space-y-4 border-t border-ink/10 pt-8">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
              System health
            </h2>
          </div>
          <p className="text-sm text-ink/60">
            Verify production observability is wired and routing alerts correctly.
            One-shot owner actions — no background sweeps.
          </p>
        </header>

        <section className="sn-tile p-5">
          <h3 className="text-sm font-semibold text-ink">Sentry prod smoke test</h3>
          <p className="mt-1 text-xs text-ink/60">
            Triggers a controlled error tagged{' '}
            <code className="rounded bg-ink/5 px-1 py-0.5 font-mono">source=manual-smoke-test</code>
            {' '}so it&rsquo;s easy to find in the Sentry dashboard. POST-only — the
            endpoint cannot be triggered by URL paste or preview-deploy crawlers.
          </p>
          <div className="mt-4">
            <SentrySmokeTestButton />
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Default brand icon card (owner 2026-06-10). One square upload → the whole
 * icon set (browser-tab favicon, iOS app icon, in-app logo). Resetting returns
 * to the built-in gold Setnayan mark.
 */
function BrandIconCard({
  hasIcon,
  previewUrl,
  faviconUrl,
  version,
}: {
  hasIcon: boolean;
  previewUrl: string | null;
  faviconUrl: string | null;
  version: number;
}) {
  const bust = (url: string | null) =>
    url ? `${url}${url.includes('?') ? '&' : '?'}v=${version}` : null;
  const logoSrc = bust(previewUrl);
  const tabSrc = bust(faviconUrl ?? previewUrl);

  return (
    <div className="mt-10 space-y-4 border-t border-ink/10 pt-8">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
            Default brand icon
          </h2>
        </div>
        <p className="text-sm text-ink/60">
          Upload one square image and we&rsquo;ll generate the whole set &mdash;
          the browser-tab favicon, the iOS/Android home-screen icon, and the
          in-app logo. It propagates everywhere immediately. PNG, JPEG, WebP, or
          SVG; a square logo on a transparent background works best. Leave it
          unset to use the default gold Setnayan mark.
        </p>
      </header>

      <section className="space-y-4 sn-tile p-5">
        {hasIcon && logoSrc ? (
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-9 items-center rounded-md border border-ink/10 bg-white px-2 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tabSrc ?? logoSrc} alt="" width={16} height={16} className="block" />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/50">
                Tab · 16px
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt="Current brand icon"
                width={48}
                height={48}
                className="block rounded-md"
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/50">
                Logo · 48px
              </span>
            </div>
            <div className="flex-1 space-y-2 text-sm text-ink/65">
              <p>This custom icon is live across the browser tab, app icon, and in-app logo.</p>
              <form action={removeBrandIcon}>
                <SubmitButton
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-danger-700 disabled:cursor-not-allowed disabled:opacity-60"
                  pendingLabel="Resetting…"
                >
                  <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Reset to default
                </SubmitButton>
              </form>
            </div>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-ink/15 bg-white/50 p-3 text-xs text-ink/55">
            Using the default gold Setnayan mark. Upload a square image below to
            replace it everywhere.
          </p>
        )}

        <div className="border-t border-ink/10 pt-4">
          <BrandIconUploadForm replace={hasIcon} />
        </div>

        <p className="rounded-md border border-warn-200/60 bg-warn-50/60 px-3 py-2 text-xs text-warn-900">
          <span className="font-semibold">Don&rsquo;t see the new tab icon?</span>{' '}
          Browsers cache favicons aggressively. We add a version stamp so most
          browsers refresh on their own; on Safari you may need to clear it once
          (Safari &rarr; Settings &rarr; Privacy &rarr; Manage Website Data &rarr;
          remove <code className="rounded bg-ink/5 px-1 py-0.5 font-mono">setnayan.com</code>),
          then reopen the tab.
        </p>
      </section>
    </div>
  );
}
