import { SupplierFieldPick } from '@/app/admin/_components/supplier-field-pick';
import { fetchVendorPickerOptions, type VendorPickerResult } from '@/app/admin/app-performance/_components/funnel-vendor-picker';
import { InfoTip } from '@/app/_components/info-tip';
import { FieldPick } from '@/app/admin/_components/field-pick';
import { ActionButton } from '@/components/action-button';
/**
 * SpotlightAwardsSurface — the Spotlight Awards curation body, re-homed
 * byte-identical from app/admin/spotlight-awards/page.tsx into the tabbed
 * /admin/studio studio (Studio Studio slice 3 · Marketing lane).
 *
 * The curation surface for the monthly vendor recognition program. Three jobs:
 *   1. RECOMPUTE — "Run now" snapshots the current-period AUTO winners
 *      (top_pick + most_booked) from the live badge engine into
 *      `vendor_spotlight_awards`. Cron-free: this button (or a Next after()
 *      piggyback in the admin layout) is the ONLY way the table is written;
 *      there is no poller.
 *   2. CONFIRM / OVERRIDE — admins can hand-add a 'rising' award (or any type)
 *      for a vendor, and remove rows. Admin-added rows are awarded_by='admin'
 *      and are PRESERVED across re-runs.
 *   3. HOMEPAGE FEATURE — toggle `is_homepage_featured`. ⚠ The homepage strip
 *      renders ONLY featured rows, so nothing reaches the live homepage until an
 *      admin flips this here. Owner sign-off pending before featuring goes live.
 *
 * Two mechanical changes vs the legacy page:
 *   1. It accepts the surface's own searchParams (ok, error) as props from the
 *      /admin/studio shell instead of awaiting them itself.
 *   2. The outer max-w-5xl container is dropped (the studio shell provides
 *      layout). The addAwardManually / SpotlightAwardRowActions server actions
 *      still redirect back to /admin/spotlight-awards?ok=… / ?error= (which now
 *      redirects in) so their banners surface on the Spotlight Awards tab — no
 *      action rewrite needed.
 *
 * Auth: the /admin layout already 404s non-admins; the server actions re-check
 * (defense in depth). Reads use the RLS-scoped server client (public-read).
 */

import { BarChart3, Info, Plus, Star, TrendingUp, Trophy } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  readSpotlightAwards,
  currentPeriodMonth,
  AWARD_LABELS,
  type SpotlightAwardType,
} from '@/lib/spotlight-awards';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import {
  SpotlightRecomputeButton,
  SpotlightAwardRowActions,
} from '@/app/admin/spotlight-awards/_components/spotlight-actions';
import { addAwardManually } from '@/app/admin/spotlight-awards/actions';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { PageMasthead } from '@/app/_components/page-masthead';

/**
 * `vendor_profiles.logo_url` holds an `r2://bucket/key` REFERENCE, not a URL —
 * handing it to an <img src> renders a broken-image glyph with no error thrown
 * anywhere. Resolve it to a presigned display URL first. Mirrors the shipped
 * pattern in app/v/[slug]/page.tsx: the try/catch is deliberate, because a
 * missing logo already falls back to the award icon below and a failed R2
 * signing must never take this curation surface down.
 */
async function resolveDisplayUrl(value: string | null | undefined): Promise<string | null> {
  try {
    return await displayUrlForStoredAsset(value);
  } catch {
    return null;
  }
}

const AWARD_ICON: Record<SpotlightAwardType, React.ReactNode> = {
  top_pick: <Trophy className="h-4 w-4" strokeWidth={1.75} aria-hidden />,
  most_booked: <BarChart3 className="h-4 w-4" strokeWidth={1.75} aria-hidden />,
  rising: <TrendingUp className="h-4 w-4" strokeWidth={1.75} aria-hidden />,
};

function formatPeriod(period: string): string {
  const d = new Date(`${period}T00:00:00Z`);
  return d.toLocaleDateString('en-PH', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export async function SpotlightAwardsSurface({
  ok,
  error,
}: {
  ok?: string;
  error?: string;
}) {
  const supabase = await createClient();
  const period = currentPeriodMonth();
  // A8·G-9: `null` = the read failed. The counts say "—" and the list says "Couldn't read", never "no awards".
  const suppliers = await fetchVendorPickerOptions();
  const read = await readSpotlightAwards(supabase, { periodMonth: period });
  const readFailed = read === null;
  const rows = read ?? [];

  // Resolved ONCE for the whole render, in a single batch — each call is its own
  // R2 signing round trip, and the row markup below is a plain (non-async) map
  // callback that cannot await.
  const logoUrls = await Promise.all(rows.map((r) => resolveDisplayUrl(r.logo_url)));

  const featuredCount = rows.filter((r) => r.is_homepage_featured).length;
  const autoCount = rows.filter((r) => r.awarded_by === 'auto').length;
  const adminCount = rows.filter((r) => r.awarded_by === 'admin').length;

  return (
    <div>
      <PageMasthead
        title="Spotlight Awards"
      />

      {ok ? (
        <div className="mb-5 border-success-300/70 bg-success-50 py-3 text-sm text-success-800 border-t border-ink/10">
          {ok}
        </div>
      ) : null}
      {error ? (
        <div className="mb-5 bg-terracotta/[0.06] py-3 text-sm text-mulberry border-t border-ink/10">
          {error}
        </div>
      ) : null}

      {/* Owner sign-off note — homepage featuring is gated, not auto. */}
      <div className="mb-6 flex items-start gap-3 border-warn-300/70 bg-warn-50 py-3 border-t border-ink/10">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-warn-700" strokeWidth={1.75} aria-hidden />
        <div>
          <InfoTip label="About homepage featuring" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
            Homepage featuring is <strong>off by default</strong>. The public
          homepage strip shows only the awards you feature here — nothing is
          auto-injected onto the live site. Featuring awaits owner sign-off.
          </InfoTip>
        </div>
      </div>

      {/* Recompute + stat row */}
      <section className="mb-6 flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between border-t border-ink/10">
        <div className="grid grid-cols-3 gap-4">
          <Stat label="Total awards" value={readFailed ? '—' : rows.length} />
          <Stat label="Auto-picked" value={readFailed ? '—' : autoCount} />
          <Stat label="Featured" value={readFailed ? '—' : featuredCount} />
        </div>
        <SpotlightRecomputeButton />
      </section>

      {/* Awards table */}
      {readFailed ? (
        <ReadFailed what="this month's awards" />
      ) : rows.length === 0 ? (
        <div className="border-dashed py-12 text-center border-t border-ink/10">
          <Star className="mx-auto mb-3 h-6 w-6 text-ink/30" strokeWidth={1.5} aria-hidden />
          <p className="text-sm font-medium text-ink">No awards for this month yet.</p>
          <p className="mt-1 text-sm text-ink/60">
            Click <strong>Run now</strong> to snapshot the current top picks, or add
            one by hand below.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li
              key={r.award_id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between border-t border-ink/10"
            >
              <div className="flex items-center gap-3">
                {logoUrls[i] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrls[i] ?? undefined}
                    alt=""
                    className="h-10 w-10 rounded-lg object-cover ring-1 ring-ink/10"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink/[0.06] text-ink/40">
                    {AWARD_ICON[r.award_type]}
                  </div>
                )}
                <div>
                  <p className="font-medium text-ink">
                    {r.business_name ?? 'Unnamed supplier'}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink/60">
                    <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.05] px-2 py-0.5">
                      {AWARD_ICON[r.award_type]}
                      {AWARD_LABELS[r.award_type]}
                    </span>
                    <span>
                      {r.awarded_by === 'admin' ? 'Added by admin' : 'Auto-picked'}
                    </span>
                    {r.is_homepage_featured ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success-100 px-2 py-0.5 font-medium text-success-700">
                        Featured
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              <SpotlightAwardRowActions
                awardId={r.award_id}
                isFeatured={r.is_homepage_featured}
              />
            </li>
          ))}
        </ul>
      )}

      {/* Add-by-hand */}
      <section className="mt-8 py-5 border-t border-ink/10">
        <h2 className="text-base font-semibold text-ink">Add an award by hand</h2>
        <div className="mt-1">
          <InfoTip label="About awarding directly" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
            Award a supplier directly — useful for the <strong>Rising Star</strong>{' '}
          recognition, which has no automatic formula yet. Paste the supplier&rsquo;s
          profile ID.
          </InfoTip>
        </div>
        <ManualAddForm period={period} suppliers={suppliers} />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <p className="text-2xl font-semibold tabular-nums text-ink">{value}</p>
      <p className="text-xs text-ink/55">{label}</p>
    </div>
  );
}

/**
 * Manual add form — a plain server-action <form> (progressive-enhancement-safe,
 * no client JS needed). Lives inline here because it's a single form; the
 * row-level toggle/remove buttons are the client component.
 */
function ManualAddForm({ period, suppliers }: { period: string; suppliers: VendorPickerResult }) {
  return (
    <form action={addAwardManually} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <input type="hidden" name="period_month" value={period} />
      <label className="flex-1 text-sm">
        <span className="mb-1 block font-medium text-ink/80">Supplier</span>
        <SupplierFieldPick result={suppliers} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-ink/80">Award</span>
        <FieldPick
          name="award_type"
          label="Award"
          defaultValue="rising"
          options={[
            { key: 'rising', label: 'Rising Star' },
            { key: 'top_pick', label: 'Setnayan’s Top Pick' },
            { key: 'most_booked', label: 'Most Booked' },
          ]}
        />
      </label>
      <ActionButton tone="brand" main icon={<Plus aria-hidden />} label="Add award" type="submit" />
    </form>
  );
}
