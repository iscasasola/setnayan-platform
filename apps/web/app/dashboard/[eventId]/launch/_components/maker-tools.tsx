'use client';

import type { PreloadJob } from '@/lib/app-preload';
import { warmDynamic, warmDynamicExports } from '@/lib/warm-dynamic';

/**
 * 🧰 THE MAKER'S TOOLS — EVERY PANEL THAT LOADS ON A TAP, IN ONE LIST.
 *
 * Owner, 2026-10-02 (DECISION_LOG "THE MAKER DOWNLOADS ALL ITS TOOLS RIGHT
 * AFTER IT OPENS — EVERY TAP IS INSTANT"): *"can you download the whole maker
 * once it loads?"* The Maker's first load stays under its ceiling
 * (`scripts/check-maker-js-budget.mjs`); everything a tap opens lives in a
 * chunk of its own, reached through a `next/dynamic` stand-in. Once the Maker
 * is on screen and the phone is idle, `MAKER_TOOLS` below is handed to the one
 * preload queue (`lib/app-preload.ts`) — each tool's chunk is downloaded AND
 * its stand-ins are warmed (`lib/warm-dynamic.ts`), so the first tap draws the
 * real panel in the same frame.
 *
 * 🛡 A TOOL CANNOT BE FORGOTTEN. `maker-tools-are-all-preloaded.test.ts` walks
 * everything the Maker's first load reaches and fails on any `import()` it
 * finds that no entry here covers (a stand-in module listed below covers every
 * `import()` inside it). Its two honest answers: add the tool here, or — if it
 * is not a tool (analytics, an upload's compressor) — give it a reasoned line
 * in that test's NOT_A_TOOL list.
 *
 * Order is priority: Details first (the most-opened, and the largest), the
 * stage's own panels next, then the pages Details hands in.
 *
 * 📦 IMPORTS NOTHING OF THE MAKER STATICALLY. Each tool's stand-in module is
 * reached by an `import()` into that tool's own EXISTING chunk
 * (`maker-details`, `maker-mood-board`, …) — on the Maker those modules are
 * already on the page, so it costs nothing, and the file stays free to be
 * loaded from anywhere without dragging the Maker page's chunks along. The
 * Love Story's live pieces are declared by the Maker's shell, not here, so their
 * chunk keeps the Maker's page as its only parent (`registerLiveLoveStory`).
 */

/* The Love Story's live pieces, as the Maker's shell declared them (see above). */
let liveLoveStory: readonly unknown[] = [];
export function registerLiveLoveStory(...pieces: unknown[]): void {
  liveLoveStory = pieces;
}

export type MakerTool = PreloadJob & {
  /** A short name for messages and the PR's inventory (it ships in the Maker's first load — keep it short). */
  readonly label: string;
};

/** Every tool panel of the Maker. A new lazy panel goes here, or the guard fails. */
export const MAKER_TOOLS: readonly MakerTool[] = [
  {
    key: 'maker:details',
    /* every item's editor and picture: Your event, Words, the prints, RSVP, Logo, Reveal, the scene editors, What's left */
    label: 'Details',
    load: () => import(/* webpackChunkName: "maker-details" */ './details-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:guest-setup',
    /* the RSVP settings' shared Setup parts — How guests get in · RSVP asks · Reply by (Guests › Setup draws the same) */
    label: 'Guest setup',
    load: () => import(/* webpackChunkName: "maker-details" */ '../../_components/guest-setup/guest-setup-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:scene-styles',
    /* a scene's Style rows, the Post Event panel and its twelve preset tiles (+ Add a scene) */
    label: 'Scene styles',
    load: () => import(/* webpackChunkName: "maker-details" */ '../../website/editor/_components/scene-styles-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:love-story',
    label: 'Love Story',
    load: () =>
      liveLoveStory.length > 0 ? Promise.all(liveLoveStory.map(warmDynamic)) : Promise.reject(new Error('not on the Maker')),
  },
  {
    key: 'maker:love-story-cards',
    /* 🧭 Studio › Love Story's cards (`moment-order-cards-lazy.tsx`) — lazy so the Maker's first load stays within budget. */
    label: 'Love Story cards',
    load: () => import(/* webpackChunkName: "maker-details" */ '../../website/our-story/_components/moment-order-cards-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:schedule',
    label: 'Schedule',
    load: () => import(/* webpackChunkName: "maker-schedule" */ '../../schedule/_components/schedule-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:mood-board',
    label: 'Mood Board',
    load: () => import(/* webpackChunkName: "maker-mood-board" */ '../../studio/mood-board/_components/mood-board-lazy').then(warmDynamicExports),
  },
  {
    key: 'maker:date-edit',
    /* 📅 The date Edit of the Countdown and the cover's Date (Maker Edit shell, owner-approved 2026-11-13) — lazy so the
       date sheet's server doors stay out of the first load, warmed here so its first tap never waits. */
    label: 'Event date',
    load: () => import(/* webpackChunkName: "maker-date-edit" */ './stage-panel/date-edit-lazy').then(warmDynamicExports),
  },
  /* (The Seat plan left on 2026-10-28 — R4: it is Guests › Seats, and the Maker draws only its door.) */
  /* (The march's ↑↓ panel left on 2026-10-06 — the Wedding March is the drag maker,
     `details-march.tsx`, warmed with the Details pieces above.) */
  /* The Logo studio turns typed words into outlines with opentype.js — loaded by
     `maker-logo.tsx` when a word is drawn. The library only, never a font file
     or anything the couple uploaded. */
  { key: 'maker:logo-outlines', label: 'Logo outlines', load: () => import('opentype.js') },
  /* The couple's logo plays through `CoupleLogo`, which loads its player only
     when a logo plays (so a page of still logos ships none of it). Warmed here
     so a Maker Play never waits for the download. */
  { key: 'maker:logo-player', label: 'Logo player', load: () => import('@/app/_components/couple-logo').then(warmDynamicExports) },
  /* 👤 Studio › Prints' View as ▾ sheet with "Search guests" (2026-10-17) — its own small chunk, so the shared PickMenu never grows;
     warmed here so the first tap on View as ▾ never waits for it. */
  { key: 'maker:prints-guest-sheet', label: 'Guest picker', load: () => import(/* webpackChunkName: "prints-guest-sheet" */ './print-guest-sheet').then(warmDynamicExports) },
  /* 🪪 THE guest card a walker or a parent opens in place (2026-10-29): drawn in the browser from the one read's answer
     (`guest-card-in-place.tsx` — the action may not answer it drawn here), so its code is warmed here and a tap waits
     only for the person's own read. */
  /* ⓘ What an explanation opens — the phone's centred popup, the computer's note (`explain-open.tsx`, 2026-11-01): its
     own chunk so the many screens with an ⓘ do not carry it in their first load; warmed here so the first ⓘ tap on the
     Maker never waits for it. */
  { key: 'maker:explain', label: 'ⓘ popup', load: () => import('@/app/_components/explain-lazy').then(warmDynamicExports) },
  /* 🖼 The shared uploader (`file-upload-lazy.tsx`, 2026-12-08): Love Story's Add a moment draws it inside its sheet, after
     a tap — its own chunk, out of the Maker's first load; warmed here so the sheet's first open never waits for it. */
  { key: 'maker:file-upload', label: 'Photo upload', load: () => import('@/app/_components/file-upload-lazy').then(warmDynamicExports) },
  /* 🔑 The sign-in panel (`sign-in-here.tsx`, 2026-12-08): a host who started with no account signs in from the shell's
     Sign in — its own chunk, out of the Maker's first load; warmed here so that press never waits for it. */
  { key: 'maker:sign-in', label: 'Sign in', load: () => import('@/app/_components/auth/sign-in-here').then(warmDynamicExports) },
  { key: 'maker:guest-card', label: 'Guest card', load: () => import('../../guests/_components/guest-card-in-place').then(warmDynamicExports) },
  /* ✍️ One editor per part (2026-11-21): the "<Name> is editing" bar and the kept / waiting-change cards the part gate
     draws (`part-edit-bar-lazy.tsx`) — their own chunk, out of the Maker's first load (it embeds Schedule); warmed here
     so the bar never waits for a download when someone else takes the part. */
  { key: 'maker:part-edit-bar', label: 'Who is editing', load: () => import('@/app/_components/part-edit/part-edit-bar-lazy').then(warmDynamicExports) },
  /* ✅ The Apply sheet (`apply-pro-sheet-lazy.tsx`, #8712): only an Apply press opens it, so it left the Maker's first
     load; warmed here so the press never waits for it. */
  { key: 'maker:apply-sheet', label: 'Apply sheet', load: () => import('../../website/_components/apply-pro-sheet-lazy').then(warmDynamicExports) },
];
