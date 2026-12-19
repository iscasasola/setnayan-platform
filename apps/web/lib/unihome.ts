/**
 * unihome.ts — MY HOME, SIMPLER: "Yours" (owner said yes to all 10, DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO
 * ALL 10"; drawing approved the same day, "MY HOME SIMPLER DRAWING APPROVED", `prototypes/my_home_simpler_2026-12-02/`).
 * One list: the name line, the soonest event's photo, the shop row (always first under the photo), then one quiet row
 * per event; Show & sort holds the rest. It replaces Unihome v5's one scroll of six parts (23 Nov, retired).
 *
 * This file holds only what the server reader hands the view: plain data and pure rules, no reads, no React. The reads
 * are `lib/unihome.server.ts` (the shop row, "asking you", Your photos) and the Home page itself (the events, which
 * share the full board's membership reads and landing rule). Every field that came from a read can be `null` or
 * 'unread' = "couldn't read": the view then says so — never 0, never an empty that reads as "none".
 *
 * Only the old `#part` anchors of Unihome v5 remain (`UnihomePart`, `unihomeHref`), for the ☰ doors that still carry
 * them; the list forwards them (`yoursFromHash`, and People · Memories · Discover go to their own pages).
 */
import type { SceneCover } from '@/lib/event-poster';
import type { EventStance } from '@/lib/event-board';
import { DISCOVER_HREF } from '@/lib/discover-href';
import { MEMORIES_HOME, PEOPLE_HOME } from '@/lib/home-segments';

/**
 * The Unihome v5 part anchors (`/dashboard#events` · `#shop` · `#people` · `#memories` · `#discover`) that the ☰ doors
 * still carry. The jump icons that drew them left Home with the simpler My Home (2 Dec 2026); the list forwards each
 * anchor (`yoursFromHash`, `yoursPartDoor`).
 */
export type UnihomePart = 'events' | 'shop' | 'people' | 'memories' | 'discover';

/** Home, at one part — the address every ☰ door and every "back to Home" uses. */
export function unihomeHref(part?: UnihomePart): string {
  return part ? `/dashboard#${part}` : '/dashboard';
}

/**
 * 🧭 THE OLD FULL EVENTS BOARD ADDRESS (`?seg=events`). Since the simpler My Home (owner-approved 2 Dec 2026, drawing
 * `prototypes/my_home_simpler_2026-12-02/`, Q8) it FORWARDS to the Yours list — kept as a constant so every old door
 * that still carries it lands somewhere real.
 */
export const UNIHOME_EVENTS_ALL = '/dashboard?seg=events';

/* ── 🏠 YOURS — the simpler My Home's one list (owner-approved 2 Dec 2026, DECISION_LOG "MY HOME SIMPLER DRAWING
      APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frames 1 · 2 · 3 · 6) ─────────────────────────────── */

/** Show & sort › Show (frame 3), in the drawing's order. `all` = what is ahead: past events leave the main list. */
export const YOURS_SHOWS = ['all', 'planning', 'invited', 'helping', 'shops', 'celebrated', 'putaway'] as const;
export type YoursShow = (typeof YOURS_SHOWS)[number];
export const YOURS_SHOW_WORD: Record<YoursShow, string> = {
  all: 'All',
  planning: 'Planning',
  invited: 'Invited',
  helping: 'Helping',
  shops: 'Shops',
  celebrated: 'Celebrated',
  putaway: 'Put away',
};
export const YOURS_SORTS = ['date', 'name'] as const;
export type YoursSort = (typeof YOURS_SORTS)[number];
export const YOURS_SORT_WORD: Record<YoursSort, string> = { date: 'By date', name: 'By name' };

export function parseYoursShow(raw: string | null | undefined): YoursShow {
  return (YOURS_SHOWS as readonly string[]).includes(raw ?? '') ? (raw as YoursShow) : 'all';
}
export function parseYoursSort(raw: string | null | undefined): YoursSort {
  return raw === 'name' ? 'name' : 'date';
}

/** The list's address. `all` + `date` + no search is plain `/dashboard`. */
export function yoursHref(v: { show?: YoursShow; sort?: YoursSort; q?: string } = {}): string {
  const q = new URLSearchParams();
  if (v.show && v.show !== 'all') q.set('show', v.show);
  if (v.sort && v.sort !== 'date') q.set('sort', v.sort);
  if (v.q && v.q.trim()) q.set('q', v.q.trim());
  const s = q.toString();
  return s ? `/dashboard?${s}` : '/dashboard';
}

/**
 * 🔁 Q8 · THE OLD SECTION ADDRESSES FORWARD TO THE LIST (map card: `?seg=events` → Yours, Show = All; `?seg=shop` →
 * Yours, Show = Shops). Any other `seg` is not this function's: People and Memories keep their pages. A fragment
 * (`#finished`, `#worth-planning`) rides the redirect on its own and is read by the list (`yoursFromHash`).
 */
export function yoursForwardFor(seg: string | undefined): string | null {
  if (seg === 'events') return yoursHref();
  if (seg === 'shop') return yoursHref({ show: 'shops' });
  return null;
}

/** The old in-page anchors (`#finished` · `#worth-planning` · `#putaway`) as the list's own state. */
export function yoursFromHash(hash: string): { show?: YoursShow; openSheet?: boolean } | null {
  const h = hash.replace(/^#/, '');
  if (h === 'finished' || h === 'celebrated') return { show: 'celebrated' };
  if (h === 'putaway') return { show: 'putaway' };
  if (h === 'worth-planning') return { openSheet: true };
  return null;
}

/**
 * The Unihome v5 part anchors that left Home (`#people` · `#memories` · `#discover`, still on the rail's and the ☰'s
 * doors until they move) → those parts' own pages (map card). `#events` · `#shop` · `#you` are the list itself: null.
 */
export function yoursPartDoor(hash: string): string | null {
  const h = hash.replace(/^#/, '');
  if (h === 'people') return PEOPLE_HOME;
  if (h === 'memories') return MEMORIES_HOME;
  if (h === 'discover') return DISCOVER_HREF;
  return null;
}

/** Where an event sits in time — what Show filters on. `today` is the day itself, drawn on top. */
export type YoursPhase = 'today' | 'ahead' | 'celebrated' | 'putaway';

/** The facts Show & sort reads off a row — plain data, so the filter and the order are pure and tested. */
export type YoursRowFacts = {
  key: string;
  title: string;
  stance: EventStance;
  phase: YoursPhase;
  /** `YYYY-MM-DD`, or null = "Date to be set". */
  dateISO: string | null;
  /** A celebrated event whose last day is within `YOURS_RECENT_DAYS` — All still shows it (`celebratedRecently`). */
  recent?: boolean;
};

/* 🎉 All keeps a celebrated event for 30 days after its last day — `celebratedRecently` (lib/event-board.ts). */
export { YOURS_RECENT_DAYS, celebratedRecently } from '@/lib/event-board';

/** Which rows a Show keeps. `all` = every event ahead (today's, then soonest first, undated last), then the ones
 *  celebrated in the last 30 days (`recent`); `shops` = none. */
export function yoursShows(r: Pick<YoursRowFacts, 'stance' | 'phase' | 'recent'>, show: YoursShow): boolean {
  const ahead = r.phase === 'today' || r.phase === 'ahead';
  switch (show) {
    case 'all':
      return ahead || (r.phase === 'celebrated' && r.recent === true);
    // "Planning" is `planningCountOf`'s set: the events you organise OR help run (an invitation is not planning). Helping
    // is the helper part of it.
    case 'planning':
      return ahead && r.stance !== 'invited';
    case 'invited':
      return ahead && r.stance === 'invited';
    case 'helping':
      return ahead && r.stance === 'helper';
    case 'shops':
      return false;
    case 'celebrated':
      return r.phase === 'celebrated';
    case 'putaway':
      return r.phase === 'putaway';
  }
}

/** The shop row shows under All and Shops only — always first under the photo (owner 2 Dec). */
export function yoursShowsShop(show: YoursShow): boolean {
  return show === 'all' || show === 'shops';
}

/**
 * Filter, search and order. `rows` arrive in the board's own order (`splitPlanningShelves`: today's first, then
 * soonest first, undated last; celebrated most recent first) — By date KEEPS that order; By name sorts by the name.
 */
export function yoursRows<T extends YoursRowFacts>(rows: readonly T[], v: { show: YoursShow; sort: YoursSort; q: string }): T[] {
  const needle = v.q.trim().toLocaleLowerCase();
  const kept = rows.filter((r) => yoursShows(r, v.show) && (!needle || r.title.toLocaleLowerCase().includes(needle)));
  if (v.sort === 'name') return [...kept].sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  return kept;
}

/** How many rows each Show holds (the chips' numbers) — from the very rows the list draws. */
export function yoursCounts(rows: readonly Pick<YoursRowFacts, 'stance' | 'phase' | 'recent'>[], shops: number): Record<YoursShow, number> {
  const out = Object.fromEntries(YOURS_SHOWS.map((s) => [s, 0])) as Record<YoursShow, number>;
  for (const r of rows) for (const s of YOURS_SHOWS) if (yoursShows(r, s)) out[s] += 1;
  out.shops = shops;
  return out;
}

/**
 * The name line's tally, "3 planning · 1 invited" — it says what it counts; a zero is left out; nothing = null.
 * `planning` is the page's `planningCountOf` figure (one reader — lib/couple-numbers-one-reader.test.ts C6).
 */
export function yoursTally(c: Pick<Record<YoursShow, number>, 'planning' | 'invited'>): string | null {
  const parts = [c.planning > 0 ? `${c.planning} planning` : null, c.invited > 0 ? `${c.invited} invited` : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * 🔢 Q4 · "N need you" — the event's OWN Today count, read through the ONE reader the event dashboard's Today list is
 * composed by (`readEventTodayCount`, lib/event-today-read.server.ts → `buildEventToday(...).count`), never a number of
 * Home's own. `null` = not asked (invited, past, put away): nothing is drawn; `'unread'` = the read failed: said.
 */
export type YoursNeedYou = number | 'unread' | null;

export type UnihomeEventCard = {
  key: string;
  eventId: string;
  stance: EventStance;
  /** "WEDDING" — the type badge, as the board prints it. */
  kind: string;
  title: string;
  /** "Dec 13 · Tagaytay", or "Date to be set" (the board's own `dateMeta`). */
  when: string;
  /** The short day for the quiet row ("Dec 18"); null = "Date to be set". */
  day: string | null;
  /** "110 days to go" · "Tomorrow" · "Happening today" — null when there is no date ahead. */
  countdown: string | null;
  /** Whole days left (the countdown's own figure, `daysToGo`); 0 = the day itself; null = no date ahead. */
  daysLeft: number | null;
  /** Show & sort's facts for this row. */
  facts: YoursRowFacts;
  /** 🔢 Q4 "N need you" — see `YoursNeedYou`. */
  needYou: YoursNeedYou;
  /** The hero's "N coming" (`rosterStats().yes`, the Guests summary's own); null = not shown; 'unread' = said. */
  coming: number | 'unread' | null;
  /** Organiser and helper: the event dashboard — the row's tap (Q3). Invited: null (the row opens the Event Hub). */
  dashboardHref: string | null;
  /** The Event Hub's address, ONLY when guests can open it (Public or Unlisted, with its link — the shipped rule). */
  hubUrl: string | null;
  /** The row's picture — the same scene the board's card wears. */
  scene: { eventType: string; photoSrc: string; ownPhotoSrc: string | null; cover: SceneCover | null };
  archived: boolean;
  /**
   * 📋 THE ROW'S ⋯ MENU (simpler My Home, frame 2: Hub · Chat · Memories · Publish Story · Put away — the 25 Nov "card
   * opens its menu" is retired: the row's tap opens the dashboard). Organiser and helper only; an invited row has none
   * and opens the hub.
   */
  menu: UnihomeCardMenu | null;
};

/** What the row's ⋯ menu offers. Every href is a real address; a row the person may not open is absent. */
export type UnihomeCardMenu = {
  /** "Open your Event Hub" — the hub page itself (`/{slug}`), signed in, view only; null = no address yet (row disabled). */
  hubHref: string | null;
  chatHref: string;
  /** null = this helper was not given Photos (`memoriesKeptFromViewer`): the row is not drawn. */
  memoriesHref: string | null;
  /** Organisers only: the Story's publish step. `open` is the app's story gate (`storyGate`) — the day after the event. */
  story: { href: string; open: boolean } | null;
  /** Organisers only (`setEventArchived` gates on the couple seat): the last row, "Put away" / "Bring it back". */
  canPutAway: boolean;
  /** Organisers only (`deleteOwnEvent` refuses anyone else) — offered on a PUT-AWAY row only, under Bring it back. */
  canDelete: boolean;
};

/** One "Worth planning" day in Show & sort (frame 3) — the moment's own words and its create-flow hand-off. */
export type YoursWorth = {
  key: string;
  label: string;
  day: string;
  href: string;
  celebrationISO: string | null;
  forSelf: boolean;
  age: number | null;
};

export type UnihomeEvents = {
  /** Every event row — ahead (today's first, then soonest), celebrated, put away — in the board's own order. */
  rows: UnihomeEventCard[];
  /** False = the board's reads were refused: the head says so instead of counting. */
  counted: boolean;
  /** "N planning" — `planningCountOf` over the events ahead (the ONE reader; the Planning chip shows the same figure). */
  planning: number;
  /** "Worth planning" days; 'unread' = the read was refused. */
  worth: YoursWorth[] | 'unread';
};

export type UnihomeShop =
  | {
      kind: 'owner';
      id: string;
      name: string;
      initials: string;
      logoUrl: string | null;
      /** "N new" — the account's unread shop notices (`splitSheetUnread`). null = not read. */
      newCount: number | null;
      /** "X of Y cards online" (`readHomeCardCounts`). null = not read. */
      cards: { cards: number; online: number } | null;
    }
  | { kind: 'helper'; name: string; initials: string; logoUrl: string | null; canOpenShop: boolean }
  | { kind: 'create' }
  /** No shop, and the account may not open one. */
  | { kind: 'none' }
  /** A2-B2: the shops read was refused — said as such, never as "you have none" (and no Open-a-shop door either: a
   *  duplicate shop is permanent). */
  | { kind: 'unread' };

export type UnihomePeople = {
  /** People waiting on your answer (`waitingRequestCount`). null = not read, or People is not open. */
  asking: number | null;
};

/**
 * "Your photos" (frame 6) — the newest celebrated album's photo, when Memories holds anything. null = not read (the
 * row is not drawn: it is a door, not a fact); 'none' = Memories is empty (no row).
 */
export type UnihomeMemories = { photoUrl: string } | 'none' | null;

/** Initials for a face or a shop mark — up to two letters. */
export function unihomeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '·';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]!.charAt(0) + words[1]!.charAt(0)).toUpperCase();
}

/**
 * 🛍 HOME'S SHOP PART, BEFORE ANY READ OF ITS OWN — final check A2-B2. A refused shops read (or no switcher at all) is
 * `unread` ("Couldn't read your shop"), never `none` ("Yours shows here once you have one"). An owned shop returns
 * `null`: the server reader goes on to read that shop. Pure, so the rule is held by behaviour, not by source text.
 */
export function unihomeShopBeforeRead(
  switcher: {
    shopsMeasured?: boolean;
    context: { canOpenShop: boolean; shops?: readonly { name: string; logoUrl: string | null; owned?: boolean }[] };
  } | null,
): UnihomeShop | null {
  if (!switcher || switcher.shopsMeasured === false) return { kind: 'unread' };
  const shops = switcher.context.shops ?? [];
  if (shops.some((s) => s.owned)) return null;
  const helping = shops[0] ?? null;
  if (helping) {
    return {
      kind: 'helper',
      name: helping.name,
      initials: unihomeInitials(helping.name),
      logoUrl: helping.logoUrl,
      canOpenShop: switcher.context.canOpenShop,
    };
  }
  return switcher.context.canOpenShop ? { kind: 'create' } : { kind: 'none' };
}
