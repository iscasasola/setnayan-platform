import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FilePlus2, FileText, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchVendorPoolBookings } from '@/lib/vendor-schedule';
import {
  PROPOSAL_TOKENS,
  TOKEN_HINTS,
  proposalStatusWord,
  PROPOSAL_STATUS_TONE,
  formatCentavos,
  quoteStatusNow,
  type ProposalStatus,
} from '@/lib/vendor-proposals';
import { SubmitButton } from '@/app/_components/submit-button';
import { ValidUntilPicker } from '@/app/_components/valid-until-picker';
import { cancelledQuoteIdsInLists, type ListedQuote } from '@/lib/cancelled-quote-lists.server';
import { manilaTodayIsoFor } from '@/lib/quote-valid-until';
import { createProposal, saveTemplate } from './actions';
import { TemplateList } from './_components/template-list';
import { VendorReuseInbox } from './_components/reuse-inbox';
import { shopInputClass } from '../_components/kit';
import { ListPager, keepParamsFrom } from '../_components/list-pager';
import { pageWindowFor } from '@/lib/paginate';
import { logQueryError } from '@/lib/supabase/error-detect';
import { QUOTE_NOTICES } from './_components/quote-notices';
import { StayForm } from '@/app/_components/stay-form';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';
import { MANILA_TZ } from '@/lib/manila-clock';

export const metadata = { title: 'Quotes · Supplier' };

/**
 * Vendor Proposals — data-link program ③ (corpus
 * 03_Strategy/Vendor_Portal_Event_Data_Link_2026-06-13.md § 3).
 *
 * Save a proposal template once; the system merges the couple's live event
 * details (name, date, venue, guest count, meal mix, your slot) into a
 * printable proposal for any BOOKED client. Tokens resolve from the same
 * aggregates the Event Brief shows — counts only, no guest PII, no
 * estimation. Free on every tier.
 */

type TemplateRow = {
  template_id: string;
  template_name: string;
  body: string;
  terms: string;
  default_package_id: string | null;
  created_at: string;
};

type ProposalRow = {
  proposal_id: string;
  public_id: string;
  title: string;
  status: ProposalStatus;
  total_centavos: number;
  valid_until: string | null;
  valid_until_legacy: boolean | null;
  sent_at: string | null;
  created_at: string;
  event_id: string;
};

type PackageRow = { package_id: string; package_name: string; total_price_centavos: number };

/** The banner words live beside the surface so the stay door says the same sentence (`_components/quote-notices.ts`). */
const NOTICES = QUOTE_NOTICES;

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: MANILA_TZ,
  });
}

type Props = {
  /** `ppage` pages "Your proposals" — its own param on the shared hub URL. */
  searchParams: Promise<{ notice?: string; ppage?: string; [key: string]: string | string[] | undefined }>;
};

export default async function VendorProposalsPage({ searchParams }: Props) {
  const search = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  /*
    🔴 "YOUR PROPOSALS" WAS `.limit(50)`, SILENTLY. The 51st proposal and every
    one after it simply did not exist on this screen, with no count and no way
    to reach it. Now the database pages it: an exact count first (so an
    out-of-range `?ppage=` clamps to the last page through the shared
    `pageWindowFor`), then one `.range()` of that page.
  */
  const { count: proposalCount, error: proposalCountError } = await supabase
    .from('vendor_proposals')
    .select('proposal_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', profile.vendor_profile_id);
  if (proposalCountError) {
    logQueryError(
      'VendorProposalsSurface.count',
      proposalCountError,
      { vendorProfileId: profile.vendor_profile_id },
      'graceful_degrade',
    );
  }
  const proposalWindow = pageWindowFor(proposalCount ?? 0, search.ppage);

  const [{ data: templateRows }, { data: proposalRows, error: proposalRowsError }, { data: packageRows }, bookings] =
    await Promise.all([
      supabase
        .from('vendor_proposal_templates')
        .select('template_id, template_name, body, terms, default_package_id, created_at')
        .eq('vendor_profile_id', profile.vendor_profile_id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('vendor_proposals')
        .select(
          'proposal_id, public_id, title, status, total_centavos, valid_until, valid_until_legacy, sent_at, created_at, event_id',
        )
        .eq('vendor_profile_id', profile.vendor_profile_id)
        .order('created_at', { ascending: false })
        .order('proposal_id', { ascending: true })
        .range(proposalWindow.start, proposalWindow.end),
      supabase
        .from('vendor_packages')
        .select('package_id, package_name, total_price_centavos')
        .eq('vendor_profile_id', profile.vendor_profile_id)
        .eq('is_active', true)
        .order('package_name', { ascending: true }),
      // LEFT ON THE POOL READ, named not fixed: an agreed-but-unpaid client will not
      // appear in the proposal picker. Not capacity — the same room question one
      // screen over, deliberately outside this piece's day-of scope.
      fetchVendorPoolBookings(supabase, profile.vendor_profile_id),
    ]);

  const templates = (templateRows ?? []) as TemplateRow[];
  // ⏳ Expiry wins (N9): a live quote past its date is "Expired" here too, as the chat says.
  const quoteDay = manilaTodayIsoFor(Date.now());
  const proposals = ((proposalRows ?? []) as ProposalRow[]).map((p) => ({ ...p, status: quoteStatusNow(p, quoteDay) }));
  // "Cancelled" is the newest quote of a pair whose booking is gone. This page holds one page of rows, so the events
  // behind its retired and accepted rows are read whole; a refused read leaves the plain word.
  const retiredEvents = [...new Set(proposals.filter((p) => ['superseded', 'accepted'].includes(p.status) && p.event_id).map((p) => p.event_id as string))];
  const { data: pairRows, error: pairRowsError } = retiredEvents.length > 0
    ? await supabase.from('vendor_proposals').select('proposal_id, status, created_at, event_id, resolved_at')
        .eq('vendor_profile_id', profile.vendor_profile_id).in('event_id', retiredEvents)
    : { data: [], error: null };
  if (pairRowsError) logQueryError('VendorProposalsSurface.retired', pairRowsError, { vendorProfileId: profile.vendor_profile_id }, 'graceful_degrade');
  const cancelledIds = await cancelledQuoteIdsInLists(createAdminClient(), profile.vendor_profile_id, (pairRows ?? []) as ListedQuote[]);
  if (proposalRowsError) {
    logQueryError(
      'VendorProposalsSurface.rows',
      proposalRowsError,
      { vendorProfileId: profile.vendor_profile_id },
      'graceful_degrade',
    );
  }
  const proposalsPage = { ...proposalWindow, items: proposals };
  // A count or a page that could not be read is said on screen — "Nothing
  // generated yet" under a refused read would be the false empty.
  const proposalsIncomplete = Boolean(proposalCountError || proposalRowsError);
  const packages = (packageRows ?? []) as PackageRow[];

  // One picker entry per booked event (a client can hold several dates).
  const bookedEvents = [...new Map(bookings.map((b) => [b.eventId, b])).values()];

  const notice = search.notice ? NOTICES[search.notice] : null;

  return (
    <section className="mx-auto w-full tab:max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta">
          <FileText aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">Quotes</h1>
      </header>

      {notice ? (
        <p
          role={notice.tone === 'warn' ? 'alert' : 'status'}
          className={`rounded-lg px-3 py-2 text-sm ${
            notice.tone === 'ok' ? 'bg-success-50 text-success-900' : 'bg-warn-50 text-warn-900'
          }`}
        >
          {notice.text}
        </p>
      ) : null}

      {/* Reusable Locked Bookings — dark behind NEXT_PUBLIC_REUSABLE_BOOKINGS_ENABLED;
          renders null when off (owner 2026-07-24). */}
      <VendorReuseInbox />

      {/* New proposal */}
      <div className="sn-tile p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FilePlus2 aria-hidden className="h-5 w-5 text-terracotta" /> New quote
        </h2>
        {bookedEvents.length === 0 ? (
          <p className="mt-2 text-sm text-ink/55">
            No booked clients yet.
          </p>
        ) : templates.length === 0 ? (
          <p className="mt-2 text-sm text-ink/55">
            No templates yet.
          </p>
        ) : (
          <NotThroughForm action={createProposal} className="mt-3 grid gap-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <select name="event_id" required className={shopInputClass} defaultValue="">
                <option value="" disabled>
                  Booked client…
                </option>
                {bookedEvents.map((b) => (
                  <option key={b.eventId} value={b.eventId}>
                    {b.eventName} · {fmtDate(b.bookedDate)}
                  </option>
                ))}
              </select>
              <select name="template_id" required className={shopInputClass} defaultValue="">
                <option value="" disabled>
                  Template…
                </option>
                {templates.map((t) => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.template_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <select name="package_id" className={shopInputClass} defaultValue="">
                <option value="">Attach a package (optional)</option>
                {packages.map((p) => (
                  <option key={p.package_id} value={p.package_id}>
                    {p.package_name} · {formatCentavos(p.total_price_centavos)}
                  </option>
                ))}
              </select>
              <input type="text" name="title" maxLength={160} placeholder="Title (optional — auto-filled)" className={shopInputClass} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink/70">
              <label className="inline-flex items-center gap-1.5">
                No package? Total ₱
                <input type="number" name="total_php" min="0" step="any" placeholder="0" className="w-28 rounded-lg border border-ink/20 bg-raised px-2 py-1.5" />
              </label>
              {/* 📅 The one Valid until picker (2026-11-09). A draft may leave it blank; sending refuses blank. The event is
                  picked in this same form, so the server checks "on or before the event day" when it sends. */}
              <div className="min-w-[14rem]">
                <ValidUntilPicker todayIso={manilaTodayIsoFor(Date.now())} eventDate={null} />
              </div>
            </div>
            <SubmitButton pendingLabel="Creating…" className="justify-self-start rounded-lg bg-ink px-4 py-2 text-sm font-medium text-cream">
              Generate draft
            </SubmitButton>
          </NotThroughForm>
        )}
      </div>

      {/* Proposals list */}
      <div id="proposals-list" className="sn-tile scroll-mt-24 p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Your quotes</h2>
        {proposals.length === 0 && !proposalsIncomplete ? (
          <p className="mt-2 text-sm text-ink/55">Nothing generated yet.</p>
        ) : proposals.length === 0 ? null : (
          <ul className="mt-3 divide-y divide-ink/10">
            {proposals.map((p) => (
              <li key={p.proposal_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <Link
                    href={`/proposals/${p.public_id}`}
                    className="block truncate text-sm font-medium hover:text-terracotta-700"
                  >
                    {p.title}
                  </Link>
                  <p className="text-xs text-ink/50">
                    {p.public_id} · created {fmtDate(p.created_at)}
                    {p.valid_until ? ` · valid until ${fmtDate(p.valid_until)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {p.total_centavos > 0 ? (
                    <span className="text-sm font-semibold tabular-nums">
                      {formatCentavos(p.total_centavos)}
                    </span>
                  ) : null}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PROPOSAL_STATUS_TONE[p.status]}`}
                  >
                    {proposalStatusWord(p.status, cancelledIds.has(p.proposal_id))}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ListPager
          paged={proposalsPage}
          param="ppage"
          keepParams={keepParamsFrom(search, ['ppage'])}
          hash="proposals-list"
          noun="proposals"
          incomplete={proposalsIncomplete}
        />
      </div>

      {/* Templates */}
      <div className="sn-tile p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Templates</h2>
        <p className="mt-1 text-xs text-ink/50">
          Write once with merge tokens; reuse on every client.
        </p>

        <TemplateList templates={templates} />

        <details className="mt-4 rounded-xl border border-ink/10 bg-raised/50 p-3" open={templates.length === 0}>
          <summary className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold">
            <Plus aria-hidden className="h-4 w-4" /> New template
          </summary>
          {/* Keyed on the template count: a saved template joins the list above in place and this form starts empty. */}
          <StayForm key={`template-${templates.length}`} door="svProposals.saveTemplate" action={saveTemplate} className="mt-3 grid gap-2">
            <input type="text" name="template_name" required maxLength={120} placeholder="Template name" className={shopInputClass} />
            <textarea
              name="body"
              rows={6}
              maxLength={20000}
              placeholder={`Dear {{couple_name}},\n\nThank you for booking ${'{{business_name}}'} for {{event_date}} at {{venue_name}}. This quote covers {{guest_count}} confirmed guests ({{guest_count_ceiling}} maximum)…`}
              className="rounded-lg border border-ink/20 bg-raised px-3 py-1.5 font-mono text-xs"
            />
            <textarea name="terms" rows={3} maxLength={20000} placeholder="Terms — payment schedule, inclusions, cancellation policy…" className="rounded-lg border border-ink/20 bg-raised px-3 py-1.5 font-mono text-xs" />
            {packages.length > 0 ? (
              <select name="default_package_id" className={shopInputClass} defaultValue="">
                <option value="">Default package (optional)</option>
                {packages.map((p) => (
                  <option key={p.package_id} value={p.package_id}>
                    {p.package_name}
                  </option>
                ))}
              </select>
            ) : null}
            <SubmitButton pendingLabel="Saving…" className="justify-self-start rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-cream">
              Save template
            </SubmitButton>
          </StayForm>
          <div className="mt-3 rounded-lg bg-raised/70 p-3">
            <p className="text-xs font-semibold text-ink/70">Merge tokens</p>
            <ul className="mt-1 grid gap-x-6 gap-y-0.5 text-xs text-ink/60 sm:grid-cols-2">
              {PROPOSAL_TOKENS.map((t) => (
                <li key={t}>
                  <code className="rounded bg-ink/5 px-1 py-0.5">{`{{${t}}}`}</code> — {TOKEN_HINTS[t]}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-ink/45">
              Anything the hosts haven&rsquo;t shared yet renders as
              &ldquo;⟨not yet shared by the hosts⟩&rdquo; — nothing is ever guessed.
            </p>
          </div>
        </details>
      </div>
    </section>
  );
}
