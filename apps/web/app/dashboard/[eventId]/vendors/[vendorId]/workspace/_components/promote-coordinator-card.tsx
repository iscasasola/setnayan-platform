import Link from 'next/link';
import { CheckCircle2, Mail, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { siteOrigin } from '@/lib/site-origin';
import { routes } from '@/lib/routes';
import { ROLE_SUBTYPE_LABEL, isRoleSubtype, type ModeratorPermissions } from '@/lib/event-moderators';
import { isCoordinatorConsentGateEnabled } from '@/lib/coordinator-consent-gate';
import { isOffPlatformSupplier } from '@/lib/supplier-invite-eligibility';
import { plannerInviteLabel, plannerMayBeInvited, plannerSeatsForVendor, PLANNER_SEAT_ROLE } from '@/lib/planner-seats';
import { loadCoordinatorColourGrantees } from '@/lib/colour-access.server';
import { SubmitButton } from '@/app/_components/submit-button';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { CoordinatorColourDomains } from '@/app/dashboard/[eventId]/_components/coordinator-colour-domains';
import {
  ChangeAccessLink,
  CoordinatorGrantChips,
} from '@/app/dashboard/[eventId]/_components/coordinator-seat-controls';
import { revokeHostInvite } from '@/app/dashboard/[eventId]/hosts/actions';
import {
  setCoordinatorColourDomain,
  rejectColourChange,
} from '@/app/dashboard/[eventId]/colour-access-actions';
import { ConsentGatedInviteForm } from './consent-gated-invite-form';
import { StayForm } from '@/app/_components/stay-form';
import { CopyButton } from '@/app/_components/copy-button';
import { InfoTip } from '@/app/_components/info-tip';

/**
 * "PROMOTE YOUR COORDINATOR" — on Your Team, the booked planner's own workspace.
 *
 * ⚖ Owner 2026-09-30 (DECISION_LOG "GUEST LIST: ACCESS + CHECK-IN BECOME
 * COLUMNS…", item 6, and the plan `CHECKIN_COLUMN_AND_PARTS_ROW_PLAN.md` §3):
 * the Hosts page folds into the Guest list, and the one piece of it that is
 * about a SUPPLIER — inviting the hired planner to plan with the couple — moves
 * here, next to the booking it is about. Everything is the Hosts page's own,
 * moved, never redrawn:
 *
 *   · the off-platform invite through the RA 10173 consent step
 *     (`ConsentGatedInviteForm` → `inviteHost`, gated server-side too);
 *   · an on-platform planner's in-app path (their conversation), never their
 *     account email (N2, 2026-09-11);
 *   · the invite link once sent, a waiting invite and its Revoke — shown until
 *     it expires, then gone;
 *   · the accepted planner's grants, SHOWN, with the one door to change them —
 *     Event Details › People with access (owner 2026-10-03), where the budget /
 *     photo switches and the reasoned Remove moved;
 *   · their colour domains (`CoordinatorColourDomains`) — which this workspace's
 *     own Colour access card used to send to the Hosts page for.
 *
 * Couple-only, like every action it posts to (`requireCoupleMembership`). A
 * delegate who can open this workspace sees nothing here rather than switches
 * that refuse them.
 */

type Seat = {
  moderator_id: string;
  user_id: string | null;
  role_subtype: string;
  display_label: string | null;
  invitation_email: string | null;
  invitation_expires_at: string | null;
  accepted_at: string | null;
  invitation_token: string | null;
  permissions_json: ModeratorPermissions | null;
};

export type PromoteCoordinatorFlash = {
  invite_sent?: string;
  invite_error?: string;
  invite_revoked?: string;
  grant_updated?: string;
  host_removed?: string;
  token?: string;
};

export async function PromoteCoordinatorCard({
  eventId,
  vendor,
  flash,
}: {
  eventId: string;
  vendor: {
    vendor_id: string;
    vendor_name: string;
    contact_email: string | null;
    marketplace_vendor_id: string | null;
    /** Booked as the page's own head says it: by its status, or by a payment logged to a supplier added by hand. */
    booked: boolean;
  };
  flash: PromoteCoordinatorFlash;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: member, error: memberError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  // ⚠ The viewer's own row. Refused, they are treated as not the couple — the
  // card hides; every action behind it is couple-gated anyway.
  if (memberError) {
    logQueryError('PromoteCoordinatorCard.member', memberError, { eventId }, 'graceful_degrade');
  }
  if ((member as { member_type?: string } | null)?.member_type !== 'couple') return null;

  const admin = createAdminClient();
  const [{ data: seatRows, error: seatsError }, { data: plannerRows, error: plannerRowsError }, consentGateEnabled] =
    await Promise.all([
      admin
        .from('event_moderators')
        .select(
          'moderator_id, user_id, role_subtype, display_label, invitation_email, invitation_expires_at, accepted_at, invitation_token, permissions_json',
        )
        .eq('event_id', eventId)
        .eq('role_subtype', PLANNER_SEAT_ROLE)
        .is('removed_at', null)
        .order('accepted_at', { ascending: true }),
      // Every planner booking's email — a seat another booking claims is not this one's.
      admin
        .from('event_vendors')
        .select('contact_email')
        .eq('event_id', eventId)
        .eq('category', 'planner_coordinator'),
      isCoordinatorConsentGateEnabled(),
    ]);
  if (seatsError) {
    logQueryError('PromoteCoordinatorCard.seats', seatsError, { eventId }, 'graceful_degrade');
  }
  if (plannerRowsError) {
    logQueryError('PromoteCoordinatorCard.plannerRows', plannerRowsError, { eventId }, 'graceful_degrade');
  }
  // A refused read here hides a planner who HAS access, one tap from a second
  // invite — so it says so, and the invite offer waits until it can check.
  const promotePartlyRefused = Boolean(seatsError) || Boolean(plannerRowsError);

  const allSeats = (seatRows ?? []) as Seat[];
  const seats = plannerSeatsForVendor(
    allSeats,
    vendor.contact_email,
    ((plannerRows ?? []) as { contact_email: string | null }[]).map((r) => r.contact_email),
  );
  // ⚠ LIVE IS `user_id`, NEVER `accepted_at` — it is DEFAULT now() (20271251336140).
  const accepted = seats.filter((s) => s.user_id);
  const now = Date.now();
  const pending = seats.filter(
    (s) =>
      !s.user_id &&
      s.invitation_token &&
      (!s.invitation_expires_at || new Date(s.invitation_expires_at).getTime() > now),
  );

  const vendorEmail = vendor.contact_email?.trim().toLowerCase() || null;
  // N2 (2026-09-11): a marketplace-linked row's contact_email is the SHOP's own
  // login email, copied in by a package lock — never printed, never mailed.
  const offPlatform = isOffPlatformSupplier(vendor);
  // A coordinator added by hand has no email on the booking: the hosts type it here (walk, 1 Jan 2027).
  const canPromote =
    !promotePartlyRefused && vendor.booked &&
    plannerMayBeInvited({ booked: vendor.booked, name: vendor.vendor_name, email: vendor.contact_email, offPlatform }, allSeats, now);

  let threadId: string | undefined;
  if (canPromote && !offPlatform && vendor.marketplace_vendor_id) {
    const { data: thread, error: threadError } = await admin
      .from('chat_threads')
      .select('thread_id')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendor.marketplace_vendor_id)
      .maybeSingle();
    if (threadError) {
      logQueryError('PromoteCoordinatorCard.thread', threadError, { eventId }, 'graceful_degrade');
    }
    threadId = (thread as { thread_id: string } | null)?.thread_id;
  }

  const userIds = accepted.map((s) => s.user_id).filter((id): id is string => !!id);
  const usersById = new Map<string, { display_name: string | null; email: string | null }>();
  if (userIds.length > 0) {
    const { data: users, error: usersError } = await admin
      .from('users')
      .select('user_id, display_name, email')
      .in('user_id', userIds);
    // ⚠ the planner's name. Refused, a real planner renders under the booking's name.
    if (usersError) {
      logQueryError('PromoteCoordinatorCard.users', usersError, { eventId }, 'graceful_degrade');
    }
    for (const u of (users ?? []) as { user_id: string; display_name: string | null; email: string | null }[]) {
      usersById.set(u.user_id, u);
    }
  }
  const nameOf = (s: Seat) =>
    (s.user_id ? usersById.get(s.user_id)?.display_name?.trim() || usersById.get(s.user_id)?.email : null) ||
    s.display_label ||
    vendor.vendor_name;
  const roleWord = (s: Seat) => (isRoleSubtype(s.role_subtype) ? ROLE_SUBTYPE_LABEL[s.role_subtype] : 'Hired planner');

  const { grantees } = await loadCoordinatorColourGrantees(
    admin,
    eventId,
    accepted.map((s) => ({
      user_id: s.user_id,
      role_subtype: s.role_subtype,
      displayName: nameOf(s),
      roleLine: roleWord(s),
    })),
    user.id,
  );

  const justSent = flash.invite_sent === '1' && flash.token ? `${siteOrigin()}/host/accept/${flash.token}` : null;
  const saved =
    flash.invite_revoked === '1'
      ? 'Invitation revoked.'
      : flash.grant_updated === '1'
        ? 'Access updated.'
        : flash.host_removed === '1'
          ? 'Removed — their access ended immediately.'
          : null;

  return (
    // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 3 · 5 · 6 · 7 · 13): no glass card — the section's grey capitals with
    // what a coordinator may do behind ⓘ, plain hairline rows for who is waiting and who plans with you, the shared
    // pills (Invite the forward step, Message blue, Revoke red), notices as one coloured line with no box.
    <section id="promote-coordinator" aria-labelledby="promote-coordinator-heading" className="space-y-3">
      <h2 id="promote-coordinator-heading" className="mb-1 mt-[18px]">
        <InfoTip label="Promote your coordinator" labelAs="span" labelClassName="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70" align="start">
          Your booked coordinator can plan WITH you — edit the guest list, seat plan, schedule, and supplier records,
          with every change logged. Publishing the seat plan and the first invitation send always stay with you.
        </InfoTip>
      </h2>

      {promotePartlyRefused ? (
        <ReadRefusedNotice partial what="your coordinator's access" />
      ) : null}

      {justSent ? (
        <div className="space-y-1" role="status">
          <p className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[rgb(var(--color-ok))]">
            <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Invitation saved.
          </p>
          <p className="text-[13px] text-ink/70">
            Share this link with your coordinator. They&apos;ll sign in, then accept.
          </p>
          <p className="break-all text-sm text-ink">{justSent}</p>
        </div>
      ) : null}

      {saved ? (
        <p role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--color-ok))]">
          <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          {saved}
        </p>
      ) : null}

      {flash.invite_error ? (
        <p role="alert" className="text-sm text-[rgb(var(--color-danger))]">
          Could not send invitation: {flash.invite_error}
        </p>
      ) : null}

      {canPromote && offPlatform ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {vendorEmail ? <p className="text-sm text-ink/70">{vendor.contact_email}</p> : null}
          <ConsentGatedInviteForm enabled={consentGateEnabled} forceCoordinator coordinatorLabel={vendor.vendor_name} className={vendorEmail ? undefined : 'flex w-full flex-col items-start gap-3'}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="vendor_id" value={vendor.vendor_id} />
            {vendorEmail ? (
              <input type="hidden" name="invitation_email" value={vendor.contact_email ?? ''} />
            ) : (
              <label className="block w-full text-sn-sm text-ink/70">
                Their email
                <input
                  type="email"
                  name="invitation_email"
                  required
                  maxLength={200}
                  autoComplete="off"
                  placeholder="name@example.com"
                  data-coordinator-email=""
                  className="input-field mt-1 w-full"
                />
              </label>
            )}
            <input type="hidden" name="role_subtype" value={PLANNER_SEAT_ROLE} />
            <input type="hidden" name="delegate_kind" value="coordinator" />
            <input type="hidden" name="display_label" value={plannerInviteLabel(vendor.vendor_name)} />
            <SubmitButton
              pendingLabel="Inviting…"
              className="ab ab-brand inline-flex min-h-11 items-center justify-center"
            >
              Invite as delegate
            </SubmitButton>
          </ConsentGatedInviteForm>
        </div>
      ) : null}

      {canPromote && !offPlatform ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm text-ink/70">
            They&rsquo;re booked through Setnayan, so they&rsquo;re reachable right here — no need to share their
            contact details.
          </p>
          <Link
            href={threadId ? routes.dashboard.messages.detail(eventId, threadId) : routes.dashboard.messages.index(eventId)}
            className="ab ab-info inline-flex min-h-11 items-center justify-center"
          >
            Message them
          </Link>
        </div>
      ) : null}

      {pending.length > 0 ? (
        <ul className="divide-y divide-ink/10" aria-label="Waiting to join">
          {pending.map((s) => (
            <li key={s.moderator_id} className="flex min-h-14 flex-wrap items-start justify-between gap-3 py-3">
              <div className="space-y-0.5">
                <p className="text-[15px] font-semibold text-ink">
                  {roleWord(s)}
                  {s.display_label ? ` · ${s.display_label}` : ''} · waiting to join
                </p>
                <p className="inline-flex items-center gap-1.5 text-[13px] text-ink/70">
                  <Mail aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {s.invitation_email ?? '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {s.invitation_token ? (
                  <CopyButton
                    value={`${siteOrigin()}/host/accept/${s.invitation_token}`}
                    label="Copy link"
                    className="ab ab-neutral inline-flex min-h-11 items-center justify-center gap-1"
                  />
                ) : null}
                <StayForm door="hosts.revokeHostInvite" action={revokeHostInvite}>
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="moderator_id" value={s.moderator_id} />
                  <input type="hidden" name="vendor_id" value={vendor.vendor_id} />
                  <SubmitButton
                    pendingLabel="Removing…"
                    className="ab ab-danger inline-flex min-h-11 items-center justify-center gap-1"
                  >
                    <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                    Revoke
                  </SubmitButton>
                </StayForm>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {accepted.length > 0 ? (
        <ul className="divide-y divide-ink/10" aria-label="Planning with you">
          {accepted.map((s) => (
            <li
              key={s.moderator_id}
              className="flex min-h-14 flex-wrap items-start justify-between gap-3 py-3"
              data-seat="coordinator"
            >
              <div className="space-y-1.5">
                <p className="text-[15px] font-semibold text-ink">{nameOf(s)}</p>
                <p className="sn-eye">{roleWord(s)}</p>
                <CoordinatorGrantChips permissions={s.permissions_json} />
              </div>
              {s.user_id !== user.id ? <ChangeAccessLink eventId={eventId} /> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {!canPromote && pending.length === 0 && accepted.length === 0 && !promotePartlyRefused ? (
        <p className="py-2 text-sm text-ink/70">
          {vendor.booked
            ? `${vendor.vendor_name} has no email on this booking yet, so there is no one to invite.`
            : `Once ${vendor.vendor_name} is booked, you can invite them to plan with you here.`}
        </p>
      ) : null}

      <CoordinatorColourDomains
        people={grantees}
        setDomainAction={setCoordinatorColourDomain.bind(null, eventId)}
        rejectAction={rejectColourChange.bind(null, eventId)}
      />
    </section>
  );
}
