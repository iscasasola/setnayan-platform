/**
 * suppliers-keeps-the-shell-bar.test.ts — THE SUPPLIERS TAB MAY NOT HIDE THE
 * APP'S ONLY TOP BAR, AND MAY NOT CLAW BACK THE SPACE IT SITS IN.
 *
 * Owner, live on maria-and-jose at 375 px (2026-10-05): the top bar — menu ·
 * search · messages · bell · account — was on Home, Guests, Hub and More, and
 * missing on Suppliers. `ServicesTakeover` injected
 * `@media (max-width:1023px){.shell-topbar{display:none}}` from a 2026-06-09
 * review, written when this page was a full-screen "focus mode". It became a
 * plain tab of the bottom bar; the hide stayed. Guests had the identical
 * defect and lost it on 2026-08-21 (`guests-keeps-the-shell-bar.test.ts`) —
 * this is that guard, for the tab next door.
 *
 * Source scan of every Suppliers component, comment-stripped: the hazard is a
 * rule that is PRESENT, and the files' own comments name the old rule.
 *
 * 2026-10-08 — the one-screen shell (corpus `SUPPLIERS_HANDOFF_2026-10-07_fable.md`
 * PR1) PINS the date · place line and Find · Build · Booked as the page
 * scrolls. A pinned block is the one thing that could fight the bar, so the
 * last test holds how the two stack: the block sits UNDER the bar, at the
 * bar's own MEASURED height (it slides away on a phone), and a row scrolled
 * to lands below both.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const code = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));

test('no Suppliers file hides the shared top bar', () => {
  const files = [
    'page.tsx',
    ...readdirSync(join(DIR, '_components'))
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => join('_components', f)),
  ];
  assert.ok(files.includes(join('_components', 'services-takeover.tsx')), 'the takeover moved — re-anchor');
  const offenders = files.filter((f) => /shell-topbar\s*\{[^}]*display\s*:\s*none/.test(code(f)));
  assert.deepEqual(
    offenders,
    [],
    'A Suppliers file hides `.shell-topbar` again. That class is the app\'s ONLY ' +
      'top bar — menu, search, messages, the bell and the account switcher.',
  );
});

test('the takeover does not pull itself up under the bar or pad for the notch', () => {
  const src = code('_components', 'services-takeover.tsx');
  const open = /<section\b[^>]*data-budget-build-takeover=""[^>]*>/.exec(src)?.[0] ?? '';
  assert.ok(open, 'the takeover <section> is gone — re-anchor on its data attribute');
  assert.doesNotMatch(
    open,
    /-mt-6/,
    'The section cancels the layout\'s top padding again. That existed only to fill ' +
      'the hole the hidden bar left; with the bar there it pulls the page under it.',
  );
  assert.doesNotMatch(open, /safe-area-inset-top/, 'The section reserves the notch itself; the shared bar owns it.');
});

test('a bench doorway lands its row BELOW the bar on a phone, by reading the bar\'s height', () => {
  const src = code('_components', 'shortlist-categories.tsx');
  const phone = /\.slcat \[id\^="slfold-"\],\.slcat \[id\^="sltile-"\]\{scroll-margin-top:([^}]*)\}/.exec(src);
  assert.ok(phone, 'the bench anchors lost their landing offset');
  assert.match(phone[1]!, /var\(--fd-bar/, 'the phone anchor offset no longer clears the shared top bar');
});

test('the pinned block sits UNDER the bar — at its measured height — and rows land below both', () => {
  const src = code('_components', 'services-takeover.tsx');
  const stick = /<div\s+ref=\{stickRef\}\s+data-suppliers-stick=""\s+className="([^"]*)"/.exec(src)?.[1] ?? '';
  assert.ok(stick, 'the pinned block is gone — re-anchor on data-suppliers-stick');
  assert.match(stick, /(^| )sticky( |$)/, 'the line and the control no longer stay as the page scrolls');
  assert.match(stick, /(^| )top-\[var\(--sup-top,0px\)\]( |$)/, 'the block is no longer pinned at the bar’s measured height');
  assert.doesNotMatch(stick, /(^| )(top-0|fixed)( |$)/, 'pinned at the very top, the block sits ON the bar');
  // The height is read off the bar itself — and is 0 while the bar is slid away.
  assert.match(src, /document\.querySelector<HTMLElement>\('\.shell-topbar'\)/);
  // 2026-10-27: the "is the bar on screen" read moved into ONE shared helper, `shellBarShows` (Guests, People, Home and
  // Suppliers all ask it) — `data-hidden` alone said "hidden" on a desk where the CSS keeps the bar, so the pinned row
  // sat UNDER the bar at 1280. The helper still honours `data-hidden` wherever the bar really slides away.
  assert.match(src, /const top = shellBarShows\(bar\) \? bar\.getBoundingClientRect\(\)\.height : 0;/, 'a hidden bar would leave a gap above the block');
  const shared = code('..', 'guests', '_components', 'use-shell-bar-offset.ts');
  assert.match(shared, /if \(bar\.getAttribute\('data-hidden'\) !== 'true'\) return true;/, 'the shared read no longer honours a slid-away bar');
  assert.match(shared, /matchMedia\('\(min-width: 1024px\)'\)\.matches\) return true;/, 'on a desk the bar stays put — the shared read must say so');
  assert.match(src, /root\.style\.setProperty\('--sup-top', `\$\{top\}px`\)/);
  // `--stick-h` is the bar plus the block's own height. ⚡ Speed pass 2026-11-24: the block's height is READ before the
  // first write (`const stickH = stick.offsetHeight`), because a read after `--sup-top` is written forces another layout
  // of the whole page — three per call at mount, ~350 ms on a mid phone. Every reading of `sync` comes before its writes.
  // 🔁 2 Dec 2026 (owner's phone, the lone ⚙): on the face the row is the title row and does not pin, so it adds 0;
  // inside Find or Build it is the pinned block and its height counts, read before the first write as before.
  assert.match(src, /const stickH = stick\.hasAttribute\('data-sup-title-row'\) \? 0 : stick\.offsetHeight;/, 'the block’s own height is no longer part of --stick-h');
  assert.match(src, /root\.style\.setProperty\('--stick-h', `\$\{top \+ stickH\}px`\)/);
  const sync = /const sync = \(\) => \{([\s\S]*?)\n {4}\};/.exec(src)?.[1] ?? '';
  assert.ok(sync, 'the pinned block’s sync is gone — re-anchor on `const sync`');
  const lastRead = Math.max(...['getBoundingClientRect', 'offsetHeight', 'scrollY'].map((r) => sync.lastIndexOf(r)));
  assert.ok(lastRead > 0 && lastRead < sync.indexOf('setProperty'), 'sync reads the layout after writing to it — a whole-page layout per read');
  // A bench doorway and a `#svc-*` section land below the bar AND the block. A folder card keeps 14 px of air; an
  // opened category's row lands ON the line, where its head pins (2026-10-29 — `lib/pin-landing.ts`; the 14 px strip
  // was what the head jumped across, held by `lib/an-opened-category-never-covers-its-card.test.ts`).
  assert.match(
    src,
    /\[data-budget-build-takeover\] \.slcat \[id\^="slfold-"\]\{scroll-margin-top:calc\(var\(--stick-h,150px\) \+ 14px\)\}/,
    'a bench doorway would land its folder under the pinned block',
  );
  assert.match(
    src,
    /\[data-budget-build-takeover\] \.slcat \[id\^="sltile-"\]\{scroll-margin-top:var\(--stick-h,150px\)\}/,
    'a bench doorway would land its row under the pinned block',
  );
  assert.match(src, /\[data-budget-build-takeover\] \[id\^="svc-"\]\{scroll-margin-top:calc\(var\(--stick-h,150px\) \+ 8px\)\}/);
  assert.match(src, /<style>\{LANDING_CSS\}<\/style>/, 'the landing rule is written but never mounted');
});
