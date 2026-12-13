import Link from 'next/link';
import { Unlink2 } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * ⭐ THE ONE CONTROL THAT MUST NOT DISAPPEAR: a host revoking their own Google account (guarded by
 * lib/live-studio-cast-retirement.test.ts). /privacy tells the public it is on the Live Watch page, and since Phase 8
 * (owner Q35, 8 Dec 2026) it is also in the control room's channel step, where Connect lives. One form, two mounts.
 */
export function YoutubeDisconnect({ eventId }: { eventId: string }) {
  return (
    <div className="space-y-sn-2" data-youtube-disconnect="">
      <form action="/api/oauth/youtube/disconnect" method="post">
        <input type="hidden" name="event_id" value={eventId} />
        <SubmitButton pendingLabel="Disconnecting…" className={actionButtonClass('neutral')}>
          <Unlink2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Disconnect YouTube
        </SubmitButton>
      </form>
      <p className="text-sn-sm text-ink/60">
        Disconnecting stops Setnayan using this channel and deletes the key we hold for it, and we ask Google to cancel
        our access. That last step is best-effort — remove Setnayan from your Google account permissions if you want to
        be certain.{' '}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
          How we handle Google data
        </Link>
        .
      </p>
    </div>
  );
}
