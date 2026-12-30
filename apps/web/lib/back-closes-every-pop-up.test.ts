/**
 * 🔙 THE PHONE'S BACK CLOSES THE POP-UP, NOT THE PAGE — EVERY POP-UP (QA 15 Dec 2026, shared-parts walk PR #9106).
 *
 * Measured at 390 touch: the date sheet, the account switcher, SidePanel and the confirm box all let Back LEAVE the page
 * from under them — only `Sheet`, `RiseScreen`, the gallery lightbox and the inspector column held Back
 * (`useBackCloses`). The fix puts Back in the pieces every hand-built pop-up already goes through:
 *   · `useModalA11y` (focus, Tab, Escape, the still page) now holds Back too — stacked `over` whatever is under it;
 *   · `ConfirmDialog` holds it, and gives its answer only once the step back has landed;
 *   · the award kit's `useModalDialog` holds it (Android's back alone reached a <dialog>'s `cancel`);
 *   · the rest (menus, a peek, the big QR, the tour…) call `useBackCloses` themselves.
 * And a layer opened over one that is still up now STACKS its entry, so Back closes only the top one.
 *
 * This guard reads every pop-up in `app/`: a file that draws a dialog must reach Back one of those ways, or be listed
 * below with the reason it is not a pop-up (or holds Back by hand).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from './strip-comments';
import { entryMarkFor, layerOpens, layerPopCloses, layerStacks, scrollToKeep } from './use-back-closes';

const ROOT = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(ROOT, p), 'utf8'));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) {
      if (name === 'node_modules' || name === 'dev') continue;
      walk(rel, out);
    } else if (name.endsWith('.tsx') && !name.includes('.test.')) out.push(relative(ROOT, join(ROOT, rel)));
  }
  return out;
}

/** What makes a file a pop-up: it draws a dialog. */
const DRAWS_A_DIALOG = /role=["{'`]*(alert)?dialog|aria-modal|<dialog\b/;
/** The ways a pop-up holds Back. `useModalA11y` counts unless every call in the file opts out (`back: false`). */
const HOLDS_BACK = /useBackCloses\(|usePopupBehind\(|useModalDialog\(|<Sheet\b|<RiseScreen\b|<SidePanel\b|<ConfirmDialog\b|<GalleryLightbox\b|<Popover\b|<Drawer\b/;

/** Drawn as a dialog, but not a pop-up over the page — or Back is held another way. Each with its reason. */
const NOT_A_POP_UP: Record<string, string> = {
  'app/[slug]/_components/editorial/open-up-layer.tsx': 'its own `pushState` entry (a real address per layer)',
  'app/[slug]/_components/rsvp-sheet.tsx': 'opened by its `#rsvp` address; Back drops the hash and closes it',
  'app/[slug]/_components/selfie-no-thanks-confirm.tsx': 'an inline ask inside the selfie sheet, not a layer',
  'app/[slug]/_components/story/find-in-this-day.tsx': 'a non-modal disclosure over the page (its hit jumps the page; a step back would undo the jump)',
  'app/_components/chat-send-form.tsx': 'the computer’s third column (not on a phone); its ConfirmDialog holds Back',
  'app/_components/picked/picked-shell.tsx': 'a route of its own: Back is the router’s',
  'app/_components/chat/chat-blocker.tsx': 'a timed hold that cannot be dismissed until it runs out',
  'app/dashboard/[eventId]/budget/_components/budget-summary.tsx': 'an inline ask inside the card, not a layer',
  'app/dashboard/[eventId]/launch/_components/details-city-pick.tsx': 'an inline picker inside the form, not a layer',
  'app/dashboard/[eventId]/launch/_components/maker-desk.tsx': 'CSS that places other sheets’ dialogs',
  'app/dashboard/[eventId]/launch/_components/maker-page.tsx': 'not a dialog (prose names the role it does not take)',
  'app/dashboard/[eventId]/launch/_components/theme-preview-overlay.tsx': 'its own `pushState` entry (the shape this hook was lifted from)',
  'app/dashboard/[eventId]/seating/lab/_components/room-view-tools.tsx': 'a small card on the lab’s room view, not a layer',
  'app/dashboard/[eventId]/website/editor/_components/element-sheet.tsx': 'the editor’s non-modal part tools (the page above stays live)',
  'app/onboarding/wedding/_components/onboarding-shell.tsx': 'its own Back sentinel walks the steps; it closes the supplier sheet first',
  'app/signup/page.tsx': 'prose only',
  'app/vendor-dashboard/collections/_components/portfolio-show.tsx': 'its own `pushState` entry',
  'app/v/[slug]/_components/check-a-date-sheet.tsx': 'a route of its own: its close IS a Back',
  'app/login/_components/sign-in-card-modal.tsx': 'a route of its own (/login): its close navigates',
  // 💳 Payment and checkout layers are left exactly as they were (no change to a payment flow before the wedding).
  'app/_components/vendor-packages/lock-modal.tsx': 'payment flow — unchanged',
  'app/dashboard/[eventId]/_components/inline-checkout-drawer.tsx': 'checkout — unchanged',
  'app/pay/[reference]/_components/pay-panel.tsx': 'payment page — unchanged (stage steps hold Back by address)',
  'app/papic/_components/papic-buy-shell.tsx': 'payment flow — unchanged',
  'app/dashboard/[eventId]/_components/vendor-direct-pay.tsx': 'payment flow — unchanged',
};

/** Every `back: false` passed to `useModalA11y` — each a layer that holds Back itself or must not. */
const BACK_OFF = new Set([
  'app/_components/sheet.tsx',
  'app/_components/rise/rise-screen.tsx',
  'app/_components/inspector/inspector-column.tsx',
  'app/_components/gallery/gallery-lightbox.tsx',
  'app/dashboard/(account)/samahan/[communityId]/_components/group-collage.tsx',
  ...Object.keys(NOT_A_POP_UP),
]);

const files = [...walk('app'), ...walk('components')].filter((f) => DRAWS_A_DIALOG.test(read(f)));

test('the modal hook holds Back for every pop-up that uses it — stacked over what is under it', () => {
  const hook = read('lib/use-modal-a11y.ts');
  assert.match(hook, /import \{ useBackCloses \} from '\.\/use-back-closes'/);
  assert.match(hook, /useBackCloses\(open && back, onClose, \{ over: true \}\)/, 'useModalA11y no longer holds Back');
  assert.match(hook, /back = true,/, 'Back must be on unless a caller opts out');
});

test('every pop-up in app/ holds the phone’s Back (or is listed with why not)', () => {
  const missing: string[] = [];
  for (const f of files) {
    if (f in NOT_A_POP_UP) continue;
    const src = read(f);
    const calls = [...src.matchAll(/useModalA11y\(\{[\s\S]*?\}\)/g)].map((m) => m[0]);
    const viaModal = calls.some((c) => !/back:\s*false/.test(c));
    if (viaModal || HOLDS_BACK.test(src)) continue;
    missing.push(f);
  }
  assert.deepEqual(missing, [], `these pop-ups let Back leave the page: ${missing.join(', ')}`);
});

test('a `back: false` opt-out is deliberate (listed), never quiet', () => {
  const stray: string[] = [];
  for (const f of walk('app')) {
    const src = read(f);
    for (const m of src.matchAll(/useModalA11y\(\{[\s\S]*?\}\)/g)) {
      if (/back:\s*false/.test(m[0]) && !BACK_OFF.has(f)) stray.push(f);
    }
  }
  assert.deepEqual(stray, []);
});

test('the bug’s own pop-ups hold Back', () => {
  for (const f of [
    'app/_components/date-sheet.tsx',
    'app/_components/account-switcher/account-switcher.tsx',
    'app/_components/side-panel.tsx',
    'app/_components/notices/notices.tsx',
    'app/_components/gift-moment/gift-moment.tsx',
    'app/_components/calendar.tsx',
    'app/_components/report-page-button.tsx',
    'app/_components/unread-bell-badge.tsx',
    'app/_components/ticker.tsx',
  ]) {
    const calls = [...read(f).matchAll(/useModalA11y\(\{[\s\S]*?\}\)/g)].map((m) => m[0]);
    assert.ok(calls.length > 0 && calls.every((c) => !/back:\s*false/.test(c)), `${f} lets Back leave the page`);
  }
  assert.match(read('app/_components/chat/decision-panel.tsx'), /back: Boolean\(back\)/);
  assert.match(read('app/_components/chat/message-extras-menu.tsx'), /useBackCloses\(true, onClose, \{ over: true \}\)/);
  assert.match(read('app/_components/chat/file-to-decision-menu.tsx'), /useBackCloses\(\s*true,/);
});

test('the confirm box holds Back, and answers only after its step back has landed', () => {
  const box = read('app/_components/confirm-dialog.tsx');
  assert.match(box, /const viaBack = useBackCloses\(\s*open,/);
  assert.match(box, /\{ over: true \}/);
  assert.match(box, /if \(said === 'yes'\) window\.setTimeout\(\(\) => onConfirmRef\.current\(\), 0\)/);
  assert.doesNotMatch(box, /onClick=\{onConfirm\}|onClick=\{onCancel\}/, 'a button answers without stepping back first');
  assert.match(box, /if \(open\) cancel\(\)/, 'Escape (the dialog’s close) must step back too');
});

test('the award views and the menus that close then navigate', () => {
  assert.match(read('app/_components/award/shared.ts'), /useBackCloses\(true, \(\) => cancelRef\.current\(\), \{ over: true \}\)/);
  assert.match(read('app/_components/award/seal-plaque.tsx'), /useBackCloses\(true, close, \{ over: true \}\)/);
  // A row that closes the pop-up and then pushes a page drops the entry instead of stepping back over the push.
  const palette = read('app/admin/_components/admin-command-palette.tsx');
  const pushes = [...palette.matchAll(/close\(\);\s*router\.push\(/g)].length;
  const marked = [...palette.matchAll(/markLeaving\(\);\s*close\(\);\s*router\.push\(/g)].length;
  assert.equal(marked, pushes, 'a palette row steps back over its own navigation');
  assert.match(read('app/_components/gift-moment/gift-moments.tsx'), /setQueue\(\[\]\);\s*setShowing\(null\);\s*markLeaving\(\);\s*router\.push/);
  assert.match(read('app/_components/auth/sign-in-here-panel.tsx'), /markLeaving\(\);\s*onClose\(\);/);
  // A pick that navigates while its sheet is still up (16 Dec 2026).
  assert.match(read('app/_components/frontdoor/discover-category-sheet.tsx'), /markLeaving\(\);\s*start\(\(\) => router\.push\(/);
});

test('🪜 a layer opened over one still up stacks; over one already closing (a swap) it takes the entry over', () => {
  const NEXT = { __NA: true };
  const sheet = (layerOpens(NEXT, 'sheet') as { push: Record<string, unknown> }).push;
  // The sheet is up → a pop-up over it stacks, even without `over`.
  assert.equal(layerStacks(sheet, new Set(['sheet'])), true);
  const popup = layerOpens(sheet, 'popup', layerStacks(sheet, new Set(['sheet'])));
  assert.ok(popup && 'push' in popup, 'the pop-up took the sheet’s entry over — one Back would close both');
  // Back from the pop-up lands on the sheet's entry: the pop-up goes, the sheet stays.
  assert.equal(layerPopCloses(sheet, 'popup'), true);
  assert.equal(layerPopCloses(sheet, 'sheet'), false);
  // THREE DEEP (walk 30 Dec 2026): a page risen over the chat, a sheet on it, a question on the sheet. Answering the question
  // lands on the sheet's entry: the question closes, the sheet and the page under it stay.
  const three = ['page', 'sheet', 'question'];
  assert.deepEqual(three.map((l) => layerPopCloses({ snLayer: 'sheet' }, l, three)), [false, false, true]);
  // Back from the sheet closes the sheet alone; Back from the page closes it, and a jump past all of them closes all.
  assert.deepEqual(['page', 'sheet'].map((l) => layerPopCloses({ snLayer: 'page' }, l, ['page', 'sheet'])), [false, true]);
  assert.equal(layerPopCloses({}, 'page', ['page']), true);
  assert.deepEqual(three.map((l) => layerPopCloses(null, l, three)), [true, true, true]);
  // An entry of a layer that is gone holds nothing open.
  assert.equal(layerPopCloses({ snLayer: 'gone' }, 'page', ['page']), true);
  // A swap: the sheet is already closing (not in the open set) → the next one takes its entry over (RW-146).
  assert.equal(layerStacks(sheet, new Set()), false);
  assert.ok('replace' in (layerOpens(sheet, 'next', layerStacks(sheet, new Set())) ?? {}));
  // `over` still forces a stack.
  assert.equal(layerStacks(sheet, new Set(), true), true);
});

test('the hook stacks by the open set, and keeps the page where it stands through its own step back', () => {
  const src = read('lib/use-back-closes.ts');
  // ONE list of the layers up (main's, ordered — `markEntryForOpenLayer` reads its top): the stack check reads it too.
  assert.equal([...src.matchAll(/const openLayers\b/g)].length, 1, 'two lists of open layers');
  assert.match(src, /const over = layerStacks\(st, new Set\(openLayers\), overAsked\)/);
  assert.match(src, /layerUp\(mine\)/);
  assert.match(src, /layerDown\(mine\)/);
  assert.match(src, /keepScrollThroughStep\(\);\s*stepBack\(\);/);
});

test('🔒 a step back under a LOCKED pop-up leaves the scroll to the lock (a Sheet’s ✕ must not jump the page to the top)', () => {
  // The lock pins the body, so the page reads 0 while a Sheet is up; the lock restores the real place when it lifts.
  assert.equal(scrollToKeep({ x: 0, y: 0, locked: true }, { x: 0, y: 1019, locked: false }), null, 'the locked 0 was put back: the page jumps to the top');
  // Still locked when the step lands (another pop-up under this one): nothing to do either.
  assert.equal(scrollToKeep({ x: 0, y: 400, locked: false }, { x: 0, y: 0, locked: true }), null);
  // A layer that leaves the page live (a tour, a menu): the browser's restore is undone…
  assert.deepEqual(scrollToKeep({ x: 0, y: 900, locked: false }, { x: 0, y: 120, locked: false }), { left: 0, top: 900 });
  // …and a page that did not move is left alone.
  assert.equal(scrollToKeep({ x: 0, y: 900, locked: false }, { x: 0, y: 900.5, locked: false }), null);
  const src = read('lib/use-back-closes.ts');
  assert.match(src, /dataset\.overlayLocked/, 'the hook no longer reads the page lock');
  assert.match(src, /if \(atStep\.locked\) return;/);
  assert.match(read('lib/overlay-lock.ts'), /dataset\.overlayLocked = ''/, 'the lock no longer says it is on');
});

test('🔖 a pop-up over a page stepped to INSIDE a full screen (the Toolkit) stacks, and its Back leaves the screen up', () => {
  // Main's `markEntryForOpenLayer` gives the stepped-to entry the screen's mark; the screen is still up.
  const stepped = entryMarkFor({ __NA: true }, ['screen']);
  assert.ok(stepped);
  assert.equal(layerStacks(stepped, new Set(['screen'])), true);
  const popup = layerOpens(stepped, 'popup', layerStacks(stepped, new Set(['screen'])));
  assert.ok(popup && 'push' in popup, 'the pop-up took the screen’s entry over');
  // Back from the pop-up lands on the stepped-to entry: the pop-up closes, the screen does not.
  assert.equal(layerPopCloses(stepped, 'popup'), true);
  assert.equal(layerPopCloses(stepped, 'screen'), false);
});
