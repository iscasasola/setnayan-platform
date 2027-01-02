import { getCurrentUser } from '@/lib/auth';
import { entourageWord } from '@/lib/entourage-word';
import { readWhole } from '@/lib/read-whole';
import { OpenMyInvitation } from '@/app/_components/door/open-my-invitation';
import { cache } from 'react';
import { entourageWithProxies } from '@/lib/guest-proxy';
import { entourageProxyNames } from '@/lib/guest-proxy.server';
import { notFound, redirect } from 'next/navigation';

import { createAdminClient } from '@/lib/supabase/admin';
import { GuestReadError, guestRead } from '@/lib/guest-read';
import { withSchemaRetry } from '@/lib/read-retry';
import { createClient } from '@/lib/supabase/server';
import { readGuestSession } from '@/lib/guest-session';
import { canViewSlugEvent } from '@/lib/slug-access';
import { resolveProfileByEvent, resolveRoleSetForEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { isHostMemberType } from '../_lib/host-scope';
import { partDoorHidden } from '../_lib/part-door.server';
import { loadEntourageSectionOrder, loadEventNameStyle, loadEventRoleNames } from '../_lib/loaders';
import { EVENT_CLOCK_COLUMNS, theDayIsOverAt } from '@/lib/event-clock';
import { theDayFor } from '@/lib/event-clock.server';
import {
  buildEntourage,
  guestsWhoSaidYes,
  plainGuestNames,
  ENTOURAGE_COLUMNS,
  ENTOURAGE_COUPLE_FIELDS,
  ENTOURAGE_PARENT_FIELDS,
  ENTOURAGE_ROLES,
  type EntourageGuestRow,
} from '@/lib/entourage';
import { EntourageSection } from '../_components/entourage-section';
import { knownEventDay } from '@/lib/event-date-words';
import { withDayNote } from '../_lib/day-words';
import { RoomSavedMark } from '../_components/room-saved-mark';
import { wholeSlug } from '@/lib/whole-slug';

export const metadata = {
  // (No tense: the same tab title before and after the day.)
  title: 'Everyone',
  robots: { index: false, follow: false },
};

/**
 * EVERYONE WHO WILL BE THERE — the whole list, on its own page.
 *
 * ⚖ OWNER 2026-09-15, on where the full list lives: *"Both — a preview that
 * opens the full list."* The invitation keeps a short version; this is what it
 * opens into, and it is reachable from the shared link AND from a guest's own
 * personalised page.
 *
 * ── 🔒 TWO AUDIENCES, ONE PAGE, AND THE DIFFERENCE IS THE POINT ────────────
 * Asked who may read the plain guest names, the owner ruled: **guests and hosts
 * only.**
 *   · THE CAST is invitation content. A wedding prints its entourage; anyone
 *     who can open the page can read it.
 *   · A PLAIN GUEST'S NAME is not. On a PUBLIC event "everybody" means anyone
 *     with the link and the search engines behind them — 77 people on one live
 *     wedding who never agreed to that.
 *
 * 🔑 SO THE REFUSAL IS A READ THAT NEVER HAPPENS, not a filter after the fact.
 * A stranger's request does not fetch those rows at all; there is nothing to
 * forget to hide, and nothing for a later refactor to leak. The same shape
 * `page.tsx` already uses for `chaptersOnThisDay`.
 *
 * ⛔ `robots: noindex` regardless. Even the cast half is a list of real people's
 * names and does not belong in a search index.
 */
const fetchEvent = cache(async (slug: string) => {
  const admin = createAdminClient();
  // 🔌 A failed read throws (the guest boundary) — never "This link can't be
  // found." for an event that is there (lib/guest-read.ts).
  const data = await guestRead('everyone (event)', () =>
    admin
      .from('events')
      // + the clock's own columns (the LAST day, the venue's coordinates): after the day the page speaks in the past.
      .select(`event_id, slug, display_name, event_date_precision, landing_page_visibility, ${EVENT_CLOCK_COLUMNS}`)
      .ilike('slug', wholeSlug(slug))
      .maybeSingle(),
  );
  return data as {
    event_id: string;
    slug: string | null;
    display_name: string | null;
    landing_page_visibility: string | null;
    event_date: string | null;
    event_date_precision?: string | null;
    event_end_date?: string | null;
    venue_latitude?: number | null;
    venue_longitude?: number | null;
  } | null;
});

/**
 * Does this event RECOGNISE the person reading?
 *
 * A guest who opened their personal link or scanned their QR carries a session
 * for this event; a host is signed in and holds an `event_members` row. Anyone
 * else — including somebody a couple forwarded the link to — is a passer-by.
 *
 * ⚠ `isHostMemberType`, never a bare `Boolean(row)`: a `guest`-typed member row
 * once waved somebody into a private site because the membership was checked
 * for existence and never compared.
 */
async function eventRecognisesViewer(eventId: string): Promise<boolean> {
  const session = await readGuestSession();
  if (session?.event_id === eventId) return true;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return false;
  const { data } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  return isHostMemberType((data as { member_type?: string | null } | null)?.member_type);
}

/** 👤 The guest reading the page, by their pass for this event — they leave their own "Also coming" (walk M6). */
async function viewerGuestIdFor(eventId: string): Promise<string | null> {
  const session = await readGuestSession();
  return session?.event_id === eventId ? session.guest_id : null;
}

/** 🔌 A4-30: the columns `countsTowardEvent` reads (asked for by the guest-list read below). */
type CountsTowardEventFields = {
  entry_source?: string | null;
  passed_away?: boolean | null;
  represented_by_guest_id?: string | null;
};

export default async function EveryonePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await fetchEvent(slug);
  if (!event) notFound();

  /*
    Lives on the event website → the 'website' surface.

    ⚠ NO `?? 'wedding'` FALLBACK, and a guard caught me writing one. I had
    copied it from `/pabuya`, which is grandfathered onto that guard's
    allow-list. Defaulting an unknown type to "wedding" is how a wake gets a
    wedding's surfaces — the word is a guess dressed as a default.

    🔑 RESOLVED FROM THE EVENT, not from a column this page had to re-type:
    `resolveProfileByEvent` takes the id we already hold, so there is no
    nullable string to fall back FROM and nothing for the next reader to guess
    at. The `event_type` column is not selected here at all.
  */
  const profile = await resolveProfileByEvent(event.event_id);
  // 🕯 A wake's role-holders are its pallbearers (`entourageWord`, keyed on the solemn register).
  const solemn = profile.terminology.register === 'solemn';
  const word = entourageWord(solemn);
  if (!surfaceEnabled(profile, 'website')) {
    notFound();
  }

  // A private page turns a stranger away here exactly as it does at `/[slug]`.
  if (!(await canViewSlugEvent(event.event_id, event.landing_page_visibility))) {
    redirect(`/${slug}`);
  }

  const recognised = await eventRecognisesViewer(event.event_id);
  const admin = createAdminClient();

  const nameStyle = await loadEventNameStyle(admin, event.event_id);
  // 🔌 "The entourage hasn't been shared yet." is a statement about the couple.
  // It is made only when the read ANSWERED with nobody in it; a read that
  // failed throws instead (the guest boundary).
  const { data: castRows, error: castError } = await withSchemaRetry(() => readWhole(() =>
    admin
      .from('guests')
      // + who is a real couple — the same read as the invitation's section.
      .select(`${ENTOURAGE_COLUMNS}, ${ENTOURAGE_COUPLE_FIELDS}, ${ENTOURAGE_PARENT_FIELDS}`, { count: 'exact' })
      .eq('event_id', event.event_id)
      .is('deleted_at', null)
      .or(
        `role.in.(${ENTOURAGE_ROLES.join(',')}),extra_roles.ov.{${ENTOURAGE_ROLES.join(',')}}`,
      )
      .order('guest_id'),
  ));
  if (castError) throw new GuestReadError('everyone (entourage)', castError);
  // Same section order the invitation prints — the couple's, when they set one.
  const castGroups = entourageWithProxies(
    buildEntourage(
      (castRows ?? []) as EntourageGuestRow[],
      await loadEntourageSectionOrder(admin, event.event_id),
      // The couple's own words for roles (owner 2026-09-30) — the same ones the invitation prints.
      await loadEventRoleNames(admin, event.event_id),
      // …and the event's Name style (owner 2026-09-30) — the names in the same style too.
      nameStyle,
    ),
    // 🧍 "… (represented by …)" — the same as the invitation's section (owner 2026-10-27).
    await entourageProxyNames(admin, event.event_id, (castRows ?? []) as { guest_id?: string | null; represented_by_guest_id?: string | null }[], nameStyle),
  );
  // 👁 The couple hid the Entourage on the stage the event is at ("What guests see"): this page keeps its own
  // "hasn't been shared yet" line — the state it already has for no entourage. One reading: `_lib/part-door.server.ts`.
  const groups = (await partDoorHidden(admin, event.event_id, 'entourage')) ? [] : castGroups;

  /*
    🔒 THE GATED READ RUNS ONLY FOR SOMEONE THE EVENT RECOGNISES, and it is its
    own statement rather than a ternary inside a call — a source guard walking
    back from the query to find its condition stops at the enclosing `(` and
    cannot see a gate that far out.
  */
  let guests: string[] = [];
  if (recognised) {
    const viewerGuestId = await viewerGuestIdFor(event.event_id);
    // 🔌 The same for "No one else has said yes yet." — said of a list that
    // was read, never of one that could not be. (Kept a plain statement under
    // `if (recognised)`: the gate above must stay visible to a source guard.)
    const { data: guestRows, error: guestRowsError } = await readWhole(() => admin
      .from('guests')
      // + each guest's own answer: "Also coming" is the people who said yes.
      // + who COUNTS toward the event (A4-30): a pending request's own Yes is not "Also coming".
      .select(`${ENTOURAGE_COLUMNS}, rsvp_status, entry_source, passed_away, represented_by_guest_id`, { count: 'exact' })
      .eq('event_id', event.event_id)
      .is('deleted_at', null)
      .order('id'));
    if (guestRowsError) throw new GuestReadError('everyone (guest list)', guestRowsError);
    /* ✅ ONLY A GUEST'S OWN YES PUTS THEM UNDER "ALSO COMING" (a guest's walk
       2026-10-11: the list held people who had not replied, the reader among
       them). The names themselves are for guests and hosts by the 2026-09-15
       ruling — that is the gate above, unchanged. */
    guests = plainGuestNames(
      guestsWhoSaidYes(
        (guestRows ?? []) as Array<EntourageGuestRow & { rsvp_status?: string | null } & CountsTowardEventFields>,
        viewerGuestId,
      ),
      nameStyle,
    );
  }

  const name = event.display_name ?? 'this event';
  /* 🎂 ONLY A WEDDING HAS AN ENTOURAGE TO WAIT FOR (a debut walked as a guest, 30 Dec 2026). Its roles are the only ones
     this list prints, and no other event type offers them — so off a wedding "hasn't been shared yet · check back" sent
     guests back for a list that can never come. There the page is simply who is coming. */
  const hasEntourage =
    groups.length > 0 ||
    (await resolveRoleSetForEvent(event.event_id)).offeredRoles.some((r) => (ENTOURAGE_ROLES as readonly string[]).includes(r));
  /* 🕯 AFTER THE DAY (guest walk round 3, 20 Dec 2026): "Everyone who will be there" · "Also coming" · "No one else has
     said yes yet." and the "check back" line were all said of a day already behind us. Once The Day has closed
     (06:00 the morning after the LAST day, at the venue) the same lists are named in the past. */
  const dayOver = theDayIsOverAt(theDayFor(event));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      {/* 📶 R18 — saved for offline with the rest of this guest's Event Hub (the viewer's own copy only). */}
      <RoomSavedMark slug={slug} />
      <header className="mb-8 text-center">
        <p className="pahina-eyebrow justify-center">
          <span>Everyone</span>
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium italic sm:text-4xl">
          {dayOver ? 'Everyone who was there' : 'Everyone who will be there'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink/65">
          {!hasEntourage
            ? dayOver
              ? `For invited guests: everyone who said yes${solemn ? '' : ` to ${name}`}.`
              : solemn
              ? 'For invited guests: everyone who is coming.'
              : `For invited guests: everyone coming to ${name}.`
            : dayOver
            ? `The people who stood with ${name}, and — for invited guests — everyone else who said yes.`
            : `The people standing with ${name}, and — for invited guests — everyone else coming.`}
        </p>
      </header>

      {groups.length > 0 ? (
        <EntourageSection groups={groups} heading={word.the} />
      ) : !hasEntourage ? null : (
        /* 🖼 A frame only on what you press (owner rule; sweep 2026-10-19, C6): these two notes were dashed boxes
           that pressed nothing. They are words, so they are set as words — centred, in the page's quiet ink. */
        <p className="mx-auto max-w-md py-6 text-center text-sm leading-relaxed text-ink/70">
          {dayOver ? (
            word.label === 'Pallbearers' ? 'The pallbearers weren’t shared.' : 'The entourage wasn’t shared.'
          ) : (
            <>
              {word.label === 'Pallbearers' ? 'The pallbearers haven’t been shared yet.' : 'The entourage hasn’t been shared yet.'}{' '}
              {withDayNote('Check back closer to the day.', knownEventDay(event.event_date, event.event_date_precision))}
            </>
          )}
        </p>
      )}

      <section className="mt-12">
        <header className="space-y-2">
          <p className="pahina-eyebrow">
            {/* "Also" needs somebody above it: with no entourage on this page, they are simply who is coming. */}
            {hasEntourage ? <span>{dayOver ? 'Also said yes' : 'Also coming'}</span> : <span>{dayOver ? 'Said yes' : 'Coming'}</span>}
          </p>
        </header>
        {recognised ? (
          guests.length > 0 ? (
            <ul className="mt-4 grid grid-cols-1 gap-y-2 sm:grid-cols-2 sm:gap-x-8">
              {guests.map((g, i) => (
                <li key={`${g}-${i}`} className="text-base leading-snug text-ink">
                  {g}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink/70">
              {dayOver ? 'No one else said yes.' : 'No one else has said yes yet.'}
            </p>
          )
        ) : (
          /* ⚠ SAY WHY, AND SAY IT AS A FACT ABOUT THE READER — not "you are not
             allowed". A relative opening a forwarded link is not doing anything
             wrong; they simply are not holding an invitation. */
          <p className="mt-4 max-w-md text-sm leading-relaxed text-ink/70">
            The rest of the guest list is for invited guests. Open your own
            invitation link, or scan your QR, and it will appear here.
          </p>
        )}
      </section>

      <footer className="mt-12 border-t border-ink/10 pt-8 text-center">
        {/* min-h-[44px] + matching negative margin (mobile audit item 3:
            measured 18px; a guest's walk 2026-10-11: still under 44) — grows
            the hit area without shifting the text. */}
        <OpenMyInvitation slug={slug} />
      </footer>
    </main>
  );
}
