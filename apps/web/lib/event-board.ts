/**
 * event-board.ts — the two shelves of the account's events board, and the one
 * question a card has to answer before you press it.
 *
 * ── WHY THIS MODULE EXISTS ──────────────────────────────────────────────────
 * Two facts about the launcher board were decided in the page body, where
 * nothing could watch them:
 *
 *  1. WHICH SHELF. A finished event was hidden behind a `?show=all` query
 *     param. Owner 2026-08-13: split the board into COMING UP and FINISHED as
 *     two ALWAYS-PRESENT sections. **A thing you have to switch on reads as a
 *     thing that might not be there** — and prod's one finished event (a
 *     wedding whose day has passed) was exactly that: somebody's memories,
 *     behind a toggle. The definition of "finished" is unchanged; only the
 *     shelf it lands on and whether that shelf exists.
 *
 *  2. WHICH DOOR. `member_type` decides what a person can press. The couple's
 *     event dashboard admits `member_type = 'couple'` ONLY (see
 *     app/dashboard/[eventId]/layout.tsx) — so linking an INVITED person there
 *     is a 404 shown to somebody who was told they belong. Session 8 found
 *     that exact harm on an Alaala card 2026-08-12 and deliberately did not
 *     propagate it; `eventBoardHref` is where that decision now lives so the
 *     next surface inherits it instead of re-deriving it.
 *
 * 🔑 A GUEST'S EVENT PAGE IS THE PUBLIC ADDRESS, NOT A DASHBOARD. `/{slug}`
 * (and its `/{slug}/hub`) already show a guest their photos, their table and
 * their RSVP, and carry NO money or plan surfaces at all — absent, not
 * present-and-refused. Nothing new is built for the invited case; the card
 * simply stops pointing at a door that would slam.
 *
 * 🎟 AND THE PAGE RECOGNISES THEM FROM THEIR SEAT, NOT FROM A COOKIE. Guest
 * identity there was a cookie with a HARD 60-day life carrying exactly ONE event
 * id and no sliding refresh — so with save-the-dates going out 6–12 months ahead,
 * the ORDINARY invited guest was a stranger on the page by the wedding day, and
 * anyone invited to two events could only be recognised on one at a time. On a
 * `private` event (3 of 5 in prod) they met a screen telling them to scan the QR
 * they had already scanned. The page's own visibility gate now also admits a
 * signed-in person holding a seat on that event — see lib/guest-membership-session.ts.
 *
 * 🚨 THIS HREF MUST STAY A PLAIN PAGE. A first cut pointed it at a
 * `/{slug}/enter` GET route handler that minted the guest cookie — and a
 * Next.js `<Link>` PREFETCHES, so a card merely scrolling into view executed the
 * mint. For somebody invited to two weddings that silently rewrote which one
 * their single cookie named: standing at wedding A, B's card comes into view, and
 * going back to A they are a stranger. This repo had already written the rule
 * down for sign-out — *"a row that can sign you out by being NEAR the pointer"* —
 * and a form is what it used instead. **Never put a side effect behind a card.**
 *
 * 🪤 A SLUG CAN BE NULL AND ONE IS IN PROD TODAY (4 of 5 events have a slug;
 * the finished wedding is the one that does not). `eventBoardHref` returns
 * NULL for that case rather than `/null` — the caller renders the card without
 * a link. An invited person with nowhere to go is a true statement; a link to
 * `/null` is a broken product.
 *
 * ⚠ NOT A ZERO-CLAIM MODULE. `fetchUserEvents` graceful-degrades to `[]` on
 * EVERY error including RLS denial (lib/events.ts, 6th-pass hotfix 2026-05-23),
 * so a caller can never tell "no invited events" from "the read failed". Callers
 * must therefore never print a measured count of invited events, and the empty
 * FINISHED shelf must say what the shelf is FOR, never that you have none.
 */
import { knownEventDay, lastPossibleEventDay } from '@/lib/event-date-words';
import type { EventWithRole } from './events';

/**
 * The three states a board card can be in.
 *
 * `helper` joined 2026-09-29: a person seated on the event as a Limited helper
 * or a hired planner. Before it, their event was on NOBODY's board — theirs
 * included — so the only way in was the notice that told them they had been
 * added. Owner 2026-09-28 named the card: "You help with this".
 */
export type EventStance = 'organiser' | 'invited' | 'helper';

/**
 * Which member types reach this board, and as what.
 *
 * `couple` is the canonical organiser member_type for EVERY event kind, not
 * just weddings (see app/onboarding/simple/actions.ts: "the canonical
 * 'organizer' member_type (event-agnostic)").
 *
 * `guest` is written by the scan-to-join flow (app/join/[eventId]/actions.ts),
 * by account linking (lib/link-guest-account.ts · lib/event-account-link.ts)
 * and by auto-surface (lib/account-autosurface.ts) — so invited memberships are
 * a real, reachable product state even though prod holds none today.
 *
 * `coordinator` → `helper`. A Limited helper (seat kind `viewer`, read-only at
 * the database) and a hired planner. Their door is the event dashboard, which
 * admits an accepted, unremoved `event_moderators` seat — and that is no longer
 * a guess: since 2026-09-28 `sync_delegate_membership` is the ONLY writer of a
 * `coordinator` membership, minting it with the live seat and deleting it when
 * the seat goes (grep `'coordinator'::public.member_type` in
 * supabase/migrations — one function). So a coordinator row IS a live seat.
 * This entry was absent until then, and the cost was that a helper's event
 * appeared on no board at all.
 *
 * `vendor` stays DELIBERATELY ABSENT — a supplier has its own doorway (the
 * shop console), and a booking is not a seat on the event.
 */
const STANCE_BY_MEMBER_TYPE: Partial<
  Record<EventWithRole['member_type'], EventStance>
> = {
  couple: 'organiser',
  guest: 'invited',
  coordinator: 'helper',
};

export function eventStance(
  memberType: EventWithRole['member_type'],
): EventStance | null {
  return STANCE_BY_MEMBER_TYPE[memberType] ?? null;
}

/**
 * 📌 "N planning" — THE ONE COUNT (L5 · C6). An event the account was only INVITED to is not one it is planning:
 * Unihome said "3 planning" for an account that runs two and was asked to one. Both readers of that number
 * (the Unihome Events tally and the Events-segment pinned row, `readHomeEventCounts`) call this.
 */
export function planningCountOf(events: ReadonlyArray<Pick<EventWithRole, 'member_type'>>): number {
  return events.filter((e) => eventStance(e.member_type) !== 'invited').length;
}

/**
 * What the card SAYS. Present tense, second person, and it names the thing the
 * person did — not the row's member_type, which means nothing to them.
 */
export function stanceLabel(stance: EventStance): string {
  switch (stance) {
    case 'organiser':
      return 'You organise this';
    case 'helper':
      return 'You help with this';
    case 'invited':
      return 'You’re invited';
  }
}

/**
 * Where the card GOES — the whole point of naming the stance.
 *
 * organiser → the event dashboard, which admits them.
 * helper    → the event dashboard too: its layout admits an accepted seat, and
 *             a Limited helper sees it read-only (the edit gates and the RLS
 *             refuse their writes — see `is_limited_helper`).
 * invited   → the event's own public address: a PLAIN PAGE, safe to prefetch,
 *             which recognises them from their seat. NULL when the host has not
 *             opened a public address yet (a real prod state), so the caller
 *             renders no link at all.
 *
 * ⚠ NEVER RETURN A ROUTE-HANDLER PATH FROM HERE. Every value this function
 * produces ends up as the `href` of a `<Link>`, and App Router prefetches those —
 * so a handler with a side effect runs when a card scrolls past. A guard resolves
 * each href to a file and requires `page.tsx`, never `route.ts`.
 */
export function eventBoardHref(event: {
  event_id: string;
  slug?: string | null;
  member_type: EventWithRole['member_type'];
}): string | null {
  const stance = eventStance(event.member_type);
  if (stance === 'organiser' || stance === 'helper') {
    return `/dashboard/${event.event_id}`;
  }
  if (stance !== 'invited') return null;
  const slug = event.slug?.trim();
  return slug ? `/${slug}` : null;
}

/**
 * The SAME stance question, asked by a card that opens an ALBUM rather than the
 * event's front page — Library › Photos & Videos.
 *
 * organiser → the Papic studio, the album surface the dashboard already admits
 *             them to.
 * invited   → the event's own public address. `/{slug}` is where an invited
 *             person's tagged photos already live; the studio is host-only, so
 *             pointing them at it is the 404 this module exists to stop.
 *
 * ⚠ THE SLUG PASSED HERE MUST BE THE EVENT'S ACTUAL ADDRESS, NOT A SHARE-GATED
 * ONE. `Album.slug` in the Library data layer is deliberately narrowed to
 * EFFECTIVELY-PUBLIC events because it anchors a broadcast Facebook link — a
 * different question with a different right answer. Reusing that value here
 * would strip the link from an invited person on an unlisted or not-yet-launched
 * wedding they can open perfectly well. Two questions, two values.
 */
export function eventAlbumHref(event: {
  event_id: string;
  slug?: string | null;
  member_type: EventWithRole['member_type'];
}): string | null {
  const stance = eventStance(event.member_type);
  if (stance === 'organiser') return `/dashboard/${event.event_id}/memories`; // the album is Memories (the Papic page is gone)
  // ⚠ A HELPER GETS NO ALBUM LINK, deliberately — not an oversight. The Papic
  // studio is the host's album tool and nobody has decided a Limited helper
  // belongs in it; the card's own door (the dashboard) is where they go.
  if (stance !== 'invited') return null;
  const slug = event.slug?.trim();
  return slug ? `/${slug}` : null;
}

/**
 * What to SAY when there is no href — because silence reads as an unfinished
 * feature, and the board's existing "Ask an organizer to add you to this event"
 * is a lie told to somebody who was already added.
 *
 * The distinction that matters: a person with NO membership needs to be let in;
 * an invited person whose host has not opened a page yet is already in and has
 * nothing to press. Those are different sentences.
 */
export function stanceClosedReason(
  memberType: EventWithRole['member_type'],
): string {
  return eventStance(memberType) === 'invited'
    ? 'You’re invited — the organizer hasn’t opened this event’s page yet.'
    : 'Ask an organizer to add you to this event.';
}

/**
 * PH-local "today" as an ISO date. The board's finished/coming-up boundary is a
 * CALENDAR DAY in the venue's country, never an instant — a wedding is not
 * "finished" at 08:00 PH because it is still yesterday in UTC.
 * (See the 2026-08-04 wall-clock-vs-instant sweep.)
 */
export function manilaTodayISO(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

/**
 * Finished = archived OR the event's locked date has passed. Unchanged from the
 * definition that shipped in the launcher body — only its home moved.
 *
 * Deliberately reads `event_date` (the LOCKED date) and never a candidate day:
 * a guess must not move somebody's celebration onto the Finished shelf.
 */
/** The last day of an event as the board counts it: its end date, else the last day its date can still be. */
export function lastDayOf(e: { event_date?: string | null; event_end_date?: string | null; event_date_precision?: string | null }): string | null {
  return e.event_end_date?.slice(0, 10) || lastPossibleEventDay(e.event_date, e.event_date_precision);
}

export function isFinishedEvent(
  event: Pick<EventWithRole, 'event_date'> & {
    /* ⚠ NULLABLE, because the COLUMN is. `EventWithRole.archived` is typed
       `boolean`, but `events.archived` is nullable and the public profile reads
       it as `boolean | null` — so a caller holding a real row could not pass it
       in. The body below has always treated null as "not archived" (a falsy
       check, not an equality); only the signature disagreed, and it blocked
       `splitComingUpAndPast` from compiling at all. Widening the type changes
       no behaviour and no existing caller. */
    archived: boolean | null;
    event_end_date?: string | null;
    event_date_precision?: string | null;
  },
  todayISO: string,
): boolean {
  if (event.archived) return true;
  // A celebration that spans several days is not finished on its first day.
  // `event_end_date` is the last day when the type allows a range (see
  // event-type-profile.ts) — the SAME value the full-res retention floor reads,
  // so "when did this end" has one answer in the product, not two. Prod holds
  // no ranged event today, so this is provably behaviour-neutral right now and
  // correct the first time somebody sets one.
  // 📅 Only a month or a year picked: it is over after the last day it can still be, never after its stand-in first day.
  const lastDay = lastDayOf(event);
  return !!lastDay && lastDay < todayISO;
}

/**
 * Whole calendar days from `todayISO` to `eventDateISO`. NULL when either is
 * unreadable.
 *
 * 🔴 WHY THIS EXISTS, AND IT WAS A LIVE BUG FOR THE LENGTH OF ONE PR.
 * The board's shelf boundary and the countdown ON THE SAME CARD were reducing
 * "now" with two different clocks: `manilaTodayISO()` collapses the instant in
 * **Asia/Manila**, while `lib/checklist.daysUntilEvent` collapses it with
 * `startOfDay(new Date())` — the **SERVER's** clock, which is UTC on Vercel.
 * Between Manila 00:00 and 08:00 the Manila calendar day is already one ahead of
 * the UTC one, so:
 *
 *     06:00 Manila on 12 Dec, event_date = 2026-12-12
 *       shelf  → "Coming up"      (manilaTodayISO = 2026-12-12) ✅
 *       card   → "Tomorrow"       (daysUntilEvent = 1)          ❌
 *
 * **On the morning of the wedding the card said "Tomorrow"** — measured, both
 * ways: under `TZ=UTC` it reads "Tomorrow", under `TZ=Asia/Manila` it reads
 * "Happening today". So it is correct on a Philippine laptop and wrong in
 * production, which is the mirror image of the 2026-08-04 sweep's trap and hides
 * from exactly the person most likely to test it.
 *
 * 🔑 THE FIX IS ONE CLOCK, NOT A BETTER ONE. Both sides are day STRINGS parsed
 * identically, so the arithmetic has no ambient timezone to disagree with — and
 * the `todayISO` passed in is the very same value the shelf split used, not
 * another derivation of it.
 */
export function daysUntilEventDay(
  eventDateISO: string | null | undefined,
  todayISO: string,
): number | null {
  const day = (iso: string | null | undefined): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };
  const a = day(eventDateISO);
  const b = day(todayISO);
  if (a === null || b === null) return null;
  return Math.round((a - b) / 86_400_000);
}

export type EventBoard = {
  /** Date DESCENDING (furthest future first), UNDATED AT THE TAIL. */
  comingUp: EventWithRole[];
  /** Most recent past first → oldest last. */
  finished: EventWithRole[];
};

/**
 * Split the account's memberships into the board's two shelves.
 *
 * Ordering is the 2026-07-13 timeline rule, preserved verbatim: newest at the
 * top, older as you scroll down, across the coming-up → finished boundary.
 *
 * "Date to be set" is a REAL STATE, not a missing value — an undated event sits
 * at the TAIL of Coming up (it has not happened, so it is certainly not
 * finished) and the card prints that phrase rather than a blank.
 *
 * Rows whose member_type has no stance (vendor · coordinator) are dropped:
 * this board is the collection of events you organise or were invited to.
 */
export function splitEventBoard(
  events: readonly EventWithRole[],
  todayISO: string,
): EventBoard {
  const mine = events.filter((e) => eventStance(e.member_type) !== null);
  const dateKey = (e: EventWithRole) => e.event_date?.slice(0, 10) ?? '';

  const comingUp = mine
    .filter((e) => !isFinishedEvent(e, todayISO))
    .sort((a, b) => {
      const da = dateKey(a);
      const db = dateKey(b);
      // ⚠ These two undated branches are BELT-AND-BRACES, not the mechanism:
      // with the DESCENDING compare below, an empty key already sorts last on
      // its own. They are kept because they state the intent, and because they
      // are what would still hold the tail position if the direction ever
      // changed. Measured 2026-08-13: flipping only one of them changes no
      // observable order, so no guard fires on it — what the guard watches is
      // the RESULT (undated last), which a direction flip does break.
      if (!da && !db) return 0;
      if (!da) return 1; // undated → tail
      if (!db) return -1;
      return da < db ? 1 : da > db ? -1 : 0; // latest date first
    });

  const finished = mine
    .filter((e) => isFinishedEvent(e, todayISO))
    .sort((a, b) => {
      const da = dateKey(a);
      const db = dateKey(b);
      return da < db ? 1 : da > db ? -1 : 0; // most recent past first
    });

  return { comingUp, finished };
}

/**
 * De-duplicate across two membership reads. A person can hold BOTH a couple row
 * and a guest row on one event (the couple of one wedding can scan into it as a
 * guest to test their own QR) — the organiser stance wins, because it is the
 * door that opens onto more.
 */
export function mergeBoardMemberships(
  organiser: readonly EventWithRole[],
  invited: readonly EventWithRole[],
  /** Helper seats (member_type `coordinator`). They outrank an invitation —
   *  the dashboard is the door that opens onto more — and yield to organiser. */
  helping: readonly EventWithRole[] = [],
): EventWithRole[] {
  const byId = new Map<string, EventWithRole>();
  for (const e of invited) byId.set(e.event_id, e);
  for (const e of helping) byId.set(e.event_id, e); // helper overwrites invited
  for (const e of organiser) byId.set(e.event_id, e); // organiser overwrites all
  return [...byId.values()];
}

/**
 * IS THIS INVITATION STILL ON THE GUEST LIST? An invited card is only true while
 * the guest row it was saved from is live.
 *
 * 🔑 THE INCIDENT (live test, 2026-10-02): a host removed a guest, the account
 * that had saved the invitation kept its membership, and its Home still said
 * "You're invited" — onto a hub that answered "You're not on the guest list".
 * The database now ends that membership when the row is removed (trigger
 * `a_deleted_guest_ends_its_account_link`, migration
 * `…_a_deleted_guest_ends_its_account_link.sql`); this is the defence in depth
 * on the READ, so a membership the trigger did not catch still never renders.
 *
 * `seat` is the membership's guest row read through the ACCOUNT'S OWN session.
 * RLS `guest_reads_own_row` admits it only while `deleted_at IS NULL`, so a
 * removed row reads back as null — the same answer the hub's gate gives.
 *
 * Only a `guest` membership WITH a guest_id is judged: an organiser / helper
 * card is not an invitation, and a guest membership with no row named has no
 * row to have been removed.
 */
export function anInvitationStillOnTheList(row: {
  member_type: EventWithRole['member_type'];
  guest_id?: string | null;
  seat?: unknown;
}): boolean {
  if (row.member_type !== 'guest') return true;
  if (!row.guest_id) return true;
  return row.seat != null;
}

/* 🎉 A WEDDING DOES NOT VANISH THE MORNING AFTER (owner, 19 Dec 2026, the day after Cale-Ice: "why is the Cale-Ice
   gone?" → "Show recent events"). All keeps a celebrated event for 30 days after its last day — the photos, the
   thank-yous and the guests' memories are still being made. After that it lives under Celebrated only. The same 30 days
   a couple's ONLY event still opens straight into it — its own page is the after-the-day summary (`landingJumpTarget`). */
export const YOURS_RECENT_DAYS = 30;
/** True when `lastDayISO` (the event's last day) is before today and no more than `YOURS_RECENT_DAYS` ago. */
export function celebratedRecently(lastDayISO: string | null | undefined, todayISO: string): boolean {
  if (!lastDayISO) return false;
  const last = Date.parse(`${lastDayISO.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${todayISO.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(last) || Number.isNaN(today)) return false;
  const days = Math.round((today - last) / 86_400_000);
  return days >= 1 && days <= YOURS_RECENT_DAYS;
}

/**
 * The launcher's landing rule: which event (if any) should `/dashboard` jump
 * straight into, instead of showing the board?
 *
 * Returns the event_id to jump to, or NULL to land on the board.
 *
 * 🔑 OWNER 2026-09-19 (live, as the groom on one wedding who organises another):
 * the rail said **Events 2**, and pressing it dropped him inside ONE wedding —
 * *"shouldn't it let me pick which event first?"*. The rule decided the jump
 * from the ORGANISER-only set (1 event) while the board and the rail counted
 * every membership (2). The 2026-07-04 auto-jump was written for a person with
 * ONE event; it is kept exactly for that person and nobody else:
 *
 *   • the WHOLE board — organiser AND invited, non-archived, with a stance —
 *     holds exactly ONE card. Two cards means there is a choice to make, and
 *     the board is where you make it. A finished second card counts: it is on
 *     the board (the collection, owner 2026-08-11) and the rail counts it;
 *   • that one card is the person's OWN (organiser): an invited card's door is
 *     the public page, not a dashboard, and no jump ever went there;
 *   • and it is still UPCOMING — a finished event is kept, not planned
 *     (owner 2026-08-11), so they land on the collection. EXCEPT the first
 *     30 days after it (owner 2026-12-19, `celebratedRecently`): its own page
 *     is then the after-the-day summary, and that is where they land.
 *
 * Put-away (archived) rows are off the board and do not count. Pure — no
 * clock, no I/O — so the guard executes it rather than grepping for it.
 */

export function landingJumpTarget(
  board: readonly EventWithRole[],
  todayISO: string,
): string | null {
  const cards = board.filter(
    (e) => !e.archived && eventStance(e.member_type) !== null,
  );
  if (cards.length !== 1) return null;
  const only = cards[0]!;
  if (eventStance(only.member_type) !== 'organiser') return null;
  // 🎉 Just celebrated (owner, 19 Dec 2026: "it should go to the post event edit already"): the event's own page is the
  // after-the-day summary, so the couple lands there for 30 days. Older than that, or put away, they land on the board.
  if (isFinishedEvent(only, todayISO)) {
    const lastDay = lastDayOf(only);
    return celebratedRecently(lastDay, todayISO) ? only.event_id : null;
  }
  return only.event_id;
}

/**
 * The FINISHED shelf, split by whether this account has turned the celebration
 * into a story yet (owner 2026-08-20: *"your story should be also integrated in
 * my events since we have a place there for finished. change it to unpublished
 * and published. They get to choose on the unpublish which they will make a
 * story of."*).
 *
 * 🔑 THE TWO WORDS DESCRIBE THE STORY, NOT THE CELEBRATION. A finished day is
 * finished either way; what is unpublished is the chapter about it. That is why
 * the shelves say what they are for in a sentence and never call a wedding
 * "unpublished" on its own.
 *
 * `storyEventIds` is the set of event ids this account has a POSTED chapter
 * for. It must be read with an error check by the caller: an unmeasured read
 * looks exactly like "no stories yet" and would move every finished celebration
 * onto the unpublished shelf with a Write-the-story button beside a story that
 * already exists. When the read fails, callers pass `null` and get ONE shelf
 * back — the state the board has today — rather than a confident wrong split.
 */
export function splitFinishedByStory(
  finished: readonly EventWithRole[],
  storyEventIds: ReadonlySet<string> | null,
): { unpublished: EventWithRole[]; published: EventWithRole[]; measured: boolean } {
  if (!storyEventIds) {
    return { unpublished: [...finished], published: [], measured: false };
  }
  return {
    unpublished: finished.filter((e) => !storyEventIds.has(e.event_id)),
    published: finished.filter((e) => storyEventIds.has(e.event_id)),
    measured: true,
  };
}

/**
 * May THIS account write the story of this celebration?
 *
 * Only the organiser. A guest's finished celebration still belongs on their
 * board — it is their memory — but the event's story page admits an accepted
 * host only, so offering a guest that button is a door onto a refusal.
 *
 * ⚠ THE CHIP CHANGED DESTINATION ON 2026-08-22 and this answer did not have to.
 * It used to open the Storyteller composer, whose picker also excluded a guest;
 * it now opens the event's own story page, whose editor also excludes a guest.
 * Same audience, different reason — stated so a future reader does not think
 * this function is still reasoning about the chapter picker.
 *
 * ⚠ A booked supplier MAY write a chapter about a day (owner 2026-08-15) and is
 * deliberately not offered here: a supplier's celebrations do not reach this
 * board at all (`STANCE_BY_MEMBER_TYPE` has no `vendor` entry). A HELPER is
 * not offered it either: the story page admits the event's hosts.
 */
export function canWriteStoryFor(event: {
  member_type: EventWithRole['member_type'];
}): boolean {
  return eventStance(event.member_type) === 'organiser';
}

/**
 * Is this celebration happening RIGHT NOW — today, in the venue's calendar day?
 *
 * 🔑 THE THREE SHELVES ARE ONE TIMELINE, SO THEY MUST SHARE ONE READING OF
 * "TODAY". `isFinishedEvent` already answers "is it behind us" from the LAST
 * day; this answers "are we inside it" from the same pair of values, so a
 * ranged celebration is `happening` on every one of its days rather than only
 * its first. Deriving the two independently is how a wedding ends up on two
 * shelves at once, or on none.
 *
 * A put-away celebration is never `happening`: the person has said they do not
 * want to see it, and the loudest row on the board is not where that gets
 * overruled. `splitPlanningShelves` is what surfaces those, behind a switch.
 */
export function isHappeningNow(
  event: Pick<EventWithRole, 'event_date' | 'archived'> & {
    event_end_date?: string | null;
    event_date_precision?: string | null;
  },
  todayISO: string,
): boolean {
  if (event.archived) return false;
  const firstDay = knownEventDay(event.event_date, event.event_date_precision);
  if (!firstDay) return false; // "Date to be set" is not today.
  const lastDay = event.event_end_date?.slice(0, 10) || firstDay;
  return firstDay <= todayISO && lastDay >= todayISO;
}

export type PlanningShelves = {
  /** Running today. Absent from the board entirely when empty. */
  happeningNow: EventWithRole[];
  /** Ahead of them and not put away — the shelf they actually work in.
   *  Soonest first, undated last (`orderSoonestFirst`). */
  planning: EventWithRole[];
  /**
   * Put away, of any date. Rendered ONLY when the person asks for them.
   * Kept as its own list rather than merged into `planning` so the count can be
   * printed beside the switch: a hidden thing whose number is unknown reads as
   * a thing that might be gone.
   */
  putAway: EventWithRole[];
};

/**
 * Split what used to be the single "Coming up" shelf into the three the owner
 * asked for (2026-08-21).
 *
 * ⚠ `isFinishedEvent` IS DELIBERATELY NOT TOUCHED, and that is load-bearing.
 * It answers "is this behind us" for the landing rule, the album href and the
 * story split as well as for this board, and it treats `archived` as finished.
 * Putting an event away therefore drops it onto the Untold shelf today —
 * visible, which is the opposite of what "put away" means to the person who
 * pressed it. Rather than redefine a resolver four other features read, this
 * lifts put-away rows OUT of every shelf here, at the board, and hands them
 * back only when the switch is on. The answer to "when is an event over" is
 * unchanged; the answer to "what am I shown" is what moved.
 *
 * @param comingUp the not-yet-finished half of `splitEventBoard`
 * @param finished the finished half — read ONLY to recover put-away rows, which
 *   `isFinishedEvent` files here regardless of their date
 */
export function splitPlanningShelves(
  comingUp: readonly EventWithRole[],
  finished: readonly EventWithRole[],
  todayISO: string,
): PlanningShelves {
  const putAway = [...comingUp, ...finished].filter((e) => !!e.archived);
  const live = comingUp.filter((e) => !e.archived);
  return {
    happeningNow: live.filter((e) => isHappeningNow(e, todayISO)),
    planning: orderSoonestFirst(live.filter((e) => !isHappeningNow(e, todayISO))),
    putAway,
  };
}

/**
 * THE PLANNING SHELF RUNS SOONEST FIRST, UNDATED LAST (owner-approved
 * 2026-09-24, the collection template — "Soonest first, undated last").
 *
 * ⚖ THIS REVERSES THE 2026-07-13 TIMELINE ORDER *FOR PLANNING ONLY*. That rule
 * (newest at the top, a Facebook-style feed) still orders `splitEventBoard`'s
 * `comingUp` and the finished shelves, and its own test still holds it. Planning
 * is now a collection you work through, and the celebration that needs you
 * next is the one nearest in time — so it leads, and a person with twenty
 * events does not scroll past next year's to find next week's.
 *
 * "Date to be set" stays a REAL STATE at the tail: an undated event has not
 * happened, so it is planning, but nothing is sooner than a date.
 *
 * Stable: two celebrations on one day keep the order they arrived in.
 */
export function orderSoonestFirst<T extends { event_date: string | null }>(
  rows: readonly T[],
): T[] {
  const key = (e: T) => e.event_date?.slice(0, 10) ?? '';
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const da = key(a.row);
      const db = key(b.row);
      if (!da && !db) return a.i - b.i;
      if (!da) return 1; // undated → tail
      if (!db) return -1;
      if (da !== db) return da < db ? -1 : 1; // soonest first
      return a.i - b.i;
    })
    .map(({ row }) => row);
}

/**
 * The finished shelves, with put-away rows removed.
 *
 * Same reason as above: a person who put a celebration away should not meet it
 * on Untold either. It is one rule — "put away means hidden from the board" —
 * and it is applied in one place so a sixth shelf cannot forget it.
 */
export function boardFinished(
  finished: readonly EventWithRole[],
): EventWithRole[] {
  return finished.filter((e) => !e.archived);
}

export type DateClash = {
  /** The day they collide on, ISO. */
  dayISO: string;
  /** Display names, board order, at least two. */
  names: string[];
};

/**
 * Two celebrations this person is on that fall on the SAME DAY.
 *
 * 🔑 IT ANSWERS FROM WHAT IS ALREADY ON THE BOARD — no extra read. Every row
 * here was fetched to be rendered anyway, so the warning costs one pass over an
 * array, and it can never disagree with the cards beside it.
 *
 * ⚠ IT IS ABOUT THE PERSON, NOT THE VENUE OR THE SUPPLIER. A clash here means
 * "you are expected in two places", which is true whether they organise both,
 * were invited to both, or one of each — so stance is deliberately ignored.
 * Supplier double-booking is a different question with its own answer already
 * (the vendor calendar's day states); do not fold the two together.
 *
 * A ranged celebration collides on EVERY day it covers, so a three-day reunion
 * that swallows a birthday is caught. Undated rows never collide: "Date to be
 * set" is a real state, and warning about a day nobody has chosen would be
 * inventing the conflict.
 */
export function findDateClashes(
  events: readonly EventWithRole[],
): DateClash[] {
  const byDay = new Map<string, string[]>();
  for (const e of events) {
    const first = knownEventDay(e.event_date, e.event_date_precision);
    if (!first) continue;
    const last = e.event_end_date?.slice(0, 10) || first;
    // Walk the range, capped so a mistyped year cannot spin here. 400 days is
    // longer than any celebration and shorter than a runaway.
    for (let d = first, guard = 0; d <= last && guard < 400; guard++) {
      const seen = byDay.get(d);
      if (seen) {
        if (!seen.includes(e.display_name)) seen.push(e.display_name);
      } else {
        byDay.set(d, [e.display_name]);
      }
      d = nextDayISO(d);
      if (!d) break;
    }
  }
  return [...byDay.entries()]
    .filter(([, names]) => names.length > 1)
    .map(([dayISO, names]) => ({ dayISO, names }))
    .sort((a, b) => (a.dayISO < b.dayISO ? -1 : a.dayISO > b.dayISO ? 1 : 0));
}

/** The calendar day after `iso`, or '' if it is unreadable. Pure string date
 *  arithmetic through UTC so no ambient timezone can shift the day. */
function nextDayISO(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
