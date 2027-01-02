'use client';

import { startTransition, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { FoldRowsSkeleton } from '@/components/skeletons';
import { MAKER_REFRESH_EVENT } from '@/lib/maker-refresh';
import { layerHolder } from '@/lib/use-back-closes';
import { HOME_HELPER_SHEET, HOME_PARENTS_LINE, SETTINGS_ENTRY } from '@/lib/menu-settings';
import { OWN_READ } from '@/lib/own-read';
import type { EventSettingsResult } from './open-event-settings';

/**
 * ⚙ HOME'S ⚙ — EVENT SETTINGS, ON THE COVER, AT REST TOO (owner 2026-10-29, verbatim: *"on event dashboard> home the
 * header does not show the settings icon like the other pages with settings icon. keep it there"*).
 *
 * Until today Home's ⚙ lived inside the pinned line and was `invisible` until the band stuck (27 Oct), so the Home at
 * rest drew no ⚙ while Guests, Suppliers and Memories each show theirs at the right end of their first row. Now it is ONE
 * mounted `MenuSettingsButton menu="home"` — the same component, the same 44 px every menu's ⚙ is — at the right end of
 * the cover band's bottom 52 px: the band IS Home's first row at rest (no selector), and the same spot is the pinned
 * line's right end once it has stuck, so the ⚙ never moves and is never drawn twice. In the cover's ink (`cover`).
 *
 * It opens EVENT SETTINGS (DECISION_LOG 2026-10-27 "APPROVED — SETTINGS PER MENU": *"Home's header ⚙ = Event Settings
 * only"*): the event's own facts — names · date · venues · parents — each its ONE shipped editor, read by one action
 * at the press (`openEventSettings`). Home's first load reads nothing for it.
 *
 *   · A SAVE NEVER RESETS THE SCREEN — the sheet stays open and its editors keep their place; a save that asks for the
 *     one refresh (`requestMakerRefresh`, e.g. a parent added) re-reads the rows once, in place, without blanking them.
 *   · Closing forgets the rows; the next press reads them fresh.
 *
 * 🔗 A LINK OPENS IT WITH THE PAGE (owner 2026-10-30, *"that shoud be inside home settings"*): `?settings=1` (the ☰'s
 * event mark, every "Change ›" to People with access, a Remove landing back) opens the sheet as Home arrives, landed on
 * `&row=` when one is named. Closing drops those words from the address without a navigation, so Back and a reload do
 * not reopen it. And since People with access saves through actions that redraw the PAGE (not this sheet's rows), each
 * fresh server render of Home while the sheet is up (`renderKey`) re-reads the rows once, in place — a person added
 * or a seat approved appears in the sheet, never only behind it.
 */
/** The shipped reader — the one action, loaded at the first press (Home's first load carries no server door for it). */
const readEventSettings = async (eventId: string, landed: HomeSettingsLanded | null): Promise<EventSettingsResult> =>
  (await import('./open-event-settings')).openEventSettings(eventId, landed);

/** The address words a Remove lands back with (`seatReturnPath`, `return_to=home`) — the action reads only its own. */
export type HomeSettingsLanded = { host_removed?: string; invite_error?: string };

/** The words a link opens the sheet with — dropped from the address once it is closed. */
const LINK_WORDS = ['settings', 'row', 'person', 'part', 'host_removed', 'invite_error'] as const;

/**
 * ✕ MEANS CLOSED (Walkthrough 5 C1, 1 Dec 2026): the page's `?settings=1` prop outlives the close — a later server render
 * (`renderKey`) or a remount (a resize that swaps the layout) still carries it, and re-opened the sheet the person had
 * just shut. The ADDRESS is the truth: closing drops the words from it, so the link opens the sheet only while the
 * address still asks for it. A fresh tap on a `?settings=1` link puts the words back, and opens it again.
 */
function addressAsksForSettings(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return new URL(window.location.href).searchParams.has('settings');
  } catch {
    return true;
  }
}

/** How long after a close the step-back's landing is still "this close's" landing — later Backs are the person's own. */
const LANDING_WINDOW_MS = 3000;

/** Drop the link's words from the entry the address stands on now (no new entry, the history stays the same length). */
function dropLinkWords(): void {
  try {
    const url = new URL(window.location.href);
    if (!LINK_WORDS.some((k) => url.searchParams.has(k))) return;
    for (const k of LINK_WORDS) url.searchParams.delete(k);
    /* NEXT'S ROUTER MUST LEARN IT (live trace, 1 Dec 2026): Next only syncs its own router to a `replaceState` whose state
       is NOT its own — `__NA` marks a call as Next's, so passing `history.state` straight through left the router on
       `?settings=1`, and its next commit (every ~1.3 s on Home) wrote the words back and the sheet re-opened. Keep every
       other key (a Sheet's `snLayer` mark); drop Next's two, and Next re-adds them with the new address. */
    const { __NA: _na, __PRIVATE_NEXTJS_INTERNALS_TREE: _tree, ...ours } = (window.history.state ?? {}) as Record<string, unknown>;
    window.history.replaceState(ours, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* the address keeps its words; the sheet is closed either way */
  }
}

export function HomeSettingsGear({
  eventId,
  rows,
  openAtFirst = false,
  landRow = null,
  landPerson = null,
  landed = null,
  renderKey,
  helper = false,
  parents = false,
  top = false,
}: {
  eventId: string;
  /** The Home lab's rows, already drawn on its fixture (`/dev/home-lab`) — then nothing is read. Absent = read at the press. */
  rows?: ReactNode;
  /** `?settings=1` — the sheet opens with the page. */
  openAtFirst?: boolean;
  /** `&row=` — the section the sheet lands on (`data-event-settings-row`). */
  landRow?: string | null;
  /** 🪪 `&person=` — a seat id: inside that row, land on this person (a helper's "Ask the hosts" notice). */
  landPerson?: string | null;
  /** A Remove's own words on the address it landed on. */
  landed?: HomeSettingsLanded | null;
  /** Changes with every server render of Home — while the sheet is up, a fresh render re-reads its rows. */
  renderKey?: string;
  /** 🪪 A helper's ⚙ (owner 2026-10-31): the same sheet, holding only "Your access" — its line says so. */
  helper?: boolean;
  /** 👪 The event's type names parents: the line under the title names them too. */
  parents?: boolean;
  /** 🎴 The event card's seat — by the name at rest, the pinned line once stuck (Home redraw 2026-11-02). */
  top?: boolean;
}) {
  const [open, setOpenState] = useState(() => openAtFirst && addressAsksForSettings());
  const [land, setLand] = useState<string | null>(openAtFirst ? landRow : null);
  const [person, setPerson] = useState<string | null>(openAtFirst ? landPerson : null);
  const [flashFrom, setFlashFrom] = useState<HomeSettingsLanded | null>(openAtFirst ? landed : null);

  /* A link to Home with `?settings=1` while Home is already up (the ☰'s mark tapped on Home) is a fresh render with the
     words again — open then too. */
  const openNow = useRef(open);
  openNow.current = open;
  useEffect(() => {
    // Already up: a save's fresh render must not yank the sheet back to the link's section.
    if (!openAtFirst || openNow.current || !addressAsksForSettings()) return;
    setOpenState(true);
    setLand(landRow);
    setPerson(landPerson);
    setFlashFrom(landed);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per render that carries the link's words
  }, [openAtFirst, renderKey]);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    if (next) return;
    setLand(null);
    setPerson(null);
    setFlashFrom(null);
    dropLinkWords();
    /* ✕ STAYS CLOSED ON A LINK (Walkthrough 5 C1 follow-up, 1 Dec 2026): the Sheet's own history step lifts off with
       `history.back()`, which lands on the entry the link ARRIVED on — still `?settings=1` — and the next render opened
       the sheet again. So the entry the step-back lands on loses the words too, before that render reads them. */
    window.addEventListener('popstate', dropLinkWords, { once: true });
    /* …AND UNDER A LAYER THAT OPENED IN THE SAME BREATH (walk, 1 Jan 2027): Home's tour starts as the sheet closes and
       stands on the sheet's entry, so the step back comes only when the tour is over — and landed on `?settings=1`:
       the sheet opened by itself. While a layer holds the entry, the landing is still this close's. */
    const letGo = () => {
      if (layerHolder(window.history.state)) window.setTimeout(letGo, LANDING_WINDOW_MS);
      else window.removeEventListener('popstate', dropLinkWords);
    };
    window.setTimeout(letGo, LANDING_WINDOW_MS);
  }, []);
  const [got, setGot] = useState<{ body: ReactNode } | { reason: string } | null>(null);
  const [reads, setReads] = useState(0);
  /* 🔁 A READ NEVER FOLLOWS FROM ITS OWN READ (31 Dec 2026). When the read's answer carries a cookie, Next draws Home
     again INTO that answer; taken as "a fresh render", it would start the next read, for as long as the sheet is open.
     Home marks such a draw (`OWN_READ`), and the last real one keeps its place here. */
  const [drawn, setDrawn] = useState(renderKey);
  if (renderKey !== OWN_READ && renderKey !== drawn) setDrawn(renderKey);

  useEffect(() => {
    if (!open) {
      setGot(null);
      return;
    }
    if (rows !== undefined) {
      setGot({ body: rows });
      return;
    }
    let live = true;
    readEventSettings(eventId, flashFrom)
      /* ⌨️ WHAT IS BEING TYPED STAYS (31 Dec 2026). The rows arrive with parts still loading. Put in plainly, that wait
         reached Home's own loading screen: the whole page went behind it, this sheet's boxes with it — still on the
         screen, but deaf, so a box fell back to its old letters under the person's fingers. As a transition, the rows
         in hand stay until the new ones are ready. */
      .then((r) =>
        startTransition(() => {
          if (live) setGot(r.ok ? { body: r.body } : { reason: r.reason });
        }),
      )
      .catch(() => live && setGot({ reason: 'Event settings couldn’t open just now. Nothing was changed — close it and try again.' }));
    return () => {
      live = false;
    };
  }, [open, eventId, reads, rows, drawn, flashFrom]);

  /* Land on the named section once its rows are drawn. The sheet stands on <body> a beat after it opens and then moves
     focus into itself (`useModalA11y`), which can scroll its body back to the top — so look for the row a few times,
     land, and land again twice more while the sheet settles, unless the person has already touched it. */
  useEffect(() => {
    if (!open || !land || got === null || 'reason' in got) return;
    const timers: number[] = [];
    let touched = false;
    const stop = () => {
      touched = true;
    };
    const events = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
    for (const ev of events) window.addEventListener(ev, stop, { passive: true, capture: true });
    // 🪪 Landed on a person (`&person=`): that person's row inside the section, else the section itself.
    const section = `[data-menu-settings-sheet="home"] [data-event-settings-row="${CSS.escape(land)}"]`;
    const row = () =>
      (person ? document.querySelector(`${section} [data-person-id="${CSS.escape(person)}"]`) : null) ?? document.querySelector(section);
    let tries = 0;
    const look = () => {
      const at = row();
      if (!at) {
        if (++tries < 20) timers.push(window.setTimeout(look, 100));
        return;
      }
      at.scrollIntoView({ block: 'start' });
      for (const ms of [300, 700]) timers.push(window.setTimeout(() => !touched && row()?.scrollIntoView({ block: 'start' }), ms));
      timers.push(window.setTimeout(() => setLand(null), 750));
    };
    look();
    return () => {
      for (const t of timers) window.clearTimeout(t);
      for (const ev of events) window.removeEventListener(ev, stop, { capture: true });
    };
  }, [open, land, person, got]);

  /* A field that saved and asked for its one render (a new parent, a venue the list must redraw): re-read the rows. */
  useEffect(() => {
    if (!open) return;
    const again = () => setReads((n) => n + 1);
    window.addEventListener(MAKER_REFRESH_EVENT, again);
    return () => window.removeEventListener(MAKER_REFRESH_EVENT, again);
  }, [open]);

  /* 👻 The sheet's own rows, not yet read (Walkthrough 5 C1): a Ghost of the form, never a "Loading" line. */
  const ghost = (
    <div className="px-4 py-3" data-event-settings-opening="">
      <FoldRowsSkeleton rows={helper ? 2 : 6} label={helper ? 'Opening your access…' : 'Opening your event’s details…'} />
    </div>
  );

  return (
    <span
      data-home-settings-gear=""
      /* 🎴 On the event card (owner-approved Home redraw 2026-11-02) the ⚙ sits by the name at rest and rides the pinned
         line once the card has stuck — the same ONE mount, only its seat moves. */
      className={`absolute right-4 inline-flex sm:right-6 lg:right-8 ${top ? 'top-[18px] group-data-[collapsed]/cover:bottom-1 group-data-[collapsed]/cover:top-auto' : 'bottom-1'}`}
    >
      <MenuSettingsButton menu="home" open={open} onOpenChange={setOpen} cover line={helper ? HOME_HELPER_SHEET : parents ? { line: HOME_PARENTS_LINE, tip: SETTINGS_ENTRY.home.tip! } : undefined}>
        {got === null ? (
          ghost
        ) : 'reason' in got ? (
          <p role="alert" className="px-4 py-6 text-sm text-terracotta-700" data-event-settings-failed="">
            {got.reason}
          </p>
        ) : (
          /* A part that still has to load waits HERE, never at Home's loading screen. */
          <Suspense fallback={ghost}>{got.body}</Suspense>
        )}
      </MenuSettingsButton>
    </span>
  );
}
