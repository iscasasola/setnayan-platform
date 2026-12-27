/**
 * story-spine.tsx — the public page as the event's clock.
 *
 * Ported from `prototypes/story.html` · `01_The_Story.md` §1 + §3 + §6 + §7 ·
 * `08` step 2.1.
 *
 *     THE ROAD ──────────────┃ DAY 1 ┊ DAY 2 ─────────────┃ AFTER
 *     how the day was made   ┃ one segment per calendar day┃ what came after
 *
 * A server component. Everything a reader may not have is already GONE by the
 * time this runs: `redactStoryLayers` takes the withheld layers out of the
 * payload upstream, and `drawnBins` decides every bar's height. Nothing in here
 * re-asks "may they see it?" — a second opinion about that question is the
 * failure this repo has logged three separate times.
 *
 * ⚠ WHAT IT IS NOT, so nobody looks for it here. The six-stage light and the
 * floor-plan lens are S10; the eleven index tabs, find-in-this-day and Relive
 * are S11; the locked close, print and share are S12. This is the SPINE: the
 * cover, the dial, the road's dated entries, the days' minutes with their
 * layers, and the gaps drawn as gaps.
 */

import { type ReactElement, type ReactNode } from 'react';
import {
  afterX,
  blockAt,
  dayX,
  filmTimecode,
  formatClock,
  gapText,
  layOutDays,
  manilaInstantAt,
  manilaMinuteOfDay,
  mastheadEdition,
  roadX,
  venueStateAt,
  AFTER_BAND,
  DAY_BAND,
  ROAD_BAND,
  type SpineDay,
} from '@/lib/story-spine';
import { manilaDayOf } from '@/lib/story-day-window';
import {
  countForLayer,
  drawnBins,
  drawnHeat,
  guestLayerAdmits,
} from '@/lib/the-guests-layer-is-theirs-until-you-publish';
import {
  AFTER_STAGE,
  ROAD_STAGE,
  stageOfMinute,
  type StageColours,
  type StageIndex,
} from '@/lib/story-light';
import { STRANGER, type StoryViewer } from '@/lib/who-can-see-your-story';
import type { EventWords } from '../../_lib/event-words';
import type { DayChapter, EditorialData } from '../editorial/data';
import { SMALL_COUNTS_ARE_A_VERDICT } from '@/lib/story-room';
import { buildStoryIndex, type IndexAnchor } from '@/lib/story-index';
import { StoryClock, type DialBar, type DialLabel } from './story-clock';
import { StoryLens } from './story-lens';
import { StoryLight } from './story-light';
import { MinuteMedia } from './minute-media';
import { FindInThisDay } from './find-in-this-day';
import { Relive, type ReliveSlide } from './relive';
import { StoryIndex } from './story-index';
import { WereYouThere } from './were-you-there';
import { OpenUpScene } from '../editorial/open-up-layer';
import type { YourOwnDay } from '../../_lib/your-own-day.server';
import type { RoadFact, StorySpineFacts } from './spine-data';
import { ArrangedSheet } from './arranged-sheet';
import { placeSheetsOnDays, refsOnSheets, withoutPlacedMedia } from '@/lib/story-sheet';
import type { DrawnSheet } from '@/lib/story-pages';
import { countNoun } from '@/lib/format-number';
import { watchLiveOccasion } from '@/lib/watch-live-occasion';

/** The tallest a bar is drawn, in axis units. `BASELINE_Y` in the clock is 50. */
const MAX_BAR = 46;

/** How many hour stamps one day's segment may carry — see the note at the loop. */
const MAX_DAY_TICKS = 4;

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function longDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${MONTH_LONG[m - 1]} ${d}, ${y}`;
}

function shortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  if (!m || !d) return dateStr;
  return `${(MONTH_LONG[m - 1] ?? '').slice(0, 3).toUpperCase()} ${d}`;
}

/** A written minute of a day, placed. */
type Minute = {
  id: string;
  chapter: DayChapter;
  atMs: number;
  minuteOfDay: number;
  x: number;
};

/** A moment the host arranged by hand, placed on its day. */
type SheetEntryAt = {
  id: string;
  sheet: DrawnSheet;
  /** Where it sorts among the day's minutes; null = the top of the day. */
  atMs: number | null;
  /** The block's own start, for the stamp and the gaps. Null for a moment the host added. */
  minuteOfDay: number | null;
  /** Where the dial points for it — the borrowed instant for a host's own moment. */
  x: number | null;
};

export function StorySpine({
  data,
  facts,
  words,
  viewer = STRANGER,
  isSample,
  stages,
  monogram,
  actions,
  eventId,
  own,
  storyCard,
  sheets = [],
  makerMarkers = false,
  coverScene = null,
  hideRoad = false,
  you = 'here',
  keptUntil = null,
}: {
  data: EditorialData;
  facts: StorySpineFacts;
  words: EventWords;
  viewer?: StoryViewer;
  /**
   * A curated showcase story, not a real celebration. It says so ON THE COVER
   * (review finding) — buried in the colophon it is a disclosure nobody reaches,
   * on a page whose entire job is to look like somebody's real wedding.
   */
  isSample: boolean;
  /**
   * The six stages of the light, already derived and contrast-corrected.
   *
   * 🔑 DERIVED BY THE CALLER, NOT HERE, because the wrapper that WEARS them is
   * the caller's: the light has to reach the shipped sections below the spine
   * too, and a page painted only down to the clock would show a seam where one
   * ground meets another. Deriving in both places would be two answers to
   * "what colour is dusk".
   */
  stages: StageColours[];
  /** The event's own mark, already resolved by the shipped loader. */
  monogram: ReactNode;
  /** Share / print / the host's own door — the shipped controls, unchanged. */
  actions: ReactNode;
  /** The event this story is of — the consent controls write against it. */
  eventId: string;
  /**
   * THE READER'S OWN DAY, resolved from their signed Papic session upstream.
   *
   * 🔒 Never a name, never a lookup — owner ruling 2026-09-07. See
   * `_lib/your-own-day.server.ts`; a reader with no session arrives with
   * `signedIn: false` and the panel says so.
   */
  own: YourOwnDay;
  /** The shipped 9:16 card, or null until the story is published. */
  storyCard: { url: string; filenameBase: string } | null;
  /**
   * THE MOMENTS THE HOST ARRANGED BY HAND — step 5. Already gated by `loadStoryPages` (S3 + S14)
   * and empty for a story in Automatic, so an unarranged story renders exactly as before.
   */
  sheets?: readonly DrawnSheet[];
  /** 🧭 The Maker's canvas only — a hidden `p:you` marker for the navigator (Maker Phase 8). */
  makerMarkers?: boolean;
  /**
   * 🎞 THE FRONT PAGE, IN THE STYLE THE COUPLE PICKED (owner 2026-09-29,
   * "EVERY STYLE OF EVERY SCENE SHIPS") — drawn where the cover's own names,
   * sentence and facts stood, so the story never prints its name twice. The
   * mark, the edition, Relive, share and the sample / complete badges stay:
   * they are the cover's controls, not its title. Null → the shipped cover.
   */
  coverScene?: ReactNode;
  /**
   * 🛤 THE ROAD IS A SCENE NOW ("The Road to the Day", in the style the couple
   * picked, drawn right after the Front Page) — so the spine does not draw it a
   * second time. False → the shipped road, unchanged.
   */
  hideRoad?: boolean;
  /**
   * 📑 Where "Were you there?" is drawn: `here` (in the spine, after the
   * index), `none` (not in the spine), or `only` (the scene alone — the story
   * page draws it right after the film).
   */
  you?: 'here' | 'none' | 'only';
  /** 📸 "Full size until <date>" on the reader's own Were you there? (`fullSizeKeptUntil`). Null: no date to promise. */
  keptUntil?: string | null;
}): ReactElement {
  // A sample carries no audience and exists to be read — the same exemption the
  // shipped gate and `redactStoryLayers` both make, for the same reason.
  const guestOpen = data.audience ? guestLayerAdmits(data.audience, viewer) : true;

  // ── the days, and their minutes ───────────────────────────────────────────
  /*
    ONE PHOTOGRAPH, ONE PLACE — ON THE PAGE AS IN THE EDITOR. A photo the host put on a page is
    drawn there, so the minute it was taken in leaves it out of its own media rather than showing
    it twice, a hand's breadth apart. The minute itself stays, with its words and its layers —
    nothing a guest said is lost because the host moved a photograph.
  */
  const onSheets = refsOnSheets(sheets);
  const chaptersByDay = new Map<string, DayChapter[]>();
  for (const raw of data.dayChapters) {
    const c = withoutPlacedMedia(raw, onSheets);
    const day = c.atIso ? manilaDayOf(c.atIso) : null;
    if (!day) continue;
    const list = chaptersByDay.get(day);
    if (list) list.push(c);
    else chaptersByDay.set(day, [c]);
  }

  const dayDates =
    facts.dayDates.length > 0
      ? facts.dayDates
      : // No usable event date ⇒ no day window. The chapters still know which
        // Manila day they are on, so the spine uses theirs rather than drawing
        // nothing: a story with a missing date is still a story.
        Array.from(
          new Set([
            ...chaptersByDay.keys(),
            ...placeSheetsOnDays(sheets, []).map((p) => p.day),
          ]),
        ).sort();

  const days: SpineDay[] = layOutDays(
    dayDates.map((date) => ({
      date,
      minutes: (chaptersByDay.get(date) ?? [])
        .map((c) => manilaMinuteOfDay(c.atIso))
        .filter((m): m is number => m != null),
    })),
  );
  const dayByDate = new Map(days.map((d) => [d.date, d] as const));

  const minutesByDay = new Map<string, Minute[]>();
  for (const [date, chapters] of chaptersByDay) {
    const day = dayByDate.get(date);
    if (!day) continue;
    const placed: Minute[] = [];
    chapters.forEach((c, i) => {
      const m = manilaMinuteOfDay(c.atIso);
      const atMs = c.atIso ? Date.parse(c.atIso) : Number.NaN;
      if (m == null || !Number.isFinite(atMs)) return;
      placed.push({
        id: `minute-${date}-${i}`,
        chapter: c,
        atMs,
        minuteOfDay: m,
        x: dayX(day, m),
      });
    });
    placed.sort((a, b) => a.atMs - b.atMs);
    minutesByDay.set(date, placed);
  }
  // ── the pages the host arranged ─────────────────────────────────────────────
  const sheetsByDay = new Map<string, SheetEntryAt[]>();
  for (const p of placeSheetsOnDays(sheets, dayDates)) {
    const day = dayByDate.get(p.day);
    if (!day) continue;
    const at = p.atMs === null ? null : manilaMinuteOfDay(new Date(p.atMs).toISOString());
    const entry: SheetEntryAt = {
      id: `moment-${p.sheet.momentId.replace(/[^A-Za-z0-9_-]/g, '-')}`,
      sheet: p.sheet,
      atMs: p.atMs,
      minuteOfDay: p.timed ? at : null,
      x: at === null ? null : dayX(day, at),
    };
    const list = sheetsByDay.get(p.day);
    if (list) list.push(entry);
    else sheetsByDay.set(p.day, [entry]);
  }

  // ── the road, and after ───────────────────────────────────────────────────
  const roadStart = facts.roadStartMs;
  const roadEnd = facts.roadEndMs;
  const road = facts.road.filter((f) => guestOpen || f.layer !== 'guest');
  const roadPlaced = road.map((f) => ({
    fact: f,
    x: roadStart != null && roadEnd != null ? roadX(f.atMs, roadStart, roadEnd) : ROAD_BAND.x1,
  }));

  const afterStart = facts.after.length ? Math.min(...facts.after.map((f) => f.atMs)) : null;
  const afterEnd = facts.after.length ? Math.max(...facts.after.map((f) => f.atMs)) : null;
  const afterPlaced = facts.after.map((f) => ({
    fact: f,
    x:
      afterStart != null && afterEnd != null && afterEnd > afterStart
        ? afterX(f.atMs, afterStart, afterEnd)
        : (AFTER_BAND.x0 + AFTER_BAND.x1) / 2,
  }));

  // ── the dial ──────────────────────────────────────────────────────────────
  const bars: DialBar[] = [];
  const labels: DialLabel[] = [];
  const dividers: Array<{ x: number; dashed: boolean }> = [];

  /*
    THE ROAD'S BARS ARE NOT CAPTURE BARS, AND THE DIFFERENCE IS DELIBERATE.

    🔴 `story_dial_bucket_counts` is bounded to the event's OWN days by design
    (08 step 0.2) — that bound is the fix for the read that starved, and widening
    it to six months of pre-day captures would undo it. So nothing here has
    measured how many photographs were taken in the third week of October, and a
    bar drawn at a height would be a number we invented. The road draws a
    baseline rule with a MARK at each dated fact; tapping anywhere on it opens
    the fact it is nearest. Not "we have no data yet" — a different question,
    honestly unanswered.
  */
  const ROAD_BINS = 26;
  if (roadPlaced.length > 0) {
    const w = (ROAD_BAND.x1 - ROAD_BAND.x0) / ROAD_BINS;
    for (let i = 0; i < ROAD_BINS; i += 1) {
      const x = ROAD_BAND.x0 + i * w;
      const near = nearestBy(roadPlaced, x + w / 2);
      bars.push({
        x,
        w: w - 1.2,
        h: null,
        label: near ? `${near.fact.stamp} ${near.fact.stampSuffix}` : 'The road to the day',
        captures: null,
        place: null,
        future: false,
        unmeasured: true,
        nearId: near ? near.fact.key : null,
        nearLabel: near ? near.fact.title : null,
        // The road is drawn in weeks. It has no minute of any day.
        minuteOfDay: null,
      });
    }
    labels.push({ x: ROAD_BAND.x0 + 1, text: 'THE ROAD', kind: 'segment' });
    for (const r of roadPlaced) {
      labels.push({ x: r.x, text: r.fact.stamp, kind: 'mark' });
    }
  }

  // The day bins. Heights come from `drawnBins` and nowhere else.
  const drawn = drawnBins(facts.bins, {
    now: Date.now(),
    status: data.audience ?? 'published',
    viewer,
  });

  /*
    ── THE LENS'S HEAT, THROUGH THE SAME GATE AS THE BARS ──────────────────
    🔒 A COUNT OF PHOTOGRAPHS PER TABLE IS THE GUESTS' LAYER EXACTLY AS A BAR
    HEIGHT IS — the same fact asked per seat instead of per minute, under the
    same Q1 ruling. Gating the dial and forgetting the floor plan would have
    published the day's shape on the surface where it is easiest to read: a
    stranger could not see the bars, and could see which table was loudest.

    `drawnHeat` returns an EMPTY list when the layer is withheld, so the lens
    has nothing to draw rather than a plan of tables measured at zero — and it
    says so in words instead.
  */
  const heat = facts.heat.map((m) => ({
    atMs: m.atMs,
    tables: drawnHeat(m.tables, { status: data.audience ?? 'published', viewer }),
  }));
  const tallest = Math.max(1, ...drawn.map((b) => b.height ?? 0));

  for (const day of days) {
    const span = Math.max(1, day.endMin - day.startMin);
    const binW = ((facts.bucketMinutes / span) * (day.x1 - day.x0)) as number;
    let drewAny = false;
    for (const bin of drawn) {
      if (manilaDayOf(new Date(bin.at).toISOString()) !== day.date) continue;
      const m = manilaMinuteOfDay(new Date(bin.at).toISOString());
      if (m == null || m < day.startMin || m >= day.endMin) continue;
      const near = nearestMinute(minutesByDay.get(day.date) ?? [], m);
      const state = venueStateAt(bin.at, facts.blocks);
      const block = blockAt(bin.at, facts.blocks);
      const clock = formatClock(m);
      bars.push({
        x: dayX(day, m),
        w: Math.max(0.8, binW - 0.6),
        h:
          bin.height == null
            ? null
            : bin.height === 0
              ? 0.8
              : Math.max(2, (bin.height / tallest) * MAX_BAR),
        label: `${shortDate(day.date)} · ${clock.t} ${clock.ap}`,
        captures: bin.captures,
        place: block?.location ?? (state === 'no_venue' ? null : (block?.label ?? null)),
        future: bin.future,
        unmeasured: false,
        nearId: near?.id ?? null,
        nearLabel: near ? minuteHeadline(near) : null,
        minuteOfDay: m,
      });
      drewAny = true;
    }

    /*
      NOTHING WAS COUNTED FOR THIS DAY. A showcase fixture, or an event whose
      aggregate could not be read. The day still gets a strip, because the dial
      is where a reader learns the day exists and how to reach its minutes —
      but every bar is a BASELINE TICK carrying `unmeasured`, so the sheet says
      "nothing was counted here" rather than the sentence about a count sitting
      behind a gate. There is no number behind a gate; there is no number.
    */
    if (!drewAny) {
      const ticks = Math.max(6, Math.min(60, Math.round(span / Math.max(5, facts.bucketMinutes))));
      const w = (day.x1 - day.x0) / ticks;
      for (let i = 0; i < ticks; i += 1) {
        const m = day.startMin + (i / ticks) * span;
        const near = nearestMinute(minutesByDay.get(day.date) ?? [], m);
        const clock = formatClock(m);
        bars.push({
          x: day.x0 + i * w,
          w: Math.max(0.8, w - 0.6),
          h: null,
          label: `${shortDate(day.date)} · ${clock.t} ${clock.ap}`,
          captures: null,
          place: blockAt(manilaInstantAt(day.date, m), facts.blocks)?.label ?? null,
          future: false,
          unmeasured: true,
          nearId: near?.id ?? null,
          nearLabel: near ? minuteHeadline(near) : null,
          minuteOfDay: m,
        });
      }
    }
    labels.push({ x: day.x0 + 1, text: shortDate(day.date), kind: 'segment' });
    /*
      Hour ticks, thinned to AT MOST FOUR per day.

      ⚠ THE COUNT IS DECIDED BY THE TYPE, NOT BY THE HOURS. At the 12px
      legibility floor a stamp like "7:12" is about 30px wide, and one day's
      segment is roughly 215px on a 375px phone — so eleven hourly ticks are
      eleven overlapping smudges. Four is what fits with clear air between
      them, and the reader loses nothing: every minute in between is still on
      the strip and still opens.
    */
    const step = Math.max(60, Math.ceil(span / MAX_DAY_TICKS / 60) * 60);
    for (let m = Math.ceil(day.startMin / step) * step; m < day.endMin; m += step) {
      labels.push({ x: dayX(day, m), text: formatClock(m).t, kind: 'tick' });
    }
    if (day.x0 > DAY_BAND.x0) dividers.push({ x: day.x0 - 6, dashed: true });
  }
  if (days.length > 0) dividers.push({ x: DAY_BAND.x0 - 6, dashed: false });

  if (afterPlaced.length > 0) {
    const w = (AFTER_BAND.x1 - AFTER_BAND.x0) / Math.max(1, afterPlaced.length);
    afterPlaced.forEach((a, i) => {
      bars.push({
        x: AFTER_BAND.x0 + i * w,
        w: w - 1.2,
        h: null,
        label: `${a.fact.stamp} ${a.fact.stampSuffix}`,
        captures: null,
        place: null,
        future: false,
        unmeasured: true,
        nearId: a.fact.key,
        nearLabel: a.fact.title,
        // `After` is drawn in months. Same reason as the road.
        minuteOfDay: null,
      });
    });
    labels.push({ x: AFTER_BAND.x1 - 1, text: 'AFTER', kind: 'segment' });
    dividers.push({ x: AFTER_BAND.x0 - 5, dashed: false });
  }

  bars.sort((a, b) => a.x - b.x);

  // ── the cover's four facts ────────────────────────────────────────────────
  //
  // Captures and voices are the guests'; films and days told are the host's own
  // (§2). `countForLayer` renders a withheld one as an ABSENCE, never as zero —
  // "0 captures" is a claim about the day, and it is a false one while the
  // photographs sit behind the gate.
  const voices =
    data.kwentoQuotes.length + (data.guestColumns?.length ?? 0) + challengeAnswersFor(data, words).length;
  const daysTold =
    roadStart != null && roadEnd != null
      ? Math.max(1, Math.round((roadEnd - roadStart) / 86_400_000)) + days.length
      : days.length;

  const coverFacts: Array<{ n: number | null; label: string }> = [
    {
      n: countForLayer(data.metrics.photos, guestOpen),
      label: plural(data.metrics.photos, 'capture', 'captures'),
    },
    {
      n: facts.broadcasts.length,
      label: plural(facts.broadcasts.length, 'live film', 'live films'),
    },
    { n: countForLayer(voices, guestOpen), label: plural(voices, 'voice', 'voices') },
    { n: daysTold, label: plural(daysTold, 'day told', 'days told') },
  ];

  const opening = roadPlaced[0]?.fact ?? null;

  /*
    ═══ S11 · THE INDEX, THE SEARCH, RELIVE, AND ONE PERSON'S OWN DAY ═══════
    `01` §3.6 + §3.7 + §8 · `08` steps 2.4 + 2.5.

    🔑 EVERYTHING BELOW IS DERIVED FROM WHAT THIS FILE HAS ALREADY PLACED. The
    anchors are the minutes and road facts that are rendered a few lines down,
    so an index item cannot point at a minute that is not on the page and the
    search cannot offer a jump the dial cannot make. Nothing re-reads the
    database and nothing re-asks who this reader is: `data` came in redacted.
  */
  const windowMs = Math.max(5, facts.bucketMinutes) * 60_000 * 3;

  const anchors: IndexAnchor[] = [
    ...roadPlaced.map((r) => ({
      id: r.fact.key,
      atMs: r.fact.atMs,
      stamp: r.fact.stamp,
      suffix: r.fact.stampSuffix,
      label: r.fact.title,
      hour: null,
    })),
    ...[...minutesByDay.values()].flat().map((m) => ({
      id: m.id,
      atMs: m.atMs,
      stamp: formatClock(m.minuteOfDay).t,
      suffix: formatClock(m.minuteOfDay).ap,
      label: m.chapter.title ?? `${formatClock(m.minuteOfDay).t} ${formatClock(m.minuteOfDay).ap}`,
      hour: Math.floor(m.minuteOfDay / 60),
    })),
    ...afterPlaced.map((a) => ({
      id: a.fact.key,
      atMs: a.fact.atMs,
      stamp: a.fact.stamp,
      suffix: a.fact.stampSuffix,
      label: a.fact.title,
      hour: null,
    })),
  ].sort((x, y) => x.atMs - y.atMs);

  const msOf = (iso: string | null): number | null => {
    if (!iso) return null;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : null;
  };

  const indexTabs = buildStoryIndex({
    guestOpen,
    anchors,
    windowMs,
    /*
      ⚠ THE UNTIMED FALLBACK, AND WHY IT IS NOT A `?? []`. `galleryCaptures`
      carries the shutter time and exists only where the loader resolved Papic
      rows — the six curated SAMPLES carry `galleryPhotos` and no times at all,
      and a plain `?? []` printed "Nothing was shot at this wedding" across a
      showcase story whose gallery is full. An absent or empty timed list means
      "this loader did not carry times", never "there were none", so the index
      falls back to the photographs the page is already showing and files them
      under "before the day", which is the honest answer to a question nobody
      can answer for them.

      🔒 It cannot leak: for a reader the layer is withheld from, BOTH arrays
      were emptied by `redactStoryLayers` before this ran.
    */
    captures: (data.galleryCaptures?.length
      ? data.galleryCaptures
      : data.galleryPhotos.map((url) => ({ url, atMs: null }))
    )
      .map((c) => ({
        url: c.url,
        atMs: c.atMs,
        caption: null as string | null,
        hour: null as string | null,
      }))
      /*
        FROM THE SUPPLIERS — the captures tab's third filter (`01` §3.6). Day-of
        media a shop submitted for this celebration. It carries no shutter time,
        so it is filed under its own chip rather than guessed onto an hour, and
        it keeps the shop's name as its caption because a credit is the point of
        it. The gallery pool cannot answer this question: by the time the loader
        has resolved display URLs, a couple's upload and a Papic capture are
        indistinguishable — which is why this comes from `vendorMedia` and not
        from a provenance flag nobody carries.
      */
      .concat(
        data.vendorMedia.map((v) => ({
          url: v.stillUrl,
          atMs: null,
          caption: v.caption ?? v.vendorName,
          hour: 'vendors',
        })),
      ),
    voices: data.kwentoQuotes.map((q) => ({
      body: q.body,
      atMs: msOf(q.atIso),
      author: q.author,
      role: q.role,
    })),
    asked: challengeAnswersFor(data, words).map((a) => ({
      prompt: a.prompt,
      atMs: msOf(a.atIso),
      byline: a.byline,
    })),
    letters: (data.guestColumns ?? []).map((l) => ({
      title: l.title,
      body: l.body,
      author: l.author,
      role: l.role,
    })),
    team: data.vendors.map((v) => ({
      name: v.name,
      category: v.category,
      isFirstPick: v.isFirstPick,
    })),
    films: facts.broadcasts.map((b, i) => {
      /*
        🪤 `new Date(x).toISOString()` THROWS on a non-finite or out-of-range
        `x` — `RangeError: Invalid time value` — and this runs on the server, so
        the cost of one bad row is a 500 on somebody's wedding page rather than
        a missing line. The loader already refuses a broadcast whose
        `went_live_at` would not parse, so this cannot fire today; it is one
        line to keep it that way when a second producer of `broadcasts` turns
        up. Same shape as the road's own `Number.isFinite` guards above.
      */
      const iso = Number.isFinite(b.liveAtMs) ? new Date(b.liveAtMs).toISOString() : null;
      const day = iso ? manilaDayOf(iso) : null;
      const m = iso ? manilaMinuteOfDay(iso) : null;
      return {
        title: `Live from ${m == null ? shortDate(day ?? '') : `${formatClock(m).t} ${formatClock(m).ap}`}`,
        stamp: day ? shortDate(day) : `FILM ${i + 1}`,
        atMs: b.liveAtMs,
        // A broadcast belongs to the minute the page has written up nearest to
        // the moment it went live — not to a minute of its own, which it has not
        // got. Null when nothing is near enough, and the row simply does not link.
        anchorId: nearestAnchorId(anchors, b.liveAtMs, windowMs),
      };
    }),
    wall: data.photoWallPhotos.map((url) => ({ url })),
    wallActive: data.photoWallActive,
    room: { tables: facts.room.tables, seatsAssigned: facts.room.seatsAssigned },
    palette: facts.palette,
    madeWith: data.servicesAvailed.map((name) => ({
      name,
      note: `Used for this ${watchLiveOccasion(words.occasion)}.`,
      stamps: [],
    })),
    /*
      ⚖ THE NUMBERS TAB DROPS A SMALL NUMBER RATHER THAN STATING IT. Owner
      ruling 2026-09-09: a small count "will subconsciously tell them they did
      not create enough memories for the story". "1 voice" and "0 live films"
      are that sentence, printed. The threshold is the one `story-room.ts`
      already owns, because the ruling is house style and not a seating rule.

      🔑 FLAGGED, NOT SILENTLY EXTENDED TO THE COVER. The cover's own four facts
      render the same figures a few thousand pixels up and are S9's shipped
      surface — "14 captures · 0 live films" is live on production today, and
      withholding two of four changes what every story's cover looks like. That
      is the owner's call on a designed element (`01` §3.1), not a side effect
      of building the index, so it is raised rather than taken.
    */
    numbers: coverFacts
      .filter(
        (f): f is { n: number; label: string } =>
          f.n != null && f.n >= SMALL_COUNTS_ARE_A_VERDICT,
      )
      .map((f) => ({ value: f.n.toLocaleString('en-PH'), label: f.label, note: null })),
    captureCount: countForLayer(data.metrics.photos, guestOpen),
    photosExist: guestOpen ? data.photosExist : null,
    words: { host: words.host, occasion: watchLiveOccasion(words.occasion) },
  });

  /*
    RELIVE'S SLIDES ARE THE DAY'S WRITTEN MINUTES, and nothing else.

    🔒 WHICH IS WHY A PRE-PUBLISH STRANGER GETS NO PLAYER AT ALL. `dayChapters`
    is one of the arrays `redactStoryLayers` empties, so that reader arrives
    here with no minutes, `slides` is empty, and `relive.tsx` renders nothing —
    not a disabled button, not an empty overlay. The Relive player was one of
    the six things the design review found still public in that state.
  */
  const reliveSlides: ReliveSlide[] = [...minutesByDay.values()]
    .flat()
    .sort((a, b) => a.atMs - b.atMs)
    .map((m) => {
      const clock = formatClock(m.minuteOfDay);
      const block = blockAt(m.atMs, facts.blocks);
      const said = data.kwentoQuotes.find((q) => within(q.atIso, minuteWindow(m, facts.bucketMinutes)));
      return {
        id: m.id,
        stamp: clock.t,
        suffix: clock.ap,
        title: m.chapter.title ?? `${clock.t} ${clock.ap}`,
        imageUrl: m.chapter.media[0]?.posterUrl ?? m.chapter.media[0]?.url ?? null,
        caption: block?.location ?? block?.label ?? null,
        voice: said?.body ?? null,
        // Q2, ruled 2026-09-09: a name only where the guest asked for one.
        voiceBy: said?.author ?? null,
      };
    });

  /*
    ════ WERE YOU THERE? ═════════════════════════════════════════════════════
    `01` §3.7. One person's own account, resolved from their signed Papic
    session. 🔒 There is no name field, for anyone, ever.

    📑 It follows the film (owner 2026-10-05, DECISION_LOG "APPROVED — EVERY
    GUEST PAGE'S DEFAULT SECTION ORDER"): the story page draws the spine with
    `you="none"` and draws this scene alone (`you="only"`) right after the film
    in its run (`editorial-content.tsx`). It is built here because its anchors
    are the minutes this spine placed.
  */
  const youScene = (
    <>
      {makerMarkers ? <span hidden data-maker-section="p:you" /> : null}
      <OpenUpScene
        kind="you"
        className={you === 'only' ? 'mt-14' : 'mx-auto mt-14 max-w-5xl px-4 min-[1100px]:max-w-6xl'}
        title="Were you there?"
        eyebrow={own.signedIn ? 'Your own day' : 'For the people who were there'}
        openLabel={own.signedIn ? 'Open your day' : 'What this is'}
        preview={
          <span className="block border-t-2 border-ink pt-4">
            <span className="block font-condensed text-[clamp(1.9rem,6vw,3rem)] font-black uppercase leading-[0.9] tracking-tight">
              Were you there?
            </span>
            <span className="mt-2 block max-w-[46ch] text-[15px] leading-relaxed text-ink/70">
              {own.signedIn
                ? 'Your own account of the day — the minutes you are in, what you shot and what you said.'
                : 'This part is only for the people who were there, each on their own Papic link. There is nothing to type.'}
            </span>
          </span>
        }
      >
        <WereYouThere
          own={own}
          anchors={anchors}
          windowMs={windowMs}
          eventId={eventId}
          eventName={data.displayName}
          occasion={watchLiveOccasion(words.occasion)}
          host={words.host}
          storyCard={storyCard}
          keptUntil={keptUntil}
        />
      </OpenUpScene>
    </>
  );

  if (you === 'only') return youScene;

  return (
    <div className="sn-story">
      {/* ═══════════ COVER ═══════════ */}
      <header className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {monogram}
            <span className="font-mono text-xs font-bold uppercase tracking-[0.24em]">
              Setnayan
              <small className="mt-0.5 block text-xs font-medium tracking-[0.14em] text-ink/70">
                {mastheadEdition(
                  data.eventDate,
                  data.editionNo,
                  data.published,
                  data.editionVolume,
                )}
              </small>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/*
              ▶ RELIVE IS NEVER OFFERED AT A WAKE (`05` §2 · owner ruling
              2026-09-09, arm (b)). An autoplaying highlight reel of the day,
              with a "Relive it" button, is the clearest example of a shipped
              mechanism that is actively wrong for a funeral — the same family
              of defect as the countdown, which `countdown.tsx` already refuses
              on the same word.

              🔑 GATED ON THE REGISTER, NOT ON A SURFACE FLAG, and not on
              `slides.length`. The slides are the day's written minutes and a
              wake HAS those — five nights and the mass are exactly what the
              family filed — so an emptiness test would have let the button
              through on the one event that must never show it.
            */}
            {words.solemn ? null : (
              <Relive slides={reliveSlides} label={`Relive this ${watchLiveOccasion(words.occasion)}`} />
            )}
            {actions}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {isSample ? (
            <span className="inline-flex items-center rounded-full border border-terracotta-700/50 bg-terracotta-700/10 px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.14em] text-terracotta-700">
              Sample story — not a real {words.host}
            </span>
          ) : null}
          {data.published ? (
            <span className="inline-flex items-center rounded-full border border-ink/30 px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-[0.14em] text-ink/70">
              Complete
            </span>
          ) : null}
        </div>

        {coverScene ? (
          coverScene
        ) : (
        <>
        <div className="mt-6">
          {data.eventDateFormatted ? (
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
              {data.eventDateFormatted}
              {data.venueCity ? ` · ${data.venueCity}` : ''}
            </span>
          ) : null}
          <h1 className="mt-2 font-condensed text-[clamp(3.25rem,15vw,9rem)] font-black uppercase leading-[0.86] tracking-tight">
            {data.displayName}
          </h1>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
          <p className="max-w-[30ch] font-serif text-xl font-light leading-snug sm:text-2xl">
            {coverSentence(data, words)}
          </p>
          <dl className="flex flex-wrap gap-x-6 gap-y-3">
            {coverFacts.map((f) => (
              <div key={f.label}>
                <dd className="font-condensed text-3xl font-extrabold leading-none tabular-nums">
                  {f.n == null ? '—' : f.n.toLocaleString('en-PH')}
                </dd>
                <dt className="mt-1 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
                  {f.label}
                </dt>
              </div>
            ))}
          </dl>
        </div>
        </>
        )}
      </header>

      {/* ═══════════ THE DIAL ═══════════ */}
      {bars.length > 0 ? (
        <div className="mt-6">
          <StoryClock
            bars={bars}
            labels={labels}
            dividers={dividers}
            openingStamp={opening?.stamp ?? shortDate(dayDates[0] ?? '')}
            openingSuffix={opening?.stampSuffix ?? ''}
            openingLabel={opening?.title ?? 'The road to the day'}
            withheldNote={`What was shot at this minute is filling in for the people of this event. It publishes here when the ${words.host} says so.`}
            find={<FindInThisDay occasion={watchLiveOccasion(words.occasion)} />}
          />
        </div>
      ) : null}

      {/*
        ════ THE STAGE ═══════════════════════════════════════════════════════
        The entries, and beside them the room at the minute being read (`01`
        §3.4). Two columns from 1100px — below that the lens is not shown at
        all, because a floor plan squeezed under a phone's reading column is a
        picture nobody can read AND the same facts are already in each minute's
        own "In the room" line, in words, in the reading order.

        The measure widens from `max-w-5xl` to `max-w-6xl` only where the
        second column exists; the prose column itself gets NARROWER as a result,
        which is the right direction for a page somebody reads end to end.
      */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6 min-[1100px]:max-w-6xl">
        <div className="min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_320px] min-[1100px]:gap-11">
          <div className="min-w-0">
            {/* ════ THE ROAD ════ */}
            {roadPlaced.length > 0 && !hideRoad ? (
              <>
                <PartHead
                  title="The road"
                  note={`${countNoun(daysTold - days.length, 'day', 'days')} · how the day was made`}
                />
                {roadPlaced.map((r) => (
                  <RoadEntry key={r.fact.key} fact={r.fact} x={r.x} stage={ROAD_STAGE} />
                ))}
              </>
            ) : null}

            {/* ════ THE DAYS ════ */}
            {days.map((day) => {
              const mins = minutesByDay.get(day.date) ?? [];
              const entries = dayEntries(mins, sheetsByDay.get(day.date) ?? []);
              /* 🔒 NEVER AN EMPTY SCENE (`lib/post-event-scenes.ts`; F-W2-48, the live walk after #7596): a day nobody
                 has written a minute of is not drawn for a reader who may read it — no "The day" heading over "No
                 minute of this day has been written up yet". A day still closed to this reader keeps its one line. */
              if (entries.length === 0 && guestOpen) return null;
              return (
                <section key={day.date} aria-label={longDate(day.date)}>
                  <PartHead
                    title={days.length > 1 ? `Day ${days.indexOf(day) + 1}` : 'The day'}
                    note={`${longDate(day.date)}${mins.length ? ' · by the minute' : ''}`}
                  />
                  {entries.length === 0 ? (
                    <p className="py-6 font-serif text-lg italic text-ink/70">
                      {`The minutes of this day belong to the people who were there, until the ${words.host} publishes.`}
                    </p>
                  ) : null}
                  {entries.map((e, i) => {
                    const prev = entries[i - 1];
                    const from = prev ? minuteOf(prev) : null;
                    const to = minuteOf(e);
                    const gap = from !== null && to !== null ? gapText(from, to) : null;
                    return (
                      <div key={e.kind === 'minute' ? e.minute.id : e.sheet.id}>
                        {gap && prev ? (
                          <Gap text={gap} blocks={gapNote(atOf(prev), atOf(e), facts)} />
                        ) : null}
                        {e.kind === 'minute' ? (
                          <MinuteEntry
                            minute={e.minute}
                            day={day}
                            facts={facts}
                            words={words}
                            data={data}
                            guestOpen={guestOpen}
                          />
                        ) : (
                          <SheetEntry entry={e.sheet} names={data.firstNames} words={words} />
                        )}
                      </div>
                    );
                  })}
                </section>
              );
            })}

            {/* ════ AFTER ════ */}
            {afterPlaced.length > 0 ? (
              <>
                <PartHead title="After" note="the story keeps its date" />
                {afterPlaced.map((a) => (
                  <RoadEntry key={a.fact.key} fact={a.fact} x={a.x} stage={AFTER_STAGE} />
                ))}
              </>
            ) : null}
          </div>

          <StoryLens
            room={facts.room}
            blocks={facts.blocks}
            heat={heat}
            heatWithheld={!guestOpen}
            openingAtMs={facts.roadStartMs}
          />
        </div>
      </main>

      {/*
        ════ THE WHOLE STORY, AT ONCE ════════════════════════════════════════
        `01` §3.6. Eleven indexes, each pointing back at its minute — and NOT a
        second rendering of the sections below the clock, which still appear in
        the host's own order. See `story-index.tsx`.
      */}
      <StoryIndex tabs={indexTabs} beforeLabel="Before the day" />

      {/*
        ════ WERE YOU THERE? ═════════════════════════════════════════════════
        `01` §3.7. One person's own account, resolved from their signed Papic
        session. 🔒 There is no name field, for anyone, ever.
      */}
      {/* 🔓 OPEN-UP (Event Hub Maker Phase 8): one line in the flow; their own
          day opens full screen and closes back here. The body is the shipped
          panel, unchanged — still no name field, for anyone. */}
      {you === 'here' ? youScene : null}

      {/*
        THE LIGHT. It renders nothing — it writes three custom properties on the
        wrapper as the reader moves, and every colour in this tree already
        resolves through them. The wrapper is server-painted with the opening
        stage (`editorial-content.tsx`), so the page is a legible printed one
        before this mounts and with JavaScript off.
      */}
      <StoryLight stages={stages} />
    </div>
  );
}

// ── pieces ───────────────────────────────────────────────────────────────────

function PartHead({ title, note }: { title: string; note: string }): ReactElement {
  return (
    <div className="mb-1.5 mt-10 flex items-baseline gap-3 border-b-2 border-ink pb-2">
      <h2 className="font-condensed text-[clamp(1.9rem,6vw,3.25rem)] font-black uppercase leading-[0.9] tracking-tight">
        {title}
      </h2>
      <span className="pb-1 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
        {note}
      </span>
    </div>
  );
}

/**
 * A dated entry on the road, or after it. Same grammar as a minute — a big
 * stamp, a title, a paragraph — at the resolution the road is drawn in.
 *
 * 🔑 TWO ATTRIBUTES S10 ADDED, AND WHY THEY LIVE ON THE ENTRY. `data-story-
 * stage` is which of the six lights this entry sits under; `data-story-at` is
 * the instant the lens asks the room about. The server writes both, beside
 * everything the entry already declares for the dial — so the light and the
 * lens learn where the reader is FROM THE DOM, and never from a second copy of
 * the layout that can disagree with the first.
 */
function RoadEntry({
  fact,
  x,
  stage,
}: {
  fact: RoadFact;
  x: number;
  stage: StageIndex;
}): ReactElement {
  return (
    <article
      id={fact.key}
      data-story-entry
      data-story-x={x.toFixed(1)}
      data-story-stamp={fact.stamp}
      data-story-suffix={fact.stampSuffix}
      data-story-label={fact.title}
      data-story-stage={stage}
      data-story-at={fact.atMs}
      {...(fact.layer === 'guest' ? { 'data-layer': 'guest' } : {})}
      className="scroll-mt-32 pt-7"
    >
      <div className="flex flex-wrap items-end gap-3.5">
        <span className="font-condensed text-[clamp(2.5rem,9vw,4.5rem)] font-black uppercase leading-[0.82] tabular-nums tracking-tighter">
          {fact.stamp}
          {fact.stampSuffix ? (
            <small className="ml-1.5 text-[0.28em] font-bold tracking-[0.1em] text-ink/70">
              {fact.stampSuffix}
            </small>
          ) : null}
        </span>
        <span className="pb-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
          {fact.kicker}
        </span>
      </div>
      <h3 className="mt-2 font-condensed text-[clamp(1.75rem,6vw,3rem)] font-extrabold uppercase leading-[0.95] tracking-tight">
        {fact.title}
      </h3>
      {fact.body ? (
        <p className="mt-4 max-w-[62ch] font-serif text-lg leading-relaxed">{fact.body}</p>
      ) : null}
    </article>
  );
}

/**
 * The stretch between two written minutes, DRAWN AS A GAP.
 *
 * It carries the blocks the couple's own run-of-show says happened in it, so
 * "4 h 8 m · Golden hour · Reception" is the day's real shape rather than a
 * silence. A block the couple marked private is never named — `is_public` is in
 * the query that loads them.
 */
function Gap({ text, blocks }: { text: string; blocks: string | null }): ReactElement {
  return (
    <div aria-hidden className="flex items-center gap-3 py-2 text-ink/70">
      <span className="h-px flex-1 bg-ink/15" />
      <span className="text-center font-mono text-xs font-semibold uppercase tracking-[0.12em]">
        <b className="mr-2 font-condensed text-[15px] tracking-wide text-ink">{text}</b>
        {blocks}
      </span>
      <span className="h-px flex-1 bg-ink/15" />
    </div>
  );
}

function gapNote(fromMs: number, toMs: number, facts: StorySpineFacts): string | null {
  const names: string[] = [];
  for (const b of facts.blocks) {
    if (b.endMs <= fromMs || b.startMs >= toMs) continue;
    const label = b.label?.trim();
    if (label && !names.includes(label)) names.push(label);
  }
  return names.length ? names.slice(0, 3).join(' · ') : null;
}

/**
 * One day's entries — its written minutes and the host's arranged pages — in the order they
 * happened. A page sorts BEFORE a minute at the same instant (the moment opens, then its minutes);
 * a page with no instant at all opens the day. Among pages, the host's own order is kept.
 */
type DayEntry = { kind: 'minute'; minute: Minute } | { kind: 'sheet'; sheet: SheetEntryAt };

function dayEntries(mins: readonly Minute[], sheets: readonly SheetEntryAt[]): DayEntry[] {
  const all: Array<DayEntry & { key: number; rank: number; seq: number }> = [
    ...sheets.map((s, i) => ({
      kind: 'sheet' as const,
      sheet: s,
      key: s.atMs ?? Number.NEGATIVE_INFINITY,
      rank: 0,
      seq: i,
    })),
    ...mins.map((m, i) => ({ kind: 'minute' as const, minute: m, key: m.atMs, rank: 1, seq: i })),
  ];
  all.sort((a, b) => a.key - b.key || a.rank - b.rank || a.seq - b.seq);
  return all.map((e) => (e.kind === 'minute' ? { kind: e.kind, minute: e.minute } : { kind: e.kind, sheet: e.sheet }));
}

/** The minute of the day a gap is measured from — none for a page with no time of its own. */
function minuteOf(e: DayEntry): number | null {
  return e.kind === 'minute' ? e.minute.minuteOfDay : e.sheet.minuteOfDay;
}

function atOf(e: DayEntry): number {
  return e.kind === 'minute' ? e.minute.atMs : (e.sheet.atMs ?? 0);
}

/**
 * ONE MOMENT THE HOST ARRANGED BY HAND — its stamp, its name, and its page exactly as laid out.
 *
 * Read-only: nothing on it is editable, and nothing on it is a control but a snippet's own sound
 * button. Carries the same `data-story-*` attributes a minute does, so the dial's needle, the
 * light and find-in-this-day treat it as an entry of the day. `data-layer="guest"`: every
 * photograph on it is guest-made, and it only reaches this page through the guests' layer.
 */
function SheetEntry({
  entry,
  names,
  words,
}: {
  entry: SheetEntryAt;
  names: string;
  words: EventWords;
}): ReactElement {
  const clock = entry.minuteOfDay === null ? null : formatClock(entry.minuteOfDay);
  const name = entry.sheet.name;
  return (
    <article
      id={entry.id}
      data-story-entry
      {...(entry.x === null ? {} : { 'data-story-x': entry.x.toFixed(1) })}
      {...(clock ? { 'data-story-stamp': clock.t, 'data-story-suffix': clock.ap } : {})}
      data-story-label={name ?? 'A page of the day'}
      {...(entry.minuteOfDay === null
        ? {}
        : {
            'data-story-minute': entry.minuteOfDay,
            'data-story-stage': stageOfMinute(entry.minuteOfDay),
          })}
      {...(entry.atMs === null ? {} : { 'data-story-at': entry.atMs })}
      data-layer="guest"
      className="scroll-mt-32 pt-7"
    >
      {clock ? (
        <div className="flex flex-wrap items-end gap-3.5">
          <span className="font-condensed text-[clamp(3.5rem,13vw,7rem)] font-black uppercase leading-[0.82] tabular-nums tracking-tighter">
            <span data-story-countup>{clock.t}</span>
            <small className="ml-1.5 text-[0.28em] font-bold tracking-[0.1em] text-ink/70">
              {clock.ap}
            </small>
          </span>
        </div>
      ) : null}
      {name ? (
        <h3 className="mt-2 font-condensed text-[clamp(1.75rem,6vw,3rem)] font-extrabold uppercase leading-[0.95] tracking-tight">
          {name}
        </h3>
      ) : null}
      <div className="mt-4">
        <ArrangedSheet
          sheet={entry.sheet}
          names={names}
          label={`${name ?? 'A page of the day'} — as the ${words.host} laid it out`}
        />
      </div>
    </article>
  );
}

function minuteHeadline(m: Minute): string {
  const clock = formatClock(m.minuteOfDay);
  return m.chapter.title ? `${clock.t} · ${m.chapter.title}` : `${clock.t} ${clock.ap}`;
}

/**
 * ONE MINUTE. Big stamp · title · media · the write-up with a drop cap · then
 * the layers: Said · Asked · Made by · In the film · In the room.
 */
function MinuteEntry({
  minute,
  day,
  facts,
  words,
  data,
  guestOpen,
}: {
  minute: Minute;
  day: SpineDay;
  facts: StorySpineFacts;
  words: EventWords;
  data: EditorialData;
  guestOpen: boolean;
}): ReactElement {
  const clock = formatClock(minute.minuteOfDay);
  const block = blockAt(minute.atMs, facts.blocks);
  const state = venueStateAt(minute.atMs, facts.blocks);
  const film = filmTimecode(minute.atMs, facts.broadcasts);

  // Said / Asked belong to a minute by the SHUTTER of the capture they anchor
  // to — not by when the words were typed. Somebody writes their wish on the
  // drive home; it still belongs to the first dance.
  const window = minuteWindow(minute, facts.bucketMinutes);
  const said = data.kwentoQuotes.filter((q) => within(q.atIso, window));
  const asked = challengeAnswersFor(data, words).filter((a) => within(a.atIso, window));

  return (
    <article
      id={minute.id}
      data-story-entry
      data-story-x={minute.x.toFixed(1)}
      data-story-stamp={clock.t}
      data-story-suffix={clock.ap}
      data-story-label={minute.chapter.title ?? `${clock.t} ${clock.ap}`}
      data-story-minute={minute.minuteOfDay}
      data-story-stage={stageOfMinute(minute.minuteOfDay)}
      data-story-at={minute.atMs}
      data-layer="guest"
      className="scroll-mt-32 pt-7"
    >
      <div className="flex flex-wrap items-end gap-3.5">
        <span className="font-condensed text-[clamp(3.5rem,13vw,7rem)] font-black uppercase leading-[0.82] tabular-nums tracking-tighter">
          {/*
            The count-up writes into THIS node and nowhere else, and the value
            it starts from is the value already rendered — so with JS off, with
            motion turned down, or in a screenshot, the stamp is simply the
            correct time. It is never a placeholder waiting to be filled in.
          */}
          <span data-story-countup>{clock.t}</span>
          <small className="ml-1.5 text-[0.28em] font-bold tracking-[0.1em] text-ink/70">
            {clock.ap}
          </small>
        </span>
        {block?.location || block?.label ? (
          <span className="pb-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
            {block.location ?? block.label}
          </span>
        ) : null}
      </div>

      {minute.chapter.title ? (
        <h3 className="mt-2 font-condensed text-[clamp(1.75rem,6vw,3rem)] font-extrabold uppercase leading-[0.95] tracking-tight">
          {minute.chapter.title}
        </h3>
      ) : null}

      {minute.chapter.media.length > 0 ? (
        <MinuteMedia media={minute.chapter.media} names={data.firstNames} />
      ) : null}

      {minute.chapter.writeUp ? (
        <p className="sn-dropcap mt-4 max-w-[62ch] font-serif text-lg leading-relaxed">
          {minute.chapter.writeUp}
        </p>
      ) : null}

      <div className="mt-4 border-t border-ink/10">
        {said.length > 0 ? (
          <Layer name="Said">
            <div className="space-y-2.5">
              {said.map((q, i) => (
                <p key={i} className="font-serif text-[17px] italic leading-snug">
                  {q.body}
                  <small className="mt-1 block font-mono text-xs font-semibold uppercase not-italic tracking-[0.12em] text-ink/70">
                    {q.author ? <b className="text-terracotta-700">{q.author}</b> : 'A guest'}
                    {q.role ? ` · ${q.role}` : ''} · Kwento
                    {q.author ? ' · asked to be named' : ' · chose not to be named'}
                  </small>
                </p>
              ))}
            </div>
          </Layer>
        ) : null}

        {asked.length > 0 ? (
          <Layer name="Asked">
            <ul data-story-scroller className="flex gap-2 pb-1">
              {asked.map((a, i) => (
                <li key={i} className="w-[9.5rem] flex-none">
                  <p className="font-serif text-[15px] leading-snug">{a.prompt}</p>
                  {a.byline ? (
                    <small className="mt-1 block font-mono text-xs uppercase tracking-[0.12em] text-ink/70">
                      {a.byline}
                    </small>
                  ) : null}
                </li>
              ))}
            </ul>
          </Layer>
        ) : null}

        {block && block.vendorNames.length > 0 ? (
          <Layer name="Made by">
            <ul className="flex flex-wrap gap-1.5">
              {block.vendorNames.map((n) => (
                <li
                  key={n}
                  className="inline-flex items-center rounded-full border border-ink/25 bg-white/50 px-3 py-1.5 text-[12.5px] font-semibold"
                >
                  {n}
                </li>
              ))}
            </ul>
          </Layer>
        ) : null}

        {film ? (
          <Layer name="In the film">
            <a
              href={`https://www.youtube.com/watch?v=${film.videoId}&t=${film.seconds}s`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline"
            >
              <b className="rounded bg-ink px-1.5 py-0.5 font-condensed text-sm tracking-wide text-cream">
                {film.label}
              </b>
              Watch this minute in the broadcast it went out on →
            </a>
          </Layer>
        ) : null}

        <Layer name="In the room">
          <p className="text-[13px] text-ink/70">{roomSentence(state, block?.label ?? null)}</p>
        </Layer>
      </div>
      {guestOpen ? null : (
        <p className="mt-3 rounded-lg border border-dashed border-ink/25 px-3.5 py-3 text-[13.5px] text-ink/70">
          The captures of this minute belong to the people of this event, for now.
        </p>
      )}
    </article>
  );
}

function Layer({ name, children }: { name: string; children: ReactNode }): ReactElement {
  return (
    <div className="grid grid-cols-[5.75rem_1fr] gap-3 border-b border-ink/10 py-3">
      <span className="pt-0.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink/70">
        {name}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/**
 * What the room was, at this minute — OWNER LOCK 6.
 *
 * 🔒 Assigned seats exist only while the reception venue is in use. Before it,
 * a photograph belongs to a person, not to a table, and saying otherwise puts a
 * guest at a table they had not sat down at yet.
 */
function roomSentence(state: string, blockLabel: string | null): string {
  switch (state) {
    case 'seated':
      return `The tables are in use${blockLabel ? ` — ${blockLabel}` : ''}. Assigned seats apply from here.`;
    case 'ceremony':
      return 'The ceremony — rows, not tables. Assigned seats begin when the reception opens.';
    case 'before':
      return 'The room was still being set. There is no seating to attribute a photograph to yet.';
    case 'no_venue':
      return 'This event kept no seating plan.';
    default:
      return 'Between the seated parts of the day — no table to attribute a photograph to.';
  }
}

/**
 * The label under a cover number.
 *
 * ⚠ A WITHHELD COUNT TAKES THE PLURAL. When the number is an em dash there is
 * no quantity to agree with, and "— capture" reads as a fact about one
 * photograph. The plural is the neutral form.
 */
function plural(n: number | null | undefined, one: string, many: string): string {
  return n === 1 ? one : many;
}

/**
 * THE CHALLENGE ANSWERS THIS EVENT MAY SHOW — the solemn register shows none.
 *
 * Papic challenges are a party game: the page asks the room a prompt and prints
 * what they filmed back. `05_Occasions_Registers_MultiDay.md` §2 lists them
 * among the things the solemn arm "renders none of", beside Relive — owner
 * ruling 2026-09-09, build arm (b): a wake gets a story with "no Relive, no
 * challenges, no anniversary, no countdown, and the family's words."
 *
 * 🔑 ONE RULE, ONE PLACE, AND THAT IS THE POINT. `data.challengeAnswers` is
 * read from THREE sites in this file, in two different component scopes — the
 * cover's voice count, the "asked" index tab, and the per-minute entry. A gate
 * written at the tab would have left the wake's cover counting challenge
 * answers among its "voices" and every minute still printing them. Every read
 * goes through here, and `the-wake-never-celebrates.test.ts` fails on a direct
 * `data.challengeAnswers` read anywhere in this file, so a fourth site cannot
 * be born ungated.
 *
 * 🔒 A CELEBRATORY EVENT IS BYTE-IDENTICAL: `solemn` is false for every
 * pre-existing type, so this returns the same array it was handed.
 */
function challengeAnswersFor(
  data: EditorialData,
  words: EventWords,
): EditorialData['challengeAnswers'] {
  return words.solemn ? [] : data.challengeAnswers;
}

/** The sentence under the names. The couple's own deck when they wrote one. */
function coverSentence(data: EditorialData, words: EventWords): string {
  const own = data.draft?.deck?.trim();
  if (own) return own;
  const first = data.draft?.leadParagraphs?.[0]?.trim() ?? data.loveStoryParagraphs[0]?.trim();
  if (first) return first.length > 260 ? `${first.slice(0, 257)}…` : first;
  const thing = watchLiveOccasion(words.occasion);
  return `${/^[aeiou]/i.test(thing) ? 'An' : 'A'} ${thing} doesn't start on the day. Everything here is filed under the moment it happened — scroll, and the clock moves with it.`;
}

/** How wide a net a minute casts when it gathers the voices that are about it. */
function minuteWindow(m: Minute, bucketMinutes: number): { from: number; to: number } {
  const half = Math.max(5, bucketMinutes) * 60_000 * 3;
  return { from: m.atMs - half, to: m.atMs + half };
}

function within(iso: string | null, w: { from: number; to: number }): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= w.from && t <= w.to;
}

function nearestBy<T extends { x: number }>(items: readonly T[], x: number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const it of items) {
    const d = Math.abs(it.x - x);
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  // Only claim a mark when the bin is actually near it — otherwise every bin on
  // the road would report the same distant fact as "nearest".
  return best && bestD <= (ROAD_BAND.x1 - ROAD_BAND.x0) / 26 ? best : null;
}

/** The written entry nearest an instant, within a window. Null when none is. */
function nearestAnchorId(
  anchors: readonly IndexAnchor[],
  atMs: number,
  windowMs: number,
): string | null {
  let best: IndexAnchor | null = null;
  let bestD = Infinity;
  for (const a of anchors) {
    const d = Math.abs(a.atMs - atMs);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best && bestD <= windowMs ? best.id : null;
}

function nearestMinute(minutes: readonly Minute[], minuteOfDay: number): Minute | null {
  let best: Minute | null = null;
  let bestD = Infinity;
  for (const m of minutes) {
    const d = Math.abs(m.minuteOfDay - minuteOfDay);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}
