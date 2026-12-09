// Open-browse guest-site MENU SHELL — the tab model (council build plan §3
// row 6, "menu shell"). Pure config + a tab-builder so the SiteMenuBar client
// component and its unit test stay presentational and identity-agnostic.
//
// Five tabs, identical structure for every identity tier (§1.1): Home · Details
// · Story · Gallery · Me. "Gallery" is the owner rename (NOT "Photos", 2026-07).
//
// The middle three tabs appear ONLY when their section actually rendered on the
// page — a menu item must never anchor to nothing. This is the fix for the
// council's rejected "Program Board" dead-anchor bug (a menu with entries that
// scroll to sections not in the DOM). Home (top of page) and Me (the QR /
// account affordance) are always present.
//
// 📜 WHERE THESE ANCHORS ARE JUMPED TO, AND WHERE THEY ARE NOT (owner 2026-10-15,
// DECISION_LOG "THE INVITATION AND SAVE THE DATE BECOME ONE PAGE — THE BOTTOM BAR
// JUMPS TO SECTIONS · ME STAYS ITS OWN PAGE · THE DAY KEEPS ITS TABS"):
//   · the Invitation and Save the Date are ONE page — the bar's Home · Details ·
//     Story ARE these anchors (`#site-home` · `#site-details` · `#site-story`),
//     lit by scroll-spy as their section is read; Home lands on the first section
//     after the cover, never the cover itself. Me alone is a page of its own
//     (`?tab=me`). The 2026-09-30 rule "each menu tab is its own full page — not
//     one long scroll with jump marks" no longer applies to these two stages;
//   · The Day keeps it: there each tab is its own full page (`?tab=<key>`), and
//     the anchors only land a mark inside the page that holds it;
//   · the rules themselves are `hub-tabs.ts` (`hubPageModeOf`, `hubTabHref`).

export const SITE_MENU_ANCHORS = {
  home: 'site-home',
  details: 'site-details',
  story: 'site-story',
  gallery: 'site-gallery',
  me: 'site-me',
} as const;

/** 📺 Where the stream stands on Live — the "Watch the event live" card's one landing (walk fault F1, 8 Dec 2026). */
export const SITE_WATCH_LIVE_ANCHOR = 'site-watch-live';

export type SiteMenuTabKey = keyof typeof SITE_MENU_ANCHORS;

/**
 * 🏠 THE DAY'S WELCOME — where the day's Welcome tab lands on a page that is
 * still one scroll (the Maker's canvas, a menu switched off). Not a key of its
 * own: the tab is `home`, the guest's own page, as on the Invitation (owner
 * 2026-09-30, "THE DAY'S MENU HAS FIVE"); on the day `home` is simply not at the
 * top of the page, because Live is.
 */
export const SITE_WELCOME_ANCHOR = 'site-welcome';

export type SiteMenuTab = {
  key: SiteMenuTabKey;
  /** Human label — Home · Details · Story · Gallery · Me. */
  label: string;
  /** In-page anchor href, e.g. `#site-story`. */
  anchor: string;
};

/* 🏠 The Invitation's words (owner 2026-09-30: *"on Invitation, the menu is
   Welcome - Details - Our Love Story - Me"*). Keys and anchors are unchanged. */
const TAB_LABELS: Record<SiteMenuTabKey, string> = {
  home: 'Home', // 🏠 owner 2026-10-14 (DECISION_LOG "Home") — the TAB's word; titles that say Welcome stay
  details: 'Details',
  story: 'Story', // ❤️ owner 2026-10-14 — the TAB's word; the section title stays "Our Love Story"
  gallery: 'Memories', // owner-renamed 2026-10-23 — never "Photos", never "Gallery"
  me: 'Me',
};

/** Which middle sections rendered on the page (Home + Me are always present). */
export type SiteMenuSectionsPresent = {
  details: boolean;
  story: boolean;
  gallery: boolean;
};

/**
 * Build the visible tab list. Home first, then each present middle section in
 * fixed order, then Me. A middle tab is emitted only when its section is
 * present, so the menu never advertises a dead anchor.
 */
export function siteMenuTabs(present: SiteMenuSectionsPresent): SiteMenuTab[] {
  const keys: SiteMenuTabKey[] = ['home'];
  if (present.details) keys.push('details');
  if (present.story) keys.push('story');
  if (present.gallery) keys.push('gallery');
  keys.push('me');
  return keys.map((key) => ({
    key,
    label: TAB_LABELS[key],
    anchor: `#${SITE_MENU_ANCHORS[key]}`,
  }));
}

/**
 * Is the guest-site menu enabled?
 *
 * PR11 (2026-08-05) — **the bar is now the default.** It used to be flag-dark
 * (`NEXT_PUBLIC_WEBSITE_MENU_ENABLED === 'true'`) plus always-on for the sample
 * event, and that combination is why an entire month of navigation work was
 * never seen by anyone: `is_sample` is TRUE on exactly one row, so the bar, the
 * resolver behind it and every fix layered on top rendered ONLY on the demo
 * wedding. A real couple's guests got the old three-button bar the whole time,
 * and every verification pass ran against the one event configured to look
 * good — which is also why the two bars were never observed stacking.
 *
 * A flag that is off for every real event is not shipped, it is staged. So the
 * flag is now an **opt-OUT** (`'false'` switches the bar back off) rather than
 * an opt-in nobody would ever remember to flip. The sample stays pinned on so
 * the demo cannot be switched off by a stray env value.
 *
 * Pure — takes the resolved env value + is_sample so it stays unit-testable.
 */
export function siteMenuEnabled(opts: {
  flag: string | undefined;
  isSample: boolean;
}): boolean {
  if (opts.isSample) return true;
  return opts.flag !== 'false';
}

/**
 * Does the browsable body actually render in this phase?
 *
 * WHY THIS EXISTS. The Details and Story anchors live inside `normalBody()` in
 * site-body.tsx, and `phasedBody` does not call it in every phase. Under open
 * browse the caller was forcing both tabs on regardless:
 *
 *     details: plan.openBrowse || plan.publicSafeWidgets.length > 0
 *     story:   plan.openBrowse || Boolean(event.love_story)
 *
 * In the `save_the_date` phase that renders two tabs whose anchors were never
 * emitted, so tapping them does nothing — breaking the rule the file states in
 * its own comment ("never anchors to a section that did not render"). It bites
 * whenever the event is more than STD_THRESHOLD_DAYS out, which is nearly every
 * newly-created wedding, and it is invisible to inspection because the only
 * open-browse event in prod sits in exactly that phase behind the full-screen
 * film.
 *
 * The phases that reach `normalBody()`, read off `phasedBody`:
 *   · 'normal'        — the else branch, always
 *   · 'editorial'     — only under open browse (the archive keeps the site
 *                       below the cover essay)
 *   · 'save_the_date' — only under open browse, SINCE THE FILM HANDOFF
 *
 * ⚠ THAT LAST LINE CHANGED UNDER THIS FUNCTION'S FEET, and it is worth the
 * paragraph. When this guard was written (#4068) the save-the-date phase
 * rendered the film INSTEAD of the body, so it correctly returned `false`
 * unconditionally. Hours later the film handoff (#4069) made the body render
 * BENEATH the film under open browse — and this guard, still saying `false`,
 * started hiding tabs whose anchors now existed. The owner caught it by opening
 * the sample wedding on his phone: a rich page with only "Home" and "Me" in the
 * bar.
 *
 * 🔑 The lesson, for whoever touches this next: a guard that is exactly right
 * can be made wrong by a change somewhere else, and nothing fails when it
 * happens — the tests kept passing because they asserted the OLD truth. This
 * predicate must mirror `phasedBody`; if you change one, change both.
 *
 * Pure so the golden suites can pin it without a render.
 */
export function browsableBodyRenders(plan: {
  body: 'normal' | 'save_the_date' | 'editorial';
  openBrowse: boolean;
}): boolean {
  // Both takeover phases follow the SAME rule, because `phasedBody` now treats
  // them the same: the cover/film keeps its takeover, and under open browse the
  // browsable site persists BELOW it.
  if (plan.body === 'save_the_date' || plan.body === 'editorial') return plan.openBrowse;
  return true;
}
