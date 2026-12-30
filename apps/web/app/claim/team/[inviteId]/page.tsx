import type { Metadata } from 'next';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { DisplayNameField } from '@/app/signup/you/_components/display-name-field';
import { createClient } from '@/lib/supabase/server';
import { DoorActions, DoorNotice, DoorShell } from '@/app/_components/door/door-shell';
import { LinkNotActive } from '@/app/_components/door/link-not-active';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import { VENDOR_DUTY_FOR_YOU } from '@/lib/vendor-duties';
import { maskedEmail, teamInvitePath, whatTheRoleOpens } from '@/lib/team-invites';
import { inviteEndsOn, readTeamInvite } from '@/lib/team-invites.server';
import { inviteVendorTeamMember } from '@/app/vendor-dashboard/team/actions';

/**
 * /claim/team/[inviteId] — A SHOP ASKS YOU TO JOIN ITS TEAM. Yes or No, and nothing of the shop before the yes.
 *
 * It says who is asked (the masked email), the shop, the role, where, and what the role opens. Only the account that
 * holds the invited email may answer; another signed-in account is told so. The database decides (`…_invite_answer`);
 * this page only words it.
 */
export const metadata: Metadata = { title: 'Team invite', robots: { index: false, follow: false } };

type Props = { params: Promise<{ inviteId: string }>; searchParams: Promise<{ said?: string }> };

async function hasNoName(userId: string): Promise<boolean> {
  const { data, error } = await (await createClient()).from('users').select('display_name').eq('user_id', userId).maybeSingle();
  return !error && !!data && !(data.display_name as string | null)?.trim();
}

export default async function TeamInvitePage({ params, searchParams }: Props) {
  const [{ inviteId }, { said }] = await Promise.all([params, searchParams]);
  const [invite, user] = await Promise.all([readTeamInvite(inviteId), getCurrentUser()]);
  const here = teamInvitePath(inviteId);

  if (invite === 'unread') {
    return (
      <DoorShell tone="dead_end" eyebrow="Team invite" title="We couldn’t check this invite just now." sub="It is probably fine. Give it a moment and try again.">
        <Link className={actionButtonClass('brand', { main: true, extra: '!h-11' })} href={here}>
          Try again
        </Link>
      </DoorShell>
    );
  }

  const mine = !!invite && !!user && user.email?.toLowerCase() === invite.email;
  const home = <ActionButton tone="neutral" icon={<Home aria-hidden strokeWidth={1.9} />} label="Back home" href="/" />;

  if (invite && mine && invite.status === 'accepted' && (said === 'joined' || said === 'already_on_team')) {
    return (
      <DoorShell
        eyebrow="Team invite"
        title={said === 'joined' ? `You are on ${invite.shopName}’s team.` : `You were already on ${invite.shopName}’s team.`}
        sub={said === 'joined' ? `Your role is ${invite.roleLabel}.` : 'Nothing changed. Your role stays as it was.'}
      >
        <Link className={actionButtonClass('brand', { main: true, extra: '!h-11' })} href="/vendor-dashboard">
          Open the shop
        </Link>
      </DoorShell>
    );
  }
  if (invite && mine && invite.status === 'declined') {
    return (
      <DoorShell tone="dead_end" eyebrow="Team invite" title="You said no." sub={`You are not on ${invite.shopName}’s team, and they see that you said no.`}>
        {home}
      </DoorShell>
    );
  }
  if (!invite || invite.status !== 'waiting' || Date.parse(invite.expiresAt) <= Date.now()) {
    return (
      <LinkNotActive
        title="This invite is over."
        broke="It was answered, taken back, or it ended by itself."
        survived="Nobody was added to a team by opening it."
        todo="Ask the shop for a new invite if you still want to join."
        action={home}
      />
    );
  }

  const masked = maskedEmail(invite.email);
  // Somebody without a name would stand on the team, and before the clients, as an email address. A failed read asks nothing.
  const nameless = mine && user ? await hasNoName(user.id) : false;
  const facts: Array<[string, string]> = [
    ['For', masked],
    ['Shop', invite.shopName],
    ['Role', invite.roleLabel],
    ...(invite.branchLabel ? [['Where', invite.branchLabel] as [string, string]] : []),
    ...(invite.teamLabel ? [['What you do', invite.teamLabel] as [string, string]] : []),
  ];
  const notice =
    said === 'full'
      ? 'The shop has no free place for this role right now. Ask them to make room, then press Yes again.'
      : said === 'changed'
        ? 'The shop changed this invite. Read it again before you answer.'
        : said === 'unconfirmed'
          ? 'Confirm your email first. Open the email we sent you when you signed up, then come back here.'
          : said === 'failed'
            ? 'Your answer did not go through. Please try again.'
            : null;

  return (
    <DoorShell eyebrow="Team invite" title={`${invite.shopName} asks you to join their team`} sub="You join only if you say yes.">
      <div className="space-y-4" data-team-invite="">
        {notice ? <DoorNotice kind="alert">{notice}</DoorNotice> : null}
        <dl className="divide-y divide-ink/10 border-y border-ink/10">
          {facts.map(([name, value]) => (
            <div key={name} className="flex gap-4 py-2.5 text-sn-lg">
              <dt className="w-24 shrink-0 text-ink/65">{name}</dt>
              <dd className="min-w-0 flex-1 font-medium text-ink [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="text-sn-lg text-ink/75" data-team-invite-opens="">
          <p>{VENDOR_DUTY_FOR_YOU[invite.duty].line}. This role opens:</p>
          <ul className="mt-1 list-disc pl-5">
            {whatTheRoleOpens(invite.duty).map((what) => (
              <li key={what}>{what}</li>
            ))}
          </ul>
        </div>

        {mine ? (
          <>
            <p className="text-sn-base text-ink/65">If you say yes, the shop sees your name and email. The invite ends on {inviteEndsOn(invite.expiresAt)}.</p>
            <DoorActions>
              {(['yes', 'no'] as const).map((step) => (
                <StayForm key={step} door="supTeam.inviteVendorTeamMember" action={inviteVendorTeamMember}>
                  <input type="hidden" name="step" value={step} />
                  <input type="hidden" name="invite_id" value={invite.id} />
                  <input type="hidden" name="seen_duty" value={invite.duty} />
                  <input type="hidden" name="seen_branch" value={invite.branchId ?? ''} />
                  {step === 'yes' && nameless ? (
                    <div className="mb-3" data-team-invite-name="">
                      <DisplayNameField initial="" />
                    </div>
                  ) : null}
                  <SubmitButton className={actionButtonClass(step === 'yes' ? 'brand' : 'neutral', { main: step === 'yes', extra: '!h-11 w-full' })} pendingLabel={step === 'yes' ? 'Joining…' : 'Sending…'}>
                    {step === 'yes' ? 'Yes, join the team' : 'No, thank you'}
                  </SubmitButton>
                </StayForm>
              ))}
            </DoorActions>
          </>
        ) : user ? (
          <>
            <DoorNotice kind="alert">
              This invite is for {masked}. You are signed in with another account, so you can’t answer it here.
            </DoorNotice>
            <form action="/auth/accounts/add" method="post">
              <input type="hidden" name="next" value={here} />
              <SubmitButton className={actionButtonClass('brand', { main: true, extra: '!h-11 w-full' })} pendingLabel="Opening…">
                Sign in with that email
              </SubmitButton>
            </form>
          </>
        ) : (
          <>
            <p className="text-sn-base text-ink/65">
              Sign in with {masked} to answer. If you don’t want to join, you can leave this page. The invite ends on {inviteEndsOn(invite.expiresAt)}.
            </p>
            <DoorActions>
              <Link href={`/login?next=${encodeURIComponent(here)}`} className={actionButtonClass('brand', { main: true, extra: '!h-11' })}>
                Sign in
              </Link>
              <Link href={`/signup?next=${encodeURIComponent(here)}`} className={actionButtonClass('neutral', { extra: '!h-11' })}>
                Create your account
              </Link>
            </DoorActions>
          </>
        )}
      </div>
    </DoorShell>
  );
}
