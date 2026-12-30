import { Clock, Lock } from 'lucide-react';
import { ReadFailedNote } from '../../../_components/set-two/read-failed';
import { InfoTip } from '@/app/_components/info-tip';
import { DAY_IS_NOT_YOURS } from '@/lib/vendor-duties';
import { MAX_PER_TYPE } from '@/lib/editorial-vendor-media';
import { PartNote } from '@/app/vendor-dashboard/_components/set-two/parts';
import { TheirEventPart } from '@/app/vendor-dashboard/_components/set-two/their-event-line';
import { EditorialMediaStudio, type ExistingMedia } from './_components/editorial-media-studio';

const ROUTE = '/vendor-dashboard/clients/[eventId]/editorial-media';

export type EditorialEligibilityView =
  | { kind: 'open'; existing: ExistingMedia[]; existingUnread: boolean; until?: string | null }
  /** The 30 days have passed: nothing new goes in; what is in stays, and the shop may still remove its own. */
  | { kind: 'closed'; existing: ExistingMedia[]; existingUnread: boolean; words: string }
  /** A seat that may not work this event's day: what the shop added, and who can change it. */
  | { kind: 'look'; existing: ExistingMedia[]; existingUnread: boolean }
  | { kind: 'almost'; disputed: boolean; opens?: string | null }
  | { kind: 'not-recommended' }
  /** 🧾 A6-54: the eligibility read was refused — said, never "Not available for this event yet". */
  | { kind: 'unread' };

/**
 * From your camera, drawn from the page's reads (the lab draws it from fixtures). Supplier pages set two, page 4: the
 * first line of the intro stays on screen, the rest moves into the ⓘ word for word; the supplier-side words say "Story"
 * (decided 2 — no route or table rename); the not-yet states are notes.
 */
export function EditorialMediaBody({
  eventId,
  eventName,
  vendorProfileId,
  view,
  backTo = null,
}: {
  eventId: string;
  /** The couple's event name as read; null when it could not be read (the line then says "Their event"). */
  eventName: string | null;
  vendorProfileId: string;
  view: EditorialEligibilityView;
  /** Event Crew come from the Hub and go back to it: the client's page is not part of their role. */
  backTo?: { href: string; label: string } | null;
}) {
  const who = eventName ?? 'this wedding';
  return (
    <TheirEventPart
      column="mx-auto w-full tab:max-w-3xl"
      mark="editorial-media"
      route={ROUTE}
      eventId={eventId}
      eventName={eventName}
      title="From your camera"
      backTo={backTo}
      end={
        <InfoTip label="" ariaLabel="About From your camera" align="end">
          They appear in a “From your suppliers” strip on the couple’s Story, credited to you. Clips loop as a seamless
          boomerang.
        </InfoTip>
      }
      intro={
        view.kind === 'closed' || view.kind === 'look' ? undefined : (
          <>
            <p>
              Add a few of your favourite shots from {who} — up to <strong>{MAX_PER_TYPE} photos</strong> and{' '}
              <strong>{MAX_PER_TYPE} short clips</strong>.
            </p>
            {view.kind === 'open' && view.until ? <p data-story-until="">{view.until}</p> : null}
          </>
        )
      }
    >
      {view.kind === 'closed' ? (
        <PartNote icon={Clock}>
          <strong className="block" data-story-closed="">{view.words}</strong>
          {view.existing.length > 0 ? 'What you added stays. You can still remove your own.' : 'You can add for 30 days after the event.'}
        </PartNote>
      ) : null}
      {view.kind === 'look' ? <PartNote icon={Lock}>{DAY_IS_NOT_YOURS}</PartNote> : null}
      {view.kind === 'open' || view.kind === 'closed' || view.kind === 'look' ? (
        <EditorialMediaStudio
          closed={view.kind !== 'open'}
          eventId={eventId}
          vendorProfileId={vendorProfileId}
          existing={view.existing}
          existingUnread={view.existingUnread}
        />
      ) : view.kind === 'almost' ? (
        <PartNote icon={Clock}>
          <strong className="block">{view.disputed ? 'On hold for this event' : 'Almost there'}</strong>
          {view.disputed
            ? `${who} reported a problem with the delivery. Once that’s sorted out, you’ll be able to add a photo or a 5-second clip to their story.`
            : view.opens ?? `Once ${who} marks your service complete, you can add a photo or a 5-second clip to their story. Mark your service complete on the event brief, then confirm with them.`}
        </PartNote>
      ) : view.kind === 'unread' ? (
        <ReadFailedNote mark="editorial-eligibility">
          We couldn&rsquo;t read whether you can add to their story right now. Nothing has changed.
        </ReadFailedNote>
      ) : (
        <PartNote icon={Lock}>
          <strong className="block">Not available for this event yet</strong>
          “From your suppliers” is open to the couple’s recommended supplier for a category. Once you’re the couple’s
          confirmed pick here, you’ll be able to add your photos and clips to their Story.
        </PartNote>
      )}
    </TheirEventPart>
  );
}
