/**
 * Customer menu — the SINGLE canonical tree for an event's menu.
 *
 * ─── STAGE D: THE EVENT MENU IS FIVE ROWS (owner 2026-09-29) ─────────────
 * Owner, verbatim: *"so basically. this is what an event needs. Guestlist ·
 * Your Team · Event Hub Maker · Our Services (Papic, Live Studio, Gallery,
 * Patiktok, Music Maker)"* → *"include Setnayan AI (SAI) to our services"*;
 * and, for the phone: *"on mobile mode. we do not want that sub bottom nav
 * anymore. we want it to be simple and easy to manage"*. DECISION_LOG rows
 * "WHAT AN EVENT NEEDS — THE EVENT MENU BECOMES FOUR PILLARS (+ HOME)" and
 * "ON PHONES, NO SUB BOTTOM NAV — ONE SIMPLE BOTTOM BAR"; plan
 * `EVENT_HUB_BUILD_PLAN_2026-09-28.md` § "Stage D".
 *
 *     Home · Guest list · Your Team · Event Hub Maker · More Services
 *
 * The SAME five rows on the desktop rail, in the ☰ drawer and on the phone's
 * one bottom bar, in every phase (plan · day-of · after) and for every event
 * type. Every other screen is reached from INSIDE one of the five — each
 * pillar owns its parts in its own page (a PickMenu, never a second bar):
 *
 *   Guest list      → Guests · Hosts · Check-in   (`lib/pillar-parts.ts`)
 *   Your Team       → Your team · Budget           (`lib/pillar-parts.ts`)
 *   Event Hub Maker → Details (Schedule · Mood Board · Logo · …) + the stages
 *   More Services   → Setnayan AI · Papic · Live Studio · Music Maker ·
 *                     Patiktok — the ONE row that opens (2026-09-30)
 *                     (`lib/our-services.ts`)
 *
 * 🔑 A ROW THAT LEFT THE MENU STILL LIGHTS ITS HOME. Each pillar CLAIMS the
 * pages it now holds (`alsoMatch`), so `/budget` lights Your Team, `/hosts`
 * lights Guest list, `/studio/papic` lights Our Services and `/schedule` the
 * Event Hub Maker — the rail and the bar never show "you are nowhere".
 *
 * ✅ NO INTERIM ROW (train n, 2026-09-29). The Seat plan row is gone; since R4
 * (owner 2026-10-27/28) its home is Guests › Seats and `/seating` lands there
 * for everyone, so its pages — `/seating` and the 3D view
 * (`STUDIO_ABSORBED.pa3d`) — are claimed by Guests.
 *
 * ⚠ THE OLD PHASE-SWAPPING BAR IS RETIRED (plan 5 · day-of 5 · after 5, each a
 * different five — 2026-09-24). The owner's "simple and easy to manage" is one
 * bar that never rearranges itself under the thumb.
 *
 * Neutral module (no `'use client'`): the server layout and the client rail /
 * bar both import it. Icons cross the boundary as NAMES only — see
 * `EventMenuIconName`.
 */

import {
  ListChecks, BookUser, Store, AppWindow, Grip, Sparkles, Palette, Gem, Camera,
  QrCode, Images, Newspaper, Wallet, Music, Crown, CalendarDays, Armchair, Box,
  Radio, Clapperboard, Gift, UsersRound, CirclePlay, MessageSquareText,
  MessagesSquare, Scale, FileSignature,
  type LucideIcon,
} from 'lucide-react';
import type { MenuLifecyclePhase } from '@/lib/day-of-mode';
import { SUITE_NAV_ON } from './studio-hub';
import { isStoreShellWebOnlyPath } from './store-shell';

/* The Suite doorway flag + href come from `lib/studio-hub.ts` — one branch,
   read by every surface (it used to be re-typed here). */

/**
 * The phone bar's tab keys. 🔒 EVERY KEY IS THE KEY IT WAS: `home` · `guests`
 * · `explore` · `launch` · `studio` drive the registry slots
 * (`customer.bottom-nav.<key>`), badges and hideKeys, and each of those fails
 * SILENTLY on a rename. Only the WORDS moved (Overview → Home, Guests → Guest
 * list, Suite → Our Services).
 */
export type CustomerMenuKey = 'home' | 'guests' | 'explore' | 'launch' | 'studio' | 'memories';

export type CustomerMenu = {
  key: CustomerMenuKey;
  /** Fallback label/icon for surfaces that don't overlay the nav registry.
   *  The bottom nav resolves label/icon from the registry (navSlots) first. */
  label: string;
  icon: LucideIcon;
  href: string;
  /** BROAD active match — lights the bottom-nav TAB: the row's own claims,
   *  plus the claims of any rail row that has no tab of its own. */
  activeMatch: string | string[];
  activeMatchExact?: boolean;
  /** Exact-only landings beside the prefix claims (Home: its own address + the checklist). */
  activeMatchAlsoExact?: string[];
  /** Pages the tab lights but never keeps as its last view (`BottomNavItem.forgets`) — Today's service pages; the Hub's tool addresses (`…/launch?`). */
  forgets?: string[];
};

export type CustomerMenuCtx = EventMenuCtx & {
  /** Retained for callers; nothing on the one bar is time-gated any more. */
  dayOfOpen?: boolean;
  /** Retained for callers/other consumers; no row routes on it. */
  slug?: string | null;
};

/** An icon NAME. The tree carries names, never components: the product rows
 *  arrive from a SERVER layout, and a `LucideIcon` handed across the
 *  server→client boundary threw *"Functions cannot be passed directly to Client
 *  Components"* and took production down for ~7 hours on 2026-09-23. Each
 *  client surface resolves the name through `EVENT_MENU_ICONS` on its own side
 *  of the boundary — the `RailFocusIcon` pattern. */
export type EventMenuIconName =
  | 'overview' | 'papic' | 'galleries' | 'editorial'
  | 'team' | 'budget'
  | 'mood-board' | 'logo' | 'pakanta'
  | 'guests' | 'hosts' | 'hub'
  | 'schedule' | 'checkin' | 'seat' | 'plan3d' | 'live' | 'patiktok'
  | 'ai' | 'suite' | 'refer' | 'details' | 'product'
  /* Memories — the account bar's own glyph (`account-bottom-nav.tsx`: Sparkles), owner 2026-10-23. */
  | 'memories'
  /* The desktop rail's tool rows (Planner · Builder · Together · Studio) — see
     `RailTool.icon`. Named here so the rail draws from the SAME vocabulary as
     the event menu, not a second, private icon map. */
  | 'groups' | 'stories' | 'supplier-chat' | 'event-chat' | 'compare' | 'contracts';

/**
 * 🧭 THE FIVE DESTINATIONS WEAR ONE LINE FAMILY (owner 2026-10-07, DECISION_LOG
 * "THE BOTTOM NAV'S FIVE ICONS — THE OWNER'S PICK"; plan PR 4g). Owner,
 * verbatim, from a picker: *"Smart Home · Address Book · Store · Page · Grid"*
 * (Hub = the browser window, his "okay" over Page); Home re-picked as the
 * plain house the same day (*"that looks like a wifi home not a home"*).
 * Mapped to lucide, the app's own family:
 *
 *     Home → House · Guests → BookUser · Suppliers → Store ·
 *     Hub → AppWindow · More → Grip
 *
 * The phone bar and the desktop rail
 * all draw these. Before, the bar's Home was the FILLED
 * Setnayan mark among four line icons and Suppliers was a compass; the mark
 * stays in the top bar only. `bottom-nav-is-one-icon-family.test.ts` holds it.
 */
export const EVENT_MENU_ICONS: Record<EventMenuIconName, LucideIcon> = {
  /* ☑ Today wears the checklist glyph, as on the supplier side (owner 1 Dec 2026, answer 6 on the simpler event
     dashboard; it was the plain house since 2026-10-07). */
  overview: ListChecks,
  papic: Camera,
  galleries: Images,
  editorial: Newspaper,
  team: Store,
  budget: Wallet,
  'mood-board': Palette,
  logo: Gem,
  pakanta: Music,
  guests: BookUser,
  hosts: Crown,
  hub: AppWindow,
  schedule: CalendarDays,
  checkin: QrCode,
  seat: Armchair,
  plan3d: Box,
  live: Radio,
  patiktok: Clapperboard,
  ai: Sparkles,
  suite: Grip,
  refer: Gift,
  details: Sparkles,
  product: Sparkles,
  groups: UsersRound,
  stories: CirclePlay,
  'supplier-chat': MessageSquareText,
  'event-chat': MessagesSquare,
  compare: Scale,
  contracts: FileSignature,
  memories: Sparkles,
};

/** Each of the five tabs' icon NAME — the one place a tab key meets its glyph.
 *  (`CustomerMenuKey` is declared above; the keys are the registry slot keys.) */
export const PILLAR_TAB_ICON: Readonly<Record<CustomerMenuKey, EventMenuIconName>> = {
  home: 'overview',
  guests: 'guests',
  explore: 'team',
  launch: 'hub',
  studio: 'suite',
  memories: 'memories',
};

export type EventMenuRow = {
  key: string;
  label: string;
  href: string;
  icon: EventMenuIconName;
  /** Active-state prefix for the rail (defaults to `href`). */
  matchPrefix?: string;
  /**
   * Further route families this row claims — the pages it now HOLDS (a part
   * of a pillar, a service of Our Services, a product absorbed into it). Each
   * lights THIS row on the rail and its tab on the bar, exactly as its `href`
   * does. Plain strings: this crosses no boundary as anything else.
   */
  alsoMatch?: string[];
  /**
   * 📂 THE ONE ROW THAT OPENS (owner 2026-09-30, DECISION_LOG "THE SIDEBAR ROW
   * 'MORE SERVICES' EXPANDS TO THE FIVE"): only `studio` ever carries these —
   * the five `buildOurServices` cards, computed server-side and handed in as
   * `ctx.services`. Every other row stays a plain leaf (the 2026-07-15 lock).
   * `the-event-menu-is-one-tree.test.ts` holds "exactly one row has children".
   */
  children?: readonly EventMenuChild[];
  /**
   * 🧭 THE ROW'S DOOR IS A MENU, NOT A PAGE (owner 2026-10-02, tracker d1 —
   * the full-page More Services is gone). Its `href` is Home with the More menu
   * open (`studioHubHref`), so that href must claim NOTHING: Home's path would
   * otherwise light this row on every event page. It claims only its
   * `alsoMatch` (the product pages it holds).
   */
  menuDoor?: true;
};

/** One of the five services under More Services — PLAIN DATA (an icon NAME,
 *  never a component: this crosses the server→client boundary). */
/** `sub` — the small line under the label: a service's Setnayan name (owner d17, `lib/service-names.ts`). */
export type EventMenuChild = { key: string; label: string; sub?: string; href: string; icon: EventMenuIconName };

/** `event` = the event's name row (Event settings) · `pillars` = the five. */
export type EventMenuSectionKey = 'event' | 'pillars';

export type EventMenuSection = {
  key: EventMenuSectionKey;
  /** Always '' now — five plain rows need no headings. Kept on the type so a
   *  surface that draws a heading has one place to read it from. */
  label: string;
  rows: EventMenuRow[];
};

/** One Studio product row, as PLAIN DATA — exactly what `railToolsSignedIn`
 *  already returns (key · href · name), already gated for the event type. */
export type EventStudioRow = { key: string; href: string; name: string };

export type EventMenuCtx = {
  phase?: MenuLifecyclePhase;
  hideKeys?: string[];
  /** The event type has an Event Hub (`surfaceEnabled(profile, 'website')`).
   *  Off → no Event Hub Maker row, and the pages the Maker holds (Schedule,
   *  Mood Board, Logo, Editorial) are reached from Our Services instead — the
   *  page that keeps a tool "where there is no Maker" (`toolHasGoneHome`). */
  websiteEnabled?: boolean;
  /** ⚠ UNDEFINED MEANS SEATING — only an explicit `false` stops a row claiming
   *  `/seating` (a kind with no seating, whose /seating redirects home). */
  seatingEnabled?: boolean;
  /**
   * The event's Studio products, from `railToolsSignedIn({eventId, count: 1,
   * profile})` in `layout.tsx`. No product is a ROW any more — each is a card
   * on Our Services — but their pages are CLAIMED here so a product page
   * lights the pillar that holds it. Undefined → only the fixed routes are
   * claimed (this module must not pull the whole add-on catalogue into a
   * client bundle to guess). `the-event-menu-is-one-tree.test.ts` fails if the
   * layout stops passing it.
   */
  studioRows?: ReadonlyArray<EventStudioRow>;
  /**
   * Is this the App Store / Play Store shell? Resolved ONCE, server-side, by
   * `isStoreShellRequest()` in `layout.tsx`. When true, every row whose door
   * `lib/store-shell.ts` refuses is DROPPED from the tree — see
   * `storeShellRefusesMenuRow` below. Undefined → the web: nothing is dropped.
   */
  storeShell?: boolean;
  /**
   * The five services under the More Services row (Setnayan AI · Papic · Live
   * Studio · Music Maker · Patiktok), built in `layout.tsx` by
   * `buildOurServices` → `ourServicesMenuChildren` — the SAME cards the More
   * Services page draws. Computed there so this module never pulls the add-on
   * catalogue into a client bundle. Undefined → the row has no children.
   */
  services?: ReadonlyArray<EventMenuChild>;
};

/**
 * ─── THE STORE SHELL'S ONE ROSTER FILTER (2026-09-25) ─────────────────────
 * A refused row is never BUILT — a row hidden after paint left a blank slot in
 * the phone's grid (the Papic tab the owner saw on 2026-09-25). None of the
 * five pillars is refused today (Our Services filters its own cards), but the
 * filter stays at the one place every surface reads, so a future refusal
 * cannot reintroduce the blank slot.
 *
 * ⚠ THE REFUSED LIST IS NOT RESTATED. It is `isStoreShellWebOnlyPath` — the
 * same function middleware uses.
 */
export function storeShellRefusesMenuRow(href: string, storeShell: boolean | undefined): boolean {
  if (!storeShell) return false;
  return isStoreShellWebOnlyPath(href.split('#')[0]!.split('?')[0]!);
}

/**
 * ─── A PRODUCT WHOSE PAGES ANOTHER ROW HOLDS ──────────────────────────────
 * Every other product's pages are claimed by Our Services (its card is
 * there). These three live somewhere else, so they are claimed there:
 *
 *   pa3d        → Guests — the 3D view is the seat plan's own `List | 2D | 3D`
 *                 segment (owner 2026-09-24, "the 3D version is on the seatplan
 *                 already"), and the Seat plan is Guests › Seats (R4, owner
 *                 2026-10-28, "3D plan: yes, inside Seats").
 *   palogo      → the Event Hub Maker — Details › Logo (owner 2026-09-24/25:
 *                 "the logo maker lives in the editor").
 *   mood-board  → the Event Hub Maker — Details › Mood Board (owner
 *                 2026-09-29: "schedule, mood board and seat plan will be
 *                 inside").
 *
 * With no host row (no Maker for this kind, or no seating) the product falls
 * back to Our Services, whose page keeps the tool where there is no Maker.
 * 🔒 THE KEYS STAY (`pa3d`, `palogo`, `mood-board`) — they are the catalogue's.
 */
export const STUDIO_ABSORBED: Readonly<
  Record<string, { into: string; routes: (base: string) => string[] }>
> = {
  /* 🗂 R4: the 3D room is inside Guests › Seats (owner 2026-10-28, "3D plan: yes, inside Seats"); `/plan3d` and — since
     the final check's R5 (25 Nov) — `/seating/lab` forward there, so no address of its own is left to light. */
  pa3d: { into: 'guests', routes: () => [] },
  palogo: { into: 'launch', routes: (base) => [`${base}/monogram`] },
  'mood-board': { into: 'launch', routes: (base) => [`${base}/studio/mood-board`] },
  /* 🎬 R3: the Thank-You Video maker is a Memories page (owner 2026-10-27); its keepsake row is the door. */
  'thank-you': { into: 'memories', routes: () => [] },
};

/** Products no row claims: the Event Hub product IS the Maker row's page
 *  (one door, 2026-09-02), and `__all__` IS the Our Services row. */
const UNCLAIMED_PRODUCTS = new Set(['pawebsite', '__all__']);

/** Every path a row claims: its href, its `matchPrefix`, its `alsoMatch`. */
export function eventMenuRowClaims(r: EventMenuRow): string[] {
  return [r.menuDoor ? undefined : r.href.split('?')[0]!, r.matchPrefix, ...(r.alsoMatch ?? [])].filter(
    (m): m is string => !!m && m !== '__home__',
  );
}

/**
 * THE FIVE, in the owner's order — **Today · Guests · Suppliers · Memories · Hub** (BARS LOCKED 7 Nov 2026, THE ONE
 * BUILD spec §9 #3; Memories joined after Hub 2026-10-23 and moved before it 2026-11-08). The first tab's WORD is
 * Today; its key stays `home` (the route, the registry slots and the seen-marks all key on it).
 * `studio` stays in the list for an admin override that still names it; the tree never builds it.
 */
const PILLAR_ROWS = ['home', 'guests', 'explore', 'memories', 'launch', 'studio'] as const;

/**
 * THE tree. Every event-menu surface reads this — the rail, the ☰ drawer and
 * the phone's bottom bar.
 */
export function buildEventMenuSections(
  eventId: string,
  ctx: EventMenuCtx = {},
): EventMenuSection[] {
  const base = `/dashboard/${eventId}`;
  const hide = new Set(ctx.hideKeys ?? []);
  const maker = !!ctx.websiteEnabled;
  // The Seat plan's pages — held by Guests since R4 (owner 2026-10-27/28, "GUESTS = LIST · MAP · SEATS · MARCH": the
  // plan is Guests › Seats, its 3D room and the guests' map inside it). None where the kind seats nobody (its
  // /seating redirects home), so no row claims a door that is not there.
  const seatPages = ctx.seatingEnabled !== false ? [`${base}/seating`] : [];

  const rows = new Map<string, EventMenuRow>();
  const put = (r: EventMenuRow) => rows.set(r.key, r);

  // The event's own row (`personalization`). NO SURFACE DRAWS IT AS A ROW: the rail drops the `event` group (owner
  // 2026-10-23, `one-door-to-event-details.test.ts`), and the ☰'s event MARK is the door — to Home's ⚙ Event Settings
  // (owner 2026-10-30, *"that shoud be inside home settings"*), not this href. It stays in the tree so /details still
  // resolves to a key (it lights nothing, since nothing draws it).
  put({ key: 'personalization', label: 'Event Details', href: `${base}/details`, icon: 'details' });

  // HOME — the event's front page. Sentinel matchPrefix: every other event
  // route shares `${base}/`, so only the exact pathname may light it.
  //
  // 🏠 …AND, SINCE MORE LEFT THE MENU (owner 22 Oct 2026, "Yes remove more"), Home holds what More held:
  // the services live on Home › Your services, so their pages (Studio products, Galleries) light Home —
  // never nowhere. Where there is no Maker it also holds the pages the Maker would have.
  put({
    key: 'home',
    // "Today" since 2026-11-08 (THE ONE BUILD: *"Home → Today"*) — the word only; the key and the route stay.
    label: 'Today',
    href: base,
    icon: PILLAR_TAB_ICON.home,
    matchPrefix: '__home__',
    alsoMatch: [
      `${base}/studio`,
      // 💰 The Budget is Home's page since 2026-11-01 (owner: *"Okay place it in home"*): Home › Budget opens it.
      `${base}/budget`,
      // 📅 …and the Schedule (owner 2026-11-02, "BOOKED IS JUST THE TEAM": *"no just schedule"*) — Home › Schedule
      // opens it, for every event; it is no longer the Maker's Details › Schedule.
      `${base}/schedule`,
      ...(maker ? [] : [`${base}/story`]),
    ],
  });

  // GUEST LIST — the people room: Access and Check-in are columns of the list
  // (F2 cut its parts row), and the pages about the same people light it.
  put({
    key: 'guests',
    // "Guests" (owner 2026-09-30/10-01) — "Guest list" 2026-09-29 → 2026-09-30.
    // Rail, ☰ and phone bar alike.
    label: 'Guests',
    href: `${base}/guests`,
    icon: PILLAR_TAB_ICON.guests,
    // 🙏 Sponsors are people on this list too (principal/secondary sponsors), so their page lights Guests and the
    // pinned row names it (`Guests · Sponsors`) — design template rule 1, owner-approved 14 Nov 2026.
    alsoMatch: [`${base}/hosts`, `${base}/event-qr`, `${base}/people`, `${base}/sponsors`, ...seatPages],
  });

  // SUPPLIERS — "Your Team" until 2026-10-01 (owner: "Home - Guests - Suppliers - Hub - More"). It lit /budget
  // while the Budget was drawn inside it (2026-09-29 → 2026-11-01); the Budget is Home's page now, so Home lights it.
  put({
    key: 'explore',
    label: 'Suppliers',
    href: `${base}/vendors`,
    icon: PILLAR_TAB_ICON.explore,
    // 👷 Manpower is crew the couple's suppliers send, so its page lights Suppliers and the pinned row names it
    // (`Suppliers · Manpower`) — design template rule 1, owner-approved 14 Nov 2026.
    // 💬 The supplier chats and their contracts are this tab's too (2 Dec 2026, owner-approved sidebar rule): no tab lit
    // on them before, and the rail opens them under Suppliers (`lib/rail-sub-rows.ts`).
    alsoMatch: [`${base}/manpower`, `${base}/messages`, `${base}/contracts`],
  });

  // HUB — the Event Hub Maker, one row, one word, every phase (key `launch`,
  // 2026-09-02). "Event Hub Maker" until 2026-10-01, when the owner named the
  // menu "Home - Guests - Suppliers - Hub - More" for the bar AND the rail. Never
  // the bare "Event Hub" — that is the GUEST site.
  // `matchPrefix` claims the /website family; `/story` is its Post Event;
  // `/schedule` left it on 2026-11-02: the Schedule is Home's own page (the Maker still draws it inside Details).
  if (maker) {
    put({
      key: 'launch',
      label: 'Hub',
      href: `${base}/launch`,
      icon: PILLAR_TAB_ICON.launch,
      matchPrefix: `${base}/website`,
      alsoMatch: [`${base}/story`],
    });
  }

  // MEMORIES — this event's photos and clips, the SAME gallery as account-level Memories
  // (owner 2026-10-23: *"Memories = this event's gallery"*, prototypes/event_bar_memories_tab_2026-10-23.html).
  // A fifth tab after Hub, every phase, every event type. It holds `/galleries` (the after-day hub of
  // this event's photo sources), which Home held only because nothing else did.
  put({
    key: 'memories',
    label: 'Memories',
    href: `${base}/memories`,
    icon: PILLAR_TAB_ICON.memories,
    // RW-315: the living-memory page and its Story Assignments are Memories pages — they light Memories and wear its
    // pinned row (they lit nothing and drew no row).
    alsoMatch: [`${base}/galleries`, `${base}/alaala`, `${base}/alaala/assignments`],
  });

  // MORE SERVICES — the menu of the five services (it was a page, /suite,
  // until the owner removed it 2026-10-02: "the More menu is the one place").
  // Its door is Home with the menu open (`studioHubHref`, `menuDoor`), and it
  // holds Galleries and every product page no other row holds. Where there is
  // no Maker, it also holds the pages the Maker would have.
  // "Our Services" → "More Services" (owner 2026-09-30: *"it cannot be our
  // services since we have the guestlist, your team and event hub maker on the
  // sidebar which is also our services"*). 🔒 The KEY stays `studio`.
  /*
    🍎 THE APP HAS NO MORE (owner 2026-10-21, testing TestFlight build 5:
    *"pressing more on the bottom nav jumps me to home. but i do not see the
    other services there"* → *"if all is at home already, then we can remove
    more"*). In the store shell all five services are paid and all dropped
    (`STORE_SHELL_HIDDEN_ADDON_KEYS`, App Review 3.1.1), so this row had no
    children and its door was Home `?more=services` — a tab that only re-opened
    Home. It is not built in the app: the bar is Home · Guests · Suppliers ·
    Hub, and the iPad rail and the ☰ drawer lose the same dead row. (The web
    kept it until 22 Oct 2026 — below.)
  */
  /*
    🚫 NO MORE — ON THE WEB EITHER (owner 22 Oct 2026, verbatim *"Yes remove more"*, after every event
    type was put on the wedding's bar). The app lost it on 2026-10-21 (above); the web now does too, so
    the bar is Home · Guests · Suppliers · Hub everywhere, and the iPad/desktop rail and the ☰ drawer
    lose the "More Services" row with it (supersedes the 2026-10-01 web More and the 2026-10-08
    "desktop More opens the pop-up"). Nothing it listed is lost — every service has its row on Home ›
    Your services on the web (`homeServices` / `homePaidFacts`, the same catalogue and `offered` rule),
    held by `the-app-bar-has-no-more.test.ts`. The `studio` KEY and its registry slots stay (an admin
    override still resolves); the row is simply never built, so its product pages light no tab.
    `ctx.services` is no longer read by the tree.
  */
  // THE PRODUCTS' PAGES — claimed by whichever row holds them.
  const claim = (key: string, paths: string[]) => {
    const host = rows.get(key);
    if (!host) return false;
    host.alsoMatch = [...new Set([...(host.alsoMatch ?? []), ...paths])];
    return true;
  };
  for (const t of ctx.studioRows ?? []) {
    if (UNCLAIMED_PRODUCTS.has(t.key)) continue;
    const own = t.href.split('?')[0]!;
    const absorbed = STUDIO_ABSORBED[t.key];
    if (absorbed && claim(absorbed.into, [own, ...absorbed.routes(base)])) continue;
    claim('home', absorbed ? [own, ...absorbed.routes(base)] : [own]);
  }

  // 🍎 A row the store shell refuses is never built — `storeShellRefusesMenuRow`.
  const refused = (r: EventMenuRow) => storeShellRefusesMenuRow(r.href, ctx.storeShell);
  const pick = (keys: readonly string[]): EventMenuRow[] =>
    keys.flatMap((k) => {
      const r = rows.get(k);
      return r && !hide.has(k) && !refused(r) ? [r] : [];
    });

  const sections: EventMenuSection[] = [
    { key: 'event', label: '', rows: pick(['personalization']) },
    { key: 'pillars', label: '', rows: pick(PILLAR_ROWS) },
  ];
  // An empty section is dropped here, so no surface can draw over nothing.
  return sections.filter((s) => s.rows.length > 0);
}

/** Every row of the tree, in reading order. */
export function eventMenuRows(sections: EventMenuSection[]): EventMenuRow[] {
  return sections.flatMap((s) => s.rows);
}

/**
 * ─── THE PHONE BAR'S ONE SHORT WORD ─────────────────────────────────────
 * The bar and the rail say the SAME words in the same order (owner
 * 2026-10-01, DECISION_LOG "THE BOTTOM BAR IS HOME · GUESTS · SUPPLIERS · HUB
 * · MORE") — save one: the rail's "More Services" row is "More" on the bar.
 * This map is the ONE place a phone word may differ from its row;
 * `the-phone-has-one-bottom-bar.test.ts` fails on any other difference.
 * (Where the Suite flag is off the row says "Studio", and so does the tab.)
 */
export const PHONE_BAR_SHORT: Readonly<Partial<Record<CustomerMenuKey, string>>> = {
  ...(SUITE_NAV_ON ? { studio: 'More' } : {}),
};

/**
 * THE PHONE'S ONE BOTTOM BAR — the five, picked out of the one tree, the same
 * in every phase (owner 2026-10-01):
 *
 *     Home · Guests · Suppliers · Hub · More
 *
 * Every label and href comes from `buildEventMenuSections`, so a tab and its ☰
 * row can never say two words for one page — except "More" (`PHONE_BAR_SHORT`).
 * A tab lights across every page its row claims.
 *
 * 📂 THE BAR HAS NO SUB-ROWS. More Services' five children are the rail's;
 * on the phone the "More" tab opens a chooser sheet with the same five
 * (`CustomerBottomNav` → `more-services-sheet.tsx`, owner 2026-09-30).
 *
 * 🔑 NOTHING DOCKS ABOVE IT, AND NOTHING FLOATS IN IT. No section sub-nav, no
 * moment strip (owner 2026-09-29), and no round button over the bar (owner
 * 2026-10-01: *"this will be gone, correct? we only have our simple bottom
 * nav?"*) — a pillar's parts and actions live INSIDE its page.
 * `the-phone-has-one-bottom-bar.test.ts` holds that.
 */
export function buildCustomerMenuTree(
  eventId: string,
  ctx: CustomerMenuCtx = {},
): CustomerMenu[] {
  const base = `/dashboard/${eventId}`;
  const phase = ctx.phase ?? 'plan';
  const all = eventMenuRows(buildEventMenuSections(eventId, ctx));
  const byKey = new Map(all.map((r) => [r.key, r]));

  return PILLAR_ROWS.flatMap((key): CustomerMenu[] => {
    const r = byKey.get(key);
    if (!r) return [];
    const label = PHONE_BAR_SHORT[key] ?? r.label;
    if (key === 'home') {
      return [
        {
          key,
          label,
          icon: EVENT_MENU_ICONS[r.icon],
          href: r.href,
          // Its own address and the checklist (Home's "View your full checklist") EXACTLY — every event
          // page shares `${base}/` — plus, as prefixes, the service pages it holds since More left.
          // ⚠ Never `${base}` itself as a prefix — that would light Home on every event page.
          activeMatch: [...new Set(eventMenuRowClaims(r))].filter((p) => p !== base),
          activeMatchAlsoExact: [base, `${base}/checklist`],
          // 🔁 …and the service pages it lights (`/studio/…`, More's old pages) are never Today's "last view": a visit to
          // Event services must not turn the Today tab into a door to a store page (Walkthrough 5 C2, 1 Dec 2026).
          forgets: [`${base}/studio`],
        },
      ];
    }
    return [
      {
        key,
        label,
        icon: EVENT_MENU_ICONS[r.icon],
        // After the day, Suppliers opens on the suppliers who worked it, each
        // with its review chip — the SHIPPED deep link (2026-06-12).
        href: key === 'explore' && phase === 'after' ? `${r.href}?tab=build` : r.href,
        activeMatch: [...new Set(eventMenuRowClaims(r))],
        // 🔁 The Hub tab lands on the Hub page, never back inside the last Maker tool (F2, 1 Dec 2026): it keeps
        // `/launch` and its scroll, but forgets any `/launch?tool=…` / `?stage=…` address (an entry ending in `?`).
        ...(key === 'launch' ? { forgets: [`${r.href}?`] } : {}),
      },
    ];
  });
}
