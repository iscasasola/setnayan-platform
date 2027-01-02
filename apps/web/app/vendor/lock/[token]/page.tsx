import { LockCodeDone } from './_components/lock-code-done';
import { getCurrentUser } from '@/lib/auth';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BOOKINGS_CLOSED_COUPLE_MESSAGE } from '@/lib/bookings-open';
import { LOCKED_QR_SHOP_NOT_VERIFIED } from '@/lib/vendor-verification';
import { CLOSED_DAY_COUPLE_MESSAGE } from '@/lib/closed-day';
import Link from 'next/link';
import Image from 'next/image';
import { Lock, CalendarDays, Store } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readHostEvents } from '@/lib/vendor-couple-invite';
import {
  VENDOR_CATEGORY_LABEL,
  type VendorCategory,
} from '@/lib/vendors';
import { formatPhp } from '@/lib/orders';
import { pctOfTotalPhp } from '@/lib/vendor-service-payment-schedules';
import { DUE_ANCHOR_LABELS, type DueAnchor } from '@/lib/vendor-service-payment-schedules';
import { getEventTypeVocab } from '@/lib/event-types-db';
import { eventDateWords, formatEventDate, knownEventDay } from '@/lib/event-date-words';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';
import { getVendorAvailableDays, formatDayKey } from '@/lib/vendor-availability';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { SubmitButton } from '@/app/_components/submit-button';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import {
  TEMPLATE_MONEY,
  TEMPLATE_SUBLINE,
  TemplateRow,
  TemplateRows,
  TemplateSection,
} from '@/app/_components/template-rows';
import { claimLockedQr } from './actions';
import { GOWN_LOOK_PARAM, gownLookIdOf } from '@/lib/gown-maker';
import { readShopGownLook } from '@/lib/gown-maker.server';
import { GownShareLanding } from '@/app/_components/gown-maker/gown-share-landing';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';

const LOCK_DATE_EVENT_COLUMNS =
  `event_id, date_candidates, date_window_start, date_window_end, ${EVENT_CLOCK_COLUMNS}` as const;

export const metadata = {
  title: 'Lock in your supplier',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ status?: string; look?: string }>;
};

const STATUS_COPY: Record<string, string> = {
  pick_event: 'Choose which event to lock this supplier into.',
  not_your_event: 'That event isn’t one you host — pick one of yours.',
  taken: 'This Locked QR has already been used.',
  void: 'This Locked QR is no longer valid.',
  invalid: 'This Locked QR link is not valid.',
  // 🗓 A6-71 · LAUNCH L9 (owner 25 Nov: the first registered wins) — another couple's claim on this supplier's date
  // registered first, so this one booked nothing. The code is still the supplier's to move to another date.
  date_full:
    'Someone booked this supplier for this date just before you. Nothing was booked. Ask the supplier for another date, or see their other options.',
  // 📦 The shop's package is on this event: its price stays, and the code stays unused.
  package_here:
    'You already have a package with this shop on that event, and its price stays. Nothing was changed, and this code is still unused. To add something, open the shop on your Suppliers page and send a change order.',
  // …and while the shop has not answered it, it takes no change order: it can be taken back.
  package_asked:
    'You asked this shop to book its package on that event, and it hasn’t answered yet. Nothing was changed, and this code is still unused. To use the code instead, take the package back on your Suppliers page first.',
  // 📅 A finished event keeps its date (20271405118263): a code for another day books nothing, and stays unused.
  event_finished:
    'That event is already over, so this code can’t change its date. Nothing was booked. You can still add the supplier on your Suppliers page.',
  // 📅 The same step: an event of several days cannot start after its own last day.
  after_last_day:
    'This code’s date is after your event’s last day. Nothing was booked. Change your event’s dates first, or ask the supplier for a code with a date inside them.',
  // 🚪 owner 2026-11-02 — bookings closed (`lib/bookings-open.ts`, door 7b). The code stays unused.
  bookings_closed: BOOKINGS_CLOSED_COUPLE_MESSAGE,
  not_verified: LOCKED_QR_SHOP_NOT_VERIFIED,
  // 📶 a day the shop's team holds for expo mode — the closed-day sentence (`couplesWordsForBookingRefusal`).
  date_held: CLOSED_DAY_COUPLE_MESSAGE,
  error: 'Something went wrong locking the supplier. Please try again.',
};

/**
 * 🪤 `logo_url` DOES NOT ALWAYS HOLD A URL. It holds `r2://bucket/key` for
 * anything uploaded through the shop editor, and a browser cannot fetch that —
 * it renders a broken-image glyph, throws nothing, logs nothing. This page is
 * what a couple sees after scanning the vendor's Locked QR in person, so the
 * logo is the only thing proving the page belongs to the vendor in front of
 * them.
 *
 * Same shape as `app/v/[slug]/page.tsx`. Swallows presign failures on purpose:
 * the block already falls back to the neutral Store glyph, and taking the whole
 * claim flow down over an R2 signature would be the worse outcome.
 */
async function resolveDisplayUrl(value: string | null | undefined): Promise<string | null> {
  try {
    return await displayUrlForStoredAsset(value);
  } catch {
    return null;
  }
}

type ScheduleRow = {
  label?: string;
  amount_kind?: string;
  amount_value?: number;
  /** Absolute due date (new tokens) — preferred over the legacy anchor. */
  due_date?: string | null;
  due_anchor?: string;
};

export default async function VendorLockPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { status, look: rawLook } = await searchParams;
  // 👗 A Booked code made from Share a design (drawing gown_maker_way_in_2026-12-03, B4 → C): the shop's look it carries.
  const lookId = gownLookIdOf(rawLook);

  const admin = createAdminClient();
  const { data: tok, error: tokError } = await admin
    .from('vendor_locked_qr_tokens')
    .select(
      'token, vendor_profile_id, event_type, category, service_description, event_date, total_php, initial_paid_php, schedule_json, status, claimed_by_user_id, claimed_event_id',
    )
    .eq('token', token)
    .maybeSingle();
  // 🧾 A6-26 · A6-B23 (final check 25 Nov): a read that did not answer is not a fake QR, and a code we do not know is
  // a Locked QR that does not work — never the site-wide "This page doesn't exist". Both are said here, with what to do.
  if (tokError) {
    logQueryError('vendorLockPage.token', tokError, {}, 'graceful_degrade');
    return <LockLinkMessage kind="unread" retryHref={`/vendor/lock/${token}`} />;
  }
  if (!tok) return <LockLinkMessage kind="invalid" />;

  const { data: vendor, error: vendorError } = await admin
    .from('vendor_profiles')
    .select('business_name, business_slug, tagline, logo_url, location_city, is_published')
    .eq('vendor_profile_id', tok.vendor_profile_id)
    .maybeSingle();
  if (vendorError) {
    logQueryError('vendorLockPage.shop', vendorError, {}, 'graceful_degrade');
    return <LockLinkMessage kind="unread" retryHref={`/vendor/lock/${token}`} />;
  }
  if (!vendor) return <LockLinkMessage kind="invalid" />;

  const categoryLabel =
    VENDOR_CATEGORY_LABEL[tok.category as VendorCategory] ?? 'Supplier';
  const total = tok.total_php != null ? Number(tok.total_php) : null;
  const paid = Number(tok.initial_paid_php ?? 0);
  const agreedDate = (tok.event_date as string | null) ?? null;
  const scope = (tok.service_description as string | null) ?? null;
  // QR fast-lane: the type the QR already carries (default wedding when the
  // vendor left it "Any"). Pre-seeds create-event so the couple skips the
  // type step.
  const eventTypeKey = (tok.event_type as string | null) || 'wedding';

  const eventTypes = tok.event_type ? await getEventTypeVocab() : [];
  const eventTypeLabel = tok.event_type
    ? (eventTypes.find((t) => t.key === tok.event_type)?.label ?? null)
    : null;

  const supabase = await createClient();
  const user = await getCurrentUser();

  const nextPath = `/vendor/lock/${token}${lookId ? `?${GOWN_LOOK_PARAM}=${lookId}` : ''}`;
  // Only a waiting code shows the look (a used one keeps its shipped refusal, C5); only THIS shop's look, still shown.
  const lookRead = lookId && tok.status === 'pending' ? await readShopGownLook(admin, { vendorProfileId: tok.vendor_profile_id, lookId }) : null;
  const statusMessage = status ? STATUS_COPY[status] ?? null : null;

  // Already consumed → show the terminal state (own claim gets a link back).
  if (tok.status !== 'pending') {
    const mineAndClaimed =
      tok.status === 'claimed' && user && tok.claimed_by_user_id === user.id;
    return <LockCodeDone claimed={tok.status === 'claimed'} shopName={vendor.business_name} ownEventId={mineAndClaimed ? tok.claimed_event_id : null} />;
  }

  // Resolved ONCE, after the terminal-state early return above (which renders
  // no logo) so a consumed token costs no presign. See resolveDisplayUrl: the
  // stored value is an `r2://` reference, not something an <img> can load.
  const logoDisplayUrl = await resolveDisplayUrl(vendor.logo_url);

  const schedule = (Array.isArray(tok.schedule_json) ? tok.schedule_json : []) as ScheduleRow[];
  const rowAmount = (r: ScheduleRow): string => {
    const v = Number(r.amount_value ?? 0);
    if (r.amount_kind === 'percent') {
      // 🔴 THIS WAS `Math.round((total * v) / 100)` — a percent installment of a
      // booking total, rounded to the WHOLE PESO on the page where the couple
      // agrees to the schedule. 30% of ₱187,501 showed as ₱56,250 against a
      // ₱56,250.30 obligation.
      //
      // 🔑 THE SHARED FUNCTION, NOT A THIRD COPY OF THE ARITHMETIC. PR #5756
      // extracted `pctOfTotalPhp` for exactly this, because "a guard on one
      // inline expression cannot see the other" — and this page was the other.
      // It takes BASIS POINTS, so a whole percent is `v * 100`.
      return total != null ? formatPhp(pctOfTotalPhp(total, v * 100)) : `${v}%`;
    }
    return formatPhp(v);
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
      {/* Vendor + deal identity — the top of the page, on the warm surface (rule 13). */}
      <div className="rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] p-6 text-center">
        {logoDisplayUrl ? (
          <Image
            src={logoDisplayUrl}
            alt={vendor.business_name}
            width={88}
            height={88}
            className="mx-auto h-20 w-20 rounded-2xl object-cover"
          />
        ) : (
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-[color:var(--m-paper)]">
            <Store aria-hidden className="h-8 w-8 text-[color:var(--m-slate-2)]" strokeWidth={1.5} />
          </div>
        )}
        <p className="mt-4 inline-flex items-center gap-1 text-[13px] font-semibold text-[color:var(--m-slate-2)]">
          <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> {categoryLabel}
          {eventTypeLabel ? ` · ${eventTypeLabel}` : ''}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{vendor.business_name}</h1>
        {vendor.tagline ? <p className={`mt-1 ${TEMPLATE_SUBLINE}`}>{vendor.tagline}</p> : null}
      </div>

      <GownShareLanding read={lookRead} shopName={vendor.business_name} eventLabel={eventTypeLabel} />

      {/* Deal summary */}
      <TemplateSection label="The deal" data="lock-deal">
        <TemplateRows label="The deal">
          <TemplateRow title="Total" right={<span className={TEMPLATE_MONEY}>{total != null ? formatPhp(total) : '—'}</span>} />
          <TemplateRow
            title="First payment received"
            right={
              <span className={TEMPLATE_MONEY} style={{ color: 'rgb(var(--color-ok))' }}>
                {formatPhp(paid)}
              </span>
            }
          />
          {agreedDate ? (
            <TemplateRow title={eventTypeLabel ? `${eventTypeLabel} date` : 'Event date'} right={<span className="text-[15px] font-semibold text-ink">{formatEventDate(agreedDate, 'en-PH')}</span>} />
          ) : null}
        </TemplateRows>
      </TemplateSection>
      {schedule.length > 0 && (
        <TemplateSection label="Payment schedule" data="lock-schedule">
          <TemplateRows label="Payment schedule">
            {schedule.map((r, i) => (
              <TemplateRow
                key={i}
                title={r.label || `Payment ${i + 1}`}
                line={
                  r.due_date
                    ? formatEventDate(r.due_date, 'en-PH')
                    : (DUE_ANCHOR_LABELS[(r.due_anchor as DueAnchor)] ?? '')
                }
                right={<span className={TEMPLATE_MONEY}>{rowAmount(r)}</span>}
              />
            ))}
          </TemplateRows>
        </TemplateSection>
      )}
      {scope ? (
        <TemplateSection label="What you availed" data="lock-scope">
          <p className="whitespace-pre-wrap py-2 text-[15px] text-ink">{scope}</p>
        </TemplateSection>
      ) : null}

      {statusMessage ? (
        <p role="alert" className="mt-4 text-[14px] font-semibold" style={{ color: 'rgb(var(--color-warn))' }}>
          {statusMessage}
        </p>
      ) : null}
      {/* 🗓 A6-71: a date someone else registered first — the shop's page shows the supplier's other options. */}
      {status === 'date_full' && vendor.business_slug ? (
        <Link
          href={routes.v.detail(vendor.business_slug)}
          data-date-full-shop=""
          className={actionButtonClass('neutral', { extra: 'mt-3' })}
        >
          <Store aria-hidden className="h-4 w-4" />
          See {vendor.business_name}’s options
        </Link>
      ) : null}

      {/* Action zone */}
      <div className="mt-6">
        {!user ? (
          <div className="text-center">
            <p className={TEMPLATE_SUBLINE}>
              Create your free Setnayan plan to lock in {vendor.business_name} and
              track this payment schedule.
            </p>
            <span className="mt-4 flex [&_.ab]:w-full">
              <ActionButton
                tone="brand"
                main
                href={`/signup?as=couple&next=${encodeURIComponent(nextPath)}`}
                icon={<Lock aria-hidden />}
                label="Sign up free & lock it in"
              />
            </span>
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="mt-2 inline-flex min-h-11 items-center text-[14px] font-medium text-link underline"
            >
              I already have an account
            </Link>
          </div>
        ) : (
          <ClaimForm
            token={token}
            userId={user.id}
            nextPath={nextPath}
            adminClient={admin}
            agreedDate={agreedDate}
            eventTypeKey={eventTypeKey}
            lookId={lookRead?.status === 'ok' ? lookId : null}
          />
        )}
      </div>

      <p className={`mt-6 text-center ${TEMPLATE_SUBLINE}`}>
        Locking a supplier records your booking and payment plan. This QR works once.
      </p>
    </div>
  );
}

type EventDateMeta = {
  date_candidates: string[] | null;
  date_window_start: string | null;
  date_window_end: string | null;
};

/**
 * How many of an event's shortlisted marketplace vendors are NOT free on a given
 * date. Reuses the same calendar-block model as the candidate-date intersection.
 * Fails OPEN per vendor (a flaky/absent calendar counts as available) so we never
 * invent an unavailability — the owner rule against fabricated numbers.
 */
async function countIncompatibleShortlist(
  adminClient: ReturnType<typeof createAdminClient>,
  eventId: string,
  dateKey: string,
): Promise<{ incompatible: number; total: number } | null> {
  const { data: rows, error } = await adminClient
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('event_id', eventId)
    .in('status', ['considering', 'shortlisted'])
    .not('marketplace_vendor_id', 'is', null);
  // A6-29: a refused shortlist read is `null` (said as "couldn't check"), never "0 of 0" — the warning never vanishes.
  if (error) {
    console.error('[supabase-error] app/vendor/lock/[token]/page.tsx · from:event_vendors.select (shortlist)', error);
    return null;
  }
  const ids = Array.from(
    new Set(
      ((rows ?? []) as { marketplace_vendor_id: string | null }[])
        .map((r) => r.marketplace_vendor_id)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  if (ids.length === 0) return { incompatible: 0, total: 0 };
  const d = new Date(`${dateKey}T00:00:00`);
  const key = formatDayKey(d);
  const checks = await Promise.all(
    ids.map((vid) =>
      getVendorAvailableDays(adminClient, vid, d, d)
        .then((days) => days.has(key))
        .catch(() => true),
    ),
  );
  return { incompatible: checks.filter((free) => !free).length, total: ids.length };
}

async function ClaimForm({
  token,
  userId,
  nextPath,
  adminClient,
  agreedDate,
  eventTypeKey,
  lookId = null,
}: {
  /** 👗 The shop's look this code carries: the claim posts it in their chat and lands them there. */
  lookId?: string | null;
  token: string;
  userId: string;
  nextPath: string;
  adminClient: ReturnType<typeof createAdminClient>;
  agreedDate: string | null;
  eventTypeKey: string;
}) {
  const hostEvents = await readHostEvents(adminClient, userId);

  // 🪪 A refused read of their events is not "no event yet" — never send a host who has one off to make another.
  if (hostEvents === null) {
    return (
      <div className="text-center" role="alert" data-lock-events-unread="">
        <p className={TEMPLATE_SUBLINE}>Couldn’t load your events just now. Nothing has changed.</p>
        <span className="mt-4 flex [&_.ab]:w-full">
          <ActionButton tone="brand" main href={nextPath} icon={<Lock aria-hidden />} label="Try again" />
        </span>
      </div>
    );
  }

  if (hostEvents.length === 0) {
    return (
      <div className="text-center">
        <p className={TEMPLATE_SUBLINE}>
          Create your event first, then we’ll lock the supplier into it.
        </p>
        <span className="mt-4 flex [&_.ab]:w-full">
          <ActionButton
            tone="brand"
            main
            href={`/dashboard/create-event?event_type=${encodeURIComponent(eventTypeKey)}&next=${encodeURIComponent(nextPath)}`}
            icon={<CalendarDays aria-hidden />}
            label="Set up your event"
          />
        </span>
      </div>
    );
  }

  // Per-event date resolution (owner 2026-07): a Locked QR carries the agreed
  // wedding date, so tell the couple — before they lock in — what picking each
  // event does to their date and how many shortlisted services may not be free
  // on it. Nothing is committed here; the claim RPC applies it on submit.
  const metaById = new Map<string, EventDateMeta>();
  // A6-29: a refused date-options read is said ("couldn't check it against your date options"), never a silent
  // "changes your date" over a date that may be one of their options.
  let metaUnread = false;
  /** Events this code cannot be claimed onto, and why: over (the date stays), or it is dated after their last day. */
  const refused = new Map<string, string>();
  if (agreedDate) {
    const { data: metaRows, error: metaError } = await adminClient
      .from('events')
      .select(LOCK_DATE_EVENT_COLUMNS)
      .in(
        'event_id',
        hostEvents.map((e) => e.event_id),
      );
    if (metaError) {
      metaUnread = true;
      console.error('[supabase-error] app/vendor/lock/[token]/page.tsx · from:events.select (date options)', metaError);
    }
    for (const m of (metaRows ?? []) as unknown as ({ event_id: string; event_date: string | null; event_end_date: string | null; event_date_precision: string | null } & EventDateMeta)[]) {
      // Day-dated events only: the claim itself answers for one dated to a month or a year.
      if (m.event_date_precision === 'day' && m.event_date !== agreedDate && eventClockOf(m).menu === 'after') refused.set(m.event_id, 'This event is already over, so its date can’t change.');
      else if (m.event_end_date && agreedDate > m.event_end_date) refused.set(m.event_id, 'This code’s date is after this event’s last day.');
      metaById.set(m.event_id, {
        date_candidates: m.date_candidates,
        date_window_start: m.date_window_start,
        date_window_end: m.date_window_end,
      });
    }
  }
  const resolutions = await Promise.all(
    hostEvents.map(async (ev) => {
      const chosenDay = knownEventDay(ev.event_date, ev.event_date_precision);
      if (!agreedDate || chosenDay === agreedDate) return null;
      const refusal = refused.get(ev.event_id);
      if (refusal) return { message: refusal, warn: null };
      const fmt = formatEventDate(agreedDate, 'en-PH');
      const meta = metaById.get(ev.event_id);
      const inOptions =
        (meta?.date_candidates ?? []).includes(agreedDate) ||
        (meta?.date_window_start != null &&
          meta?.date_window_end != null &&
          agreedDate >= meta.date_window_start &&
          agreedDate <= meta.date_window_end);
      const message = metaUnread
        ? `Locking in sets your event date to ${fmt}. We couldn’t check it against your date options.`
        : inOptions
          ? `Locking in finalizes your date to ${fmt} — one of your options.`
          : chosenDay
            ? `Locking in changes your date to ${fmt}.`
            : `Locking in sets your event date to ${fmt}.`;
      const compat = await countIncompatibleShortlist(adminClient, ev.event_id, agreedDate);
      const warn =
        compat === null
          ? 'We couldn’t check whether your shortlisted suppliers are free then.'
          : compat.incompatible > 0
            ? `${formatCount(compat.incompatible)} of ${formatCount(compat.total)} shortlisted service${compat.total === 1 ? '' : 's'} may not be free then.`
            : null;
      return { message, warn };
    }),
  );

  const firstOpen = hostEvents.find((ev) => !refused.has(ev.event_id))?.event_id;
  return (
    <form action={claimLockedQr} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {lookId ? <input type="hidden" name="gown_look" value={lookId} /> : null}
      <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Lock into which event?</p>
      <fieldset className="[&>label+label]:border-t [&>label+label]:border-[color:var(--m-line)]">
        {hostEvents.map((ev, i) => {
          const r = resolutions[i];
          return (
            <label
              key={ev.event_id}
              className="flex min-h-14 cursor-pointer items-start gap-3 py-3"
            >
              <input
                type="radio"
                name="event_id"
                value={ev.event_id}
                disabled={refused.has(ev.event_id)}
                defaultChecked={ev.event_id === firstOpen}
                className="mt-1 h-5 w-5 accent-mulberry"
              />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-ink">
                  {ev.display_name ?? 'Untitled event'}
                </span>
                <span className={`mt-0.5 flex items-center gap-1 ${TEMPLATE_SUBLINE}`}>
                  <CalendarDays aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {eventDateWords(ev.event_date, ev.event_date_precision, 'en-PH') || 'Date TBD'}
                </span>
                {r ? (
                  <span className={`mt-1.5 block ${TEMPLATE_SUBLINE}`}>
                    <span>{r.message}</span>
                    {r.warn ? (
                      <span className="mt-0.5 block font-semibold" style={{ color: 'rgb(var(--color-warn))' }}>
                        {r.warn}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </fieldset>
      <SubmitButton pendingLabel="Locking…" disabled={!firstOpen} className={actionButtonClass('brand', { main: true, extra: 'w-full' })}>
        <Lock aria-hidden />
        <span className="lbl">Lock it in</span>
      </SubmitButton>
    </form>
  );
}

/**
 * A lock link that cannot be shown (A6-26 · A6-B23): the code is unknown (old, mistyped, or the shop is gone), or the
 * read did not answer. Same terminal block as a used or cancelled QR — the couple learns it was a supplier's Locked QR
 * and what to do next, never the site-wide 404.
 */
function LockLinkMessage({ kind, retryHref }: { kind: 'invalid' | 'unread'; retryHref?: string }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6 text-center" data-lock-link={kind}>
      <Lock aria-hidden className="mx-auto h-10 w-10" style={{ color: 'rgb(var(--color-ink-3))' }} strokeWidth={1.5} />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">
        {kind === 'invalid' ? STATUS_COPY.invalid : 'Couldn’t read this lock link'}
      </h1>
      <p className={`mt-2 ${TEMPLATE_SUBLINE}`}>
        {kind === 'invalid'
          ? 'Ask the supplier to show you a new Locked QR.'
          : 'Nothing has changed. Try again in a moment.'}
      </p>
      {kind === 'unread' && retryHref ? (
        <span className="mt-5 inline-flex">
          <ActionButton tone="brand" main href={retryHref} icon={<Lock aria-hidden />} label="Try again" />
        </span>
      ) : null}
    </div>
  );
}
