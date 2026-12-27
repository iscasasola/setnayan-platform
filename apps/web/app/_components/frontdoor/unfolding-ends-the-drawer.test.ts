/**
 * GUARD — unfolding the phone ends the drawer.
 *
 * ── THE DEFECT THIS EXISTS FOR (foldables audit, 2026-09-25) ───────────────
 * Below 1024 the rail is an off-canvas drawer; opening it marks the content
 * column `inert`. At 1024 and up, CSS pins the rail inline and hides the scrim —
 * but nothing told the component, so `railOpen` stayed `true` and the content
 * column stayed `inert`. Measured on production with a live resize 690 → 1100
 * (a Galaxy Fold inner screen rotated, a dual-screen phone spanned, an iPad
 * rotated to landscape): every link in the page reported an inert ancestor and
 * `elementFromPoint` missed the column entirely. The page looked normal and
 * ignored every tap — and there was no scrim to dismiss, because the scrim is
 * `display:none` at that width.
 *
 * 🔑 THE RULE IS AGREEMENT, NOT A VALUE (same shape as
 * `sheet-agrees-with-the-nav.test.ts`). The shell closes the drawer when a
 * media hook says the rail is inline; the stylesheet decides where the rail
 * STOPS being a drawer. This guard reads both numbers and fails when they
 * differ — so moving the rail's breakpoint moves this guard with it, and moving
 * only one side is what goes red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHELL = readFileSync(join(HERE, 'front-door-shell.tsx'), 'utf8');
const CSS = readFileSync(join(HERE, 'front-door.css'), 'utf8');
const RESPONSIVE = readFileSync(join(HERE, '..', '..', '..', 'lib', 'use-responsive.ts'), 'utf8');

/** Comments stripped with the repo's ONE stripper — a guard must never pass on
 *  the prose explaining it. It reads CSS block comments the same way. */
const stripTs = stripComments;
const stripCss = stripComments;

const SHELL_CODE = stripTs(SHELL);
const CSS_CODE = stripCss(CSS);

/** The px value `lib/use-responsive.ts` gives a named breakpoint. */
function breakpointPx(name: string): number {
  const m = new RegExp(`\\b${name}\\s*:\\s*(\\d+)`).exec(stripTs(RESPONSIVE));
  assert.ok(m, `lib/use-responsive.ts no longer declares a "${name}" breakpoint`);
  return Number(m[1]);
}

/** The max-width of the media block that hides the SHUT drawer. */
function drawerCeilingPx(): number {
  const re = /@media\s*\(max-width:\s*([\d.]+)px\)\s*{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(CSS_CODE))) {
    // Walk the block's braces to find its body.
    let depth = 1;
    let i = re.lastIndex;
    while (depth > 0 && i < CSS_CODE.length) {
      if (CSS_CODE[i] === '{') depth++;
      else if (CSS_CODE[i] === '}') depth--;
      i++;
    }
    const body = CSS_CODE.slice(re.lastIndex, i);
    if (/\.fd-rail\[data-open='false'\]\s*{\s*display:\s*none/.test(body)) return Number(m[1]);
  }
  assert.fail(
    "front-door.css no longer hides `.fd-rail[data-open='false']` inside a max-width block — if the drawer was rebuilt, re-point this guard rather than deleting it",
  );
}

/** The breakpoint name the shell asks "is the rail inline?" with, and the variable it lands in. */
/**
 * The hook that says the rail is inline. Since 2026-10-19 it is per surface —
 * `useIsDesktop(boundary === 'tab' ? 'tab' : 'lg')` — so `bp` is the DEFAULT
 * (every tree without `boundary`) and `tabBp` the opted-in tree's.
 */
function shellInlineHook(): { bp: string; name: string; tabBp: string } {
  const m = /const\s+(\w+)\s*=\s*useIsDesktop\(\s*boundary === 'tab' \? '(tab)' : '(sm|md|lg|xl|2xl)'\s*\)/.exec(SHELL_CODE);
  assert.ok(
    m,
    'front-door-shell.tsx no longer asks `useIsDesktop(<bp>)` whether the rail is inline — nothing closes the drawer when the screen unfolds past it',
  );
  const [, name, tabBp, bp] = m;
  assert.ok(name && bp && tabBp);
  return { name, bp, tabBp };
}

/** Where the opted-in tree's inline strip begins: the TABLET BAND's floor. */
function tabletBandFloorPx(): number {
  const m =
    /@media\s*\(min-width:\s*([\d.]+)px\)\s*and\s*\(max-width:\s*([\d.]+)px\)\s*{[^@]*?\.fd\[data-boundary='tab'\] \.fd-rail\[data-open='false'\][^{]*{\s*display:\s*block/.exec(
      CSS_CODE,
    );
  assert.ok(m, "front-door.css no longer pins the opted-in tree's rail inline in a min/max band — the tablet strip is gone");
  assert.ok(Math.abs(Number(m[2]) - drawerCeilingPx()) < 0.001, 'the tablet band does not run up to the drawer ceiling — a gap or an overlap at 1024');
  return Number(m[1]);
}

test('🚨 the shell closes the drawer when the rail becomes inline', () => {
  const { name } = shellInlineHook();
  // Find the effect that reads the hook and closes the drawer.
  const effects = [...SHELL_CODE.matchAll(/useEffect\(\s*\(\)\s*=>\s*{([\s\S]*?)}\s*,\s*\[([^\]]*)\]\s*\)/g)];
  const closer = effects.find(
    ([, body = '', deps = '']) =>
      new RegExp(`\\b${name}\\b`).test(body) &&
      /setRailOpen\(\s*false\s*\)/.test(body) &&
      new RegExp(`\\b${name}\\b`).test(deps),
  );
  assert.ok(
    closer,
    `no useEffect reads \`${name}\` and calls setRailOpen(false) — an open drawer survives an unfold, and the content column stays inert with no scrim to tap`,
  );
});

test('🚨 the opted-in tree (couple dashboard, 701) — the shell and the tablet band agree too', () => {
  const { tabBp } = shellInlineHook();
  assert.equal(breakpointPx(tabBp), tabletBandFloorPx(), 'the shell closes the tablet drawer at a different width from where the strip begins');
});

test('🚨 the shell and the stylesheet agree where the drawer ends', () => {
  const { bp } = shellInlineHook();
  const hookMin = breakpointPx(bp);
  const cssMax = drawerCeilingPx();
  assert.ok(
    hookMin > cssMax && hookMin - cssMax < 1,
    `the shell treats the rail as inline from ${hookMin}px, but front-door.css keeps it a drawer up to ${cssMax}px. ` +
      'Between the two, an open drawer is either closed while still a drawer or left open (and the page inert) once it is not.',
  );
});

// ── A PHONE SPANNED ACROSS A HINGE ──────────────────────────────────────────
// The FOLDABLES block at the end of `app/globals.css` widens the rail's column to the left-hand screen when a
// dual-screen phone is spanned, so the content starts on the right-hand one.
// That only means anything while the rail is INLINE; below that the rail is a
// drawer and the body is one column. So its floor must be the drawer's ceiling —
// the same agreement as above, from the other side.
// It lives in globals.css — which every area loads (`app/_base-styles`) — never in a `.css`
// import beside a component: the unit runner loads components under node, where
// a stylesheet import is a SyntaxError (#5961, first push).
const FOLD = readFileSync(join(HERE, '..', '..', 'globals.css'), 'utf8');
const MAIN_SHEET = stripTs(readFileSync(join(HERE, '..', '..', '_base-styles', 'full.ts'), 'utf8'));

test('🚨 a spanned phone puts the content on one screen — from exactly where the rail becomes inline', () => {
  const m =
    /@media\s*\(horizontal-viewport-segments:\s*2\)\s*and\s*\(min-width:\s*([\d.]+)px\)\s*{\s*\.fd\.fd\s*{\s*--fd-rail:\s*env\(viewport-segment-left 1 0\)/.exec(
      stripCss(FOLD),
    );
  assert.ok(
    m,
    'globals.css no longer sets --fd-rail to the left segment under two side-by-side viewport segments — content will run across the hinge again',
  );
  const floor = Number(m[1]);
  const cssMax = drawerCeilingPx();
  assert.ok(
    floor > cssMax && floor - cssMax < 1,
    `the hinge rule starts at ${floor}px but the rail stays a drawer up to ${cssMax}px`,
  );
  assert.match(
    MAIN_SHEET,
    /import\s+'\.\.\/globals\.css'/,
    'the main stylesheet no longer loads globals.css — the hinge rule exists and reaches nothing',
  );
});

test('the content column is still inert only while the drawer is open', () => {
  // The fix above is only needed because of this line; if it ever stops keying
  // on railOpen, this guard's premise has moved and should be re-read.
  assert.match(SHELL_CODE, /inert=\{\s*railOpen\s*\?\s*true\s*:\s*undefined\s*\}/);
});
