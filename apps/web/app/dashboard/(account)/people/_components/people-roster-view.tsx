'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { HomePinPortal } from '@/app/dashboard/(launcher)/_components/home-segment-bar';
import {
  CalendarHeart,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDashed,
  Clock,
  HandHeart,
  Heart,
  HeartHandshake,
  SlidersHorizontal,
  Network,
  Pencil,
  Plus,
  Send,
  SquareCheck,
  UserPlus,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Popover } from '@/app/dashboard/[eventId]/guests/_components/overlay-primitives';
import { GuestPopup, GuestConfirmActions } from '@/app/dashboard/[eventId]/guests/_components/guest-popup';
import { useShellBarOffset } from '@/app/dashboard/[eventId]/guests/_components/use-shell-bar-offset';
import gs from '@/app/dashboard/[eventId]/guests/_components/guests-screen.module.css';
import { PickMenu, type PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ActionButton } from '@/components/action-button';
import type { ConnectionRelation } from '@/lib/people-connections';
import { RELATION_LABEL, connectionRequestSentence } from '@/lib/people-add';
import type { PeopleRoster, RosterPerson, RosterState } from '@/lib/people-roster';
import { peopleViewHref, type PeopleView, type PeopleViewGates } from '@/lib/people-views';
import { useRouter } from 'next/navigation';
import { rosterNameMatches, rosterQuery } from '@/lib/people-name-match';
import { PEOPLE_PATH, PERSON_PARAM, personCardKey } from '@/lib/people-person-link';
import {
  didNotConfirmLine,
  isRequestForMe,
  isWaitingOnThem,
  labelRequestLine,
  offersPlanTogether,
  waitingForLine,
} from '@/lib/people-label-handshake';
import {
  confirmConnection,
  declineConnection,
  invitePersonToSamahan,
  resendConnectionInvitation,
  setConnectionLabel,
  withdrawConnection,
} from '../actions';
import { formatCount } from '@/lib/format-number';
import { removeFromPeople } from '@/lib/people-remove';
import { FindField, FindNotes, FindResults, INVITE_SOMEONE_KEY, InviteCard, InviteSheet, useFindOrInvite } from './find-or-invite';
import { AccountThumbRow, ThumbTool } from '../../_components/account-thumb-row';
import { PersonAvatar } from './person-avatar';
import { PeopleNeedsYou } from './people-needs-you';
import ps from './people-screen.module.css';
import { PeoplePinnedRow, type PeopleSettings } from './people-pinned-row';
import Link from 'next/link';
import { InfoTip } from '@/app/_components/info-tip';
import { Sheet } from '@/app/_components/sheet';
import { personPageHref } from '@/lib/person-page-link';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { SHEET_LABEL, SheetGroup } from '@/app/_components/sheet-groups';

/** 📵 What a press says when its request never answered. */
const unheard = () => ({ ok: false as const, error: 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.' });

/**
 * people-roster-view.tsx — People, wearing the Guest List's clothes.
 *
 * Owner, 2026-08-21: *"we want the interface of people and guest list to be
 * similar"*, and before that the model itself — *"creating connection to them
 * should be after they become connected to you. just add them first. Then you
 * can set a label. or a samahan, just like the guest list."*
 *
 * ── WHAT IS BORROWED, DELIBERATELY, RATHER THAN INVENTED ───────────────────
 * The Living Roster's grammar, element for element: a CAPTURE BAR that takes one
 * typed line and keeps focus so you can add several in a row (`find-or-invite.tsx`)
 * · a table whose head is the same mono/uppercase/tracking rule · tier header
 * rows · pill CHIPS in the same tint vocabulary (`role-groups.ts`
 * ROLE_GROUP_CHIP) · and a chip that is itself the editor, opening the shared
 * `<Popover>` primitive — the same one the guest rows use, imported rather than
 * copied so the two can never drift apart in behaviour or a11y.
 *
 * The tint mapping is chosen for MEANING, not for variety: ninong/ninang take
 * the violet the roster already gives principal sponsors, and a friend takes
 * the neutral it gives an ordinary guest. Somebody who knows the guest list
 * already knows this page.
 *
 * ── THE PEOPLE REDESIGN (owner 2026-09-28, people-redesign.html) ──────────
 *   · THE FACET PILL ROW IS GONE. "Any set of choices is one dropdown" — the
 *     page's own view picker (Requests · Connected · Following · Followers ·
 *     Alaga · Samahan) replaced it, one level up.
 *   · REQUESTS ARE PINNED AT THE TOP of Connected, and are the whole of the
 *     Requests view, in the owner's words: "{name} is trying to add you from
 *     your {event} event · Accept / Decline". "Confirm" became Accept.
 *   · "Waiting for them" is its own section, LAST.
 *   · ALAGA ARE NOT DRAWN HERE — the Alaga view owns them (one alaga was on
 *     this page three times). They stay in the roster DATA for the guest
 *     list's "Add from people" sheet.
 *   · A REFUSED READ SAYS SO. `connectionsUnavailable` renders its own
 *     sentence; "Nobody here yet" is only ever said about an account that
 *     really has nobody.
 *
 * ── THE ONE THING THAT IS NOT LIKE THE GUEST LIST ──────────────────────────
 * A guest is the host's own record and changes the moment they type. A person
 * here is somebody else's account, and the row's STATE says whose move it is:
 * a request carries Accept and Decline, *waiting for them* carries Send again
 * and Withdraw. Optimism is deliberately absent — a row flipping to
 * "connected" before the other person has agreed would be the product telling
 * a lie about somebody else's decision.
 *
 * ── 2026-10-22 · PEOPLE WEARS TODAY'S GUEST LIST (owner: "People must look
 *    similar to guests … Somewhat but not exactly") ─────────────────────────
 * The approved prototype `prototypes/people_and_memories_template_2026-10-22.html`
 * (P1–P5) + the owner's rulings of the same day. The Guest list moved on (Maker
 * PR 4f, 2026-10-07): one sticky head · folding sections with a round badge ·
 * one-line rows with round buttons · the glass thumb row. People now draws those
 * with the Guest list's OWN stylesheet (`guests-screen.module.css`) and its own
 * `ActionButton`, imported — never copied — so the two cannot drift apart.
 *   · THE VIEW DROPDOWN AT THE TOP IS GONE (owner: "remove it"). The counts line
 *     — "3 connected · 1 waiting for them · 1 asking you" — IS the top, and each
 *     count filters to what it counts (tap again: everyone).
 *   · LOVED ONES (alaga, incl. a business alaga) is a folded section in the list,
 *     like Family and Friends — no longer a view of its own.
 *   · GROUPS (samahan), Following and Followers live under the ≡ filter button in
 *     the thumb row — the place Guests keeps its groups.
 *   · Find-or-invite is the thumb row's field, where Guests keeps "Search or add".
 *   · Row → card: ✎ opens the person's card (the Guest card's bones).
 *   · Select (controller, 2026-10-22, the prototype's question 1): two verbs only
 *     — Ask into group · Remove N. No bulk label: a label needs each person's yes.
 */

const STATE_LABEL: Record<RosterState, string> = {
  connected: 'Connected',
  waiting_them: 'Waiting for them',
  waiting_you: 'Waiting for your answer',
  in_your_care: 'In your care',
};

/** ONE heading style for the whole page (the redesign's problem 5 — four
 *  styles lived on one page). The roster's own rule, used everywhere. */
export const PEOPLE_SECTION_HEADING =
  'text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--sn-ink-500)]';

/** The label pill's tint — the Guest row's pill vocabulary, chosen by MEANING (family warm, ninong violet). */
function pillTint(relation: ConnectionRelation | null): string {
  switch (relation) {
    case 'spouse':
    case 'partner':
    case 'parent':
    case 'child':
    case 'sibling':
      return ps.pillRose ?? '';
    case 'godparent':
    case 'godchild':
      return ps.pillViolet ?? '';
    default:
      return '';
  }
}

/** Whose move is it — see `isWaitingOnThem` (the one rule, tested). */
const waitingOnThem = isWaitingOnThem;

type SectionKey = 'family' | 'ritual' | 'friends' | 'unlabelled' | 'waiting_them';

/** Section order — the shape of a family, then whose move it is, LAST. */
const SECTIONS: Array<{ key: SectionKey; label: string; icon: LucideIcon; match: (p: RosterPerson) => boolean }> = [
  {
    key: 'family',
    label: 'Family',
    icon: Heart,
    match: (p) =>
      p.state === 'connected' &&
      !waitingOnThem(p) &&
      ['partner', 'spouse', 'parent', 'child', 'sibling'].includes(p.relation ?? ''),
  },
  {
    key: 'ritual',
    label: 'Ninong & Ninang',
    icon: HeartHandshake,
    match: (p) =>
      p.state === 'connected' && !waitingOnThem(p) && ['godparent', 'godchild'].includes(p.relation ?? ''),
  },
  {
    key: 'friends',
    label: 'Friends',
    icon: Users,
    match: (p) => p.state === 'connected' && !waitingOnThem(p) && p.relation === 'friend',
  },
  {
    key: 'unlabelled',
    label: 'No label yet',
    icon: CircleDashed,
    match: (p) => p.state === 'connected' && !waitingOnThem(p) && p.relation === null,
  },
  { key: 'waiting_them', label: 'Waiting for them', icon: Clock, match: waitingOnThem },
];

const EMPTY_LINE = 'Nobody here yet.';
const REFUSED_LINE = 'We couldn’t load your people just now. Nothing is lost — refresh in a moment.';
/** The counts line over a refused read — no number at all; the list below says the whole sentence once. */
const REFUSED_COUNTS = 'Not loaded just now';
const PARTLY_REFUSED_LINE =
  'We couldn’t load all of your people just now. Nothing is lost — refresh in a moment.';

/** What the counts line filters to — each count shows exactly the rows it counts. */
export type PeopleFilter = 'all' | 'connected' | 'waiting' | 'asking';

type Run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => void;

/** The ≡ filter button's list (Groups · Following · Followers — owner 2026-10-22). */
export type PeoplePickerProps = { view: PeopleView; options: readonly PickOption[]; gates: PeopleViewGates };

/** 📌 What the page hands the top row: your name, its sliders' list and People settings' values. */
export type PeoplePinProps = { who: string | null; options: readonly PickOption[]; settings: PeopleSettings };

/** A folded section the page hands in (Loved ones · Groups · Your connection tree), drawn after the roster's own. */
export type PeopleExtraSection = {
  key: 'alaga' | 'groups' | 'tree';
  label: string;
  /** null = not counted (unread, or nothing to count) — never printed as 0. */
  count: number | null;
  node: ReactNode;
  /** Folded on first draw (the tree, as drawn). */
  folded?: boolean;
};

export function PeopleRosterView({
  roster,
  relations,
  spouseNote,
  picker,
  pin,
  extra = [],
  initialFilter = 'all',
  focus = null,
  openPerson = null,
  askInto = null,
}: {
  /**
   * 🙋 A Group's "Ask someone from People" (walk 13 Nov 2026, F-W3-11) lands here with that group's id: the list opens
   * in its shipped select mode, so the people are ticked and "Ask N into group" sends — the group's own door used to
   * open People with no way in. Only one of YOUR groups (`roster.mySamahan`) — anything else opens the list as usual.
   */
  askInto?: string | null;
  roster: PeopleRoster;
  /** Offerable labels — the server decides, by the spouse rule. */
  relations: ConnectionRelation[];
  spouseNote: string | null;
  picker: PeoplePickerProps;
  /** 📌 The pinned row's picker list (`pinnedViewOptions`) and People settings' values. */
  pin: PeoplePinProps;
  extra?: PeopleExtraSection[];
  /** `?view=requests` opens on "asking you" (the rail's Requests row). */
  initialFilter?: PeopleFilter;
  /** `?view=alaga` opens on the Loved ones section, folded open, the rest folded shut. */
  focus?: 'alaga' | null;
  /**
   * `?person=<public id>` — open THIS person's card on arrival (owner 2026-10-22: a person result in the
   * shell's search opens their card here). Matched on `RosterPerson.publicId`; no match opens nothing (the
   * page decides what to say). Closing the card drops the param, so a reload does not reopen it; the
   * browser's Back still returns to the results the person came from.
   */
  openPerson?: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<PeopleFilter>(initialFilter);
  const [selectMode, setSelectMode] = useState(Boolean(askInto));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [cardKey, setCardKey] = useState<string | null>(null);
  const [cardFromUrl, setCardFromUrl] = useState(false);
  // `?person=` opens the card AFTER mount: the card is a portal (`GuestPopup`), which the server cannot draw,
  // so opening it in the first render is a hydration mismatch.
  useEffect(() => {
    const key = personCardKey(roster, openPerson);
    if (!key) return;
    setCardKey(key);
    setCardFromUrl(true);
    // The roster object is a fresh prop on every server render; the link is what decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPerson]);
  const [toRemove, setToRemove] = useState<RosterPerson[] | null>(null);
  /** Removed and waiting out the Undo window (owner 2026-11-03) — off the list now, written when the window closes. */
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const find = useFindOrInvite();
  const [inviting, setInviting] = useState(false);
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  useShellBarOffset(rootRef);

  const run: Run = (fn) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await fn().catch(unheard);
      if (!res.ok) setError(res.error);
    });
  };

  // Alaga rows stay in the data (the guest list's sheet reads them) and are
  // never drawn as roster rows — the Loved ones section (the alaga's own cards,
  // where the age fence and the consent stamps live) draws them.
  const connections = roster.people.filter((p) => p.kind === 'connection').filter((p) => !gone.has(p.key));
  // EVERY HANDSHAKE WAITING ON ME — a request to connect, or a label somebody
  // asked on a connection I already have (owner 2026-09-29: "it will show to
  // their requests on people as well").
  const requests = connections.filter(isRequestForMe);

  const shown = connections.filter((p) => p.state !== 'waiting_you');
  const sections = SECTIONS.map((s) => ({ ...s, rows: shown.filter(s.match) })).filter(
    (s) => s.rows.length > 0,
  );
  // THE COUNTS ARE THE ROWS. Each number is the length of exactly the rows its filter draws, so a count and its list
  // cannot disagree (the Guest list's rule, `counts-equal-the-rows.test.ts`).
  const connectedRows = sections.filter((s) => s.key !== 'waiting_them').flatMap((s) => s.rows);
  const waitingRows = sections.find((s) => s.key === 'waiting_them')?.rows ?? [];
  const tally = { connected: connectedRows.length, waiting: waitingRows.length, asking: requests.length };

  // 🔴 A REFUSED READ IS NOT AN EMPTY LIST. The same `[]` arrives either way;
  // only `connectionsUnavailable` tells them apart, so it decides the sentence.
  const emptyLine = roster.connectionsUnavailable ? REFUSED_LINE : EMPTY_LINE;
  const nobody = sections.length === 0 && requests.length === 0;

  // Typing in the field filters the list too (the Guest list's "Search or add").
  // The ONE roster matcher — the shell's search lists your people by the same words (lib/people-name-match.ts).
  const q = rosterQuery(find.line);
  const searching = q.length > 0;
  const nameMatches = (p: RosterPerson) => rosterNameMatches(p.name, q);

  /* 🙋 NEEDS YOU ON TOP (owner 2 Dec 2026, DECISION_LOG "PEOPLE IS ONE LIST: NEEDS YOU ON TOP"; drawing
     `prototypes/people_list_needs_you_2026-12-02/` frame 2). On the whole list, the people asking you and the people
     you are waiting on lead it as one group (`PeopleNeedsYou`), so the loose request rows and the "Waiting for them"
     section near the bottom are not drawn again. Each "See all" is the shipped filter, which still draws them in full;
     Select keeps the plain list. 🔒 people/people-needs-you-is-made-of-filters.test.ts */
  const needsYouOn = filter === 'all' && !selectMode;
  const needsYouShown = needsYouOn && (requests.length > 0 || waitingRows.length > 0);
  const visibleSections = sections.filter((s) =>
    filter === 'all'
      ? !(needsYouOn && s.key === 'waiting_them')
      : filter === 'connected'
        ? s.key !== 'waiting_them'
        : filter === 'waiting'
          ? s.key === 'waiting_them'
          : false,
  );
  const showRequests = (filter === 'all' && !needsYouOn) || filter === 'asking';
  const showExtra = filter === 'all';

  const [open, setOpen] = useState<Set<string>>(() => {
    if (focus === 'alaga') return new Set(['alaga']);
    return new Set([...SECTIONS.map((s) => s.key as string), ...extra.filter((e) => !e.folded).map((e) => e.key)]);
  });
  const allKeys = [...visibleSections.map((s) => s.key as string), ...(showExtra ? extra.map((e) => e.key) : [])];
  const allOpen = allKeys.length > 0 && allKeys.every((k) => open.has(k));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const card = cardKey ? connections.find((p) => p.key === cardKey) ?? null : null;
  const pickedRows = shown.filter((p) => picked.has(p.key));
  const askable = pickedRows.filter((p) => p.state === 'connected');
  const leaveSelect = () => {
    setSelectMode(false);
    setPicked(new Set());
  };

  /* "Send again" on the Waiting for them head (owner 2 Dec 2026: yes, by the SAME rules as Guests' Nudge — the shipped
     action on the set, nothing added): the row's own `resendConnectionInvitation`, once for each request still waiting
     (a label you asked has no email to send again, as on its row). Said as it happened. */
  const resendable = waitingRows.filter((p) => p.state === 'waiting_them');
  function sendAgainToAll() {
    const people = resendable;
    if (people.length === 0) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      let sent = 0;
      for (const p of people) {
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
        const res = await resendConnectionInvitation(p.connectionId ?? '').catch(() => null);
        if (res?.ok && res.delivered) sent += 1;
      }
      if (sent === people.length) setNotice(`Sent again to ${formatCount(sent)}.`);
      else setError(`${formatCount(people.length - sent)} of ${formatCount(people.length)} didn’t send — try again in a moment.`);
    });
  }

  function askIntoGroup(communityId: string) {
    const name = roster.mySamahan.find((s) => s.id === communityId)?.name ?? 'the group';
    const people = askable;
    if (people.length === 0) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      let sent = 0;
      for (const p of people) {
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
        const res = await invitePersonToSamahan({ connectionId: p.connectionId ?? '', communityId }).catch(() => null);
        if (res?.ok && res.delivered) sent += 1;
      }
      // Said as it happened — never "sent" for an ask that did not go.
      if (sent === people.length) setNotice(`Invitation to ${name} sent to ${formatCount(sent)}.`);
      else setError(`${formatCount(people.length - sent)} of ${formatCount(people.length)} invitations to ${name} didn’t send — try again in a moment.`);
      leaveSelect();
    });
  }

  /* 📌 THE PINNED ROW (owner 2026-10-28, "People and Groups approved"): People ▾ · connected · asking you · Invite · ⚙,
     one 44-px row in the sticky block (`PeoplePinnedRow`). "Waiting for them" left the row for the ≡ list's "This
     list" group (the row holds the approved two doors); its section is still drawn in the list. The refusal lines sit
     UNDER the sticky block — the block is one row. */
  const topLine = (
    <>
      <HomePinPortal>
      <div className={gs.stick} data-people-head="">
        <PeoplePinnedRow
          who={pin.who}
          face="people"
          tour="people-counts"
          view="connected"
          options={pin.options}
          gates={picker.gates}
          note={roster.connectionsUnavailable && tally.connected + tally.waiting + tally.asking === 0 ? REFUSED_COUNTS : nobody ? 'Nobody yet' : null}
          /* ↪ 2 Dec 2026 (drawing frame 7, "People 6 connected"): the top says ONE count. The people asking you lead the
             list itself and ride the bar's People tab as its mark, so the top no longer repeats them. */
          doors={[
            { key: 'connected', n: tally.connected, word: 'connected', on: filter === 'connected', onTap: () => setFilter(filter === 'connected' ? 'all' : 'connected') },
          ]}
          action={{ kind: 'invite', onTap: () => setInviting(true) }}
          settings={pin.settings}
        />
      </div>
      </HomePinPortal>
      {roster.connectionsUnavailable && !nobody ? (
        <p role="status" className={`${gs.replied}`} data-people-refused>
          {PARTLY_REFUSED_LINE}
        </p>
      ) : null}
      {roster.samahanUnavailable ? (
        <p className={gs.replied}>We couldn’t read your groups just now, so the groups on each row may be missing some.</p>
      ) : null}
      {filter === 'waiting' ? (
        <p className={`${gs.replied}`} data-people-filter-line="waiting">
          Showing the {formatCount(tally.waiting)} waiting for them ·{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => setFilter('all')}>
            Show everyone
          </button>
        </p>
      ) : null}
      {/* "See all" on Needs you › Asking you lands here — the same way back as the waiting filter's line. */}
      {filter === 'asking' && tally.asking > 0 ? (
        <p className={`${gs.replied}`} data-people-filter-line="asking">
          Showing the {formatCount(tally.asking)} asking you ·{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => setFilter('all')}>
            Show everyone
          </button>
        </p>
      ) : null}
    </>
  );

  const rowFor = (p: RosterPerson) => (
    <PersonRow
      key={p.key}
      person={p}
      relations={relations}
      pending={pending}
      selectMode={selectMode}
      picked={picked.has(p.key)}
      onToggle={() =>
        setPicked((prev) => {
          const next = new Set(prev);
          if (next.has(p.key)) next.delete(p.key);
          else next.add(p.key);
          return next;
        })
      }
      onOpen={() => setCardKey(p.key)}
      onRemove={() => setToRemove([p])}
      setNotice={setNotice}
      setError={setError}
    />
  );

  const fold = (key: string, label: string, icon: LucideIcon, n: number | null, body: ReactNode) => {
    const opened = open.has(key);
    const Icon = icon;
    return (
      <section
        key={key}
        className={`${gs.sec} ${opened ? gs.open : ''}`}
        data-people-section={key}
        data-open={opened ? 'true' : 'false'}
        data-tour={key === 'alaga' ? 'people-loved-ones' : undefined}
      >
        <div className={gs.barWrap}>
          <button type="button" className={gs.bar} aria-expanded={opened} onClick={() => toggle(key)} data-section-head="">
            <span className={gs.ico} aria-hidden>
              <Icon strokeWidth={1.9} />
            </span>
            <span className={gs.lab}>{label}</span>
            {n === null ? null : <span className={gs.n}>· {formatCount(n)}</span>}
            <ChevronDown className={gs.chev} style={{ flex: '0 0 auto' }} aria-hidden strokeWidth={1.9} width={18} height={18} />
          </button>
        </div>
        <div className={gs.fold}>
          <div>{body}</div>
        </div>
      </section>
    );
  };

  const list = searching ? (
    // 📌 Where a search's results draw — pinned under the chrome (lib/search-pin.ts).
    <div data-people-search="" data-search-results="">
      {/* ✉ The first result is the invite (owner 2026-10-25, "do the same on People") — then who is on your list, then
          who is on Setnayan. 🔒 people/people-wears-the-guest-list.test.ts */}
      <InviteCard f={find} />
      {(() => {
        const mine = shown.filter(nameMatches);
        return mine.length > 0 ? (
          <section className={gs.sec} data-people-section="matches">
            <div className={gs.barWrap}>
              <span className={gs.bar} style={{ cursor: 'default' }}>
                <span className={gs.ico} aria-hidden>
                  <Users strokeWidth={1.9} />
                </span>
                <span className={gs.lab}>On your list</span>
                <span className={gs.n}>· {formatCount(mine.length)}</span>
              </span>
            </div>
            {mine.map(rowFor)}
          </section>
        ) : null;
      })()}
      <FindResults f={find} card={false} />
    </div>
  ) : (
    <div data-people-rows="">
      {needsYouOn ? (
        <PeopleNeedsYou
          asking={requests}
          waiting={waitingRows}
          askingRow={(p) => <RequestRow key={p.key} person={p} pending={pending} run={run} />}
          waitingRow={rowFor}
          onSendAgain={resendable.length > 0 ? sendAgainToAll : null}
          sending={pending}
          onSeeAll={setFilter}
        />
      ) : null}
      {needsYouShown && visibleSections.length > 0 ? (
        <h2 className="px-1 pb-1 pt-2 text-sn-md font-semibold text-ink/60" data-people-your-people="">
          Your people
        </h2>
      ) : null}
      {/* PINNED — while anybody waits on you, before everything else (owner
          2026-09-28: "Requests pinned at top of Connected"), in the Guest list's
          "requests to join" shape. The bell lands on this page. */}
      {showRequests && requests.length > 0 ? (
        <ul className="list-none" data-people-requests="">
          {requests.map((p) => (
            <RequestRow key={p.key} person={p} pending={pending} run={run} />
          ))}
        </ul>
      ) : null}
      {filter === 'asking' && requests.length === 0 ? (
        <p className={`${gs.empty} py-6`}>
          {roster.connectionsUnavailable
            ? 'We couldn’t load your requests just now. Nothing is lost — refresh in a moment.'
            : 'Nobody is waiting on your answer right now.'}
        </p>
      ) : null}

      {nobody && filter === 'all' ? (
        <div className={ps.empty} data-people-empty="">
          <p className={ps.emptyLead}>{emptyLine}</p>
          {roster.connectionsUnavailable ? null : (
            <>
              <p className={ps.emptyQuiet}>A name is enough to find them on Setnayan; a name and their email invites them.</p>
              <ActionButton
                tone="brand"
                main
                icon={Plus}
                label="Add someone"
                onClick={() => find.inputRef.current?.focus()}
                data-testid="people-empty-door"
              />
            </>
          )}
        </div>
      ) : null}

      {visibleSections.map((sec) => fold(sec.key, sec.label, sec.icon, sec.rows.length, sec.rows.map(rowFor)))}
      {showExtra
        ? extra.map((e) =>
            // An empty account sees the tree's own sentence under the door, unframed (P3) — not a folded heading.
            e.key === 'tree' && nobody ? (
              <div key={e.key} className={ps.emptyTree}>
                {e.node}
              </div>
            ) : (
              fold(e.key, e.label, e.key === 'alaga' ? HandHeart : e.key === 'groups' ? UsersRound : Network, e.count, e.node)
            ),
          )
        : null}
    </div>
  );

  /* ═══ THE ONE THUMB ROW (owner 2026-10-22; prototypes/one_thumb_row_2026-10-22.html): ≡ · [Find or invite] ═══
     ≡ is ONE dropdown (any set of choices is a dropdown): the views (Your people · Following · Followers · Groups),
     the list's own two tools — Expand / Collapse all and Select — and "Invite someone", the row's former ＋ Invite
     (owner 2026-10-25: "remove the +… do the same on People"; a typed name's first result is the invite). */
  const filterPick = (
    <ThumbTool tour="people-view">
      <span data-pick="" data-people-filter="" className="contents">
        <PickMenu
          label="People — show, or work the list"
          value={picker.view}
          options={[
            ...picker.options.map((o) => ({ ...o, group: 'Show', icon: <SlidersHorizontal className="h-5 w-5" strokeWidth={1.9} /> })),
            ...(nobody
              ? []
              : [
                  { key: 'list:fold', label: allOpen ? 'Collapse all' : 'Expand all', group: 'This list', icon: allOpen ? <ChevronsDownUp className="h-5 w-5" strokeWidth={1.9} /> : <ChevronsUpDown className="h-5 w-5" strokeWidth={1.9} /> },
                  { key: 'list:select', label: 'Select', group: 'This list', icon: <SquareCheck className="h-5 w-5" strokeWidth={1.9} /> },
                  ...(tally.waiting > 0
                    ? [{ key: 'list:waiting', label: `Waiting for them ${formatCount(tally.waiting)}`, group: 'This list', icon: <Clock className="h-5 w-5" strokeWidth={1.9} /> }]
                    : []),
                ]),
            { key: INVITE_SOMEONE_KEY, label: 'Invite someone', group: 'Add', icon: <UserPlus className="h-5 w-5" strokeWidth={1.9} /> },
          ]}
          onPick={(k) => {
            if (k === INVITE_SOMEONE_KEY) return setInviting(true);
            if (k === 'list:fold') return setOpen(allOpen ? new Set() : new Set(allKeys));
            if (k === 'list:select') return setSelectMode(true);
            if (k === 'list:waiting') return setFilter(filter === 'waiting' ? 'all' : 'waiting');
            router.push(peopleViewHref(k as PeopleView, picker.gates));
          }}
          dataAttr="data-people-views"
        />
      </span>
    </ThumbTool>
  );
  const thumb = selectMode ? (
    <AccountThumbRow
      data={{ 'data-people-thumb': 'select' }}
      tools={
        <ThumbTool>
          <ActionButton tone="neutral" iconOnly icon={SquareCheck} label="Done" onClick={leaveSelect} data-testid="people-bulk-done" />
        </ThumbTool>
      }
      field={
        roster.mySamahan.length > 0 ? (
          <span data-pick="" className={ps.growPick} data-bulk-ask="">
            <PickMenu
              label="Ask the selected into"
              value={null}
              buttonText={askable.length === 0 ? 'Ask into group' : `Ask ${formatCount(askable.length)} into group`}
              options={roster.mySamahan.map((s) => ({ key: s.id, label: s.name, icon: <UsersRound className="h-5 w-5" strokeWidth={1.9} /> }))}
              onPick={askIntoGroup}
            />
          </span>
        ) : (
          <span className="flex h-full min-w-0 flex-1 items-center px-3.5 text-[13px] text-ink/70">Make a group to ask people into it.</span>
        )
      }
      action={
        <ActionButton
          tone="danger"
          filled
          icon={X}
          label={`Remove ${formatCount(pickedRows.length)}`}
          waiting={pickedRows.length === 0}
          onClick={() => (pickedRows.length > 0 ? setToRemove(pickedRows) : undefined)}
          data-testid="people-bulk-remove"
        />
      }
    />
  ) : (
    <AccountThumbRow data={{ 'data-people-thumb': 'list' }} tools={filterPick} field={<FindField f={find} />} />
  );

  return (
    <div ref={rootRef} className={`${gs.screen} ${ps.people}`} data-people-view="connected" data-people-screen="">
      {/* ↩ The one Undo toast for a removed person (owner 2026-11-03, "SWIPE LEFT TO DELETE ON EVERY LIST ROW"). */}
      <UndoToastHost />
      {topLine}
      {error ? (
        <p role="alert" className="py-2 text-sm text-[rgb(var(--color-danger))]">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="py-2 text-sm text-mulberry-600">
          {notice}
        </p>
      ) : null}
      <FindNotes f={find} />
      {list}
      {thumb}
      <InviteSheet f={find} open={inviting} onClose={() => setInviting(false)} />
      {card ? (
        <PersonCard
          person={card}
          relations={relations}
          spouseNote={spouseNote}
          samahan={roster.mySamahan}
          pending={pending}
          run={run}
          onClose={() => {
            setCardKey(null);
            if (cardFromUrl) {
              setCardFromUrl(false);
              router.replace(withoutPersonParam(), { scroll: false });
            }
          }}
          onRemove={() => {
            setCardKey(null);
            setToRemove([card]);
          }}
          setNotice={setNotice}
          setError={setError}
        />
      ) : null}
      {toRemove ? (
        <GuestPopup kind="confirm" onClose={() => setToRemove(null)} label="Remove from your people">
          <p className="text-lg font-semibold text-ink">
            {toRemove.length === 1 ? `Remove ${toRemove[0]!.name}?` : `Remove ${formatCount(toRemove.length)} people?`}
          </p>
          <p className="mb-3 mt-1 text-sm text-ink/70">
            {toRemove.length === 1 && toRemove[0]!.state === 'waiting_them'
              ? 'Your request is taken back. They are not told.'
              : 'They leave your people. You can add them again any time.'}
          </p>
          <GuestConfirmActions
            keep={<ActionButton tone="neutral" icon={Check} label="Keep" onClick={() => setToRemove(null)} />}
            go={
              <ActionButton
                tone="danger"
                icon={X}
                label="Remove"
                waiting={pending}
                onClick={() => {
                  // 🔒 COUNTED, NEVER ASSUMED (owner 2026-10-23, "why can't i delete anyone"): an empty or partial
                  // id list is refused before any call, and each call's own answer decides — `lib/people-remove.ts`.
                  const rows = toRemove;
                  setToRemove(null);
                  leaveSelect();
                  // ↩ UNDO AFTER THE WARNING (owner 2026-11-03, "SWIPE LEFT TO DELETE ON EVERY LIST ROW" — "Undo
                  // everywhere"): they leave the list now and the removal is written when the Undo window closes, so
                  // Undo writes nothing. A refusal brings them back, and its own words are said under the list.
                  const keys = rows.map((r) => r.key);
                  const one = rows.length === 1 ? rows[0]! : null;
                  deleteWithUndo({
                    label: one
                      ? one.state === 'waiting_them'
                        ? `Your request to ${one.name} is taken back`
                        : `${one.name} left your people`
                      : `Removed ${formatCount(rows.length)} people`,
                    hide: () => setGone((prev) => new Set([...prev, ...keys])),
                    restore: () =>
                      setGone((prev) => {
                        const next = new Set(prev);
                        for (const k of keys) next.delete(k);
                        return next;
                      }),
                    commit: async () => {
                      const res = await removeFromPeople(rows, (id) => withdrawConnection(id));
                      if (!res.ok) setError(res.error);
                      return res;
                    },
                    failed: rows.length === 1 ? 'Couldn’t remove them. They’re back — try again.' : 'Couldn’t remove them all. They’re back — try again.',
                  });
                }}
                data-testid="people-remove-confirm"
              />
            }
          />
        </GuestPopup>
      ) : null}
    </div>
  );
}

/**
 * REQUESTS — everything waiting on MY answer, as the Guest list's pinned "requests to join" row: the sentence,
 * the label line, round ✓ Accept and ✕ Decline. Two kinds, one list, one pair of buttons:
 *
 *   · a request to CONNECT — the owner's words, *"{name} is trying to add you
 *     from your {event} {type} event"*, via `connectionRequestSentence` (the
 *     bell's title uses the same function). When the request carries a label,
 *     the label is named too: accepting the request accepts it.
 *   · a LABEL asked on a connection I already have (owner 2026-09-29:
 *     *"assigning a label needs a handshake"*) — "Ice added you as their
 *     Sibling".
 *
 * One partner at a time: accepting a partner while I hold one comes back as a
 * QUESTION (replace?), answered in place — never a refusal to decode.
 */
type AnswerResult =
  | { ok: true; asked?: boolean }
  | { ok: false; error: string }
  | { ok: false; replacePartner: { question: string } };

function RequestRow({ person: p, pending, run }: { person: RosterPerson; pending: boolean; run: Run }) {
  const [question, setQuestion] = useState<string | null>(null);
  const isLabelAsk = p.state === 'connected' && p.ask?.state === 'waiting_you';
  const id = p.connectionId ?? '';

  // Accept — and, if it comes back as the one-partner question, hold the
  // question here until they answer it.
  function accept(replacePartner: boolean) {
    run(async () => {
      const res: AnswerResult = await confirmConnection(id, { replacePartner, label: isLabelAsk });
      if (!res.ok && 'replacePartner' in res) {
        setQuestion(res.replacePartner.question);
        return { ok: true };
      }
      setQuestion(null);
      return res.ok ? { ok: true } : res;
    });
  }

  // 👤 The face and the sentence open their page (owner 2026-10-25); Accept / Decline stay where they are.
  const href = personPageHref(p);
  const sentence = isLabelAsk && p.ask ? labelRequestLine(p.name, p.ask.word) : connectionRequestSentence(p.name, p.fromEvent);
  return (
    <li className={gs.g} data-request-kind={isLabelAsk ? 'label' : 'connect'} data-people-request="">
      {href ? (
        <Link href={href} className={gs.ava} tabIndex={-1} aria-hidden data-person-page-link="">
          <PersonAvatar name={p.name} size="row" />
        </Link>
      ) : (
        <span className={gs.ava} aria-hidden>
          <PersonAvatar name={p.name} size="row" />
        </span>
      )}
      <span className="min-w-0 text-sm leading-snug text-ink">
        {isLabelAsk && p.ask ? (
          <PersonNameLink href={href} name={p.name} className="font-semibold" data={{ 'data-request-sentence': '' }}>
            {sentence}
          </PersonNameLink>
        ) : (
          <>
            <PersonNameLink href={href} name={p.name} className="font-semibold" data={{ 'data-request-sentence': '' }}>
              {sentence}
            </PersonNameLink>
            {p.storedRelation ? (
              <span className={`${gs.meta} block`} data-request-label>
                {labelRequestLine(p.name, p.storedRelation)}
              </span>
            ) : null}
          </>
        )}
        {question ? (
          <span className="mt-1.5 block text-[13px] text-ink" role="status" data-replace-partner>
            {question}
          </span>
        ) : null}
      </span>
      <span className={gs.acts}>
        {question ? (
          <>
            <ActionButton tone="brand" main icon={Check} label="Yes, change it" onClick={() => accept(true)} disabled={pending} />
            <ActionButton tone="neutral" icon={X} label="Keep as is" onClick={() => setQuestion(null)} disabled={pending} />
          </>
        ) : (
          <>
            <ActionButton tone="ok" icon={Check} label="Accept" name={`Accept ${p.name}`} onClick={() => accept(false)} disabled={pending} />
            <ActionButton
              tone="neutral"
              icon={X}
              label="Decline"
              name={`Decline ${p.name}`}
              onClick={() => run(() => declineConnection(id, { label: isLabelAsk }))}
              disabled={pending}
            />
          </>
        )}
      </span>
    </li>
  );
}

/** A label result, narrowed to what `run` reports. */
function plain(res: AnswerResult): { ok: true } | { ok: false; error: string } {
  if (res.ok) return { ok: true };
  return 'error' in res ? res : { ok: false, error: res.replacePartner.question };
}

/**
 * ONE PERSON, ONE LINE — the Guest row's anatomy (`guests-screen.module.css` `.g`): the round face · the name ·
 * the pill line (the label pill IS the editor, then "· group", then whose move it is) · round buttons at the
 * right end. Connected: ✎ (the card). Waiting for them: ➤ Send again. 👈 Remove / Withdraw is the row's SWIPE (owner
 * 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST ROW — NO VISIBLE ✕ ON ROWS"): swipe left on a phone, the
 * hover trash on a computer — the same `onRemove`, so the same warning ("Remove … from your people?") and then Undo.
 * The card's foot keeps its Remove for the keyboard. None in select mode — a row is a thing to tick there.
 */
function PersonRow({
  person: p,
  relations,
  pending,
  selectMode,
  picked,
  onToggle,
  onOpen,
  onRemove,
  setNotice,
  setError,
}: {
  person: RosterPerson;
  relations: ConnectionRelation[];
  pending: boolean;
  selectMode: boolean;
  picked: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onRemove: () => void;
  setNotice: (s: string | null) => void;
  setError: (s: string | null) => void;
}) {
  const [busy, startTransition] = useTransition();
  const act = () => (selectMode ? onToggle() : onOpen());
  const resend = () =>
    startTransition(async () => {
      setError(null);
      setNotice(null);
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await resendConnectionInvitation(p.connectionId ?? '').catch(unheard);
      if (!res.ok) setError(res.error);
      else setNotice(res.delivered ? 'Sent again.' : 'The email didn’t send — try again in a moment.');
    });
  /* 👤 THE FACE AND THE NAME OPEN THEIR PAGE (owner 2026-10-25, the roster: "i want to see the 3") — every
     kind of row with an account: labelled, no label yet, and waiting for them. ✎ Edit still opens the card
     (which carries "See … page" too), ✕ stays. Select mode keeps both as the tick. No account handle → the
     old press: the card. 🔒 people/every-person-row-opens-their-page.test.ts */
  const href = selectMode ? null : personPageHref(p);
  const row = (
    <div className={`${gs.g} ${picked ? gs.picked : ''}`} data-person-row="" data-person-state={p.state}>
      {href ? (
        <Link href={href} className={gs.ava} aria-label={`Open ${p.name}’s page`} data-person-page-link="">
          <PersonAvatar name={p.name} size="row" />
        </Link>
      ) : (
        <button
          type="button"
          className={gs.ava}
          onClick={act}
          aria-label={`${selectMode ? (picked ? 'Unselect' : 'Select') : 'Open'} ${p.name}`}
          aria-pressed={selectMode ? picked : undefined}
        >
          {selectMode ? picked ? <Check aria-hidden strokeWidth={2.2} /> : null : <PersonAvatar name={p.name} size="row" />}
        </button>
      )}
      <div className={gs.who}>
        {href ? (
          <Link href={href} className={`${gs.nm} ${ps.nameBtn}`} data-row-name="" data-person-page-link="">
            <span className={gs.nmt}>{p.name}</span>
          </Link>
        ) : (
          <button type="button" className={`${gs.nm} ${ps.nameBtn}`} onClick={act} data-row-name="">
            <span className={gs.nmt}>{p.name}</span>
          </button>
        )}
        <div className={`${gs.meta} ${ps.meta}`}>
          {p.state === 'waiting_them' ? (
            <span className={`${gs.pill} ${gs.pillWine}`}>{STATE_LABEL.waiting_them}</span>
          ) : (
            <LabelCell person={p} relations={relations} disabled={pending || selectMode} />
          )}
          {p.samahan.length > 0 ? <span className="truncate">· {p.samahan.join(', ')}</span> : null}
        </div>
      </div>
      {selectMode ? null : (
        <span className={gs.acts} data-row-acts="">
          {p.state === 'waiting_them' ? (
            <ActionButton tone="info" icon={Send} label="Send again" name={`Send again to ${p.name}`} onClick={resend} disabled={pending || busy} />
          ) : (
            <ActionButton tone="neutral" icon={Pencil} label="Edit" name={`Open ${p.name}`} onClick={onOpen} />
          )}
        </span>
      )}
    </div>
  );
  if (selectMode) return row;
  const waiting = p.state === 'waiting_them';
  return (
    <SwipeToDelete
      label={waiting ? `Withdraw ${p.name}` : `Remove ${p.name}`}
      word={waiting ? 'Withdraw' : 'Remove'}
      icon={X}
      onDelete={onRemove}
      busy={pending || busy}
      radiusClass=""
      surfaceClass="bg-[var(--gs-paper)]"
    >
      {row}
    </SwipeToDelete>
  );
}

/**
 * ROW → CARD (P4): the Guest card's bones — face · eyebrow · name · state pill · TOGETHER (where the request
 * came from · "Plan an event together" under the same rule) · key/value rows Label and Group, each the shipped
 * editor · the foot's Remove. What the card does NOT draw, because no read carries it yet, is named in the PR:
 * the events you share and the person's slice of the tree.
 */
function PersonCard({
  person: p,
  relations,
  spouseNote,
  samahan,
  pending,
  run,
  onClose,
  onRemove,
  setNotice,
  setError,
}: {
  person: RosterPerson;
  relations: ConnectionRelation[];
  spouseNote: string | null;
  samahan: Array<{ id: string; name: string }>;
  pending: boolean;
  run: Run;
  onClose: () => void;
  onRemove: () => void;
  setNotice: (s: string | null) => void;
  setError: (s: string | null) => void;
}) {
  const first = p.name.split(/\s+/)[0] ?? p.name;
  // 👤 Their page, near the top — what the owner was reaching for when he opened Elise (2026-10-25).
  const href = personPageHref(p);
  // The group line is only true where the group can be asked — CardGroup's own condition.
  const canAskGroup = p.kind === 'connection' && p.state === 'connected' && samahan.length > 0;
  const outgoingAsk = p.state === 'connected' && p.ask?.state === 'waiting_them';
  return (
    <Sheet open onClose={onClose} labelledById="person-card-name" rise>
      <div className={ps.cardBody} data-person-card="">
      <div className="flex items-start gap-3.5">
        <span className={`${ps.cardFace} ${pillTint(p.relation)}`} aria-hidden>
          <PersonAvatar name={p.name} size="row" />
        </span>
        {/* No eyebrow (owner 2026-10-25, "wording is too much"): it said the state the pill says and the label
            the Label row says. Name + state, then the page. */}
        <div className="min-w-0">
          <h2 id="person-card-name" className="mt-0.5 text-2xl font-semibold leading-tight text-ink">
            {p.name}
          </h2>
          <span className={`${gs.pill} ${p.state === 'connected' ? gs.pillOk : gs.pillWine} ${ps.pillRow} mt-2`}>
            {p.state === 'connected' ? <Check aria-hidden className="h-3 w-3" strokeWidth={2.2} /> : null}
            {STATE_LABEL[p.state]}
          </span>
        </div>
      </div>

      {href ? (
        <Link
          href={href}
          className={`${ps.kv} mt-4 justify-between text-base font-medium text-ink`}
          data-card-page-link=""
          data-person-page-link=""
        >
          <span>See {first}’s page</span>
          <ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={1.75} />
        </Link>
      ) : null}

      {p.fromEvent || offersPlanTogether({
        relationForViewer: p.relation,
        connected: p.state === 'connected',
        askPending: p.ask?.state === 'waiting_them' || p.ask?.state === 'waiting_you',
        sharesAnEvent: p.sharesAnEvent,
      }) ? (
        <div>
          {/* 🪟 The card's groups are told by space, not letter-spaced capitals (owner 8 Dec 2026, simpler pop-ups). */}
          <SheetGroup name="Together" />
          {p.fromEvent ? (
            <p className="mt-1.5 text-[15px] text-ink" data-card-from-event="">
              {connectionRequestSentence(p.name, p.fromEvent)}
            </p>
          ) : null}
          <PlanTogether person={p} />
        </div>
      ) : null}

      {p.state === 'connected' ? (
        <div>
          <SheetGroup name={`What ${first} is to you`} />
          <div className={ps.kv}>
            {/* The two notes the card used to print in full live behind this ⓘ (owner 2026-10-25). */}
            <InfoTip label="Label" className={ps.k} align="start">
              {first} confirms a label before it counts — lolo, lola, pinsan and the in-laws come out of these on their own.
              {spouseNote ? <span className="mt-1.5 block">{spouseNote}</span> : null}
            </InfoTip>
            <span className={ps.v}>
              <CardLabel person={p} relations={relations} disabled={pending} setError={setError} />
            </span>
          </div>
          <div className={ps.kv}>
            {canAskGroup ? (
              <InfoTip label="Group" className={ps.k} align="start">
                They get the group’s link. They’re in it once they open it — not before.
              </InfoTip>
            ) : (
              <span className={ps.k}>Group</span>
            )}
            <span className={ps.v}>
              <CardGroup
                person={p}
                samahan={samahan}
                disabled={pending}
                onSent={(m) => {
                  setError(null);
                  setNotice(m);
                }}
                onFailed={(m) => {
                  setNotice(null);
                  setError(m);
                }}
              />
            </span>
          </div>
          {outgoingAsk ? (
            <ActionButton
              tone="neutral"
              icon={X}
              label="Take back the label"
              className="mt-3"
              onClick={() => run(() => setConnectionLabel(p.connectionId ?? '', null).then(plain))}
              disabled={pending}
            />
          ) : null}
        </div>
      ) : null}

      <ActionButton
        tone="danger"
        icon={X}
        label={p.state === 'waiting_them' ? `Withdraw your request to ${first}` : `Remove ${first} from your people`}
        onClick={onRemove}
        className="mt-6"
        data-card-remove=""
      />
      </div>
    </Sheet>
  );
}

/**
 * THE CARD'S LABEL ROW (P5) — the same words and the same handshake as the row's pill, as the shipped `PickMenu`
 * (the control for a set of choices, owner 2026-09-28). A PickMenu, not the row's Popover, because the card is a
 * pop-up: everything behind it is `inert`, and the Popover's portal is behind it.
 */
function CardLabel({
  person,
  relations,
  disabled,
  setError,
}: {
  person: RosterPerson;
  relations: ConnectionRelation[];
  disabled: boolean;
  setError: (s: string | null) => void;
}) {
  const [busy, startTransition] = useTransition();
  const [question, setQuestion] = useState<{ text: string; next: ConnectionRelation } | null>(null);
  if (!person.canLabel) {
    return <span className="text-[15px] text-ink">{person.relation ? RELATION_LABEL[person.relation] : 'No label yet'}</span>;
  }
  const ask = person.ask && person.ask.state !== 'waiting_you' ? person.ask : null;
  const current = ask ? ask.word : person.relation;
  const first = person.name.split(/\s+/)[0] ?? person.name;
  function commit(next: ConnectionRelation | null, replacePartner = false) {
    setError(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setConnectionLabel(person.connectionId ?? '', next, { replacePartner }).catch(unheard);
      if (res.ok) return setQuestion(null);
      if ('replacePartner' in res) {
        if (next) setQuestion({ text: res.replacePartner.question, next });
        return;
      }
      setError(res.error);
    });
  }
  return (
    <span className="flex w-full flex-col gap-1.5" data-card-label="">
      <span data-pick="" className={`${ps.cardPick} ${disabled || busy ? 'pointer-events-none opacity-60' : ''}`}>
        <PickMenu
          label={`How is ${first} yours?`}
          value={current}
          buttonText={current ? RELATION_LABEL[current] : 'Pick one'}
          options={[
            ...relations.map((r) => ({ key: r, label: RELATION_LABEL[r] })),
            ...(current ? [{ key: 'none', label: 'Remove the label' }] : []),
          ]}
          onPick={(k) => commit(k === 'none' ? null : (k as ConnectionRelation))}
          dataAttr="data-label-pill"
        />
      </span>
      {ask ? (
        <span className="text-[13px] text-ink/70" data-label-ask-state={ask.state}>
          {ask.state === 'waiting_them' ? waitingForLine(person.name) : didNotConfirmLine(person.name)}
        </span>
      ) : null}
      {question ? (
        <span className="flex flex-col gap-1.5" role="status" data-replace-partner>
          <span className="text-[13px] leading-snug text-ink">{question.text}</span>
          <span className="flex gap-2">
            <ActionButton tone="brand" main icon={Check} label="Yes, change it" onClick={() => commit(question.next, true)} disabled={busy} />
            <ActionButton tone="neutral" icon={X} label="Keep as is" onClick={() => setQuestion(null)} disabled={busy} />
          </span>
        </span>
      ) : null}
    </span>
  );
}

/**
 * THE CARD'S GROUP ROW — the groups they are in, and "Ask into…" as a PickMenu.
 *
 * ⚖ THE ASK SENDS AN INVITATION; IT DOES NOT ADD THEM. `community_members` admits INSERT only for a Setnayan admin,
 * so the product's own consent model already says a person is ASKED into a samahan and never placed in one. A
 * group's name appears on the row when they actually join — never before.
 */
function CardGroup({
  person,
  samahan,
  disabled,
  onSent,
  onFailed,
}: {
  person: RosterPerson;
  samahan: Array<{ id: string; name: string }>;
  disabled: boolean;
  onSent: (message: string) => void;
  onFailed: (message: string) => void;
}) {
  const [busy, startTransition] = useTransition();
  const canAsk = person.kind === 'connection' && person.state === 'connected' && samahan.length > 0;
  function ask(communityId: string) {
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await invitePersonToSamahan({
        connectionId: person.connectionId ?? '',
        communityId,
      }).catch(unheard);
      if (!res.ok) return onFailed(res.error);
      onSent(
        res.delivered
          ? `Invitation to ${res.samahan} sent to ${person.name}.`
          : `The invitation to ${res.samahan} didn’t send — try again in a moment.`,
      );
    });
  }
  return (
    <span className="flex w-full flex-col gap-1.5" data-card-group="">
      {person.samahan.length > 0 && !canAsk ? <span className="text-[15px] text-ink">{person.samahan.join(', ')}</span> : null}
      {canAsk ? (
        <span data-pick="" className={`${ps.cardPick} ${disabled || busy ? 'pointer-events-none opacity-60' : ''}`}>
          <PickMenu
            label="Ask them into"
            value={null}
            buttonText={person.samahan.length > 0 ? person.samahan.join(', ') : 'Ask into a group'}
            options={samahan.map((s) => ({ key: s.id, label: s.name }))}
            onPick={ask}
          />
        </span>
      ) : person.samahan.length === 0 ? (
        <span className="text-sm text-ink/70">No group yet</span>
      ) : null}
    </span>
  );
}

/**
 * The label IS the editor — tap the pill, pick the word (the Guest row's pill now, the same Popover as ever).
 *
 * On a connection they already accepted, picking a word ASKS for it (owner
 * 2026-09-29: "assigning a label needs a handshake"): the pill then shows the
 * asked word with "Waiting for <name> to confirm" — or "<name> didn't confirm"
 * once they have said no. Picking Partner while you already have one asks to
 * replace, in place, before anything is written.
 */
function LabelCell({
  person,
  relations,
  disabled,
}: {
  person: RosterPerson;
  relations: ConnectionRelation[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const [failed, setFailed] = useState<string | null>(null);
  const [question, setQuestion] = useState<{ text: string; next: ConnectionRelation } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const pillClass = (relation: ConnectionRelation | null) => `${gs.pill} ${pillTint(relation)}`;
  if (!person.canLabel) {
    // They added YOU — the claim is theirs to word, yours to answer. The word
    // is shown from YOUR side (they said you are their Parent → Child).
    return person.relation ? (
      <span className={pillClass(person.relation)}>{RELATION_LABEL[person.relation]}</span>
    ) : (
      <span className={`${gs.pill} ${gs.pillMute}`}>No label yet</span>
    );
  }

  const ask = person.ask && person.ask.state !== 'waiting_you' ? person.ask : null;
  const current = ask ? ask.word : person.relation;

  function commit(next: ConnectionRelation | null, replacePartner = false) {
    setOpen(false);
    setFailed(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setConnectionLabel(person.connectionId ?? '', next, { replacePartner }).catch(unheard);
      if (res.ok) {
        setQuestion(null);
        return;
      }
      if ('replacePartner' in res) {
        if (next) setQuestion({ text: res.replacePartner.question, next });
        return;
      }
      setFailed(res.error);
    });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled || busy}
        aria-haspopup="menu"
        aria-label={
          current
            ? `Change what ${person.name} is to you — currently ${RELATION_LABEL[current]}${
                ask?.state === 'waiting_them' ? ', waiting for them to confirm' : ''
              }`
            : `Say what ${person.name} is to you`
        }
        className={`${ps.pillBtn} disabled:opacity-60`}
        data-label-pill=""
      >
        {ask?.state === 'waiting_them' ? (
          <span className={`${gs.pill} ${ps.askPill}`} data-label-asked>
            {RELATION_LABEL[ask.word]}
          </span>
        ) : person.relation ? (
          <span className={pillClass(person.relation)}>{RELATION_LABEL[person.relation]}</span>
        ) : (
          <span className={`${gs.pill} ${ps.askPill} ${ps.pillRow}`}>
            <Plus aria-hidden className="h-3 w-3" strokeWidth={2.2} />
            Label
          </span>
        )}
      </button>
      {ask ? (
        <span className="truncate" data-label-ask-state={ask.state}>
          · {ask.state === 'waiting_them' ? waitingForLine(person.name) : didNotConfirmLine(person.name)}
        </span>
      ) : null}
      {failed ? <span className="text-[rgb(var(--color-danger))]">{failed}</span> : null}
      {question ? (
        <span className="mt-1.5 flex w-full flex-col gap-1.5" role="status" data-replace-partner>
          <span className="text-[13px] leading-snug text-ink">{question.text}</span>
          <span className="flex gap-2">
            <ActionButton tone="brand" main icon={Check} label="Yes, change it" onClick={() => commit(question.next, true)} disabled={busy} />
            <ActionButton tone="neutral" icon={X} label="Keep as is" onClick={() => setQuestion(null)} disabled={busy} />
          </span>
        </span>
      ) : null}
      {open ? (
        <Popover anchorRef={triggerRef} onClose={() => setOpen(false)} width={228}>
          <div className="px-2.5 pb-1 pt-1.5" data-label-footnote="">
            <InfoTip
              label={`How is ${person.name.split(/\s+/)[0]} yours?`}
              labelClassName={SHEET_LABEL}
              align="start"
            >
              Lolo, lola, pinsan, biyenan and the other in-laws come out of these on their own.
              {person.state === 'connected' ? ` ${person.name.split(/\s+/)[0]} confirms a label before it counts.` : ''}
            </InfoTip>
          </div>
          {relations.map((r) => (
            <button
              key={r}
              type="button"
              role="menuitem"
              onClick={() => commit(r)}
              className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[15px] transition-colors ${
                current === r
                  ? 'bg-ink/[0.06] font-semibold text-ink'
                  : 'text-ink/85 hover:bg-ink/[0.04]'
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{RELATION_LABEL[r]}</span>
              {current === r ? <Check aria-hidden className="h-4 w-4" strokeWidth={2.2} /> : null}
            </button>
          ))}
          {current ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => commit(null)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[15px] text-[rgb(var(--color-danger))] transition-colors hover:bg-ink/[0.04]"
            >
              Remove the label
            </button>
          ) : null}
        </Popover>
      ) : null}
    </>
  );
}

/**
 * "TO BECOME A COUPLE" — owner 2026-09-29: *"add partner (to become a
 * couple)"*. Once BOTH have confirmed the partnership, ONE plain next step:
 * plan an event together. It opens the existing create-event step with both
 * names carried — nothing is created until they create it — and where the two
 * already share an event, nothing is offered: that event is already the thing
 * they are doing together.
 */
function PlanTogether({ person }: { person: RosterPerson }) {
  if (
    !offersPlanTogether({
      relationForViewer: person.relation,
      connected: person.state === 'connected',
      askPending: person.ask?.state === 'waiting_them' || person.ask?.state === 'waiting_you',
      sharesAnEvent: person.sharesAnEvent,
    })
  ) {
    return null;
  }
  return (
    <ActionButton
      tone="brand"
      icon={CalendarHeart}
      label="Plan an event together"
      className="mt-2"
      href={`/dashboard/create-event?with=${encodeURIComponent(person.connectionId ?? '')}`}
      data-plan-together=""
    />
  );
}

/** This address without `?person=` — what closing a deep-linked card leaves in the bar. */
function withoutPersonParam(): string {
  if (typeof window === 'undefined') return PEOPLE_PATH;
  const url = new URL(window.location.href);
  url.searchParams.delete(PERSON_PARAM);
  const qs = url.searchParams.toString();
  return `${url.pathname}${qs ? `?${qs}` : ''}`;
}

/**
 * A person's name (or the sentence that carries it) as the door to their page — or plain text when there is
 * no account to open (`personPageHref` → null). One shape for the roster's Requests rows.
 */
function PersonNameLink({
  href,
  name,
  className,
  data,
  children,
}: {
  href: string | null;
  name: string;
  className?: string;
  data?: Record<string, string>;
  children: ReactNode;
}) {
  if (!href) {
    return (
      <span className={className} {...data}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={className} title={`Open ${name}’s page`} data-person-page-link="" {...data}>
      {children}
    </Link>
  );
}
