'use client';

/**
 * guest-row-line.tsx — THE ONE GUEST ROW (seat plan part 2a, controller 10 Dec 2026: "extract `GuestRowLine` into one
 * shared file"). Guests › List draws it, and so does the seat plan's People step — the same row, the same stylesheet, so
 * seating happens IN the Guests list (spec PR #8979). Moved here whole from `guests-screen.tsx`; only three things are
 * new: the quiet "Table 5" tag (a door into seating), no amber "No seat yet" line, and the seating tap + ＋ read off
 * `SeatingRowsContext`.
 */
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUpRight, Armchair, Check, Plus, Trash2 } from 'lucide-react';
import { GuestNick } from '@/app/_components/guest-nick';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import {
  guestDisplayName,
  guestNameWithNick,
  guestInitials,
  guestStatusOption,
  plusOneSeats,
  replyMarkedByHost,
  RSVP_LIST_WORDS,
  type GuestRow,
} from '@/lib/guests';
import { isToInvite, type PlusOneWords, type RowVerb } from '@/lib/guest-roster-view';
import { proxyForWords, representedByWords, type PairOnRow as StandInOnRow, type StandingInOnRow } from '@/lib/guest-proxy';
import { displayPersonName } from '@/lib/person-name-case';
import { useSeatingRows } from './seating-rows-context';
import styles from './guests-screen.module.css';

/**
 * 🏷 THE ROW'S REPLY PILL — ONE FAMILY (owner 2026-10-27, DECISION_LOG "THE ROW REPLY PILLS ARE ONE FAMILY", option A of
 * `prototypes/guests_reply_pills_2026-10-27/`): every state wears its icon and its own colour — the carousel card ②'s
 * dot colours, so the card and the rows say one thing. Before, only Attending had an icon, Not coming was the grey of
 * No reply, and To invite was the avatars' gold. To invite is an OUTLINE: a to-do, never the avatar's fill.
 */
/** 🗣 The list's own words for a reply (Guests redesign, 20 Nov: "32 coming · 0 can't come · 2 no reply"). The card and
    the filters keep `RSVP_ROW_WORDS`; the list speaks the drawing's plainer words. */
export const ROW_WORDS = { ...RSVP_LIST_WORDS, toinvite: 'To invite' } as const;
/** The pill per state. Coming is never a pill on the row — it is the quiet tick (`status === 'tick'`). No reply is the
    amber of "waiting", Can't come the red, Maybe the wine, To invite an outline in the accent (a to-do). */
export const PILL: Record<GuestRow['rsvp_status'] | 'toinvite', { cls: string; word: string }> = {
  attending: { cls: 'pillOk', word: ROW_WORDS.attending },
  declined: { cls: 'pillNo', word: ROW_WORDS.declined },
  maybe: { cls: 'pillWine', word: ROW_WORDS.maybe },
  pending: { cls: 'pillWait', word: ROW_WORDS.pending },
  toinvite: { cls: 'pillGold', word: ROW_WORDS.toinvite },
};

/** "Best man · Entourage table" — the second line's parts with one plain " · " between them, nulls left out. */
export function joinMeta(parts: readonly ReactNode[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (const p of parts) {
    if (p === null || p === undefined || p === false) continue;
    if (out.length) out.push(' · ');
    out.push(p);
  }
  return out;
}


/** 🧍 The table is the proxy's — the role's seat moved to them (trigger `the_proxy_takes_the_seat`). */
/** 👥 Whose guest a +1 drawn away from them is, and where the row says it (`hostLink` on `GuestRowLine`). */
export type HostLink = { hostId: string; hostName: string; where: 'name' | 'meta'; /** their guest's row is on screen */ shown: boolean };

/** ↗ — a jump's mark. Drawn INSIDE the row's name button (a button may not hold a button), so the row's own press reads
 *  where it landed (`data-jump-to` / `data-jump-kids`); the words beside it say the same to a screen reader. */
export function JumpMark({ to }: { to?: string }) {
  return (
    <span className={styles.jump} data-jump-to={to} aria-hidden>
      <i>
        <ArrowUpRight strokeWidth={2.4} />
      </i>
    </span>
  );
}


export function GuestRowLine({
  g,
  plusWords,
  hostLink = null,
  onJump,
  jumpKids = null,
  standIn = null,
  standingInFor = null,
  seatsOnList,
  joined,
  finished = false,
  selectMode,
  picked,
  face,
  table,
  inviteTag = null,
  notCounted = null,
  verbs,
  roleWord = null,
  onTable,
  onOpen,
  onToggle,
  onRemove,
  onRelease,
}: {
  g: GuestRow;
  /** Whose +1 this row is (`plusOneWordsFrom`); null for everyone else. */
  plusWords: PlusOneWords | null;
  /** 👥 Role view: a +1 drawn away from their guest — "· guest of Antonio Loo ↗". */
  hostLink?: HostLink | null;
  /** ↗ Go to a guest's row (their guest, from `hostLink`). */
  onJump?: (guestId: string) => void;
  /** 👥 Role view: this guest's "+N" goes to the guests they bring. Null → the "+N" is only a number. */
  jumpKids?: (() => void) | null;
  /** 🧍 On a ROLE HOLDER's row: the proxy standing in for them — "Represented by … · not counted" (`withStandIns`). */
  standIn?: StandInOnRow | null;
  /** 🧍 On the PROXY's own row: the role holder they stand in for — "Proxy for …". */
  standingInFor?: StandingInOnRow | null;
  /** This guest's seats that are rows on the list (`seatRowsByGuest`). */
  seatsOnList: number;
  joined: boolean;
  finished?: boolean;
  selectMode: boolean;
  picked: boolean;
  face?: string;
  /** The SAVED table's name (`tableByGuest`). While seating, the plan's live table wins (`SeatingRowsContext`). */
  table: string | null;
  /** 🏷 A partial invite, quietly — "After party only" (owner 2026-11-02, "Invited to"). */
  inviteTag?: string | null;
  /** 🍽 "Not counted for Catering" — a guest who comes but one booked service does not count (owner 2026-11-02). */
  notCounted?: string | null;
  /** `rowVerbsFor`: Delete (or Release seat) — the row's swipe. No Share on the row (Guests redesign pick 3, 20 Nov). */
  verbs: readonly RowVerb[];
  /** 🏷 Their role in the couple's words when the heading does not already say it ("Best man"); null → none. */
  roleWord?: string | null;
  /** 🏷 A tap on the row's "Table 5" tag (seat plan part 2a): seating opens at that table. Absent = the tag is only words. */
  onTable?: (guestId: string) => void;
  onOpen: (id: string, el: HTMLElement) => void;
  onToggle: () => void;
  onRemove: () => void;
  /** 🪑 A +1 with no name yet: their seat goes at once, with Undo. */
  onRelease: () => void;
}) {
  // 🪪 Shown cased (owner 2026-10-21, guest_page_fixes_2_4 fix 3 — "yes", one display rule): "pamela labriaga"
  // reads "Pamela Labriaga". Display only — search still reads every typed part (`nameHas`), and the boxes keep them.
  // 🪪 The FULL name with the nickname beside it (owner, prototype v24, 2026-10-29 — `guestNameWithNick`); a +1 named by
  // their guest keeps those words and no nickname.
  const named = plusWords?.name ? null : guestNameWithNick(g);
  const name = plusWords?.name ?? displayPersonName(named?.name ?? guestDisplayName(g));
  const nick = named?.nick ?? null;
  const plus = plusOneSeats(g);
  // 🪑 A "+N" with fewer seat rows than N says so — never a +1 the list cannot show (`seatRowsByGuest`).
  const notAdded = Math.max(0, plus - seatsOnList);
  const toInvite = isToInvite(g) && g.rsvp_status === 'pending';
  // After the celebration nobody is still to invite: the same row, said as it stood.
  const pill = toInvite ? (finished ? { ...PILL.toinvite, word: guestStatusOption('toinvite', true) } : PILL.toinvite) : PILL[g.rsvp_status];
  // 🪑 A +1 with no name yet travels on their guest's invitation (the send run skips them): the row says whose, instead
  // of a To invite of its own on every seat. The COUNT rule (`isToInvite`) is untouched — only the drawing.
  const rides = plusWords?.name ? plusWords.host : null;
  /* 🪑 SEATING HAPPENS IN THE GUESTS LIST (seat plan part 2a): inside the plan's People step every row reads the plan's
     live table and a tap seats them at the bar's table; outside it the row opens the card, as it always did. */
  const seating = useSeatingRows();
  const seatingOn = Boolean(seating?.on) && !selectMode;
  const liveTable = seating ? seating.tableOf(g.guest_id) : table;
  const seatable = seatingOn && seating!.canSeat(g.guest_id);
  const act = (e: React.MouseEvent<HTMLElement>) => {
    const t0 = e.target as HTMLElement;
    // 🏷 The quiet "Table 5" tag: seating opens at that table (or, while seating, the bar moves there).
    if (!selectMode && liveTable && t0.closest('[data-row-table-tag]')) {
      if (seating) return seating.showTableOf(g.guest_id);
      if (onTable) return onTable(g.guest_id);
    }
    if (seatingOn) return seatable ? seating!.seat(g.guest_id) : onOpen(g.guest_id, e.currentTarget);
    if (!selectMode) {
      // ↗ / "+N" are drawn inside the name button: a press that lands on one is the jump, not the card.
      const t = e.target as HTMLElement;
      if (hostLink?.shown && onJump && t.closest('[data-jump-to]')) return onJump(hostLink.hostId);
      if (jumpKids && t.closest('[data-jump-kids]')) return jumpKids();
    }
    return selectMode ? onToggle() : onOpen(g.guest_id, e.currentTarget);
  };
  // A +1 shows their guest's side — the side follows the guest who brings them.
  const side = plusWords?.side ?? g.side;
  const sideCls = side === 'bride' ? styles.sideBride : side === 'groom' ? styles.sideGroom : styles.sideBoth;
  /* 🏷 THE ROW'S STATE, AT ITS RIGHT END (owner 20 Nov 2026, Guests redesign pick 4 — "Coming is a quiet green tick on
     each row; only No reply · Can't come · No seat yet carry colour"). Coming is a tick in the coming green, no word;
     the exceptions keep a pill in their own colour. A +1 riding on their guest's invitation, a stand-in role holder
     and a guest who passed away say their line instead. */
  const quiet = !g.passed_away && !standIn && !rides;
  const status = !quiet ? null : g.rsvp_status === 'attending' && pill === PILL.attending ? 'tick' : 'pill';
  /* 🪑 NO AMBER "No seat yet" ON THE ROW (seat plan part 2a, controller 10 Dec 2026): a seated guest wears a quiet table
     tag, a guest with no seat shows nothing — "No seat yet" is a Show option (`lib/guests-filter.ts`). */
  const row = (
    <div
      className={`${styles.g} ${picked ? styles.picked : ''} ${g.plus_one_of_guest_id && !hostLink ? styles.plus : ''} ${joined ? styles.joined : ''}`}
      data-guest-row=""
      // 🔦 The Guests tour rings the first row drawn (the engine takes the first visible match).
      data-tour="guests-row"
      data-guest-id={g.guest_id}
      data-plus-one-of={plusWords?.hostId}
      // 📌 A result: a search pins the first one under the chrome (lib/search-pin.ts).
      data-search-result=""
    >
      <button
        type="button"
        className={styles.ava}
        onClick={act}
        aria-label={`${selectMode ? (picked ? 'Unselect' : 'Select') : 'Open'} ${name}`}
        aria-pressed={selectMode ? picked : undefined}
      >
        {selectMode ? (
          picked ? <Check aria-hidden strokeWidth={2.2} /> : null
        ) : face ? (
          // 🖼 Sized in its own markup: a face is never drawn at its file's size before the list's stylesheet
          // arrives (owner 2026-10-16) — a-face-is-never-drawn-at-its-natural-size.test.ts.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={face} alt="" width={40} height={40} loading="lazy" />
        ) : (
          guestInitials(g)
        )}
        {/* 🎨 The side is a small dot ON the photo (Guests redesign, 20 Nov: "the side is a small dot on the photo"). */}
        {selectMode ? null : <span aria-hidden className={`${styles.avaSide} ${sideCls}`} data-row-side={side ?? undefined} />}
      </button>
      <button type="button" className={styles.who} onClick={act} data-row-name="">
        <div className={styles.nm}>
          {/* ✂ The name gives way, never the state at the row's end: it wraps (up to three lines). */}
          <span className={styles.nmt} data-row-name-text="">
            {name}
            <GuestNick nick={nick} />
            {plusWords?.of && !hostLink ? <span className={styles.of}> · {plusWords.of}</span> : null}
            {/* 👥 "Maria Cruz · guest of Antonio Loo ↗" — an unnamed seat already names their guest ("Antonio Loo’s +1 · TBA"). */}
            {hostLink?.where === 'name' && plusWords?.of ? <span className={styles.of} data-row-guest-of=""> · guest of {hostLink.hostName}</span> : null}
          </span>
          {hostLink?.where === 'name' && hostLink.shown ? <JumpMark to={hostLink.hostId} /> : null}
          {plus > 0 ? (
            jumpKids ? (
              <span className={`${styles.pill} ${styles.plusn}`} data-jump-kids="">
                +{plus}
                <ArrowDown aria-hidden strokeWidth={2.6} />
              </span>
            ) : (
              <span className={styles.pill}>+{plus}</span>
            )
          ) : null}
        </div>
        {/* 📝 THE SECOND LINE IS PLAIN (Guests redesign, 20 Nov: "the seat is a plain second line — role, then table"). */}
        <div className={styles.meta}>
          {g.passed_away ? (
            'In loving memory · not counted'
          ) : standIn ? (
            /* 🧍 The role holder does not come — their proxy's own row below counts for both. */
            <span className={styles.mute} data-row-represented-by={standIn.proxyId}>
              {representedByWords(standIn.proxyName)} · not counted
            </span>
          ) : (
            <>
              {joinMeta([
                /* 🧍 The proxy's own row: who they stand in for. */
                standingInFor ? <span key="proxy" data-row-proxy-for={standingInFor.holderId}>{proxyForWords(standingInFor.holderName)}</span> : null,
                rides ? <span key="rides" data-row-rides-on="">On {rides}’s invitation</span> : null,
                roleWord ? <span key="role" data-row-role="">{roleWord}</span> : null,
                liveTable ? (
                  <span key="seat" className={styles.tableTag} data-row-table="" data-row-table-tag="" aria-label={`${liveTable} — open seating there`}>
                    {liveTable}
                  </span>
                ) : null,
                /* 🖐 A reply the host set says so, quietly (owner 2026-10-21: "Marked by you"). */
                replyMarkedByHost(g) ? <span key="marked" data-reply-marked="">marked</span> : null,
                inviteTag ? <span key="tag" data-row-invite-tag="">{inviteTag}</span> : null,
                /* 🍽 Quiet: they come, and one booked service does not count them (owner 2026-11-02). */
                notCounted ? <span key="nc" data-row-not-counted="">{notCounted}</span> : null,
                notAdded > 0 ? <span key="na" data-seat-not-added="">{`+${notAdded} not added yet`}</span> : null,
                g.guest_note ? <span key="note">{`“${g.guest_note}”`}</span> : null,
                /* 👥 A +1 counted under their OWN role (Ana Reyes, a bridesmaid Antonio brings) — the way back to him. */
                hostLink?.where === 'meta' ? <span key="of" data-row-guest-of="">{`guest of ${hostLink.hostName}`}</span> : null,
              ])}
              {hostLink?.where === 'meta' && hostLink.shown ? <JumpMark to={hostLink.hostId} /> : null}
            </>
          )}
        </div>
      </button>
      {/* ➡ THE ROW'S STATE ENDS THE NAME'S LINE — no button (Guests redesign pick 3, 20 Nov: "No share button on guest
          rows" — Send invite is on the guest card, "Send N invites" in the list's summary). Delete is the row's swipe on
          a phone and its hover Delete on a computer (`SwipeToDelete`, below). */}
      {/* The state stays in Select mode too — picking who to invite reads best when the reply is in view. */}
      {!status ? null : (
        <span className={styles.state} data-row-state-end="">
          {status === 'tick' ? (
            <span className={styles.tick} data-reply-pill="" data-reply="attending" role="img" aria-label={ROW_WORDS.attending}>
              <Check aria-hidden strokeWidth={2.2} />
            </span>
          ) : (
            <span className={`${styles.pill} ${styles[pill.cls]}`} data-reply-pill="" data-reply={toInvite ? 'toinvite' : g.rsvp_status}>
              {pill.word}
            </span>
          )}
        </span>
      )}
      {seatable ? (
        /* ＋ THE MODE IS UNMISTAKABLE (spec #8979): while seating, every row that can be seated ends in a small ＋ after its state —
           the same seat as a tap on the row. It leaves when seating ends. */
        <button
          type="button"
          className={styles.seatPlus}
          onClick={() => seating!.seat(g.guest_id)}
          aria-label={seating!.barTable ? `Seat ${name} at ${seating!.barTable}` : `Seat ${name}`}
          data-row-seat-plus=""
        >
          <Plus aria-hidden strokeWidth={2} />
        </button>
      ) : null}
    </div>
  );
  // 👈 The row's delete (owner 2026-11-03): none in select mode — a row is a thing to tick there.
  const del = selectMode || seatingOn ? null : verbs.includes('remove') ? 'remove' : verbs.includes('release') ? 'release' : null;
  /* 🖱 ONE RIGHT EDGE ON A COMPUTER (Fable review of the built page, 22 Nov): a row that can be removed keeps a 44 px column
     for its hover Delete (`SwipeToDelete`); a row that cannot (the couple) keeps the same empty column, so ticks and pills
     line up down the list. A touch screen has neither column. */
  if (!del)
    return selectMode || seatingOn ? row : (
      <div className="flex items-stretch">
        <div className="min-w-0 flex-1">{row}</div>
        <span aria-hidden className="hidden w-11 shrink-0 [@media(hover:hover)_and_(pointer:fine)]:block" data-row-delete-room="" />
      </div>
    );
  return (
    <SwipeToDelete
      label={del === 'remove' ? `Remove ${name}` : `Release seat ${name}`}
      word={del === 'remove' ? 'Remove' : 'Release seat'}
      icon={del === 'remove' ? Trash2 : Armchair}
      onDelete={del === 'remove' ? onRemove : onRelease}
      radiusClass=""
      surfaceClass="bg-[var(--gs-paper)]"
    >
      {row}
    </SwipeToDelete>
  );
}
