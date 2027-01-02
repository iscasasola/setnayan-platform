/**
 * apps/web/lib/hub-draft.ts
 *
 * THE EVENT HUB DRAFT — what it holds, and every decision about it (Maker Phase 2).
 *
 * Owner, 2026-09-24 (DECISION_LOG "EDIT … AS A DRAFT: Apply · Restore · Reset to
 * default"): *"have a button to apply save. so they can restore to last state or
 * reset back to default."* And 2026-09-25 "Try then pay": a free couple may TRY a
 * Pro change in the draft and pays at Apply.
 *
 *   Save    — a changed key goes into the draft; guests still see the live page.
 *   Apply   — the draft's keys are written to the live columns, in a fixed order,
 *             each classified by the ONE look rule (`lib/hub-look-pro.ts`). A
 *             Pro key without Event Pro is REFUSED and STAYS in the draft, so
 *             the couple who tried it can pay and Apply again without redoing it.
 *   Restore — the draft is thrown away; the preview matches the guest link again.
 *   Reset   — the page we wrote, for one stage, written INTO THE DRAFT (so it can
 *             be undone until Apply). It never names a guest-owned table.
 *   Undo    — the draft keeps its last ten states.
 *
 * 🔑 PURE ON PURPOSE. No I/O, no Supabase, no `server-only`: the store
 * (`lib/hub-draft-store.ts`), the action (`website/hub-draft-actions.ts`) and the
 * guest loader overlay all call into this file, and the tests prove the rules
 * here without a database — including that Apply's plan refuses every Pro key
 * for a free couple and applies it for an owning one (a gate that can only
 * answer one way renders exactly like a gate that works).
 *
 * ── WHAT A DRAFT MAY HOLD (and why the list is short) ──────────────────────
 * events  — `rsvp_backdrop`, and (Phase 6) the made-once group: the hero photo,
 *           the reveal and the Logo — each sanitised through the SAME parser its
 *           live writer and the guest render use (see `HUB_DRAFT_EVENT_COLUMNS`). The rule for joining this list is
 *           "the host's preview can SHOW it". (The page colours, face and art
 *           direction are painted by `app/[slug]/layout.tsx`, which cannot see
 *           `?editor=1` — so the host canvas re-wears them from the overlaid row
 *           inside the page; see `HostDraftLook`.) Media columns (hero video, music, gallery) are not
 *           here either: their writers also verify the file is this event's and
 *           was screened, and draft media is the open owner decision D6. The hero
 *           PHOTO is the exception (Phase 6): its live writer checks nothing but
 *           the `r2://` scheme, the draft holds it to the public bucket, and
 *           Apply holds it to THIS event's own uploads (`not_your_photo`).
 *         — and (2026-09-25, "the Maker's live savers go into the draft") the
 *           page's COLOURS AND FACE and the couple's WORDS: the owner edits his
 *           own public page in the Maker, and every "Saves immediately" there
 *           was a half-finished edit a guest could read. See
 *           `HUB_DRAFT_EVENT_COLUMNS` for how the host's preview shows each.
 *         — and (2026-10-01, "wait for apply") the NAMES typed in the Maker
 *           (`HUB_DRAFT_FACT_COLUMNS`): the host's preview reads them off the
 *           overlaid row. 🗓 NEVER THE DATE (owner 2026-11-05, "it shouldn't
 *           rely on the hub"): it saves to the event at once (`updateEventDate`).
 * widgets — per section: `mode` (Auto · Shown · Hidden), `is_visible` (the
 *           navigator's eye — the legacy gate `mode: 'auto'` falls back to),
 *           `display_order`, and the section's whole `canvas` (background, crop,
 *           motion, transition),
 *           sanitised by `sanitizeHubCanvas` — the same function the guest render
 *           reads through. `canvas: null` means "take the canvas off".
 *           The HERO row alone also carries `main` (Maker Phase 10): what is
 *           behind every scene — by default the hero itself, with the adaptive
 *           theme's `tint` measured off its photo, or an opt-in override clip or
 *           photo — stored at `config_json.main`, read through
 *           `sanitizeHubMainGround`. `main: null` = the plain hero, unmeasured.
 *           Every section also carries `stage_order` — its place on each stage
 *           (owner 2026-09-27, every scene drags within its stage) — and the
 *           GALLERY row alone `std_lead`, the Save the Date's Film · Photos pick;
 *           both live in `config_json` and both are free (`lib/stage-scenes.ts`).
 *           And (2026-10-10, "WHAT GUESTS SEE") `stage_show` — shown or hidden on
 *           EACH stage, beside `stage_order` and shaped like it: merged stage by
 *           stage, `null` = back to our pick. Refused on an always-on section,
 *           as the eye is. Free — except that putting a scene of their own in
 *           front of guests is Pro at Apply, on one stage as on all of them.
 * march   — (2026-10-06, "Wait for apply") the Wedding March's moves, each the
 *           list of shipped march steps one drop makes (`lib/march-draft.ts`).
 *           Not a column: Apply REPLAYS them through the shipped march actions,
 *           in order. Free. Never Pro.
 */
import { PARENT_NAMES_KEY, storedParentNamesOf, type ParentNames } from './parent-names';
import { entourageWord, marchWord } from '@/lib/entourage-word';
import { coverGroundIsPro } from './cover-scene';
import { sanitizeStdFollowTheme } from './std-backgrounds';
import {
  sanitizeFixedSceneStylesDraft,
  stylePreferencesWithDraftedStyles,
  type FixedSceneStyles,
  type FixedSceneStylesDraft,
  type StyledScene,
} from '@/lib/fixed-scene-styles';
import {
  WIDGET_PHASES,
  WIDGET_TYPES,
  isWidgetType,
  widgetInPhase,
  type InvitationWidgetRow,
  type LifecyclePhase,
  type WidgetType,
} from '@/lib/invitation-widgets';
import {
  customSectionHasContent,
  isCustomSectionType,
  readCustomSectionInput,
  sanitizeCustomSection,
  type CustomSectionContent,
} from '@/lib/custom-sections';
import {
  STAGE_ORDER_KEY,
  PART_SHOW_KEY,
  STAGE_SHOW_KEY,
  configWithPartShow,
  sanitizePartShow,
  type PartShow,
  STAGE_SCENES,
  configWithStageOrder,
  configWithStageShow,
  configWithStdLead,
  sanitizeStageOrder,
  sanitizeStageShow,
  sanitizeStdLead,
  stageRowOrder,
  storedStdLead,
  type StdLead,
} from '@/lib/stage-scenes';
import { configWithPhotosHeading, photosHeadingOf, sanitizePhotosHeading } from '@/lib/photos-heading';
import {
  HUB_MAIN_GROUND_KEY,
  hubMainEffect,
  hubMainGround,
  isHubMainFollow,
  isHubMainLoop,
  isHubMainOwn,
  sanitizeHubCanvas,
  sanitizeHubMainGround,
  type HubMainGround,
  type HubSectionCanvas,
} from '@/lib/hub-canvas';
import { HUB_ELEMENT_KEYS, type HubElementKey, type HubElementStyle } from '@/lib/element-style';
import {
  HUB_CANVAS_LOOK_KEYS,
  HUB_ELEMENT_PRO_FIELDS,
  HUB_LOOK_EVENT_COLUMNS,
  combineChanges,
  galleryChange,
  refChange,
  type LookChange,
} from '@/lib/hub-look-pro';
import { parseRsvpBackdropConfig } from '@/lib/spatial-backdrop';
import { siteMediaServeRef, siteMediaServeRefs } from '@/lib/site-media-ref';
import { isHubMusicRef } from '@/lib/hub-music-ref';
import { QR_STYLE_PREF_KEY, qrStyleFromPreferences, sanitizeQrStyle } from '@/lib/qr-look';
import {
  classifyPostEventDraft,
  postEventItemLabel,
  sanitizePostEventDraft,
  sceneLooksChange,
  sceneLooksFreePart,
  postEventArrangementOf,
  type PostEventApplyItem,
  type PostEventDraft,
} from '@/lib/post-event-draft';
import { REVEAL_TEMPLATE_IDS } from '@/lib/reveal-config-pure';
import { REVEAL_NONE, revealTemplateWriteAllowed } from '@/lib/reveal-access';
import { sanitizeStudioConfig, sanitizeStudioSvg } from '@/lib/monogram-studio-shared';
import { resolveRevealStages, sanitizeRevealStages } from '@/lib/reveal-stages';
import { resolveRevealEffects } from '@/lib/std-reveal-effects';
import { sanitizeHubFontKey } from '@/lib/hub-fonts';
import { sanitizeMagicTraveller } from '@/lib/magic-move';
import { sanitizeHubButtonStyle } from '@/lib/hub-buttons';
import { sanitizeSiteRoles } from '@/lib/site-roles';
import { HUB_MUSIC_KEY, sanitizeHubMusic, type HubMusic } from '@/lib/hub-music-button';
import { OMBRE_IS_PRO, encodeSiteBackground, isOmbreValue, parseSiteBackground } from '@/lib/ombre';
import { MOMENT_MAX, momentCapRefusal, readMoment, resolveMoments, type LoveStoryMoment } from '@/lib/love-story-moments';
import { sanitizeRsvpAskConfig } from '@/lib/rsvp-ask';
import { celebrationDraftIsPro } from '@/lib/rsvp-celebration';
import { resolveReturnTo } from '@/lib/editor-return';
import type { HubProEffectView } from '@/lib/hub-pro-effects';
import { INVITE_THEMES, isInviteThemeId, normalizeThemeId } from '@/lib/invite-themes';
import { sceneStyleIsPro } from '@/lib/scene-style-pro';
import { ACCENT_NONE, SCENE_ACCENTS_PREF_KEY, accentsTurnOn, sanitizeSceneAccents, sceneAccentsFromPreferences } from '@/lib/art-kit-accents';
import { boardWithMainColours, mainColoursChanged, paintedPaletteKey, sanitizeMainColourDraft, sanitizePaintedPalette } from '@/lib/main-colours';
import { boardIsTheCouples, boardWithFill, sanitizeSeedPalette } from '@/lib/mood-board-palette-set';
import { cleanDisplayName, cleanPersonName } from '@/lib/typed-names';
import { NAME_STYLES, nameStyleOfPrintDetails } from '@/lib/name-style';
import { PASS_CARD_DESIGNS, passCardDesignFrom } from '@/lib/pass-card';
import type { DateClash } from '@/lib/date-fits-booked';
import { sanitizeMarchMoves } from '@/lib/march-draft';
import { cleanRoleName, sanitizeDraftedSectionWords, withDraftedSectionWords } from '@/lib/role-names';
import type { MarchStep } from '@/lib/march-drag';
import {
  HUB_EVENT_COLUMN_GATE,
  HUB_EVENT_COLUMN_PART,
  asHubOwnership,
  canvasFacetPart,
  ownsHubGate,
  ownsHubPart,
  partsWriteAllowed,
  rsvpFieldPart,
  stylePreferencesPartOf,
  type HubOwnershipLike,
  type HubPartId,
  type HubPlanGate,
} from '@/lib/hub-parts';

/** The form field that sends an existing Event Hub writer's save to the draft. */
export const HUB_DRAFT_FIELD = 'draft';

/** How many earlier states Undo can walk back through — at most; see the byte budget. */
export const HUB_DRAFT_HISTORY_LIMIT = 10;

/**
 * 📏 THE ROW'S HARD CAP — `event_site_drafts_draft_json_check` in
 * `20271246169682_event_site_drafts.sql`: `octet_length(draft_json::text) <=
 * 200000`. A write over it is refused by Postgres, and every save after it
 * failed too (prod, 2026-09-27, the owner's own wedding).
 */
export const HUB_DRAFT_DB_BYTE_CAP = 200_000;

/**
 * 📏 THE BUDGET A DRAFT IS HELD UNDER, safely below the cap. Undo's history is
 * capped by COUNT (`HUB_DRAFT_HISTORY_LIMIT`), but every entry is a FULL state —
 * with a traced Logo that is ~24 KB a save (the studio layers plus the composed
 * SVG), so 7 Logo edits filled 168 KB of history and the next save hit the cap.
 * The oldest states are dropped until the whole draft fits this budget. The
 * 20 KB of headroom covers what `hubDraftBytes` cannot see exactly (Postgres
 * prints some numbers longer than JavaScript does).
 */
export const HUB_DRAFT_BYTE_BUDGET = 180_000;

/** What a couple reads when the draft itself — with no Undo history at all — will not fit. */
export const HUB_DRAFT_TOO_LARGE_MESSAGE = 'Your Event Hub is too large to save — remove a layer or an image.';

/** What a couple reads when a draft save failed for any other reason. Nothing they drafted is lost. */
export const HUB_DRAFT_SAVE_FAILED_MESSAGE = 'Something went wrong. Please try again — your draft is kept.';

/** Why a draft save did not land — carried back to the Maker as `?draft_error=`. */
export type HubDraftSaveFailure = 'too_large' | 'failed';

export function hubDraftSaveFailureText(v: unknown): string | null {
  return v === 'too_large' ? HUB_DRAFT_TOO_LARGE_MESSAGE : v === 'failed' ? HUB_DRAFT_SAVE_FAILED_MESSAGE : null;
}

/** Thrown by the store when a draft would not fit even with its history emptied. Nothing is written. */
export class HubDraftTooLargeError extends Error {
  readonly reason = 'too_large' as const;
  readonly bytes: number;
  constructor(bytes: number) {
    // A log line, never shown to a couple (they read HUB_DRAFT_TOO_LARGE_MESSAGE); the size rides on `.bytes`.
    super('The Event Hub draft is over its byte budget even with no Undo history.');
    this.name = 'HubDraftTooLargeError';
    this.bytes = bytes;
  }
}

/**
 * The bytes Postgres will count for `octet_length(value::jsonb::text)`: UTF-8
 * bytes — never `string.length`, which counts UTF-16 units — of the JSON, plus
 * the one space jsonb's text form prints after every `:` and `,`
 * (`{"a": 1, "b": 2}`). One pass over `JSON.stringify`, no allocation.
 */
export function hubDraftBytes(value: unknown): number {
  const s = JSON.stringify(value);
  if (s === undefined) return 0;
  let bytes = 0;
  let inString = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (inString) {
      if (c === 0x5c) {
        bytes += 2; // a backslash escape is two ASCII bytes (\uXXXX's four digits are counted as they come)
        i += 1;
        continue;
      }
      if (c === 0x22) inString = false;
    } else if (c === 0x22) {
      inString = true;
    } else if (c === 0x3a || c === 0x2c) {
      bytes += 1; // jsonb::text prints ": " and ", "
    }
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      bytes += 4; // a surrogate pair is one 4-byte code point
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Drop the OLDEST Undo states until the whole draft fits `HUB_DRAFT_BYTE_BUDGET`.
 * The current state is never touched. Returns the same object when it already
 * fits. A draft that does not fit even with no history is returned with none —
 * the store then refuses to write it (`HubDraftTooLargeError`).
 */
export function fitHubDraftHistory(draft: HubDraft): HubDraft {
  /* ↺ The greyed rows (`ahead`) are the first to go, the farthest first: they are only a redo. */
  let ahead = draft.ahead;
  if (ahead && ahead.length > 0) {
    const base = hubDraftBytes({ ...draft, ahead: [] });
    const sizes = ahead.map(hubDraftBytes);
    let total = base + sizes.reduce((a, b) => a + b, 0) + 2 * Math.max(0, sizes.length - 1);
    let keep = sizes.length;
    while (keep > 0 && total > HUB_DRAFT_BYTE_BUDGET) {
      keep -= 1;
      total -= sizes[keep]! + (keep > 0 ? 2 : 0);
    }
    if (keep < sizes.length) ahead = ahead.slice(0, keep);
  }
  const lean: HubDraft = ahead === draft.ahead ? draft : withAhead(draft, ahead);
  const base = hubDraftBytes({ ...lean, history: [] });
  const sizes = lean.history.map(hubDraftBytes);
  // `[a, b, c]` adds each entry plus ", " (2 bytes) between neighbours.
  let total = base + sizes.reduce((a, b) => a + b, 0) + 2 * Math.max(0, sizes.length - 1);
  if (total <= HUB_DRAFT_BYTE_BUDGET) return lean;
  /* ↺ THE PUBLISHED STATE STAYS (the history list's last row, "What guests see now"): the oldest states AFTER it go
     first, and the step from it to what is left is said as "Earlier edits". It goes last, when nothing else is left. */
  const pinned = lean.history.length > 1 && isHubDraftBaseState(lean.history[0]!) ? 1 : 0;
  const kept = [...lean.history];
  const idx = sizes.map((_, i) => i);
  let dropped = 0;
  while (kept.length > pinned && total > HUB_DRAFT_BYTE_BUDGET) {
    const at = pinned;
    total -= sizes[idx[at]!]! + (kept.length > 1 ? 2 : 0);
    kept.splice(at, 1);
    idx.splice(at, 1);
    dropped += 1;
  }
  if (pinned && total > HUB_DRAFT_BYTE_BUDGET && kept.length > 0) {
    kept.splice(0, 1);
    return { ...lean, history: kept };
  }
  if (pinned && dropped > 0) {
    if (kept.length > 1) kept[1] = { ...kept[1]!, said: HUB_DRAFT_FOLDED_SAID };
    else return { ...lean, said: HUB_DRAFT_FOLDED_SAID, history: kept };
  }
  return { ...lean, history: kept };
}

/** ↺ The step words for steps folded together when the oldest states between the published one and the rest went. */
export const HUB_DRAFT_FOLDED_SAID = 'Earlier edits';

/**
 * ↺ A BASE STATE — one the history keeps when it drops the oldest: what an Apply left (`pub`), or the empty draft the
 * first edit started from (nothing drafted = what guests see). The history list's last row.
 */
export function isHubDraftBaseState(s: HubDraftState): boolean {
  return Boolean(s.pub) || !hubDraftHasChanges(s);
}

/** The draft with its greyed rows replaced — none = no `ahead` key at all (a draft with none reads as it always did). */
function withAhead(d: HubDraft, ahead: HubDraftState[] | undefined): HubDraft {
  const { ahead: _a, ...rest } = d;
  return ahead && ahead.length > 0 ? { ...rest, ahead } : (rest as HubDraft);
}

/**
 * ↺ The newest `limit` earlier states — keeping the published one (`isHubDraftBaseState`) at the bottom when it would
 * fall off, the step after it then said as "Earlier edits". `now` is the state the draft holds after these.
 */
export function keepRecentHubDraftHistory(history: HubDraftState[], limit: number, now?: HubDraftState): { history: HubDraftState[]; folded: boolean } {
  if (history.length <= limit) return { history, folded: false };
  if (limit >= 2 && isHubDraftBaseState(history[0]!)) {
    const tail = history.slice(-(limit - 1));
    if (tail.length > 0) tail[0] = { ...tail[0]!, said: HUB_DRAFT_FOLDED_SAID };
    else if (now) now.said = HUB_DRAFT_FOLDED_SAID;
    return { history: [history[0]!, ...tail], folded: true };
  }
  return { history: history.slice(-limit), folded: false };
}

/**
 * The draft exactly as it may be written: fitted to the budget, or REFUSED —
 * `HubDraftTooLargeError` when the current state alone is over it. The store's
 * one write door (`writeHubDraft`) calls this before it touches the row, so an
 * oversized draft is never sent to Postgres to be refused there.
 */
export function hubDraftForWrite(draft: HubDraft): HubDraft {
  const fitted = fitHubDraftHistory(draft);
  const bytes = hubDraftBytes(fitted);
  if (bytes > HUB_DRAFT_BYTE_BUDGET) throw new HubDraftTooLargeError(bytes);
  return fitted;
}

/** Why a draft write failed, as the one word the Maker reads back (`?draft_error=`). */
export function hubDraftSaveFailure(e: unknown): HubDraftSaveFailure {
  return e instanceof HubDraftTooLargeError ? 'too_large' : 'failed';
}

/**
 * Where a form's draft save that did NOT land sends the couple: the form's own
 * `return_to` (validated by `resolveReturnTo`, else `fallback`) with
 * `draft_error=<reason>` on it — read by the Maker toolbar (`launch/page.tsx` →
 * `HubDraftDock` → `HubDraftToolbar`), which puts it into words.
 */
export function hubDraftBounceHref(formData: FormData, fallback: string, reason: HubDraftSaveFailure): string {
  const to = resolveReturnTo(formData, fallback);
  return `${to}${to.includes('?') ? '&' : '?'}draft_error=${reason}`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   THE SHAPE
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * The `events` columns a draft may hold. See the file note for why only these.
 *
 * 🧩 MAKER PHASE 6 — THE MADE-ONCE GROUP joins, each because the host's preview
 * CAN show it (`app/[slug]/page.tsx` overlays the draft on the event row BEFORE
 * `loadMedia` and the reveal mount read it):
 *   · `landing_page_hero_image_url` — the ONE hero (`lib/event-hero.ts`). Pro to
 *     add or change (it is in `HUB_LOOK_EVENT_COLUMNS`); removing is free.
 *   · `std_reveal_template` — the reveal. "No reveal" is free; every opening is
 *     Pro (`revealTemplateWriteAllowed`, owner 2026-09-24 "all reveal is paid").
 *   · `monogram_custom_svg` + `monogram_studio_config` — the Logo, autosaved
 *     from the studio so a design is never lost by leaving (owner 2026-09-25,
 *     FINAL_PLAN_INPUTS 29). Letters, frame and ink are free.
 *   · `reveal_stages` — WHERE the reveal plays (owner 2026-09-25, "they can pick
 *     where the want to keep it"): Save the Date · Invitation · On the Day,
 *     sanitised by `sanitizeRevealStages`. Free to choose — the opening itself is
 *     the Pro part. The host's preview reads it off the overlaid event row.
 *   · `std_reveal_effects` — the reveal's FINE-TUNING from the Maker's Reveal
 *     page (owner 2026-09-25: *"pick a reveal and see the effects, fine tune it
 *     to your liking"*): butterflies, falling petals, the veil's and the petals'
 *     colours — `resolveRevealEffects`, the guest render's own parser. Changing
 *     any of them is Pro at Apply (`revealEffectsWriteAllowed`, the Save-the-Date
 *     studio's own rule); the film's `music` switch is not the Maker's and Apply
 *     keeps the live one (`hub-draft-actions.ts`).
 */
/**
 * The Colors panel's five columns — `updateSiteColors`, all of it — and the
 * THEME (owner 2026-09-28, "THE THEME PICKER MOVES INTO THE MAKER'S DETAILS"):
 * `invite_theme`, picked on the Maker's Details page (`maker-theme-picker.tsx`)
 * and drafted like every other Maker edit, with Undo. The host canvas re-wears
 * the look from the overlaid row whenever the draft holds any of these, so a
 * picked theme is seen on the canvas before Apply.
 *
 * ⚠ `invite_theme` HAS NO SESSION UPDATE GRANT (20271219583821: its only writer
 * goes through the admin client after the host check and the Pro re-check), so
 * Apply writes it on its own, through that same shape — never inside the
 * session `events` UPDATE, which would refuse the whole patch.
 */
export const HUB_DRAFT_LOOK_COLUMNS = [
  'site_bg_color',
  'site_button_color',
  'site_art_direction',
  'site_font_key',
  'site_magic_traveller',
  'invite_theme',
  // 🔘 LOOK › BUTTONS (owner 2026-10-04, "create them") — shape + fill as one
  // value (`lib/hub-buttons.ts`); the colour stays `site_button_color` above.
  'site_button_style',
  // 🔤 LOOK › ELEMENTS (owner 2026-10-08, round 5) — the Headings · Text · Labels & buttons fonts, ONE jsonb
  // (`lib/site-roles.ts`). The Names font stays `site_font_key`: one fact, one column.
  'site_roles',
  // 🎨 THE MOOD BOARD PALETTE A THEME PICK FILLS (owner 2026-10-05, "THE MOOD
  // BOARD PALETTE IS THE PRIORITY": *"If the mood board does not have a
  // palette, use our original theme and place it on the moodboard's
  // palette"*). Only ever a real theme's own colours (`sanitizeSeedPalette`),
  // only onto a board that is not the couple's (empty, or written by an
  // earlier pick — re-seedable): a board the couple painted is never
  // overwritten — not overlaid on the canvas, not counted, not applied
  // (`boardIsTheCouples`). It shares its theme's fate at Apply: a held Pro
  // theme holds its colours with it (`planHubDraftApply`).
  'role_palette',
] as const;

/**
 * The words the Maker edits: Text (special message · what to bring), Our story
 * + Our Love Story's moments (`love_story`, and `together_since`, which
 * `updateOurStory` dual-stores beside it), Dress code and Camera cues.
 */
export const HUB_DRAFT_WORDS_COLUMNS = [
  'special_message',
  'what_to_bring',
  'love_story',
  'together_since',
  'dress_code_config',
  'photo_moments_config',
] as const;

/**
 * 💎 TRY-THEN-PAY REACHES THE LAST THREE PRO TOOLS (owner 2026-09-29, verbatim:
 * *"yes to all 3, do the follow-up"* — DECISION_LOG "TRY-THEN-PAY REACHES THE
 * LAST THREE PRO TOOLS…"). Each used to save LIVE and send a couple without
 * Pro to the buy page; now each is drafted, drawn on the host's canvas and
 * named on the Apply sheet, and Apply writes it only with Event Pro:
 *
 *   · background music + the hero video (`updateSiteChrome`) —
 *     `site_bg_music_r2_key` · `site_bg_music_enabled` ·
 *     `landing_page_hero_video_r2_key`;
 *   · the couple's own gallery (`updateOurPhotos`) — `our_photos`;
 *   · the QR's look (`updateQrStyle`) — `style_preferences`, drafted as
 *     `{ qr }` ONLY: the blob's other keys (onboarding answers) are never
 *     drafted, never overlaid away and never written by Apply, which MERGES
 *     the drafted `qr` into the live blob (`hub-draft-actions.ts`).
 */
export const HUB_DRAFT_MEDIA_COLUMNS = [
  'site_bg_music_r2_key',
  'site_bg_music_enabled',
  'landing_page_hero_video_r2_key',
  'our_photos',
  'style_preferences',
] as const;

/** The gallery's size — `updateOurPhotos`' own cap. */
export const HUB_DRAFT_GALLERY_MAX = 24;

/**
 * ✍ THE NAMES TYPED IN THE MAKER (owner 2026-10-01, verbatim *"wait for
 * apply"* — DECISION_LOG "ELEVEN OWNER ANSWERS" #1). Typed on the hero
 * (tap-to-type, the `names` part) or in Details › Your event, each is a DRAFT
 * until Apply like every Maker edit. They join because the host's preview CAN
 * show them (`app/[slug]/page.tsx` overlays the whole drafted row before the
 * masthead reads `display_name`):
 *
 *   · `display_name` — the page's names: the hero, every print and every pass;
 *   · `bride_name` · `groom_name` — the two people's "First Last", drafted by
 *     Details' Names editor through `coupleNameColumns` (lib/typed-names.ts),
 *     the composition `updateEventMatchCriteria` writes live;
 *
 * 🗓 THE DATE IS NOT HERE (owner 2026-11-05, verbatim *"it shouldn't rely on
 * the hub."* — amends answer 7 for the date only). `event_date` ·
 * `event_date_precision` drive suppliers, booking clashes, Home, Papic and Live
 * Watch, so a pick saves to the event at once through its one live door
 * (`updateEventDate`). Off this list, a date an older draft still holds is
 * dropped by `sanitizeState` on every read — it is never laid over the preview,
 * counted by the bar or written by Apply — and a save that still carries one
 * is refused in words (`HUB_DRAFT_DATE_IS_LIVE_MESSAGE`).
 *
 * Never Pro. The names are also a fact other screens read — and those keep
 * reading the LIVE row until Apply, which is the point. The list stays narrow:
 * venues, the programme's times, the march and the people are NOT here (each
 * has its own writer and its own rule).
 *
 * 🔤 …and (2026-10-01, "in event hub maker will only take effect when pressed
 * apply") the NAME STYLE — Full · Middle initial · Surname first — picked in the
 * names' Wording ▾ or Details' Name style ▾:
 *
 *   · `print_details` — the event's settings JSON (`lib/print-pieces.ts`), but
 *     the draft holds at most TWO KEYS of it: `{ name_style, pass_design }` (the
 *     ticket style, since 2026-10-05 — owner Q7 2026-10-02). The blob's other
 *     keys (the opening line, the menu, the poster photo) are the prints' own
 *     and are never drafted, never overlaid away and never written by Apply,
 *     which MERGES the drafted keys into the blob as it stands at write time
 *     (`hub-draft-actions.ts`) — the same posture as `style_preferences`
 *     drafted as `{ qr }` only.
 */
export const HUB_DRAFT_FACT_COLUMNS = [
  'display_name',
  'bride_name',
  'groom_name',
  'print_details',
] as const;

/** 🗓 What a save that still carries a date hears (owner 2026-11-05) — an old screen; the date saves on its own now. */
export const HUB_DRAFT_DATE_IS_LIVE_MESSAGE = 'Your date now saves on its own, straight to your event. Reload this page and pick it again.';

/**
 * ⏳ "DRAFT 1-3" (owner 2026-10-08, verbatim *"draft 1-3"*): three settings the Maker used to save
 * LIVE now wait for ✓ Apply like every other Maker edit —
 *
 *   · `pabuya_message` — E-Gifts' thank-you words (`savePabuyaMessage`, the E-Gifts page's own
 *     column; the Maker's two doors — E-Gifts and Prints › Finer Details — post into the draft);
 *   · `guest_list_edit_deadline` — RSVP's Reply by (`updatePaxSettings`; only the date drafts — its
 *     pricing view, posted beside it, stays live: it is not this ruling's field);
 *   · the opening line — `print_details.opening_line`, drafted as ONE key of that blob beside the
 *     name and ticket styles (`HUB_DRAFT_OPENING_LINE_KEY`), merged by Apply like them.
 *
 * Never Pro. The Event Hub address (the slug) stays LIVE (owner, item 4). E-Gifts' ways to give are
 * rows of `event_egift_methods`, not an `events` column — the draft holds only `events` columns and
 * section rows, so they are NOT drafted here (reported; that is a shape change, not a column).
 */
export const HUB_DRAFT_SETTINGS_COLUMNS = ['pabuya_message', 'guest_list_edit_deadline'] as const;

/** The opening line's key of `print_details` a draft may hold (owner 2026-10-08, "draft 1-3"). */
export const HUB_DRAFT_OPENING_LINE_KEY = 'opening_line';
/** `parsePrintDetails`' own cap for the opening line. */
export const HUB_DRAFT_OPENING_LINE_MAX = 240;
/**
 * `cleanPabuyaMessage`'s own cap for the thank-you words (`PABUYA_MESSAGE_MAX`, the column's
 * `events_pabuya_message_chk`) — the NUMBER, never an import of `lib/pabuya-message`.
 *
 * ⚖ Budget (507 KB, never raised): this file is in the Maker's FIRST LOAD (the toolbar and the shell
 * read it). Importing the cap from `lib/pabuya-message` moved that whole module — the five
 * starting-point templates, ~0.5 KB gzipped — out of the lazy thank-you editor's chunk and into the
 * first load: 506.9 → 507.4 KB, CI red on "draft 1-3". `draft-1-3-waits-for-apply.test.ts` holds the
 * two numbers equal and this file free of that import.
 */
export const HUB_DRAFT_PABUYA_MESSAGE_MAX = 600;

/**
 * 📍 THE VENUES TYPED IN THE MAKER (owner 2026-10-01, DECISION_LOG "THE MAKER'S
 * VENUES GET A REAL PIN AND A PICKED CITY" + "NOTHING TAKES EFFECT UNTIL
 * APPLY"; design approved 2026-10-04): Details › Venues' "Enter your own" —
 * each venue's typed name, street address and map pin, and the ONE city or
 * area per event (the reception's, a closed pick from the onboarding list —
 * `hubDraftAction` refuses a name that is not on it). The columns
 * `saveAllStdContent` wrote live until now, plus the ceremony's own pin
 * (20271263730696). The reception's pin IS `venue_latitude/longitude`, the
 * event's distance + coverage anchor, so Apply refreshes it. Never Pro.
 */
export const HUB_DRAFT_VENUE_COLUMNS = [
  'std_film_ceremony_name',
  'ceremony_venue_address',
  'ceremony_venue_latitude',
  'ceremony_venue_longitude',
  'std_film_venue_name',
  'venue_address',
  'venue_latitude',
  'venue_longitude',
  'std_film_venue_city',
] as const;

/**
 * 🕒 THE CEREMONY TIME, typed under the Date (owner 2026-10-04, "YES TO ALL").
 * NOT an `events` column: it is the Ceremony schedule block's start, `HH:MM` on
 * the venue's wall clock — the very block the invitation prints
 * (`ceremonyBlock` · `blockTime`, lib/print-pieces.ts). Apply creates that block
 * on the event's day if there is none, else moves its time
 * (`placeCeremonyBlock`, lib/ceremony-time.server.ts); the live value is read
 * from the block (`readHubLiveState`). It never reaches an `events` UPDATE.
 */
export const HUB_DRAFT_CEREMONY_TIME = 'ceremony_time' as const;

/**
 * 🗂 THE ONBOARDING'S LAST ANSWERS (owner 2026-10-02, DECISION_LOG "EVERY ANSWER
 * ABOUT AN EVENT LIVES IN EVENT DETAILS ("YOUR INFO") — ONE HOME, MAPPED"):
 * Photos from guests · Gifts · Do you want a logo? · Event photo — each its
 * own boolean column (`lib/event-answers.ts`), changed in Your info and, like
 * every Maker edit, a DRAFT until Apply. Never Pro: an answer is not a look.
 * Apply writes them through the session UPDATE (each column holds an UPDATE
 * grant for `authenticated`, migration 20271260666366), and turning Papic ON
 * arms its free grants there (`hub-draft-actions.ts`).
 */
export const HUB_DRAFT_ANSWER_COLUMNS = ['papic_on', 'gifts_on', 'logo_wanted', 'cover_photo_wanted', 'qr_shown'] as const;
/* 🔳 `qr_shown` — Info › Your Event Hub › QR on/off (owner 2026-10-07, "THE
   MISSING FIELDS ARE APPROVED"; migration 20271265788160): false hides the event
   QR from the prints and the guest page; NULL/true = shown. A yes or a no, like
   the answers above, drafted and never Pro. */

/**
 * 🎨 ONE MAIN COLOUR, EDITED ON ITS OWN (owner 2026-10-06/07, Studio › Look ›
 * Colours — "one palette, not a copy"). NOT an `events` column: the drafted
 * slots of the Mood Board's five main colours (`lib/main-colours.ts`), laid INTO
 * `role_palette.reception` by the host's canvas (`overlayHubDraftEvent`) and by
 * Apply, every other key of the board kept. Never Pro (a colour is free).
 */
export const HUB_DRAFT_MAIN_COLOURS = 'main_colours' as const;

/** The name-style key of `print_details` a draft may hold (the ticket style is `HUB_DRAFT_PASS_DESIGN_KEY`). */
export const HUB_DRAFT_PRINT_DETAILS_KEY = 'name_style';
/**
 * 🎫 …and the guest's TICKET STYLE (owner 2026-10-02 Q7, *"the pass look waits
 * for Apply"*; built 2026-10-05 with the Maker's three zones): Classic · Ticket ·
 * Photo poster, picked in the Guest's ticket scene (or Prints). The draft holds
 * it beside the name style — `{ name_style?, pass_design? }` — and Apply merges
 * only the keys it holds into the blob as it stands at write time.
 */
export const HUB_DRAFT_PASS_DESIGN_KEY = 'pass_design';

/**
 * Apply counts a fact ONCE however many columns carry it (the prototype, frame
 * B: *"Apply counts it once"*) — the names are three columns, the date two.
 */
export const HUB_DRAFT_FACT_GROUP: Readonly<
  Record<(typeof HUB_DRAFT_FACT_COLUMNS)[number] | (typeof HUB_DRAFT_VENUE_COLUMNS)[number] | typeof HUB_DRAFT_CEREMONY_TIME, HubDraftFact>
> = {
  display_name: 'names',
  bride_name: 'names',
  groom_name: 'names',
  print_details: 'name-style',
  // 📍 The venues are ONE change however many of their nine columns moved.
  // ⚖ WRITTEN OUT, never computed from `HUB_DRAFT_VENUE_COLUMNS` (the type above refuses a missing or
  // an extra column): this file is in the Maker's FIRST LOAD, and a computed spread is a statement the
  // minifier must keep — it shipped the nine column names and an `Object.fromEntries` call to every
  // Maker open for a table no client reads (507 KB, never raised).
  std_film_ceremony_name: 'venues',
  ceremony_venue_address: 'venues',
  ceremony_venue_latitude: 'venues',
  ceremony_venue_longitude: 'venues',
  std_film_venue_name: 'venues',
  venue_address: 'venues',
  venue_latitude: 'venues',
  venue_longitude: 'venues',
  std_film_venue_city: 'venues',
  ceremony_time: 'ceremony-time',
};

/** The typed facts a draft counts once each: the names, the name style (and, in the same blob, the ticket style), the venues, the ceremony time. (Never the date — it is not drafted, owner 2026-11-05.) */
export type HubDraftFact = 'names' | 'name-style' | 'venues' | 'ceremony-time';

/** The draft's `events` keys that ARE `events` columns — what a live read selects. */
export const HUB_DRAFT_EVENT_READ_COLUMNS = [
  'rsvp_backdrop',
  'landing_page_hero_image_url',
  'std_reveal_template',
  'monogram_custom_svg',
  'monogram_studio_config',
  // ⚙ WHAT DO YOU WANT TO ASK YOUR GUESTS? (owner 2026-09-25) — which of the
  // RSVP form's own questions this couple still asks. A fact about the day,
  // never Pro (HUB_WORDS_EVENT_COLUMNS) — see lib/rsvp-ask.ts for the shape.
  'rsvp_ask_config',
  'reveal_stages',
  'std_reveal_effects',
  // 🎞 THE FILM HANDED BACK TO THE THEME (owner, live walk 2026-10-05: "Same as
  // theme", a tap on the Theme step, into the draft). The draft holds ONE value
  // for it — `null`, the film following the theme (`stdFilmBackground`); a
  // background of the film's own is picked in the Save the Date studio, live.
  'std_background',
  // 🎨 THE COLOURS AND FACE (the Maker's Colors panel · `updateSiteColors`).
  // Painted by `app/[slug]/layout.tsx`, which cannot see `?editor=1` — so the
  // host canvas re-wears the look from the OVERLAID row inside the page
  // (`HostDraftLook`, `app/[slug]/page.tsx`). The background colour is free;
  // the other four are Pro (`HUB_LOOK_EVENT_COLUMNS`), tried here, paid at Apply.
  ...HUB_DRAFT_LOOK_COLUMNS,
  // ✍ THE COUPLE'S WORDS (`HUB_WORDS_EVENT_COLUMNS` — never gated, except the
  // Love Story's moment cap, which Apply re-asks). The guest page reads every
  // one of them from the event row the host canvas already overlays.
  ...HUB_DRAFT_WORDS_COLUMNS,
  // 💎 THE LAST THREE PRO TOOLS, TRIED FREE (owner 2026-09-29: "yes to all 3").
  ...HUB_DRAFT_MEDIA_COLUMNS,
  // ✍ THE NAMES AND THE DATE TYPED IN THE MAKER (owner 2026-10-01: "wait for apply").
  ...HUB_DRAFT_FACT_COLUMNS,
  // 🗂 THE ONBOARDING'S LAST ANSWERS, CHANGED IN YOUR INFO (owner 2026-10-02).
  ...HUB_DRAFT_ANSWER_COLUMNS,
  // 📍 THE VENUES TYPED IN THE MAKER (owner 2026-10-04).
  ...HUB_DRAFT_VENUE_COLUMNS,
  // ⏳ "DRAFT 1-3" (owner 2026-10-08) — the thank-you words (its SELECT grant is 20271230123132).
  'pabuya_message',
  /* 🏷 THE ENTOURAGE'S SECTION HEADINGS, NAMED IN THE WEDDING MARCH'S EDIT (owner 2026-10-19, *"Immediate Family change it
     to VIP"*): `events.role_names`, drafted as its SECTION keys only (`sanitizeDraftedSectionWords`) — a role's word is the
     Guest list's, live, and is never drafted, overlaid away or written here. SELECT is granted to `authenticated`
     (20271253896753); UPDATE is not, so Apply writes it through the column's one writer (`writeRoleNames`, admin). */
  'role_names',
] as const;

/** Every key the draft's `events` may hold: the columns, and 🕒 the ceremony time (owner 2026-10-04). */
/* ⏳ Reply by is drafted (owner 2026-10-08) but NOT in the session-client live read above: its only
   readers and its writer use the admin client, and one refused column would fail the whole read.
   `readHubLiveState` reads it on its own through the admin client (N3, 29 Nov), and Apply writes it
   through the admin client (`hub-draft-actions.ts`). */
export const HUB_DRAFT_EVENT_COLUMNS = [...HUB_DRAFT_EVENT_READ_COLUMNS, HUB_DRAFT_CEREMONY_TIME, HUB_DRAFT_MAIN_COLOURS, 'guest_list_edit_deadline'] as const;

/** The largest logo a draft accepts — `saveStudioAction`'s own cap. */
export const HUB_DRAFT_LOGO_MAX_BYTES = 400_000;
export type HubDraftEventColumn = (typeof HUB_DRAFT_EVENT_COLUMNS)[number];

export function isHubDraftEventColumn(v: unknown): v is HubDraftEventColumn {
  return typeof v === 'string' && (HUB_DRAFT_EVENT_COLUMNS as readonly string[]).includes(v);
}

export const HUB_SECTION_MODES = ['auto', 'shown', 'hidden'] as const;
export type HubSectionMode = (typeof HUB_SECTION_MODES)[number];

export type HubDraftEvents = Partial<Record<HubDraftEventColumn, unknown>>;

export type HubDraftWidget = {
  mode?: HubSectionMode;
  /** The eye (`toggleWidgetVisibility`). Never Pro — show and hide are the page we write. */
  is_visible?: boolean;
  display_order?: number;
  /** The section's whole canvas, or `null` to take it off. */
  canvas?: HubSectionCanvas | null;
  /**
   * HERO ROW ONLY — the Main background (Maker Phase 10), or `null` to go back
   * to the theme's own. Replaced whole, like the canvas. Dropped on any other
   * section: the page has one Main background, and a second home for it would
   * be a second source of truth.
   */
  main?: HubMainGround | null;
  /**
   * 🎵 HERO ROW ONLY — the guest's music button design (owner 2026-10-08, round 5), kept at `config_json.music`
   * beside the Main background (`lib/hub-music-button.ts`). `null` = the default (moving bars): the key is taken
   * off. Free — a shape is not a Pro look.
   */
  music?: HubMusic | null;
  /**
   * ↕ This section's place on each stage (owner 2026-09-27, "EVERY SCENE DRAGS
   * WITHIN ITS STAGE"), kept at `config_json.stage_order` (`lib/stage-scenes.ts`).
   * Merged stage by stage; `null` for a stage = back to the stage's default.
   * Never Pro — arranging is the page we write.
   */
  stage_order?: Partial<Record<LifecyclePhase, number | null>>;
  /**
   * 👁 Shown or hidden on EACH stage (owner 2026-10-10, "WHAT GUESTS SEE"), kept
   * at `config_json.stage_show` (`lib/stage-scenes.ts`): `false` hides the
   * section on that stage, `true` shows it there — over the event-wide eye, and
   * on a stage that would not draw it by default. Merged stage by stage; `null`
   * for a stage = back to our pick. What it decides: `lib/what-guests-see.ts`.
   */
  stage_show?: Partial<Record<LifecyclePhase, boolean | null>>;
  /**
   * 👁 HERO ROW ONLY — the per-stage choices of the parts that are not scenes (E-Gifts, the Entourage, the reply card,
   * the seat, the Digital pass, Announcements, Live, the Camera, Photos of you), kept at `config_json.part_show`
   * (`lib/stage-scenes.ts`). Merged part by part and stage by stage; `null` = back to our pick. Free — these are
   * parts of the page we write. Dropped on any other section.
   */
  part_show?: PartShow;
  /**
   * 🎞 `our_photos` ROW ONLY — what leads the Save the Date, Film or Photos
   * (same ruling), kept at `config_json.std_lead`; `null` = back to the
   * default. Dropped on any other section: one home for one choice. Never Pro.
   */
  std_lead?: StdLead | null;
  /**
   * ✍ `our_photos` ROW ONLY — the Photos scene's own heading (owner 2026-10-15, "Add a heading field"), kept at
   * `config_json.photos_heading` (`lib/photos-heading.ts`); `null` = no heading, today's scene. Dropped on any other
   * section. Words, never Pro.
   */
  photos_heading?: string | null;
  /**
   * ✍ A SCENE OF THEIR OWN — its heading and words (`config_json.custom`),
   * `custom_*` rows ONLY. Drafted from the Maker when the scene has nothing in
   * it live (owner 2026-09-29, "yes to all 3": an empty scene of their own takes
   * new words into the draft instead of a live save that demands Pro). Starting
   * to fill an EMPTY scene is Pro at Apply (`customSectionWriteAllowed`'s own
   * line); editing words a scene already has is free.
   */
  custom?: CustomSectionContent | null;
  /**
   * 🏛 `venue_map` ROW ONLY — each venue card's source and photo
   * (`config_json.venue`, lib/event-venues.ts `VenueChoice`), drafted with the
   * venues' words and pins (owner 2026-10-04). Merged slot by slot. Apply
   * re-reads it through `readVenueChoices` (this event's own photos only).
   * ⛪ A card's `drawing: true` ("Our drawing ◆", owner 2026-10-16) is the one
   * Pro key in the bag: turning it ON is held at Apply for a couple without
   * Event Pro (`venueBagNewDrawings`); the rest of the bag still goes live.
   */
  venue?: HubDraftVenueChoices;
  /**
   * 🗑 A SCENE OF THEIR OWN, DELETED IN THE DRAFT — `custom_*` rows ONLY (owner
   * 2026-10-07, *"remove for good"*: in the Maker the delete waits for Apply).
   * The canvas and the navigator stop drawing it at once (`overlayHubDraftWidgets`
   * drops the row); its slot stays taken — the live row is still there — until
   * Apply deletes it through `deleteOwnScene`; Undo brings it back. Never Pro.
   */
  removed?: true;
};

/** The Venue scene's per-card choices as the draft holds them (shape only — the event is checked at Apply). */
export type HubDraftVenueChoice = { source?: 'supplier' | 'own'; supplierPhoto?: string | null; ownPhoto?: string | null; drawing?: true };
export type HubDraftVenueChoices = Partial<Record<'ceremony' | 'reception', HubDraftVenueChoice>>;

/** A stored or posted `config_json.venue` bag → its shape, refs `r2://` only (the event is checked at Apply). */
export function draftVenueChoices(raw: unknown): HubDraftVenueChoices {
  const out: HubDraftVenueChoices = {};
  if (!isPlainObject(raw)) return out;
  const ref = (v: unknown) => (typeof v === 'string' && v.startsWith('r2://') && v.length <= 512 && !v.includes('..') ? v : undefined);
  for (const key of ['ceremony', 'reception'] as const) {
    const r = raw[key];
    if (!isPlainObject(r)) continue;
    const c: HubDraftVenueChoice = {};
    if (r.source === 'supplier' || r.source === 'own') c.source = r.source;
    if (r.supplierPhoto === null || ref(r.supplierPhoto)) c.supplierPhoto = (r.supplierPhoto as string | null);
    if (r.ownPhoto === null || ref(r.ownPhoto)) c.ownPhoto = (r.ownPhoto as string | null);
    if (r.drawing === true) c.drawing = true;
    if (Object.keys(c).length) out[key] = c;
  }
  return out;
}

/**
 * ⛪ THE ONE PRO KEY IN A VENUE BAG (owner 2026-10-16, "A VENUE CARD'S PICTURE IS
 * THE COUPLE'S CHOICE"): the cards whose "Our drawing ◆" the next bag turns ON
 * where the live bag does not have it. Event Pro — tried in the draft, held
 * at Apply for a couple without it, and named on the Apply sheet. Turning a
 * drawing OFF (back to the photo, or None) is never Pro.
 */
export function venueBagNewDrawings(live: HubDraftVenueChoices, next: HubDraftVenueChoices): Array<'ceremony' | 'reception'> {
  return (['ceremony', 'reception'] as const).filter((k) => next[k]?.drawing === true && live[k]?.drawing !== true);
}

/** The bag with every NEW drawing taken off again — what goes live without Pro (photo and source edits kept). */
export function venueBagFreePart(live: HubDraftVenueChoices, next: HubDraftVenueChoices): HubDraftVenueChoices {
  const out: HubDraftVenueChoices = { ...next };
  for (const k of venueBagNewDrawings(live, next)) {
    const { drawing: _drawing, ...rest } = next[k]!;
    void _drawing;
    if (Object.keys(rest).length) out[k] = rest;
    else delete out[k];
  }
  return out;
}

export type HubDraftState = {
  events: HubDraftEvents;
  widgets: Partial<Record<WidgetType, HubDraftWidget>>;
  /**
   * 📖 POST EVENT'S SCENES (owner 2026-09-25 "POST EVENT IS MANY SMALL SCENES",
   * 2026-09-29 "EVERY STYLE OF EVERY SCENE SHIPS") — a drafted copy of the
   * story's own keys on `event_editorial.draft_json` (`sections`,
   * `sectionOrder`, `sceneLooks`), each present only when the couple changed
   * it in the Maker. Not a second source: Apply writes them back into the
   * story's row (`lib/post-event-draft.ts`). Absent = nothing drafted.
   */
  editorial?: PostEventDraft;
  /**
   * 🎨 THE FIVE FIXED PARTS' STYLE PICKS (owner 2026-09-29, "EVERY SCENE … AT
   * LEAST THREE PREMADE STYLES") — the entourage, Find your seat, each guest's
   * own photos, the announcements and the live hub have no section row, so
   * their pick is drafted here and Apply writes it into
   * `events.style_preferences.scene_styles` (`lib/fixed-scene-styles.ts`).
   * `null` = back to the default. Never Pro. Absent = nothing drafted.
   */
  fixedStyles?: FixedSceneStylesDraft;
  /**
   * 🚶 THE WEDDING MARCH'S MOVES (owner 2026-10-06, *"Wait for apply"*) — one
   * entry per drop, each the shipped march steps that drop makes, oldest first
   * (`lib/march-draft.ts`). The Maker draws the live march with them laid on
   * (`replayMarch`); Apply replays them through the shipped actions. Never Pro.
   * Absent = nothing drafted.
   */
  march?: MarchStep[][];
  /**
   * 💎 A CUSTOM ADDRESS TRIED IN THE MAKER (owner 2026-10-22, "Event Pro, part by part"): the couple's own
   * setnayan.com/… typed under "Pick your own ◆", held here — never saved on the Details page itself. Apply renames the
   * event to it (`renameEventSlug`, the shipped rename: conflict checks, the old link forwarding) when the event holds
   * the Custom address part; until then guests use the address they have. Absent = nothing drafted.
   */
  address?: string;
  /**
   * 👥 WHO MADE THE STEP THAT LEFT THIS STATE (owner 2026-10-18, rulings A + B — `lib/hub-draft-authors.ts`): the
   * account id of the host whose save produced it, set by the one door (`updateHubDraft` → `mergeHubDraft(…, by)`).
   * Each Undo state keeps its own, so the draft knows who made every step it can still take back. Absent = not known
   * (a step from before this record, or a writer with no session). Never part of what Apply writes, nor of the stamp.
   */
  by?: string;
  /**
   * ↺ HISTORY (owner 2026-11-09 "↺ BECOMES A HISTORY LIST", 2026-11-10 "ALL YES") — `lib/hub-draft-history.ts`.
   * `at`: when the save that left this state was made (ISO). Absent = not known (a state from before this record): its
   * row shows no time. `said`: the step's words when the state itself says them ("Earlier edits" for steps folded
   * together when the oldest were dropped); absent = read off the two states. `pub`: this state is what an Apply left —
   * what guests see — and when (ISO): the "Published <time>" row. Like `by`, never part of what Apply writes, nor of
   * the stamp.
   */
  at?: string;
  said?: string;
  pub?: string;
};

export type HubDraft = HubDraftState & {
  v: 1;
  /** Earlier states, newest LAST. Undo pops. */
  history: HubDraftState[];
  /**
   * ↺ THE STEPPED-PAST STATES (the greyed rows, owner 2026-11-10 "stepped-past history rows stay greyed until the next
   * edit"): what a step back left ahead of the state the draft holds now, NEAREST FIRST. A tap on one goes forward again
   * (redo); the next edit drops them all (`mergeHubDraft`). Absent = none.
   */
  ahead?: HubDraftState[];
};

export function emptyHubDraft(): HubDraft {
  return { v: 1, events: {}, widgets: {}, history: [] };
}

/* ═══════════════════════════════════════════════════════════════════════════
   SANITISING — every read and every write goes through here
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * One draft value for one column, through the SAME parser that column's live
 * writer uses. `undefined` = unusable, drop the key. `null` = clear the column.
 */
export function sanitizeHubDraftEventValue(
  column: HubDraftEventColumn,
  raw: unknown,
): unknown | undefined {
  // A page is never nameless, and a ceremony time is moved, never erased, from here.
  // 🎨 …and the Mood Board palette is only ever FILLED from here, never cleared.
  if (raw === null)
    return column === 'display_name' || column === 'ceremony_time' || column === 'role_palette' || column === 'main_colours' || column === 'role_names'
      ? undefined
      : null;
  switch (column) {
    // 🏷 The section headings only — never a role's word, never the whole column cleared.
    case 'role_names':
      return sanitizeDraftedSectionWords(raw);
    case 'rsvp_backdrop':
      return parseRsvpBackdropConfig(raw) ?? undefined;
    case 'landing_page_hero_image_url': {
      // `uploadHeroPhoto`'s own rule (an `r2://` ref) AND the guest render's
      // (`siteMediaServeRef`: the one public bucket) — a private ref never lands.
      if (typeof raw !== 'string' || !raw.startsWith('r2://')) return undefined;
      return siteMediaServeRef(raw) === raw ? raw : undefined;
    }
    case 'std_reveal_template':
      return raw === REVEAL_NONE || (typeof raw === 'string' && (REVEAL_TEMPLATE_IDS as readonly string[]).includes(raw))
        ? raw
        : undefined;
    case 'monogram_custom_svg':
      if (typeof raw !== 'string' || raw.length > HUB_DRAFT_LOGO_MAX_BYTES) return undefined;
      return sanitizeStudioSvg(raw) ?? undefined;
    case 'monogram_studio_config':
      return sanitizeStudioConfig(raw) ?? undefined;
    case 'reveal_stages':
      return sanitizeRevealStages(raw);
    case 'std_reveal_effects':
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? resolveRevealEffects(raw) : undefined;
    // 🎞 Only "Same as theme" is ever drafted — `null`, handled above, or the
    // follow object that keeps the couple's Readability (`stdFollowTheme`).
    case 'std_background':
      return sanitizeStdFollowTheme(raw) ?? undefined;
    // 🎨 `updateSiteColors`' own parses — a malformed value is dropped, never repaired.
    case 'site_bg_color': {
      // 🌈 Plain hex OR an encoded ombré (`lib/ombre.ts`) — the ONE reader of
      // the column's two shapes, so the draft holds exactly what the live
      // writer would have written.
      const bg = parseSiteBackground(raw);
      return bg ? encodeSiteBackground(bg) : undefined;
    }
    case 'site_button_color':
      return typeof raw === 'string' && HEX6.test(raw.trim()) ? raw.trim().toLowerCase() : undefined;
    case 'site_art_direction':
      return raw === 'candlelight' || raw === 'daylight' ? raw : undefined;
    case 'site_font_key':
      return sanitizeHubFontKey(raw) ?? undefined;
    case 'site_magic_traveller':
      return sanitizeMagicTraveller(raw) ?? undefined;
    // 🔘 Look › Buttons — a known '<shape>-<fill>', or back to the theme's.
    case 'site_button_style':
      return sanitizeHubButtonStyle(raw);
    // 🔤 Look › Elements — three roles, a real font key each; an empty value is not held (handing every font back is
    // `null`, taken above).
    case 'site_roles':
      return sanitizeSiteRoles(raw) ?? undefined;
    // 🎨 A theme's own colours as the board's main colours — nothing else.
    case 'role_palette':
      // …or a board the couple PAINTED (the Mood Board's own sanitizer — step 4c, 2026-10-07).
      return sanitizeSeedPalette(raw) ?? sanitizePaintedPalette(raw);
    // 🎨 One (or more) of the five main colours, by slot — `#RRGGBB` each.
    case 'main_colours':
      return sanitizeMainColourDraft(raw);
    // 🎨 The theme — only a live id of a SHIPPED theme (`setInviteTheme`'s old
    // rule: `isInviteThemeId` + `ready`). A retired alias is never written.
    case 'invite_theme':
      return isInviteThemeId(raw) && INVITE_THEMES[raw].ready ? raw : undefined;
    // ✍ Words: the writers' own caps (trimmed; '' is "clear" → null).
    case 'special_message':
    case 'what_to_bring':
      return draftText(raw, HUB_DRAFT_TEXT_MAX);
    // ⏳ "Draft 1-3" (owner 2026-10-08): `cleanPabuyaMessage`'s cap; a real day for Reply by (null = the default).
    case 'pabuya_message':
      return draftText(raw, HUB_DRAFT_PABUYA_MESSAGE_MAX);
    case 'guest_list_edit_deadline':
      return isCalendarDay(raw) ? raw : undefined;
    case 'together_since':
      return draftText(raw, 120);
    case 'love_story':
      return sanitizeDraftLoveStory(raw);
    case 'dress_code_config':
    case 'photo_moments_config':
      // The guest render parses both through its own readers; the draft only
      // holds them to a plain object of a sane size (the live writer is the
      // one the host could already call with the same shape).
      return isPlainObject(raw) && JSON.stringify(raw).length <= HUB_DRAFT_CONFIG_MAX_CHARS ? raw : undefined;
    // 💎 The last three Pro tools — each through its live writer's own rule.
    case 'site_bg_music_r2_key':
    case 'landing_page_hero_video_r2_key': {
      // An `r2://` ref in the ONE public bucket (`siteMediaServeRef`) — which
      // event's folder it sits in is asked at Apply, where the event is known.
      if (typeof raw !== 'string' || !raw.startsWith('r2://')) return undefined;
      return siteMediaServeRef(raw) === raw ? raw : undefined;
    }
    case 'site_bg_music_enabled':
      return typeof raw === 'boolean' ? raw : undefined;
    case 'our_photos': {
      if (!Array.isArray(raw)) return undefined;
      const refs = raw.filter((r): r is string => typeof r === 'string' && r.startsWith('r2://') && siteMediaServeRef(r) === r);
      return [...new Set(refs)].slice(0, HUB_DRAFT_GALLERY_MAX);
    }
    case 'style_preferences': {
      // ONLY the QR's look, the blocks' looks and the accents — never another key of the blob. Each is kept only
      // when the save carries it, so one pick never resets another (`mergeHubDraft` merges them key by key).
      // 📷 No camera look any more (owner 2026-10-24: ONE camera, its Pro dress decided by the Logo & QR part —
      // `lib/camera-dress.ts`): a `camera_look` a save carries is dropped here, so it never reaches a draft.
      if (!isPlainObject(raw)) return undefined;
      const out: Record<string, unknown> = {};
      if (QR_STYLE_PREF_KEY in raw) out[QR_STYLE_PREF_KEY] = sanitizeQrStyle(raw[QR_STYLE_PREF_KEY]);
      // 🧱 The fixed blocks' looks (`lib/block-looks.ts`) are CARRIED: `readBlockLooks` is their one strict reader.
      if (isPlainObject(raw.block_looks)) out.block_looks = raw.block_looks;
      // 🕯 Each scene's Accent pick (owner 2026-10-16, `lib/art-kits.ts`) — known scenes and their own choices only.
      if (isPlainObject(raw[SCENE_ACCENTS_PREF_KEY])) out[SCENE_ACCENTS_PREF_KEY] = sanitizeSceneAccents(raw[SCENE_ACCENTS_PREF_KEY]);
      return Object.keys(out).length > 0 ? out : undefined;
    }
    // 🗂 An answer is a yes or a no (null = back to "not asked"); anything else is dropped.
    case 'papic_on':
    case 'gifts_on':
    case 'logo_wanted':
    case 'cover_photo_wanted':
    case 'qr_shown':
      return typeof raw === 'boolean' ? raw : undefined;
    // ⚙ WHAT DO YOU WANT TO ASK YOUR GUESTS? — through the SAME sanitizer the
    // guest render and `submitRsvp` read: unknown keys and non-boolean values
    // are dropped rather than repaired, exactly like every config above.
    case 'rsvp_ask_config':
      return isPlainObject(raw) ? sanitizeRsvpAskConfig(raw) : undefined;
    // ✍ The names and the date — through the writers' own rules
    // (`lib/typed-names.ts`; `updateEventDate`'s YYYY-MM-DD and its three
    // precisions). Whether a date may be WRITTEN (past, a booked supplier) is
    // Apply's question, asked against live — never dropped here, so a draft
    // that ages past its date is said at Apply, not silently lost.
    // 📍 The venues — `saveAllStdContent`'s own bounds (trimmed; '' clears).
    case 'std_film_ceremony_name':
    case 'std_film_venue_name':
      return draftText(raw, 160);
    case 'ceremony_venue_address':
    case 'venue_address':
      return draftText(raw, 300);
    case 'std_film_venue_city':
      return draftText(raw, 80);
    case 'ceremony_venue_latitude':
    case 'venue_latitude':
      return draftCoord(raw, 90);
    case 'ceremony_venue_longitude':
    case 'venue_longitude':
      return draftCoord(raw, 180);
    // 🕒 A wall-clock HH:MM; there is no "clear" (null was dropped above).
    case 'ceremony_time':
      return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : undefined;
    case 'display_name':
      return cleanDisplayName(raw) ?? undefined;
    case 'bride_name':
    case 'groom_name':
      return cleanPersonName(raw);
    // 🔤 The Name style — ONLY that key of `print_details`, and only one of the
    // three styles (`NAME_STYLES`); anything else is dropped, never repaired.
    case 'print_details': {
      if (!isPlainObject(raw)) return undefined;
      const style = raw[HUB_DRAFT_PRINT_DETAILS_KEY];
      const pass = raw[HUB_DRAFT_PASS_DESIGN_KEY];
      const out: Record<string, string | ParentNames | null> = {};
      if (typeof style === 'string' && (NAME_STYLES as readonly string[]).includes(style)) out[HUB_DRAFT_PRINT_DETAILS_KEY] = style;
      // ⏳ The opening line (owner 2026-10-08, "draft 1-3") — `parsePrintDetails`' own cleaning; empty = none.
      if (HUB_DRAFT_OPENING_LINE_KEY in raw) {
        const line = raw[HUB_DRAFT_OPENING_LINE_KEY];
        if (line === null) out[HUB_DRAFT_OPENING_LINE_KEY] = null;
        else if (typeof line === 'string') out[HUB_DRAFT_OPENING_LINE_KEY] = line.replace(/\s+/g, ' ').trim().slice(0, HUB_DRAFT_OPENING_LINE_MAX) || null;
      }
      // 🎫 The ticket style — one of the three looks, else dropped (never repaired).
      if (typeof pass === 'string' && (PASS_CARD_DESIGNS as readonly string[]).includes(pass)) out[HUB_DRAFT_PASS_DESIGN_KEY] = pass;
      // 👪 The parents' names, cleaned as they are read; no name left = none.
      if (PARENT_NAMES_KEY in raw) out[PARENT_NAMES_KEY] = storedParentNamesOf(raw);
      return Object.keys(out).length > 0 ? out : undefined;
    }
  }
}

/** A map coordinate within ±`max`, to the column's 7 decimals. */
function draftCoord(raw: unknown, max: number): number | undefined {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 1e7) / 1e7 : undefined;
}

/** A real day written YYYY-MM-DD (never "2027-02-30"). */
function isCalendarDay(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

/** `updateSpecialMessage` / `updateWhatToBring` cap each at 600 characters. */
export const HUB_DRAFT_TEXT_MAX = 600;

/** The largest words blob (dress code, camera cues, the Love Story) a draft holds. */
export const HUB_DRAFT_CONFIG_MAX_CHARS = 200_000;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function draftText(raw: unknown, max: number): string | null | undefined {
  if (typeof raw !== 'string') return undefined;
  const t = raw.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

/**
 * `events.love_story` for the draft: a plain object, its moments (when it has
 * them) each through `readMoment` — the fence every guest read already passes
 * (public-bucket photo refs, capped lines) — and no more than `MOMENT_MAX`.
 */
function sanitizeDraftLoveStory(raw: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(raw) || JSON.stringify(raw).length > HUB_DRAFT_CONFIG_MAX_CHARS) return undefined;
  if (!('moments' in raw)) return raw;
  const list = Array.isArray(raw.moments) ? raw.moments : [];
  const moments = list
    .map((m) => readMoment(m))
    .filter((m): m is LoveStoryMoment => m !== null)
    .slice(0, MOMENT_MAX);
  return { ...raw, moments };
}

function sanitizeWidget(raw: unknown, type: WidgetType): HubDraftWidget | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: HubDraftWidget = {};
  if (typeof src.mode === 'string' && (HUB_SECTION_MODES as readonly string[]).includes(src.mode)) {
    out.mode = src.mode as HubSectionMode;
  }
  if (typeof src.is_visible === 'boolean') out.is_visible = src.is_visible;
  if (
    typeof src.display_order === 'number' &&
    Number.isInteger(src.display_order) &&
    src.display_order >= 0 &&
    src.display_order <= 10_000
  ) {
    out.display_order = src.display_order;
  }
  if (src.canvas === null) out.canvas = null;
  else if (src.canvas && typeof src.canvas === 'object' && !Array.isArray(src.canvas)) {
    // `sanitizeHubCanvas` reads either `{canvas:{…}}` or the canvas itself; a
    // stored draft canvas is always the bare canvas, so hand it the bare one.
    out.canvas = sanitizeHubCanvas({ canvas: src.canvas });
  }
  if (type === 'hero' && 'main' in src) {
    if (src.main === null) out.main = null;
    else {
      const main = sanitizeHubMainGround(src.main);
      if (main) out.main = main;
    }
  }
  const places = sanitizeStageOrder(src.stage_order);
  if (places) out.stage_order = places;
  const shows = sanitizeStageShow(src.stage_show);
  if (shows) out.stage_show = shows;
  if (type === 'hero') {
    const parts = sanitizePartShow(src.part_show);
    if (parts) out.part_show = parts;
  }
  if (isCustomSectionType(type) && 'custom' in src) {
    if (src.custom === null) out.custom = null;
    else if (isPlainObject(src.custom)) {
      const words = readCustomSectionInput(src.custom.title, src.custom.body);
      if (words.ok) out.custom = words.value;
    }
  }
  if (isCustomSectionType(type) && src.removed === true) out.removed = true;
  if (type === 'venue_map' && isPlainObject(src.venue)) {
    const venue = draftVenueChoices(src.venue);
    if (Object.keys(venue).length) out.venue = venue;
  }
  /* 🎵 The music button's design — the hero row's, like the Main background. The default is `null` (nothing stored). */
  if (type === 'hero' && 'music' in src) {
    if (src.music === null) out.music = null;
    else {
      const music = sanitizeHubMusic(src.music);
      if (music) out.music = music;
    }
  }
  if (type === 'our_photos' && 'std_lead' in src) {
    if (src.std_lead === null) out.std_lead = null;
    else {
      const lead = sanitizeStdLead(src.std_lead);
      if (lead) out.std_lead = lead;
    }
  }
  /* ✍ The Photos heading — a blank one is "no heading" (back to today's scene), never refused. */
  if (type === 'our_photos' && 'photos_heading' in src) {
    const raw = src.photos_heading;
    if (raw === null || (typeof raw === 'string' && raw.trim() === '')) out.photos_heading = null;
    else {
      const heading = sanitizePhotosHeading(raw);
      if (heading) out.photos_heading = heading;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function sanitizeState(raw: unknown): HubDraftState {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const events: HubDraftEvents = {};
  const rawEvents = src.events && typeof src.events === 'object' && !Array.isArray(src.events)
    ? (src.events as Record<string, unknown>)
    : {};
  for (const col of HUB_DRAFT_EVENT_COLUMNS) {
    if (!(col in rawEvents)) continue;
    const v = sanitizeHubDraftEventValue(col, rawEvents[col]);
    if (v !== undefined) events[col] = v;
  }
  const widgets: HubDraftState['widgets'] = {};
  const rawWidgets = src.widgets && typeof src.widgets === 'object' && !Array.isArray(src.widgets)
    ? (src.widgets as Record<string, unknown>)
    : {};
  for (const [type, value] of Object.entries(rawWidgets)) {
    if (!isWidgetType(type)) continue;
    const w = sanitizeWidget(value, type);
    if (w) widgets[type] = w;
  }
  // 📖 Post Event's scenes — through the story's own readers (`post-event-draft.ts`).
  const editorial = sanitizePostEventDraft(src.editorial);
  // 🎨 The fixed parts' style picks — through their own reader.
  const fixedStyles = sanitizeFixedSceneStylesDraft(src.fixedStyles);
  // 🚶 The Wedding March's moves — each step one of the shipped march moves (`lib/march-draft.ts`).
  const march = sanitizeMarchMoves(src.march);
  // 💎 A custom address — the shape the rename enforces (`SLUG_SHAPE`), else nothing.
  const address = sanitizeDraftAddress(src.address);
  return {
    events,
    widgets,
    ...(editorial ? { editorial } : {}),
    ...(fixedStyles ? { fixedStyles } : {}),
    ...(march ? { march } : {}),
    ...(address ? { address } : {}),
  };
}

/** The address shape the rename enforces (`invitation/actions.ts` `updateEventSlug`): 3–32 small letters, digits, hyphens. */
export const SLUG_SHAPE = /^[a-z0-9-]{3,32}$/;

/** A drafted custom address, or null. */
export function sanitizeDraftAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  return SLUG_SHAPE.test(v) ? v : null;
}

/** A posted patch (or a save's `base`, the same shape) → its well-formed state, through the SAME readers every write uses. */
export function sanitizeHubDraftPatch(raw: unknown): HubDraftState {
  return sanitizeState(raw);
}

/** Anything → a well-formed draft. Unknown keys and unusable values are dropped. */
export function sanitizeHubDraft(raw: unknown): HubDraft {
  const state = withAuthor(sanitizeState(raw), raw);
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const all = Array.isArray(src.history) ? src.history.map((h: unknown) => withAuthor(sanitizeState(h), h)) : [];
  const history = keepRecentHubDraftHistory(all, HUB_DRAFT_HISTORY_LIMIT, state).history;
  /* ↺ The greyed rows, nearest first — never more than the history may hold. */
  const ahead = Array.isArray(src.ahead)
    ? src.ahead.slice(0, HUB_DRAFT_HISTORY_LIMIT).map((h: unknown) => withAuthor(sanitizeState(h), h))
    : [];
  return fitHubDraftHistory(withAhead({ v: 1, ...state, history }, ahead));
}

/** ↺ A time as the draft keeps it (ISO, from `Date#toISOString`), or nothing. */
export function hubDraftTimeOf(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 40 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return undefined;
  return Number.isNaN(Date.parse(v)) ? undefined : v;
}

/** 👥 An account id, as `auth.uid()` spells it — or nothing. */
export function hubDraftAuthorOf(v: unknown): string | undefined {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : undefined;
}
/* 👥 Only a STORED state keeps its author: a posted patch (`sanitizeHubDraftPatch`) never can — who made a step is the
   session's, said by the server, never the client's. */
function withAuthor(state: HubDraftState, raw: unknown): HubDraftState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as { by?: unknown; at?: unknown; said?: unknown; pub?: unknown };
  const by = hubDraftAuthorOf(src.by);
  /* ↺ …and, the same way, the step's time and words and the Apply that left it (`lib/hub-draft-history.ts`). */
  const at = hubDraftTimeOf(src.at);
  const pub = hubDraftTimeOf(src.pub);
  const said = typeof src.said === 'string' && src.said.trim() ? src.said.trim().slice(0, 80) : undefined;
  return { ...state, ...(by ? { by } : {}), ...(at ? { at } : {}), ...(said ? { said } : {}), ...(pub ? { pub } : {}) };
}

/** Does the draft differ from nothing? (Whether it differs from LIVE is `planHubDraftApply`.) */
export function hubDraftHasChanges(d: HubDraftState): boolean {
  return (
    Object.keys(d.events).length > 0 ||
    Object.keys(d.widgets).length > 0 ||
    Object.keys(d.editorial ?? {}).length > 0 ||
    Object.keys(d.fixedStyles ?? {}).length > 0 ||
    (d.march?.length ?? 0) > 0 ||
    Boolean(d.address)
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SAVE · UNDO
   ═══════════════════════════════════════════════════════════════════════════ */

/** A patch as a writer sends it — the same shape as a state, every part optional. */
export type HubDraftPatch = {
  events?: HubDraftEvents;
  widgets?: Partial<Record<WidgetType, HubDraftWidget>>;
  /** 📖 Post Event: the story keys this save changes, each replaced whole. */
  editorial?: PostEventDraft;
  /** 🎨 The fixed parts' style picks this save changes, part by part. */
  fixedStyles?: FixedSceneStylesDraft;
  /** 🚶 Wedding March moves to ADD, after the ones already drafted (a drop sends its own). */
  march?: MarchStep[][];
  /** 🚶 Take the LAST drafted march move back off (the march's own Undo) — before `march` is added. */
  marchUndo?: true;
  /** 💎 A custom address to try (`HubDraftState.address`); `null` takes the drafted one back off. */
  address?: string | null;
};

const stateOf = (d: HubDraftState): HubDraftState => ({
  events: { ...d.events },
  widgets: Object.fromEntries(
    Object.entries(d.widgets).map(([k, v]) => [k, { ...v }]),
  ) as HubDraftState['widgets'],
  ...(d.editorial ? { editorial: { ...d.editorial } } : {}),
  ...(d.fixedStyles ? { fixedStyles: { ...d.fixedStyles } } : {}),
  ...(d.march ? { march: d.march.map((move) => [...move]) } : {}),
  ...(d.address ? { address: d.address } : {}),
  ...(d.by ? { by: d.by } : {}),
  ...(d.at ? { at: d.at } : {}),
  ...(d.said ? { said: d.said } : {}),
  ...(d.pub ? { pub: d.pub } : {}),
});

/**
 * Merge one save into the draft. The state before it goes onto the history so
 * Undo can take it back. A widget's fields merge one by one (a mode save does not
 * forget a canvas already drafted); its canvas is replaced whole, because the
 * writer that sends it has already merged the canvas it read.
 */
export function mergeHubDraft(current: HubDraft, patch: HubDraftPatch, by?: string, at?: string, said?: string): HubDraft {
  const clean = sanitizeState(patch);
  const next = stateOf(current);
  /* 👥 The new state is THIS save's: its author (`by`, the session's account — `updateHubDraft`), or not known. */
  const author = hubDraftAuthorOf(by);
  if (author) next.by = author;
  else delete next.by;
  /* ↺ …made NOW (or when the caller says), in its own words when the caller has them; it is not what an Apply left. */
  delete next.pub;
  delete next.said;
  const when = hubDraftTimeOf(at) ?? new Date().toISOString();
  next.at = when;
  if (said && said.trim()) next.said = said.trim().slice(0, 80);
  for (const [col, v] of Object.entries(clean.events)) {
    // 🎫 The two drafted print settings merge KEY BY KEY — a ticket style pick
    // never forgets a drafted name style, nor the other way round.
    const prev = next.events[col as HubDraftEventColumn];
    next.events[col as HubDraftEventColumn] =
      (col === 'print_details' || col === 'style_preferences' || col === 'role_names') && isPlainObject(prev) && isPlainObject(v) ? { ...prev, ...v } : v;
  }
  for (const [type, w] of Object.entries(clean.widgets)) {
    const prev = next.widgets[type as WidgetType] ?? {};
    next.widgets[type as WidgetType] = {
      ...prev,
      ...w,
      // ↕ Places merge STAGE BY STAGE — a drag on one stage never forgets another's.
      ...(w.stage_order ? { stage_order: { ...(prev.stage_order ?? {}), ...w.stage_order } } : {}),
      // 👁 …and so do the per-stage shown / hidden choices.
      ...(w.stage_show ? { stage_show: { ...(prev.stage_show ?? {}), ...w.stage_show } } : {}),
      // 👁 …and the fixed parts' choices part by part, stage by stage.
      ...(w.part_show ? { part_show: mergePartShow(prev.part_show, w.part_show) } : {}),
      // 🏛 …and venue cards card by card.
      ...(w.venue ? { venue: { ...(prev.venue ?? {}), ...w.venue } } : {}),
    };
  }
  // 📖 Post Event: each story key the save carries replaces the drafted one whole
  // (the Maker computes it from live-with-the-draft, so it already holds the rest).
  if (clean.editorial) next.editorial = { ...(next.editorial ?? {}), ...clean.editorial };
  // 🎨 A pick for one fixed part never forgets another's.
  if (clean.fixedStyles) next.fixedStyles = { ...(next.fixedStyles ?? {}), ...clean.fixedStyles };
  /* 🚶 The march's moves are a LIST, in the order they were made: a save ADDS
     its move after the drafted ones (the server's list, never the client's
     copy of it — two saves can never write over each other), and the march's
     own Undo takes the last one back off. */
  if ((patch as { marchUndo?: unknown }).marchUndo === true && next.march?.length) next.march = next.march.slice(0, -1);
  if (clean.march) next.march = [...(next.march ?? []), ...clean.march];
  if (next.march && next.march.length === 0) delete next.march;
  /* 💎 A custom address replaces the drafted one; `null` takes it back off. */
  if ('address' in patch) {
    const a = sanitizeDraftAddress((patch as { address?: unknown }).address);
    if (a) next.address = a;
    else delete next.address;
  }
  /* ↺ A new edit drops the stepped-past states (the greyed rows): editing continues from here. */
  const history = keepRecentHubDraftHistory([...current.history, stateOf(current)], HUB_DRAFT_HISTORY_LIMIT, next).history;
  return fitHubDraftHistory({ v: 1, ...next, history });
}

/** Step back one save. With nothing to go back to, the draft is returned as is. */
export function undoHubDraft(current: HubDraft): HubDraft {
  if (current.history.length === 0) return current;
  const history = current.history.slice(0, -1);
  const prev = current.history[current.history.length - 1]!;
  return { v: 1, ...stateOf(prev), history };
}

/* ═══════════════════════════════════════════════════════════════════════════
   THE HOST'S PREVIEW — the draft laid over the live rows
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * The live event row with the draft's columns on top. A NEW object: the row the
 * guest loaders hand around is a `cache()`d value other readers share, so it is
 * never mutated.
 */
export function overlayHubDraftEvent<T extends Record<string, unknown>>(
  row: T,
  draft: HubDraftState | null,
): T {
  if (!draft) return row;
  const picks = draft.fixedStyles && Object.keys(draft.fixedStyles).length > 0 ? draft.fixedStyles : null;
  if (Object.keys(draft.events).length === 0 && !picks) return row;
  const out: Record<string, unknown> = { ...row, ...draft.events };
  /* 📍 The place is one name (migration 20271417500484 keeps the two columns equal once saved): a drafted one, or one
     taken out, is what every preview reads, whichever column it asks. */
  if ('std_film_venue_name' in draft.events && 'venue_name' in row) out.venue_name = draft.events.std_film_venue_name || null;
  /* 🎨 A Mood Board the couple PAINTED wins over a theme's drafted fill — the
     owner's rule is "the priority palette will always be based on the mood
     board". (A theme-written board is re-seeded by the next pick.) */
  if ('role_palette' in draft.events) {
    const seed = sanitizeSeedPalette(draft.events.role_palette);
    // The fill lands as Apply lands it: the board's main colours replaced, nothing else (`boardWithFill`).
    /* 🎨 …and a board the couple PAINTED in the Maker (step 4c) is the board, whole. */
    const painted = seed ? undefined : sanitizePaintedPalette(draft.events.role_palette);
    out.role_palette = painted ?? (seed && boardWithFill(row.role_palette, seed)) ?? row.role_palette;
  }
  /* 🎨 ONE MAIN COLOUR (Studio › Look › Colours): the drafted slots laid INTO the
     board's main colours — over the fill above, every other key kept. Not a column. */
  delete out[HUB_DRAFT_MAIN_COLOURS];
  if (HUB_DRAFT_MAIN_COLOURS in draft.events) {
    const slots = sanitizeMainColourDraft(draft.events[HUB_DRAFT_MAIN_COLOURS]);
    if (slots) out.role_palette = boardWithMainColours(out.role_palette, slots, out.invite_theme);
  }
  /* 🔳 The drafted QR look is laid INTO the live blob — the blob's other keys
     (onboarding answers the page may read) are never overlaid away. */
  if ('style_preferences' in draft.events) {
    const live = row.style_preferences && typeof row.style_preferences === 'object' ? (row.style_preferences as Record<string, unknown>) : {};
    out.style_preferences = { ...live, ...(draft.events.style_preferences as Record<string, unknown>) };
  }
  // 🎨 The fixed parts' drafted picks ride on `style_preferences` too, every
  // other key of it kept — the host's canvas then draws the part in the picked style.
  if (picks) out.style_preferences = stylePreferencesWithDraftedStyles(out.style_preferences, picks);
  /* 🔤 The drafted Name style is laid INTO the live settings blob, every other
     key of it kept (the prints' words, menu, pass card look). */
  if ('print_details' in draft.events) {
    const live = row.print_details && typeof row.print_details === 'object' && !Array.isArray(row.print_details) ? (row.print_details as Record<string, unknown>) : {};
    out.print_details = { ...live, ...(draft.events.print_details as Record<string, unknown>) };
  }
  /* 🏷 The drafted section headings laid INTO the live words, every role's word kept. */
  if ('role_names' in draft.events) out.role_names = withDraftedSectionWords(row.role_names, draft.events.role_names);
  return out as T;
}

function configWithCanvas(config: unknown, canvas: HubSectionCanvas | null): Record<string, unknown> {
  const base =
    config && typeof config === 'object' && !Array.isArray(config)
      ? { ...(config as Record<string, unknown>) }
      : {};
  if (canvas === null) delete base.canvas;
  else base.canvas = canvas;
  return base;
}

/** `config_json` with a scene of their own's words set or taken off; every sibling key kept. */
export function configWithCustom(config: unknown, custom: CustomSectionContent | null): Record<string, unknown> {
  const base =
    config && typeof config === 'object' && !Array.isArray(config)
      ? { ...(config as Record<string, unknown>) }
      : {};
  if (custom === null) delete base.custom;
  else base.custom = custom;
  return base;
}

/** `config_json` with the music button's design set or taken off (the default); every sibling key kept. */
export function configWithMusic(config: unknown, music: HubMusic | null): Record<string, unknown> {
  const base = config && typeof config === 'object' && !Array.isArray(config) ? { ...(config as Record<string, unknown>) } : {};
  if (music === null) delete base[HUB_MUSIC_KEY];
  else base[HUB_MUSIC_KEY] = music;
  return base;
}

/** `config_json` with the Main background set or taken off; every sibling key kept. */
export function configWithMainGround(config: unknown, main: HubMainGround | null): Record<string, unknown> {
  const base =
    config && typeof config === 'object' && !Array.isArray(config)
      ? { ...(config as Record<string, unknown>) }
      : {};
  if (main === null) delete base[HUB_MAIN_GROUND_KEY];
  else base[HUB_MAIN_GROUND_KEY] = main;
  return base;
}

/** `config_json` with the drafted venue cards laid over its `venue` bag, card by card. */
export function configWithVenue(config: unknown, venue: HubDraftVenueChoices): Record<string, unknown> {
  const base = isPlainObject(config) ? { ...config } : {};
  base.venue = { ...draftVenueChoices(base.venue), ...venue };
  return base;
}

/** One save's parts merged over the drafted ones — part by part, stage by stage (a tick on one stage never forgets another). */
function mergePartShow(prev: PartShow | undefined, next: PartShow): PartShow {
  const out: PartShow = { ...(prev ?? {}) };
  for (const [part, shows] of Object.entries(next) as Array<[keyof PartShow, PartShow[keyof PartShow]]>) out[part] = { ...(out[part] ?? {}), ...(shows ?? {}) };
  return out;
}

/**
 * ↕👁 A drafted section's stage places and per-stage choices laid over a live
 * row's `config_json` — and nothing else of the draft. What a stage move builds
 * on in draft mode (`draftedStageConfigs`, `lib/hub-draft-store.ts`): the list
 * the couple is looking at, in its order, with the scenes they added to the
 * stage. Returns `config` itself when the draft holds neither.
 */
export function configWithDraftedStage(config: unknown, w: Pick<HubDraftWidget, 'stage_order' | 'stage_show'> | undefined): unknown {
  let next = config;
  if (w?.stage_order !== undefined) next = configWithStageOrder(next, w.stage_order);
  if (w?.stage_show !== undefined) next = configWithStageShow(next, w.stage_show);
  return next;
}

/** The live widget rows with the draft's mode / order / canvas on top (new objects). */
/** 🗑 Is this scene of their own deleted in the draft (`HubDraftWidget.removed`)? */
export function draftRemoves(draft: HubDraftState | null, type: string): boolean {
  return Boolean(draft && isCustomSectionType(type) && draft.widgets[type as WidgetType]?.removed === true);
}

export function overlayHubDraftWidgets(
  rows: readonly InvitationWidgetRow[],
  draft: HubDraftState | null,
): InvitationWidgetRow[] {
  if (!draft || Object.keys(draft.widgets).length === 0) return [...rows];
  return rows.filter((row) => !draftRemoves(draft, row.widget_type)).map((row) => {
    const w = draft.widgets[row.widget_type];
    if (!w) return row;
    let config: unknown = row.config_json;
    if (w.canvas !== undefined) config = configWithCanvas(config, w.canvas);
    if (w.main !== undefined && row.widget_type === 'hero') config = configWithMainGround(config, w.main);
    if (w.stage_order !== undefined) config = configWithStageOrder(config, w.stage_order);
    // 👁 Refused on an always-on section, exactly as the eye is below.
    if (w.stage_show !== undefined && !row.is_always_on) config = configWithStageShow(config, w.stage_show);
    if (w.part_show !== undefined && row.widget_type === 'hero') config = configWithPartShow(config, w.part_show);
    if (w.std_lead !== undefined && row.widget_type === 'our_photos') config = configWithStdLead(config, w.std_lead);
    if (w.photos_heading !== undefined && row.widget_type === 'our_photos') config = configWithPhotosHeading(config, w.photos_heading);
    if (w.music !== undefined && row.widget_type === 'hero') config = configWithMusic(config, w.music);
    if (w.custom !== undefined && isCustomSectionType(row.widget_type)) config = configWithCustom(config, w.custom);
    if (w.venue !== undefined && row.widget_type === 'venue_map') config = configWithVenue(config, w.venue);
    return {
      ...row,
      ...(w.mode !== undefined && !row.is_always_on ? { mode: w.mode } : {}),
      ...(w.is_visible !== undefined && !row.is_always_on ? { is_visible: w.is_visible } : {}),
      ...(w.display_order !== undefined && !row.is_always_on ? { display_order: w.display_order } : {}),
      ...(config !== row.config_json ? { config_json: config as InvitationWidgetRow['config_json'] } : {}),
    };
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   APPLY — classify every key against LIVE, in a fixed order
   ═══════════════════════════════════════════════════════════════════════════ */

/** What the live page holds, as Apply reads it just before writing. */
/**
 * 🗓 The live date, read beside the drafted columns but never drafted (owner 2026-11-05): Apply stands a drafted
 * ceremony time on the event's live day (`exactDayOf`), so the live read carries it.
 */
export const HUB_LIVE_DATE_COLUMNS = ['event_date', 'event_date_precision'] as const;

export type HubLiveState = {
  events: Partial<Record<HubDraftEventColumn | (typeof HUB_LIVE_DATE_COLUMNS)[number], unknown>>;
  widgets: ReadonlyArray<
    Pick<InvitationWidgetRow, 'widget_id' | 'widget_type' | 'is_always_on' | 'display_order' | 'config_json' | 'mode'> &
      // Optional so a live read from before the eye was draftable still types;
      // absent reads as visible, the column's own default.
      Partial<Pick<InvitationWidgetRow, 'is_visible'>>
  >;
  /**
   * 📖 The live story's `event_editorial.draft_json` — what Post Event's drafted
   * keys are compared against. Absent reads as a story with the default
   * arrangement (every scene shown, the default order, every style recommended).
   */
  editorial?: unknown;
  /** 🎨 The fixed parts' live picks (`events.style_preferences.scene_styles`). Absent reads as none. */
  fixedStyles?: FixedSceneStyles;
  /** 💎 The address guests use today (`events.slug`). Absent reads as unknown — a drafted address is then no change. */
  slug?: string | null;
  /** 🕒 The event's type (`events.event_type`) — the Apply sheet names the ceremony time in its words. Absent = a wedding's. */
  eventType?: string | null;
  /** 🕯 The solemn register (a wake) — the change notes name the entourage section "The pallbearers" (`entourageNotePlace`). Absent: not solemn. */
  solemn?: boolean;
};

export type HubDraftItem =
  | {
      kind: 'event';
      column: HubDraftEventColumn;
      value: unknown;
      change: LookChange;
      /** Would this write need Event Pro for a couple without it? */
      pro: boolean;
      /**
       * 🎉 Set only on the FREE PART of a held RSVP config (`rsvpAskFreePart`) —
       * its words and switches, with the live celebration kept. The whole drafted
       * config is also in `refused`, which reports it and keeps it drafted.
       */
      freePart?: true;
    }
  | {
      kind: 'widget';
      widgetType: WidgetType;
      widgetId: string;
      field: 'mode' | 'is_visible' | 'display_order' | 'canvas' | 'main' | 'music' | 'stage_order' | 'stage_show' | 'part_show' | 'std_lead' | 'photos_heading' | 'custom' | 'venue' | 'removed';
      value: unknown;
      change: LookChange;
      pro: boolean;
      /**
       * ↕ `stage_order` only: the stages whose ORDER this scene's new place takes part in moving
       * (`hubDraftMovedStages`). A stage's order is ONE change however many scenes shifted — the count and the Apply
       * sheet read this (`hubDraftCountedChanges`); Apply still writes every scene's own place.
       */
      stages?: LifecyclePhase[];
      /**
       * Set only on the FREE PART of a held scene (`canvasFreePart`) — the same
       * scene is also in `refused`, holding the whole drafted canvas. Apply
       * never reports or re-drafts this one: if it cannot be written, the
       * held item already says so and keeps everything.
       */
      freePart?: true;
    }
  | {
      /** 📖 One of Post Event's drafted story keys (`lib/post-event-draft.ts`). */
      kind: 'editorial';
      item: PostEventApplyItem;
      /**
       * `item.value`, carried at the top too — every item in a plan has a
       * `value`, so a reader that only filters (`.find(i => i.kind === … && …)`,
       * which does not narrow the union) still reads one shape.
       */
      value: unknown;
      change: LookChange;
      /** Only a part's own font or animation — show/hide, order, styles and words are free. */
      pro: boolean;
      /** The free part of a held look — reported and kept by its refused twin. */
      freePart?: true;
    }
  | {
      /** 🎨 One fixed part's style pick (`lib/fixed-scene-styles.ts`) — 💎 Pro ◆ unless it is the theme's own (2026-10-16). */
      kind: 'fixed-style';
      scene: StyledScene;
      /** The id to store, or null = back to the default. */
      value: string | null;
      change: LookChange;
      pro: boolean;
      freePart?: undefined;
    }
  | {
      /** 💎 A custom address tried in the Maker — Pro (the Custom address part) to put live. */
      kind: 'address';
      value: string;
      change: LookChange;
      pro: true;
      freePart?: undefined;
    }
  | {
      /** 🚶 The Wedding March's drafted moves (`lib/march-draft.ts`) — ONE change line, "Wedding March · N changes". Free. */
      kind: 'march';
      /** The moves, oldest first — Apply replays them in this order. */
      value: MarchStep[][];
      change: LookChange;
      pro: false;
      freePart?: undefined;
    };

const asText = (v: unknown): string | null =>
  v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v);

type PrintDetailsDraftKey = typeof HUB_DRAFT_PRINT_DETAILS_KEY | typeof HUB_DRAFT_PASS_DESIGN_KEY | typeof HUB_DRAFT_OPENING_LINE_KEY | typeof PARENT_NAMES_KEY;

/** One drafted `print_details` key, as the prints read it. */
function printDetailsValue(v: unknown, key: PrintDetailsDraftKey): string {
  if (key === HUB_DRAFT_PRINT_DETAILS_KEY) return nameStyleOfPrintDetails(v);
  /* ⏳ The opening line, as `parsePrintDetails` cleans it — none and empty are one. */
  if (key === HUB_DRAFT_OPENING_LINE_KEY) {
    const line = isPlainObject(v) ? v[HUB_DRAFT_OPENING_LINE_KEY] : null;
    return typeof line === 'string' ? line.replace(/\s+/g, ' ').trim().slice(0, HUB_DRAFT_OPENING_LINE_MAX) : '';
  }
  if (key === PARENT_NAMES_KEY) return JSON.stringify(storedParentNamesOf(v));
  return passCardDesignFrom(isPlainObject(v) ? v[HUB_DRAFT_PASS_DESIGN_KEY] : undefined);
}

/**
 * 🎫🔤 Which of the drafted `print_details` keys (`name_style` · `pass_design`)
 * would CHANGE what is live — only the keys the draft holds are asked.
 */
export function printDetailsKeysChanged(
  live: unknown,
  next: unknown,
): PrintDetailsDraftKey[] {
  if (!isPlainObject(next)) return [];
  return ([HUB_DRAFT_PRINT_DETAILS_KEY, HUB_DRAFT_PASS_DESIGN_KEY, HUB_DRAFT_OPENING_LINE_KEY, PARENT_NAMES_KEY] as const).filter(
    (key) => key in next && printDetailsValue(live, key) !== printDetailsValue(next, key),
  );
}

/** One `events` column: what the draft's value does to what is live. */
export function eventColumnChange(column: HubDraftEventColumn, live: unknown, next: unknown): LookChange {
  switch (column) {
    case 'rsvp_backdrop': {
      // Classified exactly as `saveRsvpBackdrop` classifies it: theme/intensity.
      const key = (v: unknown) => {
        const c = parseRsvpBackdropConfig(v);
        return c ? `${c.theme}/${c.intensity}` : null;
      };
      return refChange(key(live), key(next));
    }
    case 'landing_page_hero_image_url':
      // Exactly as `uploadHeroPhoto` classifies it (`refChange` on the ref).
      return refChange(siteMediaServeRef(live), siteMediaServeRef(next));
    case 'std_reveal_template':
      // 'none' is a real choice (No reveal), distinct from null (the house
      // default for a Pro couple) — so both are compared as written.
      return refChange(typeof live === 'string' ? live : null, typeof next === 'string' ? next : null);
    case 'monogram_custom_svg':
    case 'monogram_studio_config':
      return refChange(asText(live), asText(next));
    case 'std_background':
      // A film background of its own → following the theme is a removal.
      return refChange(live === null || live === undefined ? null : asText(live), next === null || next === undefined ? null : asText(next));
    case 'reveal_stages': {
      // Compared as the page reads it: NULL (never chosen) and an explicit
      // Save-the-Date-only are the same page, so choosing that is not a change.
      const key = (v: unknown) => (v === null || v === undefined ? null : resolveRevealStages(v).join(','));
      const l = key(live) ?? resolveRevealStages(null).join(',');
      const n = key(next) ?? resolveRevealStages(null).join(',');
      return l === n ? refChange('same', 'same') : refChange(l, n);
    }
    case 'std_reveal_effects': {
      // Only what the reveal shows — the film's `music` is not the Maker's.
      const key = (v: unknown) => {
        const { music: _music, ...reveal } = resolveRevealEffects(v);
        return JSON.stringify(reveal);
      };
      return key(live) === key(next) ? refChange('same', 'same') : refChange('live', 'drafted');
    }
    case 'rsvp_ask_config': {
      // ⚙🎉 Compared as every reader reads it — through the sanitizer, key order
      // ignored (jsonb hands keys back in its own order), and NULL ≡ {} (both
      // "nothing changed yet") — so re-saving what is live is no change on the
      // Apply count.
      const key = (v: unknown) => {
        const k = canonicalJson(sanitizeRsvpAskConfig(v));
        return k === '{}' ? null : k;
      };
      return refChange(key(live), key(next));
    }
    case 'papic_on':
    case 'gifts_on':
    case 'qr_shown': {
      // On until someone says No: never answered and Yes are the same event.
      const on = (v: unknown) => (v === false ? 'off' : 'on');
      return on(live) === on(next) ? refChange('same', 'same') : refChange(on(live), on(next));
    }
    case 'logo_wanted':
    case 'cover_photo_wanted': {
      const said = (v: unknown) => (v === true ? 'yes' : v === false ? 'no' : null);
      return refChange(said(live), said(next));
    }
    case 'role_palette': {
      // 🎨 A PAINTED board (step 4c) is the couple's own edit: compared as the Mood Board reads it.
      if (!sanitizeSeedPalette(next) && sanitizePaintedPalette(next)) {
        return paintedPaletteKey(live) === paintedPaletteKey(next) ? 'none' : 'change';
      }
      // 🎨 Never over a board the couple painted (the draft's fill is then
      // nothing); an empty or theme-written board takes the picked theme's.
      if (boardIsTheCouples(live)) return 'none';
      const seedKey = (v: unknown) => {
        const seed = sanitizeSeedPalette(v);
        return seed ? seed.reception.join(',') : null;
      };
      return refChange(seedKey(live), seedKey(next));
    }
    case 'main_colours':
      // 🎨 Only the slots the draft HOLDS, against the five the page wears live.
      return mainColoursChanged(live, next) ? 'change' : 'none';
    case 'site_roles': {
      // 🔤 Compared as the page reads it — through the sanitiser, key order ignored (jsonb hands keys back in its
      // own order), and NULL ≡ {} ≡ a value with nothing the page would wear.
      const key = (v: unknown) => {
        const roles = sanitizeSiteRoles(v);
        return roles ? canonicalJson(roles) : null;
      };
      return refChange(key(live), key(next));
    }
    case 'site_art_direction': {
      // Exactly as `siteLookChange` reads it: only Candlelight is a choice;
      // Daylight and "never chosen" are the same page.
      const candle = (v: unknown) => (v === 'candlelight' ? 'candlelight' : null);
      return refChange(candle(live), candle(next));
    }
    case 'site_bg_color':
    case 'site_button_color': {
      const hex = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v.toLowerCase() : null);
      return refChange(hex(live), hex(next));
    }
    case 'our_photos':
      // Exactly as `updateOurPhotos` classifies it (`galleryChange`): taking
      // photos out in order is a removal; a new one or a reorder is a change.
      return galleryChange(siteMediaServeRefs(live), siteMediaServeRefs(next));
    case 'site_bg_music_r2_key':
    case 'landing_page_hero_video_r2_key':
      return refChange(siteMediaServeRef(live), siteMediaServeRef(next));
    case 'site_bg_music_enabled':
      return refChange(live === true ? 'on' : null, next === true ? 'on' : null);
    case 'style_preferences': {
      // Only the QR's look, the blocks' and the accents are compared; the blob's other keys are not the Maker's.
      const qr = (v: unknown) => {
        const s = qrStyleFromPreferences(v);
        // 🧱 …and the fixed blocks' looks: an empty one is no look at all (a look put back to still).
        const b = isPlainObject(v) && isPlainObject(v.block_looks) && Object.keys(v.block_looks).length > 0 ? v.block_looks : undefined;
        // 🕯 …and the scenes' Accent picks (none picked = the look's defaults, no change).
        const a = sceneAccentsFromPreferences(v);
        const ac = Object.keys(a).length > 0 ? canonicalJson(a) : undefined;
        return Object.keys(s).length > 0 || b || ac ? JSON.stringify({ qr: s, b, ac }) : null;
      };
      return refChange(qr(live), qr(next));
    }
    case 'ceremony_venue_latitude':
    case 'ceremony_venue_longitude':
    case 'venue_latitude':
    case 'venue_longitude': {
      // As the NUMERIC(10,7) column holds it — "14.5541000" and 14.5541 are one pin.
      const at = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v).toFixed(7));
      return refChange(at(live), at(next));
    }
    case 'print_details': {
      // Only the keys the draft HOLDS are compared — each as the prints read it
      // (an absent name style is Full, an absent ticket style Classic).
      const k = printDetailsKeysChanged(live, next);
      const was = k.map((key) => printDetailsValue(live, key)).join('|');
      const now = k.map((key) => printDetailsValue(next, key)).join('|');
      return k.length === 0 ? refChange('same', 'same') : refChange(was, now);
    }
    case 'role_names': {
      // 🏷 Only the section headings the draft HOLDS, each as a guest reads it ('' and never renamed are one).
      const drafted = sanitizeDraftedSectionWords(next) ?? {};
      const keys = Object.keys(drafted).filter((k) => (drafted[k as keyof typeof drafted] || null) !== draftedSectionWordOf(live, k));
      const was = keys.map((k) => draftedSectionWordOf(live, k) ?? '').join('|');
      const now = keys.map((k) => drafted[k as keyof typeof drafted]).join('|');
      return keys.length === 0 ? refChange('same', 'same') : refChange(was || null, now || null);
    }
    case 'invite_theme': {
      // Compared as guests meet it: never chosen and Classic are the same page,
      // and a retired id is its alias (`capiz` is Vintage).
      const theme = (v: unknown) => normalizeThemeId(v) ?? 'house';
      return theme(live) === theme(next) ? refChange('same', 'same') : refChange(theme(live), theme(next));
    }
    default: {
      // The face, the magic move, the names, the venues and every words column: compared AS THE DRAFT HOLDS THEM —
      // the live value through the SAME sanitizer a drafted one went through (trimmed words, a love story's moments
      // read whole, a name cleaned) and every object key-order free, with '' read as unset (an empty text column
      // renders nothing). Compared raw, live "Ana " against drafted "Ana", or a love story jsonb handed back in its
      // own key order, read as a change nobody made: Event Settings opened on "Apply 9 changes" with nothing edited
      // (walkthrough 29 Nov, N3).
      const norm = (v: unknown) => {
        const held = v === null || v === undefined ? null : sanitizeHubDraftEventValue(column, v);
        const as = held === undefined ? v : held;
        const t = as === null || as === undefined ? null : typeof as === 'string' ? as : canonicalJson(as);
        return t === '' ? null : t;
      };
      return refChange(norm(live), norm(next));
    }
  }
}

/** The live word for one `section:<key>` of `events.role_names`, or null. */
function draftedSectionWordOf(live: unknown, key: string): string | null {
  const one = isPlainObject(live) && isPlainObject(live[key]) ? (live[key] as { one?: unknown }).one : null;
  return cleanRoleName(one) || null;
}

/**
 * Does THIS drafted value need Event Pro to Apply? The one rule per column:
 * a look column (`HUB_LOOK_EVENT_COLUMNS`) when it adds or changes; the reveal
 * when the value is an opening (never "No reveal" or clearing it — both free);
 * the Logo never (its animation is gated where it plays, not where it is saved).
 */
export function eventItemIsPro(
  column: HubDraftEventColumn,
  value: unknown,
  change: LookChange,
  live: unknown = null,
): boolean {
  if (change !== 'add' && change !== 'change') return false;
  // 🎞 The draft only ever holds "Same as theme" for the film (with or without
  // the couple's Readability) — handing the film back to the theme is never Pro.
  if (column === 'std_background') return false;
  if (column === 'std_reveal_template') {
    return !revealTemplateWriteAllowed(typeof value === 'string' ? value : null, false);
  }
  // A changed reveal effect is Pro — `revealEffectsWriteAllowed`'s rule; the
  // classification above already ignores the film's music switch.
  if (column === 'std_reveal_effects') return true;
  if (column === 'love_story') {
    // 💌 THE ONE MOMENT RULE (`momentCapRefusal`), asked of live → drafted as
    // if the couple did not own Pro: more than five stories, or any photo the
    // live story did not already hold, is Pro. Words alone never are.
    return (
      momentCapRefusal({ before: resolveMoments(live), after: resolveMoments(value), ownsPro: false }) !== null
    );
  }
  // 🎵 Switching the couple's EXISTING song on or off is free (`updateSiteChrome`);
  // only a new or different song is Pro — that is `site_bg_music_r2_key`.
  if (column === 'site_bg_music_enabled') return false;
  // 🎉 The When yes celebration (owner 2026-10-06): adding or changing an
  // effect is Event Pro; the RSVP's words, switches and going back to None
  // never are — so the WHOLE config is Pro only while it carries a new effect
  // (and Apply still writes its free part — `rsvpAskFreePart`).
  // 💎 …and a reply line's own Style (colour · font · size · its picture's look) or Build in, or a card's or a group's
  // Build in (owner 2026-10-16, "all animate, effects, styles, accents are pro") — `rsvpLookGrowing`.
  if (column === 'rsvp_ask_config') return celebrationDraftIsPro(live, value) || rsvpLookGrowing(live, value).length > 0;
  // 🔳 The QR's shape · pattern · colour are Event Pro (`updateQrStyle`);
  // going back to the plain code is a removal, which is free.
  // 🕯 …or turns a scene's accent ON (Event Pro while `ART_KIT_IS_PRO`; turning one off is free).
  // 💎 …or (2026-10-16, "all animate, effects, styles, accents are pro") gives a fixed block a motion it does not
  // have live. Each part is asked by `stylePreferencesProParts`.
  if (column === 'style_preferences') return stylePreferencesProParts(live, value).length > 0;
  if (column === 'invite_theme') {
    // 🎨 The free themes (Classic, Modern, Cyber Neon — `tier: 'free'`, owner
    // 2026-09-29) are free; every other theme is Event Pro (owner 2026-09-28,
    // "WHAT IS FREE VS PRO … REDRAWN": "only when you start adding themes will
    // it be pro"). Going back to Classic is always free.
    const id = normalizeThemeId(value);
    return id !== null && INVITE_THEMES[id].tier === 'pro';
  }
  if (column === 'site_bg_color') {
    // 🌈 A plain colour is free (owner 2026-09-24). An OMBRÉ is free too unless
    // the one switch in `lib/ombre.ts` says otherwise — then it is tried here
    // and paid at Apply, like every other look.
    return OMBRE_IS_PRO && isOmbreValue(value);
  }
  // 🎵 A song from "Our music" (the list Setnayan uploads, owner 2026-10-08 —
  // the approved Look restudy offers it as "Setnayan’s own songs, by mood ·
  // free to use") is free to pick. The couple's OWN song stays Event Pro.
  // Which one it is, is read off the stored reference (`lib/hub-music-ref.ts`);
  // Apply separately admits that reference only while its track is published.
  if (column === 'site_bg_music_r2_key' && isHubMusicRef(value)) return false;
  return eventColumnIsPro(column);
}

/**
 * Is this column the page's LOOK (Pro to add or change)? Read from the one list
 * in `lib/hub-look-pro.ts`, so a free column (a colour) could never be classed
 * Pro here, nor a Pro one free.
 */
export function eventColumnIsPro(column: HubDraftEventColumn): boolean {
  return (HUB_LOOK_EVENT_COLUMNS as readonly string[]).includes(column);
}

/**
 * 💎 ONE FACET OF A SCENE'S LOOK — the unit every Pro question about a canvas is
 * asked in (owner 2026-09-28, verbatim: *"they can edit it with pro features.
 * but need to upgrade to pro when clicked on apply and point out the effect
 * chosen that caused them to upgrade to pro"*).
 *
 * `canvasLookFacets` is THE comparison: `canvasLookChange` (is this canvas Pro
 * at Apply?), `canvasFreePart` (what of it goes live without Pro?) and the
 * Apply sheet's named list (`lib/hub-pro-effects.ts` — WHICH effects need Pro,
 * and where) all read it, so the list a couple is shown can never name a thing
 * the gate lets through, nor miss one the gate holds.
 *
 *   key    — what it compares, and what `canvasWithoutFacet` puts back.
 *   group  — how the Apply sheet names it ("Font", "Animation", "Photo
 *            background" …). Several keys can share one group on one scene
 *            (every motion key is "Animation"); the sheet lists the group once.
 */
export type CanvasFacetGroup =
  | 'media'
  | 'crop'
  | 'layout'
  | 'motion'
  | 'transition'
  | 'font'
  | 'part-motion'
  | 'slot-media'
  | 'playback'
  /** 💎 A Pro look (Style) — every style card but the theme's own default (`lib/scene-style-pro.ts`), the Dress code's palette and Do's & Don'ts looks. */
  | 'look'
  /** 💎 A part's own Style — colour · size · font · width · spacing … (owner 2026-10-16, `HUB_ELEMENT_PRO_FIELDS`). */
  | 'part-style';

export type CanvasLookFacet = {
  key: string;
  group: CanvasFacetGroup;
  /** The part it belongs to — font and part-motion only. */
  element?: HubElementKey;
  /** The template slot it belongs to — slot-media only. */
  slot?: number;
  change: LookChange;
};

/** The scalar canvas look keys and the group each is named by. */
const CANVAS_KEY_GROUP: Record<string, CanvasFacetGroup> = {
  focal: 'crop',
  zoom: 'crop',
  arrangement: 'layout',
  transition: 'transition',
  autoSpeed: 'transition',
};

/** A part's Pro field → the group it is named by. */
/* Motion is a part's Animate; every other Pro field is its Style (2026-10-16). A rule, not a table — the Maker's first load. */
const elementFieldGroup = (field: (typeof HUB_ELEMENT_PRO_FIELDS)[number]): CanvasFacetGroup => (field === 'motion' ? 'part-motion' : 'part-style');

/**
 * Every look facet of a section's canvas, live → drafted, each with its own
 * change. Media behind the section (photo or snippet), and media in a template
 * scene's slots, is classified like any other ref; a COLOUR is never an input,
 * so a colour background stays free in every direction; every other look key
 * (crop, arrangement, motion, transition) adds, changes or removes.
 */
export function canvasLookFacets(live: HubSectionCanvas, next: HubSectionCanvas, sceneType?: string | null): CanvasLookFacet[] {
  const out: CanvasLookFacet[] = [
    { key: 'media', group: 'media', change: refChange(canvasMediaRef(live), canvasMediaRef(next)) },
  ];
  for (const k of HUB_CANVAS_LOOK_KEYS) {
    if (k === 'media' || k === 'elements') continue;
    out.push({ key: k, group: CANVAS_KEY_GROUP[k] ?? 'motion', change: refChange(asText(live[k]), asText(next[k])) });
  }
  /* 🔤 ONE ELEMENT'S OWN LOOK (`lib/element-style.ts`) — compared FIELD BY
     FIELD, so taking one override off stays a free removal even while another
     element keeps its own.
     💎 REDRAWN 2026-09-28 (owner: *"free to change design, change text, size,
     color, background color, only when you start adding themes will it be
     pro. adding media for background."*): ONLY the part's own FONT and its own
     MOTION are inputs now (`HUB_ELEMENT_PRO_FIELDS`), and inside a text run
     only its font. Colour, size, weight, B · I · U, alignment and spacing are
     `HUB_ELEMENT_FREE_FIELDS` — never an input, so no direction of them can
     make a canvas Pro. */
  for (const element of HUB_ELEMENT_KEYS) {
    for (const field of HUB_ELEMENT_PRO_FIELDS) {
      out.push({
        key: `el:${element}:${field}`,
        group: elementFieldGroup(field),
        element,
        change: refChange(asText(live.elements?.[element]?.[field]), asText(next.elements?.[element]?.[field])),
      });
    }
    /* 💎 A text run's font · colour · size — Style, so Pro again since 2026-10-16 (it was free 2026-10-06). */
    out.push({ key: `el:${element}:runs`, group: 'part-style', element, change: refChange(runStyles(live.elements?.[element]), runStyles(next.elements?.[element])) });
  }
  /* 🎬 A TEMPLATE SCENE'S PICTURES AND CLIP PLAYBACK (Maker Phase 5) — the same
     line `saveCustomSection` draws live (`lib/scene-writes.ts`): putting a
     picture or a clip into a slot, or swapping it, is Pro; taking one off is
     not; any non-default playback (tap to play) is Pro, back to Loop is not.
     The template pick and a slot's WORDS are free, so they are not inputs.
     Without these lines a free couple could draft a slot photo and Apply it —
     the gate would see no look key change at all. */
  const slotCount = Math.max(live.slots?.length ?? 0, next.slots?.length ?? 0);
  for (let i = 0; i < slotCount; i += 1) {
    out.push({ key: `slot:${i}`, group: 'slot-media', slot: i, change: refChange(slotMediaRef(live, i), slotMediaRef(next, i)) });
  }
  out.push({ key: 'video', group: 'playback', change: refChange(asText(live.video), asText(next.video)) });
  /* 🖼 THE COVER SCENE'S BACKGROUND (`canvas.ground`, the hero row's — owner-approved 2026-10-15): Scene ◆ (a
     ready-made loop) and Upload ◆ (a photo) are Event Pro by the shipped rule (`BACKGROUND_SOURCE_IS_PRO`);
     Colour is free and taking either off is free. Without this facet a free couple could draft a loop on the cover
     and Apply it — the gate would see no look key change at all. */
  out.push({ key: 'ground', group: 'media', change: refChange(coverGroundProRef(live), coverGroundProRef(next)) });
  out.push({ key: 'groundMotion', group: 'motion', change: refChange(coverGroundMotionRef(live), coverGroundMotionRef(next)) });
  /* 💎 A PRO LOOK (owner 2026-10-17, "Timeline and Swipe cards as Pro looks in Style") — the scene's `style` when it
     is one of its type's Pro looks (`lib/scene-style-pro.ts`); every other style, and going back to a free one, is
     free. Asked by scene TYPE (a style id means nothing alone: `cards` is also the Camera cues' free look), so a
     caller that does not name the type sees no change here — every Apply caller names it. */
  out.push({ key: 'style', group: 'look', change: refChange(proLookRef(sceneType, live), proLookRef(sceneType, next)) });
  /* 💎 …and the Dress code's two other style cards (2026-10-16, "everything in Style is Pro"): its palette look and its
     Do's & Don'ts look. Absent — or the default named — is the theme's own, free. */
  out.push({ key: 'palette', group: 'look', change: refChange(notDefault(live.palette, 'tags'), notDefault(next.palette, 'tags')) });
  out.push({ key: 'dos', group: 'look', change: refChange(notDefault(live.dos, 'notes'), notDefault(next.dos, 'notes')) });
  return out;
}

/** A stored style-card id, or null when it is absent or the card that is the theme's own. */
function notDefault(id: string | undefined, def: string): string | null {
  return id && id !== def ? id : null;
}

/** The scene's style when it is a Pro look on this scene type — else null (a free style, or no type to ask by). */
function proLookRef(sceneType: string | null | undefined, c: HubSectionCanvas): string | null {
  return sceneStyleIsPro(sceneType, c.style) ? (c.style ?? null) : null;
}

/** The Cover Scene's background as one comparable ref — only its Pro half (a loop, a photo); null for a colour or none. */
/** ✨ How the Cover's photo moves (Parallax — an effect, Pro since 2026-10-16); Still is its absence, so off is free. */
function coverGroundMotionRef(c: HubSectionCanvas): string | null {
  const g = c.ground;
  return g && (g.kind === 'photo' || g.kind === 'snippet') && g.motion ? g.motion : null;
}

function coverGroundProRef(c: HubSectionCanvas): string | null {
  const g = c.ground;
  if (!g || !coverGroundIsPro(g)) return null;
  return g.kind === 'loop' ? `loop:${g.loop}` : g.kind === 'photo' || g.kind === 'snippet' ? `${g.kind}:${g.media}` : null;
}

/** A section's canvas, live → drafted, as ONE change: the most demanding facet. */
export function canvasLookChange(live: HubSectionCanvas, next: HubSectionCanvas, sceneType?: string | null): LookChange {
  return combineChanges(...canvasLookFacets(live, next, sceneType).map((f) => f.change));
}

/** The media behind a scene, as one comparable ref — null for any colour ground. */
function canvasMediaRef(c: HubSectionCanvas): string | null {
  return c.kind !== 'color' && c.media ? `${c.kind ?? 'photo'}:${c.media}` : null;
}

/** One template slot's picture or clip, as one comparable ref. */
function slotMediaRef(c: HubSectionCanvas, i: number): string | null {
  const s = c.slots?.[i];
  return s?.media ? `${s.kind ?? 'photo'}:${s.media}` : null;
}

/**
 * 💎 The Pro half of a part's text runs — which letters wear which font, colour and size — or null. Compared by the
 * LETTERS a run styles (`was`, the text it was made on) where the part keeps them, so words typed elsewhere in the
 * part — which move a run's offsets and its `of` — are no new Style: a grandfathered run stays 'none'.
 */
function runStyles(style: HubElementStyle | undefined): string | null {
  const runs = (style?.runs ?? [])
    .filter((r) => r.font || r.color || r.size)
    .map((r) => [style?.was ? style.was.slice(r.start, r.end) : `${r.start}-${r.end}`, r.font ?? null, r.color ?? null, r.size ?? null]);
  return runs.length > 0 ? JSON.stringify(runs) : null;
}

const grows = (c: LookChange) => c === 'add' || c === 'change';

/** Does this facet need Event Pro to go live (it adds or changes a look)? */
export function canvasFacetGrows(f: CanvasLookFacet): boolean {
  return grows(f.change);
}

/** The background's own keys — they travel together, so a media ground is put back whole. */
const CANVAS_GROUND_KEYS = ['media', 'kind', 'color', 'opacity', 'own', 'shape', 'mediaMotion', 'poster'] as const;

/**
 * `next` with ONE facet put back to what is live — every other key, and every
 * other facet, exactly as drafted. What "remove this effect" writes into the
 * draft from the Apply sheet, and the step `canvasFreePart` repeats for every
 * Pro facet. Its input is always a canvas the sanitizer already accepted, and
 * its output is sanitized again.
 */
export function canvasWithoutFacet(
  live: HubSectionCanvas,
  next: HubSectionCanvas,
  facet: Pick<CanvasLookFacet, 'key'>,
): HubSectionCanvas {
  const out = { ...next } as Record<string, unknown>;
  const liveRec = live as Record<string, unknown>;
  const put = (k: string, v: unknown) => {
    if (v === undefined) delete out[k];
    else out[k] = v;
  };
  const key = facet.key;
  if (key === 'media') {
    for (const k of CANVAS_GROUND_KEYS) put(k, liveRec[k]);
  } else if (key === 'video') {
    put('video', live.video);
  } else if (key === 'ground') {
    put('ground', live.ground);
  } else if (key === 'groundMotion') {
    /* ✨ The Cover photo's Parallax taken off: the motion guests see today, on the drafted photo. */
    const g = next.ground;
    if (g && (g.kind === 'photo' || g.kind === 'snippet')) {
      const { motion: _m, ...rest } = g;
      const liveMotion = coverGroundMotionRef(live);
      put('ground', liveMotion ? { ...rest, motion: liveMotion } : rest);
    }
  } else if (key === 'style') {
    /* 💎 A Pro look taken off: the scene wears the style guests see today. */
    put('style', live.style);
  } else if (key.startsWith('slot:')) {
    const i = Number(key.slice('slot:'.length));
    if (next.slots && Number.isInteger(i) && i >= 0 && i < next.slots.length) {
      out.slots = next.slots.map((slot, j) => {
        if (j !== i) return slot;
        const { media: _m, kind: _k, ...words } = slot;
        const was = live.slots?.[i];
        return was?.media ? { ...words, media: was.media, ...(was.kind ? { kind: was.kind } : {}) } : words;
      });
    }
  } else if (key.startsWith('el:')) {
    const [, element, field] = key.split(':') as [string, HubElementKey, string];
    const style = next.elements?.[element];
    if (style) {
      const was = live.elements?.[element];
      const el: Record<string, unknown> = { ...style };
      if (field === 'runs') {
        /* 💎 A run's Style taken off: the runs guests see today (when they were made on the same words), else none. */
        if (was?.runs && was.of && was.of === style.of) {
          el.runs = was.runs;
          el.of = was.of;
          if (was.was) el.was = was.was;
          else delete el.was;
        } else {
          delete el.runs;
          delete el.of;
          delete el.was;
        }
      } else if ((HUB_ELEMENT_PRO_FIELDS as readonly string[]).includes(field)) {
        const f = field as (typeof HUB_ELEMENT_PRO_FIELDS)[number];
        if (was?.[f] === undefined) delete el[f];
        else el[f] = was[f];
      }
      const elements: Record<string, HubElementStyle> = { ...(next.elements as Record<string, HubElementStyle>) };
      if (Object.keys(el).length > 0) elements[element] = el as HubElementStyle;
      else delete elements[element];
      put('elements', Object.keys(elements).length > 0 ? elements : undefined);
    }
  } else if ((HUB_CANVAS_LOOK_KEYS as readonly string[]).includes(key)) {
    put(key, liveRec[key]);
  }
  return sanitizeHubCanvas({ canvas: out });
}

/**
 * 💎 THE FREE PART OF A DRAFTED CANVAS — `next` with every Pro addition or
 * change put back to what is live, and every free edit kept.
 *
 * Why it exists (owner 2026-09-28, the free-vs-Pro redraw): a scene's canvas is
 * ONE draft item, so before this a free couple who drafted a free colour AND a
 * Pro font on the same part had BOTH held at Apply — the colour we tell them is
 * free never reached their guests. Apply now writes this, and the full drafted
 * canvas stays in the draft holding only its Pro half (`planHubDraftApply`).
 *
 * It is `canvasWithoutFacet` for every facet that grows — the same step the
 * Apply sheet's "remove this effect" takes for one.
 *
 * 🔒 FAIL-CLOSED. Built from the same comparisons `canvasLookChange` makes, and
 * then CHECKED against it: if the result would still add or change a look, the
 * live canvas comes back unchanged — nothing Pro can leak through this door.
 */
export function canvasFreePart(
  live: HubSectionCanvas,
  next: HubSectionCanvas,
  sceneType?: string | null,
  /** 💎 Part by part (2026-10-22): a growing facet this returns true for is KEPT — its part is owned. Absent: none. */
  keep?: (facet: CanvasLookFacet) => boolean,
): HubSectionCanvas {
  let free = sanitizeHubCanvas({ canvas: next });
  for (const facet of canvasLookFacets(live, next, sceneType)) {
    if (grows(facet.change) && !keep?.(facet)) free = canvasWithoutFacet(live, free, facet);
  }
  // 🔒 Fail-closed: anything still growing that is not kept means the live canvas, unchanged.
  return canvasLookFacets(live, free, sceneType).some((f) => grows(f.change) && !keep?.(f)) ? live : free;
}

const liveCanvasOf = (config: unknown): HubSectionCanvas => sanitizeHubCanvas(config);

/** The Post Event preset a scene was seeded from, or null (`lib/post-event-presets.ts`). */
export function presetSceneOf(canvas: HubSectionCanvas): string | null {
  return canvas.postEventPreset ?? null;
}

/**
 * The Main background, live → drafted (Maker Phase 10). All of it is LOOK — the
 * owner's "making media a background is pro", and "Adaptive theme is for PRO":
 * putting their own clip or photo up, swapping it, or changing how the theme
 * follows it (the `tint` toggle) adds or changes; going back to the hero (or
 * the theme's own) removes, which is free.
 *
 * FOLLOWING THE HERO (the default, owner 2026-09-25 item 6) carries no media of
 * its own — the hero photo is gated where the hero is written — so only its
 * measured frame and toggle are compared: the adaptive tint, which is Pro.
 */
export function mainGroundChange(live: HubMainGround | null, next: HubMainGround | null): LookChange {
  /* 🖼 "The theme's background" and "None — just the colour" carry no media
     and no tint: going to either is a removal (free), never an addition. */
  /* 🎞 A moving background of ours is an ADDITION like media (Event Pro, owner
     2026-10-05): going to one, or from one loop to another, is never free. */
  const ref = (m: HubMainGround | null) => (isHubMainOwn(m) ? `${m.kind}:${m.media}` : isHubMainLoop(m) ? `loop:${m.loop}` : null);
  const poster = (m: HubMainGround | null) => (isHubMainOwn(m) ? (m.poster ?? null) : null);
  const tint = (m: HubMainGround | null) =>
    isHubMainFollow(m) ? asText({ of: m.of, ...m.tint }) : isHubMainOwn(m) ? asText(m.tint ?? null) : null;
  /* 🌄 Parallax on ANY picture is Pro to add (Look restudy row 8 widened it past an own photo). */
  const motion = (m: HubMainGround | null) => (m && 'motion' in m && m.motion === 'parallax' ? 'parallax' : null);
  if (!next) return combineChanges(refChange(ref(live), null), refChange(tint(live), null), refChange(motion(live), null), mainEffectChange(live, null));
  return combineChanges(
    refChange(ref(live), ref(next)),
    refChange(poster(live), poster(next)),
    refChange(tint(live), tint(next)),
    refChange(motion(live), motion(next)),
    mainEffectChange(live, next),
  );
}

/**
 * ✨ The effect on the main background, live → drafted (owner 2026-10-16: *"all animate, effects, styles, accents are
 * pro"* — every one of the eight, `AMBIENT_EFFECT_IS_PRO`). The whole effect is one reference — its kind, How much and
 * Colour — so putting one on, swapping it or retuning it is Pro, and taking it off is free. An effect already LIVE
 * compares as no change: a free event keeps what it published (`refChange`), the #6623 grandfather.
 */
export function mainEffectChange(live: HubMainGround | null, next: HubMainGround | null): LookChange {
  const fx = (m: HubMainGround | null) => {
    const e = hubMainEffect(m);
    return e ? `${e.kind}:${e.intensity}:${e.colour ?? ''}` : null;
  };
  return refChange(fx(live), fx(next));
}

/** The background with its effect taken off — every other key as it was (what the Apply line compares the rest by). */
export function withoutEffect(main: HubMainGround): HubMainGround {
  const { effect: _fx, ...rest } = main as HubMainGround & { effect?: unknown };
  return rest as HubMainGround;
}

/**
 * Could one of the couple's own scenes be in front of guests — live (`{}`), or
 * with a draft laid over it? The guest page has TWO readers
 * (`widgetShouldRender` reads the eye; `openBrowseSectionVisible` lets a
 * `shown` mode win over it), so "on" is on under EITHER — fail-closed: a state
 * one reader would draw counts as shown.
 *
 * 👁 …and a per-stage `true` (`config_json.stage_show`) shows it on that stage
 * over both, so ONE stage set to shown counts as on too. Without this a scene
 * of their own could be put in front of guests stage by stage, around the gate.
 */
function ownSceneOn(
  row: HubLiveState['widgets'][number],
  w: Pick<HubDraftWidget, 'mode' | 'is_visible' | 'stage_show'>,
): boolean {
  const visible = (w.is_visible ?? row.is_visible ?? true) !== false;
  const mode = w.mode ?? row.mode ?? 'auto';
  const stages = configWithStageShow(row.config_json, w.stage_show ?? {})[STAGE_SHOW_KEY];
  const onAStage = isPlainObject(stages) && Object.values(stages).some((v) => v === true);
  return visible || mode === 'shown' || onAStage;
}

/**
 * Every key in the draft that differs from live, in THE fixed order Apply writes
 * them: the `events` columns in `HUB_DRAFT_EVENT_COLUMNS` order, then each
 * section in `WIDGET_TYPES` order — mode, then visibility, then order, then canvas. A key equal to
 * what is live is not an item (Apply writes nothing for it).
 *
 * A drafted section with no live row (a custom section that was deleted) is
 * returned in `orphans`, never silently dropped.
 */
/**
 * ↕ THE STAGES WHOSE ORDER THE DRAFT REALLY MOVES — each named once.
 *
 * Measured 2026-10-11 at 375 px, on the Maker's own toolbar: ONE tap on Earlier and ✓ read **8**; a tap on Later, back
 * to the order guests have, and it still read 8 — and the Apply sheet would have listed eight "Order" lines. A move
 * saves the stage's WHOLE order, every scene its place (`lib/maker-reorder.ts` `stageOrderPatch`), and each scene's
 * place was classified on its own, against a live page that had stored no places at all.
 *
 * A couple reads that number as "what I changed". The order of a stage is ONE fact: what matters is the SEQUENCE its
 * scenes come out in (`stageRowOrder` — the very order the page and the Maker draw), with the draft's places laid on,
 * against the live sequence. Places that restate the live sequence are no difference; a different sequence is one
 * change for that stage, however many scenes shifted.
 */
export function hubDraftMovedStages(draft: HubDraftState, live: HubLiveState): LifecyclePhase[] {
  const placed = new Set<string>();
  for (const w of Object.values(draft.widgets)) for (const stage of Object.keys(w?.stage_order ?? {})) placed.add(stage);
  if (placed.size === 0) return [];
  /* 👁 WHO IS ON THE STAGE is the draft's too (`stage_show` — a scene the couple ADDED to a stage has a place there,
     `stageRowOrder`). Both sequences are read over the SAME members — the drafted ones — and differ only by the
     places: with the live members, two scenes added to a stage and then put in another order were "no move", so
     their order was neither counted nor written, and Apply drew them in the default order (found 2026-10-11 by
     `the-table-the-maker-and-the-page-agree.test.ts`, seed 26). Adding a scene alone is still no move. */
  const members = live.widgets.map((row) => {
    const shows = draft.widgets[row.widget_type as WidgetType]?.stage_show;
    return shows === undefined || row.is_always_on ? row : { ...row, config_json: configWithStageShow(row.config_json, shows) as typeof row.config_json };
  });
  const drafted = members.map((row) => {
    const places = draft.widgets[row.widget_type as WidgetType]?.stage_order;
    return places === undefined ? row : { ...row, config_json: configWithStageOrder(row.config_json, places) as typeof row.config_json };
  });
  const sequence = (rows: HubLiveState['widgets'], stage: LifecyclePhase) =>
    stageRowOrder(rows, stage, (type, s) => widgetInPhase(type as WidgetType, s))
      .map((r) => r.widget_id)
      .join(' ');
  return (Object.keys(STAGE_SCENES) as LifecyclePhase[]).filter((stage) => placed.has(stage) && sequence(members, stage) !== sequence(drafted, stage));
}

export function classifyHubDraft(
  draft: HubDraftState,
  live: HubLiveState,
): { items: HubDraftItem[]; orphans: WidgetType[] } {
  const items: HubDraftItem[] = [];
  for (const column of HUB_DRAFT_EVENT_COLUMNS) {
    if (!(column in draft.events)) continue;
    const value = draft.events[column];
    const change = eventColumnChange(column, live.events[column] ?? null, value);
    // 'none' = what guests see would not change (the classifier compares the
    // same normalised key the render reads), so there is nothing to write.
    if (change === 'none') continue;
    items.push({
      kind: 'event',
      column,
      value,
      change,
      pro: eventItemIsPro(column, value, change, live.events[column] ?? null),
    });
  }
  const orphans: WidgetType[] = [];
  const movedStages = hubDraftMovedStages(draft, live);
  for (const type of WIDGET_TYPES) {
    const w = draft.widgets[type];
    if (!w) continue;
    const row = live.widgets.find((r) => r.widget_type === type);
    if (!row) {
      orphans.push(type);
      continue;
    }
    /* 🎬 A SCENE OF THEIR OWN, SHOWN FOR THE FIRST TIME, IS PRO — AT APPLY
       (owner 2026-09-28, *"they can edit it with pro features. but need to
       upgrade to pro when clicked on apply"*). "+ Add a scene" now works for a
       free couple in the Maker: the row is inserted HIDDEN (`ADDED_SCENE_LIVE`)
       and the draft says shown, so the gate moved from the door to here. Only a
       couple's OWN scene that guests do not see today is asked — putting it in
       front of guests is adding a look (`lookWriteAllowed`'s 'add'); taking one
       off, and every shipped section's show / hide, stay free. */
    /* 🗑 A scene of their own deleted in the draft: ONE item — the delete — and
       nothing else about it is written (its words, look and place go with it). */
    if (w.removed === true && isCustomSectionType(type)) {
      items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'removed', value: true, change: 'remove', pro: false });
      continue;
    }
    const showsOwnScene = isCustomSectionType(type) && !row.is_always_on && !ownSceneOn(row, {}) && ownSceneOn(row, w);
    if (w.mode !== undefined && !row.is_always_on && w.mode !== (row.mode ?? 'auto')) {
      items.push({
        kind: 'widget',
        widgetType: type,
        widgetId: row.widget_id,
        field: 'mode',
        value: w.mode,
        change: showsOwnScene && w.mode === 'shown' ? 'add' : 'change',
        pro: showsOwnScene && w.mode === 'shown',
      });
    }
    if (w.is_visible !== undefined && !row.is_always_on && w.is_visible !== (row.is_visible ?? true)) {
      items.push({
        kind: 'widget',
        widgetType: type,
        widgetId: row.widget_id,
        field: 'is_visible',
        value: w.is_visible,
        change: showsOwnScene && w.is_visible === true ? 'add' : 'change',
        pro: showsOwnScene && w.is_visible === true,
      });
    }
    if (w.display_order !== undefined && !row.is_always_on && w.display_order !== row.display_order) {
      items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'display_order', value: w.display_order, change: 'change', pro: false });
    }
    /* ↕ The stage places and 🎞 the Save the Date's pick: each compared as the
       page reads it (the merged `config_json` key), never Pro. The value written
       is the WHOLE merged key, so Apply sets it exactly as the preview showed. */
    if (w.stage_order !== undefined) {
      const liveKey = configWithStageOrder(row.config_json, {})[STAGE_ORDER_KEY] ?? null;
      /* ↕ …AND ONLY WHERE A STAGE'S ORDER REALLY COMES OUT DIFFERENT (`hubDraftMovedStages`). A move saves every
         scene's place on the stage (0, 1, 2 …), so the keys differ from a live page that never stored places even
         when the scenes are back in the order guests have — that is not a change, and nothing is written for it. */
      const stages = movedStages.filter((stage) => stage in w.stage_order!);
      /* ⚠ …AND ONLY THE MOVED STAGES' PLACES ARE WRITTEN. The value was the row's whole drafted key — so a row moved
         on the Invitation carried its place on Save the Date too, though that stage's order had been put back and
         was "no change". Its NEIGHBOURS there, with no moved stage of their own, were written nothing: Save the Date
         went live with SOME of its scenes placed, and a placed scene comes before an unplaced one (`inStageOrder`) —
         the gallery fell from first to last on a stage nobody had changed, and ✓ read "1 change" straight after
         Apply. (Found 2026-10-11 by `the-table-the-maker-and-the-page-agree.test.ts`, seed 12.) A stage whose order
         is not in `stages` keeps exactly the places guests have. */
      const moved = Object.fromEntries(Object.entries(w.stage_order).filter(([stage]) => (stages as string[]).includes(stage)));
      const nextKey = configWithStageOrder(row.config_json, moved)[STAGE_ORDER_KEY] ?? null;
      if (JSON.stringify(liveKey) !== JSON.stringify(nextKey) && stages.length > 0) {
        items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'stage_order', value: nextKey, change: 'change', pro: false, stages });
      }
    }
    /* 👁 Shown or hidden per stage — refused on an always-on section, as the eye
       is; compared as the page reads it (the merged key), and the value written
       is the WHOLE merged key. Free, except for a scene of their own that no
       guest sees today: showing it on a stage is the same 'add' the eye makes. */
    /* 👁 The fixed parts' per-stage choices (hero row only) — compared as the page reads them, the WHOLE merged key
       written. Free: showing or hiding a part of the page we write is never Pro. */
    if (w.part_show !== undefined && type === 'hero') {
      const liveParts = configWithPartShow(row.config_json, {})[PART_SHOW_KEY] ?? null;
      const nextParts = configWithPartShow(row.config_json, w.part_show)[PART_SHOW_KEY] ?? null;
      if (canonicalJson(liveParts) !== canonicalJson(nextParts)) {
        items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'part_show', value: nextParts, change: 'change', pro: false });
      }
    }
    if (w.stage_show !== undefined && !row.is_always_on) {
      const liveKey = configWithStageShow(row.config_json, {})[STAGE_SHOW_KEY] ?? null;
      const nextKey = configWithStageShow(row.config_json, w.stage_show)[STAGE_SHOW_KEY] ?? null;
      if (canonicalJson(liveKey) !== canonicalJson(nextKey)) {
        items.push({
          kind: 'widget',
          widgetType: type,
          widgetId: row.widget_id,
          field: 'stage_show',
          value: nextKey,
          change: showsOwnScene ? 'add' : 'change',
          pro: showsOwnScene,
        });
      }
    }
    /* 🎵 The music button's design — free; compared as the page reads it (absent ≡ the default). */
    if (w.music !== undefined && type === 'hero') {
      const live = sanitizeHubMusic((row.config_json as Record<string, unknown> | null)?.[HUB_MUSIC_KEY]);
      if (JSON.stringify(live) !== JSON.stringify(w.music ?? null)) {
        items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'music', value: w.music ?? null, change: 'change', pro: false });
      }
    }
    if (w.std_lead !== undefined && type === 'our_photos') {
      const liveLead = storedStdLead([row]);
      if ((w.std_lead ?? null) !== liveLead) {
        items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'std_lead', value: w.std_lead ?? null, change: 'change', pro: false });
      }
    }
    /* ✍ The Photos heading — words, free; compared as the page reads it (absent ≡ none). */
    if (w.photos_heading !== undefined && type === 'our_photos') {
      if ((w.photos_heading ?? null) !== photosHeadingOf(row.config_json)) {
        items.push({ kind: 'widget', widgetType: type, widgetId: row.widget_id, field: 'photos_heading', value: w.photos_heading ?? null, change: 'change', pro: false });
      }
    }
    if (w.main !== undefined && type === 'hero') {
      const liveMain = hubMainGround(row.config_json);
      const nextMain = w.main;
      if (JSON.stringify(liveMain) !== JSON.stringify(nextMain)) {
        const change = mainGroundChange(liveMain, nextMain);
        items.push({
          kind: 'widget',
          widgetType: type,
          widgetId: row.widget_id,
          field: 'main',
          value: nextMain,
          change,
          pro: change === 'add' || change === 'change',
        });
      }
    }
    /* ✍ A scene of their own's words. Free to change words it already has;
       starting to fill a scene that is EMPTY live is Pro — the same line
       `customSectionWriteAllowed` draws live (a hand-crafted draft is still
       held at Apply). The value written is the words; Apply merges them into
       the live `config_json`, every sibling key kept. */
    if (w.custom !== undefined && isCustomSectionType(type)) {
      const liveWords = sanitizeCustomSection(row.config_json);
      const nextWords = w.custom ?? { title: '', body: '' };
      if (liveWords.title !== nextWords.title || liveWords.body !== nextWords.body) {
        const fills =
          !customSectionHasContent(row.config_json) && customSectionHasContent(configWithCustom(row.config_json, w.custom));
        items.push({
          kind: 'widget',
          widgetType: type,
          widgetId: row.widget_id,
          field: 'custom',
          value: w.custom,
          change: fills ? 'add' : 'change',
          pro: fills,
        });
      }
    }
    /* 🏛 The venue cards' source and photo — compared as the page reads the
       bag; the value written is the WHOLE merged bag. Free — except ⛪ "Our
       drawing ◆" turned ON on a card (owner 2026-10-16): that is Event Pro,
       an 'add' the gate holds for a couple without it (its free part — every
       photo and source edit — still goes live; see `planHubDraftApply`). */
    if (w.venue !== undefined && type === 'venue_map') {
      const liveBag = draftVenueChoices(isPlainObject(row.config_json) ? row.config_json.venue : null);
      const nextBag = configWithVenue(row.config_json, w.venue).venue as HubDraftVenueChoices;
      if (JSON.stringify(liveBag) !== JSON.stringify(nextBag)) {
        const addsDrawing = venueBagNewDrawings(liveBag, nextBag).length > 0;
        items.push({
          kind: 'widget',
          widgetType: type,
          widgetId: row.widget_id,
          field: 'venue',
          value: nextBag,
          change: addsDrawing ? 'add' : 'change',
          pro: addsDrawing,
        });
      }
    }
    if (w.canvas !== undefined) {
      const liveCanvas = liveCanvasOf(row.config_json);
      const nextCanvas = w.canvas ?? {};
      if (JSON.stringify(liveCanvas) !== JSON.stringify(nextCanvas)) {
        const change = canvasLookChange(liveCanvas, nextCanvas, type);
        items.push({
          kind: 'widget',
          widgetType: type,
          widgetId: row.widget_id,
          field: 'canvas',
          value: w.canvas,
          change,
          pro: change === 'add' || change === 'change',
        });
      }
    }
  }
  // 📖 Post Event's scenes, last — after every section, in the story's own
  // order: which show, their order, then their looks.
  if (draft.editorial) {
    for (const item of classifyPostEventDraft(draft.editorial, live.editorial ?? null)) {
      items.push({ kind: 'editorial', item, value: item.value, change: item.change, pro: item.pro });
    }
  }
  // 🎨 The fixed parts' style picks, last — each compared with what is live.
  // 💎 A style card that is not the theme's own is Event Pro ◆ (owner 2026-10-16, "everything in Style is Pro …
  // style cards on a part") — the scene registry's one rule (`sceneStyleIsPro`); back to the default is free, and a
  // card already live is no change at all (grandfathered).
  for (const [scene, value] of Object.entries(draft.fixedStyles ?? {}) as Array<[StyledScene, string | null]>) {
    const liveId = live.fixedStyles?.[scene] ?? null;
    if ((value ?? null) !== liveId) {
      const proRef = (id: string | null) => (sceneStyleIsPro(scene, id) ? id : null);
      const change = refChange(proRef(liveId), proRef(value ?? null));
      const pro = change === 'add' || change === 'change';
      items.push({ kind: 'fixed-style', scene, value: value ?? null, change: pro ? change : 'change', pro });
    }
  }
  // 🚶 The Wedding March's moves, very last: they are not compared with live (a
  // move is a step, not a value) — every drafted move is one Apply makes.
  if (draft.march?.length) items.push({ kind: 'march', value: draft.march, change: 'change', pro: false });
  /* 💎 A custom address (owner 2026-10-22): renaming is the Custom address part's — tried free, held at Apply. One that
     names the address guests already use is no change at all. */
  if (draft.address && typeof live.slug === 'string' && draft.address !== live.slug) {
    items.push({ kind: 'address', value: draft.address, change: 'change', pro: true });
  }
  return { items, orphans };
}

export type HubDraftApplyPlan = {
  /** Written, in this order. */
  apply: HubDraftItem[];
  /** Refused: Pro keys for a couple without Event Pro. They stay in the draft. */
  refused: HubDraftItem[];
  /** The draft that remains after the apply (the refused keys only). */
  remaining: HubDraftState;
  orphans: WidgetType[];
};

/**
 * 🎉 The FREE PART of a drafted RSVP config: everything the couple drafted,
 * with the celebration put back to what is live (absent when live has none).
 */
export function rsvpAskFreePart(
  live: unknown,
  drafted: unknown,
  /** 💎 Part by part (2026-10-22): the parts the event owns keep their drafted fields. Absent: none. */
  keep?: (part: HubPartId) => boolean,
): Record<string, unknown> {
  const next = { ...sanitizeRsvpAskConfig(drafted) } as Record<string, unknown>;
  const liveConfig = sanitizeRsvpAskConfig(live);
  /* 🎉 The When yes celebration is Motion's (gate 26). */
  if (!keep?.('motion')) {
    if (liveConfig.celebration !== undefined) next.celebration = liveConfig.celebration;
    else delete next.celebration;
  }
  /* 💎 …and each reply line's / card's NEW Style or Build in put back to live — its words, order, groups and card
     grounds (free) kept. */
  const look = rsvpLookFreePart(liveConfig.look, next.look, keep);
  if (look) next.look = look;
  else delete next.look;
  return next;
}

/* ── 💎 THE REPLY PAGES' LOOKS (`events.rsvp_ask_config.look`, read strictly by `lib/rsvp-look.ts`) ──────────────────
   Asked here on the RAW object, field by field, so the Apply gate (in the Maker's first load) never loads the reader:
   a line's colour · font · size · picture look (`c` `f` `s` `l`) are its Style, and a line's, a card's and a group's
   `i` · `v` are its Build in — all Pro since 2026-10-16. A card's or a group's ground (`g`) is a background — free —
   and the words, the added lines, the order and the groups themselves are the couple's arrangement — free. */
const RSVP_LINE_PRO_KEYS = ['c', 'f', 's', 'l', 'i', 'v'] as const;
const RSVP_MOTION_KEYS = ['i', 'v'] as const;

/** Every Pro field the look holds, as `<where>|<field>` → comparable text. */
function rsvpLookProFields(look: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!isPlainObject(look)) return out;
  const each = (home: unknown, prefix: string, keys: readonly string[]) => {
    if (!isPlainObject(home)) return;
    for (const [id, one] of Object.entries(home)) {
      if (!isPlainObject(one)) continue;
      for (const k of keys) if (one[k] !== undefined && one[k] !== null) out.set(`${prefix}:${id}|${k}`, asText(one[k])!);
    }
  };
  each(look.lines, 'lines', RSVP_LINE_PRO_KEYS);
  each(look.card, 'card', RSVP_MOTION_KEYS);
  if (isPlainObject(look.groups)) {
    for (const [card, list] of Object.entries(look.groups)) {
      if (!Array.isArray(list)) continue;
      for (const g of list) if (isPlainObject(g) && typeof g.id === 'string') each({ [g.id]: g }, `groups:${card}`, RSVP_MOTION_KEYS);
    }
  }
  return out;
}

/** The reply look's Pro fields that are new or different from live (taking one off is free). */
export function rsvpLookGrowing(live: unknown, drafted: unknown): string[] {
  const was = rsvpLookProFields(sanitizeRsvpAskConfig(live).look);
  const now = rsvpLookProFields(sanitizeRsvpAskConfig(drafted).look);
  return [...now.keys()].filter((k) => grows(refChange(was.get(k) ?? null, now.get(k) ?? null)));
}

/** The drafted reply look with every growing Pro field put back to live's (absent where live had none). */
function rsvpLookFreePart(liveLook: unknown, draftedLook: unknown, keep?: (part: HubPartId) => boolean): Record<string, unknown> | undefined {
  if (!isPlainObject(draftedLook)) return undefined;
  const was = rsvpLookProFields(liveLook);
  const now = rsvpLookProFields(draftedLook);
  const growing = [...now.keys()].filter(
    (k) => grows(refChange(was.get(k) ?? null, now.get(k) ?? null)) && !keep?.(rsvpFieldPart(k.split('|')[1] ?? '')),
  );
  if (growing.length === 0) return draftedLook;
  const out = JSON.parse(JSON.stringify(draftedLook)) as Record<string, unknown>;
  const liveRaw = isPlainObject(liveLook) ? liveLook : {};
  for (const k of growing) {
    const [where, field] = k.split('|') as [string, string];
    const [home, a, b] = where.split(':') as [string, string, string | undefined];
    const find = (root: Record<string, unknown>): Record<string, unknown> | null => {
      if (home === 'groups') {
        const list = isPlainObject(root.groups) ? root.groups[a] : null;
        const g = Array.isArray(list) ? list.find((x) => isPlainObject(x) && x.id === b) : null;
        return isPlainObject(g) ? g : null;
      }
      const h = root[home];
      return isPlainObject(h) && isPlainObject(h[a]) ? h[a] : null;
    };
    const target = find(out);
    if (!target) continue;
    const back = find(liveRaw)?.[field];
    if (back === undefined || back === null) delete target[field];
    else target[field] = back;
    if (field === 'i' && target.i === undefined) delete target.v; /* a feel times an effect (`rsvpLookWith`) */
    /* A line or a card left with nothing is no look at all (`rsvpLookWith` stores none) — a group keeps its members. */
    if (home !== 'groups' && Object.keys(target).length === 0) {
      const h = out[home] as Record<string, unknown>;
      delete h[a];
      if (Object.keys(h).length === 0) delete out[home];
    }
  }
  return out;
}

/** 🔳 Does the drafted `style_preferences` move the QR's look from live? (Only the QR is Pro.) */
function styleQrMoves(live: unknown, drafted: unknown): boolean {
  if (!isPlainObject(drafted) || !(QR_STYLE_PREF_KEY in drafted)) return false;
  const next = qrStyleFromPreferences(drafted);
  /* Back to the plain code is a removal — free. */
  if (Object.keys(next).length === 0) return false;
  return canonicalJson(qrStyleFromPreferences(live)) !== canonicalJson(next);
}

/** The Pro parts of a drafted `style_preferences` — what Apply holds and the sheet names. Empty = all free. */
export type StylePreferencesProPart = 'qr' | 'accents' | 'blocks';

/** 🧱 One fixed block's motion in a `style_preferences` value, as comparable text — null when it is still. */
function blockMotionText(v: unknown, block: string): string | null {
  const looks = isPlainObject(v) && isPlainObject(v.block_looks) ? v.block_looks : null;
  const look = looks && isPlainObject(looks[block]) ? looks[block] : null;
  return look && look.motion !== undefined && look.motion !== null ? asText(look.motion) : null;
}

/** 🧱 The blocks whose drafted motion is new or different from live (turning one still is free). */
export function blockMotionsGrowing(live: unknown, drafted: unknown): string[] {
  if (!isPlainObject(drafted) || !isPlainObject(drafted.block_looks)) return [];
  return Object.keys(drafted.block_looks).filter((b) => grows(refChange(blockMotionText(live, b), blockMotionText(drafted, b))));
}

export function stylePreferencesProParts(live: unknown, drafted: unknown): StylePreferencesProPart[] {
  const out: StylePreferencesProPart[] = [];
  if (styleQrMoves(live, drafted)) out.push('qr');
  if (isPlainObject(drafted) && SCENE_ACCENTS_PREF_KEY in drafted && accentsTurnOn(sceneAccentsFromPreferences(live), sceneAccentsFromPreferences(drafted)).length > 0) out.push('accents');
  if (blockMotionsGrowing(live, drafted).length > 0) out.push('blocks');
  return out;
}

/**
 * 🧱 The drafted `block_looks` with every block's NEW motion put back to live — its background picks kept (a
 * background is free). Undefined when the draft holds no block looks.
 */
export function blockLooksFreePart(live: unknown, drafted: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(drafted) || !isPlainObject(drafted.block_looks)) return undefined;
  const liveLooks = isPlainObject(live) && isPlainObject(live.block_looks) ? live.block_looks : {};
  const growing = new Set(blockMotionsGrowing(live, drafted));
  const out: Record<string, unknown> = {};
  for (const [block, look] of Object.entries(drafted.block_looks)) {
    if (!growing.has(block) || !isPlainObject(look)) {
      out[block] = look;
      continue;
    }
    const was = isPlainObject(liveLooks[block]) ? liveLooks[block] : {};
    const { motion: _m, ...rest } = look;
    const kept = was.motion !== undefined && was.motion !== null ? { ...rest, motion: was.motion } : rest;
    if (Object.keys(kept).length > 0) out[block] = kept;
  }
  return out;
}

/** Did anything BESIDES the celebration move between live and the draft? */
export function rsvpAskFreePartMoves(live: unknown, drafted: unknown, keep?: (part: HubPartId) => boolean): boolean {
  return canonicalJson(rsvpAskFreePart(live, drafted, keep)) !== canonicalJson(sanitizeRsvpAskConfig(live));
}

/** Key-order-free JSON (jsonb hands keys back in its own order). */
function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/**
 * 💎 WHICH PARTS A DRAFTED ITEM NEEDS (owner 2026-10-22, "Event Pro, part by
 * part") — derived from the SAME comparisons that decided `item.pro`, never a
 * second list of what is Pro: only of WHOSE it is (`lib/hub-parts.ts`).
 * Empty for an item that is not Pro. An item can need several parts at once
 * (a scene whose font AND animation changed); each comes off by its own part.
 */
export function hubDraftItemParts(item: HubDraftItem, live: HubLiveState): HubPartId[] {
  if (!item.pro) return [];
  const out = new Set<HubPartId>();
  switch (item.kind) {
    case 'event': {
      if (item.column === 'style_preferences') {
        for (const piece of stylePreferencesProParts(live.events.style_preferences ?? null, item.value)) out.add(stylePreferencesPartOf(piece));
      } else if (item.column === 'rsvp_ask_config') {
        const liveConfig = live.events.rsvp_ask_config ?? null;
        if (celebrationDraftIsPro(liveConfig, item.value)) out.add('motion');
        for (const k of rsvpLookGrowing(liveConfig, item.value)) out.add(rsvpFieldPart(k.split('|')[1] ?? ''));
      } else {
        out.add(HUB_EVENT_COLUMN_PART[item.column] ?? 'style');
      }
      break;
    }
    case 'widget': {
      if (item.field === 'main') out.add('background');
      else if (item.field === 'canvas') {
        const row = live.widgets.find((r) => r.widget_id === item.widgetId) ?? live.widgets.find((r) => r.widget_type === item.widgetType);
        const liveCanvas = liveCanvasOf(row?.config_json);
        for (const f of canvasLookFacets(liveCanvas, (item.value as HubSectionCanvas | null) ?? {}, item.widgetType)) {
          if (grows(f.change)) out.add(canvasFacetPart(f.key, f.group));
        }
      } else out.add('own_scenes'); // a scene of their own shown or filled (22), the venue's drawing (32)
      break;
    }
    case 'editorial':
      out.add('post_event'); // 23, 24
      break;
    case 'fixed-style':
      out.add('style'); // 18
      break;
    case 'address':
      out.add('address'); // the custom address — the one part PRO-GATES.md had no row for (it was ungated)
      break;
  }
  return [...out];
}

/**
 * 🎟 The ONE plan gate a drafted item is (owner 2026-11-18): the theme (13) or the Save the Date's opening (1) — the two
 * columns Event Plus passes outside their part (`HUB_EVENT_COLUMN_GATE`). Null for everything else.
 */
export function hubDraftItemGate(item: HubDraftItem): HubPlanGate | null {
  return item.kind === 'event' ? (HUB_EVENT_COLUMN_GATE[item.column] ?? null) : null;
}

/** May this Pro item go live for what the event owns? A plan-gate item asks its gate; every other item its parts. */
function hubDraftItemAllowed(item: HubDraftItem, live: HubLiveState, own: ReturnType<typeof asHubOwnership>): boolean {
  const gate = hubDraftItemGate(item);
  if (gate) return item.change === 'none' || item.change === 'remove' || ownsHubGate(own, gate);
  return partsWriteAllowed(own, hubDraftItemParts(item, live), item.change);
}

/**
 * THE GATE, as a plan. What the event owns is measured by the caller
 * (admin-client read, `hubOwnershipForWrite`) — the old boolean still means
 * "everything" or "nothing"; this decides with the one rule, asked of the parts
 * each item needs (`partsWriteAllowed`). Nothing here can let a Pro key through
 * for an event that does not own its part.
 */
export function planHubDraftApply(
  draft: HubDraftState,
  live: HubLiveState,
  owned: HubOwnershipLike,
): HubDraftApplyPlan {
  const own = asHubOwnership(owned);
  const keep = (part: HubPartId) => ownsHubPart(own, part);
  const { items, orphans } = classifyHubDraft(draft, live);
  const apply: HubDraftItem[] = [];
  const refused: HubDraftItem[] = [];
  for (const item of items) {
    const allowed = item.pro ? hubDraftItemAllowed(item, live, own) : true;
    (allowed ? apply : refused).push(item);
    /* 💎 A HELD SCENE STILL GETS ITS FREE EDITS (the 2026-09-28 redraw). The
       canvas is one item, so a colour drafted beside a Pro font would otherwise
       be held with it. Its free part is written now; the whole drafted canvas
       stays in the draft (below), where it now differs from live only by Pro.
       💎 …and, part by part (2026-10-22), the facets of every part the event
       OWNS go live with it — only the unowned parts wait. */
    if (!allowed && item.kind === 'widget' && item.field === 'canvas') {
      const row = live.widgets.find((r) => r.widget_type === item.widgetType);
      const liveCanvas = liveCanvasOf(row?.config_json);
      const free = canvasFreePart(liveCanvas, (item.value as HubSectionCanvas | null) ?? {}, item.widgetType, (f) => keep(canvasFacetPart(f.key, f.group)));
      if (JSON.stringify(free) !== JSON.stringify(liveCanvas)) {
        apply.push({ ...item, value: free, change: canvasLookChange(liveCanvas, free, item.widgetType), pro: false, freePart: true });
      }
    }
    /* ⛪ A held venue bag (a new "Our drawing ◆") still gets its free edits: every
       photo and source pick is written now, the drawing left as live; the whole
       drafted bag stays in the draft (below), where it differs from live only by
       the drawing. */
    if (!allowed && item.kind === 'widget' && item.field === 'venue') {
      const cfg = live.widgets.find((r) => r.widget_type === item.widgetType)?.config_json;
      const liveBag = draftVenueChoices(isPlainObject(cfg) ? cfg.venue : null);
      const free = venueBagFreePart(liveBag, item.value as HubDraftVenueChoices);
      if (JSON.stringify(free) !== JSON.stringify(liveBag)) {
        apply.push({ ...item, value: free, change: 'change', pro: false, freePart: true });
      }
    }
    /* 🎉 A held RSVP config still gets its free edits: the words and switches
       drafted beside a Pro celebration are written now, with the LIVE
       celebration kept; the whole drafted config stays in the draft (below). */
    if (!allowed && item.kind === 'event' && item.column === 'rsvp_ask_config') {
      const liveConfig = live.events.rsvp_ask_config ?? null;
      if (rsvpAskFreePartMoves(liveConfig, item.value, keep)) {
        apply.push({ kind: 'event', column: 'rsvp_ask_config', value: rsvpAskFreePart(liveConfig, item.value, keep), change: 'change', pro: false, freePart: true });
      }
    }
    /* 🧱 A held blob still gets its free parts: written now (merged into the blob like the QR); the whole drafted
       blob stays in the draft (below), where it now differs from live only by what is held. */
    if (!allowed && item.kind === 'event' && item.column === 'style_preferences') {
      const liveBlob = live.events.style_preferences ?? null;
      const free: Record<string, unknown> = {};
      /* 🧱 …and the blocks' backgrounds (free) go live, each block's new motion put back to live's — unless Motion is owned (17b). */
      const blocks = keep('motion') && isPlainObject(item.value) && isPlainObject(item.value.block_looks) ? item.value.block_looks : blockLooksFreePart(liveBlob, item.value);
      if (blocks && canonicalJson(blocks) !== canonicalJson(isPlainObject(liveBlob) ? (liveBlob.block_looks ?? {}) : {})) free.block_looks = blocks;
      /* 🕯 …and a scene's accent taken OFF is free: the live picks with only the drafted Nones laid on — or every drafted
         pick, while Style is owned (16). */
      if (isPlainObject(item.value) && SCENE_ACCENTS_PREF_KEY in item.value) {
        const liveAccents = sceneAccentsFromPreferences(live.events.style_preferences ?? null);
        const offs = Object.entries(sceneAccentsFromPreferences(item.value)).filter(
          ([sc, id]) => (keep('style') || id === ACCENT_NONE) && liveAccents[sc as keyof typeof liveAccents] !== id,
        );
        if (offs.length > 0) free[SCENE_ACCENTS_PREF_KEY] = { ...liveAccents, ...Object.fromEntries(offs) };
      }
      /* 🔳 …and the QR's look, while Logo & QR is owned (29). */
      if (keep('logo_qr') && isPlainObject(item.value) && QR_STYLE_PREF_KEY in item.value) free[QR_STYLE_PREF_KEY] = item.value[QR_STYLE_PREF_KEY];
      if (Object.keys(free).length > 0) apply.push({ kind: 'event', column: 'style_preferences', value: free, change: 'change', pro: false, freePart: true });
    }
    /* 💎 …and a held Post Event look gets its free edits the same way — its
       style, its words, a colour beside a Pro font (`sceneLooksFreePart`). */
    if (!allowed && item.kind === 'editorial' && item.item.field === 'sceneLooks') {
      const liveLooks = postEventArrangementOf(live.editorial ?? null).sceneLooks;
      const free = sceneLooksFreePart(liveLooks, item.item.value);
      if (JSON.stringify(free) !== JSON.stringify(liveLooks)) {
        const change = sceneLooksChange(liveLooks, free);
        apply.push({
          kind: 'editorial',
          item: { field: 'sceneLooks', value: free, change, pro: false, freePart: true },
          value: free,
          change,
          pro: false,
          freePart: true,
        });
      }
    }
  }
  /* 🎨 A THEME'S COLOURS SHARE THE THEME'S FATE. The board's fill is the
     picked theme's; a Pro theme held at Apply holds its colours with it, or the
     live page would wear the held theme's colours under the theme it kept. */
  if (refused.some((i) => i.kind === 'event' && i.column === 'invite_theme')) {
    // Only a theme's FILL shares its fate — a board the couple painted is theirs, whatever the theme.
    const at = apply.findIndex((i) => i.kind === 'event' && i.column === 'role_palette' && Boolean(sanitizeSeedPalette(i.value)));
    if (at >= 0) refused.push(...apply.splice(at, 1));
  }
  const remaining: HubDraftState = { events: {}, widgets: {} };
  for (const item of refused) {
    if (item.kind === 'event') remaining.events[item.column] = item.value;
    else if (item.kind === 'editorial') {
      // A held look keeps the WHOLE drafted map, so the next Apply (after Pro)
      // finds it — and finds its free part already live.
      if (item.item.field === 'sceneLooks') remaining.editorial = { ...(remaining.editorial ?? {}), sceneLooks: item.item.value };
      // 💎 A held story extra (moments, columns, wishes) stays drafted whole.
      else if (item.item.field === 'chapterOverrides' || item.item.field === 'customColumns' || item.item.field === 'reviews') {
        remaining.editorial = { ...(remaining.editorial ?? {}), [item.item.field]: item.item.value };
      }
    } else if (item.kind === 'fixed-style') {
      // 💎 A held Pro style card stays drafted, still picked.
      remaining.fixedStyles = { ...(remaining.fixedStyles ?? {}), [item.scene]: item.value };
    } else if (item.kind === 'march') {
      // Never refused (a march move is free) — kept for completeness.
      remaining.march = item.value;
    } else if (item.kind === 'address') {
      // 💎 A held custom address stays drafted, still picked.
      remaining.address = item.value;
    } else {
      const w = (remaining.widgets[item.widgetType] ??= {});
      if (item.field === 'canvas') w.canvas = item.value as HubSectionCanvas | null;
      else if (item.field === 'main') w.main = item.value as HubMainGround | null;
      // A held scene of their own stays SHOWN in the draft, so the couple still sees it.
      else if (item.field === 'mode') w.mode = item.value as HubSectionMode;
      else if (item.field === 'is_visible') w.is_visible = item.value as boolean;
      // 👁 …and so does a held per-stage choice (the whole merged key the classifier compared).
      else if (item.field === 'stage_show') w.stage_show = heldStageShow(item.value);
      else if (item.field === 'custom') w.custom = item.value as CustomSectionContent | null;
      // ⛪ A held venue bag stays drafted WHOLE, its drawing still picked.
      else if (item.field === 'venue') w.venue = item.value as HubDraftVenueChoices;
    }
  }
  return { apply, refused, remaining, orphans };
}

/**
 * A held `stage_show` item's value (the whole merged key, or `null` = no stage
 * keeps a choice) back as a draft patch: every stage named, the ones the key
 * does not hold as `null`, so the kept draft says exactly what was held.
 */
export function heldStageShow(value: unknown): Partial<Record<LifecyclePhase, boolean | null>> {
  const key = sanitizeStageShow(value) ?? {};
  const out: Partial<Record<LifecyclePhase, boolean | null>> = {};
  for (const st of ['save_the_date', 'rsvp', 'event', 'editorial'] as const) out[st] = key[st] ?? null;
  return out;
}

/**
 * The tables an Apply of these items writes. `event_editorial` only for Post
 * Event's own drafted keys — Reset never produces one (`hubResetPatch` names
 * no story key, and `HUB_RESET_NEVER_TOUCHES` promises "your Post Event story").
 */
export function hubDraftWriteTables(
  items: readonly HubDraftItem[],
): Array<'events' | 'invitation_widgets' | 'event_editorial' | 'march_walks'> {
  const out = new Set<'events' | 'invitation_widgets' | 'event_editorial' | 'march_walks'>();
  // 🎨 A fixed part's style pick is a key of `events.style_preferences`.
  // 🚶 The march's moves are the shipped march actions' (`march_walks`, the tray, the section order).
  for (const i of items)
    out.add(
      i.kind === 'event' || i.kind === 'fixed-style' || i.kind === 'address'
        ? 'events'
        : i.kind === 'editorial'
          ? 'event_editorial'
          : i.kind === 'march'
            ? 'march_walks'
            : 'invitation_widgets',
    );
  return [...out];
}

/* ═══════════════════════════════════════════════════════════════════════════
   RESET — the page we wrote, for one stage, into the draft
   ═══════════════════════════════════════════════════════════════════════════ */

/** The four stages (`PUBLIC_STAGE_ORDER`'s phases), or the whole Event Hub. */
export const HUB_RESET_SCOPES = ['save_the_date', 'rsvp', 'event', 'editorial', 'all'] as const;
export type HubResetScope = (typeof HUB_RESET_SCOPES)[number];

export function isHubResetScope(v: unknown): v is HubResetScope {
  return typeof v === 'string' && (HUB_RESET_SCOPES as readonly string[]).includes(v);
}

/**
 * The order every event is seeded with (migration
 * `20270919679722_invitation_widget_seed_16_reconcile.sql`: hero = 1 … our_love_story
 * = 16), which is `WIDGET_TYPES`' own order for the sixteen shipped sections.
 */
export function seededDisplayOrder(type: WidgetType): number | null {
  if (isCustomSectionType(type)) return null;
  const i = (WIDGET_TYPES as readonly string[]).indexOf(type);
  return i >= 0 ? i + 1 : null;
}

/** The `events` columns Reset 'all' clears. The made-once group is never here. */
export const HUB_RESET_EVENT_COLUMNS: readonly HubDraftEventColumn[] = ['rsvp_backdrop'];

/** Stage-specific `events` look columns. Site-wide ones reset only with 'all'. */
const STAGE_EVENT_COLUMNS: Record<Exclude<HubResetScope, 'all'>, HubDraftEventColumn[]> = {
  save_the_date: [],
  rsvp: ['rsvp_backdrop'],
  event: [],
  editorial: [],
};

/**
 * What Reset never touches — shown in its confirm, and asserted by the tests on
 * the PLAN (the tables it would write), not on this prose.
 */
export const HUB_RESET_NEVER_TOUCHES = [
  'your guest list and their replies',
  'your schedule',
  'your photos and Memories',
  'orders and payments',
  'your Post Event story',
  'your Event Hub address and who can view it',
  'sections you wrote yourself',
] as const;

/**
 * The page we wrote for one stage, as a draft patch: every shipped section that
 * appears in that stage goes back to Auto, its seeded place and no canvas; the
 * stage's own look column is cleared. The couple's own sections (custom_1..6) are
 * their words and are left exactly as they are. Always-on sections keep their
 * fixed place — only their canvas is reset.
 */
export function hubResetPatch(scope: HubResetScope): HubDraftPatch {
  const widgets: HubDraftPatch['widgets'] = {};
  for (const type of WIDGET_TYPES) {
    if (isCustomSectionType(type)) continue;
    if (scope !== 'all' && !WIDGET_PHASES[type].includes(scope as LifecyclePhase)) continue;
    const order = seededDisplayOrder(type);
    widgets[type] = { mode: 'auto', canvas: null, ...(order !== null ? { display_order: order } : {}) };
  }
  // 'all' resets the stage LOOK columns only — never the hero photo, the reveal
  // or the Logo: those are the couple's own made-once choices ("your photos",
  // HUB_RESET_NEVER_TOUCHES), and Reset is "the page we wrote", not an eraser.
  const columns = scope === 'all' ? [...HUB_RESET_EVENT_COLUMNS] : STAGE_EVENT_COLUMNS[scope];
  const events: HubDraftEvents = {};
  for (const c of columns) events[c] = null;
  return { events, widgets };
}

/* ═══════════════════════════════════════════════════════════════════════════
   THE BAR'S SUMMARY
   ═══════════════════════════════════════════════════════════════════════════ */

export type HubDraftSummary = {
  /** A draft row exists and differs from live. */
  hasChanges: boolean;
  /** Keys that differ from live. */
  changeCount: number;
  /** Of those, how many need Event Pro to Apply (0 for an owning couple). */
  proCount: number;
  canUndo: boolean;
  /**
   * 📋 The same changes BY NAME, one line each, in the order Apply meets them —
   * what the Apply sheet lists (owner 2026-10-04, "Yes"). Filled by the bar's
   * loader (`hubDraftChangeLines`); absent = not read, never "nothing".
   */
  changes?: HubDraftChangeLine[];
};

/** ↺ One row of the History list (owner 2026-11-09 / 2026-11-10, frame M9). Built on the server; the client only draws it. */
export type HubDraftHistoryRow = {
  /** Its place on the draft's timeline, oldest 0 — sent back with `stamp` when it is tapped. */
  i: number;
  /** The stamp of the state it returns to (`lib/hub-draft-stamp.ts`): a tap names the STATE, never only a position. */
  stamp: string;
  /** "Invitation · Cover · Font" — the Apply sheet's own words; "Published" / "What guests see now" on the last row. */
  what: string;
  /** How many more things the same step changed ("and 2 more"). */
  more: number;
  /** When (ISO) — null for a step from before times were kept. */
  at: string | null;
  /** The last row and an Apply recorded on it: "Published <time>". */
  pub: boolean;
  /** The last row: what guests see now. */
  base: boolean;
  /** Greyed (stepped past — a tap goes forward again) · where the page is · an earlier point. */
  where: 'ahead' | 'here' | 'behind';
  /** 👥 Another host made it (ruling B: ↺ never takes it back). */
  theirs: boolean;
  /** Their account — on the server only; the loader turns it into `name` and drops it. */
  by?: string;
  /** Their first name as the event shows it; null = "Someone". */
  name?: string | null;
  /** What a tap does: go there · take back only your own edits after it · nothing (only another host's edits after it). */
  tap: 'go' | 'mine' | 'none';
};

/** One named change on the Apply sheet — "Look · Buttons". */
export type HubDraftChangeLine = {
  /** Where it lives — "Look", "Invitation · When & where", "Event Details". */
  place: string;
  /** What it is — "Buttons", "Venue", "Ceremony time". */
  what: string;
  /** Would it need Event Pro for a couple without it? (◆, as everywhere.) */
  pro: boolean;
  /** Held back at this Apply — it needs Event Pro, or the web. */
  held: boolean;
  /**
   * 💎 The Event Pro parts this change needs to go live (owner 2026-10-22, part by part) — `hubDraftItemParts`.
   * Empty for a free change. What lets the toolbar say, without asking anybody, which held lines an event that owns
   * some parts would still hold (`hubSummaryFor`).
   */
  parts?: HubPartId[];
  /** 🎟 The ONE plan gate this change is (the theme 13, the opening 1) — it goes live on that gate (`ownsHubGate`). */
  gate?: HubPlanGate;
};

/**
 * 🔢 THE CHANGES, ONE PER THING THE COUPLE CHANGED — the ONE reader the bar's
 * count (`summarizeHubDraft`) and the Apply sheet's named list
 * (`hubDraftChangeLines`, lib/hub-draft-change-lines.ts) both walk, so the
 * list can never name more, or fewer, than the badge counts.
 *
 * Each is a plan item; `held` = refused (it needs Event Pro, or the web).
 */
export function hubDraftCountedChanges(plan: HubDraftApplyPlan): Array<{ item: HubDraftItem; held: boolean; stage?: LifecyclePhase }> {
  // A held scene's free part is the same scene as its refused twin — one change.
  // ✍ …and the names (three columns) or the date (two) are ONE change each.
  // ↕ …and a stage's ORDER is ONE change, named for the stage (`stage`), however many scenes took a new place.
  const facts = new Set<string>();
  const out: Array<{ item: HubDraftItem; held: boolean; stage?: LifecyclePhase }> = [];
  const walk = [
    ...plan.apply.filter((i) => !i.freePart).map((item) => ({ item, held: false })),
    ...plan.refused.map((item) => ({ item, held: true })),
  ];
  for (const c of walk) {
    const i = c.item;
    if (i.kind === 'widget' && i.field === 'stage_order' && i.stages) {
      for (const stage of i.stages) {
        if (facts.has(`order:${stage}`)) continue;
        facts.add(`order:${stage}`);
        out.push({ ...c, stage });
      }
      continue;
    }
    /* 🔤 …and the logo is ONE change: the Logo Maker writes its drawing (`monogram_custom_svg`) and the design it was made
       from (`monogram_studio_config`) together, so one logo read as "Apply 2 changes" (Walkthrough 5 C1, 1 Dec 2026). */
    const fact =
      i.kind === 'event'
        ? (hubDraftFactOf(i.column) ?? (i.column === 'monogram_custom_svg' || i.column === 'monogram_studio_config' ? 'logo' : null))
        : i.kind === 'widget' && i.field === 'venue'
          ? 'venues'
          : null;
    if (fact && facts.has(fact)) continue;
    if (fact) facts.add(fact);
    out.push(c);
  }
  return out;
}

/**
 * ↺ RULING B (owner 2026-10-18): ↺ takes back only YOUR OWN steps (`lib/hub-draft-authors.ts`). A step ↺ may take back
 * for `me`: one `me` made, or one nobody is recorded for (before the record). `me` unknown (the dev lab): every step.
 */
export function isOwnStep(by: string | undefined, me: string | undefined): boolean {
  return me === undefined || by === undefined || by === me;
}
/** ↺ Is there a step `me` may take back? Step k left state k (`history`, then now); the oldest state's own step is gone. */
export function hubDraftCanUndoOwn(draft: HubDraft | null, me?: string): boolean {
  if (!draft) return false;
  const states: HubDraftState[] = [...draft.history, draft];
  for (let k = states.length - 1; k >= 1; k -= 1) if (isOwnStep(states[k]!.by, me)) return true;
  return false;
}

export function summarizeHubDraft(draft: HubDraft | null, live: HubLiveState, ownsPro: HubOwnershipLike, me?: string): HubDraftSummary {
  if (!draft) return { hasChanges: false, changeCount: 0, proCount: 0, canUndo: false };
  const plan = planHubDraftApply(draft, live, ownsPro);
  const changeCount = hubDraftCountedChanges(plan).length;
  return {
    hasChanges: changeCount > 0,
    changeCount,
    proCount: plan.refused.length,
    // ↺ Greyed when no step left is yours (ruling B) — the other host's steps are theirs to take back.
    canUndo: hubDraftCanUndoOwn(draft, me),
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
   THE ONE ACTION'S VOCABULARY (types only — a 'use server' file exports only
   async functions, so its shapes live here)
   ═══════════════════════════════════════════════════════════════════════════ */

/**
 * `drop` (owner 2026-09-28, the Apply sheet): take ONE named Pro effect off the
 * draft (`lib/hub-pro-effects.ts`), recomputed from the stored draft — the
 * sheet sends only the effect's id.
 */
/**
 * `date_change` — THE CLASHING-DATE FLOW's couple side (owner 2026-10-01): the
 * one confirm "Ask them to move or unlock?" and Home's withdraw · keep waiting ·
 * drop that supplier (`action`, `lib/date-change.ts`). It rides this action
 * rather than a new export (the server-action budget); it never writes the
 * live page — the date goes live only through `apply`.
 */
/**
 * ✓ NO `undo`, NO `history` (owner 10 Dec 2026, "Yes, build both" — drawing PR #8962, the seat plan's concept): Undo
 * and the History list left the Maker, so their two intents are retired; `restore` (Discard changes) is the way back.
 * No new intent — the server-action cap only goes down.
 */
/** `peek` — 🎁 the couple's "Peek now" (owner 2026-11-13, "SIX CALLS SETTLED" (6)): written at once, never drafted. */
export const HUB_DRAFT_INTENTS = ['save', 'apply', 'restore', 'reset', 'drop', 'date_change', 'peek'] as const;
export type HubDraftIntent = (typeof HUB_DRAFT_INTENTS)[number];

export function isHubDraftIntent(v: unknown): v is HubDraftIntent {
  return typeof v === 'string' && (HUB_DRAFT_INTENTS as readonly string[]).includes(v);
}

/** The Apply sheet's "Remove Pro changes": the `effect` a `drop` carries to take EVERY held Pro effect off the draft. */
export const HUB_DROP_ALL_PRO = '*';

/** Why Apply held a key back. */
export type HubDraftRefusal =
  | 'needs_pro'
  /** 📵 The store shell where Apple does not sell Pro: held, said neutrally — never "on the web" (anti-steering, 3.1.1). */
  | 'waits_for_pro'
  | 'not_your_photo'
  /** 🎵 A drafted song from "Our music" whose track is no longer published. */
  | 'song_off_the_list'
  | 'empty_section'
  | 'missing_section'
  /** 🕒 A ceremony time with no day to stand on (the event's date is not a single day). */
  | 'needs_a_day'
  /** 🚶 A drafted march move the server refused at Apply — the moves before it went live, the rest were dropped. */
  | 'march_stopped'
  /** 💎 A drafted custom address someone else took (or a word we keep) since it was typed. */
  | 'address_taken';

export type HubDraftActionResult =
  | {
      ok: true;
      intent: HubDraftIntent;
      /** Keys written to the live page (apply only). */
      applied: number;
      /** Keys held back, each with a sentence-ready label and a reason (apply only). */
      held: Array<{ label: string; reason: HubDraftRefusal }>;
      /**
       * ⚡ The Apply bar as it stands after this save — only when the save asked
       * for it (`HUB_DRAFT_BAR_FIELD`, `lib/maker-refresh.ts`). A pick the bridge drew owes the Maker no
       * render (`lib/maker-refresh.ts`), so the toolbar's count comes from here.
       */
      bar?: HubDraftBarLive;
      /** ↺ The stamp of the draft state this answer left (save · undo · reset) — `lib/hub-draft-stamp.ts`. */
      stamp?: string;
      /** ↺ A drawn undo only: the state it stepped back FROM was the one the Maker expected (`expect`). */
      matched?: boolean;
      /** `date_change` only: what happened, in words ("Asked. Your date stays as it is…"). */
      message?: string;
      /**
       * 👥 `save` only: another screen's change reached this save (`lib/hub-draft-rebase.ts`). `merged` holds the values
       * that now differ from what this screen sent — what it must show — and `clashed` the ones both screens changed
       * (this save's value was kept). The screen shows them with one calm line (`TWO_SCREENS_NOTE`).
       */
      elsewhere?: { merged: HubDraftPatch; clashed: string[]; note: string };
    }
  | {
      ok: false;
      intent: HubDraftIntent | null;
      error: string;
      /**
       * 🗓 A day or month a BOOKED supplier cannot do was refused at the pick
       * (`lib/date-clash.server.ts`): each supplier that clashes, and where to
       * ask them to move or unlock. `error` is the plain reason.
       */
      clash?: DateClash[];
    };

/**
 * What the toolbar re-reads after a save (`hubDraftBarAfterSave`): the count for
 * a couple WITHOUT Pro and for one WITH it — the save never asks which this
 * viewer is (the view switch must never reach a server action), the toolbar
 * picks with the render's own answer — plus the Pro effects and their price
 * for the couple without it.
 */
export type HubDraftBarLive = {
  free: HubDraftSummary;
  /** Everything owned. 💎 A part owner's half is DERIVED from `free` by the parts each held line needs (`hubSummaryFor`). */
  owned: HubDraftSummary;
  proEffects: HubProEffectView[];
  priceLabel: string | null;
  /** When the save had landed (ms) — a render that read the draft before this never replaces it (`renderReadAfterSave`). */
  at?: number;
};

/**
 * Did this render read the draft after the save landed? Only then does its count replace the save's own. Answers do not
 * come back in the order they set out: a render that read before ✓ Done, arriving after it, put "1 waiting" back beside
 * "now live". Kept by WHEN IT READ, never by when it arrived.
 */
export function renderReadAfterSave(readAt: number | undefined, savedAt: number | undefined): boolean {
  return readAt !== undefined && savedAt !== undefined && readAt > savedAt;
}

/**
 * 📣 WHAT AN ACTION SAYS BACK — in the toolbar's own status line, never by
 * opening a box. Owner, live phone test 2026-10-02: the draft panel ("Reset
 * Save the Date…") opened by itself after Apply, would not close, and came back
 * after the next Apply. The panel now opens ONLY from ⋯ › "Reset this stage…";
 * an outcome worth reading is said beside Apply instead — an error, a key Apply
 * held back, Reset's note — so nothing is ever silent and nothing pops up.
 * (Replaces `hubDraftPanelStaysOpen`, which opened the panel on these.)
 */
export type HubDraftOutcome =
  | { kind: 'error'; text: string }
  | { kind: 'live' }
  | { kind: 'held'; held: ReadonlyArray<{ label: string; reason: HubDraftRefusal }> }
  | { kind: 'reset' }
  | null;

export function hubDraftOutcome(result: HubDraftActionResult | null): HubDraftOutcome {
  if (!result) return null;
  if (!result.ok) return { kind: 'error', text: result.error };
  if (result.intent === 'reset') return { kind: 'reset' };
  if (result.intent !== 'apply') return null;
  return result.held.length > 0 ? { kind: 'held', held: result.held } : { kind: 'live' };
}

/**
 * 📵 AN ACTION THAT NEVER ANSWERED IS A REFUSAL, SAID — never a crash.
 *
 * Measured 2026-10-11 at 375 px, on the Maker's own bar: with the phone offline, one tap on ↺ Undo replaced the WHOLE
 * Maker with the app's error screen ("Something on our end didn't work."). The bar awaited the server action inside a
 * transition with nothing to catch it, so a request that could not leave (no signal, a tunnel, a lapsed connection)
 * threw into React and took the page — the canvas, the tools and every unsaved field on screen — with it. ✓ Apply
 * and Restore went the same way.
 *
 * `send` is the action call. An answer is returned as it came; a throw becomes the refusal every other failure of
 * this action already is (`HUB_DRAFT_SAVE_FAILED_MESSAGE` — "your draft is kept": the draft is on the server, and a
 * request that never left changed nothing there), which the bar says beside ✓ (`hubDraftOutcome`) and stays usable.
 */
export async function hubDraftAnswer(intent: HubDraftIntent | null, send: () => Promise<HubDraftActionResult>): Promise<HubDraftActionResult> {
  try {
    return await send();
  } catch {
    return { ok: false, intent, error: HUB_DRAFT_SAVE_FAILED_MESSAGE };
  }
}

/** Which typed fact (the names, the date, the name style, the venues, the ceremony time) an `events` key carries — null for every other column. */
export function hubDraftFactOf(column: HubDraftEventColumn): HubDraftFact | null {
  return (HUB_DRAFT_FACT_GROUP as Partial<Record<string, HubDraftFact>>)[column] ?? null;
}

/** A sentence-ready name for each draftable `events` column. */
export const HUB_DRAFT_EVENT_LABEL: Record<HubDraftEventColumn, string> = {
  rsvp_backdrop: 'The RSVP backdrop',
  landing_page_hero_image_url: 'Your hero photo',
  std_reveal_template: 'Your reveal',
  monogram_custom_svg: 'Your logo',
  monogram_studio_config: 'Your logo design',
  reveal_stages: 'Where your reveal plays',
  std_reveal_effects: 'Your reveal’s effects',
  std_background: 'Your Save the Date film’s background',
  site_bg_color: 'Your background colour',
  site_button_color: 'Your button colour',
  site_art_direction: 'Candlelight',
  site_font_key: 'Your typeface',
  site_magic_traveller: 'Your logo travelling to the bar',
  site_button_style: 'Your buttons',
  site_roles: 'Your fonts',
  invite_theme: 'Your theme',
  role_palette: 'Your Mood Board colours',
  site_bg_music_r2_key: 'Your background music',
  site_bg_music_enabled: 'Background music on or off',
  landing_page_hero_video_r2_key: 'Your hero video',
  our_photos: 'Your photos',
  style_preferences: 'Your QR code',
  special_message: 'Your special message',
  what_to_bring: 'Your reminders',
  love_story: 'Your Love Story',
  together_since: 'Together since',
  dress_code_config: 'Your dress code',
  photo_moments_config: 'Your camera cues',
  rsvp_ask_config: 'What you ask your guests',
  // The names are ONE change, however many columns carry them.
  display_name: 'Your names',
  bride_name: 'Your names',
  groom_name: 'Your names',
  print_details: 'Your name style',
  role_names: 'Your entourage headings',
  pabuya_message: 'Your thank-you message',
  guest_list_edit_deadline: 'Your reply-by date',
  // The venues are ONE change however many columns carry them.
  std_film_ceremony_name: 'Your venues',
  ceremony_venue_address: 'Your venues',
  ceremony_venue_latitude: 'Your venues',
  ceremony_venue_longitude: 'Your venues',
  std_film_venue_name: 'Your venues',
  venue_address: 'Your venues',
  venue_latitude: 'Your venues',
  venue_longitude: 'Your venues',
  std_film_venue_city: 'Your venues',
  ceremony_time: 'Your ceremony time',
  papic_on: 'Photos from guests',
  gifts_on: 'Gifts',
  logo_wanted: 'Do you want a logo',
  cover_photo_wanted: 'Your event photo',
  qr_shown: 'Your event QR',
  main_colours: 'Your colours',
};

/** A sentence-ready name for each fixed part whose style is drafted. */
export const FIXED_STYLE_LABEL: Record<StyledScene, string> = {
  entourage: 'The entourage',
  find_your_seat: 'Find your seat',
  photos_of_you: "Each guest's own photos",
  announcements: 'Announcements',
  live_hub: 'The live hub',
  /* 🎨 The parts' own (owner 2026-10-07, `lib/scene-styles-parts.ts`). */
  hero_names: 'The names',
  hero_date: 'The date',
  hero_venue: 'The place',
  hero_mark: 'The logo',
  hero_eyebrow: 'The title',
  gifts: 'E-Gifts',
  my_role: 'Your role',
  my_wear: 'What to wear',
  my_arrive: 'Arrive by',
  my_guests: 'Coming with you',
};

/** A sentence-ready name for one draft key. */
/** `who` — the event's type and register, so the march reads the event's own name (`marchWord`). Absent: a wedding's. */
export function hubDraftItemLabel(
  item: HubDraftItem,
  sectionLabel: (t: WidgetType) => string,
  who: { solemn?: boolean; eventType?: string | null } = {},
): string {
  if (item.kind === 'event') {
    // 🎫 The drafted print settings say which one they hold — the ticket style, the name style or both.
    if (item.column === 'print_details' && isPlainObject(item.value)) {
      const pass = HUB_DRAFT_PASS_DESIGN_KEY in item.value;
      const name = HUB_DRAFT_PRINT_DETAILS_KEY in item.value;
      const opening = HUB_DRAFT_OPENING_LINE_KEY in item.value;
      if (PARENT_NAMES_KEY in item.value) return pass || name || opening ? 'Your parents’ names and print settings' : 'Your parents’ names';
      if (opening && !pass && !name) return 'Your opening line';
      if (pass && !name) return opening ? 'Your ticket style and opening line' : 'Your ticket style';
      if (pass && name) return opening ? 'Your name style, ticket style and opening line' : 'Your name style and ticket style';
      if (name && opening) return 'Your name style and opening line';
    }
    if (item.column === 'style_preferences' && isPlainObject(item.value) && !(QR_STYLE_PREF_KEY in item.value) && item.value.block_looks) return 'How your blocks look';
    if (item.column === 'style_preferences' && isPlainObject(item.value) && !(QR_STYLE_PREF_KEY in item.value) && SCENE_ACCENTS_PREF_KEY in item.value) return 'Your accents';
    return HUB_DRAFT_EVENT_LABEL[item.column];
  }
  if (item.kind === 'editorial') return postEventItemLabel(item.item);
  // 🕯 A wake's entourage section is its pallbearers (owner 31 Dec 2026, `entourageWord`).
  if (item.kind === 'fixed-style') return `${item.scene === 'entourage' ? entourageWord(who.solemn).the : FIXED_STYLE_LABEL[item.scene]} · its style`;
  if (item.kind === 'march') return marchWord(who.eventType, who.solemn);
  if (item.kind === 'address') return `Your address · ${item.value}`;
  if (item.field === 'main') return 'Behind every scene';
  if (item.field === 'music') return 'Your music button';
  if (item.field === 'std_lead') return 'Save the Date · Film or Photos';
  if (item.field === 'photos_heading') return 'Photos · its heading';
  if (item.field === 'custom') return `${sectionLabel(item.widgetType)} · its words`;
  if (item.field === 'venue') return 'Your venues';
  if (item.field === 'removed') return `${sectionLabel(item.widgetType)} · deleted for good`;
  const what =
    item.field === 'mode' || item.field === 'is_visible' || item.field === 'stage_show' || item.field === 'part_show'
      ? 'shown or hidden'
      : item.field === 'display_order' || item.field === 'stage_order'
        ? 'its place'
        : 'how it looks';
  return `${sectionLabel(item.widgetType)} · ${what}`;
}
