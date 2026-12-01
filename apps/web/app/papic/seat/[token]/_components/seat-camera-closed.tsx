import Link from 'next/link';
import { Camera } from 'lucide-react';
import { TOPIC_ICON } from '@/lib/topic-icons';
import { DoorShell } from '@/app/_components/door/door-shell';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * 📷 A seat camera that is not open now — drawn INSTEAD of the shutter (live fault 1 Dec 2026: a camera that will
 * refuse every shot says so before the first one). The words come from `seatGateWords` (lib/papic-guest-gate-words.ts);
 * the one way on is the Event Hub (a forward door: the map gives a token page no back). Shared by the seat page and the camera lab.
 */
const HubIcon = TOPIC_ICON.hub;

export function SeatCameraClosed({ words, hubSlug }: { words: { title: string; sub: string }; hubSlug: string | null }) {
  return (
    <DoorShell
      tone="dead_end"
      eyebrow={
        <>
          <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Papic camera
        </>
      }
      title={words.title}
      sub={words.sub}
    >
      {hubSlug ? (
        <Link href={`/${hubSlug}`} data-seat-gate-hub="" className={actionButtonClass('neutral')}>
          <HubIcon aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Open the Event Hub
        </Link>
      ) : null}
    </DoorShell>
  );
}
