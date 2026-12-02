import Link from 'next/link';
import type { ReactNode } from 'react';
import { CollapsingTop } from '@/app/_components/collapsing-top/collapsing-top';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { HOME_GEAR_HANDLE_HREF, HOME_TITLE, homeNameCounts, type HomeGearShops, type HomeStoryDoors } from '@/lib/home-gear';
import type { HomeSeg } from '@/lib/home-segments';
import type { HomeHandle } from '@/lib/home-profile.server';
import { HomeSegBody, HomeSegCountsProvider, HomeSegMemory } from './home-segment-bar';
import { HomeGearSheet } from './home-gear-sheet';
import hp from './home-profile.module.css';

/**
 * home-profile.tsx — HOME, THE ACCOUNT'S ONE PAGE (owner 11 Nov 2026, "One profile page approve" — v3 of
 * `one-profile-page`, DECISION_LOG "HOME PAGE v3 APPROVED").
 *
 *   the name line → the section's ONE pinned row ("Events ▾", which switches Events · People · Shop · Memories) → the
 *   picked section's body, the shipped page MOVED here.
 *
 * A WRAPPER AROUND THE BOARD, NOT INSIDE IT: `(hub)/dashboard/page.tsx` hands the section's body in as `children`.
 *
 * 🏠 THE NAME LINE (owner 2 Dec 2026, DECISION_LOG "MY HOME SIMPLER: YES TO ALL 10" answer 6 and "MY HOME SIMPLER
 * DRAWING APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 1, brief § 3.2): the tall profile head
 * (photo with frame, two pens, @handle, address) LEAVES the face. What stays is ONE slim line — the name, small, over
 * the title ("Yours", in the shipped Cormorant Garamond) and its counts ("3 planning · 1 invited"), then the caller's
 * Show & sort (`sortSlot`) and the ⚙ at the right end. The head's pens and address now live in ⚙ › Profile
 * (`home-gear-sheet.tsx`); the photo stays at the top right (24 Nov). The old ⚙ beside the name, which opened a
 * near-copy of the account sheet, is gone: its rows live behind that photo (frame 5, unchanged).
 *
 * ONE ROW OF SECTIONS, NOT TWO (owner 13 Nov 2026, on a screenshot of Home): *"the buttons and the menu events people
 * memories are dupes. we want them to be simple and just 1"*. The row's picker lists the sections with their numbers
 * where a cheap read exists (Events N · Shop N), and People carries "N asking" — the people waiting on you — as the
 * picker's dot (`hot`). People's other words and Memories stay words (v3 row 7: a number we have not read is worse
 * than none).
 *
 * THE TOP (v3 `.segwrap`, row 7 "ONE pinned row"): the shared `CollapsingTop`. At rest it is the name line with the
 * section's ONE pinned row under it; as the line scrolls away it locks, leaving that row. The row is mounted by the
 * section (it reads that section's state) and portalled into the seat here (`HomePinPortal`). `pinRow={false}` (the
 * one list, which has no row): no seat, so no empty band.
 *
 * THE PINNED ROW IS THE ONE SWITCH (owner 17 Nov 2026, "Yes, all 3" on the user dashboard drawing
 * `user_dashboard_clean_2026-11-17`): the tab row and the big "＋ Create an event" went; the row is drawn AT REST
 * (`rowAtRest`), not only once the top has scrolled away.
 * 🔒 lib/home-is-the-profile.test.ts (4 · 5) · ./home-gear-sheet.test.ts
 */

/** The public page's address, as a person would type it — the host the app is served from. */
function publicHost(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://setnayan.com').host.replace(/^www\./, '');
  } catch {
    return 'setnayan.com';
  }
}

/** The top's pinned row (R) — the section's row seat (`--sn-pin-h`). */
const TOP_ROW_H = 44;
export function HomeProfile({
  seg,
  segs,
  me,
  handle,
  eventCount,
  asking,
  cardCount,
  sortSlot,
  planning,
  invited,
  shops,
  storyDoors,
  pinRow = true,
  children,
}: {
  seg: HomeSeg;
  segs: readonly HomeSeg[];
  me: Pick<SwitcherData, 'displayName' | 'email' | 'photoUrl' | 'photoFrame'>;
  handle: HomeHandle;
  /** The rail's own count (`resolveRailAccount().eventCount`). null = not read — no number. */
  eventCount: number | null | undefined;
  /** People waiting on you — People's number in the row's picker (`hot`). null/0 = no number. */
  asking: number | null;
  /** The shop's service cards. null = not read, or no shop. */
  cardCount: number | null;
  /** The list's Show & sort button (builder A's), drawn just left of the ⚙. Absent: nothing there. */
  sortSlot?: ReactNode;
  /** The name line's counts — "N planning · N invited". Undefined = not drawn; null = couldn't be counted. */
  planning?: number | null;
  invited?: number | null;
  /** ⚙ › Shops: the switcher's own read, handed down. Undefined = the section is not drawn (the photo sheet keeps them). */
  shops?: HomeGearShops | null;
  /** ⚙ › Your story: where Untold and Told land (default: the shipped shelves, `HOME_STORY_DOORS`). */
  storyDoors?: HomeStoryDoors;
  /** Draw the section's pinned-row seat (default). False for a page with no pinned row. */
  pinRow?: boolean;
  children: ReactNode;
}) {
  const name = me.displayName?.trim() || me.email.replace(/@.*$/, '') || 'You';
  const counts: Partial<Record<HomeSeg, number>> = {
    ...(typeof eventCount === 'number' ? { events: eventCount } : {}),
    ...(typeof cardCount === 'number' ? { shop: cardCount } : {}),
    ...(asking ? { people: asking } : {}),
  };
  // People's number is the people waiting on you — the picker's dot, read as "N asking".
  const hot: Partial<Record<HomeSeg, string>> = asking ? { people: 'asking' } : {};
  // A number Home asked for and could not read (#7909 follow-up): the picker says "couldn’t count", never a blank.
  const unread: Partial<Record<HomeSeg, true>> = {
    ...(eventCount === null ? { events: true as const } : {}),
    ...(segs.includes('shop') && cardCount === null ? { shop: true as const } : {}),
  };
  const host = publicHost();
  const nameCounts = homeNameCounts({ planning, invited });
  const nameLine = (
    <div className={`${hp.top} pt-3 sn-reveal`} data-home-profile="">
      <div className={hp.nameLine} data-first-row="" data-home-name-line="">
        <div className={hp.who}>
          <p className={hp.eyebrow} data-home-name="">
            {name}
          </p>
          <h1 className={hp.heading}>
            <span className={hp.title}>{HOME_TITLE[seg]}</span>
            {nameCounts.length > 0 ? (
              <span className={hp.counts} data-home-counts="">
                {nameCounts.join(' · ')}
              </span>
            ) : null}
          </h1>
        </div>
        {sortSlot ? (
          <span className={hp.sort} data-home-sort-slot="">
            {sortSlot}
          </span>
        ) : null}
        <HomeGearSheet
          me={{ name, photoUrl: me.photoUrl, photoFrame: me.photoFrame ?? null }}
          handle={{ slug: handle.slug, publicOn: handle.publicOn }}
          publicAddress={host}
          shops={shops}
          storyDoors={storyDoors}
        />
      </div>
      {/* 🔗 Said ONCE (lib/home-profile.server.ts `justMade`): the username Setnayan made from their name. It stays on
          the face (the render that shows it stamps it seen), never only inside the closed ⚙. */}
      {handle.slug && handle.justMade ? (
        <p className={hp.made} data-home-username-made="">
          We made @{handle.slug} from your name.{' '}
          <Link href={HOME_GEAR_HANDLE_HREF} className="inline-flex min-h-11 items-center underline">
            Change it
          </Link>
        </p>
      ) : null}
      {/* The row's seat: the pinned row (drawn by `CollapsingTop` over these R px) sits here at rest. */}
      {pinRow ? <div className={hp.rowRoom} aria-hidden /> : null}
    </div>
  );
  return (
    <>
      <HomeSegMemory />
      <HomeSegCountsProvider counts={counts} hot={hot} unread={unread}>
      {pinRow ? (
        <CollapsingTop
          rowHeight={TOP_ROW_H}
          rowAtRest
          data={{ 'home-top': '' }}
          row={
            <div className={hp.topRow}>
              <div className={hp.slot} data-home-pin-slot="" />
            </div>
          }
        >
          {nameLine}
        </CollapsingTop>
      ) : (
        nameLine
      )}
      <HomeSegBody seg={seg}>{children}</HomeSegBody>
      </HomeSegCountsProvider>
    </>
  );
}
