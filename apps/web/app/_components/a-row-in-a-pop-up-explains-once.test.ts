/**
 * 🪟 A ROW IN A POP-UP EXPLAINS ONCE — the simpler pop-ups (owner, 8 Dec 2026, on the guests' Show & sort sheet:
 * *"this pop up is not simplified?"* · *"start with this one. then the rest for users, event dashboard and supplier
 * dashboard"*). The controller's look rules, held here for every sheet built on the shared pieces:
 *
 *   1. ONE explanation per row inside a pop-up. A row with its ⓘ draws name + ⓘ, no grey line under the name (it said
 *      the same thing twice). A row with no ⓘ keeps its line. Full pages are unchanged. → `FormRowsInSheet` in
 *      `form-row.tsx`, set by the sheet (`ShowSortSheet`).
 *   2. No letter-spaced capital headings in a sheet of 3 groups or fewer: a 24 px gap tells the groups apart (the name
 *      kept for a screen reader). With 4 or more groups, a small normal-case heading. → `sheet-groups.tsx`
 *      (`SheetGroups` / `SheetGroup` / `SHEET_LABEL`), which Show & sort's `ShowSortTopic` draws. A label that names a
 *      value in a pop-up is `SHEET_LABEL` — small, normal case.
 *   3. A row that can't be used isn't shown until it can be. A REFUSED read is still drawn and says so — a failure
 *      never renders as nothing. EXCEPTION: the guests' "Per-guest suppliers · None yet" row stays drawn, greyed — the
 *      owner's verbatim 13 Nov ruling ("do not hide it. just grey it out…") outranks a look rule (controller, #8883;
 *      held in full by `lib/the-pax-row-greys-never-hides.test.ts`).
 *
 * Held against the REAL rendered row and topic (react-dom/server), plus the sources that decide.
 * Run: cd apps/web && npx tsx --test app/_components/a-row-in-a-pop-up-explains-once.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const read = (p: string) => stripComments(readFileSync(join(__dirname, p), 'utf8'));
const FRAME = read('show-sort-sheet.tsx');
const GROUPS = read('sheet-groups.tsx');
const LABEL = read('sheet-label.ts');
const PANEL = read('../dashboard/[eventId]/guests/_components/guests-filter-panel.tsx');

async function row(inSheet: boolean, props: { line?: string; about?: { words: string } }): Promise<string> {
  const { FormRow, FormRowsInSheet } = await import('./form-row');
  const el = React.createElement(FormRow, { name: 'Show', data: 'probe', ...props }, React.createElement('span', null, 'pill'));
  return renderToStaticMarkup(inSheet ? React.createElement(FormRowsInSheet.Provider, { value: true }, el) : el);
}

test('1 · inside a pop-up, a row with its ⓘ draws no grey line; a row with no ⓘ keeps it; a full page keeps both', async () => {
  const LINE = 'Which guests are in the list';
  const ABOUT = { words: 'To invite is everyone not sent an invitation yet.' };
  const sheetBoth = await row(true, { line: LINE, about: ABOUT });
  assert.doesNotMatch(sheetBoth, /data-form-row-line/, 'a row in a pop-up explains twice (grey line + ⓘ)');
  assert.doesNotMatch(sheetBoth, new RegExp(LINE), 'the grey line is still in the pop-up');
  assert.doesNotMatch(sheetBoth, /py-2/, 'the row keeps the taller band of a two-line name');
  const sheetLineOnly = await row(true, { line: LINE });
  assert.match(sheetLineOnly, /data-form-row-line=""/, 'a row with no ⓘ lost its only explanation');
  const page = await row(false, { line: LINE, about: ABOUT });
  assert.match(page, /data-form-row-line=""/, 'a full page lost its grey line (the rule is for pop-ups only)');
});

test('1b · the Show & sort frame puts its rows in the pop-up mode', () => {
  assert.match(FRAME, /<SheetGroups className="[^"]*">\s*<FormRowsInSheet\.Provider value>\s*<FormRows data=\{rows\}>/, 'the Show & sort rows are not in the in-sheet mode, or its groups are not counted');
});

test('2 · a group in a sheet of ≤ 3 groups is a 24 px gap, never letter-spaced capitals; 4+ is a normal-case heading', async () => {
  const { ShowSortTopic, SHOW_SORT_HEADS_FROM } = await import('./show-sort-sheet');
  assert.equal(SHOW_SORT_HEADS_FROM, 4, 'the controller set headings from 4 groups');
  assert.match(FRAME, /return <SheetGroup name=\{name\} first=\{first\} attrs=\{\{ 'data-filter-topic': name \}\} \/>;/, 'Show & sort draws a group of its own instead of the shared one');
  const gap = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see' }));
  assert.match(gap, /data-filter-topic="Who you see"/);
  assert.match(gap, /class="h-6 /, 'the gap between groups is not 24 px');
  assert.match(gap, /<span class="sr-only">Who you see<\/span>/, 'the group lost its name for a screen reader');
  const first = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see', first: true }));
  assert.doesNotMatch(first, /h-6/, 'the first group opens with a gap under the title');
  // No tracked capitals anywhere in the frame or the shared groups — the heading form (4+ groups) included.
  assert.doesNotMatch(FRAME + GROUPS, /\buppercase\b|tracking-\[|font-mono/, 'letter-spaced capitals are back in the pop-up groups');
  assert.match(LABEL, /export const SHEET_LABEL = 'text-sn-sm font-semibold text-ink\/60';/, 'the pop-up label is not small and normal case');
  assert.doesNotMatch(LABEL, /'use client'/, 'the pop-up label moved into a client module — a server component would read a reference, not the string');
  assert.match(GROUPS, /import \{ SHEET_LABEL \} from '\.\/sheet-label';[\s\S]*export \{ SHEET_LABEL \};/, 'sheet-groups keeps a second copy of the label');
  assert.match(GROUPS, /if \(heads\) \{\s*return \(\s*<p \{\.\.\.attrs\} data-sheet-group=\{name\} className=\{`[^`]*\$\{SHEET_LABEL\}/, 'the 4+ heading is not the small normal-case label');
  assert.match(GROUPS, /querySelectorAll\('\[data-sheet-group\]'\)\.length \?\? 0\) >= SHEET_HEADS_FROM/, 'the pop-up does not count its groups');
});

test('3 · the per-guest row is the exception to rule 3: greyed, never hidden; a refused read says so', () => {
  assert.match(PANEL, /\{pax \? \(\s*<>\s*<ShowSortTopic name=\{PAX_TOPIC\} \/>/, 'the per-guest topic is hidden when nothing is per head (owner 13 Nov: grey it, never hide it)');
  assert.match(PANEL, /pax\.services\.length === 0 \?[\s\S]{0,200}aria-disabled="true"[\s\S]{0,120}opacity-50/, 'the per-guest row with nothing to pick is not greyed');
  assert.match(PANEL, /label: pax\.refused \? 'Couldn’t load' : 'None yet'/, 'the greyed per-guest row lost "None yet" or the refusal');
  assert.match(PANEL, /const PAX_REFUSED_LINE = 'Couldn’t load your suppliers';/);
});

/* ── PR 2 · the host's and guests' pop-ups outside the dashboards ─────────────────────────────────────────────── */

const POPUPS: Array<{ file: string; groups?: string[]; label?: number; why: string }> = [
  { file: 'get-directions.tsx', groups: ['Open in', 'Or send it'], why: 'Get directions' },
  { file: 'memories/memories-select-sheets.tsx', groups: ['On these photos', 'Add someone'], why: 'Memories › Tag photos' },
  { file: 'plan3d/booth-vendor-card.tsx', label: 2, why: 'the 3D venue’s booth card' },
  { file: '../v/[slug]/_components/photos-by-service.tsx', why: 'a supplier page’s photos by service' },
  { file: '../dashboard/(account)/people/_components/people-roster-view.tsx', groups: ['Together'], label: 1, why: 'People › a person’s card, and its label’s ⓘ' },
  { file: '../dashboard/(account)/people/_components/found-person-card.tsx', label: 1, why: 'People › a person found on Setnayan' },
];

test('2b · the host’s and guests’ pop-ups tell their groups by space and label in normal case — no tracked capitals', () => {
  for (const p of POPUPS) {
    const src = read(p.file);
    // Get directions keeps its sheet's own title row ("Get directions to"): the sheet header is the #8833 builder's.
    const body = p.file === 'get-directions.tsx' ? src.slice(src.indexOf('<SheetGroups')) : src;
    for (const g of p.groups ?? []) {
      assert.match(body, new RegExp(`<SheetGroup name="${g}"( first)? />`), `${p.why}: "${g}" is not a shared pop-up group`);
    }
    if (p.label) assert.equal((src.match(/\{SHEET_LABEL\}/g) ?? []).length, p.label, `${p.why}: a label left the shared small normal-case look`);
    if (p.file.includes('people-roster-view')) {
      // The page's own section headings are a FULL PAGE (rule 2 is for pop-ups): only the ⓘ's label is held here.
      assert.match(src, /labelClassName=\{SHEET_LABEL\}/, `${p.why}: the ⓘ's label is tracked capitals again`);
      assert.match(src, /<SheetGroup name=\{`What \$\{first\} is to you`\} \/>/, `${p.why}: "What … is to you" is not a shared pop-up group`);
      assert.doesNotMatch(src, /ps\.eyebrow/, `${p.why}: the card's mono eyebrow is back`);
      continue;
    }
    assert.doesNotMatch(body, /uppercase[^"'`]*tracking-|tracking-[^"'`]*uppercase/, `${p.why}: tracked capitals are back in the pop-up`);
  }
  assert.doesNotMatch(read('../v/[slug]/_components/photos-by-service.tsx'), />No photos yet</, 'the photos sheet says "No photos yet" over the same words again');
  assert.doesNotMatch(readFileSync(join(__dirname, '../dashboard/(account)/people/_components/people-screen.module.css'), 'utf8'), /\.eyebrow\s*\{/, 'the People mono eyebrow style is back');
});

/* ── PR 3 · the event dashboard's pop-ups ─────────────────────────────────────────────────────────────────────────── */

const EV = '../dashboard/[eventId]/';
/** How many times a pop-up names a value with the shared small normal-case label (the import is not counted). */
const LABELS: Record<string, number> = {
  '_components/add-your-own-walk.tsx': 1,
  '_components/inline-checkout-drawer.tsx': 1,
  '_components/supplier-connect-panel.tsx': 1,
  '_components/vendor-direct-pay.tsx': 3,
  'guests/_components/add-from-people-sheet.tsx': 2,
  'guests/_components/add-guest-sheet.tsx': 1,
  'guests/_components/new-group-inline-form.tsx': 2,
  'guests/_components/quick-add-sheet.tsx': 3,
  'guests/_components/send-invite.tsx': 1,
  'launch/_components/add-part-sheet.tsx': 2,
  'launch/_components/day-poster-builder.tsx': 1,
  'schedule/_components/ask-supplier-section.tsx': 1,
  'seating/_components/room-size-sheet.tsx': 1,
  'seating/_components/seat-arrange-preview.tsx': 5,
  'seating/_components/seat-check.tsx': 1,
  'seating/_components/seat-plan-phone.tsx': 1,
  'sponsors/_components/add-sponsor-modal.tsx': 4,
  'sponsors/_components/edit-sponsor-modal.tsx': 4,
  'sponsors/_components/invitation-template-modal.tsx': 1,
  'studio/mood-board/_components/colour-picker-sheet.tsx': 4,
  'studio/mood-board/_components/mood-board-studio.tsx': 2,
  'studio/mood-board/_components/share-photo-sheet.tsx': 3,
  'studio/mood-board/_components/swatch-popover.tsx': 1,
  'studio/patiktok/_components/tag-sheet.tsx': 1,
  'vendors/[vendorId]/workspace/_components/consent-gated-invite-form.tsx': 1,
  'vendors/_components/fact-sheets.tsx': 5,
  'vendors/_components/pay-sheet.tsx': 1,
  'website/_components/hub-history-sheet.tsx': 1,
  'website/our-story/_components/moment-sheet-studio.tsx': 1,
};
/** A pop-up's groups of 3 or fewer, told apart by a 24 px gap. */
const GAPS: Record<string, string[]> = {
  'schedule/_components/announce-button.tsx': ['Latest'],
  'schedule/_components/moment-sheets.tsx': ['Tasks at this moment', 'Tasks at this moment'],
  'seating/_components/seat-list.tsx': ['This table', 'Add people'],
  'seating/_components/seating-editor.tsx': ['Also'],
  'seating/lab/_components/accents-sheet.tsx': ['In the 3D room', 'For your concept and suppliers'],
  'vendors/_components/own-pay-ways.tsx': ['How to pay them'],
};

test('3b · the event dashboard’s pop-ups label in normal case and tell their groups by space', () => {
  for (const [file, n] of Object.entries(LABELS)) {
    const src = read(EV + file);
    const uses = (src.match(/SHEET_LABEL\b/g) ?? []).length - (src.match(/import \{[^}]*SHEET_LABEL[^}]*\} from/g) ?? []).length;
    assert.equal(uses, n, `${file}: a label left the shared small normal-case look`);
  }
  for (const [file, names] of Object.entries(GAPS)) {
    const got = [...read(EV + file).matchAll(/<SheetGroup name="([^"]+)"(?: first)? \/>/g)].map((m) => m[1]);
    assert.deepEqual(got, names, `${file}: a group is a heading again, not a gap`);
  }
  // The tracked-capitals consts these sheets used are gone (one edit would bring every use back).
  const consts: Array<[string, RegExp]> = [
    ['vendors/_components/fact-sheets.tsx', /const SECTION_HEAD =/],
    ['vendors/_components/pay-sheet.tsx', /const K2 =/],
    ['vendors/_components/own-pay-ways.tsx', /const K2 =/],
    ['seating/_components/seat-arrange-preview.tsx', /const sectionHead =/],
    ['studio/mood-board/_components/colour-picker-sheet.tsx', /const SHELF =/],
    ['vendors/[vendorId]/workspace/_components/consent-gated-invite-form.tsx', /const CAP =/],
  ];
  for (const [file, re] of consts) assert.doesNotMatch(read(EV + file), re, `${file}: the caps const is back`);
  // The Apply sheet rides the Maker's first load and may gain no import (`every-stages-popup-follows-the-rule`), so its
  // label writes SHEET_LABEL's classes out — held to the same look here.
  const apply = read(EV + 'website/_components/apply-pro-sheet.tsx');
  assert.match(apply, /className="mt-1 text-sn-sm font-semibold text-ink\/60"/, 'the Apply sheet’s label left the pop-up label look');
  assert.match(LABEL, /SHEET_LABEL = 'text-sn-sm font-semibold text-ink\/60'/, 'the Apply sheet’s written-out label no longer matches SHEET_LABEL');
  assert.doesNotMatch(apply, /uppercase/, 'the Apply sheet labels in tracked capitals again');
  assert.doesNotMatch(read(EV + 'website/our-story/_components/moment-sheet.tsx'), /const eye = '[^']*uppercase/, 'Our Story’s moment sheet labels in tracked capitals again');
  assert.doesNotMatch(read(EV + 'website/our-story/_components/moment-sheet-studio.tsx'), /const eye = [\s\S]{0,200}uppercase/, 'the studio moment sheet labels in tracked capitals again');
  // The sheets drawn by inline CSS: the budget sheet's figures and sections, the supplier search, the compare marks.
  const css = readFileSync(join(__dirname, EV, 'budget/_components/budget-page.module.css'), 'utf8');
  assert.match(css, /\.mini \.k \{[^}]*text-transform: none;/, 'the budget sheet’s figures are tracked capitals again');
  assert.doesNotMatch(css.slice(css.indexOf('.sect {'), css.indexOf('}', css.indexOf('.sect {'))), /uppercase/, 'the budget sheet’s sections are tracked capitals again');
  const search = read(EV + 'vendors/_components/category-search-overlay.tsx');
  for (const cls of ['farther-divider', 'loading', 'flab']) {
    const rule = search.match(new RegExp(`\\.csov \\.${cls}\\{[^}]*\\}`))?.[0] ?? '';
    assert.ok(rule, `the supplier search lost its .${cls} rule`);
    assert.doesNotMatch(rule, /uppercase/, `the supplier search’s .${cls} is tracked capitals again`);
  }
  assert.doesNotMatch(read(EV + 'vendors/_components/plan-budget-accordion.tsx').match(/\.pbacc \.cmpwin\{[^}]*\}/)?.[0] ?? '', /uppercase/, 'the compare marks are tracked capitals again');
});

test('3c · rule 1 in the event dashboard: Papic for many guests explains its camera once; rule 3: no "Nothing announced yet"', () => {
  assert.match(read(EV + 'guests/_components/guest-papic-bulk.tsx'), /<FormRowsInSheet\.Provider value>\s*<FormRows data="papic-bulk">/, 'the camera row says it twice (line + ⓘ)');
  const announce = read(EV + 'schedule/_components/announce-button.tsx');
  assert.doesNotMatch(announce, /Nothing announced yet/, 'an empty "Latest" group is drawn');
  assert.match(announce, /We couldn’t load your recent announcements/, 'a refused read of the announcements is no longer said');
});

/* ── PR 4 · the supplier dashboard's pop-ups ──────────────────────────────────────────────────────────────────────── */

const SUP = '../vendor-dashboard/';
const SUP_LABELS: Record<string, number> = {
  '_components/event-lines.tsx': 1,
  'services/_components/canvas-maker.tsx': 1,
  '_components/overview-sections.tsx': 2,
  'clients/[eventId]/_components/agenda-rise.tsx': 3,
  'collections/_components/portfolio-settings.tsx': 3,
  'forms/_components/form-maker.tsx': 1,
  'messages/[threadId]/_components/chat-info-rail.tsx': 2,
  'messages/[threadId]/_components/thread-tools-sheet.tsx': 1,
  'packages/_components/package-editor.tsx': 2,
  'shop/promote/_components/gift-store.tsx': 2,
  'shop/promote/_components/shop-prints-section.tsx': 3,
};
const SUP_GAPS: Record<string, number> = {
  'shop/_components/gown-stock-panel.tsx': 2,
  'shop/_components/gown-swatch-scan.tsx': 2,
  'spaces/_components/plan-review.tsx': 3,
};

test('4 · the supplier dashboard’s pop-ups label in normal case and tell their groups by space', () => {
  for (const [file, n] of Object.entries(SUP_LABELS)) {
    const src = read(SUP + file);
    const uses = (src.match(/SHEET_LABEL\b/g) ?? []).length - (src.match(/import \{[^}]*SHEET_LABEL[^}]*\} from/g) ?? []).length;
    assert.equal(uses, n, `${file}: a label left the shared small normal-case look`);
  }
  for (const [file, n] of Object.entries(SUP_GAPS)) {
    const src = read(SUP + file);
    assert.equal((src.match(/<SheetGroup name=/g) ?? []).length, n, `${file}: a group is a heading again, not a gap`);
    assert.doesNotMatch(src, /<(p|h3)[^>]*uppercase[^>]*>(Photo|How it looks on the mannequin|Swatches|Styles|Fixed things|Doors ·|\{heading\}|\{PLAN_WORDS\.oneLength\})/, `${file}: a tracked-caps heading is back`);
  }
  assert.doesNotMatch(read(SUP + 'collections/_components/portfolio-settings.tsx'), /sn-eye/, 'the portfolio ⚙ headings are the tracked-caps eyebrow again');
});

test('4b · rule 3 in the supplier dashboard: a row that cannot be used is not drawn; a failed read still is', () => {
  const prints = read(SUP + 'shop/promote/_components/shop-prints-section.tsx');
  assert.doesNotMatch(prints, />None yet</, 'the prints facts draw "Line · None yet"');
  assert.match(prints, /\{badgeRead\.k === 'ok' && !badgeRead\.verified \? null : \(/, 'an unverified shop sees a seal switch that cannot move');
  assert.match(prints, /\{badgeRead\.k === 'ok' && !badgeRead\.rated \? null : \(/, 'a shop with no rating sees a rating switch that cannot move');
  assert.match(prints, /\{badgeRead\.k === 'ok' && badgeRead\.badges\.length === 0 \? null : \(/, 'a shop with no badge sees a badges switch that cannot move');
  assert.match(prints, /if \(read\.k === 'ok' && read\.badges\.length === 0\) return null;/, 'the badges piece is drawn with nothing to print');
  assert.match(prints, /<FactPending k=\{badgeRead\.k\} \/>/, 'a failed read of the shop’s facts is no longer said');
  const gifts = read(SUP + 'shop/promote/_components/shop-gifts-section.tsx');
  assert.doesNotMatch(gifts, /can’t be set here yet/, '"Next event with us" is drawn while nothing can be set');
  assert.match(gifts, /\{rewards && granted\?\.length !== 0 \? \(/, 'Badge rewards is drawn with none earned');
  assert.match(gifts, /Couldn’t load — nothing is lost/, 'a failed read of the badge rewards is no longer said');
  assert.doesNotMatch(read(SUP + 'collections/_components/portfolio-settings.tsx'), /Not on sale yet/, 'Storage plans is drawn while none is on sale');
  const photos = read(SUP + 'shop/_components/photo-menus.tsx');
  assert.match(photos, /if \(!url\) return null;/, '"See cover photo" is drawn with no cover');
  assert.doesNotMatch(photos, /No cover yet/);
  const wallet = read(SUP + 'customers/_components/shop-wallet-sheet.tsx');
  assert.doesNotMatch(wallet, /label="Pack unavailable"/, 'a dead "Pack unavailable" button is drawn');
  assert.match(wallet, /data-shop-wallet-pack-unavailable=""/, 'the wallet no longer says why the pack is unavailable');
});
