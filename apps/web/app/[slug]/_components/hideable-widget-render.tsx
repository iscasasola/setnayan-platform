import type { ReactNode } from 'react';
import type { EventWords } from '../_lib/event-words';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { isGuestNowTriggerEnabled } from '@/lib/guest-now-trigger';
import { guestAttireOf, guestNamePartsOf } from '@/lib/attire-rows';
import { roleWordOfGuest } from '@/lib/entourage';
import { SIMULATED_GUEST_ID } from '@/lib/simulated-guest-preview';
import type { RoleNames } from '@/lib/role-names';
import type { InvitationWidgetRow } from '@/lib/invitation-widgets';
import { renderCustomSection } from './custom-section-widget';
import { sceneFactsFor } from '../_lib/scene-facts';
import type { InviteThemeId } from '@/lib/invite-themes';
import { HubCanvasFrame } from './hub-canvas-frame';
import { sceneWidgetIsBare } from '@/lib/scene-ground';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { sceneBoundTextOf } from '@/lib/details-bound';
import { venueNowMs, type ScheduleBlockRow } from '@/lib/schedule';
import type { InvitationChapter } from '@/lib/invitation-chapters';
import { dayVenuesNow } from '@/lib/day-venue-now';
import { eventNounOf } from '../_lib/event-noun';
import type { EventRow, GuestRow } from '../_lib/types';
import { CountdownWidget } from './countdown';
import { DressCodeWidget } from './dress-code-widget';
import { dressRiteOf } from '@/lib/chinese-wedding';
import { OurLoveStoryWidget } from './our-love-story-widget';
import { OurPhotosWidget } from './our-photos-widget';
import { photosHeadingOf } from '@/lib/photos-heading';
import { PhotoMomentsWidget } from './photo-moments-widget';
import { ScheduleWidget } from './schedule-widget';
import { SpecialMessageWidget } from './special-message-widget';
import { TierComparisonWidget } from './tier-comparison-widget';
import { VenueWidget } from './venue-widget';
import { VENUE_ROLE_LABEL } from '@/lib/event-venues';
import { WhatToBringWidget } from './what-to-bring-widget';
import { YourPhotosWidget } from './your-photos-widget';
import { sceneCardClass } from '@/lib/scene-card-look';
import type { MarchPlace } from '@/lib/march-place';
import type { HubStage } from '@/lib/hub-canvas';
import { sceneStyleOfRow, paletteLookOfRow, dosLookOfRow, venueMapOfRow, sceneHasEntranceOfRow } from '@/lib/scene-style-of-row';
import { loveStoryPartners } from '@/lib/love-story-moments';
import type { ArtKitView } from '@/lib/art-kits';
import { KitSlot } from './kit-piece';
import { DetailsBigDate, DetailsCard } from './event-details-styles';
import { ProgramUnreadableLine } from './program-unreadable-line';

/**
 * Dispatch on widget_type to render the right widget. Owns the per-widget
 * conditional skips (Countdown hides itself when event has no date;
 * Schedule hides when no public blocks AND not live, etc.) so the
 * call-site stays a clean .map() over the editor's display_order.
 *
 * Widgets that are show/hide-only (no field-level config) get their
 * content from existing events.* columns or from the guest record. The
 * widget editor's job is the layer ABOVE this — which widgets render
 * + in what order — NOT the per-widget content (which lives in
 * sibling editors at /website/photo-moments, etc.).
 */
type HideableWidgetProps = {
  widget: InvitationWidgetRow;
  /** A GUEST's view (not the Maker canvas): empty sections are left out rather
   *  than printed as "coming soon" (owner 2026-09-26). Default false = today. */
  guestView?: boolean;
  event: EventRow;
  /** The couple's words for roles (`events.role_names`, owner 2026-09-30), read once by the body. */
  roleNames?: RoleNames;
  /** The event type's own words, resolved ONCE by the body and threaded here
   *  rather than re-resolved per widget. */
  words: EventWords;
  guest: GuestRow;
  /** Null on an event type without sides — no side is rendered at all. */
  sideLabel: string | null;
  scheduleBlocks: ScheduleBlockRow[];
  /** The program read FAILED (`readPublicSchedule`): the schedule says so instead of drawing nothing. */
  scheduleUnreadable?: boolean;
  /**
   * ✉ The invitation's chapters (plan §11c, Step 5) — Details › Schedule lists them, each with its time and venue or
   * "Venue TBA", and only the moments inside them marked Visible to guests. `null`/empty = the public moments as before.
   * The identified guest's tree only: the anonymous tree (`public-hideable-widget.tsx`) is not a guest's invitation.
   */
  invitationChapters?: readonly InvitationChapter[] | null;
  isLive: boolean;
  /** RSVP-season "Estimated program" label on the schedule widget (owner
   *  directive 2026-07-23, NEXT_PUBLIC_GUEST_NOW_TRIGGER-gated upstream). */
  scheduleEstimated?: boolean;
  isLimitedPlusOne: boolean;
  ourPhotoUrls: string[];
  /** ref → presigned URL for section backgrounds, resolved once by SiteBody. */
  canvasMediaUrls?: Readonly<Record<string, string>>;
  /** The live theme, so a scene's text follows its own background (free). */
  hubTheme?: InviteThemeId;
  /**
   * 🕯 THE LOOK'S ART KIT, already decided (`artKitShows`, `lib/art-kits.ts`) — the countdown card's narra posts.
   * Null/absent → nothing drawn, the card byte for byte as before.
   */
  artKit?: ArtKitView | null;
  /**
   * 🎞 The couple's own Maker canvas (`isMakerCanvas`, a VERIFIED host): their
   * scene clip plays (`sceneGround`'s `ownClipPlays`). Never set for a guest —
   * absent = the SEC-6 gate, and a guest sees the clip's still.
   */
  ownClipPlays?: boolean;
  /** The guest's own photos ("Memories of you") are drawn on this page, and the day is over. */
  photosHere?: boolean;
  /** The guest's invitation is linked to their account — only then may the
   *  "plan your own" pitch show (lib/guest-one-path.ts `hostPitchShows`). */
  hostPitch?: boolean;
  /** 🚶 Where this keyed guest walks in the march (`lib/march-place.ts`), or null. */
  marchPlace?: MarchPlace | null;
  /**
   * 👗 THE DRESS CODE AS EVERY ROLE — only for the couple / their hosts reading their own Event Hub (they set the
   * roles). Owner 2026-10-19 (DECISION_LOG "DRESS WITH US SHOWS ONLY THE GUEST'S OWN ROLE"): every other reader —
   * a listed guest, a plain guest — sees only their own card and the Do's & Don'ts, Details included. (Amends
   * 2026-09-30, when Details drew every role once the Welcome carried the guest's own look.)
   */
  dressCodeEveryRole?: boolean;
  /** 🎨 The stage this page draws — the scene's style (`canvas.style`) is
   *  resolved for it. Absent → every widget keeps its shipped look. */
  stage?: HubStage | null;
  /** 🔜 The countdown card's foot line (`CountdownWidget` `foot`) — the guest's Save the Date hands in what comes next. */
  countdownFoot?: ReactNode;
};

/**
 * THE WIDGET ITSELF — unchanged, and deliberately still the whole dispatcher.
 * `HideableWidgetRender` below is a thin wrapper that puts the couple's own
 * arrangement around whatever this returns.
 */
function HideableWidgetBody({
  widget,
  event,
  guest,
  sideLabel,
  scheduleBlocks,
  scheduleUnreadable = false,
  invitationChapters = null,
  isLive,
  scheduleEstimated = false,
  isLimitedPlusOne,
  ourPhotoUrls,
  words,
  canvasMediaUrls,
  ownClipPlays = false,
  photosHere = false,
  hostPitch = false,
  guestView = false,
  marchPlace = null,
  roleNames = {},
  dressCodeEveryRole = false,
  stage = null,
  artKit = null,
  countdownFoot = null,
}: HideableWidgetProps) {
  // The is_always_on widgets render in fixed positions in the parent
  // function. This dispatcher only renders hideable widgets; receiving
  // an always-on widget here is a defensive no-op (would only happen
  // via a DB-side row that bypassed the editor's is_always_on flag).
  if (widget.is_always_on) return null;
  /* 🖼 The scene background owns the box — the widget then draws no card of
     its own (owner 2026-09-27, "no background means no box"). */
  const bare = sceneWidgetIsBare(widget, canvasMediaUrls, { ownClipPlays });
  /* 🎨 The style this scene is drawn in on this stage (owner 2026-09-29) —
     null draws the shipped look. */
  const sceneStyle = sceneStyleOfRow(widget, stage, event.event_type);

  /* 👪 "Your role" in Event details names a parent per person too — the one resolver the Me page and the entourage read
     (`roleWordOfGuest` → `kinWordOfReader`: gender → title → attire), so the groom's "Atty. (Woman)" mother reads "Mother of the Groom"
     here as on Me (owner 2026-10-19), never "Parents of the Groom". */
  const yourRole = roleWordOfGuest(guest, roleNames);

  switch (widget.widget_type) {
    case 'event_details':
      if (sceneStyle === 'big-date' || sceneStyle === 'card') {
        // The same facts as the list below — the date, each place, and the
        // guest's own role and side, kept as the line under them.
        const places = event.venues?.length
          ? event.venues
          : event.venue_name || event.venue_address
            ? [{ role: 'both' as const, name: event.venue_name ?? null, address: event.venue_address ?? null, latitude: null, longitude: null }]
            : [];
        // The list's own two labels, "Your role" and "Side", kept word for word.
        const footnote = [
          yourRole ? `Your role: ${yourRole}` : null,
          sideLabel ? `Side: ${sideLabel}` : null,
        ].filter(Boolean).join(' · ');
        const Styled = sceneStyle === 'card' ? DetailsCard : DetailsBigDate;
        return (
          <Styled
            dateIso={knownEventDay(event.event_date, event.event_date_precision)}
            dateLabel={eventDateWords(event.event_date, event.event_date_precision) || null}
            places={places}
            footnote={footnote || null}
          />
        );
      }
      return (
        <section data-scene-card={bare ? 'bare' : 'own'} className={sceneCardClass('card', bare)}>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink/70">
            Event details
          </p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Detail label="Date" value={eventDateWords(event.event_date, event.event_date_precision) || 'To be confirmed'} />
            {/* 🏛💒 One row per venue — "Ceremony" / "Reception" — when the page
                loaded them (lib/event-venues.ts, withheld with the event). */}
            {event.venues?.length ? (
              event.venues.map((v) => (
                <Detail
                  key={v.role}
                  label={VENUE_ROLE_LABEL[v.role]}
                  value={[v.name, v.address].filter(Boolean).join(' · ') || '—'}
                  className="sm:col-span-2"
                />
              ))
            ) : (
              <>
                <Detail label="Venue" value={event.venue_name ?? '—'} />
                {event.venue_address ? (
                  <Detail label="Address" value={event.venue_address} className="sm:col-span-2" />
                ) : null}
              </>
            )}
            <Detail label="Your role" value={yourRole} />
            {sideLabel ? <Detail label="Side" value={sideLabel} /> : null}
          </dl>
        </section>
      );

    case 'countdown':
      // Per-widget skip: no event date → no countdown. The widget row
      // is still "visible" in the editor; the renderer just skips when
      // the data isn't available yet. A solemn event (the funeral) skips
      // it unconditionally — the widget also guards itself client-side,
      // but this server gate holds even outside the words provider.
      return knownEventDay(event.event_date, event.event_date_precision) && !words.solemn ? (
        <CountdownWidget
          targetIso={event.event_date!}
          timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
          bare={bare}
          sceneStyle={sceneStyle}
          kit={artKit ? <KitSlot kit={artKit} slot="countdown" /> : null}
          foot={countdownFoot}
        />
      ) : null;

    case 'schedule':
      // Per-widget skip: when live, the schedule is already pinned at
      // the top of the article (Task #13 day-of-mode safety belt).
      // Don't render the same blocks twice. When NOT live, render the
      // standard widget only when there are public blocks to show.
      // (The tea-ceremony card is rendered once in the identified-guest
      // article body — NOT here too, or a Chinese event with visible
      // schedule blocks would show the card twice.)
      //
      // NOT `compact` (owner, 2026-09-26: "event schedule on the event hub
      // should not be see other schedule it will extend as needed"). The
      // Event Hub shows every moment; the truncate-to-3 + "All N moments"
      // toggle stays available in `ScheduleWidget` for surfaces that still
      // want it, this one just no longer asks for it.
      // 📋 A failed program read says so on Details › Schedule (#8907 review 2) — never "nothing planned".
      if (!isLive && scheduleUnreadable) return <ProgramUnreadableLine />;
      return !isLive && (scheduleBlocks.length > 0 || (invitationChapters?.length ?? 0) > 0) ? (
        <ScheduleWidget
          blocks={scheduleBlocks}
          chapters={invitationChapters}
          eventTz={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
          nowTrigger={isGuestNowTriggerEnabled()}
          estimated={scheduleEstimated}
          eventType={event.event_type}
          sceneStyle={sceneStyle}
        />
      ) : null;

    case 'venue_map': {
      /* 🗺 On the day the scene points at ONE place — where things are
         happening now (owner 2026-10-01, `lib/day-venue-now.ts`); before the
         day it shows every venue, as it always has. */
      const venueEvent = isLive
        ? {
            ...event,
            venues: dayVenuesNow({
              venues: event.venues,
              blocks: scheduleBlocks,
              nowMs: venueNowMs(eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)),
            }),
          }
        : event;
      return <VenueWidget event={venueEvent} sceneStyle={sceneStyle} map={venueMapOfRow(widget)} blocks={scheduleBlocks} />;
    }

    case 'dress_code':
      /* 👗 WHO IS ASKING (owner 2026-09-28): a guest is answered for their own
         role; the Maker canvas is GENERAL. `guestView` is false only there
         (`site-body.tsx` passes `!isMakerCanvas`), where `guest` is the HOST
         editing the hub — answering for the groom's own row showed the couple
         "You are in the entourage · #FAF7F2" instead of the dress code their
         guests will read. So the role is withheld on the canvas, not passed.
         👗 Owner 2026-10-19: a guest's page shows ONLY their own card (`readerOnly`); the couple and their hosts on
         their own Event Hub (`dressCodeEveryRole`) and the canvas still see every role. */
      return <DressCodeWidget words={words} config={event.dress_code_config ?? null} ceremonyType={dressRiteOf(event)} genderSeparation={(event as { gender_separation?: string | null }).gender_separation ?? null} guestRole={guestView && !dressCodeEveryRole ? (guest?.role ?? null) : null} guestAttire={guestView && !dressCodeEveryRole && guest ? guestAttireOf(guest) : null} guestNameParts={guestView && !dressCodeEveryRole && guest ? guestNamePartsOf(guest) : null} march={guestView && !dressCodeEveryRole ? marchPlace : null} readerOnly={guestView && !dressCodeEveryRole} rolePalette={event.role_palette} roleNames={roleNames} hideWhenEmpty={guestView} sceneStyle={sceneStyle} paletteLook={paletteLookOfRow(widget)} dosLook={dosLookOfRow(widget)} makerSample={!guestView} />;

    case 'photo_moments':
      return <PhotoMomentsWidget words={words} config={event.photo_moments_config} hideWhenEmpty={guestView} bare={bare} sceneStyle={sceneStyle} />;

    case 'your_photos':
      // The day after, their photos stand on this page, and later "See your photos" does: this box would be a second door.
      if (guestView && photosHere) return null;
      return (
        <YourPhotosWidget words={words}
          limited={isLimitedPlusOne}
          over={guestView && stage === 'editorial'}
          eventId={event.event_id}
          eventPublicId={event.public_id}
          eventNoun={eventNounOf(event)}
          hostPitch={hostPitch}
        />
      );

    case 'special_message':
      // 🔗 Bound to Details — this scene's own version where the couple chose
      // "Just this scene", else Details' message (`lib/details-bound.ts`).
      return <SpecialMessageWidget text={sceneBoundTextOf('message', widget.config_json, event.special_message).text} sceneStyle={sceneStyle} signedBy={event.display_name} />;

    case 'what_to_bring':
      return <WhatToBringWidget text={event.what_to_bring ?? null} sceneStyle={sceneStyle} />;

    case 'our_photos':
      return <OurPhotosWidget urls={ourPhotoUrls} sceneStyle={sceneStyle} heading={photosHeadingOf(widget.config_json)} />;

    // The couple's own sections. One case for all six: the words live in the
    // row's own `config_json`, so the slot number is only which SEAT it takes
    // in the order, never what it says. An empty one renders null.
    case 'custom_1':
    case 'custom_2':
    case 'custom_3':
    case 'custom_4':
    case 'custom_5':
    case 'custom_6':
      // 🎬 A scene from one of the 25 templates, or the plain words it always was.
      return renderCustomSection({
        config: widget.config_json,
        mediaUrls: canvasMediaUrls,
        facts: sceneFactsFor(event, { solemn: words.solemn }),
        ownClipPlays,
        clipStillRef: siteMediaServeRef(event.landing_page_hero_image_url),
        /* 🖼 `ownClipPlays` IS the Maker's canvas (`site-body.tsx` passes `isMakerCanvas`): its picture slots are drawn
           in place there, tappable (owner 2026-10-18). A guest never gets them. */
        makerSlots: ownClipPlays,
      });

    case 'our_love_story':
      /* 🗣 The partners' names, in the order the Maker's "Added by" gives them — voice a is the first (owner 2026-10-17). */
      return (
        <OurLoveStoryWidget
          config={event.love_story}
          mediaUrls={canvasMediaUrls}
          sceneStyle={sceneStyle}
          partners={loveStoryPartners(event.display_name, event.event_type)}
          entrance={sceneHasEntranceOfRow(widget)}
        />
      );

    case 'tier_comparison':
      return (
        <TierComparisonWidget
          limited={isLimitedPlusOne}
          eventNoun={eventNounOf(event)}
          words={words}
          bare={bare}
        />
      );

    // Always-on widgets (hero, greeting, qr_card, rsvp) are not reachable
    // here — they render in fixed positions in the parent function. The
    // `widget.is_always_on` guard above also short-circuits these. Any
    // future widget_type added to the catalog needs a branch here OR a
    // dedicated fixed-position render in the parent.
    case 'hero':
    case 'greeting':
    case 'qr_card':
    case 'rsvp':
      return null;
  }
}

function Detail({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="font-mono text-xs uppercase tracking-[0.15em] text-ink/70">
        {label}
      </dt>
      <dd className="mt-0.5 text-base text-ink">{value}</dd>
    </div>
  );
}

/**
 * 🎨 The couple's arrangement goes around whatever the dispatcher returned.
 * The frame itself — and the reason it is a shared file rather than a helper
 * here — lives in `hub-canvas-frame.tsx`.
 */
export function HideableWidgetRender(props: HideableWidgetProps) {
  /* 🎭 THE DRESS CODE READS THE SAMPLE GUEST AS A GUEST (See as ▾ · Role ▾, owner 2026-10-17): on the Maker canvas
     `guestView` is false because `guest` is the HOST editing the hub — but when the canvas is drawn for the fabricated
     seat-holder (id `SIMULATED_GUEST_ID`, which matches no row), `guest` is no host, and the scene is read exactly as
     that role's guest reads it. */
  const sampleReads = props.widget.widget_type === 'dress_code' && props.guest?.guest_id === SIMULATED_GUEST_ID;
  return <HubCanvasFrame widget={props.widget} mediaUrls={props.canvasMediaUrls} hubTheme={props.hubTheme} ownClipPlays={props.ownClipPlays}>{HideableWidgetBody(sampleReads ? { ...props, guestView: true } : props)}</HubCanvasFrame>;
}
