import type { PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { Clock, Users, HeartHandshake, UserPlus } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { peopleConnectionsEnabled } from '@/lib/people-connections';
import { getSpouseContext } from '@/lib/people-spouse-context';
import { getPeopleRoster } from '@/lib/people-roster';
import { getFollowCounts, getFollowers, getFollowing } from '@/lib/people-follows';
import {
  defaultPeopleView,
  peopleViewOptions,
  pinnedViewOptions,
  resolvePeopleView,
  type PeopleView,
  type PeopleViewGates,
} from '@/lib/people-views';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { offerableRelations, spouseAbsenceNote, type SpouseContext } from '@/lib/people-add';
import { dependentPeopleEnabled } from '@/lib/dependent-people-flag';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { Spotlight } from '@/app/_components/spotlight';
import { InfoTip } from '@/app/_components/info-tip';
import { Badge } from '@/app/_components/badge';
import { ChatOriginMark } from '@/app/_components/chat/chat-back';
import { PeopleRosterView } from './people-roster-view';
import { PeopleThumb } from './people-thumb';
import { FollowListView } from './follow-list-view';
import { AddAlagaButton } from './add-alaga-button';
import { DependentsSection } from './dependents-section';
import { GroupsFoldSection, SamahanPeopleSection } from './samahan-people-section';
import { PeopleGroupsView } from './people-groups-view';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import type { PeopleSettings } from './people-pinned-row';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readPeopleGroupRows, type PeopleGroupRows } from '@/lib/people-group-rows';
import { logQueryError } from '@/lib/supabase/error-detect';
import { YourStorySection } from './your-story-section';
import { ConnectionTreeSection } from './connection-tree-section';
import { FoundPersonCard } from './found-person-card';
import { findPersonByPublicId, type PersonHit } from '@/lib/people-search';
import { isPersonPublicId, personCardKey } from '@/lib/people-person-link';
import { PEOPLE_ERROR_WORDS } from '@/lib/stay-doors/accPeople';


/** `?person=` could not be read — said as a failure, never as "nobody". */
const PERSON_UNREAD = 'We couldn’t open that person just now. Nothing is lost — refresh in a moment.';
/** `?person=` names nobody you can open — one sentence for every reason, so the link is no oracle. */
const PERSON_NONE = 'That person isn’t one you can open here.';

/** The Loved-ones refusals' sentences — kept with the stay doors that say them (`lib/stay-doors/accPeople.ts`). */
const FENCE_ERROR = PEOPLE_ERROR_WORDS;

/**
 * People — the person-spine connections layer (owner-locked 2026-07-04,
 * 03_Strategy/People_Graph_and_Lifelong_Identity_2026-07-04.md).
 *
 * Flag-gated (`peopleConnectionsEnabled()`, default OFF — Phase 2 is counsel-
 * gated). When OFF (production today) this renders the honest "coming soon"
 * PREVIEW — no interactive controls. When ON (post PH counsel + flag flip) it
 * renders the roster (<PeopleRosterView>) — add first, label after — wiring the
 * shipped propose/confirm/decline actions. The preview + functional modes share
 * this one route so nothing repaints on the flip.
 *
 * ── 2026-10-22: THE TOP IS THE COUNTS LINE (owner: "remove it", of the view dropdown) ──
 * People wears today's Guest list (prototypes/people_and_memories_template_2026-10-22.html). The view
 * dropdown that headed the page is gone; the roster's counts line is the top and filters. Loved ones is a
 * folded section of the list; Groups · Following · Followers sit under the ≡ button in the thumb row
 * (`PeopleViewPicker`, moved). Every `?view=` still resolves — the rail's rows link to them — and lands on
 * the same thing: requests → the list filtered to "asking you", alaga → the list with Loved ones open.
 *
 * ── ONE PAGE, ONE PICKER (owner 2026-09-28, the People redesign) ──────────
 * *"People is same as Alaga and Samahan."* The page is six views by URL —
 * `?view=` requests · connected (default) · following · followers · alaga ·
 * samahan — chosen with ONE shared `PickMenu` (owner: any set of choices is a
 * dropdown), which is the ONLY thing in the header. The rail's rows are the
 * same `?view=` links (`lib/rail-sub-rows.ts`), resolved by the same
 * `lib/people-views.ts`, so the lit row and the open view cannot disagree.
 *
 * ── EACH DOOR AT THE HEAD OF ITS OWN VIEW, AND NOWHERE ELSE ──────────────
 * Owner 2026-09-28, pointing at the prototype's header row:
 *   *"we already agreed this will be on the alaga and samahan row."*
 * So "Add an alaga" heads the Alaga view and "New samahan" heads the Samahan
 * view — once each. This
 * SUPERSEDES the 2026-08-22 header action row (*"where the buttons live"*),
 * which is why `the-buttons-live-together.test.ts` now pins the opposite of
 * what it used to: each door in its own view, never in the header.
 *
 * ⚠ "IMPORT CONTACTS" IS STILL DELIBERATELY ABSENT. It cannot be built honestly
 * under the rule the owner locked on 2026-08-21: a person must hold an account
 * to be listed. A pasted address book is mostly people who do not, so the
 * feature reduces to either telling you which of your contacts have Setnayan
 * accounts — an enumeration oracle over a list you supply, exactly what the
 * name search was built NOT to be — or bulk-emailing strangers who never asked.
 * A button that opens neither is a fake door.
 */
export type PeopleSearch = {
  error?: string;
  saved?: string;
  removed?: string;
  view?: string;
  person?: string;
  left?: string;
  archived?: string;
  /** 🙋 `?ask=<group id>` — a Group's "Ask someone from People" (walk 13 Nov, F-W3-11): the list opens ready to pick. */
  ask?: string;
};

/**
 * 🏠 PEOPLE, A SECTION OF HOME (owner 11 Nov 2026, "One profile page approve" — DECISION_LOG "HOME PAGE v3 APPROVED").
 * This is the shipped People page's body, MOVED here unchanged from `people/page.tsx` (which now forwards to
 * `/dashboard?seg=people`, every parameter kept): Home (`(launcher)/page.tsx`) renders it under the profile header
 * when `?seg=people`.
 * ↪ 2 Dec 2026 (MY HOME SIMPLER, answer 8): People is its own page again — no profile head above it and no Home
 * sections in its picker (the bar's People · Memories tabs are how you move). Its top is your name · People · counts ·
 * sliders · ⚙ (`people-pinned-row.tsx`).
 */
export async function PeopleSegment({
  searchParams,
}: {
  searchParams: PeopleSearch;
}) {
  const showConnections = peopleConnectionsEnabled();
  // Dependents (minors' SPI) surface only when the env flag AND the
  // dependent_minor_profiles data-privacy control are both on. Fail-closed.
  const showDependents =
    dependentPeopleEnabled() && (await isDataPrivacyControlActive('dependent_minor_profiles'));

  // Both flags off → the honest coming-soon preview. (Both are ON in production
  // — read 2026-09-21 — so this branch is dev/preview-only today.)
  if (!showConnections && !showDependents) {
    return <PeoplePreview />;
  }

  const sp = searchParams;
  const errorMsg = sp.error ? (FENCE_ERROR[sp.error] ?? sp.error) : null;
  const gates: PeopleViewGates = { showConnections, showDependents };
  // `?person=<public id>` (owner 2026-10-22 — a person result in the shell's search opens their card here)
  // lands on the list, whatever `?view=` says: the card opens over the roster, and closing it leaves you there.
  const personParam = showConnections && isPersonPublicId(sp.person) ? sp.person : null;
  const view = personParam ? defaultPeopleView(gates) : resolvePeopleView(sp.view, gates);

  // ONE ROSTER for connections + alaga, shaped like the guest list (owner
  // 2026-08-21). The read is skipped entirely when nobody is signed in. It is
  // read on every view because the picker's counts come from it.
  const user = await getCurrentUser();
  // THE SPOUSE RULE (owner 2026-08-21). Read once here and handed to the card,
  // which never decides it — `addPersonConnection` recomputes the same rule from
  // the same helper, so a chip that was never drawn is still refused if posted.
  // No user (or connections off) → the not-married context, which is where a
  // failed read lands too: the chip can be hidden by a denial, never invented.
  //
  // ⚡ ONE WAIT (2026-10-23, the speed pass): the follow list and the spouse
  // rule need only the signed-in id and the view, so they are asked in the
  // same round as the roster instead of one after another (the spouse rule
  // alone was three more trips after the roster had come back).
  const notMarried: SpouseContext = { civilStatus: null, weddingHasHappened: false };
  const [roster, followCounts, followList, spouseCtx, settings, groupRows, who] = await Promise.all([
    user ? getPeopleRoster(user.id) : Promise.resolve(null),
    user ? getFollowCounts(user.id) : Promise.resolve({ following: null, followers: null }),
    user && view === 'following'
      ? getFollowing(user.id)
      : user && view === 'followers'
        ? getFollowers(user.id)
        : Promise.resolve(null),
    user && (view === 'connected' || view === 'requests' || view === 'alaga')
      ? getSpouseContext(user.id)
      : Promise.resolve(notMarried),
    // ⚙ People settings' one value (the pinned row's ⚙, owner 2026-10-28).
    user ? readPeopleSettings(user.id) : Promise.resolve<PeopleSettings>({ findable: null }),
    // 👥 The Groups view's chat rows — ONE batched read for every row (lib/people-group-rows.ts). The list's
    // Groups section reads the same rows in its own server section (`GroupsFoldSection`); never both in one view.
    user && view === 'samahan'
      ? (async () => readPeopleGroupRows(await createClient(), createAdminClient(), user.id))()
      : Promise.resolve<PeopleGroupRows | null>(null),
    // 👤 The top's small line — your name (the layout's switcher read, remembered per request: no new trip). Not read =
    // no line, never "You".
    user ? getSwitcherData(user.id).then((d) => d.displayName?.trim() || null, () => null) : Promise.resolve(null),
  ]);

  // THE PERSON THE LINK NAMES. Somebody on your list → their roster card (`openPerson`). Anybody else →
  // `findPersonByPublicId`, the People search's own fence, which opens the "On Setnayan" card or nothing.
  // 🔴 A REFUSED READ SAYS SO: a roster that could not load, or a lookup that failed, is "couldn't open",
  // never the silence of "nobody by that id".
  let found: PersonHit | null = null;
  let personNotice: string | null = null;
  const onList = personParam && roster ? personCardKey(roster, personParam) : null;
  if (personParam && user && !onList) {
    if (!roster || roster.connectionsUnavailable) {
      personNotice = PERSON_UNREAD;
    } else {
      const res = await findPersonByPublicId(personParam, user.id);
      if (res.state === 'found') found = res.hit;
      else personNotice = res.state === 'unavailable' ? PERSON_UNREAD : PERSON_NONE;
    }
  }

  // The picker's counts. A count that could not be read is NULL and is left
  // off its label — never printed as 0 (a refused read is not an empty list).
  // Everything waiting on my answer — a request to connect, or a label asked
  // on a connection I already have (owner 2026-09-29: both live in Requests).
  const waiting = (roster?.counts.waitingYou ?? 0) + (roster?.counts.labelAsksForYou ?? 0);
  const options = peopleViewOptions(
    gates,
    {
      requests: roster?.connectionsUnavailable && waiting === 0 ? null : waiting,
      connected: roster && !roster.connectionsUnavailable ? roster.counts.connected : null,
      following: followCounts.following,
      followers: followCounts.followers,
      alaga: roster?.counts.alaga ?? null,
      samahan: roster?.counts.samahan ?? null,
    },
    view,
  );

  // THE ≡ LIST (owner 2026-10-22 — the dropdown at the top is removed; Groups, Following and Followers sit under
  // the filter button in the thumb row, the seat Guests keeps its groups in). Requests and Loved ones are not
  // in it: they are the "asking you" count and a folded section of the list.
  // ↪ Home's sections no longer lead the picker (2 Dec 2026): the bar holds Home · People · Memories · Discover.
  const inPeople = (o: PickOption): PickOption => ({ ...o, group: o.group ?? 'People' });
  const picker = {
    view: (['connected', 'following', 'followers', 'samahan'] as PeopleView[]).includes(view) ? view : defaultPeopleView(gates),
    options: [
      ...options
        .filter((o) => o.key !== 'requests' && o.key !== 'alaga')
        .map((o) => (o.key === 'connected' ? { ...o, label: o.label.replace(/^Connected/, 'Your people') } : o))
        .map(inPeople),
    ],
    gates,
  };

  // 📌 THE PINNED ROW'S PICKER (owner 2026-10-28): People · Groups · Following · Followers · Loved ones, as "People ▾" /
  // "Groups ▾" — the same `?view=` keys as the ≡ list and the rail.
  const pin = { who, options: pinnedViewOptions(options).map(inPeople), settings };

  // LOVED ONES — "Add a loved one" at the head of its own section, its only home (owner 2026-09-28, and
  // 2026-10-22: a folded section in the list, like Family and Friends — a business alaga included).
  const lovedOnes = showDependents ? (
    <div data-people-view="alaga" className="pb-3">
      <div className="mb-3 mt-1" data-view-door="alaga">
        <AddAlagaButton />
      </div>
      <DependentsSection />
    </div>
  ) : null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-2 sm:px-6 lg:px-8">
      {/* 🏠 No "People" masthead: on Home the section is named by the segments row and the pinned row's picker. */}
      {/* 👥 ‹ from a group comes back HERE, in place — this view, this scroll (owner 2026-10-29; chat/chat-back.tsx). */}
      <ChatOriginMark />
      {/* First visit only — the SPOTLIGHT (owner rule 2026-09-25: every feature gets a first-visit tour; 2026-10-10:
          "our tour is a spotlight tour"). It replaces the carousel `customer_people_v1`, switched off since 2026-10-03,
          whose words described the dropdown this page lost on 2026-10-22. After the host's journey, so two never stack. */}
      <Spotlight tourKey="customer_people_v3" after="host_spotlight_v1" replay="page" />
      {errorMsg ? (
        <p role="alert" className="mb-4 text-sm text-[rgb(var(--color-danger))]">
          {errorMsg}
        </p>
      ) : null}

      {personNotice ? (
        <p role="status" className="mb-3 text-sm text-ink/70" data-person-notice="">
          {personNotice}
        </p>
      ) : null}
      {/* 👥 Back from leaving or archiving a group (the old Groups index forwards here with the note). */}
      {sp.left === '1' || sp.archived === '1' ? (
        <p role="status" className="mb-3 text-sm text-ink/70" data-group-notice="">
          {sp.left === '1' ? 'You left the group.' : 'The group was archived. Members keep their accounts and events.'}
        </p>
      ) : null}
      {found ? <FoundPersonCard key={found.publicId} hit={found} /> : null}

      {/* THE TOP IS THE COUNTS LINE, inside the roster (owner 2026-10-22). No header block above it. */}
      {(view === 'connected' || view === 'requests' || view === 'alaga') && roster && showConnections ? (
        <PeopleRosterView
          roster={roster}
          relations={offerableRelations(spouseCtx)}
          spouseNote={spouseAbsenceNote(spouseCtx)}
          picker={picker}
          pin={pin}
          initialFilter={view === 'requests' ? 'asking' : 'all'}
          focus={view === 'alaga' ? 'alaga' : null}
          openPerson={onList ? personParam : null}
          askInto={sp.ask && roster.mySamahan.some((s) => s.id === sp.ask) ? sp.ask : null}
          extra={[
            ...(lovedOnes
              ? [{ key: 'alaga' as const, label: 'Loved ones', count: roster.counts.alaga, node: lovedOnes }]
              : []),
            // GROUPS (owner 2026-10-25, "finding groups is so hard"; prototypes/groups_on_people_2026-10-25): a folded
            // section of the list, after Loved ones and drawn like it — "New group" at its head, one row per group,
            // each opening the group page. The ≡ "Groups" view below stays as it was. Never flag-gated.
            ...(user
              ? [{ key: 'groups' as const, label: 'Groups', count: roster.counts.samahan, node: <GroupsFoldSection expected={roster.counts.samahan} /> }]
              : []),
            // THE TREE. `kinship-derive.ts` shipped on 2026-07-31 and had NO CONSUMER until then. It is the
            // last folded section — what the people above add up to (spec §6: "Do not build a new page").
            ...(user
              ? [{ key: 'tree' as const, label: 'Your connection tree', count: null, folded: true, node: <ConnectionTreeSection userId={user.id} bare /> }]
              : []),
          ]}
        />
      ) : null}
      {/* Loved ones with connections switched off (a dev/preview-only branch): the section on its own. */}
      {view === 'alaga' && !showConnections ? lovedOnes : null}

      {(view === 'following' || view === 'followers') && followList ? (
        <FollowListView
          which={view}
          list={followList}
          total={view === 'following' ? followCounts.following : followCounts.followers}
          picker={picker}
        />
      ) : null}

      {/* GROUPS (owner 2026-10-28, "People and Groups approved"): the pinned row — Groups ▾ · counts · ＋ New · ⚙ — then
          the chat rows, then the second degree as shipped. ＋ New in the row is the view's ONE way to make a group (the
          "New group" button that headed this view would be the second). Samahan is live product, never flag-gated. */}
      {/* A2-P4: the Groups door never lands on nothing — no rows read is said, not drawn as a blank page. */}
      {view === 'samahan' && !groupRows ? (
        <div className="mx-auto w-full max-w-3xl pb-24">
          <ReadRefusedNotice what="your groups" />
        </div>
      ) : null}
      {view === 'samahan' && groupRows ? (
        <div className="mx-auto w-full max-w-3xl pb-24">
          <PeopleGroupsView
            rows={groupRows.rows}
            unreadable={groupRows.listEmpty && (roster?.counts.samahan ?? null) !== 0}
            unreadUnreadable={groupRows.unreadUnreadable}
            activityUnreadable={groupRows.activityUnreadable}
            picker={picker}
            pin={pin}
          >
            <SamahanPeopleSection heading={false} listed={false} />
          </PeopleGroupsView>
        </div>
      ) : null}

      {/* Your story stays on the page — on its default view, after the list (shown only when it has items). */}
      {view === defaultPeopleView(gates) ? (
        <div className="mx-auto mt-6 w-full max-w-3xl">
          <YourStorySection />
        </div>
      ) : null}
    </div>
  );
}

/**
 * ⚙ People settings' value — `users.discoverable_by_name`, the profile's own column (default on, as the profile reads
 * it). A refused read is NULL: the sheet says it could not read, never draws the switch "off".
 */
async function readPeopleSettings(userId: string): Promise<PeopleSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('users').select('discoverable_by_name').eq('user_id', userId).maybeSingle();
  if (error || !data) {
    if (error) logQueryError('PeoplePage.readPeopleSettings', error, {}, 'graceful_degrade');
    return { findable: null };
  }
  return { findable: ((data as { discoverable_by_name: boolean | null }).discoverable_by_name ?? true) as boolean };
}

/** The honest, non-interactive "coming soon" preview (flag OFF — production today). */
function PeoplePreview() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* 🚨 SAMAHAN IS LIVE AND THIS BRANCH USED TO HIDE IT.
          `samahan-people-section.tsx` is NOT flag-gated — this file says so itself
          further up — but the preview returned early without ever rendering it. So
          the phone pill nav's People target, the most thumb-prominent People door in
          the app, said "there's nothing to do on this page yet" to a user who had
          samahans sitting right there. The owner hit exactly that.
          It renders FIRST because it is the part that actually works; the
          coming-soon note is about connections only. It also carries its own
          "Create one" door when the user has none, so it is never dead weight. */}
      <div className="mb-8">
        <YourStorySection />
      <SamahanPeopleSection />
      </div>

      {/* Everything below is the not-yet-built Connections preview — one
          block, hidden in the store shell (lib/store-shell.ts `COMING_SOON_ATTR`). */}
      <div data-coming-soon>
      <div className="mb-8 flex items-start gap-3 border-y border-ink/10 py-3">
        <Clock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} />
        <div className="space-y-1">
          <InfoTip label="Connections are coming soon." labelClassName="text-sm font-medium text-ink" align="start">
            You&rsquo;ll be able to link the people in your life here — each one{' '}
            <span className="font-medium text-ink">suggested from your events</span> and{' '}
            <span className="font-medium text-ink">confirmed by both sides</span>, so nothing
            connects until you both agree.{' '}
            {/* ⚠ WAS "There's nothing to do on this page yet." That sentence was FALSE for
                anyone with a samahan, and it is the sentence the owner read. Scope the
                claim to connections — never to the page. */}
            Your groups above are ready now.
          </InfoTip>
        </div>
      </div>

      <p className="mb-4 text-sm font-medium text-ink/70">A preview of what will live here</p>

      <div className="divide-y divide-ink/10 border-y border-ink/10">
        <PreviewRow
          icon={<Users aria-hidden className="h-5 w-5 text-ink/70" strokeWidth={1.75} />}
          title="Family"
          body="Add only your closest — spouse, parent, sibling, child. Grandparents, cousins, and in-laws appear automatically from those."
        />
        <PreviewRow
          icon={<HeartHandshake aria-hidden className="h-5 w-5 text-ink/70" strokeWidth={1.75} />}
          title="Godparents · Ninong / Ninang"
          body="Created from your binyag, wedding, and confirmation roles — so celebrating together is what connects you. Kumpare/kumare links form on their own."
        />
        <PreviewRow
          icon={<UserPlus aria-hidden className="h-5 w-5 text-ink/70" strokeWidth={1.75} />}
          title="Friends"
          body="Suggested from the people you&rsquo;ve celebrated with — a lighter connection, kept separate from family."
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {['Suggested from your events', 'Confirmed by both sides', 'Adults first', 'Private to you'].map(
          (g) => (
            <Badge key={g} tone="quiet">
              {g}
            </Badge>
          ),
        )}
      </div>
      </div>
    </div>
  );
}

/** A descriptive, non-interactive preview row (no button affordance). */
function PreviewRow({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex min-h-14 items-start gap-3 py-3">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-sm text-ink/70">{body}</p>
      </div>
    </div>
  );
}
