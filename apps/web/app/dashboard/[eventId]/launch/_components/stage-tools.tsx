'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PillThumb } from '@/app/_components/pill-selector';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, List, Maximize2, Palette, Play, Plus, Reply, RotateCw, Square, X, type LucideIcon } from 'lucide-react';
import { useBackCloses } from '@/lib/use-back-closes';
import type { MakerPagesAsk } from './maker-pages-sheet';
import { RSVP_STAGE_KEY } from '@/lib/rsvp-stage-shared';
import { RSVP_STAGE_SCENES, isRsvpStageScene, type RsvpStageScene } from '@/lib/rsvp-stage';
import {
  MAKER_PARTS,
  MAKER_PART_TABS,
  MAKER_PART_TAB_LABEL,
  MAKER_PART_TOOLS,
  MAKER_PRO_TAB,
  makerPartExpands,
  makerTabOf,
  type MakerPartTab,
  makerArrivalKeeps,
  makerArrivalPart,
  makerPartIsDrawn,
  makerPartOfTap,
  makerPartQuietRow,
  makerPartToolFor,
  makerPartToolWhy,
  makerPartToolLock,
  makerPartEditsTheDate,
  makerPartParent,
  MAKER_COVER_SCENE,
  MAKER_COVER_SCENE_DOOR,
  MAKER_COVER_WORD_BG_WHY,
  makerPartToolWorks,
  makerPartsOnPage,
  makerCoverLeads,
  makerCoverLineParts,
  makerPartsTappable,
  makerStepPart,
  makerWorkTool,
  type MakerPartKey,
  type MakerPartTool,
  type MakerStageKey,
} from '@/lib/maker-parts';
import { STAGE_BAR_BAND_PX, STAGE_BAR_FOOT_CSS, STAGE_BAR_GRID_CSS, STAGE_BAR_HANDLE, STAGE_BAR_LINE_LEAD, STAGE_BAR_STOW_BUTTON, STAGE_BAR_STOW_GLIDE, STAGE_BAR_STOW_PX, STAGE_BAR_SWIPE_PX, SP_ROWS, STAGE_BAR_ROW_VARS, STAGE_GUEST_TAB, STAGE_ICON_BUTTON, STAGE_ICON_FACE, STAGE_PANEL_MS, STAGE_PANEL_VARS, STAGE_PANEL_VARS_DARK, STAGE_ROW, STAGE_TOOL_BUTTON, STAGE_TOOL_INSET, STAGE_TOOL_PILL, stageBarPx, STAGE_HEAD_NAME,
  STAGE_REST_PX, STAGE_REST_WORDS, partPickScroll } from '@/lib/maker-stage-room';
import { fixedOfKey, fixedScenePanel } from '@/lib/maker-selection';
import { makerCanvasKeyOf, makerOwnSceneType, makerPartRisesEditor, type MakerStudioTool, makerPartStudioDoor, makerStagePickedAttr, makerStageMayType } from '@/lib/maker-parts';
import { STAGE_NOTHING_PICKED_WORDS, stageRowOneLine } from '@/lib/maker-edit-owns-content';
import { elementCanvasOwner } from '@/lib/closing-line';
import { findMakerSection } from '@/app/[slug]/_components/maker-section-find';
import { showHubTab, shownHubTab } from '@/app/[slug]/_components/hub-tab-dom';
import {
  RSVP_GROUND_MESSAGE,
  RSVP_PICKED_MESSAGE,
  RSVP_PICK_MESSAGE,
  RSVP_STAGE_ASK_EVENT,
  RSVP_STAGE_BAR_SLOT,
  RSVP_STAGE_SCENE_EVENT,
  RSVP_TYPING_MESSAGE,
  RSVP_CARD_NAME,
  RSVP_LINE_NAME,
  rsvpLineOf,
  rsvpStageFrameSelector,
} from '@/app/[slug]/_components/rsvp-canvas-parts';
import { rsvpLineWord } from '@/lib/rsvp-form-words';
import { rsvpLookCard, rsvpLookLine, rsvpStyleHasRows } from '@/lib/rsvp-look';
import { RSVP_OPEN_CARD_EVENT } from '@/lib/rsvp-stage-shared';
import { useRsvpListStage } from './rsvp-list-stage';
import { setStagePanelNow, setStageRevealColours, setStageTool, useAnimatePhase, useStagePanelNow, useStageRevealLook, type StageQuiet } from './stage-panel/store';
import { stageStill } from './scene-drag';
import { StageEdit } from './stage-panel/stage-edit';
import { CoverLines, type CoverLine } from './stage-panel/cover-lines';
import { useDraftMoves } from './stage-panel/follow-draft';
import { CoverAnimate } from './stage-panel/cover-animate';
import type { HubHeroElementKey } from '@/lib/element-style';
import { draftedCanvasOr, draftedOwnWordsOr } from '@/lib/maker-draft-store';
import { StageAbout } from './stage-panel/kit';
import { StageLookRow } from './stage-panel/stage-look-row';
import { keepPartLook, partLookFields, partLookTarget, partStyleIsEmptyOn, type PartLookField } from './stage-panel/part-look';
import type { MakerPartOps } from './maker-part-ops';
import { keepPartWords, readPartWords, showPartWords, type PartWordsField } from './stage-panel/part-words';
import { ActionButton } from '@/components/action-button';
import { HUB_TOOLS_LABEL, MAKER_OPEN_TOOLS_EVENT } from '@/lib/event-hub-tools';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import {
  CANVAS_SILENT_RELOAD,
  CANVAS_SILENT_WORDS,
  MAKER_CANVAS_RELOAD_EVENT,
  MAKER_CANVAS_SILENT_EVENT,
  type MakerCanvasSilentDetail,
} from '../../website/editor/_components/canvas-bridge-watch';
import { SEE_AS, SEE_AS_ANY_ROLE, SEE_AS_EDITING, seeAsDrawingLine, seeAsDrawsMe, seeAsLabel, seeAsRoleDrawingLine, type SeeAs } from '@/lib/see-as';
import { COVER_OPENING_TAG_ATTR, COVER_OPENING_TAG_CSS, coverOpeningTag, revealPageInk } from './stage-panel/reveal-picture';
import { guestsSettingsHref } from '@/lib/event-settings-record';
import { guestsViewHref } from '@/lib/guests-views';
import type { StudioTileKey } from '@/lib/studio-tiles';
import type { LifecyclePhase } from '@/lib/invitation-widgets';
import { MAKER_OPEN_LOOK_EVENT, MAKER_OPEN_PAGES_EVENT, MAKER_OPEN_PART_EVENT, MAKER_PLAY_PICKED_EVENT, MAKER_PREVIEW_EVENT, MAKER_STAGE_PICK_EVENT, MAKER_STAGE_SAY_EVENT, MAKER_STAGE_TOOL_EVENT, useMaker } from './maker-context';
import { makerPagePick, makerPageValue, makerStageLabel } from './maker-bar';
import type { StagePageOption } from './stage-item-menu';
/* ＋ ↕ 🗑 🎭 PR 3 — the part's edges, the ＋ sheet, the one confirm, the Reveal part (same lazy chunk). */
import { PART_PAD, RevealPartTools, RevealPlay, askPartOps, makerPartRectOnScreen, makerPartTopOnScreen, revealStageOf, usePartEdits } from './add-part-sheet';
import { noteRiseFrom } from '@/lib/maker-editor-rise';
import { partsInPageOrder } from '@/lib/maker-part-step';
import { SCENE_COLLAPSE_CALM_MS, SCENE_COLLAPSE_EASE, SCENE_COLLAPSE_MS, SCENE_STATUS_MS } from '@/lib/maker-scene-drag';
import { BlockAnimateRows, ScenePhotoRow, SectionNames, StagePlayStatus, VenuePictureRows } from './details-lazy';
import { BLOCK_EMPTY_WHY, BLOCK_SAMPLE_WHY, blockOfCanvas, blockTakesGround } from '@/lib/block-looks';
import { BlockGroundRows } from './stage-panel/block-background';
import { CameraPage } from './stage-panel/camera-page';
import { CameraPartNote } from './stage-panel/camera-face';
import { ToolLock } from './stage-panel/tool-lock';
import { DateEdit } from './stage-panel/date-edit-lazy';
import { keepPostEventWords, postEventAbout, postEventSceneNow } from './stage-panel/post-event-edit';
import { PostEventShown } from './stage-panel/post-event-shown';
import { POST_EVENT_ABOUT } from '../../website/editor/_components/post-event-scene-panel';
import { DeskParts, DeskStep, STAGE_DESK_CSS, useDeskAnimate, useDeskLookInView, useDeskRowsTop } from './stage-panel/desk';
import { useIsDesktop } from '@/lib/use-responsive';

import { makerPartCanvasOn, makerPartLabelOn, makerPartOfCanvas, makerPartsWithAdded, makerPostEventSceneOf } from '@/lib/maker-part-groups';
import { filedOnCanvas, makerStagesPages } from '@/lib/maker-stage-filing';
import { TypingBand } from '@/app/_components/typing-band';
import { swipeMayStep, swipeScrollsSideways } from '@/lib/maker-swipe';
import { gearText } from '@/app/_components/gear-text';

/**
 * 🎬 THE STAGES TOOLBAR — the new Maker's bottom bar on the Stages side, on a phone (owner 2026-10-09, the approved
 * clickable prototype `public/review/studio-head-prototype.html`; `TOOLBAR-SPEC-2026-10-09.md`, every quote his).
 * Behind `stagesStudio`, the one Maker since 2026-10-25; loaded lazily (`details-lazy.tsx`), so the shipped Maker's first load carries none.
 *
 *   SHAPE    ONE FIXED HEIGHT (*"330 px it is"*), its top CURVED (*"make the upper part of the bottom toolbar
 *            curve"*), top to bottom (`lib/maker-stage-room.ts` `stageBarPx`):
 *              the handle                                         14   (drawn — nothing is dragged or folded)
 *              YOU'RE EDITING · INVITATION › DETAILS › VENUE      20   (*"but this above your editing"*)
 *              [ Edit | Style | Background | Animate ]  ▶         52   (*"so it is just Edit | Style | Background |
 *                                                                       Animate"* — words only, as wide as their words)
 *              FOUR ROWS                                          48-px rows, 6 apart (44 / 4 on a short phone)
 *              the room under the last row                        the phone's safe area, never under 10
 *   ROWS     *"the rule is always start from the top"*: a tool fills from row 1, its empty rows are at the bottom,
 *            and nothing scrolls up and down. Edit's rows are this file's own (`stage-panel/stage-edit.tsx`); Style,
 *            Background and Animate are the work area's, laid over the same four rows (`[data-phone-chrome="panel"]`).
 *   GONE     the stage ▾ (the top bar's Stages ▾ opens `StageItemMenu` — *"means we can remove this"*), "Tap a part
 *            of the page" and the row of part tiles (*"these are not the tools"*), the drag and the fold.
 *   SWIPE    across the toolbar: the next / previous part, on into the next page.
 *   ▶        the part picked, or — nothing picked — the whole stage, scene by scene; the toolbars slide away and
 *            one tap stops it.
 *   TYPING   the words of a plain-text part are typed ON THE PAGE: the toolbar slides away, the keyboard takes the
 *            bottom half, Done brings it back (the shipped `type-in-place.tsx` bar; one draft value with Studio ›
 *            Info — `the-typing-door-is-the-info-door.test.ts`).
 *   TAB BAR  the guest's own tab bar stays a BAR under the page preview (*"that is the bottom nav of the actual
 *            event hub"*) — a tap there changes page as a guest would.
 *
 * 🔑 A PICK IS A PAGE TAP. The toolbar asks the work area exactly what a tap on that part of the page asks
 * (`{ t: 'edit', key, el }` — the canvas's own message, `editor-bridge.tsx`), so the selection, the tools and the
 * page's outline are the shipped ones. The selector asks the work area for the tool's body
 * (`MAKER_STAGE_TOOL_EVENT`, `makerWorkTool`) and says which of the four is on (`setStageTool`).
 *
 * 🔒 NOTHING HERE WRITES. Every change is the shipped tools' own draft save, shown at once, counted on ✓,
 * published at Apply.
 */

/** 📐 The phone's own safe area at the foot of the screen (`env(safe-area-inset-bottom)`), in px — measured, never guessed. */
function safeBottomPx(): number {
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const h = probe.getBoundingClientRect().height;
    probe.remove();
    return Number.isFinite(h) && h > 0 ? h : 0;
  } catch {
    return 0;
  }
}

/** 🧠 The tool last used — kept while the toolbar is away (Studio, a Studio tool opened from Edit's door), so it is
 *  the one the next part opens on when the couple comes back (owner 2026-10-09: the last-used tool is remembered). */
let lastTool: MakerPartTool = 'edit';
/** How long the canvas is given to say it switched its page after a tap on the guests' bar. */
const STAGE_PAGE_ASK_MS = 450;
/** "Exit preview" sits this far above the screen's safe area — and above the guests' 44-px bar where there is one. */
export const STAGE_EXIT_GAP_PX = 12;
export const STAGE_EXIT_OVER_BAR_PX = 44 + STAGE_EXIT_GAP_PX;
/** 🔘 Where "Exit preview" parks on a stage's pages: the right edge, a little above the middle — the cover's foot is the
 *  RSVP button's and the "Swipe up" hint's (owner 2026-10-16, prototype v2 `.exitp`). */
export const STAGE_EXIT_EDGE_TOP = '36%';
export const STAGE_PREVIEW_REFUSED = { link: 'Links are switched off in preview.', send: 'Nothing is sent from a preview.' } as const;
/** Where Style's quiet row last took the couple — the panel picks the same part when they come back (‹). */
let resumeAt: { stage: MakerStageKey; page: string | null; part: MakerPartKey } | null = null;
/** 🧭 The tab that was on screen when this panel last stood — it is put back when the couple returns from Studio
 *  (the panel is not mounted there, and an edit made there reloads the canvas onto its first tab). */
let lastTab: { of: string; stage: LifecyclePhase; tab: string } | null = null;

const SHOWN_FRAME = 'iframe[data-maker-canvas-frame="shown"]';
/** The shown canvas's document — read by a row that lists what the page draws (the march's section headings). */
const readShownDoc = (): Document | null => document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument ?? null;

/* ── 🗳 THE RSVP STAGE: three screens, each its own frame (`maker-rsvp-stage.tsx`), each piece a part ──────────── */

/** The page tabs' icons — the prototype's `PICON` (i-reply · i-check · i-x). */
const RSVP_TAB_ICON: Record<RsvpStageScene, LucideIcon> = { form: Reply, thanks: Check, decline: X };

/**
 * A part's ONE door on the RSVP stage is where its content really lives FOR THESE SCREENS: the couple's mark, their
 * names, the date and the place keep their own (Logo · Info · Suppliers); the form and the two notes are the reply's
 * settings — Guests ⚙ since R1 (owner 2026-10-28; it was Studio › RSVP). The rest — each guest's own name, their ticket, the door's fixed words — has no door: its name, and ⓘ.
 */
const RSVP_OWN_DOOR: readonly MakerPartKey[] = ['logo', 'names', 'date', 'place'];
const RSVP_TOOL_PARTS: readonly MakerPartKey[] = ['rsvp', 'yesnote', 'nonote'];
function rsvpQuietRow(picked: MakerPartKey | null): ReturnType<typeof makerPartQuietRow> {
  if (!picked || RSVP_TOOL_PARTS.includes(picked)) return makerPartQuietRow('rsvp');
  return RSVP_OWN_DOOR.includes(picked) ? makerPartQuietRow(picked) : null;
}
/** ⓘ What a piece of the reply pages is, where nothing else says (host-only words, never a guest's). */
const RSVP_PART_ABOUT: Partial<Record<MakerPartKey, string>> = {
  ename: 'Every reply page opens with these words.',
  heroline: 'Your invitation line. You type it on the Invitation’s Welcome page.',
  /* 🗂 R1 (owner 2026-10-28): each move updates its own help — the form's settings are Guests ⚙'s now. */
  rsvp: 'Your RSVP settings — what it asks, the reply-by date, when replies open — live in Guests ⚙. A change here is the same setting.',
};

/** Ask the RSVP stage: show that screen · open (or fold) the picked part's tools. */
function askRsvpStage(detail: { scene?: RsvpStageScene; controls?: boolean }) {
  window.dispatchEvent(new CustomEvent(RSVP_STAGE_ASK_EVENT, { detail }));
}

/** The canvas keys the stage's page drew (its section markers) — what a tile can reach. */
function readPresent(frameSel: string = SHOWN_FRAME): Set<string> {
  const out = new Set<string>();
  try {
    const doc = document.querySelector<HTMLIFrameElement>(frameSel)?.contentDocument;
    doc?.querySelectorAll('[data-maker-section]').forEach((m) => {
      const k = m.getAttribute('data-maker-section');
      if (!k) return;
      out.add(k);
      /* …and the parts that section drew (`canvas|el`), so a part it did not draw is never a tile. */
      if (k === 'f:hero') findMakerSection(doc, k)?.querySelectorAll('[data-el]').forEach((p) => out.add(`${k}|${p.getAttribute('data-el')}`));
    });
    if (doc?.getElementById('site-entourage')) out.add('f:entourage');
    if (doc?.getElementById('site-story')) out.add('f:story');
  } catch {
    /* a canvas we cannot read offers no tiles — never a tile that does nothing */
  }
  return out;
}

/** The page each drawn part sits on, as the canvas filed it — `{}` on a canvas that is one page (or unreadable). */
function readFiled(): Record<string, string> {
  try {
    const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument;
    return doc ? filedOnCanvas(doc) : {};
  } catch {
    return {};
  }
}

/** The tab the stage's canvas has on screen NOW, read off the page itself — null: one page, another stage's frame, or unreadable. */
function readCanvasTab(stage: LifecyclePhase): string | null {
  try {
    const frame = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME);
    const doc = frame?.contentDocument;
    if (!frame || !doc || new URL(frame.src, window.location.href).searchParams.get('phase') !== stage) return null;
    return shownHubTab(doc);
  } catch {
    return null;
  }
}

/** Show `tab` on a canvas that just (re)loaded — its place untouched. False: that page is not there to show. */
function putTabBack(canvas: Window, tab: string): boolean {
  try {
    return showHubTab(canvas.document, tab);
  } catch {
    return false;
  }
}

/** The canvas frame a message came from, when it is one of `stage`'s (shown, or loading behind it) — else null. */
function stageCanvasOf(source: MessageEventSource | null, stage: LifecyclePhase): Window | null {
  if (!source) return null;
  for (const f of Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[data-maker-canvas-frame]'))) {
    if (f.contentWindow !== source) continue;
    try {
      return new URL(f.src, window.location.href).searchParams.get('phase') === stage ? f.contentWindow : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** To the canvas on screen (the stage's shown frame). */
function postToCanvas(message: unknown) {
  document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentWindow?.postMessage(message, window.location.origin);
}

export function StageTools({
  stage,
  rsvpOpen,
  options,
  value,
  onPickPage,
  onOpenStudio,
  suppliersHref,
  onPx,
  tools = false,
}: {
  /** 🧰 Draw the resting bar's third chip, Tools — only where the shell mounts its sheet (`HubToolsSheet`). */
  tools?: boolean;
  /** The lifecycle stage on screen. */
  stage: LifecyclePhase;
  /** The RSVP stage is open (its own three screens). */
  rsvpOpen: boolean;
  /** Every stage's pages — the shell's own Page ▾ options (`makerPageMenu`). */
  options: readonly StagePageOption[];
  /** The page on screen, as Page ▾ keys it. */
  value: string;
  /** The shell's Page ▾ door (`pickPage`). */
  onPickPage: (key: string) => void;
  /** Open a Studio tool in place — Style's quiet row (‹ in the top nav returns). `from`: the part it was opened for. */
  onOpenStudio: (key: StudioTileKey, from?: { label: string; focus: string | null }) => void;
  /** Suppliers, where the date and the venue are set. */
  suppliersHref: string;
  /** The toolbar's height (px, less the phone's safe area — the lower third adds that itself) — null: the lower third's own. */
  onPx: (px: number | null) => void;
}) {
  const maker = useMaker();
  const openTool = maker?.tool ?? null;
  const stageKey: MakerStageKey = rsvpOpen ? RSVP_STAGE_KEY : stage;
  const [screen, setScreen] = useState<RsvpStageScene>('form');
  const [tool, setToolNow] = useState<MakerPartTool>(lastTool);
  const setTool = useCallback((t: MakerPartTool) => {
    lastTool = t;
    setToolNow(t);
  }, []);
  const setToolRef = useRef(setTool);
  setToolRef.current = setTool;
  /** 🖼 A slot of a template scene tapped on the page — `ScenePhotoRow` opens its sheet once per `n`. */
  const [slotAsk, setSlotAsk] = useState<{ type: string; slot: number; n: number } | null>(null);
  const [picked, setPicked] = useState<MakerPartKey | null>(null);
  const [typing, setTyping] = useState(false);
  /** The words last tapped on the page (the part inside the section — `[data-el]`): Edit's rows follow it. */
  const [tapped, setTapped] = useState<string | null>(null);
  /* 🧩 THE LINE PICKED ON THE RSVP STAGE (owner 2026-10-09: "why is this grouped?" · "shouldn't it be per element?").
     Kept WITH the part it belongs to: a line is only "picked" while that same part is — a swipe to another part, a
     tab, or the ground lets it go without anything having to remember to clear it. */
  const [lineAtPart, setLineAtPart] = useState<{ part: MakerPartKey; line: string } | null>(null);
  /** The picked LINE of the picked part, on the RSVP stage — null: the part itself (the group). */
  const rsvpLine = rsvpOpen && picked && lineAtPart?.part === picked ? lineAtPart.line : null;
  /** 🃏 The picked part is a reply screen's CARD — its group of lines (`RSVP_LOOK_CARDS`). */
  const rsvpCard = rsvpOpen ? rsvpLookCard(picked) : null;
  /** What is picked on the RSVP stage, in a word: the line's name, or "Card" for a screen's group (controller
   *  2026-10-10: the group read "RSVP › Form › RSVP" — the prototype's own word for it is the card). */
  /* ＋ THE LIST OF A REPLY SCREEN (owner's ruling 2026-10-09 — a line can be ADDED: `rsvp-list-stage.tsx`): what a
     line the couple added is called, whether its Edit rows are the panel's, where ＋ stands on its frame, the sheet. */
  const rsvpList = useRsvpListStage({
    on: rsvpOpen,
    frameSel: rsvpStageFrameSelector(screen),
    part: picked,
    line: rsvpLine,
    onPick: useCallback((line: string | null, opens?: 'edit' | 'bg', on?: MakerPartKey) => {
      const part = on ?? pickedRef.current;
      if (!line || !part) return deselectRef.current();
      setLineAtPart({ part, line });
      /* ✋ A line held and dropped on a card that is not the picked part: that card's part is picked with it. */
      if (part !== pickedRef.current) pickPartRef.current(part);
      if (opens) setTool(opens);
    }, [setTool]),
    onSay: useCallback((words: string) => setWhyRef.current(words), []),
  });
  const rsvpLineName = rsvpLine ? (rsvpList.name ?? RSVP_LINE_NAME[rsvpLine] ?? rsvpLine) : rsvpCard ? RSVP_CARD_NAME : null;
  /** 🎨 A card, a line of one, or a line of the pass: each has Animate; Background is the card's (a line says whose). */
  const rsvpLooks = rsvpCard !== null || (rsvpOpen && rsvpLookLine(picked, rsvpLine) !== null);
  /** ✍ A picked line WITH words: its Edit is the stage's own panel (that line's words + its Start from ▾ —
   *  `maker-rsvp-ask.tsx`), so Edit's rows here stand aside and that panel stays in sight. */
  const rsvpLineTypes = rsvpLineWord(picked, rsvpLine) !== null || rsvpList.own;
  /** ⚙ The FORM'S CARD picked (no line): its Edit is the reply's settings, the stage's own panel in rows 1–3
   *  (`RsvpCardEditRows`) over this toolbar's row 4 — Earlier · Later · Remove, as on every part. */
  const rsvpCardEdits = rsvpOpen && picked === 'rsvp' && rsvpLine === null;
  /* Nothing picked → no line kept: the same part picked again from anywhere but a tap is the GROUP. */
  useEffect(() => {
    if (!picked) setLineAtPart(null);
  }, [picked]);
  /* 🃏 "Open the card" (a line's Background, `rsvp-line-look.tsx`): the line is let go and its screen's card is the
     picked part — the pass's Save button sits on the When-yes card. */
  useEffect(() => {
    if (!rsvpOpen) return;
    const open = () => {
      setLineAtPart(null);
      if (pickedRef.current === 'pass') pickPartRef.current('yesnote');
    };
    window.addEventListener(RSVP_OPEN_CARD_EVENT, open);
    return () => window.removeEventListener(RSVP_OPEN_CARD_EVENT, open);
  }, [rsvpOpen]);
  const [playing, setPlaying] = useState(false);
  /**
   * ✋ ▶ TAPPED, IT HOLDS (owner 1 Nov 2026, from a screen recording — `Maker_Animate_Preview_Scrub_LOCKED_2026-10-09.md`
   * §4, amended): when the canvas says the play reached its end (`rest`) the Maker does NOT return to editing — the
   * page stands on the finished look with "Exit preview" until a tap or that button (`stopPlay`). `playing` stays on
   * for the hold, so everything that steps aside for ▶ stays aside; this only says the play itself is over.
   */
  const [playRested, setPlayRested] = useState(false);
  /** 👁 ▶ held down: the whole page as a guest — the toolbar and the frame step aside, "Exit preview" brings them back. */
  const [previewing, setPreviewing] = useState(false);
  const previewingRef = useRef(false);
  previewingRef.current = previewing;
  /**
   * 🫥 THE TOOLBAR STOWED TO ITS HEAD (owner 2026-10-30, DECISION_LOG "EVENT PRO (look redesign) — … THE EDITING
   * TOOLBAR SHOWS AND HIDES"): a tap on the empty page, a scroll of the page or a swipe down puts it away — the part
   * stays picked, its frame stays on the page — and the head that is left ("You're editing · … ▴") brings it back, as
   * does any part or tool picked. It SHOWS on arrival (call 2: something is always picked) and hides on the first
   * scroll. A desktop's tools column never stows (`desk`).
   */
  const [stowed, setStowed] = useState(false);
  /** …the return's glide, for the length of it (the rule set's `data-stage-stow="back"`). */
  const [stowBack, setStowBack] = useState(false);
  /** Stow — never while a scene is held on the page (its own slide is on) or the page is a guest's (the preview). */
  const stowRef = useRef<() => void>(() => {});
  /** 👁 See as, as the Maker holds it (`maker-shell.tsx` seeAs/setSeeAs) — read by Exit preview, declared above it. */
  const seeAsNow = useRef<{ seeAs: SeeAs | null; set?: (next: SeeAs | null) => void; setRole?: (next: string | null) => void }>({ seeAs: null });
  seeAsNow.current = { seeAs: maker?.seeAs ?? null, set: maker?.setSeeAs, setRole: maker?.setSeeAsRole };
  /** Where they were when the preview began — the page, the part: Exit returns to exactly that. */
  const before = useRef<{ picked: MakerPartKey | null; page: string | null }>({ picked: null, page: null });
  /** Animate's phase (the same store the tool itself reads): ▶ plays the one they are on. */
  const [animatePhase] = useAnimatePhase();
  /** The toolbar's one toast, for the listeners declared above it. */
  const setWhyRef = useRef<(words: string) => void>(() => {});
  /** The tool whose rows are on screen, the stage's pages and the page turn — for ▶, declared above them. */
  const shownToolRef = useRef<MakerPartTool>(lastTool);
  const pagesRef = useRef<ReadonlyArray<{ key: string; option: string }>>([]);
  const goToPageRef = useRef<(key: string, option: string) => void>(() => {});
  /** ▶ The picked part's sequence as the canvas plays it: the phase now, and what it has none of (`play-sequence.ts`). */
  const [seq, setSeq] = useState<{ phase: string; skipped: string[] } | null>(null);
  /** 🎬 ▶ is playing the Cover Scene: veil → unveil → entrance has no phases to name, so the status bar stays away. */
  const [coverPlay, setCoverPlay] = useState(false);
  /* What it had none of stays said for as long as ▶ holds its end, and goes with it (`stopPlay`). */
  const [present, setPresent] = useState<Set<string>>(() => new Set());
  /** The page each drawn part is on, as the canvas filed it (`[data-hub-tab]`) — the canvas is the one truth. */
  const [filed, setFiled] = useState<Record<string, string>>({});
  /** 🧭 The tab the canvas has ON SCREEN, as the canvas said it (its `ready` and every switch) — never guessed. */
  /* `suppliersHref` names the event: another event's Maker never opens on this one's last page. */
  const [canvasTab, setCanvasTab] = useState<{ stage: LifecyclePhase; tab: string } | null>(lastTab?.of === suppliersHref ? lastTab : null);
  lastTab = canvasTab ? { of: suppliersHref, stage: canvasTab.stage, tab: canvasTab.tab } : null;
  const tabRef = useRef(canvasTab);
  tabRef.current = canvasTab;
  const rootRef = useRef<HTMLDivElement>(null);

  /* ── where we are ── */
  /* 🧭 THE STAGE'S PAGES ARE THE CANVAS'S PAGES — one list (`makerStagesPages`, which the canvas groups by too):
     every page it names is a tab here, whether or not a scene of the couple's sits on it yet (its page is drawn
     all the same), and a stage the canvas draws as ONE page has no tabs at all. The words and the pick are still
     the shell's own Page ▾ options — a page the event's bar drops (no Love Story) is dropped here with it. */
  const pages = useMemo(() => {
    /* 🗳 The RSVP stage's screens go by ONE word each, on the tab and in the label over it: Form · When yes · When no. */
    if (rsvpOpen) return RSVP_STAGE_SCENES.map((s) => ({ key: s.key as string, label: s.tab, tab: s.tab, option: RSVP_STAGE_KEY as string }));
    const own = new Set(makerStagesPages(stage).map((p) => p.key));
    return options.flatMap((o) => {
      const pk = makerPagePick(o.key);
      return pk?.kind === 'page' && pk.stage === stage && own.has(pk.page) ? [{ key: pk.page, label: o.label, tab: o.label, option: o.key }] : [];
    });
  }, [options, rsvpOpen, stage]);
  const shownPage = (() => {
    if (rsvpOpen) return screen;
    const has = (k: string | null | undefined): k is string => Boolean(k) && pages.some((p) => p.key === k);
    /* The canvas's own word first (owner 08 Oct: on Me the label read "Welcome" — the shell's page follows the
       scroll and the selection, the canvas knows the tab it shows); the shell's page until the canvas has said. */
    if (canvasTab?.stage === stage && has(canvasTab.tab)) return canvasTab.tab;
    const pk = makerPagePick(value);
    return pk?.kind === 'page' && pk.stage === stage && has(pk.page) ? pk.page : (pages[0]?.key ?? null);
  })();
  /* 🎭 The Reveal leads Save the Date, Invitation › Welcome and The Day › Live — never drawn
     on the editing canvas (it plays over the cover), so its tile is the page map's own. ＋ A
     part the couple ADDED is a tile of the page it was added to (`makerPartsWithAdded`). */
  const revealStage = rsvpOpen ? null : revealStageOf(stage);
  const tappableWith = useCallback(
    (page: string | null, present: Set<string>): MakerPartKey[] => {
      /* …and only the parts the page DREW (`makerPartIsDrawn`): a cover with no invite line has no "Invite line". */
      const drawnHere = makerPartsWithAdded({ stage, page, pages: pages.map((p) => p.key), drawn: [...present], filed }).filter((k) => makerPartIsDrawn(k, present));
      const withReveal = revealStage && page && makerPartsOnPage(stage, page)[0] === 'reveal' ? (['reveal', ...drawnHere] as MakerPartKey[]) : drawnHere;
      /* 🎛 The Camera is never drawn on the editing page (`the-maker-canvas-draws-no-camera`) — on its own page its
         tile is the page map's, and its rows are this panel's own (`CameraPartNote`). */
      return page && makerPartsOnPage(stage, page).includes('camera') && !withReveal.includes('camera') ? [...withReveal, 'camera'] : withReveal;
    },
    [filed, pages, revealStage, stage],
  );
  const tappableOn = useCallback((page: string | null): MakerPartKey[] => tappableWith(page, present), [present, tappableWith]);
  /** 🗳 The frame the stage's page is drawn in: the shown canvas — or, on the RSVP stage, the screen on show. */
  const frameSel = rsvpOpen ? rsvpStageFrameSelector(screen) : SHOWN_FRAME;
  /* 🗳 The RSVP stage's parts are the ones its screen DREW (its markers, and the masthead's named parts) — never a
     tile for a piece the page did not draw (no venue yet, no invitation line). */
  const parts = useMemo(
    () => (rsvpOpen ? makerPartsTappable(RSVP_STAGE_KEY, screen, present) : tappableOn(shownPage)),
    [present, rsvpOpen, screen, shownPage, tappableOn],
  );
  const pageLabel = pages.find((p) => p.key === shownPage)?.label ?? null;

  /* The canvas's sections, read again whenever a canvas says it is ready, or the page moves. */
  useEffect(() => {
    const read = () => {
      setPresent(readPresent(frameSel));
      setFiled(readFiled());
    };
    read();
    /* 🧭 …and the tab it has on screen, off the page itself: this panel may mount after the canvas said `ready`
       (it is lazy), and a stage warmed behind the canvas is shown without saying it again. */
    const tab = readCanvasTab(stage);
    const was = tabRef.current;
    /* The canvas reloaded while this panel was away (Studio): the page the couple left is put back. */
    const frame = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentWindow;
    const putBack = Boolean(tab && was?.stage === stage && was.tab !== tab && frame && putTabBack(frame, was.tab));
    if (tab && !putBack) setCanvasTab((c) => (c?.stage === stage && c.tab === tab ? c : { stage, tab }));
    const onReady = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown } | null;
      /* …or an RSVP screen says it is up (`rsvpReady`): its parts are named by then. */
      if (d?.source === 'setnayan-site' && (d.t === 'ready' || d.t === 'rsvpReady')) window.setTimeout(read, 60);
    };
    window.addEventListener('message', onReady);
    return () => window.removeEventListener('message', onReady);
  }, [stage, shownPage, frameSel]);

  /* 🗳 THE RSVP SCREEN ON SHOW IS THE STAGE'S TO SAY (`RSVP_STAGE_SCENE_EVENT`) — the label and the tab under-
     line follow the canvas, never a guess (the rule every Stages tab keeps). `wanted`: a screen asked for before
     the stage was up is asked for again once it says where it is. */
  const wanted = useRef<RsvpStageScene | null>(null);
  /** 🧭 The slot at the foot of the RSVP stage's own column, where its tab row stands (`RSVP_STAGE_BAR_SLOT`). */
  const [rsvpBarSlot, setRsvpBarSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!rsvpOpen) return setRsvpBarSlot(null);
    const findSlot = () => setRsvpBarSlot(document.querySelector<HTMLElement>(`[${RSVP_STAGE_BAR_SLOT}]`));
    findSlot();
    const now = document.querySelector('[data-rsvp-stage]')?.getAttribute('data-rsvp-stage');
    if (isRsvpStageScene(now)) {
      /* A screen asked for on the way in (the stage menu's "When yes") is asked for now that the stage is up. */
      if (wanted.current && wanted.current !== now) askRsvpStage({ scene: wanted.current });
      else setScreen(now);
    }
    const onScene = (e: Event) => {
      const s = (e as CustomEvent<unknown>).detail;
      if (!isRsvpStageScene(s)) return;
      /* The stage is up (it says so as it mounts): its slot is there to stand the tab row in. */
      findSlot();
      const w = wanted.current;
      wanted.current = null;
      if (w && w !== s) return askRsvpStage({ scene: w });
      setScreen(s);
      /* Its parts are read off the frame now on show (a kept frame says `rsvpReady` only once). */
      window.setTimeout(() => setPresent(readPresent(rsvpStageFrameSelector(s))), 60);
    };
    window.addEventListener(RSVP_STAGE_SCENE_EVENT, onScene);
    return () => window.removeEventListener(RSVP_STAGE_SCENE_EVENT, onScene);
  }, [rsvpOpen]);
  /** Open one of the RSVP stage's three screens — from its top (the stage tells its frame, `rsvpTop`). */
  const goToScreen = useCallback((s: RsvpStageScene) => {
    wanted.current = s;
    setScreen(s);
    askRsvpStage({ scene: s });
  }, []);

  /* 🧭 THE TAB ON SCREEN IS THE CANVAS'S TO SAY. It says it when it loads (`ready`) and after every switch
     (`hubTab`). A canvas that RELOADS comes back on its first tab: the tab that was on screen is put back at once
     (`putTabBack`), so a reload never moves the couple off the page they were editing, nor off their place on it
     (the Maker carries the scroll over right after). */
  useEffect(() => {
    const onTab = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown; tab?: unknown } | null;
      if (d?.source !== 'setnayan-site' || typeof d.tab !== 'string' || !d.tab) return;
      /* Only THIS stage's canvas — the one on screen, or its reload loading behind it; never a warm stage's. */
      const from = stageCanvasOf(e.source, stage);
      if (!from) return;
      if (d.t === 'hubTab') setCanvasTab({ stage, tab: d.tab });
      else if (d.t === 'ready') {
        const was = tabRef.current;
        /* The page that was on screen is put back NOW, on the fresh page's own document — before the buffered
           swap carries the scroll over (a task later), so the place is measured against the right page. A page
           that could not be put back is never named as if it were on screen. */
        if (was?.stage === stage && was.tab !== d.tab && putTabBack(from, was.tab)) return;
        setCanvasTab({ stage, tab: d.tab });
      }
    };
    window.addEventListener('message', onTab);
    return () => window.removeEventListener('message', onTab);
  }, [stage]);
  /** Open one of this stage's pages: the canvas swaps to it now, and the shell's Page ▾ is told (its own door). */
  const goToPage = useCallback(
    (key: string, option: string) => {
      postToCanvas({ source: 'setnayan-editor', t: 'hubTab', key: '', tab: key });
      onPickPage(option);
    },
    [onPickPage],
  );
  goToPageRef.current = goToPage;
  pagesRef.current = pages;

  /* ── the panel's height: half the screen while a part's tools are open ── */
  /* 🎭 The Reveal's tools are this panel's own (no work-area tool opens for it). */
  const revealOpen = picked === 'reveal' && revealStage !== null;
  /* 📷 …and so are the Camera's: no look to pick any more (owner 2026-10-24) — one line saying what it wears. */
  const cameraOpen = picked === 'camera' && !rsvpOpen;
  /** A part whose only tool is Style (the pass is a guest's own card: no words or motion of its own to set). */
  const styleOnly = revealOpen || cameraOpen || rsvpOpen || picked === 'pass';
  const [revealPlaying, setRevealPlaying] = useState(false);
  const open = (openTool !== null || revealOpen || cameraOpen) && !typing && !playing && !previewing;
  /* 📐 THE TOOLBAR IS ONE HEIGHT (owner 2026-10-09: *"330 px it is"* — `stageBarPx`): the same with a part picked
     or none, never dragged, never folded. ▶ playing or ⌨ typing: away, no gap. ✋ A scene held on the page: away for
     as long as it is held (owner 2026-10-11). The lower third adds the phone's safe area to what it is told, so it
     is told the rest. */
  /* (The effect that says it stands under the part's edits, below: a scene held on the page slides it away too.) */
  /* 🎯 THE PICKED PART IN THE MIDDLE of the page left above the panel (prototype `centrePicked`: "making
     sure they see what element they are editing") — once the panel has risen; a part taller than that
     band lines up with its top. The canvas is a same-origin frame, scrolled here directly. */
  const pickedKey = picked ? MAKER_PARTS[picked].canvas : null;
  const pickedEl = picked ? (MAKER_PARTS[picked].el ?? null) : null;
  useEffect(() => {
    if (!open || !pickedKey) return;
    /* ✋ A part a hold on the page picked is picked where it is (`stageStill`): the page is never brought to its
       middle under the finger that holds a scene, nor after the drop. Any other pick clears it. */
    if (stageStill.key === pickedKey) return;
    stageStill.key = null;
    /* Once its tools are up — and again after the page under it settles (a page jump scrolls the canvas). */
    const t = window.setTimeout(() => centrePart(pickedKey, pickedEl, frameSel), STAGE_PANEL_MS + 40);
    const t2 = window.setTimeout(() => centrePart(pickedKey, pickedEl, frameSel), STAGE_PANEL_MS + 900);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(t2);
    };
  }, [open, pickedKey, pickedEl, frameSel, shownPage]);
  /* Its tools closed (×, a tap on nothing): nothing is picked. */
  useEffect(() => {
    if (openTool !== null) return;
    /* One tool handing over to another (the part's sheet → the scene's) is not a close —
       nor is the Reveal, whose tools are this panel's own. */
    const t = window.setTimeout(() => setPicked((p) => (p === 'reveal' || p === 'camera' ? p : null)), 400);
    return () => window.clearTimeout(t);
  }, [openTool]);

  /* ── asking the work area ── */
  const askTool = useCallback((t: MakerPartTool, k: MakerPartKey | null) => {
    /* After the work area has drawn the pick (two frames: its state, then its render). */
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        /* Text and Animate are a PART's own: one part of a bigger section (the names, the date)
           opens its own sheet — the shipped door the Apply sheet's "Go to" uses. */
        const def = k ? MAKER_PARTS[k] : null;
        /* Edit, Style and Background are all read off the scene's Format; Animate is the part's own (`makerWorkTool`). */
        const work = makerWorkTool(t);
        if (work !== 'style' && def?.canvas && def.el && !rsvpOpenRef.current) {
          window.dispatchEvent(
            /* 🕯 The cover's words and the closing's line are the hero row's (`elementCanvasOwner`). */
            new CustomEvent(MAKER_OPEN_PART_EVENT, { detail: { key: def.canvas, widgetType: elementCanvasOwner(def.canvas), el: def.el } }),
          );
        }
        window.dispatchEvent(new CustomEvent(MAKER_STAGE_TOOL_EVENT, { detail: work }));
      }),
    );
  }, []);
  const openToolRef = useRef(openTool);
  openToolRef.current = openTool;
  const rsvpOpenRef = useRef(rsvpOpen);
  rsvpOpenRef.current = rsvpOpen;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  /** The tool to open on a part: the one last used — or the first that has something to set there (it is remembered
   *  all the same, and comes back on the next part that has it — `makerPartToolFor`). */
  const toolFor = useCallback((k: MakerPartKey | null): MakerPartTool => makerPartToolFor(k, toolRef.current), []);
  const pickPart = useCallback(
    (k: MakerPartKey) => {
      setPicked(k);
      setStowed(false);
      setSlotAsk(null);
      if (k === 'reveal' || k === 'camera') {
        /* 🎭 🎛 Its tools are drawn here; whatever the work area had open folds. */
        openToolRef.current?.close();
        return;
      }
      if (rsvpOpen) {
        /* The RSVP stage's screens carry their own tools (`maker-rsvp-stage.tsx`): they open for the part picked.
           ⚠ Never the `edit` below — the work area stays mounted under this stage and would take the selection. */
        askRsvpStage({ controls: true });
        return;
      }
      const def = MAKER_PARTS[k];
      if (!def.canvas) return;
      /* 🔑 The canvas's own message — the same selection a tap on the page makes. It carries `stagePick`: this panel
         hears its OWN message back in the very task the work area hears it (`onCanvas` below) and asks for the tool
         only then. Asked from here, two frames on, the ask could run BEFORE the message was delivered — the work area
         then opened the part's sheet on Text under a pressed Style pill (measured on the Maker lab, 2026-10-09:
         the tool was asked for at 487 ms, the pick arrived at 488 ms; Names and Logo, every time). */
      window.postMessage({ source: 'setnayan-site', t: 'edit', key: def.canvas, ...(def.el ? { el: def.el } : {}), stagePick: k }, window.location.origin);
    },
    [rsvpOpen],
  );
  const pickPartRef = useRef(pickPart);
  pickPartRef.current = pickPart;

  /* ── ↑ ↓ ✕ — the part above / below, and let go (owner 2026-10-07) ── */
  const deselect = useCallback(() => {
    setPicked(null);
    openToolRef.current?.close();
  }, []);
  const deselectRef = useRef(deselect);
  deselectRef.current = deselect;
  /**
   * ✕ · ← BACK · ESC · A TAP OUTSIDE · THE HANDLE DRAGGED DOWN — THE WAY BACK TO THE RESTING BAR (owner 20 Nov 2026,
   * DECISION_LOG "MAKER · WAY BACK + BUILT-IN GUEST PAGES"). A picked part pushes ONE history entry of its own (the app's
   * one mechanism, `useBackCloses`), so the phone's Back closes the toolbar instead of leaving the Maker; every other way
   * out steps back through that entry, so Back is never pressed twice. ⤢ Expand takes the entry over while it is up
   * (`maker-shell.tsx`), so Back closes Expand first, then the toolbar. A desktop's tools column has no Back of its own.
   */
  const desktopWide = useIsDesktop('lg');
  const closeBar = useBackCloses(picked !== null && !desktopWide, deselect);
  const closeRef = useRef(closeBar);
  closeRef.current = closeBar;
  /** The page's parts in their VISUAL order (measured on the canvas) — the order ↑ ↓ and the swipe walk. */
  const ordered = useCallback(() => partsInPageOrder(parts, (k) => makerPartTopOnScreen(stageKey, k, frameSel)), [frameSel, parts, stageKey]);
  /* A part tapped ON THE PAGE: the panel follows it (the work area has already opened its tools). */
  const where = useRef({ stageKey, shownPage });
  where.current = { stageKey, shownPage };
  /** 👆 Rise a scene's editor (the page tap above): the same door as the part's "Open <page>" row, and the way back. */
  const rise = (k: MakerPartKey, tile: MakerStudioTool) => {
    resumeAt = { stage: where.current.stageKey, page: where.current.shownPage, part: k };
    noteRiseFrom(makerPartRectOnScreen(where.current.stageKey, k, frameSel));
    /* At once (the Maker never waits on a tap). The work area selects the same tap's part too; the shell keeps the risen
       editor selected over it (`maker-shell.tsx`, "A RISEN EDITOR HOLDS THE SELECTION"). */
    onOpenStudio(tile, { label: makerPartLabelOn(where.current.stageKey, k), focus: makerPartStudioDoor(k)?.focus ?? null });
  };
  const riseRef = useRef(rise);
  riseRef.current = rise;
  useEffect(() => {
    const onCanvas = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown; key?: unknown; el?: unknown; line?: unknown; phase?: unknown; stagePick?: unknown } | null;
      if (d?.source !== 'setnayan-site') return;
      if (e.source === window) {
        /* This panel's own pick, heard back (`pickPart`): the work area has the selection now — ask for the tool. */
        if (d.t === 'edit' && typeof d.stagePick === 'string' && d.stagePick in MAKER_PARTS) {
          const k = d.stagePick as MakerPartKey;
          askTool(toolFor(k), k);
        }
        return;
      }
      if (d.t === 'edit' && typeof d.key === 'string') {
        /* 🫥 A part tapped on the page (the one already picked too): the toolbar comes back up. */
        setStowed(false);
        const k =
          makerPartOfTap(where.current.stageKey, where.current.shownPage, d.key, typeof d.el === 'string' ? d.el : null) ??
          makerPartOfCanvas(where.current.stageKey, d.key);
        /* 🧭 A tap a REGION took (`f:story`, the Love Story's `#site-story`) names the part it holds — and the part's
           own section is picked, so the work area holds the scene (its looks under Style, its motion under Animate),
           never the region's panel (owner 2026-10-19, live: Style showed the Love Story's moments). */
        const own = makerCanvasKeyOf(d.key);
        /* The section's own tap, said for it — the work area selects the scene as if it were tapped (no page jump: the
           part stays on the page it was tapped on); this panel hears its own message back and lets it pass, and the
           pick below goes on as for any tap. */
        if (k && own !== d.key && readPresent().has(own)) window.postMessage({ source: 'setnayan-site', t: 'edit', key: own }, window.location.origin);
        /* ✋ A tap that names NO part (a legacy row's region — `home`, `details`, …): nothing is picked, and the work
           area lets go of what it opened for it, so no tool shows a body the toolbar cannot name (the same day: Style
           drew a panel under "INVITATION › HOME"). Two frames on — after the work area has drawn the tap. */
        if (!k) {
          setPicked(null);
          setTapped(null);
          setSlotAsk(null);
          /* …only if nothing was picked since: a pick in those two frames keeps its body (a body never goes stale or empty
             under a part the toolbar names). */
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
            if (pickedRef.current === null) openToolRef.current?.close();
          }));
          return;
        }
        setPicked(k);
        setTapped(typeof d.el === 'string' ? d.el : null);
        /* 👆 A TAP ALWAYS SELECTS (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN, APPROVED"
           (2)): it used to rise the Logo Maker, the Love Story, the Schedule and E-Gifts full screen ("no way back" on
           E-Gifts). Now every part is selected, and ⤢ Expand on its toolbar is the one door to full screen
           (`makerPartExpands` → `rise`). */
        /* 🖼 A tap on one of a template scene's pictures (the bridge names its slot): Edit, with that picture's sheet
           open — `ScenePhotoRow` (owner 2026-10-18, "just make them work"). */
        const slot = (d as { slot?: unknown }).slot;
        const ownType = k ? makerOwnSceneType(k) : null;
        if (k && ownType && typeof slot === 'string' && /^[0-5]$/.test(slot)) {
          setSlotAsk((was) => ({ type: ownType, slot: Number(slot), n: (was?.n ?? 0) + 1 }));
          setToolRef.current('edit');
          askTool('edit', k);
          return;
        }
        /* Any other tap asks for no picture: a sheet asked for earlier never opens again by itself. */
        setSlotAsk(null);
        askTool(toolFor(k), k);
      } else if (d.t === 'type' && d.phase === 'start') {
        /* 👆 A tap on the page only selects: the rule answers no for every part (`makerStageMayType`, 2026-10-09) —
           the work area takes the tap's caret back, and the toolbar stays. */
        const attr = document.querySelector('[data-maker-shell]')?.getAttribute('data-stage-picked') ?? null;
        if (makerStageMayType(attr, typeof d.key === 'string' ? d.key : '', typeof d.el === 'string' ? d.el : null)) setTyping(true);
      }
      else if (d.t === 'playDone') setPlaying(false);
      /* 👁 In the whole-page preview a tap the canvas would not follow (a link away, a form being sent) is SAID. */
      else if (d.t === 'guestRefused') {
        const words = STAGE_PREVIEW_REFUSED[(d as { what?: unknown }).what === 'send' ? 'send' : 'link'];
        setWhyRef.current(words);
      }
      /* A tap on the page's ground, between parts: back to the resting bar — "Tap any scene to edit it · Look · Pages"
         (owner 20 Nov 2026, DECISION_LOG "MAKER · WAY BACK + BUILT-IN GUEST PAGES": *"Tap outside the scene"*). It only
         put the toolbar away until then (2026-10-30). */
      else if (d.t === 'tapOutside' && !previewingRef.current) closeRef.current();
      /* 🫥 The couple scrolls the page (a finger or a wheel — `editor-bridge.tsx`): the toolbar is put away. */
      else if (d.t === 'pageScroll' && !previewingRef.current) stowRef.current();
      else if (d.t === 'playSeq' && typeof d.phase === 'string') {
        const skipped = Array.isArray((d as { skipped?: unknown }).skipped)
          ? ((d as { skipped: unknown[] }).skipped.filter((x) => typeof x === 'string') as string[]).slice(0, 3)
          : [];
        setSeq({ phase: d.phase, skipped });
        /* ✋ The end is held, not left: Exit preview (or a tap) returns to editing. */
        if (d.phase === 'rest') setPlayRested(true);
      }
      /* 🗳 THE RSVP STAGE'S SCREENS (`rsvp-canvas-bridge.tsx`) — their own messages, so the work area mounted under
         the stage never hears a tap there as one of its own (`rsvp-canvas-parts.ts`). A tap PICKS the part under it
         (the same map a tap on any stage's page reads); a tap on the ground lets it go; a second tap on the picked
         part's words types them on the page — the panel steps aside until Done. */
      else if (where.current.stageKey !== RSVP_STAGE_KEY) return;
      else if (d.t === RSVP_PICK_MESSAGE && typeof d.key === 'string') {
        const k = makerPartOfTap(RSVP_STAGE_KEY, where.current.shownPage, d.key, typeof d.el === 'string' ? d.el : null);
        /* The line under the finger (or none: the section between its lines — the group). */
        const tappedLine = k ? rsvpLineOf(d.key, typeof d.line === 'string' ? d.line : null) : null;
        setLineAtPart(k && tappedLine ? { part: k, line: tappedLine } : null);
        if (k) pickPartRef.current(k);
        else deselectRef.current();
      } else if (d.t === RSVP_GROUND_MESSAGE) stowRef.current();
      else if (d.t === RSVP_TYPING_MESSAGE && d.phase === 'start') setTyping(true);
      else if (d.t === 'rsvpReady') sendRsvpPickedRef.current();
    };
    window.addEventListener('message', onCanvas);
    return () => window.removeEventListener('message', onCanvas);
  }, [askTool, toolFor]);

  /* ⌨ A FIRST tap on a part's words (the work area took the caret back): the part is picked. */
  useEffect(() => {
    const onPick = (e: Event) => {
      const d = (e as CustomEvent<{ key?: unknown; el?: unknown }>).detail;
      if (!d || typeof d.key !== 'string') return;
      const el = typeof d.el === 'string' ? d.el : null;
      const k = makerPartOfTap(where.current.stageKey, where.current.shownPage, d.key, el) ?? makerPartOfCanvas(where.current.stageKey, d.key);
      setTapped(el);
      if (k) return pickPart(k);
      /* A part the map does not name: the canvas's own selection, all the same. */
      window.postMessage({ source: 'setnayan-site', t: 'edit', key: d.key, ...(el ? { el } : {}) }, window.location.origin);
    };
    window.addEventListener(MAKER_STAGE_PICK_EVENT, onPick);
    return () => window.removeEventListener(MAKER_STAGE_PICK_EVENT, onPick);
  }, [pickPart]);
  /* 💬 A line a body under the toolbar asks it to say (`MAKER_STAGE_SAY_EVENT`). */
  useEffect(() => {
    const onSay = (e: Event) => {
      const words = (e as CustomEvent<unknown>).detail;
      if (typeof words === 'string' && words) setWhyRef.current(words);
    };
    window.addEventListener(MAKER_STAGE_SAY_EVENT, onSay);
    return () => window.removeEventListener(MAKER_STAGE_SAY_EVENT, onSay);
  }, []);
  /* 🔑 Which part is picked, on the shell — the work area and the reply pages read it with every tap (the typing
     rule's `picked`; the answer is "select only" now, and the reply pages bring the picked part into view with it). */
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('[data-maker-shell]');
    const attr = open ? makerStagePickedAttr(picked) : null;
    if (attr) shell?.setAttribute('data-stage-picked', attr);
    else shell?.removeAttribute('data-stage-picked');
    return () => shell?.removeAttribute('data-stage-picked');
  }, [open, picked]);
  /* 🗳 …and the RSVP stage's screens are told which part is picked (they bring it into view; `makerStageMayType`
     is asked on the page in the tap itself, and answers that a tap only selects). */
  const sendRsvpPicked = useCallback(() => {
    const now = document.querySelector('[data-maker-shell]')?.getAttribute('data-stage-picked') ?? null;
    document.querySelectorAll<HTMLIFrameElement>('iframe[data-rsvp-stage-frame]').forEach((f) => {
      f.contentWindow?.postMessage({ source: 'setnayan-editor', t: RSVP_PICKED_MESSAGE, picked: now }, window.location.origin);
    });
  }, []);
  const sendRsvpPickedRef = useRef(sendRsvpPicked);
  sendRsvpPickedRef.current = sendRsvpPicked;
  useEffect(() => {
    if (rsvpOpen) sendRsvpPicked();
  }, [rsvpOpen, open, picked, sendRsvpPicked]);

  /* ⌨ Done brings the panel back ON THE SAME PART (prototype `endTyping`): the part typed in is picked again. */
  const typedPart = useRef<MakerPartKey | null>(null);
  const wasTyping = useRef(false);
  useEffect(() => {
    if (typing && !wasTyping.current) typedPart.current = picked;
    if (!typing && wasTyping.current && typedPart.current) {
      const k = typedPart.current;
      typedPart.current = null;
      window.setTimeout(() => pickPart(k), 60);
    }
    wasTyping.current = typing;
  }, [typing, picked, pickPart]);

  /* ⌨️ Typing on the page: the panel is away until the words' bar is gone (Done). */
  useEffect(() => {
    if (!typing) return;
    const gone = () => !document.querySelector('[data-type-bar]');
    const first = window.setTimeout(() => gone() && setTyping(false), 900);
    const mo = new MutationObserver(() => {
      if (gone()) setTyping(false);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(first);
      mo.disconnect();
    };
  }, [typing]);

  /* ‹ Back from a Studio tool Style's quiet row opened: the same stage and part. */
  useEffect(() => {
    const r = resumeAt;
    if (!r || r.stage !== stageKey || r.page !== shownPage || !parts.includes(r.part)) return;
    resumeAt = null;
    pickPart(r.part);
  }, [parts, pickPart, shownPage, stageKey]);

  /* ── ⟷ swipe: the next / previous part, on into the next page ── */
  const pendingStep = useRef<1 | -1 | null>(null);
  const step = useCallback(
    (dir: 1 | -1) => {
      /* The page the picked part is ON — the canvas may have scrolled the page the bar names. */
      const home =
        picked && !parts.includes(picked) && !rsvpOpen
          ? (pages.find((p) => tappableOn(p.key).includes(picked))?.key ?? shownPage)
          : shownPage;
      /* ↑ ↓ and the swipe walk the page in the order it is DRAWN (owner 2026-10-07: "the next element under it"). */
      const drawnHere = home === shownPage ? ordered() : [];
      const here = home === shownPage ? (drawnHere.length ? drawnHere : parts) : tappableOn(home);
      const r = makerStepPart({ parts: here, at: picked, pages: pages.map((p) => p.key), page: home, dir });
      if (!r) return;
      if (r.part) return pickPart(r.part);
      pendingStep.current = dir;
      if (rsvpOpen) goToScreen(r.page as RsvpStageScene);
      else goToPage(r.page, makerPageValue(stage, r.page));
    },
    [goToPage, goToScreen, ordered, pages, parts, pickPart, picked, rsvpOpen, shownPage, stage, tappableOn],
  );
  /* The next page is on screen and its parts are read: pick its first (or, going back, its last). */
  useEffect(() => {
    const dir = pendingStep.current;
    if (dir === null || parts.length === 0) return;
    pendingStep.current = null;
    pickPart(dir === 1 ? parts[0]! : parts[parts.length - 1]!);
  }, [parts, pickPart]);
  const stepRef = useRef(step);
  stepRef.current = step;
  /* 👆 SOMETHING IS ALWAYS PICKED ON ARRIVING (owner 2026-10-09, the prototype's `body()`; the controller's call: the
     first part the page DRAWS — `ordered()`, measured on the canvas, never the map's order). Once per arrival at a
     stage's page: a tap on the page's ground still lets go, and the toolbar's rows stay empty until the next pick.
     A step into the page (‹ › / a swipe) and a return from Studio pick their own part — this one stands back. */
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const orderedRef = useRef(ordered);
  orderedRef.current = ordered;
  /** Does Edit have a row for this part — words the page draws for it, or its one door? */
  const hasEditRow = (k: MakerPartKey): boolean => {
    if (rsvpOpen) return rsvpQuietRow(k) !== null;
    if (makerPartQuietRow(k) !== null) return true;
    const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument ?? null;
    return readPartWords(doc, makerPartCanvasOn(stageKey, k), MAKER_PARTS[k].el ?? null, '').length > 0;
  };
  const hasEditRowRef = useRef(hasEditRow);
  hasEditRowRef.current = hasEditRow;
  const partsRef = useRef(parts);
  partsRef.current = parts;
  const tappableOnRef = useRef(tappableOn);
  tappableOnRef.current = tappableOn;
  const arrived = useRef<{ stage: MakerStageKey | null; at: string | null }>({ stage: null, at: null });
  useEffect(() => {
    const at = `${stageKey}/${shownPage ?? ''}`;
    if (arrived.current.at === at || parts.length === 0 || typing || playing || previewing) return;
    /* After the page has laid the tab out (the same wait the parts are read with). */
    const t = window.setTimeout(() => {
      if (arrived.current.at === at) return;
      /* …the first of them Edit has a row for (its words, or its door) — never an empty tool, never the Reveal
         (`makerArrivalPart`; the controller's calls, 2026-10-09). A tap still picks any part. */
      const first = makerArrivalPart(orderedRef.current(), hasEditRowRef.current);
      if (!first) return;
      const was = arrived.current;
      arrived.current = { stage: stageKey, at };
      /* 🧹 A PART STILL HELD FROM WHERE THE COUPLE CAME FROM IS NOT THIS PAGE'S (`makerArrivalKeeps`): another stage's
         (the work area lets it go a moment later — the toolbar was then left on nothing), or one the canvas's own
         tab switch left behind on a hidden page. It is replaced; a part of THIS page (one just tapped, the one
         Studio came back to) is kept. */
      const keeps = makerArrivalKeeps({
        held: pickedRef.current,
        parts: partsRef.current,
        newStage: was.stage !== null && was.stage !== stageKey,
        canvasSaidThePage: tabRef.current?.stage === stage || rsvpOpenRef.current,
      });
      /* 🛋 NOTHING IS PICKED ON ARRIVING ANY MORE (owner 20 Nov 2026, the approved drawing's resting bar: "Tap any scene
         to edit it · Look · Pages"). A part held from another page is let go; the couple picks what to edit. */
      if (!keeps && pendingStep.current === null && pickedRef.current !== null) deselectRef.current();
    }, 160);
    return () => window.clearTimeout(t);
  }, [parts, playing, previewing, shownPage, stage, stageKey, typing]);
  /* 🧭 THE CANVAS SWITCHED ITS TAB under a part that is not on the new page: it is let go at once (owner: "the picked
     part clears") — the toolbar never shows a part of the page before; the arrival above then picks this page's. */
  const tabSeen = useRef<string | null>(canvasTab?.stage === stage ? canvasTab.tab : null);
  useEffect(() => {
    const tab = canvasTab?.stage === stage ? canvasTab.tab : null;
    if (tab === tabSeen.current) return;
    tabSeen.current = tab;
    const held = pickedRef.current;
    /* 👁 Not in the whole-page preview: they are walking the pages as a guest, and Exit puts the part back. */
    if (tab && held && !previewingRef.current && !partsRef.current.includes(held) && pendingStep.current === null) deselectRef.current();
  }, [canvasTab, stage]);
  /* 👆 A PAGE ASKED FOR ON THE GUESTS' BAR. The picked part is NOT let go on the tap: it goes when the page has
     really changed (above) — so a canvas that does not switch can never leave the toolbar on nothing (seen on the
     review copy, 2026-10-09: the lab's sample is drawn as ONE page, refuses the switch, and a tap on "Details" left
     no part picked and every tool blank). If the canvas has not switched shortly after, that page's first part is
     picked where it is drawn on the one page — the same "first part Edit has a row for". */
  const askPage = useCallback((key: string) => {
    window.setTimeout(() => {
      if (where.current.shownPage === key) return;
      const on = tappableOnRef.current(key);
      /* The page did not switch and a part of another page is still held: it is let go (nothing is picked for the
         couple any more — the resting bar, 20 Nov). */
      const held = pickedRef.current;
      if (held && !on.includes(held) && pendingStep.current === null) deselectRef.current();
    }, STAGE_PAGE_ASK_MS);
  }, []);
  /* ⌨ ↑ / ↓ step, Esc lets go — never while typing into a field or on the page. */
  /** The picked scene's own steps, for the keys (set under the part's edits, below). */
  const sceneKey = useRef<(step: 'up' | 'down' | 'remove') => void>(() => {});
  useEffect(() => {
    if (!picked || typing) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        /* ⌨ Alt + ↑ ↓ MOVES the picked scene (the prototype's keyboard); plain ↑ ↓ steps to the part above / below. */
        if (e.altKey) sceneKey.current(e.key === 'ArrowUp' ? 'up' : 'down');
        else step(e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        sceneKey.current('remove');
      } else if (e.key === 'Escape') deselect();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, typing, step, deselect]);

  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      /* 👉 Never a row's own sideways scroll — the Background tiles threw the couple off the part (`lib/maker-swipe.ts`). */
      const t = e.target instanceof Element ? e.target : null;
      from = swipeMayStep(t, (el) => swipeScrollsSideways(el as Element)) ? { x: e.clientX, y: e.clientY } : null;
    };
    const up = (e: PointerEvent) => {
      const f = from;
      from = null;
      if (!f) return;
      const dx = e.clientX - f.x;
      const dy = e.clientY - f.y;
      /* The prototype's rule: a clear sideways move — right = the next part. */
      if (Math.abs(dx) > 44 && Math.abs(dx) > 1.6 * Math.abs(dy)) stepRef.current(dx > 0 ? 1 : -1);
    };
    const cancel = () => {
      from = null;
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true);
    };
  }, []);

  /* ── ▶ play ── */
  const stopPlay = useCallback(() => {
    postToCanvas({ source: 'setnayan-editor', t: 'playStop' });
    setPlaying(false);
    setPlayRested(false);
    setSeq(null);
  }, []);
  /* ── 👁 the whole page as a guest (▶ held down) ── */
  const enterPreview = useCallback(() => {
    postToCanvas({ source: 'setnayan-editor', t: 'playStop' });
    setPlaying(false);
    setPlayRested(false);
    setSeq(null);
    before.current = { picked: pickedRef.current, page: where.current.shownPage ?? null };
    postToCanvas({ source: 'setnayan-editor', t: 'guest', on: true });
    setPreviewing(true);
  }, []);
  const exitPreview = useCallback(() => {
    postToCanvas({ source: 'setnayan-editor', t: 'guest', on: false });
    setPreviewing(false);
    /* 👁 Back to editing: the page is the couple's own again (the prototype's exitPreview — See as returns to You). */
    if (seeAsNow.current.seeAs !== null) seeAsNow.current.set?.(null);
    /* 🎭 …and Role ▾ to any guest, so the next See as starts plain. */
    seeAsNow.current.setRole?.(null);
    /* Back to exactly where they were: the page they left, then the part they held (the tool was never changed). */
    const was = before.current;
    const page = was.page && was.page !== where.current.shownPage ? pagesRef.current.find((p) => p.key === was.page) : null;
    if (page) goToPageRef.current(page.key, page.option);
    if (was.picked) window.setTimeout(() => pickPartRef.current(was.picked as MakerPartKey), page ? STAGE_PAGE_ASK_MS : 0);
  }, []);
  /* ⌨ In the preview the one button has the focus (Enter leaves), and Esc leaves from anywhere in the Maker. The shell
     is marked so the Maker's top bar slides away with the toolbar. */
  useEffect(() => {
    if (!previewing) return;
    const shell = document.querySelector<HTMLElement>('[data-maker-shell]');
    shell?.setAttribute('data-stage-previewing', '');
    const t = window.setTimeout(() => document.querySelector<HTMLElement>('[data-stage-exit-preview] button')?.focus({ preventScroll: true }), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitPreview();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      shell?.removeAttribute('data-stage-previewing');
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [previewing, exitPreview]);
  /* 👁 A SEE AS PICK REDRAWS THE CANVAS (its address gains `?as=`), and a fresh canvas takes taps as the Maker's again:
     while the preview is on, a canvas of this stage that says it loaded is told at once that it is a guest's. */
  useEffect(() => {
    if (!previewing) return;
    const onReady = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown } | null;
      if (d?.source !== 'setnayan-site' || d.t !== 'ready') return;
      stageCanvasOf(e.source, stage)?.postMessage({ source: 'setnayan-editor', t: 'guest', on: true }, window.location.origin);
    };
    window.addEventListener('message', onReady);
    return () => window.removeEventListener('message', onReady);
  }, [previewing, stage]);
  /* Leaving the stage, or the toolbar, while previewing: the canvas gets its taps back. */
  useEffect(() => () => postToCanvas({ source: 'setnayan-editor', t: 'guest', on: false }), []);
  /* 👁 THE ONE PREVIEW IS THE TOP BAR'S 👁 (owner 20 Nov 2026, "What this removes" 9 — it replaces holding ▶): the shell's
     eye asks for it (`MAKER_PREVIEW_EVENT`), and the same "Exit preview" · See as ▾ come back here. */
  useEffect(() => {
    const on = () => {
      if (!previewingRef.current) enterPreview();
    };
    window.addEventListener(MAKER_PREVIEW_EVENT, on);
    return () => window.removeEventListener(MAKER_PREVIEW_EVENT, on);
  }, [enterPreview]);
  /* ▶ PICKING A MOTION PLAYS IT AT ONCE (owner 20 Nov 2026, DECISION_LOG "MAKER TABS REVISITED" (3)): Animate asks
     (`MAKER_PLAY_PICKED_EVENT`) and the picked part plays from where it is; ▶ Play stays a button beside the tabs. */
  const playRef = useRef<() => void>(() => {});
  useEffect(() => {
    const on = () => {
      if (!previewingRef.current) playRef.current();
    };
    window.addEventListener(MAKER_PLAY_PICKED_EVENT, on);
    return () => window.removeEventListener(MAKER_PLAY_PICKED_EVENT, on);
  }, []);
  const play = () => {
    if (playing) return stopPlay();
    setPlayRested(false);
    /* 🎭 ▶ on the Reveal: it plays over the cover, once, as a guest meets it. */
    if (picked === 'reveal' && revealStage) return setRevealPlaying(true);
    /* 🎛 The Camera has nothing to play — its look is a still. */
    if (picked === 'camera') return;
    /* 🎬 ▶ ON THE COVER SCENE (owner-approved 2026-10-16): the closed veil with no words → the unveil → every line
       entering in its beat (`play-sequence.ts` `playCover`). No opening: the entrance alone. */
    if (picked === MAKER_COVER_SCENE && !rsvpOpen) {
      setSeq(null);
      setCoverPlay(true);
      /* The guests' own veil is played (`CoverPlayOpening`); a rigid opening opens on its seal, never by itself. */
      postToCanvas({ source: 'setnayan-editor', t: 'playCover', key: 'f:hero', veil: revealStage !== null && revealLook.kind === 'veil-sheer' });
      setPlaying(true);
      return;
    }
    setCoverPlay(false);
    const def = picked ? MAKER_PARTS[picked] : null;
    /* ▶ A picked part plays its WHOLE life on the canvas — Build in · Action · Build out · rest (owner: "i cannot
       see the build out and action"); the canvas tells each phase back (`playSeq`). */
    if (def?.canvas && !rsvpOpen) {
      setSeq(null);
      /* ▶ WHERE THEY ARE (owner 2026-10-09: *"preview button allow preview the animate on where they are"*): in
         Animate, the phase on screen — Build in, the Action or Build out — plays alone; in any other tool, its whole life. */
      const only = shownToolRef.current === 'animate' ? { only: animatePhase } : {};
      postToCanvas({ source: 'setnayan-editor', t: 'playSeq', key: def.canvas, ...(def.el ? { el: def.el } : {}), ...only });
      setPlaying(true);
      return;
    }
    postToCanvas({ source: 'setnayan-editor', t: 'playStage' });
    setPlaying(true);
  };
  playRef.current = () => {
    if (!playing) play();
  };

  /* While the stage plays — and while ▶ holds its end — one tap anywhere in the Maker stops it and returns to editing;
     a tap on the page lands on the catch laid over it (`data-stage-play-catch`, below), and Esc does the same. */
  useEffect(() => {
    if (!playing) return;
    const shell = document.querySelector<HTMLElement>('[data-maker-shell]');
    shell?.setAttribute('data-stage-playing', '');
    /* The tap that stops is ONLY a stop — its click never reaches what lay under it. */
    const swallow = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const tap = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      document.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => document.removeEventListener('click', swallow, true), 600);
      stopPlay();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopPlay();
    };
    document.addEventListener('pointerdown', tap, true);
    document.addEventListener('keydown', onKey);
    return () => {
      shell?.removeAttribute('data-stage-playing');
      document.removeEventListener('pointerdown', tap, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [playing, stopPlay]);
  /* ✋ The hold's one button has the focus (Enter leaves), as the whole-page preview's does. */
  useEffect(() => {
    if (!playing || !playRested) return;
    const t = window.setTimeout(() => document.querySelector<HTMLElement>('[data-stage-exit-preview] button')?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(t);
  }, [playing, playRested]);

  /* ── 🎭 THE OPENING IS THE COVER SCENE'S STYLE — NAMED IN THE COVER'S CORNER, NEVER A TILE ABOVE IT ──
     Owner-approved 2026-10-16 ("THE COVER SCENE'S OWN EDIT · STYLE (OPENING) · ANIMATE"): the Reveal's picture-tile that
     floated above the cover ("Opens once, over the cover") is gone; the opening is picked in Cover Scene › Style (the
     shipped picker, `RevealPartTools`) and the cover's top-right corner names it — "Sheer veil ◆ opens over it", or "No
     opening". Maker canvas only (a guest's page is never touched); not in the whole-page preview. */
  const revealLook = useStageRevealLook();
  const pickRef = useRef(pickPart);
  pickRef.current = pickPart;
  /* 📜 The page ON SCREEN (`makerPartsOnShownPage`): on the one-page Invitation the bar may say "Details" while the cover is
     the part picked — the Opening is still this page's (live 2026-10-20: Cover Scene › Style was empty there). */
  const coverLeadsHere = Boolean(revealStage && !rsvpOpen && shownPage && makerCoverLeads(stage, shownPage));
  useEffect(() => {
    const paint = () => {
      try {
        const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument;
        if (!doc?.body) return;
        if (!doc.getElementById('sn-stage-canvas-css')) {
          const css = doc.createElement('style');
          css.id = 'sn-stage-canvas-css';
          css.textContent = '[data-setnayan-editor-bound],[data-setnayan-editor-bound] *{outline:none!important}';
          doc.head.appendChild(css);
        }
        /* The event's colours, as the page wears them — the Style cards draw the openings in them. */
        const ink = revealPageInk(doc, '[data-el="names"]');
        const accent = revealPageInk(doc, '[data-el="eyebrow"]');
        const bodyBg = getComputedStyle(doc.body).backgroundColor;
        const neutral = !bodyBg || bodyBg === 'rgba(0, 0, 0, 0)' ? '#F7F2EC' : bodyBg;
        setStageRevealColours({ dominant: ink, supporting: `color-mix(in srgb, ${ink} 30%, white)`, accent, neutral });
        const cover = findMakerSection(doc, 'f:hero')?.querySelector<HTMLElement>('header[data-pahina-first-screen]') ?? null;
        let tag = doc.querySelector<HTMLElement>(`[${COVER_OPENING_TAG_ATTR}]`);
        if (!coverLeadsHere || !cover || previewingRef.current) {
          tag?.remove();
          return;
        }
        if (!tag || tag.parentElement !== cover) {
          tag?.remove();
          tag = doc.createElement('span');
          tag.setAttribute(COVER_OPENING_TAG_ATTR, '');
          tag.setAttribute('aria-hidden', 'true');
          tag.style.cssText = COVER_OPENING_TAG_CSS;
          if (getComputedStyle(cover).position === 'static') cover.style.position = 'relative';
          cover.appendChild(tag);
        }
        tag.textContent = coverOpeningTag(revealLook.kind);
      } catch {
        /* a canvas we cannot reach names no opening — Style still picks it */
      }
    };
    paint();
    const onReady = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown } | null;
      if (d?.source === 'setnayan-site' && d.t === 'ready') window.setTimeout(paint, 80);
    };
    window.addEventListener('message', onReady);
    return () => window.removeEventListener('message', onReady);
  }, [coverLeadsHere, revealLook.kind, shownPage, previewing]);

  /* 📷 The Camera page's drawing answers a tap too, as the Reveal's does: the canvas's stand-in
     (`data-maker-page-stand-in="camera"`, `MakerPageStandIn`) carries no Maker marker, so a tap on it sent nothing.
     It picks the Camera part (`pickRef.current('camera')`); bound once per element. */
  useEffect(() => {
    const bind = () => {
      try {
        const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument;
        const stand = doc?.querySelector<HTMLElement>('[data-maker-page-stand-in="camera"]');
        if (!stand || stand.hasAttribute('data-maker-camera-tap')) return;
        stand.setAttribute('data-maker-camera-tap', '');
        stand.style.cursor = 'pointer';
        stand.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          pickRef.current('camera');
        });
      } catch {
        /* a canvas we cannot reach — the Camera tile still picks it */
      }
    };
    bind();
    const onReady = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: unknown; t?: unknown } | null;
      if (d?.source === 'setnayan-site' && d.t === 'ready') window.setTimeout(bind, 80);
    };
    window.addEventListener('message', onReady);
    return () => window.removeEventListener('message', onReady);
  }, [shownPage]);

  /* ── Style › Look's quiet bar and the part's own words behind ⓘ, said to the panel under the row ── */
  const canvasOfPick = picked ? MAKER_PARTS[picked].canvas : null;
  const fixedHere = canvasOfPick ? fixedOfKey(canvasOfPick) : null;
  /** 🎞 The picked part's Post Event scene, by its canvas key (`p:<scene>`) — null off Post Event, or on a part that is not one. */
  const canvasOfScene = picked && !rsvpOpen && makerPostEventSceneOf(stageKey, picked) ? makerPartCanvasOn(stageKey, picked) : null;
  /** 🗂 R1 — the event the Guests ⚙ door names (the shell's own id); null outside the Maker. */
  const makerEventId = maker?.eventId ?? null;
  useEffect(() => {
    /* The RSVP stage's screens: the form and its two notes have ONE door — the reply's settings, in Guests ⚙ (R1). */
    const q = rsvpOpen ? rsvpQuietRow(picked) : picked && picked !== 'reveal' ? makerPartQuietRow(picked) : null;
    let quiet: StageQuiet | null = null;
    if (q) {
      if ('suppliers' in q.to) quiet = { kind: 'suppliers', words: q.words, href: suppliersHref };
      /* 🗂 R1 (owner 2026-10-28): the reply's settings left Studio for Guests ⚙ — its door opens that sheet on the row. */
      else if ('guests' in q.to) quiet = makerEventId ? { kind: 'guests', words: q.words, href: guestsSettingsHref(makerEventId, q.to.guests) } : null;
      /* 🗂 R4 (owner 2026-10-27/28): the march and the seat plan are Guests' views — the door opens the view. */
      else if ('guestsView' in q.to) quiet = makerEventId ? { kind: 'guests', words: q.words, href: guestsViewHref(makerEventId, q.to.guestsView) } : null;
      else {
        const to = q.to.studio;
        quiet = {
          kind: to === 'info' ? 'info' : 'studio',
          /* One button, one line (the button rule: icon + word, no "›" tail). It said "· or tap the words" on a part
             whose words were typed on the page — a tap only selects now (2026-10-09), so the door says only itself. */
          words: q.words,
          open: () => {
            resumeAt = picked ? { stage: stageKey, page: shownPage, part: picked } : null;
            noteRiseFrom(picked ? makerPartRectOnScreen(stageKey, picked, frameSel) : null);
            /* 🎯 The exact field (`makerPartStudioDoor`), and where to come back to — "Done · back to Names". */
            const door = picked ? makerPartStudioDoor(picked) : null;
            onOpenStudio((to === 'info' ? 'info' : to) as StudioTileKey, {
              label: picked ? makerPartLabelOn(stageKey, picked) : 'the part',
              focus: door?.focus ?? null,
            });
          },
        };
      }
    }
    /* ⚙ The form's card has NO door: everything "Open in Studio › RSVP" led to is in place now — its settings are
       this card's Edit (rows 1–3), the two answers' words are their lines' Edit, the Celebration is the When-yes
       card's Style. (The When-yes and When-no cards keep the door: their Edit has nothing else.) */
    if (rsvpCardEdits) quiet = null;
    const f = fixedHere ? fixedScenePanel(fixedHere) : null;
    /* 🎞 A Post Event scene: what it is, behind the one ⓘ — the scene panel's own sentences (`POST_EVENT_ABOUT`). */
    const story = !rsvpOpen && picked && canvasOfScene ? postEventAbout(postEventSceneNow(canvasOfScene), POST_EVENT_ABOUT) : null;
    const about = (f ? [f.line, f.source?.text].filter(Boolean).join(' ') || null : null) ?? (rsvpOpen && picked ? (RSVP_PART_ABOUT[picked] ?? null) : null) ?? story;
    setStagePanelNow({ picked, quiet, about, line: rsvpLine });
  }, [picked, rsvpLine, rsvpOpen, rsvpCardEdits, suppliersHref, stageKey, shownPage, onOpenStudio, fixedHere, canvasOfScene, maker?.renderStamp, makerEventId]);
  useEffect(() => () => setStagePanelNow({ picked: null, quiet: null, about: null }), []);

  /* 🚫 A TOOL WITH NOTHING TO SET ON THE PICKED PART (`makerPartToolWorks`): grey, `aria-disabled`, and a tap says
     one line why. Edit and Style are every part's. The Reveal, the Camera, the pass and the RSVP pages have no
     Background or Animate — and the Camera, a full-screen design, has Style alone; nor has any part with no save for
     it (E-Gifts, What to wear …). With nothing picked every tool is live — the rows under it are empty until a part is. */
  /* 🧱 A FIXED BLOCK WITH ONE REAL ROOT (`lib/block-looks.ts`: the March, The details, E-Gifts, Happening now — and
     Your seat, the Digital pass and Photos of you, samples here whose real block each guest's page draws from one
     root) has its own Animate and — all but Photos of you — its own Background (None · Plain · Frosted). E-Gifts only while the canvas draws the REAL
     block — with no gift link it draws a Maker-only empty card, and a guest sees nothing there to move or to dress. */
  const blockAt = !rsvpOpen && picked ? blockOfCanvas(makerPartCanvasOn(stageKey, picked)) : null;
  const [blockIsReal, setBlockIsReal] = useState(true);
  useEffect(() => {
    if (blockAt !== 'gifts') return setBlockIsReal(true);
    const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument ?? null;
    setBlockIsReal(Boolean(doc && findMakerSection(doc, 'f:gifts')?.hasAttribute('data-welcome-gifts')));
  }, [blockAt, shownPage]);
  const block = blockAt && blockIsReal ? blockAt : null;
  /** 🖼 …and the block when it takes a Background too. One that only moves (Photos of you — owner 2026-10-10:
   *  "animate only") has Animate alone: its Background stays grey, by the part rule, with the part's own line. */
  const groundBlock = block && blockTakesGround(block) ? block : null;
  /** 🎨 A tool the PICKED thing has a save for beyond the part rule: a reply card or line (Background · Animate), a
   *  fixed block with one real root (Animate — and Background, where the block takes one). */
  /* 🫧 …but a GROUP of a reply screen's lines has Background only: it arrives with the page, and its lines each
     have their own Animate (controller 2026-10-10 — "do not offer"; the prototype's own line says so on a tap). */
  const ownTool = (t: MakerPartTool) => (rsvpLooks && (t === 'bg' || (t === 'animate' && !rsvpList.groupWhy))) || (block !== null && t === 'animate') || (groundBlock !== null && t === 'bg');
  /** 🚫 …and a tool whose rows would be EMPTY here: on the reply pages Style has a row only for a line with a look and
   *  for the When-yes card (`rsvpStyleHasRows`) — the form's card (its settings are Edit's), the names, the date and
   *  the rest have none. Grey, and a tap says the tool's own line. */
  /* …and on the stages, a fixed part whose Style is its scene's looks with fewer than two to choose from HERE
     (`partStyleIsEmptyOn` — E-Gifts on Save the Date): the same answer, asked of the stage the part is on. */
  const emptyHere = (t: MakerPartTool) => t === 'style' && (rsvpOpen ? !rsvpStyleHasRows(picked, rsvpLine) : partStyleIsEmptyOn(stage, picked ? makerPartCanvasOn(stageKey, picked) : null));
  const toolWorks = (t: MakerPartTool) => !picked || ownTool(t) || ((t === 'edit' || t === 'style' || !styleOnly) && makerPartToolWorks(picked, t) && !emptyHere(t));
  /** The tool the rows are showing: the remembered one, or the first that has something here (Edit; Style on the Camera). */
  const shownTool: MakerPartTool = toolWorks(tool) ? tool : (MAKER_PART_TOOLS.find(toolWorks) ?? 'style');
  shownToolRef.current = shownTool;
  /** 🧱 The toolbar's own rows are a fixed block's Animate (the work area's tool stands aside). */
  const blockRows = open && block !== null && shownTool === 'animate';
  /** 🃏 …or its Background: the three tiles, in the same four rows. */
  const blockGround = open && groundBlock !== null && shownTool === 'bg';
  /** 🎭 THE COVER SCENE'S STYLE IS THE OPENING and 🎬 ITS ANIMATE IS ONE ENTRANCE (owner-approved 2026-10-16) — both
   *  this toolbar's own rows: the shipped reveal picker (`RevealPartTools`), and `CoverAnimate`. */
  const coverStyle = open && picked === MAKER_COVER_SCENE && !rsvpOpen && shownTool === 'style' && revealStage !== null;
  const coverAnimate = open && picked === MAKER_COVER_SCENE && !rsvpOpen && shownTool === 'animate';
  /* …said to the work area's body under the selector (`StageStyle` shows that tool's part of the scene's Format). */
  useEffect(() => setStageTool(shownTool), [shownTool]);
  const [why, setWhy] = useState<{ words: string; n: number } | null>(null);
  /* 👂 THE PAGE ON SCREEN DOES NOT ANSWER (`canvas-bridge-watch.ts`): said here, in plain words, with one Reload —
     never a canvas that looks fine and takes no tap (2026-10-18, Safari, "cannot select again"). */
  const [canvasSilent, setCanvasSilent] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setCanvasSilent(Boolean((e as CustomEvent<MakerCanvasSilentDetail>).detail?.silent));
    window.addEventListener(MAKER_CANVAS_SILENT_EVENT, on);
    return () => window.removeEventListener(MAKER_CANVAS_SILENT_EVENT, on);
  }, []);
  /** 🖼 THE ONE TAP A COVER WORD'S BACKGROUND LINE ENDS IN: "This sits on the Cover Scene." → Select the Cover Scene ›
   *  (`makerPartParent`, the approved prototype's door). It selects the group; it never navigates. */
  const whyDoor = why && why.words === MAKER_COVER_WORD_BG_WHY && !rsvpOpen ? makerPartParent(picked) : null;
  setWhyRef.current = (words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }));
  /** The one plain line a grey tool answers with. A SAMPLE on the canvas (each guest sees their own there) says so,
   *  naming the thing (`BLOCK_SAMPLE_WHY`); E-Gifts with nothing for a guest to see yet says that; any other, the
   *  part's own (`makerPartToolWhy`). */
  const whyNot = (t: MakerPartTool): string => {
    /* A tool with no row on the reply pages names itself ("Style has nothing to change on this part.") — the rule's
       own plain line, never "edit it in Studio": what there is to change is in the tools beside it. */
    if (rsvpList.groupWhy && (t === 'style' || t === 'animate')) return rsvpList.groupWhy[t];
    if (emptyHere(t)) return makerPartToolWhy(null, t);
    const sample = picked && (t === 'bg' || t === 'animate') ? BLOCK_SAMPLE_WHY[makerPartCanvasOn(stageKey, picked) ?? ''] : undefined;
    const empty = blockAt && !blockIsReal && (t === 'bg' || t === 'animate') ? BLOCK_EMPTY_WHY : undefined;
    return sample ?? empty ?? makerPartToolWhy(picked, t);
  };
  /** 🔒 The locked tab last tapped on the picked part — its rows say Problem → Solution until another tab or part. */
  const [lockTool, setLockTool] = useState<MakerPartTool | null>(null);
  useEffect(() => setLockTool(null), [picked, rsvpLine]);
  const lockShown: MakerPartTool | null = picked !== null && lockTool !== null && !toolWorks(lockTool) ? lockTool : null;
  const lock = lockShown ? makerPartToolLock(picked, lockShown, whyNot(lockShown)) : null;
  /** 📷 The Camera keeps ONE style (owner 2026-11-13): its Style is a locked tab too — drawn by `CameraPartNote`. */
  const tabLocked = (t: MakerPartTool) => !toolWorks(t) || (t === 'style' && cameraOpen);
  /* ◆ for a couple without the full Event Hub (the draft bar knows — `MakerDraftDoor.proMarks`). */
  const proMarks = maker?.draft?.proMarks === true;
  const pickTool = (t: MakerPartTool) => {
    /* 🔒 A LOCKED TAB OPENS ITS PROBLEM → SOLUTION IN THE ROWS (Maker Edit shell v3, owner-approved 2026-11-13) — it
       was a toast over rows left blank. With nothing picked every tool is live, so this is always a part's. */
    if (!toolWorks(t)) return setLockTool(t);
    setLockTool(null);
    setTool(t);
    setStowed(false);
    /* Nothing picked: the tool is remembered for the next part. The Reveal's body is this toolbar's own. */
    if (!picked || picked === 'reveal') return;
    /* Edit, Style and Background share ONE body in the work area — it is asked again only for another one, or when
       nothing of it is up (a part's Animate folded it). */
    if (open && makerWorkTool(t) === makerWorkTool(shownTool)) return;
    askTool(t, picked);
  };
  /* 🧰 THE THREE TABS (20 Nov): Edit · Style · Animate ◆. Style is the part's look AND its background — the tab works
     where either does, and opens on the look (or on the background where the part has no look to pick). */
  const tabWorks = (t: MakerPartTab) => (t === 'style' ? toolWorks('style') || toolWorks('bg') : toolWorks(t));
  const tabLockedNow = (t: MakerPartTab) => (t === 'style' ? !tabWorks('style') || cameraOpen : tabLocked(t));
  const pickTab = (t: MakerPartTab) => {
    if (t !== 'style') return pickTool(t);
    if (makerTabOf(shownTool) === 'style' && !lockShown) return;
    pickTool(toolWorks('style') || !toolWorks('bg') ? 'style' : 'bg');
  };
  /* 🛋 Nothing picked: the resting bar (a phone's; a desktop's column lists the parts instead). */
  const resting = picked === null && !rsvpOpen && !desktopWide;
  /* ⤢ The picked part's full-screen editor (Logo, Love Story, Schedule, E-Gifts) — the old tap-to-rise, on a button now. */
  const expandTile = picked && !rsvpOpen && makerPartExpands(picked) ? makerPartRisesEditor(picked) : null;
  const expands = expandTile !== null;
  const expand = () => {
    if (picked && expandTile) riseRef.current(picked, expandTile);
  };
  /** 🧰 Tools — the grid of the existing doors (the shell's `HubToolsSheet`; `MAKER_OPEN_TOOLS_EVENT`). */
  const openTools = () => window.dispatchEvent(new Event(MAKER_OPEN_TOOLS_EVENT));
  /** 🎨 Look — the Whole Event Hub (the shell opens it; `MAKER_OPEN_LOOK_EVENT`). */
  const openLook = () => window.dispatchEvent(new Event(MAKER_OPEN_LOOK_EVENT));
  /** ≡ Pages — this stage's pages and their scenes (the shell's sheet; `MAKER_OPEN_PAGES_EVENT`). */
  /* ≡ PAGES — this stage's pages, each with the scenes it draws, and the two doors the sheet needs: go to a page, and
     pick a scene on it (the same `goToPage` / `askPage` / `pickPart` the desktop's parts column uses). */
  const openPages = () => {
    /* 🔎 The canvas read FRESH as Pages opens: on a phone's resting bar nothing is picked, and the last reading can be
       one from before the page was laid out — the sheet then said "Nothing on this page yet" over a full Home (seen on
       the lab, 20 Nov). A failure never reads like emptiness. */
    const fresh = readPresent(frameSel);
    setPresent(fresh);
    const detail: MakerPagesAsk = {
      stage: stageKey,
      page: rsvpOpen ? screen : shownPage,
      pages: pages.map((p) => ({
        key: p.key,
        label: p.label,
        scenes: (rsvpOpen ? makerPartsTappable(RSVP_STAGE_KEY, p.key, fresh) : tappableWith(p.key, fresh))
          .filter((k) => k !== 'closing')
          .map((k) => ({ key: k, label: makerPartLabelOn(stageKey, k) })),
      })),
      goPage: (key) => {
        if (rsvpOpen) {
          deselect();
          goToScreen(key as RsvpStageScene);
          return;
        }
        const pg = pagesRef.current.find((p) => p.key === key);
        if (pg) goToPageRef.current(pg.key, pg.option);
        askPage(key);
      },
      pickScene: (page, key) => {
        const away = page !== (rsvpOpen ? screen : where.current.shownPage);
        window.setTimeout(() => pickPartRef.current(key), away ? STAGE_PAGE_ASK_MS : 0);
      },
    };
    window.dispatchEvent(new CustomEvent(MAKER_OPEN_PAGES_EVENT, { detail }));
  };
  const away = typing || playing || previewing;
  /* 🧷 THE FIRST RENDER IN THE BROWSER IS THE SERVER'S. The guest bar is drawn into the Maker's shell, and the shell
     was looked up WHILE RENDERING — nothing on the server, the element in the browser — so the browser's first render
     held a <nav> the server's HTML did not, and React refused the server's panel and rebuilt it. The shell is now
     found once the panel is on the page (before the browser paints, so the bar never arrives a frame late). */
  const [shellEl, setShellEl] = useState<HTMLElement | null>(null);
  /* 🖥 A desktop's three columns (`maker-desk.tsx`): the same toolbar, full height on the right (`stage-panel/desk.tsx`). */
  /* (This toolbar is drawn only in the new Maker — on a desktop's width, only when its three columns are on.) */
  const desk = useIsDesktop('lg');
  const rowsRef = useRef<HTMLDivElement>(null);
  useDeskRowsTop(desk, rowsRef);
  useDeskAnimate(desk);
  useDeskLookInView(desk, shownTool, picked);
  useLayoutEffect(() => setShellEl(document.querySelector<HTMLElement>('[data-maker-shell]')), []);
  /** Where the tab row is drawn: over the foot of the stage's canvas — or, on the RSVP stage, in that stage's own
   *  column (never the shell there: the RSVP layer would cover it). */
  const guestBarHost = rsvpOpen ? rsvpBarSlot : shellEl;
  /* ── the picked part's frame over the page (its outline, its name) — and its place, for Edit's last row ── */
  const edits = usePartEdits({
    stage: stageKey,
    picked: open && !cameraOpen ? picked : null,
    frame: rsvpOpen ? frameSel : undefined,
    line: rsvpLine && rsvpLineName ? { key: rsvpLine, name: rsvpLineName } : null,
    lineAdd: rsvpList.add,
    lineWhy: rsvpList.stays,
    away: rsvpList.away,
    name: rsvpCard ? RSVP_CARD_NAME : undefined,
    /* 🫥 A part taken off this page is let go of — its tools fold with it (`add-part-sheet.tsx` `onGone`). */
    onGone: deselect,
    /* 📄 ＋ a part another page draws: that page is opened by the tab row's own door, and the part is picked there. */
    onPage: (key) => {
      const page = pagesRef.current.find((p) => p.key === key);
      if (page) goToPageRef.current(page.key, page.option);
    },
    onPick: (part) => pickPartRef.current(part),
    /* ✋ The page takes a hold while it is the couple's to edit — never while it plays, is typed on or is a guest's. */
    dragOn: !rsvpOpen && !away,
    /* 🗑 The picked scene left the page: back to the resting bar (20 Nov — nothing is picked for the couple). */
    onRemoved: () => closeRef.current(),
  });
  sceneKey.current = (step) => {
    const go = step === 'up' ? edits.earlier : step === 'down' ? edits.later : edits.remove;
    if (go) go();
    else edits.say(step === 'up' ? edits.why.earlier : step === 'down' ? edits.why.later : edits.why.remove);
  };
  /* ✋ A SCENE IS HELD ON THE PAGE: the toolbar slides away so the whole page shows, and back on release — both
     motions seen (owner 2026-10-11: *"when we drag something the bottom toolbar collapses and shows the whole page.
     make sure animation to collapse and expand shows"*). `slide` names the motion for the rule set below: 'away'
     while it is held, 'back' for the length of the return. */
  const held = edits.held;
  /* 🫥 Stowing (declared above, for the canvas's listener): never on a desktop, never while a scene is held. */
  stowRef.current = () => {
    if (!desk && !held) setStowed(true);
  };
  useEffect(() => {
    if (desk) setStowed(false);
  }, [desk]);
  const wasStowed = useRef(false);
  useEffect(() => {
    if (stowed) {
      wasStowed.current = true;
      setStowBack(false);
      /* How far the work area's tool (laid over the four rows) travels to leave with them — the scene hold's measure. */
      const lt = document.querySelector<HTMLElement>('[data-maker-lower-third]')?.getBoundingClientRect().height ?? 0;
      document.querySelector<HTMLElement>('[data-maker-shell]')?.style.setProperty('--scene-bar-px', `${Math.round(lt)}px`);
      return;
    }
    if (!wasStowed.current) return;
    wasStowed.current = false;
    setStowBack(true);
    const id = window.setTimeout(() => setStowBack(false), 340);
    return () => window.clearTimeout(id);
  }, [stowed]);
  /* ↓ A SWIPE DOWN on the toolbar puts it away (the prototype's 40 px) — never from a field, a slider or a card strip
     (those take the finger themselves). A finger's touches and a mouse's drag, each once. */
  const swipe = useRef<number | null>(null);
  const swipeFrom = (y: number, target: EventTarget | null) => {
    const el = target instanceof Element ? target : null;
    swipe.current = stowed || desk || el?.closest('input,textarea,select,[contenteditable="true"],[data-look-cards],[role="slider"]') ? null : y;
  };
  const swipeTo = (y: number) => {
    if (swipe.current !== null && y - swipe.current > STAGE_BAR_SWIPE_PX) {
      swipe.current = null;
      /* ↓ Dragged down: back to the resting bar (20 Nov "MAKER · WAY BACK" — it only stowed until then). */
      closeRef.current();
    }
  };
  const [slide, setSlide] = useState<'away' | 'back' | null>(null);
  const wasHeld = useRef(false);
  useEffect(() => {
    if (held) {
      wasHeld.current = true;
      /* How far the work area's tool (laid over the four rows) has to travel to leave with the toolbar. */
      const lt = document.querySelector<HTMLElement>('[data-maker-lower-third]')?.getBoundingClientRect().height ?? 0;
      document.querySelector<HTMLElement>('[data-maker-shell]')?.style.setProperty('--scene-bar-px', `${Math.round(lt)}px`);
      setSlide('away');
      return;
    }
    if (!wasHeld.current) return;
    wasHeld.current = false;
    setSlide('back');
    const id = window.setTimeout(() => setSlide(null), SCENE_COLLAPSE_MS + 40);
    return () => window.clearTimeout(id);
  }, [held]);
  useEffect(() => {
    if (playing || typing || previewing || held) {
      onPx(0);
      return;
    }
    /* 🛋 Nothing picked: the resting bar's one row (20 Nov). */
    if (resting) {
      onPx(STAGE_REST_PX);
      return;
    }
    /* 🫥 Stowed: only its head — the handle and the part's own row. */
    if (stowed && !desk) {
      onPx(STAGE_BAR_STOW_PX);
      return;
    }
    const say = () => {
      const safe = safeBottomPx();
      onPx(stageBarPx(window.innerHeight, safe) - safe);
    };
    say();
    window.addEventListener('resize', say);
    return () => window.removeEventListener('resize', say);
  }, [playing, previewing, typing, held, onPx, stowed, desk, resting]);
  useEffect(() => () => onPx(null), [onPx]);
  /* THE LINE UNDER THE TOOLS (row 4, where Earlier · Later · Remove stood — `scene-drag.tsx`). On Edit, and with
     nothing picked, the row is its own and the line stays as long as it has something to say. Under another tool the
     row belongs to that tool: the line is laid over it for a moment, then gives it back. */
  const statusKey = edits.statusKey;
  const [statusFresh, setStatusFresh] = useState(false);
  useEffect(() => {
    if (statusKey === null) return setStatusFresh(false);
    setStatusFresh(true);
    const id = window.setTimeout(() => setStatusFresh(false), SCENE_STATUS_MS);
    return () => window.clearTimeout(id);
  }, [statusKey]);
  /* ── ✍ THE PICKED PART'S WORDS, FOR EDIT'S ROWS — read off the page (`part-words.ts`): what the page draws is what
     can be typed, so a part whose words the page does not draw keeps its one door. Read again whenever the canvas
     says it is ready (it marks a scene's words a moment after) and after every keep. ── */
  const [fields, setFields] = useState<PartWordsField[]>([]);
  const readFields = useCallback(() => {
    if (!picked || rsvpOpen) return setFields([]);
    const doc = document.querySelector<HTMLIFrameElement>(SHOWN_FRAME)?.contentDocument ?? null;
    /* ✍ A scene of their own: its words as the Maker has them, so Edit lists the Heading and Words the page does not draw yet. */
    const ownType = makerOwnSceneType(picked);
    const own = ownType ? draftedOwnWordsOr(ownType, askPartOps()?.ownWords?.[ownType] ?? null) : null;
    const next = readPartWords(doc, makerPartCanvasOn(stageKey, picked), MAKER_PARTS[picked].el ?? null, makerPartLabelOn(stageKey, picked), own);
    setFields((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [picked, rsvpOpen, stageKey]);
  useEffect(() => {
    readFields();
    const t = window.setTimeout(readFields, 400);
    return () => window.clearTimeout(t);
  }, [readFields, present]);
  /** Keep a field's words: the shipped write, once, through the work area's own draft door (`askPartOps`). */
  const keepWords = useCallback(
    async (f: PartWordsField, text: string) => {
      const o = askPartOps();
      if (!o?.draftAction) return { ok: false as const, error: 'That could not be saved just now. Please try again.' };
      /* 🎞 A Post Event scene's words are the story's own save (never held — `post-event-edit.ts`). */
      const res = f.key.startsWith('p:')
        ? await keepPostEventWords(f, text)
        : await keepPartWords(f, text, { eventId: o.eventId, draftAction: o.draftAction, heroCanvas: o.heroCanvas, ownWords: o.ownWords });
      window.setTimeout(readFields, 80);
      return res;
    },
    [readFields],
  );
  /* ⌨ A field opened: the picked part is brought back to the middle of the page left above the keyboard. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !pickedKey) return;
    const onFocus = (e: FocusEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-stage-edit]')) window.setTimeout(() => centrePart(pickedKey, pickedEl, frameSel), 380);
    };
    root.addEventListener('focusin', onFocus);
    return () => root.removeEventListener('focusin', onFocus);
  }, [frameSel, pickedEl, pickedKey]);
  /* ── 🎨 STYLE'S LAST ROW — Colour · Size of the picked part's words (`part-look.ts`), drawn by this toolbar: the
     work area's cards then have rows 1–3 (the rule set below, `data-stage-row4`). A part with neither (a fixed
     block, the logo's colour, a reply page) has no row, and its cards take all four. ── */
  const lookTarget = useMemo(
    () => (picked && !rsvpOpen && picked !== 'pass' ? partLookTarget(makerPartCanvasOn(stageKey, picked), MAKER_PARTS[picked].el ?? null) : null),
    [picked, rsvpOpen, stageKey],
  );
  const lookCan = partLookFields(lookTarget);
  const lookOn = open && shownTool === 'style' && lookTarget !== null && (lookCan.colour || lookCan.size);
  /* The work area's own canvases and colours, asked for when the row comes up and after each of the Maker's renders. */
  const renderStamp = maker?.renderStamp;
  const [lookOps, setLookOps] = useState<MakerPartOps | null>(null);
  useEffect(() => {
    if (lookOn) setLookOps(askPartOps());
  }, [lookOn, lookTarget, renderStamp]);
  const keepLook = useCallback(
    async (field: PartLookField, value: string | number | null) => {
      const o = askPartOps();
      if (!o?.draftAction || !lookTarget) return { ok: false as const, error: 'That could not be saved just now. Please try again.' };
      return keepPartLook(lookTarget, field, value, { eventId: o.eventId, draftAction: o.draftAction, canvases: o.canvases });
    },
    [lookTarget],
  );
  /* ✏️ THE COVER'S LINES, for Cover Scene › Edit — read off the page (what it drew, and what it drew hidden) and the
     Maker's own copy of the hero row (each line's `hidden`), again after every render. The Logo is the event's
     "Show the logo" answer: on while the page draws the mark. ↺ …and after every move of that copy no render brings — a
     drawn ↺, a merged save (`useDraftMoves`, `stage-panel/follow-draft.ts`) — so the switches turn back with the page. */
  const draftMoves = useDraftMoves();
  const [coverLines, setCoverLines] = useState<CoverLine[]>([]);
  useEffect(() => {
    /* (Animate's beats name the same lines.) */
    if (picked !== MAKER_COVER_SCENE || rsvpOpen) return setCoverLines([]);
    const read = () => {
      const doc = document.querySelector<HTMLIFrameElement>(frameSel)?.contentDocument ?? null;
      const hero = doc ? findMakerSection(doc, 'f:hero') : null;
      const now = readPresent(frameSel);
      const elements = draftedCanvasOr('hero', (askPartOps()?.canvases?.hero ?? null) as never).elements;
      /* 📜 …the lines of the page ON SCREEN — on the one page, whichever tab the bar says (`makerPartsOnShownPage`). */
      const next = makerCoverLineParts(stageKey, shownPage)
        .filter((k) => k === 'logo' || now.has(`f:hero|${MAKER_PARTS[k].el}`))
        .map((k): CoverLine => {
          const el = MAKER_PARTS[k].el!;
          const node = hero?.querySelector<HTMLElement>(`[data-el="${el}"]`) ?? null;
          return {
            part: k,
            label: makerPartLabelOn(stageKey, k),
            sample: k === 'logo' ? 'the monogram' : (node?.textContent ?? '').replace(/\s+/g, ' ').trim(),
            shown: k === 'logo' ? now.has('f:hero|mark') : elements?.[el]?.hidden !== true,
          };
        });
      setCoverLines((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    const t = window.setTimeout(read, 400);
    return () => window.clearTimeout(t);
  }, [picked, rsvpOpen, frameSel, stageKey, shownPage, present, maker?.renderStamp, draftMoves]);
  /** Edit's rows are this toolbar's own; every other tool's are the work area's (or the Reveal's / the Camera's). */
  const editOn = picked !== null && shownTool === 'edit';
  /* 📱 THE VENUE CARDS' PICTURE ▾, RIGHT HERE — Edit's rows 2–3 on the Venue scene (controller ruling 2026-10-17 on the
     owner's "no go-edit-elsewhere links; put the same field right there"). Row 1 keeps the venue's own door to Suppliers
     (the place is the booking's); each card's Picture ▾ is the SAME row Details › Venues draws (`VenuePictureRows`). */
  const venuePictures = maker?.venuePictures ?? null;
  /* 🖼 A SCENE OF THEIR OWN'S PICTURES, RIGHT HERE — Edit's row 3 (owner 2026-10-18): one tile per slot of its template,
     each opening Upload and the couple's own media (`ScenePhotoRow`; nothing for a template with no pictures). */
  const ownPhotoType = picked && !rsvpOpen && maker ? makerOwnSceneType(picked) : null;
  const ownPhotoRow = ownPhotoType ? (
    <ScenePhotoRow ask={askPartOps} type={ownPhotoType} stamp={maker?.renderStamp ?? null} open={slotAsk?.type === ownPhotoType ? slotAsk : null} onRefused={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))} />
  ) : null;
  const venuePictureRows =
    picked === 'venue' && !rsvpOpen && venuePictures && venuePictures.slots.length > 0 && maker ? (
      <VenuePictureRows eventId={maker.eventId} slots={venuePictures.slots} pro={venuePictures.pro} onRefused={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))} />
    ) : null;
  /* 🏷 THE WEDDING MARCH'S SECTION HEADINGS, RIGHT HERE — Edit's rows 2–3 under its door (owner 2026-10-19). */
  const sectionNameRows =
    picked === 'march' && !rsvpOpen && maker ? (
      <SectionNames readDoc={readShownDoc} ask={askPartOps} stamp={maker.renderStamp ?? null} onRefused={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))} />
    ) : null;
  /** The line under the tools is on screen: always on its own row (Edit, or nothing picked); for a moment under another tool. */
  const statusOn = edits.status !== null && (editOn || picked === null || statusFresh);
  /* "You're editing · Stage › Page › Part" — what a screen reader hears, whole (the head shows the part and its page:
     the approved drawing's name button, 20 Nov). */
  const linePieces = [makerStageLabel(stageKey as never), pageLabel && pages.length > 1 ? pageLabel : null, picked ? makerPartLabelOn(stageKey, picked) : null].filter(
    (x): x is string => Boolean(x),
  );
  /* 🧩 On the RSVP stage a picked LINE is the last piece — so it is the one that is never cut. */
  if (rsvpLineName && picked) {
    /* …and it stands IN PLACE of its part's name ("RSVP › Form › Question", never "RSVP › Form › RSVP › Question"). */
    if (linePieces[linePieces.length - 1] === makerPartLabelOn(stageKey, picked)) linePieces.pop();
    linePieces.push(rsvpLineName);
  }
  /* 🫧 A line inside a group says so, just before its own name: "RSVP › Form › Group › Question" (the prototype's path). */
  if (rsvpList.inGroup && rsvpLineName && picked) linePieces.splice(linePieces.length - 1, 0, 'Group');
  /* The head's name and its page: "Countdown · Home" (the approved drawing's `.namebtn`). */
  const headName = rsvpLineName ?? (picked ? makerPartLabelOn(stageKey, picked) : '');
  const headPage = pages.length > 1 ? pageLabel : null;

  return (
    <div
      ref={rootRef}
      data-stage-tools=""
      data-stage-open={open ? '' : undefined}
      data-stage-edit-own={rsvpLineTypes && shownTool === 'edit' ? '' : undefined}
      data-stage-edit-card={rsvpCardEdits && shownTool === 'edit' ? '' : undefined}
      data-stage-own-rows={blockRows || blockGround ? '' : undefined}
      /* 🎭 🎬 …and the Cover Scene's Opening and its one entrance: rows of this toolbar's own too. */
      data-stage-cover-rows={coverStyle || coverAnimate ? '' : undefined}
      data-stage-resting={resting ? '' : undefined}
      /* 🧰 The picked part HAS a background of its own: Style lists it under the look (`StageStyle`); none — not drawn. */
      data-stage-bg-works={picked && toolWorks('bg') ? '' : undefined}
      data-stage-tool-now={shownTool}
      data-stage-locked={lockShown ? '' : undefined}
      data-stage-row4={lookOn ? '' : undefined}
      aria-hidden={away || undefined}
      className={`relative flex min-h-0 flex-1 flex-col rounded-t-2xl bg-[var(--sp-page)] px-[10px] shadow-[inset_0_1px_0_var(--sp-line2)] transition-transform ease-out motion-reduce:transition-none ${away ? 'pointer-events-none translate-y-[110%]' : ''}`}
      /* ✋ A scene is held on the page ('away'), or was just let go ('back') — the rule set below slides with it. */
      data-scene-slide={slide ?? undefined}
      /* The line under the tools is speaking under another tool: that tool gives row 4 back, as it does for Style's own row. */
      data-stage-line={statusOn && !editOn && picked !== null ? '' : undefined}
      style={{ transitionDuration: `${STAGE_PANEL_MS}ms` }}
      /* 🫥 Stowed to its head ('away'), or just brought back ('back') — the rule set below glides with it. */
      data-stage-stow={desk ? undefined : stowed ? 'away' : stowBack ? 'back' : undefined}
      onTouchStart={(e) => swipeFrom(e.touches[0]?.clientY ?? 0, e.target)}
      onTouchMove={(e) => swipeTo(e.touches[0]?.clientY ?? 0)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') swipeFrom(e.clientY, e.target);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && e.buttons === 1) swipeTo(e.clientY);
      }}
    >
      {/* One rule set, drawn only while this toolbar is (phone only): the prototype's colours and the frame's two
          measures (`--sp-rh` a row, `--sp-rg` a gap); the lower third as the toolbar's own ground — paper behind its
          curved corners, the guest bar's white, so the curve reads as the toolbar's own; and the work area's tool
          laid over exactly the FOUR ROWS: as tall as they are, standing on the room kept under the last row. On
          Edit the rows are this toolbar's own and the work area's tool waits under them, out of sight. */}
      <style>
        {`html:has([data-stage-tools]){${STAGE_PANEL_VARS}}html.dark:has([data-stage-tools]){${STAGE_PANEL_VARS_DARK}}` +
          STAGE_BAR_ROW_VARS +
          /* 🔒 A locked tab: "🔒 Background" (Maker Edit shell v3, owner-approved 2026-11-13) — at EVERY width, so it sits
             outside the phone-only block below (it was inside it, and the desktop's tabs lost their lock — W1, 2026-11-14). */
          '[data-stage-tools] [data-stage-tool][data-stage-tool-locked]::before{content:"🔒\\00a0";font-size:.85em}' +
          '@media (max-width:1023.98px){' +
          '[data-maker-lower-third]:has(>[data-stage-tools])>:not([data-stage-tools]){display:none}' +
          '[data-maker-lower-third]:has(>[data-stage-tools]){transition:height 240ms cubic-bezier(.16,1,.3,1);background:var(--sp-paper)!important;border-top:0!important;padding:0!important;gap:0!important;box-shadow:none!important}' +
          `[data-maker-shell]:has([data-stage-tools]) [data-phone-chrome="panel"]{left:0!important;right:0!important;bottom:calc(${STAGE_BAR_FOOT_CSS} + ${STAGE_BAR_BAND_PX}px + var(--maker-lift,0px))!important;height:${STAGE_BAR_GRID_CSS}!important;outline:none!important;border-radius:0!important;box-shadow:none!important;background:var(--sp-page)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;padding:0!important}` +
          '[data-maker-shell]:has([data-stage-tool-now="edit"]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          /* 🧩 …except where Edit IS that tool's (a picked LINE of the RSVP stage: its words and its Start from ▾ are
             the stage's own panel — `data-stage-edit-own`). Written right under the rule it lifts, so the toolbar
             stepping away (below) still hides it. */
          '[data-maker-shell]:has([data-stage-tools][data-stage-edit-own]) [data-phone-chrome="panel"]{visibility:visible;pointer-events:auto}' +
          /* 🛋 THE RESTING BAR (20 Nov): nothing picked — only the handle and "Tap any scene to edit it · Look · Pages". */
          '[data-maker-shell]:has([data-stage-tools][data-stage-resting]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          '[data-stage-tools][data-stage-resting] :is([data-stage-rows],[data-stage-row],[data-stage-caption],[data-stage-keys]){display:none!important}' +
          '[data-maker-shell]:has([data-stage-tools]:not([data-stage-bg-works])) [data-stage-style-bg]{display:none}' +
          /* ⚙ …and where Edit is that tool's in rows 1–3 only (the RSVP form's card: its settings — `data-stage-edit-card`):
             in sight, three rows tall, standing on this toolbar's own row 4 (Earlier · Later · Remove) — the same
             measure Style's last row leaves it (`data-stage-row4`, below). */
          `[data-maker-shell]:has([data-stage-tools][data-stage-edit-card]) [data-phone-chrome="panel"]{visibility:visible;pointer-events:auto;height:calc(3 * var(--sp-rh) + 2 * var(--sp-rg))!important;bottom:calc(${STAGE_BAR_FOOT_CSS} + ${STAGE_BAR_BAND_PX}px + var(--sp-rh) + var(--sp-rg) + var(--maker-lift,0px))!important}` +
          /* 🧱 …and the other way round: a fixed block's Animate is drawn HERE, in the toolbar's own rows
             (`BlockAnimateRows`), so the work area's tool stands aside for it as it does for Edit. */
          '[data-maker-shell]:has([data-stage-tools][data-stage-own-rows]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          /* 🔒 …and a locked tab's Problem → Solution: rows of this toolbar's own, over every tool's body. */
          '[data-maker-shell]:has([data-stage-tools][data-stage-locked]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          '[data-maker-shell]:has([data-stage-tools][data-stage-cover-rows]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          /* …and while the toolbar itself is AWAY (▶ playing, the whole-page preview, typing): the work area's tool lay
             over the four rows, so it goes with them — seen on the review copy, 2026-10-09: it stayed on the page under
             a toolbar that had gone, and covered "Exit preview". */
          '[data-maker-shell]:has([data-stage-tools][aria-hidden="true"]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}' +
          /* 🎨 STYLE: this toolbar draws row 4 (Colour · Size) — the work area's tool is rows 1–3, standing on it. */
          `[data-maker-shell]:has([data-stage-tools][data-stage-row4]) [data-phone-chrome="panel"]{height:calc(3 * var(--sp-rh) + 2 * var(--sp-rg))!important;bottom:calc(${STAGE_BAR_FOOT_CSS} + ${STAGE_BAR_BAND_PX}px + var(--sp-rh) + var(--sp-rg) + var(--maker-lift,0px))!important}` +
          /* …and the scene's Format under Style is laid in rows (`StageStyle` `rows`): the look cards take the rows
             left to them; a row under them (the Dress code's palette) and a save's error keep theirs; anything else
             of the part's Format — an editor of its content, its older rows — is not drawn here (it stays mounted):
             content is Edit's, and nothing scrolls up and down. A body with no look cards keeps its own pane. */
          '[data-maker-shell]:has([data-stage-tools]) [data-stage-style-rows]:has(>[data-look-cards])>:not([data-look-cards],[data-look-row],[role="alert"]){display:none!important}' +
          '[data-maker-shell]:has([data-stage-tools]) [data-stage-style-rows]:not(:has(>[data-look-cards])){overflow-y:auto;gap:8px;padding-bottom:8px}' +
          /* ⌨ A FIELD OF EDIT IS OPEN (`[data-form-row-editing]`, the app's typed row): the toolbar is the typing bar
             above the keyboard — "Typing · Names" and Done over the one open field; everything else of it steps
             aside and it is only as tall as that. All by `:has()`: no state to fall out of step with the field. */
          '[data-stage-tools] [data-stage-keys]{display:none}' +
          '[data-stage-tools]:has([data-form-row-editing]) [data-stage-keys]{display:flex}' +
          '[data-stage-tools]:has([data-form-row-editing])>:is([data-stage-handle],[data-stage-caption],[data-stage-row],[data-stage-about]){display:none}' +
          '[data-stage-tools]:has([data-form-row-editing]){padding-bottom:8px}' +
          '[data-stage-tools]:has([data-form-row-editing]) [data-stage-edit]{display:block;overflow:visible}' +
          '[data-stage-tools]:has([data-form-row-editing]) [data-stage-edit-row]:not(:has([data-form-row-editing])){display:none}' +
          '[data-maker-lower-third]:has(>[data-stage-tools] [data-form-row-editing]){height:auto!important;transition:none!important}' +
          '[data-maker-shell]:has([data-stage-tools] [data-form-row-editing]) [data-stage-guest-bar]{display:none}' +
          /* The Maker's own top bar (✕ · the stage · undo · Apply) slides away for ▶ — and for the whole-page preview: it
             is a guest's page, and nothing of the Maker's but "Exit preview" is on it. */
          '[data-maker-shell]:is([data-stage-playing],[data-stage-previewing]) [data-phone-chrome="bar"]{transform:translateY(-110%);transition:transform 240ms ease-out}' +
          /* ✋ A SCENE IS HELD ON THE PAGE (owner 2026-10-11; the approved prototype's `.frame.dragging .lt{height:0}`,
             `--dur:.28s`, `--ease:cubic-bezier(.4,0,.2,1)`): the lower third's height goes to nothing and comes back
             over that one duration and ease — so the toolbar is SEEN sliding away and back, never a jump — and
             everything that stands on it travels with it: the guests' bar, and the work area's tool laid over the
             four rows (it slides the toolbar's own height, measured at the lift: `--scene-bar-px`). */
          `[data-maker-lower-third]:has(>[data-stage-tools][data-scene-slide]){transition:height ${SCENE_COLLAPSE_MS}ms ${SCENE_COLLAPSE_EASE}!important}` +
          `[data-maker-shell]:has([data-stage-tools][data-scene-slide]) [data-stage-guest-bar]{transition:bottom ${SCENE_COLLAPSE_MS}ms ${SCENE_COLLAPSE_EASE}!important}` +
          `[data-maker-shell]:has([data-stage-tools][data-scene-slide]) [data-phone-chrome="panel"]{transition:transform ${SCENE_COLLAPSE_MS}ms ${SCENE_COLLAPSE_EASE}!important}` +
          '[data-maker-shell]:has([data-stage-tools][data-scene-slide="away"]) [data-phone-chrome="panel"]{transform:translateY(var(--scene-bar-px,100%))!important;pointer-events:none}' +
          '[data-stage-tools][data-scene-slide="away"]{pointer-events:none}' +
          /* A scene stays on its page: the other tabs dim while one is lifted (the prototype's `.frame.dragging .tabs`). */
          '[data-maker-shell]:has([data-stage-tools]) [data-stage-guest-tab]{transition:opacity 200ms}' +
          '[data-maker-shell]:has([data-stage-tools][data-scene-slide="away"]) [data-stage-guest-tab]:not([aria-current="page"]){opacity:.35}' +
          /* The bin stands 30 px over the foot of the page — over the guests' bar where the stage has one. */
          '[data-maker-shell]:has([data-stage-tools]):has([data-stage-guest-bar]:not([hidden])){--scene-bin-over:74px}' +
          /* The line under the tools, speaking under a tool whose rows are the work area's: that tool stands three
             rows tall on it for as long as it speaks (the measure Style's own row 4 leaves it). */
          `[data-maker-shell]:has([data-stage-tools][data-stage-line]) [data-phone-chrome="panel"]{height:calc(3 * var(--sp-rh) + 2 * var(--sp-rg))!important;bottom:calc(${STAGE_BAR_FOOT_CSS} + ${STAGE_BAR_BAND_PX}px + var(--sp-rh) + var(--sp-rg) + var(--maker-lift,0px))!important}` +
          /* 🫥 STOWED TO ITS HEAD (owner 2026-10-30): the lower third's room goes to the head's over the app's ONE pin
             glide (`STAGE_BAR_STOW_GLIDE`) and comes back over the same, so the page's room follows it — never a jump;
             the guests' bar rides it, the work area's tool leaves with the four rows, and what the head does not show
             stops being reachable once the glide has hidden it. */
          `[data-maker-lower-third]:has(>[data-stage-tools][data-stage-stow]){transition:height ${STAGE_BAR_STOW_GLIDE}!important}` +
          `[data-maker-shell]:has([data-stage-tools][data-stage-stow]) [data-stage-guest-bar]{transition:bottom ${STAGE_BAR_STOW_GLIDE}!important}` +
          `[data-maker-shell]:has([data-stage-tools][data-stage-stow]) [data-phone-chrome="panel"]{transition:transform ${STAGE_BAR_STOW_GLIDE},opacity ${STAGE_BAR_STOW_GLIDE}!important}` +
          '[data-maker-shell]:has([data-stage-tools][data-stage-stow="away"]) [data-phone-chrome="panel"]{transform:translateY(var(--scene-bar-px,100%))!important;opacity:0;pointer-events:none}' +
          '[data-stage-tools][data-stage-stow="away"]>:not([data-stage-handle],[data-stage-caption],[data-stage-show]){visibility:hidden;transition:visibility 0s linear var(--sn-pin-glide-ms,300ms)}' +
          '[data-stage-tools][data-stage-stow="away"] [data-stage-about]{visibility:hidden}' +
          '[data-stage-tools]:not([data-stage-stow="away"]) [data-stage-show]{display:none}' +
          '}@media (prefers-reduced-motion:reduce){[data-maker-lower-third]:has(>[data-stage-tools][data-stage-stow]),[data-maker-shell]:has([data-stage-tools][data-stage-stow]) :is([data-stage-guest-bar],[data-phone-chrome="panel"]){transition:none!important}' +
          '[data-stage-tools][data-stage-stow="away"]>*{transition:none!important}}' +
          '@media (prefers-reduced-motion:reduce){[data-maker-lower-third]:has(>[data-stage-tools]),[data-maker-shell]:is([data-stage-playing],[data-stage-previewing]) [data-phone-chrome="bar"]{transition:none}' +
          /* 🕊 Reduce Motion: a short FADE in place of the slide (the prototype's `.ltin{transition:opacity}`) — the
             toolbar fades out and only then gives its room up; on release the room is back at once and it fades in.
             (`!important`: the app's Reduce Motion reset cuts every transition to nothing — measured 1e-06 s on this
             toolbar, 2026-10-11 — and this one fade is the approved motion for exactly that setting: opacity only.) */
          `[data-stage-tools]{transition:opacity ${SCENE_COLLAPSE_CALM_MS}ms linear!important}[data-stage-tools][data-scene-slide="away"]{opacity:0}` +
          `[data-maker-lower-third]:has(>[data-stage-tools][data-scene-slide="away"]){transition:height 0s linear ${SCENE_COLLAPSE_CALM_MS}ms!important}` +
          '[data-maker-lower-third]:has(>[data-stage-tools][data-scene-slide="back"]){transition:none!important}' +
          `[data-maker-shell]:has([data-stage-tools][data-scene-slide="away"]) [data-stage-guest-bar]{transition:bottom 0s linear ${SCENE_COLLAPSE_CALM_MS}ms!important}` +
          '[data-maker-shell]:has([data-stage-tools][data-scene-slide="back"]) [data-stage-guest-bar]{transition:none!important}' +
          `[data-maker-shell]:has([data-stage-tools][data-scene-slide]) [data-phone-chrome="panel"]{transition:opacity ${SCENE_COLLAPSE_CALM_MS}ms linear!important;transform:none!important}` +
          '[data-maker-shell]:has([data-stage-tools][data-scene-slide="away"]) [data-phone-chrome="panel"]{opacity:0}' +
          '}' +
          (desk ? STAGE_DESK_CSS : '')}
      </style>

      {/* ══ ▶ WHAT IS PLAYING — Build in · Action · Build out, the one now in bold, and any phase the part has none of
          named ("Build out: none"), so a blank never reads as a fault. Shown over the page while it plays. ══ */}
      {seq && playing && !(coverPlay && seq.skipped.length === 0) ? <StagePlayStatus phase={seq.phase} skipped={seq.skipped} /> : null}
      {/* ✋ THE PAGE TAKES NO TAP WHILE ▶ PLAYS OR HOLDS — a tap on it is only the way back to editing (a tap inside the
          canvas's frame never reaches this document, so without this catch it picked a part and the hold stayed). */}
      {playing && shellEl ? createPortal(<div data-stage-play-catch="" aria-hidden className="absolute inset-0 z-[30]" />, shellEl) : null}
      {/* ══ 🚫 WHY A GREY TOOL DID NOTHING — one line, the app's toast, gone by itself ══ */}
      {/* The toolbar's one toast — drawn on the page's BODY, never inside the toolbar: the toolbar slides away for ▶ and
          for the whole-page preview (a transform), and a toast inside it went with it — seen on the review copy,
          2026-10-09: "Hold ▶ to preview…" and both refusals were in the page and nobody could see them.
          `why` is only ever set by a press, so it is null in BOTH first renders (the server's and the browser's) and
          the body is there whenever it is not: no "am I in a browser?" branch is needed — and none may be here
          (`the-maker-first-render-is-the-servers.test.ts`; 9c added one and broke that guard). */}
      {why
        ? createPortal(
            <PeekToast key={why.n} tone="note" data="tool-why" onGone={() => setWhy((w) => (w?.n === why.n ? null : w))} action={whyDoor ? { label: MAKER_COVER_SCENE_DOOR, onPress: () => (setWhy(null), pickPartRef.current(whyDoor)) } : undefined}>
              {gearText(why.words)}
            </PeekToast>,
            document.body,
          )
        : null}

      {/* ══ THE HANDLE — the prototype's 40 × 4 pill in a 14 px strip. Dragged all the way down, it closes the toolbar
          (owner 20 Nov 2026, "MAKER · WAY BACK": *"drag the toolbar handle all the way down"* — the swipe below). ══ */}
      <div aria-hidden data-stage-handle="" className={STAGE_BAR_HANDLE}>
        <span className="h-1 w-10 rounded-full bg-[var(--sp-line2)]" />
      </div>


      {/* ══ THE HEAD — ‹ the part before · its name · its page ▾ (Pages) · the part after › · ✕ back to the resting bar
          (the approved drawing's `.lt-head`). The name is what a screen reader hears whole ("You're editing · …"). ══ */}
      <div data-stage-caption="" data-stage-head="" hidden={resting} className="relative flex h-11 shrink-0 items-center gap-0.5">
        <span className="sr-only">
          {STAGE_BAR_LINE_LEAD} · {linePieces.join(' › ')}
        </span>
        <button type="button" aria-label="The part before" data-stage-step="prev" onClick={() => stepRef.current(-1)} className={STAGE_ICON_BUTTON}>
          <ChevronLeft aria-hidden className="h-5 w-5" strokeWidth={2} />
        </button>
        <button
          type="button"
          data-stage-name=""
          aria-haspopup="dialog"
          aria-label={`${headName}${headPage ? ` on the ${headPage} page` : ''} — open Pages`}
          onClick={openPages}
          className={STAGE_HEAD_NAME}
        >
          <span className="min-w-0 truncate">
            {headName}
            {headPage ? <small className="text-[13px] font-medium text-[var(--sp-mute)]"> · {headPage}</small> : null}
          </span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-[var(--sp-mute)]" strokeWidth={2.2} />
        </button>
        <button type="button" aria-label="The part after" data-stage-step="next" onClick={() => stepRef.current(1)} className={STAGE_ICON_BUTTON}>
          <ChevronRight aria-hidden className="h-5 w-5" strokeWidth={2} />
        </button>
        {/* ⓘ — the part's ONE explanation, beside ✕ (nothing when the part has none). */}
        <span className="relative h-11 w-11 shrink-0 empty:hidden [&>[data-stage-about]]:!static [&>[data-stage-about]]:!h-11">
          <StageAbout />
        </span>
        <button type="button" aria-label="Close the toolbar" data-stage-close="" onClick={() => closeRef.current()} className={STAGE_ICON_BUTTON}>
          <X aria-hidden className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>
      {/* ══ 🛋 THE RESTING BAR — nothing picked: "Tap any scene to edit it" · 🎨 Look · ≡ Pages (owner 20 Nov 2026, the
          approved drawing `maker_one_toolbar_expand_2026-11-20_fable.html` v17). Look opens the Whole Event Hub; Pages
          lists every page of this stage and its scenes. The rule set hides everything else of the toolbar meanwhile. ══ */}
      {/* 🧰 + TOOLS, the third chip (owner 1 Dec 2026, simpler event dashboard, drawing H1/H2): a grid of the existing doors
          (`hub-face.tsx` `HubToolsSheet`, `MAKER_OPEN_TOOLS_EVENT`). Three chips leave no room beside the hint, so the
          hint sits one line above them (the drawing's note). */}
      {resting ? (
        <div data-stage-rest="" className="flex shrink-0 flex-col items-center px-1">
          <span className="h-5 min-w-0 max-w-full truncate text-sn-13 leading-5 text-[var(--sp-ink2)]">{STAGE_REST_WORDS}</span>
          <span className="flex h-11 shrink-0 items-center gap-1.5">
            <ActionButton tone="neutral" icon={Palette} label="Look" onClick={openLook} data-stage-rest-look="" />
            <ActionButton tone="neutral" icon={List} label="Pages" onClick={openPages} aria-haspopup="dialog" data-stage-rest-pages="" />
            {tools ? <ActionButton tone="neutral" icon={Plus} label={HUB_TOOLS_LABEL} onClick={openTools} aria-haspopup="dialog" data-stage-rest-tools="" /> : null}
          </span>
        </div>
      ) : null}
      {/* ══ 🫥 THE HEAD, STOWED — the whole strip is the one button that brings the rows back (owner 2026-10-30). ══ */}
      {stowed && !desk && !resting ? (
        <button
          type="button"
          data-stage-show=""
          aria-label={`Show the editing tools — ${linePieces.join(' › ')}`}
          aria-expanded={false}
          onClick={() => setStowed(false)}
          className={STAGE_BAR_STOW_BUTTON}
        />
      ) : null}
      {/* ══ ⌨ THE TYPING BAR — only while a field of Edit is open (the rule set above): what is typed, and Done.
          Done is a tap outside the field, which KEEPS (the typed row's own rule) — the app's main button. ══ */}
      <TypingBand inline data-stage-keys="" className="-mx-[10px] rounded-t-2xl !border-t-0 !bg-transparent" place={picked ? makerPartLabelOn(stageKey, picked) : ''} />

      {/* ══ 🖥 A desktop's ‹ Previous · Next › · ✕ Done and the part's caption (the phone swipes) ══ */}
      {desk ? <DeskStep stage={stageKey} picked={picked} order={desk && picked ? ordered() : []} onStep={(dir) => stepRef.current(dir)} onDone={deselect} /> : null}
      {/* ══ THE FOUR ROWS — Edit's are drawn here; the work area's tool lies over this same box for the other three.
          Nothing picked: empty (the prototype's `drawStrip` with no part). ══ */}
      <div ref={rowsRef} data-stage-rows="" className="relative flex min-h-0 flex-1 flex-col [&>*]:!mt-0">
        {/* ══ 🔒 A LOCKED TAB — Problem → Solution, over whatever the part's other tool drew (owner-approved 2026-11-13) ══ */}
        {lock && !away ? (
          <div className="absolute inset-0 z-[3] flex flex-col bg-[var(--sp-page)]" data-stage-lock-on={lockShown ?? ''}>
            <ToolLock
              problem={lock.problem}
              solution={gearText(lock.solution)}
              door={lock.door && !rsvpOpen ? { label: MAKER_COVER_SCENE_DOOR, onPress: () => (setLockTool(null), pickPartRef.current(lock.door ?? MAKER_COVER_SCENE)) } : null}
            />
          </div>
        ) : null}
        {lookOn && lookTarget ? (
          <div className={SP_ROWS} data-stage-look="">
            <div className="row-start-4 min-w-0">
              <StageLookRow
                key={`${lookTarget.widgetType}:${lookTarget.el}`}
                target={lookTarget}
                canvas={lookOps?.canvases?.[lookTarget.widgetType] ?? null}
                palette={lookOps?.palette ?? null}
                onKeep={keepLook}
                onRefused={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))}
              />
            </div>
          </div>
        ) : null}
        {editOn && picked === MAKER_COVER_SCENE && !rsvpOpen ? (
          /* ✏️ COVER SCENE › EDIT — its lines, each with the house switch (owner-approved 2026-10-16). */
          <CoverLines lines={coverLines} onPick={(k) => pickPartRef.current(k)} onSay={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))} />
        ) : editOn && !rsvpOpen && makerEventId && makerPartEditsTheDate(picked) ? (
          /* 📅 THE DATE, IN PLACE — the day, and one button into the shipped date sheet (owner-approved 2026-11-13). */
          <DateEdit eventId={makerEventId} />
        ) : editOn && !rsvpLineTypes ? (
          <StageEdit key={picked} fields={fields} tapped={tapped} onType={showPartWords} onKeep={keepWords} last={ownPhotoRow} second={canvasOfScene ? <PostEventShown canvasKey={canvasOfScene} stamp={maker?.renderStamp} onRefused={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))} /> : (venuePictureRows ?? sectionNameRows)} />
        ) : null}
        {/* ══ ✋ NOTHING PICKED — row 1 says so, in one plain line, under whichever tool is on: never a blank Edit
            (owner 2026-10-19, live: "INVITATION › HOME" over an empty Edit). The silent page's own line below is a
            different state and wins (`stageRowOneLine`). ══ */}
        {stageRowOneLine({ picked: picked !== null, canvasSilent }) === 'pick' && !away ? (
          <div className={SP_ROWS} data-stage-nothing-picked="">
            <p className="row-start-1 flex min-w-0 items-center justify-center px-1 text-center text-[13px] text-[var(--sp-ink2)]">{STAGE_NOTHING_PICKED_WORDS}</p>
            {/* 📖🎁 POST EVENT'S STORY-WIDE CONTROLS — "Reads as" · "Peek now", the story's own, not a part's: under
                the line, in the room no part holds (F-W2-43). Registered by the work area (`maker.postEventStory`). */}
            {stage === 'editorial' && !rsvpOpen && maker?.postEventStory ? (
              <div data-stage-post-event-story="" className="row-span-3 row-start-2 min-h-0 min-w-0 overflow-y-auto">
                {maker.postEventStory}
              </div>
            ) : null}
          </div>
        ) : null}
        {/* ══ THE LINE UNDER THE TOOLS — row 4, where ↑ Earlier · ↓ Later · Remove stood until a scene could be held
            on the page (owner 2026-10-11): "Saving…", "<Scene> removed" beside Undo, why a part keeps its place, a
            save that failed (`scene-drag.tsx`). Laid over the four rows' own box, so it is row 4 under every tool. ══ */}
        {/* ══ 👂 THE PAGE ISN'T ANSWERING TAPS — row 1, over whatever tool is open, until the page answers. ══ */}
        {canvasSilent ? (
          <div className={`pointer-events-none absolute inset-x-0 top-0 z-[3] ${SP_ROWS}`} data-stage-canvas-silent="">
            <div role="alert" className="pointer-events-auto row-start-1 flex min-w-0 items-center justify-center gap-3 bg-[var(--sp-page)] px-1">
              <span className="min-w-0 truncate text-[13px] font-medium text-[var(--sp-ink)]">{CANVAS_SILENT_WORDS}</span>
              <ActionButton
                tone="brand"
                main
                icon={RotateCw}
                label={CANVAS_SILENT_RELOAD}
                onClick={() => {
                  setCanvasSilent(false);
                  window.dispatchEvent(new Event(MAKER_CANVAS_RELOAD_EVENT));
                }}
              />
            </div>
          </div>
        ) : null}
        {statusOn ? (
          <div className={`pointer-events-none absolute inset-x-0 top-0 z-[2] ${SP_ROWS}`} data-stage-status="">
            <div className="pointer-events-auto row-start-4 flex min-w-0 items-center justify-center bg-[var(--sp-page)]">{edits.status}</div>
          </div>
        ) : null}
        {/* ══ 🎭 THE REVEAL'S TOOLS — its kinds, Extras ▾ — under Style. Mounted unseen while another part (or Edit)
            is on, so the page's Reveal draws the opening chosen. ══ */}
        {revealStage && (revealOpen || coverLeadsHere) ? (
          <div data-stage-reveal-tools="" hidden={!((open && revealOpen && !editOn) || coverStyle)} className={(open && revealOpen && !editOn) || coverStyle ? 'flex min-h-0 flex-1 flex-col' : undefined}>
            <RevealPartTools stage={revealStage} />
          </div>
        ) : null}
        {/* ══ 📷 THE CAMERA'S ROWS — ONE camera, no style to pick (owner 2026-10-24): what it wears, in one line ══ */}
        {open && cameraOpen && !editOn ? <CameraPartNote pro={maker?.lookPages?.camera?.pro ?? false} /> : null}
        {/* 🧱 A fixed block's own Animate — the toolbar's four rows, on the block's own save. */}
        {blockRows && block ? <BlockAnimateRows key={block} block={block} /> : null}
        {/* 🎬 The Cover Scene's one entrance — Entrance ▾ · Movement ◆ · the beats · the words on their own. */}
        {coverAnimate ? (
          <CoverAnimate
            key={maker?.renderStamp ?? 0}
            words={coverLines.length > 0 ? coverLines.flatMap((l) => (MAKER_PARTS[l.part].el ? [{ key: MAKER_PARTS[l.part].el as HubHeroElementKey, label: l.label }] : [])) : []}
            onSay={(words) => setWhy((w) => ({ words, n: (w?.n ?? 0) + 1 }))}
          />
        ) : null}
        {/* 🃏 …and its own Background — None · Plain · Frosted, on the same save. */}
        {blockGround && groundBlock ? <BlockGroundRows key={groundBlock} block={groundBlock} /> : null}
      </div>
      {/* ══ THE FOOT — [ Edit | Style | Animate ◆ ] · ▶ (Animate only) · ⤢ Expand (where the part needs room) — the
          approved drawing's `.lt-foot` (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR" (1) (2) and
          "What this removes" 4 · 5 · 9: Background is a row of Style, ▶ sits inside Animate, and the hold-▶ preview is
          the one 👁 on the top bar). ══ */}
      <div className={STAGE_ROW} data-stage-row="" hidden={resting}>
        <span role="group" aria-label="Edit with" className={STAGE_TOOL_PILL} data-stage-tpill="">
          {/* 🎚 ONE thumb that TRAVELS from tab to tab (owner 2026-10-08: "apply the same pill selector"). The tabs are the
              track's DIRECT children, so the thumb can find the picked one. */}
          <PillThumb />
          {MAKER_PART_TABS.map((t) => (
            <button
              key={t}
              type="button"
              /* The thumb rests on the tab whose rows are on screen (Background's rows are Style's). */
              aria-pressed={makerTabOf(lockShown ?? shownTool) === t}
              /* Grey, and it still hears a tap — the tap says why (`pickTab`). Never `disabled`: that is a dead tap. */
              aria-disabled={tabWorks(t) ? undefined : true}
              data-stage-tool={t}
              /* 🔒 A locked tab wears the lock before its word (the rule set draws it — the button stays its word). */
              data-stage-tool-locked={tabLockedNow(t) ? '' : undefined}
              data-seg-inset={STAGE_TOOL_INSET}
              onClick={() => pickTab(t)}
              className={STAGE_TOOL_BUTTON}
            >
              {MAKER_PART_TAB_LABEL[t]}
              {/* ◆ the full Event Hub's tab — tried by anyone, asked for at ✓ Apply. Never a padlock. */}
              {t === MAKER_PRO_TAB && proMarks ? (
                <span aria-label=", part of the full Event Hub" data-stage-pro-tab="" className="ml-1 text-[11px] text-[rgb(var(--sn-accent))] group-aria-pressed:text-inherit">
                  ◆
                </span>
              ) : null}
            </button>
          ))}
        </span>
        {/* ▶ PLAY — inside Animate, the only tab it belongs to: the picked part's motion, from where they are. */}
        {makerTabOf(shownTool) === 'animate' && !lockShown ? (
          <button type="button" aria-label={playing ? 'Stop' : picked ? 'Play this scene' : 'Play the stage as guests see it'} data-stage-play="" onClick={play} className={STAGE_ICON_BUTTON}>
            <span className={STAGE_ICON_FACE}>
              {playing ? <Square aria-hidden className="h-4 w-4" strokeWidth={2.2} /> : <Play aria-hidden className="h-[18px] w-[18px]" strokeWidth={2} />}
            </span>
          </button>
        ) : null}
        {/* ⤢ EXPAND — only on a part whose work needs room (`makerPartExpands`): its editor full screen, with ✓ Done on top
            and ⤡ Minimize where this stood (`StageSwitch`). Never on the RSVP stage. */}
        {expands ? (
          <ActionButton tone="neutral" icon={Maximize2} label="Expand" name={`Expand ${headName} full screen`} onClick={expand} data-stage-expand="" className="shrink-0" />
        ) : null}
      </div>
      {revealPlaying && revealStage ? <RevealPlay stage={revealStage} onDone={() => setRevealPlaying(false)} /> : null}
      {/* ══ 🎛 THE CAMERA'S PAGE IS THE CAMERA (owner 2026-10-09: "Camera is a full screen design") — drawn on the canvas's
          own Camera page, edge to edge — the one camera, in its Pro dress where the event has it; picked on arriving,
          and by a tap (`camera-page.tsx`). ══ */}
      {rsvpOpen ? null : (
        <CameraPage stage={stage} on={makerPartsOnPage(stage, shownPage).includes('camera')} picked={open && cameraOpen} held={picked !== null} onPick={() => pickPartRef.current('camera')} />
      )}
      {/* ══ The picked part's frame over the page, its sheets and its toast ══ */}
      {edits.node}
      {/* ＋ "Add above / below <line>" on the RSVP stage: Heading · Message, never a scene. */}
      {rsvpList.node}

      {/* ══ 👁 EXIT PREVIEW — the ONE button of the whole-page preview (▶ held down). Drawn on the Maker's shell, over
          the page: clear of the phone's home bar (the safe area) and of the guests' own bar under it (44 px, when
          the stage has pages). The RSVP stage's own row of screens (Form · When yes · When no) is 44 px in the same
          place and stays up in the preview, so the button clears it too — it sat UNDER "When yes" there and a tap on
          it changed the screen without leaving the preview (owner 2026-10-10: "has not return button").
          Nothing else of the toolbar is on screen; it returns to the part and the tool held. ══ */}
      {(previewing || (playing && playRested)) && shellEl
        ? createPortal(
            <div
              data-stage-exit-preview=""
              /* 🗳 ABOVE THE LAYERS THAT COVER THE WORK AREA. The RSVP stage (and Details) is a layer drawn over the work
                 area at z-30 in this same shell (`maker-shell.tsx`, `data-maker-rsvp-layer`); the button, one above the
                 guests' bar (26), was UNDER that layer's own frame — on the RSVP stage a tap on it reached the guest's
                 page and never left the preview (owner 2026-10-10: "has not return button?"). */
              /* 🔘 OFF THE COVER'S FOOT (owner 2026-10-16, approved prototype v2): the foot is the RSVP button's and the
                 "Swipe up" hint's now, so on a stage's pages the pill parks at the RIGHT EDGE, a little above the middle
                 (`top: 36%`), its See as ▾ under it. The RSVP stage has no cover — its pill stays over its row of screens. */
              className="pointer-events-none absolute z-[31] flex gap-2 lg:hidden"
              data-stage-exit-at={rsvpOpen ? 'foot' : 'edge'}
              style={
                rsvpOpen
                  ? { left: 0, right: 0, justifyContent: 'center', padding: '0 12px', bottom: `calc(env(safe-area-inset-bottom) + ${STAGE_EXIT_OVER_BAR_PX}px)` }
                  : { right: 12, top: STAGE_EXIT_EDGE_TOP, flexDirection: 'column', alignItems: 'flex-end' }
              }
            >
              {/* ✋ …and the one button of ▶'s held end (owner 1 Nov 2026): the same pill, back to editing. */}
              <ActionButton tone="brand" main icon={X} label="Exit preview" onClick={previewing ? exitPreview : stopPlay} className="pointer-events-auto shadow-lg" />
              {/* 👁 SEE AS ▾ — the phone's one See as (owner 2026-10-15, with the host strip removed: "See as on phone
                  YES"). ONE PickMenu beside "Exit preview": the same rows and the same `setSeeAs` as the desktop's
                  dropdown above the preview; a pick redraws the canvas at `?as=` and never leaves the preview. Not on
                  the RSVP stage: that canvas is the reply page, always drawn for a guest who has not replied. */}
              {maker?.setSeeAs && !rsvpOpen && previewing ? (
                <PickMenu
                  label="See as"
                  value={maker.seeAs ?? SEE_AS_EDITING.key}
                  buttonText={`See as · ${maker.seeAs ? seeAsLabel(maker.seeAs) : 'You'}`}
                  options={[
                    { key: SEE_AS_EDITING.key, label: SEE_AS_EDITING.label },
                    ...SEE_AS.map((s) => ({ key: s.key, label: s.label, ...(s.note ? { hint: s.note } : {}) })),
                  ]}
                  onPick={(key) => {
                    const next = SEE_AS.find((s) => s.key === key)?.key ?? null;
                    if (next === (maker.seeAs ?? null)) return;
                    maker.setSeeAs?.(next);
                    setWhyRef.current(seeAsDrawingLine(next));
                  }}
                  dataAttr="data-stage-see-as"
                  className="pointer-events-auto min-h-11 max-w-[200px] border border-[var(--sp-line)] bg-raised shadow-lg"
                />
              ) : null}
              {/* 🎭 ROLE ▾ (owner 2026-10-17: "for example i want to view it as a father of the bride") — under See as,
                  only while it draws a guest: WHICH guest, from this event's own guest-list roles (the man / woman
                  half where the role needs it). A pick redraws the canvas at `?asrole=`; the sample is named for its
                  role and nothing is written. */}
              {maker?.setSeeAsRole && !rsvpOpen && previewing && seeAsDrawsMe(maker.seeAs) && (maker.seeAsRoles?.length ?? 0) > 1 ? (
                <PickMenu
                  label="Role"
                  value={maker.seeAsRole ?? SEE_AS_ANY_ROLE}
                  buttonText={`Role · ${maker.seeAsRoles?.find((r) => r.key === (maker.seeAsRole ?? SEE_AS_ANY_ROLE))?.label ?? 'Any guest'}`}
                  options={(maker.seeAsRoles ?? []).map((r) => (r.group ? { key: r.key, label: r.label, group: r.group } : { key: r.key, label: r.label }))}
                  onPick={(key) => {
                    const next = key === SEE_AS_ANY_ROLE ? null : key;
                    if (next === (maker.seeAsRole ?? null)) return;
                    maker.setSeeAsRole?.(next);
                    setWhyRef.current(seeAsRoleDrawingLine(maker.seeAsRoles?.find((r) => r.key === next)?.label ?? null));
                  }}
                  stickyGroups
                  dataAttr="data-stage-see-as-role"
                  className="pointer-events-auto min-h-11 max-w-[200px] border border-[var(--sp-line)] bg-raised shadow-lg"
                />
              ) : null}
            </div>,
            shellEl,
          )
        : null}

      {/* ══ 🖥 A desktop's left column — the parts of this page — and "You're editing" under the page ══ */}
      {desk && !away ? (
        <DeskParts
          stage={stageKey}
          pages={pages}
          shownPage={shownPage}
          onPage={(key, option) => {
            if (rsvpOpen) {
              deselect();
              goToScreen(key as RsvpStageScene);
            } else {
              goToPage(key, option);
              askPage(key);
            }
          }}
          order={ordered()}
          picked={picked}
          onPick={(k) => pickPartRef.current(k)}
          tools={edits}
        />
      ) : null}
      {desk && shellEl
        ? createPortal(
            <p data-desk-editing="" className="pointer-events-none absolute bottom-0 z-[24] truncate px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--sp-mute)]">
              {STAGE_BAR_LINE_LEAD} · <b className="font-semibold text-[var(--sp-ink)]">{linePieces.join(' › ')}</b>
            </p>,
            shellEl,
          )
        : null}
      {/* ══ THE GUEST'S TAB BAR, a bar at the foot of the page preview (owner 2026-10-09: "that is the bottom nav of
          the actual event hub") — only where the stage has pages. "You're editing" left it for the toolbar's own line. ══ */}
      {/* 🗳 On the RSVP stage it stands IN the stage's own column, under its screens (`RSVP_STAGE_BAR_SLOT`): that
          stage is a layer over the work area, and a row drawn over the work area's foot was UNDER it — no finger
          could reach Form · When yes · When no (measured on the preview, 08 Oct). In flow there, the screens end
          above it at every height of the panel. */}
      {guestBarHost && (!away || previewing)
        ? createPortal(
            <nav
              aria-label="The guest's pages"
              data-stage-guest-bar=""
              /* A stage that is one page has no bar (its one line, "You're editing", is the toolbar's now). */
              hidden={pages.length <= 1}
              className={rsvpOpen ? 'relative border-t border-[var(--sp-line)] bg-raised lg:hidden' : 'absolute inset-x-0 z-[25] border-t border-[var(--sp-line)] bg-raised lg:hidden'}
              /* It rides the toolbar's slide away and back (the same 240 ms), never across it. */
              style={rsvpOpen ? undefined : { bottom: 'calc(var(--maker-lt-h) + var(--maker-safe-b, env(safe-area-inset-bottom)))', transition: `bottom ${STAGE_PANEL_MS}ms cubic-bezier(.16,1,.3,1)` }}
            >
              {
                <div className="flex h-11 items-stretch px-1">
                  {pages.map((p) => {
                    const here = p.key === shownPage;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        aria-current={here ? 'page' : undefined}
                        data-stage-guest-tab={p.key}
                        onClick={() => {
                          if (here) return;
                          if (rsvpOpen) {
                            /* 🗳 The RSVP stage's three screens are pages too: the picked part is let go, then the
                               screen opens — from its top (`goToScreen`). */
                            deselect();
                            goToScreen(p.key as RsvpStageScene);
                          } else {
                            /* Another page: asked of the canvas. The picked part is let go — and its tools with it —
                               once the page has CHANGED (the owner: "the picked part clears"; the toolbar never keeps
                               a part of the page before), and that page's first part is picked (`askPage`). */
                            /* (👁 In the whole-page preview a tab only turns the page — nothing is picked.) */
                            goToPage(p.key, p.option);
                            if (!previewing) askPage(p.key);
                          }
                        }}
                        className={STAGE_GUEST_TAB}
                      >
                        {here ? <span aria-hidden className="absolute inset-x-2.5 top-0 h-[2.5px] rounded-sm bg-[var(--sp-ink)]" /> : null}
                        {rsvpTabIcon(rsvpOpen, p.key)}
                        <span className="max-w-full truncate">{p.tab}</span>
                      </button>
                    );
                  })}
                </div>
              }
            </nav>,
            guestBarHost,
          )
        : null}
    </div>
  );
}

/** 🗳 The RSVP stage's page tabs carry the prototype's icons (`PICON`): reply · check · x. */
function rsvpTabIcon(rsvpOpen: boolean, key: string) {
  if (!rsvpOpen || !isRsvpStageScene(key)) return null;
  const Icon = RSVP_TAB_ICON[key];
  return <Icon aria-hidden data-stage-guest-tab-icon={key} className="mr-1 h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />;
}

/**
 * 🎯 Bring a part to the MIDDLE of the page band left above the guest bar (prototype
 * `centrePicked`): `top + h/2 − band/2`; a part whose frame does not fit the band lines up
 * with its top, its ＋ in view (`lib/maker-stage-room.ts` `partPickScroll`). The canvas is the stage's shown, same-origin frame; it gets the room below to
 * centre its last part too (its own `padding-bottom`, set once).
 */
function centrePart(key: string, el: string | null, frameSel: string = SHOWN_FRAME) {
  try {
    const frame = document.querySelector<HTMLIFrameElement>(frameSel);
    const doc = frame?.contentDocument;
    const win = frame?.contentWindow;
    if (!frame || !doc || !win) return;
    let node: Element | null = findMakerSection(doc, key);
    if (node && el) node = node.querySelector(`[data-el="${CSS.escape(el)}"]`) ?? node;
    if (!node) return;
    const fr = frame.getBoundingClientRect();
    const k = frame.clientWidth > 0 ? fr.width / frame.clientWidth : 1;
    const bar = document.querySelector('[data-stage-guest-bar]')?.getBoundingClientRect();
    const lt = document.querySelector('[data-maker-lower-third]')?.getBoundingClientRect();
    /* 🖥 …the lower third only where it lies under the page (a desktop's is the column beside it). */
    const bottom = Math.min(fr.bottom, bar && bar.height > 0 ? bar.top : Infinity, lt && lt.left < fr.right && lt.right > fr.left ? lt.top : Infinity);
    const band = (bottom - fr.top) / k;
    if (band <= 40) return;
    doc.body.style.paddingBottom = `${Math.round(band / 2)}px`;
    const r = node.getBoundingClientRect();
    /* Centred when its whole frame fits; otherwise by its top, with room for the frame's edge and its ＋ (`partPickScroll`). */
    const dy = partPickScroll({ top: r.top, height: r.height }, band, PART_PAD);
    /* An absolute target — a scroll still gliding from the last pick cannot add to it. */
    if (Math.abs(dy) > 2) win.scrollTo({ top: Math.max(0, win.scrollY + dy), behavior: 'smooth' });
  } catch {
    /* a frame we cannot reach keeps its own scroll */
  }
}
