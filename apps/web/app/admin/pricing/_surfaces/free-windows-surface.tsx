import { TIER_LABEL, type VendorTier } from '@/lib/vendor-tier-caps';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { requireAdmin } from '@/lib/admin/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { SubmitButton } from '@/app/_components/submit-button';
import { actionButtonClass } from '@/components/action-button-class';
import { TemplateEmpty, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { FieldPick } from '@/app/admin/_components/field-pick';
import { ReadFailed } from '../../_components/read-failed';
import {
  fetchV2CustomerCatalogRead,
  formatPeso,
  type V2CustomerSku,
} from '@/lib/v2-catalog';
import { isPromoFreeWindowsEnabled } from '@/lib/promo-free-windows';
import {
  createFreeWindow,
  setFreeWindowActive,
  deleteFreeWindow,
} from './free-windows-actions';
import { FREE_WINDOW_CREATE_ERROR_COPY } from './free-windows-copy';
import { isVendorDealAudience } from '@/lib/promo-free-windows';
import { AreaFence } from '@/app/admin/_components/area-fence';

/**
 * Catalog Studio · Free windows tab — admin-scheduled "these services are free
 * this weekend" announcements (owner ask 2026-07-22). A live row makes its
 * covered SKUs resolve as owned for every couple during its date range (via the
 * entitlement-OR in lib/entitlements.ts) and shows the couple a banner. Silent
 * auto-free: no code, no checkout — the couple just finds the services included.
 *
 * Master switch is env PROMO_FREE_WINDOWS_ENABLED (surfaced below). While OFF,
 * windows can be authored but free nothing — the owner flips the flag to go live.
 */

type PromoRow = {
  promo_window_id: string;
  title: string;
  blurb: string | null;
  covered_service_keys: string[];
  audience_type: string;
  promoted_vendor_tier: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  show_banner: boolean;
  created_at: string;
  deal_length_days: number | null;
  event_date_from: string | null;
  event_date_to: string | null;
};

const AUDIENCE_LABEL: Record<string, string> = {
  all_couples: 'all couples',
  all_vendors: 'all verified suppliers',
  new_verified_vendors: 'suppliers who register + get verified in the window',
  segment: 'segment (not built)',
};

type Status = 'live' | 'scheduled' | 'ended' | 'inactive';

function statusOf(row: PromoRow, now: number): Status {
  if (!row.is_active) return 'inactive';
  const s = new Date(row.starts_at).getTime();
  const e = new Date(row.ends_at).getTime();
  if (now < s) return 'scheduled';
  if (now >= e) return 'ended';
  return 'live';
}

const STATUS_STYLE: Record<Status, { label: string; cls: string }> = {
  live: { label: 'Live', cls: 'bg-emerald-100 text-emerald-800' },
  scheduled: { label: 'Scheduled', cls: 'bg-sky-100 text-sky-800' },
  ended: { label: 'Ended', cls: 'bg-ink/10 text-ink/60' },
  inactive: { label: 'Inactive', cls: 'bg-amber-100 text-amber-800' },
};

const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  }).format(new Date(iso));

/** 'YYYY-MM-DD' → 'Dec 25, 2026'. Plain calendar day, no timezone conversion
 * (a Date parsed from a bare date string at midnight UTC would print the
 * PREVIOUS day in a negative-offset zone — force UTC on the formatter so the
 * date-only column always reads back as the day it says). */
const fmtDay = (dateOnly: string) =>
  new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateOnly}T00:00:00Z`));

type Props = {
  searchParams: Promise<{
    created?: string;
    saved?: string;
    deleted?: string;
    createError?: string;
    error?: string;
  }>;
};

export async function FreeWindowsSurface({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const admin = createAdminClient();

  const [{ data, error }, catalogRead] = await Promise.all([
    admin
      .from('promo_free_windows')
      .select(
        'promo_window_id, title, blurb, covered_service_keys, audience_type, promoted_vendor_tier, starts_at, ends_at, is_active, show_banner, created_at, deal_length_days, event_date_from, event_date_to',
      )
      .order('created_at', { ascending: false }),
    fetchV2CustomerCatalogRead(),
  ]);
  // A8·B-7: a refused catalogue read is said, and Create is off — never "no live services".
  const catalog = catalogRead.rows;
  const catalogFailed = !catalogRead.ok;
  if (error) logQueryError('FreeWindowsSurface', error);
  const rows = (data ?? []) as PromoRow[];
  const now = Date.now();

  // Human title lookup for the covered-SKU chips.
  const titleFor = new Map<string, string>(
    catalog.map((s: V2CustomerSku) => [s.service_code, s.title]),
  );

  const flagOn = isPromoFreeWindowsEnabled();

  return (
    <div>
      {/* The tab strip already says "Free windows", with the same Gift icon.
          The name stays in the document at zero pixels.
          ⚖ The sentence survives whole. This screen gives a paid product away
          on a schedule, and the last line — it reverts to paid unless they
          already bought it — is the part an operator most needs before
          pressing anything here. */}
      <PageMasthead title="Free windows" />
      {/* 📐 Clean port (19 Nov): the sentence moved whole behind the first section's ⓘ. The master-switch line stays
          visible — it is a state, not an explanation — as plain coloured words, no box. */}
      <TemplateSection
        first
        label="Master switch"
        tip={
          <>
            Schedule an announcement that makes services <strong>free during a date
            range</strong> — pick services for <strong>couples</strong>, or a paid
            tier for <strong>suppliers</strong>. While it&rsquo;s live the freebie shows
            as included (no code, no checkout) and a banner tells them about it. When
            the window ends, it reverts to paid unless they already bought it.
          </>
        }
      >
      {/* Master-switch status */}
      {flagOn ? (
        <div className="mb-3 flex items-center gap-2 py-1 text-sm" style={{ color: 'rgb(var(--color-ok))' }}>
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            Master switch <code>PROMO_FREE_WINDOWS_ENABLED</code> is{' '}
            <strong>ON</strong> — any live window below is freeing its services
            right now.
          </span>
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-2 py-1 text-sm" style={{ color: 'rgb(var(--color-warn))' }}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            Master switch <code>PROMO_FREE_WINDOWS_ENABLED</code> is{' '}
            <strong>OFF</strong> — you can author windows now, but nothing is
            freed and no banner shows until it&rsquo;s set to <code>true</code>.
          </span>
        </div>
      )}

      {/* Flash banners */}
      {sp.created && (
        <p className="mb-2 text-sm" style={{ color: 'rgb(var(--color-ok))' }}>
          Free window created.
        </p>
      )}
      {sp.saved && (
        <p className="mb-2 text-sm" style={{ color: 'rgb(var(--color-ok))' }}>
          Updated.
        </p>
      )}
      {sp.deleted && (
        <p className="mb-2 text-sm text-ink/70">
          Free window deleted.
        </p>
      )}
      {sp.createError && (
        <p className="mb-2 text-sm" style={{ color: 'rgb(var(--color-danger))' }}>
          {FREE_WINDOW_CREATE_ERROR_COPY[sp.createError] ?? 'Could not create the free window.'}
        </p>
      )}
      {sp.error && (
        <p className="mb-2 text-sm" style={{ color: 'rgb(var(--color-danger))' }}>
          Something went wrong. Please try again.
        </p>
      )}

      </TemplateSection>

      {/* Create form */}
      <TemplateSection
        label="New free window · for couples"
        tip={
          <>
            Leave both blank to free these services for <strong>any event</strong>
            (unchanged). Set one or both to restrict the freebie to couples whose
            event date falls in that range — inclusive; use the same date in both
            fields for one specific date. An event with no locked date yet does
            not qualify for a date-restricted window.
          </>
        }
      >
      <AreaFence area="prices_promos" level="escalated">
        <form
          action={createFreeWindow}
          className={`${ADMIN_FRAME} space-y-4 p-5`}
        >
          <input type="hidden" name="audience_type" value="all_couples" />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">Title</span>
              <input
                name="title"
                required
                maxLength={120}
                placeholder="Free Papic weekend"
                className="input-field w-full"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Banner blurb <span className="text-ink/45">(optional)</span>
              </span>
              <input
                name="blurb"
                maxLength={240}
                placeholder="Every Papic camera is on us this weekend."
                className="input-field w-full"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Starts <span className="text-ink/45">(PH time)</span>
              </span>
              <input
                type="datetime-local"
                name="starts_at"
                required
                className="input-field w-full"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Ends <span className="text-ink/45">(PH time)</span>
              </span>
              <input
                type="datetime-local"
                name="ends_at"
                required
                className="input-field w-full"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Only for events dated <span className="text-ink/45">(optional)</span>
              </span>
              <input
                type="date"
                name="event_date_from"
                className="input-field w-full"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                through <span className="text-ink/45">(optional)</span>
              </span>
              <input
                type="date"
                name="event_date_to"
                className="input-field w-full"
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink/80">
              Services to make free
            </legend>
            {catalogFailed ? (
              <ReadFailed what="the services — Create is off until they load" />
            ) : catalog.length === 0 ? (
              <p className="text-xs text-ink/55">
                No live customer SKUs found in the catalog.
              </p>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {catalog.map((s: V2CustomerSku) => (
                  <label
                    key={s.service_code}
                    className="flex items-center gap-2 rounded-md border border-ink/10 px-2.5 py-1.5 text-sm hover:bg-ink/[0.02]"
                  >
                    <input
                      type="checkbox"
                      name="service_keys"
                      value={s.service_code}
                      className="h-4 w-4 rounded border-ink/30 text-mulberry focus:ring-mulberry"
                    />
                    <span className="min-w-0 flex-1 truncate text-ink">
                      {s.title}
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink/50">
                      ₱{formatPeso(s.retail_price_php)}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink/80">
              Reason <span className="text-ink/45">(logged, min. 10 characters)</span>
            </span>
            <input
              name="reason"
              required
              minLength={10}
              maxLength={240}
              className="input-field w-full"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-ink/80">
            <input
              type="checkbox"
              name="show_banner"
              defaultChecked
              className="h-4 w-4 rounded border-ink/30 text-mulberry focus:ring-mulberry"
            />
            Show the announcement banner to couples while it&rsquo;s live
          </label>

          <div className="flex items-center gap-3 pt-1">
            <SubmitButton
              className={actionButtonClass('brand', { main: true })}
              pendingLabel="Creating…"
              disabled={catalogFailed}
            >
              Create couple free window
            </SubmitButton>
            <span className="text-xs text-ink/50">Audience: all couples.</span>
          </div>
        </form>
      </AreaFence>
      </TemplateSection>

      {/* Create form — vendors */}
      <TemplateSection
        label="New free window · for suppliers"
        tip={
          <>
          Gives <strong>every verified supplier</strong> a paid tier&rsquo;s features for
          free during the window (a tier upgrade, not a ₱0 plan). Reverts when it
          ends. Unverified and pending suppliers get nothing. For a deal aimed at
          suppliers who register and get verified inside a window, or one each supplier
          keeps for a set number of days, use the Deals section on{' '}
          <Link href="/admin/gifts" className="underline underline-offset-2">Gifts</Link>.
          Note: while paid supplier billing is still off for launch, all suppliers
          already have every feature — this only bites once paid tiers go live.
          </>
        }
      >
      <AreaFence area="prices_promos" level="escalated">
        <form action={createFreeWindow} className={`${ADMIN_FRAME} space-y-4 p-5`}>
          <input type="hidden" name="audience_type" value="all_vendors" />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">Title</span>
              <input
                name="title"
                required
                maxLength={120}
                placeholder="Free Pro month for all suppliers"
                className="input-field w-full"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Give suppliers this tier
              </span>
              <FieldPick
                name="promoted_vendor_tier"
                required
                label="Give suppliers this tier"
                defaultValue="solo"
                className="min-h-11 w-full"
                options={[
                  { key: 'solo', label: 'Plus' },
                  { key: 'pro', label: 'Pro' },
                  { key: 'enterprise', label: 'Ultra' },
                ]}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Banner blurb <span className="text-ink/45">(optional)</span>
              </span>
              <input
                name="blurb"
                maxLength={240}
                placeholder="Pro is on us all month — no charge."
                className="input-field w-full"
              />
            </label>
            <div className="hidden sm:block" aria-hidden />
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Starts <span className="text-ink/45">(PH time)</span>
              </span>
              <input type="datetime-local" name="starts_at" required className="input-field w-full" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink/80">
                Ends <span className="text-ink/45">(PH time)</span>
              </span>
              <input type="datetime-local" name="ends_at" required className="input-field w-full" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-medium text-ink/80">
                Reason <span className="text-ink/45">(logged, min. 10 characters)</span>
              </span>
              <input
                name="reason"
                required
                minLength={10}
                maxLength={240}
                className="input-field w-full"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink/80">
            <input
              type="checkbox"
              name="show_banner"
              defaultChecked
              className="h-4 w-4 rounded border-ink/30 text-mulberry focus:ring-mulberry"
            />
            Show the announcement banner to suppliers while it&rsquo;s live
          </label>

          <div className="flex items-center gap-3 pt-1">
            <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Creating…">
              Create supplier free window
            </SubmitButton>
            <span className="text-xs text-ink/50">Audience: all verified suppliers.</span>
          </div>
        </form>
      </AreaFence>
      </TemplateSection>

      {/* Existing windows */}
      <TemplateSection label="Scheduled & past windows">
      {error ? (
        // 🔑 "No free windows yet" over a refused read invites a SECOND live
        // freebie on top of one that is already running.
        <ReadFailed what="the scheduled windows — don’t create a new one until this loads" />
      ) : rows.length === 0 ? (
        <TemplateEmpty data="free-windows">No free windows yet. Create one above.</TemplateEmpty>
      ) : (
        <TemplateRows label="Scheduled & past windows">
          {rows.map((row) => {
            const status = statusOf(row, now);
            const style = STATUS_STYLE[status];
            return (
              <li key={row.promo_window_id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.cls}`}
                      >
                        {style.label}
                      </span>
                      <p className="truncate font-medium text-ink">{row.title}</p>
                    </div>
                    {row.blurb ? (
                      <p className="mt-1 text-sm text-ink/70">{row.blurb}</p>
                    ) : null}
                    <div className="mt-1 text-xs text-ink/55">
                      {fmtDateTime(row.starts_at)} → {fmtDateTime(row.ends_at)}
                      {' · '}
                      {AUDIENCE_LABEL[row.audience_type] ?? row.audience_type}
                      {row.deal_length_days
                        ? ` · each keeps it ${row.deal_length_days} days`
                        : ''}
                      {row.event_date_from || row.event_date_to
                        ? row.event_date_from && row.event_date_to
                          ? row.event_date_from === row.event_date_to
                            ? ` · only for events dated ${fmtDay(row.event_date_from)}`
                            : ` · only for events dated ${fmtDay(row.event_date_from)} – ${fmtDay(row.event_date_to)}`
                          : row.event_date_from
                            ? ` · only for events dated ${fmtDay(row.event_date_from)} onward`
                            : ` · only for events dated through ${fmtDay(row.event_date_to!)}`
                        : ''}
                      {row.show_banner ? ' · banner on' : ' · banner off'}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {isVendorDealAudience(row.audience_type) ? (
                        <span className="inline-flex rounded-md bg-terracotta/10 px-2 py-0.5 text-[11px] font-medium capitalize text-terracotta-700">
                          Suppliers → {row.promoted_vendor_tier ? (TIER_LABEL[row.promoted_vendor_tier as VendorTier] ?? row.promoted_vendor_tier) : '—'} tier, free
                        </span>
                      ) : (
                        row.covered_service_keys.map((code) => (
                          <span
                            key={code}
                            className="inline-flex rounded-md bg-ink/[0.04] px-2 py-0.5 text-[11px] text-ink/70"
                          >
                            {titleFor.get(code) ?? code}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <AreaFence area="prices_promos" level="escalated" note="none">
                      <form action={setFreeWindowActive}>
                        <input
                          type="hidden"
                          name="promo_window_id"
                          value={row.promo_window_id}
                        />
                        <input
                          type="hidden"
                          name="is_active"
                          value={row.is_active ? 'false' : 'true'}
                        />
                        <SubmitButton
                          className={actionButtonClass('neutral')}
                          pendingLabel="…"
                        >
                          {row.is_active ? 'Deactivate' : 'Activate'}
                        </SubmitButton>
                      </form>
                    </AreaFence>
                    <AreaFence area="prices_promos" level="escalated" note="none">
                      <form action={deleteFreeWindow}>
                        <input
                          type="hidden"
                          name="promo_window_id"
                          value={row.promo_window_id}
                        />
                        <SubmitButton
                          className={actionButtonClass('danger', { quiet: true })}
                          pendingLabel="…"
                        >
                          Delete
                        </SubmitButton>
                      </form>
                    </AreaFence>
                  </div>
                </div>
              </li>
            );
          })}
        </TemplateRows>
      )}
      </TemplateSection>
    </div>
  );
}
