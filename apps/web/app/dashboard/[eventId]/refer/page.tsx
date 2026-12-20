import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { Gift, Check, Hourglass, UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getMyReferral, type ReferralRedemptionSummary } from '@/lib/referral-actions';
import { isReferralProgramEnabled } from '@/lib/platform-settings';
import { CopyButton } from '@/app/_components/copy-button';
import { ShareReferral } from './_components/share-referral';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { formatCount } from '@/lib/format-number';

export const metadata = { title: 'Refer a couple' };

type Props = { params: Promise<{ eventId: string }> };

// Each hint says only what happened. The old hints promised a perk that no page
// names (owner, Phase 8 Q47, 8 Dec 2026); lib/untrue-lines-stay-gone.test.ts holds it.
const STATUS_COPY: Record<
  ReferralRedemptionSummary['status'],
  { label: string; hint: string }
> = {
  open: {
    label: 'Signed up',
    hint: 'Waiting on their first booking',
  },
  qualified: {
    label: 'Booked their first service',
    hint: 'Their first payment went through',
  },
  rewarded: {
    label: 'Rewarded',
    hint: 'Booked their first service',
  },
};

export default async function ReferACouplePage({ params }: Props) {
  const { eventId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Master toggle: the Refer surface is only reachable while the program is on.
  if (!(await isReferralProgramEnabled())) redirect(`/dashboard/${eventId}`);

  const referral = await getMyReferral();
  // getMyReferral returns null only if unauthenticated (already redirected) or
  // a mint failure; degrade gracefully with a calm empty state.
  if (!referral) {
    return (
      <div className="space-y-4 tab:mx-auto tab:w-full tab:max-w-3xl">
        <h1 data-page-name="" className="sn-h1">Refer a couple</h1>
        <p className="text-sm text-ink/65">
          We couldn&rsquo;t load your referral link just now. Please refresh and try again.
        </p>
      </div>
    );
  }

  const { code, shareLink, redemptions, qualifiedCount, redemptionsRefused } = referral;

  return (
    <div className="space-y-6 tab:mx-auto tab:w-full tab:max-w-3xl">
      <PageMasthead
        titleNode={
          <span>
            <Gift aria-hidden className="h-6 w-6 text-terracotta" strokeWidth={1.75} />
            Refer a couple
          </span>
        }
      />

      {/* 📤 THE LINK-ONLY CARD (Phase 8 · Host 1, board `layout-qr-share-card.html`: "code box, link row, one Share button.
          No plate."). One frame instead of two hand-made boxes; Share is the one main button. */}
      <section className="sn-frame space-y-4" data-refer-card="">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-ink/70">Your referral code</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-lg font-semibold tracking-tight text-ink" data-refer-code="">
              {code}
            </span>
            <CopyButton value={code} label="Copy code" copiedLabel="Copied" />
          </div>
        </div>
        <div className="space-y-1 border-t border-ink/10 pt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-ink/70">Your share link</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="break-all text-sm text-ink/80" data-refer-link="">{shareLink}</span>
            <CopyButton value={shareLink} label="Copy link" copiedLabel="Copied" />
          </div>
        </div>
        <ShareReferral url={shareLink} title="Plan your event on Setnayan" />
      </section>

      {/* Redemption status. */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink/80">
          Couples you&rsquo;ve referred
          {redemptions.length > 0 ? (
            <span className="ml-2 text-xs font-normal text-ink/55">
              {formatCount(qualifiedCount)} of {formatCount(redemptions.length)} booked their first service
            </span>
          ) : null}
        </h2>

        {redemptionsRefused ? (
          <ReadRefusedNotice what="the couples you referred" />
        ) : redemptions.length === 0 ? (
          <div className="sn-row border-dashed flex items-start gap-3 p-4 text-sm text-ink/60">
            <UserPlus aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <p>
              No referrals yet. Share your link above — you&rsquo;ll see couples
              appear here as they sign up.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {redemptions.map((r) => {
              const copy = STATUS_COPY[r.status];
              const Icon =
                r.status === 'rewarded'
                  ? Check
                  : r.status === 'qualified'
                    ? Gift
                    : Hourglass;
              return (
                <li
                  key={r.referred_user_id}
                  className="sn-row flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      aria-hidden
                      className={
                        r.status === 'open'
                          ? 'h-4 w-4 text-ink/45'
                          : 'h-4 w-4 text-terracotta'
                      }
                      strokeWidth={1.9}
                    />
                    <div>
                      <p className="text-sm font-medium text-ink">{copy.label}</p>
                      <p className="text-xs text-ink/55">{copy.hint}</p>
                    </div>
                  </div>
                  <time
                    className="shrink-0 text-xs text-ink/45"
                    dateTime={r.created_at}
                  >
                    {new Date(r.created_at).toLocaleDateString('en-PH', {
                      timeZone: 'Asia/Manila',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
