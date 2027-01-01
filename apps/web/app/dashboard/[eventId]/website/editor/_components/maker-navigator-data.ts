/**
 * THE NAVIGATOR'S DATA — built on the server by the editor page and handed to
 * `MakerWork` as plain values (no functions cross, no icons).
 *
 *   · `stageLists` — for each of the four stages, what the canvas draws, in the
 *     order it draws it, plus the fold of what it leaves out and why
 *     (`lib/maker-scene-list.ts`, which asks the page's own `resolveSiteBodyPlan`).
 *   · `fullOrders` — for each stage, every section on it (hidden and guest-only
 *     ones included) in the stage's drafted order (`stageRowOrder`): the list
 *     the move action swaps in, so a drag past hidden rows is counted right.
 *   · `stdLead` — the Save the Date's Film · Photos pick, or null where this
 *     kind of event has no film (then there is nothing to pick).
 *   · `minis` — a miniature of each section for its tile (owner 2026-09-25:
 *     *"shouldnt mobile mode also have mobile preview on navigation"*): the
 *     section's own title, its first line, and its ground (colour or photo).
 *     No iframe per tile — the words and the picture the section already has.
 */
import { entourageWord } from '@/lib/entourage-word';
import { WEDDING_LOOK_SAMPLE_WORDS, type LookSampleWords } from '@/lib/hub-part-words';
import { isWidgetType, widgetInPhase, type InvitationWidgetRow, type LifecyclePhase, type WidgetType } from '@/lib/invitation-widgets';
import { stageRowOrder, stdShows, storedStdLead, type StdLead } from '@/lib/stage-scenes';
import { PUBLIC_STAGE_ORDER } from '@/lib/public-site-stage-labels';
import { makerStageLists, type MakerStageList, type MakerStageInput } from '@/lib/maker-scene-list';
import { buildGuestsSeeTable, buildStageEyes, type StageEye } from '@/lib/guests-see-build';
import type { GuestsSeeTable } from '@/lib/guests-see-table';
import { sanitizeHubCanvas, resolveHubBackground, hubBackgroundIsMedia, hubBackgroundTint } from '@/lib/hub-canvas';
import { sanitizeCustomSection, isCustomSectionType } from '@/lib/custom-sections';
import { SCENE_TEMPLATES } from '@/lib/scene-templates';
import { detailsFactOfScene, sceneBoundText } from '@/lib/details-bound';
import { loveStoryScenes } from '@/lib/love-story-moments';
import type { PostEventMakerRead } from '@/lib/post-event-scenes';
import type { PostEventArrangement } from '@/lib/post-event-draft';
import { postEventLookKey, postEventStyleHome } from '@/lib/post-event-styles';
import { postEventStyleOptions, resolvePostEventStyle } from '@/lib/post-event-style-resolve';
import { countNoun, formatCount } from '@/lib/format-number';

export type SceneMini = {
  eyebrow?: string;
  title: string;
  line?: string;
  /** A flat ground, `#rrggbb`. */
  ground?: string;
  /** A photo ground, already signed. */
  photoUrl?: string;
};

export type MakerNavigatorData = {
  stageLists: Record<LifecyclePhase, MakerStageList>;
  fullOrders: Record<LifecyclePhase, string[]>;
  stdLead: StdLead | null;
  minis: Record<string, SceneMini>;
  /** The theme's page ground / ink / accent, for tiles with no ground of their own. */
  tint: { canvas: string; ink: string; accent: string };
  /** 🗂 The "What guests see" table (`lib/guests-see-build.ts`) — every scene on every stage, as the page decides it. */
  guestsSee: GuestsSeeTable;
  /** 👁 For the eye: each scene's place in each stage's list with no choice stored, and the choice stored (`buildStageEyes`). */
  stageEye: Record<LifecyclePhase, Partial<Record<WidgetType, StageEye>>>;
  /**
   * 📖 Does this event type have an "Our Love Story" page at all? False for a
   * type with no two named people (`resolveWeddingOnlyParts` love_story) — a
   * birthday's Page ▾ never offers it, as its guest bar never does.
   */
  hasStory: boolean;
  /**
   * 📖 POST EVENT (Maker Phase 8) — when the story was written, or that its
   * scenes could not be read (then the one "story after the day" tile stands
   * in, and the navigator SAYS the list is unavailable). Null before the day.
   */
  postEvent:
    | {
        generatedAt: string;
        /** 🕰 False before the day — the scenes wait, and nothing was written. */
        dayHappened: boolean;
        /** Live with the draft laid over it — what the Post Event controls edit. */
        arrangement: PostEventArrangement;
        /**
         * 🎨 The style each scene is DRAWN in (its pick, else the default) — only
         * for scenes the registry gives styles; absent = shipped block, no parts.
         * Resolved HERE, on the server, so the Maker's client never loads the
         * style registry (`lib/post-event-style-resolve.ts`).
         */
        styles: Record<string, string>;
        /** 🎁 The couple's "Peek now" (`events.chapters_peek`) — null when it could not be read. */
        chaptersPeek: boolean | null;
      }
    | 'unreadable'
    | null;
};

const firstLine = (s: unknown, max = 70): string | undefined => {
  if (typeof s !== 'string') return undefined;
  const line = s.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  if (!line) return undefined;
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

export function buildMakerNavigatorData(input: {
  plan: Omit<MakerStageInput, 'stage'>;
  sectionRows: readonly InvitationWidgetRow[];
  /** The cover tile's line on top, in this event's words (`lookSampleWords`). Absent: a wedding's. */
  sampleWords?: LookSampleWords;
  tint: MakerNavigatorData['tint'];
  facts: {
    names: string | null;
    dateLabel: string | null;
    daysToGo: number | null;
    venueName: string | null;
    venueAddress: string | null;
    firstBlock: { label: string; time: string | null } | null;
    dressTitle: string | null;
    dressLine: string | null;
    photoMomentsLine: string | null;
    specialMessage: string | null;
    whatToBring: string | null;
    loveStory: unknown;
    entourageCount: number | null;
    heroPhotoUrl: string | null;
    firstGalleryUrl: string | null;
  };
  /** ref → signed URL, for section photo grounds (the page already signed them). */
  photoUrls: Readonly<Record<string, string>>;
  /** Post Event's compiled scenes (`readPostEventForMaker`) — null before the day. */
  postEvent?: PostEventMakerRead | null;
}): MakerNavigatorData {
  const { facts } = input;
  const minis: Record<string, SceneMini> = {};

  minis['f:hero'] = {
    eyebrow: (input.sampleWords ?? WEDDING_LOOK_SAMPLE_WORDS).eyebrow ?? undefined,
    title: facts.names ?? 'Your names',
    line: facts.dateLabel ?? undefined,
    photoUrl: facts.heroPhotoUrl ?? undefined,
  };
  minis['f:film'] = { eyebrow: 'Save the date', title: facts.names ?? 'Your names', line: facts.dateLabel ?? undefined, photoUrl: facts.heroPhotoUrl ?? undefined };
  minis['f:editorial'] = { eyebrow: 'After the day', title: 'The story after the day', line: facts.names ?? undefined };
  minis['f:entourage'] = {
    eyebrow: 'Standing with us',
    // 🕯 A wake's role-holders are its pallbearers (`entourageWord`).
    title: entourageWord(input.plan.solemn).the,
    line: facts.entourageCount && facts.entourageCount > 0 ? `${formatCount(facts.entourageCount)} with a role` : undefined,
  };
  minis['f:story'] = { eyebrow: 'Our story', title: 'How it began', line: undefined };
  // 🏠 The Invitation's Welcome page (owner 2026-09-30).
  minis['f:look'] = { eyebrow: 'What to wear', title: "Your guest's look" };
  minis['f:gifts'] = { eyebrow: 'E-Gifts', title: 'E-Gifts' };

  const byType: Partial<Record<WidgetType, SceneMini>> = {
    countdown: { eyebrow: 'Counting down', title: facts.daysToGo !== null ? countNoun(facts.daysToGo, 'day', 'days') : 'Countdown', line: facts.dateLabel ?? undefined },
    schedule: {
      eyebrow: 'Run of show',
      title: facts.firstBlock?.label ?? 'Run of show',
      line: facts.firstBlock?.time ?? undefined,
    },
    venue_map: { eyebrow: 'The venue', title: facts.venueName ?? 'The venue', line: facts.venueAddress ?? undefined },
    dress_code: { eyebrow: 'Dress code', title: facts.dressTitle || 'Dress code', line: facts.dressLine ?? undefined },
    photo_moments: { eyebrow: 'Savour the moments', title: 'Photo moments', line: facts.photoMomentsLine ?? undefined },
    tier_comparison: { eyebrow: 'Your access', title: 'Two ways to celebrate' },
    special_message: { eyebrow: 'A message', title: firstLine(facts.specialMessage, 40) ?? 'Special message', line: undefined },
    what_to_bring: { eyebrow: 'Reminders', title: firstLine(facts.whatToBring, 40) ?? 'Reminders' },
    our_photos: { eyebrow: 'Your photos', title: 'Photos you add', photoUrl: facts.firstGalleryUrl ?? undefined },
    our_love_story: (() => {
      const first = loveStoryScenes(facts.loveStory)[0];
      return { eyebrow: first?.chapterLabel ?? 'Love story', title: first ? firstLine(first.line, 40) ?? 'Love story' : 'Love story moments', line: first?.when || undefined };
    })(),
    event_details: { eyebrow: 'Event details', title: facts.dateLabel ?? 'Event details' },
    your_photos: { eyebrow: 'Memories of you', title: 'Photos of each guest' },
  };

  for (const row of input.sectionRows) {
    const canvas = sanitizeHubCanvas(row.config_json);
    const bg = resolveHubBackground(canvas);
    /* 🔗 A scene bound to Details' message shows ITS words — its own version
       where the couple chose "Just this scene", else Details' (`sceneBoundText`,
       the rule the guest page draws by). The tile used to show Details' value
       for every bound scene, so a scene changed "just here" looked unchanged. */
    const boundMessage =
      detailsFactOfScene(row.widget_type, canvas) === 'message'
        ? sceneBoundText('message', canvas, facts.specialMessage).text
        : null;
    const base: SceneMini = isCustomSectionType(row.widget_type)
      ? (() => {
          const c = sanitizeCustomSection(row.config_json);
          const tpl = canvas.template ? SCENE_TEMPLATES[canvas.template]?.name : undefined;
          return { eyebrow: tpl ?? 'Your scene', title: c.title || tpl || 'Your own scene', line: firstLine(c.body || boundMessage) };
        })()
      : row.widget_type === 'special_message'
        ? { eyebrow: 'A message', title: firstLine(boundMessage, 40) ?? 'Special message' }
        : (byType[row.widget_type] ?? { title: row.widget_type });
    minis[`w:${row.widget_type}`] = {
      ...base,
      // A colour — flat or either glass — is the tile's ground.
      ...(hubBackgroundTint(bg) ? { ground: hubBackgroundTint(bg) as string } : {}),
      ...(hubBackgroundIsMedia(bg) && input.photoUrls[bg.media] ? { photoUrl: input.photoUrls[bg.media] } : {}),
    };
  }

  /* 📖 Post Event's scenes: each tile shows its template, what filled it — or,
     for a skipped one, why it is skipped. The cover wears the cover's picture
     (the hero until a post-event cover is chosen). */
  const pe = input.postEvent && input.postEvent.ok ? input.postEvent : null;
  for (const r of pe?.rows ?? []) {
    const tpl = r.template ? SCENE_TEMPLATES[r.template]?.name : null;
    /* 🎨 The scene's style names the tile — its own pick, or the default. */
    const home = postEventStyleHome(r.key);
    const picked = home
      ? sanitizeHubCanvas(input.sectionRows.find((w) => w.widget_type === home)?.config_json).style
      : pe?.arrangement.sceneLooks[postEventLookKey(r.key)]?.style;
    const opts = postEventStyleOptions(r.key);
    const styleName = (opts.find((o) => o.id === picked) ?? opts.find((o) => o.isDefault))?.name ?? null;
    minis[`p:${r.key}`] = {
      eyebrow:
        r.status === 'skipped'
          ? 'Skipped'
          : r.status === 'optional'
            ? 'Optional'
            : r.status === 'waiting'
              ? 'After the day'
              : (styleName ?? (r.open ? 'Opens full screen' : (tpl ?? 'Auto'))),
      title: r.name,
      line: r.status === 'auto' ? r.source : (r.note ?? undefined),
      ...(r.key === 'cover' && pe?.coverPhotoUrl ? { photoUrl: pe.coverPhotoUrl } : {}),
    };
  }

  /* 🗂 What the table and the eye are read from: the SAME rows and facts as the lists (the draft laid over them). */
  const seen = {
    widgets: input.plan.widgets,
    openBrowse: input.plan.openBrowse,
    weddingOnlyParts: input.plan.weddingOnlyParts,
    content: input.plan.content,
    solemn: input.plan.solemn,
    countdownPast: input.plan.countdownPast,
    hasEntourage: input.plan.hasEntourage,
    giftsOff: input.plan.giftsOff === true,
    giftsMode: input.plan.giftsMode,
  };
  return {
    hasStory: input.plan.weddingOnlyParts?.love_story !== false,
    postEvent: pe
      ? {
          generatedAt: pe.generatedAt,
          dayHappened: pe.dayHappened,
          arrangement: pe.arrangement,
          chaptersPeek: pe.chaptersPeek ?? null,
          styles: Object.fromEntries(
            pe.rows.flatMap((r) => {
              if (resolvePostEventStyle(r.key, null) === null) return [];
              const drawn = resolvePostEventStyle(r.key, pe.arrangement.sceneLooks[r.key]?.style);
              return drawn ? [[r.key, drawn]] : [];
            }),
          ),
        }
      : input.postEvent && !input.postEvent.ok
        ? 'unreadable'
        : null,
    stageLists: makerStageLists({
      ...input.plan,
      postEvent: pe?.rows ?? null,
      postEventStyled: (sceneKey) => resolvePostEventStyle(sceneKey, null) !== null,
    }),
    fullOrders: Object.fromEntries(
      PUBLIC_STAGE_ORDER.map((stage) => [
        stage,
        stageRowOrder(input.sectionRows, stage, (t, s) => isWidgetType(t) && widgetInPhase(t, s)).map((r) => r.widget_id),
      ]),
    ) as Record<LifecyclePhase, string[]>,
    stdLead:
      (input.plan.weddingOnlyParts?.save_the_date_film ?? true)
        ? stdShows(storedStdLead(input.plan.widgets), true)
        : null,
    minis,
    tint: input.tint,
    /* 🗂 "What guests see" (owner 2026-10-10): the table the sheet draws, read from the SAME rows and facts as the
       lists above (the draft laid over them), so the sheet, the navigator and the canvas are one answer. */
    guestsSee: buildGuestsSeeTable(seen),
    stageEye: buildStageEyes(seen),
  };
}
