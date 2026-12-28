/**
 * WHAT DOES THE LAST DOOR ACTUALLY OPEN?
 *
 * Door 03 of the invite arrival (`[slug]/invite/enter/page.tsx`) hands the guest
 * into the Event Hub at `/{slug}`. That destination is CORRECT and is not in
 * question here — `lib/invite-arrival.ts` says so in as many words, and
 * `/[slug]/hub` is a different thing (the fullscreen event-DAY hub).
 *
 * 🔑 THE WORDS WERE THE FAULT. The door said "Your invitation is ready — your
 * seat, your QR and everything shared with guests are waiting on it" over a
 * button reading "Open your invitation". But the Event Hub wears a face chosen
 * by how far off the day is, and far out that face is the SAVE THE DATE:
 * `WIDGET_PHASES` puts `qr_card` in `['rsvp', 'event']` only, so in the
 * save-the-date phase the QR the door promised is gated out of the page it
 * sends them to. Owner, 2026-09-11, having walked it: *"it went back to save the
 * date"*.
 *
 * ⚠ THE TRAP THAT MAKES THIS EASY TO MIS-VERIFY. An event crosses the threshold
 * on its own, and the old copy then becomes true FOR THAT EVENT while staying
 * wrong for every couple further out — which is most of them at the moment they
 * share the link. So never spot-check this against one event, and never restate
 * the threshold: this module asks `getLifecyclePhase`, the same resolver
 * `app/[slug]/page.tsx` asks, and no number appears anywhere below.
 *
 * Pure. The profile and the venue zone are resolved by the page (the zone lookup
 * is server-only), exactly as `lib/invite-reveal.ts` does it — this is the same
 * composition, asked for a different answer.
 */
import { surfaceEnabled, type EventTypeProfile } from './event-type-profile';
import {
  getLifecyclePhase,
  isWebsitePhasesEnabled,
  manualLaunchPhase,
  type LifecyclePhase,
} from './invitation-widgets';
import { solemnAdjustedPhase } from '@/app/[slug]/_lib/event-words';
import { inviteEnterPath } from './invite-arrival';

/** The face the Event Hub will be wearing when this guest arrives on it. */
export type ArrivalDestination = 'save_the_date' | 'invitation' | 'day_of' | 'story';

/**
 * The phase → destination map, split out so it can be exercised directly.
 *
 * 🔒 `phasesEnabled` FALSE IS NOT "no phase" — it is the ordinary body, the one
 * that renders the hero, the details and the reply card together. That IS the
 * invitation, so it maps there rather than to some fifth word.
 */
export function arrivalDestination(input: {
  phasesEnabled: boolean;
  /** Already solemn-adjusted, exactly as `app/[slug]/page.tsx` computes it. */
  lifecyclePhase: LifecyclePhase;
}): ArrivalDestination {
  if (!input.phasesEnabled) return 'invitation';
  switch (input.lifecyclePhase) {
    case 'save_the_date':
      return 'save_the_date';
    case 'event':
      return 'day_of';
    case 'editorial':
      return 'story';
    case 'rsvp':
    default:
      return 'invitation';
  }
}

/**
 * IS A REPLY ASKED FOR YET? — not while this door opens the Save the Date
 * (owner 2026-10-11). The landing's reading of the one rule
 * (`replyAskedInStage`, lib/invitation-widgets.ts, which has the account):
 * `'save_the_date'` here IS "the lifecycle engine is on and the stage is the
 * Save the Date" (`arrivalDestination` above), so the two cannot differ —
 * `lib/the-reply-waits-for-the-invitation.test.ts` runs both on every input.
 */
export function replyIsAsked(destination: ArrivalDestination): boolean {
  return destination !== 'save_the_date';
}

/**
 * The same composition `app/[slug]/page.tsx` runs to pick its own face — asked
 * here so the door and the page can never disagree about which one it is.
 */
export function arrivalDestinationFor(input: {
  profile: EventTypeProfile;
  eventDate: string | null;
  /** `events.event_date_precision`. */
  datePrecision: string | null;
  eventEndDate: string | null;
  /** `eventTimezoneFromCoords(venue_latitude, venue_longitude)` — as the Event Hub page. */
  venueTz: string;
  /** `events.launch_mode` / `events.manual_phase` — the couple's pin (DAY-33).
   *  The page composes `manualLaunchPhase(…) ?? getLifecyclePhase(…)`; so does
   *  this, or a pinned site's door describes a face the page is not wearing. */
  launchMode?: string | null;
  manualPhase?: string | null;
  /** `events.std_invitation_launch_date` — the ONE date the Invitation opens (owner 2026-10-14). */
  invitationLaunchDate: string | null;
  nowMs?: number;
}): ArrivalDestination {
  const { profile } = input;
  const phasesEnabled = isWebsitePhasesEnabled() || surfaceEnabled(profile, 'website');
  return arrivalDestination({
    phasesEnabled,
    lifecyclePhase: solemnAdjustedPhase(
      (phasesEnabled ? manualLaunchPhase(input.launchMode, input.manualPhase) : null) ??
        getLifecyclePhase(input.eventDate, input.venueTz, input.eventEndDate, input.nowMs, input.invitationLaunchDate, null, input.datePrecision),
      profile.terminology.register === 'solemn',
    ),
  });
}

/**
 * What the last door says, and what its button says.
 *
 * 🔒 THE `invitation` ARM IS THE SHIPPED SENTENCE, BYTE FOR BYTE. It was never
 * wrong — it was only ever said in the wrong places. Every other arm is written
 * to what that face actually carries and no further:
 *
 *   · save_the_date — the body IS the save-the-date (site-body-plan.ts), and
 *     `qr_card` is not in phase. So no QR is claimed, and the invitation is
 *     described as still to come rather than as ready.
 *   · day_of        — `qr_card` IS in phase for 'event'.
 *   · story         — `showEditorial` replaces the body outright. It claims the
 *     story and nothing about photographs, because which widgets a couple kept
 *     is theirs to decide and this door cannot see it.
 *
 * ⚠ A guest reaches this door having just replied, so none of these may imply
 * the reply did not land — the notice above them already says that it did.
 */
export function arrivalDestinationWords(
  destination: ArrivalDestination,
): { blurb: string; cta: string } {
  switch (destination) {
    case 'save_the_date':
      return {
        blurb:
          'The day is still a way off, so what opens now is the save the date — the day to hold. Your place is kept, and the full invitation follows closer to the time.',
        cta: 'Open the save the date',
      };
    case 'day_of':
      return {
        blurb:
          'It is happening today — your seat, your QR and everything shared with guests are waiting on the page.',
        cta: 'Open the event',
      };
    case 'story':
      return {
        blurb: 'The day has been and gone, and the page has turned into the story of it.',
        cta: 'Open the story',
      };
    case 'invitation':
    default:
      return {
        blurb:
          // 🪑 No "your seat" before the day — seats open on the day itself
          // (owner 2026-09-30: "seat plan is only on the day"). `day_of` keeps it.
          'Your invitation is ready — your QR and everything shared with guests are waiting on it.',
        cta: 'Open the invitation',
      };
  }
}

/**
 * 💌 WHERE A PERSONAL LINK OPENS (owner 2026-10-19, 21:40, looking at a guest's
 * link landing on the pre-reply welcome: *"why am i at rsvp. we should be at the
 * invitation page and not here"*). This overrides the 2026-09-30 row "THE
 * PERSONAL LINK OPENS THE GUEST'S OWN LANDING PAGE" and the 2026-10-11 N04 call
 * for every face of the Event Hub that ASKS for a reply: the link opens the
 * invitation itself (`/{slug}` — their name, role, what to wear, arrive by),
 * and the invitation's own Reply button leads to the one reply page.
 *
 * 📅 KEPT — N05 (owner 2026-10-11): while the Event Hub is still the Save the
 * Date (`replyIsAsked` false), the link keeps opening the Save the Date landing,
 * which asks nothing. A destination that could not be read keeps the landing
 * too — the answer before this row, never a guess.
 *
 * `slug` must come from the DATABASE, never from input (the redeem's
 * open-redirect rule, 2026-08-06). 🛡 app/[slug]/redeem/a-personal-link-opens-the-invitation.test.ts
 */
export function personalLinkLandingPath(slug: string, destination: ArrivalDestination | null): string {
  return destination !== null && replyIsAsked(destination) ? `/${slug}` : inviteEnterPath(slug);
}
