'use client';

/**
 * guests-screen.tsx — GUESTS › LIST AND MAP, built WITH the Event Hub Maker
 * (Maker PR 4f `rd/guests-with-the-maker`, owner 2026-10-07). The acceptance
 * picture is `prototypes/home_and_guests_2026-10-07_fable.html?frame=1&page=guests`
 * at 375 and 1280; the rows are `HOME_AND_GUESTS_CHECK_2026-10-07_fable.md`
 * G1–G23, G28, G32–G36, G38–G39 and the universal rules in
 * `BUTTON_RULE_2026-10-07_fable.md`.
 *
 * What is on the screen, top to bottom — the Guests redesign (owner 20 Nov 2026, "Yes, your picks" → "Yes, build it";
 * drawing `prototypes/guests_redesign_2026-11-20/` §1–2, §4):
 *   1. the ONE pinned top row — `Guests · List ▾` · ☑ Select · ⚙ (the Map keeps its ✓ ✕ ? doors; Seats portals its own);
 *   2. List: ONE SUMMARY IN WORDS — "34 guests ⓘ · Send 30 invites", a thin bar, "32 coming · 0 can't come · 2 no reply"
 *      (each word the door to its filter), then the SECTIONS of the one Group by, all open on arrival, text-only
 *      headings; rows: face (side dot on it) · name · a plain second line (role · table, "No seat yet" in amber) · the
 *      state at the end (a quiet green tick for Coming, a pill for the exceptions). Tap opens the card; swipe left
 *      removes, with Undo. No Share on a row;
 *   3. Map: the canvas IS the screen (`guest-map-canvas.tsx`, G38/G39);
 *   4. the thumb row: List `🔍 Search guests (＋ when nothing matches, or tap 🔍 → ＋; while it adds, the word bar rides
 *      on it — preview · Add · the word chips, `AddWordChips`) · ⫶ Show and sort` (Fold
 *      all is the sheet's last line) · Select mode `✉ Invite N · 🏷 Set… ▾ · ✕ Remove N · ☑ Done` · Map `Search ·
 *      By side ▾ · ＋`.
 *
 * 🔑 THE SEARCH NEVER REBUILDS ITS BOX (rule 4: "why does it blink everytime i
 * type" · "start searching once we stop typing?"). The box is UNCONTROLLED — the
 * same DOM node for the life of the mode, its value never written back by
 * React — and the list reads the query 250 ms after the last key. The fit pass
 * writes an attribute, never state (`use-row-state.ts`). The rise animation
 * plays once per page/mode (`data-settled`).
 *
 * Saves are the SHIPPED ones (+0 server actions): Remove = `useGuestRemoval`
 * (the one warning, Undo); Set… = `bulkApplyRoleAndGroup`; New group… =
 * `NewGroupInlineForm`; Invite N = the one-by-one run at `/guests/send?ids=`.
 */

import { GuestNick } from '@/app/_components/guest-nick';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Armchair,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Footprints,
  Mail,
  Plus,
  Send,
  Share,
  SquareCheck,
  Tag,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { holdFocus } from '@/components/clear-field';
import { InfoTip } from '@/app/_components/info-tip';
import { GuestPeek } from './guest-peek';
import { ThumbRow, type ThumbField, type ThumbMenu } from '@/components/thumb-row';
import { Count } from '@/components/count';
import { formatCount } from '@/lib/format-number';
import { savedForWords } from '@/lib/let-in-first';
import { countsNeedOwnLine } from '@/lib/guests-counts-line';
import { PickMenu, type PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { AddKindPick } from './add-kind-pick';
import { InspectorColumn, useInspectorSelect } from '@/app/_components/inspector/inspector-column';
import { GuestCardAvatar, guestCardEyebrow, guestCardNick, guestCardReply, guestCardTitle } from './guest-card-head';
import type { GuestCardData } from './guest-card-data';
import { GuestPopup } from './guest-popup';
import { useGuestsExcel } from './guests-excel-button';
import { Handed } from './handed';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { BlueprintIcon } from '@/components/blueprint-icon';
import { useIsDesktop } from '@/lib/use-responsive';
import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { GuestsNeedsYou, type NeedsYouRow } from './guests-needs-you';
import { usePeekToast } from './use-peek-toast';
import {
  countsTowardEvent,
  guestDisplayName,
  guestNameAsGiven,
  guestNameWithNick,
  guestInitials,
  guestRoleLabel,
  RSVP_LIST_WORDS,
  EIGHTEEN,
  guestStatusWords,
  guestStatusOption,
  RSVP_ROW_WORDS,
  SIDE_LABELS,
  type GuestRow,
  type GuestSide,
} from '@/lib/guests';
import { projectGuests } from '@/lib/guest-optimistic';
import { normalizeSearchText } from '@/lib/guest-search';
import {
  isToInvite,
  mayBeInvited,
  invitationWasSent,
  mapTree,
  hostMaySetReply,
  plusOneFilterMatches,
  plusOneTally,
  replyFilterMatches,
  plusOneWordsFrom,
  PLUS_ONE_FILTERS,
  seatRowsByGuest,
  rosterSearchMatches,
  rosterSections,
  rosterStats,
  rowVerbsFor,
  type RowVerb,
  SEARCH_WAIT_MS,
  typedLineIsAFilter,
  withTheirPlusOnes,
  type MapArrange,
  type PlusOneFilter,
  type ReplyFilter,
  type SeatLook,
  type PlusOneWords,
  type RosterFacts,
  type RosterView,
} from '@/lib/guest-roster-view';
import { withStandIns } from '@/lib/guest-proxy';
import { GuestRowLine, JumpMark, type HostLink } from './guest-row-line';
import { GuestsExcelContext, OpenRequestsContext, PickWhoContext, useGuestActions } from './guest-actions-context';
import { clearDecided, RequestsJustDecided } from './requests-decided';
import { useRoleNames } from './role-names-context';
import { guestOptimistic, useGuestOptimistic } from './guest-optimistic-store';
import { DeleteGuestSheet, useGuestRemoval } from './guest-delete';
import { NewGroupInlineForm } from './new-group-inline-form';
import { GuestPapicBulkSheet, PAPIC_SET_OPTIONS } from './guest-papic-bulk';
import type { GuestCamera } from '@/lib/papic-guest-camera';
import { groupLabelWithSide, sidesForNamesakes } from '@/lib/groups-for-side';
import { GuestListHasSidesContext } from './guest-list-has-sides-context';
import { ADD_WAYS, openAddGuest, openAddWay, type AddWayKey } from './add-guest-sheet';
import { AddDoors } from './capture-bar';
import { SearchAddRow } from '@/components/search-add-row';
import { guestAdds, NEEDS_BOTH_NAMES, queueTypedGuest, typedGuestPreview, useGuestAdds, type AddPicks } from './guest-add-queue';
import { SectionHeadToolbar, SectionRenameInPlace } from './section-head-toolbar';
import { renameSection } from '../role-name-actions';
import { useSetRoleNames } from './role-names-context';
import { isRenamableSection, sectionUsualHeading } from '@/lib/entourage';
import { sectionName } from '@/lib/role-names';
import { mostImportantRole } from '@/lib/role-groups';
import { resolveRoleSet } from '@/lib/role-sets';
import { JustAdded } from './just-added';
import { PinCountDoor } from './view-summary-cards';
import { hearAction } from './hear-action';
import { AddWordChips, PeopleHits, picksForAdd, useAddPicks, type PersonHit } from './search-add-card';
import { useRowState } from './use-row-state';
import { followColumn } from './dock-follows-column';
import { useShellBarOffset } from './use-shell-bar-offset';
import { useChromeAway } from '@/app/_components/nav/use-chrome-away';
import { GuestMapCanvas } from './guest-map-canvas';
import { companionNamesByBringer, plusOneHasNoName, seatNumbersAfter } from '@/lib/extra-seats';
import type { GuestMutation } from '@/lib/guest-optimistic';
import { pushUndo, guestToast } from './undo-store';
import { useGuestRoleDrag } from './guest-role-drag';
import { plainRefusal } from './plain-refusal';
import styles from './guests-screen.module.css';
import { useKeepGuestList, useKeptGuestList, type GuestsCopyState } from './guest-list-copy';
import type { GuestListRow } from '@/lib/guest-list-rows';
import { GuestListStatus } from './guest-copy-mark';
import { TitlesWaiting, type TitleWaitingPerson } from './titles-waiting';
import { displayPersonName } from '@/lib/person-name-case';
import {
  GUESTS_MAKER_VIEWS,
  GUESTS_SHOW_AS,
  GUESTS_TOP_LABEL,
  topOfView,
  GUESTS_VIEW_LABEL,
  guestsViewHref,
  isFullScreenView,
  isGuestsMakerView,
  seatModeOf,
  seatOfMode,
  startsUnderTheRow,
  type GuestsMakerView,
  type GuestsShowAs,
  type GuestsTop,
  type GuestsView,
  type SeatMode,
  type SeatView,
} from '@/lib/guests-views';
import {
  NO_GUESTS_FILTER,
  hrefWithGuestsFilter,
  listGroupOf,
  mapGroupOf,
  sortGuestsFor,
  writeGuestsFilter,
  type GuestsFilter,
} from '@/lib/guests-filter';
import { GuestsLensContext, type GuestsLens, type SeatingPeople, type SeatsChannel } from './guests-lens';
import { GuestAddDoorContext, type GuestAddDoor } from './guest-add-door';
import { SeatingRowsContext } from './seating-rows-context';
import { setSeatCardRoster } from './seat-card-store';
import { guestsFilterMenu } from './guests-filter-menu';
import { NO_FOLDS, foldNarrowed, foldSet, narrowingOf, sectionIsOpen, type NarrowFolds } from './section-fold';
import { GuestsFilterSheet } from './guests-filter-sheet';
import { FIVE_WORD_MODEL, invitedKeyMatches, invitedOptions, resolveInvitedKey, type InvitedModel } from '@/lib/guest-invited-model';
import { paxFilterMatches, type PaxListService, type PaxPick } from '@/lib/guest-pax-filter';
import { ReplyPushAsk } from './reply-push-ask';
import { NoticeSlot } from '@/app/_components/notices/notices';


export type GuestsScreenProps = {
  eventId: string;
  /** The event's role set (`resolveRoleSetKeyForEvent`) — the Add card's Role list. Absent = the wedding set. */
  roleSetKey?: string | null;
  gview: GuestsView;
  /**
   * 🗂 R4 · the views this event has, in the row's order (`lib/guests-views.ts`): List · Map always, Seats where the type
   * has a seat plan, March where it prints an entourage (the couple's). Absent: List · Map.
   */
  views?: readonly GuestsView[];
  /** 🎚 The Seats mode the address asked for (`seat=`) — the top row's Seats ▾ and the full-screen rule read it at once. */
  seat?: SeatView | null;
  /**
   * 🗂 R4 · Seats and March — the shipped makers, drawn whole by the page (the seat plan's own page, the march maker) and
   * streamed WITH it, so a switch to either asks the server for nothing (owner 2026-10-29, *"fewest requests"*). Each is
   * mounted the first time its view is opened, and kept (hidden) after.
   */
  bodies?: Partial<Record<GuestsMakerView, ReactNode>>;
  /**
   * Every guest, importance-sorted by the page (the honoree first) — ONLY the fields the list draws and
   * searches (`lib/guest-list-rows.ts` GUEST_LIST_ROW_FIELDS), never the whole row.
   */
  guests: readonly GuestListRow[];
  /** The read was measured — a refused read never prints counts. */
  measured: boolean;
  /**
   * The groups or the tables could not be read this time — the sentence that says so (`lib/guest-list-unread.ts`),
   * or null when both were. Without it a refused read drew every guest with no group and nobody at a table.
   */
  notLoaded?: string | null;
  hasSides: boolean;
  /** guest_id → their custom groups' labels, alphabetical. */
  groupsByGuest: Record<string, string[]>;
  /** The event's custom groups — Set… ▾ › Group; `team_side` lets the Add card's Group follow its Side (owner 2026-10-20). */
  groups: { group_id: string; label: string; team_side: 'bride' | 'groom' | 'both' }[];
  /** The seat plan's tables — Set… ▾ › Table. */
  tables: { tableId: string; label: string }[];
  /** The tables read was measured — false/absent-on-failure keeps the view menu from saying "0 tables" (ship review 21 Nov). */
  tablesMeasured?: boolean;
  /** guest_id → the table they are placed at. */
  tableByGuest: Record<string, string>;
  /** 🏷 A partial invite's tag — "After party only" · "Not at Ceremony" (owner 2026-11-02, "Invited to"). Absent = none. */
  inviteTagByGuest?: Record<string, string>;
  /** 🎉 The "Invited to" filter's model (`lib/guest-invited-model.ts`) — null = a read was refused, the row is not drawn. Absent = the five words. */
  invitedModel?: InvitedModel | null;
  /** 🍽 guest_id → "Not counted for Catering" (owner 2026-11-02, `lib/guest-not-counted.ts`). Absent → no notes. */
  notCountedByGuest?: Record<string, string>;
  /** 🍽 Show & sort › one row per PER-HEAD service: who it counts · who is ticked out (owner 2026-11-12,
      `lib/guest-pax-filter.ts`). Absent or empty → no pax rows. */
  paxServices?: PaxListService[];
  /** The per-head read was refused — Show & sort says so instead of "none yet". */
  paxRefused?: boolean;
  /** guest_id → their song requests (the shipped search reads them). */
  songsByGuest: Record<string, string[]>;
  /** guest_id → a face to draw. */
  faceByGuest: Record<string, string>;
  /** Requests to join waiting (from the event link). */
  requests: number;
  /**
   * 📥 R4 slice 11 — REQUESTS INSIDE GUESTS: the shipped Requests page drawn in place (`guests/claims/page.tsx` with
   * `maker=1`, as the Event Hub Maker draws it — each Accept · Decline · Link stays put), streamed with the page. Shown
   * by the List's ⇅ Show "Asking to join" and the Total card's door. Absent → those doors open `/guests/claims`.
   */
  requestsBody?: ReactNode;
  /**
   * The couple — Asking to join opens IN PLACE for them (the Total card's door, the ⇅ Show, the ⚙'s Requests row),
   * with or without a body: no body means the page MEASURED nobody waiting, and the frame says so itself.
   */
  requestsInPlace?: boolean;
  /**
   * 📱 The one-time "Get a notice on this phone when guests reply?" (owner 2026-10-31 — replies go to the phone, not
   * the inbox). The page sets it for the couple; the sheet decides the rest on the device — Web Push or APNs
   * (`lib/reply-push-ask.ts`). Reads nothing new: it is told how many have replied from the counts drawn here.
   */
  replyAsk?: boolean;
  /** `?gshow=requests` — open on the requests. */
  initialAsking?: boolean;
  /** The hosts locked the list (`guestListIsClosed`): guests can no longer reply, so nobody is nudged for an answer. */
  listLocked?: boolean;
  /** 🪪 People whose printed word waits on Woman or Man (`needsWomanOrMan`) — the List's "N people need…" row. */
  titlesWaiting?: TitleWaitingPerson[];
  /** The map's root — the couple's names. */
  rootLabel: string;
  /** A `?q=` from the shell's top bar search. */
  initialQuery?: string;
  /** Open in Select mode (Setup's "☑ Pick who" → `?select=to-invite`). */
  initialSelect?: boolean;
  /**
   * ⚙ GUESTS SETTINGS — the sheet's rows (`InvitePanel` → `GuestSetupRows`), drawn by the server. Present → the ⚙ at
   * the right end of the List · Map row (owner 2026-10-27, settings per menu call 1: the "Settings" segment became the
   * ⚙). Null → no ⚙ (not the couple).
   */
  setup?: ReactNode;
  /**
   * ⓘ THIS PAGE'S HELP — the 44 round in the pinned row that opens the ⓘ sheet (Guide & Help drawing, screen 6, owner
   * "Approved" 21 Nov 2026: Show me · Answers · Read the full guide). Drawn by the server
   * (`app/_components/help-ask/page-info.tsx`) and passed in; it sits left of the ⚙. Left out (the Maker) → none.
   */
  info?: ReactNode;
  /** `?settings=1` — the sheet opens with the page (a link's way in). */
  settingsOpen?: boolean;
  /** `?row=` — the row the open sheet lands on (its `data-setup-row`). */
  settingsRow?: string | null;
  /**
   * 🔗 The event lets guests in with ONE link for everyone ("Anyone with the link", `readGuestsGetIn` = 'one_qr'). With
   * no list to walk, the carousel's To invite card reads "One link for everyone · Share" (owner 2026-10-27, "THE SEND RUN
   * ALSO SERVES A ONE-QR EVENT") — Share opens the ⚙ sheet on its "Your one link" row (link · Copy · Share · the QR).
   */
  oneQr?: boolean;
  /**
   * What the List shows instead of sections when there is nothing to section:
   * the page's shipped EmptyState — "No guests yet." + one Add, or, when the
   * read was REFUSED, "We couldn't load your guest list" (never "no guests").
   */
  empty?: ReactNode;
  /**
   * 📋 This is the phone's LAST COPY of the list, not the fresh one (`guest-list-copy.ts`): the loading
   * screen drawing it while the fresh list comes (`updating`), or the page after the fresh read was refused
   * (`failed`). The mark says so, and nothing that writes is offered — no Select, no Remove, no Add.
   */
  copy?: GuestsCopyState | null;
  /**
   * 📸 The event's Papic, read for the couple (`readEventPapicAccess`): 'on' → Select's Set… ▾ gains a Papic group (owner
   * 2026-10-23, "Papic · set N each"). Anything else — off, a check that did not answer, not the couple — offers none.
   */
  papic?: 'on' | 'off' | 'unknown' | null;
  /**
   * 👁 The viewer may SEE this list but not change it — a limited helper, or any delegate whose guest-list
   * area is not 'edit' (`viewerAreaLevel`). The same rule as the phone's last copy: nothing that writes is
   * offered — no Select, no Remove, no Add. The server refuses them anyway (`refuseLimitedHelper`); this is
   * so the page never draws a control that can only fail.
   */
  viewOnly?: boolean;
  /** ✉ May the viewer send invitations (`maySendInvitations`)? No: the counts stay, the doors to the send run go. */
  sendsInvites?: boolean;
  /** The celebration is over: the list is a record, and nobody is asked to invite or nudge (walk, 2 Jan 2027). */
  finished?: boolean;
  /**
   * ⇅ R4 slice 1 · the ONE Show · Group by · Sort the address asked for (`?gshow=` · `?ggroup=` · `?gsort=`, parsed by
   * `parseGuestsFilter`) — shared by the carousel's count doors, the List, the Map, and the Show of Seats and March.
   * Absent: everyone, each view's own grouping, the shipped order.
   */
  filter?: GuestsFilter;
};

/** ⚡ The most rows the first draw holds; the rest arrive at the first idle moment. */
export const ROW_WINDOW = 50;


/**
 * The other ways in, under a typed search (owner 2026-10-25: *"put From People, Import and Scan in the search
 * results"*) — the shipped `AddDoors` rows (the same openers and links the add sheet and ≡ use), two to a line so the
 * hits stay in sight over a phone keyboard. Unframed rows, each a 44 px target.
 */
function TypedWays({ eventId, label = 'Add another way' }: { eventId: string; label?: string }) {
  return (
    <div className={styles.ways} data-typed-ways="">
      <p className={styles.waysLabel}>{label}</p>
      <div className={styles.waysGrid}>
        <AddDoors eventId={eventId} rows />
      </div>
    </div>
  );
}


/** The view row without R4's two (a lab or an older caller that names none). */
const DEFAULT_VIEWS: readonly GuestsView[] = ['list', 'map'];

/** The shell bar's height while it shows — the sticky block sits under it. */
/** 🍽 No "Not counted for" notes handed in (the labs, an older page) — one stable empty map, so a render never makes a new one. */
const NO_NOTES: Record<string, string> = {};
const NO_PAX: PaxListService[] = [];

export function GuestsScreen(props: GuestsScreenProps) {
  // 📋 THE FRESH READ WAS REFUSED → the phone's last copy, said plainly — never "No guests", never fresh.
  // Only when the phone holds one for this account + event; otherwise the page's honest "We couldn't load
  // your guest list" stays (`empty`). 🔒 guests/a-failed-refresh-shows-the-last-copy-as-old.test.ts
  const unread = useKeptGuestList(!props.measured && props.gview === 'list' && !props.copy);
  const live: GuestsScreenProps = unread
    ? {
        ...props,
        ...unread.list,
        guests: unread.list.rows,
        measured: true,
        notLoaded: null,
        songsByGuest: {},
        groups: [],
        tables: [],
        tablesMeasured: false,
        empty: null,
        initialQuery: '',
        initialSelect: false,
        copy: { freshness: 'failed', savedAt: unread.savedAt },
      }
    : props;
  const {
    eventId,
    gview: gviewAsked,
    views: guestsViews = DEFAULT_VIEWS,
    seat: seatAsked = null,
    measured,
    notLoaded = null,
    hasSides,
    groupsByGuest,
    groups,
    tables,
    tableByGuest,
    inviteTagByGuest = {},
    invitedModel: invitedModelProp,
    notCountedByGuest = NO_NOTES,
    paxServices = NO_PAX,
    paxRefused = false,
    songsByGuest,
    faceByGuest,
    requests,
    requestsBody = null,
    requestsInPlace = false,
    replyAsk = false,
    initialAsking = false,
    listLocked = false,
    titlesWaiting = [],
    rootLabel,
    initialQuery = '',
    initialSelect = false,
    setup: setupRows,
    settingsOpen: settingsAsked = false,
    settingsRow = null,
    oneQr = false,
    empty,
    copy = null,
    tablesMeasured = true,
    roleSetKey = null,
    viewOnly = false,
    sendsInvites: maySend = true,
    finished = false,
    filter: filterAsked = NO_GUESTS_FILTER,
  } = live;
  /* 🗂 R4 · THE VIEW IS A CLIENT SWITCH (owner 2026-10-29, *"as smooth as possible with fastest load and fewest
     requests"*): List · Map · Seats · March change here, in place — the address follows (`replaceState`, so a reload or
     a shared link lands on the same view) and nothing is asked of the server; every view's data came with the page. A
     new address from the server (a door, Back) is taken as the view. */
  const [gview, setGview] = useState<GuestsView>(gviewAsked);
  const filterRef = useRef<GuestsFilter>(filterAsked);
  const [seenViews, setSeenViews] = useState<ReadonlySet<GuestsView>>(() => new Set([gviewAsked]));
  useEffect(() => {
    setGview(gviewAsked);
    setSeenViews((s) => (s.has(gviewAsked) ? s : new Set([...s, gviewAsked])));
  }, [gviewAsked]);
  /* 🎚 THE ONE TOP ROW (owner 2026-10-30, on the iPhone app: *"The menu does not work properly"* — Seats › List wore the
     segmented `Guests | Seats ▾ | March` while Seats › 2D wore the slim row). Every view now wears the ONE row
     `[Page · View ▾] · counts · ⋯ · ⚙`; its ▾ lists every view. Seats' mode is the SEAT PLAN's own state — it reports it
     here through the lens (`registerSeats`), and a mode picked while the plan is not on screen waits for it. */
  const [seatMode, setSeatMode] = useState<SeatMode>(seatModeOf(seatAsked));
  /** 📏 The seat plan is being edited — the row keeps one line at 390 px: the ⓘ and the Guests ⚙ step aside until Done. */
  const [seatEditing, setSeatEditing] = useState(false);
  /** 🎚 Guests redesign § 8 (20 Nov): "A place opens on the look you used last" — Guests' last look (List or Map). Seats'
      last look is `seatMode` itself, which the plan keeps while it is hidden. */
  const lastGuestLook = useRef<'list' | 'map'>(gviewAsked === 'map' ? 'map' : 'list');
  /** 🎚 § 8: the March's walk count for the place menu — reported by the March once it has been drawn; never guessed. */
  // The count itself is no longer drawn (the place menu that showed it retired 1 Dec 2026); the March still reports it.
  const [, setWalkCount] = useState<number | null>(null);
  /** The top row's seat for the view's own rounds (Seats' Edit · ⋯) — the plan portals them in. */
  const [toolsSlot, setToolsSlot] = useState<HTMLElement | null>(null);
  /** The top row's seat for the view's own counts (Seats' seated · unseated · tables) — the plan portals them in. */
  const [countsSlot, setCountsSlot] = useState<HTMLElement | null>(null);
  const topRowRef = useRef<HTMLDivElement | null>(null);
  const seatsApi = useRef<SeatsChannel | null>(null);
  const seatWanted = useRef<SeatMode | null>(null);
  const registerSeats = useCallback((api: SeatsChannel | null) => {
    seatsApi.current = api;
    if (!api) {
      setSeatEditing(false);
      return;
    }
    setSeatEditing(api.editing === true);
    const want = seatWanted.current;
    seatWanted.current = null;
    if (want && want !== api.mode) api.setMode(want);
    else setSeatMode(api.mode);
  }, []);
  const pickView = (v: GuestsView, seat?: SeatMode) => {
    // 🪑 Leaving Seats with changes not saved yet: the plan asks first (Save · Discard · Keep editing), then goes on.
    if (gview === 'seats' && v !== 'seats' && seatsApi.current?.confirmLeave?.(() => pickViewNow(v, seat))) return;
    pickViewNow(v, seat);
  };
  const pickViewNow = (v: GuestsView, seat?: SeatMode) => {
    if (v === 'list' || v === 'map') lastGuestLook.current = v;
    setGview(v);
    setSeenViews((s) => (s.has(v) ? s : new Set([...s, v])));
    // ⇅ The shared Show · Group by · Sort rides along — a switch keeps what is shown (lib/guests-filter.ts).
    const at = guestsViewHref(eventId, v, { seat: v === 'seats' ? seatOfMode(seat ?? seatMode) : null });
    window.history.replaceState(null, '', hrefWithGuestsFilter(at, filterRef.current));
  };
  /** Seats › a mode: the plan's own switch when it is on screen; otherwise open Seats and hand the plan the mode. */
  const chooseSeat = (m: SeatMode) => {
    if (gview === 'seats' && seatsApi.current) {
      seatsApi.current.setMode(m);
      return;
    }
    seatWanted.current = m;
    setSeatMode(m);
    pickView('seats', m);
  };
  /* 🏷 THE TABLE TAG IS A DOOR (seat plan part 2a, spec #8979): a tap on a row's "Table 5" opens seating at that table —
     Seats › People with the bar on that guest's table. The plan reads the ask off the lens (`seatAt`) and clears it. The
     guest card's Seat line uses the same door (`OpenSeatAtContext`). */
  const [seatAt, setSeatAt] = useState<{ guestId: string; tick: number } | null>(null);
  const clearSeatAt = useCallback(() => setSeatAt(null), []);
  /** 🪑 The plan's People step, while it is on screen: where the list goes and the live seating (`lens.reportPeople`). */
  const [seatPeople, setSeatPeople] = useState<SeatingPeople | null>(null);
  const openSeatAt = useCallback((guestId: string) => {
    setSeatAt({ guestId, tick: Date.now() });
    chooseSeatRef.current('list');
  }, []);
  const chooseSeatRef = useRef(chooseSeat);
  chooseSeatRef.current = chooseSeat;
  /** 🗺 Map, Seats › 2D and Seats › 3D are ALWAYS FULL SCREEN (`isFullScreenView`) — no ⤢, no toggle: the plan is the
   *  whole screen from under the top nav to the bottom nav (`.fullSurface`). */
  const fullView = isFullScreenView(gview, seatMode);
  const editingSeats = gview === 'seats' && seatEditing;
  /** 📏 Seats › List owns its height (no page scroll), so it starts right under the pinned row (`.rowSurface`) — never
   *  under the page's own top spacing, which nothing would ever scroll into (owner 2026-10-30, "we want to use that
   *  space"). `startsUnderTheRow`. */
  const rowView = startsUnderTheRow(gview, seatMode);
  /** 🗂 R4 · Seats or March: a shipped maker drawn whole — no summary, no list, no thumb row of the List's. */
  const makerView = isGuestsMakerView(gview);
  // 🔒 Nothing that writes is offered while this is the phone's old copy OR the viewer may only look.
  const writesOff = copy !== null || viewOnly;
  const sendsInvites = maySend && !finished;
  // ⚙ Guests settings — opened by the ⚙ in place; a link (`?settings=1&row=…`) opens it with the page. Closing drops
  // the link's words from the address without a navigation, so Back does not reopen it and nothing redraws.
  const [settingsOpen, setSettingsOpen] = useState(settingsAsked);
  const [landRow, setLandRow] = useState<string | null>(settingsRow);
  const openSettings = useCallback((open: boolean) => {
    setSettingsOpen(open);
    if (open) return;
    setLandRow(null);
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('settings') && !url.searchParams.has('row')) return;
      url.searchParams.delete('settings');
      url.searchParams.delete('row');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      /* the address keeps its words; the sheet is closed either way */
    }
  }, []);
  useEffect(() => {
    const settingsRow = landRow;
    if (!settingsOpen || !settingsRow) return;
    // The rows stream in after the sheet: look for the named row a few times, then land on it.
    let tries = 0;
    const t = window.setInterval(() => {
      const el = document.querySelector(`[data-menu-settings-sheet="guests"] [data-setup-row="${CSS.escape(settingsRow)}"]`);
      if (el || ++tries > 20) {
        window.clearInterval(t);
        el?.scrollIntoView({ block: 'center' });
      }
    }, 150);
    return () => window.clearInterval(t);
  }, [settingsOpen, landRow]);
  // The list's rows carry only GUEST_LIST_ROW_FIELDS; every helper below reads within them —
  // 🔒 guests/the-list-sends-only-what-it-draws.test.ts runs this screen and those helpers over rows that
  // record each field read.
  const guests = live.guests as unknown as GuestRow[];
  const router = useRouter();
  const [toast, toastNode] = usePeekToast();
  /* ⚡ Only the way in (`useInspectorSelect`) — never which card is open, so opening one does not redraw every row. */
  const inspector = useInspectorSelect();
  const roleNames = useRoleNames();
  const setRoleNames = useSetRoleNames();
  // 📋 The fresh, measured List keeps itself on the phone for the next open (`guest-list-copy.ts`).
  useKeepGuestList(
    { guests: live.guests, hasSides, groupsByGuest, tableByGuest, faceByGuest, requests, rootLabel, roleNames },
    !copy && measured && gview === 'list' && !initialQuery && !initialSelect,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  /** 🖥 From 1024 the List's search and Show & sort sit in the top row (`thumbOnTop`, the desktop frame). */
  const isDesk = useIsDesktop();
  const fieldRef = useRef<HTMLInputElement>(null);
  // The coordinator's dark line sits between the bar and this page: the pinned row sits under it, never over it.
  useShellBarOffset(rootRef, '--gs-top', { under: '[data-coordinating-line]' });
  /* 📱 THE SEAT PLAN IS THE WHOLE PHONE (owner 10 Dec 2026): while Seats is open, on every step, the app's top bar and
     bottom nav step away (the shipped `useChromeAway`; `front-door.css` draws it below 1024, the desk keeps both). ✕ on
     the row leaves Seats and they come back. 🔒 guests/the-seat-plan-is-the-whole-phone.test.ts */
  useChromeAway(gview === 'seats');

  // ── The optimistic overlay: a removed guest vanishes at once, Undo returns them.
  const optimistic = useGuestOptimistic();
  useEffect(() => {
    guestOptimistic.reconcile(guests);
  }, [guests]);
  /* 🧍 TWO ROWS, LINKED, COUNTED ONCE (owner 2026-10-27 "B" — the one-row version hid the proxy: "Cannot find her on the
     list anymore"): the role holder's row says "Represented by … · not counted" (it keeps `represented_by_guest_id`,
     so `countsTowardEvent` leaves it out); the proxy's own row — their reply, ticket, Invite — says "Proxy for …"
     (`withStandIns`, lib/guest-proxy.ts). Searching either name finds both. */
  const projected = useMemo(() => projectGuests(guests, optimistic), [guests, optimistic]);
  const { rows: roster, pairs: standIns, standingIn } = useMemo(() => withStandIns(projected), [projected]);

  // ── ⚡ Names typed and Entered: on screen at once ("Just added"), written in order, the list re-read ONCE when the
  // queue is empty; a re-read that holds a saved name lets its waiting row step aside (guest-add-queue.ts).
  const adds = useGuestAdds();
  const waiting = adds.filter((a) => a.eventId === eventId && !a.landed);
  // one-render: keep (batched) — the add queue's writes go `{ refresh: false }`; this is the ONE re-read when it empties.
  useEffect(() => guestAdds.setRefresher(() => router.refresh()), [router]);
  useEffect(() => {
    guestAdds.reconcile(guests.map((g) => g.guest_id));
  }, [guests]);

  // 🤝 Whose +1 each +1 row is — read off the WHOLE list, so a search still names every seat's guest.
  const rosterById = useMemo(() => new Map(roster.map((g) => [g.guest_id, g] as const)), [roster]);
  const plusWords = useMemo(() => plusOneWordsFrom(roster), [roster]);
  const seatRows = useMemo(() => seatRowsByGuest(roster), [roster]);
  // 🧹 Who each guest brings, off their live +1 rows — the search's +1 words, never the one-name mirror (2026-10-26).
  const companions = useMemo(() => companionNamesByBringer(roster), [roster]);
  const facts: RosterFacts = useMemo(
    () => ({
      roleNames,
      hasSides,
      finished,
      groupsOf: (id) => groupsByGuest[id] ?? [],
      tableOf: (id) => tableByGuest[id] ?? null,
      songsOf: (id) => songsByGuest[id] ?? [],
      // 🧍 The role holder and the stand-in are each found by the other's name too.
      companionsOf: (id) => {
        const other = standIns.get(id)?.proxyName ?? standingIn.get(id)?.holderName;
        return other ? [...(companions.get(id) ?? []), other] : (companions.get(id) ?? []);
      },
      guestById: (id) => rosterById.get(id),
    }),
    [roleNames, hasSides, finished, groupsByGuest, tableByGuest, songsByGuest, companions, rosterById, standIns, standingIn],
  );

  // ── The query: typed into an UNCONTROLLED box, read 250 ms after the last key.
  const [q, setQ] = useState(initialQuery.trim());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onType = useCallback((v: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setQ(v.trim()), SEARCH_WAIT_MS);
  }, []);
  useEffect(() => {
    // The shell's top-bar search still writes `?q=` — adopt it.
    const v = initialQuery.trim();
    if (fieldRef.current && fieldRef.current.value !== v) fieldRef.current.value = v;
    setQ(v);
  }, [initialQuery]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // 🪑 The Sort dropdown's "+1 ▾ Named · No name yet" (owner 2026-10-21) — on top of the search, as every filter is.
  const [plusFilter, setPlusFilter] = useState<PlusOneFilter | null>(null);
  // 🍽 Show & sort › "Catering ▾ Counted · Not counted" (owner 2026-11-12) — one per-head service at a time, on top of
  // the rest, as the +1s are. 🔒 lib/the-list-shows-who-each-pax-service-counts.test.ts
  const [paxPick, setPaxPick] = useState<PaxPick | null>(null);
  // 👆 The counts are doors (owner 2026-10-21): "N attending · N not coming · N no reply" filter to exactly those guests.
  // ☑ A cold `?select=to-invite` (⚙ › Pick who's link) lands narrowed to To invite, as the in-place press does.
  /* ⇅ THE ONE SHOW · GROUP BY · SORT (R4 slice 1, owner 2026-10-29 — `lib/guests-filter.ts`): the count doors, the ⇅ of
     every view, the List and the Map read and write THIS — and the address keeps it (`replaceState`, nothing asked of
     the server). `replyFilter` is its Show, under the name every door already used. */
  /* 📥 Asking to join — the List shows the requests in place (slice 11). */
  const [asking, setAsking] = useState<boolean>(initialAsking && requestsInPlace);
  const openAsking = () => {
    setAsking(true);
    window.scrollTo({ top: 0 });
  };
  /* Leaving Asking to join — the rows just decided there go with it (requests-decided.tsx). */
  const closeAsking = () => {
    setAsking(false);
    clearDecided();
  };
  const [filter, setFilter] = useState<GuestsFilter>(() => (initialSelect ? { ...filterAsked, show: 'toinvite' } : filterAsked));
  useEffect(() => {
    filterRef.current = filter;
    try {
      const url = new URL(window.location.href);
      const next = writeGuestsFilter(url.searchParams, filter).toString();
      if (next === url.searchParams.toString()) return;
      window.history.replaceState(null, '', `${url.pathname}${next ? `?${next}` : ''}${url.hash}`);
    } catch {
      /* the address keeps its old words; the screen shows the new filter either way */
    }
  }, [filter]);
  // 🎉 "Invited to": the event's own parts (chapters on its invitation, else the five words — the guest card's model). A
  // pick that is not one of this event's parts is ignored, and a refused read draws no row.
  const invitedModel: InvitedModel | null = invitedModelProp === undefined ? FIVE_WORD_MODEL : invitedModelProp;
  const invitedKey = invitedModel ? resolveInvitedKey(invitedModel, filter.invited) : null;
  const replyFilter = filter.show;
  const setReplyFilter = useCallback(
    (next: ReplyFilter | null | ((now: ReplyFilter | null) => ReplyFilter | null)) =>
      setFilter((f) => ({ ...f, show: typeof next === 'function' ? next(f.show) : next })),
    [],
  );
  /* 🪑 WHO SITS WHERE, for "No seat yet" and Sort › Table: the plan's live seating while its People step draws this list
     (changes waiting for Done included), else the saved tables. */
  const seatingPeople = gview === 'seats' && seatPeople !== null;
  const seatLook: SeatLook = useMemo(
    () => (seatingPeople && seatPeople ? { tableOf: seatPeople.rows.tableOf, keep: seatPeople.keep } : { tableOf: (id: string) => tableByGuest[id] ?? null }),
    [seatingPeople, seatPeople, tableByGuest],
  );
  /* 🪑 "No seat yet" IS ON WHILE YOU SEAT (spec #8979): the bar going up turns Show to "No seat yet" when nothing else is
     picked, and it goes back to everyone when seating ends — never over a Show the host picked. */
  const seatingNow = seatingPeople && Boolean(seatPeople?.rows.on);
  const autoNoSeat = useRef(false);
  useEffect(() => {
    if (seatingNow) {
      if (filterRef.current.show === null) {
        autoNoSeat.current = true;
        setReplyFilter('noseat');
      }
    } else if (autoNoSeat.current) {
      autoNoSeat.current = false;
      setReplyFilter((now) => (now === 'noseat' ? null : now));
    }
  }, [seatingNow, setReplyFilter]);
  /* 🪪 THE CARD'S SEAT, LIVE (seat plan 2a, drawing `guest-card-light`): "At their table: …" is read off this list (the
     plan's waiting changes laid over it while seating — `seatLook`), and the card's "Seating ›" opens the plan at
     them. No read of its own. `seat-card-store.ts` */
  const openSeatAtRef = useRef(openSeatAt);
  openSeatAtRef.current = openSeatAt;
  useEffect(() => {
    if (tables.length === 0) {
      setSeatCardRoster(null);
      return;
    }
    const at = new Map<string, string[]>();
    for (const g of roster) {
      if (g.rsvp_status === 'declined') continue;
      const t = seatLook.tableOf(g.guest_id);
      if (!t) continue;
      at.set(t, [...(at.get(t) ?? []), g.guest_id]);
    }
    setSeatCardRoster({
      matesOf: (id) => {
        const t = seatLook.tableOf(id);
        if (!t) return null;
        return (at.get(t) ?? []).filter((x) => x !== id).map((x) => {
          const g = rosterById.get(x);
          return g ? g.display_name?.trim() || g.first_name || '' : '';
        }).filter(Boolean);
      },
      seatAt: (id) => openSeatAtRef.current(id),
    });
  }, [roster, rosterById, seatLook, tables.length]);
  useEffect(() => () => setSeatCardRoster(null), []);
  // A guest found by NAME brings their +1s (`withTheirPlusOnes`) — a +1 is never left behind by a search.
  const visible = useMemo(() => {
    const found = q ? withTheirPlusOnes(q, roster.filter((g) => rosterSearchMatches(q, g, facts)), roster) : roster;
    const narrowed =
      plusFilter || replyFilter || paxPick || invitedKey
        ? found.filter(
            (g) =>
              plusOneFilterMatches(g, plusFilter) &&
              replyFilterMatches(g, replyFilter, seatLook) &&
              (!invitedModel || invitedKeyMatches(g, invitedKey, invitedModel)) &&
              paxFilterMatches(g, paxPick, paxServices),
          )
        : found;
    // ⇅ Sort re-orders the same rows (Importance = the page's own order); a +1 stays beside their guest.
    return sortGuestsFor(narrowed, filter.sort, seatLook.tableOf) as GuestRow[];
  }, [roster, q, facts, plusFilter, replyFilter, invitedKey, invitedModel, paxPick, paxServices, filter.sort, seatLook]);

  // ── The one Sort (list) and the one Arrange (map).
  // ⇅ Group by is the shared filter's (List: Role by default; the Map its own default where it has no Last name).
  const view: RosterView = listGroupOf(filter);
  const arrange: MapArrange = mapGroupOf(filter, hasSides);

  const sections = useMemo(() => rosterSections(visible, view, facts), [visible, view, facts]);

  // 📂 SECTIONS START OPEN (owner 20 Nov 2026, Guests redesign §1: "Sections start open. The page opens on names, not on
  // a menu of folded headings"). Every heading of the grouping is open on arrival and on a new Group by; each still
  // folds on its own, and "Fold all" is the last line of Show and sort. The rows still arrive by the window below.
  const firstOpen = (view0: RosterView) => new Set(rosterSections(roster, view0, facts).map((x) => x.key));
  const [open, setOpen] = useState<Set<string>>(() => firstOpen(listGroupOf(filterAsked)));
  // A refused read drew no sections; when the phone's copy replaces it, open the copy's first section.
  useEffect(() => {
    if (unread) setOpen(firstOpen(view));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the copy arrives
  }, [unread]);
  // A search or a Show / +1 filter opens every section that has a hit (G19 — a hit inside a folded section was
  // invisible, a failure that looked like "not found") — and a tap still folds it (owner 2026-11-03, "i cannot
  // collapse the search results group"): the narrowed list keeps its own folds, scoped to that narrowing.
  // 🔒 a-filtered-group-folds.test.ts
  const filtered = Boolean(plusFilter || replyFilter || paxPick || invitedKey);
  const paxNarrowing = paxPick ? `pax:${paxPick.id}:${paxPick.side}` : null;
  const narrowing = narrowingOf({
    q,
    show: replyFilter ?? null,
    plus: [plusFilter, paxNarrowing, invitedKey ? `invited:${invitedKey}` : null].filter(Boolean).join('|') || null,
    group: view,
  });
  const [narrowFolds, setNarrowFolds] = useState<NarrowFolds>(NO_FOLDS);
  const isOpen = (key: string) => sectionIsOpen(key, { narrowing, open, folds: narrowFolds });
  /** Open or shut these headings — in the whole list's `open`, or in the narrowed list's own folds. */
  const foldSections = (keys: Iterable<string>, opening: boolean) => {
    if (narrowing !== null) setNarrowFolds((prev) => foldNarrowed(prev, narrowing, keys, opening));
    else setOpen((prev) => foldSet(prev, keys, opening));
  };
  const allOpen = sections.length > 0 && sections.every((s) => isOpen(s.key));

  // ── ⚡ ROWS EXIST WHERE THEY CAN BE SEEN (measured 2026-10-16, the owner's 84 guests at
  // 375 px): 79 of 85 rows sat in FOLDED sections — 1,643 of the page's 2,103 nodes built,
  // hydrated and fitted for nothing. A section's rows are now drawn once it is open (and kept
  // after, so a fold still closes over them), and the first draw holds at most ROW_WINDOW rows;
  // the rest arrive on the first idle moment after. Every count, "select all" and Remove still
  // reads the DATA (`sec.guests`, `rosterStats`), never the drawn rows — so "List N", a
  // section's "· N" and the rows a search finds are exactly what they were.
  // 🔒 guests/the-guest-list-draws-what-can-be-seen.test.ts
  const [everOpen, setEverOpen] = useState<Set<string>>(() => new Set(open));
  useEffect(() => {
    setEverOpen((prev) => {
      const add = [...open].filter((k) => !prev.has(k));
      return add.length ? new Set([...prev, ...add]) : prev;
    });
  }, [open]);
  const [windowLifted, setWindowLifted] = useState(false);
  useEffect(() => {
    const idle = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) {
      const id = idle(() => setWindowLifted(true), { timeout: 400 });
      return () => (window as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setWindowLifted(true), 120);
    return () => clearTimeout(t);
  }, []);
  /** The rows each section draws now: none while it has never been open; at most ROW_WINDOW in all until idle. */
  const drawnRows = (() => {
    let budget = windowLifted ? Number.POSITIVE_INFINITY : ROW_WINDOW;
    const out = new Map<string, GuestRow[]>();
    for (const sec of sections) {
      const shown = isOpen(sec.key) || everOpen.has(sec.key) ? sec.guests.slice(0, Math.max(0, budget)) : [];
      budget -= shown.length;
      out.set(sec.key, shown);
    }
    return out;
  })();
  const drawnKey = sections.map((x) => `${x.key}:${drawnRows.get(x.key)?.length ?? 0}`).join('|');

  // ── Select mode.
  const [selectMode, setSelectMode] = useState(initialSelect);
  useEffect(() => {
    if (!initialSelect) return;
    setSelectMode(true);
    setReplyFilter('toinvite');
  }, [initialSelect, setReplyFilter]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleSection = (ids: string[]) =>
    setSelected((prev) => {
      const all = ids.length > 0 && ids.every((i) => prev.has(i));
      const next = new Set(prev);
      for (const i of ids) {
        if (all) next.delete(i);
        else next.add(i);
      }
      return next;
    });
  const leaveSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
  };

  /* ✎ A LIST GROUP RENAMED ON ITS ROW (owner 2026-10-29 ~21:55: "remove the pop up and just have a button on the row to
     rename it. this is the pencil icon. remove tha dd guests here."): the header tap folds and unfolds again (no select,
     no toolbar, no ＋ Add guest here); the ✎ on the row turns the row into the name box (`SectionRenameInPlace`). */
  const [renaming, setRenaming] = useState<string | null>(null);
  /* ✎ PICKED = OPENED BY THE PERSON (Guests redesign, 20 Nov: every heading opens on arrival, and the drawing shows no
     pencil at rest). A heading is picked when they open it themselves (or a search or filter opens it) — never by the
     arrival default — so the 1 Nov rule "Edit icon only shows when the group is picked" still reads true. */
  const [pickedHeads, setPickedHeads] = useState<ReadonlySet<string>>(() => new Set());
  /* ☑ ⚙ › Invitations' "Pick who", IN PLACE (owner 2026-10-28, "pick who … does not show anything"): the sheet closes,
     Select turns on, the list narrows to To invite — the carousel's own `toinvite` door. Nothing navigates. On the Map
     (no rows to pick) it opens the List the cold-load way, which lands in the same state (`initialSelect`).
     🔒 pick-who-narrows-in-place.test.ts */
  /* 📥 ⚙ › Requests to join, IN PLACE (R4 slice 11; house rule "a save never resets the screen"): the sheet closes, the
     List comes forward and opens on Asking to join — no trip to the Requests page. */
  const openRequests = () => {
    openSettings(false);
    if (gview !== 'list') pickView('list');
    setAsking(true);
    window.scrollTo({ top: 0 });
  };
  /* The ⚙ rows reach `openRequests` through their own wrapper, made HERE — the ⚙ sheet keeps its one child and the top
     row stays as it is (the top row belongs to the top-row build). */
  /* 📤 DOWNLOAD AS EXCEL (owner 2026-10-27, "FILE BUTTONS ARE A SHARE BUTTON"; 3 Nov it left the ≡ for Guests ⚙ — the
     filter only filters): the shipped save (`usePrintSave` → the phone's share sheet / a download), never a link the app
     would render in place. Handed to the ⚙ rows beside Requests (`GuestsExcelContext`); not on the phone's failed copy
     (there is no fresh list to write). 🔒 lib/guest-export-file.test.ts */
  const excel = useGuestsExcel(eventId, toast);
  const setup = setupRows ? (
    <GuestsExcelContext.Provider value={copy?.freshness === 'failed' ? null : excel}>
      <OpenRequestsContext.Provider value={requestsInPlace && !writesOff ? openRequests : null}>{setupRows}</OpenRequestsContext.Provider>
    </GuestsExcelContext.Provider>
  ) : null;
  const pickWho = useCallback(() => {
    openSettings(false);
    if (gview !== 'list') {
      router.push(`/dashboard/${eventId}/guests?select=to-invite`);
      return;
    }
    setSelected(new Set());
    setSelectMode(true);
    setReplyFilter('toinvite');
    window.scrollTo({ top: 0 });
  }, [openSettings, gview, router, eventId, setReplyFilter]);

  // ── Settled: the rise plays once per page/mode, never on a re-render.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    const t = setTimeout(() => setSettled(true), 500);
    return () => clearTimeout(t);
  }, [gview]);

  // ── The thumb row arrives LAST — after the carousel and the open section have built up (owner 2026-10-27,
  //    `lib/thumb-row-arrives-last.ts`); List ↔ Map builds up again, so it re-arms on the view.
  /* 👻 THE THUMB ROW DRAWS AT FULL COLOUR AT ONCE (Guests redesign "On every view", owner 20 Nov "Yes, your picks"):
     *"the top row and thumb row draw at full colour at once … Nothing fades."* This supersedes, for Guests, the
     27 Oct "the thumb row arrives last" wait — every other page keeps the shared timing (`useThumbRowArrivesLast`). */
  const barOn = true;

  // ── 🖥 From 701 the thumb row sits UNDER THE READING COLUMN, edge to edge with it, and stays there when the column
  //    moves (owner 2026-10-20, "is the desktop view done fixing?"). The column is THIS screen — `dock-follows-column.ts`.
  useEffect(() => {
    const root = rootRef.current;
    return root ? followColumn(root) : undefined;
  }, []);

  // ── 📌 A7-35 (drawing final-check-area-7 § 1, approved 25 Nov): the counts take their own line ONLY when they do not fit
  //    beside the menu and the rounds (a rule on the row, `countsNeedOwnLine`), so the last count never slides under the
  //    ⋯ round. Written as an attribute on the row, never as state (no re-render); the block's height follows through the
  //    ResizeObserver below, so the pinned holder and the heads under it move with it.
  useEffect(() => {
    const row = topRowRef.current;
    const counts = countsSlot;
    if (!row || !counts) return;
    let frame = 0;
    const px = (v: string) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
    const measure = () => {
      frame = 0;
      const menu = row.querySelector<HTMLElement>('[data-guests-pin-segmented]');
      const face = row.querySelector<HTMLElement>('[data-guests-pin-face]');
      const others = Array.from(row.children).filter((el) => el !== face && el.getBoundingClientRect().width > 0) as HTMLElement[];
      const wrap = countsNeedOwnLine({
        rowWidth: row.clientWidth,
        // The menu's OWN width (its pill), not its box: on two lines the box stretches to push the rounds right.
        menuWidth: (menu?.firstElementChild as HTMLElement | null)?.getBoundingClientRect().width ?? 0,
        otherWidths: others.map((el) => el.getBoundingClientRect().width),
        rowGap: px(getComputedStyle(row).columnGap),
        countWidths: (Array.from(counts.children) as HTMLElement[]).map((el) => el.getBoundingClientRect().width).filter((w) => w > 0),
        // The one-line gap (`.pinCounts` 4 px, 0 beside the ⚙ — the CSS module), so the test asks "would they fit on line 1".
        countGap: row.closest('[data-has-gear]') ? 0 : 4,
      });
      if (wrap !== row.hasAttribute('data-counts-wrap')) row.toggleAttribute('data-counts-wrap', wrap);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(soon) : null;
    ro?.observe(row);
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(soon) : null;
    mo?.observe(counts, { childList: true, subtree: true, characterData: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [countsSlot]);

  // ── The sticky block's height → the pinned section header sits under it.
  useEffect(() => {
    const st = stickRef.current;
    const root = rootRef.current;
    if (!st || !root) return;
    const sync = () => root.style.setProperty('--gs-stick-h', `${st.offsetHeight}px`);
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(st);
    return () => ro?.disconnect();
  }, []);

  // ── 📌 THE ONE TOP ROW IS PINNED ON EVERY VIEW (owner 2026-10-30, *"Seat ls should be pinned on top row and on map and
  //    3d"* → *"Like this one"*). There is one face now, so there is nothing to swap and nothing to "pin once": the block is
  //    fixed under the shell bar from the start (`data-pinned`), on its holder's column edges (`--gs-pin-l` / `--gs-pin-w`
  //    — the desk's rail, a card column); the holder keeps its height in the flow, so nothing under it moves and a group
  //    header pins under it (`--gs-stick-h`). Written as ATTRIBUTES and custom properties, only when they change, never as
  //    state: the list never re-renders for a scroll. 🔒 lib/the-pinned-row-is-one-row.test.ts
  useEffect(() => {
    const st = stickRef.current;
    const hold = holdRef.current;
    if (!st || !hold) return;
    st.setAttribute('data-pinned', '');
    let raf = 0;
    let place = '';
    const read = () => {
      raf = 0;
      const r = hold.getBoundingClientRect();
      const next = `${Math.round(r.left)}|${Math.round(r.width)}`;
      if (next !== place) {
        place = next;
        st.style.setProperty('--gs-pin-l', `${Math.round(r.left)}px`);
        st.style.setProperty('--gs-pin-w', `${Math.round(r.width)}px`);
      }
    };
    const soon = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('resize', soon);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(soon) : null;
    ro?.observe(hold);
    const root = rootRef.current;
    if (root?.parentElement) ro?.observe(root.parentElement);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', soon);
    };
  }, []);

  /* 🗺 THE PLAN IS THE WHOLE SCREEN (owner, iPhone app, 2026-10-30: *"the whole background will be the 3d plan or the 2d
     plan or the map. They are all full screen. So we only keep the bottom nav thumb row and the icons of the top nav"*;
     DECISION_LOG "SEATS 2D · SEATS 3D · THE MAP ARE ALWAYS FULL SCREEN — NO FULL-SCREEN BUTTON"). On Map · Seats › 2D ·
     3D the view's surface (`.fullSurface`) is lifted from where this screen starts on the page (`--gs-root-top`, read
     here) to the shell bar's bottom (`--gs-top`), and runs down to the bottom nav — so the ONE row floats over the plan
     right under the top nav, with no gap, and the page has nothing to scroll. A measurement, written only when it
     changes, never state. 🔒 lib/maps-are-always-full-screen.test.ts */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let raf = 0;
    let last = '';
    const read = () => {
      raf = 0;
      const next = `${Math.round(root.getBoundingClientRect().top + window.scrollY)}px`;
      if (next === last) return;
      last = next;
      root.style.setProperty('--gs-root-top', next);
    };
    const soon = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('resize', soon);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(soon) : null;
    if (root.parentElement) ro?.observe(root.parentElement);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', soon);
    };
  }, []);

  /* 🗺 ENTERING A FULL-SCREEN VIEW GLIDES (owner 2026-10-29, "remember to animate them properly"; prototype v16): the page
     scrolls smoothly back to the top while the Map's carousel folds away (`data-guests-full`, 0.3 s) under the ONE top row
     (which never changes face — owner 2026-10-30), and the map takes the room it left — the canvases measure their height
     once the fold has played (a `resize`, which the map and the seat plan already listen for). Reduced motion: no scroll
     animation, no glide. */
  const fullFirst = useRef(true);
  useEffect(() => {
    const first = fullFirst.current;
    fullFirst.current = false;
    if (!fullView || first) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
  }, [fullView]);
  useEffect(() => {
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
    return () => window.clearTimeout(t);
  }, [fullView, gview]);
  useEffect(() => {
    setSeatMode(seatModeOf(seatAsked));
  }, [seatAsked]);

  // ── ONE state for every guest row, and one for the thumb row (rules 3a/3b, G36).
  useRowState(listRef, [sections, selectMode, gview, drawnKey]);
  useRowState(thumbRef, [selectMode, gview, q && visible.length === 0, selected.size, view, arrange]);

  // ── Open a guest's card — the page's inspector (the same panel as before).
  /* ⚡ AT THE TAP (guest card opens fast, owner 2026-10-27: ~2 s on his iPhone). The sheet opens with THIS guest's head —
     face · eyebrow · name · reply, in the card's own words (`guest-card-head.tsx`), from the row already on screen — and
     only the body waits, for ONE card read (`openGuestCard`), never a re-render of the whole list. Measured in
     /dev/guests-lab?part=screen&open=1&many=150 (390 × 844, Chromium 4× CPU): tap → name 3,153 ms → one frame.
     🔒 guests/_components/the-card-opens-at-the-tap.test.ts */
  const { openGuestCard } = useGuestActions();
  const openCard = (id: string, el: HTMLElement) => {
    if (!inspector) {
      router.push(`/dashboard/${eventId}/guests/${id}`);
      return;
    }
    const g = byId.get(id);
    if (!g) {
      inspector.select(id, el);
      return;
    }
    const plusOneOf = plusWords.get(id)?.card ?? null;
    const standIn = standIns.get(id);
    const title = guestCardTitle(g, plusOneOf);
    inspector.select(id, el, {
      load: () => openGuestCard(eventId, id),
      head: (body) => (
        <InspectorColumn
          eyebrow={guestCardEyebrow(g, { hasSides, roleNames, plusOneOf })}
          title={
            <>
              {title}
              <GuestNick nick={guestCardNick(g, plusOneOf)} />
            </>
          }
          badge={guestCardReply(g, standIn ? ({ representedBy: { name: standIn.proxyName } } as GuestCardData['proxy']) : undefined)}
          lead={<GuestCardAvatar guest={g} photoDisplayUrl={faceByGuest[id] ?? null} size="head" />}
          pinSlot
          swapKey={id}
          ariaLabel={`${title} details`}
        >
          {body}
        </InspectorColumn>
      ),
    });
  };
  /* 👁 R4 slice 6d — a face on the MAP peeks first (prototype v20 `peekGuest`): name · role · group · seat · Open, over the
     thumb row, the map still in view; Open = the same card the List opens. */
  const [peek, setPeek] = useState<{ id: string; el: HTMLElement } | null>(null);

  // ── Remove: the one warning, then the shipped soft delete with Undo.
  const { removing, remove, release } = useGuestRemoval(eventId);
  const [toRemove, setToRemove] = useState<string[] | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const byId = useMemo(() => new Map(roster.map((g) => [g.guest_id, g] as const)), [roster]);
  /* The names the delete sheet opened with — read while those rows are still on the list (a refusal is told by name). */
  const removeNames = (toRemove ?? []).map((id) => {
    const g = byId.get(id);
    // A +1's seat is named with their guest here too — "Juanita Sacdalan’s +1 · TBA", never a bare "+1 · TBA".
    return g ? (plusWords.get(id)?.name ?? displayPersonName(guestNameAsGiven(g) ?? guestDisplayName(g))) : '';
  });

  // ── 🪑 Release seat (owner 2026-10-21): +1s with no name yet go at once — no warning, one Undo — and their guests'
  // "+N" is drawn one lower with them (`seatNumbersAfter`, the server's own rule), never "+1 not added yet" meanwhile.
  const releaseSeats = (ids: readonly string[], onReleased?: () => void) => {
    const seatsGoing = ids.map((id) => byId.get(id)).filter((g): g is GuestRow => Boolean(g) && plusOneHasNoName(g!));
    if (seatsGoing.length === 0) return;
    const hosts = new Set(seatsGoing.map((g) => g.plus_one_of_guest_id));
    const also: GuestMutation[] = seatNumbersAfter(seatsGoing, roster.filter((g) => hosts.has(g.guest_id)), 'removed').map((u) => ({
      kind: 'setField',
      guestIds: [u.guest_id],
      // Only the number the row draws (the List carries no `plus_one_allowed` — an override of it would never settle).
      override: { plus_one_count: u.plus_one_count },
    }));
    void release(
      seatsGoing.map((g) => g.guest_id),
      { onReleased, also },
    );
  };

  // ── Set… ▾ (group · table · side) — the shipped bulk writer, one field at a time.
  const [newGroup, setNewGroup] = useState(false);
  // ── Set… ▾ › Papic (owner 2026-10-23) — the sheet "Papic · set N each", open with the choice that was picked.
  const [papicSheet, setPapicSheet] = useState<GuestCamera | null>(null);
  const { stay, sendRunHref } = useGuestActions();
  /** Names for the ids a save left as they were — read from the rows that were on the list when it was pressed. */
  const namesOf = (ids: readonly string[]) => ids.map((id) => {
    const g = byId.get(id);
    return g ? (plusWords.get(id)?.name ?? displayPersonName(guestNameAsGiven(g) ?? guestDisplayName(g))) : 'A guest';
  });
  const applyBulk = async (field: 'group_id' | 'table' | 'side', value: string) => {
    const fd = new FormData();
    fd.set('event_id', eventId);
    for (const id of selected) fd.append('guest_ids[]', id);
    fd.set(field, value);
    // ⚡ The shipped `bulkApplyRoleAndGroup`, saved IN PLACE (owner 2026-10-26, "a save never resets the screen"): it
    // revalidates the guest list, so the answer carries the redrawn page — no navigation, the list keeps its scroll and its
    // selection. A refusal is said here, in the guest list's own words; a partial table set says what it left.
    const r = await stay('guests.bulkApplyRoleAndGroup', fd);
    if (!r.ok) guestToast.error(r.error);
    else {
      // The rows show a group or a side only when the list is arranged by it, so the save is said (walk, 24 Dec 2026).
      const picked = setOptions.find((o) => o.key === `${field === 'group_id' ? 'group' : field}:${value || 'none'}`)?.label;
      const words = savedForWords(selected.size, namesOf(r.leftOut ?? []), picked ?? null, r.note);
      if (words) (r.note || r.leftOut?.length ? toast.info : toast.success)(words);
    }
  };

  // ── ✋ Set reply ▾ (owner 2026-10-21) — the ONE host reply write (`setGuestRsvp`): drawn at once, one Undo for all.
  //    The couple and the honoree are skipped (always attending, `hostMaySetReply`). Not coming frees their chairs and
  //    releases their +1 seats with no name yet (drawn gone here, their "+N" one lower); named +1s stay.
  const { setGuestRsvp, restoreGuestRsvpAndSeat } = useGuestActions();
  const [setting, setSetting] = useState(false);
  const setReplies = async (ids: readonly string[], rsvp: 'attending' | 'declined') => {
    if (setting) return;
    const moving = ids.map((id) => byId.get(id)).filter((g): g is GuestRow => Boolean(g) && hostMaySetReply(g!) && g!.rsvp_status !== rsvp);
    if (moving.length === 0) {
      toast.info(`Everyone selected is already ${RSVP_ROW_WORDS[rsvp].toLowerCase()}`);
      return;
    }
    const movingIds = new Set(moving.map((g) => g.guest_id));
    const muts: GuestMutation[] = [
      { kind: 'setField', guestIds: [...movingIds], override: { rsvp_status: rsvp, rsvp_set_by: 'host' } },
    ];
    if (rsvp === 'declined') {
      const seatsGoing = roster.filter((g) => g.plus_one_of_guest_id && movingIds.has(g.plus_one_of_guest_id) && plusOneHasNoName(g));
      if (seatsGoing.length > 0) {
        muts.push({ kind: 'remove', guestIds: seatsGoing.map((g) => g.guest_id) });
        const hosts = new Set(seatsGoing.map((g) => g.plus_one_of_guest_id));
        for (const u of seatNumbersAfter(seatsGoing, roster.filter((g) => hosts.has(g.guest_id)), 'removed')) {
          muts.push({ kind: 'setField', guestIds: [u.guest_id], override: { plus_one_count: u.plus_one_count } });
        }
      }
    }
    const clearAll = () => muts.forEach((m) => guestOptimistic.clear(m));
    setSetting(true);
    muts.forEach((m) => guestOptimistic.apply(m));
    try {
      let res;
      try {
        res = await setGuestRsvp(eventId, [...movingIds], rsvp);
      } catch {
        clearAll();
        guestToast.error('Could not set the reply — check your connection and try again.');
        return;
      }
      if (!res.ok) {
        clearAll();
        guestToast.error(plainRefusal(res.error, 'Couldn’t set the reply. Try again.'));
        return;
      }
      leaveSelect();
      const done = res;
      const n = done.changed.length;
      pushUndo({
        label: [`${formatCount(n)} marked ${RSVP_ROW_WORDS[rsvp].toLowerCase()}`, done.leftOut].filter(Boolean).join('. '),
        undo: async () => {
          const r = await restoreGuestRsvpAndSeat(eventId, done.changed, done.seats);
          if (r.ok) clearAll();
          else guestToast.error('Could not undo — refresh and try again.');
        },
      });
    } finally {
      setSetting(false);
    }
  };

  // ── Section header tap (rule 6): open and scrolled into → back to its first
  // row; open with its top in view → fold; shut → open and land its first row.
  const tapSection = (key: string, el: HTMLElement | null) => {
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const stickBottom = stickRef.current?.getBoundingClientRect().bottom ?? 0;
    if (isOpen(key) && top < stickBottom - 2) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    const opening = !isOpen(key);
    foldSections([key], opening);
    setPickedHeads((prev) => {
      const next = new Set(prev);
      if (opening) next.add(key);
      else next.delete(key);
      return next;
    });
    if (opening) setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  };

  /* 👥 ↗ THE JUMP (owner 2026-11-01, DECISION_LOG "GUESTS › LIST: \"GUESTS OF [ROLE]\" APPROVED"): "guest of Antonio ↗"
     goes to Antonio's row, Antonio's "+2" to his guests, a jump row ("Ana Reyes · Bridesmaid ↗") to the row that counts
     her — its section opened if folded, the row brought to the middle of the screen and lit for a moment. Nothing is
     saved and nothing navigates (a save never resets the screen). */
  const jumpTo = (targets: readonly { id: string; jumpRow?: boolean }[]) => {
    const keys = new Set<string>();
    for (const t of targets) {
      const sec = sections.find((x) => (t.jumpRow ? (x.jumps ?? []) : x.guests).some((g) => g.guest_id === t.id));
      if (sec) keys.add(sec.key);
    }
    if (keys.size === 0) return;
    const folded = [...keys].some((k) => !isOpen(k));
    if (folded) foldSections(keys, true);
    const sel = (t: { id: string; jumpRow?: boolean }) => `${t.jumpRow ? '[data-jump-row]' : '[data-guest-row]'}[data-guest-id="${CSS.escape(t.id)}"]`;
    let tries = 0;
    const look = () => {
      const els = targets.map((t) => listRef.current?.querySelector<HTMLElement>(sel(t))).filter((el): el is HTMLElement => Boolean(el));
      // The rows of a section never opened arrive a render later (`drawnRows`) — look again, briefly.
      if (els.length < targets.length && ++tries < 15) return void window.setTimeout(look, 60);
      if (!els.length) return;
      els[0]!.scrollIntoView({ block: 'center', behavior: 'smooth' });
      for (const el of els) {
        el.removeAttribute('data-lit');
        void el.offsetWidth; // restart the light when the same row is jumped to twice
        el.setAttribute('data-lit', '');
        window.setTimeout(() => el.removeAttribute('data-lit'), 1900);
      }
    };
    // A section that has to unfold first is given its unfold (280 ms) before the row is measured.
    window.setTimeout(look, folded ? 320 : 30);
  };
  /** 👥 Who each guest brings, among the rows this view draws — their "+N" jumps there (Role view). */
  const broughtBy = useMemo(() => {
    const by = new Map<string, string[]>();
    for (const g of visible) {
      const h = g.plus_one_of_guest_id;
      if (h && h !== g.guest_id) by.set(h, [...(by.get(h) ?? []), g.guest_id]);
    }
    return by;
  }, [visible]);
  const visibleIds = useMemo(() => new Set(visible.map((g) => g.guest_id)), [visible]);
  /** The jump rows on screen now — a +1 with their own role is reached through theirs when it is drawn. */
  const jumpRowIds = new Set(sections.flatMap((x) => (x.jumps ?? []).map((g) => g.guest_id)));
  /** The section that COUNTS a guest — named on their jump row ("Listed under Bridesmaids"). */
  const countedIn = (id: string) => sections.find((x) => x.guests.some((g) => g.guest_id === id))?.label ?? '';

  // ── The counts (they count on load and on change — rule 2).
  // The counts are read off the SAME list the rows are drawn from (`roster`),
  // never a second read — so "List N" and "N attending" equal the rows below.
  // 🎉 With an "Invited to" part picked, the header's counts are that part's people (owner 30 Nov: "the count on the header
  // will be for where they are invited to"). "Send N invites" is the whole list's send run, and the Guests tab's trail
  // is everyone — so those two keep reading the whole roster.
  const stats = rosterStats(roster);
  const partStats = invitedKey && invitedModel ? rosterStats(roster.filter((g) => invitedKeyMatches(g, invitedKey, invitedModel))) : null;
  const shownStats = partStats ? { ...partStats, toInvite: stats.toInvite } : stats;
  /** 💌 The count line's "N to invite" — the people it is drawn for (a part's own when one is picked), so its words add
      up to its "N guests": coming · can't come · to invite · no reply (· maybe). */
  const shownToInvite = (partStats ?? stats).toInvite;
  // 🪑 "+1s: N named · M no name yet" — the filter's own rows, counted (`plusOneTally`); none drawn with no +1s.
  const plusTally = plusOneTally(roster);
  const shown = visible.filter((g) => countsTowardEvent(g)).length;
  const noMatch = Boolean(q) && visible.length === 0;
  const pickPlus = (f: PlusOneFilter) => {
    setPlusFilter((now) => (now === f ? null : f));
    window.scrollTo({ top: 0 });
  };
  const pickReply = (f: ReplyFilter) => {
    setReplyFilter((now) => (now === f ? null : f));
    window.scrollTo({ top: 0 });
  };
  /* ═══ 📊 ONE SUMMARY, IN WORDS (owner 20 Nov 2026, Guests redesign §1 — "Yes, your picks", then "Yes, build it";
     drawing `prototypes/guests_redesign_2026-11-20/` frame 1): "34 guests ⓘ · Send 30 invites", one thin bar, then
     "32 coming · 0 can't come · 2 no reply". It replaces the summary carousel and the ✓ ✕ ? icons of the top row: each
     word is still the door to exactly those guests (`pickReply`, `data-reply-filter`); "To invite" is the "Send N
     invites" button (the ONE send run, `/guests/send`); "+1s" and "Asking to join" are one extra line, only when there
     are any. Same numbers, same doors, same hrefs. 🔒 the-summary-carousel-holds-the-doors.test.ts */
  const pct = (n: number) => (shownStats.total ? (n / shownStats.total) * 100 : 0);
  /** 🎨 The headline's statuses, in the ONE order the bar and the words share (item 6) — each count from `rosterStats`
      (the same rows its Show filter leaves, `replyFilterMatches`), each word the list's one word (`GUEST_STATUS_WORDS`),
      a count of none left out. */
  const headline = (
    [
      { f: 'attending', value: shownStats.yes, id: 'gs-yes' },
      { f: 'toinvite', value: shownToInvite, id: 'gs-toinv-w' },
      { f: 'none', value: shownStats.none, id: 'gs-none' },
      { f: 'maybe', value: shownStats.maybe, id: 'gs-maybe' },
      { f: 'declined', value: shownStats.no, id: 'gs-no' },
    ] as const
  )
    .filter((h) => h.value > 0)
    .map((h) => ({ ...h, word: guestStatusWords(finished)[h.f] }));
  /** 🔢 What each Show option leaves, said beside it (item 7) — the headline's counts (`rosterStats` of the picked part)
      and "No seat yet" by its own filter rule, so the option and the headline can never disagree. */
  const partRoster = invitedKey && invitedModel ? roster.filter((g) => invitedKeyMatches(g, invitedKey, invitedModel)) : roster;
  const showCounts: Record<string, number> = {
    all: shownStats.total,
    attending: shownStats.yes,
    declined: shownStats.no,
    none: shownStats.none,
    toinvite: shownToInvite,
    noseat: partRoster.filter((g) => replyFilterMatches(g, 'noseat', seatLook)).length,
  };
  /** The parts, each with how many it holds ("Reception · 4") — "All parts" first, the whole list. */
  const partChoices: PickOption[] = invitedModel
    ? [
        { key: '', label: `All parts · ${formatCount(stats.total)}` },
        ...invitedOptions(invitedModel).map((o) => ({
          key: o.key,
          label: `${o.label} · ${formatCount(rosterStats(roster.filter((g) => invitedKeyMatches(g, o.key, invitedModel))).total)}`,
        })),
      ]
    : [];
  /** One worded count — the number, then its word; the door to exactly those guests. An exception (no reply, can't
      come) carries its colour only while it is more than none. */
  const wordDoor = (f: ReplyFilter, value: number, id: string, word: string) => (
    <button
      type="button"
      className={styles.sumDoor}
      data-tone={f}
      aria-pressed={replyFilter === f}
      onClick={() => pickReply(f)}
      data-reply-filter={f}
    >
      <b>
        <Count value={value} id={id} />
      </b>{' '}
      {word}
    </button>
  );
  const listToWalk = roster.some((g) => mayBeInvited(g));
  // ✉ F-W2-25 (walk 14 Nov): "Everyone invited" only when every guest who may be invited WAS SENT one — a guest marked
  // Attending by hand answered, so nobody is left to invite, but nothing was sent and "invited" would be untrue.
  const everyoneSent = roster.filter((g) => mayBeInvited(g)).every((g) => invitationWasSent(g));
  /* 🙋 "NEEDS YOU" FIRST (owner 1 Dec 2026, simpler event dashboard, frame G1; brief § 3.2) — made ONLY of the filters
     the list already has, counted off this same roster: To invite (`toinvite`), No reply (`none`, for guests already
     sent one — so nobody is drawn twice) and Asking to join. Over the whole list only: a search, a filter, Select or the
     requests view hide it. "Send N invites" rides the To invite head, so the summary does not say it twice.
     🔒 guests/needs-you-is-made-of-filters.test.ts */
  const needsYouOn = gview === 'list' && measured && !empty && !q && !filtered && !selectMode && !asking;
  const needRow = (g: GuestRow): NeedsYouRow => ({
    id: g.guest_id,
    name: plusWords.get(g.guest_id)?.name ?? displayPersonName(guestNameAsGiven(g) ?? guestDisplayName(g)),
    initials: guestInitials(g),
  });
  const needToInvite = needsYouOn ? roster.filter((g) => replyFilterMatches(g, 'toinvite')) : [];
  // 💌 ONE "no reply" (1 Dec 2026): the head counts the SAME rows the count line's "N no reply" says — `awaitsReply`
  // through its Show filter, invited and no answer yet. A guest still to invite is said once, under To invite.
  const needNoReply = needsYouOn ? roster.filter((g) => replyFilterMatches(g, 'none')) : [];
  const sendInNeedsYou = needToInvite.length > 0;
  /** The summary's one action: "Send N invites" (the send run) · "Share" on a one-link event · a quiet line when done. */
  const sendDoor: ReactNode =
    stats.toInvite > 0 && !writesOff && sendsInvites ? (
      <Link
        href={`/dashboard/${eventId}/guests/send`}
        className={actionButtonClass('neutral', { extra: styles.sumSend })}
        data-roster-to-invite="door"
      >
        <Share aria-hidden strokeWidth={2} />
        <span className="lbl">
          Send <Count value={stats.toInvite} id="gs-toinv" /> {stats.toInvite === 1 ? 'invite' : 'invites'}
        </span>
      </Link>
    ) : null;
  const sendAction: ReactNode =
    finished ? null : sendDoor ? (
      sendInNeedsYou ? null : sendDoor
    ) : stats.toInvite > 0 ? (
      /* 👁 A look-only helper is offered no send — but still told how many are left to invite. */
      <span className={styles.sumLeft} data-roster-to-invite="count">
        <Count value={stats.toInvite} id="gs-toinv" /> to invite
      </span>
    ) : stats.toInvite === 0 && listToWalk ? (
      <span className={styles.sumDone} data-roster-to-invite="words">
        <Check aria-hidden strokeWidth={2} /> {everyoneSent ? 'Everyone invited' : 'Nobody left to invite'}
      </span>
    ) : oneQr && setup && !writesOff ? (
      <button
        type="button"
        className={actionButtonClass('neutral', { extra: styles.sumSend })}
        onClick={() => {
          setLandRow('one-link');
          openSettings(true);
        }}
        data-roster-to-invite="one-link"
        data-roster-share-link=""
      >
        <Share aria-hidden strokeWidth={2} />
        <span className="lbl">Share your link</span>
      </button>
    ) : null;
  const plusAll = plusTally.named + plusTally.unnamed;
  const summary = (
    <div className={styles.sum} data-guests-summary="">
      <div className={styles.sumTop}>
        <span className={styles.sumBig}>
          <b>
            <Count value={shownStats.total} id="gs-total" />
          </b>{' '}
          {shownStats.total === 1 ? 'guest' : 'guests'}
          <InfoTip label="About the count" labelClassName="sr-only" className={styles.sumTip}>
            Counted from the list just now. Tap a word to see just those guests; again to see everyone.
          </InfoTip>
        </span>
        {sendAction}
      </div>
      {/* 🎨 ONE COLOUR PER STATUS, ONE ORDER (seat plan 2a, item 6; drawing `toprow`): the bar's parts and the words are
          drawn from the SAME list (`headline`) — coming · to invite · no reply (· maybe) · can't come — so a colour means
          one status in both, and the order never differs. "Can't come" is a quiet neutral, never red. A count of none
          is left out of both. Each word is the door to exactly those guests (`pickReply`). */}
      <span className={styles.sumBar} data-replied-bar="" aria-hidden>
        {headline.map((h) => (
          <i key={h.f} data-arc={h.f} style={{ flexBasis: `${pct(h.value)}%` }} />
        ))}
      </span>
      <div className={styles.sumWords} data-roster-replies="">
        {headline.map((h, i) => (
          <Fragment key={h.f}>
            {i > 0 ? <span aria-hidden> · </span> : null}
            {wordDoor(h.f, h.value, h.id, h.word)}
          </Fragment>
        ))}
      </div>
      {/* 🎉 "ALL PARTS ▾" ON THE HEADLINE (item 6 — moved out of Show & sort): a picked part makes the number, the bar and
          the counts that part's (`partStats`, owner 30 Nov). Each part says how many it holds (item 7), counted by the
          same `rosterStats` the headline reads. Drawn only where the event has more than one part. */}
      {partChoices.length > 2 ? (
        <span className={styles.sumPart} data-guests-part="">
          <PickMenu
            label="Invited to"
            value={invitedKey ?? ''}
            options={partChoices}
            onPick={(k) => pickFilter({ ...filter, invited: k || null })}
          />
        </span>
      ) : null}
      {/* 🍽 PER-GUEST SUPPLIERS, ONE QUIET LINE (item 6 — moved out of Show & sort): "Catering · 2 plates" — the guests
          each per-head supplier counts (`paxFilterMatches` › counted, the same rule `get_event_service_counts` counts).
          Greyed while none is priced per guest (owner 13 Nov); a read that failed says so. */}
      {paxRefused ? (
        <p className={styles.sumPax} data-guests-pax="refused">
          Per-guest suppliers: couldn’t read
        </p>
      ) : paxServices.length > 0 ? (
        <p className={styles.sumPax} data-guests-pax="">
          {paxServices.map((sv, i) => {
            const pick = { id: sv.id, side: 'counted' as const };
            // Counted inside the picked part, as the rest of the headline is (controller, 11 Dec).
            const n = partRoster.filter((g) => paxFilterMatches(g, pick, paxServices)).length;
            const on = paxPick?.id === sv.id && paxPick.side === 'counted';
            return (
              <Fragment key={sv.id}>
                {i > 0 ? <span aria-hidden> · </span> : null}
                {/* The door to exactly the guests this supplier counts (the old Show & sort row's "Counted"); again shows all. */}
                <button
                  type="button"
                  className={styles.sumDoor}
                  aria-pressed={on}
                  data-pax-door={sv.id}
                  onClick={() => {
                    setPaxPick(on ? null : pick);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  {sv.name} · <b>{formatCount(n)}</b> {n === 1 ? 'plate' : 'plates'}
                </button>
              </Fragment>
            );
          })}
        </p>
      ) : (
        /* 🔒 Greyed, never hidden (owner 13 Nov, verbatim: "do not hide it. just grey it out until there is an available pax
           related booked supplier") — it moved, the ruling came with it. */
        <p className={styles.sumPax} aria-disabled="true" data-guests-pax="none">
          Per-guest suppliers · none yet
        </p>
      )}
      {/* One extra line, only when there is something to say (drawing: "+1s" and "Asking to join" stay in Show and sort). */}
      {plusAll > 0 || (requests > 0 && !needsYouOn) ? (
        <div className={styles.sumWords} data-roster-extra="">
          {plusAll > 0 ? (
            <>
              <span data-roster-plus-ones="">+1s ·</span>{' '}
              {(
                [
                  ['named', plusTally.named, 'named', 'gs-plus-named'],
                  ['unnamed', plusTally.unnamed, 'no name yet', 'gs-plus-unnamed'],
                ] as const
              ).map(([k, v, word, id], i) => (
                <span key={k}>
                  {i ? <span aria-hidden> · </span> : null}
                  <button type="button" className={styles.sumDoor} aria-pressed={plusFilter === k} onClick={() => pickPlus(k)} data-plus-filter={k}>
                    <b>
                      <Count value={v} id={id} />
                    </b>{' '}
                    {word}
                  </button>
                </span>
              ))}
            </>
          ) : null}
          {plusAll > 0 && requests > 0 && !needsYouOn ? <span aria-hidden> · </span> : null}
          {requests > 0 && !needsYouOn ? (
            <Link
              href={`/dashboard/${eventId}/guests/claims`}
              className={`${styles.sumDoor} ${styles.sumWait}`}
              data-requests-waiting=""
              data-requests-door=""
              onClick={
                requestsInPlace
                  ? (e) => {
                      e.preventDefault();
                      openAsking();
                    }
                  : undefined
              }
            >
              <b>
                <Count value={requests} id="gs-req" />
              </b>{' '}
              asking to join
              <ChevronRight aria-hidden strokeWidth={2.2} className={styles.reqChev} />
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  /** The pinned row's count: the SAME door (`pickReply`, `data-reply-filter`) drawn small — a mark and the number; the
      word is for a screen reader. Pressed = underlined, never boxed. ONE drawing for every view's counts (`PinCountDoor`
      — Seats' seated · unseated · tables are the same door). */
  const pinDoor = (f: ReplyFilter, value: number, id: string, word: string, Mark: typeof Check) => (
    <PinCountDoor
      key={f}
      dot={f}
      value={value}
      id={id}
      word={word}
      icon={<Mark aria-hidden strokeWidth={2.4} />}
      pressed={replyFilter === f}
      onPress={() => pickReply(f)}
      attrs={{ 'data-reply-filter': f }}
    />
  );

  /* 🎚 THE TOP ROW: GUESTS | PLAN (owner 12 Dec 2026, "Approve F", then "Can you place Guests icon and Plan icon";
     drawing PR #9007, `build-sessions/guests-headline-one-card-2026-12-12/`, frame F 1). Two equal halves, who and
     where, each with its icon: Guests wears lucide `Users` (as in the bottom bar) and its count, the Plan a floor plan
     drawn like a blueprint (`BlueprintIcon`). The word is "Plan"; the address stays `gview=seats`. ⚙ stands alone at
     the right and holds settings only, never a view: List · Map · March are one "Show as" choice in Show & sort
     (`showAs`). The Plan's People look (seating in the list, a Table tag's door) is Guests, so Guests is the half picked
     there. An event that seats nobody has no Plan, and the row reads just "Guests". 🔒 guests/the-top-row-is-guests-and-plan.test.ts */
  const showAs: GuestsShowAs[] = GUESTS_SHOW_AS.filter((v) => guestsViews.includes(v));
  const guestModes: PickOption[] = showAs.map((v) => ({ key: v, label: GUESTS_VIEW_LABEL[v] }));
  const onPlan = gview === 'seats' && seatMode !== 'list';
  const placeValue: GuestsTop = onPlan ? topOfView(gview) : 'guests';
  const guestsWord = (
    <span className="inline-flex min-w-0 items-center gap-1.5" data-guests-top-word="guests">
      <Users aria-hidden className="h-[17px] w-[17px] shrink-0" strokeWidth={2} />
      {GUESTS_TOP_LABEL.guests}
      {measured ? (
        <b className="tabular-nums" data-guests-top-count="">
          {formatCount(stats.total)}
        </b>
      ) : null}
    </span>
  );
  const placeOptions: PillOption<GuestsTop>[] = [
    { key: 'guests', label: guestsWord, ariaLabel: measured ? `${GUESTS_TOP_LABEL.guests}, ${formatCount(stats.total)}` : GUESTS_TOP_LABEL.guests },
    ...(guestsViews.includes('seats')
      ? [
          {
            key: 'plan' as const,
            ariaLabel: GUESTS_TOP_LABEL.plan,
            label: (
              <span className="inline-flex min-w-0 items-center gap-1.5" data-guests-top-word="plan">
                <BlueprintIcon className="h-[17px] w-[17px] shrink-0" />
                {GUESTS_TOP_LABEL.plan}
              </span>
            ),
          },
        ]
      : []),
  ];
  /** Back to Guests — on the look used last (List or Map). */
  const openGuests = () => pickView(guestModes.some((o) => o.key === lastGuestLook.current) ? lastGuestLook.current : 'list');
  const openGuestsRef = useRef(openGuests);
  openGuestsRef.current = openGuests;
  /** 📐 "N not seated ›" on the plan (F frame 4): Guests, narrowed to who has no seat yet (the `noseat` Show key). */
  const showUnseated = () => {
    pickView('list');
    setReplyFilter('noseat');
    window.scrollTo({ top: 0 });
  };
  const showUnseatedRef = useRef(showUnseated);
  showUnseatedRef.current = showUnseated;
  const pinMenu =
    placeOptions.length > 1 ? (
      <PillSelector
        label="Guests or the plan"
        value={placeValue}
        options={placeOptions}
        data="guests-places"
        onPick={(k) => {
          // The Plan opens on the look it was left on (2D or 3D); from People (seating in the list) it opens on 2D.
          if (k === 'plan') chooseSeat(seatMode === 'list' ? '2d' : seatMode);
          else if (gview === 'seats' || gview === 'list' || gview === 'map') openGuests();
          else pickView('list');
        }}
      />
    ) : (
      <span className="inline-flex h-10 items-center px-1 text-sn-lg font-semibold text-ink" data-guests-place-word="">
        {GUESTS_TOP_LABEL.guests}
      </span>
    );
  /* ═══ the thumb row ═══ */
  /* ➕ NO ROUND ＋ (owner 2026-10-25, verbatim: *"Yes, remove the + on the guest list. Typing in the search adds; put
     From People, Import and Scan in the search results and the menu."*). The field adds (Enter, or the typed results'
     "Add “…” as a guest"); the other ways are ≡ items here — reachable with an empty field — and rows in the typed
     results. ONE list, `ADD_WAYS`, the same openers the add sheet uses. 🔒 search-or-add.test.ts */
  const addWayIcon: Record<AddWayKey, typeof Users> = { people: Users, import: Upload };
  const addWays: PickOption[] = writesOff
    ? []
    : ADD_WAYS.map((w) => {
        const Icon = addWayIcon[w.key];
        return { key: `add:${w.key}`, label: w.label, group: 'Add', icon: <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /> };
      });
  /** A ≡ pick that is one of the ways in → open it; answers whether it was. */
  const pickedAddWay = (k: string): boolean => {
    if (!k.startsWith('add:')) return false;
    openAddWay(k.slice(4) as AddWayKey, eventId, (href) => router.push(href));
    return true;
  };
  /** ⇅ A pick in the shared menu: the one filter changes; a new Group by opens its first heading (as the shipped Sort
      did) and clears the +1 narrowing; the list goes back to its top. */
  const pickFilter = (next: GuestsFilter) => {
    closeAsking();
    if (listGroupOf(next) !== view) {
      setPlusFilter(null);
      setOpen(firstOpen(listGroupOf(next)));
    }
    setFilter(next);
    window.scrollTo({ top: 0 });
  };
  /* ⇅ THE LIST'S ROUND — "SHOW & SORT" (owner approved 2026-11-03, `docs/prototypes/guests_filter_popup_2026-11-03.html`;
     then "so fix their locations": the filter only filters). A sheet from the bottom: Who you see (Show ▾ · +1s ▾) · How
     it is laid out (Group by ▾ · Sort ▾) · Clear all + "Show N guests". What the old ≡ also held moved to where it belongs:
     ＋ Add ▾ on this row (Type a name · From your people · Import a file), ☑ Select on the top row, and Download as Excel
     in Guests ⚙ (`GuestsExcelContext`). 🔒 the-filter-sheet-only-filters.test.ts */
  const clearAllFilters = () => {
    closeAsking();
    setPlusFilter(null);
    setPaxPick(null);
    if (listGroupOf(filter) !== listGroupOf(NO_GUESTS_FILTER)) setOpen(firstOpen(listGroupOf(NO_GUESTS_FILTER)));
    setFilter(NO_GUESTS_FILTER);
    window.scrollTo({ top: 0 });
  };
  const filterSheet = (
    <GuestsFilterSheet
      filter={filter}
      onFilter={pickFilter}
      hasSides={hasSides}
      seats={tables.length > 0}
      finished={finished}
      showCounts={showCounts}
      plus={
        plusTally.named + plusTally.unnamed > 0
          ? {
              value: plusFilter,
              onPick: (next) => {
                setPlusFilter(next);
                window.scrollTo({ top: 0 });
              },
            }
          : null
      }
      asking={requestsInPlace ? { label: `Asking to join · ${formatCount(requests)}`, on: asking, onPick: () => (asking ? closeAsking() : openAsking()) } : null}
      shown={shown}
      onClearAll={clearAllFilters}
      /* ⇕ FOLD ALL IS THE SHEET'S LAST LINE (Guests redesign §1–2, 20 Nov: "⇕ Fold all (thumb row) → last line of the
         Show and sort menu. Each heading still folds on its own"). */
      fold={sections.length > 0 ? { allOpen, onToggle: () => foldSections(sections.map((s) => s.key), !allOpen) } : null}
      /* 🗺 "Show as: List · Map · March" (F, 12 Dec 2026, frame F 2): one choice for three ways of looking at the same
         people, at the top of the sheet. March is offered only where the event prints a march (`guestsViews`). */
      look={showAs.length > 1 ? { value: gview === 'map' || gview === 'march' ? gview : 'list', options: showAs, onPick: (v) => pickView(v) } : null}
      tour="guests-sort"
    />
  );
  /* ➕ NO ＋ ADD BESIDE THE FIELD (owner 18–19 Nov 2026: *"so we also do no need an add button because. our text box is
     search / add feature"* · *"tap the magnifying glass to convert it to add"*). The 3 Nov ＋ Add ▾ is gone from the List
     row; each way it opened lives on:
       · Type a name      → the field itself (tap 🔍 and type; ＋ or Enter adds — `field.onAdd`);
       · From your people → a row under the EMPTY field while it has the cursor (`emptyWays`), and in the typed results;
       · Import a file    → the same two places.
     ONE list still (`ADD_WAYS`, `AddDoors`). 🔒 search-or-add.test.ts · lib/a-search-that-adds-shows-add.test.ts */
  /* ⇅ THE MAP'S ROUND: Show · Group by (the SAME state as the List's — v18: the Map has no "Grouped by" chip of its own),
     then the ways to add. */
  const arrangeMenu: ThumbMenu = guestsFilterMenu({
    view: 'map',
    filter,
    onFilter: setFilter,
    hasSides,
    finished,
    mark: 'data-thumb-arrange',
    word: true,
    label: 'Show, group or add',
    /* 🗺 The Map's way back to the List (1 Dec 2026): the same "Show as" the List's Show & sort holds, March included (F). */
    extras: [...guestModes.map((o) => ({ key: `look:${o.key}`, label: o.label, group: 'Show as' })), ...addWays],
    onExtra: (k) => (k.startsWith('look:') ? pickView(k.slice(5) as GuestsView) : void pickedAddWay(k)),
  });
  /* ⚡ SEARCH OR ADD, ONE ENTER (owner 2026-10-19: "i type a name and it is not found there. when i press enter that should
     add that person there already"). Enter on a line that matches ONE guest opens them; several stay filtered; NOBODY →
     the line is a new guest, on the List at once (the shipped capture-bar grammar, the shipped `addSingleGuest`, through
     the ordered queue), the box cleared and kept focused for the next name. A filter word that found nobody ("best man",
     "no reply", a group's name) is never added as a person; a line without both names is kept and told so, at once.
     It used to open the add sheet with the name in it — a SECOND Enter, then a wait on the server and a whole-page redraw.
     🔒 guests/_components/one-enter-adds-one-guest-at-once.test.ts */
  // What stopped the last Enter, for the line it was said about — typing a new line hides it (no render per key).
  // The Add card's four sticky picks (owner 2026-10-20) — read by every Enter, kept for the next names.
  const [picks, setPicks] = useAddPicks(hasSides);
  const [madeGroups, setMadeGroups] = useState<{ group_id: string; label: string; team_side: 'bride' | 'groom' | 'both' }[]>([]);
  const allGroups = useMemo(() => [...groups, ...madeGroups.filter((m) => !groups.some((g) => g.group_id === m.group_id))], [groups, madeGroups]);
  /** The picks a name typed now takes — the box's sticky picks (＋ Add guest here left with the header toolbar). */
  const addPicks: AddPicks = picks;
  /* 🏷 The roles THIS event offers (absent = the wedding set, as the Add card reads it) — a typed "+Groomsmen" is the
     role only when it is one of these, else a group (owner 2026-11-01). */
  const offeredRoles = useMemo(() => resolveRoleSet(roleSetKey ?? 'wedding').offeredRoles, [roleSetKey]);
  /* ✋ DRAG TO CHANGE ROLE (owner 2026-11-01, DECISION_LOG "GUESTS › LIST: DRAG TO CHANGE ROLE"): in Role grouping, press
     and hold a guest and drag them into another section — or hold, let go, and tap the section. `guest-role-drag.tsx`. */
  const roleDragOn = gview === 'list' && view === 'role' && !selectMode && !writesOff && !asking;
  const { bar: roleDragBar } = useGuestRoleDrag({
    on: roleDragOn,
    eventId,
    listRef,
    roster,
    offeredRoles,
    roleNames: roleNames ?? null,
    nameOf: guestNameForDrag,
  });
  /* 👁 What Enter would add, said before Enter — the SAME draft the add sends (`typedGuestPreview`). */
  const typedPreview = q && !writesOff ? typedGuestPreview(q, addPicks.side, picksForAdd(addPicks, allGroups, roleNames, offeredRoles)) : null;
  // 🧑‍🤝‍🧑 THE COUPLE'S PEOPLE (owner 2026-10-20: "search also searches the people connected to them. From People.") — the
  // SAME read the "Add from your people" sheet makes (`listPeopleYouCanInvite`), once, when the box is first used.
  const { listPeopleYouCanInvite, addGuestsFromPeople } = useGuestActions();
  const [people, setPeople] = useState<PersonHit[] | null>(null);
  const [takenPeople, setTakenPeople] = useState<ReadonlySet<string>>(() => new Set());
  const peopleAsked = useRef(false);
  const loadPeople = () => {
    if (peopleAsked.current || writesOff) return;
    peopleAsked.current = true;
    void hearAction(() => listPeopleYouCanInvite(eventId).then((r) => ({ ok: true as const, r })))
      .then((res) => {
        if (res.ok) setPeople(res.r.people.filter((p) => !p.alreadyHere));
        else peopleAsked.current = false;
      });
  };
  /** People not on this list whose name holds every typed word (as a word start) — at most three. */
  const peopleFor = (v: string): PersonHit[] => {
    const words = normalizeSearchText(v).split(' ').filter(Boolean);
    if (!people || words.length === 0) return [];
    return people
      .filter((p) => !takenPeople.has(p.key))
      .filter((p) => {
        const name = normalizeSearchText(p.name).split(' ');
        return words.every((w) => name.some((n) => n.startsWith(w)));
      })
      .slice(0, 3);
  };
  const peopleHits = q ? peopleFor(q) : [];
  const addPerson = (p: PersonHit) => {
    const sent = picksForAdd(addPicks, allGroups, roleNames, offeredRoles);
    guestAdds.enqueue({
      eventId,
      name: p.name,
      detail: sent.detail,
      run: async () => {
        const r = await addGuestsFromPeople(eventId, [{ key: p.key }], addPicks.side, {
          role: addPicks.role,
          groupCategory: addPicks.category,
          groupLabels: [...(sent.groupLabels ?? [])],
          plusOnes: addPicks.plus,
          refresh: false,
        });
        return r.ok
          ? { ok: true, guest: { guest_id: r.guestIds?.[0] ?? '', first_name: p.name, last_name: p.lastName, side: addPicks.side, role: addPicks.role } }
          : { ok: false, error: r.error };
      },
    });
    setTakenPeople((prev) => new Set([...prev, p.key]));
    if (fieldRef.current) fieldRef.current.value = '';
    if (timer.current) clearTimeout(timer.current);
    setQ('');
    fieldRef.current?.focus();
  };
  /* The field has the cursor — an EMPTY one then shows the other ways to add right above it (`emptyWays`). */
  const [fieldOn, setFieldOn] = useState(false);
  /* 📜 …and steps aside when the host scrolls the list (controller review of #8968, 10 Dec 2026: after an add the cursor
     stays in the box for the next name, so the card stayed up over the rows). Only the host's OWN gesture (wheel, a
     finger moving) puts it away — never a `scroll` event, which the search pin fires itself. The next focus or letter
     brings it back. */
  const [waysAway, setWaysAway] = useState(false);
  useEffect(() => {
    if (!fieldOn || q) {
      setWaysAway(false);
      return;
    }
    const away = (e: Event) => {
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest('[data-empty-ways],[data-thumb-row]')) return;
      setWaysAway(true);
    };
    window.addEventListener('wheel', away, { passive: true });
    window.addEventListener('touchmove', away, { passive: true });
    return () => {
      window.removeEventListener('wheel', away);
      window.removeEventListener('touchmove', away);
    };
  }, [fieldOn, q]);
  /* ➕ The box searches or adds (＋ by itself when nothing matches, or a tap on 🔍) — told by the row (`onMode`). */
  const [addMode, setAddMode] = useState<'search' | 'add'>('search');
  const [needsFor, setNeedsFor] = useState<{ q: string; text: string } | null>(null);
  const setNeeds = (text: string | null, line = '') => setNeedsFor(text ? { q: line.trim(), text } : null);
  const needs = needsFor && needsFor.q === q ? needsFor.text : null;
  const { addSingleGuest } = useGuestActions();
  const filterLabels = useMemo(() => [...groups.map((g) => g.label), ...tables.map((t) => t.label)], [groups, tables]);
  /** Queue the typed line; answers what stopped it ('' = added). */
  const addTyped = (v: string): string => {
    const key = normalizeSearchText(v);
    if (waiting.some((a) => normalizeSearchText(a.name) === key)) {
      setNeeds(`${v} is already added.`, v);
      return 'already';
    }
    const res = queueTypedGuest(eventId, v, addPicks.side, addSingleGuest, guestAdds, picksForAdd(addPicks, allGroups, roleNames, offeredRoles));
    if (!res.ok) {
      if (res.error) setNeeds(res.error, v);
      return res.error || 'empty';
    }
    if (fieldRef.current) fieldRef.current.value = '';
    if (timer.current) clearTimeout(timer.current);
    setQ('');
    setNeeds(null);
    fieldRef.current?.focus();
    // The new name's row is at the top of the List — bring it into view (the List may be scrolled down).
    requestAnimationFrame(() =>
      rootRef.current?.querySelector('[data-just-added="list"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    );
    return '';
  };
  /** One press adds the typed line, the same as Enter; a line the box cannot add alone (one name) opens the sheet. */
  const addTypedOrSheet = (v: string) => {
    if (addTyped(v) === NEEDS_BOTH_NAMES) openAddGuest(v);
  };
  /* 🪑 THE SEAT PLAN'S "SEAT A GUEST" ADDS THROUGH THIS BAR (owner 17 Dec 2026, `guest-add-door.tsx`): the same word bar
     and the same queued write, with these sticky picks — the picker asks first, then the guest takes the chair. A viewer
     who may not write gets no door. The names waiting are read through a ref, so a queued add never redraws the plan. */
  const waitingRef = useRef(waiting);
  waitingRef.current = waiting;
  const addDoor = useMemo<GuestAddDoor | null>(
    () =>
      writesOff
        ? null
        : {
            WordBar: (p) => (
              <AddWordChips
                eventId={eventId}
                hasSides={hasSides}
                offeredRoles={offeredRoles}
                roleNames={roleNames}
                groups={allGroups}
                picks={addPicks}
                setPicks={setPicks}
                line={p.line}
                setLine={p.setLine}
                needs={p.needs}
                onAdd={p.onAdd}
                onMadeGroup={(g) => setMadeGroups((prev) => (prev.some((m) => m.group_id === g.group_id) ? prev : [...prev, g]))}
                onDoneMaking={() => undefined}
              />
            ),
            add: (line) => {
              const key = normalizeSearchText(line);
              if (waitingRef.current.some((a) => normalizeSearchText(a.name) === key)) return { ok: false, error: `${line.trim()} is already added.` };
              return queueTypedGuest(eventId, line, addPicks.side, addSingleGuest, guestAdds, picksForAdd(addPicks, allGroups, roleNames, offeredRoles));
            },
          },
    [writesOff, eventId, hasSides, offeredRoles, roleNames, allGroups, addPicks, setPicks, addSingleGuest],
  );
  /* 🔎 ONE THUMB ROW (owner 2026-10-22): the field is the shared row's seat — "Search guests", glass, 44 px. Its
     behaviour is unchanged: the same input, the same one-Enter grammar. */
  /** 🪑 The List is on screen — Guests › List, or the plan's People step drawing it (seating, part 2a). */
  const listOn = gview === 'list' || seatingPeople;
  const field: ThumbField = {
    placeholder: 'Search guests',
    label: 'Search guests or add',
    /* R3 (owner 27 Nov): the box says its name, "Search guests" — no rotating "e.g. …" lines (no guideline copy). */
    tour: 'guests-add',
    inputRef: fieldRef,
    /* ✕ — the words are gone: the whole list AT ONCE, not after the search's wait (owner 2026-10-31). */
    onClear: () => {
      if (timer.current) clearTimeout(timer.current);
      setQ('');
    },
    /* ➕ SEARCH OR ADD — the List's field adds (the Map keeps its own ＋ Add guest: its field only finds a seat). A
       viewer who may not write gets a plain search. ＋ runs the SAME add as the typed "Add “…” as a guest" row. */
    onAdd: writesOff || gview !== 'list' ? undefined : addTypedOrSheet,
    query: q,
    matches: !noMatch,
    /* ▾ "Guest ▾" at its right end while adding (pick 2): the other ways to add (From your people · Import a file —
       `ADD_WAYS`) live inside it. The box is never dragged (owner 10 Dec 2026, ruling R1). */
    addKind:
      writesOff || gview !== 'list' ? undefined : (
        <AddKindPick word="Guest" options={addWays} onPick={(k) => void pickedAddWay(k)} dataAttr="data-guests-add-kind" />
      ),
    /* 🔤 THE WORD BAR (owner 10 Dec 2026, drawing `guests-add-box-2026-12-10`): while the box adds, the preview · Add and
       the word chips ride on it. Not for a viewer who may not write (no Add, no words to add with). */
    above:
      writesOff || gview !== 'list' || selectMode ? undefined : (
        <AddWordChips
          eventId={eventId}
          hasSides={hasSides}
          offeredRoles={offeredRoles}
          roleNames={roleNames}
          groups={allGroups}
          picks={addPicks}
          setPicks={setPicks}
          line={q}
          setLine={(next) => {
            if (fieldRef.current) fieldRef.current.value = next;
            if (timer.current) clearTimeout(timer.current);
            setQ(next);
          }}
          needs={needs}
          onAdd={addTypedOrSheet}
          onMadeGroup={(g) => setMadeGroups((prev) => (prev.some((m) => m.group_id === g.group_id) ? prev : [...prev, g]))}
          onDoneMaking={() => fieldRef.current?.focus({ preventScroll: true })}
        />
      ),
    onMode: setAddMode,
    input: {
      defaultValue: q,
      autoCorrect: 'off',
      enterKeyHint: 'go',
      'data-guests-search': '',
      onFocus: () => {
        loadPeople();
        setFieldOn(true);
        setWaysAway(false);
      },
      onBlur: () => setFieldOn(false),
      onInput: (e) => onType(e.currentTarget.value),
      onKeyDown: (e) => {
        if (e.key !== 'Enter') return;
        // A keyboard still composing a word (an IME, a phone's suggestion) owns this Enter — it finishes the word.
        if (e.nativeEvent.isComposing) return;
        e.preventDefault();
        const v = e.currentTarget.value.trim();
        if (timer.current) clearTimeout(timer.current);
        setQ(v);
        if (copy || !v) return;
        const hits = roster.filter((g) => rosterSearchMatches(v, g, facts));
        if (hits.length === 1) {
          const id = hits[0]!.guest_id;
          const row = rootRef.current?.querySelector<HTMLElement>(`[data-guest-id="${CSS.escape(id)}"] button`);
          openCard(id, row ?? e.currentTarget);
          return;
        }
        if (hits.length > 0) return;
        // 👁 A view-only viewer's Enter finds, never adds.
        if (writesOff) return;
        // In your People but not on this list → Enter adds the first one, with what People knows and the four picks.
        const known = peopleFor(v);
        if (known.length > 0) {
          addPerson(known[0]!);
          return;
        }
        if (typedLineIsAFilter(v, facts, filterLabels)) return;
        addTyped(v);
      },
    },
  };

  const setNamesakes = sidesForNamesakes(groups.map((g) => ({ groupId: g.group_id, label: g.label, teamSide: g.team_side })));
  const setOptions: PickOption[] = [
    // ✋ Set reply (owner 2026-10-21: "so we can manually accept them in case they just forgot to say yes").
    { key: 'reply:attending', label: guestStatusOption('attending'), group: 'Reply' },
    { key: 'reply:declined', label: guestStatusOption('declined'), group: 'Reply' },
    // 👥 Same name, say the side (owner 2026-10-21): two groups of one name each carry their side's word.
    ...groups.map((g) => ({ key: `group:${g.group_id}`, label: groupLabelWithSide(g.label, setNamesakes.get(g.group_id)), group: 'Group' })),
    { key: 'group:new', label: 'New group…', group: 'Group' },
    ...tables.map((t) => ({ key: `table:${t.tableId}`, label: t.label, group: 'Table' })),
    { key: 'table:none', label: 'Not seated', group: 'Table' },
    ...(hasSides
      ? (['bride', 'groom', 'both'] as GuestSide[]).map((s) => ({ key: `side:${s}`, label: SIDE_LABELS[s], group: 'Side' }))
      : []),
    // 📸 Their camera, for everyone selected — only while the event's Papic is on (owner 2026-10-23).
    ...(live.papic === 'on' && !writesOff ? PAPIC_SET_OPTIONS : []),
  ];
  const selectedIds = [...selected];
  const invitable = selectedIds
    .map((id) => byId.get(id))
    .filter((g): g is GuestRow => Boolean(g) && isToInvite(g!));
  const removable = selectedIds.filter((id) => {
    const g = byId.get(id);
    return g && g.role !== 'bride' && g.role !== 'groom';
  });
  // 🪑 Every one selected is a +1 with no name yet → the red button is "Release N seats" (no warning, one Undo).
  const releasable = selectedIds.filter((id) => {
    const g = byId.get(id);
    return Boolean(g) && plusOneHasNoName(g!);
  });
  const releaseAll = releasable.length > 0 && releasable.length === selectedIds.length;

  /* ☑ SELECT, at the thumb with the search (F): hidden while selecting (the bar's Done leaves it), for a viewer who may
     not write, and while seating in the list (the plan's table bar is there). */
  const selectRound =
    gview === 'list' && !writesOff && !asking && !seatingPeople ? (
      <ActionButton
        tone="neutral"
        iconOnly
        filled={selectMode}
        icon={SquareCheck}
        label="Select"
        name={selectMode ? 'Stop selecting' : undefined}
        aria-pressed={selectMode}
        onClick={() => (selectMode ? leaveSelect() : setSelectMode(true))}
        data-testid="guests-select"
      />
    ) : null;
  let thumb: ReactNode = null;
  if (gview === 'list' && selectMode) {
    thumb = (
      <div className={styles.thumb} data-fit-row="" data-thumb="select">
        {sendsInvites ? <ActionButton
          tone="brand"
          main
          icon={Mail}
          label={selected.size === 0 ? 'Invite' : `Invite ${selected.size}`}
          name={selected.size === 0 ? 'Invite — nobody selected still needs an invitation' : undefined}
          className={styles.grow}
          waiting={selected.size === 0}
          onClick={() => {
            // Invite N is the ONE run (`/guests/send`), with only the selected
            // who still need theirs — never the couple, never the already sent.
            if (invitable.length === 0) {
              toast.info('Nobody selected still needs an invitation');
              return;
            }
            router.push(sendRunHref(eventId, invitable.map((g) => g.guest_id)));
          }}
          data-testid="bulk-invite"
        /> : null}
        <span className={styles.acts} data-fit-acts="">
          <span data-pick="" data-bulk-set="" className={styles.pickIcon}>
            <Tag aria-hidden strokeWidth={1.9} />
            <PickMenu
              label="Set for the selected"
              value={null}
              buttonText="Set…"
              options={setOptions}
              onPick={(k) => {
                if (selected.size === 0) return;
                if (k === 'group:new') return setNewGroup(true);
                if (k === 'reply:attending' || k === 'reply:declined') return void setReplies(selectedIds, k.slice(6) as 'attending' | 'declined');
                if (k.startsWith('papic:')) return setPapicSheet(k.slice(6) as GuestCamera);
                const [field, ...rest] = k.split(':');
                const value = rest.join(':');
                void applyBulk(field === 'group' ? 'group_id' : (field as 'table' | 'side'), value);
              }}
            />
          </span>
          {releaseAll ? (
            <ActionButton
              tone="danger"
              icon={Armchair}
              label={`Release ${formatCount(releasable.length)} seat${releasable.length === 1 ? '' : 's'}`}
              waiting={removing}
              onClick={() => releaseSeats(releasable, leaveSelect)}
              data-testid="bulk-release"
            />
          ) : (
            <ActionButton
              tone="danger"
              icon={X}
              label={`Remove ${removable.length}`}
              waiting={removable.length === 0}
              onClick={() => {
                setRemoveError(null);
                setToRemove(removable);
              }}
              data-testid="bulk-remove"
            />
          )}
          <ActionButton tone="neutral" icon={SquareCheck} label="Done" onClick={leaveSelect} data-testid="bulk-done" />
        </span>
      </div>
    );
  } else if (listOn) {
    /* ⇕ · Search guests · ≡ (owner 2026-10-22, question 1 "fold ☑ Select into ≡"; 2026-10-25 "remove the +"): the
       field is the add — Enter adds at once — and ≡ holds Sort, Select and the other ways in. */
    thumb = (
      <ThumbRow
        name="guests"
        field={field}
        /* 📐 F (owner 12 Dec 2026; drawing PR #9007 frame 1): ☑ · Search guests · Show & sort at the thumb — row 1 is the
           page only (Guests | Plan · ⚙). From 1024 this same row stands in row 1 (`thumbOnTop`), as the desktop frame
           draws it. ☑ Select: the same select mode and bulk bar; the round fills while selecting (the bar's Done leaves). */
        left={selectRound ? [{ node: selectRound }] : []}
        right={[{ node: filterSheet }]}
      />
    );
  } else if (gview === 'map') {
    /* ＋ THE MAP'S MAIN VERB (R4 slice 1, prototype v12): Add guest — the shipped add sheet; the List keeps its own seats
       (the field is its add). A viewer who may not write gets no ＋. */
    thumb = (
      <ThumbRow
        name="guests-map"
        field={field}
        right={[arrangeMenu]}
        action={writesOff ? null : { icon: Plus, label: 'Add guest', onClick: () => openAddGuest(''), testId: 'map-add-guest' }}
      />
    );
  }

  /* 🖥 FROM 1024 THE SEARCH AND SHOW & SORT SIT IN THE TOP ROW (owner 1 Dec 2026, simpler event dashboard, the Guests
     desktop frame: "Search and Show & sort sit in the top row, since there is room"). The SAME thumb row — one field, one
     ≡ — drawn in the first row instead of at the thumb, on the List only (Select keeps its bar at the thumb; Seats, March
     and the Map keep theirs). The phone is unchanged. Before the page knows its width (the server's render) the thumb's
     seat is held hidden from 1024 (`data-desk-top`), so a desk never sees it jump from the bottom.
     🔒 guests/the-top-row-is-guests-and-seats.test.ts */
  const thumbOnTop = isDesk && gview === 'list' && !selectMode;
  const thumbSeat = (
    <div ref={thumbRef} style={{ display: 'flex', flex: 1, minWidth: 0 }}>
      {thumb}
    </div>
  );
  /** What rises from the List's EMPTY field — the other ways in — beside the field, wherever it sits. While the box adds,
      what rides on it is the word bar (`field.above`). */
  const listOverlays = (
    <>
      {/* ➕ THE EMPTY FIELD STILL OFFERS EVERY WAY IN (owner 18–19 Nov: no ＋ Add beside the field): while the List's
          search has the cursor and holds nothing, the other ways (`ADD_WAYS` — From your people · Import a file)
          stand right above it; the first letter hands over to the typed results, which carry the same rows. A press
          here never takes the cursor (`holdFocus`), so the box does not vanish under the finger. It goes on blur and
          when the host scrolls (`waysAway`). */}
      {fieldOn && !waysAway && !q && gview === 'list' && !selectMode && !writesOff ? (
        <div className={styles.emptyWays} data-empty-ways="" onPointerDown={holdFocus} onMouseDown={holdFocus}>
          <TypedWays eventId={eventId} label="Type a name to add, or" />
        </div>
      ) : null}
    </>
  );

  /** 🏷 The role word on a row's second line ("Best man"), or null: a plain guest has none, and under a role heading
      that already says it ("Principal sponsors" for a principal sponsor) it is not said twice. */
  const roleWordOn = (g: GuestRow, heading: string | null): string | null => {
    const r = mostImportantRole([g.role, ...(g.extra_roles ?? [])]);
    if (!r || r === 'guest') return null;
    const word = guestRoleLabel(r, roleNames);
    if (!heading) return word;
    // "Groomsmen" ↔ "Groomsman", "Principal sponsors" ↔ "Principal sponsor": the heading's plural is the role's word.
    const stem = (t: string) => normalizeSearchText(t).replace(/men$/u, 'man').replace(/(es|s)$/u, '');
    return stem(heading) === stem(word) ? null : word;
  };

  /* ═══ the list ═══ */
  /* 📥 Asking to join, in place (slice 11): the shipped Requests rows (Accept · Decline · Link, each with Undo), under a
     slim head that names them and goes back to everyone. */
  /* The rows just decided stay here, above the body (requests-decided.tsx) — so they outlive it: accept the last one and
     the body goes, the decided row stays. No body = the page measured nobody waiting. */
  const askingList = asking && requestsInPlace ? (
    <div data-guests-asking="" className={styles.rise}>
      <div className="flex min-h-11 items-center gap-2 px-1 pb-2">
        <span className="min-w-0 flex-1 text-sm font-medium text-ink">
          Asking to join · <Count value={requests} id="gs-asking" />
        </span>
        <ActionButton tone="neutral" icon={X} label="Everyone" onClick={closeAsking} data-guests-asking-close="" />
      </div>
      <RequestsJustDecided />
      {requestsBody ?? (
        <p className="px-1 py-4 text-sm text-ink/60" data-requests-none="">
          Nobody is waiting. When someone without a key asks to join, they appear here.
        </p>
      )}
    </div>
  ) : null;
  const list = askingList ?? (
    <div ref={listRef} data-guest-rows="">
      {/* 👤 Requests to join are card ① of the summary carousel now (owner 2026-10-27) — no strip here. */}
      {titlesWaiting.length > 0 && !writesOff ? (
        <TitlesWaiting eventId={eventId} people={titlesWaiting} classes={{ row: `${styles.row} ${styles.rise}`, t: styles.t ?? '', s: styles.s ?? '', acts: styles.acts ?? '' }} />
      ) : null}
      {/* ⚡ The names just typed — here the moment Enter is pressed, until the re-read list draws their real rows. */}
      {writesOff ? null : <JustAdded eventId={eventId} variant="list" classes={{ row: styles.row ?? '', t: styles.t ?? '', s: styles.s ?? '', acts: styles.acts ?? '' }} />}
      {empty && !q ? <Handed>{empty}</Handed> : null}
      {needsYouOn ? (
        <GuestsNeedsYou
          toInvite={finished ? [] : needToInvite.map(needRow)}
          noReply={finished ? [] : needNoReply.map(needRow)}
          asking={requests > 0 ? { count: requests, href: `/dashboard/${eventId}/guests/claims`, onOpen: requestsInPlace ? openAsking : null } : null}
          sendAction={sendDoor}
          nudgeHref={writesOff || listLocked ? null : sendRunHref(eventId, needNoReply.map((g) => g.guest_id))}
          onSeeAll={pickReply}
          onOpen={openCard}
        />
      ) : null}
      {/* ➕ SEARCH IS THE ADD (owner 2026-10-25): while the box holds words and the list has hits, the FIRST result adds
          what was typed — the same `addTyped` as Enter, for anyone who does not know Enter — and under it the other ways
          in. Marked as the first result, so the search pin (lib/search-pin.ts) shows it with the hits under it. With no
          hit, the block below is the add and carries the same ways. 🔒 search-or-add.test.ts */}
      {q && !noMatch && !writesOff && addMode === 'search' ? (
        <div className={styles.typedAdd} data-typed-add="" data-search-result="">
          <SearchAddRow query={q} as="a guest" onAdd={addTypedOrSheet} preview={typedPreview} />
          <TypedWays eventId={eventId} />
        </div>
      ) : null}
      {/* 🔎 "2 FOUND" (Guests redesign § 2, "one tap, searching"): how many guests the words found, in the headings' own
          words, above them — counted off the very rows drawn below (`visible`), never a second count. */}
      {q && !noMatch ? (
        <div className={`${styles.lab} ${styles.found}`} data-search-found="" aria-live="polite">
          <Count value={visible.length} id="gs-found" /> found
        </div>
      ) : null}
      {/* 🪑 "No seat yet" with nobody in it: said, never a blank page (all seated by "Seat everyone for me" left the list
          empty with no word, 1 Jan 2027). */}
      {replyFilter === 'noseat' && !q && !empty && visible.length === 0 ? (
        <p className={styles.empty} data-everyone-seated="">
          {shownStats.yes > 0 ? 'Everyone who is coming has a seat.' : 'Nobody has said yes yet.'}
        </p>
      ) : null}
      {(empty && !q ? [] : sections).map((sec) => {
        const opened = isOpen(sec.key);
        const allSel = sec.guests.length > 0 && sec.guests.every((g) => selected.has(g.guest_id));
        const headId = `gs-sec-${sec.key.replace(/[^a-zA-Z0-9]/g, '-')}`;
        return (
          <section
            key={sec.key}
            id={headId}
            className={`${styles.sec} ${styles.accSec} ${styles.rise} ${opened ? styles.open : ''}`}
            data-guest-section={sec.key}
            data-open={opened ? 'true' : 'false'}
          >
            {/* 🪗 The foldable header's one mark (owner 2026-10-27, "FOLDABLE HEADERS ARE MARKED BY THE ICON CHIP"): the
                shared `.sn-acc-head` — chip grey closed, terracotta open, one divider under it, no band. */}
            <div className={`${styles.barWrap} sn-acc-head`} data-open={opened ? '' : undefined}>
              {selectMode ? (
                <button
                  type="button"
                  className={`${styles.ico} ${allSel ? styles.picked : ''}`}
                  aria-pressed={allSel}
                  aria-label={`${allSel ? 'Unselect' : 'Select'} everyone in ${sec.label}`}
                  onClick={() => toggleSection(sec.guests.map((g) => g.guest_id))}
                  data-select-section=""
                >
                  {allSel ? <Check aria-hidden strokeWidth={2.2} /> : null}
                </button>
              ) : null}
              {renaming === sec.key ? null : (
              <button
                type="button"
                className={styles.bar}
                aria-expanded={opened}
                onClick={(e) => tapSection(sec.key, e.currentTarget.closest('section'))}
                data-section-head=""
              >
                {/* 🏷 Headings are text only (Guests redesign §1, 20 Nov: the grey circle icon per heading is gone). */}
                <span className={styles.lab}>{sec.label}</span>
                {/* "BRIDE & GROOM  2" — a plain count after the label, no dot (drawing v4 § 1). */}
                <span className={styles.n}>
                  <Count value={sec.ofEighteen ?? sec.guests.length} id={`gs-n-${sec.key}`} />
                  {sec.ofEighteen !== undefined && sec.ofEighteen <= EIGHTEEN ? ` of ${formatCount(EIGHTEEN)}` : null}
                </span>
                {selectMode ? (
                  <span className={styles.note}>
                    {allSel ? 'all selected' : 'tap ○ to select all'}
                  </span>
                ) : null}
                <ChevronDown className={styles.chev} style={selectMode ? { marginLeft: 0, flex: '0 0 auto' } : { flex: '0 0 auto' }} aria-hidden strokeWidth={1.9} width={18} height={18} />
              </button>
              )}
              {/* ✎ Rename on the row itself — only where one word renames this header (`sectionHeadDoors`), and only on the
                  header that is PICKED — opened, its chip lit (owner 2026-11-01, verbatim: "Edit icon only shows when the
                  group is picked and highlighted"); never a pencil on every header at rest. A real button while shown, so
                  the keyboard and a screen reader reach it. 🔒 a-header-pencil-shows-only-when-picked.test.ts */}
              {selectMode || writesOff || !((opened && (narrowing !== null || pickedHeads.has(sec.key))) || renaming === sec.key) ? null : (
                <SectionRenameInPlace
                  eventId={eventId}
                  section={{ key: sec.key, label: sec.label }}
                  groups={allGroups}
                  roleSetKey={roleSetKey}
                  roleNames={roleNames}
                  editing={renaming === sec.key}
                  onEdit={() => setRenaming(sec.key)}
                  onDone={() => setRenaming(null)}
                  onRenamed={(next) => {
                    setRenaming(null);
                    setOpen((prev) => (prev.has(sec.key) ? new Set([...prev, next]) : prev));
                  }}
                />
              )}
            </div>
            <div className={styles.fold}>
              <div>
                {sec.guests.length === 0 ? (
                  <p className={styles.empty}>Nobody here yet.</p>
                ) : (
                  (drawnRows.get(sec.key) ?? []).map((g, i, drawn) => {
                    const pw = plusWords.get(g.guest_id) ?? null;
                    /* 👥 Role view: a +1 drawn away from their guest says whose guest they are, with ↗ back to them — in
                       "Guests of [Role]" on the name line, under their own role on the meta line (the prototype's rows). */
                    const away = view === 'role' && !sec.celebrants && pw && !sec.guests.some((x) => x.guest_id === pw.hostId);
                    const hostLink: HostLink | null = away && pw
                      ? { hostId: pw.hostId, hostName: pw.card.hostName, where: sec.guestsOf ? 'name' : 'meta', shown: visibleIds.has(pw.hostId) }
                      : null;
                    const kids = view === 'role' ? broughtBy.get(g.guest_id) : undefined;
                    return (
                    <GuestRowLine
                      key={g.guest_id}
                      g={g}
                      finished={finished}
                      plusWords={pw}
                      hostLink={hostLink}
                      onJump={(id) => jumpTo([{ id }])}
                      jumpKids={kids?.length ? () => jumpTo(kids.map((id) => ({ id, jumpRow: jumpRowIds.has(id) }))) : null}
                      standIn={standIns.get(g.guest_id) ?? null}
                      standingInFor={standingIn.get(g.guest_id) ?? null}
                      seatsOnList={seatRows.get(g.guest_id) ?? 0}
                      joined={!hostLink && joinedToTheRowAbove(g, drawn[i - 1])}
                      selectMode={selectMode}
                      picked={selected.has(g.guest_id)}
                      face={faceByGuest[g.guest_id]}
                      // 🧍 The two sit in ONE seat — the proxy’s (the role’s seat moved to them).
                      table={tableByGuest[g.guest_id] ?? null}
                      inviteTag={inviteTagByGuest[g.guest_id] ?? null}
                      notCounted={notCountedByGuest[g.guest_id] ?? null}
                      // 📤 No Share on the row (Guests redesign pick 3): its swipe is Remove, or Release seat.
                      verbs={writesOff ? [] : rowVerbsFor(g, { shareable: false })}
                      roleWord={sec.celebrants || pw ? null : roleWordOn(g, view === 'role' ? sec.label : null)}
                      onTable={tables.length > 0 ? openSeatAt : undefined}
                      onOpen={openCard}
                      onToggle={() => toggleOne(g.guest_id)}
                      onRemove={() => {
                        setRemoveError(null);
                        setToRemove([g.guest_id]);
                      }}
                      onRelease={() => releaseSeats([g.guest_id])}
                    />
                    );
                  })
                )}
                {/* 🔗 "Guests of [Role]": the +1s who hold a role of their own — listed so the group reads whole, counted
                    in their own role (never in this heading's "· N", never selected). */}
                {sec.jumps && (drawnRows.get(sec.key)?.length ?? 0) > 0
                  ? sec.jumps.map((g) => (
                      <GuestJumpRow
                        key={`jump-${g.guest_id}`}
                        g={g}
                        plusWords={plusWords.get(g.guest_id) ?? null}
                        roleWord={guestRoleLabel(mostImportantRole([g.role, ...(g.extra_roles ?? [])]), roleNames)}
                        countedIn={countedIn(g.guest_id)}
                        face={faceByGuest[g.guest_id]}
                        onJump={() => jumpTo([{ id: g.guest_id }])}
                      />
                    ))
                  : null}
              </div>
            </div>
          </section>
        );
      })}
      {/* 🔤 NOBODY MATCHES (owner 10 Dec 2026: *"too many words"*): no box of words — the honest "0 of 5 shown" line says
          it, and the add rides on the box as the word bar (`field.above`). Only "From your People" stays here, its rows
          one tap each. Marked as what a search with no result shows (`lib/search-pin.ts`), its foot above the word bar. */}
      {noMatch && !writesOff ? (
        <div className={styles.nomatch} data-no-match="" data-search-none="">
          <PeopleHits hits={peopleHits} onAdd={addPerson} />
        </div>
      ) : null}
      {/* Half a screen after the list, so the last guest reaches the middle (owner 2026-09-21). */}
      <div aria-hidden style={{ height: '50dvh' }} data-roster-runout="" />
    </div>
  );

  const tree = useMemo(() => mapTree(visible, arrange, facts), [visible, arrange, facts]);

  /* ⇅ THE LENS SEATS AND MARCH READ (`guests-lens.tsx`): the view on screen, the row's seat, the shared filter, and the
     two questions they cannot answer alone — does a guest pass Show, and whom do these words find — answered off THIS
     list with the shipped rules (`replyFilterMatches`, `rosterSearchMatches`). */
  const [thumbSlot, setThumbSlot] = useState<HTMLElement | null>(null);
  const lens = useMemo<GuestsLens>(
    () => ({
      view: gview,
      slot: thumbSlot,
      ThumbRow,
      filter,
      setFilter,
      hasSides,
      shows: (id) => {
        const g = rosterById.get(id);
        return !g || replyFilterMatches(g, filter.show, seatLook);
      },
      find: (words) => {
        const w = words.trim();
        return new Set(w ? roster.filter((g) => rosterSearchMatches(w, g, facts)).map((g) => g.guest_id) : []);
      },
      registerSeats,
      leaveSeats: () => openGuestsRef.current(),
      showUnseated: () => showUnseatedRef.current(),
      seatAt,
      clearSeatAt,
      reportPeople: setSeatPeople,
      toolsSlot,
      countsSlot,
      reportWalks: setWalkCount,
      ...(writesOff
        ? {}
        : {
            HeadToolbar: SectionHeadToolbar,
            sectionWords: (key: string) =>
              isRenamableSection(key) ? { current: sectionName(key, roleNames) ?? '', usual: sectionUsualHeading(key, roleNames) } : null,
            renameSection: async (key: string, text: string) => {
              const res = await hearAction(() => renameSection(eventId, key, text));
              if (!res.ok) return plainRefusal('reason' in res ? res.reason : res.error, 'The new name was not saved — nothing was changed.');
              setRoleNames(res.names);
              return null;
            },
          }),
    }),
    [gview, thumbSlot, toolsSlot, countsSlot, registerSeats, filter, hasSides, rosterById, roster, facts, writesOff, roleNames, setRoleNames, eventId, seatAt, clearSeatAt, seatLook],
  );

  return (
    <GuestListHasSidesContext.Provider value={hasSides}>
      {toastNode}
      {roleDragBar}
      <div
        ref={rootRef}
        className={styles.screen}
        data-settled={settled ? 'true' : 'false'}
        data-guests-screen={gview}
        data-guests-full={fullView ? '' : undefined}
        data-seat-mode={gview === 'seats' ? seatMode : undefined}
        data-guests-copy={copy ? copy.freshness : undefined}
        // 🪟 Seats while editing: the alerts question WAITS until Done (owner approved 3 Dec 2026) — never over the plan.
        data-floating-ask-wait={editingSeats ? '' : undefined}
      >
        {/* 📌 The holder keeps the block's height in the flow while the block itself is pinned (fixed) — pinning moves
            nothing under it (`--gs-stick-h`, measured off the block). */}
        {/* ✍️ `data-part-edit-free`: while somebody else edits Guests, this row stays pressable (view, ⓘ, ⚙) — only the
            list under it goes read-only (`read-only-around.ts`). */}
        <div ref={holdRef} className={styles.stickHold} data-guests-stick-hold="" data-part-edit-free="">
        {/* 🔔 `data-peek-toast-under`: a toast lands UNDER this row (and the shell's bar above it), never on its controls. */}
        <div ref={stickRef} className={`${styles.stick} ${styles.pinned}`} data-guests-stick="" data-has-gear={setup ? '' : undefined} data-peek-toast-under="">
          {/* 📌 THE ONE TOP ROW, PINNED ON EVERY VIEW (owner 2026-10-30, iPhone app: *"The menu does not work properly"* —
              Seats › List wore the old segmented `Guests | Seats ▾ | March` while Seats › 2D wore the slim row; and
              *"Seat ls should be pinned on top row and on map and 3d"* → *"Like this one"*, Guests › List's pinned row).
              ONE row on Guests › List · Map, Seats › List · 2D · 3D and March: `[Page · View ▾]` (every view) · the
              view's counts (the List's and Map's ✓ ✕ ? doors; Seats' seated · unseated · tables, portalled in by the
              plan — `lens.countsSlot`) · the view's own rounds (Seats: Edit · ⋯ — `lens.toolsSlot`) · the ⚙. It is the
              menu's first row (the ⚙'s spot) and the block pins under the bar from the start, on every view.
              🔒 lib/guests-top-row-and-full-screen.test.ts · lib/the-pinned-row-is-one-row.test.ts */}
          <div ref={topRowRef} className={styles.topRow} data-first-row="" data-guests-top-row="">
            <PinnedSummary
              menu={pinMenu}
              countsRef={setCountsSlot}
              doors={
                measured && gview === 'map'
                  ? [
                      pinDoor('attending', shownStats.yes, 'gs-pin-yes', guestStatusOption('attending'), Check),
                      pinDoor('declined', shownStats.no, 'gs-pin-no', guestStatusOption('declined'), X),
                      pinDoor('none', shownStats.none, 'gs-pin-none', guestStatusOption('none'), CircleHelp),
                    ]
                  : []
              }
            />
            {/* 🖥 The List's search and Show & sort, in the top row from 1024 (`thumbOnTop`, the desktop frame). */}
            {thumbOnTop ? (
              <div className={styles.topThumb} data-guests-top-thumb="">
                {thumbSeat}
                {listOverlays}
              </div>
            ) : null}
            {/* 📐 F: the Plan draws its own ⚙ here (`lens.toolsSlot`); ☑ Select and Show & sort moved to the thumb row. */}
            <span ref={setToolsSlot} className="flex shrink-0 items-center gap-1.5 empty:hidden" data-guests-view-rounds="" />
            {/* ⓘ The page's help moved into ⚙ (item 5: "ⓘ is dropped; its text goes into ⚙") — kept in the row only for a
                viewer who has no ⚙, so the guide is never out of reach. */}
            {props.info && !setup && !selectMode && !editingSeats ? <span className="flex shrink-0" data-guests-info="">{props.info}</span> : null}
            {/* ⚙ SETTINGS ONLY (F): on Guests it is the Guests settings; on the Plan the plan draws its own ⚙ into the
                view's rounds (`lens.toolsSlot`), so this one steps aside there. March left it for Show & sort's "Show as". */}
            {setup && !editingSeats && !onPlan ? (
              <MenuSettingsButton menu="guests" open={settingsOpen} onOpenChange={openSettings} tour="guests-setup">
                {props.info ? (
                  <div className="flex min-h-11 items-center justify-between gap-3 px-4" data-guests-info="">
                    <span className="text-sn-base text-ink">Help with this page</span>
                    {props.info}
                  </div>
                ) : null}
                <PickWhoContext.Provider value={writesOff ? null : pickWho}>{setup}</PickWhoContext.Provider>
              </MenuSettingsButton>
            ) : null}
          </div>
          {/* 🗺 "SHOWN AS MAP ✕" (controller, 12 Dec 2026, on F): the March chip's twin, so every look that is not the List
              says how to get back. The Map is full screen and folds the summary away, so its chip stands here, under
              row 1 in the pinned block, where it stays over the map. Words only, no number — no read to wait for. */}
          {gview === 'map' ? (
            <p className={`${styles.sumWords} ${styles.shownAsPinned}`} data-guests-shown-as="map">
              <button type="button" className={styles.sumDoor} aria-pressed onClick={() => pickView('list')} data-guests-shown-as-clear="">
                Shown as {GUESTS_VIEW_LABEL.map}
                <X aria-hidden strokeWidth={2.2} className={styles.reqChev} />
                <span className="sr-only">, back to the list</span>
              </button>
            </p>
          ) : null}
          {/* 📋 The copy line — in the flow, under the selector, never over anything (guest-copy-mark.tsx). */}
          <GuestListStatus copy={copy} fresh={props.measured} />
          {/* 📱 Floats itself (the one floating card, `notices.tsx` › FloatingAsk) — placed here only because this row is on every view. */}
          {replyAsk && measured ? <ReplyPushAsk replied={stats.yes + stats.no} /> : null}
        </div>
        </div>

        {/* 🔔 THIS PAGE'S TOP SLOT, under the pinned row — never above it, where the fixed row hid the question and
            left "Yes · Not now" orphaned over an empty gap (owner's phone, 2 Dec 2026). The layout's slot stands down
            on Guests (`event-notice-top.tsx`). */}
        {/* Not over the full-screen plan: it starts right under the top bar, and a line above it pushed its foot, with
            what a tapped seat says, off the screen. The line waits on the list and on Home. */}
        {fullView ? null : (
          <div data-guests-notice-top="">
            <NoticeSlot place="top" className="mb-3" />
          </div>
        )}
        {/* ✍️ THE EDITING BAR'S SEAT, under the pinned row too ("Claire is editing Guests." · Take over) — the gate drew
            it above this screen, where the fixed row covered it and the holder left the gap (owner's phone, 6 Dec 2026).
            Free, so Take over stays pressable while the list is read-only. */}
        <div data-part-edit-bar-slot="" data-part-edit-free="" />
        {measured && gview !== 'seats' ? (
          <>
            <div className={`${styles.summary} ${styles.rise}`} ref={stripRef} data-roster-counts="" data-tour="guests-counts">
              {/* 👣 "SHOWN AS MARCH ✕" (F frame 3): the same headline over the shipped March, and a ringed chip whose ✕
                  goes back to the List — March's way back without opening ⚙ or the sheet. */}
              {gview === 'march' ? (
                <p className={styles.sumWords} data-guests-shown-as="march">
                  <button type="button" className={styles.sumDoor} aria-pressed onClick={() => pickView('list')} data-guests-shown-as-clear="">
                    Shown as {GUESTS_VIEW_LABEL.march}
                    <X aria-hidden strokeWidth={2.2} className={styles.reqChev} />
                    <span className="sr-only">, back to the list</span>
                  </button>
                </p>
              ) : null}
              {summary}
              {/* What a search or a door is showing — "N of M shown · × Clear" — only while one is on. */}
              {q || filtered ? (
                <p className={`${styles.counts} ${styles.mute} ${styles.shownLine}`} data-roster-shown="">
                  <span>
                    <Count value={shown} id="gs-shown" /> of {formatCount(shownStats.total)} shown
                  </span>
                  {filtered ? (
                    <button
                      type="button"
                      className={styles.countsDoor}
                      onClick={() => {
                        setReplyFilter(null);
                        setPlusFilter(null);
                        setPaxPick(null);
                      }}
                      data-roster-clear-filter=""
                    >
                      × Clear
                    </button>
                  ) : null}
                </p>
              ) : null}
            </div>
            {/* 📏 A read beside the list that did not happen is SAID, here, in the strip's own words — never drawn
                as "no groups" / "nobody seated". Only under a list that WAS read: a refused list has its own
                words below and says them once. The link is the list's own Try again — a real round trip. */}
            {notLoaded ? (
              <p role="status" className={`${styles.counts} ${styles.mute}`} data-roster-not-loaded="">
                <span>{notLoaded}</span>
                <a href={`/dashboard/${eventId}/guests`} className={styles.countsDoor}>
                  Try again
                </a>
              </p>
            ) : null}
          </>
        ) : null}

        {/* 🗂 R4: Seats and March — the shipped makers, whole. Mounted when first opened, then KEPT (hidden) — a switch
            back finds them as they were, nothing re-read. ⇅ R4 slice 1: they read the lens (the shared Show, the shared
            search's matches) and draw THE thumb row into this screen's own seat (`thumbSlot`). */}
        <GuestsLensContext.Provider value={lens}>
          <GuestAddDoorContext.Provider value={addDoor}>
          {GUESTS_MAKER_VIEWS.map((v) =>
            seenViews.has(v) && props.bodies?.[v] ? (
              <div
                key={v}
                data-guests-view-body={v}
                className={fullView && gview === v ? `min-w-0 ${styles.fullSurface}` : rowView && gview === v ? `min-w-0 ${styles.rowSurface}` : 'min-w-0'}
                data-guests-full-surface={fullView && gview === v ? '' : undefined}
                data-guests-row-surface={rowView && gview === v ? '' : undefined}
                hidden={gview !== v}
              >
                {props.bodies[v]}
              </div>
            ) : null,
          )}
          </GuestAddDoorContext.Provider>
        </GuestsLensContext.Provider>
        {/* 🪑 THE PLAN'S PEOPLE STEP DRAWS THIS LIST (seat plan part 2a): the same rows, inside the plan's live seating. */}
        {seatingPeople && seatPeople ? createPortal(<SeatingRowsContext.Provider value={seatPeople.rows}>{list}</SeatingRowsContext.Provider>, seatPeople.slot) : null}
        {makerView ? null : gview === 'map' ? (
          <div className={styles.fullSurface} data-guests-full-surface="">
            <GuestMapCanvas
              rootLabel={rootLabel}
              tree={tree}
              isToInvite={isToInvite}
              plusWords={plusWords}
              onOpen={(id, el) => setPeek({ id, el })}
              fitKey={`${arrange}|${q}`}
            />
          </div>
        ) : (
          list
        )}

        <div
            // The ONE shared glass row (BUTTON_RULE rule 7, `.sn-glass-row` in
            // globals.css, builder GR): the row tints and blurs what scrolls behind.
            // ONE THUMB ROW (owner 2026-10-22): no band under the List / Map row — each control is its own glass. The
            // Select mode's pills keep the shared glass row until they are drawn as glass pills of their own.
            className={selectMode && gview === 'list' ? `${styles.lower} sn-glass-row` : styles.lower}
            data-on={barOn ? 'true' : 'false'}
            data-guests-thumb=""
            data-desk-top={gview === 'list' && !selectMode ? '' : undefined}
            data-last-seen-hold={selectMode ? '' : undefined}
          >
            {makerView ? (
              /* 🗂 Seats · March draw their ThumbRow HERE (a portal, `guests-lens.tsx`) — the same seat, glass and slide as
                 the List's; whatever rises above it (a seat's "Pick a guest" bar, a toast) stacks over it. */
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {/* 🪑 SEATING IN THE GUESTS LIST (spec #8979): the List's own search and Show & sort, above the plan's dark
                    table bar (drawn into the slot below). */}
                {seatingPeople ? thumbSeat : null}
                <div ref={setThumbSlot} data-guests-thumb-slot={gview} className="pointer-events-none flex min-w-0 flex-col gap-2 [&>*]:pointer-events-auto" />
              </div>
            ) : thumbOnTop ? null : (
              thumbSeat
            )}
            {thumbOnTop ? null : listOverlays}
            {/* 👁 The Map's peek rises just above the thumb row, in the toolbar's seat (slice 6d). */}
            {peek && gview === 'map' && byId.get(peek.id) ? (
              <div className={styles.peekSeat} data-guests-peek-seat="">
                {(() => {
                  const g = byId.get(peek.id)!;
                  return (
                    <GuestPeek
                      name={plusWords.get(g.guest_id)?.name ?? displayPersonName(guestNameAsGiven(g) ?? guestDisplayName(g))}
                      initials={guestInitials(g)}
                      photo={faceByGuest[g.guest_id] ?? null}
                      line={[
                        guestRoleLabel(g.role, roleNames),
                        groupsByGuest[g.guest_id]?.[0] ?? null,
                        tableByGuest[g.guest_id] ?? (tables.length ? 'No seat yet' : null),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      onOpen={() => {
                        setPeek(null);
                        openCard(g.guest_id, peek.el);
                      }}
                      onClose={() => setPeek(null)}
                    />
                  );
                })()}
              </div>
            ) : null}
          </div>

        <DeleteGuestSheet
          open={toRemove !== null}
          names={removeNames}
          busy={removing}
          error={removeError}
          onClose={() => setToRemove(null)}
          onConfirm={async () => {
            const ids = toRemove ?? [];
            const who = ids.length === 1 ? removeNames[0] || 'that guest' : `${formatCount(ids.length)} guests`;
            const refused = await remove(
              ids,
              () => {
                setToRemove(null);
                if (selectMode) leaveSelect();
              },
              who,
            );
            setRemoveError(refused);
          }}
        />
        {papicSheet ? (
          <GuestPapicBulkSheet
            eventId={eventId}
            ids={selectedIds}
            names={selectedIds.map((id) => byId.get(id)).filter((g): g is GuestRow => Boolean(g)).map((g) => plusWords.get(g.guest_id)?.name ?? displayPersonName(guestNameAsGiven(g) ?? guestDisplayName(g)))}
            start={papicSheet}
            onClose={() => setPapicSheet(null)}
            onDone={() => {
              setPapicSheet(null);
              leaveSelect();
            }}
          />
        ) : null}
        {newGroup ? (
        <GuestPopup
          onClose={() => setNewGroup(false)}
          rootClassName="fixed inset-0 z-[96] flex items-end justify-center tab:items-stretch tab:justify-end"
          panelClassName="relative w-full max-w-md rounded-t-3xl bg-cream pb-[max(env(safe-area-inset-bottom),16px)] shadow-[0_-30px_80px_-40px_rgba(26,26,26,0.4)] tab:max-w-none tab:w-[min(27.5rem,calc(100vw-3.5rem))] tab:rounded-none tab:rounded-l-3xl tab:shadow-[-30px_0_80px_-40px_rgba(26,26,26,0.4)]"
          labelledById="gs-new-group-title"
        >
          <div className="space-y-3 p-5 text-ink">
            <h2 id="gs-new-group-title" className="font-display text-xl">
              New group for {selected.size} {selected.size === 1 ? 'guest' : 'guests'}
            </h2>
            <NewGroupInlineForm
              eventId={eventId}
              selectedIds={selectedIds}
              onClose={() => setNewGroup(false)}
              onMade={(name, leftOut) => {
                setNewGroup(false);
                const n = selected.size - leftOut.length;
                const made = `${name} made · ${n === 0 ? 'nobody' : `${formatCount(n)} ${n === 1 ? 'guest' : 'guests'}`} in it`;
                (leftOut.length > 0 ? toast.info : toast.success)(savedForWords(selected.size, namesOf(leftOut), null, made));
              }}
            />
          </div>
        </GuestPopup>
        ) : null}
      </div>
    </GuestListHasSidesContext.Provider>
  );
}

/* ═══ one guest row ═══ */


/**
 * 🤝 Is this row drawn as part of the guest above it? A +1 right after their guest (or after that guest's
 * earlier +1) — no divider between them: a guest and their +1 are one topic.
 */
/** 📌 THE ONE TOP ROW'S LEFT PART (owner 2026-10-27 Guests B, amended 2026-10-30 *"Like this one"*): the ONE menu
    (`Guests · List ▾`, every view in it) · the view's counts. The List's and Map's ✓ ✕ ? doors are built by the screen
    from the SAME doors as the carousel (`pickReply`, `data-reply-filter`); Seats' seated · unseated · tables are drawn
    into the same span by the plan (`countsRef` → `lens.countsSlot`). The ⋯ rounds and the ⚙ follow, in the row. */
function PinnedSummary({ menu, doors, countsRef }: { menu: ReactNode; doors: ReactNode[]; countsRef: (el: HTMLElement | null) => void }) {
  return (
    <div className={styles.face} data-guests-pin-face="summary">
      <span className={styles.pinMenu} data-guests-pin-segmented="" data-tour="guests-views">
        {menu}
      </span>
      <span ref={countsRef} className={styles.pinCounts} data-guests-view-counts="">
        {doors}
      </span>
    </div>
  );
}

/** ✋ A guest's name in the drag's words ("Ana Reyes moved to Bridesmaids") — the row's own name, cased. */
function guestNameForDrag(g: GuestRow): string {
  return displayPersonName(guestDisplayName(g));
}

function joinedToTheRowAbove(g: GuestRow, above: GuestRow | undefined): boolean {
  const host = g.plus_one_of_guest_id;
  return Boolean(host && above && (above.guest_id === host || above.plus_one_of_guest_id === host));
}

/**
 * 🔗 A JUMP ROW in "Guests of [Role]" (owner 2026-11-01): a +1 who holds a role of their own — "Ana Reyes · Bridesmaid ↗",
 * "Listed under Bridesmaids · not counted here". Listed so the group reads whole; COUNTED once, in their own role. The
 * whole row is the jump to that row (no Share, no Delete — those are on the row that counts them).
 */
function GuestJumpRow({
  g,
  plusWords,
  roleWord,
  countedIn,
  face,
  onJump,
}: {
  g: GuestRow;
  plusWords: PlusOneWords | null;
  /** Their own role, in the couple's words ("Bridesmaid"). */
  roleWord: string;
  /** The heading that counts them ("Bridesmaids"). */
  countedIn: string;
  face?: string;
  onJump: () => void;
}) {
  const named = plusWords?.name ? null : guestNameWithNick(g);
  const name = plusWords?.name ?? displayPersonName(named?.name ?? guestDisplayName(g));
  const side = plusWords?.side ?? g.side;
  const sideCls = side === 'bride' ? styles.sideBride : side === 'groom' ? styles.sideGroom : styles.sideBoth;
  const label = `Go to ${name} under ${countedIn}`;
  return (
    <div className={`${styles.g} ${styles.jumprow}`} data-jump-row="" data-guest-id={g.guest_id}>
      <button type="button" className={styles.ava} onClick={onJump} aria-label={label}>
        {face ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={face} alt="" width={40} height={40} loading="lazy" />
        ) : (
          guestInitials(g)
        )}
      </button>
      <button type="button" className={styles.who} onClick={onJump} aria-label={label} data-jump-row-name="">
        <div className={styles.nm}>
          <span aria-hidden className={`${styles.dot} ${sideCls}`} />
          <span className={styles.nmt}>
            {name}
            <span className={styles.of}> · {roleWord}</span>
          </span>
          <JumpMark />
        </div>
        <div className={styles.meta}>Listed under {countedIn} · not counted here</div>
      </button>
    </div>
  );
}
