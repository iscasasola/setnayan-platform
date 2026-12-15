/**
 * THE EVENT-SITE NAVIGATION RESOLVER.
 *
 * One bar. Five slots. It resolves for whoever is holding the phone and for how
 * close the wedding is. Not four different menus — one shape everybody learns
 * once, whose slots fill with what that person can actually use and EMPTY when
 * there is nothing honest to put in them.
 *
 * ── WHY THIS IS A PURE FUNCTION AND NOT A COMPONENT ─────────────────────────
 * Every rule below is an owner ruling, and rulings are what regress. Keeping
 * them in one testable place means the next person changing the bar has to
 * change a decision, not a layout — and the test tells them which decision.
 *
 * ── THE RULINGS IT ENCODES (owner, 2026-08-03) ──────────────────────────────
 *
 *  1. "the couple always have their papic. since they can take photos anytime"
 *     → the couple's camera is UNCONDITIONAL. No phase, no switch removes it.
 *
 *  2. "the papic service will always run but the host of the event has the
 *     power to allow use and not allow use"
 *     → for everyone else the gate is the HOST'S SWITCH, not the calendar. And
 *       when it is closed the slot is still DRAWN, locked — because the camera
 *       is part of what the invitation promises. Never silently absent, never
 *       a dead button.
 *
 *  3. "gallery will be optional if the couple allows which chapters are
 *     viewable in public" … "not see at all"
 *     → when no chapter is public the Gallery slot is NOT DRAWN for anyone but
 *       the couple.
 *
 *     🔑 THE ASYMMETRY IS DELIBERATE, and it is the subtlest thing here: a
 *     LOCKED camera reveals a FEATURE that is coming, which is fine to promise.
 *     A greyed-out Gallery would reveal that PHOTOGRAPHS EXIST AND ARE BEING
 *     WITHHELD — the very thing the couple asked to keep private. So the rule
 *     is: ANNOUNCE FEATURES, HIDE CONTENT.
 *
 *  4. "papic button as well" — on the day a guest needs BOTH the camera and the
 *     broadcast. An earlier draft let Watch take the Gallery slot; that made the
 *     gallery vanish the moment a livestream began. Watch earns its own slot.
 *
 *  5. "there are vendors of a specific category that has special functions.
 *     these functions does not always show. it only shows when they have that
 *     service for the event"
 *     → a supplier's last slot carries only the kit their booked category
 *       unlocks on THIS event, and it is a SET: one person can hold two
 *       ("there is a stylist and an emcee both in 1 service", 2026-08-01).
 *
 * ── AFTER THE DAY (owner, 2026-09-25 — "POST EVENT — OWNER ANSWERS TO FABLE'S
 *    FIVE"; strategy §6, `POST_EVENT_SCENES_STRATEGY_2026-09-25.md`) ──────────
 *
 *  E1. "yes" to the one five-slot bar, filled for after the day:
 *      Recap · Film · Suppliers · Gallery · Me (the couple: Manage). A slot
 *      with nothing behind it is NOT DRAWN — the rest widen, never a dead tab.
 *      "Suppliers", never "Vendors" (owner 2026-09-27).
 *  E2. "no more camera since that event is done" → after the day a GUEST and a
 *      STRANGER have no Camera slot at all; THE COUPLE KEEPS THEIRS (ruling 1
 *      stands — it is still unconditional). This supersedes ruling 2's "drawn
 *      locked" for the `after` phase only: the invitation's camera promise is
 *      spent once the day is over, and a locked camera on the recap reads as
 *      broken. Before the day and on the day, ruling 2 is unchanged.
 *      ⚖ Six doors for the couple (Film · Suppliers · Camera · Gallery ·
 *      Manage) would break the five-slot shape, so Suppliers — a scroll within
 *      the page they are editing — yields first for them.
 *
 * ── PAPIC ON = A CAMERA TAB ON EVERY STAGE (owner, 2026-10-30 — DECISION_LOG
 *    "PAPIC ON = A CAMERA TAB ON EVERY STAGE", points 1 and 2) ───────────────
 *
 *  P1. "when papic is on. no matter what event hub stage it is, it will add the
 *      camera menu" → while the host's Papic switch is OPEN (`hostAllowsCamera`
 *      — the same `eventPapicGuestActive` answer the camera button follows) and
 *      the caller built the camera's address, an invited guest's bar carries a
 *      LIVE Camera on Save the Date, the Invitation, The Day AND Post Event. It
 *      widens 2026-10-14 ("early shooting adds a Camera tab", which needed "Let
 *      guests shoot now"), and on Post Event it narrows E2 to "Papic is off".
 *      Papic OFF → before the day and after it there is no Camera (the stage's
 *      list decides, as before); on the day ruling 2's LOCKED camera stands.
 *      Strangers and suppliers are unchanged: no camera.
 *
 * ── ONE BAR ON THE DAY (controller under owner delegation, 20 Nov 2026 —
 *    DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN, APPROVED") ────
 *
 *  C2. The Day keeps ONE bar, Live · Home · Camera · Memories · Me: the
 *      `/[slug]/hub` second bar is gone (`hub/page.tsx` sends its visitor to the
 *      matching tab here) and Watch lives inside Live. The Post Event bar is left
 *      as shipped (DECISION_LOG "POST EVENT LEAVES THE EVENT HUB" (2)).
 *
 *  P2. "when there is already existing papic shots or uploaded photos via
 *      papic, the memories will be available" → `memoriesHasPhotos` (the
 *      event's Papic frames, `countGalleryFrames` — shots AND uploads, with the
 *      grid's own filters): at least one opens a guest's Memories on the day
 *      and after it even with no public chapter; NONE, and nothing else drawn
 *      there, means no Memories tab for anyone — never an empty page. Unknown
 *      (not asked, or the count was refused) → the rules above, unchanged.
 *
 * ── NAMING LOCK ─────────────────────────────────────────────────────────────
 * The photo slot is "Gallery", NEVER "Photos" — `site-menu.ts` carries the
 * owner rename. Labels are one word because a nav label that wraps grows its
 * slot and tilts the whole bar.
 */

import type { DayOfPhase } from '@/lib/day-of-mode';
import { hubTabHref } from './hub-tabs';

/** Who is holding the phone. */
export type NavViewer =
  | { kind: 'public' }
  | { kind: 'guest' }
  | { kind: 'couple' }
  /** A booked supplier, with the kits their category unlocks on this event. */
  | { kind: 'vendor'; kits: readonly VendorKit[] };

/** The three shipped day-of specializations (lib/vendor-specialization-gate.ts). */
export type VendorKit = 'floor_command' | 'song_desk' | 'stage_script';

/** How close the wedding is. */
export type NavPhase = 'before' | 'day' | 'after';

/**
 * WHICH MOMENT IS IT? — the one mapping from the site's clock to the bar's.
 *
 * 🚨 WHY THIS IS NOT `dayOfPhase` ALONE, WHICH IS WHAT IT USED TO BE.
 *
 * `DayOfPhase` is a WINDOW, not a timeline. Its four values are:
 *
 *     pre   T-3d .. T-12h
 *     live  T-12h .. T+36h
 *     post  T+36h .. T+60h        ← two and a half days, then it stops
 *     inactive  EVERYTHING ELSE   ← both "months before" AND "the week after"
 *
 * The bar used to read `live → day`, `post → after`, everything else `before`.
 * So on the Thursday after a Saturday wedding the site flipped back to
 * `before`: the Gallery slot — the one thing a guest opens the page for now —
 * was not drawn, Home stopped saying "Recap", and the run-up tabs (Details,
 * Story) came back on a page that is a memorial. Nothing failed; the bar simply
 * believed the wedding had not happened yet.
 *
 * 🔑 THE SECOND INPUT IS THE BODY THE PAGE IS ACTUALLY RENDERING. When the site
 * has entered its post-event recap, the wedding is behind us — by definition,
 * because that is the same verdict that put the recap on the screen. Deriving
 * the bar's moment from the page's own moment is what stops the two disagreeing
 * a third time (they have already done so twice in two days).
 *
 * ⚠ `post` is kept as an independent `after` trigger rather than being folded
 * into `isRecapBody`: the recap body additionally requires the website-phases
 * switch, and a wedding that ended yesterday is over whether or not that switch
 * is on.
 */
export function navPhaseFor(input: {
  dayOfPhase: DayOfPhase | null | undefined;
  /** Is the page rendering the post-event editorial recap right now? */
  isRecapBody: boolean;
}): NavPhase {
  if (input.dayOfPhase === 'live') return 'day';
  if (input.dayOfPhase === 'post' || input.isRecapBody) return 'after';
  return 'before';
}

/**
 * 📱 `live` is The Day's first tab (owner 2026-09-30, "THE DAY'S MENU HAS FIVE:
 * LIVE · WELCOME · CAMERA · GALLERY · ME"). `home` stays the guest's own page —
 * "Welcome" — on the Invitation AND on the day, so the keys keep meaning one
 * thing each. `schedule` and `watch` are no longer drawn (the day's Live carries
 * the programme and the stream); the keys stay so an old value still types.
 */
export type NavSlotKey = 'live' | 'home' | 'details' | 'schedule' | 'story' | 'film' | 'suppliers' | 'camera' | 'watch' | 'gallery' | 'me';

export type NavSlot = {
  key: NavSlotKey;
  /** One word. Never wraps. */
  label: string;
  /** `locked` is drawn but not pressable, and MUST carry a reason. */
  state: 'live' | 'locked';
  /** Why it is locked — shown to the viewer. Absent when live. */
  lockedReason?: string;
  /**
   * Where the slot goes. An in-page `#anchor` for the sections of the site
   * itself; a real path for the ones that LEAVE (the camera, the broadcast).
   * Carried here so the bar renders slots without knowing any routing — the
   * rules live in one tested place, and a component cannot quietly invent a
   * destination the rules never sanctioned.
   */
  href: string;
  /**
   * 📋 The topic the slot's icon is, when it is not its key (owner 2026-12-07, Q6: the day's `home` reads "Details",
   * so it wears Details' one icon — one icon per topic). Absent: the key's own.
   */
  icon?: NavSlotKey;
};

export type NavInput = {
  viewer: NavViewer;
  phase: NavPhase;
  /** The host's Papic switch. Irrelevant for the couple, who always have theirs. */
  hostAllowsCamera: boolean;
  /** Has the couple made at least one gallery chapter public? */
  anyChapterPublic: boolean;
  /**
   * 🖼 EARLY SHOOTING (owner 2026-10-14, DECISION_LOG 🖼, "Only their own
   * shots"): before the day, the host has "Let guests shoot now" on and the
   * guest camera gate is open. An invited guest's bar then also carries
   * Gallery — and it holds THEIR OWN shots only (`your-shots-gallery.tsx`):
   * nobody else's photo and no public chapter before the day. Absent/false →
   * the bar is unchanged. Never for a stranger, a supplier or the couple.
   */
  earlyOwnShots?: boolean;
  /**
   * 🖼 MEMORIES OPENS ONCE THERE ARE PHOTOS (owner 2026-10-30, P2): does the
   * event hold at least one Papic shot or Papic upload (`countGalleryFrames`
   * > 0)? `true` → an invited guest's Memories is drawn on the day and after
   * it, public chapter or not. `false` → NO Memories tab for anyone unless the
   * page already draws photographs there (`anyChapterPublic`) — never an empty
   * page. Absent/null → not known (not asked, or the count was refused): the
   * rules decide exactly as before; a refused read is never a confident zero.
   */
  memoriesHasPhotos?: boolean | null;
  /**
   * 🖼 Does this page draw the Memories section it would point at? FALSE (the after-day recap draws no photos for this
   * reader — not published to them, or none) → no Memories tab: a tab only when its section is drawn (walk fault F2,
   * 8 Dec 2026). Absent = drawn, every caller written before it unchanged.
   */
  galleryDrawn?: boolean;
  /** Did the couple write a story section? */
  hasStory?: boolean;
  /** Is a details section actually on the page? Without this the Details tab
   *  was pushed unconditionally and scrolled to an anchor that did not exist —
   *  a tab that does nothing when tapped. */
  hasDetails?: boolean;
  /** Is there a schedule to show on the day? (On the Day's "Schedule" tab —
   *  owner 2026-09-27, "EACH STAGE DOES ONE JOB".) Absent → assumed. */
  hasSchedule?: boolean;
  /** Is a broadcast running right now? Since 2026-09-30 the stream is part of
   *  the day's Live tab, never a tab of its own — kept on the input so callers
   *  keep saying it, and no rule reads it. */
  liveBroadcast: boolean;
  /** 🏠 THE DAY'S WELCOME (owner 2026-09-30): does this reader have a Welcome on
   *  the day — their table, their look, the couple's reminders, E-Gifts? A tab
   *  with nothing behind it is not drawn. Absent → assumed. */
  hasWelcome?: boolean;
  /**
   * 📱 EACH TAB ITS OWN PAGE (owner 2026-09-30, `hub-tabs.ts`): the page shows
   * one tab at a time, so each in-page tab goes to its own address
   * (`?tab=<key>`) instead of a `#jump-mark` on one long page — The Day.
   *
   * 📜 `'one-page'` — THE INVITATION AND SAVE THE DATE (owner 2026-10-15, "ONE
   * PAGE … THE BOTTOM BAR JUMPS TO SECTIONS · ME STAYS ITS OWN PAGE"): the
   * sections keep their `#jump-mark`, and only Me goes to its own address
   * (`?tab=me`, `hubTabHref(key, true)`).
   *
   * Absent/false → the anchors, for the pages that are one scroll with no
   * pages at all (the story after the day, the Maker's canvas).
   */
  tabbed?: boolean | 'one-page';
  /**
   * 📖 AFTER THE DAY — does the recap DRAW a film scene, and a team scene?
   * Resolved by the caller through the SAME predicates the recap renders with
   * (`editorial/post-event-bar-facts.ts`), so a slot can never point at a scene
   * the page did not draw. Absent → neither (no Film, no Suppliers).
   */
  postEvent?: { film: boolean; suppliers: boolean };
  /** Where each leaving slot goes, resolved by the caller (it knows the slug,
   *  the guest's token and whether a paid roll exists). A missing destination
   *  means the caller could not build one — the slot then LOCKS rather than
   *  pointing nowhere. */
  destinations?: {
    camera?: string | null;
    watch?: string | null;
    join?: string | null;
    /** 📖 After the day: the film's open-up (`#open-film`, `openUpHash`). */
    film?: string | null;
    /** 📖 After the day: the first team scene's anchor. */
    suppliers?: string | null;
    /**
     * 🖼 THE COUPLE'S OWN MEMORIES PAGE (owner 15 Dec 2026, "fix it": the host's bar is never shorter than an invited
     * guest's). Where the couple's page draws no Memories section of its own (`galleryDrawn === false`, or before the
     * day), their Memories tab LEAVES for it — the whole album is theirs — instead of a mark that goes nowhere.
     */
    memories?: string | null;
  };
  /** 🧭 The STAGE's allow-list (`STAGE_BAR[stage].slots`, `stage-bar.ts`) — the
   *  one per-stage config. A slot the stage does not list is never drawn; the
   *  rules below still decide the rest. Absent → every slot the rules allow. */
  stageSlots?: readonly NavSlotKey[];
};

/** In-page anchors, mirroring SITE_MENU_ANCHORS. `welcome` is the day's
 *  Welcome, which is not at the top of the day's page (Live is). */
const ANCHOR: Record<'home' | 'welcome' | 'details' | 'story' | 'gallery' | 'me', string> = {
  home: '#site-home',
  welcome: '#site-welcome',
  details: '#site-details',
  story: '#site-story',
  gallery: '#site-gallery',
  me: '#site-me',
};
const IN_PAGE_ANCHORS: readonly string[] = Object.values(ANCHOR);

/** One-word kit labels — the nav cannot hold "Script & cues" (it wraps). */
const KIT_SLOT_LABEL: Record<VendorKit, string> = {
  floor_command: 'Floor',
  song_desk: 'Songs',
  stage_script: 'Script',
};

/**
 * Resolve the bar. Returns an ORDERED list of AT MOST FIVE slots; anything a
 * viewer cannot use is simply not returned, so the remaining slots widen rather
 * than leaving a hole or a dead button.
 */
/** 📋 The day's second tab's word (owner 2026-12-07, Q6). Its key stays `home`. */
export const DAY_DETAILS_TAB_LABEL = 'Details';

export function resolveSiteNav(input: NavInput): NavSlot[] {
  const { viewer, phase, hostAllowsCamera, anyChapterPublic } = input;
  const dest = input.destinations ?? {};
  const hasStory = input.hasStory ?? false;
  const isVendor = viewer.kind === 'vendor';
  const isCouple = viewer.kind === 'couple';
  const slots: NavSlot[] = [];

  // 1 — HOME. Always present; its name follows the phase. Before the day it
  //     is "Welcome" — the guest's own page (owner 2026-09-30, verbatim: *"on
  //     Invitation, the menu is Welcome - Details - Our Love Story - Me"*). The
  //     key and the anchor stay `home`: only the word changed.
  //
  // 📱 ON THE DAY: LIVE, THEN WELCOME (owner 2026-09-30, verbatim: *"Live -
  //     Welcome - Camera - Gallery - Me"*, after being told the day was missing
  //     the guest's table and E-Gifts). Live is what's on now and next, the
  //     stream and the wall — it replaces "Now", "Schedule" and "Watch", which
  //     were three tabs for one moment. Welcome is the guest's own page on the
  //     day (their table, their look, the reminders, E-Gifts) — the same `home`
  //     key as the Invitation's Welcome, because it is the same page idea. A
  //     supplier gets no Welcome: it is a guest's page.
  //
  // 🏠 THE TAB'S WORD IS NOW "Home" (owner 2026-10-14, DECISION_LOG 2026-10-14
  //     "Home"): every phase where the bar read "Welcome" now reads "Home" — the
  //     six-tab early bar must fit a 320 px phone. Only the TAB's word moved: the
  //     page and section titles that say Welcome stay, the key stays `home`, and
  //     after the day it is still "Recap".
  //
  // 📋 ON THE DAY THE SECOND TAB IS "Details" (owner 2026-12-07, "OK all" on
  //     `qr_ticket_and_event_day_2026-12-07_fable.html` frame C3, Q6: *"'Details'
  //     replaces the day's Home tab. Bar stays five."*). On the day Live is what
  //     a guest can do now; this tab holds everything from the invitation, in one
  //     page (where, the look, what to bring, E-Gifts). Only the WORD moved: the
  //     key stays `home`, so `?tab=home` and every old link still land.
  if (phase === 'day') {
    slots.push({ key: 'live', label: 'Live', state: 'live', href: ANCHOR.home });
    if (!isVendor && (input.hasWelcome ?? true)) {
      slots.push({ key: 'home', label: DAY_DETAILS_TAB_LABEL, state: 'live', href: ANCHOR.welcome, icon: 'details' });
    }
  } else {
    slots.push({
      key: 'home',
      label: phase === 'after' ? 'Recap' : 'Home',
      state: 'live',
      href: ANCHOR.home,
    });
  }

  // 2 — DETAILS before the day; a supplier's "Cues" on any day. (No Watch and
  //     no Schedule tab on the day any more — both live inside Live.)
  if (phase === 'before' && (input.hasDetails ?? true)) {
    slots.push({ key: 'details', label: 'Details', state: 'live', href: ANCHOR.details });
  } else if (isVendor) {
    slots.push({ key: 'details', label: 'Cues', state: 'live', href: ANCHOR.details });
  }

  // 2½ — AFTER THE DAY: FILM, then SUPPLIERS (E1). Each only when the recap
  //     actually drew that scene AND the caller built its landing — never a
  //     locked stand-in: an absent film is content, and content is hidden, not
  //     announced (rule 3).
  const after = input.postEvent;
  if (phase === 'after' && !isVendor && after?.film && dest.film) {
    slots.push({ key: 'film', label: 'Film', state: 'live', href: dest.film });
  }
  if (phase === 'after' && !isVendor && after?.suppliers && dest.suppliers) {
    slots.push({ key: 'suppliers', label: 'Suppliers', state: 'live', href: dest.suppliers });
  }

  // 3 — STORY. The couple's own words, before the day only: once the wedding is
  //     happening, Live/Welcome/Camera/Gallery are what a guest needs, and the bar
  //     holds five.
  if (phase === 'before' && !isVendor && hasStory) {
    // ❤️ "Story" with a heart (owner 2026-10-14, "(heart) Story?") — the TAB's word, so
    // it never truncates in a six-tab bar; the page/section title stays "Our Love
    // Story" (owner 2026-09-30). The key stays `story`.
    slots.push({ key: 'story', label: 'Story', state: 'live', href: ANCHOR.story });
  }

  // 3½ — NO RSVP TAB. ⚖ Owner 2026-09-30: *"RSVP does not have 4 tabs under"*
  //     — the guest menu is Welcome · Details · Our Love Story · Me, always.
  //     The RSVP tab (which replaced Me until the guest answered) is gone: the
  //     reply is reached from the page itself, and the RSVP screens carry no
  //     bottom menu at all. It supersedes 2026-09-27 "RSVP then Me replaces it".

  // 🔒 THE STRANGER — the general link, no key (owner 2026-09-26, "TWO LEVELS OF
  //    ACCESS"; 2026-09-27: *"a stranger on the general link sees only Home ·
  //    Details · Story — no locked RSVP/Me tabs; 'Get inside' is the one way
  //    in"*). No camera, no Me/Join: the camera is inside content, and a tab a
  //    stranger cannot use is not drawn locked either — it is simply not there.
  const isStranger = !isVendor && !isCouple && viewer.kind !== 'guest';

  // 4 — CAMERA (Papic). The centre slot on the day.
  if (isStranger) {
    // Inside content — never drawn for somebody without a key.
  } else if (phase === 'after' && !isCouple) {
    // 📖 E2 — "no more camera since that event is done". After the day a
    // guest's camera promise is spent; the couple keeps theirs (next branch).
    // 📷 …UNLESS PAPIC IS STILL ON (owner 2026-10-30, P1: "no matter what event
    // hub stage it is"): then Post Event carries the guest's Camera too — LIVE
    // only, never a locked stand-in (E2 still holds for "off").
    if (!isVendor && hostAllowsCamera && dest.camera) {
      slots.push({ key: 'camera', label: 'Camera', state: 'live', href: dest.camera });
    }
  } else if (isCouple) {
    // Unconditional. It is their wedding.
    slots.push(
      dest.camera
        ? { key: 'camera', label: 'Camera', state: 'live', href: dest.camera }
        : {
            key: 'camera',
            label: 'Camera',
            state: 'locked',
            href: '#',
            lockedReason: 'No camera is open for this event yet',
          },
    );
  } else if (!isVendor) {
    // 📸 EARLY SHOOTING (owner 2026-10-14, on #6529): before the day, with "Let
    // guests shoot now" on, an invited guest gets the Camera tab too — the same
    // gate and the same address as the Gallery's "Take your first photo".
    // ⚠ THE HOST'S SWITCH IS THE GATE — owner ruling, pinned by
    // site-nav.test.ts ("for everyone else the HOST'S SWITCH is the gate").
    // An earlier cut of this fix ALSO required a guest session here, which
    // reads as the obvious repair for the camera dead-end and quietly repeals
    // that ruling. The dead end was never the gate: it was the DESTINATION,
    // whose only way out left the event entirely. Fixed there instead — the
    // camera link now carries the event so the refusal can send them back to
    // the invitation rather than to Setnayan's homepage.
    // 🚫 A CAMERA THAT IS OFF IS NOT THERE (owner 8 Dec 2026, day template PLAN §6 + question 3: *"camera off
    // means no Camera page (not a locked slot)"*). A guest whose host has not opened the camera gets no Camera slot;
    // the bar closes up. The couple keeps their locked stand-in above — it is theirs to open.
    if (hostAllowsCamera && dest.camera) {
      slots.push({ key: 'camera', label: 'Camera', state: 'live', href: dest.camera });
    }
  }
  // Suppliers get no camera slot: they shoot on their own gear, and Papic is a
  // guest product (owner, 2026-08-03: "papic is not used by photographers").

  // 4 — GALLERY. The couple always has it — they see everything, including what
  //     they have not shared. Everyone else only when a chapter is public, and
  //     when none is, the slot is NOT DRAWN. Hiding content, not announcing it.
  //     🔒 ON THE DAY the gallery is the live wall — inside content, so not a
  //     stranger's tab (the wall itself is not rendered for them either). After
  //     the day it is the recap the couple chose to make public, which is theirs
  //     to show anyone.
  //
  // 🖼 P2 (owner 2026-10-30): NO PAPIC PHOTO, AND NOTHING ELSE DRAWN THERE → NO
  //     MEMORIES TAB, for anyone, on any stage — never an empty page. At least
  //     one → an invited guest's Memories opens on the day and after it.
  //
  // 📷 RULING 6 (one clock, owner 10 Nov 2026): MEMORIES APPEARS THE MOMENT PAPIC OPENS — not only after the first
  //     photo. An invited guest whose host has the camera open (`hostAllowsCamera`) gets Memories on The Day, and
  //     before it when early shooting is on for them, with zero photos too: the page then draws its honest empty
  //     state there (`YourShotsGallery` — "no shots yet" and the Camera). After the day the photo rule stands: Papic's
  //     window has closed, and an empty Memories would be a page with nothing to say.
  //
  // 👑 THE COUPLE IS NEVER SHOWN LESS THAN THEIR GUEST (owner 15 Dec 2026, on the host's bar having fewer tabs than
  //     the guest's: "fix it"). Whatever opens Memories for an invited guest opens it for the couple too. Before the
  //     day the couple's "early shooting" IS the camera being open (`eventPapicGuestActive` — the same gate a guest's
  //     early shots pass), and their Memories leaves for their own album (`dest.memories`).
  const coupleEarly = isCouple && phase === 'before' && hostAllowsCamera && Boolean(dest.memories);
  const papicOpensMemories =
    ((viewer.kind === 'guest' || isCouple) &&
      hostAllowsCamera &&
      (phase === 'day' || (phase === 'before' && input.earlyOwnShots === true))) ||
    coupleEarly;
  // The couple's Memories goes to their own album wherever this page draws no Memories section for them.
  const coupleAlbum = isCouple && dest.memories ? dest.memories : null;
  const noMemories =
    (input.galleryDrawn === false && !coupleAlbum) ||
    (input.memoriesHasPhotos === false && !anyChapterPublic && !papicOpensMemories);
  if (noMemories) {
    // Nothing to open.
  } else if (!isVendor && (phase === 'after' || (phase === 'day' && !isStranger))) {
    if (isCouple || anyChapterPublic || papicOpensMemories || (viewer.kind === 'guest' && input.memoriesHasPhotos === true)) {
      const href = coupleAlbum && input.galleryDrawn === false ? coupleAlbum : ANCHOR.gallery;
      slots.push({ key: 'gallery', label: 'Memories', state: 'live', href });
    }
  } else if (coupleEarly && coupleAlbum) {
    // 👑 Before the day with the camera open: the couple's Memories, as an early guest's — their own album.
    slots.push({ key: 'gallery', label: 'Memories', state: 'live', href: coupleAlbum });
  } else if (phase === 'before' && viewer.kind === 'guest' && input.earlyOwnShots === true) {
    // 🖼 BEFORE THE DAY, ONLY WITH EARLY SHOOTING ON, ONLY AN INVITED GUEST —
    // and it holds their OWN shots, which are theirs to see. Announcing it hides
    // nothing of anybody else's: the rule 3 asymmetry still stands for the rest.
    slots.push({ key: 'gallery', label: 'Memories', state: 'live', href: ANCHOR.gallery });
  }

  // 5 — ME. Always last, always present; its name follows who they are.
  //
  // ⚠ A STRANGER'S "Join" USED TO GO NOWHERE. `ANCHOR.me` is an in-page anchor,
  // and for a visitor with no invite that section is an empty aria-hidden div —
  // so the one tab inviting a relative to add themselves did nothing when
  // tapped, while the page that actually works (`/[slug]/invite`) was linked
  // from nowhere. A stranger's Join now LEAVES for that page; if the caller
  // could not build the link, the slot LOCKS rather than pretending.
  //
  // 🔄 AND SINCE 2026-09-27 A STRANGER HAS NO FIFTH TAB AT ALL. "Join" became
  // the page's own one button ("Get inside", and "Ask to join" for a signed-in
  // account not on the list) — see `get-inside.tsx`. `dest.join` is kept on the
  // input for callers that still pass it; it is no longer drawn.
  if (isStranger) {
    // No Me, no Join.
  } else {
    slots.push({
      key: 'me',
      href: ANCHOR.me,
      label: isVendor ? vendorSlotLabel(viewer.kits) : isCouple ? 'Manage' : 'Me',
      state: 'live',
    });
  }

  const allow = input.stageSlots;
  // 📸 Early shooting's Camera is not on a before-the-day stage's list (no other
  // guest gets one there) — it passes the list on this rule's own say-so.
  // 👑 …and the couple at the same moment (owner 15 Dec 2026): the host's bar is never shorter than their guest's.
  const earlyGuest = (phase === 'before' && viewer.kind === 'guest' && input.earlyOwnShots === true) || coupleEarly;
  // 📷 P1 (owner 2026-10-30): while Papic is on, a LIVE Camera passes EVERY
  // stage's list — Save the Date and the Invitation carry it too. Only a guest's
  // or the couple's (a stranger and a supplier never had one pushed above), and
  // only live: a locked camera stays where the stage lists it (the day).
  const papicCamera = (s: NavSlot) =>
    s.key === 'camera' && s.state === 'live' && hostAllowsCamera && (viewer.kind === 'guest' || isCouple);
  const allowed = allow ? slots.filter((s) => allow.includes(s.key) || (earlyGuest && s.key === 'camera') || papicCamera(s)) : slots;
  // ⚖ Five slots, always. After the day the couple can have six doors (their
  // camera is unconditional); Suppliers — a scroll within the page they edit —
  // yields first. Nobody else can exceed five.
  if (allowed.length > 5) {
    const i = allowed.findIndex((s) => s.key === 'suppliers');
    if (i >= 0) allowed.splice(i, 1);
  }
  // 📸 SIX, ONCE: before the day with early shooting on, an invited guest's bar is
  // Welcome · Details · Story · Camera · Gallery · Me (owner 2026-10-14). The couple at that same moment too, with
  // Manage (owner 15 Dec 2026). Nobody else, and no other moment, exceeds five.
  const five = allowed.slice(0, earlyGuest ? 6 : 5);
  // 📱 Each tab its own page: an in-page tab goes to its address, not a mark.
  // 📜 One page (the Invitation, Save the Date): the sections keep their marks — only Me goes to its own page.
  const onePage = input.tabbed === 'one-page';
  return input.tabbed
    ? five.map((sl) => (sl.state === 'live' && IN_PAGE_ANCHORS.includes(sl.href) ? { ...sl, href: hubTabHref(sl.key, onePage) } : sl))
    : five;
}

/**
 * A supplier's last slot. One kit → that kit's name. Two or more → "Kits",
 * because a person can hold several and the bar cannot list them.
 * None → "Tools": not a failure, the ordinary kit is their whole kit.
 */
function vendorSlotLabel(kits: readonly VendorKit[]): string {
  if (kits.length === 0) return 'Tools';
  if (kits.length > 1) return 'Kits';
  const only = kits[0];
  return only ? KIT_SLOT_LABEL[only] : 'Tools';
}

/* ══════════════════════════════════════════════════════════════════════════
 * THE DOORS THAT ARE NOT SLOTS.
 *
 * A feature audit found two FINISHED, WORKING guest pages that nothing in the
 * product linked to: the 3D walk-through of the reception (`/[slug]/venue`) and
 * the money-gift page (`/[slug]/pabuya`). Both shipped, both render — and the
 * only way to reach either was to type the address by hand.
 *
 * ── WHY THEY ARE NOT TABS ───────────────────────────────────────────────────
 * The bar above holds FIVE slots and both the pre-day and the live-broadcast
 * bars are already full (Home · Details · Story · Camera · Me, and Live · Home ·
 * Camera · Memories · Me). A sixth tab is not a small addition — it is a redesign
 * of an owner-locked shape, and a tab that appears only when the bar happens to
 * have room teaches people the bar is unreliable, which is the exact failure
 * this file's rulings exist to prevent. So these two are CARDS on a surface a
 * guest is already reading, and the rules for whether to draw them live HERE,
 * next to the slot rules, because they are the same kind of thing: a decision
 * about whether a door is honest to show.
 *
 * ── WHERE THE CARDS ARE, AND WHY IT CHANGED ─────────────────────────────────
 * They were first mounted on the day-of hub — and the hub's own link only
 * appears once the wedding is live or over. So the 3D room's card said "Look
 * around the reception BEFORE YOU ARRIVE" on a surface no one could reach
 * until they had arrived. Both cards now also mount on the event page itself
 * (`site-body.tsx`, above the identity fork), which is the page every guest
 * already has: one mount serves the invited guest and the cookie-less relative
 * alike, in every phase.
 *
 * ⚠ NEITHER PAGE IS TIME-GATED — checked, not assumed. `/venue` asks only
 * whether the plan is published; `/pabuya` asks only its flag, its surface,
 * its visibility and its destinations. Nothing in either refuses a visitor for
 * being early, so nothing here needs a phase.
 *
 * ── THE ONE RULE BOTH OBEY ──────────────────────────────────────────────────
 * 🔑 A DOORWAY MUST BE GATED ON WHAT THE DESTINATION ITSELF DEMANDS, NOT ON
 * WHETHER THE ROUTE EXISTS. Both pages are reachable-but-refusing in ordinary
 * conditions: `/venue` answers "the 3D venue isn't ready yet" until the couple
 * PUBLISHES the floor plan, and `/pabuya` answers "hasn't set up e-gifts yet"
 * until at least one destination is enabled. Linking to either without the
 * matching check trades an invisible page for a visible dead end, which is
 * worse — a guest who is turned away once stops tapping.
 *
 * Unlike the slots, these NEVER draw locked. A locked tab announces a feature
 * the invitation promises; a locked card would announce that this couple has a
 * money-gift page they have not filled in, which is theirs to disclose.
 * Announce features, hide content — rule 3 above, applied one layer out.
 * ═══════════════════════════════════════════════════════════════════════════ */

export type DoorwayInput = {
  /** The event's own slug. Absent → no doors: we cannot build an address. */
  slug: string | null | undefined;
  /**
   * The viewer's personal invitation token, when they hold one. It is what
   * makes the 3D room show THEIR seat and their tablemates' names; without it
   * the walk-through still opens, just anonymised.
   */
  guestToken?: string | null;
  /**
   * Does this event TYPE have seating at all? `public_venue_scene` asks
   * `event_type_profiles` the same question and answers "not published" when
   * the answer is no.
   */
  seatingSurfaceEnabled: boolean;
  /** May guests see their seats? `guestsMaySeeSeatsFor` (lib/guests-may-see-seats.ts) — on the
   *  event's day, or earlier by the couple's switch. The seat rooms' own gate. */
  seatingPublished: boolean;
  /** Is a room plan posted (`event_floor_plan` has the event's row)? `public_venue_scene` reads the seat rule through
   *  that row, so the 3D door needs both (`loadDoorwayFacts`). The seat finder does not. */
  venueRoomPosted: boolean;
  /** `PABUYA_PUBLIC_ROUTE_ENABLED`. Off ⇒ the route 404s, so no door. */
  pabuyaRouteEnabled: boolean;
  /**
   * How many e-gift destinations the couple has ENABLED. Zero ⇒ the page
   * renders its empty state, so the card would be a door onto an apology.
   */
  enabledEgiftCount: number;
  /**
   * MAY THIS VIEWER OPEN THE MONEY-GIFT PAGE AT ALL?
   *
   * 🚨 THE ONE PLACE THE DOOR AND THE DESTINATION CAN DISAGREE, AND IT IS NOT
   * HYPOTHETICAL. `/[slug]/pabuya` runs `canViewSlugEvent` against the RAW
   * `events.landing_page_visibility` column. Both surfaces that draw this card
   * — the event page and the hub — decide what THEY show from
   * `resolveEffectiveVisibility`, which additionally reports 'public' the
   * instant a SCHEDULED launch falls due, before anything has written the
   * column (the write is deferred to an `after()` task that is allowed to
   * fail). So in that window a stranger reads a fully public wedding page,
   * taps "Send a blessing", and is redirected straight back to where they
   * started with no explanation.
   *
   * The caller answers the destination's own question — the raw column, not
   * the effective one — and a `false` here removes the card. A door must never
   * be drawn by a rule laxer than the one at the other end of it.
   */
  pabuyaViewerAllowed: boolean;
  /**
   * 🎁 How many wishes on the couple's wish list are still OPEN, as a guest would
   * be shown them (`loadDoorwayFacts` — zero when the list is not shown, or could
   * not be read). The gift door says so in one line; it never opens a door by
   * itself. Absent = zero.
   */
  openWishCount?: number;
};

/**
 * Everything a doorway decision needs EXCEPT who is holding the phone — the
 * facts about the event, resolved once by the server and handed down. The slug
 * and the personal token are added at the render site, because the same page
 * serves an invited guest (who has one) and a cookie-less relative (who does
 * not) from ONE resolution of these facts.
 */
export type DoorwayFacts = Pick<
  DoorwayInput,
  | 'seatingSurfaceEnabled'
  | 'seatingPublished'
  | 'venueRoomPosted'
  | 'pabuyaRouteEnabled'
  | 'enabledEgiftCount'
  | 'pabuyaViewerAllowed'
  | 'openWishCount'
> & {
  /** 🎁 The ways to give could not be read (#8907 review 1): the day row says so instead of dropping the tile. */
  egiftsUnreadable?: boolean;
};

export type GuestDoorways = {
  /** `/[slug]/venue`, with the personal token when we have one. */
  venueWalk: string | null;
  /** `/[slug]/pabuya`. */
  pabuya: string | null;
  /** 🎁 Open wishes behind the gift door — 0 whenever the door is not drawn. */
  wishes: number;
};

/** Resolve the two non-slot doors. `null` means DO NOT DRAW IT. */
export function resolveGuestDoorways(input: DoorwayInput): GuestDoorways {
  const slug = (input.slug ?? '').trim();
  if (!slug) return { venueWalk: null, pabuya: null, wishes: 0 };
  const base = `/${encodeURIComponent(slug)}`;

  // The 3D walk-through. Both conditions are the RPC's, restated — if it would
  // answer `{published:false}`, we do not offer the door.
  const token = (input.guestToken ?? '').trim();
  const venueWalk =
    input.seatingSurfaceEnabled && input.seatingPublished && input.venueRoomPosted
      ? token
        ? `${base}/venue?t=${encodeURIComponent(token)}`
        : `${base}/venue`
      : null;

  // The money-gift page. The flag is the route's own switch; the count is the
  // difference between a page and an apology; the third is the visibility rule
  // the page itself applies, which is NOT the one this page was drawn under.
  const pabuya =
    input.pabuyaRouteEnabled && input.enabledEgiftCount > 0 && input.pabuyaViewerAllowed
      ? `${base}/pabuya`
      : null;

  /* The door's extra line is about the page behind it — no door, no line. */
  const wishes = pabuya && Number.isFinite(input.openWishCount) ? Math.max(0, Math.trunc(input.openWishCount as number)) : 0;

  return { venueWalk, pabuya, wishes };
}

/* ══════════════════════════════════════════════════════════════════════════
 * "WE'LL BE STREAMING" — the sentence that was only ever said too late.
 *
 * The broadcast block (`watch-live-block.tsx`) is loaded and rendered ONLY
 * while `dayOfPhase === 'live'`. Everything before that — the months when a
 * relative in Dubai or Riyadh is deciding whether to take the day off, and the
 * morning when they are wondering whether to stay up — says nothing at all.
 * The couple has saved their broadcast link; the page simply keeps it to
 * itself until the window opens, which is the one moment the information is no
 * longer useful.
 *
 * ── WHY IT IS A NOTICE AND NOT A DOOR ───────────────────────────────────────
 * 🔑 THE SAME RULE AS THE CARDS ABOVE, AND IT LANDS THE OTHER WAY HERE. A
 * doorway is only honest if the destination would let this viewer in — and a
 * YouTube or Facebook link saved weeks ahead CANNOT be known to be open. A
 * scheduled premiere shows a countdown; a link typed for a stream not yet
 * created shows "video unavailable"; and there is no way to tell the two apart
 * from here, because the Google account that could answer is suspended (appeal
 * 73857927). The live block already carries an apology for exactly this, and
 * it is there because on the day the player is unavoidable. Before the day it
 * is entirely avoidable.
 *
 * So this draws NO outbound link. It says one true thing — there will be a
 * stream, and it will appear on the page they are already looking at — which
 * is a promise about a page they have open, and therefore the only promise
 * here that cannot dead-end.
 *
 * ── THE FOUR FACTS ──────────────────────────────────────────────────────────
 * `liveMediaVisible` is load-bearing and easy to miss: a couple may keep the
 * livestream to invited guests only (`events.live_media_public` FALSE), and
 * announcing it to a cookie-less stranger would leak the existence of the very
 * thing they fenced. Rule 3 again — announce features, hide content.
 * ═══════════════════════════════════════════════════════════════════════════ */

export type BroadcastNoticeInput = {
  /**
   * Has the couple saved at least one USABLE destination? Read through
   * `resolveWatchLinks`, the same reducer the player is built from, so a
   * forged or malformed stored URL is "no broadcast" here exactly as it is
   * there. A saved link the player would refuse must not become a promise.
   */
  broadcastPlanned: boolean;
  /**
   * May THIS viewer tier see the couple's live media at all? Guests always;
   * a cookie-less visitor only when the couple opted `live_media_public`.
   * (`resolveSiteBodyPlan().liveMediaVisible` is exactly this value.)
   */
  liveMediaVisible: boolean;
  /** The window this page is rendering in. */
  dayOfPhase: DayOfPhase | null | undefined;
  /**
   * Is the real player already mounted on this page? Two claims about one
   * broadcast, one of them stale, is worse than the silence this replaces.
   */
  playerOnPage: boolean;
  /**
   * 🚨 THE SECOND INPUT, AND THE REASON IT EXISTS. `dayOfPhase` CANNOT tell
   * "before" from "after" on its own: `inactive` is EVERYTHING outside the
   * day-of window — the months before the wedding AND the Thursday after it.
   * `post` runs out about two and a half days past the event, and then the
   * clock says `inactive` again forever. Gating this notice on `post` alone
   * therefore brings it BACK the following week, telling the guests of a
   * wedding that already happened that it "will be streamed live" on a date in
   * the past.
   *
   * This is the same trap `navPhaseFor` above documents, one surface over: the
   * bar had it twice in two days. The honest second input here is the calendar
   * — `events.event_date`, compared by DATE. Absent/unparseable never
   * suppresses: an event with no date has not happened.
   */
  eventDate: string | null | undefined;
};

/** Should the "we'll be streaming" notice be drawn? */
export function showBroadcastNotice(
  input: BroadcastNoticeInput,
  now: Date = new Date(),
): boolean {
  if (!input.broadcastPlanned) return false;
  if (!input.liveMediaVisible) return false;
  if (input.playerOnPage) return false;
  // Inside the day-of window's tail the phase is enough and is exact.
  if (input.dayOfPhase === 'post') return false;
  // Outside it, only the calendar knows which side of the wedding we are on.
  if (eventDayIsBehindUs(input.eventDate, now)) return false;
  return true;
}

/**
 * Is the event's calendar day strictly before today? Compared as DATES, not
 * instants, and in UTC — deliberately the crude comparison, because the only
 * job here is to tell "next March" from "last Saturday". The hours around the
 * wedding itself are owned by `dayOfPhase`, which is timezone-exact; this
 * closes the long tail after `post` expires, where the phase stops helping.
 */
function eventDayIsBehindUs(eventDate: string | null | undefined, now: Date): boolean {
  const raw = (eventDate ?? '').trim();
  if (!raw) return false;
  const day = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const today = now.toISOString().slice(0, 10);
  return day < today;
}
