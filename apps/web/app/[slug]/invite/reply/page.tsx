import { knownEventDay } from '@/lib/event-date-words';
import { Suspense } from 'react';
import { guestDisplayName } from '@/lib/guests';
import { realNameOrNull } from '@/lib/no-name';
import { readGuestChapterReplies, readInvitationChapters } from '@/lib/invitation-chapters.server';
import { placesForViewer } from '@/lib/venue-disclosure';
import type { RsvpStatus } from '@/lib/guests';
import { readGuestStandIn } from '@/lib/guest-proxy.server';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DoorNotice, DoorShell } from '@/app/_components/door/door-shell';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventRowOnceBySlug } from '@/lib/event-row-once';
import { createClient } from '@/lib/supabase/server';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { formatEventDateWithPrecision } from '@/lib/events';
import { joinDoorMeta } from '@/lib/join-door-meta';
import { inviteEnterPath } from '@/lib/invite-arrival';
import { eventWordsFor } from '../../_lib/event-words';
import type { GuestRow } from '../../_lib/types';
import { RsvpWidget } from '../../_components/rsvp-widget';
import { DayMessageDoor } from '../../_components/day-doors';
import { dayMessageDoorFor, type DayMessageEvent } from '../../_lib/day-message-door.server';
import { NotYouSwitch } from '../../_components/not-you-switch';
import { HeldPassLine } from '../../_components/held-pass-line';
import { WhosePage } from '../../_components/whose-page';
import { heldPassFirstNameFor } from '../../_lib/held-pass-name';
import { readGuestSong } from '../../_lib/guest-song.server';
import { readGuestPassStanding } from '@/lib/guest-session';
import { submitInviteReply } from '../actions';
import { rsvpGate } from '@/lib/guest-one-path';
import { OPEN_REPLY_WINDOW, replyFaceOf, replyRefusedWords, replyWindow, replyWindowWords, type ReplyWindowEvent } from '@/lib/reply-window';
import { resolveProfile } from '@/lib/event-type-profile';
import { ReplyWindowNote } from '../../_components/reply-window-note';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { readReplyIdentityForEvent } from '@/lib/guest-one-path.server';
import { headers } from 'next/headers';
import { isLinkPreviewFetch, passHopMissFault, replyEntry } from '@/lib/guest-pass-hop';
import { guestPassEvidence } from '@/lib/guest-one-path.server';
import { recordFault } from '@/lib/telemetry/fault-log';
import { INVITE_LOOK_COLUMNS, INVITE_MARK_COLUMNS, doorMarkFor } from '../_lib/load-invite-look';
import { hubDoorSkin } from '../_components/hub-door-skin';
import { guestReplyBy, readRsvpWords, resolveRsvpAsk, todayYmd } from '@/lib/rsvp-ask';
import { rsvpWordBridgeKey } from '@/lib/rsvp-stage-shared';
import { RsvpCanvasBridge } from '../../_components/rsvp-canvas-bridge';
import { askOneAtATime } from '@/lib/rsvp-one-at-a-time';
import { eventAnimatedMonogramActive } from '@/lib/animated-monogram';
import { markAnimationSwitchedOff } from '@/lib/monogram-studio-shared';
import { plusOneSeatsFor } from '../../_lib/plus-one-seats.server';
import { EDITOR_CANVAS_HIDES_APP_CHROME, asksForHostCanvas } from '../../_lib/editor-canvas';
import { linkedNamesOnce, loadEventShell, loadGuestLook, loadHostMembership, loadHostPreviewDraft, loadWidgets, readPublicSchedule } from '../../_lib/loaders';
import { wearProfileNames } from '@/lib/formal-name';
import { ArrivalLoading } from '../_components/arrival-loading';
import { wearTheHub } from '../_lib/wear-the-hub';
import { RsvpLookStyle } from '../../_components/rsvp-look-style';
import { readRsvpLook, rsvpScreenLayout } from '@/lib/rsvp-look';
import { signRsvpPictures } from '@/lib/rsvp-pictures.server';
import { celebrationColours } from '@/lib/rsvp-celebration';
import { boardSwatches } from '@/lib/mood-board-palette-set';
import { GuestLookScope } from '../../_components/guest-look-scope';
import { lookScopeProps } from '../../_components/host-draft-look';
import { getCurrentUser } from '@/lib/auth';
import { overlayHubDraftEvent, overlayHubDraftWidgets } from '@/lib/hub-draft';
import { sceneStyleOfRow } from '@/lib/scene-style-of-row';
import { rsvpCanvasGuestFor } from '@/lib/simulated-guest-preview';
import { loadPreviewPerson } from '../../_lib/preview-person.server';
import { withGuestReadLimit } from '@/lib/read-limit';
import { wholeSlug } from '@/lib/whole-slug';

/** The Maker part this page draws lines of (`RSVP_LOOK_LINES`, `lib/rsvp-look.ts`). */
const RSVP_FORM_PARTS = ['rsvp'] as const;

export const metadata = { title: 'Your reply', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ rsvp?: string; editor?: string; preview?: string; k?: string }>;
};

/**
 * THE RSVP PAGE — the guest pathway's second screen (owner 2026-09-26/27,
 * spec corpus DECISION_LOG "GET INSIDE … RSVP IS ONE EXTRA PAGE INSIDE THE
 * EVENT HUB" and "THE RSVP IS ONE EDITABLE SCENE + ONE SWITCH").
 *
 *   Invitation → RSVP → **this page** → Send → thank-you (door 03)
 *
 * ONE button: Send. The guest never chooses a sign-in method here — saving to
 * an account is the thank-you's one button, chosen by the device. So the
 * Google / Apple row and the "Sign in instead" line that used to sit on this
 * door are gone; what stays is the form, the Terms tick (required), and a small
 * "Not you? Switch" under the name for a phone a family shares.
 *
 * 🔑 THE KEY GATE LANDS HERE. `/{slug}` redirects a guest with a missing
 * required answer to this page (`rsvpGate`, lib/guest-one-path.ts), and this
 * page asks the SAME function which answers are missing — so a question the
 * couple switched on after the guest replied is asked alone, and a guest the
 * couple already marked attending sees "The couple has you down as attending ✓"
 * with only the details still missing.
 *
 * The write is `RsvpWidget` → `submitInviteReply` → `submitRsvp`, the same save
 * the Event Hub's own card makes, with every guard it carries.
 */
export default async function InviteReplyPage(props: Props) {
  // ⏱ Bounded waits; an essential read that never answers is "didn't load" (`lib/read-limit.ts`).
  return withGuestReadLimit('slug/invite/reply', () => inviteReplyPage(props));
}

async function inviteReplyPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const search = await searchParams;

  const admin = createAdminClient();
  /* 1️⃣ ONE READ OF THE EVENT (2026-10-12, `lib/event-row-once.ts`). The layout, the
     metadata and the look already read this event's row for this request
     (`loadEventShell`, one `cache()`d read) — with every column this door asks
     for. So that read is awaited first, and the door's own read below, unchanged,
     is SENT only when the row is not in hand (the shell could not be read, or a
     column here is one it does not carry). Its failure is still this door's own. */
  await loadEventShell(slug).catch(() => null);
  const { data: liveEvent, error: eventError } = await eventRowOnceBySlug(admin, slug, () =>
    admin
      .from('events')
      .select(
        `event_id, public_id, slug, display_name, event_date, event_date_precision, venue_name, guest_list_edit_deadline, guest_count_locked_at, role_palette, rsvp_ask_config, monogram_studio_config, ${INVITE_LOOK_COLUMNS}, ${INVITE_MARK_COLUMNS}, event_end_date, launch_mode, manual_phase, std_invitation_launch_date, venue_latitude, venue_longitude, date_candidates`,
      )
      // `.ilike`, NOT `.eq` — the same case-insensitive match as `/[slug]/invite`.
      .ilike('slug', wholeSlug(slug))
      .maybeSingle(),
  );
  if (eventError) {
    throw new Error(`invite/reply: could not read the event for "${slug}": ${eventError.message}`);
  }
  if (!liveEvent?.slug) notFound();

  /* 🗳 THE MAKER'S RSVP CANVAS (owner 2026-09-27: "the slides showing doesn't
     seem to follow the what to add"). `?editor=1` from a VERIFIED host of this
     event — the same door the Event Hub canvas uses, never the param alone —
     draws this page for a SAMPLE guest who has not replied, wearing the
     couple's DRAFT (`overlayHubDraftEvent`), so every "What do you ask your
     guests?" switch and "Ask one question at a time" shows before Apply. No
     guest row is read and nothing is written for the sample. */
  let canvas = false;
  let hostDraft: Awaited<ReturnType<typeof loadHostPreviewDraft>> = null;
  if (asksForHostCanvas(search)) {
    const viewer = await getCurrentUser();
    if (viewer && (await loadHostMembership(admin, liveEvent.event_id as string, viewer.id))) {
      canvas = true;
      hostDraft = await loadHostPreviewDraft(admin, liveEvent.event_id as string, viewer.id);
    }
  }
  const event = overlayHubDraftEvent(liveEvent as Record<string, unknown>, hostDraft) as typeof liveEvent;
  const home = event.slug as string;

  // The KEY is the gate: the browser's guest pass for THIS event, or the seat a
  // signed-in account holds on it (the page that redirects here recognises
  // both, so this page must too — otherwise a signed-in guest on a new phone
  // would be bounced between the two). No key → the event page, where a
  // stranger gets the one "Get inside" button.
  // 🔁 …unless the Reply carried the landing's own re-entry code (`?k=`): a guest
  // whose pass went missing between the landing and this press is re-keyed at
  // the redeem and comes straight back to these questions — no sign-in, no
  // account (2026-10-12, `replyEntry`, lib/guest-pass-hop.ts).
  /* 🗳 WHO THIS REPLY IS SENT AS (owner bug 2026-10-24, `readReplyIdentityForEvent`): EXACTLY whom the Event Hub says
     it is viewing as — the pass it honours, the guest's seat, or a signed-in host's OWN row ("Viewing as you" = you).
     The save asks the same function, so the form and the write are one person. Signed in with no row of their own
     here (or more than one), the page SAYS so — it never draws a sample, and never somebody else. */
  const replyAs = canvas ? null : await readReplyIdentityForEvent(event.event_id as string);
  const session = replyAs && replyAs.kind !== 'none' ? replyAs.session : null;
  if (!canvas && !session && !search.k && replyAs?.kind === 'none' && (replyAs.why === 'not_on_list' || replyAs.why === 'several_rows')) {
    return <NoReplyHere slug={home} event={event} why={replyAs.why} />;
  }
  if (!canvas) {
    const entry = replyEntry({ slug: home, hasPass: Boolean(session), code: search.k });
    if (entry.kind !== 'ask') {
      await recordReplyMiss(event.event_id as string, entry.kind, Boolean(search.k));
      redirect(entry.href);
    }
  }
  /* 🪪 THE ACCOUNT OUTRANKS THE PASS (owner bug 2026-10-19, lib/pass-account-rule.ts): the reply above is the
     ACCOUNT's (its own seat, or a held pass that is theirs). A pass this browser also holds for somebody else is said
     in one line beside "Not you? Switch" — never answered for. A host who opened it on purpose is told the way back. */
  const passHere = canvas ? null : await readGuestPassStanding({ eventId: event.event_id as string });
  const heldAside = passHere?.setAside && passHere.setAside.pass.event_id === event.event_id ? passHere.setAside : null;
  const hostOpened = passHere?.standing === 'host_preview' ? passHere.session : null;
  const heldPassName =
    (heldAside && heldAside.standing !== 'set_aside_seat') || hostOpened
      ? await heldPassFirstNameFor(admin, event.event_id as string, (heldAside?.pass ?? hostOpened)!.guest_id)
      : null;
  /* 🖼 The reply card's picture lines, signed once (a file that is gone is not drawn — `signRsvpPictures`). */
  const rsvpPictures = await signRsvpPictures(event.rsvp_ask_config);

  /* 🪪 F5 (walk PR #8891): a seat its own person has linked wears their PROFILE's name here too, as it does on the Event
     Hub ("Not Indalecio?", never the couple's "Fred Perry"). Started beside the guest read — a `cache()`d read that
     never rejects (a failed read is `{}`, the row's own name, as before). */
  const linkedAhead = canvas ? null : linkedNamesOnce(admin, event.event_id as string);
  const { data: guest, error: guestError } = canvas
    ? {
        data: {
          // A real person from THIS event's list — name and plus-one allowance
          // only (owner 2026-09-27: "each editor of each event will adapt to
          // their event"); the sample's id, so nothing is written for them.
          ...rsvpCanvasGuestFor(await loadPreviewPerson(admin, liveEvent.event_id as string)),
          plus_one_name_confirmed_at: null as string | null,
        },
        error: null,
      }
    : await admin
    .from('guests')
    .select(
      'guest_id, first_name, last_name, display_name, role, extra_roles, side, group_category, plus_one_of_guest_id, plus_one_mode, plus_one_name_confirmed_at, plus_one_allowed, plus_one_count, plus_one_name, rsvp_status, meal_preference, dietary_restrictions, guest_note, custom_tags, qr_token, photo_url, photo_source, email, mobile, represented_by_guest_id, proxy_named_by_guest, face_tagging_wanted',
    )
    .eq('guest_id', session!.guest_id)
    .eq('event_id', event.event_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (guestError) {
    throw new Error(`invite/reply: could not read guest ${session?.guest_id}: ${guestError.message}`);
  }
  if (!guest) redirect(`/${home}`);

  // A TBA plus-one confirms their own name first — the same routing the Event Hub does.
  const isUnconfirmedTba =
    guest.plus_one_of_guest_id !== null &&
    !guest.plus_one_name_confirmed_at &&
    (!guest.first_name || String(guest.first_name).toLowerCase() === 'tba');
  if (isUnconfirmedTba) redirect(`/${home}/welcome`);
  /* 🧍 The proxy, both ways — never on the Maker's canvas (a stand-in person, nothing of theirs to read). */
  const standIn = canvas
    ? null
    : await readGuestStandIn(admin, event.event_id as string, guest as { guest_id: string; represented_by_guest_id?: string | null; proxy_named_by_guest?: string | null });

  /* ⏳ THE ARRIVAL SHOWS SOMETHING WHILE IT LOADS (2026-10-11). Everything above
     this line is a ROUTING decision — `notFound()`, the redirects, who this
     guest is. Everything below is body work: a dozen-plus awaits. With no
     boundary under this route nothing was drawn until the last one answered.
     The body is now ONE async part inside a `<Suspense>`, so the door — the
     couple's names, their mark, the date — is on screen as soon as the routing
     is decided.
     ⛔ NOT a `loading.tsx`: that commits HTTP 200 before `notFound()` can run
     (app/[slug]/page.tsx, "THE BLANK WHITE SCREEN"). This boundary sits AFTER
     the last `notFound()`/`redirect()`, so the status is settled first — and
     nothing below it may call either (🛡 the-arrival-shows-something-while-it-
     loads.test.ts).
     (The body keeps its indentation on purpose: it is the page's own code,
     unmoved, so its history and the guards that read it stay true.) */
  // The look the guest layout already asked for on this request (`cache()`d) —
  // best-effort, like the layout's own: unread, the fallback is the house door.
  // …and whether this is a wake, which invites nobody: the door must not say it first and take it back (`cache()`d).
  const [loadingLook, doorWords] = await Promise.all([loadGuestLook(slug).catch(() => null), eventWordsFor(event.event_type as string)]);
  const InviteReplyBody = async () => {
  const [words, faceTagging, supabase, hub, seats, animationOwned, replyStyle, replyChapters, song] = await Promise.all([
    eventWordsFor(event.event_type as string),
    resolveFaceTagging(admin, event.event_id as string),
    createClient(),
    wearTheHub(slug, admin, hostDraft, canvas),
    canvas ? Promise.resolve([]) : plusOneSeatsFor(admin, event.event_id as string, guest.guest_id as string),
    // The hero's own gate for a moving mark (`loadMedia` → `animatedMonogram`).
    eventAnimatedMonogramActive(admin, event.event_id as string).catch(() => false),
    /* 🎨 THE REPLY CARD'S STYLE — the RSVP row's `canvas.style` (the couple's DRAFT on
       the Maker's canvas), the SAME pick the Event Hub's own card wears (`site-body.tsx`).
       This page passed none, so The question and The ticket never reached the reply page.
       A row that could not be read draws the shipped card (`sceneStyleOfRow` → null). */
    loadWidgets(admin, event.event_id as string)
      .then((rows) => sceneStyleOfRow(overlayHubDraftWidgets(rows, hostDraft).find((w) => w.widget_type === 'rsvp'), 'rsvp', event.event_type as string))
      .catch(() => null),
    /* ✉ THE INVITATION'S CHAPTERS AND THIS GUEST'S ANSWERS (Step 5) — the same reads the Event Hub's card uses. */
    Promise.all([
      // ✉ THIS guest's chapters (owner 2026-11-02, "Invited to") — the Maker's sample shows the whole invitation.
      readInvitationChapters(admin, event.event_id as string, canvas ? undefined : (guest.guest_id as string)),
      canvas ? Promise.resolve(null) : readGuestChapterReplies(admin, guest.guest_id as string),
    ]),
    // 🎵 Their own earlier song, only where the couple asks for one.
    canvas || !resolveRsvpAsk(event.rsvp_ask_config).song_request ? null : readGuestSong(admin, event.event_id as string, guest.guest_id as string),
  ]);
  // ▶ The crest plays the couple's layered logo exactly when the Event Hub hero
  // would: the animation is owned AND not switched to "Use Static Image".
  const markPlays = animationOwned && !markAnimationSwitchedOff(event.monogram_studio_config);
  const signedIn = await getCurrentUser();
  // The host looking at the sample is not the guest — never prefill from them.
  // …nor from the signed-in account when it opened somebody else's invitation: these would be the wrong person's answers.
  const user = canvas || hostOpened ? null : signedIn;

  const replyLocked = guestListIsClosed({
    lockedAt: event.guest_count_locked_at as string | null,
  });
  /* 📬 THE COUPLE'S REPLY WINDOW (owner 2026-10-14, `lib/reply-window.ts`) — from the row in hand (the
     shell carries every column), on the venue's clock. Shut: the page says when, or that replies closed,
     and draws NO form — a bookmark or a stale link meets the words, not a form that refuses on Send.
     The Maker's canvas always draws the form (it is the couple editing it). */
  const replies = canvas
    ? OPEN_REPLY_WINDOW
    : replyWindow(
        event as unknown as ReplyWindowEvent,
        Date.now(),
        eventTimezoneFromCoords((event.venue_latitude as number | null) ?? null, (event.venue_longitude as number | null) ?? null),
        replyFaceOf(await resolveProfile(event.event_type as string)),
      );
  const repliesShut = replyWindowWords(replies, words.theOrganizer);
  // 💬 On the day a guest whose plans changed can still tell someone.
  const messageTo = replies.reason === 'the_day' ? await dayMessageDoorFor(admin, event as unknown as DayMessageEvent, guest.guest_id as string, { schedule: readPublicSchedule }) : null;
  const ask = resolveRsvpAsk(event.rsvp_ask_config);
  const gate = canvas ? ({ kind: 'inside', didntReply: false } as const) : rsvpGate({
    rsvpStatus: guest.rsvp_status as string | null,
    mealPreference: guest.meal_preference as string | null,
    mobile: guest.mobile as string | null,
    askMeal: ask.meal,
    askMobile: ask.mobile,
    locked: replyLocked,
  });

  // The answers this person has already given Setnayan — read only for a
  // signed-in viewer, used only as a default where this event's own answer is
  // blank. The same read, and the same rule, as the Event Hub's card.
  let profileDetails: {
    mealPreference: string | null;
    dietaryRestrictions: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  } | null = null;
  if (user?.id) {
    const { data: me } = await admin
      .from('users')
      .select('meal_preference, dietary_restrictions, email, phone, display_name')
      .eq('user_id', user.id)
      .maybeSingle();
    if (me && (me.meal_preference || me.dietary_restrictions || me.email || me.phone || me.display_name)) {
      profileDetails = {
        mealPreference: (me.meal_preference as string | null) ?? null,
        dietaryRestrictions: (me.dietary_restrictions as string | null) ?? null,
        email: (me.email as string | null) ?? null,
        phone: (me.phone as string | null) ?? null,
        displayName: (me.display_name as string | null) ?? null,
      };
    }
  }

  const flash =
    search.rsvp === 'error'
      ? {
          tone: 'error' as const,
          text: 'We could not save your reply just now. Please try again — it has not been recorded yet.',
        }
      : search.rsvp === 'choose'
        ? {
            tone: 'error' as const,
            text: 'Please choose whether you will be there — yes or no. Your reply has not been saved yet.',
          }
      : search.rsvp === 'mobile'
        ? {
            tone: 'error' as const,
            text: 'Please add your mobile number so we can reach you. Your reply has not been saved yet.',
          }
      : search.rsvp === 'terms'
        ? {
            tone: 'error' as const,
            text: 'Please tick “I agree to the Terms” to send your reply — it has not been sent yet.',
          }
        : // 📬 Sent from a page left open after replies shut, or before they opened (submitRsvp).
          search.rsvp === 'window'
          ? {
              tone: 'error' as const,
              text: replyRefusedWords(replies, words.theOrganizer) || 'Your reply was not sent.',
            }
        : null;

  /* ── THE WAY ONWARD FOR SOMEBODY WHO HAS ALREADY ANSWERED ────────────────
     A returning guest who opens the RSVP tab to change something has a way on
     without re-sending the form: the thank-you screen (door 03), where their
     plus-ones' invites and "Save to my account" live. Offered only once there
     IS an answer to stand on — a guest the key gate sent here has not got one. */
  const hasAnswered = gate.kind === 'inside' && (guest.rsvp_status === 'attending' || guest.rsvp_status === 'declined');

  // "Reply by" — only a date the HOST set that is still ahead (`guestReplyBy`,
  // lib/rsvp-ask.ts; controller 2026-09-30: never the 30-day default, never a
  // passed date). Never shown once the list is locked.
  const replyBy = replyLocked
    ? null
    : guestReplyBy({
        deadline: event.guest_list_edit_deadline as string | null,
        today: todayYmd(),
      });
  // ONE date formatter on this page (guest text audit 2026-09-30): the event
  // date above reads "Friday, December 18, 2026" (`formatEventDateWithPrecision`
  // via `joinDoorMeta`), and the reply-by line read "18 December" in a second
  // locale. Both now come from the same function.
  const closesLabel = replyBy ? formatEventDateWithPrecision(replyBy.date, 'day') || null : null;

  // 🪪 RW-64 (walk 13 Nov 2026): the guest's compact name (`guestDisplayName` — it drops a stored dash part), and never a
  // stand-in ("Someone —") printed as a name. No real name → no name line at all: it used to read "Your reply", right
  // above the form's own "Your reply" eyebrow — the same words twice (owner walk 2026-11-27, MASTER-PLAN B8).
  const named = linkedAhead ? wearProfileNames([guest], await linkedAhead)[0]! : guest;
  const guestName =
    realNameOrNull(
      guestDisplayName({
        display_name: (named.display_name as string | null) ?? null,
        first_name: (named.first_name as string | null) ?? '',
        last_name: (named.last_name as string | null) ?? '',
      } as Parameters<typeof guestDisplayName>[0]),
    );

  /* 📐 ONE QUESTION PER SCREEN (owner 2026-09-29: "ask one question per screen
     is not neatly arranged. there are rules for like this, where the progress
     bar should be, where the logo, and questions"). With the switch on, the
     progress goes UNDER THE COUPLE'S MARK (DoorShell `lead`), and the facts
     below it — the invitation's heading, whose reply this is, the reply-by
     line — show on the first screen only, folding to one line after it. The
     walker (`RsvpOneAtATime`) finds both through the door that carries the
     `lead`. With the switch off, none of this renders and the page is exactly
     as before. */
  const oneAtATime = askOneAtATime(event.rsvp_ask_config);
  /* 🗳 On the Maker's RSVP stage the switch is flipped LIVE (rsvp-canvas-bridge.tsx),
     so the canvas always draws the one-question scaffolding — inert while the
     walker is off. A guest's page draws it only when the switch is on. */
  const oneQuestionFrame = oneAtATime || canvas;

  return (
    /* 🎨 THE EVENT HUB'S LOOK AND GROUND (owner 2026-09-28: "background should
       follow the background of the event hub"). The guest-tree layout leaves
       `/invite/*` undressed (`SEGMENTS_THAT_DRESS_THEMSELVES`), so this page
       wears the look itself — the SAME translation the layout and the host
       canvas use (`lookScopeProps`) — and lays the Main background over it.
       `hubDoorSkin` keeps the card a card and paints nothing behind it. */
    <GuestLookScope {...lookScopeProps(hub.look)}>
      {hub.ground}
      <DoorShell
        brand="foot"
        /* 🕊 A wake invites nobody — the cover withholds these words too (`mastheadEyebrow`). */
        eyebrow={words.solemn ? null : 'You’re invited'}
        title={(event.display_name as string | null) || guestName || 'Your invitation'}
        /* 🔤 The couple's names — they wear the Names font where one was chosen. (A guest's own name is not theirs.) */
        titleIsNames={Boolean(event.display_name)}
        meta={canvas ? canvasWhenWhere(event) : joinDoorMeta({
          event_date: event.event_date as string | null,
          event_date_precision: event.event_date_precision as string | null,
          venue_name: event.venue_name as string | null,
        })}
        width="lg"
        skin={hubDoorSkin({ ...doorMarkFor(event), animate: markPlays })}
        lead={oneQuestionFrame ? <div data-rsvp-progress-slot="" /> : undefined}
      >
        {canvas ? <RsvpCanvasBridge /> : null}
        {oneQuestionFrame ? (
          <p hidden data-rsvp-context-line="" className="truncate text-sm text-ink/70">
            {[event.display_name as string | null, guestName ? `for ${guestName}` : null].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        {/* 🧩 ON THE MAKER'S CANVAS EVERY PIECE IS A PART (owner 2026-10-07/08: "RSVP cannot select anything" · "it is
            the actual RSVP not an editing way"): the SHIPPED section marker stands before each — the guest's own
            name (the greeting) and the form, with its reply-by line. Canvas only: a guest is served none of it. */}
        {canvas ? <span hidden data-maker-section="f:greeting" /> : null}
        {/* Whose reply this is — and, on a phone a family shares, the way out. */}
        <FirstScreenOnly on={oneQuestionFrame}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            {guestName ? (
              <p className="font-serif text-lg text-ink" data-reply-for="">
                {guestName}
              </p>
            ) : (
              <span />
            )}
            {/* A host replying as their own row holds no pass to switch out of (`own_row`). */}
            {canvas || replyAs?.kind === 'own_row' ? null : <NotYouSwitch slug={home} erasesSelfie={guest.photo_source === 'selfie'} />}
          </div>
          {heldAside?.standing === 'set_aside_seat' ? (
            <WhosePage slug={home} mode="asks" ownFirstName={(named.first_name as string | null) ?? null} />
          ) : heldAside ? (
            <HeldPassLine
              slug={home}
              firstName={heldPassName}
              mode={heldAside.standing === 'set_aside_host' ? 'set_aside_host' : 'set_aside'}
              className="mt-2"
            />
          ) : hostOpened ? (
            <HeldPassLine slug={home} firstName={heldPassName} mode="host_preview" className="mt-2" />
          ) : null}
        </FirstScreenOnly>

        {canvas ? <span hidden data-maker-section="f:rsvp" /> : null}
        <CanvasSection on={canvas}>
        {hasAnswered ? (
          <FirstScreenOnly on={oneQuestionFrame}>
            <DoorNotice>
              Your reply is saved.{' '}
              <Link
                className="font-medium text-link underline-offset-2 hover:underline"
                href={inviteEnterPath(home)}
              >
                {/* 🚫 After a No there is no QR to open (walk fault F6, 8 Dec 2026). */}
                {(guest.rsvp_status as string | null) === 'declined' ? 'Open your invitation' : 'Open your invitation and your QR'}
              </Link>
              {replyLocked || repliesShut ? null : <> &mdash; or change your answer below.</>}
            </DoorNotice>
          </FirstScreenOnly>
        ) : closesLabel && !repliesShut && (guest.rsvp_status as string | null) === 'pending' ? (
          <FirstScreenOnly on={oneQuestionFrame}>
            <p className="text-sm text-ink/70" data-rsvp-word={canvas ? rsvpWordBridgeKey('reply-by') : undefined}>
              Please reply by {closesLabel}.
            </p>
          </FirstScreenOnly>
        ) : null}

        {repliesShut ? (
          /* 📬 Shut: the window's words, no form (and the refusal above them when a Send was refused). */
          <ReplyWindowNote
            window={replies}
            organizer={words.theOrganizer}
            refused={search.rsvp === 'window'}
            message={messageTo ? <DayMessageDoor to={messageTo} eventId={event.event_id as string} id="reply-day-message" onTheHub={false} /> : null}
          />
        ) : (
        <RsvpWidget
          words={words}
          guest={{
            ...(guest as unknown as GuestRow),
            // 🧍 Who they stand in for, or who stands in for them (owner 2026-10-27) — the reply says it.
            stand_in: standIn ?? undefined,
            // One set of boxes per seat (+1…+4): name, meal, dietary. Never the
            // seat's key — that is for the thank-you's "Send their invite".
            // 🪑 A REFUSED read (null) is NOT "no seats": `undefined` gives the reply the loader's own fallback (one box,
            // the stored name) — `[]` drew empty boxes over a guest's named +1s (2026-10-22, `plusOneSeatsFor`).
            plus_one_seats: seats === null ? undefined : seats.map((s) => ({
              guest_id: s.guest_id,
              name: s.name,
              first: s.first,
              last: s.last,
              prefix: s.prefix,
              middle: s.middle,
              suffix: s.suffix,
              meal: s.meal,
              dietary: s.dietary,
              linked: s.linked,
              rsvp_status: s.rsvpStatus,
            })),
          }}
          eventId={event.event_id as string}
          eventPublicId={event.public_id as string}
          faceMode={faceTagging.mode}
          flash={flash}
          replyLocked={replyLocked}
          profileDetails={profileDetails}
          doorAction={submitInviteReply.bind(null, event.event_id as string, guest.guest_id as string)}
          /* 🔒 Where each part is opens with the venue's address, by the one rule (owner 25 Dec 2026 · lib/venue-disclosure.ts). */
          chapters={
            replyChapters[0] &&
            placesForViewer(replyChapters[0], {
              isHost: canvas,
              rsvpStatus: guest.rsvp_status as RsvpStatus | null,
              eventDate: knownEventDay(event.event_date as string | null, event.event_date_precision as string | null),
              timeZone: eventTimezoneFromCoords((event.venue_latitude as number | null) ?? null, (event.venue_longitude as number | null) ?? null),
            })
          }
          chapterReplies={replyChapters[1]}
          /* 🏷 THE QUESTION AT THE INVITATION, THE SELFIE ON THE DAY (owner
             2026-09-30, "go"; DECISION_LOG "THE TAGGING QUESTION AT RSVP, THE
             SELFIE ON THE DAY"). The invite asks "Want to be tagged in the
             photos?" and saves the answer — no camera is drawn here, and the
             save strips any face field (`stripInviteFaceFields`), so the
             2026-09-11 rule "face tagging happens on the day, not on the invite"
             holds for face DATA. On the day `day-of-face-enroll.tsx` asks only a
             guest who said Yes for the selfie, and never one who said No.
             `askable` (lib/face-tagging-gate.ts) hides the question altogether
             unless the event's Papic is active and open and face tagging runs
             there (owner 2026-09-30). No reply card draws a camera any more. */
          askTagging={faceTagging.askable}
          ask={resolveRsvpAsk(event.rsvp_ask_config)}
          song={song}
          gate={gate.kind === 'ask' ? { missing: gate.missing, coupleMarked: gate.coupleMarked } : null}
          termsOnSend
          oneAtATime={askOneAtATime(event.rsvp_ask_config)}
          sceneStyle={replyStyle}
          previewEveryQuestion={canvas}
          answerWords={readRsvpWords(event.rsvp_ask_config)}
          /* 🧱 The card's lines in the couple's order, with the lines they added and their groups (the Maker's RSVP
             stage). From the config this page already holds — no new read; null for a couple who arranged nothing. */
          lines={rsvpScreenLayout(readRsvpLook(event.rsvp_ask_config), 'rsvp')}
          pictures={rsvpPictures}
        />
        )}
        </CanvasSection>
      </DoorShell>
      {/* 🍪 Drawn inside the Maker's canvas, this page shows none of the app's own floating notices (the cookie card,
          a stale-tab bar) — the rule every Event Hub canvas already carries (`EDITOR_CANVAS_HIDES_APP_CHROME`). A
          host who never answered the cookie card saw it over the RSVP stage. Canvas only: a guest's page is as it was. */}
      {canvas ? <style>{EDITOR_CANVAS_HIDES_APP_CHROME}</style> : null}
      {/* 🎨 The look the couple gave each line of the form (`lib/rsvp-look.ts`) — nothing at all when they gave none.
          After the door, never inside it: the card's children are spaced by their order. */}
      <RsvpLookStyle
        config={event.rsvp_ask_config}
        board={celebrationColours(boardSwatches((event as { role_palette?: unknown }).role_palette))}
        parts={RSVP_FORM_PARTS}
        canvas={canvas}
      />
    </GuestLookScope>
  );
  };

  return (
    <Suspense
      fallback={
        <ArrivalLoading
          look={loadingLook}
          door={{
            eyebrow: doorWords.solemn ? null : 'You’re invited',
            title: (event.display_name as string | null) ?? '',
            titleIsNames: Boolean(event.display_name),
            // The same words the page writes. (On the Maker's canvas the page
            // splits them into two named parts; a loading door has no parts.)
            meta: joinDoorMeta({
              event_date: event.event_date as string | null,
              event_date_precision: event.event_date_precision as string | null,
              venue_name: event.venue_name as string | null,
            }),
            width: 'lg',
            // The couple's mark, still: whether it plays is one of the slow reads.
            skin: hubDoorSkin({ ...doorMarkFor(event), animate: false }),
          }}
        />
      }
    >
      <InviteReplyBody />
    </Suspense>
  );
}

/**
 * 🗳 NOBODY TO REPLY AS (owner bug 2026-10-24). A signed-in account with no guest row of its own on this event — a
 * host who is not on their own list, a coordinator — or one bound to more than one row is TOLD so, here, with the way
 * back. Before, a host's Reply opened the Maker's sample guest under a real guest's name ("Gabriel dela Peña") as if
 * it were theirs to answer. Nothing is read or written for anybody.
 */
function NoReplyHere({
  slug,
  event,
  why,
}: {
  slug: string;
  event: { display_name?: unknown; event_date?: unknown; event_date_precision?: unknown; venue_name?: unknown };
  why: 'not_on_list' | 'several_rows';
}) {
  return (
    <DoorShell
      brand="foot"
      eyebrow="Your reply"
      title={(event.display_name as string | null) || 'This event'}
      titleIsNames={Boolean(event.display_name)}
      meta={joinDoorMeta({
        event_date: (event.event_date as string | null) ?? null,
        event_date_precision: (event.event_date_precision as string | null) ?? null,
        venue_name: (event.venue_name as string | null) ?? null,
      })}
      width="lg"
    >
      <div data-reply-nobody={why}>
        <DoorNotice kind="note">
          {why === 'not_on_list'
            ? 'You’re not on this event’s guest list, so there is no reply to send as you.'
            : 'Your account is on this guest list more than once, so we can’t tell which reply is yours. Ask the hosts to keep one.'}
        </DoorNotice>
        <Link className="mt-4 inline-flex min-h-[44px] items-center font-medium text-link underline-offset-2 hover:underline" href={`/${slug}`}>
          Back to the Event Hub
        </Link>
      </div>
    </DoorShell>
  );
}

/**
 * What only the FIRST one-question screen shows (`data-rsvp-context`) — the
 * walker folds it to one line from screen 2. Off, a bare fragment: the page is
 * exactly as before.
 */
function FirstScreenOnly({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <div data-rsvp-context="">{children}</div> : <>{children}</>;
}

/**
 * 🧩 ONE PART'S PIECES, HELD TOGETHER FOR THE MAKER'S CANVAS — the form and its reply-by line are the RSVP part, so
 * the marker before them needs ONE element to stand in front of. `space-y-4` is the door's own gap between its
 * children, so the pieces sit exactly where they do for a guest. Off (every guest): a bare fragment — the page is
 * exactly as before.
 */
function CanvasSection({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <div className="space-y-4">{children}</div> : <>{children}</>;
}

/**
 * 🧩 THE DATE · PLACE LINE, FOR THE MAKER'S CANVAS: the same words `joinDoorMeta` writes, each half named as the
 * hero part it is (`data-el`), so the couple can pick the Date and the Place apart. Never called for a guest.
 */
function canvasWhenWhere(event: { event_date?: unknown; event_date_precision?: unknown; venue_name?: unknown }): React.ReactNode {
  const when = joinDoorMeta({
    event_date: (event.event_date as string | null) ?? null,
    event_date_precision: (event.event_date_precision as string | null) ?? null,
    venue_name: null,
  });
  const place = ((event.venue_name as string | null) ?? '').trim();
  if (!when && !place) return undefined;
  return (
    <>
      {when ? <span data-el="date">{when}</span> : null}
      {when && place ? ' · ' : null}
      {place ? <span data-el="venue">{place}</span> : null}
    </>
  );
}

/**
 * 🧾 ONE Problems-log row when the Reply re-keys a guest or sends them to the door
 * (2026-10-12): what the browser held — pass missing (`none`), a pass for another
 * event (`other-event`), a pass that is unusable (`revoked`) — and how many passes
 * its pass book held. No token, no code, no name (lib/guest-pass-hop.ts
 * `passHopMissFault`). A link-preview robot's miss is not a guest's. Best-effort:
 * evidence never stands between a guest and their answer.
 */
async function recordReplyMiss(eventId: string, kind: 'rekey' | 'door', carriedCode: boolean): Promise<void> {
  try {
    const userAgent = (await headers()).get('user-agent');
    if (isLinkPreviewFetch(userAgent)) return;
    const { held, bookPasses } = await guestPassEvidence(eventId);
    await recordFault(
      passHopMissFault({
        rule: kind === 'rekey' ? 'reply:rekey' : 'reply:door',
        steps: ['reply', kind === 'rekey' ? 'redeem' : 'door'],
        userAgent,
        held,
        carriedCode,
        bookPasses,
      }),
    );
  } catch {
    /* evidence only */
  }
}
