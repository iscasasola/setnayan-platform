/**
 * apps/web/lib/arrival-action.ts
 *
 * ONE ACTION UNDER THE MARK, AND ITS LABEL IS THE STATUS.
 *
 * Second slice of the arrival design (owner-approved canvas, 2026-09-20). The
 * pattern every event app in the research shares: a single accented control
 * whose WORDS say where the reader stands. Before a reply it asks for one;
 * after, it states the answer and offers the change; on the day it stops asking
 * about a reply nobody can usefully give and points at the thing a guest needs
 * at a door.
 *
 * WHY ONE. The same research found the thing that separates calm from
 * templated is a single accented control per screen. The invitation already
 * carries an RSVP section, a status card and a menu; this does not add a sixth
 * thing to read, it names the one that matters at the top.
 *
 * ⚠ NOT A SECOND FIXED BAR. `GuestHubBar` was retired precisely because a
 * `fixed bottom-0 z-40` bar covered the menu whole (see the note in
 * site-body.tsx). This renders in the flow, directly under the hero.
 *
 * 🕐 THE DAY BOUNDARY IS MANILA'S. `manilaToday()` formats the current instant
 * in Asia/Manila; `new Date('YYYY-MM-DD')` is midnight UTC, which is the
 * PREVIOUS day in Manila and would flip this a full eight hours early. Both
 * sides of the comparison are therefore plain `YYYY-MM-DD` strings compared as
 * strings — no Date arithmetic anywhere in this file.
 *
 * Pure: today is passed in, so every branch is executed by a test.
 */

import type { RsvpStatus } from '@/lib/guests';
import { SITE_MENU_ANCHORS } from '@/app/[slug]/_lib/site-menu';
import { inviteReplyPath } from '@/lib/invite-arrival';

/**
 * 🔴 THE HREFS COME FROM THE PAGE'S OWN ANCHOR MAP, NOT FROM WORDS THAT READ
 * WELL. The first version of this file invented `#your-qr`, `#schedule`,
 * `#photos` and `#rsvp`; NONE of those ids exist on the invitation, so every
 * link scrolled nowhere and said nothing — a fragment link to a missing id
 * fails silently, which is the quietest failure this page can have.
 *
 * `PASS_ANCHOR` is the one id this slice adds; the rest are the ids the site
 * menu already resolves, so they cannot drift apart from the sections.
 */
export const PASS_ANCHOR = 'site-pass';

/** 🎫 The day's one button when the guest has a pass (owner 2026-12-07, drawing C2). */
export const DAY_OF_PASS_LABEL = 'Show my QR';

/**
 * The reply SHEET's anchor (`RSVP_SHEET_ANCHORS` in rsvp-sheet-state.ts pins that it opens).
 *
 * 🚪 NO GUEST DOOR POINTS HERE ANY MORE (owner 2026-10-11, "ONE REPLY FORM"):
 * every reply door opens the reply PAGE (`inviteReplyPath` — the one with the
 * Terms tick and a required answer). The sheet is drawn only in the Maker's
 * canvas, where the Maker's own "RSVP page" still opens it by this anchor
 * (`lib/maker-made-once-pages.ts`).
 */
export const REPLY_SHEET_ANCHOR = 'your-details';

export type ArrivalAction = {
  /** The accented control's words — the status, not a generic verb. */
  label: string;
  href: string;
  /** One line under the control. Null when the label says enough. */
  note: string | null;
  /** Which branch produced this, for the test and for the markup's data attribute. */
  kind: 'ask' | 'going' | 'declined' | 'day-of' | 'after';
};

export type ArrivalActionInput = {
  slug: string;
  /** The reader's own reply, or null when they are not an identified guest. */
  rsvpStatus?: RsvpStatus | null;
  /** The event's calendar date, `YYYY-MM-DD`. */
  eventDate?: string | null;
  /** `manilaToday()` — see the file note. Passed in so this stays pure. */
  today: string;
  /** Whether this guest has a QR worth showing at the door. */
  hasPass?: boolean;
  /** Where the RSVP lives on this page. */
  rsvpHref?: string;
  /**
   * Is the reply open on this page (`plan.rsvpShouldRender`)? FALSE — the
   * guest's stage is the Save the Date (owner 2026-10-11, `replyAskedInStage`),
   * or the couple switched the reply off — and no action that opens the reply
   * is offered: not "RSVP", not the status that doubles as "change it". The day
   * and after-the-day actions are not about the reply and are unaffected.
   * OPTIONAL and absent = open, so every caller written before it is unchanged.
   */
  replyOpen?: boolean;
  /**
   * 📸 Where "See the photos" lands after the day. Absent: the page's Memories anchor, as shipped. NULL: the page
   * draws no photos for this reader (a recap not yet published to them, or with no photos), so there is no
   * "See the photos" — never a button to an anchor that is not on the page (walk fault F2, 8 Dec 2026).
   */
  photosHref?: string | null;
  /**
   * 🗓 Where "Today's programme" goes for a guest with no pass, on the day. `null`: nowhere — the tabbed day draws its
   * programme as Now · Next right under this spot (the day template, 8 Dec 2026), and `#site-details` is not on that
   * page (a dead press, found in the build's own render). Absent: the one-page `#site-details`, as before.
   */
  programmeHref?: string | null;
  /**
   * 🗓 IS THE PAGE ON THE DAY? The page's own answer (`pageStage === 'event'`, the one clock — or a test event's forced
   * `?phase=event`), which outranks the calendar compare below when given: the ticket strip then shows whenever the
   * page draws the day, and never otherwise (#8907 review 2). Without it a forced day on a test event drew no ticket
   * (its date is not today, or unset), and the second day of a multi-day event read as "after". Absent = the dates
   * decide, as before.
   */
  onTheDay?: boolean;
};

function isIsoDay(v: string | null | undefined): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10));
}

/**
 * Does this action open the reply sheet? Then the page needs no OTHER "change
 * your reply" control — the Welcome's one action is it (owner 2026-10-03: each
 * control has ONE place). On the day and after, the action points elsewhere
 * and the reply stays reachable from Me.
 */
export function actionOpensReply(action: ArrivalAction | null): boolean {
  return action !== null && (action.kind === 'ask' || action.kind === 'going' || action.kind === 'declined');
}

/**
 * ✉ ME LEADS WITH THE REPLY FOR A GUEST WHO HAS NOT REPLIED (controller walk
 * 2026-10-05, live on maria-and-jose: the invite says *"Please reply below —
 * your ticket is ready once you do"*, and an unreplied guest's Me showed the
 * ticket, "Show this at the door" and "Save my ticket" — and nothing asking them
 * to reply). The landing page already holds this rule (`landingTicketOf`: the
 * ticket is full only after a Yes); Me now follows it.
 *
 * True only when the page's one action is the ASK (a reply still owed, before
 * the day) AND the reply sheet is on the page to open (`replyOpen` =
 * `plan.rsvpShouldRender`), so the button can never point at nothing. On the
 * day the action is "Show my QR", so an unreplied guest who turns up
 * keeps their ticket at the door. A plus-one keeps theirs too: their bringer
 * holds the seat, exactly as the landing shows it full (`landingTicketOf`).
 */
export function meLeadsWithReply(input: {
  action: ArrivalAction | null;
  replyOpen: boolean;
  isPlusOne?: boolean;
}): boolean {
  return input.replyOpen && !input.isPlusOne && input.action?.kind === 'ask';
}

/**
 * Resolve the one action. Returns null for a reader we have nothing specific to
 * say to — an anonymous visitor keeps the page's existing public call to action
 * rather than being given a second, weaker one.
 */
export function resolveArrivalAction(input: ArrivalActionInput): ArrivalAction | null {
  const action = arrivalActionOf(input);
  return input.replyOpen === false && actionOpensReply(action) ? null : action;
}

function arrivalActionOf(input: ArrivalActionInput): ArrivalAction | null {
  const rsvp = input.rsvpStatus ?? null;
  if (rsvp === null) return null;

  // 🚪 THE ONE REPLY FORM (owner 2026-10-11): the reply PAGE — the Terms tick, an
  // answer required — never a second form in a sheet over the page. (It was the
  // sheet's anchor, `/{slug}#your-details`, from 2026-10-01.)
  const rsvpHref = input.rsvpHref ?? inviteReplyPath(input.slug);
  const day = isIsoDay(input.eventDate) ? input.eventDate.slice(0, 10) : null;
  const today = isIsoDay(input.today) ? input.today.slice(0, 10) : null;

  // String comparison, both sides YYYY-MM-DD in Manila. See the file note.
  const isToday = input.onTheDay ?? (day !== null && today !== null && today === day);
  const isAfter = !isToday && day !== null && today !== null && today > day;

  if (isToday && rsvp !== 'declined') {
    return input.hasPass
      ? {
          // 🎫 "Show my QR" (owner 2026-12-07, the approved day-of drawing C2): the
          // button on Live's ticket strip — the guest's own words, the code they show.
          label: DAY_OF_PASS_LABEL,
          href: `/${input.slug}#${PASS_ANCHOR}`,
          // ✂ No explainer under it (owner 2026-10-03, "too much going on";
          // BUILD_PROMPTS rule 13: no small grey explainer captions).
          note: null,
          kind: 'day-of',
        }
      : input.programmeHref === null
        ? null
        : {
          label: 'Today’s programme',
          href: input.programmeHref ?? `/${input.slug}#${SITE_MENU_ANCHORS.details}`,
          note: null,
          kind: 'day-of',
        };
  }

  if (isAfter) {
    if (input.photosHref === null) return null;
    return { label: 'See the photos', href: input.photosHref ?? `/${input.slug}#${SITE_MENU_ANCHORS.gallery}`, note: null, kind: 'after' };
  }

  /* ☝ ONE CONTROL, NOT TWO TO ONE PLACE (owner 2026-10-03, on the live hub:
     "too many buttons"). "You're going" and a "Change" beside it both opened
     the SAME reply sheet; the status label is the door, so it stands alone. */
  if (rsvp === 'attending') {
    return { label: 'You’re going', href: rsvpHref, note: null, kind: 'going' };
  }

  if (rsvp === 'declined') {
    return { label: 'You said you can’t make it', href: rsvpHref, note: null, kind: 'declined' };
  }

  // 'pending' and 'maybe' both still owe the couple an answer.
  return {
    label: 'RSVP',
    href: rsvpHref,
    note: rsvp === 'maybe' ? 'You answered “maybe” — they’d love to know either way.' : null,
    kind: 'ask',
  };
}
