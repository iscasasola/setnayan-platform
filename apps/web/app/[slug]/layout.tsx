import '@/app/_base-styles/full';
// 🎨 The Event Hub themes' page blocks (the 23 Nov redraw) — a theme is worn on the guest Event Hub.
import '@/app/hub-themes.css';
import { knownEventDay } from '@/lib/event-date-words';
import { type AnnouncementStage } from '@/lib/coordinator-broadcasts';
import { announcementStageOf } from './_lib/announcement-stage';
import { DayOfAnnouncement } from './_components/day-of-announcement';
import { SignOutHolds } from './_components/sign-out-holds';
import { NeedsInternetGuard } from '@/app/_components/offline-ready/needs-internet-guard';
import { AnnouncementLook } from './_components/announcement-look';
import { GuestLookScope } from './_components/guest-look-scope';
import { lookScopeProps } from './_components/host-draft-look';
import { fixedSceneStyleOf } from '@/lib/fixed-scene-style-of';
import { loadEventShell, loadGuestLook, type GuestLook } from './_lib/loaders';
import { withGuestReadLimitQuiet } from '@/lib/read-limit';
import { forwardOldSubPage } from './_lib/forward-old-sub-page';
import '@/app/papic/guest/_components/papic-challenges.css';
// 🎟 The claim stubs as tickets (owner 2026-12-08) — the Hub's own sheet, house tokens only.
import './_components/claim-stubs.css';
import './_components/hub-bars-in-app.css';
import { loadFacesEarly } from '@/app/_fonts/early-faces';
import { eventDaysOf, type EventDays } from '@/lib/papic-phone-uploads';
import { PapicSender } from '@/app/papic/_components/papic-sender';

/**
 * /[slug] guest-tree layout — the editorial-typography scope, the ONE place the
 * couple's look is worn, and the ONE mount of the coordinator's day-of
 * announcement.
 *
 * ── THE COUPLE'S LOOK, ON EVERY PAGE (2026-09-25) ─────────────────────────
 * Owner: *"event hub has the different menus that are not editable. but they
 * should still adapt to their theme"* — then, on applying it once at the top of
 * every guest page, *"yes place it there."*
 *
 * The theme, palette, art direction and the couple's Pro colours and face used
 * to be stamped on the `<main>` of three pages. Every other page of the tree —
 * the seat finder, the seat pass, the hub, the guest list, the venue — wore
 * Clean-Editorial whatever the couple chose. They are worn HERE now, by
 * `GuestLookScope`, and the pages that used to stamp them rely on it.
 *
 * `loadGuestLook` reads through the same `cache()`d `loadEventShell` row the
 * announcement below reads, so this costs no second event read; its privacy
 * argument and its gates are in its own docblock (`_lib/loaders.ts`). The door
 * (`/invite/*`) dresses itself and is left alone — see
 * `SEGMENTS_THAT_DRESS_THEMSELVES`.
 *
 * ⚠ BEST-EFFORT, LIKE THE ANNOUNCEMENT. A look that cannot be resolved renders
 * the page in the house look rather than taking the page down.
 *
 * ── THE TYPOGRAPHY SCOPE (unchanged) ──────────────────────────────────────
 * The 2026-07-12 Atelier finalization flipped the root font variables to the
 * chrome faces (Hanken Grotesk + Space Mono) so every marketing/dashboard
 * page reads one type system. The guest-facing invitation/event tree is the
 * owner-EXCLUDED surface family: couples' pages keep the wedding-editorial
 * register (Cormorant Garamond display · Manrope body · DM Mono labels).
 *
 * `.sn-editorial` (globals.css) remaps --font-display/--font-sans/--font-mono
 * back to the editorial faces (loaded as --font-editorial-* in the root
 * layout); `display: contents` keeps this wrapper out of the box model so no
 * guest page's layout shifts.
 *
 * ── WHY THE ANNOUNCEMENT MOVED HERE (2026-09-22) ──────────────────────────
 * 🚨 IT REACHED ONE PAGE IN TWELVE. `DayOfAnnouncement` was mounted inside
 * `_components/site-body.tsx`, and `SiteBody` is rendered by exactly one page:
 * `[slug]/page.tsx`. The guest tree has TWELVE pages — `/`, `/avatar`,
 * `/find-my-table`, `/find-seat`, `/hub`, `/invite`, `/pabuya`, `/print`,
 * `/recap`, `/seat`, `/venue`, `/welcome`. A guest reading their seat, the
 * floor plan, the gallery or the recap when the coordinator sent "phones down,
 * the ceremony is starting" saw NOTHING — and the coordinator had no way to
 * know, because from their side the message was sent.
 *
 * 🔑 THE COMPONENT'S OWN DOCBLOCK ALREADY CONDEMNED THIS. It records why the
 * announcement is deliberately not dismissible: *"an announcement a guest can
 * swipe away is worse than none, because the coordinator has no way to know it
 * was dismissed."* A message that never renders is the same failure with a
 * quieter cause — indistinguishable, from the coordinator's side, from one
 * nobody needed.
 *
 * A layout is the only node that wraps all twelve, so this is where it goes.
 *
 * ── WHAT THIS COSTS: NOTHING EXTRA ────────────────────────────────────────
 * Both reads are `cache()`-wrapped (`_lib/loaders.ts`) and `page.tsx` already
 * calls both with the same arguments. React dedupes them per request, so the
 * landing page still makes ONE `events` read and ONE `coordinator_broadcasts`
 * read, not two. On the other eleven pages this is the first and only call.
 *
 * ── WHEN IT SHOWS: AS SOON AS IT IS SENT (owner 2026-09-28) ──────────────
 * `announcementStage` (lib/coordinator-broadcasts.ts) resolves 'before' ·
 * 'live' · 'after' from the day-of phase and `isFinishedEvent`'s verdict, and
 * the announcement route answers nothing only for 'after'. So an announcement sent
 * from the Schedule a week early is at the top of the guest's Invitation that
 * week (calm look, in flow), at the top of the Event Hub on the day (day-of
 * look, sticky), and gone once the event is over — the Post Event page keeps
 * its own words, not the last "dinner is moving up 15 minutes". The timezone
 * is the VENUE'S, resolved from its coordinates, because a Vercel server in
 * UTC once decided what time it was at a wedding in Manila and got it eight
 * hours wrong (see page.tsx's "two clocks" note).
 *
 * ⛔ GUESTS ONLY — AND SINCE EV1 (2026-10-28) THE GATE IS ASKED BY THE CARD, NOT HERE.
 * `day-of-announcement.test.ts` pins the ruling: *"An announcement is for the
 * people in the room; 'the ceremony is running late' is not for whoever was
 * forwarded the URL."* This layout used to ask it by reading the guest's cookie
 * — which made EVERY page under it render per request, the Event Hub included,
 * and the hub could never be served from the cache on the day (owner: *"Our
 * priority is not crash any event hub most specially during their event"*).
 * The card (`DayOfAnnouncement`, a client component) now asks
 * `GET /{slug}/announcement`, and THAT route holds the gate: a current pass for
 * THIS event, or a signed-in viewer `readGuestSession` admits for it
 * (`_lib/latest-announcement.server.ts`). A stranger is answered `{ body: null }`
 * — the same answer as "nothing was said" — so the layout's HTML carries no
 * words at all, for anyone.
 *
 * ⚠ This layout does NOT re-implement the preview override (`forcedPhase`)
 * that `page.tsx` applies. Here only the real clock counts, which is the
 * honest answer for a guest.
 *
 * ⚠ AND IT NEVER THROWS. `loadEventShell` yields nothing for a slug that is
 * not an event, and every read below is best-effort. A wedding page must not
 * go down on the day because an announcement could not be read.
 */
export default async function GuestTreeLayout(props: GuestTreeLayoutProps) {
  loadFacesEarly('cormorant', 'frauncesItalic');
  // ⏱ The layout's reads carry the bounded wait too (`lib/read-limit.ts`) — the
  // QUIET form: this layout never throws (see above), so a read that did not
  // answer is recorded for the request and the PAGE says the honest words.
  return withGuestReadLimitQuiet('slug/layout', () => guestTreeLayout(props));
}

type GuestTreeLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
};

async function guestTreeLayout({ children, params }: GuestTreeLayoutProps) {
  const { slug } = await params;

  let eventId: string | null = null;
  let stage: AnnouncementStage = 'before';
  /** 🎨 The couple's pick for the announcement's shape (`style_preferences.scene_styles`). */
  let announcementStyle: string | null = null;
  /** 🧱 …and the column itself, for the block's own look (`announcement-look.tsx`; nothing kept = nothing drawn). */
  let stylePreferences: unknown = null;
  /** 📲 The event's day(s), while its hosts let guests add photos from their phone; null when they do not or it is not known. */
  let photosDays: EventDays | null = null;

  try {
    const event = await loadEventShell(slug);
    if (event?.event_id) {
      eventId = event.event_id;
      const adding = (event as { papic_uploads_open?: boolean | null }).papic_uploads_open;
      if (adding !== undefined && adding !== false) photosDays = eventDaysOf(knownEventDay(event.event_date, event.event_date_precision), event.event_end_date);
      // 🗄 NO VIEWER IS READ HERE (EV1, 2026-10-28). The guests-only gate moved to the route the card asks
      // (`announcement/route.ts`), so this layout — and every page under it, the Event Hub included — reads nothing
      // from the request and can be served from the cache. What is decided here is the event's alone: the stage
      // (the venue's clock + the board's "is it over" — `announcementStageOf`, the route's own rule) and the look.
      stage = announcementStageOf(event);
      // Before the day it sits over the Invitation; on it, over The Day.
      stylePreferences = (event as { style_preferences?: unknown }).style_preferences;
      announcementStyle = fixedSceneStyleOf(
        (event as { style_preferences?: unknown }).style_preferences,
        'announcements',
        stage === 'live' ? 'event' : 'rsvp',
        event.event_type ?? null,
      );
    }
  } catch {
    // Best-effort, deliberately silent: the announcement is an addition to the
    // page, never a precondition for it.
    eventId = null;
  }

  // 🔗 THE ADDRESS MOVE — OLD SUB-PAGE LINKS FORWARD FOREVER (owner 2026-11-15). While the cutover is on, an
  // event's pages live under its creator's username (`/{username}/{event}/invite`, `/hub`, `/seat` …). A guest
  // holding an old `/{event}/invite` (already invited) or any other `/{event}/{page}` link is sent there, query and
  // all. The bare `/{event}` is the page's own redirect; this covers the pages under it. Never on the cached Event
  // Hub (it reads no request), never for a request that arrived nested, never for a form post (a Server Action).
  if (eventId) await forwardOldSubPage(slug, eventId);

  // THE COUPLE'S LOOK — best-effort for the same reason: a page in the house
  // look is a page; a page that 500s because a palette could not be read is not.
  let look: GuestLook | null = null;
  try {
    look = await loadGuestLook(slug);
  } catch {
    look = null;
  }
  /*
    The skin's faces and `--accent`, the palette + Pro vars and the theme's
    loop: ONE translation (`lookScopeProps`), shared with the host's drafted
    look on the Maker's canvas (`HostDraftLook`), so the two cannot drift.
  */
  return (
    <GuestLookScope {...lookScopeProps(look)}>
      {/* THE COORDINATOR'S WORDS, ON EVERY PAGE OF THE TREE. On the day it is
          sticky so it follows the reader down a long page — the guest who
          needs "phones down" is the one already scrolled into their seat
          card. Before the day it sits at the top, in flow: a week out, nothing
          is urgent enough to ride over the couple's invitation. */}
      {eventId && stage !== 'after' ? (
        <DayOfAnnouncement
          slug={slug}
          stage={stage === 'live' ? 'live' : 'before'}
          sceneStyle={announcementStyle}
          // 🧱 Its own Animate and Background (`lib/block-looks.ts`): the block's style and mark, right before its
          // root — only when the couple kept a look for it, and only drawn once there are words to show.
          look={<AnnouncementLook stylePreferences={stylePreferences} />}
        />
      ) : null}
      {/* 📶 R15 — with no signal, what needs internet greys out and says so (Live Watch, the photo wall, the reply…). */}
      <NeedsInternetGuard eventId={eventId} photosDays={photosDays} />
      {/* 🔖 A sign-out holds from the press, with or without signal. */}
      {eventId ? <SignOutHolds eventId={eventId} /> : null}
      {/* 📤 The phone's Papic shots keep sending here after the camera's ✕ (live fault 6 Dec 2026). Reads nothing from
          the request: it peeks at this phone's queue, and asks whose shots they are only when some wait. */}
      {eventId ? <PapicSender eventId={eventId} /> : null}
      {children}
    </GuestLookScope>
  );
}
