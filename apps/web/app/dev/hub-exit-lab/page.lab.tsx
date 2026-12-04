import { notFound } from 'next/navigation';
import { HubWayOut } from '@/app/[slug]/_components/hub-way-out';
import { LeaveThisEvent } from '@/app/[slug]/_components/leave-this-event';
import { SignOutOfInvitation } from '@/app/[slug]/_components/sign-out-of-invitation';
import { MeStageLab } from '../me-lab/me-stage-lab';

/**
 * /dev/hub-exit-lab — ‹ SETNAYAN and "Leave this event" (owner-approved 3 Dec 2026; drawing
 * `event_hub_exit_and_leave_2026-12-03_fable`), drawn with the real components so each frame can be photographed Now
 * beside Proposed without a signed-in guest. Dev only (`.lab.tsx`).
 *
 *   ?frame=hub&v=now|new   — frame 1: the guest Event Hub at its cover (`/dev/maker-lab/guest`: the real guest page drawn
 *                            from fixtures — `PahinaMasthead`, the reply button, the swipe line — no database), with
 *                            the way out on top for a signed-in member (`new`). The button is `position: fixed`, so it sits
 *                            exactly where the page's own mount puts it. (`/maria-and-jose`, the sample event, works too
 *                            where the dev server reaches the database: `&live=1`.)
 *   ?frame=me&v=now|new    — frame 2: Me as a stage (`MeStageLab`) and its foot: Sign out of this invitation, then Leave
 *                            this event (`new`). Press Leave for frame 4, the confirm box. (The box's Leave is the real
 *                            action: it refuses here — the lab holds no seat — and says so.)
 *   ?frame=guest           — frame 6: Me for a guest with no account — nothing new (no way out, no Leave).
 * Frames 3 and 5 (Home, and Home after leaving) are `/dev/unihome-lab` and `/dev/unihome-lab?left=1`.
 */
export default async function HubExitLab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const q = await searchParams;
  // Frame 6 is Me for a guest with NO account: nothing new, ever — Proposed is Now.
  const proposed = q.v === 'new' && q.frame !== 'guest';
  if (q.frame === 'me' || q.frame === 'guest') {
    return (
      <>
        <MeStageLab
          dark={false}
          two={false}
          seat="Table 5"
          foot={
            <>
              <SignOutOfInvitation action="/maria-and-jose/sign-out" pill>
                Sign out of this invitation
              </SignOutOfInvitation>
              {proposed ? (
                <LeaveThisEvent eventId="00000000-0000-4000-8000-00000000lab0" called="Maria & Jose’s wedding" replyTo="Maria & Jose" tableLabel="Table 5" />
              ) : null}
            </>
          }
        />
        {proposed ? <HubWayOut /> : null}
      </>
    );
  }
  return (
    <>
      <iframe title="The sample event" src={q.live === '1' ? '/maria-and-jose' : '/dev/maker-lab/guest'} className="fixed inset-0 h-dvh w-full border-0" />
      {proposed ? <HubWayOut /> : null}
    </>
  );
}
