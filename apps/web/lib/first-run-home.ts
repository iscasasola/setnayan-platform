import type { EventTodayAsk } from '@/lib/event-today';
import { budgetPageHref } from '@/lib/pillar-parts';
import { peopleWithAccessHref } from '@/lib/people-with-access-href';
import { detailsDoorHref } from '@/lib/maker-details-items';
import { routes } from '@/lib/routes';

/**
 * 🧭 THE GUIDED FIRST LOGIN'S ROWS ON HOME (DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN" + "THE 8 QUESTIONS";
 * drawing `guided_first_login_2026-12-07` § Home). The wedding asks three questions; what it no longer asks is a
 * "Needs you today" row of the ONE list (`lib/event-today.ts`), each opening its page at the thing to do, each gone
 * once answered:
 *
 *   Write your Love Story ...... PINNED FIRST until a moment WITH WORDS is kept (answer 6) — a doorway (step 7)
 *   Invite <partner> to co-host  until a second host is on the event (answer 8: never invited inside the run)
 *   Pick your ceremony ......... while `ceremony_type_locked_at` is null ("Not decided yet")
 *   About how many guests? ..... while `estimated_pax` is null (the starting size is never their answer)
 *   Set your budget ............ while there is no target ("Not set", never ₱0)
 *   Add a cover photo .......... while the guided plan's cover step is left
 *   Choose your look ........... while the guided plan's look step is left
 *
 * Pure: the reads are `lib/first-run-home.server.ts` and the page's own. A read that failed is ONE row that says so —
 * never a quiet nothing that reads as "all set".
 */

/** The one read behind the rows (`readFirstRunHome`). null = not for this event or viewer (no rows at all). */
export type FirstRunHomeRead =
  | {
      ok: true;
      /** The host tour's first run is still on (`host_spotlight_v1` not yet seen): the Love Story row opens the
          standalone Love Story page, where the run's stops are (`?run=1`). */
      runOn: boolean;
      loveStoryKept: boolean;
      ceremonyLocked: boolean;
      /** A second host (couple seat) is on the event. */
      partnerJoined: boolean;
      /** The other half of the couple, as the guest list has them ("Marco"); null when unknown. */
      partnerName: string | null;
    }
  | { ok: false };

/** A guided-plan step's state as Home's guide read it (`readHomeGuide`); null = not read / not for this viewer. */
export type FirstRunGuideStates = { hero: 'done' | 'left' | 'check' | null; theme: 'done' | 'left' | 'check' | null } | null;

/** The tour anchors the rows carry (`lib/tours.ts` host_spotlight_v1, steps 6 and 7). */
export const FIRST_RUN_SETUP_ANCHOR = 'home-setup';
export const FIRST_RUN_LOVE_STORY_ANCHOR = 'home-love-story';

/** The Love Story page; in the run, its standalone page (the Maker would pause the run's stops). */
export function loveStoryRowHref(eventId: string, runOn: boolean): string {
  return `/dashboard/${eventId}/website/our-story${runOn ? '?run=1' : ''}`;
}

export function firstRunHomeRows(i: {
  eventId: string;
  read: FirstRunHomeRead | null;
  /** `events.estimated_pax` from Home's own row. */
  pax: number | null | undefined;
  /** The budget target in pesos: a number, null = known NOT set, undefined = not shared with this viewer or not read. */
  budgetTargetPhp: number | null | undefined;
  guide: FirstRunGuideStates;
}): EventTodayAsk[] {
  const { eventId: e, read } = i;
  if (!read) return [];
  if (!read.ok) {
    return [{ key: 'unread:first-run', title: 'Your setup couldn’t load', line: 'Try again', icon: 'warn', href: null, unread: true, reload: true }];
  }
  const rows: EventTodayAsk[] = [];
  const setup = (r: Omit<EventTodayAsk, 'tour' | 'href'> & { href: string; verb: string }): EventTodayAsk => {
    const { verb, ...row } = r;
    return { ...row, tour: FIRST_RUN_SETUP_ANCHOR, door: { label: verb, href: r.href } };
  };

  if (!read.loveStoryKept) {
    rows.push({
      key: 'setup:love-story',
      title: 'Write your Love Story',
      line: 'On your Event Hub',
      icon: 'hub',
      href: loveStoryRowHref(e, read.runOn),
      page: 'Love Story',
      tour: FIRST_RUN_LOVE_STORY_ANCHOR,
      jump: true,
      pin: true,
    });
  }
  if (!read.partnerJoined) {
    rows.push(
      setup({
        key: 'setup:co-host',
        title: read.partnerName ? `Invite ${read.partnerName} to co-host` : 'Invite your partner to co-host',
        line: 'Plan it together',
        icon: 'person',
        href: peopleWithAccessHref(e),
        page: 'People with access',
        verb: 'Invite',
      }),
    );
  }
  if (!read.ceremonyLocked) {
    rows.push(setup({ key: 'setup:ceremony', title: 'Pick your ceremony', line: 'Not decided yet', icon: 'list', href: routes.dashboard.details(e), page: 'Event Details', verb: 'Pick' }));
  }
  if (i.pax === null) {
    rows.push(setup({ key: 'setup:guest-count', title: 'About how many guests?', line: 'Sets your seats and quotes', icon: 'seat', href: routes.dashboard.details(e), page: 'Event Details', verb: 'Set' }));
  }
  if (i.budgetTargetPhp === null) {
    rows.push(setup({ key: 'setup:budget', title: 'Set your budget', line: 'Not set', icon: 'pay', href: budgetPageHref(e), page: 'Budget', verb: 'Set' }));
  }
  if (i.guide?.hero === 'left') {
    rows.push(setup({ key: 'setup:cover', title: 'Add a cover photo', line: 'The first thing guests see', icon: 'image', href: detailsDoorHref(e, 'hero', {}), page: 'Event Hub', verb: 'Add' }));
  }
  if (i.guide?.theme === 'left') {
    rows.push(setup({ key: 'setup:look', title: 'Choose your look', line: 'Theme and colours', icon: 'image', href: detailsDoorHref(e, 'theme', {}), page: 'Event Hub', verb: 'Choose' }));
  }
  return rows;
}
