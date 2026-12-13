import { Timer } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { actionButtonClass } from '@/components/action-button-class';
import { formatCount } from '@/lib/format-number';
import { countdownVideoHref } from '@/lib/memories-keepsakes';
import { COUNTDOWN_PHOTOS_ASKED, COUNTDOWN_SECONDS } from '@/lib/countdown-video';

/**
 * ⏳ THE COUNTDOWN VIDEO'S CARD IN THE KEEPSAKE SHEET (owner, planning session 7 Dec 2026) — the sheet's one line + ⓘ and
 * one main button, the same shape every keepsake card wears in `seat="sheet"` (2026-11-20, "memories approved").
 *
 * It reads nothing: the page it opens answers every state (the Event Ultra lock with its price, "opens on …", open,
 * ended), so the card can never promise what the page then refuses.
 */
export function CountdownDoorCard({ eventId }: { eventId: string }) {
  return (
    <div className="flex flex-col gap-3" data-countdown-door-card="">
      <InfoTip labelAs="p" label={`${formatCount(COUNTDOWN_SECONDS / 60)} minutes of your photos, before your entrance`} labelClassName="text-sn-lg text-ink/70" align="start">
        A photo countdown for the venue screen: {formatCount(COUNTDOWN_PHOTOS_ASKED)} photos, a big clock, then your names. With Event Ultra, it opens a
        month before your date.
      </InfoTip>
      <a href={countdownVideoHref(eventId)} className={actionButtonClass('brand', { main: true, extra: 'h-12 w-full text-sn-lg' })}>
        <Timer aria-hidden className="h-4 w-4" strokeWidth={2} />
        Open the countdown video
      </a>
    </div>
  );
}
