/**
 * the-toolbar-is-the-maker-in-four.test.ts — THE MAKER'S TOOLBAR IS EXACTLY
 * THE APPROVED ITEMS, AS RENDERED.
 *
 * Owner-approved design `prototypes/maker_in_four_2026-09-30_fable.html`;
 * DECISION_LOG "THE MAKER IN 4 IS A DIRECTION, NOT A COUNT" (the test: a
 * first-time host understands what to do), "✂ THE MAKER RE-PLAN IS CUT TO ITS
 * CORE", "SIMPLIFY FIRST, THEN TOUR" (2026-10-02) and tracker answer d15
 * ("Event Details" everywhere); FIRST_TIMER_TEST_2026-10-02 task H2 scored
 * "Make the invitation" HARD — fixes 4, 5 and 6:
 *
 *     Exit · Page ▾ · Look · Details · Undo · Phone · Apply · ⋯
 *
 * → REARRANGED 2026-10-04 (PR-0 of the Maker rearrangement; owner, verbatim:
 *   *"that can be a preview icon?"* on the ⋯ beside Apply, then *"apply icon ·
 *   undo icon · exit icon"*):
 *
 *     ‹ Exit · Page ▾ · Look · Event Details · ↶ Undo · 👁 Preview · ✓ Apply (n)
 *
 * 🗂 2026-10-06 (DECISION_LOG "EVENT DETAILS IS REBUILT: ONE BUTTON…"): the Look
 * chip is gone — ONE "Event Details" button; its list opens with the Look group:
 *
 *     ‹ Exit · Page ▾ · Event Details · ↶ Undo · 👁 Preview · ✓ Apply (n)
 *
 *   ⋯ is gone and NOTHING it held is lost: See as · Phone / Desktop · Both ·
 *   Scenes · Play · Preview the stage are 👁 Preview's rows; Add a scene ·
 *   Reset this stage · Prints · Restore · the address · who can view · About
 *   are Page ▾'s (`makerPageActions`). Apply's first tap opens the Apply sheet.
 *
 * Replaces the three guards of the bar it retired (the stage row — "the top
 * menu is Details · stages · Prints", "the final bar", "the compact bar is one
 * picker"): their intent is held here on the new bar — nothing joins the top
 * level unseen, the places are ONE dropdown, Prints is a door and not a page,
 * and exactly one door wears the highlight.
 *
 * Held on the RENDER (`renderToStaticMarkup` of the real `MakerShell`), in
 * order, so a control that creeps back onto the bar — or one that drops off —
 * goes red here, not in a screenshot.
 *
 * 🧭 2026-10-25 — THERE IS ONE MAKER (owner: *"delete that old event hub maker"*). The bar above was the OLD
 * Maker's; it is deleted. Every viewer's bar is now the Stages | Studio one (`MAKER_TOOLBAR_STAGES_STUDIO`):
 *
 *     ✕ Exit · [ Stages ▾ | Studio ▾ ] · ↺ Undo · 👁 Preview (a desktop's) · ✓ Apply (n)
 *
 * 🧭 2026-10-30 — THE HUB KEEPS THE APP'S NAV (DECISION_LOG "EVENT PRO (look redesign)"): the bar is the Hub's
 * pinned row under the app's top bar, the ✕ is dropped and ⚙ ends it:
 *
 *     [ Stages ▾ | Studio ▾ ] · ↺ Undo · 👁 Preview (a desktop's) · ✓ Apply (n) · ⚙
 *
 * The tests below hold that bar; the ones that held Page ▾ · Event Details · Both · Scenes say they are gone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';
import { TOURS } from '@/lib/tours';
import { MAKER_PAGE_TITLE } from '@/lib/maker-made-once-pages';
import { DETAILS_FIRST_PRINT, PRINTS_ITEM_KEYS, isPrintsItem, type DetailsItemKey } from '@/lib/maker-details-items';
import { makerGuestPages } from '@/lib/maker-guest-pages';
import {
  DETAILS_FACTS_FIRST,
  MAKER_DETAILS_LABEL,
  MAKER_TOOLBAR_STAGES_STUDIO,
  makerDoorOf,
  makerOpenTool,
  MAKER_PAGE_ACTIONS,
  MAKER_PAGE_HUB_GROUP,
  makerPageAction,
  makerPageActions,
  makerPageMenu,
  makerPagePick,
  makerPressDoor,
  makerViewToggle,
} from './maker-bar';

/* tsx compiles these components to the CLASSIC runtime (bare
   `React.createElement`), so React must be global BEFORE they are imported,
   and the imports are dynamic — `hub-stage-renders.test.ts` documents why. */
(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const src = (f: string) => stripComments(readFileSync(join(HERE, f), 'utf8'));

/**
 * The real draft bar (`HubDraftToolbar`) cannot mount here — it reaches
 * `'server-only'` through its action — so the slot is a stand-in that draws
 * what the real one draws, in its order: Undo, the shell's Phone button (read
 * from the Maker's context, exactly as the real one reads it), Apply. The real
 * bar's order is held by SOURCE below.
 */
async function paint(opts: { hasWork?: boolean; firstVisit?: boolean; selection?: unknown; slot?: boolean } = {}) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { MakerShell } = await import('./maker-shell');
  const { useMaker } = await import('./maker-context');
  function DraftStandIn() {
    const maker = useMaker();
    return React.createElement(
      'div',
      { className: 'contents' },
      maker?.previewMenu ?? null,
      React.createElement('button', { 'data-maker-tool': 'apply' }, 'Apply'),
    );
  }
  const hasWork = opts.hasWork ?? true;
  /* ‹ (20 Nov) is the house BackButton, whose return-in-place reads the router — the app always mounts one. */
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const ROUTER = { refresh() {}, push() {}, replace() {}, back() {}, forward() {}, prefetch() {} };
  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: ROUTER as never },
    React.createElement(
      MakerShell as unknown as React.ComponentType<Record<string, unknown>>,
      {
        eventId: 'ev-1',
        slug: 'ana-miguel',
        liveStage: 'rsvp',
        initialStage: 'rsvp',
        initialSelection: (opts.selection ?? null) as never,
        storeShell: false,
        tourSlides: [],
        firstVisit: opts.firstVisit ?? false,
        completeTourAction: async () => {},
        renderStamp: '1',
        more: null,
        hasWork,
        applySlot: hasWork && opts.slot !== false ? React.createElement(DraftStandIn) : null,
        details: { page: React.createElement('div', { 'data-stub': 'details-page' }), controls: null },
      },
      React.createElement('div', { 'data-stub': 'work' }),
    ),
    ),
  );
}

const headerOf = (html: string) => {
  const start = html.indexOf('<header data-maker-toolbar=""');
  assert.ok(start >= 0, 'the toolbar was not rendered');
  return html.slice(start, html.indexOf('</header>', start));
};
const toolsOf = (html: string) => [...headerOf(html).matchAll(/data-maker-tool="([^"]+)"/g)].map((m) => m[1]);

/* ── 1 · the bar is exactly the approved items, in order ─────────────────── */

test('the rendered toolbar is EXACTLY ‹ · Stage ▾ · 👁 Preview · ✓ Apply · ⚙ — nothing else', async () => {
  /* 🧭 2026-10-30 (DECISION_LOG "EVENT PRO (look redesign)"): ✕ Exit dropped (call 1 — the app's nav is the way
     out); ↺ · ✓ stay (call 3); ⚙ Event Hub settings ends the row. ↺ is HISTORY since 2026-11-09 ("↺ BECOMES A HISTORY
     LIST"): the same place, the same icon role — it opens the list of this draft's edits. */
  /* 🫥 20 Nov 2026 (DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN, APPROVED" (5)(6)): the Maker is full
     screen, so ‹ leads the row out; ↺ History left the bar for ⚙'s first group. */
  assert.deepEqual([...MAKER_TOOLBAR_STAGES_STUDIO], ['leave', 'side', 'apply', 'settings']);
  const html = await paint();
  /* 👁 Preview is in the DOM between the stage and Apply — hidden on a phone (`max-lg:hidden`), a desktop's word. */
  assert.deepEqual(toolsOf(html), ['leave', 'side', 'preview', 'apply', 'settings'], 'a control joined or left the top level of the Maker');
  const header = headerOf(html);
  assert.match(header, /<span class="contents max-lg:hidden"><span class="relative inline-flex shrink-0"><button[^>]*data-maker-tool="preview"/, 'the desktop’s Preview menu shows on a phone');
  /* 👁 …and a phone has its OWN eye (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR" (5): ‹ · Stage ▾ ·
     👁 · ✓ · ⚙ — it replaced holding ▶). One eye per width, never two on one screen. */
  // (1 Dec 2026, the Hub's face H1/H4: the phone's eye sits in its own `lg:hidden` seat, which carries the mark — on the
  // Hub tab the same seat holds 👁 View, the-hub-face-is-view-share-tools.test.ts.)
  assert.match(header, /<span class="contents lg:hidden" data-maker-preview-phone=""><button[^>]*aria-label="Preview as a guest"/, 'a phone has no 👁 on its top bar');
  // The old bar is gone: no Page ▾, no Event Details door, no Look chip.
  assert.doesNotMatch(header, /data-maker-page-menu|data-maker-tool="(page|details|look)"/, 'the old Maker’s bar is back');
  assert.doesNotMatch(header, new RegExp(`>${MAKER_DETAILS_LABEL}<`), 'the Event Details door is back on the bar');
});

test('the four stage names are not a top-level row — they live inside Page ▾', async () => {
  const header = headerOf(await paint());
  for (const word of ['Save the Date', 'The Day', 'Post Event', 'RSVP', 'Prints', 'Scenes', 'Restore', 'Your info']) {
    assert.ok(!header.includes(`>${word}<`), `"${word}" is on the bar again — it belongs to Page ▾ or 👁 Preview`);
  }
  assert.doesNotMatch(header, /data-maker-tool="more"|aria-label="More"/, 'the ⋯ is back — it became 👁 Preview');
  assert.doesNotMatch(header, /data-maker-bar-item|data-maker-place-pick|data-maker-divider/, 'the stage row is back');
});

test('a viewer with no work (a coordinator): the same one Maker’s bar, without the draft', async () => {
  const html = await paint({ hasWork: false });
  /* No ⚙ for a coordinator: the Hub's settings are the couple's (its sheet's rows are the editor's, which they lack). */
  assert.deepEqual(toolsOf(html), ['leave', 'side', 'preview'], 'a coordinator is drawn another bar');
  assert.doesNotMatch(headerOf(html), /Only the host can open this part of the Event Hub Maker\.|data-maker-page-menu/, 'the old Maker’s shut door or Page ▾ is back');
});

test('by SOURCE: the real draft bar draws Preview · Apply in that order, no ↺, and no Restore button', () => {
  const bar = stripComments(readFileSync(join(HERE, '../../website/_components/hub-draft-bar.tsx'), 'utf8'));
  const view = bar.indexOf('{maker?.previewMenu ?? null}');
  const apply = bar.indexOf('label="Apply"');
  assert.ok(view > 0 && apply > view, 'the draft bar is not Preview · Apply');
  /* ↺ left the bar (20 Nov) — it is ⚙'s first group: the bar registers the list and its one step back instead. */
  assert.doesNotMatch(bar, /label="History"/, '↺ History is back on the bar — it is ⚙’s first group');
  assert.match(bar, /history: \{\s*recent: historyRecent,\s*open: \(\) => openHistoryRef\.current\(null\),\s*canUndo,\s*undo: \(\) => actRef\.current\(\{ intent: 'undo' \}\)/, 'the bar no longer hands ⚙ the History list and Undo last change');
  assert.doesNotMatch(bar, /label="Restore"/, 'Restore is back on the bar — it is Page ▾’s');
  assert.doesNotMatch(bar, /<summary\b/, 'the draft bar grew a second menu');
  // …and the shell hands it the Preview menu through the context; no ⋯ on the bar.
  const shell = src('maker-shell.tsx');
  assert.match(shell, /previewMenu,\n/);
  const header = shell.slice(shell.indexOf('data-maker-toolbar=""'), shell.indexOf('</header>'));
  assert.doesNotMatch(header, /<ToolMenu label="More"/, 'the ⋯ is back on the bar');
});

/* ── 2 · nothing ⋯ held is lost: 👁 Preview and Page ▾ hold it ────────────── */

test('👁 Preview holds how the page is SEEN: See as · Phone / Desktop · Play this scene · Preview the stage', () => {
  const shell = src('maker-shell.tsx');
  const menu = shell.slice(shell.indexOf('const previewRows = '), shell.indexOf('  return (\n    <MakerContext.Provider'));
  assert.ok(menu.length > 400, 'Preview’s rows were not found — the scan is blind');
  assert.equal((shell.match(/<ToolMenu label="Preview" tool="preview"/g) ?? []).length, 1, 'there is not exactly one Preview menu');
  /* "Both" and "Scenes" were the old desktop Maker's rows — deleted with it (2026-10-25). */
  assert.doesNotMatch(menu, /Phone and desktop|>Scenes</, 'an old desktop row is back in Preview');
  const order = ['<MenuHeading>See as</MenuHeading>', 'makerViewToggle(shownDevice)', 'Play this scene', '<PreviewStageLink'];
  let at = -1;
  for (const row of order) {
    const i = menu.indexOf(row);
    assert.ok(i >= 0, `Preview lost "${row}"`);
    assert.ok(i > at, `Preview's "${row}" is out of order (See as · Phone / Desktop · Play)`);
    at = i;
  }
  assert.ok(menu.includes('<ViewAsFreeRow'), 'the internal "view as a free couple" row is lost');
});

test('📄 Page ▾ holds the rest: Add a scene + Reset at the end of the stage on screen; Restore · address · who can view · About after Post Event', () => {
  const base = makerPageMenu({ stage: 'rsvp', rsvpOpen: false, liveStage: null, pagesOf, shownPage: null, hasWork: true }).options;
  const all = makerPageActions(base, { stage: 'rsvp', addScene: { kind: 'ready', tried: true }, hasWork: true, canRestore: false });
  const keys = all.map((o) => o.key);
  // The stage on screen ends with ＋ Add a scene, then Reset this stage….
  const lastPage = Math.max(...all.map((o, i) => (o.key.startsWith('rsvp:') ? i : -1)));
  assert.deepEqual(keys.slice(lastPage + 1, lastPage + 3), [MAKER_PAGE_ACTIONS.addScene, MAKER_PAGE_ACTIONS.reset]);
  assert.equal(all[lastPage + 1]!.group, 'Invitation', 'Add a scene is not under the stage it adds to');
  assert.equal(all[lastPage + 1]!.trail?.text, '◆ PRO', 'a tried Add a scene lost its ◆ PRO mark');
  // After Post Event, the "Your Event Hub" line.
  const hub = all.filter((o) => o.group === MAKER_PAGE_HUB_GROUP).map((o) => o.label);
  /* 🖨 No Prints row (R8, owner 2026-10-27 "PRINTS LEAVES STUDIO"): Prints is its own page, opened from Home. */
  assert.deepEqual(hub, ['Restore what guests see', 'Your Event Hub address', 'Who can view', 'About the Maker']);
  assert.ok(!all.some((o) => o.label === 'Prints'), 'Prints is a row of Page ▾ again — it has its own page');
  assert.ok(keys.indexOf(MAKER_PAGE_ACTIONS.restore) > Math.max(...all.map((o, i) => (o.group === 'Post Event' ? i : -1))), 'Restore is not after Post Event');
  assert.equal(all.find((o) => o.key === MAKER_PAGE_ACTIONS.restore)?.disabledNote, 'Guests already see this.');
  // A refused Add a scene says why; a viewer with no draft has no Reset, Prints or Restore.
  const refused = makerPageActions(base, { stage: 'rsvp', addScene: { kind: 'refused', note: 'Up to 6' }, hasWork: false, canRestore: null });
  assert.equal(refused.find((o) => o.key === MAKER_PAGE_ACTIONS.addScene)?.disabledNote, 'Up to 6');
  for (const k of [MAKER_PAGE_ACTIONS.reset, MAKER_PAGE_ACTIONS.restore]) {
    assert.ok(!refused.some((o) => o.key === k), `${k} offered to a viewer with no draft`);
  }
  // Every action key is read back as its act, and is never a place.
  for (const [name, key] of Object.entries(MAKER_PAGE_ACTIONS)) {
    assert.equal(makerPageAction(key), name);
    assert.equal(makerPagePick(key), null, `${key} reads as a page`);
  }
  // The shell runs each act — the same acts ⋯ ran.
  const shell = src('maker-shell.tsx');
  const pick = shell.slice(shell.indexOf('const pickPage = '), shell.indexOf('const pick = makerPagePick(key);'));
  for (const act of ['stageAdd.open()', 'new Event(MAKER_OPEN_RESET_EVENT)', 'draft.restore()', 'aboutTheMaker()', 'setMoreOpen(true)']) {
    assert.ok(pick.includes(act), `Page ▾ no longer runs ${act}`);
  }
  assert.ok(!pick.includes("pressDoor('prints')"), 'Page ▾ opens Prints in the Maker again — Prints is its own page (R8)');
  // About the Maker replays the Maker's spotlight where it is mounted, else the short slides (2026-10-22).
  assert.match(shell, /const aboutTheMaker = [\s\S]{0,400}else setTour\(true\)/, 'About the Maker lost its short-slides fallback');
  /* The old bar's Page ▾ (which listed these acts as rows) went with the old Maker (2026-10-25); the shell still runs
     each act when a key reaches `pickPage`, and the lower third's Settings rows run the same ones. */
  assert.doesNotMatch(shell, /const pageOptions = makerPageActions\(/, 'the old bar’s Page ▾ is back');
});

/* ── 3 · Page ▾ — the stages, each with its guest pages ──────────────────── */

const pagesOf = (s: Parameters<typeof makerGuestPages>[0]) => makerGuestPages(s, []).map((p) => ({ key: p.key, label: p.label }));

test('Page ▾ lists the five stages as groups, each with the guest bar’s own pages; RSVP holds its reply', () => {
  const m = makerPageMenu({ stage: 'rsvp', rsvpOpen: false, liveStage: 'rsvp', pagesOf, shownPage: null, hasWork: true });
  assert.deepEqual([...new Set(m.options.map((o) => o.group))], ['Save the Date', 'RSVP', 'Invitation', 'The Day', 'Post Event']);
  for (const stage of ['save_the_date', 'rsvp', 'event', 'editorial'] as const) {
    const own = m.options.filter((o) => o.key.startsWith(`${stage}:`)).map((o) => o.label);
    assert.deepEqual(own, pagesOf(stage).map((p) => p.label), `${stage}: not the guest bar's pages`);
  }
  assert.deepEqual(
    m.options.filter((o) => o.group === 'RSVP').map((o) => [o.key, o.label]),
    [['rsvp-stage', 'Reply']],
  );
  // One live dot, on the live stage's first page.
  assert.deepEqual(m.options.filter((o) => o.dot).map((o) => o.key), [m.options.find((o) => o.key.startsWith('rsvp:'))!.key]);
  // The button names where the couple is.
  assert.equal(m.buttonText, 'Invitation › Home'); // the bar's word since 2026-10-14
  const onDay = makerPageMenu({ stage: 'event', rsvpOpen: false, liveStage: null, pagesOf, shownPage: 'gallery', hasWork: true });
  assert.equal(onDay.value, 'event:gallery');
  assert.match(onDay.buttonText, /^The Day › /);
  const rsvp = makerPageMenu({ stage: 'rsvp', rsvpOpen: true, liveStage: null, pagesOf, shownPage: null, hasWork: true });
  assert.equal(rsvp.value, 'rsvp-stage');
  assert.equal(rsvp.buttonText, 'RSVP › Reply');
});

test('a pick names one place; a page with nothing to arrange says so; the RSVP stage is the host’s alone', () => {
  assert.deepEqual(makerPagePick('event:gallery'), { kind: 'page', stage: 'event', page: 'gallery' });
  assert.deepEqual(makerPagePick('rsvp-stage'), { kind: 'rsvp' });
  assert.equal(makerPagePick('nope'), null);
  assert.equal(makerPagePick('details'), null, 'a door is not a place');
  const m = makerPageMenu({
    stage: 'rsvp',
    rsvpOpen: false,
    liveStage: null,
    pagesOf: (s) => (s === 'rsvp' ? [{ key: 'home', label: 'Welcome' }, { key: 'story', label: 'Our Love Story', empty: true }] : []),
    shownPage: 'home',
    hasWork: false,
    theHost: 'the couple',
  });
  assert.equal(m.options.find((o) => o.key === 'rsvp:story')?.disabledNote, 'nothing to arrange yet');
  assert.equal(m.options.find((o) => o.key === 'rsvp-stage')?.disabledNote, 'only the couple can open this');
  // The shell runs the pick through `makerPagePick` and a page JUMPS (the work area answers `pageJump`).
  const shell = src('maker-shell.tsx');
  assert.match(shell, /const pick = makerPagePick\(key\);/);
  assert.match(shell, /setPageJump\(\(j\) => \(\{ stage: pick\.stage, key: pick\.page,/);
});

/* ── 4 · Look · Details · Prints — three doors, one page, one highlight ─── */

test('Event Details and Page ▾ › Prints each open the ONE Details page on their part; exactly one is highlighted', () => {
  /* 🗂 2026-10-06: a Look item is Event Details' — 'look' is only a way IN (a tour). */
  assert.equal(makerDoorOf('theme'), 'details');
  for (const k of ['background', 'mood-board', 'logo', 'hero', 'reveal']) assert.equal(makerDoorOf(k), 'details', k);
  for (const k of PRINTS_ITEM_KEYS) assert.equal(makerDoorOf(k), 'prints', k);
  for (const k of ['names', 'date', 'venues', 'love-story', 'address']) assert.equal(makerDoorOf(k), 'details', k);
  assert.equal(makerOpenTool('details', 'logo'), 'details');
  assert.equal(makerOpenTool('details', 'invitation'), 'prints');
  assert.equal(makerOpenTool('details', 'names'), 'details');
  assert.equal(makerOpenTool(null, 'names'), null, 'a stage is open — no door is');
  // Pressing through the doors lands each on its own part — never another's.
  let state: { detailsItem: DetailsItemKey | null } = { detailsItem: null };
  const press = (door: 'look' | 'details' | 'prints') => {
    const next = makerPressDoor(state, door);
    assert.equal(next.selectedTool, 'details', `${door}: a page of its own`);
    state = next;
    assert.equal(makerOpenTool('details', state.detailsItem), door === 'look' ? 'details' : door, `${door} pressed, another door lit`);
  };
  press('details');
  assert.equal(state.detailsItem, 'background', 'Event Details opens on its first row, Background');
  press('look');
  assert.equal(state.detailsItem, 'background', 'the Look way in opens on Background');
  press('prints');
  assert.equal(state.detailsItem, DETAILS_FIRST_PRINT);
  assert.ok(isPrintsItem(state.detailsItem));
  press('details');
  assert.equal(state.detailsItem, 'background', 'Details after Prints stayed on a print');
  assert.equal(DETAILS_FACTS_FIRST, 'names', 'the Your event form no longer starts with the Event Name');
  // A Details item the couple was on is kept.
  assert.equal(makerPressDoor({ detailsItem: 'love-story' }, 'details').detailsItem, 'love-story');
  assert.equal(makerPressDoor({ detailsItem: 'hero' }, 'look').detailsItem, 'hero');
});

test('on the render: no door on the bar — the old Event Details door went with the old Maker; Details still opens its page', async () => {
  const pressed = (html: string) => [...headerOf(html).matchAll(/data-maker-tool="(look|details)"/g)].map((m) => m[1]);
  assert.deepEqual(pressed(await paint()), [], 'an old door is on the bar');
  assert.deepEqual(pressed(await paint({ selection: { kind: 'tool', key: 'logo' } })), [], 'an old door is on the bar');
  const det = await paint({ selection: { kind: 'tool', key: 'details' } });
  assert.match(det, /data-maker-page="details"/, 'Details did not open its page');
  // A door press (the tour's Look, Settings' Prints) still goes through the same reducer, and closes on a second press.
  const shell = src('maker-shell.tsx');
  assert.match(shell, /setDetailsItem\(makerPressDoor\(\{ detailsItem \}, key\)\.detailsItem\);/);
  assert.match(shell, /if \(openDoor === key\) \{\s*select\(null\);/);
});

test('"Your info" is retired as a name: the Maker says Event Details', () => {
  assert.equal(MAKER_DETAILS_LABEL, 'Event Details');
  assert.equal(MAKER_PAGE_TITLE.details, 'Event Details');
  for (const f of ['maker-shell.tsx', 'maker-bar.ts', 'maker-rsvp-stage.tsx', 'maker-details.tsx', '../page.tsx', '../../website/editor/_components/editor-shell.tsx', '../../website/editor/_components/details-bound-field.tsx']) {
    assert.doesNotMatch(src(f), /Your info/, `${f} still shows "Your info"`);
  }
});

/* ── 5 · the first open is the page itself ───────────────────────────────── */

test('first open: no tour and no Pro — ONE quiet line on the canvas, and only on the first open', async () => {
  const first = await paint({ firstVisit: true });
  assert.match(first, /data-maker-first-hint=""[^>]*>Tap anything to change it</);
  /* (The shut "Your Event Hub" sheet was the one dialog in the DOM; since 2026-10-30 it is the ⚙'s and draws nothing shut.) */
  assert.equal((first.match(/role="dialog"/g) ?? []).length, 0, 'a dialog opened on the first visit');
  assert.doesNotMatch(first, /Event Pro|maker-tour-title/, 'a tour or a Pro pitch opens before the first tap');
  assert.doesNotMatch(await paint({ firstVisit: false }), /data-maker-first-hint/, 'the line shows after the first visit');
  // The first touch records it; the tour itself only plays from ⋯ › About the Maker, never recording.
  const shell = src('maker-shell.tsx');
  assert.match(shell, /completeTourAction\(MAKER_TOUR_KEY\)/);
  assert.match(shell, /const \[tour, setTour\] = useState\(false\);/);
  assert.match(shell, /record=\{false\}/);
  // Post Event's own hint waits for Post Event.
  assert.match(shell, /\{stage === 'editorial' && !hint \? postEventTour : null\}/);
});

test('the Maker tour is short and sells nothing', () => {
  const slides = TOURS.customer_event_hub_maker_v1.slides;
  assert.ok(slides.length >= 1 && slides.length <= 3, `the Maker tour is ${slides.length} slides`);
  assert.ok(slides.every((s) => !s.sells), 'a Maker tour slide sells');
  assert.ok(slides.every((s) => !/Pro|\{price\}|₱/.test(`${s.title} ${s.body}`)), 'a Maker tour slide names Pro or a price');
  assert.ok(slides.every((s) => !/website|\bsite\b/i.test(`${s.title} ${s.body}`)), 'Event Hub, never website');
});

test('the Phone button flips the canvas between the phone and the desktop', () => {
  assert.equal(makerViewToggle('desktop'), 'phone');
  assert.equal(makerViewToggle('phone'), 'desktop');
  assert.equal(makerViewToggle('both'), 'phone');
});
