/**
 * lib/maker-parts.ts — 🧩 THE PARTS OF EVERY GUEST PAGE, AND WHERE EACH ONE IS
 * EDITED (the new Maker's Stages side, behind `stagesStudio`, the one Maker since 2026-10-25).
 *
 * Owner, 2026-10-06, verbatim: *"swiping will proceed to the next element. with
 * the different tools Style | Text | Animate · Style are the presets, background ·
 * Text Font, Color, Size · Animate Build In - Action - Build Out"* · *"if these are
 * texts only … should we allow them to edit directly to the event hub and update
 * the data on studio?"* → *"YES"* · *"suppliers"* (date and venue). Plan
 * `EVENT_HUB_MAKER_STAGES_STUDIO_BUILD_PLAN_2026-10-06.md` §3 PR 2; the approved
 * prototype's `ELS` and `TABS` (`maker_two_dropdowns_owner_wireframe_2026-10-06_fable.html`);
 * DECISION_LOG 2026-10-06 "PLAIN WORDS ARE TYPED ON THE PAGE AND SAVED TO STUDIO ›
 * INFO", "TEXT STYLING STAYS THREE CONTROLS", "DATE AND VENUE LIVE IN SUPPLIERS",
 * "FULL PASS OF EVERY STAGE", "THE CAMERA HAS ITS OWN THREE LAYOUTS"; 2026-10-05
 * "EVERY GUEST PAGE'S DEFAULT SECTION ORDER".
 *
 * ── ONE SOURCE PER PART ─────────────────────────────────────────────────────
 * Every part names where its CONTENT comes from, as one string:
 *
 *   info:<field>        plain words, typed ON THE PAGE — and the same value is
 *                       Studio › Info's field (two doors, one value: the field
 *                       is the draft column the page writes, and the Info door
 *                       carries `data-same-field="<field>"`, `same-field.ts`)
 *   studio:<tool>       a structured part made in its Studio tool (the Wedding
 *                       March, the Schedule …) — Style's ONE quiet row
 *                       "Edit the <tool> ›" opens it in place, ‹ returns
 *   supplier:date|venue the date and the venue, set in Suppliers (read-only here)
 *   tool                made right here, by the part's own tools (the camera,
 *                       a gallery, the ticket)
 *
 * Names · Date · Place are THREE parts. The Top line (`ename`) is the stage's
 * first line ("Save the date", "The wedding of") — never the Event Name.
 *
 * 🏷 THE COUPLE'S NAMES ARE THE "EVENT TITLE" (owner 2026-10-16, pointing at
 * "Indalecio & Claire" on his cover: "The event title"). So `names` is labelled
 * "Event title" and the small line above it (`ename`) "Top line". Labels only —
 * the keys, the sources (`info:title` / `info:display_name`) and the elements
 * (`eyebrow` / `names`) are unchanged. Not the Prints' "Opening line" (`opening`).
 *
 * ── LAYOUTS ARE THE SHIPPED STYLES, NEVER A NEW FAMILY ──────────────────────
 * The prototype gave every part the same five families (Classic · Stacked ·
 * Offset · Modern · Statement). Those are INVENTED (plan §5 risk 1): a part's
 * layouts are the SHIPPED per-scene styles of the scene it is drawn in
 * (`lib/scene-styles.ts` `sceneStyleOptions`) — three, mostly, not five. The
 * Camera has none: there is ONE camera (owner 2026-10-24, "remove the other
 * style template"; its Pro dress is the Logo & QR part's — `lib/camera-dress.ts`).
 * Held by `lib/layouts-are-the-shipped-scene-styles.test.ts` and
 * `lib/the-maker-offers-no-camera-style.test.ts`.
 *
 * ── WHERE A PART IS ON THE PAGE ─────────────────────────────────────────────
 * `canvas` is the key the shipped canvas marks the part's section with
 * (`f:hero`, `w:<widget_type>`, `f:<fixed>`, `p:<post event scene>`), and `el`
 * the part inside it (`[data-el]`, `lib/element-style.ts`) — so a tap on the
 * part's tile is the SAME selection a tap on the page makes. Null: the part is
 * not drawn by the canvas yet (a later PR draws it); it is listed nowhere a tap
 * could do nothing.
 *
 * Pure. No I/O, no React — the Stages tools (lazy), the tests and nothing else
 * read it, so none of it rides the Maker's first load.
 */
import type { HubElementKey } from './element-style';
import type { HubStage } from './hub-canvas';
import { RSVP_STAGE_KEY } from './rsvp-stage-shared';
import { POST_EVENT_SCENE_NAMES } from './post-event-scene-names';
import { hubPageModeOf, hubPageOf } from '../app/[slug]/_lib/hub-tabs';

/* ── the four tools ───────────────────────────────────────────────────────── */

/**
 * Edit | Style | Background | Animate — the toolbar's one selector (owner 2026-10-09, verbatim: *"so it is just
 * Edit | Style | Background | Animate"*; `TOOLBAR-SPEC-2026-10-09.md`). It was Style | Text | Animate: Text's Font
 * left the toolbar (*"there is already a universal font"*), its Colour and Size are Style's last row, the part's
 * words and its place are Edit's, and Background is a tool of its own instead of a segment under Style.
 */
export const MAKER_PART_TOOLS = ['edit', 'style', 'bg', 'animate'] as const;
export type MakerPartTool = (typeof MAKER_PART_TOOLS)[number];
export const MAKER_PART_TOOL_LABEL: Record<MakerPartTool, string> = { edit: 'Edit', style: 'Style', bg: 'Background', animate: 'Animate' };

/**
 * 🧰 ONE TOOLBAR, THREE TABS — Edit · Style · Animate ◆ (owner 20 Nov 2026, *"Yes, build it"* on
 * `prototypes/maker_one_toolbar_expand_2026-11-20_fable.html`; DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN,
 * APPROVED" (1)). Background is a row inside Style now, so the four tools are three TABS; `bg` stays a tool of the work
 * area (the scene's Background body), shown under the Style tab. ◆ marks the Pro tab: a Free couple can try it, and
 * ✓ Apply lists it. Held by `lib/the-toolbar-is-three-tabs.test.ts`.
 */
export const MAKER_PART_TABS = ['edit', 'style', 'animate'] as const;
export type MakerPartTab = (typeof MAKER_PART_TABS)[number];
export const MAKER_PART_TAB_LABEL: Record<MakerPartTab, string> = { edit: 'Edit', style: 'Style', animate: 'Animate' };
/** ◆ The tab whose every choice is the full Event Hub's (Event Plus and up). Never a padlock: it is tried, and asked at ✓ Apply. */
export const MAKER_PRO_TAB: MakerPartTab = 'animate';
/** The tab a tool's body sits under: Background is Style's. */
export function makerTabOf(tool: MakerPartTool): MakerPartTab {
  return tool === 'bg' ? 'style' : tool;
}

/**
 * ⤢ EXPAND — ONLY WHERE THE WORK NEEDS ROOM (DECISION_LOG 20 Nov "ONE TOOLBAR" (2) + "MAKER EDIT ROWS RUN BY IMPORTANCE"
 * (2)): Logo, Love Story, Schedule, Wedding March, E-Gifts and Memories. A tap ALWAYS selects; ⤢ on the toolbar is the
 * one door to full screen, and ⤡ Minimize, ✓ Done, Esc and Back come back. Dress code has NO ⤢ (its colours keep their
 * one home, Hub › Look › Mood Board). Held by `lib/the-toolbar-is-three-tabs.test.ts`.
 *
 * ⏳ Wedding March and Memories are in the drawing's list but have NO full-screen editor in the Maker yet (the March list
 * opens in Guests › March; nothing edits the Memories grid in place), so they get ⤢ when that editor exists — a ⤢ that
 * opens nothing is a dead button (BUILD_RULES "Every capability has one reachable place"). Listed in PR #8072's STATUS.
 */
export const MAKER_PART_EXPANDS: readonly MakerPartKey[] = ['logo', 'story', 'schedule', 'gifts'];
export function makerPartExpands(key: MakerPartKey | null): boolean {
  return key !== null && MAKER_PART_EXPANDS.includes(key) && makerPartRisesEditor(key) !== null;
}

/**
 * What the WORK AREA is asked for a tool (`MAKER_STAGE_TOOL_EVENT`, `editor-shell.tsx` `onTool`): Animate is the
 * part's own motion; Edit, Style and Background are all read off the scene's Format (`StageStyle` shows the one the
 * toolbar is on — `stage-panel/store.ts` `useStageTool`). The work area's vocabulary is unchanged.
 */
export type MakerWorkTool = 'style' | 'animate';
export function makerWorkTool(tool: MakerPartTool): MakerWorkTool {
  return tool === 'animate' ? 'animate' : 'style';
}

/**
 * 🔤 THE TEXT TOOL IS THREE CONTROLS — Font · Colour · Size (owner 2026-10-06:
 * *"no"* to Weight, Bold/Italic/Underline, line and letter spacing; DECISION_LOG
 * "TEXT STYLING STAYS THREE CONTROLS"). `part-inspector.tsx` `PartTextTab` draws
 * exactly these rows when `threeControls` is on, and the retired ones never.
 * A builder must not add a fourth.
 */
export const MAKER_PART_TEXT_TOOLS = ['font', 'colour', 'size'] as const;
export type MakerPartTextTool = (typeof MAKER_PART_TEXT_TOOLS)[number];
/** The shipped Text rows' own `data-inspector-row` names, for the three (`IRow data=…` in `part-inspector.tsx`). */
export const MAKER_PART_TEXT_ROW: Record<MakerPartTextTool, string> = { font: 'font', colour: 'color', size: 'size' };

/**
 * 🎬 ANIMATE = Build in · Action · Build out — the SHIPPED Comes in · While on
 * screen · Goes out (`PartAnimateTab`, `motion-fx-rows.tsx`), named as the owner
 * named them. Words only: the controls under each are the shipped ones.
 */
export const MAKER_PART_ANIMATE_STEPS = [
  { step: 'in', label: 'Arrives' },
  { step: 'during', label: 'While showing' },
  { step: 'out', label: 'Leaves' },
] as const;

/**
 * 🏷 THE TITLE'S TEXT FIELD IS "Event name" (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL
 * SCREEN, APPROVED" (7): *"event name"*). It writes `events.display_name` — the event's name, which a birthday or a wake
 * has too — so no Maker surface labels it "Names". The scene keeps its own name, "Event title".
 */
export const MAKER_EVENT_NAME_LABEL = 'Event name';

/** 🎨 Dress code's one door (20 Nov, "DRESS COLOURS STAY IN MOOD BOARD") — no ⤢: its colours are made in the event's Mood Board. The drawing's row title; its second line ("Made in Hub › Look") comes with part 4b's Edit rows — a door is one row (≤ 40). */
export const MAKER_MOOD_BOARD_DOOR_WORDS = 'Colours and mood board';

/* ── the stages and their pages ───────────────────────────────────────────── */

/** The five stages, in the order a guest meets them (Save the Date · RSVP · Invitation · The Day · Post Event). */
export type MakerStageKey = HubStage | typeof RSVP_STAGE_KEY;
export const MAKER_STAGE_KEYS: readonly MakerStageKey[] = ['save_the_date', RSVP_STAGE_KEY, 'rsvp', 'event', 'editorial'];
/**
 * 📖 STAGE ▾ IS FOUR STAGES (owner 20 Nov 2026, DECISION_LOG "POST EVENT LEAVES THE EVENT HUB" (1): *"i think post event
 * doesn't live here anymore"*): Save the Date · RSVP · Invitation · The Day. Post Event becomes the Event's Story, its own
 * page and editor (the shipped Story Maker), opened when everything is settled — nothing in the Maker's stage list leads
 * there. `MAKER_STAGE_KEYS` keeps Post Event as a key the canvas still knows (a deep link draws it), never a pick.
 */
export const MAKER_STAGE_MENU_KEYS: readonly MakerStageKey[] = MAKER_STAGE_KEYS.filter((k) => k !== 'editorial');

/* ── the parts ────────────────────────────────────────────────────────────── */

/* 🎞 Post Event's scenes with no part till 2026-10-10 (a tap named none: an empty Edit) — key = shipped scene key. */
const PE = ['cover', 'videos', 'letters', 'seating', 'entourage', 'couple', 'loved', 'powered', 'you'] as const;
/** ✍ The couple's own six scenes as parts — `own<N>` is `custom_<N>` (`makerOwnSceneType`). */
export const MAKER_OWN_SCENE_PARTS = ['own1', 'own2', 'own3', 'own4', 'own5', 'own6'] as const;
const OWN = MAKER_OWN_SCENE_PARTS;
export const MAKER_PART_KEYS = [
  'reveal',
  /* 🖼 THE COVER SCENE (owner-approved 2026-10-15, prototype `maker_cover_group_background_2026-10-14_fable.html`):
     the GROUP of every word on the cover — one thing to select, one outline, one Background. */
  'coverscene',
  'logo',
  'ename',
  'names',
  'date',
  'place',
  'countdown',
  'message',
  'rsvp',
  'greeting',
  'rsvpcard',
  'opening',
  'reminders',
  'gifts',
  'schedule',
  'venue',
  'dress',
  'march',
  'bring',
  'story',
  'myrole',
  'mywear',
  'myarrive',
  'myguests',
  'seats',
  'pass',
  'announce',
  'camera',
  'gallery',
  'myphotos',
  'yesnote',
  'nonote',
  'numbers',
  'wishes',
  'suppliers',
  'film',
  /* 👆 EVERY VISIBLE PIECE IS A PART (owner 2026-10-07: "every visible piece of the page must be a pickable part") —
     the cover's invite line and its link, the Details block, the day's "Happening now" card. */
  'heroline',
  'herolink',
  /* 🔘 THE RSVP BUTTON at the cover's foot (owner 2026-10-16) — a cover word of its own (hero el `rsvp`). */
  'rsvpbutton',
  /* 🖼 THE COVER'S PHOTO (owner-approved 2026-10-16, "SIX NEW EFFECTS") — the plate under the words (hero el `photo`). */
  'coverphoto',
  'details',
  'spotlight',
  'livehub',
  /* 🍽 THE MENU ON THE DAY (day template, owner 8 Dec 2026, PLAN §5.2) — the couple's print menu, on Details. */
  'menu',
  /* 🕯 THE CLOSING — "See you soon." at the foot of every page (owner 2026-10-17: "Make the closing (See you soon) its
     own scene in the Maker, with Style › Accent ◆ ▾: None · Oval frame"). */
  'closing',
  /* 🎞 THE NINE POST EVENT SCENES THE ＋ SHEET ADDS (PR 3, DECISION_LOG 2026-10-06
     "POST EVENT: EVERY SHIPPED AUTO SCENE CAN BE ADDED") — not on a page by default. */
  'road',
  'watchlive',
  'challenge',
  'supstories',
  'wall',
  'said',
  'beforeafter',
  'song',
  'next',
  ...PE,
  'chapters',
  'pegallery',
  /* 🎁 The gift thank-you (owner 2026-11-13, "POST EVENT = A STORY" (2)) — `gifts` is the RSVP's Gifts part, so its own key. */
  'pegifts',
  /* ✍ THE COUPLE'S OWN SIX SCENES (`lib/custom-sections.ts` `custom_1`…`custom_6`, added by ＋ "A scene of your own").
     Owner 2026-10-17 on his own Maker, a "Your own section" just added: *"i cannot edit this"*. Measured: a tap on it
     named `w:custom_1`, no part had that canvas key, so `makerPartOfTap` answered null — the toolbar stayed on the
     stage and Edit drew nothing, empty or written. Each slot is a part now (`MAKER_OWN_SCENE_PARTS`). */
  ...OWN,
] as const;
export type MakerPartKey = (typeof MAKER_PART_KEYS)[number];

/** The plain-text fields a part may be typed into on the page — each one draft value, two doors. */
export const MAKER_INFO_FIELDS = [
  /** `events.display_name` — the Event Name (the names), drafted (`type-in-place.tsx`, `NAMES_WRITE_KEY`). */
  'display_name',
  /** The stage's first line — the hero's small line on top (its own words on the hero canvas). */
  'title',
  /** `events.special_message` — `lib/scene-type-words.ts` field `message`; Info door `special-message-field.tsx`. */
  'special_message',
  /** `events.what_to_bring` — field `reminders`; Info door the Reminders' words box (`text-panel.tsx`). */
  'what_to_bring',
  /** The opening line of the invitation — Studio › Info (`opening-line-field.tsx`); not drawn on the Event Hub yet. */
  'opening_line',
  /** The countdown's line, the greeting and the RSVP notes — Studio › Info's own (PR 4). */
  'countdown_line',
  'greeting',
  'yes_note',
  'no_note',
  /** ✍ The Photos scene's heading (`config_json.photos_heading` on its row, owner 2026-10-15) — Studio › Info's row. */
  'photos_heading',
] as const;
export type MakerInfoField = (typeof MAKER_INFO_FIELDS)[number];

/**
 * 🔗 THE TWO DOORS OF EACH PLAIN-TEXT FIELD — ONE VALUE (DECISION_LOG 2026-10-06
 * "PLAIN WORDS ARE TYPED ON THE PAGE AND SAVED TO STUDIO › INFO": *"Typing on the
 * page and the Studio › Info field are ONE value (two doors), never a copy"*).
 *
 *   page       the SHIPPED on-page writer that types it: a scene field
 *              (`lib/scene-type-words.ts` — `message`, `reminders`) or a hero part
 *              (`lib/hub-part-words.ts` — `names`, `eyebrow`); null = not typed on
 *              the page yet (its part is not drawn by the canvas yet)
 *   sameField  the ONE key every Info door of it carries (`data-same-field`,
 *              `same-field.ts`) — always the field itself; null = Studio › Info
 *              draws no door holding that one value yet (PR 4 merged without a
 *              field for the title, the countdown line, the greeting or the
 *              yes / no notes). The Event Name's door is the one-person name
 *              box (`details-your-event.tsx` `OneNameEditor`); two people type
 *              two names, which are not one value.
 *
 * Held by `lib/the-typing-door-is-the-info-door.test.ts`.
 */
export const MAKER_INFO_DOORS: Readonly<Record<MakerInfoField, { page: string | null; sameField: string | null }>> = {
  display_name: { page: 'names', sameField: 'display_name' },
  title: { page: 'eyebrow', sameField: null },
  special_message: { page: 'message', sameField: 'special_message' },
  what_to_bring: { page: 'reminders', sameField: 'what_to_bring' },
  opening_line: { page: null, sameField: 'opening_line' },
  countdown_line: { page: null, sameField: null },
  greeting: { page: null, sameField: null },
  yes_note: { page: null, sameField: null },
  no_note: { page: null, sameField: null },
  /* ✍ Its Info door is `StudioPhotosHeading` (`studio-info.tsx`); not typed on the page yet. */
  photos_heading: { page: null, sameField: 'photos_heading' },
};

export type MakerPartSource =
  | { kind: 'info'; field: MakerInfoField }
  | { kind: 'studio'; tool: MakerStudioTool }
  | { kind: 'supplier'; fact: 'date' | 'venue' }
  /** 🗂 R1 (owner 2026-10-28): the reply's settings live in Guests ⚙ — the part's door opens that sheet on its row. */
  | { kind: 'guests'; row: MakerGuestsRow }
  /** 🗂 R4 (owner 2026-10-27/28): the march and the seat plan are Guests' views — the part's door opens that view. */
  | { kind: 'guests-view'; view: MakerGuestsView }
  | { kind: 'tool' };

/** The Studio tools a part's quiet row opens — `lib/studio-tiles.ts` `STUDIO_TILE_KEYS`, restated so this stays import-light. */
export type MakerStudioTool = 'logo' | 'mood' | 'schedule' | 'story' | 'gifts';
/**
 * 🗂 THE GUESTS VIEWS A PART'S DOOR MAY OPEN (R4, owner 2026-10-27/28, "GUESTS = LIST · MAP · SEATS · MARCH") —
 * `lib/guests-views.ts` `GUESTS_MAKER_VIEWS`, restated so this stays import-light; held equal by
 * `lib/r4-seats-march-forwards.test.ts`. The march, a guest's role and their seat were "Open in Studio › Wedding March ·
 * Seat plan" until those tiles left.
 */
export type MakerGuestsView = 'march' | 'seats';
/** Each view door's words — the menu and the view, as the view row says them. */
export const MAKER_GUESTS_VIEW_DOOR_WORDS: Readonly<Record<MakerGuestsView, string>> = {
  march: 'Open in Guests › March',
  seats: 'Open in Guests › Seats',
};
/**
 * 🗂 THE GUESTS ⚙ ROWS A PART'S DOOR MAY OPEN (R1, owner 2026-10-28: *"RSVP moves into the Guests ⚙ sheet"*) — keys of
 * `SETTINGS_ROWS` (`lib/event-settings-record.ts`), restated so this stays import-light; held equal by
 * `lib/r1-rsvp-forwards.test.ts`. The reply's form and its two notes were "Open in Studio › RSVP" until the tile left.
 */
export type MakerGuestsRow = 'asks';
/** The door's words — the menu and its ⚙, as the app says it everywhere ("Guests ⚙"). */
export const MAKER_GUESTS_DOOR_WORDS = 'RSVP settings in Guests';
export const MAKER_STUDIO_TOOL_LABEL: Record<MakerStudioTool, string> = {
  logo: 'Logo',
  mood: 'Palette + Dress Code',
  schedule: 'Schedule',
  story: 'Love Story',
  gifts: 'E-Gifts',
};

/**
 * 🧭 STUDIO IS GONE (owner 2026-11-10, verbatim: *"Studio technically is gone since the pages there will be inside the
 * different scenes it covers."* — DECISION_LOG 2026-11-10 "EVENT HUB = PURELY STAGES, BUILT FOR SPEED"; prototype
 * `prototypes/event_hub_stages_scenes_2026-11-10/`). A page that used to be "Studio › <page>" is the scene's own
 * editor now, so its door names the page alone — never the place that is gone. Held by
 * `lib/no-door-leads-to-the-removed-studio.test.ts`.
 */
export const MAKER_INFO_DOOR_LABEL = 'Info';
export function makerSceneDoorWords(page: string): string {
  return `Open ${page}`;
}

/**
 * 👆 A TAP ON THESE SCENES RISES THEIR EDITOR (Build 6 Lane F, prototype frames M3 · M4 · M5 · M6 · M8): the ring on
 * the cover → the Logo Maker, Dress code → Palette + Dress Code, Love Story → its chapters, Schedule → the day,
 * E-Gifts → ways to give. Every other part is SELECTED by a tap, as before (its tools in the lower third — the cover
 * editor is the cover's own tools). Derived from the part map, never a second list.
 */
export function makerPartRisesEditor(key: MakerPartKey): MakerStudioTool | null {
  const src = makerPartSource(key);
  return src.kind === 'studio' ? src.tool : null;
}

/** A part's layouts: the shipped styles of the scene it is drawn in, or none. */
export type MakerPartLayouts = { kind: 'scene'; type: string } | { kind: 'none' };

export type MakerPartDef = {
  /** The tile's word. */
  label: string;
  /** One string: `info:<field>` · `studio:<tool>` · `supplier:date|venue` · `guests:<row>` · `guests-view:march|seats` · `tool` (see the docblock). */
  source: string;
  /** The canvas's key for the section it is drawn in — null: not drawn by the canvas yet. */
  canvas: string | null;
  /** The part inside that section (`[data-el]`), when it is one part of a bigger section. */
  el?: HubElementKey;
  layouts: MakerPartLayouts;
  /** 👤 One of the four FOR-EACH-GUEST parts (filled from that guest's own row; drawn for guests in PR 6). */
  my?: 'role' | 'wear' | 'arrive' | 'guests';
};

const scene = (type: string): MakerPartLayouts => ({ kind: 'scene', type });
const NONE: MakerPartLayouts = { kind: 'none' };

/**
 * THE PART MAP (prototype `ELS`). The hero's own parts, E-Gifts and the four
 * for-each-guest parts wear their OWN registered styles (`lib/scene-styles-parts.ts`,
 * owner 2026-10-07); a section's parts share its scene's styles.
 */
const pe = (s: string): MakerPartDef => ({ label: POST_EVENT_SCENE_NAMES[s] ?? 'Schedule', source: 'tool', canvas: `p:${s}`, layouts: NONE });
export const MAKER_PARTS: Readonly<Record<MakerPartKey, MakerPartDef>> = {
  /* The Reveal is the first part of three stages — its kinds are PR 3's (`maker-reveal.tsx`). */
  reveal: { label: 'Reveal', source: 'tool', canvas: null, layouts: NONE },
  /* 🖼 No `el`: it IS the cover's section (`[data-maker-section="f:hero"]`) — every word on it is one of its parts. */
  coverscene: { label: 'Cover Scene', source: 'tool', canvas: 'f:hero', layouts: NONE },
  logo: { label: 'Logo', source: 'studio:logo', canvas: 'f:hero', el: 'mark', layouts: scene('hero_mark') },
  /* The stage's first line ("Save the date", "The wedding of") — typed on the page; NOT the Event Name. */
  ename: { label: 'Top line', source: 'info:title', canvas: 'f:hero', el: 'eyebrow', layouts: scene('hero_eyebrow') },
  names: { label: 'Event title', source: 'info:display_name', canvas: 'f:hero', el: 'names', layouts: scene('hero_names') },
  date: { label: 'Date', source: 'supplier:date', canvas: 'f:hero', el: 'date', layouts: scene('hero_date') },
  place: { label: 'Place', source: 'supplier:venue', canvas: 'f:hero', el: 'venue', layouts: scene('hero_venue') },
  countdown: { label: 'Countdown', source: 'info:countdown_line', canvas: 'w:countdown', layouts: scene('countdown') },
  message: { label: 'Message', source: 'info:special_message', canvas: 'w:special_message', layouts: scene('special_message') },
  rsvp: { label: 'RSVP', source: 'guests:asks', canvas: 'f:rsvp', layouts: scene('rsvp') },
  greeting: { label: 'Greeting', source: 'info:greeting', canvas: 'f:greeting', layouts: NONE },
  /* The Invitation's doorway to the RSVP stage (Reply / Change my reply) — drawn in PR 6. */
  rsvpcard: { label: 'Reply card', source: 'guests:asks', canvas: null, layouts: NONE },
  opening: { label: 'Opening line', source: 'info:opening_line', canvas: null, layouts: NONE },
  /* The Welcome's own short notes (2026-10-06 full pass) — not drawn on the Invitation's Welcome yet. */
  reminders: { label: 'Reminders', source: 'tool', canvas: null, layouts: NONE },
  gifts: { label: 'E-Gifts', source: 'studio:gifts', canvas: 'f:gifts', layouts: scene('gifts') },
  schedule: { label: 'Schedule', source: 'studio:schedule', canvas: 'w:schedule', layouts: scene('schedule') },
  venue: { label: 'Venue', source: 'supplier:venue', canvas: 'w:venue_map', layouts: scene('venue_map') },
  dress: { label: 'Dress code', source: 'studio:mood', canvas: 'w:dress_code', layouts: scene('dress_code') },
  march: { label: 'Wedding March', source: 'guests-view:march', canvas: 'f:entourage', layouts: scene('entourage') },
  bring: { label: 'What to bring', source: 'info:what_to_bring', canvas: 'w:what_to_bring', layouts: scene('what_to_bring') },
  story: { label: 'Love Story', source: 'studio:story', canvas: 'w:our_love_story', layouts: scene('our_love_story') },
  /* 👤 FOR EACH GUEST — one part per fact, from that guest's own row (owner 2026-10-06); drawn in PR 6. */
  myrole: { label: 'Your role', source: 'guests-view:march', canvas: null, layouts: scene('my_role'), my: 'role' },
  /* The Invitation's "Guest's look" stand-in (`f:look`) IS this part on the canvas — each guest's own outfit and colours. */
  mywear: { label: 'What to wear', source: 'studio:mood', canvas: 'f:look', layouts: scene('my_wear'), my: 'wear' },
  myarrive: { label: 'Arrive by', source: 'studio:schedule', canvas: null, layouts: scene('my_arrive'), my: 'arrive' },
  myguests: { label: 'Coming with you', source: 'tool', canvas: null, layouts: scene('my_guests'), my: 'guests' },
  seats: { label: 'Your seat', source: 'guests-view:seats', canvas: 'f:find_your_seat', layouts: scene('find_your_seat') },
  pass: { label: 'Digital pass', source: 'tool', canvas: 'f:pass', layouts: NONE },
  announce: { label: 'Announcements', source: 'tool', canvas: 'f:announcements', layouts: scene('announcements') },
  /* 📷 ONE camera (owner 2026-10-24) — no look to pick; a Pro event's dress is the Logo & QR part's. */
  camera: { label: 'Camera', source: 'tool', canvas: null, layouts: NONE },
  /* ✍ Its heading is typed in Studio › Info (owner 2026-10-15) — Edit's door goes there. */
  gallery: { label: 'Memories', source: 'info:photos_heading', canvas: 'w:our_photos', layouts: scene('gallery') },
  myphotos: { label: 'Memories of you', source: 'tool', canvas: 'f:photos_of_you', layouts: scene('photos_of_you') },
  /* 🗳 The RSVP stage's two after-screens (owner 2026-10-07/08: "yes and no page for the rsvp is to show what the
     rsvp looks like after the reply yes or no"): the couple's heading and message, marked on the Maker's canvas of
     `invite/enter` (`f:yesnote` / `f:nonote`) and typed there on the second tap. */
  yesnote: { label: 'When-yes note', source: 'info:yes_note', canvas: 'f:yesnote', layouts: NONE },
  nonote: { label: 'When-no note', source: 'info:no_note', canvas: 'f:nonote', layouts: NONE },
  numbers: { label: 'By the numbers', source: 'tool', canvas: 'p:numbers', layouts: scene('statistics') },
  wishes: { label: 'Wishes', source: 'tool', canvas: 'p:wishes', layouts: scene('photo-notes') },
  suppliers: { label: 'Supplier Stories', source: 'tool', canvas: 'p:vendors', layouts: scene('supplier-stories') },
  film: { label: 'Watch Live', source: 'tool', canvas: 'p:film', layouts: scene('live-stream') },
  /* 👆 The cover's own two lines ("invite you to celebrate their wedding" · "the day, the place, the story ↓") —
     hero parts (`HUB_HERO_ELEMENT_KEYS` 'line' / 'link'), typed on the page on the second tap. */
  heroline: { label: 'Invite line', source: 'tool', canvas: 'f:hero', el: 'line', layouts: NONE },
  herolink: { label: 'Link', source: 'tool', canvas: 'f:hero', el: 'link', layouts: NONE },
  /* 🔘 Its OWN part, not the Reply card's (`rsvpcard` is also Me's card — one key cannot be two places): the cover's
     foot button, its words the couple's ("Confirm attendance"), its look Look › Buttons'. */
  rsvpbutton: { label: 'RSVP button', source: 'tool', canvas: 'f:hero', el: 'rsvp', layouts: NONE },
  /* 🖼 The cover's photo — drawn where the cover has a hero photo and no Cover Scene background (the plate). Its
     picture is Details' "Cover photo"; here it takes Animate only — Reveal ▾ and the picture's Action ▾. */
  coverphoto: { label: 'Photo', source: 'tool', canvas: 'f:hero', el: 'photo', layouts: NONE },
  /* The Details page's "THE DETAILS · WHEN · WHERE" block (`PublicEventDetails`). 🪪 RETIRED FROM EVERY PAGE 2026-10-24
     (owner: "isn't this a dupe?" — `OFF_THE_PAGE`): no canvas draws its `f:details` mark any more, so the Maker never
     offers its tile (`makerPartsTappable` offers only what the page drew). The key — and its place in
     `MAKER_STAGE_PAGES` — stay: `at('f:details', …)` still files the Details section on its page. */
  details: { label: 'The details', source: 'supplier:date', canvas: 'f:details', layouts: scene('event_details') },
  /* The Day's "Happening now · Watch the event live →" card (`SpotlightCard`). */
  spotlight: { label: 'Happening now', source: 'tool', canvas: 'f:spotlight', layouts: NONE },
  /* The Day's "Watch live · Live photo wall" part (`MakerDayPartStandIn` `live_hub`) — a tap on it picked nothing. */
  livehub: { label: 'Live hub', source: 'tool', canvas: 'f:live_hub', layouts: scene('live_hub') },
  /* 🍽 Written in the print menu (`PrintMenuEditor`); hidden for The Day in "What guests see" (part `menu`). */
  menu: { label: 'The menu', source: 'tool', canvas: null, layouts: NONE },
  /* 🕯 The closing (`invitation-shell.tsx`, the page's footer, marked `f:closing` on the Maker's canvas): its Style is
     the Accent ◆ ▾ — None · Oval frame (`lib/art-kit-accents.ts` scene `sign-off`) — and, since 2026-10-17 (owner:
     "allow styles on the see you soon and customization"), its LINE is a part like a cover word: `el` 'closing', its
     words typed in Edit, Colour · Size · Width in Style, Animate (`lib/closing-line.ts`). A tap anywhere else on the
     footer (the oval, the band) is still the Closing. Drawn under every page. */
  closing: { label: 'Closing', source: 'tool', canvas: 'f:closing', el: 'closing', layouts: NONE },
  /* 🎞 The nine Post Event scenes the ＋ sheet adds — each by its SHIPPED name and
     key (`lib/post-event-scenes.ts` `POST_EVENT_SCENE_NAMES`), never retyped; their
     looks are Post Event's own (`post-event-style-resolve.ts`), not a scene's. */
  road: { label: POST_EVENT_SCENE_NAMES.before!, source: 'tool', canvas: 'p:before', layouts: NONE },
  watchlive: { label: POST_EVENT_SCENE_NAMES.film!, source: 'tool', canvas: 'p:film', layouts: NONE },
  challenge: { label: POST_EVENT_SCENE_NAMES.asked!, source: 'tool', canvas: 'p:asked', layouts: NONE },
  supstories: { label: POST_EVENT_SCENE_NAMES.vendors!, source: 'tool', canvas: 'p:vendors', layouts: NONE },
  wall: { label: POST_EVENT_SCENE_NAMES.wall!, source: 'tool', canvas: 'p:wall', layouts: NONE },
  said: { label: POST_EVENT_SCENE_NAMES.said!, source: 'tool', canvas: 'p:said', layouts: NONE },
  beforeafter: { label: POST_EVENT_SCENE_NAMES.beforeAfter!, source: 'tool', canvas: 'p:beforeAfter', layouts: NONE },
  song: { label: POST_EVENT_SCENE_NAMES.song!, source: 'tool', canvas: 'p:song', layouts: NONE },
  next: { label: POST_EVENT_SCENE_NAMES.next!, source: 'tool', canvas: 'p:next', layouts: NONE },
  ...(Object.fromEntries(PE.map((s) => [s, pe(s)])) as Record<(typeof PE)[number], MakerPartDef>),
  /* The day's chapters share one marker (`p:ch-1`) and the Schedule's name; the story's Gallery is not `gallery`. */
  chapters: pe('ch-1'),
  pegallery: pe('gallery'),
  pegifts: pe('gifts'),
  /* ✍ A scene of their own: tapped, it is picked like any scene; Edit is its Heading and Words (`stage-panel/part-words.ts`
     lists both even while the scene is still empty); Background and Animate are a `w:` scene's. Its name is the
     editor row's (`customSectionEditorLabel`, held equal by `own-scenes-are-parts.test.ts`). */
  ...(Object.fromEntries(OWN.map((k, i) => [k, { label: i === 0 ? 'Your own section' : `Your own section ${i + 1}`, source: 'tool', canvas: `w:custom_${i + 1}`, layouts: NONE }])) as Record<(typeof OWN)[number], MakerPartDef>),
};

/** ✍ The part a scene of the couple's own is (`own1` ↔ `custom_1` …) — null for any other part. */
export function makerOwnSceneType(key: MakerPartKey | null | undefined): string | null {
  return key && (OWN as readonly string[]).includes(key) ? `custom_${key.slice(3)}` : null;
}

/** A part's source, read. Throws on a string no part may carry — the test walks every part through it. */
export function makerPartSource(key: MakerPartKey): MakerPartSource {
  const raw = MAKER_PARTS[key].source;
  if (raw === 'tool') return { kind: 'tool' };
  const [kind, value] = raw.split(':') as [string, string | undefined];
  if (kind === 'info' && (MAKER_INFO_FIELDS as readonly string[]).includes(value ?? '')) return { kind: 'info', field: value as MakerInfoField };
  if (kind === 'studio' && value && value in MAKER_STUDIO_TOOL_LABEL) return { kind: 'studio', tool: value as MakerStudioTool };
  if (kind === 'supplier' && (value === 'date' || value === 'venue')) return { kind: 'supplier', fact: value };
  if (kind === 'guests' && value === 'asks') return { kind: 'guests', row: value };
  if (kind === 'guests-view' && (value === 'march' || value === 'seats')) return { kind: 'guests-view', view: value };
  throw new Error(`maker-parts: "${key}" names no source the Maker knows ("${raw}")`);
}

/**
 * THE PART'S ONE DOOR — Edit's row 1 where its editing cannot be done in the toolbar (owner 2026-10-09: *"Only jump
 * if it has editing that cannot be done there. Example: Schedule, Love Story, Wedding March, Logo"*). It opens the
 * tool IN PLACE and ‹ returns to the same stage and part; the only "go there" in the Maker, never a badge on the
 * canvas. Null: none. The words: "Open <page>" (Studio is gone, 2026-11-10 — `makerSceneDoorWords`) · "Change it in Suppliers".
 * (A part whose words the page draws is typed right in Edit instead — `stage-panel/part-words.ts`; its door is
 * only drawn where the page draws no such words.)
 */
export function makerPartQuietRow(
  key: MakerPartKey,
): { words: string; to: { studio: MakerStudioTool | 'info' } | { suppliers: 'date' | 'venue' } | { guests: MakerGuestsRow } | { guestsView: MakerGuestsView } } | null {
  const src = makerPartSource(key);
  /* 🎨 DRESS COLOURS STAY IN MOOD BOARD (owner 20 Nov 2026, DECISION_LOG "MAKER EDIT ROWS RUN BY IMPORTANCE; DRESS COLOURS STAY
     IN MOOD BOARD" (2)): the colours have ONE home, the event's Mood Board (suppliers read the same colours) — the scene's
     door says so, and no ⤢. ⚠ The Mood Board page (`/dashboard/[eventId]/studio/mood-board`) still forwards a host into
     the Maker's own Mood Board editor (`makerHasWork`), so the door opens that same editor in place — a link out would
     bounce straight back. Giving the Mood Board its own home outside the Event Hub is its own change. */
  if (src.kind === 'studio' && src.tool === 'mood') return { words: MAKER_MOOD_BOARD_DOOR_WORDS, to: { studio: 'mood' } };
  if (src.kind === 'studio') return { words: makerSceneDoorWords(MAKER_STUDIO_TOOL_LABEL[src.tool]), to: { studio: src.tool } };
  if (src.kind === 'supplier') return { words: 'Change it in Suppliers', to: { suppliers: src.fact } };
  /* 🗂 R1: the reply's settings are Guests ⚙'s — another page of the app, like Suppliers: a plain door to the sheet's row. */
  if (src.kind === 'guests') return { words: MAKER_GUESTS_DOOR_WORDS, to: { guests: src.row } };
  /* 🗂 R4: the march and the seat plan are Guests' views — another page of the app: a plain door to the view. */
  if (src.kind === 'guests-view') return { words: MAKER_GUESTS_VIEW_DOOR_WORDS[src.view], to: { guestsView: src.view } };
  /* DECISION_LOG 2026-10-06 rule 6: the Info door stays on every text part. */
  if (src.kind === 'info') return { words: makerSceneDoorWords(MAKER_INFO_DOOR_LABEL), to: { studio: 'info' } };
  return null;
}

/**
 * THE PARTS WITH NO LOOK AT ALL — no styles of their own, no words whose colour and size are theirs, no tools drawn
 * for them: The Day's "Happening now" card, and the four Post Event scenes that have ONE look of their own (Before &
 * After · Song · What comes next · Live Photo Wall — `postEventSceneTypeOf` names no registry type for them; held
 * equal to the registry by `the-post-event-toolbar-is-the-prototypes.test.ts`). Style slid over FOUR EMPTY ROWS
 * there (seen on the Maker lab, 2026-10-09) — a tool with nothing to set is grey and says so (the approved
 * prototype: *"Style has nothing to change on this part."*). Listed, never worked out: a part's Style may be drawn
 * by its own tools (the Reveal, the pass, the reply pages), which no rule here can see.
 */
/* 🖼 + the cover's photo (owner-approved 2026-10-16, "SIX NEW EFFECTS"): a picture with no colour, size or style cards of
   its own — it only moves. */
/* 🍽 + the day's menu (8 Dec 2026, the day template): the couple's print menu, drawn in the Event Hub's own type — no
   look of its own to pick. */
export const MAKER_PARTS_NO_LOOK: readonly MakerPartKey[] = ['spotlight', 'beforeafter', 'song', 'next', 'wall', 'you', 'coverphoto', 'pegifts', 'menu'];

/**
 * 🚫 DOES A TOOL HAVE ANYTHING TO SET ON THIS PART? (owner rule: a failure never renders as success — a pill that
 * slides to "Animate" over a panel still showing Style's cards is exactly that. Tapped on the Maker lab, 2026-10-08:
 * E-Gifts and What to wear did it.)
 *
 *   Edit        every part but the Camera — a door or a name, and its place on the page.
 *   Style       every part but one with no look to pick at all (`MAKER_PARTS_NO_LOOK`).
 *   🎛 The Camera is a full-screen design with ONLY Style live (owner 2026-10-09): Edit, Background and Animate are
 *   grey on it, and it has no move row.
 *   Background  only where the work area has a background to save TODAY: a scene the couple arranges (`w:`). A
 *               single line inside the cover (`el`) sits on the cover's own — grey for good (owner 2026-10-09). The
 *               fixed blocks (the March, E-Gifts, The details, What to wear, the seat, the pass …) are to get one
 *               (*"giving the freedom to fix their event hub"*) — real build work after the toolbar; grey until then.
 *   Animate     only where the work area has a save for it (`editor-shell.tsx` `onTool`, `stage-tools.tsx`
 *               `askTool`): a part of a bigger section with words of its own (`el` → the part's sheet), or a scene
 *               the couple arranges (`w:` → the scene's motion). The fixed blocks are to get it too — grey until then.
 * A Post Event scene (`p:`), and the parts the canvas does not draw (the Reveal, the Camera) have neither.
 */
export function makerPartToolWorks(key: MakerPartKey, tool: MakerPartTool): boolean {
  /* 🖼 THE COVER SCENE HAS ALL FOUR (owner-approved 2026-10-16, "THE COVER SCENE'S OWN EDIT · STYLE (OPENING) ·
     ANIMATE"): Edit = its lines, each with the house switch · Style = the Opening (the shipped reveal picker) ·
     Background · Animate = ONE entrance (`lib/cover-entrance.ts`). Its words each keep their own four as well. */
  if (key === MAKER_COVER_SCENE) return true;
  /* 🖼 The cover's photo has no words — its picture is Details' — so its Edit is grey and says where (`MAKER_COVER_PHOTO_EDIT_WHY`). */
  if (key === MAKER_COVER_PHOTO && tool === 'edit') return false;
  if (tool === 'style') return !MAKER_PARTS_NO_LOOK.includes(key);
  if (key === 'camera') return false;
  if (tool === 'edit') return true;
  const def = MAKER_PARTS[key];
  if (!def.canvas) return false;
  if (tool === 'bg') return def.canvas.startsWith('w:');
  return Boolean(def.el) || def.canvas.startsWith('w:');
}

/**
 * 🖼 THE COVER SCENE — the group of every word on the cover (owner-approved 2026-10-15: *"Call it Cover Scene"*;
 * prototype `maker_cover_group_background_2026-10-14_fable.html`). A cover word's Background was grey with a true
 * sentence and nowhere to go ("This sits on the cover's background.") — the owner, there: *"I don't know how to select
 * it"*. Now the sentence names the group and ends in ONE tap that selects it (`makerPartParent` → the toolbar's door).
 * Three doors reach the group: that line, a tap on the cover's empty space (`makerPartOfTap('f:hero', null)`), and
 * its place first among the cover's words on every page that leads with the cover (`MAKER_STAGE_PAGES`).
 */
export const MAKER_COVER_SCENE = 'coverscene' as const satisfies MakerPartKey;
/** 🖼 The cover's photo (owner-approved 2026-10-16, "SIX NEW EFFECTS") — a part with no look of its own (`MAKER_PARTS_NO_LOOK`):
 *  it moves (Animate); its picture is Details' "Cover photo"; it sits on the Cover Scene's background like every cover word. */
export const MAKER_COVER_PHOTO = 'coverphoto' as const satisfies MakerPartKey;
export const MAKER_COVER_PHOTO_EDIT_WHY = 'Change the cover photo in Details.';
/** A cover word's Background line — the prototype's own words; the door's label is `MAKER_COVER_SCENE_DOOR`. */
export const MAKER_COVER_WORD_BG_WHY = 'This sits on the Cover Scene.';
export const MAKER_COVER_SCENE_DOOR = 'Select the Cover Scene ›';
/* (Its Style and Animate were grey until 2026-10-16 — `MAKER_COVER_SCENE_TOOL_WHY` is retired with them.) */

/** The group a part sits in — the Cover Scene for every word on the cover; null for any other part. */
export function makerPartParent(key: MakerPartKey | null): typeof MAKER_COVER_SCENE | null {
  if (!key || key === MAKER_COVER_SCENE) return null;
  const def = MAKER_PARTS[key];
  return def.canvas === 'f:hero' && def.el ? MAKER_COVER_SCENE : null;
}

/**
 * ✏️ THE COVER SCENE'S LINES ON THE PAGE ON SCREEN — Cover Scene › Edit's rows (approved 2026-10-16: each line with the
 * house switch), before the page says which it drew. Its photo is no line (it shows while there is a cover photo).
 * Read through `makerPartsOnShownPage`, so a cover picked while the one page's bar says "Details" keeps its lines.
 */
export function makerCoverLineParts(stage: MakerStageKey, page: string | null | undefined): MakerPartKey[] {
  return makerPartsOnShownPage(stage, page).filter((k) => makerPartParent(k) === MAKER_COVER_SCENE && k !== MAKER_COVER_PHOTO);
}
/** 🎭 Does the Cover Scene lead the page on screen — so its Style is the Opening (approved 2026-10-16 / 2026-10-17)? */
export function makerCoverLeads(stage: MakerStageKey, page: string | null | undefined): boolean {
  return makerPartsOnShownPage(stage, page).includes(MAKER_COVER_SCENE);
}

/** 🎛 Why the Camera's Edit, Background and Animate are grey — the approved prototype's own three lines. */
export const MAKER_CAMERA_TOOL_WHY: Readonly<Record<Exclude<MakerPartTool, 'style'>, string>> = {
  edit: 'Nothing to edit on the camera.',
  bg: 'The camera is the whole screen.',
  animate: 'Nothing to animate on the camera.',
};

/**
 * The ONE plain line a tap on a tool with nothing to set answers with — never a dead tap, never a silent one. A
 * line of the cover says whose background it sits on (the prototype's own words); a part whose content is Studio's
 * says where it IS changed; any other names the tool.
 */
export function makerPartToolWhy(key: MakerPartKey | null, tool: MakerPartTool): string {
  /* 🎛 The Camera's own three lines (the approved prototype's words, 2026-10-09: it is the whole screen). */
  if (key === 'camera' && tool !== 'style') return MAKER_CAMERA_TOOL_WHY[tool];
  if (key === MAKER_COVER_PHOTO && tool === 'edit') return MAKER_COVER_PHOTO_EDIT_WHY;
  if (tool === 'bg' && key && makerPartParent(key) === MAKER_COVER_SCENE) return MAKER_COVER_WORD_BG_WHY;
  const src = key ? makerPartSource(key) : null;
  if (src?.kind === 'studio') return 'Nothing to change here — tap the scene to open its editor.';
  if (src?.kind === 'guests') return 'Nothing to change here — set it in Guests ⚙.';
  if (src?.kind === 'guests-view') return 'Nothing to change here — arrange it in Guests.';
  return `${MAKER_PART_TOOL_LABEL[tool]} has nothing to change on this part.`;
}

/**
 * 📅 THE PARTS WHOSE EDIT IS THE EVENT DATE (Maker Edit shell v3, owner-approved 2026-11-13; DECISION_LOG 2026-11-13
 * "MAKER › COUNTDOWN EDIT = THE EVENT DATE"): the Countdown and every part whose words are the date (`supplier:date` —
 * the cover's Date). Their Edit shows the date and one button into the shipped date sheet, in place; it was a door out
 * ("Open Info", "Change it in Suppliers"). Held by `lib/the-date-part-edits-the-date-in-place.test.ts`.
 */
export function makerPartEditsTheDate(key: MakerPartKey | null): boolean {
  if (!key) return false;
  return key === 'countdown' || MAKER_PARTS[key].source === 'supplier:date';
}

/**
 * 🔒 A LOCKED TAB SAYS PROBLEM → SOLUTION, IN THE ROWS (Maker Edit shell v3, owner-approved 2026-11-13, "maker shell
 * approved"; prototype `prototypes/approved_2026-11-13/maker-toolbar-fable.html` frame 5: *"A tab with nothing shows 🔒
 * and opens Problem → Solution."*). The PROBLEM is the part's one line (`makerPartToolWhy`, unchanged); the SOLUTION
 * is where the thing IS set; `door` is the one tap the panel ends in, where there is one in the toolbar itself (a
 * cover word's Background: the Cover Scene). Held by `lib/a-locked-tab-says-problem-then-solution.test.ts`.
 */
export type MakerToolLock = { problem: string; solution: string; door: typeof MAKER_COVER_SCENE | null };
/** 📷 The Camera keeps ONE style (owner 2026-11-13, verbatim: *"camera one style only."*) — its Style tab is locked too. */
export const MAKER_CAMERA_STYLE_LOCK = 'The camera has one style.';
export const MAKER_CAMERA_STYLE_FIX = 'Every guest gets the same camera, so it always looks the way they know.';
/** The solution when the toolbar has no better door: the tool, said plainly. */
const LOCK_FIX: Readonly<Record<MakerPartTool, string>> = {
  edit: 'Pick another part of the page to edit it.',
  style: 'It wears the look of the page around it.',
  bg: 'Pick the scene it sits in to set a background.',
  animate: 'It arrives with the scene it sits in.',
};
export function makerPartToolLock(key: MakerPartKey | null, tool: MakerPartTool, said?: string): MakerToolLock {
  const problem = makerPartToolWhy(key, tool);
  /* The toolbar said a line of its own (a SAMPLE on the canvas, an empty E-Gifts, a group of reply lines): it stays the problem. */
  if (said !== undefined && said !== problem) return { problem: said, solution: LOCK_FIX[tool], door: null };
  if (key === 'camera') {
    if (tool === 'style') return { problem: MAKER_CAMERA_STYLE_LOCK, solution: MAKER_CAMERA_STYLE_FIX, door: null };
    return { problem, solution: 'Guests use the camera as it is — the whole screen is theirs.', door: null };
  }
  if (key === MAKER_COVER_PHOTO && tool === 'edit') return { problem: 'The cover photo has no words to edit.', solution: MAKER_COVER_PHOTO_EDIT_WHY, door: null };
  if (tool === 'bg' && key && makerPartParent(key) === MAKER_COVER_SCENE) {
    return { problem: `The ${MAKER_PARTS[key].label.toLowerCase()} sits on the Cover Scene.`, solution: 'Set the background on the Cover Scene.', door: MAKER_COVER_SCENE };
  }
  const src = key ? makerPartSource(key) : null;
  if (src?.kind === 'studio') return { problem: 'Nothing to change here.', solution: 'Tap the scene to open its editor.', door: null };
  if (src?.kind === 'guests') return { problem: 'Nothing to change here.', solution: 'Set it in Guests ⚙.', door: null };
  if (src?.kind === 'guests-view') return { problem: 'Nothing to change here.', solution: 'Arrange it in Guests.', door: null };
  return { problem, solution: LOCK_FIX[tool], door: null };
}

/**
 * 🧠 THE TOOL A PART OPENS ON: the one last used — or, where that one has nothing to set on this part, the FIRST of
 * the four that has (the prototype's `pickPart`: `tool = toolKeys().find(t => works(k, t))`). The remembered tool is
 * not rewritten: it comes back on the next part that has it.
 */
export function makerPartToolFor(key: MakerPartKey | null, remembered: MakerPartTool): MakerPartTool {
  if (!key || makerPartToolWorks(key, remembered)) return remembered;
  return MAKER_PART_TOOLS.find((t) => makerPartToolWorks(key, t)) ?? 'style';
}

/* ── the pages (prototype `TABS`, on the SHIPPED guest bar's page keys) ──── */

/**
 * The parts of each page, in the approved default order (DECISION_LOG
 * 2026-10-05). The page keys are the guest bar's own (`site-nav.ts`
 * `NavSlotKey`, `lib/maker-guest-pages.ts`), and the RSVP stage's three screens
 * are `lib/rsvp-stage.ts`'s. A page the guest bar does not draw on this event is
 * simply not offered (the item ▾ lists the bar's pages, not these).
 */
/* 🕯 'closing' ends EVERY page of the four stages the shell draws (owner 2026-10-17): the closing is the shell's footer,
   drawn under whichever page is on show, so a tap on it is answered on any page. The RSVP stage's three reply screens
   are their own routes with no closing. */
export const MAKER_STAGE_PAGES: Readonly<Record<MakerStageKey, Readonly<Record<string, readonly MakerPartKey[]>>>> = {
  save_the_date: {
    home: ['coverscene', 'logo', 'ename', 'names', 'heroline', 'date', 'place', 'coverphoto', 'herolink', 'countdown', 'message', 'closing'],
    story: ['story', 'closing'],
    me: ['pass', 'closing'],
  },
  [RSVP_STAGE_KEY]: {
    form: ['logo', 'ename', 'names', 'date', 'place', 'rsvp', 'greeting'],
    /* 👆 "Every visible piece is a pickable part" (owner 2026-10-07): the after-screens draw the couple's mark,
       their names and — when they typed one — their invitation line over the note, so those are parts here too. */
    thanks: ['logo', 'names', 'heroline', 'yesnote', 'pass'],
    decline: ['logo', 'names', 'heroline', 'nonote'],
  },
  rsvp: {
    /* 🎭 No Reveal tile on a page the Cover Scene leads (owner-approved 2026-10-16): the opening is the group's Style. */
    home: ['coverscene', 'logo', 'ename', 'names', 'heroline', 'date', 'place', 'coverphoto', 'herolink', 'rsvpbutton', 'rsvpcard', 'countdown', 'opening', 'greeting', 'message', 'reminders', 'gifts', 'closing'],
    details: ['details', 'schedule', 'venue', 'dress', 'march', 'bring', 'closing'],
    story: ['story', 'closing'],
    me: ['rsvpcard', 'myrole', 'mywear', 'myarrive', 'myguests', 'seats', 'closing'],
  },
  event: {
    live: ['spotlight', 'announce', 'livehub', 'coverscene', 'logo', 'ename', 'names', 'heroline', 'date', 'place', 'coverphoto', 'herolink', 'schedule', 'closing'],
    home: ['venue', 'dress', 'menu', 'march', 'bring', 'closing'],
    camera: ['camera', 'closing'],
    gallery: ['gallery', 'myphotos', 'closing'],
    me: ['seats', 'pass', 'closing'],
  },
  editorial: {
    home: ['coverscene', 'logo', 'ename', 'names', 'date', 'coverphoto', 'numbers', 'message', 'wishes', 'story', 'suppliers', 'closing'],
    film: ['film', 'closing'],
    suppliers: ['suppliers', 'closing'],
    gallery: ['film', 'gallery', 'myphotos', 'closing'],
  },
};

/** The parts of one page, in order (none for a page the map does not know). */
export function makerPartsOnPage(stage: MakerStageKey, page: string | null | undefined): readonly MakerPartKey[] {
  return (page ? MAKER_STAGE_PAGES[stage]?.[page] : undefined) ?? [];
}

/**
 * 📜 THE PARTS ON THE PAGE THAT IS ON SCREEN. On a one-page stage (the Invitation and Save the Date — owner
 * 2026-10-15: Home · Details · Story are ONE page, Me its own; `hub-tabs.ts` `hubPageModeOf`) the bar's tab only says
 * where the page is SCROLLED, so the page on screen holds every tab's parts that share it, in bar order. Read by tab
 * alone, a Cover Scene picked while the bar said "Details" had no lines (Edit) and no Opening (Style) — live,
 * 2026-10-20: *"cannot see the reveal"* → *"after pressing around, i see it now"* (the scroll moved the tab back to
 * Home). A stage of tabbed pages (The Day) and the RSVP stage's screens: that tab's own list, unchanged.
 */
export function makerPartsOnShownPage(stage: MakerStageKey, page: string | null | undefined): readonly MakerPartKey[] {
  if (!page || stage === RSVP_STAGE_KEY || hubPageModeOf(stage) !== 'one-page') return makerPartsOnPage(stage, page);
  const here = hubPageOf(page, true);
  const out: MakerPartKey[] = [];
  for (const [tab, parts] of Object.entries(MAKER_STAGE_PAGES[stage] ?? {})) {
    if (hubPageOf(tab, true) !== here) continue;
    for (const k of parts) if (!out.includes(k)) out.push(k);
  }
  return out.length > 0 ? out : makerPartsOnPage(stage, page);
}

/**
 * The parts a TAP can reach on this page: drawn by the canvas (`canvas` set) and
 * present on it now (`present` — the canvas keys the page drew). A part the page
 * did not draw is not a tile: a tap on it would do nothing.
 */
export function makerPartsTappable(stage: MakerStageKey, page: string | null | undefined, present: ReadonlySet<string>): MakerPartKey[] {
  return makerPartsOnPage(stage, page).filter((k) => makerPartIsDrawn(k, present));
}

/**
 * 🖼 DID THE PAGE DRAW THIS PART? `present` is what the canvas drew: each section's key, and — for a section whose
 * parts it lists (the cover, `f:hero|<el>`) — each part inside it. A part of a section (the cover's invite line, its
 * link) is drawn only when the page DREW that part: a cover without an invite line has no "Invite line" to pick.
 * (Seen on the Maker lab, 2026-10-09: the plain masthead draws no `line` and no `link`, yet both were parts of the
 * page — picked, the frame fell back to the whole cover and Edit had nothing to show.) A reader that did not list a
 * section's parts is answered by the section.
 */
export function makerPartIsDrawn(key: MakerPartKey, present: ReadonlySet<string>): boolean {
  const { canvas: c, el } = MAKER_PARTS[key];
  if (c === null || !present.has(c)) return false;
  if (!el) return true;
  const listed = [...present].some((p) => p.startsWith(`${c}|`));
  return !listed || present.has(`${c}|${el}`);
}

/**
 * 🧹 ON ARRIVING, IS THE PART STILL HELD KEPT? Only when it is a part of THIS page: nothing held is nothing to keep;
 * a part held across a change of STAGE is the old stage's even when both stages have one of that name (the work area
 * lets it go a moment later, and the toolbar was left on nothing); a part the canvas's own tab switch left on a hidden
 * page is not on screen. Where the canvas did not say the page (a canvas drawn as one page — the page then follows
 * what is picked and scrolled), a held part is always kept: it is what named the page.
 */
export function makerArrivalKeeps(input: { held: MakerPartKey | null; parts: readonly MakerPartKey[]; newStage: boolean; canvasSaidThePage: boolean }): boolean {
  if (input.held === null || input.newStage) return false;
  return input.canvasSaidThePage ? input.parts.includes(input.held) : true;
}

/**
 * WHY A STEP OF EDIT'S LAST ROW IS GREY (↑ Earlier · ↓ Later · Remove) — said when it is tapped, never a dead tap. A part that does not move at all (a line of the cover, a fixed block,
 * the Reveal, a reply page's part) keeps its place; one that moves but has no neighbour on that side is already first
 * or last; a part that cannot be taken off stays.
 */
export function makerPartStepWhy(label: string, canMove: boolean, canRemove: boolean): { earlier: string; later: string; remove: string } {
  return {
    /* (First / last: the approved prototype's own two lines.) */
    earlier: canMove ? 'It is already first on this page.' : `${label} keeps its place on this page.`,
    later: canMove ? 'It is already last on this page.' : `${label} keeps its place on this page.`,
    remove: canRemove ? '' : `${label} stays on this page.`,
  };
}

/**
 * WHY A STEP IS GREY BECAUSE OF THE ENTOURAGE (`lib/stage-scenes.ts` `heldByEntourage`): a scene the page draws after
 * it stays after it, and the others stay before it — said by name, never "already first" of a part that is not.
 */
export function makerPartStepHeldWhy(label: string, held: 'after' | 'before', entourage: string): string {
  return `${label} stays ${held} the ${entourage}.`;
}

/**
 * 👆 THE PART PICKED ON ARRIVING at a stage's page (owner 2026-10-09: something is always picked): the first part the
 * page DRAWS (`ordered`, top to bottom) that Edit has a row for — its words to type, or its one door — so the first
 * thing seen is never an empty tool. Never the Reveal (it leads three pages and has only Style), nor the Cover Scene
 * (Background only — the words under it come first). A page whose parts
 * all have no row lands on its first part all the same; a page that draws nothing picks nothing.
 */
export function makerArrivalPart(ordered: readonly MakerPartKey[], hasEditRow: (k: MakerPartKey) => boolean): MakerPartKey | null {
  /* 🖼 …nor the Cover Scene: it has Background alone, and its words are what a couple came to change. */
  const parts = ordered.filter((k) => k !== 'reveal' && k !== MAKER_COVER_SCENE);
  return parts.find(hasEditRow) ?? parts[0] ?? null;
}

/**
 * ⟷ SWIPE = the next (or previous) part, CONTINUING INTO THE NEXT PAGE (owner:
 * *"Swiping right will go to the next element"*). `parts` are this page's
 * tappable parts in order; `pages` the stage's pages in the bar's order. At
 * either end of a page it names the neighbouring page (its first part, or its
 * last going back) — `part: null` means "that page's first/last, once drawn".
 * Null: nowhere to go.
 */
export function makerStepPart(input: {
  parts: readonly MakerPartKey[];
  at: MakerPartKey | null;
  pages: readonly string[];
  page: string | null;
  dir: 1 | -1;
}): { page: string; part: MakerPartKey | null } | null {
  const { parts, at, pages, page, dir } = input;
  const i = at ? parts.indexOf(at) : -1;
  const j = i < 0 ? (dir === 1 ? 0 : parts.length - 1) : i + dir;
  if (page && j >= 0 && j < parts.length) return { page, part: parts[j]! };
  const p = page ? pages.indexOf(page) : -1;
  const q = p + dir;
  if (p < 0 || q < 0 || q >= pages.length) return null;
  return { page: pages[q]!, part: null };
}

/** Hero pieces drawn inside another part (`pahina-masthead.tsx`): a tap on one picks the part it sits in. */
export const HERO_EL_INSIDE: Readonly<Record<string, string>> = { joiner: 'names', time: 'date' };

/** The part whose canvas key (and part) a tap on the page named — the first in this page's order. */
/**
 * 🧭 A REGION THE CANVAS ALSO NAMES A PART BY. The guest page wraps the Love Story in its region `#site-story`
 * (`site-body.tsx`, the menu's anchor), and the bridge listens to that region as `f:story` too
 * (`canvas-section-binder.ts` `ID_SECTIONS`) — so a tap the region took named NO part: a blank Edit under
 * "INVITATION › HOME" while the work area opened the region's panel (owner 2026-10-19, live). The region IS the Love
 * Story: it names that part. Held by `lib/edit-owns-content.test.ts` (every key a tap can send names a part).
 */
export const MAKER_CANVAS_ALIAS: Readonly<Record<string, string>> = { 'f:story': 'w:our_love_story' };
/** The canvas key a part is filed under, for a key the canvas sent (a region's own key, or the key itself). */
export function makerCanvasKeyOf(key: string): string {
  return MAKER_CANVAS_ALIAS[key] ?? key;
}

export function makerPartOfTap(
  stage: MakerStageKey,
  page: string | null | undefined,
  key: string,
  el: string | null | undefined,
): MakerPartKey | null {
  key = makerCanvasKeyOf(key);
  const on = makerPartsOnShownPage(stage, page);
  /* A piece INSIDE a part is that part: the names' "&", the date's time. */
  el = el ? (HERO_EL_INSIDE[el] ?? el) : el;
  const exact = on.find((k) => MAKER_PARTS[k].canvas === key && (MAKER_PARTS[k].el ?? null) === (el ?? null));
  if (exact) return exact;
  /* A tap inside a section on a part the map does not split (a scene's heading) is that section's part. */
  return on.find((k) => MAKER_PARTS[k].canvas === key && !MAKER_PARTS[k].el) ?? on.find((k) => MAKER_PARTS[k].canvas === key) ?? null;
}

/**
 * 🧾 THE SCENES THAT ARE ROWS (owner 2026-10-07, on Schedule › Animate › Build in:
 * *"where is the animation to allow it row by row or at the same time"* → *"put it
 * in build in"*). These scenes draw a list — moments, venues, chapters, colours,
 * items — so Build in carries ONE "Rows ▾" (All at once · One after another), the
 * SHIPPED `canvas.sequence` (`HUB_SEQUENCES`). A single block (the countdown, a
 * message, the greeting) has no rows and no such row. Widget types, as the scene's
 * canvas is keyed (`stage-animate.tsx`, `scene-animate-tab.tsx`).
 */
export const MAKER_ROW_SCENES: readonly string[] = [
  'schedule',
  'our_love_story',
  'venue_map',
  'dress_code',
  'what_to_bring',
  'photo_moments',
  'our_photos',
  'event_details',
  'entourage',
  'gifts',
];

/**
 * 🖼 THE SCENES THAT DRAW PICTURES (owner 2026-10-17, "extend the effects to every text and picture part"): the Love
 * Story's photos, the gallery, the photo moments, the venue's picture — so Animate offers Reveal ▾ (Plain · Develop ◆ ·
 * Curtain ◆) and Light leak ◆ there (as on any scene with a photo behind its words, `hubLiftMoves`).
 */
export const MAKER_PICTURE_SCENES: readonly string[] = ['our_love_story', 'our_photos', 'photo_moments', 'venue_map'];
export function makerSceneHasPictures(widgetType: string): boolean {
  return MAKER_PICTURE_SCENES.includes(widgetType);
}

/** Does this scene's Build in offer Rows ▾? */
export function makerSceneHasRows(widgetType: string): boolean {
  return MAKER_ROW_SCENES.includes(widgetType);
}

export { makerStageMayType } from './maker-stage-type';

/** The shell attribute the Stages panel keeps for the part it has picked (`makerStageMayType`). */
export function makerStagePickedAttr(key: MakerPartKey | null): string | null {
  if (!key) return null;
  const def = MAKER_PARTS[key];
  return def.canvas ? `${def.canvas}|${def.el ?? ''}` : null;
}

/**
 * 🎭 THE REVEAL IS LOCKED FIRST (owner 2026-10-07, verbatim: *"then the move feature or add a slide
 * above on reveal must be removed (for reveal only) because that should be its limitation"*). It is the
 * first part of Save the Date, Invitation › Welcome and The Day › Live: picked, it shows NO grip, NO ＋
 * above and NO 🗑 (it hides per stage through Arrange › On this stage); its ＋ below stays. Every other
 * part keeps all four.
 */
export function makerRevealEdges(isReveal: boolean): { grip: boolean; addAbove: boolean; addBelow: boolean; remove: boolean } {
  return isReveal ? { grip: false, addAbove: false, addBelow: false, remove: false } : { grip: true, addAbove: true, addBelow: true, remove: true };
}

/**
 * 🗳 THE RSVP STAGE'S THREE SCREENS ARE FIXED PAGES: the form and the two after-screens are the guest's own reply
 * pages — no SCENE can be added to one, moved on it or taken off it. So a part picked there has its frame and its
 * name, and none of the scenes' ＋, grip or 🗑. (The scenes' ＋ sheet would also ask the work area mounted under that
 * stage, and offer the INVITATION's hidden scenes — a write to another stage.)
 * ＋ A LINE of a reply screen's card is another matter (owner's ruling 2026-10-09: "we already had the +" → "you
 * removed it"): the picked line's frame wears the same ＋, which adds a LINE — a Heading or a Message — through the
 * stage's own sheet (`usePartEdits`' `lineAdd`, `rsvp-list-stage.tsx`). Never a scene.
 */
export function makerStageIsFixedPages(stage: MakerStageKey): boolean {
  return stage === RSVP_STAGE_KEY;
}

/**
 * …and nothing lands ABOVE it: on a page the Reveal leads, a drop (or an add) at slot 0 lands at slot 1 —
 * right under the Reveal. `index` is the slot in the page's drawn order, the Reveal counted.
 */
export function makerDropSlot(index: number, revealLeads: boolean): number {
  return revealLeads ? Math.max(1, index) : Math.max(0, index);
}

/**
 * 🎯 THE STYLE BAR OPENS THE EXACT PLACE (owner 2026-10-07, verbatim: *"it should jump to whatever studio it
 * goes and opens to the exact place where to edit it"*; prototype `editin:info:<field>`, `#item=info&focus=name`).
 * The field a part's words live in, in its Studio editor — the SAME `data-same-field` door that editor draws
 * (`same-field.ts`). Null: the editor opens at its top (the field has no door of its own yet — the countdown
 * line, the greeting, the stage's title: `MAKER_INFO_DOORS`), or the part is the editor's whole subject
 * (the Schedule, the March, E-Gifts …). Held by `lib/the-stages-panel-is-the-prototypes.test.ts`.
 */
export const MAKER_PART_FOCUS: Partial<Record<MakerPartKey, string>> = {
  names: '[data-same-field="display_name"], [data-details-names] input',
  opening: '[data-same-field="opening_line"]',
  message: '[data-same-field="special_message"]',
  gallery: '[data-same-field="photos_heading"]',
};

/** Where a part's Style bar goes: its Studio tile, and the field focused there (or null). */
export function makerPartStudioDoor(key: MakerPartKey): { tile: MakerStudioTool | 'info'; focus: string | null } | null {
  const q = makerPartQuietRow(key);
  if (!q || !('studio' in q.to)) return null;
  return { tile: q.to.studio, focus: MAKER_PART_FOCUS[key] ?? null };
}
