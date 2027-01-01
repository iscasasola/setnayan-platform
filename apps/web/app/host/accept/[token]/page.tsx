import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import { eventDateWords } from '@/lib/event-date-words';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, ShieldAlert, Sparkles, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  ROLE_SUBTYPE_LABEL,
  type RoleSubtype,
} from '@/lib/event-moderators';
import { ACCESS_LEVEL_LABEL } from '@/lib/guest-access';
import { isHelperLinkSeat } from '@/lib/helper-link';
import { readHelperLinkAnswer } from '@/lib/helper-link.server';
import { areasOpenLine, helperCells } from '@/lib/people-with-access';
import type { ModeratorPermissions } from '@/lib/delegate-areas';
import { acceptHostInvite, declineHostInvite } from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { DoorShell, DoorActions } from '@/app/_components/door/door-shell';
import { articleFor, eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { actionButtonClass } from '@/components/action-button-class';

export const metadata = {
  title: 'Accept your invitation',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{
    error?: string;
    expected?: string;
    msg?: string;
    declined?: string;
  }>;
};

type FullInviteRow = {
  moderator_id: string;
  event_id: string;
  guest_id: string | null;
  permissions_json: ModeratorPermissions | null;
  user_id: string | null;
  role_subtype: RoleSubtype;
  display_label: string | null;
  invitation_email: string | null;
  invitation_sent_at: string | null;
  invitation_expires_at: string | null;
  accepted_at: string | null;
  removed_at: string | null;
  invited_by_user_id: string | null;
};

export default async function HostAcceptPage({ params, searchParams }: Props) {
  const { token } = await params;
  const search = await searchParams;

  const admin = createAdminClient();
  const { data: inviteRaw, error: inviteError } = await admin
    .from('event_moderators')
    .select(
      'moderator_id, event_id, guest_id, permissions_json, user_id, role_subtype, display_label, invitation_email, invitation_sent_at, invitation_expires_at, accepted_at, removed_at, invited_by_user_id',
    )
    .eq('invitation_token', token)
    .maybeSingle();

  // A2-A10: a refused read is "we couldn't read this invitation — try again", never the dead link's "not found".
  if (inviteError) {
    logQueryError('HostAcceptPage (event_moderators)', inviteError);
    return (
      <TerminalCard
        tone="warn"
        eyebrow="Invitation"
        title="We couldn’t read this invitation just now."
        body="The link may still be good. Try again in a moment."
        cta={{ href: `/host/accept/${token}`, label: 'Try again' }}
      />
    );
  }
  if (!inviteRaw) {
    // Accepting, declining and revoking all clear the token, so the row can no longer be named here.
    if (search.declined === '1') {
      return (
        <TerminalCard
          tone="warn"
          eyebrow="Declined"
          title="Invitation declined."
          body="Thanks for letting us know. If you change your mind, ask the person who invited you to send a new one."
        />
      );
    }
    // Never a link this app made.
    if (token.length < 32) notFound();
    return (
      <TerminalCard
        tone="warn"
        eyebrow="Invitation"
        title="This link has been used, or it was withdrawn."
        body="If you accepted it, the event is on your dashboard. If not, ask the person who invited you to send a new one."
        cta={{ href: '/dashboard', label: 'Open dashboard' }}
      />
    );
  }
  const invite = inviteRaw as FullInviteRow;

  // Resolve event + inviter info for the card display.
  const [{ data: eventRow }, { data: inviterRow }] = await Promise.all([
    admin
      .from('events')
      .select('display_name, event_date, event_date_precision')
      .eq('event_id', invite.event_id)
      .maybeSingle(),
    invite.invited_by_user_id
      ? admin
          .from('users')
          .select('display_name, email')
          .eq('user_id', invite.invited_by_user_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // THIS DOOR IS OPENED SIGNED OUT, FROM AN EMAILED LINK, ON EVERY EVENT TYPE.
  //
  // 🔴 It said "Wedding date: 3 September 2026" to whoever opened it, and fell
  // back to the literal "a wedding" for an event with no name. A family
  // arranging a wake invites an aunt to help; she opens the link from her
  // inbox and is told her brother's funeral is a wedding.
  //
  // ⚠ THE RESOLVER MUST BE THE SERVICE-ROLE ONE, AND THAT IS NOT A DETAIL.
  // `public.events` has no SELECT policy admitting `anon`, so the cookie-scoped
  // read this resolver used to make came back empty for a signed-out visitor
  // and answered WEDDING for every celebration (PR #4897). `eventWordsForEvent`
  // now reads through `resolveProfileByEvent`, which is service-role scoped and
  // React-`cache()`d per request — so this costs one read and answers the same
  // in both arms of the sign-in gate below.
  //
  // 🔒 A WEDDING READS BYTE-IDENTICALLY: `eventWord` is 'wedding' for the
  // wedding profile, so both sentences reproduce their old text exactly.
  // 🔒 AND NO FALLBACK HERE MAY SAY "host" — a funeral's word is `family`, and
  // its event word is `wake`. Both fall back through the event's own words,
  // never through a literal.
  const w = await eventWordsForEvent(invite.event_id);
  const eventName =
    (eventRow as { display_name?: string | null } | null)?.display_name ??
    `${articleFor(w.eventWord)} ${w.eventWord}`;
  const dated = eventRow as { event_date?: string | null; event_date_precision?: string | null } | null;
  const eventDate = eventDateWords(dated?.event_date, dated?.event_date_precision, 'en-PH') || null;
  // "Wedding date:" · "Wake date:" · "Birthday date:" — only the article-less
  // first letter is capitalised, matching the guest tree's own convention.
  const dateLabel = `${w.eventWord.charAt(0).toUpperCase()}${w.eventWord.slice(1)} date`;
  const named =
    (inviterRow as { display_name?: string | null; email?: string | null } | null)?.display_name?.trim() ||
    // Someone planning without an account yet has a stand-in address, which is nobody's name.
    (isPlaceholderEmail((inviterRow as { email?: string | null } | null)?.email) ? null : (inviterRow as { email?: string | null } | null)?.email) ||
    null;
  const inviterName = named ?? 'a host';
  /** The same, where it opens a sentence. */
  const inviterFirst = named ?? 'A host';

  // Terminal-state guards.
  if (invite.removed_at || search.error === 'revoked') {
    return (
      <TerminalCard
          tone="warn"
          eyebrow="Revoked"
          title="This invitation was revoked."
          body={`If this is unexpected, contact ${inviterName} directly.`}
        />
    );
  }
  if (invite.accepted_at) {
    return (
      <TerminalCard
          tone="ok"
          eyebrow="Already accepted"
          title="You're already a host on this event."
          body="Head to your dashboard to keep planning."
          cta={{ href: `/dashboard/${invite.event_id}`, label: 'Open dashboard' }}
        />
    );
  }
  if (
    invite.invitation_expires_at &&
    new Date(invite.invitation_expires_at).getTime() < Date.now()
  ) {
    return (
      <TerminalCard
          tone="warn"
          eyebrow="Expired"
          title="This invitation has expired."
          body={`Invitation links expire 7 days after sending. Ask ${inviterName} to send a new one.`}
        />
    );
  }

  // 🔗 A limited helper's link, sent by the hosts themselves: it names no email, so the page says who may use it.
  const helper = isHelperLinkSeat(invite);
  const roleWord = helper ? ACCESS_LEVEL_LABEL.limited_helper : ROLE_SUBTYPE_LABEL[invite.role_subtype];

  // An invitation belongs to the address it was sent to. With none on it, nobody can accept it.
  if (!helper && !invite.invitation_email?.trim()) {
    return (
      <TerminalCard
          tone="warn"
          eyebrow="Invitation"
          title="This invitation was not sent to an email address."
          body={`It cannot be accepted. Ask ${inviterName} to send a new invitation to your email.`}
        />
    );
  }

  // Sign-in gate.
  const supabase = await createClient();
  const signedIn = await getCurrentUser();
  // Somebody planning without an account yet has no email of their own, and the hosts could not see who took a helper's link.
  const user = helper && signedIn && (!signedIn.email || isPlaceholderEmail(signedIn.email)) ? null : signedIn;
  const opens = helper ? (
    <p className="text-sn-base text-ink/80">{areasOpenLine(helperCells(invite.permissions_json), 'You')} Only the hosts book and pay.</p>
  ) : null;

  // A helper's link names no email: the sign-up page opens with an empty box.
  const inviteeEmail = helper ? '' : (invite.invitation_email ?? '').toLowerCase().trim();

  if (!user) {
    const nextUrl = `/host/accept/${token}`;
    return (
      <DoorShell
        width="lg"
        eyebrow={
          <>
            <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            You&apos;re invited
          </>
        }
        title={`${inviterFirst} invited you to help plan ${eventName}`}
        sub={
          <>
            Role:{' '}
            <span className="font-medium text-ink">
              {roleWord}
            </span>
            {invite.display_label ? ` · ${invite.display_label}` : ''}
            {eventDate
              ? ` · ${eventDate}`
              : ''}
            . Sign in or create a free account to accept — we&apos;ll send you straight to
            the event dashboard once you&apos;re in.
          </>
        }
      >
        {search.error === 'sign_in_first' ? (
          <p role="alert" className="text-sn-base font-semibold text-ink">
            Sign in first. Nothing has changed.
          </p>
        ) : null}
        {opens}
        <DoorActions>
          <Link
            href={`/signup?next=${encodeURIComponent(nextUrl)}&email=${encodeURIComponent(inviteeEmail)}`}
            className={actionButtonClass('brand', { main: true, extra: '!h-11' })}
          >
            Create account
          </Link>
          <Link href={`/login?next=${encodeURIComponent(nextUrl)}`} className={actionButtonClass('neutral', { extra: '!h-11' })}>
            Sign in
          </Link>
        </DoorActions>
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
          Invitation expires{' '}
          {invite.invitation_expires_at
            ? new Date(invite.invitation_expires_at).toLocaleDateString('en-PH', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : 'in 7 days'}
        </p>
      </DoorShell>
    );
  }

  // Signed-in branch — check email match (loose UX guard).
  const userEmail = (user.email ?? '').toLowerCase().trim();
  const emailMismatch = inviteeEmail && userEmail && inviteeEmail !== userEmail;

  if (emailMismatch || search.error === 'email_mismatch') {
    return (
      <TerminalCard
          tone="warn"
          eyebrow="Different account signed in"
          title="This invitation was sent to a different email."
          body={
            <>
              {user.email ? (
                <>
                  You&apos;re signed in as <span className="font-semibold">{user.email}</span>, but this
                </>
              ) : (
                <>You&apos;re signed in without an email. This</>
              )}{' '}
              invitation was sent to{' '}
              <span className="font-semibold">{invite.invitation_email}</span>.
              Sign out and back in with the correct account, or ask the inviter to
              re-send to your current address.
            </>
          }
          cta={{ href: '/login?next=' + encodeURIComponent(`/host/accept/${token}`), label: 'Switch account' }}
        />
    );
  }

  if (helper && invite.guest_id) {
    const { answer, shopDoor } = await readHelperLinkAnswer(admin, { event_id: invite.event_id, guest_id: invite.guest_id }, user.id);
    const signInAgain = { href: `/login?next=${encodeURIComponent(`/host/accept/${token}`)}`, label: 'Switch account' };
    if (answer === 'already') {
      return (
        <TerminalCard
          tone="ok"
          eyebrow="Invitation"
          title="You’re already on this event."
          body="Nothing has changed."
          cta={{ href: shopDoor ? `/vendor-dashboard/clients/${invite.event_id}` : `/dashboard/${invite.event_id}`, label: 'Open the event' }}
        />
      );
    }
    if (answer === 'someone_else') {
      return (
        <TerminalCard
          tone="warn"
          eyebrow="Invitation"
          title="This link is for somebody else."
          body={`You’re signed in as ${user.email}. Nothing has changed.`}
          cta={signInAgain}
        />
      );
    }
    if (search.error === 'no_email') {
      return (
        <TerminalCard
          tone="warn"
          eyebrow="Invitation"
          title="Confirm your email first."
          body={`${user.email} isn’t confirmed yet. Open the link we sent there, then come back to this one.`}
          cta={signInAgain}
        />
      );
    }
  }

  if (search.error) {
    // Surface server-action errors that bounced back here.
    return (
      <TerminalCard
          tone="warn"
          eyebrow="Something went wrong"
          title="We couldn't complete that just now."
          // A2-A9 (SW-RAWDB): fixed words only. Nothing from the address bar is printed, so a crafted link cannot put
          // text on Setnayan's invitation card, and a refusal never shows the database's own message.
          body="Nothing was changed. Try again, or ask the person who invited you to send a new link."
          cta={{ href: `/host/accept/${token}`, label: 'Try again' }}
        />
    );
  }

  // Happy path: signed in, fresh invite, email matches. Show accept/decline.
  return (
    <DoorShell
      width="lg"
      eyebrow={
        <>
          <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Accept your invitation
        </>
      }
      title={`Help plan ${eventName}`}
      sub={
        <>
          {inviterFirst} invited you as{' '}
          <span className="font-medium text-ink">
            {roleWord}
          </span>
          {invite.display_label ? ` (${invite.display_label})` : ''}.
        </>
      }
      meta={
        eventDate
          ? `${dateLabel}: ${eventDate}`
          : undefined
      }
    >
      {opens}
      {helper ? (
        <p className="text-sn-base text-ink/80">
          This is a yes to helping, not your reply to the invitation. You’re signed in as <span className="font-semibold">{user.email}</span>.
        </p>
      ) : null}
      <DoorActions>
        <form action={acceptHostInvite}>
          <input type="hidden" name="token" value={token} />
          <SubmitButton pendingLabel="Accepting…" className="button-primary w-full gap-2">
            <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Accept invitation
          </SubmitButton>
        </form>
        <form action={declineHostInvite}>
          <input type="hidden" name="token" value={token} />
          <SubmitButton pendingLabel="Declining…" className="button-secondary w-full">
            Decline
          </SubmitButton>
        </form>
      </DoorActions>
    </DoorShell>
  );
}

/**
 * The five terminal states (declined · revoked · already accepted · expired ·
 * wrong account · server error).
 *
 * Ported onto the shared <DoorShell> (2026-08-17). DoorShell renders the page
 * frame, so this is passed INSTEAD of the local wrapper this file used to
 * declare, not inside it.
 *
 * ⚖ `tone` maps to the door's own threshold/dead-end split, and the mapping is
 * not cosmetic: `ok` means there IS somewhere to go (it always carries a CTA),
 * so it keeps the action colour. `warn` is a refusal with nothing to act on.
 */
function TerminalCard({
  tone,
  eyebrow,
  title,
  body,
  cta,
}: {
  tone: 'ok' | 'warn';
  eyebrow: string;
  title: string;
  body: React.ReactNode;
  cta?: { href: string; label: string };
}) {
  const Icon = tone === 'ok' ? CheckCircle2 : ShieldAlert;
  return (
    <DoorShell
      tone={tone === 'ok' ? 'threshold' : 'dead_end'}
      width="lg"
      eyebrow={
        <>
          <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {eyebrow}
        </>
      }
      title={title}
      sub={body}
    >
      {cta ? (
        <Link href={cta.href} className={actionButtonClass('brand', { main: true, extra: 'w-full sm:w-auto !h-11' })}>
          {cta.label}
        </Link>
      ) : null}
    </DoorShell>
  );
}
