/**
 * NewEventHead — the line above the event-type picker: the way back, then "New event". Split out of
 * `create-event/page.tsx` (2026-10-21) so `/dev/you-lab?door=picker` draws the same head the page does.
 *
 * 🚪 `nothingBehind` — a brand-new account's first screen after the You card (owner 2026-10-21, prototype
 * first_run_you_and_next_steps P2) has no board behind it yet, so it draws no "Back to events". SETNAYAN is
 * the account bar's top bar, above. Since the guided first login (7 Dec 2026) that same account sees the run's
 * "Step 2 of 9" line in place of the "New event" eyebrow.
 */
import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { FirstRunStepLine } from '@/app/_components/first-run-step-line';
import { FirstRunResumeStrip } from '@/app/_components/first-run-resume-strip';
import { firstRunStepNumber, WEDDING_RUN_TOTAL } from '@/lib/first-run-path';

export function NewEventHead({
  nothingBehind,
  samahan,
  pickup = false,
}: {
  nothingBehind: boolean;
  samahan: { communityId: string; name: string } | null;
  /** 🧭 A resumed sign-in landed here (`?pickup=1`): "Pick up where you left off" above the step line (§ Resume). */
  pickup?: boolean;
}) {
  return (
    <div className="mb-2 space-y-2 [[data-create-event-in-panel]_&]:hidden" data-new-event-head="">
      {/*
        🔴 `?hub=1`, NOT A BARE `/dashboard`. The board AUTO-JUMPS a couple who
        holds exactly one upcoming event straight back into that event
        (`(launcher)/page.tsx:348`) — an owner ruling that stays. So the
        routine way OUT of this page would have dumped them INSIDE their
        wedding instead of on their events board, and `?hub=1` is the only
        escape hatch that exists. This matters now because the rail's
        "+ Create event" points here (2026-08-15); before that, almost nobody
        arrived from the board.
      */}
      {/* No brand line here: this page sits under the account bar, whose top bar already draws the mark AND
          "Setnayan" at every width (2026-10-21, `front-door.css` `:has([data-account-bar])`) — a second one would
          say it twice. */}
      {nothingBehind ? null : (
        <Link
          href={samahan ? `/dashboard/samahan/${samahan.communityId}?tab=events` : '/dashboard?hub=1'}
          className="sn-chip sn-press min-h-11 w-fit"
        >
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {samahan ? `Back to ${samahan.name}` : 'Back to events'}
        </Link>
      )}
      {/* 🧭 Step 2 of the guided first login (drawing `guided_first_login_2026-12-07` § Step 2): for a brand-new
          account the run's step line replaces the "New event" eyebrow. Counted as a wedding's run until a type is
          picked (`firstRunTotal(null)`). */}
      {nothingBehind && !samahan && pickup ? <FirstRunResumeStrip where="Pick your event" /> : null}
      {nothingBehind && !samahan ? (
        <FirstRunStepLine step={firstRunStepNumber({ at: 'type' })} total={WEDDING_RUN_TOTAL} />
      ) : (
        <p className="sn-eye">
          <Sparkles aria-hidden strokeWidth={1.75} />
          New event
        </p>
      )}
    </div>
  );
}
