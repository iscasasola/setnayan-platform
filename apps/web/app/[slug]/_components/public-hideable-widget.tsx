import type { EventWords } from '../_lib/event-words';
import type { RoleNames } from '@/lib/role-names';
import { dressRiteOf, isChineseWedding } from '@/lib/chinese-wedding';
import { hubSetupApplies } from '@/lib/hub-setup-locks';
import { knownEventDay } from '@/lib/event-date-words';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { isGuestNowTriggerEnabled } from '@/lib/guest-now-trigger';
import type { InvitationWidgetRow } from '@/lib/invitation-widgets';
import { renderCustomSection } from './custom-section-widget';
import { sceneFactsFor } from '../_lib/scene-facts';
import type { InviteThemeId } from '@/lib/invite-themes';
import { MakerEmptyScene, makerOwnSlots, makerWordsLook } from './maker-empty-scene';
import { HubCanvasFrame } from './hub-canvas-frame';
import { sceneWidgetIsBare } from '@/lib/scene-ground';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { sceneBoundTextOf } from '@/lib/details-bound';
import { venueNowMs, type ScheduleBlockRow } from '@/lib/schedule';
import { dayVenuesNow } from '@/lib/day-venue-now';
import { eventNounOf } from '../_lib/event-noun';
import type { EventRow } from '../_lib/types';
import { CountdownWidget } from './countdown';
import { DressCodeWidget } from './dress-code-widget';
import { OurLoveStoryWidget } from './our-love-story-widget';
import { OurPhotosWidget } from './our-photos-widget';
import { photosHeadingOf } from '@/lib/photos-heading';
import { PhotoMomentsWidget } from './photo-moments-widget';
import { ScheduleWidget } from './schedule-widget';
import { SpecialMessageWidget } from './special-message-widget';
import { TeaCeremonyCard } from './tea-ceremony-card';
import { TierComparisonWidget } from './tier-comparison-widget';
import { VenueWidget } from './venue-widget';
import { WhatToBringWidget } from './what-to-bring-widget';
import type { HubStage } from '@/lib/hub-canvas';
import { sceneStyleOfRow, paletteLookOfRow, dosLookOfRow, venueMapOfRow, sceneHasEntranceOfRow } from '@/lib/scene-style-of-row';
import { loveStoryPartners } from '@/lib/love-story-moments';
import type { ArtKitView } from '@/lib/art-kits';
import { KitSlot } from './kit-piece';
import { ProgramUnreadableLine } from './program-unreadable-line';

/**
 * Per-widget renderer for the anonymous public landing path. Mirrors the
 * `HideableWidgetRender` dispatcher used by InvitationSite but only
 * handles the 6 widget types that don't need a guest object. The 4
 * always-on widgets (hero · greeting · qr_card · rsvp) plus the 2
 * guest-personalized hideable widgets (event_details · your_photos)
 * fall through to `null` because they require a guest session to be
 * meaningful.
 */
type PublicHideableWidgetProps = {
  widget: InvitationWidgetRow;
  /** A GUEST's / stranger's view (not the Maker canvas): empty sections are left
   *  out rather than printed as "coming soon" (owner 2026-09-26). Default false. */
  guestView?: boolean;
  /**
   * 🧩 The Maker's canvas only: this scene is EMPTY, so draw its placeholder
   * (`MakerEmptyScene`) instead of nothing (owner 2026-09-27). Never set for a
   * guest — `site-body.tsx` derives it from `isMakerCanvas`.
   */
  makerEmpty?: boolean;
  event: EventRow;
  /** The couple's words for roles (`events.role_names`, owner 2026-09-30), read once by the body. */
  roleNames?: RoleNames;
  /** The event type's own words, resolved ONCE by the body and threaded here
   *  rather than re-resolved per widget. */
  words: EventWords;
  scheduleBlocks: ScheduleBlockRow[];
  /** The program read FAILED (`readPublicSchedule`): the schedule says so instead of drawing nothing. */
  scheduleUnreadable?: boolean;
  isLive: boolean;
  /** RSVP-season "Estimated program" label on the schedule widget (owner
   *  directive 2026-07-23, NEXT_PUBLIC_GUEST_NOW_TRIGGER-gated upstream). */
  scheduleEstimated?: boolean;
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
  /** 🎨 The stage this page draws — the scene's style (`canvas.style`) is
   *  resolved for it. Absent → every widget keeps its shipped look. */
  stage?: HubStage | null;
  /**
   * 👗 The couple / their hosts reading their own Event Hub: the dress code keeps every role (they set them). Every
   * other reader of this path — a visitor not on the list — sees the Guests card and the Do's & Don'ts only (owner
   * 2026-10-19, DECISION_LOG "DRESS WITH US SHOWS ONLY THE GUEST'S OWN ROLE").
   */
  dressCodeEveryRole?: boolean;
};

/**
 * 🎨 THE ANONYMOUS PATH GETS THE COUPLE'S ARRANGEMENT TOO.
 *
 * 🔴 It did not, for one commit. The canvas frame was written inside the OTHER
 * dispatcher (`HideableWidgetRender`, the guest path), so a couple who arranged
 * their page saw it and a stranger following their link saw it unarranged —
 * with nothing red anywhere and no way to tell from the dashboard. One frame,
 * both doors; the reasoning lives in `hub-canvas-frame.tsx`.
 */
export function PublicHideableWidget(props: PublicHideableWidgetProps) {
  return (
    <HubCanvasFrame widget={props.widget} mediaUrls={props.canvasMediaUrls} hubTheme={props.hubTheme} ownClipPlays={props.ownClipPlays}>
      {props.makerEmpty ? (
        <MakerEmptyScene
          type={props.widget.widget_type}
          look={makerWordsLook(props.widget.widget_type, props.widget.config_json)}
          ownSlots={makerOwnSlots(props.widget.widget_type, props.widget.config_json)}
          setupLocks={hubSetupApplies(props.event.event_type)}
          styleId={sceneStyleOfRow(props.widget, props.stage ?? null, props.event.event_type)}
        />
      ) : (
        PublicHideableWidgetBody(props)
      )}
    </HubCanvasFrame>
  );
}

function PublicHideableWidgetBody({
  words,
  widget,
  event,
  roleNames = {},
  scheduleBlocks,
  scheduleUnreadable = false,
  scheduleEstimated = false,
  isLive,
  ourPhotoUrls,
  canvasMediaUrls,
  ownClipPlays = false,
  guestView = false,
  stage = null,
  artKit = null,
  dressCodeEveryRole = false,
}: PublicHideableWidgetProps) {
  /* 🖼 The scene background owns the box — the widget then draws no card of
     its own (owner 2026-09-27, "no background means no box"). */
  const bare = sceneWidgetIsBare(widget, canvasMediaUrls, { ownClipPlays });
  /* 🎨 The style this scene is drawn in on this stage — null draws the shipped look. */
  const sceneStyle = sceneStyleOfRow(widget, stage, event.event_type);
  switch (widget.widget_type) {
    case 'countdown':
      // Match InvitationSite's per-widget skip — no event date, no
      // countdown. The widget row stays "visible" in the editor; the
      // renderer just skips when the data isn't available. A solemn event
      // (the funeral) skips it unconditionally — the widget also guards
      // itself client-side, but this server gate holds even outside the
      // words provider.
      return knownEventDay(event.event_date, event.event_date_precision) && !words.solemn ? (
        <CountdownWidget
          targetIso={event.event_date!}
          timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
          bare={bare}
          sceneStyle={sceneStyle}
          kit={artKit ? <KitSlot kit={artKit} slot="countdown" /> : null}
        />
      ) : null;

    case 'schedule':
      // NOT `compact` (owner, 2026-09-26: "event schedule on the event hub
      // should not be see other schedule it will extend as needed"). Same
      // change as the identified-guest tree in hideable-widget-render.tsx —
      // both trees must agree or an anonymous visitor sees a truncated
      // programme while a signed-in guest sees the full one.
      // 🗓 AND IT SHOWS ON THE DAY TOO (owner 2026-09-27, "YES TO ALL" (2): *the
      // day-of schedule (times, program) is GENERAL info visible without a
      // key*). The `!isLive` skip that stood here assumed a pinned schedule at
      // the top of the anonymous page — there is none for a visitor without a
      // key, so on the one day the programme matters most it vanished for them.
      // 📋 A failed program read says so, here too (#8907 review 2) — never the silence of "nothing planned".
      if (scheduleUnreadable) return <ProgramUnreadableLine />;
      return scheduleBlocks.length > 0 ? (
        <>
          <ScheduleWidget
            blocks={scheduleBlocks}
            eventTz={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
            nowTrigger={isGuestNowTriggerEnabled()}
            estimated={scheduleEstimated}
            eventType={event.event_type}
            sceneStyle={sceneStyle}
          />
          {isChineseWedding(event) ? <TeaCeremonyCard event={event} /> : null}
        </>
      ) : null;

    case 'venue_map': {
      /* 🗺 On the day: ONE place, where things are happening now (owner
         2026-10-01, `lib/day-venue-now.ts`) — the same rule as the guest's. */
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
      /* 🎨 The stranger's door reads the Mood Board too (owner 2026-09-28: "if
         in general, show our theme and the palettes of each role"). No role —
         nobody is identified here — so this is always the general view.
         `role_palette` is already on this row: `loadEventShell` selects it
         with the admin client, the same read the page's theme colours use. */
      return <DressCodeWidget words={words} config={event.dress_code_config ?? null} ceremonyType={dressRiteOf(event)} genderSeparation={(event as { gender_separation?: string | null }).gender_separation ?? null} readerOnly={guestView && !dressCodeEveryRole} rolePalette={event.role_palette} roleNames={roleNames} hideWhenEmpty={guestView} sceneStyle={sceneStyle} paletteLook={paletteLookOfRow(widget)} dosLook={dosLookOfRow(widget)} makerSample={!guestView} />;

    case 'photo_moments':
      return <PhotoMomentsWidget words={words} config={event.photo_moments_config} hideWhenEmpty={guestView} bare={bare} sceneStyle={sceneStyle} />;

    case 'special_message':
      // 🔗 Bound to Details — this scene's own version where the couple chose
      // "Just this scene", else Details' message (`lib/details-bound.ts`).
      return <SpecialMessageWidget text={sceneBoundTextOf('message', widget.config_json, event.special_message).text} sceneStyle={sceneStyle} signedBy={event.display_name} />;

    case 'what_to_bring':
      return <WhatToBringWidget text={event.what_to_bring ?? null} sceneStyle={sceneStyle} />;

    case 'our_photos':
      // Couple-curated gallery (Increment A.4) — event-level, no PII, so it
      // renders on the anonymous path too. Resolved display URLs threaded in.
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
      // limited=false on the anonymous path — anonymous visitors are
      // never a "limited +1" by definition.
      return (
        <TierComparisonWidget
          limited={false}
          eventNoun={eventNounOf(event)}
          words={words}
          bare={bare}
        />
      );

    // Always-on + guest-personalized types are intentionally skipped
    // on the anonymous path. event_details needs guest.role + side;
    // your_photos needs the guest's tagged photos. Any future widget
    // type added to the catalog needs an explicit case here OR a
    // dedicated InvitationSite-only render.
    case 'hero':
    case 'greeting':
    case 'qr_card':
    case 'rsvp':
    case 'event_details':
    case 'your_photos':
      return null;
  }
}
