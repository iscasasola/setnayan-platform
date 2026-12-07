import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { CheckCircle2, HeartHandshake, Home, RotateCcw, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  fetchPendingCommunityInvite,
} from '@/lib/communities';
import { SubmitButton } from '@/app/_components/submit-button';
import { LinkNotActive } from '@/app/_components/door/link-not-active';
import { ActionButton } from '@/components/action-button';
import { DoorShell, DoorActions } from '@/app/_components/door/door-shell';
import { acceptCommunityInvite } from './actions';
import { formatCount } from '@/lib/format-number';
import { actionButtonClass } from '@/components/action-button-class';

export const metadata = {
  title: 'Join a group',
  robots: { index: false, follow: false },
};

// Public samahan-invite accept page (plan §6) — mirrors /host/accept/[token].
// Pre-join, the page shows name + member COUNT only — never member
// names (plan §9 no-roster-scraping rule). The token IS the secret, so the
// lookup runs on the admin client (fetchPendingHostInvite precedent).

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
};

const TERMINAL_COPY: Record<
  'not_found' | 'revoked' | 'expired' | 'archived' | 'unreadable',
  { title: string; broke: string; survived: string; todo: string }
> = {
  // 🔌 A4-12: our read failed — the link is probably fine.
  unreadable: {
    title: 'We couldn’t check this invite just now.',
    broke: 'Our check of this invite didn’t finish.',
    survived: 'Your link is probably fine.',
    todo: 'Give it a moment and try again.',
  },
  not_found: {
    title: 'This invite link doesn’t work.',
    broke: 'An organizer may have replaced it, or the link was copied only in part.',
    survived: 'The group itself is unchanged.',
    todo: 'Ask an organizer for a fresh link.',
  },
  revoked: {
    title: 'This invite link was turned off.',
    broke: 'An organizer turned this link off.',
    survived: 'The group itself is unchanged.',
    todo: 'Ask an organizer for a fresh link.',
  },
  expired: {
    title: 'This invite link has expired.',
    broke: 'Invite links stop working after a while.',
    survived: 'The group itself is unchanged.',
    todo: 'Ask an organizer for a fresh link.',
  },
  archived: {
    title: 'This group has been archived.',
    broke: 'The group no longer takes new members.',
    survived: 'Members who already joined keep what they shared.',
    todo: 'Ask an organizer if there is a new group.',
  },
};

export default async function SamahanJoinPage({ params, searchParams }: Props) {
  const { token } = await params;
  const search = await searchParams;

  const admin = createAdminClient();
  const resolution = await fetchPendingCommunityInvite(admin, token);

  if (resolution.status !== 'ok') {
    const copy = TERMINAL_COPY[resolution.status];
    return (
      <LinkNotActive
        title={copy.title}
        broke={copy.broke}
        survived={copy.survived}
        todo={copy.todo}
        action={
          resolution.status === 'unreadable' ? (
            <ActionButton tone="brand" main icon={<RotateCcw aria-hidden strokeWidth={1.9} />} label="Try again" href={`/samahan/join/${encodeURIComponent(token)}`} />
          ) : (
            <ActionButton tone="neutral" icon={<Home aria-hidden strokeWidth={1.9} />} label="Go home" href="/" />
          )
        }
      />
    );
  }

  const invite = resolution.invite;
  const supabase = await createClient();
  const user = await getCurrentUser();

  // Signed-out → show the community card + sign-in/sign-up round trip
  // (acceptHostInvite ?next= pattern).
  if (!user) {
    const nextUrl = `/samahan/join/${token}`;
    return (
      <InviteDoor invite={invite} sub="Sign in or create a free account to join.">
        <DoorActions>
          <Link href={`/signup?next=${encodeURIComponent(nextUrl)}`} className={actionButtonClass('brand', { main: true, extra: '!h-11' })}>
            Create account
          </Link>
          <Link href={`/login?next=${encodeURIComponent(nextUrl)}`} className={actionButtonClass('neutral', { extra: '!h-11' })}>
            Sign in
          </Link>
        </DoorActions>
      </InviteDoor>
    );
  }

  if (search.error) {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <ShieldAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Something went wrong
          </>
        }
        title="We couldn’t complete that just now."
        // A4-14 (SW-RAWDB): fixed words; nothing from the address bar is printed.
        sub="Nothing was changed. Try again, or ask an organizer for a fresh link."
      >
        <Link href={`/samahan/join/${token}`} className={actionButtonClass('brand', { main: true, extra: '!h-11' })}>
          Try again
        </Link>
        <Link href="/" className={actionButtonClass('neutral', { extra: '!h-11' })}>
          Go home
        </Link>
      </DoorShell>
    );
  }

  // Signed in — Join / No-thanks.
  return (
    <InviteDoor invite={invite}>
      <DoorActions>
        <form action={acceptCommunityInvite}>
          <SubmitButton pendingLabel="Joining…" className="button-primary w-full gap-2">
            <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Join {invite.name}
          </SubmitButton>
          <input name="token" type="hidden" value={token} />
        </form>
        <Link href="/dashboard" className={actionButtonClass('neutral', { extra: '!h-11' })}>
          No thanks
        </Link>
      </DoorActions>
    </InviteDoor>
  );
}

/**
 * The live invite door — one header for the signed-out and signed-in branches,
 * which previously rendered it twice from a local <InviteHeader>.
 *
 * 🔒 Pre-join we show the samahan's NAME and member COUNT only, never member
 * names (plan §9, no roster-scraping). That rule is why `meta` is a count.
 */
function InviteDoor({
  invite,
  sub,
  children,
}: {
  invite: { name: string; member_count: number | null };
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <DoorShell
      eyebrow={
        <>
          <HeartHandshake aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          You&rsquo;re invited
        </>
      }
      title={`Join ${invite.name}?`}
      sub={sub}
      // 🔌 A4-13: an unread count is left out, never "0 members".
      meta={invite.member_count === null ? undefined : `${formatCount(invite.member_count)} ${invite.member_count === 1 ? 'member' : 'members'}`}
    >
      {children}
    </DoorShell>
  );
}
