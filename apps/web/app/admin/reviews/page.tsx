import { InfoTip } from '@/app/_components/info-tip';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { TEMPLATE_SUBLINE, TemplateEmpty, TemplateFail, TemplateSection } from '@/app/_components/template-rows';
import { actionButtonClass } from '@/components/action-button-class';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatEventDate } from '@/lib/events';
import { manilaDayLabel } from '@/lib/admin/manila-stamp';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ReadFailed } from '../_components/read-failed';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  SELF_REVIEW_SIGNAL_TONE,
  type SelfReviewSignal,
} from '@/lib/self-review-gate';
import {
  escalateAppeal,
  overridePublishReview,
  rejectAppeal,
  dismissReviewFlag,
} from './actions';
import { readGuestReviewsForAdmin } from '@/lib/guest-reviews';
import { GuestReviewsQueue } from './_components/guest-reviews-queue';

import { requireAdmin } from '@/lib/admin/require-admin';
import { KeptForm } from '@/app/admin/_components/kept-form';
export const metadata = { title: 'Reviews · Admin' };

type AppealRow = {
  appeal_id: string;
  vendor_profile_id: string;
  reviewer_user_id: string;
  event_id: string;
  event_vendor_id: string | null;
  matched_signal: SelfReviewSignal;
  review_payload: Record<string, unknown> | null;
  appeal_reason: string;
  submitted_at: string;
  decided_at: string | null;
  decided_by_admin: string | null;
  decision: 'override_published' | 'rejected' | 'escalated' | null;
  decision_reason: string | null;
};

type FlaggedReviewRow = {
  review_id: string;
  public_id: string;
  vendor_profile_id: string;
  couple_user_id: string | null;
  rating_overall: number;
  body: string | null;
  created_at: string;
  override_admin_id: string | null;
  override_reason: string | null;
};

type VendorFakeFlagRow = {
  flag_id: string;
  review_id: string;
  reported_by_vendor_profile_id: string;
  reason: string;
  status: 'pending' | 'dismissed' | 'escalated';
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  // joined from vendor_reviews
  review_rating_overall: number | null;
  review_body: string | null;
  review_public_id: string | null;
  // joined from vendor_profiles (reporter)
  vendor_business_name: string | null;
};

const SIGNAL_BADGE_TONE: Record<SelfReviewSignal, string> = {
  owner_self: 'bg-danger-200 text-danger-900',
  team_member: 'bg-danger-200 text-danger-900',
  payment_match: 'bg-warn-200 text-warn-900',
  device_match: 'bg-warn-200 text-warn-900',
  household_match: 'bg-warn-200 text-warn-900',
};

const SIGNAL_LABEL_SHORT: Record<SelfReviewSignal, string> = {
  owner_self: 'Owner self',
  team_member: 'Team member',
  payment_match: 'Payment match',
  device_match: 'Device match',
  household_match: 'Household match',
};

/** Why the review was held, said to the ADMIN. `SELF_REVIEW_SIGNAL_LABEL` speaks to the reviewer ("between you and …"). */
const SIGNAL_FOR_ADMIN: Record<SelfReviewSignal, string> = {
  owner_self: 'The reviewer owns this shop.',
  team_member: 'The reviewer is on this shop’s team.',
  payment_match: 'The reviewer and the shop’s owner share a payment method.',
  device_match: 'The reviewer and the shop’s owner used the same device.',
  household_match: 'The reviewer and the shop’s owner share an address.',
};

const DECISION_LABEL: Record<NonNullable<AppealRow['decision']>, string> = {
  override_published: 'Override-published',
  rejected: 'Rejected',
  escalated: 'Escalated',
};

const DECISION_TONE: Record<NonNullable<AppealRow['decision']>, string> = {
  override_published: 'bg-success-100 text-success-800',
  rejected: 'bg-ink/10 text-ink/60',
  escalated: 'bg-[var(--sn-info-soft)] text-[color:var(--sn-info)]',
};

type Props = {
  searchParams: Promise<{
    filter?: string;
    override?: string;
    rejected?: string;
    escalated?: string;
    /** A8·F-14: a reject or escalate that found the appeal already decided. */
    already?: string;
    flag_dismissed?: string;
  }>;
};

export default async function AdminReviewsPage({ searchParams }: Props) {
  await requireAdmin();
  const search = await searchParams;
  const filter = (search.filter ?? 'pending') as 'pending' | 'decided' | 'all';

  const admin = createAdminClient();

  // ── Self-review appeals queue ─────────────────────────────────────────
  let appealsQuery = admin
    .from('vendor_review_appeals')
    .select(
      'appeal_id,vendor_profile_id,reviewer_user_id,event_id,event_vendor_id,matched_signal,review_payload,appeal_reason,submitted_at,decided_at,decided_by_admin,decision,decision_reason',
    )
    .order('submitted_at', { ascending: false })
    .limit(100);
  if (filter === 'pending') appealsQuery = appealsQuery.is('decided_at', null);
  else if (filter === 'decided') appealsQuery = appealsQuery.not('decided_at', 'is', null);
  const { data: appealData, error: appealError } = await appealsQuery;
  if (appealError) {
    logQueryError('AdminReviewsPage (vendor_review_appeals)', appealError);
  }
  const appeals = (appealData ?? []) as AppealRow[];

  // ── Resolution lookups ───────────────────────────────────────────────
  const vendorIds = Array.from(
    new Set(appeals.map((a) => a.vendor_profile_id).filter(Boolean)),
  );
  const reviewerIds = Array.from(
    new Set(appeals.map((a) => a.reviewer_user_id).filter(Boolean)),
  );
  const eventIds = Array.from(new Set(appeals.map((a) => a.event_id).filter(Boolean)));

  const vendorMap = new Map<string, { business_name: string; user_id: string | null }>();
  // A refused lookup is not "Unknown user": each one says which it was.
  const unread = { suppliers: false, people: false, events: false };
  if (vendorIds.length > 0) {
    const { data, error } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name, user_id')
      .in('vendor_profile_id', vendorIds);
    if (error) logQueryError('AdminReviewsPage (appeal suppliers)', error);
    unread.suppliers = Boolean(error);
    for (const v of data ?? []) {
      vendorMap.set(v.vendor_profile_id as string, {
        business_name: (v.business_name as string) || 'Unnamed supplier',
        user_id: (v.user_id as string | null) ?? null,
      });
    }
  }
  const userMap = new Map<string, { display_name: string | null; email: string; account_type: string }>();
  const allUserIds = Array.from(
    new Set([
      ...reviewerIds,
      // A shop nobody has claimed yet has no owner. One empty id made the whole lookup fail, and every reviewer on the
      // page read "Unknown user".
      ...Array.from(vendorMap.values()).map((v) => v.user_id).filter((id): id is string => Boolean(id)),
    ]),
  );
  if (allUserIds.length > 0) {
    const { data, error } = await admin
      .from('users')
      .select('user_id, display_name, email, account_type')
      .in('user_id', allUserIds);
    if (error) logQueryError('AdminReviewsPage (appeal people)', error);
    unread.people = Boolean(error);
    for (const u of data ?? []) {
      userMap.set(u.user_id as string, {
        display_name: (u.display_name as string | null) ?? null,
        email: u.email as string,
        account_type: u.account_type as string,
      });
    }
  }
  const eventMap = new Map<string, { display_name: string; event_date: string | null }>();
  if (eventIds.length > 0) {
    const { data, error } = await admin
      .from('events')
      .select('event_id, display_name, event_date')
      .in('event_id', eventIds);
    if (error) logQueryError('AdminReviewsPage (appeal events)', error);
    unread.events = Boolean(error);
    for (const e of data ?? []) {
      eventMap.set(e.event_id as string, {
        display_name: (e.display_name as string) || 'Untitled event',
        event_date: (e.event_date as string | null) ?? null,
      });
    }
  }

  // ── Override flash ────────────────────────────────────────────────────
  const flash =
    search.override === '1'
      ? 'Override-publish posted. The review is now live on the supplier profile.'
      : search.rejected === '1'
        ? 'Appeal rejected. Reviewer is notified via email.'
        : search.escalated === '1'
          ? 'Appeal marked Escalated. It stays in this queue for a second admin to decide.'
          : search.flag_dismissed === '1'
            ? 'Supplier fake-review flag dismissed.'
            : search.already === '1'
              ? 'That appeal was already decided by another admin. Nothing was changed.'
              : null;

  // ── Flagged review-mods queue (admin override-publish audit trail) ────
  const { data: flaggedData, error: flaggedError } = await admin
    .from('vendor_reviews')
    .select(
      'review_id,public_id,vendor_profile_id,couple_user_id,rating_overall,body,created_at,override_admin_id,override_reason',
    )
    .not('override_admin_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(25);
  if (flaggedError) logQueryError('AdminReviewsPage (override history)', flaggedError);
  const flaggedReviews = (flaggedData ?? []) as FlaggedReviewRow[];

  // ── Vendor fake-flag queue ────────────────────────────────────────────
  const { data: fakeFlagData, error: fakeFlagError } = await admin
    .from('vendor_review_flags')
    .select(
      'flag_id,review_id,reported_by_vendor_profile_id,reason,status,admin_note,reviewed_at,created_at',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(50);
  if (fakeFlagError) logQueryError('AdminReviewsPage (fake-review flags)', fakeFlagError);
  const rawFakeFlags = (fakeFlagData ?? []) as Array<{
    flag_id: string;
    review_id: string;
    reported_by_vendor_profile_id: string;
    reason: string;
    status: 'pending' | 'dismissed' | 'escalated';
    admin_note: string | null;
    reviewed_at: string | null;
    created_at: string;
  }>;

  // Resolve review + vendor details for the flag queue.
  const flagReviewIds = Array.from(new Set(rawFakeFlags.map((f) => f.review_id)));
  const flagVendorIds = Array.from(new Set(rawFakeFlags.map((f) => f.reported_by_vendor_profile_id)));

  // ⭐ Guest reviews (owner ruling A, 6 Nov) — public at once; hide one here. Hidden ones stay listed, marked.
  const guestReviewsRead = readGuestReviewsForAdmin(admin, 50);
  const [flagReviewData, flagVendorData] = await Promise.all([
    flagReviewIds.length > 0
      ? admin
          .from('vendor_reviews')
          .select('review_id,public_id,rating_overall,body')
          .in('review_id', flagReviewIds)
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
    flagVendorIds.length > 0
      ? admin
          .from('vendor_profiles')
          .select('vendor_profile_id,business_name')
          .in('vendor_profile_id', flagVendorIds)
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
  ]);

  const flagReviewMap = new Map(
    (flagReviewData as Array<{ review_id: string; public_id: string; rating_overall: number; body: string | null }>).map(
      (r) => [r.review_id, r],
    ),
  );
  const flagVendorMap = new Map(
    (flagVendorData as Array<{ vendor_profile_id: string; business_name: string | null }>).map(
      (v) => [v.vendor_profile_id, v],
    ),
  );

  const fakeFlags: VendorFakeFlagRow[] = rawFakeFlags.map((f) => {
    const rev = flagReviewMap.get(f.review_id);
    const vend = flagVendorMap.get(f.reported_by_vendor_profile_id);
    return {
      ...f,
      review_rating_overall: rev?.rating_overall ?? null,
      review_body: rev?.body ?? null,
      review_public_id: rev?.public_id ?? null,
      vendor_business_name: vend?.business_name ?? null,
    };
  });

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-2 sm:px-6">
      {/* The page starts at its content.
          ⚖ The sentence survives: this screen is THREE queues stacked, and
          which one you are looking at changes what a decision means — a vendor
          disputing a review, a blocked reviewer appealing, and the audit trail
          of overrides you yourself issued. */}
      <PageMasthead title="Reviews" />
      <div className="mb-2">
        <div>
          <InfoTip label="What this page does" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
            Three queues — <span className="font-medium">Supplier fake-review flags</span>{' '}
          (supplier-reported disputed reviews), <span className="font-medium">Self-review
          appeals</span> (blocked reviewers contesting the related-account gate), and{' '}
          <span className="font-medium">Admin override-published reviews</span> (audit
          trail of every override-publish you&rsquo;ve issued).
          </InfoTip>
        </div>
      </div>

      {flash ? (
        <p
          role="status"
          className="mb-6 rounded-md border border-success-300/60 bg-success-50 px-4 py-3 text-sm text-success-800"
        >
          {flash}
        </p>
      ) : null}

      {/* ── Vendor fake-review flags ──────────────────────────────────── */}
      <TemplateSection
        label="Supplier fake-review flags"
        first
        data="fake-flags"
        right={!fakeFlagError && fakeFlags.length > 0 ? fakeFlags.length : undefined}
        tip="Suppliers flag reviews they believe are fake or fraudulent. Read the review, then dismiss the flag to close it. Aim to answer within 48 hours."
      >

        {fakeFlagError ? (
          <ReadFailed what="the fake-review flags" />
        ) : fakeFlags.length === 0 ? (
          <TemplateEmpty data="fake-flags">No pending fake-review flags.</TemplateEmpty>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]">
            {fakeFlags.map((f) => (
              <VendorFakeFlagCard key={f.flag_id} flag={f} />
            ))}
          </ul>
        )}
      </TemplateSection>

      <GuestReviewsQueue read={await guestReviewsRead} />

      <TemplateSection
        label="Self-review appeals"
        data="self-review-appeals"
        tip="One admin can decide. Answer within 48 hours."
        right={
          <LinkPickMenu
            label="Show"
            value={filter}
            dataAttr="review-appeals-filter"
            options={APPEAL_FILTERS.map((f) => ({ key: f.key, label: f.label, href: `/admin/reviews?filter=${f.key}` }))}
          />
        }
      >
        {appealError ? (
          <TemplateFail retryHref="/admin/work?view=reviews" data="self-review-appeals">
            Review appeals couldn&apos;t load right now. We&apos;ve logged the issue — refresh in a moment.
          </TemplateFail>
        ) : null}

        {appealError ? null : appeals.length === 0 ? (
          <TemplateEmpty data="self-review-appeals">
            Nothing pending. Blocked reviewers can file an appeal from the disabled
            &ldquo;Leave a review&rdquo; CTA on their supplier card.
          </TemplateEmpty>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]">
            {appeals.map((a) => (
              <AppealCard
                key={a.appeal_id}
                appeal={a}
                vendor={vendorMap.get(a.vendor_profile_id) ?? null}
                vendorOwner={userMap.get(vendorMap.get(a.vendor_profile_id)?.user_id ?? '') ?? null}
                reviewer={userMap.get(a.reviewer_user_id) ?? null}
                event={eventMap.get(a.event_id) ?? null}
                unread={unread}
              />
            ))}
          </ul>
        )}
      </TemplateSection>

      <TemplateSection
        label="Admin override-published reviews"
        data="override-history"
        tip="Last 25 reviews where an admin override-published past the related-account gate."
      >
        {flaggedError ? (
          <ReadFailed what="the override history" />
        ) : flaggedReviews.length === 0 ? (
          <TemplateEmpty data="override-history">No override-publishes yet.</TemplateEmpty>
        ) : (
          <ul className="[&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]">
            {flaggedReviews.map((r) => (
              <li
                key={r.review_id}
                className="space-y-1 py-3 text-xs text-ink/70"
              >
                <p className={TEMPLATE_SUBLINE}>
                  {r.public_id} · {r.rating_overall}★ · {manilaDayLabel(r.created_at)}
                </p>
                {r.body ? <p className="text-sm text-ink">&ldquo;{r.body}&rdquo;</p> : null}
                <p className="text-xs italic text-ink/55">
                  Reason: {r.override_reason ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </TemplateSection>
    </div>
  );
}

/** The appeals filter — the old Pending / Decided / All chips, now ONE dropdown (ADMIN CLEAN PORT, 19 Nov 2026). */
const APPEAL_FILTERS: ReadonlyArray<{ key: 'pending' | 'decided' | 'all'; label: string }> = [
  { key: 'pending', label: 'Pending' },
  { key: 'decided', label: 'Decided' },
  { key: 'all', label: 'All' },
];

type AppealCardProps = {
  appeal: AppealRow;
  vendor: { business_name: string; user_id: string | null } | null;
  vendorOwner: {
    display_name: string | null;
    email: string;
    account_type: string;
  } | null;
  reviewer: {
    display_name: string | null;
    email: string;
    account_type: string;
  } | null;
  event: { display_name: string; event_date: string | null } | null;
  unread: { suppliers: boolean; people: boolean; events: boolean };
};

function AppealCard({
  appeal,
  vendor,
  vendorOwner,
  reviewer,
  event,
  unread,
}: AppealCardProps) {
  const tone = SELF_REVIEW_SIGNAL_TONE[appeal.matched_signal];
  const isHardSignal = tone === 'hard';
  const decided = appeal.decided_at !== null;
  const payload = (appeal.review_payload as Record<string, unknown>) ?? {};
  const payloadRating =
    typeof payload['rating_overall'] === 'number'
      ? (payload['rating_overall'] as number)
      : null;
  const payloadBody =
    typeof payload['body'] === 'string' ? (payload['body'] as string) : null;

  return (
    <li className="space-y-3 py-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className={`inline-flex items-center gap-2 ${TEMPLATE_SUBLINE}`}>
            Sent {manilaDayLabel(appeal.submitted_at)}
          </p>
          <p className="text-sm">
            <span
              className={`inline-block rounded-full px-2 py-0.5 text-[12px] font-medium ${
                SIGNAL_BADGE_TONE[appeal.matched_signal]
              }`}
            >
              {SIGNAL_LABEL_SHORT[appeal.matched_signal]}
            </span>{' '}
            {SIGNAL_FOR_ADMIN[appeal.matched_signal]}
          </p>
        </div>
        {(decided || appeal.decision === 'escalated') && appeal.decision ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${
              DECISION_TONE[appeal.decision]
            }`}
          >
            {DECISION_LABEL[appeal.decision]}
          </span>
        ) : null}
      </header>

      <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <Cell label="Supplier">
          <p className="text-sm font-medium text-ink">
            {vendor?.business_name ?? (unread.suppliers ? 'Couldn’t read the supplier' : 'Unknown supplier')}
          </p>
          {vendorOwner ? (
            <p className="text-xs text-ink/55">
              owner: {vendorOwner.display_name ?? vendorOwner.email}
            </p>
          ) : null}
        </Cell>
        <Cell label="Reviewer">
          <p className="text-sm font-medium text-ink">
            {reviewer?.display_name ?? reviewer?.email ?? (unread.people ? 'Couldn’t read the reviewer' : 'Account no longer exists')}
          </p>
          <p className="text-xs text-ink/55">{reviewer?.account_type ?? '—'}</p>
        </Cell>
        <Cell label="Event">
          <p className="text-sm text-ink">
            {event?.display_name ?? (unread.events ? 'Couldn’t read the event' : '—')}
          </p>
          <p className="text-xs text-ink/55">{event?.event_date ? formatEventDate(event.event_date) : 'No date yet'}</p>
        </Cell>
      </dl>

      <div className="rounded-lg bg-ink/[0.04] p-3 text-xs">
        <p className={TEMPLATE_SUBLINE}>
          Appeal reason
        </p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">
          {appeal.appeal_reason}
        </p>
      </div>

      {payloadRating !== null || payloadBody ? (
        <div className="rounded-lg border border-warn-200 bg-warn-50/60 p-3 text-xs">
          <p className={TEMPLATE_SUBLINE}>
            The review they want to post
          </p>
          {payloadRating !== null ? (
            <p className="mt-1 text-sm text-warn-950">
              {payloadRating}★ overall
            </p>
          ) : null}
          {payloadBody ? (
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">
              &ldquo;{payloadBody}&rdquo;
            </p>
          ) : null}
        </div>
      ) : null}

      {!decided ? (
        <div className="flex flex-col gap-3 border-t border-ink/10 pt-3 sm:flex-row sm:items-start">
          {isHardSignal ? (
            <div className="flex-1 rounded-lg border border-danger-200 bg-danger-50 p-3 text-xs text-danger-900">
              <strong>Override-publish is disabled for {SIGNAL_LABEL_SHORT[appeal.matched_signal]}.</strong>{' '}
              Owners and team members can never review the shop they run. Reject or escalate this appeal.
            </div>
          ) : (
            <KeptForm action={overridePublishReview} className="flex-1 space-y-2">
              <input type="hidden" name="appeal_id" value={appeal.appeal_id} />
              <textarea
                name="reason"
                required
                maxLength={4000}
                rows={2}
                placeholder="Why publish it? (kept with the review)"
                className="input-field min-h-[60px] w-full py-2 text-xs"
              />
              <SubmitButton className={actionButtonClass('ok', { main: true })} pendingLabel="Publishing…">
                Override-publish
              </SubmitButton>
            </KeptForm>
          )}

          <KeptForm action={rejectAppeal} className="flex-1 space-y-2">
            <input type="hidden" name="appeal_id" value={appeal.appeal_id} />
            <textarea
              name="reason"
              required
              maxLength={4000}
              rows={2}
              placeholder="Reason the block stays in place…"
              className="input-field min-h-[60px] w-full py-2 text-xs"
            />
            <SubmitButton className={actionButtonClass('danger')} pendingLabel="Rejecting…">
              Reject appeal
            </SubmitButton>
          </KeptForm>

          <KeptForm action={escalateAppeal} className="flex-1 space-y-2">
            <input type="hidden" name="appeal_id" value={appeal.appeal_id} />
            <textarea
              name="reason"
              required
              maxLength={4000}
              rows={2}
              placeholder="Why escalate? (It stays here for a second admin)"
              className="input-field min-h-[60px] w-full py-2 text-xs"
            />
            <SubmitButton className={actionButtonClass('info')} pendingLabel="Escalating…">
              Escalate
            </SubmitButton>
          </KeptForm>
        </div>
      ) : (
        <div className="border-t border-ink/10 pt-3 text-xs text-ink/55">
          Decided {appeal.decided_at ? manilaDayLabel(appeal.decided_at) : '—'}. Reason: {appeal.decision_reason ?? '—'}
        </div>
      )}
    </li>
  );
}

function VendorFakeFlagCard({ flag }: { flag: VendorFakeFlagRow }) {
  return (
    <li className="space-y-3 py-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className={TEMPLATE_SUBLINE}>
            Flagged {manilaDayLabel(flag.created_at)}
          </p>
          <p className="text-sm font-medium text-ink">
            {flag.vendor_business_name ?? 'Unknown supplier'} flagged review{' '}
            {flag.review_public_id ? (
              <span className="text-[12px] text-ink/70 tabular-nums">{flag.review_public_id}</span>
            ) : null}
          </p>
        </div>
        <span className="rounded-full bg-danger-200 px-2 py-0.5 text-danger-900 text-[12px] font-bold">
          Pending
        </span>
      </header>

      {flag.review_rating_overall !== null || flag.review_body ? (
        <div className="rounded-lg bg-ink/[0.04] p-3 text-xs">
          <p className={TEMPLATE_SUBLINE}>
            Flagged review
          </p>
          {flag.review_rating_overall !== null ? (
            <p className="mt-1 text-sm text-ink">
              {flag.review_rating_overall}★ overall
            </p>
          ) : null}
          {flag.review_body ? (
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-ink/80">
              &ldquo;{flag.review_body}&rdquo;
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-lg border border-danger-200 bg-white/60 p-3 text-xs">
        <p className={TEMPLATE_SUBLINE}>
          Supplier reason
        </p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">{flag.reason}</p>
      </div>

      <div className="flex flex-col gap-3 border-t border-ink/10 pt-3 sm:flex-row sm:items-end">
        <KeptForm action={dismissReviewFlag} className="flex-1 space-y-2">
          <input type="hidden" name="flag_id" value={flag.flag_id} />
          <textarea
            name="admin_note"
            rows={2}
            maxLength={1000}
            placeholder="Dismiss note (optional — explain why the flag is unfounded)…"
            className="input-field min-h-[52px] w-full py-2 text-xs"
          />
          <SubmitButton className={actionButtonClass('neutral')} pendingLabel="Dismissing…">
            Dismiss flag
          </SubmitButton>
        </KeptForm>
        <div className="flex-1 rounded-lg border border-warn-200 bg-warn-50/60 p-3 text-xs text-warn-900">
          <p className="font-medium">To escalate:</p>
          <div className="mt-0.5">
            <InfoTip label="About self-reviews" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
              Use the self-review override-publish queue — reject or override-publish
            the underlying review from there. Create an appeal row manually if needed.
            </InfoTip>
          </div>
        </div>
      </div>
    </li>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className={TEMPLATE_SUBLINE}>
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

